import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  Save,
  Play,
  Pause,
  Volume2,
  VolumeX,
  RotateCcw,
  Scissors,
  Crop,
  Type,
  Music,
  Download,
  Sparkles,
  Check,
  Copy,
  Undo2,
  Redo2,
  Film,
  Flame,
  User,
  Layers,
  Loader2,
  SkipBack,
  SkipForward,
  Sliders,
  AlertCircle,
  Video,
} from 'lucide-react';
import {
  Clip,
  Project,
  CaptionStyle,
  AspectRatio,
  RoyaltyFreeMusicTrack,
} from '../../types';
import { Language, translations } from '../../i18n/translations';
import { api } from '../../services/api';
import { ShortifyLogo } from '../common/ShortifyLogo';

interface ClipEditorProps {
  clip: Clip;
  project: Project;
  isLiveStreamProject?: boolean;
  defaultExportResolution?: '720p' | '1080p';
  onSelectClip?: (clip: Clip) => void;
  onSave: (updatedClip: Clip) => Promise<void> | void;
  onBack: () => void;
  onNotify?: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
  lang: Language;
}

type StudioTab = 'subtitles' | 'layout' | 'facecam' | 'audio' | 'export';

export const ClipEditor: React.FC<ClipEditorProps> = ({
  clip: initialClip,
  project,
  isLiveStreamProject = false,
  defaultExportResolution = '1080p',
  onSelectClip,
  onSave,
  onBack,
  onNotify,
  lang,
}) => {
  const t = translations[lang];

  const [clip, setClip] = useState<Clip>(() => ({
    ...initialClip,
    resolution: initialClip.resolution || defaultExportResolution,
  }));
  const [undoStack, setUndoStack] = useState<Clip[]>([]);
  const [redoStack, setRedoStack] = useState<Clip[]>([]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [relTime, setRelTime] = useState(0); // 0 .. clipDuration inside rendered clip
  const [isMuted, setIsMuted] = useState(false);
  const [previewScale, setPreviewScale] = useState<'fit' | '75' | '100'>('fit');
  const [activeVariant, setActiveVariant] = useState<'viral' | 'reaction' | 'combined'>(
    initialClip.has_facecam && initialClip.combined_video_url ? 'combined' : 'viral'
  );

  const [activeTab, setActiveTab] = useState<StudioTab>('subtitles');
  const [mobilePane, setMobilePane] = useState<'preview' | 'clips' | 'tools'>('preview');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>('saved');
  const [copiedMetadata, setCopiedMetadata] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [switchingLayout, setSwitchingLayout] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [timelineZoom, setTimelineZoom] = useState<1 | 2>(1);
  const [musicTracks, setMusicTracks] = useState<RoyaltyFreeMusicTrack[]>([]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timelineRef = useRef<HTMLDivElement>(null);

  // Sync when switching clips from left rail
  useEffect(() => {
    setClip({
      ...initialClip,
      resolution: initialClip.resolution || defaultExportResolution,
    });
    setUndoStack([]);
    setRedoStack([]);
    setRelTime(0);
    setIsPlaying(false);
    setSaveStatus('saved');
    setRenderError(null);
    setActiveVariant(
      initialClip.has_facecam && initialClip.combined_video_url ? 'combined' : 'viral'
    );
  }, [initialClip.id]);

  // Load music catalog once
  useEffect(() => {
    api.getMusicTracks().then(setMusicTracks).catch(() => {});
  }, []);

  const clipDuration = Math.max(1, Number((clip.end_time - clip.start_time).toFixed(2)));
  const absoluteTime = clip.start_time + relTime;

  const commitSave = useCallback(
    async (target: Clip) => {
      setSaveStatus('saving');
      try {
        await onSave(target);
        setSaveStatus('saved');
      } catch {
        setSaveStatus('unsaved');
      }
    },
    [onSave]
  );

  const updateClip = useCallback(
    (updates: Partial<Clip>, recordHistory = true) => {
      setClip((prev) => {
        if (recordHistory) {
          setUndoStack((u) => [...u.slice(-24), prev]);
          setRedoStack([]);
        }
        const next: Clip = {
          ...prev,
          ...updates,
        };
        if ('start_time' in updates || 'end_time' in updates) {
          next.duration = Math.max(1, Number((next.end_time - next.start_time).toFixed(2)));
        }
        setSaveStatus('unsaved');

        if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = setTimeout(() => {
          commitSave(next);
        }, 900);

        return next;
      });
    },
    [commitSave]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prevUndo) => {
      if (prevUndo.length === 0) return prevUndo;
      const previous = prevUndo[prevUndo.length - 1];
      setRedoStack((r) => [...r, clip]);
      setClip(previous);
      commitSave(previous);
      return prevUndo.slice(0, -1);
    });
  }, [clip, commitSave]);

  const handleRedo = useCallback(() => {
    setRedoStack((prevRedo) => {
      if (prevRedo.length === 0) return prevRedo;
      const next = prevRedo[prevRedo.length - 1];
      setUndoStack((u) => [...u, clip]);
      setClip(next);
      commitSave(next);
      return prevRedo.slice(0, -1);
    });
  }, [clip, commitSave]);

  const handleManualSave = async () => {
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    await commitSave(clip);
    onNotify?.('success', 'Clip changes saved', clip.title);
  };

  // Resolve playback URL cleanly
  const hasDual = Boolean(clip.has_facecam || clip.reaction_video_url || clip.combined_video_url);
  const getVariantMediaUrl = () => {
    if (hasDual) {
      if (activeVariant === 'reaction' && clip.reaction_video_url) return clip.reaction_video_url;
      if (activeVariant === 'combined' && clip.combined_video_url) return clip.combined_video_url;
      return clip.viral_video_url || clip.video_url || project.source_video_url;
    }
    return clip.video_url || clip.viral_video_url || project.source_video_url;
  };
  const mediaUrl = getVariantMediaUrl();
  const isPlayingSourceVideo = Boolean(
    mediaUrl && project.source_video_url && mediaUrl === project.source_video_url
  );

  const seekRelative = useCallback(
    (offsetSec: number) => {
      const clamped = Math.max(0, Math.min(clipDuration, offsetSec));
      setRelTime(clamped);
      if (videoRef.current) {
        videoRef.current.currentTime = isPlayingSourceVideo
          ? clip.start_time + clamped
          : clamped;
      }
    },
    [clip.start_time, clipDuration, isPlayingSourceVideo]
  );

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      if (isPlayingSourceVideo && (v.currentTime < clip.start_time || v.currentTime >= clip.end_time)) {
        v.currentTime = clip.start_time;
      }
      v.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setIsPlaying(false);
    }
  }, [clip.start_time, clip.end_time, isPlayingSourceVideo]);

  // Keyboard shortcuts inside studio
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      const isEditingInput = tag === 'input' || tag === 'textarea' || tag === 'select';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (!isEditingInput) {
          e.preventDefault();
          if (e.shiftKey) handleRedo();
          else handleUndo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        if (!isEditingInput) {
          e.preventDefault();
          handleRedo();
        }
        return;
      }
      if (isEditingInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key.toLowerCase() === 'm') {
        setIsMuted((m) => !m);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekRelative(relTime - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekRelative(relTime + 1);
      } else if (e.key.toLowerCase() === 'i') {
        updateClip({
          start_time: Number(Math.min(clip.end_time - 1, absoluteTime).toFixed(1)),
        });
      } else if (e.key.toLowerCase() === 'o') {
        updateClip({
          end_time: Number(Math.max(clip.start_time + 1, absoluteTime).toFixed(1)),
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [absoluteTime, clip.end_time, clip.start_time, handleRedo, handleUndo, relTime, seekRelative, togglePlay, updateClip]);

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    if (isPlayingSourceVideo) {
      const r = v.currentTime - clip.start_time;
      if (v.currentTime >= clip.end_time) {
        v.currentTime = clip.start_time;
        setRelTime(0);
      } else {
        setRelTime(Math.max(0, r));
      }
    } else {
      setRelTime(v.currentTime);
    }
  };

  const formatSeconds = (sec: number) => {
    const safe = Math.max(0, sec);
    const mins = Math.floor(safe / 60);
    const secs = Math.floor(safe % 60);
    const tenths = Math.floor((safe % 1) * 10);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${tenths}`;
  };

  const handleTimelineScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!timelineRef.current) return;
    const rect = timelineRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekRelative(ratio * clipDuration);
  };

  const handleExport = async () => {
    if (isLiveStreamProject) {
      const directUrl = getVariantMediaUrl();
      if (directUrl) {
        const a = document.createElement('a');
        a.href = directUrl;
        a.download = `${clip.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.mp4`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        onNotify?.('success', 'Download started', 'Live clip MP4 downloaded.');
      }
      return;
    }

    setIsRendering(true);
    setRenderError(null);
    try {
      const updated = await api.renderClip(clip.id, {
        title: clip.title,
        start_time: clip.start_time,
        end_time: clip.end_time,
        aspect_ratio: clip.aspect_ratio,
        resolution: clip.resolution || '1080p',
        crop_x: clip.crop_x,
        crop_y: clip.crop_y,
        zoom: clip.zoom,
        face_tracking: clip.face_tracking,
        speech_volume: clip.speech_volume,
        subtitles_enabled: clip.subtitles_enabled ?? true,
        caption_style: clip.caption_style,
        caption_position: clip.caption_position,
        caption_color: clip.caption_color,
        caption_highlight_color: clip.caption_highlight_color,
        caption_font_size: clip.caption_font_size,
        transcript_text: clip.transcript_text,
        segments: clip.segments,
      });

      if (updated) {
        const withRes = { ...updated, resolution: clip.resolution || '1080p' };
        setClip(withRes);
        await onSave(withRes);
        onNotify?.('success', 'Clip exported cleanly', `${withRes.title} (${withRes.resolution})`);

        const dlUrl = withRes.video_url || withRes.viral_video_url;
        if (dlUrl) {
          const a = document.createElement('a');
          a.href = dlUrl;
          a.download = `${withRes.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.mp4`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        }
      }
    } catch (e: any) {
      const msg = e?.message || 'Clip rendering failed with FFmpeg.';
      setRenderError(msg);
      onNotify?.('error', 'Export failed', msg);
    } finally {
      setIsRendering(false);
    }
  };

  const handleLayoutSwitch = async (layout: 'top_bottom' | 'side_by_side' | 'pip') => {
    setSwitchingLayout(true);
    setRenderError(null);
    try {
      const updated = await api.switchClipLayout(clip.id, layout);
      if (updated) {
        const merged = { ...clip, ...updated };
        setClip(merged);
        setActiveVariant('combined');
        await onSave(merged);
        onNotify?.('success', 'Reaction layout updated', `Switched to ${layout.replace('_', ' ')}`);
      }
    } catch (e: any) {
      const msg = e?.message || 'Could not update combined layout.';
      setRenderError(msg);
      onNotify?.('error', 'Layout update failed', msg);
    } finally {
      setSwitchingLayout(false);
    }
  };

  const handleDownloadVariant = (variant: 'viral' | 'reaction' | 'combined') => {
    let url = clip.video_url;
    if (variant === 'viral') url = clip.viral_video_url || clip.video_url;
    else if (variant === 'reaction') url = clip.reaction_video_url;
    else if (variant === 'combined') url = clip.combined_video_url || clip.video_url;

    if (url) {
      const a = document.createElement('a');
      a.href = url;
      a.download = `${clip.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${variant}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else {
      window.open(api.getClipDownloadUrl(clip.id, variant), '_blank');
    }
  };

  const copyMetadataToClipboard = () => {
    const hashtags = (clip.metadata?.hashtags || []).map((h) => `#${h.replace(/^#/, '')}`).join(' ');
    const text = `${clip.metadata?.title || clip.title}\n\n${clip.metadata?.description || ''}\n\n${hashtags}`;
    navigator.clipboard.writeText(text);
    setCopiedMetadata(true);
    setTimeout(() => setCopiedMetadata(false), 2000);
  };

  const renderPreviewCaptions = () => {
    if (clip.subtitles_enabled === false) return null;

    const segments = clip.segments || [];
    let activeSeg = segments.find((s) => absoluteTime >= s.start && absoluteTime <= s.end);
    if (!activeSeg && segments.length > 0) {
      activeSeg =
        segments.find(
          (s) =>
            Math.abs(absoluteTime - s.start) <= 0.7 || Math.abs(absoluteTime - s.end) <= 0.7
        ) || segments[0];
    }

    const displayText = activeSeg ? activeSeg.text : clip.transcript_text || '';
    if (!displayText.trim()) return null;

    const primaryColor = clip.caption_color || '#FFFFFF';
    const highlightColor = clip.caption_highlight_color || '#FACC15';
    const fontSizePx = Math.max(11, Math.min(24, Math.round((clip.caption_font_size || 54) * 0.27)));

    const positionClass =
      clip.caption_position === 'top'
        ? 'top-6'
        : clip.caption_position === 'middle'
        ? 'top-1/2 -translate-y-1/2'
        : 'bottom-7';

    if (clip.caption_style === 'animated') {
      const words =
        activeSeg?.words && activeSeg.words.length > 0
          ? activeSeg.words
          : displayText.split(/\s+/).map((w, idx, arr) => {
              const sStart = activeSeg?.start ?? clip.start_time;
              const sEnd = activeSeg?.end ?? clip.end_time;
              const span = Math.max(0.5, sEnd - sStart);
              return {
                word: w,
                start: sStart + (idx / Math.max(1, arr.length)) * span,
                end: sStart + ((idx + 1) / Math.max(1, arr.length)) * span,
              };
            });

      return (
        <div className={`absolute w-full px-3 text-center pointer-events-none z-20 ${positionClass}`}>
          <div
            className="inline-flex flex-wrap justify-center items-center bg-black/70 px-2.5 py-1 rounded-lg uppercase font-bold tracking-wide max-w-[92%]"
            style={{ fontSize: `${fontSizePx}px`, fontFamily: '"Nirmala UI", sans-serif' }}
          >
            {words.map((w, idx) => {
              const isActive = absoluteTime >= w.start && absoluteTime <= w.end;
              return (
                <span
                  key={idx}
                  className="mx-0.5 inline-block transition-transform duration-75"
                  style={{
                    color: isActive ? highlightColor : primaryColor,
                    transform: isActive ? 'scale(1.08)' : 'scale(1)',
                    textDecoration: isActive ? 'underline' : 'none',
                    textDecorationColor: highlightColor,
                  }}
                >
                  {w.word}
                </span>
              );
            })}
          </div>
        </div>
      );
    }

    if (clip.caption_style === 'premium') {
      const words = displayText.trim().split(/\s+/);
      const firstWord = words[0] || '';
      const rest = words.slice(1).join(' ');
      return (
        <div className={`absolute w-full px-3 text-center pointer-events-none z-20 ${positionClass}`}>
          <div
            className="inline-block px-3 py-1 rounded-md uppercase font-bold tracking-wider max-w-[92%]"
            style={{
              backgroundColor: 'rgba(17, 18, 26, 0.9)',
              border: `2px solid ${highlightColor}`,
              color: primaryColor,
              fontSize: `${fontSizePx}px`,
              fontFamily: '"Nirmala UI", sans-serif',
            }}
          >
            <span style={{ color: highlightColor }}>{firstWord} </span>
            <span>{rest}</span>
          </div>
        </div>
      );
    }

    return (
      <div className={`absolute w-full px-3 text-center pointer-events-none z-20 ${positionClass}`}>
        <div
          className="inline-block px-2.5 py-1 rounded font-semibold max-w-[92%]"
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.72)',
            color: primaryColor,
            fontSize: `${Math.max(11, fontSizePx - 1)}px`,
            fontFamily: '"Nirmala UI", sans-serif',
          }}
        >
          {displayText}
        </div>
      </div>
    );
  };

  const clipsList = project.clips && project.clips.length > 0 ? project.clips : [clip];

  const previewScaleStyle =
    previewScale === '75'
      ? { transform: 'scale(0.85)' }
      : previewScale === '100'
      ? { transform: 'scale(1.08)' }
      : undefined;

  return (
    <div className="min-h-screen lg:h-screen bg-[#11121A] text-white flex flex-col overflow-x-hidden lg:overflow-hidden">
      {/* Studio Top Bar */}
      <header className="h-14 shrink-0 bg-[#191A24] border-b border-white/[0.08] px-3 sm:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] text-xs font-medium text-[#A78BFA] hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
            title="Back to projects"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Back</span>
          </button>

          <div className="h-5 w-px bg-white/[0.08] hidden sm:block" />

          <div className="hidden sm:block shrink-0">
            <ShortifyLogo size="sm" variant="dark" showWordmark={false} />
          </div>

          <div className="min-w-0 flex flex-col">
            <input
              type="text"
              value={clip.title}
              onChange={(e) => updateClip({ title: e.target.value })}
              className="font-heading text-xs sm:text-sm font-semibold text-white bg-transparent border border-transparent hover:border-white/10 focus:border-[#8057F5] focus:bg-[#11121A] rounded-md px-1.5 py-0.5 focus:outline-none truncate max-w-[200px] sm:max-w-xs"
            />
            <span className="text-[10px] text-[#777787] px-1.5 truncate">
              {project.name} • {clip.aspect_ratio} • {Math.round(clipDuration)}s
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Save status */}
          <div className="hidden xl:flex items-center gap-1.5 text-[11px] text-[#777787] mr-1">
            {saveStatus === 'saved' && (
              <>
                <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                <span>Saved</span>
              </>
            )}
            {saveStatus === 'saving' && (
              <>
                <Loader2 className="w-3 h-3 animate-spin text-[#8057F5]" />
                <span>Saving...</span>
              </>
            )}
            {saveStatus === 'unsaved' && <span>Unsaved</span>}
          </div>

          {/* Undo / Redo */}
          <div className="hidden sm:flex items-center gap-1 bg-[#11121A] p-0.5 rounded-[9px] border border-white/[0.08]">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title="Undo (Ctrl+Z)"
              className="p-1.5 rounded-[7px] text-[#777787] hover:text-white disabled:opacity-30 transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Redo (Ctrl+Y)"
              className="p-1.5 rounded-[7px] text-[#777787] hover:text-white disabled:opacity-30 transition-colors"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleManualSave}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#222433] hover:bg-[#2C2E42] border border-white/[0.08] text-xs font-medium text-white transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t.saveBtn}</span>
          </button>

          <button
            type="button"
            onClick={handleExport}
            disabled={isRendering}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[9px] bg-[#8057F5] hover:bg-[#6F44EB] disabled:opacity-60 text-white text-xs font-semibold shadow-violet transition-colors"
          >
            {isRendering ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{isRendering ? 'Rendering...' : t.exportBtn}</span>
          </button>
        </div>
      </header>

      {/* Mobile View Switcher (<lg) */}
      <div className="lg:hidden bg-[#191A24] border-b border-white/[0.08] px-3 py-2 flex items-center gap-1.5">
        {(
          [
            { id: 'preview', label: 'Preview & Timeline' },
            { id: 'clips', label: `Clips (${clipsList.length})` },
            { id: 'tools', label: 'Inspector Tools' },
          ] as const
        ).map((pane) => (
          <button
            key={pane.id}
            type="button"
            onClick={() => setMobilePane(pane.id)}
            className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-medium transition-colors ${
              mobilePane === pane.id
                ? 'bg-[#8057F5] text-white'
                : 'bg-[#11121A] text-[#777787]'
            }`}
          >
            {pane.label}
          </button>
        ))}
      </div>

      {/* Main 3-Column Studio */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* LEFT PANEL: Generated Clips Rail */}
        <aside
          className={`${
            mobilePane === 'clips' ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-64 shrink-0 bg-[#191A24] border-r border-white/[0.08] flex-col min-h-0`}
        >
          <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#777787]">
              Generated Clips ({clipsList.length})
            </span>
          </div>

          <div className="flex-1 overflow-y-auto studio-scroll p-2.5 space-y-2">
            {clipsList.map((item, idx) => {
              const isSelected = item.id === clip.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id !== clip.id && onSelectClip) {
                      onSelectClip(item);
                      setMobilePane('preview');
                    }
                  }}
                  className={`w-full p-2.5 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                    isSelected
                      ? 'bg-[#8057F5]/15 border-[#8057F5]'
                      : 'bg-[#11121A] border-white/[0.06] hover:border-white/20'
                  }`}
                >
                  <div className="w-11 h-14 rounded-lg bg-black overflow-hidden shrink-0 border border-white/10 flex items-center justify-center relative">
                    {item.thumbnail_url ? (
                      <img
                        src={item.thumbnail_url}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Film className="w-4 h-4 text-[#777787]" />
                    )}
                    <span className="absolute bottom-0.5 right-0.5 bg-black/80 text-[9px] px-1 rounded text-white tabular-nums">
                      {Math.round(item.end_time - item.start_time)}s
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-medium text-[#A78BFA]">
                        Clip {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[10px] font-semibold text-[#22C55E] tabular-nums">
                        {item.viral_score}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-white line-clamp-2 leading-snug">
                      {item.title}
                    </p>
                    <div className="flex items-center gap-1.5 text-[10px] text-[#777787]">
                      <span className="truncate">{project.settings?.category || 'Highlight'}</span>
                      {item.has_facecam && (
                        <span className="px-1 py-0.5 rounded bg-[#8057F5]/20 text-[#A78BFA] text-[9px] shrink-0">
                          Facecam
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* CENTER WORKSPACE: Preview Canvas + Bottom Timeline */}
        <section
          className={`${
            mobilePane === 'preview' ? 'flex' : 'hidden'
          } lg:flex flex-1 flex-col min-w-0 min-h-0 bg-[#11121A]`}
        >
          {/* Preview Sub-toolbar */}
          <div className="px-4 py-2 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2 bg-[#11121A]">
            {hasDual ? (
              <div className="inline-flex items-center gap-1 bg-[#191A24] p-0.5 rounded-[9px] border border-white/[0.08] text-[11px]">
                {(
                  [
                    { id: 'viral', label: 'Viral', icon: Flame },
                    { id: 'reaction', label: 'Reaction', icon: User },
                    { id: 'combined', label: 'Combined', icon: Layers },
                  ] as const
                ).map((v) => {
                  const Icon = v.icon;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setActiveVariant(v.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] font-medium transition-colors ${
                        activeVariant === v.id
                          ? 'bg-[#8057F5] text-white'
                          : 'text-[#777787] hover:text-white'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{v.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="text-[11px] font-medium text-[#777787]">
                Canvas Preview ({clip.aspect_ratio})
              </span>
            )}

            {/* Preview Scale Controls */}
            <div className="flex items-center gap-1 bg-[#191A24] p-0.5 rounded-[9px] border border-white/[0.08] text-[11px]">
              {(
                [
                  { id: 'fit', label: 'Fit' },
                  { id: '75', label: '85%' },
                  { id: '100', label: '108%' },
                ] as const
              ).map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setPreviewScale(sc.id)}
                  className={`px-2 py-1 rounded-[7px] font-medium transition-colors ${
                    previewScale === sc.id
                      ? 'bg-white/15 text-white'
                      : 'text-[#777787] hover:text-white'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          {/* Centered Video Stage */}
          <div className="flex-1 flex items-center justify-center p-4 overflow-hidden min-h-[300px]">
            <div
              style={previewScaleStyle}
              className={`relative bg-black overflow-hidden flex items-center justify-center rounded-xl border border-white/[0.12] shadow-2xl transition-transform duration-200 ${
                clip.aspect_ratio === '9:16'
                  ? 'aspect-[9/16] h-full max-h-[430px]'
                  : clip.aspect_ratio === '1:1'
                  ? 'aspect-square h-full max-h-[400px]'
                  : 'aspect-video w-full max-w-[600px]'
              }`}
            >
              {mediaUrl ? (
                <video
                  key={mediaUrl}
                  ref={videoRef}
                  src={mediaUrl}
                  onTimeUpdate={handleTimeUpdate}
                  onEnded={() => setIsPlaying(false)}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  playsInline
                  muted={isMuted}
                  className="w-full h-full object-cover"
                  style={{
                    transform: `scale(${clip.zoom || 1}) translate(${clip.crop_x || 0}%, ${
                      clip.crop_y || 0
                    }%)`,
                  }}
                />
              ) : (
                <div className="flex flex-col items-center justify-center p-6 text-center text-[#777787]">
                  <Video className="w-9 h-9 mb-2 opacity-40" />
                  <span className="text-xs">Video stream not yet rendered</span>
                </div>
              )}

              {renderPreviewCaptions()}

              {clip.face_tracking && (
                <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/70 border border-white/15 text-[10px] font-medium text-[#22C55E] inline-flex items-center gap-1 pointer-events-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                  <span>Face Track</span>
                </div>
              )}
            </div>
          </div>

          {/* Transport Bar */}
          <div className="px-4 py-2.5 bg-[#191A24] border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={togglePlay}
                title="Play / Pause (Space)"
                className="w-8 h-8 rounded-[9px] bg-[#8057F5] hover:bg-[#6F44EB] text-white flex items-center justify-center transition-colors"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => seekRelative(0)}
                title="Restart"
                className="p-2 rounded-[9px] text-[#777787] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => seekRelative(relTime - 1)}
                title="Back 1s (Left Arrow)"
                className="p-2 rounded-[9px] text-[#777787] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => seekRelative(relTime + 1)}
                title="Forward 1s (Right Arrow)"
                className="p-2 rounded-[9px] text-[#777787] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsMuted(!isMuted)}
                title="Mute (M)"
                className="p-2 rounded-[9px] text-[#777787] hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            </div>

            <div className="font-mono text-xs bg-[#11121A] border border-white/[0.08] px-3 py-1 rounded-[8px] tabular-nums">
              <span className="text-white font-semibold">{formatSeconds(relTime)}</span>
              <span className="text-[#777787]"> / {formatSeconds(clipDuration)}</span>
            </div>

            <div className="flex items-center gap-1 bg-[#11121A] p-0.5 rounded-[8px] border border-white/[0.08]">
              {(['9:16', '1:1', '16:9'] as AspectRatio[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => updateClip({ aspect_ratio: r })}
                  className={`px-2 py-1 rounded-[6px] text-[11px] font-medium transition-colors ${
                    clip.aspect_ratio === r
                      ? 'bg-[#8057F5] text-white'
                      : 'text-[#777787] hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* BOTTOM: Interactive Timeline & Trimming */}
          <div className="px-4 py-3 bg-[#191A24] border-t border-white/[0.08] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2 text-white font-medium">
                <Scissors className="w-3.5 h-3.5 text-[#A78BFA]" />
                <span>Timeline & Trim</span>
                <span className="text-[#777787] font-mono tabular-nums">
                  ({formatSeconds(clip.start_time)} – {formatSeconds(clip.end_time)})
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[#777787] tabular-nums">
                  Duration: <strong className="text-white">{clipDuration.toFixed(1)}s</strong>
                </span>
                <div className="inline-flex items-center gap-0.5 bg-[#11121A] border border-white/[0.08] p-0.5 rounded-md">
                  {([1, 2] as const).map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => setTimelineZoom(z)}
                      className={`px-1.5 py-0.5 rounded text-[10px] ${
                        timelineZoom === z ? 'bg-[#8057F5] text-white' : 'text-[#777787]'
                      }`}
                    >
                      {z}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Scrubber Track */}
            <div className="overflow-x-auto studio-scroll">
              <div
                ref={timelineRef}
                onClick={handleTimelineScrub}
                style={{ width: timelineZoom === 2 ? '160%' : '100%' }}
                className="relative h-9 bg-[#11121A] border border-white/[0.08] rounded-lg cursor-pointer select-none overflow-hidden"
              >
                <div
                  className="absolute inset-y-0 left-0 bg-[#8057F5]/20 border-r border-[#8057F5]/50 pointer-events-none"
                  style={{
                    width: `${Math.min(100, (relTime / Math.max(0.1, clipDuration)) * 100)}%`,
                  }}
                />
                {/* Word cue markers from segments */}
                {(clip.segments || []).slice(0, 18).map((seg) => {
                  const pct = ((seg.start - clip.start_time) / Math.max(0.1, clipDuration)) * 100;
                  if (pct < 0 || pct > 100) return null;
                  return (
                    <span
                      key={seg.id}
                      className="absolute bottom-1 w-1 h-2 bg-[#A78BFA]/40 rounded-full pointer-events-none"
                      style={{ left: `${pct}%` }}
                    />
                  );
                })}
                {/* Playhead */}
                <div
                  className="absolute inset-y-0 w-0.5 bg-white pointer-events-none"
                  style={{
                    left: `${Math.min(100, (relTime / Math.max(0.1, clipDuration)) * 100)}%`,
                  }}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-[#8057F5] border border-white block -translate-x-1 -translate-y-0.5" />
                </div>
              </div>
            </div>

            {/* Boundary Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#777787] shrink-0">Start:</span>
                <button
                  type="button"
                  onClick={() => updateClip({ start_time: Math.max(0, Number((clip.start_time - 0.5).toFixed(1))) })}
                  className="px-2 py-1 bg-[#11121A] border border-white/[0.08] rounded text-[11px] hover:border-white/20"
                >
                  -0.5s
                </button>
                <input
                  type="number"
                  step="0.5"
                  value={clip.start_time}
                  onChange={(e) =>
                    updateClip({
                      start_time: Math.max(
                        0,
                        Math.min(clip.end_time - 1, parseFloat(e.target.value) || 0)
                      ),
                    })
                  }
                  className="w-20 px-2 py-1 bg-[#11121A] border border-white/[0.08] rounded font-mono text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateClip({
                      start_time: Number(Math.min(clip.end_time - 1, absoluteTime).toFixed(1)),
                    })
                  }
                  className="px-2 py-1 bg-[#222433] hover:bg-[#8057F5] text-[10px] font-medium rounded transition-colors shrink-0"
                  title="Set Start to Playhead (I)"
                >
                  Set Start
                </button>
              </div>

              <div className="flex items-center gap-2 sm:justify-end">
                <span className="text-[11px] text-[#777787] shrink-0">End:</span>
                <button
                  type="button"
                  onClick={() =>
                    updateClip({
                      end_time: Math.max(clip.start_time + 1, Number((clip.end_time - 0.5).toFixed(1))),
                    })
                  }
                  className="px-2 py-1 bg-[#11121A] border border-white/[0.08] rounded text-[11px] hover:border-white/20"
                >
                  -0.5s
                </button>
                <input
                  type="number"
                  step="0.5"
                  value={clip.end_time}
                  onChange={(e) =>
                    updateClip({
                      end_time: Math.max(clip.start_time + 1, parseFloat(e.target.value) || 0),
                    })
                  }
                  className="w-20 px-2 py-1 bg-[#11121A] border border-white/[0.08] rounded font-mono text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateClip({
                      end_time: Math.max(clip.start_time + 1, Number((clip.end_time + 0.5).toFixed(1))),
                    })
                  }
                  className="px-2 py-1 bg-[#11121A] border border-white/[0.08] rounded text-[11px] hover:border-white/20"
                >
                  +0.5s
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateClip({
                      end_time: Number(Math.max(clip.start_time + 1, absoluteTime).toFixed(1)),
                    })
                  }
                  className="px-2 py-1 bg-[#222433] hover:bg-[#8057F5] text-[10px] font-medium rounded transition-colors shrink-0"
                  title="Set End to Playhead (O)"
                >
                  Set End
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT PANEL: Editing Tool Inspector */}
        <aside
          className={`${
            mobilePane === 'tools' ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-[370px] shrink-0 bg-[#191A24] border-l border-white/[0.08] flex-col min-h-0`}
        >
          {/* Inspector Section Tabs */}
          <div className="p-2.5 border-b border-white/[0.08] grid grid-cols-5 gap-1">
            {(
              [
                { id: 'subtitles', label: 'Subtitles', icon: Type },
                { id: 'layout', label: 'Layout', icon: Crop },
                { id: 'facecam', label: 'Facecam', icon: User },
                { id: 'audio', label: 'Audio', icon: Music },
                { id: 'export', label: 'Export', icon: Download },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-col items-center justify-center gap-1 py-2 rounded-[9px] text-[10px] font-medium transition-colors ${
                    active
                      ? 'bg-[#8057F5] text-white'
                      : 'text-[#777787] hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Tool Content */}
          <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-5 text-xs">
            {/* A. Subtitles */}
            {activeTab === 'subtitles' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between p-3 rounded-xl bg-[#11121A] border border-white/[0.08]">
                  <div>
                    <div className="font-semibold text-white">Enable Subtitles</div>
                    <p className="text-[11px] text-[#777787] mt-0.5">
                      Preview and burn captions into MP4
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clip.subtitles_enabled ?? true}
                      onChange={(e) => updateClip({ subtitles_enabled: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-[#2B2D3D] rounded-full peer peer-checked:bg-[#8057F5] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-full" />
                  </label>
                </div>

                <div>
                  <label className="block font-medium text-[#A78BFA] mb-2">Caption Style</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'basic' as CaptionStyle, label: 'Clean' },
                      { id: 'animated' as CaptionStyle, label: 'Karaoke' },
                      { id: 'premium' as CaptionStyle, label: 'Boxed' },
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => updateClip({ caption_style: s.id })}
                        className={`py-2 px-2 rounded-[9px] border font-medium transition-colors ${
                          clip.caption_style === s.id
                            ? 'border-[#8057F5] bg-[#8057F5]/20 text-white'
                            : 'border-white/[0.08] bg-[#11121A] text-[#777787] hover:text-white'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between mb-1.5">
                    <label className="font-medium text-white">Font Size</label>
                    <span className="font-mono text-[#A78BFA]">{clip.caption_font_size || 54}px</span>
                  </div>
                  <input
                    type="range"
                    min="32"
                    max="76"
                    step="2"
                    value={clip.caption_font_size || 54}
                    onChange={(e) => updateClip({ caption_font_size: parseInt(e.target.value, 10) })}
                    className="w-full studio-range"
                  />
                  <div className="grid grid-cols-3 gap-2 mt-2">
                    {[
                      { label: 'Small', size: 42 },
                      { label: 'Medium', size: 54 },
                      { label: 'Large', size: 68 },
                    ].map((fs) => (
                      <button
                        key={fs.size}
                        type="button"
                        onClick={() => updateClip({ caption_font_size: fs.size })}
                        className={`py-1.5 rounded-[8px] border text-[11px] font-medium ${
                          (clip.caption_font_size || 54) === fs.size
                            ? 'border-[#8057F5] bg-[#8057F5]/20 text-white'
                            : 'border-white/[0.08] bg-[#11121A] text-[#777787]'
                        }`}
                      >
                        {fs.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-white mb-2">Vertical Position</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['top', 'middle', 'bottom'] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => updateClip({ caption_position: pos })}
                        className={`py-1.5 rounded-[8px] border capitalize font-medium ${
                          (clip.caption_position || 'bottom') === pos
                            ? 'border-[#8057F5] bg-[#8057F5]/20 text-white'
                            : 'border-white/[0.08] bg-[#11121A] text-[#777787]'
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-white mb-1.5">Text Color</label>
                    <div className="flex items-center gap-2 bg-[#11121A] p-1.5 rounded-lg border border-white/[0.08]">
                      <input
                        type="color"
                        value={clip.caption_color || '#FFFFFF'}
                        onChange={(e) => updateClip({ caption_color: e.target.value })}
                        className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer"
                      />
                      <input
                        type="text"
                        value={clip.caption_color || '#FFFFFF'}
                        onChange={(e) => updateClip({ caption_color: e.target.value })}
                        className="w-full bg-transparent font-mono text-[11px] uppercase text-white focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-white mb-1.5">Accent Highlight</label>
                    <div className="flex items-center gap-2 bg-[#11121A] p-1.5 rounded-lg border border-white/[0.08]">
                      <input
                        type="color"
                        value={clip.caption_highlight_color || '#FACC15'}
                        onChange={(e) => updateClip({ caption_highlight_color: e.target.value })}
                        className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer"
                      />
                      <input
                        type="text"
                        value={clip.caption_highlight_color || '#FACC15'}
                        onChange={(e) => updateClip({ caption_highlight_color: e.target.value })}
                        className="w-full bg-transparent font-mono text-[11px] uppercase text-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-medium text-white">Transcript Text</label>
                    <span className="text-[10px] text-[#777787] font-mono">
                      {clip.segments?.length || 0} segments
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    value={clip.transcript_text || ''}
                    onChange={(e) => updateClip({ transcript_text: e.target.value })}
                    placeholder="Edit caption transcript..."
                    className="w-full p-2.5 rounded-xl bg-[#11121A] border border-white/[0.08] text-xs text-white placeholder:text-[#777787] focus:outline-none focus:border-[#8057F5]"
                  />
                  <p className="text-[10px] text-[#777787] mt-1">
                    Engine font: Nirmala UI Unicode • Centered by selected vertical zone
                  </p>
                </div>
              </div>
            )}

            {/* B. Video Layout */}
            {activeTab === 'layout' && (
              <div className="space-y-4">
                <div>
                  <label className="block font-medium text-white mb-2">Output Aspect Ratio</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['9:16', '1:1', '16:9'] as AspectRatio[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => updateClip({ aspect_ratio: r })}
                        className={`py-2.5 rounded-[9px] border font-semibold transition-colors ${
                          clip.aspect_ratio === r
                            ? 'border-[#8057F5] bg-[#8057F5]/20 text-white'
                            : 'border-white/[0.08] bg-[#11121A] text-[#777787] hover:text-white'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#11121A] border border-white/[0.08] space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">Manual Crop & Framing</span>
                    <button
                      type="button"
                      onClick={() => updateClip({ crop_x: 0, crop_y: 0, zoom: 1.0 })}
                      className="text-[11px] text-[#A78BFA] hover:underline"
                    >
                      Reset
                    </button>
                  </div>

                  <div>
                    <div className="flex justify-between text-[#777787] mb-1">
                      <span>Horizontal Offset (X)</span>
                      <span className="font-mono text-white">{clip.crop_x || 0}%</span>
                    </div>
                    <input
                      type="range"
                      min="-50"
                      max="50"
                      value={clip.crop_x || 0}
                      onChange={(e) => updateClip({ crop_x: parseInt(e.target.value, 10) })}
                      className="w-full studio-range"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[#777787] mb-1">
                      <span>Vertical Offset (Y)</span>
                      <span className="font-mono text-white">{clip.crop_y || 0}%</span>
                    </div>
                    <input
                      type="range"
                      min="-50"
                      max="50"
                      value={clip.crop_y || 0}
                      onChange={(e) => updateClip({ crop_y: parseInt(e.target.value, 10) })}
                      className="w-full studio-range"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[#777787] mb-1">
                      <span>Zoom Scale</span>
                      <span className="font-mono text-white">{(clip.zoom || 1).toFixed(1)}x</span>
                    </div>
                    <input
                      type="range"
                      min="1.0"
                      max="2.5"
                      step="0.1"
                      value={clip.zoom || 1}
                      onChange={(e) => updateClip({ zoom: parseFloat(e.target.value) })}
                      className="w-full studio-range"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* C. Facecam & Reaction Layout */}
            {activeTab === 'facecam' && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-[#11121A] border border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">AI Speaker Face Tracking</span>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={clip.face_tracking}
                        onChange={(e) => updateClip({ face_tracking: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-[#2B2D3D] rounded-full peer peer-checked:bg-[#8057F5] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-full" />
                    </label>
                  </div>
                  <p className="text-[11px] text-[#777787] leading-relaxed">
                    Keeps the detected active speaker centered smoothly across vertical 9:16 crop keyframes.
                  </p>
                </div>

                {hasDual ? (
                  <>
                    <div className="p-3.5 rounded-xl bg-[#11121A] border border-white/[0.08] space-y-2">
                      <div className="font-semibold text-[#A78BFA]">Detected Facecam Overlay</div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="bg-[#191A24] p-2 rounded-lg border border-white/[0.06]">
                          <span className="text-[#777787] block">Corner Dock</span>
                          <span className="text-white font-medium capitalize">
                            {(clip.facecam_data?.corner || 'detected').replace('_', ' ')}
                          </span>
                        </div>
                        <div className="bg-[#191A24] p-2 rounded-lg border border-white/[0.06]">
                          <span className="text-[#777787] block">Visibility</span>
                          <span className="text-[#22C55E] font-medium tabular-nums">
                            {clip.facecam_data?.visibility_ratio !== undefined
                              ? `${Math.round(clip.facecam_data.visibility_ratio * 100)}%`
                              : 'Active'}
                          </span>
                        </div>
                      </div>
                      <p className="text-[10px] text-[#777787]">
                        Reaction clip automatically falls back to a blurred background when facecam temporarily hides.
                      </p>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="font-medium text-white">Combined Reaction Layout</label>
                        {switchingLayout && (
                          <Loader2 className="w-3.5 h-3.5 text-[#8057F5] animate-spin" />
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'top_bottom', title: 'Top & Bot', desc: 'Stacked 9:16' },
                            { id: 'side_by_side', title: 'Side Split', desc: 'Left / Right' },
                            { id: 'pip', title: 'Corner PiP', desc: 'Overlay box' },
                          ] as const
                        ).map((lay) => {
                          const active = (clip.reaction_layout || 'top_bottom') === lay.id;
                          return (
                            <button
                              key={lay.id}
                              type="button"
                              disabled={switchingLayout}
                              onClick={() => handleLayoutSwitch(lay.id)}
                              className={`p-2.5 rounded-xl border text-center transition-colors ${
                                active
                                  ? 'border-[#8057F5] bg-[#8057F5]/20 text-white'
                                  : 'border-white/[0.08] bg-[#11121A] text-[#777787] hover:text-white'
                              }`}
                            >
                              {/* Miniature layout icon */}
                              <div className="w-7 h-10 mx-auto mb-1.5 rounded border border-white/20 p-0.5 flex flex-col gap-0.5 bg-black/40">
                                {lay.id === 'top_bottom' && (
                                  <>
                                    <div className="flex-1 bg-white/30 rounded-[2px]" />
                                    <div className="flex-1 bg-[#8057F5] rounded-[2px]" />
                                  </>
                                )}
                                {lay.id === 'side_by_side' && (
                                  <div className="flex-1 flex gap-0.5">
                                    <div className="flex-1 bg-white/30 rounded-[2px]" />
                                    <div className="flex-1 bg-[#8057F5] rounded-[2px]" />
                                  </div>
                                )}
                                {lay.id === 'pip' && (
                                  <div className="flex-1 bg-white/25 rounded-[2px] relative">
                                    <div className="w-3 h-2.5 bg-[#8057F5] rounded-[1px] absolute bottom-0.5 right-0.5" />
                                  </div>
                                )}
                              </div>
                              <div className="text-[11px] font-semibold">{lay.title}</div>
                              <div className="text-[9px] text-[#777787]">{lay.desc}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="p-3.5 rounded-xl bg-[#11121A] border border-white/[0.08] text-[11px] text-[#777787] leading-relaxed">
                    No corner webcam overlay was detected in this source video. Dual Reaction layouts activate automatically for streamer footage containing a corner facecam.
                  </div>
                )}
              </div>
            )}

            {/* D. Audio & Metadata */}
            {activeTab === 'audio' && (
              <div className="space-y-4">
                {/* Volume & Music */}
                <div className="p-3.5 rounded-xl bg-[#11121A] border border-white/[0.08] space-y-3">
                  <div className="font-semibold text-white">Audio Mix</div>
                  <div>
                    <div className="flex justify-between text-[#777787] mb-1">
                      <span>Speech Gain (Rendered in MP4)</span>
                      <span className="font-mono text-white">{clip.speech_volume ?? 100}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="150"
                      value={clip.speech_volume ?? 100}
                      onChange={(e) => updateClip({ speech_volume: parseInt(e.target.value, 10) })}
                      className="w-full studio-range"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[#777787] mb-1">
                      <span>Music Preference Level</span>
                      <span className="font-mono text-white">{clip.music_volume ?? 25}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={clip.music_volume ?? 25}
                      onChange={(e) => updateClip({ music_volume: parseInt(e.target.value, 10) })}
                      className="w-full studio-range"
                    />
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <span className="text-[11px] text-[#777787] block">
                      Background Track Tag
                    </span>
                    <select
                      value={clip.music_track_id || 'none'}
                      onChange={(e) =>
                        updateClip({
                          music_track_id: e.target.value === 'none' ? undefined : e.target.value,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-[#191A24] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-[#8057F5]"
                    >
                      <option value="none">Original Audio Only</option>
                      {musicTracks.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.name} ({tr.genre})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* SEO Metadata */}
                <div className="p-3.5 rounded-xl bg-[#11121A] border border-white/[0.08] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">Post Title & Tags</span>
                    <button
                      type="button"
                      onClick={copyMetadataToClipboard}
                      className="inline-flex items-center gap-1 text-[11px] text-[#A78BFA] hover:text-white"
                    >
                      {copiedMetadata ? <Check className="w-3 h-3 text-[#22C55E]" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedMetadata ? 'Copied' : 'Copy SEO'}</span>
                    </button>
                  </div>

                  <input
                    type="text"
                    value={clip.metadata?.title || clip.title}
                    onChange={(e) =>
                      updateClip({
                        metadata: {
                          ...(clip.metadata || { title: '', description: '', hashtags: [] }),
                          title: e.target.value,
                        },
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-lg bg-[#191A24] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-[#8057F5]"
                    placeholder="Social post title"
                  />

                  <textarea
                    rows={3}
                    value={clip.metadata?.description || ''}
                    onChange={(e) =>
                      updateClip({
                        metadata: {
                          ...(clip.metadata || { title: '', description: '', hashtags: [] }),
                          description: e.target.value,
                        },
                      })
                    }
                    className="w-full p-2.5 rounded-lg bg-[#191A24] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-[#8057F5]"
                    placeholder="Social caption description..."
                  />

                  {clip.metadata?.hashtags && clip.metadata.hashtags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {clip.metadata.hashtags.map((tag, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded bg-[#191A24] border border-white/[0.06] text-[10px] font-mono text-[#A78BFA]"
                        >
                          #{tag.replace(/^#/, '')}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Real Viral Factors if available */}
                {clip.viral_factors && Object.keys(clip.viral_factors).length > 0 && (
                  <div className="p-3.5 rounded-xl bg-[#11121A] border border-white/[0.08] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#8057F5]" />
                        Score Breakdown
                      </span>
                      <span className="font-bold text-[#22C55E]">{clip.viral_score}/100</span>
                    </div>
                    {[
                      { label: 'Hook Strength', val: clip.viral_factors.hook_strength },
                      { label: 'Pacing', val: clip.viral_factors.pacing_score },
                      { label: 'Emotional Charge', val: clip.viral_factors.emotional_charge },
                      { label: 'Density', val: clip.viral_factors.engagement_density },
                    ].map(
                      (row) =>
                        typeof row.val === 'number' && (
                          <div key={row.label} className="space-y-1">
                            <div className="flex justify-between text-[11px] text-[#777787]">
                              <span>{row.label}</span>
                              <span className="text-white tabular-nums">{row.val}/100</span>
                            </div>
                            <div className="h-1 bg-[#191A24] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#8057F5] rounded-full"
                                style={{ width: `${row.val}%` }}
                              />
                            </div>
                          </div>
                        )
                    )}
                  </div>
                )}
              </div>
            )}

            {/* E. Export */}
            {activeTab === 'export' && (
              <div className="space-y-4">
                {renderError && (
                  <div className="p-3 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/30 text-xs text-[#FCA5A5] flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{renderError}</span>
                  </div>
                )}

                <div>
                  <label className="block font-medium text-white mb-2">Output Resolution</label>
                  <div className="space-y-2">
                    {(
                      [
                        {
                          id: '1080p' as const,
                          title: '1080p Full HD',
                          dims:
                            clip.aspect_ratio === '9:16'
                              ? '1080 × 1920'
                              : clip.aspect_ratio === '1:1'
                              ? '1080 × 1080'
                              : '1920 × 1080',
                          badge: 'Recommended',
                        },
                        {
                          id: '720p' as const,
                          title: '720p HD',
                          dims:
                            clip.aspect_ratio === '9:16'
                              ? '720 × 1280'
                              : clip.aspect_ratio === '1:1'
                              ? '720 × 720'
                              : '1280 × 720',
                          badge: 'Faster Export',
                        },
                      ]
                    ).map((opt) => {
                      const active = (clip.resolution || '1080p') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateClip({ resolution: opt.id })}
                          className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition-colors ${
                            active
                              ? 'border-[#8057F5] bg-[#8057F5]/15 text-white'
                              : 'border-white/[0.08] bg-[#11121A] text-[#777787] hover:text-white'
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-white">{opt.title}</div>
                            <div className="text-[11px] text-[#777787] font-mono">{opt.dims}</div>
                          </div>
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-white/[0.08] text-[#A78BFA]">
                            {opt.badge}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#11121A] border border-white/[0.08] space-y-1.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-[#777787]">Container Format</span>
                    <span className="text-white font-medium">MP4 (H.264 / AAC)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#777787]">Aspect Ratio</span>
                    <span className="text-white font-medium">{clip.aspect_ratio}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#777787]">Watermark</span>
                    <span className="text-[#22C55E] font-medium">None</span>
                  </div>
                </div>

                {isLiveStreamProject ? (
                  <div className="p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[11px] text-[#FCD34D]">
                    This clip was mined directly from a live stream segment. Combined reaction layouts and direct HD downloads are available below.
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleExport}
                    disabled={isRendering}
                    className="w-full py-3 rounded-[10px] bg-[#8057F5] hover:bg-[#6F44EB] disabled:opacity-60 text-white font-semibold flex items-center justify-center gap-2 shadow-violet transition-colors"
                  >
                    {isRendering ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Rendering {clip.resolution || '1080p'} MP4...</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" />
                        <span>Render & Download {clip.resolution || '1080p'} MP4</span>
                      </>
                    )}
                  </button>
                )}

                {hasDual && (
                  <div className="pt-2 border-t border-white/[0.08] space-y-2">
                    <span className="text-[11px] text-[#777787] block">
                      Download Dual-Cam Variants
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => handleDownloadVariant('viral')}
                        className="py-2 rounded-[9px] bg-[#11121A] hover:bg-white/[0.08] border border-white/[0.08] text-white font-medium"
                      >
                        Viral
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadVariant('reaction')}
                        className="py-2 rounded-[9px] bg-[#11121A] hover:bg-white/[0.08] border border-white/[0.08] text-white font-medium"
                      >
                        Reaction
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadVariant('combined')}
                        className="py-2 rounded-[9px] bg-[#11121A] hover:bg-white/[0.08] border border-white/[0.08] text-[#A78BFA] font-medium"
                      >
                        Combined
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-white/[0.08] text-[10px] text-[#777787] flex items-center justify-between">
            <span className="font-mono truncate">{clip.id}</span>
            <span className="inline-flex items-center gap-1 text-[#22C55E]">
              <Sliders className="w-3 h-3" />
              Studio Ready
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
};
