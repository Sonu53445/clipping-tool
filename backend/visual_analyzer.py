import os
import gc
import json
import math
import time
import subprocess
import threading
import urllib.request
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Dict, Any, List, Optional, Callable, Tuple

import numpy as np

from backend.ffmpeg_utils import get_ffmpeg_binary, get_media_info

# Model caching & thread safety for 8 GB RAM Windows 11 systems
_VISION_LOCK = threading.Lock()
_FACE_LANDMARKER = None
_MODEL_PATH = Path("data/models/face_landmarker.task")
_MODEL_URL = (
    "https://storage.googleapis.com/mediapipe-models/"
    "face_landmarker/face_landmarker/float16/1/face_landmarker.task"
)
CHECKPOINTS_DIR = Path("data/checkpoints")


# Human-readable, non-presumptive labels for visible facial expressions
EXPRESSION_DISPLAY_LABELS = {
    "smiling": "visible expression: smiling",
    "laughing": "visible expression: laughing",
    "surprise": "possible surprise reaction",
    "excitement": "possible excitement reaction",
    "sadness": "possible sadness expression",
    "anger": "possible anger/frustration expression",
    "confusion": "possible confusion expression",
    "fear": "possible fear reaction",
    "neutral": "visible expression: neutral",
    "strong_reaction": "strong visible emotional reaction",
}


@dataclass
class VisualAnalysisConfig:
    """Configurable sampling & detection parameters optimized for 8 GB RAM CPU."""
    base_fps: float = 1.2                # Coarse scan rate (1-2 fps recommended)
    reaction_fps: float = 3.0            # High-detail sampling around detected reactions
    reaction_window_sec: float = 2.0     # +/- seconds around reaction/audio peak for dense scan
    dedup_mad_threshold: float = 2.5     # Skip static/identical frames (mean abs pixel diff 0..255)
    max_faces: int = 5                   # Track up to 5 simultaneous faces
    min_detection_confidence: float = 0.5
    min_presence_confidence: float = 0.5
    inference_width: int = 640           # Optimal balance of multi-face recall & CPU speed
    max_coarse_frames: int = 350         # Safety cap for long videos on 8 GB RAM
    max_refinement_frames: int = 80      # Cap extra Pass-2 reaction refinement frames
    enable_adaptive_refinement: bool = True


def ensure_face_landmarker_model() -> Optional[Path]:
    """Ensures the lightweight (~3.7 MB) MediaPipe FaceLandmarker model is cached locally."""
    if _MODEL_PATH.exists() and _MODEL_PATH.stat().st_size > 100_000:
        return _MODEL_PATH
    try:
        _MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
        print(f"[VisualAnalyzer] Downloading MediaPipe FaceLandmarker model (~3.7 MB) to {_MODEL_PATH}...")
        urllib.request.urlretrieve(_MODEL_URL, str(_MODEL_PATH))
        if _MODEL_PATH.exists() and _MODEL_PATH.stat().st_size > 100_000:
            print(f"[VisualAnalyzer] Model cached ({_MODEL_PATH.stat().st_size / (1024*1024):.2f} MB).")
            return _MODEL_PATH
    except Exception as e:
        print(f"[VisualAnalyzer] Could not download FaceLandmarker model: {e}")
    return None


def get_face_landmarker(config: VisualAnalysisConfig):
    """
    Lazily initializes a single MediaPipe FaceLandmarker instance with
    52 ARKit blendshapes enabled. Uses CPU delegate (~80 MB RAM).
    """
    global _FACE_LANDMARKER
    with _VISION_LOCK:
        if _FACE_LANDMARKER is not None:
            return _FACE_LANDMARKER

        model_path = ensure_face_landmarker_model()
        if not model_path:
            return None

        import mediapipe as mp
        from mediapipe.tasks import python as mp_python
        from mediapipe.tasks.python import vision

        options = vision.FaceLandmarkerOptions(
            base_options=mp_python.BaseOptions(model_asset_path=str(model_path)),
            running_mode=vision.RunningMode.IMAGE,
            output_face_blendshapes=True,
            output_facial_transformation_matrixes=False,
            num_faces=config.max_faces,
            min_face_detection_confidence=config.min_detection_confidence,
            min_face_presence_confidence=config.min_presence_confidence,
            min_tracking_confidence=0.5,
        )
        _FACE_LANDMARKER = vision.FaceLandmarker.create_from_options(options)
        print(
            f"[VisualAnalyzer] Initialized MediaPipe FaceLandmarker "
            f"(52 ARKit blendshapes, num_faces={config.max_faces}, CPU mode)."
        )
        return _FACE_LANDMARKER


def release_visual_models():
    """Explicitly closes and frees the MediaPipe FaceLandmarker from RAM."""
    global _FACE_LANDMARKER
    with _VISION_LOCK:
        if _FACE_LANDMARKER is not None:
            try:
                _FACE_LANDMARKER.close()
            except Exception:
                pass
            _FACE_LANDMARKER = None
            gc.collect()
            print("[VisualAnalyzer] Released MediaPipe FaceLandmarker from memory.")


