import wave
import math
import time
import numpy as np
from pathlib import Path
from typing import Dict, Any, List, Optional


def analyze_audio_energy(
    wav_path: str,
    window_sec: float = 0.5,
    peak_z_threshold: float = 1.65
) -> Dict[str, Any]:
    """
    Lightweight CPU audio-energy & vocal-excitement analyzer operating directly
    on the 16kHz mono PCM WAV already extracted in Stage 2.

    Computes per-window:
      - rms: normalized RMS amplitude (0..1)
      - db: loudness in dBFS
      - z_score: local deviation above baseline loudness
      - burst_score: rapid amplitude modulation characteristic of laughter/shouting
      - zcr: zero-crossing rate (distinguishes vocal bursts from hum)

    Returns timeline windows + detected audio excitement / laughter-burst peak events.
    Runs in <0.5s for a 10-minute WAV using pure NumPy (<20 MB RAM).
    """
    t0 = time.time()
    p = Path(wav_path)
    if not wav_path or not p.exists() or p.stat().st_size < 1000:
        return {
            "available": False,
            "duration": 0.0,
            "window_sec": window_sec,
            "windows": [],
            "peak_events": [],
            "elapsed_sec": 0.0
        }

    try:
        with wave.open(wav_path, "rb") as wf:
            sr = wf.getframerate()
            n_frames = wf.getnframes()
            n_channels = wf.getnchannels()
            sampwidth = wf.getsampwidth()
            total_dur = n_frames / float(max(1, sr))

            win_frames = max(1, int(sr * window_sec))
            sub_chunks = 5  # 100ms sub-windows inside each 0.5s window for burst/laughter modulation
            raw_rms: List[float] = []
            raw_mod: List[float] = []
            raw_zcr: List[float] = []
            timestamps: List[float] = []

            frame_cursor = 0
            while frame_cursor < n_frames:
                read_n = min(win_frames, n_frames - frame_cursor)
                raw_bytes = wf.readframes(read_n)
                if not raw_bytes:
                    break

                dtype = np.int16 if sampwidth == 2 else np.int8
                samples = np.frombuffer(raw_bytes, dtype=dtype).astype(np.float32)
                if n_channels > 1:
                    samples = samples.reshape(-1, n_channels).mean(axis=1)

                # Normalize to -1..1
                norm_div = 32768.0 if sampwidth == 2 else 128.0
                samples /= norm_div

                rms = float(np.sqrt(np.mean(samples * samples) + 1e-12))
                # Zero crossing rate
                if len(samples) > 1:
                    zcr = float(np.mean((samples[:-1] * samples[1:]) < 0))
                else:
                    zcr = 0.0

                # Sub-window RMS modulation (laughter & excited speech have rhythmic energy bursts)
                sub_len = max(1, len(samples) // sub_chunks)
                sub_rms = []
                for k in range(sub_chunks):
                    seg = samples[k * sub_len : (k + 1) * sub_len]
                    if len(seg) > 0:
                        sub_rms.append(float(np.sqrt(np.mean(seg * seg) + 1e-12)))
                if len(sub_rms) >= 2 and rms > 0.01:
                    mod = float(np.std(sub_rms) / (rms + 1e-6))
                else:
                    mod = 0.0

                timestamps.append(round(frame_cursor / float(sr), 2))
                raw_rms.append(rms)
                raw_mod.append(mod)
                raw_zcr.append(zcr)
                frame_cursor += read_n

        if not raw_rms:
            return {
                "available": False,
                "duration": total_dur,
                "window_sec": window_sec,
                "windows": [],
                "peak_events": [],
                "elapsed_sec": round(time.time() - t0, 3)
            }

        rms_arr = np.array(raw_rms, dtype=np.float32)
        mod_arr = np.array(raw_mod, dtype=np.float32)
        # Active speech baseline (exclude near-silence so z-scores reflect real excitement)
        nonzero = rms_arr[rms_arr > 0.005]
        mean_rms = float(np.mean(nonzero)) if len(nonzero) > 5 else float(np.mean(rms_arr))
        std_rms = float(np.std(nonzero)) if len(nonzero) > 5 else float(np.std(rms_arr))
        std_rms = max(std_rms, 0.005)
        p95_rms = float(np.percentile(rms_arr, 95)) if len(rms_arr) > 5 else max(mean_rms, 0.05)
        p95_rms = max(p95_rms, 0.02)

        windows: List[Dict[str, Any]] = []
        peak_events: List[Dict[str, Any]] = []

        for idx, t in enumerate(timestamps):
            r = float(rms_arr[idx])
            m = float(mod_arr[idx])
            z = (r - mean_rms) / std_rms
            db = round(20.0 * math.log10(max(r, 1e-6)), 1)
            energy_norm = round(min(1.0, r / p95_rms), 3)

            # Laughter/excitement burst heuristic: high energy + strong rhythmic modulation + voiced ZCR
            is_laugh_burst = bool(z >= 1.1 and m >= 0.42 and 0.03 <= raw_zcr[idx] <= 0.28)
            is_energy_spike = bool(z >= peak_z_threshold and r >= 0.035)

            windows.append({
                "t": t,
                "rms": round(r, 4),
                "db": db,
                "energy": energy_norm,
                "z_score": round(float(z), 2),
                "burst_mod": round(m, 3),
                "is_laugh_burst": is_laugh_burst,
                "is_energy_spike": is_energy_spike
            })

            if is_energy_spike or is_laugh_burst:
                kind = "laughter_or_vocal_burst" if is_laugh_burst else "vocal_excitement_spike"
                intensity = round(min(1.0, max(0.35, (z / 3.5) * 0.7 + (m * 0.3))), 3)
                # Merge adjacent peaks within 2.5 seconds
                if peak_events and (t - peak_events[-1]["end_sec"]) <= 2.5:
                    ev = peak_events[-1]
                    ev["end_sec"] = round(t + window_sec, 2)
                    if intensity > ev["intensity"]:
                        ev["intensity"] = intensity
                        ev["peak_sec"] = t
                        ev["z_score"] = round(float(z), 2)
                        if is_laugh_burst:
                            ev["kind"] = "laughter_or_vocal_burst"
                else:
                    peak_events.append({
                        "start_sec": t,
                        "peak_sec": t,
                        "end_sec": round(t + window_sec, 2),
                        "kind": kind,
                        "intensity": intensity,
                        "z_score": round(float(z), 2)
                    })

        peak_events.sort(key=lambda e: e["intensity"], reverse=True)
        elapsed = round(time.time() - t0, 3)
        print(
            f"[AudioAnalyzer] Analyzed {len(windows)} windows ({total_dur:.1f}s) in {elapsed}s: "
            f"{len(peak_events)} vocal excitement/laughter peaks detected."
        )

        return {
            "available": True,
            "duration": round(total_dur, 2),
            "window_sec": window_sec,
            "baseline_rms": round(mean_rms, 4),
            "windows": windows,
            "peak_events": peak_events,
            "elapsed_sec": elapsed
        }

    except Exception as e:
        print(f"[AudioAnalyzer] Audio energy analysis skipped due to error: {e}")
        return {
            "available": False,
            "duration": 0.0,
            "window_sec": window_sec,
            "windows": [],
            "peak_events": [],
            "elapsed_sec": round(time.time() - t0, 3)
        }


def get_audio_window_metrics(
    audio_data: Optional[Dict[str, Any]],
    start_sec: float,
    end_sec: float
) -> Dict[str, Any]:
    """Summarizes audio energy, vocal excitement, and laughter bursts within [start_sec, end_sec]."""
    if not audio_data or not audio_data.get("available"):
        return {
            "audio_energy_score": 50,
            "peak_z_score": 0.0,
            "laugh_burst_count": 0,
            "energy_spike_count": 0,
            "peaks_in_window": []
        }

    wins = [w for w in audio_data.get("windows", []) if start_sec <= w["t"] <= end_sec]
    peaks = [
        p for p in audio_data.get("peak_events", [])
        if p["end_sec"] >= start_sec and p["start_sec"] <= end_sec
    ]

    if not wins:
        return {
            "audio_energy_score": 50,
            "peak_z_score": 0.0,
            "laugh_burst_count": 0,
            "energy_spike_count": 0,
            "peaks_in_window": []
        }

    mean_energy = sum(w["energy"] for w in wins) / len(wins)
    peak_z = max(w["z_score"] for w in wins)
    laugh_bursts = sum(1 for w in wins if w["is_laugh_burst"])
    energy_spikes = sum(1 for w in wins if w["is_energy_spike"])

    # Balanced 0..100 score reflecting loudness dynamics + vocal bursts
    score = 45.0
    score += mean_energy * 22.0
    score += min(20.0, max(0.0, peak_z) * 7.0)
    score += min(13.0, laugh_bursts * 4.5 + energy_spikes * 2.5)
    score = int(max(35, min(98, round(score))))

    return {
        "audio_energy_score": score,
        "peak_z_score": round(float(peak_z), 2),
        "laugh_burst_count": laugh_bursts,
        "energy_spike_count": energy_spikes,
        "peaks_in_window": peaks[:5]
    }
