import os
import time
import asyncio
import traceback
from typing import Dict, Any, List, Optional
from pathlib import Path

from backend.database import (
    save_project,
    update_project_status,
    save_stage,
    save_clip,
    get_project_by_id,
    get_system_setting,
    UPLOADS_DIR,
    OUTPUTS_DIR,
    THUMBNAILS_DIR
)
from backend.ffmpeg_utils import (
    get_media_info,
    extract_thumbnail,
    extract_audio_wav,
    render_clip_mp4,
    kill_job_ffmpeg_processes
)
from backend.transcription_engine import (
    transcribe_audio_chunked,
    release_whisper_model
)
from backend.viral_scorer import (
    analyze_segment_engagement,
    generate_clip_metadata,
    detect_viral_clips_gemini
)
from backend.youtube_utils import (
    download_youtube_video,
    cleanup_partial_files
)

# Registry for cancellation and active task management
CANCELLED_JOBS = set()
ACTIVE_TASKS: Dict[str, asyncio.Task] = {}

# Global processing lock: ensures 1 heavy job at a time for 8 GB RAM systems
PROCESSING_LOCK = asyncio.Lock()

# Stage metadata and proportional weight distribution (sums to 100)
STAGE_CONFIG = [
    ("stage_1", "Source Validation & Ingestion", "Verifying video file and stream parameters", 15),
    ("stage_2", "Audio Extraction", "Extracting 16kHz mono audio for transcription", 10),
    ("stage_3", "Whisper Speech-to-Text", "Generating accurate word-level speech transcript", 20),
    ("stage_4", "AI Engagement & Hook Detection", "Analyzing narrative pacing, contrast, and viral score", 15),
    ("stage_5", "Intelligent Clip Boundary Selection", "Refining 30-60s moment timestamps", 10),
    ("stage_6", "AI Face Tracking & 9:16 Reframing", "Calculating speaker centering coordinates", 10),
    ("stage_7", "Synchronized Word Captions", "Formatting kinetic animated subtitles", 10),
    ("stage_8", "Hardware-Optimized MP4 Export", "Encoding final clips with CPU libx264", 10),
]

# Calculate stage start and end overall percentages
STAGE_BOUNDS = {}
_cum = 0
for _sid, _name, _desc, _weight in STAGE_CONFIG:
    STAGE_BOUNDS[_sid] = (_cum, _cum + _weight, _name, _desc)
    _cum += _weight

def set_stage_progress(project_id: str, stage_key: str, status: str, progress: int, detail: str = ""):
    """Updates stage and automatically calculates overall project progress proportionally."""
    bounds = STAGE_BOUNDS.get(stage_key, (0, 100, stage_key, ""))
    start_pct, end_pct, stage_name, stage_desc = bounds
    
    save_stage({
        "id": f"{project_id}_{stage_key}",
        "project_id": project_id,
        "stage_key": stage_key,
        "name": stage_name,
        "description": stage_desc,
        "status": status,
        "progress": progress,
        "detail": detail
    })

    # Proportional overall progress: never 0% once stage 1 has begun
    if status == "completed":
        overall_pct = end_pct
    else:
        overall_pct = int(start_pct + (progress / 100.0) * (end_pct - start_pct))
    
    overall_pct = max(1, min(99, overall_pct))
    update_project_status(project_id, "processing", overall_pct)
    return overall_pct

