import re
import json
from dataclasses import dataclass
from typing import List, Dict, Any, Tuple, Optional

from backend.audio_analyzer import get_audio_window_metrics
from backend.visual_analyzer import get_visual_window_metrics


@dataclass
class HighlightWeights:
    """
    Configurable multimodal highlight scoring weights.
    Balanced so facial expressions alone never determine clip quality;
    transcript meaning, audio energy, visual reactions, and multimodal sync all contribute.
    """
    transcript_weight: float = 0.35
    audio_weight: float = 0.25
    visual_weight: float = 0.25
    dynamics_weight: float = 0.15

    def normalized(self) -> Tuple[float, float, float, float]:
        total = max(1e-6, self.transcript_weight + self.audio_weight + self.visual_weight + self.dynamics_weight)
        return (
            self.transcript_weight / total,
            self.audio_weight / total,
            self.visual_weight / total,
            self.dynamics_weight / total,
        )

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

def score_multimodal_window(
    text: str,
    start_sec: float,
    end_sec: float,
    category: str = "General",
    audio_data: Optional[Dict[str, Any]] = None,
    visual_data: Optional[Dict[str, Any]] = None,
    weights: Optional[HighlightWeights] = None
) -> Dict[str, Any]:
    """
    Computes a balanced multimodal highlight score (0-100) combining:
      1. Transcript meaning, hook velocity, pacing, and lexical density
      2. Audio energy, vocal excitement, and laughter bursts
      3. Facial expression changes, neutral-to-reaction transitions, and visual context
      4. Sudden multimodal sync (visual reaction aligned with audio spike) & speaker switches
    """
    w_cfg = weights or HighlightWeights()
    w_txt, w_aud, w_vis, w_dyn = w_cfg.normalized()
    duration_sec = max(1.0, end_sec - start_sec)

    txt = analyze_segment_engagement(text, duration_sec, category)
    aud = get_audio_window_metrics(audio_data, start_sec, end_sec)
    vis = get_visual_window_metrics(visual_data, start_sec, end_sec)

    # Multimodal sync: check if a detected visual reaction aligns within +/- 3.0s of an audio peak
    sync_matches = 0
    for vr in vis.get("detected_expressions", []):
        vt = float(vr.get("timestamp", -999))
        for ap in aud.get("peaks_in_window", []):
            if abs(vt - float(ap.get("peak_sec", 999))) <= 3.0:
                sync_matches += 1
                break

    dynamics_score = 45.0
    dynamics_score += min(28.0, sync_matches * 16.0)
    dynamics_score += min(15.0, vis.get("neutral_to_reaction_count", 0) * 7.5)
    dynamics_score += min(10.0, vis.get("speaker_switch_count", 0) * 4.0)
    dynamics_score = int(max(35, min(98, round(dynamics_score))))

    # If visual or audio data is unavailable, re-weight gracefully onto available modalities
    has_audio = bool(audio_data and audio_data.get("available"))
    has_visual = bool(visual_data and visual_data.get("frames"))

    if has_audio and has_visual:
        combined = (
            txt["score"] * w_txt
            + aud["audio_energy_score"] * w_aud
            + vis["visual_reaction_score"] * w_vis
            + dynamics_score * w_dyn
        )
    elif has_visual:
        combined = txt["score"] * 0.55 + vis["visual_reaction_score"] * 0.30 + dynamics_score * 0.15
    elif has_audio:
        combined = txt["score"] * 0.65 + aud["audio_energy_score"] * 0.35
    else:
        combined = txt["score"]

    # Guardrail: expressions alone cannot push a zero-speech / low-context clip to 95+
    if not text.strip() and vis["visual_reaction_score"] > 70:
        combined = min(combined, 78.0)

    overall_score = int(max(45, min(98, round(combined))))

    # Build explainable multimodal summary reason
    reason_parts = []
    if txt["factors"]["hook_strength"] >= 78:
        reason_parts.append("strong verbal hook")
    if vis.get("detected_expressions"):
        top_ex = vis["detected_expressions"][0]
        reason_parts.append(f"{top_ex['transition']} at {top_ex['timestamp']:.1f}s")
    if aud.get("laugh_burst_count", 0) > 0:
        reason_parts.append("vocal laughter/excitement burst")
    elif aud.get("energy_spike_count", 0) > 0:
        reason_parts.append("high audio energy peak")
    if sync_matches > 0:
        reason_parts.append("audio-visual reaction sync")
    if vis.get("speaker_switch_count", 0) > 0:
        reason_parts.append("multi-speaker interaction")

    if reason_parts:
        reason_str = (
            "Multimodal highlight: " + ", ".join(reason_parts) + "."
        )
    else:
        reason_str = txt["reason"]

    factors = dict(txt["factors"])
    factors["audio_energy_score"] = aud["audio_energy_score"]
    factors["visual_reaction_score"] = vis["visual_reaction_score"]
    factors["multimodal_sync_score"] = dynamics_score
    factors["face_visibility_ratio"] = vis["face_visibility_ratio"]
    factors["face_count"] = vis["max_faces"]
    factors["speaker_switches"] = vis["speaker_switch_count"]
    factors["detected_expressions"] = vis["detected_expressions"]

    return {
        "score": overall_score,
        "reason": reason_str,
        "factors": factors,
        "peak_reaction_sec": (
            vis["detected_expressions"][0]["timestamp"]
            if vis.get("detected_expressions")
            else None
        ),
    }


