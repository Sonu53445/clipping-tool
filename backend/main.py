import os
import json
import time
import shutil
import asyncio
from typing import Optional, List, Dict, Any
from pathlib import Path

from fastapi import FastAPI, UploadFile, File, Form, HTTPException, BackgroundTasks, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

import zipfile
from backend.database import (
    init_db,
    get_all_projects,
    get_project_by_id,
    delete_project_by_id,
    save_project,
    save_clip,
    get_db_connection,
    get_system_setting,
    get_all_system_settings,
    save_all_system_settings,
    reset_project_for_resume,
    add_notification,
    get_notifications,
    mark_notification_read,
    clear_all_notifications,
    get_remote_devices,
    revoke_remote_device,
    UPLOADS_DIR,
    OUTPUTS_DIR,
    THUMBNAILS_DIR,
    DATA_DIR
)
from backend.ffmpeg_utils import (
    get_ffmpeg_binary,
    get_media_info,
    render_clip_mp4,
    extract_thumbnail
)
from backend.pipeline import (
    process_project_pipeline,
    cancel_pipeline,
    CANCELLED_JOBS
)
from backend.youtube_utils import (
    validate_youtube_url,
    inspect_youtube_video
)
from backend.telemetry import get_system_telemetry
from backend.remote_auth import create_pairing_invitation, authenticate_remote_request
from backend.stream_engine import stream_manager, SHORTIFY_MEDIA_ROOT

