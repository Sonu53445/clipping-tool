import React, { useState, useEffect } from 'react';
import {
  X,
  Play,
  Download,
  Edit3,
  Loader2,
  Video,
  Flame,
  User,
  Layers,
  Sparkles,
} from 'lucide-react';
import { Clip } from '../../types';
import { api } from '../../services/api';

interface ClipPreviewModalProps {
  clip: Clip | null;
  onClose: () => void;
  onOpenEditor?: (clip: Clip) => void;
  onClipUpdated?: (updated: Clip) => void;
  initialVariant?: 'viral' | 'reaction' | 'combined';
}

export const ClipPreviewModal: React.FC<ClipPreviewModalProps> = ({
  clip,
  onClose,
  onOpenEditor,
  onClipUpdated,
  initialVariant,
}) => {
  const [variant, setVariant] = useState<'viral' | 'reaction' | 'combined'>(
    initialVariant || (clip?.has_facecam ? 'combined' : 'viral')
  );
  const [switchingLayout, setSwitchingLayout] = useState(false);
  const [layoutError, setLayoutError] = useState<string | null>(null);

  useEffect(() => {
    if (clip) {
      setVariant(
        initialVariant || (clip.has_facecam && clip.combined_video_url ? 'combined' : 'viral')
      );
      setLayoutError(null);
    }
  }, [clip?.id, initialVariant]);

  if (!clip) return null;

  const getVideoUrl = (v: 'viral' | 'reaction' | 'combined') => {
    if (v === 'reaction' && clip.reaction_video_url) return clip.reaction_video_url;
    if (v === 'combined' && clip.combined_video_url) return clip.combined_video_url;
    if (v === 'viral') return clip.viral_video_url || clip.video_url;
    return clip.video_url || clip.viral_video_url;
  };

  const activeUrl = getVideoUrl(variant);
  const hasDual = Boolean(clip.has_facecam || clip.reaction_video_url || clip.combined_video_url);

  const handleLayoutSwitch = async (layout: 'top_bottom' | 'side_by_side' | 'pip') => {
    setSwitchingLayout(true);
    setLayoutError(null);
    try {
      const updated = await api.switchClipLayout(clip.id, layout);
      if (updated && onClipUpdated) {
        onClipUpdated({ ...clip, ...updated });
      }
    } catch (e: any) {
      setLayoutError(e?.message || 'Could not re-render combined layout.');
    } finally {
      setSwitchingLayout(false);
    }
  };

  const handleDownload = (targetVariant: 'viral' | 'reaction' | 'combined') => {
    const directUrl = getVideoUrl(targetVariant);
    if (directUrl) {
      const a = document.createElement('a');
      a.href = directUrl;
      a.download = `${clip.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${targetVariant}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    window.open(api.getClipDownloadUrl(clip.id, targetVariant), '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
      <div className="bg-[#11121A] border border-white/[0.1] rounded-2xl max-w-2xl w-full shadow-dropdown overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-4 py-3.5 bg-[#191A24] border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#8057F5]/20 text-[#A78BFA] flex items-center justify-center shrink-0">
              <Video className="w-4 h-4" />
            </div>
            <h3 className="font-heading text-sm font-semibold text-white truncate">
              {clip.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#777787] hover:text-white hover:bg-white/[0.06] transition-colors"
            aria-label="Close preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dual-Video Variant & Layout Switcher */}
        {hasDual && (
          <div className="px-4 py-2.5 bg-[#191A24]/70 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 bg-[#11121A] p-1 rounded-[10px] border border-white/[0.06] text-xs">
              <button
                type="button"
                onClick={() => setVariant('viral')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] font-medium transition-colors ${
                  variant === 'viral'
                    ? 'bg-[#8057F5] text-white'
                    : 'text-[#777787] hover:text-white'
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>Viral</span>
              </button>
              <button
                type="button"
                onClick={() => setVariant('reaction')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] font-medium transition-colors ${
                  variant === 'reaction'
                    ? 'bg-[#8057F5] text-white'
                    : 'text-[#777787] hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Reaction</span>
              </button>
              <button
                type="button"
                onClick={() => setVariant('combined')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] font-medium transition-colors ${
                  variant === 'combined'
                    ? 'bg-[#8057F5] text-white'
                    : 'text-[#777787] hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Combined</span>
              </button>
            </div>

            {variant === 'combined' && (
              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="text-[#777787]">Layout:</span>
                {(['top_bottom', 'side_by_side', 'pip'] as const).map((lay) => {
                  const active = (clip.reaction_layout || 'top_bottom') === lay;
                  return (
                    <button
                      key={lay}
                      type="button"
                      disabled={switchingLayout}
                      onClick={() => handleLayoutSwitch(lay)}
                      className={`px-2 py-1 rounded-[8px] font-medium transition-colors ${
                        active
                          ? 'bg-[#8057F5] text-white'
                          : 'bg-[#11121A] text-[#777787] hover:text-white border border-white/[0.08]'
                      }`}
                    >
                      {switchingLayout && active ? (
                        <Loader2 className="w-3 h-3 animate-spin inline" />
                      ) : lay === 'top_bottom' ? (
                        'Top & Bottom'
                      ) : lay === 'side_by_side' ? (
                        'Side by Side'
                      ) : (
                        'PiP'
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {layoutError && (
          <div className="px-4 py-2 bg-[#EF4444]/15 border-b border-[#EF4444]/30 text-xs text-[#FCA5A5]">
            {layoutError}
          </div>
        )}

        {/* Viewport */}
        <div className="flex-1 bg-black flex items-center justify-center p-3 min-h-[340px]">
          {activeUrl ? (
            <video
              key={`${activeUrl}-${clip.reaction_layout || ''}`}
              src={activeUrl}
              controls
              autoPlay
              playsInline
              className="max-h-[60vh] max-w-full rounded-xl shadow-lg"
            />
          ) : (
            <div className="text-center p-8 space-y-2.5">
              <Play className="w-10 h-10 text-[#777787] mx-auto opacity-60" />
              <p className="text-xs text-[#777787]">
                Video file unavailable for this preview variant.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-[#191A24] border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 text-[#777787] tabular-nums">
            <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-white font-medium">
              {clip.aspect_ratio}
            </span>
            <span>{Math.round(clip.duration)}s</span>
            <span className="inline-flex items-center gap-1 text-[#22C55E] font-medium">
              <Sparkles className="w-3.5 h-3.5" />
              {clip.viral_score}/100 Score
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenEditor && (
              <button
                type="button"
                onClick={() => {
                  const target = clip;
                  onClose();
                  onOpenEditor(target);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-white/[0.08] hover:bg-white/[0.14] text-white font-medium transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Open in Studio</span>
              </button>
            )}

            {hasDual ? (
              <>
                <button
                  type="button"
                  onClick={() => handleDownload('viral')}
                  disabled={!clip.viral_video_url && !clip.video_url}
                  className="px-2.5 py-1.5 rounded-[9px] bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 text-white font-medium transition-colors"
                >
                  Viral
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload('reaction')}
                  disabled={!clip.reaction_video_url}
                  className="px-2.5 py-1.5 rounded-[9px] bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 text-white font-medium transition-colors"
                >
                  Reaction
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload('combined')}
                  disabled={!clip.combined_video_url && !clip.video_url}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#8057F5] hover:bg-[#6F44EB] disabled:opacity-40 text-white font-medium transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Combined</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleDownload('viral')}
                disabled={!activeUrl}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#8057F5] hover:bg-[#6F44EB] disabled:opacity-40 text-white font-medium transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download MP4</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
