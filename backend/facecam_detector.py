"""
AI-Powered Streamer Facecam Detector & Spatial Tracker for Shortify.
Detects persistent webcam overlays in video corners, tracks dynamic camera movements,
handles temporary disappearances, and extracts smooth bounding boxes for reaction clips.
Optimized for 8 GB RAM CPU execution using OpenCV and MediaPipe.
"""

import os
import cv2
import json
import logging
import subprocess
from pathlib import Path
from typing import Dict, Any, List, Optional, Tuple

import numpy as np

from backend.ffmpeg_utils import get_ffmpeg_binary, get_media_info
from backend.visual_analyzer import ensure_face_landmarker_model

logger = logging.getLogger("facecam_detector")
logger.setLevel(logging.INFO)

# Expanded search regions covering all standard streamer webcam overlays
SEARCH_REGIONS = {
    # Left dock (top, mid, bottom) - generous overlap to eliminate blind spots
    "top_left": (0.00, 0.00, 0.45, 0.50),
    "mid_left": (0.00, 0.20, 0.45, 0.80),
    "bottom_left": (0.00, 0.40, 0.45, 1.00),
    
    # Right dock (top, mid, bottom) - generous overlap
    "top_right": (0.55, 0.00, 1.00, 0.50),
    "mid_right": (0.55, 0.20, 1.00, 0.80),
    "bottom_right": (0.55, 0.40, 1.00, 1.00),

    # Center overlays (common on mobile streams / console HUDs)
    "top_center": (0.25, 0.00, 0.75, 0.45),
    "bottom_center": (0.25, 0.55, 0.75, 1.00),
}
# Backward compatibility alias
CORNER_REGIONS = SEARCH_REGIONS

def _extract_frame_rgb(video_path: str, timestamp_sec: float) -> Optional[np.ndarray]:
    """Extracts a single frame as an RGB numpy array using fast FFmpeg rawpipe."""
    ffmpeg_bin = get_ffmpeg_binary()
    info = get_media_info(video_path)
    w = int(info.get("width") or 1920)
    h = int(info.get("height") or 1080)

    cmd = [
        ffmpeg_bin,
        "-ss", f"{timestamp_sec:.2f}",
        "-i", video_path,
        "-vframes", "1",
        "-f", "image2pipe",
        "-vcodec", "rawvideo",
        "-pix_fmt", "rgb24",
        "-"
    ]
    try:
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        raw, _ = proc.communicate(timeout=10)
        expected = w * h * 3
        if proc.returncode == 0 and len(raw) >= expected:
            arr = np.frombuffer(raw[:expected], dtype=np.uint8).reshape((h, w, 3))
            return arr
    except Exception as e:
        logger.debug(f"Frame extraction failed at {timestamp_sec}s: {e}")
    return None


