import re
import os
import glob
import json
import time
import urllib.request
import concurrent.futures
from typing import Dict, Any, Optional, Callable, List
from pathlib import Path
import yt_dlp

from backend.ffmpeg_utils import get_ffmpeg_binary


class DownloadCancelled(Exception):
    """Raised inside yt-dlp progress hook to abort a download immediately."""
    pass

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
        "extractor_args": {
            "youtube": {
                "player_client": ["android", "ios", "web", "mweb"]
            }
        },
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
    timeout_sec: int = 1200,
    cancel_check: Optional[Callable[[], bool]] = None,
    max_height: int = 720
) -> Dict[str, Any]:
    """
    Downloads source video file using yt-dlp to output_dir with:
    - Cached file reuse if this exact YouTube video ID was already downloaded.
    - 720p default cap (3-4x smaller & faster than 1080p, crisp for 9:16 Shorts).
    - Multi-fragment parallel downloads and 10MB HTTP chunking to prevent throttling.
    - Cooperative cancellation & hard timeout checks inside the progress hook.
    - Cleanup of partial download files on failure or cancel.
    """
    Path(output_dir).mkdir(parents=True, exist_ok=True)
    out_template = str(Path(output_dir) / "%(id)s.%(ext)s")
    ffmpeg_bin = get_ffmpeg_binary()

    # Fast reuse: if this video ID is already downloaded and non-empty, skip re-downloading!
    vid_id = extract_youtube_id(url)
    if vid_id:
        existing_mp4 = Path(output_dir) / f"{vid_id}.mp4"
        if existing_mp4.exists() and existing_mp4.stat().st_size > 100 * 1024:
            if progress_callback:
                progress_callback(100.0, "Using cached video file")
            return {
                "success": True,
                "file_path": str(existing_mp4),
                "title": f"YouTube Video ({vid_id})",
                "duration": 0,
                "thumbnail": None,
                "cached": True
            }

    start_ts = time.time()
    last_report = {"ts": 0.0, "pct": -1.0}

    def _progress_hook(d):
        if cancel_check and cancel_check():
            raise DownloadCancelled("Download cancelled by user.")
        if (time.time() - start_ts) > timeout_sec:
            raise DownloadCancelled(f"YouTube download timed out after {timeout_sec} seconds.")

        if d.get("status") == "downloading" and progress_callback:
            total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            downloaded = d.get("downloaded_bytes") or 0
            now = time.time()
            if total > 0:
                pct = min(99.0, max(1.0, (downloaded / total) * 100))
                if (now - last_report["ts"]) >= 0.75 or abs(pct - last_report["pct"]) >= 1.0:
                    last_report["ts"] = now
                    last_report["pct"] = pct
                    speed = d.get("speed") or 0
                    speed_str = f"{speed / (1024 * 1024):.1f} MB/s" if speed else ""
                    eta = d.get("eta")
                    if eta and eta >= 60:
                        eta_str = f"ETA {int(eta // 60)}m {int(eta % 60)}s"
                    elif eta:
                        eta_str = f"ETA {int(eta)}s"
                    else:
                        eta_str = ""
                    detail_str = f"{pct:.1f}% ({speed_str} {eta_str})".strip()
                    progress_callback(pct, detail_str)

    fmt = (
        f"bestvideo[height<={max_height}][ext=mp4]+bestaudio[ext=m4a]/"
        f"best[height<={max_height}][ext=mp4]/"
        f"bestvideo[height<={max_height}]+bestaudio/best[height<={max_height}]/best"
    )

    ydl_opts = {
        "format": fmt,
        "outtmpl": out_template,
        "merge_output_format": "mp4",
        "ffmpeg_location": ffmpeg_bin,
        "socket_timeout": 20,
        "retries": 5,
        "fragment_retries": 5,
        "concurrent_fragment_downloads": 4,
        "http_chunk_size": 10 * 1024 * 1024,  # 10 MB chunks reduce YouTube throttling
        "progress_hooks": [_progress_hook],
        "quiet": True,
        "no_warnings": True,
        "max_filesize": 4 * 1024 * 1024 * 1024,  # 4 GB safety cap
        "extractor_args": {
            "youtube": {
                "player_client": ["android", "ios", "web", "mweb"]
            }
        },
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
            return future.result(timeout=timeout_sec + 30)

    except DownloadCancelled as e:
        cleanup_partial_files(output_dir)
        return {
            "success": False,
            "cancelled": "cancelled by user" in str(e).lower(),
            "error": str(e)
        }
    except concurrent.futures.TimeoutError:
        cleanup_partial_files(output_dir)
        return {
            "success": False,
            "error": f"YouTube download timed out after {timeout_sec} seconds. YouTube may be throttling the stream or network is slow. Please upload the local video file instead."
        }
    except yt_dlp.utils.DownloadError as e:
        cleanup_partial_files(output_dir)
        err_msg = str(e)
        if "cancelled by user" in err_msg.lower():
            return {"success": False, "cancelled": True, "error": "Download cancelled by user."}
        if "timed out" in err_msg.lower():
            return {"success": False, "error": f"YouTube download timed out after {timeout_sec} seconds. Please retry or upload the file locally."}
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
        if isinstance(e, DownloadCancelled) or "cancelled by user" in str(e).lower():
            return {"success": False, "cancelled": True, "error": "Download cancelled by user."}
        return {
            "success": False,
            "error": f"YouTube download failed: {str(e)[:140]}. Please upload the local video file instead."
        }


def _parse_json3_captions(raw_json: str) -> List[Dict[str, Any]]:
    """
    Parses YouTube's json3 timed-text format into Whisper-compatible segments
    with accurate word-level timestamps for kinetic subtitles and viral scoring.
    """
    data = json.loads(raw_json)
    events = data.get("events", [])
    raw_items: List[Dict[str, Any]] = []

    for ev in events:
        segs = ev.get("segs")
        if not segs or "tStartMs" not in ev:
            continue
        t_start_ms = int(ev.get("tStartMs", 0))
        d_dur_ms = int(ev.get("dDurationMs", 0))
        if d_dur_ms <= 0:
            d_dur_ms = 2000

        words_in_ev = []
        text_parts = []
        for s in segs:
            tok = (s.get("utf8") or "").replace("\n", " ")
            if not tok.strip():
                continue
            text_parts.append(tok)
            t_off = int(s.get("tOffsetMs", 0))
            w_start = (t_start_ms + t_off) / 1000.0
            for piece in tok.strip().split():
                words_in_ev.append({"word": f" {piece}", "start": w_start, "end": w_start + 0.25})

        full_text = re.sub(r"\s+", " ", "".join(text_parts)).strip()
        # Skip non-speech markers like [Music] alone
        if not full_text:
            continue

        seg_start = round(t_start_ms / 1000.0, 3)
        seg_end = round((t_start_ms + d_dur_ms) / 1000.0, 3)

        # Refine word end timestamps chronologically within the event
        if words_in_ev:
            # If all words share the same start (manual captions without tOffsetMs), distribute evenly
            unique_starts = {w["start"] for w in words_in_ev}
            if len(unique_starts) == 1 and len(words_in_ev) > 1:
                step = max(0.05, (seg_end - seg_start) / len(words_in_ev))
                for idx_w, w in enumerate(words_in_ev):
                    w["start"] = round(seg_start + idx_w * step, 3)
                    w["end"] = round(min(seg_end, seg_start + (idx_w + 1) * step), 3)
            else:
                for idx_w, w in enumerate(words_in_ev):
                    w["start"] = round(w["start"], 3)
                    if idx_w + 1 < len(words_in_ev):
                        nxt = words_in_ev[idx_w + 1]["start"]
                        w["end"] = round(max(w["start"] + 0.05, min(seg_end, nxt)), 3)
                    else:
                        w["end"] = round(max(w["start"] + 0.08, seg_end), 3)

        raw_items.append({
            "start": seg_start,
            "end": seg_end,
            "text": full_text,
            "words": words_in_ev
        })

    if not raw_items:
        return []

    # Merge very short adjacent fragments into natural 3-6s caption sentences
    merged: List[Dict[str, Any]] = []
    cur = None
    for item in raw_items:
        if cur is None:
            cur = dict(item)
            cur["words"] = list(item["words"])
            continue
        gap = item["start"] - cur["end"]
        combined_dur = item["end"] - cur["start"]
        combined_words = len(cur["words"]) + len(item["words"])
        if gap <= 0.8 and combined_dur <= 6.5 and combined_words <= 18:
            cur["end"] = max(cur["end"], item["end"])
            cur["text"] = f"{cur['text']} {item['text']}".strip()
            cur["words"].extend(item["words"])
        else:
            merged.append(cur)
            cur = dict(item)
            cur["words"] = list(item["words"])
    if cur is not None:
        merged.append(cur)

    # Assign clean sequential IDs and clamp overlapping ends (including word ends)
    final_segments: List[Dict[str, Any]] = []
    for idx, seg in enumerate(merged):
        if idx + 1 < len(merged) and seg["end"] > merged[idx + 1]["start"]:
            seg["end"] = round(max(seg["start"] + 0.1, merged[idx + 1]["start"]), 3)
        clamped_words = []
        for w in seg["words"]:
            w_start = round(min(w["start"], seg["end"]), 3)
            w_end = round(max(w_start + 0.04, min(w["end"], seg["end"])), 3)
            clamped_words.append({"word": w["word"], "start": w_start, "end": w_end})
        final_segments.append({
            "id": f"seg_{idx}",
            "start": seg["start"],
            "end": seg["end"],
            "text": seg["text"],
            "words": clamped_words
        })
    return final_segments


def fetch_youtube_transcript(
    url: str,
    preferred_lang: str = "auto",
    timeout_sec: int = 25
) -> Optional[List[Dict[str, Any]]]:
    """
    Fast-path transcription for YouTube videos: downloads YouTube's real timestamped
    captions (manual or auto-generated json3) in ~2 seconds with 0% CPU usage.
    Returns Whisper-compatible segments with word timestamps, or None to trigger Whisper fallback.
    """
    if not validate_youtube_url(url):
        return None

    ydl_opts = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
        "writesubtitles": True,
        "writeautomaticsub": True,
        "socket_timeout": 15,
    }

    def _fetch() -> Optional[List[Dict[str, Any]]]:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
        if not info:
            return None

        manual_subs = info.get("subtitles") or {}
        auto_subs = info.get("automatic_captions") or {}
        video_lang = (info.get("language") or "en").split("-")[0].lower()

        # Build prioritized language candidates
        lang_candidates: List[str] = []
        if preferred_lang and preferred_lang not in ("auto", ""):
            lang_candidates.append(preferred_lang.lower())
        if video_lang and video_lang not in lang_candidates:
            lang_candidates.append(video_lang)
        for fallback_lang in ("en", "en-orig", "hi"):
            if fallback_lang not in lang_candidates:
                lang_candidates.append(fallback_lang)

        def _pick_json3_url(sub_dict: Dict[str, Any]) -> Optional[str]:
            # Check prioritized languages first, then any available key starting with candidate
            for cand in lang_candidates:
                for key, formats in sub_dict.items():
                    k_low = key.lower()
                    if k_low == cand or k_low.startswith(f"{cand}-"):
                        for fmt in (formats or []):
                            if fmt.get("ext") == "json3" and fmt.get("url"):
                                return fmt["url"]
            # If preferred_lang is auto, accept any available json3 track
            if preferred_lang in ("auto", ""):
                for key, formats in sub_dict.items():
                    for fmt in (formats or []):
                        if fmt.get("ext") == "json3" and fmt.get("url"):
                            return fmt["url"]
            return None

        # Prefer human-written subtitles over auto-captions
        caption_url = _pick_json3_url(manual_subs) or _pick_json3_url(auto_subs)
        if not caption_url:
            return None

        req = urllib.request.Request(
            caption_url,
            headers={"User-Agent": "Mozilla/5.0"}
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw = resp.read().decode("utf-8", errors="ignore")

        segments = _parse_json3_captions(raw)
        return segments if len(segments) >= 3 else None

    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as executor:
            future = executor.submit(_fetch)
            return future.result(timeout=timeout_sec)
    except Exception as e:
        print(f"[YouTube] Fast caption fetch unavailable, will fall back to Whisper: {e}")
        return None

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
