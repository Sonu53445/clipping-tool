import React, { useState, useMemo } from 'react';
import {
  Search,
  Film,
  Play,
  Edit3,
  Download,
  Trash2,
  Sparkles,
  CheckCircle2,
  Clock,
  Layers,
} from 'lucide-react';
import { AspectRatio, Clip, LiveStream, Project } from '../../types';
import { ClipPreviewModal } from '../common/ClipPreviewModal';
import { ConfirmDialog } from '../common/ConfirmDialog';

export interface EnrichedClipEntry {
  clip: Clip;
  parentProject: Project;
  parentName: string;
  category: string;
  isLiveStream: boolean;
}

interface AllClipsViewProps {
  projects: Project[];
  streams: LiveStream[];
  streamClipsMap: Record<string, Clip[]>;
  onOpenEditor: (clip: Clip, parentProject: Project, isLiveStream: boolean) => void;
  onDeleteClip: (clip: Clip) => Promise<void> | void;
  onClipUpdated: (updated: Clip) => void;
  onCreateNew: () => void;
}

export const AllClipsView: React.FC<AllClipsViewProps> = ({
  projects,
  streams,
  streamClipsMap,
  onOpenEditor,
  onDeleteClip,
  onClipUpdated,
  onCreateNew,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [ratioFilter, setRatioFilter] = useState<'all' | AspectRatio>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'exported' | 'ready' | 'rendering'>('all');
  const [facecamOnly, setFacecamOnly] = useState(false);
  const [previewClip, setPreviewClip] = useState<Clip | null>(null);
  const [clipToDelete, setClipToDelete] = useState<EnrichedClipEntry | null>(null);

  // Deduplicate clips strictly by unique clip.id across projects & streams
  const entries = useMemo<EnrichedClipEntry[]>(() => {
    const map = new Map<string, EnrichedClipEntry>();

    projects.forEach((proj) => {
      (proj.clips || []).forEach((clip) => {
        if (!map.has(clip.id)) {
          map.set(clip.id, {
            clip,
            parentProject: proj,
            parentName: proj.name,
            category: proj.settings?.category || 'General',
            isLiveStream: false,
          });
        }
      });
    });

    streams.forEach((stream) => {
      const clips = streamClipsMap[stream.id] || [];
      if (clips.length === 0) return;
      const syntheticProject: Project = {
        id: stream.id,
        name: stream.title,
        status: 'completed',
        progress: 100,
        stages: [],
        clips,
        created_at: stream.created_at,
        updated_at: stream.created_at,
        settings: {
          name: stream.title,
          source_type: 'youtube',
          mode: 'auto',
          clip_count: clips.length,
          duration_min: 30,
          duration_max: 60,
          aspect_ratios: ['9:16'],
          category: 'Gaming',
          spoken_language: 'auto',
          subtitle_language: 'en',
          caption_style: 'animated',
          youtube_confirm: false,
        },
      };
      clips.forEach((clip) => {
        if (!map.has(clip.id)) {
          map.set(clip.id, {
            clip,
            parentProject: syntheticProject,
            parentName: `${stream.title} (${stream.platform})`,
            category: 'Live Stream',
            isLiveStream: true,
          });
        }
      });
    });

    return Array.from(map.values()).sort(
      (a, b) =>
        new Date(b.clip.created_at).getTime() - new Date(a.clip.created_at).getTime()
    );
  }, [projects, streams, streamClipsMap]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((item) => {
      const matchesSearch =
        !q ||
        item.clip.title.toLowerCase().includes(q) ||
        item.parentName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.clip.transcript_text || '').toLowerCase().includes(q);
      const matchesRatio = ratioFilter === 'all' || item.clip.aspect_ratio === ratioFilter;
      const matchesStatus = statusFilter === 'all' || item.clip.status === statusFilter;
      const matchesFacecam = !facecamOnly || Boolean(item.clip.has_facecam);
      return matchesSearch && matchesRatio && matchesStatus && matchesFacecam;
    });
  }, [entries, searchQuery, ratioFilter, statusFilter, facecamOnly]);

  const handleDownload = (clip: Clip) => {
    const url = clip.combined_video_url || clip.viral_video_url || clip.video_url;
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${clip.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.mp4`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#171721]">All Clips</h1>
          <p className="text-sm text-[#777787] mt-1">
            Browse, preview, edit, download, or manage generated clips across all projects and live streams.
          </p>
        </div>

        <span className="text-xs font-medium text-[#777787] bg-white border border-[#E8E7EF] px-3 py-1.5 rounded-[9px] tabular-nums self-start sm:self-auto">
          {filtered.length} of {entries.length} clip{entries.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#E8E7EF] p-3.5 shadow-subtle flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#777787] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search clips by title, project, or transcript..."
            className="w-full pl-9 pr-3 py-2 rounded-[9px] border border-[#E8E7EF] bg-[#F7F7FA] text-xs text-[#171721] placeholder:text-[#777787] focus:outline-none focus:bg-white focus:border-[#8057F5]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={ratioFilter}
            onChange={(e) => setRatioFilter(e.target.value as 'all' | AspectRatio)}
            className="px-3 py-2 rounded-[9px] border border-[#E8E7EF] bg-white text-xs text-[#171721] focus:outline-none focus:border-[#8057F5]"
          >
            <option value="all">All Ratios</option>
            <option value="9:16">9:16 Vertical</option>
            <option value="1:1">1:1 Square</option>
            <option value="16:9">16:9 Landscape</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'exported' | 'ready' | 'rendering')}
            className="px-3 py-2 rounded-[9px] border border-[#E8E7EF] bg-white text-xs text-[#171721] focus:outline-none focus:border-[#8057F5]"
          >
            <option value="all">All Export Status</option>
            <option value="exported">Exported</option>
            <option value="ready">Ready</option>
            <option value="rendering">Rendering</option>
          </select>

          <button
            type="button"
            onClick={() => setFacecamOnly((f) => !f)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[9px] border text-xs font-medium transition-colors ${
              facecamOnly
                ? 'border-[#8057F5] bg-[#F3EEFF] text-[#8057F5]'
                : 'border-[#E8E7EF] bg-white text-[#777787] hover:text-[#171721]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Dual Reaction Only</span>
          </button>
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E8E7EF] p-12 text-center max-w-md mx-auto">
          <Film className="w-10 h-10 text-[#777787] opacity-40 mx-auto mb-3" />
          <h3 className="font-heading text-sm font-semibold text-[#171721]">
            {entries.length === 0 ? 'No generated clips yet' : 'No matching clips'}
          </h3>
          <p className="text-xs text-[#777787] mt-1 mb-4">
            {entries.length === 0
              ? 'Process a video project or monitor a live stream to generate your first short clips.'
              : 'Clear filters or try a different search term.'}
          </p>
          {entries.length === 0 && (
            <button
              type="button"
              onClick={onCreateNew}
              className="px-4 py-2 bg-[#8057F5] hover:bg-[#6F44EB] text-white rounded-[10px] text-xs font-semibold transition-colors"
            >
              Start New Project
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((entry) => {
            const { clip, parentProject, parentName, category, isLiveStream } = entry;
            const hasDownload = Boolean(
              clip.combined_video_url || clip.viral_video_url || clip.video_url
            );

            return (
              <div
                key={clip.id}
                className="bg-white rounded-2xl border border-[#E8E7EF] hover:border-[#8057F5]/40 shadow-card hover:shadow-hover transition-all overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {/* Thumbnail */}
                  <div
                    onClick={() => setPreviewClip(clip)}
                    className="relative aspect-[9/16] max-h-56 bg-[#11121A] flex items-center justify-center overflow-hidden cursor-pointer group"
                  >
                    {clip.thumbnail_url ? (
                      <img
                        src={clip.thumbnail_url}
                        alt={clip.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    ) : (
                      <Film className="w-8 h-8 text-[#777787] opacity-50" />
                    )}

                    <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-white text-[#171721] flex items-center justify-center shadow-lg">
                        <Play className="w-4 h-4 ml-0.5 fill-current" />
                      </div>
                    </div>

                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#171721]/85 text-white text-[10px] font-medium">
                      {clip.aspect_ratio}
                    </span>
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-[#171721]/85 text-[#22C55E] text-[10px] font-semibold inline-flex items-center gap-1 tabular-nums">
                      <Sparkles className="w-3 h-3" />
                      {clip.viral_score}
                    </span>
                    <span className="absolute bottom-2.5 right-2.5 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono tabular-nums">
                      {Math.round(clip.duration)}s
                    </span>
                    {clip.has_facecam && (
                      <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded bg-[#8057F5] text-white text-[10px] font-medium">
                        Dual Reaction
                      </span>
                    )}
                  </div>

                  {/* Metadata */}
                  <div className="p-3.5 space-y-2">
                    <h3 className="font-heading text-xs font-semibold text-[#171721] line-clamp-2 leading-snug">
                      {clip.title}
                    </h3>

                    <div className="text-[11px] text-[#777787] truncate" title={parentName}>
                      {parentName}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="px-2 py-0.5 rounded-md bg-[#F7F7FA] border border-[#E8E7EF] text-[10px] font-medium text-[#777787] truncate">
                        {category}
                      </span>

                      {clip.status === 'exported' ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#22C55E]">
                          <CheckCircle2 className="w-3 h-3" />
                          Exported
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#777787] capitalize">
                          <Clock className="w-3 h-3" />
                          {clip.status}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="px-3.5 py-2.5 border-t border-[#E8E7EF] flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreviewClip(clip)}
                    className="px-2.5 py-1.5 rounded-[8px] border border-[#E8E7EF] bg-white hover:bg-[#F7F7FA] text-[#171721] text-[11px] font-medium transition-colors"
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenEditor(clip, parentProject, isLiveStream)}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-[#8057F5] hover:bg-[#6F44EB] text-white text-[11px] font-semibold transition-colors"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    disabled={!hasDownload}
                    onClick={() => handleDownload(clip)}
                    className="p-1.5 rounded-[8px] border border-[#E8E7EF] text-[#171721] hover:bg-[#F7F7FA] disabled:opacity-35 transition-colors"
                    title={hasDownload ? 'Download MP4' : 'Download unavailable'}
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setClipToDelete(entry)}
                    className="p-1.5 rounded-[8px] text-[#777787] hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors"
                    title="Delete clip"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ClipPreviewModal
        clip={previewClip}
        onClose={() => setPreviewClip(null)}
        onOpenEditor={(c) => {
          const entry = entries.find((e) => e.clip.id === c.id);
          if (entry) onOpenEditor(c, entry.parentProject, entry.isLiveStream);
        }}
        onClipUpdated={(updated) => {
          setPreviewClip(updated);
          onClipUpdated(updated);
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(clipToDelete)}
        title="Delete Clip"
        description="Remove this generated clip record permanently from your project library?"
        itemName={clipToDelete?.clip.title}
        confirmLabel="Delete Clip"
        cancelLabel="Cancel"
        destructive
        onCancel={() => setClipToDelete(null)}
        onConfirm={async () => {
          if (clipToDelete) {
            await onDeleteClip(clipToDelete.clip);
            setClipToDelete(null);
          }
        }}
      />
    </div>
  );
};