def classify_blendshapes(
    bs: Dict[str, float],
    head_motion: float = 0.0,
    audio_burst: float = 0.0
) -> Dict[str, Any]:
    """
    Maps 52 MediaPipe ARKit facial blendshapes (Action Units, 0.0..1.0) into
    calibrated scores for all visible expression categories.

    Returns non-presumptive labels (e.g. 'visible expression: smiling',
    'possible surprise reaction') along with confidence and raw AU scores.
    """
    g = lambda k: float(bs.get(k, 0.0))

    smile = 0.5 * (g("mouthSmileLeft") + g("mouthSmileRight"))
    frown = 0.5 * (g("mouthFrownLeft") + g("mouthFrownRight"))
    cheek_squint = 0.5 * (g("cheekSquintLeft") + g("cheekSquintRight"))
    eye_squint = 0.5 * (g("eyeSquintLeft") + g("eyeSquintRight"))
    eye_wide = 0.5 * (g("eyeWideLeft") + g("eyeWideRight"))
    brow_inner_up = g("browInnerUp")
    brow_outer_l = g("browOuterUpLeft")
    brow_outer_r = g("browOuterUpRight")
    brow_outer_up = 0.5 * (brow_outer_l + brow_outer_r)
    brow_down = 0.5 * (g("browDownLeft") + g("browDownRight"))
    jaw_open = g("jawOpen")
    nose_sneer = 0.5 * (g("noseSneerLeft") + g("noseSneerRight"))
    mouth_press = 0.5 * (g("mouthPressLeft") + g("mouthPressRight"))
    mouth_stretch = 0.5 * (g("mouthStretchLeft") + g("mouthStretchRight"))
    mouth_shrug_lower = g("mouthShrugLower")
    mouth_shrug_upper = g("mouthShrugUpper")
    mouth_pucker = g("mouthPucker")
    mouth_funnel = g("mouthFunnel")
    mouth_asym = abs(g("mouthLeft") - g("mouthRight"))
    brow_asym = abs(brow_outer_l - brow_outer_r) + abs(g("browDownLeft") - g("browDownRight"))

    # Lip/mouth speaking openness metric (used for active speaker tracking)
    lip_openness = float(
        jaw_open * 0.55 + mouth_funnel * 0.2 + mouth_pucker * 0.15 + g("mouthUpperUpLeft") * 0.1
    )

    # 1. Smiling / Happiness (Duchenne smile uses smile + cheekSquint)
    smiling_score = (
        smile * 0.68
        + cheek_squint * 0.24
        + eye_squint * 0.12
        - frown * 0.35
        - brow_down * 0.15
    )

    # 2. Laughter (strong smile + open jaw + squinting eyes/cheeks + optional audio burst)
    laughter_gate = 1.0 if (smile > 0.28 and jaw_open > 0.16) else 0.35
    laughing_score = laughter_gate * (
        smile * 0.42
        + jaw_open * 0.30
        + cheek_squint * 0.22
        + eye_squint * 0.14
        + min(0.18, audio_burst * 0.18)
    )

    # 3. Surprise / Shock (raised brows + wide eyes + open jaw, low frown/anger)
    brow_up_peak = max(brow_inner_up, brow_outer_up)
    surprise_score = (
        brow_up_peak * 0.34
        + brow_inner_up * 0.16
        + eye_wide * 0.30
        + jaw_open * 0.30
        - brow_down * 0.22
        - smile * 0.12
    )

    # 4. Excitement (high energy open mouth + smile/raised brows + wide eyes + head motion)
    excitement_score = (
        jaw_open * 0.32
        + smile * 0.26
        + brow_outer_up * 0.20
        + eye_wide * 0.18
        + min(0.20, head_motion * 1.4)
        + min(0.15, audio_burst * 0.15)
    )

    # 5. Sadness (inner brow raise + mouth frown + lower lip shrug, low smile)
    sadness_score = (
        frown * 0.42
        + brow_inner_up * 0.28
        + mouth_shrug_lower * 0.22
        + g("mouthDimpleLeft") * 0.05
        - smile * 0.45
        - jaw_open * 0.12
    )

    # 6. Anger / Frustration (furrowed brows + nose sneer + pressed/tense lips)
    anger_score = (
        brow_down * 0.45
        + nose_sneer * 0.24
        + mouth_press * 0.22
        + mouth_shrug_upper * 0.16
        - smile * 0.40
        - brow_outer_up * 0.20
    )

    # 7. Confusion (asymmetric eyebrows or furrowed inner-up + squint + pucker/asymmetric mouth)
    confusion_score = (
        brow_asym * 0.48
        + (min(brow_down, brow_inner_up) * 0.55)
        + eye_squint * 0.22
        + mouth_pucker * 0.16
        + mouth_asym * 0.18
        - smile * 0.35
    )

    # 8. Fear (wide eyes + inner brow up + horizontal mouth stretch + open jaw, without smile)
    fear_score = (
        eye_wide * 0.36
        + brow_inner_up * 0.28
        + mouth_stretch * 0.28
        + jaw_open * 0.20
        - smile * 0.45
    )

    scores = {
        "smiling": round(float(max(0.0, min(1.0, smiling_score))), 3),
        "laughing": round(float(max(0.0, min(1.0, laughing_score))), 3),
        "surprise": round(float(max(0.0, min(1.0, surprise_score))), 3),
        "excitement": round(float(max(0.0, min(1.0, excitement_score))), 3),
        "sadness": round(float(max(0.0, min(1.0, sadness_score))), 3),
        "anger": round(float(max(0.0, min(1.0, anger_score))), 3),
        "confusion": round(float(max(0.0, min(1.0, confusion_score))), 3),
        "fear": round(float(max(0.0, min(1.0, fear_score))), 3),
    }

    # Determine dominant non-neutral expression
    best_expr, best_val = max(scores.items(), key=lambda kv: kv[1])

    # Neutrality is inverse of peak expression intensity
    neutral_score = round(float(max(0.0, min(1.0, 1.0 - (best_val * 1.45)))), 3)
    scores["neutral"] = neutral_score

    # Thresholds tuned to avoid false positives on neutral talking faces
    activation_thresholds = {
        "smiling": 0.28,
        "laughing": 0.34,
        "surprise": 0.30,
        "excitement": 0.34,
        "sadness": 0.26,
        "anger": 0.28,
        "confusion": 0.26,
        "fear": 0.30,
    }

    if best_val >= activation_thresholds.get(best_expr, 0.30):
        primary_expression = best_expr
        confidence = round(float(min(0.98, 0.45 + best_val * 0.65)), 3)
    else:
        primary_expression = "neutral"
        confidence = round(float(min(0.95, 0.55 + neutral_score * 0.4)), 3)

    is_strong_reaction = bool(
        primary_expression != "neutral"
        and (
            best_val >= 0.46
            or (primary_expression in ("laughing", "surprise", "excitement", "fear") and best_val >= 0.38)
        )
    )

    label = EXPRESSION_DISPLAY_LABELS.get(primary_expression, f"visible expression: {primary_expression}")
    if is_strong_reaction:
        label = f"{label} (strong reaction)"

    return {
        "expression": primary_expression,
        "label": label,
        "intensity": round(float(best_val), 3),
        "confidence": confidence,
        "is_strong_reaction": is_strong_reaction,
        "lip_openness": round(lip_openness, 4),
        "scores": scores,
        "key_aus": {
            "smile": round(smile, 3),
            "jaw_open": round(jaw_open, 3),
            "eye_wide": round(eye_wide, 3),
            "brow_up": round(max(brow_inner_up, brow_outer_up), 3),
            "brow_down": round(brow_down, 3),
            "frown": round(frown, 3),
        },
    }


