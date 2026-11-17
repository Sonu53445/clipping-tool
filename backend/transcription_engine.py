import os
import gc
import time
import wave
import json
import threading
from typing import Dict, Any, List, Optional, Callable
from pathlib import Path
import numpy as np

# Global locks and single-model memory cache
_MODEL_LOCK = threading.Lock()
_LOADED_MODEL = None
_LOADED_MODEL_NAME = None

CHECKPOINTS_DIR = Path("data/checkpoints")

def get_checkpoint_dir(project_id: str) -> Path:
    """Returns and ensures directory for project transcription checkpoints."""
    d = CHECKPOINTS_DIR / project_id
    d.mkdir(parents=True, exist_ok=True)
    return d

def get_whisper_model(model_name: str = "base"):
    """
    Loads and caches a single WhisperModel instance in memory.
    Enforces INT8 quantization on CPU and limits worker threads to preserve RAM.
    """
    global _LOADED_MODEL, _LOADED_MODEL_NAME
    with _MODEL_LOCK:
        if _LOADED_MODEL is not None and _LOADED_MODEL_NAME == model_name:
            return _LOADED_MODEL

        # Release previous model if switching weights to avoid RAM bloat
        if _LOADED_MODEL is not None:
            del _LOADED_MODEL
            _LOADED_MODEL = None
            _LOADED_MODEL_NAME = None
            gc.collect()

        from faster_whisper import WhisperModel
        # Optimal CPU thread count for 4-core / 8-thread Intel CPUs
        cpu_threads = min(4, max(1, os.cpu_count() or 4))
        
        # Load CTranslate2 model with INT8 quantization
        model = WhisperModel(
            model_name,
            device="cpu",
            compute_type="int8",
            cpu_threads=cpu_threads,
            num_workers=1
        )
        _LOADED_MODEL = model
        _LOADED_MODEL_NAME = model_name
        return _LOADED_MODEL

def release_whisper_model():
    """Explicitly frees the loaded Whisper model from memory."""
    global _LOADED_MODEL, _LOADED_MODEL_NAME
    with _MODEL_LOCK:
        if _LOADED_MODEL is not None:
            del _LOADED_MODEL
            _LOADED_MODEL = None
            _LOADED_MODEL_NAME = None
            gc.collect()

