import sqlite3
import json
import os
import shutil
import time
import secrets
from typing import Dict, Any, List, Optional
from pathlib import Path

BASE_DIR = Path(".")
DATA_DIR = Path("data")
UPLOADS_DIR = DATA_DIR / "uploads"
OUTPUTS_DIR = DATA_DIR / "outputs"
THUMBNAILS_DIR = DATA_DIR / "thumbnails"
STREAMS_DIR = DATA_DIR / "streams"
DB_PATH = DATA_DIR / "shortify.db"

def init_db():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
    THUMBNAILS_DIR.mkdir(parents=True, exist_ok=True)
    STREAMS_DIR.mkdir(parents=True, exist_ok=True)

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        status TEXT NOT NULL,
        progress INTEGER DEFAULT 0,
        settings_json TEXT NOT NULL,
        source_video_path TEXT,
        source_video_url TEXT,
        duration REAL DEFAULT 0,
        error_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS stages (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        stage_key TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        status TEXT NOT NULL,
        progress INTEGER DEFAULT 0,
        detail TEXT,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS clips (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        title TEXT NOT NULL,
        start_time REAL NOT NULL,
        end_time REAL NOT NULL,
        duration REAL NOT NULL,
        aspect_ratio TEXT NOT NULL,
        viral_score INTEGER NOT NULL,
        viral_reason TEXT,
        viral_factors_json TEXT,
        thumbnail_path TEXT,
        video_path TEXT,
        caption_style TEXT DEFAULT 'animated',
        caption_position TEXT DEFAULT 'bottom',
        subtitles_enabled INTEGER DEFAULT 1,
        caption_color TEXT DEFAULT '#FFFFFF',
        caption_highlight_color TEXT DEFAULT '#FACC15',
        caption_font_size INTEGER DEFAULT 54,
        segments_json TEXT DEFAULT '[]',
        crop_x REAL DEFAULT 0,
        crop_y REAL DEFAULT 0,
        zoom REAL DEFAULT 1.0,
        face_tracking INTEGER DEFAULT 1,
        music_track_id TEXT,
        speech_volume INTEGER DEFAULT 100,
        music_volume INTEGER DEFAULT 25,
        metadata_json TEXT,
        transcript_text TEXT,
        status TEXT DEFAULT 'ready',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
    )
    """)

    # Schema migration: Add columns to existing clips table if missing
    cursor.execute("PRAGMA table_info(clips)")
    existing_cols = {col[1] for col in cursor.fetchall()}
    migrations = [
        ("subtitles_enabled", "INTEGER DEFAULT 1"),
        ("caption_color", "TEXT DEFAULT '#FFFFFF'"),
        ("caption_highlight_color", "TEXT DEFAULT '#FACC15'"),
        ("caption_font_size", "INTEGER DEFAULT 54"),
        ("segments_json", "TEXT DEFAULT '[]'"),
        ("viral_video_path", "TEXT"),
        ("reaction_video_path", "TEXT"),
        ("combined_video_path", "TEXT"),
        ("reaction_layout", "TEXT DEFAULT 'top_bottom'"),
        ("has_facecam", "INTEGER DEFAULT 0"),
        ("facecam_data_json", "TEXT DEFAULT '{}'")
    ]
    for col_name, col_type in migrations:
        if col_name not in existing_cols:
            try:
                cursor.execute(f"ALTER TABLE clips ADD COLUMN {col_name} {col_type}")
            except Exception as e:
                print(f"Migration notice for {col_name}:", e)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS system_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS live_streams (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        platform TEXT NOT NULL,
        channel_name TEXT,
        stream_url TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'idle',
        started_at TEXT,
        ended_at TEXT,
        total_duration REAL DEFAULT 0,
        clips_count INTEGER DEFAULT 0,
        settings_json TEXT DEFAULT '{}',
        reconnect_count INTEGER DEFAULT 0,
        last_active_at TEXT,
        error_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'info',
        link TEXT,
        is_read INTEGER DEFAULT 0,
        created_at TEXT NOT NULL
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS remote_devices (
        id TEXT PRIMARY KEY,
        device_name TEXT NOT NULL,
        device_type TEXT NOT NULL DEFAULT 'mobile',
        token_hash TEXT NOT NULL,
        last_seen TEXT NOT NULL,
        is_active INTEGER DEFAULT 1,
        ip_address TEXT,
        created_at TEXT NOT NULL
    )
    """)

    conn.commit()
    conn.close()

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

