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
    get_media_info
)
from backend.telemetry import get_system_telemetry

logger = logging.getLogger("stream_engine")
logger.setLevel(logging.INFO)

# Global root for organized creator clips
SHORTIFY_MEDIA_ROOT = BASE_DIR / "Shortify"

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
        self._monitor_task: Optional[asyncio.Task] = None
        self._processed_segments: set = set()

    def resolve_stream_input(self) -> str:
        """
        Resolves stream input URL. For YouTube Live and Twitch, extracts the live HLS stream URL using yt-dlp.
        For RTMP and direct HLS (.m3u8), returns the direct URL.
        """
        url = self.stream_url.strip()
        lower_url = url.lower()

        # If it's a direct RTMP, RTSP, or local test file
        if url.startswith("rtmp://") or url.startswith("rtmps://") or url.startswith("rtsp://") or os.path.exists(url):
            return url

        # Direct m3u8 playlist
        if ".m3u8" in lower_url:
            return url

        # YouTube: If user supplied a channel URL without /live or /watch, append /live
        if ("youtube.com/" in lower_url or "youtu.be/" in lower_url):
            if not ("/watch" in lower_url or "/live" in lower_url):
                url = url.rstrip("/") + "/live"

        # YouTube Live or Twitch: Use yt-dlp to extract the streaming manifest
        try:
            import yt_dlp
            ydl_opts = {
                "quiet": True,
                "no_warnings": True,
                "format": "best[ext=mp4]/best",
                "noplaylist": True,
            }
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(url, download=False)
                manifest_url = info.get("url")
                if info.get("channel"):
                    self.channel_name = info.get("channel")
                
                # Check live status
                is_live = info.get("is_live")
                if is_live is False and not manifest_url:
                    raise ValueError("This stream is currently offline.")

                if manifest_url:
                    return manifest_url
        except Exception as e:
            err_str = str(e)
            if "This live event will begin" in err_str:
                # Extract countdown if available
                msg = err_str.split("ERROR:")[-1].strip()
                raise ValueError(f"Broadcast not started: {msg}")
            elif "is offline" in err_str or "not live" in err_str:
                raise ValueError("This channel or stream is currently offline.")
            elif "HTTP Error 404" in err_str:
                raise ValueError("Stream or channel not found. Please verify the URL.")
            else:
                logger.warning(f"Could not resolve live stream manifest via yt-dlp: {e}")
                # If it's a standard URL, try returning as-is
                if not manifest_url if 'manifest_url' in locals() else True:
                    clean_msg = err_str.split("ERROR:")[-1].strip() if "ERROR:" in err_str else err_str
                    raise ValueError(f"Unable to access live stream: {clean_msg}")

        # Fallback to direct input
        return url

    async def run(self):
        """Main lifecycle loop with auto-reconnection and rolling highlight detection."""
        self.status = "connecting"
        update_live_stream_status(self.stream_id, self.status)

        while not self.stop_requested and self.reconnect_count <= self.max_retries:
            try:
                resolved_url = self.resolve_stream_input()
                logger.info(f"Connecting to stream [{self.title}] -> {resolved_url[:60]}...")
                
                # Start FFmpeg segmenter process (zero-copy segmenting: -c copy)
                ffmpeg_bin = get_ffmpeg_binary()
                segment_template = str(self.segments_dir / "seg_%05d.mp4")

                # If the input is a local file, simulate live streaming at 1x speed using -re
                is_local = os.path.exists(resolved_url)
                cmd = [ffmpeg_bin, "-y"]
                if is_local:
                    cmd.extend(["-re"])
                
                cmd.extend([
                    "-i", resolved_url,
                    "-c", "copy",
                    "-f", "segment",
                    "-segment_time", str(self.segment_duration),
                    "-segment_format", "mp4",
                    "-reset_timestamps", "1",
                    segment_template
                ])

                logger.info(f"Starting FFmpeg stream segmenter: {' '.join(cmd)}")
                self.ffmpeg_proc = subprocess.Popen(
                    cmd,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True,
                    encoding="utf-8",
                    errors="ignore"
                )

                self.status = "live"
                update_live_stream_status(self.stream_id, self.status)
                add_notification(
                    "stream_started",
                    f"Live stream '{self.title}' is now actively monitoring and recording.",
                    {"stream_id": self.stream_id}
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
                    "stream_reconnect",
                    f"Stream '{self.title}' disconnected. Reconnecting in {backoff_sec}s (Attempt {self.reconnect_count}/{self.max_retries})...",
                    {"stream_id": self.stream_id, "retry": self.reconnect_count}
                )
                logger.info(f"Stream dropped. Sleeping {backoff_sec}s before retry #{self.reconnect_count}...")
                await asyncio.sleep(backoff_sec)
            else:
                self.status = "error"
                update_live_stream_status(self.stream_id, self.status)
                add_notification(
                    "stream_error",
                    f"Live stream '{self.title}' connection lost after {self.max_retries} attempts.",
                    {"stream_id": self.stream_id}
                )

        if self.stop_requested:
            self.status = "stopped"
            update_live_stream_status(self.stream_id, self.status)
            add_notification(
                "stream_stopped",
                f"Live stream '{self.title}' monitoring stopped. {self.clips_generated} clips generated.",
                {"stream_id": self.stream_id, "clips": self.clips_generated}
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
        """Extracts audio, transcribes, scores hooks via Gemini, and generates 9:16 clip if viral."""
        try:
            logger.info(f"Analyzing rolling segment: {seg_file.name}")
            
            # Resource Check: Throttle if system RAM is dangerously high
            telemetry = get_system_telemetry()
            if telemetry.get("throttling_recommended", False):
                logger.warning("System memory > 88%. Delaying AI highlight extraction for segment.")
                await asyncio.sleep(10)

            # 1. Extract audio from segment
            audio_path = str(seg_file.with_suffix(".wav"))
            ffmpeg_bin = get_ffmpeg_binary()
            extract_cmd = [
                ffmpeg_bin, "-y",
                "-i", str(seg_file),
                "-vn", "-ar", "16000", "-ac", "1",
                audio_path
            ]
            sub_res = subprocess.run(extract_cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            if not os.path.exists(audio_path):
                return

            # 2. Fast transcription using Faster-Whisper chunked engine
            from backend.transcription_engine import transcribe_audio_chunked
            transcript_result = transcribe_audio_chunked(
                audio_path=audio_path,
                model_size="tiny", # Use lightweight model for real-time rolling segments
                chunk_length_sec=self.segment_duration,
                overlap_sec=1.0,
                job_id=self.stream_id
            )
            segments = transcript_result.get("segments", [])
            full_text = transcript_result.get("text", "").strip()

            if not full_text or len(segments) == 0:
                # Clean up temporary wav
                if os.path.exists(audio_path): os.remove(audio_path)
                return

            # 3. Viral hook detection: use Gemini 3.5 Flash-Lite
            from backend.viral_scorer import detect_viral_clips_gemini
            settings = get_all_system_settings()
            gemini_key = settings.get("gemini_api_key", "")
            
            detected_clips = detect_viral_clips_gemini(
                transcript_segments=segments,
                target_count=1,
                api_key=gemini_key
            )

            # 4. Check if viral threshold is met
            if detected_clips and len(detected_clips) > 0:
                best_clip = detected_clips[0]
                viral_score = best_clip.get("viral_score", 70)
                
                # If viral score meets threshold (>= 60)
                if viral_score >= 60:
                    clip_id = str(uuid.uuid4())
                    clip_filename = f"clip_{clip_id[:8]}.mp4"
                    output_clip_path = str(self.export_clips_dir / clip_filename)
                    
                    media_info = get_media_info(str(seg_file))
                    seg_duration = media_info.get("duration", float(self.segment_duration))
                    
                    start_sec = max(0.0, float(best_clip.get("start_time", 0.0)))
                    end_sec = min(seg_duration, float(best_clip.get("end_time", seg_duration)))
                    if end_sec <= start_sec:
                        end_sec = seg_duration

                    logger.info(f"Rendering viral clip '{best_clip.get('title')}' ({viral_score}/100) to {output_clip_path}")
                    
                    rendered = render_clip_mp4(
                        source_video_path=str(seg_file),
                        output_mp4_path=output_clip_path,
                        start_sec=start_sec,
                        end_sec=end_sec,
                        aspect_ratio=self.aspect_ratio,
                        resolution="1080p",
                        subtitles_enabled=True,
                        segments=segments,
                        caption_style="animated",
                        caption_position="bottom",
                        caption_color="#FFFFFF",
                        caption_highlight_color="#FACC15",
                        caption_font_size=52,
                        job_id=self.stream_id
                    )

                    if rendered and os.path.exists(output_clip_path):
                        self.clips_generated += 1
                        clip_record = {
                            "id": clip_id,
                            "project_id": self.stream_id,
                            "title": best_clip.get("title", f"Live Highlight #{self.clips_generated}"),
                            "explanation": best_clip.get("hook_reason", "Real-time speech hook detected from live stream."),
                            "viral_score": viral_score,
                            "start_time": start_sec,
                            "end_time": end_sec,
                            "duration": round(end_sec - start_sec, 1),
                            "aspect_ratio": self.aspect_ratio,
                            "status": "ready",
                            "video_path": output_clip_path,
                            "hashtags": best_clip.get("hashtags", ["#live", "#viral", "#shortify"])
                        }
                        save_clip(clip_record)

                        # Trigger in-app notification
                        add_notification(
                            "viral_clip",
                            f"Live Clip Ready! '{clip_record['title']}' (Viral Score: {viral_score}/100)",
                            {
                                "stream_id": self.stream_id,
                                "clip_id": clip_id,
                                "clip_path": output_clip_path,
                                "score": viral_score
                            }
                        )

            # Clean up temporary audio file to preserve disk space
            if os.path.exists(audio_path):
                try: os.remove(audio_path)
                except Exception: pass

        except Exception as e:
            logger.error(f"Error processing segment {seg_file.name}: {e}")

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
            await loop.run_in_executor(None, job.resolve_stream_input)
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