def detect_streamer_facecam(
    video_path: str,
    visual_data: Optional[Dict[str, Any]] = None,
    sample_count: int = 12
) -> Dict[str, Any]:
    """
    Identifies if the video has a streamer facecam overlay, which corner it is in,
    and its default bounding box [x, y, w, h] in pixel coordinates.
    """
    info = get_media_info(video_path)
    duration = float(info.get("duration") or 60.0)
    width = int(info.get("width") or 1920)
    height = int(info.get("height") or 1080)

    # 1. Fast path: Inspect existing visual_data tracks if available
    corner_face_counts = {k: 0 for k in CORNER_REGIONS}
    corner_face_boxes = {k: [] for k in CORNER_REGIONS}

    if visual_data and visual_data.get("tracks"):
        tracks = visual_data.get("tracks", [])
        total_detections = 0
        for track in tracks:
            for obs in track.get("history", []):
                total_detections += 1
                bx, by, bw, bh = obs.get("box", [0, 0, 0, 0])
                cx = bx + bw / 2.0
                cy = by + bh / 2.0
                for cname, (x1, y1, x2, y2) in CORNER_REGIONS.items():
                    if x1 <= cx <= x2 and y1 <= cy <= y2:
                        corner_face_counts[cname] += 1
                        corner_face_boxes[cname].append((bx, by, bw, bh))

        # Check if any corner has high face persistence (> 15% of all frame detections)
        for cname, count in corner_face_counts.items():
            if count >= 5 and (count / max(1, total_detections)) > 0.15:
                boxes = corner_face_boxes[cname]
                med_bx = float(np.median([b[0] for b in boxes]))
                med_by = float(np.median([b[1] for b in boxes]))
                med_bw = float(np.median([b[2] for b in boxes]))
                med_bh = float(np.median([b[3] for b in boxes]))
                
                # Compute facecam container box
                facecam_box = _compute_facecam_box(
                    med_bx * width, med_by * height, med_bw * width, med_bh * height,
                    width, height, cname
                )
                logger.info(f"Facecam detected via visual track: corner={cname}, box={facecam_box}")
                return {
                    "has_facecam": True,
                    "corner": cname,
                    "bbox": facecam_box,
                    "confidence": min(1.0, count / 20.0),
                    "video_width": width,
                    "video_height": height,
                }

    # 2. Standalone spatial cluster scan:
    # Samples frames across video and finds static, persistent face clusters
    sample_times = np.linspace(duration * 0.05, duration * 0.90, num=sample_count)
    cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
    face_cascade = cv2.CascadeClassifier(cascade_path) if os.path.exists(cascade_path) else None
    if not face_cascade:
        return {"has_facecam": False}

    all_faces = []
    for t in sample_times:
        frame_rgb = _extract_frame_rgb(video_path, t)
        if frame_rgb is None:
            continue
        gray = cv2.cvtColor(frame_rgb, cv2.COLOR_RGB2GRAY)
        faces = face_cascade.detectMultiScale(
            gray,
            scaleFactor=1.1,
            minNeighbors=3,
            minSize=(35, 35)
        )
        for (fx, fy, fw, fh) in faces:
            all_faces.append((fx, fy, fw, fh, t))

    # Cluster detections by spatial proximity (within 90px centroid distance)
    clusters = []
    for (fx, fy, fw, fh, t) in all_faces:
        cx = fx + fw / 2.0
        cy = fy + fh / 2.0
        matched = False
        for cl in clusters:
            cl_cx = np.mean([b[0] + b[2] / 2.0 for b in cl["boxes"]])
            cl_cy = np.mean([b[1] + b[3] / 2.0 for b in cl["boxes"]])
            if abs(cx - cl_cx) < 90 and abs(cy - cl_cy) < 90:
                cl["boxes"].append((fx, fy, fw, fh))
                cl["times"].append(t)
                matched = True
                break
        if not matched:
            clusters.append({"boxes": [(fx, fy, fw, fh)], "times": [t]})

    # Find the most persistent, spatially stable cluster
    # A true streamer webcam has high persistence (>= 25% of frames) and low spatial variance (std < 65px)
    best_cluster = None
    best_score = -1.0
    min_required_hits = max(3, int(sample_count * 0.25))

    for cl in clusters:
        cnt = len(cl["boxes"])
        if cnt >= min_required_hits:
            cxs = [b[0] + b[2] / 2.0 for b in cl["boxes"]]
            cys = [b[1] + b[3] / 2.0 for b in cl["boxes"]]
            std_x = float(np.std(cxs))
            std_y = float(np.std(cys))
            if std_x < 65.0 and std_y < 65.0:
                score = cnt / (1.0 + (std_x + std_y) / 15.0)
                if score > best_score:
                    best_score = score
                    best_cluster = {
                        "boxes": cl["boxes"],
                        "count": cnt,
                        "mean_x": float(np.median([b[0] for b in cl["boxes"]])),
                        "mean_y": float(np.median([b[1] for b in cl["boxes"]])),
                        "mean_w": float(np.median([b[2] for b in cl["boxes"]])),
                        "mean_h": float(np.median([b[3] for b in cl["boxes"]])),
                        "std_x": std_x,
                        "std_y": std_y,
                    }

    if best_cluster:
        mx = best_cluster["mean_x"]
        my = best_cluster["mean_y"]
        mw = best_cluster["mean_w"]
        mh = best_cluster["mean_h"]

        # Determine dock region
        cx_norm = (mx + mw / 2.0) / float(width)
        cy_norm = (my + mh / 2.0) / float(height)
        horiz = "left" if cx_norm < 0.40 else ("right" if cx_norm > 0.60 else "center")
        vert = "top" if cy_norm < 0.40 else ("bottom" if cy_norm > 0.60 else "mid")
        corner_name = f"{vert}_{horiz}"

        facecam_box = _compute_facecam_box(mx, my, mw, mh, width, height, corner_name)
        conf = min(1.0, best_cluster["count"] / float(sample_count))
        logger.info(
            f"[Facecam] Spatially clustered streamer facecam at {corner_name}: "
            f"box={facecam_box}, hits={best_cluster['count']}/{sample_count}, conf={conf:.2f}"
        )
        return {
            "has_facecam": True,
            "corner": corner_name,
            "bbox": facecam_box,
            "confidence": conf,
            "video_width": width,
            "video_height": height,
        }

    logger.info("[Facecam] No persistent streamer facecam overlay detected.")
    return {"has_facecam": False}