def generate_multimodal_candidates(
    transcript_segments: List[Dict[str, Any]],
    total_duration: float,
    category: str = "General",
    duration_min: int = 30,
    duration_max: int = 60,
    audio_data: Optional[Dict[str, Any]] = None,
    visual_data: Optional[Dict[str, Any]] = None,
    weights: Optional[HighlightWeights] = None
) -> List[Dict[str, Any]]:
    """
    Builds and scores candidate clip windows from three complementary sources:
      1. Visual reaction events (with pre-context setup and post-reaction payoff)
      2. Audio excitement / laughter peak events (with setup + payoff)
      3. Transcript hook segments (preserving existing verbal highlight detection)

    Returns non-trivial scored candidate windows sorted by unified multimodal score.
    """
    target_len = float(min(duration_max, max(duration_min, 35)))
    raw_windows: List[Tuple[float, float, str]] = []

    def _snap_to_transcript(start_t: float, end_t: float) -> Tuple[float, float]:
        """Snaps window edges gently to nearby speech boundaries when available."""
        if not transcript_segments:
            return start_t, end_t
        best_s = start_t
        for s in transcript_segments:
            if abs(s["start"] - start_t) <= 3.5:
                best_s = s["start"]
                break
        best_e = max(best_s + max(12.0, duration_min * 0.6), end_t)
        for s in transcript_segments:
            if abs(s["end"] - best_e) <= 3.5:
                best_e = s["end"]
                break
        if total_duration > 0:
            best_e = min(total_duration, best_e)
            best_s = max(0.0, min(best_s, max(0.0, best_e - 10.0)))
        return round(best_s, 2), round(best_e, 2)

    # 1. Reaction-based windows: include 30% setup BEFORE reaction and 70% payoff AFTER
    if visual_data and visual_data.get("reaction_events"):
        for ev in visual_data["reaction_events"][:20]:
            peak = float(ev["peak_sec"])
            pre_ctx = max(6.0, min(14.0, target_len * 0.32))
            post_ctx = max(10.0, target_len - pre_ctx)
            ws = max(0.0, peak - pre_ctx)
            we = min(total_duration, peak + post_ctx) if total_duration > 0 else (peak + post_ctx)
            if total_duration > target_len and (we - ws) < duration_min:
                ws = max(0.0, we - target_len)
            ws, we = _snap_to_transcript(ws, we)
            raw_windows.append((ws, we, "visual_reaction"))

    # 2. Audio excitement / laughter burst windows
    if audio_data and audio_data.get("peak_events"):
        for pk in audio_data["peak_events"][:15]:
            peak = float(pk["peak_sec"])
            pre_ctx = max(6.0, min(12.0, target_len * 0.30))
            ws = max(0.0, peak - pre_ctx)
            we = min(total_duration, ws + target_len) if total_duration > 0 else (ws + target_len)
            ws, we = _snap_to_transcript(ws, we)
            raw_windows.append((ws, we, "audio_peak"))

    # 3. Transcript-anchored windows (preserves all existing transcript-based detection)
    for seg in transcript_segments:
        ws = max(0.0, float(seg["start"]))
        we = min(total_duration, ws + target_len) if total_duration > 0 else (ws + target_len)
        if we - ws >= 8.0:
            raw_windows.append((round(ws, 2), round(we, 2), "transcript"))

    # Deduplicate heavily overlapping candidate windows (>70% overlap) before full scoring
    deduped: List[Tuple[float, float, str]] = []
    for ws, we, src in raw_windows:
        if we - ws < 6.0:
            continue
        is_dup = False
        for es, ee, _ in deduped:
            inter = max(0.0, min(we, ee) - max(ws, es))
            union = max(1e-6, (we - ws) + (ee - es) - inter)
            if (inter / union) > 0.72:
                is_dup = True
                break
        if not is_dup:
            deduped.append((ws, we, src))

    scored_candidates: List[Dict[str, Any]] = []
    for ws, we, src in deduped:
        clip_segs = [s for s in transcript_segments if s["end"] > ws and s["start"] < we]
        clip_text = " ".join(s["text"] for s in clip_segs).strip()
        mm = score_multimodal_window(
            text=clip_text,
            start_sec=ws,
            end_sec=we,
            category=category,
            audio_data=audio_data,
            visual_data=visual_data,
            weights=weights,
        )
        scored_candidates.append({
            "start": ws,
            "end": we,
            "source_trigger": src,
            "text": clip_text,
            "score": mm["score"],
            "reason": mm["reason"],
            "factors": mm["factors"],
            "peak_reaction_sec": mm["peak_reaction_sec"],
        })

    scored_candidates.sort(key=lambda x: x["score"], reverse=True)
    return scored_candidates


