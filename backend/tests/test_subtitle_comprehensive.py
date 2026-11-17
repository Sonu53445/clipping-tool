import unittest
import os
import json
import time
import urllib.request
from pathlib import Path
from backend.ffmpeg_utils import (
    get_ffmpeg_binary,
    generate_ass_content,
    render_clip_mp4,
    get_media_info,
    extract_audio_wav
)
from backend.database import init_db, get_db_connection, save_clip, save_project

class TestComprehensiveSubtitles(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        init_db()

    def test_all_caption_styles_and_positions(self):
        in_video = "data/test_styles_in.mp4"
        ffmpeg_bin = get_ffmpeg_binary()
        
        # Create a 4-second synthetic test video with audio
        cmd = [
            ffmpeg_bin, "-y",
            "-f", "lavfi", "-i", "color=c=navy:s=720x1280:d=4",
            "-f", "lavfi", "-i", "sine=frequency=440:duration=4",
            "-c:v", "libx264", "-c:a", "aac",
            in_video
        ]
        import subprocess
        subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)

        segments = [
            {
                "start": 0.5,
                "end": 3.5,
                "text": "Antigravity Shortify AI Subtitles नमस्ते भारत",
                "words": [
                    {"word": "Antigravity", "start": 0.5, "end": 1.2},
                    {"word": "Shortify", "start": 1.2, "end": 1.8},
                    {"word": "AI", "start": 1.8, "end": 2.2},
                    {"word": "Subtitles", "start": 2.2, "end": 2.7},
                    {"word": "नमस्ते", "start": 2.7, "end": 3.1},
                    {"word": "भारत", "start": 3.1, "end": 3.5},
                ]
            }
        ]

        test_cases = [
            # (style, position, font_size, primary_color, highlight_color)
            ("basic", "bottom", 48, "#FFFFFF", "#FACC15"),
            ("animated", "bottom", 54, "#FFFFFF", "#FACC15"),
            ("premium", "top", 60, "#F8FAFC", "#38BDF8"),
            ("animated", "middle", 50, "#FFFFFF", "#4ADE80")
        ]

        for idx, (style, pos, fsize, pri_col, high_col) in enumerate(test_cases):
            out_video = f"data/test_style_out_{idx}_{style}_{pos}.mp4"
            ok = render_clip_mp4(
                source_video_path=in_video,
                output_mp4_path=out_video,
                start_sec=0.0,
                end_sec=4.0,
                aspect_ratio="9:16",
                resolution="720p",
                subtitles_enabled=True,
                segments=segments,
                caption_style=style,
                caption_position=pos,
                caption_color=pri_col,
                caption_highlight_color=high_col,
                caption_font_size=fsize
            )
            self.assertTrue(ok, f"Failed rendering style={style}, pos={pos}")
            self.assertTrue(os.path.exists(out_video))
            self.assertGreater(os.path.getsize(out_video), 5000)

            # Validate video duration and stream
            info = get_media_info(out_video)
            self.assertGreater(info.get("duration", 0), 3.0)
            self.assertEqual(info.get("width"), 720)
            self.assertEqual(info.get("height"), 1280)

            os.remove(out_video)

        # Test subtitles disabled (toggle off)
        out_no_sub = "data/test_no_sub.mp4"
        ok_no_sub = render_clip_mp4(
            source_video_path=in_video,
            output_mp4_path=out_no_sub,
            start_sec=0.0,
            end_sec=4.0,
            aspect_ratio="9:16",
            resolution="720p",
            subtitles_enabled=False,
            segments=segments
        )
        self.assertTrue(ok_no_sub)
        self.assertTrue(os.path.exists(out_no_sub))
        os.remove(out_no_sub)

        if os.path.exists(in_video):
            os.remove(in_video)

    def test_whisper_word_timestamps_on_real_audio(self):
        # We have jNQXAC9IVRw.mp4 (Me at the zoo) in data/uploads
        source = "data/uploads/jNQXAC9IVRw.mp4"
        if not os.path.exists(source):
            self.skipTest("Sample video jNQXAC9IVRw.mp4 not found")

        wav_path = "data/test_whisper_eval.wav"
        ok_audio = extract_audio_wav(source, wav_path)
        self.assertTrue(ok_audio)

        import wave
        import numpy as np
        from faster_whisper import WhisperModel

        with wave.open(wav_path, "rb") as wf:
            frames = wf.readframes(wf.getnframes())
            audio_np = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0

        model = WhisperModel("base", device="cpu", compute_type="int8")
        segs, info = model.transcribe(audio_np, word_timestamps=True)
        seg_list = list(segs)
        self.assertGreater(len(seg_list), 0)

        # Check that words exist and have timestamps
        has_words = False
        for s in seg_list:
            if s.words:
                has_words = True
                for w in s.words:
                    self.assertIsNotNone(w.start)
                    self.assertIsNotNone(w.end)
                    self.assertGreaterEqual(w.end, w.start)
        self.assertTrue(has_words, "Whisper did not generate word timestamps")

        if os.path.exists(wav_path):
            os.remove(wav_path)

    def test_api_render_endpoint_integration(self):
        # Test calling http://127.0.0.1:8000/api/clips/{id}/render with customized subtitle settings
        # First create dummy project & clip
        source = "data/uploads/jNQXAC9IVRw.mp4"
        if not os.path.exists(source):
            self.skipTest("Source video not found")

        proj_id = f"test_proj_{int(time.time())}"
        clip_id = f"test_clip_{int(time.time())}"

        save_project({
            "id": proj_id,
            "name": "Integration Subtitle Test",
            "status": "completed",
            "progress": 100,
            "settings": {},
            "source_video_path": source,
            "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ")
        })

        test_segments = [
            {
                "id": "s1",
                "start": 0.5,
                "end": 4.5,
                "text": "Elephants at the San Diego zoo",
                "words": [
                    {"word": "Elephants", "start": 0.5, "end": 1.2},
                    {"word": "at", "start": 1.2, "end": 1.6},
                    {"word": "the", "start": 1.6, "end": 1.9},
                    {"word": "San", "start": 1.9, "end": 2.4},
                    {"word": "Diego", "start": 2.4, "end": 3.0},
                    {"word": "zoo", "start": 3.0, "end": 3.8}
                ]
            }
        ]

        save_clip({
            "id": clip_id,
            "project_id": proj_id,
            "title": "Elephant Clip",
            "start_time": 0.0,
            "end_time": 5.0,
            "duration": 5.0,
            "aspect_ratio": "9:16",
            "viral_score": 88,
            "segments": test_segments,
            "transcript_text": "Elephants at the San Diego zoo",
            "caption_style": "animated",
            "caption_position": "bottom",
            "subtitles_enabled": True,
            "caption_color": "#FFFFFF",
            "caption_highlight_color": "#FACC15",
            "caption_font_size": 54,
            "status": "ready"
        })

        # Call FastAPI endpoint using starlette TestClient
        from starlette.testclient import TestClient
        from backend.main import app
        client = TestClient(app)

        response = client.post(f"/api/clips/{clip_id}/render", json={
            "caption_style": "premium",
            "caption_position": "middle",
            "caption_highlight_color": "#38BDF8",
            "caption_font_size": 60,
            "subtitles_enabled": True
        })
        self.assertEqual(response.status_code, 200, f"Render endpoint returned {response.status_code}: {response.text}")
        data = response.json()
        self.assertIn("video_url", data)
        self.assertEqual(data["caption_style"], "premium")
        self.assertEqual(data["caption_highlight_color"], "#38BDF8")

        rendered_file = Path("data") / data["video_path"]
        self.assertTrue(rendered_file.exists())
        self.assertGreater(rendered_file.stat().st_size, 10000)

if __name__ == "__main__":
    unittest.main()