app = FastAPI(title="Shortify Backend Engine", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize Database on startup
@app.on_event("startup")
def on_startup():
    init_db()

DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
THUMBNAILS_DIR.mkdir(parents=True, exist_ok=True)

# Mount media directory for video previews, outputs, and thumbnails
app.mount("/media", StaticFiles(directory=str(DATA_DIR)), name="media")
SHORTIFY_MEDIA_ROOT.mkdir(parents=True, exist_ok=True)
app.mount("/shortify_media", StaticFiles(directory=str(SHORTIFY_MEDIA_ROOT)), name="shortify_media")

# -------------------------------------------------------------
# System & Health Telemetry
# -------------------------------------------------------------
@app.get("/api/health")
def get_health():
    ffmpeg_bin = get_ffmpeg_binary()
    return {
        "status": "ok",
        "ffmpeg": bool(ffmpeg_bin and Path(ffmpeg_bin).exists()),
        "ffmpeg_path": ffmpeg_bin,
        "whisper": True,
        "mode": "local-first-private",
        "hardware": "Windows 11 (Intel Integrated / 8 GB RAM Safe Profile)"
    }

@app.get("/api/system/telemetry")
def get_telemetry_endpoint():
    """Real-time CPU, RAM, Disk, and hardware safety telemetry."""
    return get_system_telemetry()

# -------------------------------------------------------------
# In-App Notifications
# -------------------------------------------------------------
@app.get("/api/notifications")
def get_notifications_endpoint(limit: int = 50):
    return get_notifications(limit=limit)

@app.post("/api/notifications/{notification_id}/read")
def read_notification_endpoint(notification_id: str):
    mark_notification_read(notification_id)
    return {"status": "ok"}

@app.delete("/api/notifications")
def clear_notifications_endpoint():
    clear_all_notifications()
    return {"status": "ok"}

# -------------------------------------------------------------
# Remote Mobile Pairing & Control
# -------------------------------------------------------------
class PairRequest(BaseModel):
    device_name: Optional[str] = "Mobile Browser"

@app.post("/api/remote/pair")
def pair_device_endpoint(req: PairRequest):
    """Generates a pairing PIN and token for mobile browser remote control."""
    return create_pairing_invitation(device_name=req.device_name or "Mobile Browser")

@app.get("/api/remote/devices")
def list_remote_devices_endpoint():
    return get_remote_devices()

@app.delete("/api/remote/devices/{device_id}")
def delete_remote_device_endpoint(device_id: str):
    revoke_remote_device(device_id)
    return {"status": "ok"}

@app.get("/api/remote/status")
def get_remote_status_endpoint(token: Optional[str] = None):
    """Lightweight dashboard payload for mobile browsers."""
    telemetry = get_system_telemetry()
    streams = stream_manager.list_all_streams()
    active_count = sum(1 for s in streams if s.get("status") in ("live", "starting", "reconnecting"))
    return {
        "status": "ok",
        "authorized": bool(token and authenticate_remote_request(token)),
        "telemetry": telemetry,
        "active_streams_count": active_count,
        "streams": streams[:5]
    }

# -------------------------------------------------------------
# Live-Stream Ingestion & Monitoring Endpoints
# -------------------------------------------------------------
class StartStreamRequest(BaseModel):
    title: str
    platform: str
    stream_url: str
    channel_name: Optional[str] = "Creator"
    segment_duration: Optional[int] = 60
    aspect_ratio: Optional[str] = "9:16"
    auto_clip: Optional[bool] = True

@app.get("/api/streams")
def list_streams_endpoint():
    """Lists all monitored live streams and their real-time status."""
    return stream_manager.list_all_streams()

@app.post("/api/streams/start")
async def start_stream_endpoint(req: StartStreamRequest):
    """Starts monitoring and auto-clipping a live stream."""
    try:
        res = await stream_manager.start_stream(
            title=req.title,
            platform=req.platform,
            stream_url=req.stream_url,
            channel_name=req.channel_name or "Creator",
            segment_duration=req.segment_duration or 60,
            aspect_ratio=req.aspect_ratio or "9:16",
            auto_clip=req.auto_clip if req.auto_clip is not None else True
        )
        return res
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to start stream: {str(e)}")

@app.post("/api/streams/{stream_id}/stop")
def stop_stream_endpoint(stream_id: str):
    """Halts live stream monitoring and finalizes saved clips."""
    success = stream_manager.stop_stream(stream_id)
    return {"status": "ok", "success": success}

@app.get("/api/streams/{stream_id}")
def get_stream_details_endpoint(stream_id: str):
    status = stream_manager.get_stream_status(stream_id)
    if not status:
        raise HTTPException(status_code=404, detail="Live stream not found")
    return status

@app.get("/api/streams/{stream_id}/clips")
def get_stream_clips_endpoint(stream_id: str):
    """Returns all viral clips mined from this live stream."""
    from backend.database import get_db_connection
    conn = get_db_connection()
    c = conn.cursor()
    c.execute("SELECT * FROM clips WHERE project_id = ? ORDER BY viral_score DESC", (stream_id,))
    rows = c.fetchall()
    conn.close()
    
    clips = []
    for r in rows:
        clip = dict(r)
        if clip.get("hashtags"):
            try: clip["hashtags"] = json.loads(clip["hashtags"])
            except Exception: clip["hashtags"] = []
        
        # Build preview URL for browser
        vpath = clip.get("video_path", "")
        if "Shortify" in vpath:
            # Shortify/{Platform}/{Channel}/{Stream}/clips/...
            rel_idx = vpath.find("Shortify")
            if rel_idx != -1:
                rel = vpath[rel_idx + len("Shortify"):].replace("\\", "/").lstrip("/")
                clip["video_url"] = f"/shortify_media/{rel}"
        else:
            clip["video_url"] = f"/media/{vpath}"
        clips.append(clip)
    return clips

@app.get("/api/system/settings")
def get_system_settings_endpoint():
    return get_all_system_settings()

@app.post("/api/system/settings")
def save_system_settings_endpoint(settings: Dict[str, Any]):
    save_all_system_settings(settings)
    return get_all_system_settings()

# -------------------------------------------------------------
# YouTube Video Inspection
# -------------------------------------------------------------
@app.get("/api/youtube/inspect")
def inspect_yt(url: str = Query(...)):
    res = inspect_youtube_video(url)
    if not res.get("success"):
        raise HTTPException(status_code=400, detail=res.get("error"))
    return res

# -------------------------------------------------------------
# Project Endpoints
# -------------------------------------------------------------
@app.get("/api/projects")
def list_projects():
    return get_all_projects()

@app.get("/api/projects/{project_id}")
def get_project(project_id: str):
    proj = get_project_by_id(project_id)
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    return proj

@app.delete("/api/projects/{project_id}")
def delete_project(project_id: str):
    ok = delete_project_by_id(project_id)
    return {"success": ok}

@app.post("/api/projects")
async def create_project(
    request: Request,
    background_tasks: BackgroundTasks,
    name: Optional[str] = Form(None),
    source_type: str = Form("upload"),
    youtube_url: Optional[str] = Form(None),
    mode: str = Form("auto"),
    clip_count: int = Form(3),
    duration_min: int = Form(30),
    duration_max: int = Form(60),
    aspect_ratio: str = Form("9:16"),
    category: str = Form("Podcast/Interview"),
    spoken_language: str = Form("auto"),
    subtitle_language: str = Form("en"),
    caption_style: str = Form("animated"),
    whisper_model: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None)
):
    # Support both multipart form and application/json requests
    content_type = request.headers.get("content-type", "")
    if "application/json" in content_type:
        try:
            body = await request.json()
            name = body.get("name") or name
            source_type = body.get("source_type") or source_type
            youtube_url = body.get("youtube_url") or youtube_url
            mode = body.get("mode") or mode
            clip_count = int(body.get("clip_count", clip_count))
            duration_min = int(body.get("duration_min", duration_min))
            duration_max = int(body.get("duration_max", duration_max))
            aspect_ratio = body.get("aspect_ratio") or aspect_ratio
            category = body.get("category") or category
            spoken_language = body.get("spoken_language") or spoken_language
            subtitle_language = body.get("subtitle_language") or subtitle_language
            caption_style = body.get("caption_style") or caption_style
            whisper_model = body.get("whisper_model") or whisper_model
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid JSON request body: {str(e)}")

    project_id = f"proj_{int(time.time())}"
    source_video_path = None

    if source_type == "upload":
        if not file:
            raise HTTPException(status_code=400, detail="Please upload a video file (.mp4, .mov, .mkv, .webm)")
        file_ext = Path(file.filename).suffix if file.filename else ".mp4"
        if not file_ext:
            file_ext = ".mp4"
        dest_filename = f"{project_id}_source{file_ext}"
        dest_path = UPLOADS_DIR / dest_filename
        
        try:
            with open(dest_path, "wb") as buffer:
                shutil.copyfileobj(file.file, buffer)
            source_video_path = str(dest_path)
            if not name and file.filename:
                name = Path(file.filename).stem
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to save uploaded file: {str(e)}")

    elif source_type == "youtube":
        if not youtube_url or not youtube_url.strip():
            raise HTTPException(status_code=400, detail="Please enter a YouTube video URL.")
        if not validate_youtube_url(youtube_url.strip()):
            raise HTTPException(status_code=400, detail="Invalid YouTube URL format. Supported: youtube.com/watch?v=..., youtu.be/..., shorts/...")
        if not name:
            name = "YouTube Viral Clip"

    if not name:
        name = "New Video Project"

    effective_whisper_model = whisper_model or get_system_setting("whisper_model", "base")

    settings_dict = {
        "name": name,
        "source_type": source_type,
        "source_url": youtube_url.strip() if youtube_url else None,
        "mode": mode,
        "clip_count": clip_count,
        "duration_min": duration_min,
        "duration_max": duration_max,
        "aspect_ratios": [aspect_ratio],
        "category": category,
        "spoken_language": spoken_language,
        "subtitle_language": subtitle_language,
        "caption_style": caption_style,
        "whisper_model": effective_whisper_model,
        "youtube_confirm": False
    }

    now_str = time.strftime("%Y-%m-%dT%H:%M:%SZ")
    proj = {
        "id": project_id,
        "name": name,
        "status": "processing",
        "progress": 5,
        "settings": settings_dict,
        "source_video_path": source_video_path,
        "created_at": now_str,
        "updated_at": now_str
    }
    
    try:
        save_project(proj)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error saving project: {str(e)}")

    # Launch processing pipeline as background task
    background_tasks.add_task(process_project_pipeline, project_id)

    return get_project_by_id(project_id)

