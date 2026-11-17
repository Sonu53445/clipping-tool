import unittest
import os
import subprocess
from backend.ffmpeg_utils import (
    get_ffmpeg_binary,
    generate_ass_content,
    render_clip_mp4,
    hex_to_ass_color
)

class TestSubtitlePipeline(unittest.TestCase):
    def test_hex_to_ass_color(self):
        # White
        self.assertEqual(hex_to_ass_color("#FFFFFF"), "&H00FFFFFF")
        # Yellow: #FACC15 -> B=15, G=CC, R=FA
        self.assertEqual(hex_to_ass_color("#FACC15"), "&H0015CCFA")

    def test_generate_ass_content(self):
        segments = [
            {
                "start": 10.0,
                "end": 13.0,
                "text": "This is a test of animated captions",
                "words": [
                    {"word": "This", "start": 10.0, "end": 10.4},
                    {"word": "is", "start": 10.4, "end": 10.8},
                    {"word": "a", "start": 10.8, "end": 11.0},
                    {"word": "test", "start": 11.0, "end": 11.8},
                    {"word": "of", "start": 11.8, "end": 12.0},
                    {"word": "animated", "start": 12.0, "end": 12.5},
                    {"word": "captions", "start": 12.5, "end": 13.0},
                ]
            }
        ]

        # Test animated style relative to clip starting at 10.0
        ass_text = generate_ass_content(
            segments=segments,
            clip_start_sec=10.0,
            clip_duration_sec=5.0,
            caption_style="animated",
            caption_position="bottom"
        )
        self.assertIn("[Script Info]", ass_text)
        self.assertIn("Dialogue:", ass_text)
        self.assertIn("{\\c", ass_text)

    def test_burn_subtitles_into_mp4(self):
        ffmpeg_bin = get_ffmpeg_binary()
        
        # 1. Generate 3-second black video
        in_video = "data/test_burn_in.mp4"
        out_video = "data/test_burn_out.mp4"
        subprocess.run([
            ffmpeg_bin, "-y", "-f", "lavfi", "-i", "color=c=black:s=720x1280:d=3",
            "-c:v", "libx264", "-t", "3", in_video
        ], capture_output=True)

        segments = [
            {
                "start": 0.5,
                "end": 2.5,
                "text": "Hello world Hindi नमस्ते दुनिया",
                "words": [
                    {"word": "Hello", "start": 0.5, "end": 1.0},
                    {"word": "world", "start": 1.0, "end": 1.5},
                    {"word": "Hindi", "start": 1.5, "end": 1.8},
                    {"word": "नमस्ते", "start": 1.8, "end": 2.1},
                    {"word": "दुनिया", "start": 2.1, "end": 2.5},
                ]
            }
        ]

        ok = render_clip_mp4(
            source_video_path=in_video,
            output_mp4_path=out_video,
            start_sec=0.0,
            end_sec=3.0,
            aspect_ratio="9:16",
            resolution="720p",
            subtitles_enabled=True,
            segments=segments,
            caption_style="animated"
        )

        self.assertTrue(ok)
        self.assertTrue(os.path.exists(out_video))
        self.assertGreater(os.path.getsize(out_video), 1000)

        # Cleanup
        for f in [in_video, out_video]:
            if os.path.exists(f): os.remove(f)

if __name__ == "__main__":
    unittest.main()
