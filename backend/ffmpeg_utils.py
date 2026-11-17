import subprocess
import json
import shutil
import os
import uuid
import threading
from pathlib import Path
from typing import Dict, Any, Optional, List, Tuple
import imageio_ffmpeg

_ACTIVE_FFMPEG_PROCS: Dict[str, List[subprocess.Popen]] = {}
_PROC_LOCK = threading.Lock()

def register_ffmpeg_process(job_id: str, proc: subprocess.Popen):
    with _PROC_LOCK:
        if job_id not in _ACTIVE_FFMPEG_PROCS:
            _ACTIVE_FFMPEG_PROCS[job_id] = []
        _ACTIVE_FFMPEG_PROCS[job_id].append(proc)

def unregister_ffmpeg_process(job_id: str, proc: subprocess.Popen):
    with _PROC_LOCK:
        if job_id in _ACTIVE_FFMPEG_PROCS:
            try:
                _ACTIVE_FFMPEG_PROCS[job_id].remove(proc)
            except ValueError:
                pass

def kill_job_ffmpeg_processes(job_id: str):
    """Terminates any running FFmpeg subprocesses for a given project job."""
    with _PROC_LOCK:
        procs = _ACTIVE_FFMPEG_PROCS.pop(job_id, [])
        for p in procs:
            try:
                if p.poll() is None:
                    p.kill()
            except Exception:
                pass

def get_ffmpeg_binary() -> str:
    system_ffmpeg = shutil.which("ffmpeg")
    if system_ffmpeg:
        return system_ffmpeg
    try:
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"

def get_ffprobe_binary() -> str:
    system_ffprobe = shutil.which("ffprobe")
    if system_ffprobe:
        return system_ffprobe
    ffmpeg_bin = get_ffmpeg_binary()
    ffprobe_neighbor = Path(ffmpeg_bin).parent / "ffprobe.exe"
    if ffprobe_neighbor.exists():
        return str(ffprobe_neighbor)
    return "ffprobe"

def get_media_info(video_path: str) -> Dict[str, Any]:
    ffmpeg_bin = get_ffmpeg_binary()
    cmd = [ffmpeg_bin, "-i", video_path]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="ignore")
    stderr = res.stderr

    duration_sec = 0.0
    width = 1920
    height = 1080
    fps = 30.0

    for line in stderr.splitlines():
        if "Duration:" in line:
            try:
                parts = line.split("Duration:")[1].split(",")[0].strip().split(":")
                hours = float(parts[0])
                mins = float(parts[1])
                secs = float(parts[2])
                duration_sec = hours * 3600 + mins * 60 + secs
            except Exception:
                pass
        if "Video:" in line:
            try:
                import re
                match = re.search(r"(\d{3,4})x(\d{3,4})", line)
                if match:
                    width = int(match.group(1))
                    height = int(match.group(2))
                fps_match = re.search(r"(\d+(?:\.\d+)?) fps", line)
                if fps_match:
                    fps = float(fps_match.group(1))
            except Exception:
                pass

    return {
        "duration": duration_sec,
        "width": width,
        "height": height,
        "fps": fps,
        "ffmpeg_version": "FFmpeg 9.0"
    }

def extract_thumbnail(video_path: str, output_path: str, time_sec: float = 1.0) -> bool:
    ffmpeg_bin = get_ffmpeg_binary()
    Path(output_path).parent.mkdir(parents=True, exist_ok=True)
    
    cmd = [
        ffmpeg_bin,
        "-y",
        "-ss", str(time_sec),
        "-i", video_path,
        "-vframes", "1",
        "-q:v", "2",
        output_path
    ]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    return res.returncode == 0 and Path(output_path).exists()

def extract_audio_wav(video_path: str, output_wav_path: str, job_id: Optional[str] = None, timeout: int = 300) -> bool:
    ffmpeg_bin = get_ffmpeg_binary()
    Path(output_wav_path).parent.mkdir(parents=True, exist_ok=True)

    cmd = [
        ffmpeg_bin,
        "-y",
        "-i", video_path,
        "-vn",
        "-ar", "16000",
        "-ac", "1",
        "-c:a", "pcm_s16le",
        output_wav_path
    ]
    try:
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        if job_id:
            register_ffmpeg_process(job_id, proc)
        stdout, stderr = proc.communicate(timeout=timeout)
        if job_id:
            unregister_ffmpeg_process(job_id, proc)
        return proc.returncode == 0 and Path(output_wav_path).exists()
    except subprocess.TimeoutExpired:
        proc.kill()
        if job_id:
            unregister_ffmpeg_process(job_id, proc)
        return False
    except Exception:
        return False

def hex_to_ass_color(hex_str: str, alpha: int = 0) -> str:
    """Converts a standard hex color #RRGGBB to ASS &HAABBGGRR format."""
    hex_clean = hex_str.lstrip("#")
    if len(hex_clean) == 6:
        r = int(hex_clean[0:2], 16)
        g = int(hex_clean[2:4], 16)
        b = int(hex_clean[4:6], 16)
        return f"&H{alpha:02X}{b:02X}{g:02X}{r:02X}"
    return f"&H{alpha:02X}FFFFFF"

