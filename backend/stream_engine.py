"""
Live-Stream Ingestion & Rolling Highlight Mining Engine for Shortify.
Supports continuous ingestion from YouTube Live, Twitch, RTMP, and direct streams.
Features:
- Subprocess-based stream capture with zero-transcoding segmenting (-c copy).
- Rolling 60-90s segment generation.
- Real-time rolling highlight mining (Whisper Speech-to-Text + Gemini 3.5 Flash-Lite).
- Auto-reconnection with exponential backoff.
- Resource-aware concurrency (throttles heavy AI when CPU/RAM is strained).
- Creator-friendly folder organization: Shortify/{Platform}/{Channel}/{Stream}/clips/
"""

import os
import re
import sys
import time
import json
import uuid
import shutil
import asyncio
import logging
import subprocess
from pathlib import Path
from typing import Dict, Any, Optional, List

from backend.database import (
    STREAMS_DIR,
    BASE_DIR,
    OUTPUTS_DIR,
    THUMBNAILS_DIR,
    save_live_stream,
    get_live_stream_by_id,
    get_all_live_streams,
    update_live_stream_status,
    save_clip,
    add_notification,
    get_all_system_settings
)
from backend.ffmpeg_utils import (
    get_ffmpeg_binary,
    get_ffprobe_binary,
    render_clip_mp4,
    render_reaction_clip_mp4,
    render_combined_clip_mp4,
    extract_thumbnail,
    get_media_info
)
from backend.facecam_detector import (
    detect_streamer_facecam,
    track_facecam_for_clip
)
from backend.telemetry import get_system_telemetry

logger = logging.getLogger("stream_engine")
logger.setLevel(logging.INFO)

# Global root for organized creator clips
SHORTIFY_MEDIA_ROOT = BASE_DIR / "Shortify"

# Serialize rolling segment AI mining (1 at a time) to protect 8 GB RAM systems
_SEGMENT_AI_LOCK: Optional[asyncio.Lock] = None


def _get_segment_ai_lock() -> asyncio.Lock:
    global _SEGMENT_AI_LOCK
    if _SEGMENT_AI_LOCK is None:
        _SEGMENT_AI_LOCK = asyncio.Lock()
    return _SEGMENT_AI_LOCK

def sanitize_folder_name(name: str) -> str:
    """Cleans a string to be safe for Windows file paths."""
    cleaned = re.sub(r'[\\/*?:"<>|]', "", name).strip()
    return cleaned if cleaned else "General"