def detect_viral_clips_gemini(
    transcript_segments: List[Dict[str, Any]],
    project_name: str,
    category: str = "General",
    clip_count: int = 3,
    duration_min: int = 30,
    duration_max: int = 60,
    total_duration: float = 0.0,
    api_key: str = "",
    audio_data: Optional[Dict[str, Any]] = None,
    visual_data: Optional[Dict[str, Any]] = None,
    weights: Optional[HighlightWeights] = None
) -> Optional[List[Dict[str, Any]]]:
    """
    Leverages Google Gemini 3.5 Flash to analyze BOTH the transcript AND the
    detected visual facial reactions + audio excitement peaks, then blends
    Gemini's semantic judgment with measured audio-visual scores.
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
    if len(condensed_text) > 75000:
        condensed_text = condensed_text[:75000] + "\n...[transcript truncated]"

    # Build compact Visual Reaction & Audio Excitement timeline for multimodal context
    av_lines = []
    if visual_data and visual_data.get("reaction_events"):
        for ev in visual_data["reaction_events"][:25]:
            sp_tag = "main speaker" if ev.get("is_main_speaker") else ev.get("track_id", "face")
            av_lines.append(
                f"  - [{ev['peak_sec']:.1f}s] {ev['transition_summary']} "
                f"(intensity={ev['intensity']:.2f}, conf={ev['confidence']:.2f}, {sp_tag})"
            )
    if audio_data and audio_data.get("peak_events"):
        for pk in audio_data["peak_events"][:15]:
            av_lines.append(
                f"  - [{pk['peak_sec']:.1f}s] AUDIO {pk['kind']} (z={pk['z_score']:.1f}, intensity={pk['intensity']:.2f})"
            )
    av_context_block = (
        "\nDetected Visual Facial Reactions & Audio Excitement Peaks (use these alongside the transcript, "
        "and include 6-10s of context BEFORE a reaction and payoff AFTER):\n"
        + "\n".join(av_lines)
        if av_lines
        else ""
    )

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key={api_key}"

    prompt = f"""You are a master viral video strategist and editor for YouTube Shorts, TikTok, and Instagram Reels.