def plan_audio_chunks(wav_path: str, target_chunk_sec: float = 90.0, min_chunk_sec: float = 20.0) -> List[Dict[str, Any]]:
    """
    Divides audio into manageable chunks.
    For audio exceeding target_chunk_sec, searches around the target boundary 
    for natural low-energy/silence windows to avoid cutting speech mid-word.
    """
    with wave.open(wav_path, "rb") as wf:
        sample_rate = wf.getframerate()
        total_frames = wf.getnframes()
        total_duration = total_frames / float(sample_rate)

    if total_duration <= target_chunk_sec:
        return [{
            "chunk_index": 0,
            "start_sec": 0.0,
            "end_sec": round(total_duration, 3),
            "start_frame": 0,
            "end_frame": total_frames,
            "duration": round(total_duration, 3)
        }]

    chunks = []
    current_frame = 0
    chunk_idx = 0

    with wave.open(wav_path, "rb") as wf:
        while current_frame < total_frames:
            current_sec = current_frame / float(sample_rate)
            remaining_sec = (total_frames - current_frame) / float(sample_rate)

            # If remaining duration is small, combine into this final chunk
            if remaining_sec <= (target_chunk_sec + min_chunk_sec):
                chunks.append({
                    "chunk_index": chunk_idx,
                    "start_sec": round(current_sec, 3),
                    "end_sec": round(total_duration, 3),
                    "start_frame": current_frame,
                    "end_frame": total_frames,
                    "duration": round(total_duration - current_sec, 3)
                })
                break

            target_split_sec = current_sec + target_chunk_sec
            search_start_sec = max(current_sec + min_chunk_sec, target_split_sec - 5.0)
            search_end_sec = min(total_duration - 5.0, target_split_sec + 5.0)

            search_start_frame = int(search_start_sec * sample_rate)
            search_frames_count = int((search_end_sec - search_start_sec) * sample_rate)

            split_frame = int(target_split_sec * sample_rate)

            try:
                wf.setpos(search_start_frame)
                search_bytes = wf.readframes(search_frames_count)
                search_samples = np.frombuffer(search_bytes, dtype=np.int16)

                win_len = int(0.10 * sample_rate) # 100ms window
                step = int(0.04 * sample_rate)     # 40ms stride
                best_offset = int((target_split_sec - search_start_sec) * sample_rate)
                min_energy = float('inf')

                for offset in range(0, len(search_samples) - win_len, step):
                    window = search_samples[offset : offset + win_len]
                    energy = float(np.mean(np.abs(window)))
                    if energy < min_energy:
                        min_energy = energy
                        best_offset = offset + (win_len // 2)

                split_frame = search_start_frame + best_offset
            except Exception:
                split_frame = int(target_split_sec * sample_rate)

            split_sec = split_frame / float(sample_rate)

            chunks.append({
                "chunk_index": chunk_idx,
                "start_sec": round(current_sec, 3),
                "end_sec": round(split_sec, 3),
                "start_frame": current_frame,
                "end_frame": split_frame,
                "duration": round(split_sec - current_sec, 3)
            })

            current_frame = split_frame
            chunk_idx += 1

    return chunks

def read_audio_chunk(wav_path: str, start_frame: int, end_frame: int) -> np.ndarray:
    """Reads a specific slice from the WAV file without loading the entire audio into memory."""
    with wave.open(wav_path, "rb") as wf:
        wf.setpos(start_frame)
        n_frames = max(0, end_frame - start_frame)
        frames = wf.readframes(n_frames)
        audio_np = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
        return audio_np

def get_chunk_checkpoint_path(project_id: str, chunk_idx: int) -> Path:
    return get_checkpoint_dir(project_id) / f"chunk_{chunk_idx:04d}.json"

def load_chunk_checkpoint(project_id: str, chunk_idx: int) -> Optional[Dict[str, Any]]:
    path = get_chunk_checkpoint_path(project_id, chunk_idx)
    if path.exists():
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
            if "segments" in data and isinstance(data["segments"], list):
                return data
        except Exception:
            pass
    return None

def save_chunk_checkpoint(project_id: str, chunk_data: Dict[str, Any]):
    path = get_chunk_checkpoint_path(project_id, chunk_data["chunk_index"])
    tmp_path = path.with_suffix(".tmp")
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(chunk_data, f, ensure_ascii=False, indent=2)
    tmp_path.replace(path)

def transcribe_audio_chunked(
    wav_path: str,
    project_id: str,
    model_name: str = "base",
    spoken_language: Optional[str] = None,
    progress_callback: Optional[Callable[[Dict[str, Any]], None]] = None,
    cancel_check: Optional[Callable[[], bool]] = None,
    target_chunk_sec: float = 90.0
) -> List[Dict[str, Any]]:
    """
    Executes chunk-based Whisper transcription with disk checkpoints, real progress reporting,
    and automatic recovery.
    """
    if not os.path.exists(wav_path):
        raise FileNotFoundError(f"Audio file not found: {wav_path}")

    # Check for cancellation before beginning
    if cancel_check and cancel_check():
        raise InterruptedError("Transcription cancelled before startup.")

    chunks = plan_audio_chunks(wav_path, target_chunk_sec=target_chunk_sec)
    total_chunks = len(chunks)
    start_time = time.time()

    # Pre-flight progress notification: 0 completed
    if progress_callback:
        progress_callback({
            "current_chunk": 0,
            "total_chunks": total_chunks,
            "completed_chunks": 0,
            "percent": 0,
            "model": f"{model_name} (int8 CPU)",
            "elapsed_sec": 0.0,
            "detail": f"Preparing {total_chunks} audio chunks for {model_name} model..."
        })

    model = None
    all_chunk_segments: List[Dict[str, Any]] = []

    for i, chunk in enumerate(chunks):
        chunk_idx = chunk["chunk_index"]
        
        # Check cancellation at each chunk boundary
        if cancel_check and cancel_check():
            raise InterruptedError(f"Transcription cancelled at chunk {chunk_idx + 1}/{total_chunks}.")

        # Check if this chunk is already completed in disk checkpoint
        cached = load_chunk_checkpoint(project_id, chunk_idx)
        if cached is not None:
            all_chunk_segments.extend(cached["segments"])
            elapsed = time.time() - start_time
            pct = int(((i + 1) / total_chunks) * 100)
            if progress_callback:
                progress_callback({
                    "current_chunk": i + 1,
                    "total_chunks": total_chunks,
                    "completed_chunks": i + 1,
                    "percent": pct,
                    "model": f"{model_name} (int8 CPU)",
                    "elapsed_sec": round(elapsed, 1),
                    "detail": f"Chunk {i+1}/{total_chunks} restored from checkpoint ({pct}%)"
                })
            continue

        # Load model lazily only when we actually need to transcribe
        if model is None:
            model = get_whisper_model(model_name)

        # Read only this chunk's samples into RAM
        audio_np = read_audio_chunk(wav_path, chunk["start_frame"], chunk["end_frame"])
        chunk_start_sec = chunk["start_sec"]

        # Run transcription on this chunk with word timestamps
        kwargs = {"word_timestamps": True, "vad_filter": True}
        if spoken_language and spoken_language not in ("auto", ""):
            kwargs["language"] = spoken_language

        # Retry logic for individual chunk failures
        chunk_segments = []
        max_retries = 2
        for attempt in range(max_retries):
            try:
                segs_gen, _ = model.transcribe(audio_np, **kwargs)
                for s in segs_gen:
                    words_list = []
                    for w in (s.words or []):
                        words_list.append({
                            "word": w.word,
                            "start": round(chunk_start_sec + float(w.start), 3),
                            "end": round(chunk_start_sec + float(w.end), 3)
                        })
                    
                    seg_text = s.text.strip()
                    if seg_text:
                        chunk_segments.append({
                            "start": round(chunk_start_sec + float(s.start), 3),
                            "end": round(chunk_start_sec + float(s.end), 3),
                            "text": seg_text,
                            "words": words_list
                        })
                break
            except Exception as e:
                if attempt == max_retries - 1:
                    print(f"Warning: Chunk {chunk_idx} failed after {max_retries} attempts: {e}")
                else:
                    time.sleep(0.5)

        # Free chunk numpy array immediately
        del audio_np

        # Save this chunk checkpoint to disk
        chunk_record = {
            "chunk_index": chunk_idx,
            "start_sec": chunk_start_sec,
            "end_sec": chunk["end_sec"],
            "segments": chunk_segments,
            "saved_at": time.time()
        }
        save_chunk_checkpoint(project_id, chunk_record)
        all_chunk_segments.extend(chunk_segments)

        # Report progress
        elapsed = time.time() - start_time
        pct = int(((i + 1) / total_chunks) * 100)
        mins, secs = divmod(int(elapsed), 60)
        time_str = f"{mins}m {secs}s" if mins > 0 else f"{secs}s"
        
        if progress_callback:
            progress_callback({
                "current_chunk": i + 1,
                "total_chunks": total_chunks,
                "completed_chunks": i + 1,
                "percent": pct,
                "model": f"{model_name} (int8 CPU)",
                "elapsed_sec": round(elapsed, 1),
                "detail": f"Transcribed chunk {i+1}/{total_chunks} ({pct}%) • Elapsed: {time_str}"
            })

    # Assemble final chronological segments with clean unique IDs
    all_chunk_segments.sort(key=lambda s: s["start"])
    final_segments = []
    for idx, seg in enumerate(all_chunk_segments):
        final_segments.append({
            "id": f"seg_{idx}",
            "start": seg["start"],
            "end": seg["end"],
            "text": seg["text"],
            "words": seg.get("words", [])
        })

    # Save complete merged transcript to checkpoints directory
    try:
        full_path = get_checkpoint_dir(project_id) / "transcript_full.json"
        with open(full_path, "w", encoding="utf-8") as f:
            json.dump(final_segments, f, ensure_ascii=False, indent=2)
    except Exception:
        pass

    return final_segments