# Helper functions for system settings
def get_system_setting(key: str, default: Any = None) -> Any:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT value FROM system_settings WHERE key = ?", (key,))
    row = cursor.fetchone()
    conn.close()
    if row:
        val_str = row["value"]
        try:
            return json.loads(val_str)
        except Exception:
            return val_str
    return default

def save_system_setting(key: str, value: Any):
    conn = get_db_connection()
    cursor = conn.cursor()
    val_str = json.dumps(value) if not isinstance(value, str) else value
    cursor.execute("INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)", (key, val_str))
    conn.commit()
    conn.close()

def get_all_system_settings() -> Dict[str, Any]:
    total, used, free = shutil.disk_usage(".")
    defaults = {
        "engine_mode": "local",
        "whisper_model": "base",
        "whisper_threads": min(4, max(1, os.cpu_count() or 4)),
        "ffmpeg_detected": True,
        "ffmpeg_path": "ffmpeg",
        "ffprobe_path": "ffprobe",
        "cloud_enabled": True,
        "gemini_model": "gemini-3.5-flash-lite",
        "disk_total_gb": total // (1024**3),
        "disk_free_gb": free // (1024**3),
        "max_parallel_jobs": 1,
        "interface_language": "en"
    }
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT key, value FROM system_settings")
    rows = cursor.fetchall()
    conn.close()
    for r in rows:
        k = r["key"]
        v = r["value"]
        try:
            defaults[k] = json.loads(v)
        except Exception:
            defaults[k] = v
    return defaults

def save_all_system_settings(settings: Dict[str, Any]):
    conn = get_db_connection()
    cursor = conn.cursor()
    for k, v in settings.items():
        val_str = json.dumps(v) if not isinstance(v, str) else v
        cursor.execute("INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)", (k, val_str))
    conn.commit()
    conn.close()

def reset_project_for_resume(project_id: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
    UPDATE stages SET status = 'pending', progress = 0, detail = ''
    WHERE project_id = ? AND status IN ('failed', 'cancelled')
    """, (project_id,))
    cursor.execute("""
    UPDATE projects SET status = 'processing', error_message = NULL
    WHERE id = ?
    """, (project_id,))
    conn.commit()
    conn.close()


def recover_orphaned_jobs() -> int:
    """
    Marks any projects left in 'processing' status from a previous server run as
    interrupted/failed so they don't stay frozen forever in the UI after a restart.
    Also resets orphaned active live_streams to 'stopped'.
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    now_str = time.strftime("%Y-%m-%dT%H:%M:%SZ")

    cursor.execute("SELECT id FROM projects WHERE status = 'processing'")
    orphaned_ids = [row["id"] for row in cursor.fetchall()]

    if orphaned_ids:
        msg = "Processing was interrupted when the server restarted. Click Resume Processing to continue."
        for pid in orphaned_ids:
            cursor.execute(
                "UPDATE projects SET status = 'failed', error_message = ?, updated_at = ? WHERE id = ?",
                (msg, now_str, pid)
            )
            cursor.execute(
                "UPDATE stages SET status = 'failed', detail = ?, updated_at = ? WHERE project_id = ? AND status = 'in_progress'",
                ("Interrupted by server restart.", now_str, pid)
            )

    cursor.execute(
        "UPDATE live_streams SET status = 'stopped', updated_at = ? WHERE status IN ('live', 'starting', 'reconnecting')",
        (now_str,)
    )
    conn.commit()
    conn.close()
    return len(orphaned_ids)

def save_project(proj: Dict[str, Any]):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
    INSERT OR REPLACE INTO projects (
        id, name, status, progress, settings_json, source_video_path,
        source_video_url, duration, error_message, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        proj["id"],
        proj["name"],
        proj.get("status", "draft"),
        proj.get("progress", 0),
        json.dumps(proj.get("settings", {})),
        proj.get("source_video_path"),
        proj.get("source_video_url"),
        proj.get("duration", 0.0),
        proj.get("error_message"),
        proj.get("created_at", time.strftime("%Y-%m-%dT%H:%M:%SZ")),
        proj.get("updated_at", time.strftime("%Y-%m-%dT%H:%M:%SZ"))
    ))
    conn.commit()
    conn.close()

