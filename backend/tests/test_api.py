import unittest
from fastapi.testclient import TestClient
from backend.main import app

class TestAPI(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_health_endpoint(self):
        resp = self.client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["status"], "ok")
        self.assertTrue(data["ffmpeg"])

    def test_system_settings_endpoint(self):
        resp = self.client.get("/api/system/settings")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertIn("disk_free_gb", data)
        self.assertIn("whisper_model", data)

    def test_music_tracks(self):
        resp = self.client.get("/api/music/tracks")
        self.assertEqual(resp.status_code, 200)
        tracks = resp.json()
        self.assertGreater(len(tracks), 0)
        self.assertEqual(tracks[0]["id"], "lofi-chill")

if __name__ == "__main__":
    unittest.main()
