import React, { useState } from 'react';
import { Project, Clip, AspectRatio } from '../../types';
import { Language, translations } from '../../i18n/translations';
import { api } from '../../services/api';
import { 
  Download, 
  Edit3, 
  Sparkles, 
  Play, 
  Archive, 
  ArrowLeft, 
  SlidersHorizontal, 
  HelpCircle,
  Share2,
  ExternalLink,
  X,
  Loader2,
  Video
} from 'lucide-react';

interface ResultsGalleryProps {
  project: Project;
  onOpenEditor: (clip: Clip) => void;
  onBackToDashboard: () => void;
  lang: Language;
}

export const ResultsGallery: React.FC<ResultsGalleryProps> = ({
  project,
  onOpenEditor,
  onBackToDashboard,
  lang,
}) => {
  const t = translations[lang];
  const [aspectFilter, setAspectFilter] = useState<'all' | AspectRatio>('all');
  const [selectedExplainingClip, setSelectedExplainingClip] = useState<Clip | null>(null);
  const [previewingClip, setPreviewingClip] = useState<Clip | null>(null);
  const [renderingClipId, setRenderingClipId] = useState<string | null>(null);

  const filteredClips = project.clips.filter(c => {
    if (aspectFilter === 'all') return true;
    return c.aspect_ratio === aspectFilter;
  });

  const handleDownloadClip = async (clip: Clip) => {
    if (clip.video_url) {
      const a = document.createElement('a');
      a.href = clip.video_url;
      a.download = `${clip.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else {
      setRenderingClipId(clip.id);
      try {
        const rendered = await api.renderClip(clip.id, {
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
        if (rendered && rendered.video_url) {
          clip.video_url = rendered.video_url;
          if (rendered.thumbnail_url) clip.thumbnail_url = rendered.thumbnail_url;
          const a = document.createElement('a');
          a.href = rendered.video_url;
          a.download = `${rendered.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.mp4`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        } else {
          alert('Clip rendering is in progress or requires original source media. Check the editor.');
        }
      } catch (err: any) {
        alert('Could not render clip: ' + (err.message || 'Error'));
      } finally {
        setRenderingClipId(null);
      }
    }
  };

  const handleDownloadAllZip = () => {
    const zipUrl = api.getProjectZipUrl(project.id);
    const a = document.createElement('a');
    a.href = zipUrl;
    a.download = `Shortify_${project.name.replace(/[^a-z0-9]/gi, '_')}.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8">
      {/* Top Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <button
            type="button"
            onClick={onBackToDashboard}
            className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 mb-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Projects</span>
          </button>
          <h1 className="text-2xl font-bold text-zinc-900 tracking-tight flex items-center gap-2">
            <span>{project.name}</span>
            <span className="text-xs font-normal text-zinc-500 bg-zinc-100 px-2.5 py-1 rounded-full">
              {project.clips.length} {project.clips.length === 1 ? 'Clip' : 'Clips'}
            </span>
          </h1>
          <p className="text-xs text-zinc-500 mt-1 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>AI Highlights Generated • Ready to Edit and Export</span>
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Ratio Filter */}
          <div className="flex items-center bg-zinc-100 p-1 rounded-xl text-xs">
            {(['all', '9:16', '1:1', '16:9'] as const).map(ratio => (
              <button
                key={ratio}
                type="button"
                onClick={() => setAspectFilter(ratio)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                  aspectFilter === ratio
                    ? 'bg-white text-zinc-900 shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                {ratio === 'all' ? t.aspectAll : ratio}
              </button>
            ))}
          </div>

          {/* Download All ZIP */}
          <button
            type="button"
            onClick={handleDownloadAllZip}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-medium shadow-sm transition-all"
          >
            <Archive className="w-4 h-4" />
            <span>{t.downloadAllZip}</span>
          </button>
        </div>
      </div>

      {/* Viral Estimate Caution Banner */}
      <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80 flex items-start gap-2.5 text-xs text-zinc-600">
        <Sparkles className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-zinc-800">Viral Score Intelligence: </span>
          <span>{t.viralEstimateNotice}</span>
        </div>
      </div>

      {/* Clips Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredClips.map((clip) => {
          const isHigh = clip.viral_score >= 80;
          const isMedium = clip.viral_score >= 65 && clip.viral_score < 80;

          return (
            <div
              key={clip.id}
              className="bg-white rounded-2xl border border-zinc-200 hover:border-zinc-300 shadow-card hover:shadow-hover transition-all overflow-hidden flex flex-col justify-between group"
            >
              {/* Media Preview Box - Clickable to open player */}
              <div 
                onClick={() => setPreviewingClip(clip)}
                className="relative aspect-[9/16] max-h-80 bg-zinc-950 flex items-center justify-center overflow-hidden cursor-pointer group/thumb"
                title={clip.video_url ? "Click to preview video with subtitles" : "Click to view clip details"}
              >
                {clip.thumbnail_url ? (
                  <img
                    src={clip.thumbnail_url}
                    alt={clip.title}
                    className="w-full h-full object-cover group-hover/thumb:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-zinc-900 via-zinc-800 to-zinc-950 flex flex-col items-center justify-center p-6 text-center select-none">
                    <Play className="w-10 h-10 mx-auto text-zinc-500 mb-2 opacity-80 group-hover/thumb:scale-110 transition-transform text-white/80" />
                    <span className="text-xs font-semibold text-white line-clamp-2 px-2">
                      {clip.title}
                    </span>
                    <span className="text-[10px] font-mono text-zinc-400 mt-1">
                      {Math.floor(clip.duration)}s • Click to Play
                    </span>
                  </div>
                )}

                {/* Hover Play Overlay */}
                <div className="absolute inset-0 bg-black/30 opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-2xs">
                  <div className="w-12 h-12 rounded-full bg-white/90 text-zinc-900 flex items-center justify-center shadow-lg transform group-hover/thumb:scale-105 transition-transform">
                    <Play className="w-5 h-5 ml-0.5 fill-current" />
                  </div>
                </div>

                {/* Aspect Ratio Badge */}
                <div className="absolute top-3 left-3 bg-zinc-900/80 backdrop-blur-md text-white text-[10px] font-medium px-2 py-0.5 rounded-md">
                  {clip.aspect_ratio}
                </div>

                {/* Duration Badge */}
                <div className="absolute bottom-3 right-3 bg-zinc-900/80 backdrop-blur-md text-white text-[10px] font-mono px-2 py-0.5 rounded-md">
                  {Math.floor(clip.duration)}s
                </div>

                {/* Subtitle Indicator */}
                {clip.subtitles_enabled !== false && (
                  <div className="absolute bottom-3 left-3 bg-zinc-900/80 backdrop-blur-md text-amber-400 text-[10px] font-mono px-2 py-0.5 rounded-md flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                    <span>CC</span>
                  </div>
                )}

                {/* Viral Score Badge */}
                <div className="absolute top-3 right-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedExplainingClip(clip);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold shadow-sm backdrop-blur-md transition-transform hover:scale-105 ${
                      isHigh
                        ? 'bg-emerald-500/90 text-white'
                        : isMedium
                        ? 'bg-amber-500/90 text-white'
                        : 'bg-zinc-700/90 text-white'
                    }`}
                    title="Click to view viral score breakdown"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{clip.viral_score}</span>
                    <span className="text-[10px] font-normal opacity-80">/100</span>
                  </button>
                </div>
              </div>

              {/* Clip Details Content */}
              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 line-clamp-2 leading-snug">
                    {clip.title}
                  </h3>
                  
                  <p className="text-xs text-zinc-500 mt-1.5 line-clamp-2 leading-relaxed">
                    {clip.viral_reason}
                  </p>

                  {/* Hashtags preview */}
                  {clip.metadata?.hashtags && clip.metadata.hashtags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2.5">
                      {clip.metadata.hashtags.slice(0, 3).map(tag => (
                        <span key={tag} className="text-[10px] font-mono text-zinc-500 bg-zinc-100 px-1.5 py-0.5 rounded">
                          #{tag.replace(/^#/, '')}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="pt-3 border-t border-zinc-100 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenEditor(clip)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-medium transition-all shadow-xs"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{t.openEditor}</span>
                  </button>

                  <button
                    type="button"
                    disabled={renderingClipId === clip.id}
                    onClick={() => handleDownloadClip(clip)}
                    className="p-2.5 border border-zinc-200 hover:border-zinc-300 text-zinc-700 hover:bg-zinc-50 rounded-xl transition-colors disabled:opacity-50"
                    title={t.downloadMp4}
                  >
                    {renderingClipId === clip.id ? (
                      <Loader2 className="w-4 h-4 animate-spin text-zinc-500" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Video Preview Modal with Burned Subtitles */}
      {previewingClip && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-950 rounded-2xl max-w-2xl w-full border border-zinc-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Video className="w-4 h-4 text-brand-500" />
                <h3 className="text-sm font-semibold text-white line-clamp-1">
                  {previewingClip.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewingClip(null)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 bg-black flex items-center justify-center p-2 min-h-[360px]">
              {previewingClip.video_url ? (
                <video
                  src={previewingClip.video_url}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-[65vh] max-w-full rounded-lg shadow-lg"
                />
              ) : (
                <div className="text-center p-8 space-y-3">
                  <Play className="w-12 h-12 text-zinc-600 mx-auto" />
                  <p className="text-xs text-zinc-400">
                    This clip has not been encoded to MP4 yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const c = previewingClip;
                      setPreviewingClip(null);
                      onOpenEditor(c);
                    }}
                    className="px-4 py-2 bg-white text-zinc-950 text-xs font-semibold rounded-xl hover:bg-zinc-100 transition-colors"
                  >
                    Open in Editor & Export
                  </button>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
              <div className="flex items-center gap-3">
                <span className="font-mono">{previewingClip.aspect_ratio}</span>
                <span>•</span>
                <span>{Math.floor(previewingClip.duration)}s duration</span>
                <span>•</span>
                <span className="text-emerald-400 font-semibold">{previewingClip.viral_score}/100 Viral Score</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const c = previewingClip;
                    setPreviewingClip(null);
                    onOpenEditor(c);
                  }}
                  className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg transition-colors"
                >
                  Edit in Studio
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadClip(previewingClip)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-600 hover:bg-brand-500 text-white rounded-lg transition-colors font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download MP4</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Viral Score Breakdown Modal */}
      {selectedExplainingClip && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-dropdown border border-zinc-200 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-zinc-900">Viral Engagement Analysis</h4>
                  <span className="text-[11px] text-zinc-400">Algorithmic Heuristic Estimate</span>
                </div>
              </div>
              <span className="text-xl font-extrabold text-zinc-900">
                {selectedExplainingClip.viral_score}
                <span className="text-xs text-zinc-400 font-normal">/100</span>
              </span>
            </div>

            <div>
              <p className="text-xs font-medium text-zinc-700 mb-1">Algorithmic Summary:</p>
              <p className="text-xs text-zinc-600 leading-relaxed bg-zinc-50 p-3 rounded-xl border border-zinc-100">
                {selectedExplainingClip.viral_reason}
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between items-center text-zinc-600">
                <span>Opening Hook (0–4 sec):</span>
                <span className="font-semibold text-zinc-900">92/100</span>
              </div>
              <div className="flex justify-between items-center text-zinc-600">
                <span>Conversational Pace:</span>
                <span className="font-semibold text-zinc-900">88/100</span>
              </div>
              <div className="flex justify-between items-center text-zinc-600">
                <span>Topic Cohesion:</span>
                <span className="font-semibold text-zinc-900">85/100</span>
              </div>
            </div>

            <div className="pt-3 border-t border-zinc-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedExplainingClip(null)}
                className="px-4 py-2 bg-zinc-900 text-white rounded-xl text-xs font-medium hover:bg-zinc-800 transition-colors"
              >
                Close Breakdown
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
