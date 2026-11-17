# Shortify — Antigravity Build Brief
## Product requirements, design system, architecture, and implementation plan

You are building **Shortify**, a private, local-first AI video clipping application for one user on Windows 11.

The goal is to create an original application inspired by the workflow and usability of Klap's YouTube Clip Maker. Do not copy Klap's branding, proprietary assets, source code, or exact interface. Build a polished, original product.

---

## 1. Confirmed product decisions

| Area | Requirement |
|---|---|
| Product name | Shortify |
| Brand identity | Minimal text-only wordmark: “Shortify” |
| Visual style | Minimal, white, elegant, professional SaaS |
| Access | Private, personal application; only the owner uses it |
| Deployment | Run locally on the user's Windows 11 computer; no public user registration |
| Video sources | Both YouTube URL input and local video upload |
| Clipping modes | Both fully automatic AI clipping and manual clipping |
| Number of clips | User chooses a custom number for each project |
| Default clip duration | 30–60 seconds |
| Aspect ratios | 9:16, 1:1, and 16:9 |
| Captions | Three selectable styles: basic, animated word highlighting, and premium customizable captions |
| Reframing | AI face/speaker tracking plus manual crop and framing controls |
| Viral scoring | Score from 0–100 plus an explanation; label it as an estimate, not a prediction or guarantee |
| Metadata | Generate titles, descriptions, and hashtags; all editable |
| Editing | Professional editing ambitions: trim, split, merge, transitions, music, sound effects, text overlays, animations, captions, zoom, crop, and reposition |
| Music | Built-in royalty-free music collection where licensing is verified, plus user-uploaded audio and volume controls |
| Export resolutions | 720p, 1080p, and 4K selector; only offer a resolution when the source and hardware make it feasible |
| Downloads | Individual MP4 downloads and ZIP download of all clips |
| Project history | Keep projects, clip outputs, transcripts, settings, and editing progress permanently until the user deletes them |
| Authentication | No login for the local-only app; protect access through local-machine boundaries and optional app lock only if implemented safely |
| Processing strategy | Hybrid: local processing first where practical, optional free-tier cloud AI for heavier tasks |
| Hardware | Windows 11, Intel integrated graphics, 8 GB RAM |
| Maximum source duration | Up to 2 hours, subject to available disk space, processing time, and hardware |
| YouTube import | User can choose automatic processing or confirmation before processing |
| Interface language | Multilingual; English and Hindi are initial priorities |
| Dashboard | Creator-focused home screen with large URL input, upload drop zone, Create Clips action, and recent projects |
| Logo | Text-only wordmark |
| Processing UI | Simple progress bar by default, expandable detailed processing stages |
| Results | Clip grid plus dedicated editor when a clip is selected |
| Content category | User selects a category for each project; include Entertainment/Funny, Education, Motivation, Podcast/Interview, Business/Finance, Storytelling, Gaming, News/Commentary, and General |
| Speech language | Auto-detect spoken language; user can choose subtitle language, including translation where available |
| Watermark | No Shortify watermark on exports |
| Saving | Autosave plus manual Save option (assumed sensible default because the final autosave question was not answered) |

---

## 2. Product experience and navigation

Create a polished responsive desktop-first application. It is primarily for desktop use, but should remain usable on smaller screens.

### Main navigation
Keep navigation minimal:
- Home / Create
- Projects
- Settings
- Help / About (optional)

Do not clutter the home screen with unnecessary analytics.

### Home / Create screen
The first screen should immediately help the user start a project:
- Large heading and short supporting text.
- Prominent YouTube URL input.
- Clear local video upload / drag-and-drop area.
- Create / Continue action.
- Mode selector: Auto Clips or Manual Clips.
- Project settings area for custom clip count, 30–60 second duration range, aspect ratios, category, and language.
- Recent projects below the main creation area.
- Clear validation and upload states.

### Project setup
Before processing, let the user set:
- Project name (suggest one automatically, editable).
- Source: YouTube URL or local file.
- Auto or manual mode.
- Number of clips (custom integer).
- Target duration (default 30–60 seconds).
- Output aspect ratio(s): 9:16, 1:1, 16:9.
- Content category.
- Spoken language: auto-detect by default.
- Subtitle language.
- Caption style.
- YouTube import behavior: process automatically or ask for confirmation.

Validate inputs and show understandable errors. Never pretend a video has been imported if it has not.