def update_project_status(project_id: str, status: str, progress: int = None, error: str = None):
    conn = get_db_connection()
    cursor = conn.cursor()
    now_str = time.strftime("%Y-%m-%dT%H:%M:%SZ")
    if progress is not None and error is not None:
        cursor.execute("UPDATE projects SET status = ?, progress = ?, error_message = ?, updated_at = ? WHERE id = ?",
                       (status, progress, error, now_str, project_id))
    elif progress is not None:
        cursor.execute("UPDATE projects SET status = ?, progress = ?, updated_at = ? WHERE id = ?",
                       (status, progress, now_str, project_id))
    elif error is not None:
        cursor.execute("UPDATE projects SET status = ?, error_message = ?, updated_at = ? WHERE id = ?",
                       (status, error, now_str, project_id))
    else:
        cursor.execute("UPDATE projects SET status = ?, updated_at = ? WHERE id = ?",
                       (status, now_str, project_id))
    conn.commit()
    conn.close()

def _format_clip_row(c_dict: Dict[str, Any]) -> Dict[str, Any]:
    try:
        c_dict["viral_factors"] = json.loads(c_dict["viral_factors_json"]) if c_dict.get("viral_factors_json") else {}
        c_dict["metadata"] = json.loads(c_dict["metadata_json"]) if c_dict.get("metadata_json") else {}
        c_dict["segments"] = json.loads(c_dict["segments_json"]) if c_dict.get("segments_json") else []
        c_dict["facecam_data"] = json.loads(c_dict["facecam_data_json"]) if c_dict.get("facecam_data_json") else {}
    except Exception:
        pass

    if c_dict.get("thumbnail_path"):
        c_dict["thumbnail_url"] = f"/media/{c_dict['thumbnail_path']}"
    if c_dict.get("video_path"):
        c_dict["video_url"] = f"/media/{c_dict['video_path']}"

    # Paired dual-video paths and preview URLs
    if c_dict.get("viral_video_path"):
        c_dict["viral_video_url"] = f"/media/{c_dict['viral_video_path']}"
    elif c_dict.get("video_path"):
        c_dict["viral_video_url"] = f"/media/{c_dict['video_path']}"
    else:
        c_dict["viral_video_url"] = None

    if c_dict.get("reaction_video_path"):
        c_dict["reaction_video_url"] = f"/media/{c_dict['reaction_video_path']}"
    else:
        c_dict["reaction_video_url"] = None

    if c_dict.get("combined_video_path"):
        c_dict["combined_video_url"] = f"/media/{c_dict['combined_video_path']}"
    else:
        c_dict["combined_video_url"] = None

    c_dict["has_facecam"] = bool(c_dict.get("has_facecam", 0))
    c_dict["reaction_layout"] = c_dict.get("reaction_layout") or "top_bottom"
    c_dict["subtitles_enabled"] = bool(c_dict.get("subtitles_enabled", 1))
    return c_dict

def get_all_projects() -> List[Dict[str, Any]]:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM projects ORDER BY created_at DESC")
    rows = cursor.fetchall()
    projects = []
    for r in rows:
        p_dict = dict(r)
        try:
            p_dict["settings"] = json.loads(p_dict["settings_json"])
        except Exception:
            p_dict["settings"] = {}

        cursor.execute("SELECT * FROM stages WHERE project_id = ? ORDER BY id ASC", (p_dict["id"],))
        s_rows = cursor.fetchall()
        p_dict["stages"] = [dict(s) for s in s_rows]

        cursor.execute("SELECT * FROM clips WHERE project_id = ? ORDER BY viral_score DESC", (p_dict["id"],))
        c_rows = cursor.fetchall()
        p_dict["clips"] = [_format_clip_row(dict(c)) for c in c_rows]
        projects.append(p_dict)
    conn.close()
    return projects