def _compute_facecam_box(
    face_x: float,
    face_y: float,
    face_w: float,
    face_h: float,
    video_w: int,
    video_h: int,
    corner: str
) -> List[int]:
    """
    Computes an aesthetically proportioned webcam container box [x, y, w, h]
    centered around the detected streamer face, with upper torso room and border snapping.
    """
    # 1. Target aspect ratio (16:9 or 16:10 standard webcam)
    cam_ar = 16.0 / 10.0
    
    # 2. Width: ~3.5x face width, bounded between 18% and 34% of screen width
    box_w = int(np.clip(face_w * 3.4, video_w * 0.18, video_w * 0.34))
    box_h = int(box_w / cam_ar)

    # 3. Position box: center face horizontally, headroom 38%
    face_cx = face_x + face_w / 2.0
    face_cy = face_y + face_h / 2.0
    box_x = int(face_cx - box_w * 0.5)
    box_y = int(face_cy - box_h * 0.40)

    # 4. Snap to frame boundaries if near the edge (streamer cameras snap to borders)
    snap_margin = 40
    if "right" in corner and (box_x + box_w > video_w - snap_margin):
        box_x = video_w - box_w - 10
    elif "left" in corner and box_x < snap_margin:
        box_x = 10

    if "top" in corner and box_y < snap_margin:
        box_y = 10
    elif "bottom" in corner and (box_y + box_h > video_h - snap_margin):
        box_y = video_h - box_h - 10

    # 5. Ensure box is strictly within bounds
    box_x = max(0, min(video_w - box_w, box_x))
    box_y = max(0, min(video_h - box_h, box_y))

    # Even dimensions for FFmpeg x264 encoders
    box_w = (box_w // 2) * 2
    box_h = (box_h // 2) * 2
    return [box_x, box_y, box_w, box_h]


def track_facecam_for_clip(
    video_path: str,
    default_bbox: List[int],
    start_sec: float,
    end_sec: float,
    step_sec: float = 1.0
) -> Dict[str, Any]:
    """
    Tracks facecam presence and dynamic position shifts across a specific clip interval.
    Applies exponential smoothing (EMA) to prevent crop jitter.
    Detects disappearance intervals when streamer temporarily hides camera.
    """
    clip_dur = end_sec - start_sec
    sample_times = np.arange(start_sec, end_sec, step_sec)
    if len(sample_times) == 0:
        sample_times = [start_sec]

    model_path = ensure_face_landmarker_model()
    if not model_path or not model_path.exists():
        return {
            "bbox": default_bbox,
            "always_visible": True,
            "visibility_ratio": 1.0,
            "disappear_intervals": []
        }

    info = get_media_info(video_path)
    video_w = int(info.get("width") or 1920)
    video_h = int(info.get("height") or 1080)

    # OpenCV Haar cascade for fast tracking
    cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
    face_cascade = cv2.CascadeClassifier(cascade_path) if os.path.exists(cascade_path) else None

    # Initial box
    curr_x, curr_y, curr_w, curr_h = default_bbox
    smoothed_boxes = []
    visible_flags = []

    for t in sample_times:
        frame_rgb = _extract_frame_rgb(video_path, t)
        if frame_rgb is None:
            smoothed_boxes.append([curr_x, curr_y, curr_w, curr_h])
            visible_flags.append(True)
            continue

        margin_x = int(curr_w * 0.25)
        margin_y = int(curr_h * 0.25)
        px1 = max(0, curr_x - margin_x)
        py1 = max(0, curr_y - margin_y)
        px2 = min(video_w, curr_x + curr_w + margin_x)
        py2 = min(video_h, curr_y + curr_h + margin_y)

        crop_rgb = frame_rgb[py1:py2, px1:px2]
        crop_gray = cv2.cvtColor(crop_rgb, cv2.COLOR_RGB2GRAY)
        found_face = False
        target_box = None

        if face_cascade:
            faces = face_cascade.detectMultiScale(
                crop_gray,
                scaleFactor=1.1,
                minNeighbors=3,
                minSize=(30, 30)
            )
            if len(faces) > 0:
                fx, fy, fw, fh = faces[0]
                gx = px1 + fx
                gy = py1 + fy
                corner = "right" if curr_x > video_w // 2 else "left"
                corner += "_top" if curr_y < video_h // 2 else "_bottom"
                target_box = _compute_facecam_box(gx, gy, fw, fh, video_w, video_h, corner)
                found_face = True

        if found_face and target_box:
            alpha = 0.20
            curr_x = int(curr_x * (1.0 - alpha) + target_box[0] * alpha)
            curr_y = int(curr_y * (1.0 - alpha) + target_box[1] * alpha)
            curr_w = int(curr_w * (1.0 - alpha) + target_box[2] * alpha)
            curr_h = int(curr_h * (1.0 - alpha) + target_box[3] * alpha)
            visible_flags.append(True)
        else:
            visible_flags.append(False)

        smoothed_boxes.append([curr_x, curr_y, curr_w, curr_h])

    vis_count = sum(1 for v in visible_flags if v)
    vis_ratio = vis_count / max(1, len(visible_flags))

    # Detect contiguous disappearance intervals (seconds relative to clip start)
    disappear_intervals = []
    in_disappear = False
    start_dis = 0.0
    for i, is_vis in enumerate(visible_flags):
        rel_time = i * step_sec
        if not is_vis and not in_disappear:
            in_disappear = True
            start_dis = rel_time
        elif is_vis and in_disappear:
            in_disappear = False
            if rel_time - start_dis >= 1.5:  # only log significant disappearance >= 1.5s
                disappear_intervals.append((start_dis, rel_time))
    if in_disappear:
        disappear_intervals.append((start_dis, clip_dur))

    final_box = smoothed_boxes[-1] if smoothed_boxes else default_bbox
    final_box = [(v // 2) * 2 for v in final_box]

    return {
        "bbox": final_box,
        "always_visible": len(disappear_intervals) == 0,
        "visibility_ratio": vis_ratio,
        "disappear_intervals": disappear_intervals
    }