### Processing screen
Show a simple overall progress indicator with a button/accordion to expand detailed stages:
1. Source validation / import
2. Audio extraction
3. Transcription
4. Moment detection
5. Clip selection
6. Reframing / face tracking
7. Subtitle generation
8. Rendering / export

Use real backend job status. If a stage is unavailable or fails, show the actual status and a useful recovery action. Never use fake progress or fake generated clips.

### Results gallery
Show a grid of actual generated clips. Each card should include:
- Real thumbnail / preview
- Clip title
- Duration
- Aspect ratio
- Viral score and concise explanation
- Processing/export state
- Open editor action
- Download action

Include individual downloads and a ZIP download for completed clips.

### Clip editor
Build a dedicated editing workspace with:
- Video preview player
- Timeline / clip boundaries
- Editable start and end timestamps
- Trim and split controls
- Transcript panel with editable text
- Subtitle language and style controls
- Caption timing / word highlighting where supported
- Aspect ratio selector
- Reframe preview with manual crop / position controls
- Zoom controls
- Title, description, hashtag editor
- Music / audio track controls
- Text overlays
- Export settings and render action

Professional editing features such as multi-track timelines, transitions, animation keyframes, and sound effects are ambitious. Implement in phases and do not display nonfunctional controls as if they work.

---

## 3. Visual design requirements

Create an original, premium minimal-white visual language:
- White / near-white page background.
- Subtle neutral borders and light grey surfaces.
- Dark charcoal text with accessible contrast.
- One restrained accent color (choose a tasteful violet, blue, or near-black accent; avoid a noisy rainbow palette).
- Elegant typography and consistent spacing.
- Clear visual hierarchy.
- Generous whitespace.
- Subtle shadows only where useful.
- Refined rounded corners, not excessive pill-shaped controls.
- Smooth but restrained hover, focus, loading, and transition states.
- Excellent empty states, error states, and skeleton/loading states.
- Accessible keyboard focus and labels.
- Avoid generic template appearance, excessive gradients, oversized decorative graphics, and unnecessary charts.

The wordmark should simply read **Shortify** in carefully chosen typography. Do not add a symbol unless the user asks later.

Use reusable design tokens for colors, spacing, typography, radii, shadows, and component states. Keep the design consistent across every screen.

---

## 4. Recommended technical architecture

Build a local-first application that is realistic for an 8 GB RAM Windows laptop with Intel integrated graphics.

Suggested stack:
- Frontend: Next.js + TypeScript + Tailwind CSS (or a comparably maintainable React stack).
- Backend: Python + FastAPI.
- Video processing: FFmpeg / ffprobe.
- Transcription: Whisper-compatible implementation, choosing a small model suitable for 8 GB RAM; allow optional cloud transcription.
- Database: SQLite for local project metadata and settings.
- File storage: local project folders on disk, with paths recorded in SQLite.
- Background processing: a lightweight job queue / worker that does not load multiple large models simultaneously.
- Packaging / run scripts: Windows PowerShell scripts and clear setup documentation.

Do not add Supabase or other hosted infrastructure unless a specific feature genuinely requires it. This is a local private app, so local storage is the default.

### Hardware and performance constraints
- 8 GB RAM and Intel integrated graphics: avoid assuming CUDA or a dedicated GPU.
- Use CPU-friendly FFmpeg settings and lightweight models.
- Process one heavy job at a time by default.
- Avoid loading multiple AI models concurrently.
- Provide configurable temporary storage and cleanup of intermediate files.
- Warn before processing very large videos or when disk space may be insufficient.
- 4K export should be an option only when technically feasible; explain that it does not improve a low-resolution source.
- Two-hour video support is a target, not a promise of fast processing. Use chunking / staged processing where needed.
- Keep the UI responsive while jobs run in the backend.

### Hybrid AI design
Local-first processing should be the default. Cloud services must be optional, with provider, free-tier limits, API key setup, privacy implications, and failure behavior clearly documented.
- Never hardcode API keys.
- Store secrets only in local environment/config files excluded from version control.
- Never send user videos to cloud providers without explicit consent.
- If no cloud key is configured, the application should still support the local workflows it can genuinely perform.
- If a cloud provider is rate-limited or unavailable, report it clearly and offer a local fallback if one exists.
- Do not promise unlimited free cloud processing.