def _bbox_from_landmarks(landmarks) -> Tuple[List[float], float, float]:
    """Computes normalized [x1, y1, x2, y2], center_x, center_y from MediaPipe landmarks."""
    xs = [lm.x for lm in landmarks]
    ys = [lm.y for lm in landmarks]
    x1 = max(0.0, min(1.0, min(xs)))
    y1 = max(0.0, min(1.0, min(ys)))
    x2 = max(0.0, min(1.0, max(xs)))
    y2 = max(0.0, min(1.0, max(ys)))
    # Add modest forehead/chin margin (~12%) so framing never slices forehead or chin
    w = max(0.01, x2 - x1)
    h = max(0.01, y2 - y1)
    x1 = max(0.0, x1 - w * 0.08)
    x2 = min(1.0, x2 + w * 0.08)
    y1 = max(0.0, y1 - h * 0.16)
    y2 = min(1.0, y2 + h * 0.08)
    cx = 0.5 * (x1 + x2)
    cy = 0.5 * (y1 + y2)
    return [round(x1, 4), round(y1, 4), round(x2, 4), round(y2, 4)], round(cx, 4), round(cy, 4)


def _compute_iou(a: List[float], b: List[float]) -> float:
    ix1 = max(a[0], b[0])
    iy1 = max(a[1], b[1])
    ix2 = min(a[2], b[2])
    iy2 = min(a[3], b[3])
    inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
    area_a = max(1e-6, (a[2] - a[0]) * (a[3] - a[1]))
    area_b = max(1e-6, (b[2] - b[0]) * (b[3] - b[1]))
    return inter / max(1e-6, area_a + area_b - inter)


