import re
import json
from typing import List, Dict, Any, Tuple, Optional

# Key high-engagement lexical patterns across social platforms
HOOK_TRIGGERS = [
    r"\b(secret|never|mistake|stop|why|truth|nobody|always|how to|warning|shocking|unbelievable)\b",
    r"\b(first thing|rule number|the reason|most people|actually|in reality|listen to this)\b",
    r"\b(million|dollar|percent|10x|biggest|worst|best|crazy|insane)\b",
    r"\?$"  # Questions provoke curiosity
]

CATEGORY_BOOSTS = {
    "Podcast/Interview": ["conversation", "story", "perspective", "advice"],
    "Education": ["tutorial", "step by step", "framework", "concept"],
    "Entertainment/Funny": ["joke", "hilarious", "laugh", "reaction"],
    "Motivation": ["discipline", "success", "mindset", "grind", "focus"],
    "Business/Finance": ["revenue", "investing", "wealth", "profit", "market"],
    "Storytelling": ["happened", "suddenly", "remember", "moment"],
    "Gaming": ["clutch", "gameplay", "insane", "victory"],
    "News/Commentary": ["breaking", "update", "analysis", "reaction"],
    "General": ["interesting", "thought", "idea"]
}

def analyze_segment_engagement(
    text: str,
    duration_sec: float,
    category: str = "General"
) -> Dict[str, Any]:
    """
    Computes an explainable engagement score (0-100) and factors based on
    hook velocity, speech cadence, emotional polarity, and topical punchlines.
    """
    words = text.strip().split()
    word_count = len(words)
    if duration_sec <= 0 or word_count == 0:
        return {
            "score": 50,
            "reason": "Baseline conversational segment.",
            "factors": {"hook_strength": 50, "pacing_score": 50, "emotional_charge": 50, "engagement_density": 50}
        }

    # 1. Pacing Score: Words per second (WPS)
    # 2.2 to 3.8 wps is engaging for vertical shorts
    wps = word_count / duration_sec
    if 2.4 <= wps <= 3.6:
        pacing_score = 90 + min(10, int(wps * 2))
    elif 1.8 <= wps < 2.4 or 3.6 < wps <= 4.2:
        pacing_score = 75
    else:
        pacing_score = 60

    # 2. Opening Hook Strength (words in the first 25% or first 10 words)
    opening_text = " ".join(words[:min(12, len(words))]).lower()
    hook_matches = 0
    for pattern in HOOK_TRIGGERS:
        if re.search(pattern, opening_text, re.IGNORECASE):
            hook_matches += 1

    hook_score = min(98, 65 + (hook_matches * 12))
    if "?" in opening_text:
        hook_score = min(98, hook_score + 10)

    # 3. Emotional Charge & Category resonance
    cat_keywords = CATEGORY_BOOSTS.get(category, [])
    cat_matches = sum(1 for kw in cat_keywords if kw in text.lower())
    emotional_charge = min(95, 60 + (cat_matches * 10))

    # 4. Engagement Density (lexical diversity + punchline finish)
    unique_words = len(set(w.lower() for w in words))
    diversity_ratio = unique_words / max(1, word_count)
    density_score = int(min(95, 60 + (diversity_ratio * 35)))

    # Weighted Overall Viral Estimate
    overall_score = int(
        (hook_score * 0.35) +
        (pacing_score * 0.30) +
        (emotional_charge * 0.20) +
        (density_score * 0.15)
    )
    overall_score = max(50, min(97, overall_score))

    # Generate Human-Readable Reason
    reasons = []
    if hook_score >= 80:
        reasons.append("High-curiosity hook in opening words")
    else:
        reasons.append("Steady narrative entry")

    if pacing_score >= 80:
        reasons.append("optimal conversational cadence for 9:16 scroll feeds")
    else:
        reasons.append("measured pace")

    if cat_matches > 0:
        reasons.append(f"strong alignment with {category} audience")

    final_reason = f"{', '.join(reasons).capitalize()}. (Algorithmic engagement estimate, not guaranteed viewership)."

    return {
        "score": overall_score,
        "reason": final_reason,
        "factors": {
            "hook_strength": hook_score,
            "pacing_score": pacing_score,
            "emotional_charge": emotional_charge,
            "engagement_density": density_score
        }
    }

def generate_clip_metadata(
    clip_text: str,
    project_name: str,
    category: str = "General",
    index: int = 1
) -> Dict[str, Any]:
    """Generates viral social titles, caption description, and recommended hashtags."""
    words = clip_text.strip().split()
    short_snippet = " ".join(words[:6]) if len(words) >= 6 else project_name

    # Create viral headline title
    if "?" in clip_text:
        # Extract question if present
        q_match = re.search(r"([^.!?]*\?)", clip_text)
        if q_match:
            title = q_match.group(1).strip()
            if len(title) > 60:
                title = title[:57] + "..."
        else:
            title = f"{short_snippet} — The Truth Revealed"
    else:
        title = f"{short_snippet} — Key Insight #{index}"

    description = (
        f"{title}\n\n"
        f"In this clip from '{project_name}', we explore key perspective on {category.lower()}. "
        f"Watch until the end for the core takeaway.\n\n"
        f"What are your thoughts on this? Let us know in the comments below!"
    )

    base_hashtags = ["shorts", "viral", "trending", "clip", "reels", "tiktok"]
    cat_tag = category.split("/")[0].replace(" ", "").lower()
    base_hashtags.append(cat_tag)

    return {
        "title": title,
        "description": description,
        "hashtags": [f"#{t}" for t in base_hashtags]
    }