def get_project_by_id(project_id: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM projects WHERE id = ?", (project_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        return None
    p_dict = dict(row)
    try:
        p_dict["settings"] = json.loads(p_dict["settings_json"])
    except Exception:
        p_dict["settings"] = {}

    cursor.execute("SELECT * FROM stages WHERE project_id = ? ORDER BY id ASC", (project_id,))
    s_rows = cursor.fetchall()
    p_dict["stages"] = [dict(s) for s in s_rows]

    cursor.execute("SELECT * FROM clips WHERE project_id = ? ORDER BY viral_score DESC", (project_id,))
    c_rows = cursor.fetchall()
    p_dict["clips"] = [_format_clip_row(dict(c)) for c in c_rows]
    conn.close()
    return p_dict

def delete_project_by_id(project_id: str) -> bool:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM clips WHERE project_id = ?", (project_id,))
    cursor.execute("DELETE FROM stages WHERE project_id = ?", (project_id,))
    cursor.execute("DELETE FROM projects WHERE id = ?", (project_id,))
    conn.commit()
    conn.close()
    return True

def get_clip_by_id(clip_id: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM clips WHERE id = ?", (clip_id,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    return _format_clip_row(dict(row))

def save_clip(clip: Dict[str, Any]):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
    INSERT OR REPLACE INTO clips (
        id, project_id, title, start_time, end_time, duration, aspect_ratio,
        viral_score, viral_reason, viral_factors_json, thumbnail_path, video_path,
        caption_style, caption_position, subtitles_enabled, caption_color,
        caption_highlight_color, caption_font_size, segments_json,
        crop_x, crop_y, zoom, face_tracking, music_track_id, speech_volume,
        music_volume, metadata_json, transcript_text, status, created_at, updated_at,
        viral_video_path, reaction_video_path, combined_video_path, reaction_layout,
        has_facecam, facecam_data_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        clip["id"],
        clip["project_id"],
        clip["title"],
        float(clip["start_time"]),
        float(clip["end_time"]),
        float(clip["duration"]),
        clip.get("aspect_ratio", "9:16"),
        int(clip.get("viral_score", 80)),
        clip.get("viral_reason", ""),
        json.dumps(clip.get("viral_factors", {})),
        clip.get("thumbnail_path"),
        clip.get("video_path"),
        clip.get("caption_style", "animated"),
        clip.get("caption_position", "bottom"),
        1 if clip.get("subtitles_enabled", True) else 0,
        clip.get("caption_color", "#FFFFFF"),
        clip.get("caption_highlight_color", "#FACC15"),
        int(clip.get("caption_font_size", 54)),
        json.dumps(clip.get("segments", [])),
        clip.get("crop_x", 0),
        clip.get("crop_y", 0),
        clip.get("zoom", 1.0),
        1 if clip.get("face_tracking", True) else 0,
        clip.get("music_track_id"),
        clip.get("speech_volume", 100),
        clip.get("music_volume", 25),
        json.dumps(clip.get("metadata", {})),
        clip.get("transcript_text", ""),
        clip.get("status", "ready"),
        clip.get("created_at") or time.strftime("%Y-%m-%dT%H:%M:%SZ"),
        clip.get("updated_at") or time.strftime("%Y-%m-%dT%H:%M:%SZ"),
        clip.get("viral_video_path"),
        clip.get("reaction_video_path"),
        clip.get("combined_video_path"),
        clip.get("reaction_layout", "top_bottom"),
        1 if clip.get("has_facecam") else 0,
        json.dumps(clip.get("facecam_data", {})) if isinstance(clip.get("facecam_data"), dict) else clip.get("facecam_data_json", "{}")
    ))
    conn.commit()
    conn.close()

def save_stage(stage: Dict[str, Any]):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
    INSERT OR REPLACE INTO stages (
        id, project_id, stage_key, name, description, status, progress, detail, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    """, (
        stage["id"],
        stage["project_id"],
        stage.get("stage_key", stage["id"]),
        stage["name"],
        stage.get("description", ""),
        stage["status"],
        stage.get("progress", 0),
        stage.get("detail", "")
    ))
    conn.commit()
    conn.close()

# ---------------------------------------------------------------------------
# Live Stream Management Helpers
# ---------------------------------------------------------------------------
def save_live_stream(stream: Dict[str, Any]):
    conn = get_db_connection()
    cursor = conn.cursor()
    now_str = time.strftime("%Y-%m-%dT%H:%M:%SZ")
    cursor.execute("""
    INSERT OR REPLACE INTO live_streams (
        id, title, platform, channel_name, stream_url, status, started_at, ended_at,
        total_duration, clips_count, settings_json, reconnect_count, last_active_at,
        error_message, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        stream["id"],
        stream["title"],
        stream.get("platform", "rtmp"),
        stream.get("channel_name", ""),
        stream["stream_url"],
        stream.get("status", "idle"),
        stream.get("started_at"),
        stream.get("ended_at"),
        float(stream.get("total_duration", 0.0)),
        int(stream.get("clips_count", 0)),
        json.dumps(stream.get("settings", {})),
        int(stream.get("reconnect_count", 0)),
        stream.get("last_active_at") or now_str,
        stream.get("error_message"),
        stream.get("created_at") or now_str,
        now_str
    ))
    conn.commit()
    conn.close()

def get_live_stream_by_id(stream_id: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM live_streams WHERE id = ?", (stream_id,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    res = dict(row)
    try:
        res["settings"] = json.loads(res.get("settings_json") or "{}")
    except Exception:
        res["settings"] = {}
    return res

def get_all_live_streams() -> List[Dict[str, Any]]:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM live_streams ORDER BY updated_at DESC")
    rows = cursor.fetchall()
    conn.close()
    results = []
    for r in rows:
        d = dict(r)
        try:
            d["settings"] = json.loads(d.get("settings_json") or "{}")
        except Exception:
            d["settings"] = {}
        results.append(d)
    return results

def update_live_stream_status(stream_id: str, status: str, error: Optional[str] = None, clips_increment: int = 0):
    conn = get_db_connection()
    cursor = conn.cursor()
    now_str = time.strftime("%Y-%m-%dT%H:%M:%SZ")
    if clips_increment > 0:
        cursor.execute("""
        UPDATE live_streams 
        SET status = ?, error_message = ?, clips_count = clips_count + ?, updated_at = ?, last_active_at = ?
        WHERE id = ?
        """, (status, error, clips_increment, now_str, now_str, stream_id))
    else:
        cursor.execute("""
        UPDATE live_streams 
        SET status = ?, error_message = ?, updated_at = ?, last_active_at = ?
        WHERE id = ?
        """, (status, error, now_str, now_str, stream_id))
    conn.commit()
    conn.close()

def delete_live_stream(stream_id: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM live_streams WHERE id = ?", (stream_id,))
    cursor.execute("DELETE FROM clips WHERE project_id = ?", (stream_id,))
    conn.commit()
    conn.close()

# ---------------------------------------------------------------------------
# Notifications Helpers
# ---------------------------------------------------------------------------
def add_notification(title: str, message: str, n_type: Any = "info", link: Optional[str] = None) -> Dict[str, Any]:
    conn = get_db_connection()
    cursor = conn.cursor()
    nid = f"notif_{int(time.time() * 1000)}_{secrets.token_hex(2)}"
    now_str = time.strftime("%Y-%m-%dT%H:%M:%SZ")
    safe_type = n_type if isinstance(n_type, str) else "info"
    safe_link = link if isinstance(link, str) else None
    cursor.execute("""
    INSERT INTO notifications (id, title, message, type, link, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?)
    """, (nid, str(title), str(message), safe_type, safe_link, now_str))
    conn.commit()
    conn.close()
    return {"id": nid, "title": str(title), "message": str(message), "type": safe_type, "link": safe_link, "is_read": False, "created_at": now_str}

def get_notifications(limit: int = 50) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM notifications ORDER BY created_at DESC LIMIT ?", (limit,))
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

def mark_notification_read(notif_id: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE notifications SET is_read = 1 WHERE id = ?", (notif_id,))
    conn.commit()
    conn.close()

def clear_all_notifications():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM notifications")
    conn.commit()
    conn.close()

# ---------------------------------------------------------------------------
# Remote Control Device Helpers
# ---------------------------------------------------------------------------
def register_remote_device(device_name: str, device_type: str = "mobile", ip_address: Optional[str] = None) -> Dict[str, Any]:
    conn = get_db_connection()
    cursor = conn.cursor()
    dev_id = f"dev_{int(time.time())}_{secrets.token_hex(4)}"
    token = f"tok_{secrets.token_urlsafe(32)}"
    now_str = time.strftime("%Y-%m-%dT%H:%M:%SZ")
    cursor.execute("""
    INSERT INTO remote_devices (id, device_name, device_type, token_hash, last_seen, is_active, ip_address, created_at)
    VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    """, (dev_id, device_name, device_type, token, now_str, ip_address, now_str))
    conn.commit()
    conn.close()
    return {"device_id": dev_id, "token": token, "device_name": device_name, "created_at": now_str}

def get_remote_devices() -> List[Dict[str, Any]]:
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, device_name, device_type, last_seen, is_active, ip_address, created_at FROM remote_devices ORDER BY last_seen DESC")
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

def verify_device_token(token: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    cursor = conn.cursor()
    now_str = time.strftime("%Y-%m-%dT%H:%M:%SZ")
    cursor.execute("SELECT * FROM remote_devices WHERE token_hash = ? AND is_active = 1", (token,))
    row = cursor.fetchone()
    if row:
        cursor.execute("UPDATE remote_devices SET last_seen = ? WHERE token_hash = ?", (now_str, token))
        conn.commit()
    conn.close()
    return dict(row) if row else None

def revoke_remote_device(device_id: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE remote_devices SET is_active = 0 WHERE id = ?", (device_id,))
    conn.commit()
    conn.close()
