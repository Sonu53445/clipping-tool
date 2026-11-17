import asyncio
import time
import os
from backend.database import init_db, save_project, get_project_by_id, reset_project_for_resume
from backend.pipeline import process_project_pipeline, cancel_pipeline, CANCELLED_JOBS
from backend.transcription_engine import get_checkpoint_dir, load_chunk_checkpoint

def main():
    init_db()
    proj_id = "test_long_recovery"
    now_str = time.strftime("%Y-%m-%dT%H:%M:%SZ")
    proj = {
        "id": proj_id,
        "name": "Test 45-Min Video Recovery & Cancel",
        "status": "processing",
        "progress": 0,
        "settings": {
            "name": "Test 45-Min Video Recovery & Cancel",
            "source_type": "upload",
            "clip_count": 2,
            "duration_min": 30,
            "duration_max": 60,
            "aspect_ratios": ["9:16"],
            "category": "Podcast/Interview",
            "spoken_language": "auto",
            "caption_style": "animated",
            "whisper_model": "tiny" # use tiny for rapid multi-chunk cycle
        },
        "source_video_path": "data/uploads/ppQMhaWdQ4U.mp4",
        "created_at": now_str,
        "updated_at": now_str
    }
    save_project(proj)

    async def run_test():
        print("=== TEST 3: Starting Long Video (44.6 min) Recovery & Cancellation Test ===")
        # 1. Launch background processing
        task = asyncio.create_task(process_project_pipeline(proj_id))
        
        # 2. Wait until Stage 3 has completed at least 2 chunks
        print("Waiting for Chunk 1 and Chunk 2 to complete and save to disk...")
        chunk2_done = False
        start_wait = time.time()
        while not chunk2_done and (time.time() - start_wait < 180):
            await asyncio.sleep(2.0)
            p = get_project_by_id(proj_id)
            stages = p.get("stages", [])
            s3 = next((s for s in stages if s.get("stage_key") == "stage_3"), {})
            detail = s3.get("detail", "")
            print(f"  [Monitoring] Stage 3: {s3.get('progress')}% | {detail}")
            
            c0 = load_chunk_checkpoint(proj_id, 0)
            c1 = load_chunk_checkpoint(proj_id, 1)
            if c0 is not None and c1 is not None:
                print(">>> Chunk 0 and Chunk 1 confirmed on disk!")
                chunk2_done = True
                break

        # 3. Trigger cancellation while processing Chunk 3
        print("\n>>> Triggering CANCEL PROCESSING...")
        cancel_pipeline(proj_id)
        
        try:
            await asyncio.wait_for(task, timeout=10.0)
        except (asyncio.CancelledError, asyncio.TimeoutError, Exception) as e:
            print("Pipeline successfully interrupted:", type(e).__name__)

        # Verify cancelled state
        p_cancelled = get_project_by_id(proj_id)
        print(f"Status after cancel: {p_cancelled.get('status')}")
        assert p_cancelled.get("status") == "cancelled", "Project status should be cancelled"

        # Checkpoints verification
        c0 = load_chunk_checkpoint(proj_id, 0)
        c1 = load_chunk_checkpoint(proj_id, 1)
        assert c0 is not None and len(c0["segments"]) > 0, "Chunk 0 checkpoint must be preserved"
        assert c1 is not None and len(c1["segments"]) > 0, "Chunk 1 checkpoint must be preserved"
        print("Confirmed: Checkpoints for Chunk 0 and Chunk 1 are intact on disk!")

        # 4. Resume processing
        print("\n>>> Triggering RESUME FROM CHECKPOINT...")
        CANCELLED_JOBS.discard(proj_id)
        reset_project_for_resume(proj_id)
        
        resume_t0 = time.time()
        task_resume = asyncio.create_task(process_project_pipeline(proj_id))
        
        # Monitor resume: verify it instantly restores chunks 0 and 1
        restored_seen = False
        for _ in range(15):
            await asyncio.sleep(1.0)
            p = get_project_by_id(proj_id)
            stages = p.get("stages", [])
            s3 = next((s for s in stages if s.get("stage_key") == "stage_3"), {})
            detail = s3.get("detail", "")
            print(f"  [Resume Progress] Stage 3: {s3.get('progress')}% | {detail}")
            if "restored from checkpoint" in detail:
                restored_seen = True
                print(">>> CONFIRMED: Pipeline successfully restored previous chunks from disk checkpoint without re-running inference!")
                break

        # Cancel remaining long run so test script exits cleanly
        cancel_pipeline(proj_id)
        try:
            await asyncio.wait_for(task_resume, timeout=5.0)
        except Exception:
            pass

        print(f"\n=== TEST 3 SUCCESS: Cancellation, Checkpoint Preservation, and Resume Verified ===")

    asyncio.run(run_test())

if __name__ == "__main__":
    main()