@app.post("/api/projects/{project_id}/process")
def trigger_process(project_id: str, background_tasks: BackgroundTasks):
    proj = get_project_by_id(project_id)
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    background_tasks.add_task(process_project_pipeline, project_id)
    return {"status": "started"}

@app.post("/api/projects/{project_id}/cancel")
def cancel_job(project_id: str):
    cancel_pipeline(project_id)
    return {"status": "cancelling"}

@app.post("/api/projects/{project_id}/resume")
def resume_job(project_id: str, background_tasks: BackgroundTasks):
    proj = get_project_by_id(project_id)
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    CANCELLED_JOBS.discard(project_id)
    reset_project_for_resume(project_id)
    background_tasks.add_task(process_project_pipeline, project_id)
    return {"status": "resumed"}

# -------------------------------------------------------------
# Clip Editing, Re-render & Project ZIP Archive
# -------------------------------------------------------------
@app.patch("/api/clips/{clip_id}")
def update_clip_endpoint(clip_id: str, updates: Dict[str, Any]):
    updates["id"] = clip_id
    updates["updated_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ")
    save_clip(updates)
    return {"success": True}

@app.post("/api/clips/{clip_id}/render")
def re_render_clip(clip_id: str, updates: Optional[Dict[str, Any]] = None):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM clips WHERE id = ?", (clip_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Clip not found")

    clip = dict(row)
    project_id = clip["project_id"]
    cursor.execute("SELECT source_video_path FROM projects WHERE id = ?", (project_id,))
    proj_row = cursor.fetchone()
    conn.close()

    if not proj_row or not proj_row["source_video_path"]:
        raise HTTPException(status_code=400, detail="Source video path not available for re-rendering")

    source_path = proj_row["source_video_path"]
    if updates:
        for k, v in updates.items():
            clip[k] = v

    out_name = f"{clip_id}.mp4"
    out_path = str(OUTPUTS_DIR / out_name)

    # Parse segments from updates or database
    segments = []
    if "segments" in clip and isinstance(clip["segments"], list):
        segments = clip["segments"]
    elif clip.get("segments_json"):
        try:
            segments = json.loads(clip["segments_json"])
        except Exception:
            segments = []

    # If transcript was customized or fallback needed, synthesize segments
    if (not segments or len(segments) == 0) and clip.get("transcript_text"):
        dur = float(clip["end_time"]) - float(clip["start_time"])
        words = clip["transcript_text"].split()
        w_dur = dur / max(1, len(words))
        c_start = float(clip["start_time"])
        w_objs = [{"word": w, "start": c_start + i * w_dur, "end": c_start + (i + 1) * w_dur} for i, w in enumerate(words)]
        segments = [{
            "id": f"syn_{clip_id}",
            "start": c_start,
            "end": float(clip["end_time"]),
            "text": clip["transcript_text"],
            "words": w_objs
        }]
        clip["segments"] = segments

    ok = render_clip_mp4(
        source_video_path=source_path,
        output_mp4_path=out_path,
        start_sec=float(clip["start_time"]),
        end_sec=float(clip["end_time"]),
        aspect_ratio=clip["aspect_ratio"],
        crop_x=float(clip.get("crop_x", 0)),
        crop_y=float(clip.get("crop_y", 0)),
        zoom=float(clip.get("zoom", 1.0)),
        speech_volume=int(clip.get("speech_volume", 100)),
        resolution="1080p",
        subtitles_enabled=bool(clip.get("subtitles_enabled", True)),
        segments=segments,
        caption_style=clip.get("caption_style", "animated"),
        caption_position=clip.get("caption_position", "bottom"),
        caption_color=clip.get("caption_color", "#FFFFFF"),
        caption_highlight_color=clip.get("caption_highlight_color", "#FACC15"),
        caption_font_size=int(clip.get("caption_font_size", 54))
    )

    if not ok:
        raise HTTPException(status_code=500, detail="Clip rendering failed with FFmpeg")

    clip["video_path"] = f"outputs/{out_name}"
    clip["status"] = "exported"
    clip["updated_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ")
    save_clip(clip)

    clip["video_url"] = f"/media/{clip['video_path']}"
    return clip