class PersistentFaceTracker:
    """
    Tracks multiple visible faces across consecutive video frames using
    IoU + normalized centroid distance + scale consistency.
    Also tracks rolling lip movement variance (for main-speaker identification)
    and rolling expression baselines (for neutral -> reaction change detection).
    """

    def __init__(self, max_missed_sec: float = 3.0):
        self.max_missed_sec = max_missed_sec
        self.next_id = 1
        self.tracks: Dict[str, Dict[str, Any]] = {}

    def update(self, timestamp: float, detections: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Matches current frame's face detections to existing tracks or spawns new tracks.
        Returns enriched face dicts with persistent track_id, head_motion, lip_activity,
        and expression_delta.
        """
        # Expire stale tracks that haven't been seen recently (keep summary in self.tracks)
        active_ids = [
            tid for tid, tr in self.tracks.items()
            if (timestamp - tr["last_seen"]) <= self.max_missed_sec
        ]

        # Greedy optimal assignment by similarity score
        pairs = []
        for det_idx, det in enumerate(detections):
            bbox = det["bbox"]
            cx, cy = det["cx"], det["cy"]
            det_area = max(1e-5, (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]))
            for tid in active_ids:
                tr = self.tracks[tid]
                iou = _compute_iou(bbox, tr["last_bbox"])
                dist = math.hypot(cx - tr["last_cx"], cy - tr["last_cy"])
                tr_area = max(1e-5, tr["last_area"])
                scale_ratio = min(det_area, tr_area) / max(det_area, tr_area)
                # Must be reasonably close or overlapping
                if iou > 0.12 or (dist < 0.22 and scale_ratio > 0.35):
                    sim = iou * 0.55 + max(0.0, 1.0 - dist / 0.35) * 0.30 + scale_ratio * 0.15
                    pairs.append((sim, det_idx, tid))

        pairs.sort(key=lambda x: x[0], reverse=True)
        matched_dets = {}
        used_tracks = set()
        for sim, det_idx, tid in pairs:
            if det_idx not in matched_dets and tid not in used_tracks:
                matched_dets[det_idx] = tid
                used_tracks.add(tid)

        enriched: List[Dict[str, Any]] = []
        for det_idx, det in enumerate(detections):
            bbox = det["bbox"]
            cx, cy = det["cx"], det["cy"]
            area = max(1e-5, (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]))

            if det_idx in matched_dets:
                tid = matched_dets[det_idx]
                tr = self.tracks[tid]
                head_motion = math.hypot(cx - tr["last_cx"], cy - tr["last_cy"])
            else:
                tid = f"face_{self.next_id}"
                self.next_id += 1
                tr = {
                    "track_id": tid,
                    "first_seen": timestamp,
                    "last_seen": timestamp,
                    "frames_seen": 0,
                    "last_bbox": bbox,
                    "last_cx": cx,
                    "last_cy": cy,
                    "last_area": area,
                    "lip_history": [],
                    "intensity_history": [],
                    "last_expression": "neutral",
                    "expression_counts": {},
                    "avg_area": area,
                }
                self.tracks[tid] = tr
                head_motion = 0.0

            # Classify blendshapes with real head motion and audio burst context
            cls = classify_blendshapes(
                det["blendshapes"],
                head_motion=head_motion,
                audio_burst=det.get("audio_burst", 0.0)
            )

            # Update rolling lip activity (variance of lip_openness over last 6 observations)
            tr["lip_history"].append(cls["lip_openness"])
            if len(tr["lip_history"]) > 6:
                tr["lip_history"] = tr["lip_history"][-6:]
            if len(tr["lip_history"]) >= 2:
                lip_activity = float(np.std(tr["lip_history"]) * 4.5 + np.mean(tr["lip_history"]) * 0.45)
            else:
                lip_activity = float(cls["lip_openness"] * 0.5)
            lip_activity = round(min(1.0, lip_activity), 3)

            # Compute expression delta vs track's recent rolling baseline (detects sudden reactions!)
            prev_intensities = tr["intensity_history"][-5:]
            baseline_intensity = (
                sum(prev_intensities) / len(prev_intensities) if prev_intensities else 0.15
            )
            expression_delta = round(cls["intensity"] - baseline_intensity, 3)
            prev_expr = tr["last_expression"]

            tr["intensity_history"].append(cls["intensity"])
            if len(tr["intensity_history"]) > 12:
                tr["intensity_history"] = tr["intensity_history"][-12:]

            # Update track stats
            tr["last_seen"] = timestamp
            tr["frames_seen"] += 1
            tr["last_bbox"] = bbox
            tr["last_cx"] = cx
            tr["last_cy"] = cy
            tr["last_area"] = area
            tr["avg_area"] = round(tr["avg_area"] * 0.85 + area * 0.15, 5)
            tr["last_expression"] = cls["expression"]
            tr["expression_counts"][cls["expression"]] = (
                tr["expression_counts"].get(cls["expression"], 0) + 1
            )

            # Main speaker prominence score (lip motion + relative size + centrality)
            centrality = max(0.0, 1.0 - abs(cx - 0.5) * 1.6)
            size_norm = min(1.0, math.sqrt(area) * 2.8)
            speaker_score = round(lip_activity * 0.52 + size_norm * 0.28 + centrality * 0.20, 3)

            enriched.append({
                "track_id": tid,
                "bbox": bbox,
                "cx": cx,
                "cy": cy,
                "area": round(area, 5),
                "visibility": det.get("visibility", 0.9),
                "detection_confidence": det.get("detection_confidence", cls["confidence"]),
                "head_motion": round(head_motion, 4),
                "lip_activity": lip_activity,
                "speaker_score": speaker_score,
                "expression": cls["expression"],
                "label": cls["label"],
                "intensity": cls["intensity"],
                "confidence": cls["confidence"],
                "is_strong_reaction": cls["is_strong_reaction"],
                "prev_expression": prev_expr,
                "expression_delta": expression_delta,
                "scores": cls["scores"],
                "key_aus": cls["key_aus"],
            })

        # Flag active main speaker in this frame
        if enriched:
            main_face = max(enriched, key=lambda f: f["speaker_score"])
            for f in enriched:
                f["is_main_speaker"] = (f["track_id"] == main_face["track_id"])

        return enriched

    def get_track_summaries(self) -> List[Dict[str, Any]]:
        summaries = []
        for tid, tr in self.tracks.items():
            if tr["frames_seen"] < 1:
                continue
            dom_expr = "neutral"
            if tr["expression_counts"]:
                non_neutral = {k: v for k, v in tr["expression_counts"].items() if k != "neutral"}
                if non_neutral:
                    dom_expr = max(non_neutral.items(), key=lambda kv: kv[1])[0]
                else:
                    dom_expr = max(tr["expression_counts"].items(), key=lambda kv: kv[1])[0]
            summaries.append({
                "track_id": tid,
                "first_seen": round(tr["first_seen"], 2),
                "last_seen": round(tr["last_seen"], 2),
                "frames_seen": tr["frames_seen"],
                "avg_area": tr["avg_area"],
                "dominant_expression": dom_expr,
                "expression_counts": tr["expression_counts"],
            })
        summaries.sort(key=lambda s: s["frames_seen"], reverse=True)
        return summaries


def _get_audio_burst_at(audio_data: Optional[Dict[str, Any]], t: float) -> float:
    """Fast lookup of audio burst/excitement (0..1) near timestamp t."""
    if not audio_data or not audio_data.get("available"):
        return 0.0
    win_sec = float(audio_data.get("window_sec", 0.5))
    windows = audio_data.get("windows", [])
    idx = int(t / max(0.05, win_sec))
    if 0 <= idx < len(windows):
        w = windows[idx]
        if w.get("is_laugh_burst"):
            return 1.0
        if w.get("is_energy_spike"):
            return 0.7
        return min(0.5, max(0.0, w.get("z_score", 0.0) / 3.0))
    return 0.0


def _build_reaction_events(
    frame_records: List[Dict[str, Any]]
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Scans chronological frame records to extract:
      1. reaction_events: strong visible reactions & transitions from neutral -> reaction
      2. speaker_switches: timestamps where the dominant active speaker changes
    """
    reaction_events: List[Dict[str, Any]] = []
    speaker_switches: List[Dict[str, Any]] = []
    last_main_speaker: Optional[str] = None

    for rec in frame_records:
        t = rec["t"]
        faces = rec.get("faces", [])
        if not faces:
            continue

        # Detect speaker switches across multi-face frames
        main_sp = rec.get("main_speaker_track_id")
        if main_sp:
            if last_main_speaker and main_sp != last_main_speaker:
                speaker_switches.append({
                    "timestamp": t,
                    "from_track": last_main_speaker,
                    "to_track": main_sp,
                    "face_count": len(faces),
                })
            last_main_speaker = main_sp

        # Detect notable facial expression reactions & neutral->reaction transitions
        for f in faces:
            expr = f["expression"]
            prev_expr = f.get("prev_expression", "neutral")
            delta = float(f.get("expression_delta", 0.0))
            intensity = float(f.get("intensity", 0.0))
            is_transition = (prev_expr == "neutral" and expr != "neutral" and intensity >= 0.30)
            is_sharp_jump = (expr != "neutral" and delta >= 0.16 and intensity >= 0.33)
            is_strong = bool(f.get("is_strong_reaction"))

            if is_strong or is_transition or is_sharp_jump:
                # Merge with recent event of same track within 3.0 seconds
                merged = False
                for ev in reversed(reaction_events):
                    if (
                        ev["track_id"] == f["track_id"]
                        and (t - ev["end_sec"]) <= 3.0
                        and (ev["expression"] == expr or abs(t - ev["peak_sec"]) <= 1.5)
                    ):
                        ev["end_sec"] = round(t, 2)
                        if intensity > ev["intensity"]:
                            ev["intensity"] = intensity
                            ev["peak_sec"] = round(t, 2)
                            ev["expression"] = expr
                            ev["label"] = f["label"]
                            ev["confidence"] = f["confidence"]
                        if is_transition:
                            ev["from_neutral"] = True
                        merged = True
                        break

                if not merged:
                    transition_desc = (
                        f"neutral -> {EXPRESSION_DISPLAY_LABELS.get(expr, expr)}"
                        if is_transition
                        else f["label"]
                    )
                    reaction_events.append({
                        "track_id": f["track_id"],
                        "is_main_speaker": bool(f.get("is_main_speaker", False)),
                        "start_sec": round(t, 2),
                        "peak_sec": round(t, 2),
                        "end_sec": round(t, 2),
                        "expression": expr,
                        "label": f["label"],
                        "transition_summary": transition_desc,
                        "from_neutral": is_transition,
                        "intensity": round(intensity, 3),
                        "delta": round(delta, 3),
                        "confidence": round(float(f["confidence"]), 3),
                        "face_count_in_frame": len(faces),
                    })

    # Rank reaction events by combined salience (intensity + neutral-jump bonus + main speaker bonus)
    for ev in reaction_events:
        salience = (
            ev["intensity"] * 0.65
            + (0.18 if ev["from_neutral"] else 0.0)
            + (0.10 if ev["is_main_speaker"] else 0.0)
            + min(0.12, max(0.0, ev["delta"]) * 0.5)
        )
        ev["salience"] = round(min(1.0, salience), 3)

    reaction_events.sort(key=lambda e: e["salience"], reverse=True)
    return reaction_events, speaker_switches


def get_visual_cache_path(project_id: str) -> Path:
    d = CHECKPOINTS_DIR / project_id
    d.mkdir(parents=True, exist_ok=True)
    return d / "visual_analysis.json"


def load_cached_visual_analysis(project_id: str) -> Optional[Dict[str, Any]]:
    """Loads cached visual analysis JSON so Stage 6/8 and re-renders never re-run CV."""
    p = get_visual_cache_path(project_id)
    if p.exists():
        try:
            with open(p, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict) and data.get("version") == 1:
                return data
        except Exception:
            pass
    return None


def analyze_video_visuals(
    video_path: str,
    project_id: Optional[str] = None,
    config: Optional[VisualAnalysisConfig] = None,
    audio_data: Optional[Dict[str, Any]] = None,
    progress_callback: Optional[Callable[[int, str], None]] = None,
    cancel_check: Optional[Callable[[], bool]] = None,
    use_cache: bool = True
) -> Dict[str, Any]:
    """
    Runs two-pass adaptive computer vision analysis on a video file:
      - Pass 1: Coarse scan at configurable base_fps (default 1.5 fps) with
        frame deduplication (skips identical/static frames).
      - Pass 2: Higher-rate refinement (default 4 fps) around detected visual
        reaction spikes and audio excitement peaks.
      - Persistent multi-face tracking, main-speaker identification, and
        52-blendshape facial expression analysis.
      - Caches full results to data/checkpoints/{project_id}/visual_analysis.json.
    """
    t0 = time.time()
    cfg = config or VisualAnalysisConfig()

    if use_cache and project_id:
        cached = load_cached_visual_analysis(project_id)
        if cached and cached.get("source_path") == str(video_path):
            print(
                f"[VisualAnalyzer] Loaded cached visual analysis for {project_id}: "
                f"{cached['stats']['frames_analyzed']} frames, "
                f"{len(cached.get('reaction_events', []))} reaction events."
            )
            return cached

    import cv2
    import mediapipe as mp

    media_info = get_media_info(video_path)
    vid_w = int(media_info.get("width", 1920))
    vid_h = int(media_info.get("height", 1080))
    vid_fps = float(media_info.get("fps", 30.0) or 30.0)
    duration = float(media_info.get("duration", 0.0) or 0.0)

    if duration <= 0.0:
        cap_probe = cv2.VideoCapture(video_path)
        if cap_probe.isOpened():
            vid_fps = float(cap_probe.get(cv2.CAP_PROP_FPS) or 30.0)
            tf = int(cap_probe.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
            vid_w = int(cap_probe.get(cv2.CAP_PROP_FRAME_WIDTH) or vid_w)
            vid_h = int(cap_probe.get(cv2.CAP_PROP_FRAME_HEIGHT) or vid_h)
            duration = tf / vid_fps if tf > 0 and vid_fps > 0 else 0.0
            cap_probe.release()

    landmarker = get_face_landmarker(cfg)
    if landmarker is None:
        raise RuntimeError("MediaPipe FaceLandmarker failed to initialize.")

    # Compute Pass-1 coarse FPS with long-video safety cap (strictly enforces <= max_coarse_frames)
    effective_base_fps = cfg.base_fps
    if duration > 0 and (duration * effective_base_fps) > cfg.max_coarse_frames:
        effective_base_fps = max(0.01, cfg.max_coarse_frames / float(duration))
        print(
            f"[VisualAnalyzer] Long video ({duration:.0f}s): scaling coarse scan from "
            f"{cfg.base_fps:.2f} fps to {effective_base_fps:.4f} fps "
            f"(<= {cfg.max_coarse_frames} frames) to protect 8 GB RAM."
        )

    step_sec = 1.0 / max(0.001, effective_base_fps)
    est_coarse_count = max(1, int(math.ceil(duration * effective_base_fps)))

    # Downscaled RGB dimensions for FFmpeg C-level SIMD scaling (even width & height)
    inf_w = min(vid_w, cfg.inference_width) & ~1
    inf_h = max(16, int(round(vid_h * (inf_w / float(max(1, vid_w)))))) & ~1
    frame_bytes = inf_w * inf_h * 3

    print(
        f"[VisualAnalyzer] Starting Pass 1 sequential FFmpeg-pipe scan on {Path(video_path).name} "
        f"({vid_w}x{vid_h} -> {inf_w}x{inf_h}, {duration:.1f}s @ {effective_base_fps:.2f} fps, ~{est_coarse_count} frames)."
    )

    stats = {
        "video_width": vid_w,
        "video_height": vid_h,
        "video_fps": round(vid_fps, 2),
        "video_duration": round(duration, 2),
        "coarse_fps_used": round(effective_base_fps, 3),
        "frames_requested": est_coarse_count,
        "frames_decoded": 0,
        "frames_skipped_duplicate": 0,
        "frames_analyzed": 0,
        "frames_with_faces": 0,
        "total_face_detections": 0,
        "max_simultaneous_faces": 0,
        "refinement_frames_analyzed": 0,
        "model_used": "MediaPipe FaceLandmarker (float16, 478 landmarks + 52 ARKit blendshapes)",
    }

    prev_thumb: Optional[np.ndarray] = None
    analyzed_map: Dict[float, Dict[str, Any]] = {}

    def _run_landmarker_on_rgb(frame_rgb: np.ndarray, t_sec: float, check_dup: bool = True) -> Optional[Dict[str, Any]]:
        nonlocal prev_thumb
        stats["frames_decoded"] += 1

        # Deduplicate static/identical frames via tiny 64x36 grayscale thumbnail
        gray_thumb = cv2.resize(
            cv2.cvtColor(frame_rgb, cv2.COLOR_RGB2GRAY), (64, 36), interpolation=cv2.INTER_AREA
        )
        if check_dup and prev_thumb is not None:
            mad = float(np.mean(np.abs(gray_thumb.astype(np.float32) - prev_thumb.astype(np.float32))))
            if mad < cfg.dedup_mad_threshold:
                stats["frames_skipped_duplicate"] += 1
                return None
        prev_thumb = gray_thumb

        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=frame_rgb)
        result = landmarker.detect(mp_image)
        stats["frames_analyzed"] += 1

        audio_burst = _get_audio_burst_at(audio_data, t_sec)
        raw_detections: List[Dict[str, Any]] = []

        if result.face_landmarks:
            stats["frames_with_faces"] += 1
            n_faces = len(result.face_landmarks)
            stats["total_face_detections"] += n_faces
            stats["max_simultaneous_faces"] = max(stats["max_simultaneous_faces"], n_faces)

            for i, lms in enumerate(result.face_landmarks):
                bbox, cx, cy = _bbox_from_landmarks(lms)
                bs_dict: Dict[str, float] = {}
                if result.face_blendshapes and i < len(result.face_blendshapes):
                    for cat in result.face_blendshapes[i]:
                        bs_dict[cat.category_name] = float(cat.score)

                vis = round(min(0.99, max(0.5, 0.75 + (bbox[2] - bbox[0]) * 0.5)), 3)
                raw_detections.append({
                    "bbox": bbox,
                    "cx": cx,
                    "cy": cy,
                    "blendshapes": bs_dict,
                    "visibility": vis,
                    "detection_confidence": vis,
                    "audio_burst": audio_burst,
                })

        return {"t": round(t_sec, 3), "raw_detections": raw_detections}

    # --- PASS 1: Fast Sequential FFmpeg Pipe (Zero Random Seeking -> ~30-50x faster!) ---
    interesting_centers: List[float] = []
    ffmpeg_bin = get_ffmpeg_binary()
    pipe_cmd = [
        ffmpeg_bin,
        "-loglevel", "error",
        "-threads", "4",
    ]
    if duration > 180:
        # For long videos/streams, decode keyframes only to achieve 150x-200x speedup and save CPU/RAM
        pipe_cmd.extend(["-skip_frame", "nokey"])
    pipe_cmd.extend([
        "-i", video_path,
        "-vf", f"fps={effective_base_fps:.4f},scale={inf_w}:{inf_h}:flags=fast_bilinear",
        "-f", "rawvideo",
        "-pix_fmt", "rgb24",
        "pipe:1"
    ])
    proc = subprocess.Popen(pipe_cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, bufsize=frame_bytes * 2)
    idx = 0
    try:
        while True:
            if cancel_check and cancel_check():
                proc.kill()
                raise InterruptedError("Visual analysis cancelled by user.")

            raw = proc.stdout.read(frame_bytes) if proc.stdout else b""
            if len(raw) < frame_bytes:
                break

            t_sec = round((idx + 0.5) / max(0.001, effective_base_fps), 3)
            if duration > 0 and t_sec > duration:
                t_sec = round(duration, 3)

            frame_rgb = np.frombuffer(raw, dtype=np.uint8).reshape((inf_h, inf_w, 3))
            rec = _run_landmarker_on_rgb(frame_rgb, t_sec, check_dup=True)
            if rec is not None:
                analyzed_map[rec["t"]] = rec
                for det in rec["raw_detections"]:
                    quick_cls = classify_blendshapes(det["blendshapes"], audio_burst=det["audio_burst"])
                    if quick_cls["expression"] != "neutral" and quick_cls["intensity"] >= 0.34:
                        interesting_centers.append(rec["t"])
                        break

            idx += 1
            if idx % 40 == 0:
                import gc
                gc.collect()

            if progress_callback and (idx % 15 == 0 or idx >= est_coarse_count):
                pct = min(70, int((idx / max(1, est_coarse_count)) * 70))
                progress_callback(
                    pct,
                    f"Pass 1 visual scan: {idx}/{est_coarse_count} frames "
                    f"({stats['total_face_detections']} faces detected)"
                )
    finally:
        if proc.stdout:
            try:
                proc.stdout.close()
            except Exception:
                pass
        if proc.poll() is None:
            proc.kill()
        proc.wait()

    # Add top audio excitement peak timestamps to Pass-2 refinement windows
    if audio_data and audio_data.get("available"):
        for pk in audio_data.get("peak_events", [])[:12]:
            interesting_centers.append(float(pk["peak_sec"]))

    # --- PASS 2: Adaptive Reaction Refinement via Fast Short-Window FFmpeg Pipes ---
    if cfg.enable_adaptive_refinement and interesting_centers and duration > 2.0:
        interesting_centers.sort()
        clusters: List[float] = []
        for c in interesting_centers:
            if not clusters or (c - clusters[-1]) >= 5.0:
                clusters.append(c)

        # Limit clusters to stay well within max_refinement_frames budget
        max_clusters = max(1, int(cfg.max_refinement_frames / max(1.0, cfg.reaction_window_sec * 2 * cfg.reaction_fps)))
        selected_clusters = clusters[:min(12, max_clusters)]
        existing_times = set(analyzed_map.keys())
        print(
            f"[VisualAnalyzer] Pass 2 adaptive refinement: scanning {len(selected_clusters)} "
            f"reaction/audio windows @ {cfg.reaction_fps:.1f} fps (+/-{cfg.reaction_window_sec:.1f}s)."
        )

        for c_idx, center in enumerate(selected_clusters):
            if cancel_check and cancel_check():
                raise InterruptedError("Visual analysis cancelled by user.")

            w_start = max(0.0, center - cfg.reaction_window_sec)
            w_dur = min(duration - w_start, cfg.reaction_window_sec * 2.0)
            if w_dur < 0.5:
                continue

            prev_thumb = None
            ref_cmd = [
                ffmpeg_bin,
                "-loglevel", "error",
                "-threads", "4",
                "-ss", f"{w_start:.3f}",
                "-t", f"{w_dur:.3f}",
                "-i", video_path,
                "-vf", f"fps={cfg.reaction_fps:.4f},scale={inf_w}:{inf_h}:flags=fast_bilinear",
                "-f", "rawvideo",
                "-pix_fmt", "rgb24",
                "pipe:1"
            ]
            rproc = subprocess.Popen(ref_cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, bufsize=frame_bytes * 2)
            r_local = 0
            try:
                while stats["refinement_frames_analyzed"] < cfg.max_refinement_frames:
                    raw = rproc.stdout.read(frame_bytes) if rproc.stdout else b""
                    if len(raw) < frame_bytes:
                        break
                    rt = round(w_start + (r_local + 0.5) / max(1.0, cfg.reaction_fps), 3)
                    r_local += 1
                    if any(abs(rt - et) < 0.14 for et in existing_times):
                        continue
                    frame_rgb = np.frombuffer(raw, dtype=np.uint8).reshape((inf_h, inf_w, 3))
                    rec = _run_landmarker_on_rgb(frame_rgb, rt, check_dup=True)
                    if rec is not None:
                        analyzed_map[rec["t"]] = rec
                        existing_times.add(rec["t"])
                        stats["refinement_frames_analyzed"] += 1
            finally:
                if rproc.stdout:
                    try:
                        rproc.stdout.close()
                    except Exception:
                        pass
                if rproc.poll() is None:
                    rproc.kill()
                rproc.wait()

            if progress_callback:
                pct = 70 + int(((c_idx + 1) / max(1, len(selected_clusters))) * 20)
                progress_callback(
                    pct,
                    f"Pass 2 reaction zoom-in: window {c_idx + 1}/{len(selected_clusters)} "
                    f"({stats['refinement_frames_analyzed']} high-detail frames)"
                )

    # --- Chronological Tracking & Expression Change Detection ---
    if progress_callback:
        progress_callback(92, "Tracking persistent faces & detecting expression transitions...")

    tracker = PersistentFaceTracker(max_missed_sec=max(3.0, step_sec * 3.5))
    frame_records: List[Dict[str, Any]] = []
    expression_histogram: Dict[str, int] = {}

    for t_key in sorted(analyzed_map.keys()):
        raw_rec = analyzed_map[t_key]
        tracked_faces = tracker.update(t_key, raw_rec["raw_detections"])
        main_sp = next((f["track_id"] for f in tracked_faces if f.get("is_main_speaker")), None)

        for f in tracked_faces:
            expr = f["expression"]
            expression_histogram[expr] = expression_histogram.get(expr, 0) + 1

        frame_records.append({
            "t": t_key,
            "face_count": len(tracked_faces),
            "main_speaker_track_id": main_sp,
            "faces": tracked_faces,
        })

    reaction_events, speaker_switches = _build_reaction_events(frame_records)
    track_summaries = tracker.get_track_summaries()

    elapsed = round(time.time() - t0, 2)
    stats["elapsed_sec"] = elapsed
    stats["unique_tracks"] = len(track_summaries)
    stats["reaction_events_found"] = len(reaction_events)
    stats["speaker_switches_found"] = len(speaker_switches)
    stats["expression_histogram"] = expression_histogram

    print(
        f"[VisualAnalyzer] Completed in {elapsed}s | "
        f"frames={stats['frames_analyzed']} (skipped {stats['frames_skipped_duplicate']} dups, "
        f"refined {stats['refinement_frames_analyzed']}) | "
        f"faces={stats['total_face_detections']} across {stats['unique_tracks']} tracked person(s) "
        f"(max {stats['max_simultaneous_faces']} simultaneous) | "
        f"reactions={len(reaction_events)} | histogram={expression_histogram}"
    )

    result_payload = {
        "version": 1,
        "source_path": str(video_path),
        "config": asdict(cfg),
        "stats": stats,
        "tracks": track_summaries,
        "reaction_events": reaction_events,
        "speaker_switches": speaker_switches,
        "frames": frame_records,
    }

    # Cache results to disk so Stage 6/8 & re-renders reuse face detections with zero extra CPU
    if project_id:
        try:
            cache_path = get_visual_cache_path(project_id)
            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump(result_payload, f, ensure_ascii=False)
            print(f"[VisualAnalyzer] Cached visual analysis to {cache_path}")
        except Exception as e:
            print(f"[VisualAnalyzer] Warning: could not write visual cache: {e}")

    if progress_callback:
        progress_callback(
            100,
            f"Visual AI complete: {stats['unique_tracks']} tracked face(s), "
            f"{len(reaction_events)} reaction moments ({elapsed}s)"
        )

    # Free MediaPipe models and trigger garbage collection immediately
    release_visual_models()
    import gc
    gc.collect()

    return result_payload


def get_visual_window_metrics(
    visual_data: Optional[Dict[str, Any]],
    start_sec: float,
    end_sec: float
) -> Dict[str, Any]:
    """
    Summarizes facial expressions, strong reactions, face visibility, and speaker
    switches within a candidate clip window [start_sec, end_sec].
    """
    if not visual_data or not visual_data.get("frames"):
        return {
            "visual_reaction_score": 50,
            "face_visibility_ratio": 0.0,
            "max_faces": 0,
            "speaker_switch_count": 0,
            "strong_reaction_count": 0,
            "neutral_to_reaction_count": 0,
            "detected_expressions": [],
            "dominant_reaction_label": "no visual data",
        }

    frames = [fr for fr in visual_data["frames"] if start_sec <= fr["t"] <= end_sec]
    reactions = [
        ev for ev in visual_data.get("reaction_events", [])
        if ev["end_sec"] >= start_sec and ev["start_sec"] <= end_sec
    ]
    switches = [
        sw for sw in visual_data.get("speaker_switches", [])
        if start_sec <= sw["timestamp"] <= end_sec
    ]

    if not frames:
        return {
            "visual_reaction_score": 50,
            "face_visibility_ratio": 0.0,
            "max_faces": 0,
            "speaker_switch_count": len(switches),
            "strong_reaction_count": len(reactions),
            "neutral_to_reaction_count": sum(1 for r in reactions if r.get("from_neutral")),
            "detected_expressions": [],
            "dominant_reaction_label": "no frames in window",
        }

    face_frames = sum(1 for fr in frames if fr["face_count"] > 0)
    vis_ratio = face_frames / float(len(frames))
    max_faces = max(fr["face_count"] for fr in frames)

    # Measure peak expression intensity & transition richness
    peak_intensity = 0.0
    non_neutral_frames = 0
    for fr in frames:
        for f in fr.get("faces", []):
            if f["expression"] != "neutral":
                non_neutral_frames += 1
                peak_intensity = max(peak_intensity, float(f.get("intensity", 0.0)))

    strong_count = len(reactions)
    from_neutral_count = sum(1 for r in reactions if r.get("from_neutral"))

    # Balanced 0..100 visual reaction score
    score = 42.0
    score += vis_ratio * 14.0
    score += peak_intensity * 26.0
    score += min(14.0, strong_count * 4.5 + from_neutral_count * 4.0)
    score += min(6.0, len(switches) * 3.0)
    score = int(max(35, min(98, round(score))))

    top_reactions = sorted(reactions, key=lambda r: r.get("salience", 0.0), reverse=True)[:5]
    detected_expressions = [
        {
            "timestamp": r["peak_sec"],
            "expression": r["expression"],
            "label": r["label"],
            "transition": r["transition_summary"],
            "confidence": r["confidence"],
            "intensity": r["intensity"],
            "track_id": r["track_id"],
            "is_main_speaker": r["is_main_speaker"],
        }
        for r in top_reactions
    ]

    dominant_label = (
        top_reactions[0]["transition_summary"]
        if top_reactions
        else ("visible expression: neutral" if vis_ratio > 0.2 else "no visible faces")
    )

    return {
        "visual_reaction_score": score,
        "face_visibility_ratio": round(vis_ratio, 3),
        "max_faces": max_faces,
        "speaker_switch_count": len(switches),
        "strong_reaction_count": strong_count,
        "neutral_to_reaction_count": from_neutral_count,
        "detected_expressions": detected_expressions,
        "dominant_reaction_label": dominant_label,
    }


def compute_clip_reframing_plan(
    visual_data: Optional[Dict[str, Any]],
    start_sec: float,
    end_sec: float,
    aspect_ratio: str = "9:16",
    video_width: int = 1920,
    video_height: int = 1080
) -> Dict[str, Any]:
    """
    Reuses cached face tracking detections to compute optimal face-preserving
    reframing coordinates (`crop_x`, `crop_y`, `zoom`, and optional smooth
    `crop_keyframes`) so the main speaker or multi-face group is never cropped out
    and facial proportions are never distorted.

    Coordinate convention (matches ClipEditor.tsx sliders & ffmpeg_utils.py):
      - crop_x: -50.0 (far left) .. 0.0 (center) .. +50.0 (far right)
      - crop_y: -50.0 (top)      .. 0.0 (center) .. +50.0 (bottom)
      - zoom:   1.0 (full crop height) .. 2.5
    """
    default_plan = {
        "crop_x": 0.0,
        "crop_y": 0.0,
        "zoom": 1.0,
        "reframing_mode": "center_fallback",
        "face_count": 0,
        "main_speaker_track_id": None,
        "crop_keyframes": [],
    }

    if aspect_ratio == "16:9" or not visual_data or not visual_data.get("frames"):
        return default_plan

    frames = [
        fr for fr in visual_data["frames"]
        if (start_sec - 0.5) <= fr["t"] <= (end_sec + 0.5) and fr.get("faces")
    ]
    if not frames:
        return default_plan

    src_aspect = float(video_width) / max(1.0, float(video_height))
    target_aspect = (9.0 / 16.0) if aspect_ratio == "9:16" else 1.0
    # Normalized width of the crop window at zoom=1.0
    crop_w_norm = min(1.0, target_aspect / max(0.1, src_aspect))
    max_pan_x_norm = max(0.0, (1.0 - crop_w_norm) / 2.0)

    # Collect per-frame target center (supporting single-speaker, multi-face group, and active speaker)
    target_points: List[Tuple[float, float, float, int]] = []  # (rel_t, cx, cy, face_count)
    speaker_votes: Dict[str, int] = {}
    multi_face_frames = 0
    wide_multi_face_frames = 0

    for fr in frames:
        faces = fr["faces"]
        n_faces = len(faces)
        main_face = next((f for f in faces if f.get("is_main_speaker")), faces[0])
        speaker_votes[main_face["track_id"]] = speaker_votes.get(main_face["track_id"], 0) + 1

        if n_faces >= 2:
            multi_face_frames += 1
            # Check if all prominent faces fit comfortably inside the crop window together
            min_x1 = min(f["bbox"][0] for f in faces)
            max_x2 = max(f["bbox"][2] for f in faces)
            group_span = max_x2 - min_x1
            if group_span <= (crop_w_norm * 0.88):
                # Keep ALL visible faces in frame!
                tx = 0.5 * (min_x1 + max_x2)
                ty = sum(f["cy"] for f in faces) / n_faces
            else:
                # Faces are too far apart for one 9:16 frame -> focus cleanly on active main speaker
                wide_multi_face_frames += 1
                tx, ty = main_face["cx"], main_face["cy"]
        else:
            tx, ty = main_face["cx"], main_face["cy"]

        rel_t = max(0.0, round(fr["t"] - start_sec, 2))
        target_points.append((rel_t, tx, ty, n_faces))

    # Median center is robust against brief 1-frame background false detections
    xs = [p[1] for p in target_points]
    ys = [p[2] for p in target_points]
    med_x = float(np.median(xs))
    med_y = float(np.median(ys))
    max_fc = max(p[3] for p in target_points)
    dom_speaker = max(speaker_votes.items(), key=lambda kv: kv[1])[0] if speaker_votes else None

    # Map normalized target cx (0..1) into crop_x slider (-50..+50)
    # When max_pan_x_norm > 0: crop_x = ((med_x - 0.5) / max_pan_x_norm) * 50, clamped [-50, 50]
    if max_pan_x_norm > 0.01:
        crop_x = max(-50.0, min(50.0, ((med_x - 0.5) / max_pan_x_norm) * 50.0))
    else:
        crop_x = 0.0

    # Keep zoom at 1.0 unless face is very small & single-speaker, to preserve maximum video quality
    zoom = 1.0
    if max_fc == 1:
        med_area = float(np.median([fr["faces"][0]["area"] for fr in frames]))
        if med_area < 0.012:  # Small distant webcam / full-body shot -> gentle 1.15x zoom
            zoom = 1.15

    # Vertical offset only matters when zoom > 1.0; keep eyes/face in upper-middle third (~0.40)
    if zoom > 1.01:
        crop_y = max(-35.0, min(35.0, (med_y - 0.42) * 100.0))
    else:
        crop_y = 0.0

    # Determine reframing mode & smooth dynamic keyframes if speaker moves significantly (>12% frame width)
    x_spread = float(np.percentile(xs, 90) - np.percentile(xs, 10)) if len(xs) >= 4 else 0.0
    crop_keyframes: List[Dict[str, float]] = []

    if multi_face_frames > len(frames) * 0.35 and wide_multi_face_frames == 0:
        mode = "multi_face_group"
    elif x_spread > 0.14 and max_pan_x_norm > 0.02:
        mode = "active_speaker_dynamic" if wide_multi_face_frames > 0 else "single_face_dynamic"
        # Build low-pass smoothed sparse keyframes (every ~2s, only when shift > 4% width)
        smoothed_x = target_points[0][1]
        last_kf_t = -99.0
        last_kf_x = smoothed_x
        for rel_t, tx, _, _ in target_points:
            smoothed_x = smoothed_x * 0.65 + tx * 0.35
            if (rel_t - last_kf_t) >= 1.5 and (abs(smoothed_x - last_kf_x) >= 0.04 or not crop_keyframes):
                cx_pct = max(-50.0, min(50.0, ((smoothed_x - 0.5) / max_pan_x_norm) * 50.0))
                crop_keyframes.append({"t": rel_t, "crop_x": round(cx_pct, 1)})
                last_kf_t = rel_t
                last_kf_x = smoothed_x
        # Cap keyframe count to keep FFmpeg filter expression fast & clean
        if len(crop_keyframes) > 12:
            step = max(1, len(crop_keyframes) // 10)
            crop_keyframes = crop_keyframes[::step][:12]
    else:
        mode = "single_face_centered"

    return {
        "crop_x": round(crop_x, 1),
        "crop_y": round(crop_y, 1),
        "zoom": round(zoom, 2),
        "reframing_mode": mode,
        "face_count": max_fc,
        "main_speaker_track_id": dom_speaker,
        "crop_keyframes": crop_keyframes,
    }