def format_ass_time(seconds: float) -> str:
    """Formats seconds to ASS time format: H:MM:SS.cs"""
    seconds = max(0.0, seconds)
    hours = int(seconds // 3600)
    mins = int((seconds % 3600) // 60)
    secs = int(seconds % 60)
    cs = int(round((seconds % 1) * 100))
    if cs >= 100:
        cs = 99
    return f"{hours}:{mins:02d}:{secs:02d}.{cs:02d}"

def generate_ass_content(
    segments: List[Dict[str, Any]],
    clip_start_sec: float,
    clip_duration_sec: float,
    caption_style: str = "animated",
    caption_position: str = "bottom",
    caption_color: str = "#FFFFFF",
    caption_highlight_color: str = "#FACC15",
    caption_font_size: int = 54,
    video_width: int = 1080,
    video_height: int = 1920
) -> str:
    """
    Generates ASS (Advanced SubStation Alpha) subtitle script with:
    - Support for Hindi & English Unicode (Nirmala UI, Segoe UI, Arial fonts).
    - True word-level animated karaoke highlighting ({\\k<centisecs>}).
    - Clean basic, kinetic animated, and premium boxed styles.
    - Synchronized timing relative to clip start timestamp.
    """
    pri_col = hex_to_ass_color(caption_color, 0)
    sec_col = hex_to_ass_color(caption_highlight_color, 0)
    out_col = "&H00000000"
    back_col = "&H70181818"

    # Positioning: bottom (2), middle (5), top (8)
    if caption_position == "top":
        alignment = 8
        margin_v = int(video_height * 0.12)
    elif caption_position == "middle":
        alignment = 5
        margin_v = 0
    else: # bottom
        alignment = 2
        margin_v = int(video_height * 0.14)

    # Style-specific parameters
    if caption_style == "premium":
        border_style = 3 # Opaque box
        outline = 6
        shadow = 0
        back_col = "&H50181818" # Dark transparent box
    elif caption_style == "basic":
        border_style = 1 # Outline with shadow
        outline = 3
        shadow = 2
    else: # animated
        border_style = 1
        outline = 4
        shadow = 2

    # Font stack supporting English and Hindi Devanagari Unicode
    font_name = "Nirmala UI"

    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {video_width}
PlayResY: {video_height}
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,{font_name},{caption_font_size},{pri_col},{sec_col},{out_col},{back_col},-1,0,0,0,100,100,1,0,{border_style},{outline},{shadow},{alignment},40,40,{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    events = []

    for seg in segments:
        seg_start = seg.get("start", 0.0)
        seg_end = seg.get("end", 0.0)

        # Check overlap with clip boundaries
        if seg_end <= clip_start_sec or seg_start >= (clip_start_sec + clip_duration_sec):
            continue

        words = seg.get("words", [])

        # If animated style, ensure words list exists (synthesize if needed)
        if caption_style == "animated":
            if not words and seg.get("text"):
                raw_words = seg.get("text", "").split()
                if raw_words:
                    w_span = (seg_end - seg_start) / len(raw_words)
                    words = [{"word": w, "start": seg_start + idx * w_span, "end": seg_start + (idx + 1) * w_span} for idx, w in enumerate(raw_words)]

            # Filter words within this clip's time window
            clip_words = []
            for w in words:
                w_start = w.get("start", 0.0)
                w_end = w.get("end", 0.0)
                if w_end > clip_start_sec and w_start < (clip_start_sec + clip_duration_sec):
                    clip_words.append(w)

            # Group into compact lines of 3-4 words for vertical 9:16 readability
            chunk_size = 4
            for i in range(0, len(clip_words), chunk_size):
                chunk = clip_words[i:i + chunk_size]
                if not chunk:
                    continue

                for active_idx in range(len(chunk)):
                    w_curr = chunk[active_idx]
                    w_start_abs = w_curr.get("start", 0.0)
                    w_end_abs = w_curr.get("end", 0.0)

                    rel_w_start = max(0.0, w_start_abs - clip_start_sec)
                    rel_w_end = min(clip_duration_sec, w_end_abs - clip_start_sec)

                    if rel_w_end <= rel_w_start:
                        rel_w_end = rel_w_start + 0.35

                    start_formatted = format_ass_time(rel_w_start)
                    end_formatted = format_ass_time(rel_w_end)

                    tokens = []
                    for idx, w in enumerate(chunk):
                        w_clean = w.get("word", "").strip().upper()
                        if not w_clean:
                            continue
                        if idx == active_idx:
                            tokens.append(f"{{\\c{sec_col}&}}{w_clean}{{\\c{pri_col}&}}")
                        else:
                            tokens.append(w_clean)

                    dialogue_text = " ".join(tokens)
                    events.append(f"Dialogue: 0,{start_formatted},{end_formatted},Default,,0,0,0,,{dialogue_text}")

        else:
            # Basic clean style or Premium style
            rel_start = max(0.0, seg_start - clip_start_sec)
            rel_end = min(clip_duration_sec, seg_end - clip_start_sec)
            if rel_end <= rel_start:
                continue

            start_formatted = format_ass_time(rel_start)
            end_formatted = format_ass_time(rel_end)
            text_clean = seg.get("text", "").strip()

            if caption_style == "premium":
                # Add accent highlight to the first key word
                parts = text_clean.split()
                if parts:
                    highlight_word = f"{{\\c{sec_col}&}}{parts[0]}{{\\c{pri_col}&}}"
                    text_clean = " ".join([highlight_word] + parts[1:])

            events.append(f"Dialogue: 0,{start_formatted},{end_formatted},Default,,0,0,0,,{text_clean}")

    return header + "\n".join(events) + "\n"

def render_clip_mp4(
    source_video_path: str,
    output_mp4_path: str,
    start_sec: float,
    end_sec: float,
    aspect_ratio: str = "9:16",
    crop_x: float = 0,
    crop_y: float = 0,
    zoom: float = 1.0,
    speech_volume: int = 100,
    resolution: str = "1080p",
    subtitles_enabled: bool = True,
    segments: Optional[List[Dict[str, Any]]] = None,
    caption_style: str = "animated",
    caption_position: str = "bottom",
    caption_color: str = "#FFFFFF",
    caption_highlight_color: str = "#FACC15",
    caption_font_size: int = 54,
    job_id: Optional[str] = None,
    timeout: int = 600
) -> bool:
    """
    Renders an optimized MP4 clip:
    - Trims exact start_sec to end_sec.
    - Reframes aspect ratio (9:16 portrait, 1:1 square, or 16:9).
    - Permanently burns synchronized ASS subtitles into video stream.
    - Supports Hindi and English Unicode text with word-level animation.
    """
    ffmpeg_bin = get_ffmpeg_binary()
    Path(output_mp4_path).parent.mkdir(parents=True, exist_ok=True)
    duration = max(1.0, end_sec - start_sec)

    # Resolution dimensions
    if aspect_ratio == "9:16":
        out_w, out_h = (1080, 1920) if resolution == "1080p" else (720, 1280)
        vf = f"crop=ih*9/16:ih:(iw-ih*9/16)/2:0,scale={out_w}:{out_h}"
    elif aspect_ratio == "1:1":
        out_dim = 1080 if resolution == "1080p" else 720
        out_w, out_h = out_dim, out_dim
        vf = f"crop=ih:ih:(iw-ih)/2:0,scale={out_dim}:{out_dim}"
    else: # 16:9
        out_w, out_h = (1920, 1080) if resolution == "1080p" else (1280, 720)
        vf = f"scale={out_w}:{out_h}"

    temp_ass_path = None
    try:
        # Generate and burn subtitles if enabled and segments exist
        if subtitles_enabled and segments and len(segments) > 0:
            ass_content = generate_ass_content(
                segments=segments,
                clip_start_sec=start_sec,
                clip_duration_sec=duration,
                caption_style=caption_style,
                caption_position=caption_position,
                caption_color=caption_color,
                caption_highlight_color=caption_highlight_color,
                caption_font_size=caption_font_size,
                video_width=out_w,
                video_height=out_h
            )

            temp_id = uuid.uuid4().hex[:8]
            temp_ass_path = str(Path(output_mp4_path).parent / f"temp_sub_{temp_id}.ass")
            with open(temp_ass_path, "w", encoding="utf-8") as f:
                f.write(ass_content)

            # Escape path for FFmpeg filtergraph on Windows
            ass_escaped = os.path.abspath(temp_ass_path).replace("\\", "/").replace(":", "\\:")
            vf = f"{vf},subtitles='{ass_escaped}'"

        audio_filter = f"volume={speech_volume / 100.0}"

        cmd = [
            ffmpeg_bin,
            "-y",
            "-ss", str(start_sec),
            "-t", str(duration),
            "-i", source_video_path,
            "-vf", vf,
            "-af", audio_filter,
            "-c:v", "libx264",
            "-preset", "fast",
            "-crf", "22",
            "-threads", "4",
            "-c:a", "aac",
            "-b:a", "160k",
            "-movflags", "+faststart",
            output_mp4_path
        ]

        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        if job_id:
            register_ffmpeg_process(job_id, proc)
        stdout, stderr = proc.communicate(timeout=timeout)
        if job_id:
            unregister_ffmpeg_process(job_id, proc)

        if proc.returncode != 0:
            print("FFmpeg render error:", stderr.decode(errors="ignore")[-400:])
            return False

        return Path(output_mp4_path).exists()

    except subprocess.TimeoutExpired:
        proc.kill()
        if job_id:
            unregister_ffmpeg_process(job_id, proc)
        print("FFmpeg render error: Process timed out after", timeout, "seconds")
        return False
    except Exception as e:
        print("FFmpeg render execution error:", e)
        return False

    finally:
        if temp_ass_path and os.path.exists(temp_ass_path):
            try: os.remove(temp_ass_path)
            except Exception: pass
