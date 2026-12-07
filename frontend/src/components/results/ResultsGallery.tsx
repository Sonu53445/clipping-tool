import React, { useState } from 'react';
import {
  Download,
  Edit3,
  Sparkles,
  Play,
  Archive,
  ArrowLeft,
  Loader2,
  Flame,
  User,
  Layers,
  X,
} from 'lucide-react';
import { Project, Clip, AspectRatio } from '../../types';
import { Language, translations } from '../../i18n/translations';
import { api } from '../../services/api';
import { ClipPreviewModal } from '../common/ClipPreviewModal';

interface ResultsGalleryProps {
  project: Project;
  onOpenEditor: (clip: Clip) => void;
  onClipUpdated?: (updated: Clip) => void;
  onBackToDashboard: () => void;
  lang: Language;
}

export const ResultsGallery: React.FC<ResultsGalleryProps> = ({
  project,
  onOpenEditor,
  onClipUpdated,
  onBackToDashboard,
  lang,
}) => {
  const t = translations[lang];
  const [aspectFilter, setAspectFilter] = useState<'all' | AspectRatio>('all');
  const [selectedExplainingClip, setSelectedExplainingClip] = useState<Clip | null>(null);
  const [previewingClip, setPreviewingClip] = useState<Clip | null>(null);
  const [clipVariants, setClipVariants] = useState<Record<string, 'viral' | 'reaction' | 'combined'>>({});
  const [switchingLayoutClipId, setSwitchingLayoutClipId] = useState<string | null>(null);
  const [layoutError, setLayoutError] = useState<string | null>(null);

  const filteredClips = project.clips.filter((c) => {
    if (aspectFilter === 'all') return true;
    return c.aspect_ratio === aspectFilter;
  });

  const handleSwitchLayout = async (clip: Clip, layout: 'top_bottom' | 'side_by_side' | 'pip') => {
    setSwitchingLayoutClipId(clip.id);
    setLayoutError(null);
    try {
      const updated = await api.switchClipLayout(clip.id, layout);
      if (updated) {
        const merged = { ...clip, ...updated };
        onClipUpdated?.(merged);
        if (previewingClip?.id === clip.id) setPreviewingClip(merged);
      }
    } catch (err: any) {
      setLayoutError(err?.message || 'Could not switch layout.');
    } finally {
      setSwitchingLayoutClipId(null);
    }
  };

  const handleDownloadVariant = (clip: Clip, variant: 'viral' | 'reaction' | 'combined') => {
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
    <div className="max-w-7xl mx-auto py-7 px-4 sm:px-6 lg:px-8 space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E8E7EF] pb-5">
        <div>
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#777787] hover:text-[#171721] mb-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to My Projects</span>
          </button>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-heading text-2xl font-bold text-[#171721]">{project.name}</h1>
            <span className="text-xs font-medium text-[#8057F5] bg-[#F3EEFF] px-2.5 py-0.5 rounded-full">
              {project.clips.length} {project.clips.length === 1 ? 'Clip' : 'Clips'}
            </span>
          </div>
          <p className="text-xs text-[#777787] mt-1">
            Click any clip to preview, switch dual-cam reaction layouts, or open in the Editing Studio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center bg-white border border-[#E8E7EF] p-1 rounded-[10px] text-xs">
            {(['all', '9:16', '1:1', '16:9'] as const).map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => setAspectFilter(ratio)}
                className={`px-3 py-1.5 rounded-[8px] font-medium transition-colors ${
                  aspectFilter === ratio
                    ? 'bg-[#8057F5] text-white'
                    : 'text-[#777787] hover:text-[#171721]'
                }`}
              >
                {ratio === 'all' ? t.aspectAll : ratio}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleDownloadAllZip}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#171721] hover:bg-[#2A2A3B] text-white rounded-[10px] text-xs font-semibold transition-colors"
          >
            <Archive className="w-4 h-4" />
            <span>{t.downloadAllZip}</span>
          </button>
        </div>
      </div>

      {layoutError && (
        <div className="p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/25 text-xs text-[#EF4444]">
          {layoutError}
        </div>
      )}

      {/* Clips Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredClips.map((clip) => {
          const activeVar = clipVariants[clip.id] || (clip.has_facecam ? 'combined' : 'viral');
          const isHigh = clip.viral_score >= 80;
          const isMedium = clip.viral_score >= 65 && clip.viral_score < 80;

          return (
            <div
              key={clip.id}
              className="bg-white rounded-2xl border border-[#E8E7EF] hover:border-[#8057F5]/40 shadow-card hover:shadow-hover transition-all overflow-hidden flex flex-col justify-between"
            >
              {/* Preview box */}
              <div
                onClick={() => setPreviewingClip(clip)}
                className="relative aspect-[9/16] max-h-72 bg-[#11121A] flex items-center justify-center overflow-hidden cursor-pointer group"
              >
                {clip.thumbnail_url ? (
                  <img
                    src={clip.thumbnail_url}
                    alt={clip.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                ) : (
                  <div className="p-6 text-center text-[#777787]">
                    <Play className="w-9 h-9 mx-auto mb-2 opacity-60" />
                    <span className="text-xs text-white line-clamp-2">{clip.title}</span>
                  </div>
                )}

                <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <div className="w-12 h-12 rounded-full bg-white text-[#171721] flex items-center justify-center shadow-lg">
                    <Play className="w-5 h-5 ml-0.5 fill-current" />
                  </div>
                </div>

                <span className="absolute top-3 left-3 bg-[#171721]/85 text-white text-[10px] font-medium px-2 py-0.5 rounded-md">
                  {clip.aspect_ratio}
                </span>

                <span className="absolute bottom-3 right-3 bg-[#171721]/85 text-white text-[10px] font-mono px-2 py-0.5 rounded-md tabular-nums">
                  {Math.round(clip.duration)}s
                </span>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedExplainingClip(clip);
                  }}
                  className={`absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                    isHigh
                      ? 'bg-[#22C55E] text-white'
                      : isMedium
                      ? 'bg-[#F59E0B] text-white'
                      : 'bg-[#171721]/85 text-white'
                  }`}
                  title="Inspect viral score breakdown"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{clip.viral_score}</span>
                </button>
              </div>

              {/* Card Body */}
              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div>
                  <h3 className="font-heading text-sm font-semibold text-[#171721] line-clamp-2">
                    {clip.title}
                  </h3>
                  <p className="text-xs text-[#777787] mt-1 line-clamp-2 leading-relaxed">
                    {clip.viral_reason}
                  </p>

                  {clip.has_facecam && (
                    <div className="mt-3 pt-3 border-t border-[#E8E7EF] space-y-2">
                      <div className="grid grid-cols-3 gap-1 bg-[#F7F7FA] p-1 rounded-[10px] text-[11px]">
                        {(
                          [
                            { id: 'viral', label: 'Viral', icon: Flame },
                            { id: 'reaction', label: 'Reaction', icon: User },
                            { id: 'combined', label: 'Combined', icon: Layers },
                          ] as const
                        ).map((item) => {
                          const Icon = item.icon;
                          const active = activeVar === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() =>
                                setClipVariants((prev) => ({ ...prev, [clip.id]: item.id }))
                              }
                              className={`inline-flex items-center justify-center gap-1 py-1 rounded-[7px] font-medium transition-colors ${
                                active
                                  ? 'bg-white text-[#8057F5] shadow-subtle font-semibold'
                                  : 'text-[#777787] hover:text-[#171721]'
                              }`}
                            >
                              <Icon className="w-3 h-3" />
                              <span>{item.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {activeVar === 'combined' && (
                        <div className="flex items-center justify-between text-[10px] bg-[#F7F7FA] px-2.5 py-1.5 rounded-[9px] border border-[#E8E7EF]">
                          <span className="font-medium text-[#777787]">Layout:</span>
                          <div className="flex items-center gap-1">
                            {(['top_bottom', 'side_by_side', 'pip'] as const).map((lay) => {
                              const active = (clip.reaction_layout || 'top_bottom') === lay;
                              return (
                                <button
                                  key={lay}
                                  type="button"
                                  disabled={switchingLayoutClipId === clip.id}
                                  onClick={() => handleSwitchLayout(clip, lay)}
                                  className={`px-2 py-0.5 rounded font-medium transition-colors ${
                                    active
                                      ? 'bg-[#8057F5] text-white'
                                      : 'bg-white text-[#777787] border border-[#E8E7EF] hover:text-[#171721]'
                                  }`}
                                >
                                  {switchingLayoutClipId === clip.id && active ? (
                                    <Loader2 className="w-2.5 h-2.5 animate-spin inline" />
                                  ) : lay === 'top_bottom' ? (
                                    'Top/Bot'
                                  ) : lay === 'side_by_side' ? (
                                    'Split'
                                  ) : (
                                    'PiP'
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {clip.metadata?.hashtags && clip.metadata.hashtags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2.5">
                      {clip.metadata.hashtags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="text-[10px] font-mono text-[#777787] bg-[#F7F7FA] border border-[#E8E7EF] px-1.5 py-0.5 rounded"
                        >
                          #{tag.replace(/^#/, '')}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[#E8E7EF] flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenEditor(clip)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#8057F5] hover:bg-[#6F44EB] text-white rounded-[10px] text-xs font-semibold transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Open in Studio</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadVariant(clip, activeVar)}
                    className="p-2.5 border border-[#E8E7EF] hover:bg-[#F7F7FA] text-[#171721] rounded-[10px] transition-colors"
                    title={`Download ${activeVar} MP4`}
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Preview Modal */}
      <ClipPreviewModal
        clip={previewingClip}
        initialVariant={previewingClip ? clipVariants[previewingClip.id] : undefined}
        onClose={() => setPreviewingClip(null)}
        onOpenEditor={onOpenEditor}
        onClipUpdated={(updated) => {
          setPreviewingClip(updated);
          onClipUpdated?.(updated);
        }}
      />

      {/* Authentic Viral Score Breakdown Modal */}
      {selectedExplainingClip && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-dropdown border border-[#E8E7EF] space-y-4">
            <div className="flex items-center justify-between border-b border-[#E8E7EF] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#F3EEFF] text-[#8057F5] flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-heading text-sm font-semibold text-[#171721]">
                    Engagement Score Breakdown
                  </h4>
                  <span className="text-[11px] text-[#777787]">Algorithmic analysis</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-heading text-xl font-bold text-[#8057F5] tabular-nums">
                  {selectedExplainingClip.viral_score}
                  <span className="text-xs text-[#777787] font-normal">/100</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedExplainingClip(null)}
                  className="p-1 text-[#777787] hover:text-[#171721]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="text-xs text-[#171721] bg-[#F7F7FA] p-3.5 rounded-xl border border-[#E8E7EF] leading-relaxed">
              {selectedExplainingClip.viral_reason || 'No scoring summary recorded.'}
            </div>

            {selectedExplainingClip.viral_factors &&
            Object.keys(selectedExplainingClip.viral_factors).length > 0 ? (
              <div className="space-y-2.5 text-xs">
                {[
                  { label: 'Hook Strength', val: selectedExplainingClip.viral_factors.hook_strength },
                  { label: 'Conversational Pacing', val: selectedExplainingClip.viral_factors.pacing_score },
                  { label: 'Emotional Charge', val: selectedExplainingClip.viral_factors.emotional_charge },
                  { label: 'Engagement Density', val: selectedExplainingClip.viral_factors.engagement_density },
                ].map(
                  (item) =>
                    typeof item.val === 'number' && (
                      <div key={item.label} className="space-y-1">
                        <div className="flex justify-between text-[#777787]">
                          <span>{item.label}</span>
                          <span className="font-semibold text-[#171721] tabular-nums">
                            {item.val}/100
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#F7F7FA] overflow-hidden">
                          <div
                            className="h-full bg-[#8057F5] rounded-full"
                            style={{ width: `${item.val}%` }}
                          />
                        </div>
                      </div>
                    )
                )}
              </div>
            ) : (
              <p className="text-[11px] text-[#777787]">
                Detailed sub-factor telemetry was not saved for this clip.
              </p>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedExplainingClip(null)}
                className="px-4 py-2 bg-[#171721] text-white rounded-[10px] text-xs font-medium hover:bg-[#2A2A3B]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
