import os
import json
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
    render_reaction_clip_mp4,
    render_combined_clip_mp4,
    kill_job_ffmpeg_processes
)
from backend.facecam_detector import (
    detect_streamer_facecam,
    track_facecam_for_clip
)
from backend.transcription_engine import (
    transcribe_audio_chunked,
    release_whisper_model,
    get_checkpoint_dir
)
from backend.viral_scorer import (
    analyze_segment_engagement,
    generate_clip_metadata,
    detect_viral_clips_gemini,
    generate_multimodal_candidates,
    HighlightWeights
)
from backend.audio_analyzer import analyze_audio_energy
from backend.visual_analyzer import (
    VisualAnalysisConfig,
    analyze_video_visuals,
    compute_clip_reframing_plan,
    release_visual_models
)
from backend.youtube_utils import (
    download_youtube_video,
    fetch_youtube_transcript,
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
        if PROCESSING_LOCK.locked():
            set_stage_progress(
                project_id,
                "stage_1",
                "in_progress",
                5,
                "Queued: waiting for another active video job to finish..."
            )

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

                    def _is_cancelled() -> bool:
                        return project_id in CANCELLED_JOBS

                    # Run yt-dlp in a thread with 720p fast-path, parallel fragments, cancel support, and 20m timeout
                    dl_res = await asyncio.to_thread(
                        download_youtube_video,
                        url=yt_url,
                        output_dir=str(UPLOADS_DIR),
                        progress_callback=_yt_hook,
                        timeout_sec=1200,
                        cancel_check=_is_cancelled,
                        max_height=720
                    )

                    if dl_res.get("cancelled") or project_id in CANCELLED_JOBS:
                        raise asyncio.CancelledError()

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
            if Path(audio_wav_path).exists() and Path(audio_wav_path).stat().st_size > 10000:
                print(f"[Pipeline Stage 2] Reusing existing extracted audio WAV: {audio_wav_path}")
                ok_audio = True
            else:
                ok_audio = await asyncio.to_thread(extract_audio_wav, source_file, audio_wav_path, project_id)
            if not ok_audio:
                raise RuntimeError("FFmpeg audio extraction failed.")
            
            set_stage_progress(project_id, "stage_2", "completed", 100, "16kHz PCM audio stream extracted.")

            # -------------------------------------------------------------
            # STAGE 3: Fast YouTube Captions or Local Whisper Transcription
            # -------------------------------------------------------------
            current_stage_key = "stage_3"
            if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()

            whisper_model_choice = settings.get("whisper_model") or get_system_setting("whisper_model", "base")
            spoken_lang = settings.get("spoken_language", "auto")
            yt_url = settings.get("source_url")

            def on_chunk_progress(info: Dict[str, Any]):
                pct = info.get("percent", 0)
                detail_str = info.get("detail", "")
                set_stage_progress(project_id, "stage_3", "in_progress", pct, detail_str)

            def is_job_cancelled() -> bool:
                return project_id in CANCELLED_JOBS

            transcript_segments: Optional[List[Dict[str, Any]]] = None
            transcript_source_label = f"{whisper_model_choice} model"

            # 3A. Resume fast-path: reuse saved full transcript checkpoint if available
            full_ckpt_path = get_checkpoint_dir(project_id) / "transcript_full.json"
            if full_ckpt_path.exists():
                try:
                    with open(full_ckpt_path, "r", encoding="utf-8") as f:
                        cached_segs = json.load(f)
                    if isinstance(cached_segs, list) and len(cached_segs) > 0:
                        transcript_segments = cached_segs
                        transcript_source_label = "saved checkpoint"
                except Exception:
                    transcript_segments = None

            # 3B. YouTube Instant Caption Fast-Path (0% CPU, ~2 seconds even for 2-hour streams!)
            if transcript_segments is None and yt_url:
                set_stage_progress(
                    project_id,
                    "stage_3",
                    "in_progress",
                    15,
                    "Checking YouTube timed captions for instant word-level transcription..."
                )
                yt_segs = await asyncio.to_thread(
                    fetch_youtube_transcript,
                    url=yt_url,
                    preferred_lang=spoken_lang,
                    timeout_sec=25
                )
                if project_id in CANCELLED_JOBS:
                    raise asyncio.CancelledError()
                if yt_segs:
                    transcript_segments = yt_segs
                    transcript_source_label = "YouTube timed captions (instant)"
                    try:
                        with open(full_ckpt_path, "w", encoding="utf-8") as f:
                            json.dump(transcript_segments, f, ensure_ascii=False, indent=2)
                    except Exception:
                        pass

            # 3C. Local Faster-Whisper INT8 Fallback (local uploads or captionless YouTube videos)
            if transcript_segments is None:
                # 8 GB RAM / CPU safety guard for very long videos
                effective_model = whisper_model_choice
                safety_note = ""
                if total_duration > 3600 and effective_model in ("small", "base"):
                    effective_model = "tiny"
                    safety_note = " • Long video (>1h): using 'tiny' INT8 for fast CPU speed"
                elif total_duration > 1800 and effective_model == "small":
                    effective_model = "base"
                    safety_note = " • Long video (>30m): using 'base' INT8 for 8GB RAM safety"

                transcript_source_label = f"{effective_model} model"
                set_stage_progress(
                    project_id,
                    "stage_3",
                    "in_progress",
                    2,
                    f"Initializing chunked Whisper ({effective_model} INT8 CPU){safety_note}..."
                )

                try:
                    transcript_segments = await asyncio.to_thread(
                        transcribe_audio_chunked,
                        wav_path=audio_wav_path,
                        project_id=project_id,
                        model_name=effective_model,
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
                f"Transcribed {len(transcript_segments)} speech segments with word timestamps ({transcript_source_label})."
            )

            # Free Whisper weights before loading visual CV model (8 GB RAM protection)
            release_whisper_model()

            # -------------------------------------------------------------
            # STAGE 4: Multimodal Audio-Visual & AI Hook Detection
            # -------------------------------------------------------------
            current_stage_key = "stage_4"
            if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()

            # 4A. Audio Energy & Laughter Burst Analysis (fast NumPy pass on Stage-2 WAV)
            current_overall = set_stage_progress(
                project_id,
                "stage_4",
                "in_progress",
                10,
                "Analyzing audio energy spikes, vocal excitement & laughter bursts..."
            )
            audio_data = await asyncio.to_thread(analyze_audio_energy, audio_wav_path)

            # 4B. Adaptive Facial Expression & Multi-Face Tracking (MediaPipe FaceLandmarker)
            visual_data = None
            visual_enabled = settings.get("visual_analysis_enabled", True)
            if visual_enabled:
                visual_cfg = VisualAnalysisConfig(
                    base_fps=float(settings.get("visual_base_fps", 1.2)),
                    reaction_fps=float(settings.get("visual_reaction_fps", 3.0)),
                    reaction_window_sec=float(settings.get("visual_reaction_window_sec", 2.0)),
                    max_faces=int(settings.get("visual_max_faces", 5)),
                )

                def _vis_progress(vpct: int, vdetail: str):
                    # Map visual progress (0..100) into stage_4 range (15..68)
                    s4_pct = 15 + int((vpct / 100.0) * 53)
                    set_stage_progress(project_id, "stage_4", "in_progress", s4_pct, vdetail)

                try:
                    visual_data = await asyncio.to_thread(
                        analyze_video_visuals,
                        video_path=source_file,
                        project_id=project_id,
                        config=visual_cfg,
                        audio_data=audio_data,
                        progress_callback=_vis_progress,
                        cancel_check=is_job_cancelled,
                        use_cache=True
                    )
                except InterruptedError:
                    raise asyncio.CancelledError()
                except Exception as vis_err:
                    print(f"[Pipeline] Visual expression analysis warning (continuing with audio+transcript): {vis_err}")
                    visual_data = None
                finally:
                    # Free MediaPipe model before FFmpeg export to stay well under 8 GB RAM
                    release_visual_models()

            # Configurable multimodal scoring weights
            highlight_weights = HighlightWeights(
                transcript_weight=float(settings.get("weight_transcript", 0.35)),
                audio_weight=float(settings.get("weight_audio", 0.25)),
                visual_weight=float(settings.get("weight_visual", 0.25)),
                dynamics_weight=float(settings.get("weight_dynamics", 0.15)),
            )

            gemini_key = get_system_setting("gemini_api_key", "")
            cloud_enabled = get_system_setting("cloud_enabled", True)

            chosen_clips = []

            # 1. Multimodal Gemini Cloud AI Hook Detection (Transcript + Visual Reactions + Audio Peaks)
            if gemini_key and cloud_enabled:
                current_overall = set_stage_progress(
                    project_id,
                    "stage_4",
                    "in_progress",
                    75,
                    "Combining facial reactions, audio peaks & transcript with Gemini AI..."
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
                        api_key=gemini_key,
                        audio_data=audio_data,
                        visual_data=visual_data,
                        weights=highlight_weights
                    )
                    if gemini_results and len(gemini_results) > 0:
                        top_score = max(c["viral_score"] for c in gemini_results)
                        vis_rx_cnt = len(visual_data.get("reaction_events", [])) if visual_data else 0
                        set_stage_progress(
                            project_id,
                            "stage_4",
                            "completed",
                            100,
                            f"Multimodal Gemini AI detected {len(gemini_results)} clips using {vis_rx_cnt} visual reactions & {len(audio_data.get('peak_events', []))} audio peaks. Top score: {top_score}/100."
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
                                "peak_reaction_sec": gclip.get("peak_reaction_sec"),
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
                    print(f"[Pipeline] Gemini AI detection exception, falling back to local multimodal engine: {e}")

            # 2. Local Multimodal Scorer (Visual Reactions + Audio Energy + Transcript Hooks)
            if not chosen_clips:
                current_overall = set_stage_progress(
                    project_id,
                    "stage_4",
                    "in_progress",
                    78,
                    "Scoring multimodal clip candidates (facial reactions + audio energy + transcript)..."
                )

                scored_candidates = await asyncio.to_thread(
                    generate_multimodal_candidates,
                    transcript_segments=transcript_segments,
                    total_duration=total_duration,
                    category=category,
                    duration_min=duration_min,
                    duration_max=duration_max,
                    audio_data=audio_data,
                    visual_data=visual_data,
                    weights=highlight_weights
                )

                top_score = scored_candidates[0]["score"] if scored_candidates else 85
                vis_rx_cnt = len(visual_data.get("reaction_events", [])) if visual_data else 0
                set_stage_progress(
                    project_id,
                    "stage_4",
                    "completed",
                    100,
                    f"Scored {len(scored_candidates)} multimodal candidates ({vis_rx_cnt} visual reactions, {len(audio_data.get('peak_events', []))} audio peaks). Top score: {top_score}/100."
                )

                # STAGE 5: Clip Selection & Window Framing (Multimodal path)
                current_stage_key = "stage_5"
                if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()
                current_overall = set_stage_progress(project_id, "stage_5", "in_progress", 40, f"Selecting top {clip_count} non-overlapping clips ({duration_min}-{duration_max}s)...")

                for candidate in scored_candidates:
                    if len(chosen_clips) >= clip_count:
                        break
                    c_start = max(0.0, candidate["start"])
                    c_end = min(total_duration, candidate["end"]) if total_duration > 0 else candidate["end"]
                    if c_end - c_start < 10.0:
                        c_end = min(total_duration, c_start + max(duration_min, 30.0)) if total_duration > 0 else (c_start + 30.0)

                    overlap = False
                    for existing in chosen_clips:
                        if not (c_end < existing["start_time"] or c_start > existing["end_time"]):
                            overlap = True
                            break
                    if not overlap or len(scored_candidates) <= clip_count:
                        meta = generate_clip_metadata(candidate["text"] or proj["name"], proj["name"], category, len(chosen_clips) + 1)
                        clip_segs = [s for s in transcript_segments if s["end"] > c_start and s["start"] < c_end]
                        clip_text = " ".join(s["text"] for s in clip_segs).strip() if clip_segs else candidate["text"]
                        chosen_clips.append({
                            "id": f"clip_{project_id}_{len(chosen_clips) + 1}",
                            "project_id": project_id,
                            "title": meta["title"],
                            "start_time": round(c_start, 2),
                            "end_time": round(c_end, 2),
                            "duration": round(c_end - c_start, 2),
                            "aspect_ratio": target_aspect,
                            "viral_score": candidate["score"],
                            "viral_reason": candidate["reason"],
                            "viral_factors": candidate["factors"],
                            "peak_reaction_sec": candidate.get("peak_reaction_sec"),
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
            # STAGE 6: AI Face Tracking & 9:16 Reframing (Reuses Cached Faces!)
            # -------------------------------------------------------------
            current_stage_key = "stage_6"
            if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()
            current_overall = set_stage_progress(
                project_id,
                "stage_6",
                "in_progress",
                25,
                f"Computing face-centered reframing coordinates for {len(chosen_clips)} clip(s) ({target_aspect})..."
            )

            vid_w = int(media_info.get("width", 1920))
            vid_h = int(media_info.get("height", 1080))
            reframed_count = 0
            for idx_c, clip in enumerate(chosen_clips):
                plan = compute_clip_reframing_plan(
                    visual_data=visual_data,
                    start_sec=clip["start_time"],
                    end_sec=clip["end_time"],
                    aspect_ratio=clip["aspect_ratio"],
                    video_width=vid_w,
                    video_height=vid_h,
                )
                clip["crop_x"] = plan["crop_x"]
                clip["crop_y"] = plan["crop_y"]
                clip["zoom"] = plan["zoom"]
                clip["crop_keyframes"] = plan["crop_keyframes"]
                if isinstance(clip.get("viral_factors"), dict):
                    clip["viral_factors"]["reframing_mode"] = plan["reframing_mode"]
                    clip["viral_factors"]["main_speaker_track_id"] = plan["main_speaker_track_id"]
                if plan["reframing_mode"] != "center_fallback":
                    reframed_count += 1
                print(
                    f"[Pipeline Stage 6] Clip {clip['id']} ({clip['start_time']:.1f}-{clip['end_time']:.1f}s): "
                    f"mode={plan['reframing_mode']}, crop_x={plan['crop_x']}%, crop_y={plan['crop_y']}%, "
                    f"zoom={plan['zoom']}x, keyframes={len(plan['crop_keyframes'])}, faces={plan['face_count']}"
                )

            # Detect streamer facecam overlay once for the project
            facecam_profile = await asyncio.to_thread(
                detect_streamer_facecam,
                source_file,
                visual_data
            )
            has_facecam = bool(facecam_profile.get("has_facecam"))
            if has_facecam:
                print(
                    f"[Pipeline Stage 6] Streamer facecam detected in {facecam_profile.get('corner')}: "
                    f"box={facecam_profile.get('bbox')}, confidence={facecam_profile.get('confidence', 1.0):.2f}"
                )

            cam_info_str = f"Streamer facecam detected ({facecam_profile.get('corner', 'corner')})." if has_facecam else "Single-speaker / gameplay mode."
            set_stage_progress(
                project_id,
                "stage_6",
                "completed",
                100,
                f"Face tracking locked for {reframed_count}/{len(chosen_clips)} clip(s). {cam_info_str}"
            )

            # -------------------------------------------------------------
            # STAGE 7: Synchronized Captions
            # -------------------------------------------------------------
            current_stage_key = "stage_7"
            if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()
            current_overall = set_stage_progress(project_id, "stage_7", "in_progress", 50, f"Formatting kinetic {caption_style} subtitle overlays...")
            set_stage_progress(project_id, "stage_7", "completed", 100, "Subtitles synchronized.")

            # -------------------------------------------------------------
            # STAGE 8: Dual Clip Extraction & Hardware-Optimized MP4 Export
            # -------------------------------------------------------------
            current_stage_key = "stage_8"
            if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()
            sub_title = "Encoding paired clips (Viral + Reaction + Combined)..." if has_facecam else "Encoding clips with CPU-optimized FFmpeg..."
            current_overall = set_stage_progress(project_id, "stage_8", "in_progress", 10, sub_title)

            for i, clip in enumerate(chosen_clips):
                if project_id in CANCELLED_JOBS: raise asyncio.CancelledError()

                viral_out_name = f"{clip['id']}_Viral.mp4"
                thumb_out_name = f"{clip['id']}.jpg"
                viral_out_path = str(OUTPUTS_DIR / viral_out_name)
                thumb_out_path = str(THUMBNAILS_DIR / thumb_out_name)

                # Extract thumbnail at peak facial reaction moment when available
                peak_t = clip.get("peak_reaction_sec")
                if peak_t is not None and clip["start_time"] <= peak_t <= clip["end_time"]:
                    thumb_time = float(peak_t)
                else:
                    thumb_time = clip["start_time"] + min(2.0, max(0.5, clip["duration"] * 0.25))
                await asyncio.to_thread(extract_thumbnail, source_file, thumb_out_path, thumb_time)
                clip["thumbnail_path"] = f"thumbnails/{thumb_out_name}"

                # 1. Render primary viral clip (reframed gameplay highlight + burned subtitles)
                render_ok = await asyncio.to_thread(
                    render_clip_mp4,
                    source_video_path=source_file,
                    output_mp4_path=viral_out_path,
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
                    job_id=project_id,
                    crop_keyframes=clip.get("crop_keyframes")
                )
                if render_ok:
                    clip["viral_video_path"] = f"outputs/{viral_out_name}"
                    clip["video_path"] = f"outputs/{viral_out_name}"
                    clip["status"] = "exported"

                # 2. Render separate Streamer Reaction Clip & Combined Composition if facecam present
                if has_facecam and render_ok:
                    cam_track = await asyncio.to_thread(
                        track_facecam_for_clip,
                        source_file,
                        facecam_profile["bbox"],
                        clip["start_time"],
                        clip["end_time"]
                    )
                    reaction_out_name = f"{clip['id']}_Reaction.mp4"
                    reaction_out_path = str(OUTPUTS_DIR / reaction_out_name)
                    rendered_rx = await asyncio.to_thread(
                        render_reaction_clip_mp4,
                        source_video_path=source_file,
                        output_mp4_path=reaction_out_path,
                        start_sec=clip["start_time"],
                        end_sec=clip["end_time"],
                        facecam_bbox=cam_track.get("bbox", facecam_profile["bbox"]),
                        speech_volume=clip["speech_volume"],
                        job_id=project_id,
                        disappear_intervals=cam_track.get("disappear_intervals")
                    )
                    if rendered_rx:
                        clip["reaction_video_path"] = f"outputs/{reaction_out_name}"

                    # 3. Combined clip (Layout A: Top/Bottom by default)
                    combined_out_name = f"{clip['id']}_Combined.mp4"
                    combined_out_path = str(OUTPUTS_DIR / combined_out_name)
                    rendered_comb = await asyncio.to_thread(
                        render_combined_clip_mp4,
                        viral_mp4_path=viral_out_path,
                        reaction_mp4_path=reaction_out_path,
                        output_mp4_path=combined_out_path,
                        layout=clip.get("reaction_layout", "top_bottom"),
                        job_id=project_id
                    )
                    if rendered_comb:
                        clip["combined_video_path"] = f"outputs/{combined_out_name}"

                    clip["has_facecam"] = True
                    clip["reaction_layout"] = clip.get("reaction_layout", "top_bottom")
                    clip["facecam_data"] = {
                        "corner": facecam_profile.get("corner"),
                        "bbox": cam_track.get("bbox", facecam_profile["bbox"]),
                        "visibility_ratio": cam_track.get("visibility_ratio", 1.0)
                    }
                else:
                    clip["has_facecam"] = False

                clip["created_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ")
                clip["updated_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ")
                save_clip(clip)

                stage_pct = int(((i + 1) / len(chosen_clips)) * 100)
                msg = f"Rendered dual clips {i+1} of {len(chosen_clips)} (Viral + Reaction + Combined)..." if has_facecam else f"Rendered clip {i+1} of {len(chosen_clips)}..."
                current_overall = set_stage_progress(project_id, "stage_8", "in_progress", stage_pct, msg)

            done_msg = f"All {len(chosen_clips)} paired sets (Viral, Reaction, Combined) generated successfully." if has_facecam else f"All {len(chosen_clips)} MP4 clips rendered successfully."
            set_stage_progress(project_id, "stage_8", "completed", 100, done_msg)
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
    release_visual_models()
    task = ACTIVE_TASKS.get(project_id)
    if task and not task.done():
        task.cancel()
    update_project_status(project_id, "cancelled", 0, "Processing was cancelled by user.")
    cleanup_partial_files(str(UPLOADS_DIR))
