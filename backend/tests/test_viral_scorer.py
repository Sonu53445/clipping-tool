import unittest
from backend.viral_scorer import analyze_segment_engagement, generate_clip_metadata

class TestViralScorer(unittest.TestCase):
    def test_high_engagement_hook(self):
        # Text with clear question, urgency, and high impact words
        text = "Why do 99 percent of creators make this fatal mistake with hook pacing? Here is the secret truth."
        duration = 6.0 # ~2.8 words per second sweet spot
        result = analyze_segment_engagement(text, duration, "Education")

        self.assertGreaterEqual(result["score"], 80)
        self.assertIn("factors", result)
        self.assertGreaterEqual(result["factors"]["hook_strength"], 75)
        self.assertTrue(result["reason"].startswith("High-curiosity hook") or "hook" in result["reason"].lower())

    def test_moderate_engagement(self):
        text = "Today we are looking at the general notes from last month and we can review the tables."
        duration = 35.0
        result = analyze_segment_engagement(text, duration, "General")

        self.assertLess(result["score"], 85)

    def test_metadata_generation(self):
        text = "Why you should never use microservices before reaching 100k users?"
        meta = generate_clip_metadata(text, "Engineering Series", "Podcast/Interview", 1)

        self.assertIn("title", meta)
        self.assertIn("description", meta)
        self.assertIn("hashtags", meta)
        self.assertTrue(any("shorts" in h for h in meta["hashtags"]))

if __name__ == "__main__":
    unittest.main()
