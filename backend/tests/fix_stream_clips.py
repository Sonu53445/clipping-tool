import sys
import os
sys.path.insert(0, os.path.abspath("."))
import sqlite3
from pathlib import Path
from backend.ffmpeg_utils import render_reaction_clip_mp4, render_combined_clip_mp4, get_media_info
from backend.database import save_clip

con = sqlite3.connect('data/shortify.db')
con.row_factory = sqlite3.Row
cur = con.cursor()
cur.execute("SELECT * FROM clips WHERE project_id = 'dc5aa57d-b616-45cc-932e-f897f8351304' ORDER BY id ASC")
clips = [dict(r) for r in cur.fetchall()]
print(f"Found {len(clips)} clip(s) to process for stream dc5aa57d")

facecam_bbox = [10, 467, 344, 214]
seg_dir = Path("data/streams/dc5aa57d-b616-45cc-932e-f897f8351304/segments")

for idx, clip in enumerate(clips):
    clip_id = clip['id']
    viral_rel = clip.get('viral_video_path') or clip.get('video_path')
    viral_full = Path('data') / viral_rel if viral_rel else None

    if not viral_full or not viral_full.exists():
        print(f"Viral file missing for {clip_id}: {viral_full}")
        continue

    # Segments map sequentially: clip 1 -> seg_00000, clip 2 -> seg_00001, etc.
    seg_file = seg_dir / f"seg_{idx:05d}.mp4"
    if not seg_file.exists():
        seg_file = seg_dir / "seg_00000.mp4"

    start_sec = float(clip.get('start_time') or 0.0)
    end_sec = float(clip.get('end_time') or 30.0)
    print(f"\nProcessing Clip #{idx+1} [{clip_id}]: '{clip['title']}' ({start_sec}s - {end_sec}s)")
    print(f"Source segment: {seg_file}")

    rx_name = f"{clip_id}_Reaction.mp4"
    rx_out = f"data/outputs/{rx_name}"
    
    print("Rendering Streamer Reaction Clip in 1080p HD...")
    ok_rx = render_reaction_clip_mp4(
        source_video_path=str(seg_file),
        output_mp4_path=rx_out,
        start_sec=start_sec,
        end_sec=end_sec,
        facecam_bbox=facecam_bbox
    )
    print(f"Reaction HD result: {ok_rx}")

    comb_name = f"{clip_id}_Combined.mp4"
    comb_out = f"data/outputs/{comb_name}"
    print("Rendering Combined Dual Video in 1080p HD...")
    ok_comb = render_combined_clip_mp4(
        viral_mp4_path=str(viral_full),
        reaction_mp4_path=rx_out,
        output_mp4_path=comb_out,
        layout="top_bottom"
    )
    print(f"Combined HD result: {ok_comb}")

    if ok_rx and ok_comb:
        clip['has_facecam'] = 1
        clip['reaction_video_path'] = f"outputs/{rx_name}"
        clip['combined_video_path'] = f"outputs/{comb_name}"
        clip['reaction_layout'] = "top_bottom"
        save_clip(clip)
        print(f"SUCCESS: Clip {clip_id} updated with all 3 HD video variants!")

print("\nALL CLIPS COMPLETED!")