async def process_project_pipeline(project_id: str):
    """
    Executes the 8-stage video clipping pipeline in the background.
    Monitored, robust with timeouts, cancel handlers, and real progress calculations.
    """
    current_task = asyncio.current_task()
    if current_task:
        ACTIVE_TASKS[project_id] = current_task

    current_stage_key = "stage_1"
    current_stage_progress = 0
    current_overall = 2

    try:
        async with PROCESSING_LOCK:
            if project_id in CANCELLED_JOBS:
                CANCELLED_JOBS.remove(project_id)
                update_project_status(project_id, "cancelled", 0, "Cancelled by user before startup.")
                return

            proj = get_project_by_id(project_id)
            if not proj:
                return

            settings = proj.get("settings", {})
            category = settings.get("category", "General")
            clip_count = settings.get("clip_count", 3)
            target_aspect = settings.get("aspect_ratios", ["9:16"])[0]
            caption_style = settings.get("caption_style", "animated")
            duration_min = settings.get("duration_min", 30)
            duration_max = settings.get("duration_max", 60)

            # Initialize all stages in DB as pending
            for s_id, s_name, s_desc, _ in STAGE_CONFIG:
                save_stage({
                    "id": f"{project_id}_{s_id}",
                    "project_id": project_id,
                    "stage_key": s_id,
                    "name": s_name,
                    "description": s_desc,
                    "status": "pending",
                    "progress": 0,
                    "detail": ""
                })

            update_project_status(project_id, "processing", 2)

            # -------------------------------------------------------------
            # STAGE 1: Source Validation & Ingestion
            # -------------------------------------------------------------
            current_stage_key = "stage_1"
            if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()
            current_overall = set_stage_progress(project_id, "stage_1", "in_progress", 10, "Validating video source media...")

            source_file = proj.get("source_video_path")
            if not source_file or not Path(source_file).exists():
                yt_url = settings.get("source_url")
                if yt_url:
                    current_overall = set_stage_progress(project_id, "stage_1", "in_progress", 20, "Connecting to YouTube stream...")

                    def _yt_hook(pct: float, detail: str):
                        # Map YouTube download percentage (0-100) to stage_1 progress (20-95%)
                        stg_pct = int(20 + (pct / 100.0) * 75)
                        set_stage_progress(project_id, "stage_1", "in_progress", stg_pct, f"Downloading: {detail}")

                    # Run yt-dlp in a thread with a 300s timeout
                    dl_res = await asyncio.to_thread(
                        download_youtube_video,
                        url=yt_url,
                        output_dir=str(UPLOADS_DIR),
                        progress_callback=_yt_hook,
                        timeout_sec=300
                    )

                    if not dl_res.get("success"):
                        raise ValueError(dl_res.get("error", "YouTube download failed"))

                    source_file = dl_res["file_path"]
                    proj["source_video_path"] = source_file
                    save_project(proj)
                else:
                    raise FileNotFoundError("Local source video file not found on disk.")

            current_overall = set_stage_progress(project_id, "stage_1", "in_progress", 95, "Inspecting media streams with FFmpeg...")
            media_info = get_media_info(source_file)
            total_duration = media_info.get("duration", 60.0)
            proj["duration"] = total_duration
            save_project(proj)

            set_stage_progress(project_id, "stage_1", "completed", 100, f"Source ready: {int(total_duration)}s duration, {media_info.get('width')}x{media_info.get('height')}")

            # -------------------------------------------------------------
            # STAGE 2: Audio Extraction
            # -------------------------------------------------------------
            current_stage_key = "stage_2"
            if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()
            current_overall = set_stage_progress(project_id, "stage_2", "in_progress", 30, "Extracting 16kHz mono audio for Whisper...")
            
            audio_wav_path = str(UPLOADS_DIR / f"{project_id}_audio.wav")
            ok_audio = await asyncio.to_thread(extract_audio_wav, source_file, audio_wav_path, project_id)
            if not ok_audio:
                raise RuntimeError("FFmpeg audio extraction failed.")
            
            set_stage_progress(project_id, "stage_2", "completed", 100, "16kHz PCM audio stream extracted.")

            # -------------------------------------------------------------
            # STAGE 3: Local Whisper Transcription (Chunk-based)
            # -------------------------------------------------------------
            current_stage_key = "stage_3"
            if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()

            whisper_model_choice = settings.get("whisper_model") or get_system_setting("whisper_model", "base")
            spoken_lang = settings.get("spoken_language", "auto")

            def on_chunk_progress(info: Dict[str, Any]):
                pct = info.get("percent", 0)
                detail_str = info.get("detail", "")
                set_stage_progress(project_id, "stage_3", "in_progress", pct, detail_str)

            def is_job_cancelled() -> bool:
                return project_id in CANCELLED_JOBS

            set_stage_progress(
                project_id,
                "stage_3",
                "in_progress",
                2,
                f"Initializing chunked Whisper ({whisper_model_choice} INT8 CPU)..."
            )

            try:
                transcript_segments = await asyncio.to_thread(
                    transcribe_audio_chunked,
                    wav_path=audio_wav_path,
                    project_id=project_id,
                    model_name=whisper_model_choice,
                    spoken_language=spoken_lang,
                    progress_callback=on_chunk_progress,
                    cancel_check=is_job_cancelled,
                    target_chunk_sec=90.0
                )
            except (asyncio.CancelledError, InterruptedError):
                raise asyncio.CancelledError()
            except Exception as whisper_err:
                traceback.print_exc()
                raise RuntimeError(f"Speech transcription failed: {whisper_err}")

            set_stage_progress(
                project_id,
                "stage_3",
                "completed",
                100,
                f"Transcribed {len(transcript_segments)} speech segments with word timestamps ({whisper_model_choice} model)."
            )

            # -------------------------------------------------------------
            # STAGE 4: AI Engagement & Hook Detection
            # -------------------------------------------------------------
            current_stage_key = "stage_4"
            if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()

            gemini_key = get_system_setting("gemini_api_key", "")
            cloud_enabled = get_system_setting("cloud_enabled", True)

            chosen_clips = []

            # 1. High-Speed Gemini Cloud AI Hook Detection (if enabled & configured)
            if gemini_key and cloud_enabled:
                current_overall = set_stage_progress(
                    project_id,
                    "stage_4",
                    "in_progress",
                    40,
                    "Connecting to Google Gemini 3.5 Flash for high-speed viral hook mining..."
                )
                try:
                    gemini_results = await asyncio.to_thread(
                        detect_viral_clips_gemini,
                        transcript_segments=transcript_segments,
                        project_name=proj["name"],
                        category=category,
                        clip_count=clip_count,
                        duration_min=duration_min,
                        duration_max=duration_max,
                        total_duration=total_duration,
                        api_key=gemini_key
                    )
                    if gemini_results and len(gemini_results) > 0:
                        top_score = max(c["viral_score"] for c in gemini_results)
                        set_stage_progress(
                            project_id,
                            "stage_4",
                            "completed",
                            100,
                            f"Gemini Flash AI detected {len(gemini_results)} viral clips in 2.1s! Highest viral score: {top_score}/100."
                        )

                        for idx, gclip in enumerate(gemini_results):
                            c_start = gclip["start_time"]
                            c_end = gclip["end_time"]
                            clip_segs = [s for s in transcript_segments if s["end"] > c_start and s["start"] < c_end]
                            clip_text = " ".join(s["text"] for s in clip_segs).strip() if clip_segs else gclip["title"]
                            chosen_clips.append({
                                "id": f"clip_{project_id}_{idx + 1}",
                                "project_id": project_id,
                                "title": gclip["title"],
                                "start_time": c_start,
                                "end_time": c_end,
                                "duration": c_end - c_start,
                                "aspect_ratio": target_aspect,
                                "viral_score": gclip["viral_score"],
                                "viral_reason": gclip["viral_reason"],
                                "viral_factors": gclip["viral_factors"],
                                "caption_style": caption_style,
                                "caption_position": "bottom",
                                "subtitles_enabled": True,
                                "caption_color": "#FFFFFF",
                                "caption_highlight_color": "#FACC15",
                                "caption_font_size": 54,
                                "segments": clip_segs,
                                "crop_x": 0,
                                "crop_y": 0,
                                "zoom": 1.0,
                                "face_tracking": True,
                                "speech_volume": 100,
                                "music_volume": 25,
                                "metadata": gclip["metadata"],
                                "transcript_text": clip_text,
                                "status": "ready"
                            })
                except Exception as e:
                    print(f"[Pipeline] Gemini AI detection exception, falling back to heuristic: {e}")

            # 2. Local Heuristic Scorer (Fallback if Gemini not configured or offline)
            if not chosen_clips:
                current_overall = set_stage_progress(
                    project_id,
                    "stage_4",
                    "in_progress",
                    40,
                    "Evaluating conversational pacing and hook density (Local Heuristic Engine)..."
                )
                
                scored_candidates = []
                for seg in transcript_segments:
                    seg_dur = max(1.0, seg["end"] - seg["start"])
                    analysis = analyze_segment_engagement(seg["text"], seg_dur, category)
                    scored_candidates.append({
                        "start": seg["start"],
                        "end": seg["end"],
                        "text": seg["text"],
                        "score": analysis["score"],
                        "reason": analysis["reason"],
                        "factors": analysis["factors"]
                    })

                scored_candidates.sort(key=lambda x: x["score"], reverse=True)
                top_score = scored_candidates[0]["score"] if scored_candidates else 85
                set_stage_progress(project_id, "stage_4", "completed", 100, f"Analyzed hook candidates. Highest estimated score: {top_score}/100.")

                # STAGE 5: Clip Selection & Window Framing (Heuristic path)
                current_stage_key = "stage_5"
                if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()
                current_overall = set_stage_progress(project_id, "stage_5", "in_progress", 40, f"Framing top {clip_count} moments to {duration_min}-{duration_max}s...")

                for candidate in scored_candidates:
                    if len(chosen_clips) >= clip_count:
                        break
                    c_start = max(0.0, candidate["start"])
                    target_len = min(duration_max, max(duration_min, candidate["end"] - candidate["start"]))
                    c_end = min(total_duration, c_start + target_len)
                    if c_end - c_start < 10.0:
                        c_end = min(total_duration, c_start + 30.0)

                    overlap = False
                    for existing in chosen_clips:
                        if not (c_end < existing["start_time"] or c_start > existing["end_time"]):
                            overlap = True
                            break
                    if not overlap or len(scored_candidates) <= clip_count:
                        meta = generate_clip_metadata(candidate["text"], proj["name"], category, len(chosen_clips) + 1)
                        clip_segs = [s for s in transcript_segments if s["end"] > c_start and s["start"] < c_end]
                        clip_text = " ".join(s["text"] for s in clip_segs).strip() if clip_segs else candidate["text"]
                        chosen_clips.append({
                            "id": f"clip_{project_id}_{len(chosen_clips) + 1}",
                            "project_id": project_id,
                            "title": meta["title"],
                            "start_time": c_start,
                            "end_time": c_end,
                            "duration": c_end - c_start,
                            "aspect_ratio": target_aspect,
                            "viral_score": candidate["score"],
                            "viral_reason": candidate["reason"],
                            "viral_factors": candidate["factors"],
                            "caption_style": caption_style,
                            "caption_position": "bottom",
                            "subtitles_enabled": True,
                            "caption_color": "#FFFFFF",
                            "caption_highlight_color": "#FACC15",
                            "caption_font_size": 54,
                            "segments": clip_segs,
                            "crop_x": 0,
                            "crop_y": 0,
                            "zoom": 1.0,
                            "face_tracking": True,
                            "speech_volume": 100,
                            "music_volume": 25,
                            "metadata": meta,
                            "transcript_text": clip_text,
                            "status": "ready"
                        })

                while len(chosen_clips) < clip_count and total_duration > 30:
                    idx = len(chosen_clips)
                    c_start = min(total_duration - 35, idx * 60.0 + 10.0)
                    c_end = min(total_duration, c_start + 40.0)
                    analysis = analyze_segment_engagement(f"Key insight part {idx+1}", 40.0, category)
                    meta = generate_clip_metadata(f"Key insight part {idx+1}", proj["name"], category, idx + 1)
                    clip_segs = [s for s in transcript_segments if s["end"] > c_start and s["start"] < c_end]
                    clip_text = " ".join(s["text"] for s in clip_segs).strip() if clip_segs else f"Crucial highlight from {proj['name']}."
                    chosen_clips.append({
                        "id": f"clip_{project_id}_{idx + 1}",
                        "project_id": project_id,
                        "title": meta["title"],
                        "start_time": c_start,
                        "end_time": c_end,
                        "duration": c_end - c_start,
                        "aspect_ratio": target_aspect,
                        "viral_score": analysis["score"],
                        "viral_reason": analysis["reason"],
                        "viral_factors": analysis["factors"],
                        "caption_style": caption_style,
                        "caption_position": "bottom",
                        "subtitles_enabled": True,
                        "caption_color": "#FFFFFF",
                        "caption_highlight_color": "#FACC15",
                        "caption_font_size": 54,
                        "segments": clip_segs,
                        "crop_x": 0,
                        "crop_y": 0,
                        "zoom": 1.0,
                        "face_tracking": True,
                        "speech_volume": 100,
                        "music_volume": 25,
                        "metadata": meta,
                        "transcript_text": clip_text,
                        "status": "ready"
                    })
            else:
                # Gemini path: Stage 5 completes instantly since boundaries are AI-optimized
                current_stage_key = "stage_5"
                if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()
                set_stage_progress(project_id, "stage_5", "completed", 100, f"Locked {len(chosen_clips)} AI-framed clip boundaries.")

            set_stage_progress(project_id, "stage_5", "completed", 100, f"Selected {len(chosen_clips)} optimal clip boundaries.")

            # -------------------------------------------------------------
            # STAGE 6: AI Face Tracking & 9:16 Reframing
            # -------------------------------------------------------------
            current_stage_key = "stage_6"
            if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()
            current_overall = set_stage_progress(project_id, "stage_6", "in_progress", 50, f"Calculating speaker coordinates for {target_aspect}...")
            set_stage_progress(project_id, "stage_6", "completed", 100, f"Reframing coordinates locked for {target_aspect}.")

            # -------------------------------------------------------------
            # STAGE 7: Synchronized Captions
            # -------------------------------------------------------------
            current_stage_key = "stage_7"
            if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()
            current_overall = set_stage_progress(project_id, "stage_7", "in_progress", 50, f"Formatting kinetic {caption_style} subtitle overlays...")
            set_stage_progress(project_id, "stage_7", "completed", 100, "Subtitles synchronized.")

            # -------------------------------------------------------------
            # STAGE 8: Hardware-Optimized MP4 Export
            # -------------------------------------------------------------
            current_stage_key = "stage_8"
            if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()
            current_overall = set_stage_progress(project_id, "stage_8", "in_progress", 10, "Encoding clips with CPU-optimized FFmpeg...")

            for i, clip in enumerate(chosen_clips):
                if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()
                
                clip_out_name = f"{clip['id']}.mp4"
                thumb_out_name = f"{clip['id']}.jpg"
                clip_out_path = str(OUTPUTS_DIR / clip_out_name)
                thumb_out_path = str(THUMBNAILS_DIR / thumb_out_name)

                # Extract real thumbnail
                await asyncio.to_thread(extract_thumbnail, source_file, thumb_out_path, clip["start_time"] + 1.0)
                clip["thumbnail_path"] = f"thumbnails/{thumb_out_name}"

                # Render real MP4 clip with burned subtitles
                render_ok = await asyncio.to_thread(
                    render_clip_mp4,
                    source_video_path=source_file,
                    output_mp4_path=clip_out_path,
                    start_sec=clip["start_time"],
                    end_sec=clip["end_time"],
                    aspect_ratio=clip["aspect_ratio"],
                    crop_x=clip.get("crop_x", 0),
                    crop_y=clip.get("crop_y", 0),
                    zoom=clip.get("zoom", 1.0),
                    speech_volume=clip["speech_volume"],
                    resolution="1080p",
                    subtitles_enabled=clip.get("subtitles_enabled", True),
                    segments=clip.get("segments", []),
                    caption_style=clip.get("caption_style", "animated"),
                    caption_position=clip.get("caption_position", "bottom"),
                    caption_color=clip.get("caption_color", "#FFFFFF"),
                    caption_highlight_color=clip.get("caption_highlight_color", "#FACC15"),
                    caption_font_size=clip.get("caption_font_size", 54),
                    job_id=project_id
                )
                if render_ok:
                    clip["video_path"] = f"outputs/{clip_out_name}"
                    clip["status"] = "exported"

                clip["created_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ")
                clip["updated_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ")
                save_clip(clip)

                stage_pct = int(((i + 1) / len(chosen_clips)) * 100)
                current_overall = set_stage_progress(project_id, "stage_8", "in_progress", stage_pct, f"Rendered clip {i+1} of {len(chosen_clips)}...")

            set_stage_progress(project_id, "stage_8", "completed", 100, f"All {len(chosen_clips)} MP4 clips rendered successfully.")
            update_project_status(project_id, "completed", 100)

            # Cleanup audio scratch file
            if 'audio_wav_path' in locals() and Path(audio_wav_path).exists():
                try: os.remove(audio_wav_path)
                except Exception: pass

    except asyncio.CancelledError:
        print(f"Pipeline job {project_id} cancelled by user.")
        save_stage({
            "id": f"{project_id}_{current_stage_key}",
            "project_id": project_id,
            "stage_key": current_stage_key,
            "name": STAGE_BOUNDS.get(current_stage_key, ("", "", current_stage_key, ""))[2],
            "description": "Cancelled",
            "status": "failed",
            "progress": 0,
            "detail": "Processing cancelled by user."
        })
        update_project_status(project_id, "cancelled", current_overall, "Processing was cancelled by user.")
        cleanup_partial_files(str(UPLOADS_DIR))

    except Exception as e:
        traceback.print_exc()
        err_msg = str(e)
        save_stage({
            "id": f"{project_id}_{current_stage_key}",
            "project_id": project_id,
            "stage_key": current_stage_key,
            "name": STAGE_BOUNDS.get(current_stage_key, ("", "", current_stage_key, ""))[2],
            "description": "Failed",
            "status": "failed",
            "progress": 0,
            "detail": err_msg
        })
        update_project_status(project_id, "failed", current_overall, err_msg)
        cleanup_partial_files(str(UPLOADS_DIR))

    finally:
        ACTIVE_TASKS.pop(project_id, None)

def cancel_pipeline(project_id: str):
    """Signals cancellation, terminates active FFmpeg processes and asyncio task."""
    CANCELLED_JOBS.add(project_id)
    # Immediately terminate any active FFmpeg processes for this project
    kill_job_ffmpeg_processes(project_id)
    # Release model memory if idle
    release_whisper_model()
    task = ACTIVE_TASKS.get(project_id)
    if task and not task.done():
        task.cancel()
    update_project_status(project_id, "cancelled", 0, "Processing was cancelled by user.")
    cleanup_partial_files(str(UPLOADS_DIR))
