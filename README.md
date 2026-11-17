# Shortify — Private, Local-First AI Video Clipping

**Shortify** is a private, local-first AI video clipping desktop application for Windows 11. It transforms long videos into viral, vertical 9:16 shorts with automated hook detection, animated karaoke captions, intelligent reframing, and studio-grade editing.

Built specifically for Windows 11 systems with 8 GB RAM and Intel integrated graphics.

---

## Key Features

1. **Dual Source Ingestion**:
   - YouTube video URL import with automated metadata extraction and access compliance validation.
   - Local video file drag-and-drop (`.mp4`, `.mov`, `.mkv`, `.webm`).

2. **Automated & Manual Clipping**:
   - **Auto AI Highlights**: Algorithmic engagement analysis that identifies conversational hooks, emotional peaks, and story payoffs.
   - **Manual Mode**: Visual timeline scrubber with editable millisecond start/end timestamps and split/trim controls.

3. **Multi-Aspect Ratio Reframing**:
   - `9:16` Vertical (TikTok, Instagram Reels, YouTube Shorts).
   - `1:1` Square (Feed posts).
   - `16:9` Landscape (Standard web & YouTube).
   - AI speaker centering with manual pan (X/Y) and zoom controls (1.0x to 2.5x).

4. **Dynamic Captions & Subtitles**:
   - Three selectable styles: Clean Minimal, Animated Karaoke Word-Highlight, and Premium Boxed Accent.
   - Word-level synchronized timestamps generated via local Whisper speech engine.
   - Editable transcript text that updates overlays in real time.

5. **Explainable Engagement Scoring**:
   - Algorithmic engagement score from `0–100` with detailed factor breakdowns (opening hook velocity, speech cadence in words-per-second, emotional charge, and density).
   - Explicitly labeled as an algorithmic estimate, not a guaranteed view prediction.

6. **Viral Social Metadata**:
   - Generates clickable viral titles, post descriptions, and categorized hashtags with one-click clipboard copying.

7. **Royalty-Free Audio & Music**:
   - Verified royalty-free background music tracks (Lo-Fi, Upbeat, Cinematic, Ambient).
   - Speech volume vs background music volume balance controls.

8. **100% Local & Private**:
   - Video frames never leave your computer.
   - Optional hybrid cloud AI keys (Groq, Gemini) can be configured for text-only transcript acceleration, but local processing is fully functional out of the box.

9. **Zero Watermarks & Studio Exports**:
   - Direct individual `.mp4` downloads and `.zip` archive exports of all generated clips.
   - 720p, 1080p, and 4K export presets with CPU-optimized libx264 encoding.

10. **Multilingual Interface**:
   - Full native localization for **English** and **Hindi (हिन्दी)**.

---

## Architecture & Technology Stack

- **Frontend**: React 18, TypeScript, Tailwind CSS, Lucide Icons, Vite.
- **Backend**: Python 3.12, FastAPI, Uvicorn, SQLite3, Pydantic, aiofiles.
- **Video Engine**: FFmpeg 9.0 (CPU libx264, AAC audio filter, crop/scale pipelines).
- **Speech-to-Text**: Faster-Whisper with INT8 CPU quantization (<800 MB RAM footprint).
- **YouTube Ingestion**: yt-dlp with duration, resolution, and compliance filters.

---

## Quick Start on Windows 11

### 1. Requirements
- Windows 11 (64-bit)
- Python 3.12+
- Node.js 18+ (tested on v24)
- 8 GB RAM or higher

### 2. Launch with One Click
Run the included PowerShell launch script:
```powershell
.\start-shortify.ps1
```

### 3. Or Run Manually

#### Backend:
```powershell
# Activate Python virtual environment
.venv\Scripts\activate

# Run FastAPI backend
uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

#### Frontend (Development with Hot Reload):
```powershell
cd frontend
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

#### Frontend (Production Build served by FastAPI):
```powershell
cd frontend
npm run build
```
Once built, the FastAPI backend automatically serves the complete application at [http://127.0.0.1:8000](http://127.0.0.1:8000).

---

## Running Automated Tests

Run the backend test suite:
```powershell
.venv\Scripts\python -m unittest discover -s backend/tests
```

All 7 test suites verify:
- SQLite persistence, clip saving, and application restart recovery.
- Engagement hook scoring and factor weight calculations.
- Metadata and hashtag generation.
- FastAPI health, system settings, and music catalog endpoints.

---

## 8 GB RAM Optimization Details

To prevent memory exhaustion and preserve smooth Windows 11 performance:
1. **Single-Worker Queue**: Heavy video rendering and model inferences run sequentially (`asyncio.Lock`).
2. **Model Memory Deallocation**: Whisper speech models are loaded on-demand and freed from RAM immediately after transcription.
3. **CPU x264 Fast Preset**: Limits concurrent encoder threads to 4, preventing CPU thrashing and audio dropouts.
4. **Intermediate Scratch Cleanup**: Temporary WAV audio and extraction caches are automatically purged after clip generation.
