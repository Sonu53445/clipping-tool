import unittest
import os
import shutil
import time
from backend.database import (
    init_db,
    save_project,
    get_all_projects,
    get_project_by_id,
    delete_project_by_id,
    save_clip,
    DB_PATH
)

class TestDatabase(unittest.TestCase):
    def setUp(self):
        init_db()

    def test_project_lifecycle(self):
        test_id = f"test_proj_{int(time.time())}"
        proj = {
            "id": test_id,
            "name": "Unit Test Scalability Video",
            "status": "draft",
            "progress": 0,
            "settings": {
                "name": "Unit Test Scalability Video",
                "source_type": "upload",
                "mode": "auto",
                "clip_count": 3,
                "aspect_ratios": ["9:16"]
            },
            "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ")
        }

        # 1. Save
        save_project(proj)

        # 2. Retrieve
        fetched = get_project_by_id(test_id)
        self.assertIsNotNone(fetched)
        self.assertEqual(fetched["name"], "Unit Test Scalability Video")
        self.assertEqual(fetched["status"], "draft")

        # 3. Add clip
        clip_data = {
            "id": f"clip_{test_id}_1",
            "project_id": test_id,
            "title": "Scaling Secret #1",
            "start_time": 10.0,
            "end_time": 45.0,
            "duration": 35.0,
            "aspect_ratio": "9:16",
            "viral_score": 92,
            "viral_reason": "High emotional hook.",
            "caption_style": "animated",
            "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ")
        }
        save_clip(clip_data)

        # 4. Check clip associated with project
        fetched_with_clips = get_project_by_id(test_id)
        self.assertEqual(len(fetched_with_clips["clips"]), 1)
        self.assertEqual(fetched_with_clips["clips"][0]["viral_score"], 92)

        # 5. Delete
        delete_project_by_id(test_id)
        self.assertIsNone(get_project_by_id(test_id))

if __name__ == "__main__":
    unittest.main()
