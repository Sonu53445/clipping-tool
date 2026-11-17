"""
Test script to verify StreamMonitorJob and rolling highlight miner with a real video.
"""
import sys
import os
sys.path.insert(0, os.path.abspath("."))
import asyncio
import time
import shutil
from pathlib import Path
from backend.stream_engine import StreamMonitorJob

async def run_test():
    test_video = os.path.abspath("data/uploads/test_2min.mp4")
    if not os.path.exists(test_video):
        print(f"Test video not found at {test_video}")
        return

    print(f"Starting test stream with local video: {test_video}")
    job = StreamMonitorJob(
        stream_id="test_stream_01",
        title="Test Gaming Stream",
        platform="Twitch",
        stream_url=test_video,
        channel_name="ProGamer",
        segment_duration=15, # 15s segments for quick testing
        aspect_ratio="9:16",
        auto_clip=False # Don't trigger heavy AI model in quick segmenting test
    )

    task = asyncio.create_task(job.run())
    
    # Wait for at least 2 segments to be created
    for i in range(12):
        await asyncio.sleep(2)
        seg_count = len(list(job.segments_dir.glob("seg_*.mp4")))
        print(f"Elapsed {i*2}s: Segments generated: {seg_count}, Status: {job.status}")
        if seg_count >= 2:
            print("Successfully verified rolling segment generation!")
            break

    job.stop()
    await asyncio.sleep(1)
    task.cancel()
    print("Test stream stopped cleanly. Status:", job.status)

if __name__ == "__main__":
    asyncio.run(run_test())