Task: Analyze this video transcript AND the detected visual facial reactions & audio excitement peaks to find the top {clip_count} most engaging, high-retention viral clips for project '{project_name}' (Category: {category}).

Requirements for each clip:
1. Target clip duration: between {duration_min} and {duration_max} seconds.
2. Combine spoken meaning/hooks WITH visible creator reactions (sudden laughter, surprise, shock, excitement, neutral-to-reaction jumps) and audio energy peaks. Do NOT pick clips on expressions alone or keywords alone.
3. Context: When selecting a reaction moment, start 6-10 seconds BEFORE the reaction so viewers see the setup, and end after the payoff.
4. Boundaries: start_time and end_time MUST be based strictly on the timestamps in brackets.
5. Non-overlapping: Clips must not overlap in time.
{av_context_block}

Transcript:
{condensed_text}

Respond ONLY with a valid JSON array matching this exact schema:
[
  {{
    "start_time": float,
    "end_time": float,
    "title": "Short punchy viral title (under 50 chars)",
    "viral_score": int between 75 and 99,
    "viral_reason": "Specific explanation of why this moment hooks viewers (mentioning spoken hook and any visible reaction/audio peak)",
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

            clip_segs = [s for s in transcript_segments if s["end"] > s_time and s["start"] < e_time]
            clip_text = " ".join(s["text"] for s in clip_segs).strip()
            mm = score_multimodal_window(
                text=clip_text,
                start_sec=s_time,
                end_sec=e_time,
                category=category,
                audio_data=audio_data,
                visual_data=visual_data,
                weights=weights,
            )

            gemini_score = int(item.get("viral_score", 88))
            # Blend Gemini semantic score (60%) with measured multimodal audio-visual score (40%)
            blended_score = int(round(gemini_score * 0.60 + mm["score"] * 0.40))
            blended_score = max(55, min(99, blended_score))

            merged_factors = {
                "hook_strength": int(item.get("hook_strength", 90)),
                "pacing_score": int(item.get("pacing_score", 88)),
                "emotional_charge": int(item.get("emotional_charge", 85)),
                "engagement_density": int(item.get("engagement_density", 90)),
                "audio_energy_score": mm["factors"]["audio_energy_score"],
                "visual_reaction_score": mm["factors"]["visual_reaction_score"],
                "multimodal_sync_score": mm["factors"]["multimodal_sync_score"],
                "face_visibility_ratio": mm["factors"]["face_visibility_ratio"],
                "face_count": mm["factors"]["face_count"],
                "speaker_switches": mm["factors"]["speaker_switches"],
                "detected_expressions": mm["factors"]["detected_expressions"],
            }

            valid_clips.append({
                "start_time": round(s_time, 2),
                "end_time": round(e_time, 2),
                "duration": round(dur, 2),
                "title": item.get("title") or f"{project_name} — Viral Moment",
                "viral_score": blended_score,
                "viral_reason": item.get("viral_reason") or mm["reason"],
                "viral_factors": merged_factors,
                "peak_reaction_sec": mm["peak_reaction_sec"],
                "metadata": {
                    "title": item.get("title") or f"{project_name} — Highlight",
                    "description": item.get("description") or f"Key takeaway from {project_name}.",
                    "hashtags": item.get("hashtags") or ["#shorts", "#viral", "#reels"]
                }
            })

        valid_clips.sort(key=lambda c: c["viral_score"], reverse=True)
        return valid_clips[:clip_count] if valid_clips else None

    except Exception as e:
        print(f"[Gemini Viral Scorer] Fallback triggered due to error: {e}")
        return None