class StreamMonitorJob:
    """Manages the lifecycle of a single live stream ingestion process."""
    def __init__(
        self,
        stream_id: str,
        title: str,
        platform: str,
        stream_url: str,
        channel_name: str = "Creator",
        segment_duration: int = 60,
        aspect_ratio: str = "9:16",
        auto_clip: bool = True
    ):
        self.stream_id = stream_id
        self.title = title
        self.platform = platform
        self.stream_url = stream_url
        self.channel_name = channel_name
        self.segment_duration = segment_duration
        self.aspect_ratio = aspect_ratio
        self.auto_clip = auto_clip
        
        self.status = "initializing"
        self.reconnect_count = 0
        self.max_retries = 5
        self.segments_processed = 0
        self.clips_generated = 0
        self.stop_requested = False
        
        # Working paths
        self.stream_dir = STREAMS_DIR / stream_id
        self.segments_dir = self.stream_dir / "segments"
        self.segments_dir.mkdir(parents=True, exist_ok=True)
        
        # Creator-friendly final output path:
        # Shortify/{Platform}/{Channel}/{Stream_Title}/clips/
        self.export_clips_dir = (
            SHORTIFY_MEDIA_ROOT
            / sanitize_folder_name(self.platform)
            / sanitize_folder_name(self.channel_name)
            / sanitize_folder_name(self.title)
            / "clips"
        )
        self.export_clips_dir.mkdir(parents=True, exist_ok=True)
        
        self.ffmpeg_proc: Optional[subprocess.Popen] = None
        self._ffmpeg_log_file = None
        self._initial_resolved_inputs: Optional[List[str]] = None
        self._monitor_task: Optional[asyncio.Task] = None
        self._processed_segments: set = set()
        self.cached_facecam_profile: Optional[Dict[str, Any]] = None

    def resolve_stream_input(self) -> List[str]:
        """
        Resolves stream input URL(s).
        - For direct RTMP, RTSP, .m3u8, or local files: returns [url].
        - For YouTube Live and Twitch: uses yt-dlp (with Node.js runtime enabled)
          and supports BOTH single muxed HLS streams ([url]) AND split HLS
          video-only + audio-only streams ([video_url, audio_url]).
        """
        url = self.stream_url.strip()
        lower_url = url.lower()

        # Direct RTMP, RTSP, or local test file
        if url.startswith("rtmp://") or url.startswith("rtmps://") or url.startswith("rtsp://") or os.path.exists(url):
            return [url]

        # Direct m3u8 playlist
        if ".m3u8" in lower_url:
            return [url]

        # YouTube: If user supplied a channel URL without /live or /watch, append /live
        if ("youtube.com/" in lower_url or "youtu.be/" in lower_url):
            if not ("/watch" in lower_url or "/live" in lower_url):
                url = url.rstrip("/") + "/live"

        # YouTube Live or Twitch: Use yt-dlp to extract single or split HLS manifest URL(s)
        try:
            import yt_dlp
            node_path = shutil.which("node") or r"C:\Program Files\nodejs\node.exe"
            js_runtimes = {"node": {"path": node_path}} if os.path.exists(node_path) else {"node": {}}
            ydl_opts = {
                "quiet": True,
                "no_warnings": True,
                "noplaylist": True,
                "js_runtimes": js_runtimes,
                "extractor_args": {
                    "youtube": {
                        "player_client": ["android", "ios", "web", "mweb"]
                    }
                },
                # Do NOT specify a rigid format here so extract_info retrieves all available formats cleanly
            }
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(url, download=False)
                if not info:
                    raise ValueError("Could not retrieve live stream metadata.")

                if info.get("channel"):
                    self.channel_name = info.get("channel")

                formats = info.get("formats") or []

                # 1. Check split requested formats if available
                req_formats = info.get("requested_formats") or []
                if len(req_formats) >= 2:
                    v_url = req_formats[0].get("url")
                    a_url = req_formats[1].get("url")
                    if v_url and a_url:
                        return [v_url, a_url]

                # 2. Check for muxed stream with both video and audio (prefer 1080p Full HD quality)
                muxed = [
                    f for f in formats
                    if f.get("url") and f.get("vcodec") not in (None, "none") and f.get("acodec") not in (None, "none")
                ]
                if muxed:
                    muxed.sort(key=lambda f: (f.get("height") or 0) if (f.get("height") or 0) <= 1080 else 0, reverse=True)
                    return [muxed[0]["url"]]

                # 3. Check for separate video-only and audio-only streams (YouTube HLS / DASH standard in 1080p Full HD)
                vid_only = [f for f in formats if f.get("url") and f.get("vcodec") not in (None, "none")]
                aud_only = [f for f in formats if f.get("url") and f.get("acodec") not in (None, "none") and f.get("vcodec") in (None, "none")]
                if vid_only and aud_only:
                    vid_hd = [f for f in vid_only if (f.get("height") or 0) <= 1080] or vid_only
                    vid_hd.sort(key=lambda f: f.get("height") or 0, reverse=True)
                    aud_only.sort(key=lambda f: f.get("abr") or f.get("tbr") or 0, reverse=True)
                    return [vid_hd[0]["url"], aud_only[0]["url"]]

                # 4. Check single manifest URL fallback
                manifest_url = info.get("url")
                if manifest_url:
                    return [manifest_url]

                if vid_only:
                    vid_only.sort(key=lambda f: f.get("height") or 0, reverse=True)
                    return [vid_only[0]["url"]]

                if info.get("is_live") is False or info.get("live_status") == "was_live":
                    raise ValueError("This live broadcast has ended. To create viral clips from this stream recording, please use the 'Create Clips' page.")
                raise ValueError("No playable video/audio stream formats were returned by the platform.")

        except ValueError:
            raise
        except Exception as e:
            err_str = str(e)
            if "This live event will begin" in err_str:
                msg = err_str.split("ERROR:")[-1].strip()
                raise ValueError(f"Broadcast not started: {msg}")
            elif "is offline" in err_str or "not live" in err_str:
                raise ValueError("This channel or stream is currently offline.")
            elif "HTTP Error 404" in err_str:
                raise ValueError("Stream or channel not found. Please verify the URL.")
            else:
                logger.warning(f"Could not resolve live stream manifest via yt-dlp: {e}")
                clean_msg = err_str.split("ERROR:")[-1].strip() if "ERROR:" in err_str else err_str
                raise ValueError(f"Unable to access live stream: {clean_msg}")

    async def run(self):
        """Main lifecycle loop with auto-reconnection and rolling highlight detection."""
        self.status = "connecting"
        update_live_stream_status(self.stream_id, self.status)

        while not self.stop_requested and self.reconnect_count <= self.max_retries:
            try:
                if self._initial_resolved_inputs:
                    resolved_inputs = self._initial_resolved_inputs
                    self._initial_resolved_inputs = None
                else:
                    loop = asyncio.get_running_loop()
                    resolved_inputs = await loop.run_in_executor(None, self.resolve_stream_input)

                logger.info(
                    f"Connecting to stream [{self.title}] ({len(resolved_inputs)} input stream(s)) -> "
                    f"{resolved_inputs[0][:60]}..."
                )

                # Start FFmpeg segmenter process (zero-copy segmenting: -c copy)
                ffmpeg_bin = get_ffmpeg_binary()
                segment_template = str(self.segments_dir / "seg_%05d.mp4")

                is_local = len(resolved_inputs) == 1 and os.path.exists(resolved_inputs[0])
                cmd = [ffmpeg_bin, "-y", "-loglevel", "warning"]

                if is_local:
                    cmd.extend(["-re", "-i", resolved_inputs[0]])
                elif len(resolved_inputs) >= 2:
                    # Split video-only + audio-only HLS streams (YouTube Live standard)
                    for inp_url in resolved_inputs[:2]:
                        if inp_url.startswith("http://") or inp_url.startswith("https://"):
                            cmd.extend([
                                "-reconnect", "1",
                                "-reconnect_streamed", "1",
                                "-reconnect_delay_max", "5",
                            ])
                        cmd.extend(["-i", inp_url])
                    cmd.extend(["-map", "0:v:0", "-map", "1:a:0"])
                else:
                    inp_url = resolved_inputs[0]
                    if inp_url.startswith("http://") or inp_url.startswith("https://"):
                        cmd.extend([
                            "-reconnect", "1",
                            "-reconnect_streamed", "1",
                            "-reconnect_delay_max", "5",
                        ])
                    cmd.extend(["-i", inp_url])

                cmd.extend([
                    "-c", "copy",
                    "-f", "segment",
                    "-segment_time", str(self.segment_duration),
                    "-segment_format", "mp4",
                    "-reset_timestamps", "1",
                    segment_template
                ])

                ffmpeg_log_path = self.stream_dir / "ffmpeg.log"
                self._ffmpeg_log_file = open(ffmpeg_log_path, "a", encoding="utf-8", errors="ignore")
                logger.info(f"Starting FFmpeg stream segmenter for [{self.title}] -> {segment_template}")
                self.ffmpeg_proc = subprocess.Popen(
                    cmd,
                    stdout=subprocess.DEVNULL,
                    stderr=self._ffmpeg_log_file
                )

                self.status = "live"
                update_live_stream_status(self.stream_id, self.status)
                add_notification(
                    "Live Stream Started",
                    f"Live stream '{self.title}' is now actively monitoring and recording.",
                    "success",
                    f"/streams/{self.stream_id}"
                )

                # Segment watcher loop
                while not self.stop_requested:
                    # Check if FFmpeg process crashed or stopped
                    retcode = self.ffmpeg_proc.poll()
                    if retcode is not None:
                        logger.warning(f"FFmpeg segmenter exited with code {retcode}")
                        break

                    # Scan for newly finalized segments
                    await self._scan_and_process_segments()
                    await asyncio.sleep(4)

            except Exception as e:
                logger.error(f"Error in stream loop for [{self.title}]: {e}")

            if self.stop_requested:
                break

            # Reconnection logic with exponential backoff
            self.reconnect_count += 1
            if self.reconnect_count <= self.max_retries:
                backoff_sec = min(30, 5 * (2 ** (self.reconnect_count - 1)))
                self.status = "reconnecting"
                update_live_stream_status(self.stream_id, self.status)
                add_notification(
                    "Stream Reconnecting",
                    f"Stream '{self.title}' disconnected. Reconnecting in {backoff_sec}s (Attempt {self.reconnect_count}/{self.max_retries})...",
                    "warning",
                    f"/streams/{self.stream_id}"
                )
                logger.info(f"Stream dropped. Sleeping {backoff_sec}s before retry #{self.reconnect_count}...")
                await asyncio.sleep(backoff_sec)
            else:
                self.status = "error"
                update_live_stream_status(self.stream_id, self.status)
                add_notification(
                    "Stream Connection Lost",
                    f"Live stream '{self.title}' connection lost after {self.max_retries} attempts.",
                    "error",
                    f"/streams/{self.stream_id}"
                )

        if self.stop_requested:
            if self._ffmpeg_log_file:
                try:
                    self._ffmpeg_log_file.close()
                except Exception:
                    pass
                self._ffmpeg_log_file = None
            self.status = "stopped"
            update_live_stream_status(self.stream_id, self.status)
            add_notification(
                "Live Stream Stopped",
                f"Live stream '{self.title}' monitoring stopped. {self.clips_generated} clips generated.",
                "info",
                f"/streams/{self.stream_id}"
            )

    async def _scan_and_process_segments(self):
        """Finds completed segments and triggers rolling AI highlight mining."""
        seg_files = sorted(list(self.segments_dir.glob("seg_*.mp4")))
        # If there are N segments, files 0 through N-2 are fully finalized.
        # The latest segment (last one) is actively being written by FFmpeg.
        if len(seg_files) < 2:
            return

        completed = seg_files[:-1]
        for seg_file in completed:
            seg_name = seg_file.name
            if seg_name in self._processed_segments:
                continue

            self._processed_segments.add(seg_name)
            self.segments_processed += 1

            if self.auto_clip:
                # Process this segment through rolling highlight mining
                asyncio.create_task(self._process_single_segment(seg_file))

    async def _process_single_segment(self, seg_file: Path):
        """
        Extracts audio, transcribes via Faster-Whisper tiny INT8, runs audio-energy
        and lightweight visual reaction/face-tracking analysis, scores highlights
        (Gemini + Local Multimodal fallback), and renders a face-centered 9:16 clip
        with burned captions into Shortify/{Platform}/{Channel}/{Stream}/clips/.
        """
        audio_path = str(seg_file.with_suffix(".wav"))
        seg_key = f"{self.stream_id}_{seg_file.stem}"
        try:
            async with _get_segment_ai_lock():
                if self.stop_requested or not seg_file.exists() or seg_file.stat().st_size < 50_000:
                    return

                logger.info(f"[LiveMiner] Analyzing rolling segment: {seg_file.name} ({self.title})")

                # Resource Check: Throttle briefly if system RAM is dangerously high
                telemetry = get_system_telemetry()
                if telemetry.get("throttling_recommended", False):
                    logger.warning("[LiveMiner] High RAM detected; pausing 5s before mining segment.")
                    await asyncio.sleep(5)

                # 1. Extract 16kHz mono PCM audio off the event loop
                ffmpeg_bin = get_ffmpeg_binary()
                extract_cmd = [
                    ffmpeg_bin, "-y", "-loglevel", "error",
                    "-i", str(seg_file),
                    "-vn", "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le",
                    audio_path
                ]
                await asyncio.to_thread(
                    subprocess.run, extract_cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE
                )
                if not os.path.exists(audio_path) or os.path.getsize(audio_path) < 4000:
                    logger.warning(f"[LiveMiner] Could not extract audio from {seg_file.name}")
                    return

                media_info = await asyncio.to_thread(get_media_info, str(seg_file))
                seg_duration = float(media_info.get("duration") or self.segment_duration or 60.0)
                vid_w = int(media_info.get("width") or 1280)
                vid_h = int(media_info.get("height") or 720)

                # 2. Fast transcription using Faster-Whisper tiny INT8 (correct signature!)
                from backend.transcription_engine import transcribe_audio_chunked, release_whisper_model
                segments = await asyncio.to_thread(
                    transcribe_audio_chunked,
                    wav_path=audio_path,
                    project_id=seg_key,
                    model_name="tiny",
                    spoken_language="auto",
                    target_chunk_sec=float(max(60, self.segment_duration))
                )
                release_whisper_model()

                full_text = " ".join(s.get("text", "") for s in (segments or [])).strip()

                # 3. Fast audio-energy & lightweight visual expression/face scan
                from backend.audio_analyzer import analyze_audio_energy
                from backend.visual_analyzer import (
                    VisualAnalysisConfig,
                    analyze_video_visuals,
                    compute_clip_reframing_plan,
                    release_visual_models
                )
                audio_data = await asyncio.to_thread(analyze_audio_energy, audio_path)

                visual_data = None
                try:
                    live_vis_cfg = VisualAnalysisConfig(
                        base_fps=0.8,
                        enable_adaptive_refinement=False,
                        inference_width=480,
                        max_faces=4,
                        max_coarse_frames=60
                    )
                    visual_data = await asyncio.to_thread(
                        analyze_video_visuals,
                        video_path=str(seg_file),
                        project_id=None,  # No disk cache bloat for rolling temp segments
                        config=live_vis_cfg,
                        audio_data=audio_data,
                        use_cache=False
                    )
                except Exception as vis_err:
                    logger.warning(f"[LiveMiner] Visual scan skipped for {seg_file.name}: {vis_err}")
                finally:
                    release_visual_models()

                if not full_text and not (audio_data.get("peak_events") or (visual_data and visual_data.get("reaction_events"))):
                    logger.info(f"[LiveMiner] Skipping silent/inactive segment {seg_file.name}")
                    return

                # 4. Multimodal highlight detection: Gemini Cloud AI + Local Multimodal Fallback
                from backend.viral_scorer import (
                    detect_viral_clips_gemini,
                    generate_multimodal_candidates,
                    generate_clip_metadata,
                    HighlightWeights
                )
                settings = get_all_system_settings()
                gemini_key = settings.get("gemini_api_key", "")
                cloud_enabled = settings.get("cloud_enabled", True)

                best_clip = None
                dur_min = min(15, max(10, int(seg_duration * 0.35)))
                dur_max = min(55, max(20, int(seg_duration * 0.9)))

                if gemini_key and cloud_enabled and segments:
                    detected_clips = await asyncio.to_thread(
                        detect_viral_clips_gemini,
                        transcript_segments=segments,
                        project_name=self.title,
                        category="Gaming",
                        clip_count=1,
                        duration_min=dur_min,
                        duration_max=dur_max,
                        total_duration=seg_duration,
                        api_key=gemini_key,
                        audio_data=audio_data,
                        visual_data=visual_data
                    )
                    if detected_clips:
                        best_clip = detected_clips[0]

                # Local Multimodal fallback (always works even without Gemini key or on quota limits!)
                if not best_clip:
                    cands = await asyncio.to_thread(
                        generate_multimodal_candidates,
                        transcript_segments=segments or [],
                        total_duration=seg_duration,
                        category="Gaming",
                        duration_min=dur_min,
                        duration_max=dur_max,
                        audio_data=audio_data,
                        visual_data=visual_data,
                        weights=HighlightWeights()
                    )
                    if cands:
                        top = cands[0]
                        meta = generate_clip_metadata(
                            top.get("text") or self.title,
                            self.title,
                            "Gaming",
                            self.clips_generated + 1
                        )
                        best_clip = {
                            "start_time": top["start"],
                            "end_time": top["end"],
                            "title": meta["title"],
                            "viral_score": top["score"],
                            "viral_reason": top["reason"],
                            "viral_factors": top["factors"],
                            "peak_reaction_sec": top.get("peak_reaction_sec"),
                            "metadata": meta,
                        }

                # 5. Render clip if viral threshold met (>= 60)
                if best_clip:
                    viral_score = int(best_clip.get("viral_score", 70))
                    logger.info(
                        f"[LiveMiner] Segment {seg_file.name} scored {viral_score}/100 "
                        f"('{best_clip.get('title')}')"
                    )

                    if viral_score >= 60:
                        clip_id = f"stream_{self.stream_id[:8]}_{int(time.time())}_{self.clips_generated + 1}"
                        viral_out_name = f"{clip_id}_Viral.mp4"
                        reaction_out_name = f"{clip_id}_Reaction.mp4"
                        combined_out_name = f"{clip_id}_Combined.mp4"
                        thumb_out_name = f"{clip_id}.jpg"

                        viral_out_path = str(OUTPUTS_DIR / viral_out_name)
                        reaction_out_path = str(OUTPUTS_DIR / reaction_out_name)
                        combined_out_path = str(OUTPUTS_DIR / combined_out_name)
                        thumb_out_path = str(THUMBNAILS_DIR / thumb_out_name)

                        start_sec = max(0.0, float(best_clip.get("start_time", 0.0)))
                        end_sec = min(seg_duration, float(best_clip.get("end_time", seg_duration)))
                        if end_sec - start_sec < 8.0:
                            start_sec = 0.0
                            end_sec = seg_duration

                        # Extract thumbnail at peak reaction or early quarter
                        peak_t = best_clip.get("peak_reaction_sec")
                        thumb_t = float(peak_t) if peak_t is not None and start_sec <= peak_t <= end_sec else (start_sec + min(2.0, (end_sec - start_sec) * 0.25))
                        await asyncio.to_thread(extract_thumbnail, str(seg_file), thumb_out_path, thumb_t)

                        # Detect streamer facecam on live segment if not yet cached
                        if not self.cached_facecam_profile or not self.cached_facecam_profile.get("has_facecam"):
                            detected_cam = await asyncio.to_thread(
                                detect_streamer_facecam,
                                str(seg_file),
                                visual_data
                            )
                            if detected_cam.get("has_facecam"):
                                self.cached_facecam_profile = detected_cam
                                logger.info(
                                    f"[LiveMiner] Persistent streamer facecam locked: "
                                    f"corner={detected_cam.get('corner')}, bbox={detected_cam.get('bbox')}"
                                )
                        facecam_profile = self.cached_facecam_profile or {"has_facecam": False}
                        has_facecam = bool(facecam_profile.get("has_facecam"))

                        # Compute face-centered reframing for this live segment
                        plan = compute_clip_reframing_plan(
                            visual_data=visual_data,
                            start_sec=start_sec,
                            end_sec=end_sec,
                            aspect_ratio=self.aspect_ratio,
                            video_width=vid_w,
                            video_height=vid_h,
                        )

                        logger.info(
                            f"[LiveMiner] Rendering viral clip in HD '{best_clip.get('title')}' "
                            f"({viral_score}/100, {plan['reframing_mode']}, crop_x={plan['crop_x']}%, facecam={has_facecam}) -> {viral_out_path}"
                        )

                        clip_segs = [
                            s for s in (segments or [])
                            if s.get("end", 0) > start_sec and s.get("start", 0) < end_sec
                        ]
                        clip_text = " ".join(s.get("text", "") for s in clip_segs).strip() or full_text

                        # 1. Render primary viral clip in Full HD 1080p
                        rendered_viral = await asyncio.to_thread(
                            render_clip_mp4,
                            source_video_path=str(seg_file),
                            output_mp4_path=viral_out_path,
                            start_sec=start_sec,
                            end_sec=end_sec,
                            aspect_ratio=self.aspect_ratio,
                            crop_x=plan["crop_x"],
                            crop_y=plan["crop_y"],
                            zoom=plan["zoom"],
                            resolution="1080p",  # HD quality
                            subtitles_enabled=bool(clip_segs),
                            segments=clip_segs,
                            caption_style="animated",
                            caption_position="bottom",
                            caption_color="#FFFFFF",
                            caption_highlight_color="#FACC15",
                            caption_font_size=54,
                            job_id=self.stream_id,
                            crop_keyframes=plan.get("crop_keyframes") or None
                        )

                        rendered_rx = False
                        rendered_comb = False

                        # 2. Render separate Streamer Reaction Clip in HD & Combined Composition
                        if rendered_viral and os.path.exists(viral_out_path):
                            # Default fallback facecam bbox if not yet locked: mid_left dock
                            default_fallback_bbox = [10, int(vid_h * 0.40), int(vid_w * 0.22), int(vid_w * 0.22 / 1.6)]
                            target_cam_bbox = facecam_profile.get("bbox") if has_facecam else default_fallback_bbox
                            dis_intervals = None

                            if has_facecam:
                                cam_track = await asyncio.to_thread(
                                    track_facecam_for_clip,
                                    str(seg_file),
                                    facecam_profile["bbox"],
                                    start_sec,
                                    end_sec
                                )
                                target_cam_bbox = cam_track.get("bbox", facecam_profile["bbox"])
                                dis_intervals = cam_track.get("disappear_intervals")

                            rendered_rx = await asyncio.to_thread(
                                render_reaction_clip_mp4,
                                source_video_path=str(seg_file),
                                output_mp4_path=reaction_out_path,
                                start_sec=start_sec,
                                end_sec=end_sec,
                                facecam_bbox=target_cam_bbox,
                                speech_volume=100,
                                job_id=self.stream_id,
                                disappear_intervals=dis_intervals
                            )

                            if rendered_rx and os.path.exists(reaction_out_path):
                                rendered_comb = await asyncio.to_thread(
                                    render_combined_clip_mp4,
                                    viral_mp4_path=viral_out_path,
                                    reaction_mp4_path=reaction_out_path,
                                    output_mp4_path=combined_out_path,
                                    layout="top_bottom",
                                    job_id=self.stream_id
                                )

                        if rendered_viral and os.path.exists(viral_out_path):
                            self.clips_generated += 1
                            meta = best_clip.get("metadata") or {
                                "title": best_clip.get("title", f"Live Highlight #{self.clips_generated}"),
                                "description": best_clip.get("viral_reason", ""),
                                "hashtags": ["#live", "#viral", "#shortify", "#reaction"]
                            }

                            # Copy to organized creator folder Shortify/{Platform}/{Channel}/{Stream}/clips/
                            try:
                                shutil.copy2(viral_out_path, self.export_clips_dir / viral_out_name)
                                if rendered_rx and os.path.exists(reaction_out_path):
                                    shutil.copy2(reaction_out_path, self.export_clips_dir / reaction_out_name)
                                if rendered_comb and os.path.exists(combined_out_path):
                                    shutil.copy2(combined_out_path, self.export_clips_dir / combined_out_name)
                            except Exception as copy_err:
                                logger.warning(f"[LiveMiner] Could not copy to creator export folder: {copy_err}")

                            clip_record = {
                                "id": clip_id,
                                "project_id": self.stream_id,
                                "title": best_clip.get("title", f"Live Highlight #{self.clips_generated}"),
                                "viral_reason": best_clip.get("viral_reason", "Real-time multimodal highlight detected from live stream."),
                                "viral_factors": best_clip.get("viral_factors", {}),
                                "viral_score": viral_score,
                                "start_time": round(start_sec, 2),
                                "end_time": round(end_sec, 2),
                                "duration": round(end_sec - start_sec, 2),
                                "aspect_ratio": self.aspect_ratio,
                                "crop_x": plan["crop_x"],
                                "crop_y": plan["crop_y"],
                                "zoom": plan["zoom"],
                                "face_tracking": True,
                                "has_facecam": has_facecam,
                                "reaction_layout": "top_bottom",
                                "facecam_data": facecam_profile if has_facecam else None,
                                "video_path": f"outputs/{viral_out_name}",
                                "viral_video_path": f"outputs/{viral_out_name}",
                                "reaction_video_path": f"outputs/{reaction_out_name}" if (rendered_rx and os.path.exists(reaction_out_path)) else None,
                                "combined_video_path": f"outputs/{combined_out_name}" if (rendered_comb and os.path.exists(combined_out_path)) else None,
                                "thumbnail_path": f"thumbnails/{thumb_out_name}",
                                "segments": clip_segs,
                                "transcript_text": clip_text,
                                "metadata": meta,
                                "status": "exported",
                            }
                            save_clip(clip_record)
                            update_live_stream_status(self.stream_id, self.status, clips_increment=1)

                            rx_tag = " [Dual Reaction + Viral HD]" if has_facecam else " [Viral HD]"
                            add_notification(
                                "Live Clip Ready!",
                                f"'{clip_record['title']}'{rx_tag} (Viral Score: {viral_score}/100)",
                                "success",
                                f"/streams/{self.stream_id}"
                            )

        except Exception as e:
            logger.error(f"[LiveMiner] Error processing segment {seg_file.name}: {e}")
        finally:
            if os.path.exists(audio_path):
                try: os.remove(audio_path)
                except Exception: pass
            # Clean up temporary segment checkpoint folder
            try:
                ckpt_dir = Path("data/checkpoints") / seg_key
                if ckpt_dir.exists():
                    shutil.rmtree(ckpt_dir, ignore_errors=True)
            except Exception:
                pass

    def stop(self):
        """Gracefully halts stream monitoring and FFmpeg process."""
        self.stop_requested = True
        if self.ffmpeg_proc:
            try:
                if self.ffmpeg_proc.poll() is None:
                    self.ffmpeg_proc.terminate()
                    try:
                        self.ffmpeg_proc.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        self.ffmpeg_proc.kill()
            except Exception:
                pass
        if self._ffmpeg_log_file:
            try:
                self._ffmpeg_log_file.close()
            except Exception:
                pass
            self._ffmpeg_log_file = None
        self.status = "stopped"
        update_live_stream_status(self.stream_id, self.status)


