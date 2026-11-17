import asyncio
import time
import os
import ctypes
from ctypes import wintypes
from backend.database import init_db, save_project, get_project_by_id
from backend.pipeline import process_project_pipeline

class PROCESS_MEMORY_COUNTERS(ctypes.Structure):
    _fields_ = [
        ('cb', wintypes.DWORD),
        ('PageFaultCount', wintypes.DWORD),
        ('PeakWorkingSetSize', ctypes.c_size_t),
        ('WorkingSetSize', ctypes.c_size_t),
        ('QuotaPeakPagedPoolUsage', ctypes.c_size_t),
        ('QuotaPagedPoolUsage', ctypes.c_size_t),
        ('QuotaPeakNonPagedPoolUsage', ctypes.c_size_t),
        ('QuotaNonPagedPoolUsage', ctypes.c_size_t),
        ('PagefileUsage', ctypes.c_size_t),
        ('PeakPagefileUsage', ctypes.c_size_t),
    ]

def get_current_process_ram_mb() -> float:
    try:
        pmc = PROCESS_MEMORY_COUNTERS()
        pmc.cb = ctypes.sizeof(pmc)
        ctypes.windll.psapi.GetProcessMemoryInfo(
            ctypes.windll.kernel32.GetCurrentProcess(),
            ctypes.byref(pmc),
            pmc.cb
        )
        return pmc.WorkingSetSize / (1024 * 1024)
    except Exception:
        return 0.0

def main():
    init_db()
    proj_id = "test_10min_run"
    now_str = time.strftime("%Y-%m-%dT%H:%M:%SZ")
    proj = {
        "id": proj_id,
        "name": "Test 10-Min Video Chunking",
        "status": "processing",
        "progress": 0,
        "settings": {
            "name": "Test 10-Min Video Chunking",
            "source_type": "upload",
            "clip_count": 2,
            "duration_min": 30,
            "duration_max": 60,
            "aspect_ratios": ["9:16"],
            "category": "Education",
            "spoken_language": "auto",
            "caption_style": "animated",
            "whisper_model": "base"
        },
        "source_video_path": "data/uploads/VR0NIpfy4Gs.mp4",
        "created_at": now_str,
        "updated_at": now_str
    }
    save_project(proj)

    async def run_and_monitor():
        t0 = time.time()
        print("=== TEST 2: Starting 10-min video pipeline run (Whisper base INT8 CPU) ===")
        task = asyncio.create_task(process_project_pipeline(proj_id))
        
        max_ram = 0.0
        while not task.done():
            await asyncio.sleep(2.5)
            p = get_project_by_id(proj_id)
            mem_mb = get_current_process_ram_mb()
            max_ram = max(max_ram, mem_mb)
            stages = p.get("stages", [])
            s3 = next((s for s in stages if s.get("stage_key") == "stage_3"), {})
            active_stage = next((s for s in stages if s.get("status") == "in_progress"), None)
            stage_name = active_stage.get("name") if active_stage else "None"
            print(f"[Elapsed: {time.time()-t0:.1f}s] Overall: {p.get('progress')}% | Active: {stage_name} | Stage 3: {s3.get('progress')}% - {s3.get('detail')} | Peak RAM: {max_ram:.1f} MB")

        await task
        dur = time.time() - t0
        p = get_project_by_id(proj_id)
        print(f"\n=== TEST 2 COMPLETED in {dur:.2f}s ===")
        print(f"Final Status: {p.get('status')} | Overall Progress: {p.get('progress')}%")
        print(f"Peak Process RAM: {max_ram:.1f} MB")
        
        clips = p.get("clips", [])
        print(f"Total Clips Generated: {len(clips)}")
        for idx, c in enumerate(clips):
            print(f"  Clip #{idx+1}: {c['id']} | Duration: {c['duration']}s | Path: {c['video_path']}")
            print(f"  Segments count: {len(c.get('segments', []))}")

    asyncio.run(run_and_monitor())

if __name__ == "__main__":
    main()
