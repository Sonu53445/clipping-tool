import asyncio
import os
import time
from pathlib import Path
from backend.database import init_db, save_project, get_project_by_id, get_db_connection
from backend.pipeline import process_project_pipeline
from backend.ffmpeg_utils import get_media_info

async def main():
    init_db()
    source_file = "data/uploads/jNQXAC9IVRw.mp4"
    if not os.path.exists(source_file):
        print("Source video jNQXAC9IVRw.mp4 does not exist.")
        return

    proj_id = f"test_e2e_sub_{int(time.time())}"
    print(f"Creating project {proj_id} for end-to-end subtitle test...")

    save_project({
        "id": proj_id,
        "name": "End-to-End Subtitle Verification Project",
        "status": "pending",
        "progress": 0,
        "settings": {
            "name": "End-to-End Subtitle Verification Project",
            "source_type": "upload",
            "mode": "auto",
            "clip_count": 2,
            "duration_min": 5,
            "duration_max": 10,
            "aspect_ratios": ["9:16"],
            "category": "Podcast/Interview",
            "spoken_language": "en",
            "subtitle_language": "en",
            "caption_style": "animated"
        },
        "source_video_path": source_file,
        "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ")
    })

    print("Running pipeline...")
    await process_project_pipeline(proj_id)

    proj = get_project_by_id(proj_id)
    print(f"Pipeline finished with status: {proj['status']}, progress: {proj['progress']}%")
    assert proj["status"] == "completed", f"Expected completed, got {proj['status']}: {proj.get('error_message')}"

    clips = proj.get("clips", [])
    print(f"Generated clips count: {len(clips)}")
    assert len(clips) > 0, "No clips generated!"

    for i, c in enumerate(clips):
        print(f"\n--- Clip {i+1}: {c['title']} ---")
        print(f"  Duration: {c['duration']}s ({c['start_time']}s - {c['end_time']}s)")
        print(f"  Transcript: {c.get('transcript_text')}")
        print(f"  Subtitles enabled: {c.get('subtitles_enabled')}")
        print(f"  Caption style: {c.get('caption_style')}")
        segs = c.get("segments", [])
        print(f"  Segments count: {len(segs)}")
        if segs:
            print(f"  Sample segment text: {segs[0].get('text')}")
            print(f"  Sample segment words count: {len(segs[0].get('words', []))}")
            if segs[0].get("words"):
                print(f"  Sample first 3 words: {segs[0]['words'][:3]}")

        # Check MP4 file
        vid_path = c.get("video_path")
        print(f"  Video path: {vid_path}")
        assert vid_path, "No video path for clip!"
        full_path = Path("data") / vid_path
        assert full_path.exists(), f"MP4 file {full_path} not found on disk!"
        size = full_path.stat().st_size
        print(f"  MP4 file size: {size} bytes")
        assert size > 20000, f"MP4 file is too small ({size} bytes)!"

        # Check media info
        info = get_media_info(str(full_path))
        print(f"  Rendered video dimensions: {info.get('width')}x{info.get('height')}, duration: {info.get('duration')}s")
        assert info.get("width") == 1080 and info.get("height") == 1920, f"Expected 1080x1920, got {info.get('width')}x{info.get('height')}"

    print("\nALL VERIFICATIONS PASSED SUCCESSFULLY!")

if __name__ == "__main__":
    asyncio.run(main())