### YouTube URL handling and rights
YouTube URL import must respect applicable YouTube terms, copyright, and access restrictions.
- Support only videos the user owns or has permission to process, and use permitted/authorized access methods.
- Do not bypass DRM, login walls, paywalls, access controls, or technical restrictions.
- Do not claim that arbitrary YouTube URL downloading is guaranteed to work.
- If a URL cannot be imported lawfully or technically, explain the limitation and offer local file upload as the alternative.
- Validate URLs and handle private, age-restricted, region-restricted, deleted, or unavailable videos gracefully.

---

## 5. Functional quality requirements

- Every visible button must perform its stated action or be clearly marked as unavailable / coming later.
- No fake processing, fake scores, fake thumbnails, fake export links, or hardcoded sample results presented as user data.
- Use realistic demo data only in a clearly labelled demo mode.
- Add proper validation, error handling, retry behavior, and cancellation where practical.
- Show job progress from backend state, not a fabricated timer.
- Persist project metadata, transcript, clip timestamps, edit decisions, and settings.
- Autosave edits with a visible saved / saving / failed state; also provide a manual Save action.
- Preserve project state after app restart.
- Add delete project and delete generated files actions with confirmation.
- Provide a clear way to open the local output folder.
- Add logs useful for troubleshooting, but do not expose secrets in logs.
- Add tests for critical API routes and video processing utilities.
- Include a README with exact Windows installation and run instructions.

---

## 6. Implementation plan — build in phases

Do not attempt to build every advanced feature in one pass. First produce a cohesive working product, then extend it.

### Phase 1 — Foundation and polished UI
- Inspect the workspace and create the project structure.
- Build the full design system and responsive creator-focused dashboard.
- Implement navigation, project setup, upload UI, URL input UI, project list, processing screen, clip grid, and editor layout.
- Use clearly labelled empty states where backend functionality is not ready.
- Run the app locally and fix UI errors.
- Do not stop at a static landing page.

### Phase 2 — Local project and video foundation
- Implement FastAPI backend and SQLite persistence.
- Implement local video upload, file validation, ffprobe metadata extraction, and FFmpeg preview / thumbnail generation.
- Implement real project creation, progress state, cancellation where practical, and output folders.
- Confirm that projects survive application restarts.

### Phase 3 — Transcription and manual clipping
- Add audio extraction and a small local Whisper-compatible transcription path.
- Add optional cloud transcription only with explicit user consent.
- Implement transcript display/editing and manual clip selection.
- Implement 30–60 second clip generation with FFmpeg.
- Implement 9:16, 1:1, and 16:9 output framing and real MP4 downloads.

### Phase 4 — AI-assisted clipping
- Add AI moment suggestions using transcript segments and available local/cloud models.
- Let the user select the number of clips and category.
- Generate explainable heuristic / model-based engagement scores; label them estimates.
- Do not imply a score predicts virality.
- Allow the user to accept, reject, or adjust suggested timestamps.

### Phase 5 — Captions, reframing, and metadata
- Add editable subtitles and selectable caption styles.
- Add language detection and translation options where a configured provider supports them.
- Add face/speaker tracking with CPU-aware implementation or optional cloud service.
- Add manual crop / positioning controls.
- Add editable titles, descriptions, and hashtags.

### Phase 6 — Advanced editing and export
- Add music upload and a verified royalty-free library.
- Add audio volume controls, text overlays, transitions, and sound effects.
- Expand timeline editing only when the underlying operations are functional.
- Add 720p / 1080p / 4K export choices with source-aware validation.
- Add ZIP download of completed clips.

### Phase 7 — Hardening
- Test long-video behavior, errors, low disk space, missing FFmpeg, unavailable cloud services, and restart recovery.
- Improve performance for 8 GB RAM.
- Verify privacy and local-only behavior.
- Write final Windows setup, troubleshooting, backup, and usage documentation.

---

## 7. How to work in Antigravity

Work autonomously in small, verifiable steps. Do not ask the user to make every minor technical decision; choose sensible defaults and explain important trade-offs.

At the start:
1. Inspect the existing workspace and installed tools.
2. Check Node.js, Python, FFmpeg, and available disk space.
3. Report any missing prerequisites with simple installation instructions.
4. Propose a concise implementation plan.
5. Begin Phase 1 and implement the actual application.

After each phase:
- Run the app and relevant tests.
- Fix errors before proceeding.
- Summarize what works and what remains.
- Do not claim a feature is complete unless it has been implemented and tested.

If a third-party service needs an account, API key, payment method, or permission, stop at that integration point and explain what is needed. Prefer a working local alternative.

**First deliverable:** a polished, responsive Shortify creator dashboard with the real project structure and a running local development server. Then continue through the phases above.