class StreamMonitorManager:
    """Singleton manager tracking and coordinating all active stream monitoring jobs."""
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(StreamMonitorManager, cls).__new__(cls)
            cls._instance.active_jobs: Dict[str, StreamMonitorJob] = {}
        return cls._instance

    async def start_stream(
        self,
        title: str,
        platform: str,
        stream_url: str,
        channel_name: str = "Creator",
        segment_duration: int = 60,
        aspect_ratio: str = "9:16",
        auto_clip: bool = True
    ) -> Dict[str, Any]:
        """Creates and launches a background live stream monitor job."""
        stream_id = str(uuid.uuid4())
        job = StreamMonitorJob(
            stream_id=stream_id,
            title=title,
            platform=platform,
            stream_url=stream_url,
            channel_name=channel_name,
            segment_duration=segment_duration,
            aspect_ratio=aspect_ratio,
            auto_clip=auto_clip
        )

        # Validate stream input before creating record
        # Raises ValueError if stream is offline or scheduled for later
        loop = asyncio.get_running_loop()
        try:
            job._initial_resolved_inputs = await loop.run_in_executor(None, job.resolve_stream_input)
        except ValueError as ve:
            raise ve
        except Exception as e:
            logger.warning(f"Pre-flight stream resolution warning: {e}")

        # Save record in SQLite
        db_stream = {
            "id": stream_id,
            "title": title,
            "platform": platform,
            "stream_url": stream_url,
            "channel_name": job.channel_name,
            "status": "starting",
            "segments_recorded": 0,
            "clips_generated": 0,
            "output_folder": str(
                SHORTIFY_MEDIA_ROOT
                / sanitize_folder_name(platform)
                / sanitize_folder_name(job.channel_name)
                / sanitize_folder_name(title)
            )
        }
        save_live_stream(db_stream)
        self.active_jobs[stream_id] = job
        
        # Launch background monitoring task
        job._monitor_task = loop.create_task(job.run())

        return {
            "stream_id": stream_id,
            "title": title,
            "platform": platform,
            "status": "starting",
            "export_folder": str(job.export_clips_dir)
        }

    def stop_stream(self, stream_id: str) -> bool:
        """Stops an active stream job."""
        job = self.active_jobs.get(stream_id)
        if job:
            job.stop()
            self.active_jobs.pop(stream_id, None)
            return True
        else:
            # Update database status if job object not in memory
            update_live_stream_status(stream_id, "stopped")
            return True

    def get_stream_status(self, stream_id: str) -> Optional[Dict[str, Any]]:
        """Returns the real-time status of a stream."""
        job = self.active_jobs.get(stream_id)
        if job:
            return {
                "stream_id": job.stream_id,
                "title": job.title,
                "platform": job.platform,
                "status": job.status,
                "reconnect_count": job.reconnect_count,
                "segments_processed": job.segments_processed,
                "clips_generated": job.clips_generated,
                "export_folder": str(job.export_clips_dir)
            }
        
        # Fallback to database
        db_stream = get_live_stream_by_id(stream_id)
        if db_stream:
            return db_stream
        return None

    def list_all_streams(self) -> List[Dict[str, Any]]:
        """Returns all live streams from database merged with live in-memory telemetry."""
        streams = get_all_live_streams()
        for s in streams:
            sid = s["id"]
            if sid in self.active_jobs:
                job = self.active_jobs[sid]
                s["status"] = job.status
                s["segments_recorded"] = job.segments_processed
                s["clips_generated"] = job.clips_generated
        return streams

# Singleton accessor
stream_manager = StreamMonitorManager()
