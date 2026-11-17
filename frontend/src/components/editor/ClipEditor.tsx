import React, { useState, useRef, useEffect } from 'react';
import { Clip, Project, CaptionStyle, AspectRatio } from '../../types';
import { Language, translations } from '../../i18n/translations';
import { api } from '../../services/api';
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
  FileText, 
  Download, 
  Sparkles, 
  Check, 
  Copy, 
  Sliders, 
  Maximize2,
  Eye,
  Layers,
  ZoomIn,
  Move
} from 'lucide-react';

interface ClipEditorProps {
  clip: Clip;
  project: Project;
  onSave: (updatedClip: Clip) => void;
  onBack: () => void;
  lang: Language;
}

export const ClipEditor: React.FC<ClipEditorProps> = ({
  clip: initialClip,
  project,
  onSave,
  onBack,
  lang,
}) => {
  const t = translations[lang];
  const [clip, setClip] = useState<Clip>(initialClip);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialClip.start_time);
  const [isMuted, setIsMuted] = useState(false);
  const [activeTab, setActiveTab] = useState<'captions' | 'metadata' | 'audio' | 'framing' | 'export'>('captions');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>('saved');
  const [copiedMetadata, setCopiedMetadata] = useState(false);
  const [renderProgress, setRenderProgress] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const autosaveTimerRef = useRef<any>(null);

  // Sync state changes with auto-save simulation
  const updateClip = (updates: Partial<Clip>) => {
    setClip(prev => {
      const updated = { ...prev, ...updates };
      setSaveStatus('unsaved');
      
      // Debounce autosave
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = setTimeout(() => {
        setSaveStatus('saving');
        setTimeout(() => {
          onSave(updated);
          setSaveStatus('saved');
        }, 500);
      }, 1000);

      return updated;
    });
  };

  const handleManualSave = () => {
    setSaveStatus('saving');
    setTimeout(() => {
      onSave(clip);
      setSaveStatus('saved');
    }, 400);
  };

  const togglePlay = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const handleSeek = (timeSec: number) => {
    setCurrentTime(timeSec);
    if (videoRef.current) {
      videoRef.current.currentTime = timeSec;
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
      if (videoRef.current.currentTime >= clip.end_time) {
        videoRef.current.currentTime = clip.start_time;
        setCurrentTime(clip.start_time);
      }
    }
  };

  const formatSeconds = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = Math.floor(sec % 60);
    const ms = Math.floor((sec % 1) * 10);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms}`;
  };

  const copyMetadataToClipboard = () => {
    const text = `${clip.title}\n\n${clip.metadata?.description || ''}\n\n${(clip.metadata?.hashtags || []).map(h => `#${h.replace(/^#/, '')}`).join(' ')}`;
    navigator.clipboard.writeText(text);
    setCopiedMetadata(true);
    setTimeout(() => setCopiedMetadata(false), 2000);
  };

  const handleExport = async () => {
    setRenderProgress(20);
    try {
      const updated = await api.renderClip(clip.id, {
        start_time: clip.start_time,
        end_time: clip.end_time,
        aspect_ratio: clip.aspect_ratio,
        crop_x: clip.crop_x,
        crop_y: clip.crop_y,
        zoom: clip.zoom,
        speech_volume: clip.speech_volume,
        subtitles_enabled: clip.subtitles_enabled ?? true,
        caption_style: clip.caption_style,
        caption_position: clip.caption_position,
        caption_color: clip.caption_color,
        caption_highlight_color: clip.caption_highlight_color,
        caption_font_size: clip.caption_font_size,
        transcript_text: clip.transcript_text
      });

      if (updated && updated.video_url) {
        setClip(updated);
        onSave(updated);
        setRenderProgress(100);
        setTimeout(() => {
          setRenderProgress(null);
          const a = document.createElement('a');
          a.href = updated.video_url!;
          a.download = `${updated.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.mp4`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        }, 400);
      } else {
        setRenderProgress(null);
        alert('Clip render could not be completed. Ensure source video file exists.');
      }
    } catch (e: any) {
      setRenderProgress(null);
      alert('Export failed: ' + (e.message || 'Error'));
    }
  };

  const renderPreviewCaptions = () => {
    if (clip.subtitles_enabled === false) return null;

    const segments = clip.segments || [];
    let activeSeg = segments.find(s => currentTime >= s.start && currentTime <= s.end);

    if (!activeSeg && segments.length > 0) {
      activeSeg = segments.find(s => Math.abs(currentTime - s.start) <= 0.8 || Math.abs(currentTime - s.end) <= 0.8) || segments[0];
    }

    const displayText = activeSeg ? activeSeg.text : (clip.transcript_text || '');
    if (!displayText) return null;

    const primaryColor = clip.caption_color || '#FFFFFF';
    const highlightColor = clip.caption_highlight_color || '#FACC15';
    const baseFontSize = Math.max(12, Math.min(22, Math.round((clip.caption_font_size || 54) * 0.26)));

    const positionClass = 
      clip.caption_position === 'top' ? 'top-6' :
      clip.caption_position === 'middle' ? 'top-1/2 -translate-y-1/2' :
      'bottom-8';

    if (clip.caption_style === 'animated') {
      const words = activeSeg?.words && activeSeg.words.length > 0
        ? activeSeg.words
        : displayText.split(' ').map((w, idx, arr) => ({
            word: w,
            start: (activeSeg?.start || clip.start_time) + (idx / Math.max(1, arr.length)) * ((activeSeg?.end || clip.end_time) - (activeSeg?.start || clip.start_time)),
            end: (activeSeg?.start || clip.start_time) + ((idx + 1) / Math.max(1, arr.length)) * ((activeSeg?.end || clip.end_time) - (activeSeg?.start || clip.start_time))
          }));

      return (
        <div className={`absolute w-full px-4 text-center pointer-events-none transition-all z-20 ${positionClass}`}>
          <div 
            className="inline-flex flex-wrap justify-center items-center bg-black/65 backdrop-blur-xs font-black uppercase px-3 py-1.5 rounded-lg shadow-lg tracking-wide border border-white/10 max-w-[92%]"
            style={{ 
              fontSize: `${baseFontSize}px`,
              fontFamily: '"Nirmala UI", "Segoe UI", Arial, sans-serif'
            }}
          >
            {words.map((w, idx) => {
              const isActive = currentTime >= w.start && currentTime <= w.end;
              return (
                <span
                  key={idx}
                  className="mx-0.5 inline-block transition-transform duration-75"
                  style={{
                    color: isActive ? highlightColor : primaryColor,
                    transform: isActive ? 'scale(1.1)' : 'scale(1)',
                    textDecoration: isActive ? 'underline' : 'none',
                    textDecorationColor: highlightColor,
                    textShadow: isActive ? `0 0 8px ${highlightColor}99` : '0 1px 3px rgba(0,0,0,0.8)'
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
      const words = displayText.split(' ');
      const firstWord = words[0] || '';
      const restWords = words.slice(1).join(' ');

      return (
        <div className={`absolute w-full px-4 text-center pointer-events-none transition-all z-20 ${positionClass}`}>
          <div 
            className="inline-block px-3.5 py-1.5 rounded-md shadow-2xl font-black uppercase tracking-wider max-w-[92%]"
            style={{
              backgroundColor: 'rgba(20, 20, 20, 0.88)',
              border: `2px solid ${highlightColor}`,
              color: primaryColor,
              fontSize: `${baseFontSize}px`,
              fontFamily: '"Nirmala UI", "Segoe UI", Arial, sans-serif'
            }}
          >
            <span style={{ color: highlightColor }}>{firstWord} </span>
            <span>{restWords}</span>
          </div>
        </div>
      );
    }

    return (
      <div className={`absolute w-full px-4 text-center pointer-events-none transition-all z-20 ${positionClass}`}>
        <div 
          className="inline-block px-3 py-1 font-semibold rounded shadow-md max-w-[92%]"
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.72)',
            color: primaryColor,
            fontSize: `${Math.max(11, baseFontSize - 1)}px`,
            fontFamily: '"Nirmala UI", "Segoe UI", Arial, sans-serif',
            textShadow: '0 1px 3px rgba(0,0,0,0.9)'
          }}
        >
          {displayText}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col">
      {/* Top Navigation Bar */}
      <div className="bg-white border-b border-zinc-200 px-4 sm:px-6 py-3 flex items-center justify-between sticky top-0 z-30 shadow-2xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <input
              type="text"
              value={clip.title}
              onChange={(e) => updateClip({ title: e.target.value })}
              className="text-sm font-semibold text-zinc-900 border-none bg-transparent hover:bg-zinc-100/60 focus:bg-white focus:ring-1 focus:ring-zinc-300 rounded px-2 py-1 max-w-sm sm:max-w-md"
            />
            <div className="flex items-center gap-2 px-2 text-[11px] text-zinc-400">
              <span>{clip.aspect_ratio}</span>
              <span>•</span>
              <span>{Math.floor(clip.end_time - clip.start_time)}s duration</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Autosave Status Indicator */}
          <div className="text-xs text-zinc-400 hidden sm:flex items-center gap-1.5">
            {saveStatus === 'saved' && (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>{t.allSaved}</span>
              </>
            )}
            {saveStatus === 'saving' && (
              <>
                <span className="w-2.5 h-2.5 rounded-full border-2 border-zinc-400 border-t-transparent animate-spin" />
                <span>{t.savingChanges}</span>
              </>
            )}
            {saveStatus === 'unsaved' && (
              <span>Unsaved changes...</span>
            )}
          </div>

          <button
            type="button"
            onClick={handleManualSave}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-zinc-200 hover:border-zinc-300 text-zinc-700 text-xs font-medium rounded-lg shadow-2xs transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{t.saveBtn}</span>
          </button>

          <button
            type="button"
            onClick={handleExport}
            disabled={renderProgress !== null}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium rounded-lg shadow-xs transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{renderProgress !== null ? `Exporting (${renderProgress}%)` : t.exportBtn}</span>
          </button>
        </div>
      </div>

      {/* Main Studio Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-0 overflow-hidden">
        {/* Left Column: Player & Reframe Canvas Preview (7 cols) */}
        <div className="lg:col-span-7 p-4 sm:p-6 flex flex-col justify-between border-r border-zinc-200 space-y-4">
          {/* Video Preview Canvas */}
          <div className="flex-1 flex items-center justify-center bg-zinc-950 rounded-2xl overflow-hidden relative min-h-[380px] max-h-[500px]">
            {/* Reframe Container based on selected aspect ratio */}
            <div
              className={`relative bg-black overflow-hidden flex items-center justify-center transition-all ${
                clip.aspect_ratio === '9:16'
                  ? 'aspect-[9/16] h-full max-h-[460px] rounded-xl ring-1 ring-white/10'
                  : clip.aspect_ratio === '1:1'
                  ? 'aspect-square h-full max-h-[440px] rounded-xl ring-1 ring-white/10'
                  : 'aspect-video w-full max-w-[580px] rounded-xl'
              }`}
            >
              {/* Actual Video or Fallback Canvas */}
              {clip.video_url || project.source_video_url ? (
                <video
                  ref={videoRef}
                  src={clip.video_url || project.source_video_url}
                  onTimeUpdate={handleTimeUpdate}
                  className="w-full h-full object-cover"
                  style={{
                    transform: `scale(${clip.zoom || 1}) translate(${clip.crop_x || 0}%, ${clip.crop_y || 0}%)`
                  }}
                  muted={isMuted}
                />
              ) : (
                <div 
                  className="w-full h-full bg-gradient-to-b from-zinc-900 to-zinc-950 flex flex-col items-center justify-center p-6 text-center select-none"
                  style={{
                    transform: `scale(${clip.zoom || 1}) translate(${clip.crop_x || 0}%, ${clip.crop_y || 0}%)`
                  }}
                >
                  <Play className="w-12 h-12 text-zinc-700 mb-2 opacity-50" />
                  <span className="text-xs font-mono text-zinc-500">
                    Video Stream ({clip.aspect_ratio})
                  </span>
                </div>
              )}

              {/* Dynamic Synchronized Captions Preview */}
              {renderPreviewCaptions()}

              {/* Face Tracking Indicator Pill */}
              {clip.face_tracking && (
                <div className="absolute top-2 left-2 bg-emerald-500/80 backdrop-blur-md text-white text-[9px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1 pointer-events-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                  AI Face Locked
                </div>
              )}
            </div>
          </div>

          {/* Player Controls Bar */}
          <div className="bg-white rounded-xl border border-zinc-200 p-3 shadow-2xs flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={togglePlay}
                className="w-9 h-9 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white flex items-center justify-center transition-colors"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>

              <button
                type="button"
                onClick={() => handleSeek(clip.start_time)}
                className="p-2 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-zinc-100 transition-colors"
                title="Restart clip"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setIsMuted(!isMuted)}
                className="p-2 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-zinc-100 transition-colors"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>

            {/* Time Stamp display */}
            <div className="font-mono text-xs text-zinc-700 bg-zinc-50 px-3 py-1.5 rounded-lg border border-zinc-100">
              <span className="font-semibold text-zinc-900">{formatSeconds(currentTime)}</span>
              <span className="text-zinc-400"> / </span>
              <span>{formatSeconds(clip.end_time)}</span>
            </div>

            {/* Aspect Ratio Quick Toggle */}
            <div className="flex items-center gap-1 bg-zinc-100 p-0.5 rounded-lg text-xs">
              {(['9:16', '1:1', '16:9'] as AspectRatio[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => updateClip({ aspect_ratio: r })}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-all ${
                    clip.aspect_ratio === r
                      ? 'bg-white text-zinc-900 shadow-2xs'
                      : 'text-zinc-500 hover:text-zinc-900'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Timeline & Trim Controls */}
          <div className="bg-white rounded-xl border border-zinc-200 p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-700 flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-zinc-500" />
                Clip Boundaries & Trimming
              </span>
              <span className="font-mono text-zinc-500 text-[11px]">
                Total: {(clip.end_time - clip.start_time).toFixed(1)}s
              </span>
            </div>

            {/* Visual Timeline scrubber */}
            <div className="relative h-10 bg-zinc-100 rounded-lg overflow-hidden border border-zinc-200 select-none">
              {/* Active clip range highlighted */}
              <div
                className="absolute top-0 bottom-0 bg-brand-100 border-x-2 border-brand-600 cursor-ew-resize"
                style={{
                  left: `${(clip.start_time / Math.max(clip.end_time + 10, 60)) * 100}%`,
                  right: `${100 - (clip.end_time / Math.max(clip.end_time + 10, 60)) * 100}%`,
                }}
              />
              {/* Playhead */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-red-500 pointer-events-none"
                style={{
                  left: `${(currentTime / Math.max(clip.end_time + 10, 60)) * 100}%`,
                }}
              />
            </div>

            {/* Boundary Inputs */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  {t.startTime} (sec)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.5"
                    value={clip.start_time}
                    onChange={(e) => updateClip({ start_time: Math.max(0, parseFloat(e.target.value) || 0) })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-zinc-200 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => updateClip({ start_time: currentTime })}
                    className="px-2 py-1.5 text-[10px] bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-lg shrink-0 font-medium"
                  >
                    Set Current
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  {t.endTime} (sec)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.5"
                    value={clip.end_time}
                    onChange={(e) => updateClip({ end_time: Math.max(clip.start_time + 1, parseFloat(e.target.value) || 0) })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-zinc-200 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => updateClip({ end_time: currentTime })}
                    className="px-2 py-1.5 text-[10px] bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-lg shrink-0 font-medium"
                  >
                    Set Current
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Tabbed Inspector Panels (5 cols) */}
        <div className="lg:col-span-5 bg-white p-4 sm:p-6 flex flex-col justify-between overflow-y-auto">
          {/* Tab Navigation */}
          <div className="flex border-b border-zinc-200 pb-2 mb-4 gap-1">
            {[
              { id: 'captions', label: 'Captions', icon: Type },
              { id: 'framing', label: 'Reframe', icon: Crop },
              { id: 'metadata', label: 'Metadata', icon: FileText },
              { id: 'audio', label: 'Music', icon: Music },
              { id: 'export', label: 'Export', icon: Download },
            ].map(tab => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex-1 flex flex-col items-center gap-1 py-2 rounded-lg text-[11px] font-medium transition-all ${
                    activeTab === tab.id
                      ? 'bg-zinc-900 text-white shadow-xs'
                      : 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab 1: Captions & Subtitles */}
          {activeTab === 'captions' && (
            <div className="space-y-4">
              {/* Subtitle ON/OFF Switch */}
              <div className="flex items-center justify-between p-3 bg-zinc-50 rounded-xl border border-zinc-200">
                <div>
                  <span className="text-xs font-semibold text-zinc-900">Burn Subtitles</span>
                  <p className="text-[11px] text-zinc-500">Show captions in preview and burn permanently into exported MP4</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={clip.subtitles_enabled ?? true}
                    onChange={(e) => updateClip({ subtitles_enabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-zinc-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-zinc-900"></div>
                </label>
              </div>

              {/* Caption Style */}
              <div>
                <label className="block text-xs font-semibold text-zinc-900 mb-2">
                  Caption Style
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'basic', label: 'Clean' },
                    { id: 'animated', label: 'Karaoke' },
                    { id: 'premium', label: 'Boxed' }
                  ].map(s => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => updateClip({ caption_style: s.id as CaptionStyle })}
                      className={`py-2 px-3 text-xs font-medium rounded-lg border transition-all ${
                        clip.caption_style === s.id
                          ? 'border-brand-600 bg-brand-50 text-brand-900 ring-1 ring-brand-600'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Caption Position */}
              <div>
                <label className="block text-xs font-semibold text-zinc-900 mb-2">
                  Caption Vertical Position
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['top', 'middle', 'bottom'] as const).map(pos => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => updateClip({ caption_position: pos })}
                      className={`py-1.5 text-xs font-medium capitalize rounded-lg border transition-all ${
                        (clip.caption_position || 'bottom') === pos
                          ? 'border-zinc-900 bg-zinc-900 text-white'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>

              {/* Subtitle Font Size */}
              <div>
                <label className="block text-xs font-semibold text-zinc-900 mb-2">
                  Font Size
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Small', size: 42 },
                    { label: 'Medium', size: 54 },
                    { label: 'Large', size: 68 }
                  ].map(fs => (
                    <button
                      key={fs.size}
                      type="button"
                      onClick={() => updateClip({ caption_font_size: fs.size })}
                      className={`py-1.5 text-xs font-medium rounded-lg border transition-all ${
                        (clip.caption_font_size || 54) === fs.size
                          ? 'border-zinc-900 bg-zinc-900 text-white'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300'
                      }`}
                    >
                      {fs.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Text Color & Highlight Color */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-900 mb-1.5">
                    Primary Text Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={clip.caption_color || '#FFFFFF'}
                      onChange={(e) => updateClip({ caption_color: e.target.value })}
                      className="w-8 h-8 rounded-lg border border-zinc-200 cursor-pointer p-0.5 bg-white"
                    />
                    <input
                      type="text"
                      value={clip.caption_color || '#FFFFFF'}
                      onChange={(e) => updateClip({ caption_color: e.target.value })}
                      className="w-20 px-2 py-1 text-xs font-mono uppercase border border-zinc-200 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-900 mb-1.5">
                    Highlight Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={clip.caption_highlight_color || '#FACC15'}
                      onChange={(e) => updateClip({ caption_highlight_color: e.target.value })}
                      className="w-8 h-8 rounded-lg border border-zinc-200 cursor-pointer p-0.5 bg-white"
                    />
                    <input
                      type="text"
                      value={clip.caption_highlight_color || '#FACC15'}
                      onChange={(e) => updateClip({ caption_highlight_color: e.target.value })}
                      className="w-20 px-2 py-1 text-xs font-mono uppercase border border-zinc-200 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Editable Transcript Text */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-zinc-900">
                    Synchronized Transcript Lines
                  </label>
                  <span className="text-[10px] text-zinc-400 font-mono">
                    {clip.segments?.length || 0} segments
                  </span>
                </div>
                <textarea
                  rows={5}
                  value={clip.transcript_text || ""}
                  onChange={(e) => updateClip({ transcript_text: e.target.value })}
                  className="w-full p-3 rounded-xl border border-zinc-200 text-xs text-zinc-800 leading-relaxed focus:outline-none focus:ring-1 focus:ring-zinc-400 font-sans"
                  placeholder="Edit speech transcript text..."
                />
                <span className="text-[11px] text-zinc-400">
                  Editing words updates the kinetic caption overlay in real time.
                </span>
              </div>
            </div>
          )}

          {/* Tab 2: Reframe & Pan Crop */}
          {activeTab === 'framing' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-zinc-50 rounded-xl border border-zinc-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-900">
                    {t.faceTrackingToggle}
                  </span>
                  <input
                    type="checkbox"
                    checked={clip.face_tracking}
                    onChange={(e) => updateClip({ face_tracking: e.target.checked })}
                    className="h-4 w-4 rounded border-zinc-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
                  />
                </div>
                <p className="text-[11px] text-zinc-500">
                  Automatically centers speaker's face inside the 9:16 portrait viewport.
                </p>
              </div>

              {/* Manual Pan & Zoom */}
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs text-zinc-700 mb-1">
                    <span>{t.manualPositionX}</span>
                    <span className="font-mono text-zinc-500">{clip.crop_x || 0}%</span>
                  </div>
                  <input
                    type="range"
                    min="-50"
                    max="50"
                    value={clip.crop_x || 0}
                    onChange={(e) => updateClip({ crop_x: parseInt(e.target.value) })}
                    className="w-full accent-zinc-900"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs text-zinc-700 mb-1">
                    <span>{t.manualPositionY}</span>
                    <span className="font-mono text-zinc-500">{clip.crop_y || 0}%</span>
                  </div>
                  <input
                    type="range"
                    min="-50"
                    max="50"
                    value={clip.crop_y || 0}
                    onChange={(e) => updateClip({ crop_y: parseInt(e.target.value) })}
                    className="w-full accent-zinc-900"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs text-zinc-700 mb-1">
                    <span>{t.zoomLevel}</span>
                    <span className="font-mono text-zinc-500">{(clip.zoom || 1).toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min="1.0"
                    max="2.5"
                    step="0.1"
                    value={clip.zoom || 1}
                    onChange={(e) => updateClip({ zoom: parseFloat(e.target.value) })}
                    className="w-full accent-zinc-900"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Viral Metadata & SEO */}
          {activeTab === 'metadata' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-900 mb-1.5">
                  {t.viralTitleLabel}
                </label>
                <input
                  type="text"
                  value={clip.metadata?.title || clip.title}
                  onChange={(e) => updateClip({
                    metadata: { ...(clip.metadata || { title: '', description: '', hashtags: [] }), title: e.target.value }
                  })}
                  className="w-full px-3 py-2 text-xs border border-zinc-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-900 mb-1.5">
                  {t.descLabel}
                </label>
                <textarea
                  rows={4}
                  value={clip.metadata?.description || "In this clip, we break down the fundamental pattern that drives virality on modern algorithmic feeds."}
                  onChange={(e) => updateClip({
                    metadata: { ...(clip.metadata || { title: '', description: '', hashtags: [] }), description: e.target.value }
                  })}
                  className="w-full p-3 text-xs border border-zinc-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-900 mb-1.5">
                  {t.hashtagsLabel}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(clip.metadata?.hashtags || ['#shorts', '#viral', '#creator', '#podcast']).map((tag, idx) => (
                    <span key={idx} className="bg-zinc-100 text-zinc-700 text-xs px-2.5 py-1 rounded-lg font-mono">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={copyMetadataToClipboard}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-medium rounded-xl transition-colors"
              >
                {copiedMetadata ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                <span>{copiedMetadata ? 'Copied to Clipboard!' : t.copyAllMeta}</span>
              </button>
            </div>
          )}

          {/* Tab 4: Audio & Royalty-Free Music */}
          {activeTab === 'audio' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-900 mb-2">
                  {t.bgMusicLabel}
                </label>
                <div className="space-y-2">
                  {[
                    { id: 'lofi-chill', name: 'Midnight Lo-Fi Stream', genre: 'Chillhop' },
                    { id: 'upbeat-beat', name: 'Electronic Energy', genre: 'High Tempo' },
                    { id: 'story-cinematic', name: 'Cinematic Inspiring', genre: 'Acoustic' },
                    { id: 'none', name: 'None (Original Audio Only)', genre: 'Clean' }
                  ].map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => updateClip({ music_track_id: m.id === 'none' ? undefined : m.id })}
                      className={`w-full p-3 rounded-xl border text-left flex items-center justify-between text-xs transition-all ${
                        (clip.music_track_id === m.id || (!clip.music_track_id && m.id === 'none'))
                          ? 'border-zinc-900 bg-zinc-50 font-semibold text-zinc-900 ring-1 ring-zinc-900'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300'
                      }`}
                    >
                      <span>{m.name}</span>
                      <span className="text-[10px] text-zinc-400 uppercase font-mono">{m.genre}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Volume Sliders */}
              <div className="space-y-3 pt-2">
                <div>
                  <div className="flex justify-between text-xs text-zinc-700 mb-1">
                    <span>{t.voiceVolume}</span>
                    <span className="font-mono">{clip.speech_volume ?? 100}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="150"
                    value={clip.speech_volume ?? 100}
                    onChange={(e) => updateClip({ speech_volume: parseInt(e.target.value) })}
                    className="w-full accent-zinc-900"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs text-zinc-700 mb-1">
                    <span>{t.musicVolume}</span>
                    <span className="font-mono">{clip.music_volume ?? 25}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={clip.music_volume ?? 25}
                    onChange={(e) => updateClip({ music_volume: parseInt(e.target.value) })}
                    className="w-full accent-zinc-900"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Tab 5: Export Settings */}
          {activeTab === 'export' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-900 mb-2">
                  Export Resolution
                </label>
                <div className="space-y-2">
                  <div className="p-3 rounded-xl border border-zinc-900 bg-zinc-50 flex items-center justify-between text-xs font-medium">
                    <span>1080p Full HD (1080 × 1920)</span>
                    <span className="text-emerald-600 font-semibold">Recommended</span>
                  </div>
                  <div className="p-3 rounded-xl border border-zinc-200 text-zinc-600 flex items-center justify-between text-xs">
                    <span>720p HD (720 × 1280)</span>
                    <span className="text-zinc-400">Fast Render</span>
                  </div>
                  <div className="p-3 rounded-xl border border-zinc-200 text-zinc-400 flex items-center justify-between text-xs">
                    <span>4K Ultra HD (2160 × 3840)</span>
                    <span className="text-[10px] bg-zinc-100 text-zinc-500 px-2 py-0.5 rounded">High CPU / Depends on Source</span>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-100 text-xs text-zinc-500 leading-relaxed">
                Render uses CPU-optimized H.264 with AAC stereo audio. Watermarks are never added.
              </div>

              <button
                type="button"
                onClick={handleExport}
                disabled={renderProgress !== null}
                className="w-full py-3 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
              >
                {renderProgress !== null ? `Rendering (${renderProgress}%)...` : `Render & Save ${clip.aspect_ratio} MP4`}
              </button>
            </div>
          )}

          {/* Studio Footer */}
          <div className="pt-4 border-t border-zinc-100 text-[11px] text-zinc-400 flex items-center justify-between">
            <span>Clip ID: {clip.id}</span>
            <span className="text-emerald-600 font-medium">Studio Engine Ready</span>
          </div>
        </div>
      </div>
    </div>
  );
};