def detect_viral_clips_gemini(
    transcript_segments: List[Dict[str, Any]],
    project_name: str,
    category: str = "General",
    clip_count: int = 3,
    duration_min: int = 30,
    duration_max: int = 60,
    total_duration: float = 0.0,
    api_key: str = ""
) -> Optional[List[Dict[str, Any]]]:
    """
    Leverages Google Gemini 3.5 Flash to rapidly analyze the entire transcript,
    identifying peak retention moments, viral opening hooks, and narrative punchlines
    in seconds. Free-tier compatible, fast, and offloads heavy CPU scoring.
    """
    if not api_key or not transcript_segments:
        return None

    try:
        import httpx2
    except ImportError:
        return None

    # Build condensed transcript with timestamps
    lines = []
    for s in transcript_segments:
        lines.append(f"[{s['start']:.1f} - {s['end']:.1f}] {s['text']}")
    condensed_text = "\n".join(lines)

    # Truncate if exceptionally large to stay well within token bounds
    if len(condensed_text) > 80000:
        condensed_text = condensed_text[:80000] + "\n...[transcript truncated]"

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key={api_key}"

    prompt = f"""You are a master viral video strategist and editor for YouTube Shorts, TikTok, and Instagram Reels.
Task: Analyze this video transcript and find the top {clip_count} most engaging, high-retention viral clips for project '{project_name}' (Category: {category}).

Requirements for each clip:
1. Target clip duration: between {duration_min} and {duration_max} seconds.
2. Opening Hook: First 3 seconds must grab attention (provocative statement, curiosity gap, shocking fact, or question).
3. Punchline: The clip must have a satisfying payoff or conclusion.
4. Boundaries: start_time and end_time MUST be based strictly on the timestamps in brackets.
5. Non-overlapping: Clips must not overlap in time.

Transcript:
{condensed_text}

Respond ONLY with a valid JSON array matching this exact schema:
[
  {{
    "start_time": float,
    "end_time": float,
    "title": "Short punchy viral title (under 50 chars)",
    "viral_score": int between 75 and 99,
    "viral_reason": "Specific explanation of why this moment hooks viewers and holds retention",
    "hook_strength": int (70-98),
    "pacing_score": int (70-98),
    "emotional_charge": int (70-98),
    "engagement_density": int (70-98),
    "description": "Engaging 2-sentence social media description with call to action",
    "hashtags": ["#shorts", "#viral", "#relevantTopic"]
  }}
]"""

    try:
        response = httpx2.post(
            url,
            json={
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {
                    "responseMimeType": "application/json",
                    "temperature": 0.4
                }
            },
            timeout=35.0
        )
        if response.status_code != 200:
            print(f"[Gemini Viral Scorer] API returned status {response.status_code}: {response.text[:200]}")
            return None

        data = response.json()
        raw_json_str = data["candidates"][0]["content"]["parts"][0]["text"]
        clips_data = json.loads(raw_json_str)

        if not isinstance(clips_data, list) or len(clips_data) == 0:
            return None

        valid_clips = []
        for item in clips_data:
            s_time = float(item.get("start_time", 0.0))
            e_time = float(item.get("end_time", 0.0))
            dur = e_time - s_time

            # Validate reasonable duration
            if dur < 10.0:
                e_time = s_time + min(duration_max, max(duration_min, 30.0))
                dur = e_time - s_time
            if total_duration > 0 and e_time > total_duration:
                e_time = total_duration
                dur = max(10.0, e_time - s_time)

            valid_clips.append({
                "start_time": round(s_time, 2),
                "end_time": round(e_time, 2),
                "duration": round(dur, 2),
                "title": item.get("title") or f"{project_name} — Viral Moment",
                "viral_score": int(item.get("viral_score", 88)),
                "viral_reason": item.get("viral_reason") or "Strong conversational hook and high narrative momentum.",
                "viral_factors": {
                    "hook_strength": int(item.get("hook_strength", 90)),
                    "pacing_score": int(item.get("pacing_score", 88)),
                    "emotional_charge": int(item.get("emotional_charge", 85)),
                    "engagement_density": int(item.get("engagement_density", 90))
                },
                "metadata": {
                    "title": item.get("title") or f"{project_name} — Highlight",
                    "description": item.get("description") or f"Key takeaway from {project_name}.",
                    "hashtags": item.get("hashtags") or ["#shorts", "#viral", "#reels"]
                }
            })

        return valid_clips[:clip_count] if valid_clips else None

    except Exception as e:
        print(f"[Gemini Viral Scorer] Fallback triggered due to error: {e}")
        return None