@app.get("/api/projects/{project_id}/zip")
def download_project_zip(project_id: str):
    proj = get_project_by_id(project_id)
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")

    zip_filename = f"{project_id}_clips.zip"
    zip_path = OUTPUTS_DIR / zip_filename

    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zipf:
        for clip in proj.get("clips", []):
            vid_path = clip.get("video_path")
            if vid_path:
                full_path = DATA_DIR / vid_path
                if full_path.exists():
                    safe_title = "".join(c for c in clip["title"] if c.isalnum() or c in (' ', '_', '-')).strip()
                    arcname = f"{safe_title}_{clip['aspect_ratio'].replace(':', 'x')}.mp4"
                    zipf.write(full_path, arcname=arcname)

    if not zip_path.exists() or zip_path.stat().st_size == 0:
        raise HTTPException(status_code=404, detail="No rendered video clips found for this project yet. Please render clips first.")

    safe_name = "".join(c for c in proj['name'] if c.isalnum() or c in (' ', '_', '-')).strip()
    return FileResponse(
        path=str(zip_path),
        filename=f"Shortify_{safe_name}_Clips.zip",
        media_type="application/zip"
    )

# -------------------------------------------------------------
# Royalty Free Music Tracks
# -------------------------------------------------------------
@app.get("/api/music/tracks")
def get_music_tracks():
    return [
        {
            "id": "lofi-chill",
            "name": "Midnight Lo-Fi Stream",
            "genre": "Lo-Fi / Relaxed",
            "duration_sec": 145,
            "tempo": "slow",
            "license": "CC0 Public Domain"
        },
        {
            "id": "upbeat-drive",
            "name": "Electronic Bounce",
            "genre": "Upbeat / High Tempo",
            "duration_sec": 120,
            "tempo": "fast",
            "license": "Creative Commons 4.0 By Attribution"
        },
        {
            "id": "story-cinematic",
            "name": "Deep Resonance",
            "genre": "Cinematic / Drama",
            "duration_sec": 180,
            "tempo": "medium",
            "license": "Verified Royalty Free (Commercial Use)"
        },
        {
            "id": "modern-tech",
            "name": "Silicon Horizon",
            "genre": "Ambient Tech",
            "duration_sec": 135,
            "tempo": "medium",
            "license": "Creative Commons Zero"
        }
    ]

# Serve frontend production build if exists
FRONTEND_DIST = Path("frontend/dist")
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")
