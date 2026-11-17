import re
import os
import glob
import concurrent.futures
from typing import Dict, Any, Optional, Callable
from pathlib import Path
import yt_dlp

from backend.ffmpeg_utils import get_ffmpeg_binary

def extract_youtube_id(url: str) -> Optional[str]:
    """Extracts 11-character YouTube video ID from any valid YouTube URL or raw ID."""
    url = url.strip()
    if re.fullmatch(r"[\w-]{11}", url):
        return url
    patterns = [
        r"(?:v=|\/v\/|\/embed\/|\/shorts\/|\/live\/|youtu\.be\/|\/e\/)([\w-]{11})",
        r"(?:https?:\/\/)?(?:[a-zA-Z0-9_-]+\.)?youtube\.com\/.*[?&]v=([\w-]{11})",
        r"(?:https?:\/\/)?youtu\.be\/([\w-]{11})"
    ]
    for pat in patterns:
        m = re.search(pat, url)
        if m:
            return m.group(1)
    return None

def validate_youtube_url(url: str) -> bool:
    """Validates if a URL conforms to standard YouTube format."""
    return extract_youtube_id(url) is not None

def inspect_youtube_video(url: str, timeout_sec: int = 20) -> Dict[str, Any]:
    """
    Extracts video metadata (title, duration, description, thumbnail)
    without downloading media bytes.
    Enforces a strict timeout and handles private, age-restricted, and DRM gracefully.
    """
    if not validate_youtube_url(url):
        return {
            "success": False,
            "error": "Invalid YouTube URL format. Please provide a standard YouTube video link."
        }

    ffmpeg_bin = get_ffmpeg_binary()
    ydl_opts = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
        "extract_flat": False,
        "ffmpeg_location": ffmpeg_bin,
        "socket_timeout": 15,
    }

    def _extract():
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            return ydl.extract_info(url, download=False)

    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as executor:
            future = executor.submit(_extract)
            info = future.result(timeout=timeout_sec)

        if not info:
            return {
                "success": False,
                "error": "Could not access video information. The video may be private, deleted, or region-restricted."
            }

        duration = info.get("duration", 0)
        if duration > 7200:
            return {
                "success": False,
                "error": f"Video duration ({duration // 60} mins) exceeds the 2-hour maximum supported limit."
            }

        return {
            "success": True,
            "title": info.get("title", "YouTube Video"),
            "duration": duration,
            "uploader": info.get("uploader", "Unknown Creator"),
            "thumbnail": info.get("thumbnail"),
            "view_count": info.get("view_count", 0),
            "description": (info.get("description") or "")[:200]
        }

    except concurrent.futures.TimeoutError:
        return {
            "success": False,
            "error": f"YouTube metadata request timed out after {timeout_sec} seconds. Please check your network or upload the video file locally."
        }
    except yt_dlp.utils.DownloadError as e:
        err_msg = str(e)
        if "Private video" in err_msg:
            msg = "This video is private. Please ensure you have permission or upload the video file locally."
        elif "Sign in to confirm your age" in err_msg:
            msg = "This video is age-restricted and requires login. Please download and upload the file locally."
        elif "DRM" in err_msg:
            msg = "This video is protected by DRM and cannot be processed. Please use authorized local source footage."
        elif "Errno 11001" in err_msg or "getaddrinfo failed" in err_msg:
            msg = "Network connection failed. Could not reach YouTube servers. Please verify internet access or upload the local video file."
        else:
            clean_err = err_msg.replace("ERROR:", "").strip()
            msg = f"Unable to import YouTube link: {clean_err[:130]}. Please use local file upload as an alternative."
        return {
            "success": False,
            "error": msg
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Unexpected error checking YouTube video: {str(e)[:130]}"
        }

def download_youtube_video(
    url: str,
    output_dir: str,
    progress_callback: Optional[Callable[[float, str], None]] = None,
    timeout_sec: int = 300
) -> Dict[str, Any]:
    """
    Downloads source video file using yt-dlp to output_dir with:
    - Bundled FFmpeg configuration so video and audio formats merge properly.
    - Explicit socket and execution timeouts.
    - Real-time download progress reporting.
    - Cleanup of partial download files on failure.
    """
    Path(output_dir).mkdir(parents=True, exist_ok=True)
    out_template = str(Path(output_dir) / "%(id)s.%(ext)s")
    ffmpeg_bin = get_ffmpeg_binary()

    def _progress_hook(d):
        if d.get("status") == "downloading" and progress_callback:
            total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            downloaded = d.get("downloaded_bytes") or 0
            if total > 0:
                pct = min(99.0, max(1.0, (downloaded / total) * 100))
                speed = d.get("speed") or 0
                speed_str = f"{speed / (1024 * 1024):.1f} MB/s" if speed else ""
                eta = d.get("eta")
                eta_str = f"ETA {eta}s" if eta else ""
                detail_str = f"{pct:.1f}% ({speed_str} {eta_str})".strip()
                progress_callback(pct, detail_str)

    ydl_opts = {
        "format": "bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]/best",
        "outtmpl": out_template,
        "merge_output_format": "mp4",
        "ffmpeg_location": ffmpeg_bin,
        "socket_timeout": 20,
        "progress_hooks": [_progress_hook],
        "quiet": True,
        "no_warnings": True,
        "max_filesize": 4 * 1024 * 1024 * 1024, # 4 GB safety cap
    }

    def _download():
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=True)
            video_id = info.get("id")
            filename = ydl.prepare_filename(info)
            target_mp4 = str(Path(output_dir) / f"{video_id}.mp4")

            actual_file = filename
            if not Path(actual_file).exists() and Path(target_mp4).exists():
                actual_file = target_mp4

            return {
                "success": True,
                "file_path": actual_file,
                "title": info.get("title", "Imported Video"),
                "duration": info.get("duration", 0),
                "thumbnail": info.get("thumbnail")
            }

    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as executor:
            future = executor.submit(_download)
            return future.result(timeout=timeout_sec)

    except concurrent.futures.TimeoutError:
        cleanup_partial_files(output_dir)
        return {
            "success": False,
            "error": f"YouTube download timed out after {timeout_sec} seconds. YouTube may be throttling the stream or network is slow. Please upload the local video file instead."
        }
    except yt_dlp.utils.DownloadError as e:
        cleanup_partial_files(output_dir)
        err_msg = str(e)
        if "ffmpeg is not installed" in err_msg:
            msg = "FFmpeg binary resolution failed for format merging. Please use local file upload or restart the server."
        elif "Errno 11001" in err_msg or "getaddrinfo failed" in err_msg:
            msg = "Internet connection unavailable. Could not connect to YouTube. Please upload the local video file."
        elif "Private video" in err_msg:
            msg = "This video is private. Please upload the video file locally."
        else:
            clean_err = err_msg.replace("ERROR:", "").strip()
            msg = f"YouTube download failed: {clean_err[:140]}. Please upload the local video file instead."
        return {
            "success": False,
            "error": msg
        }
    except Exception as e:
        cleanup_partial_files(output_dir)
        return {
            "success": False,
            "error": f"YouTube download failed: {str(e)[:140]}. Please upload the local video file instead."
        }

def cleanup_partial_files(directory: str):
    """Removes leftover .part and .ytdl files from failed or cancelled downloads."""
    try:
        for p in glob.glob(os.path.join(directory, "*.part*")):
            try: os.remove(p)
            except Exception: pass
        for p in glob.glob(os.path.join(directory, "*.ytdl")):
            try: os.remove(p)
            except Exception: pass
    except Exception:
        pass
