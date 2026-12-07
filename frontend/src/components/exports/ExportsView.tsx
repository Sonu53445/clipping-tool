import React, { useMemo, useState } from 'react';
import {
  Download,
  Film,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Ban,
  Archive,
  Search,
} from 'lucide-react';
import { Clip, LiveStream, Project } from '../../types';
import { api } from '../../services/api';

interface ExportsViewProps {
  projects: Project[];
  streams: LiveStream[];
  streamClipsMap: Record<string, Clip[]>;
}

type ExportStatusType = 'completed' | 'processing' | 'failed' | 'unavailable';

interface ExportEntry {
  id: string;
  clip: Clip;
  projectName: string;
  filename: string;
  variantLabel: string;
  variantKey: 'viral' | 'reaction' | 'combined';
  resolution: string;
  format: string;
  exportDate: string;
  status: ExportStatusType;
  downloadUrl?: string | null;
}

const getPixelResolution = (clip: Clip): string => {
  const is720 = clip.resolution === '720p';
  if (clip.aspect_ratio === '1:1') return is720 ? '720 × 720 (HD)' : '1080 × 1080 (Full HD)';
  if (clip.aspect_ratio === '16:9') return is720 ? '1280 × 720 (HD)' : '1920 × 1080 (Full HD)';
  return is720 ? '720 × 1280 (HD)' : '1080 × 1920 (Full HD)';
};

const extractFilename = (url?: string | null, fallbackSlug?: string): string => {
  if (url) {
    const clean = url.split('?')[0];
    const parts = clean.split('/');
    const last = parts[parts.length - 1];
    if (last && last.includes('.')) return last;
  }
  return `${fallbackSlug || 'shortify_clip'}.mp4`;
};

export const ExportsView: React.FC<ExportsViewProps> = ({
  projects,
  streams,
  streamClipsMap,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ExportStatusType>('all');

  const exportRows = useMemo<ExportEntry[]>(() => {
    const rows: ExportEntry[] = [];
    const seenClipIds = new Set<string>();

    const pushClipRows = (clip: Clip, parentName: string, parentStatus: string) => {
      if (seenClipIds.has(clip.id)) return;
      seenClipIds.add(clip.id);

      const baseSlug = clip.title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
      const dateStr = clip.updated_at || clip.created_at;

      const deriveStatus = (url?: string | null): ExportStatusType => {
        if (clip.status === 'rendering' || parentStatus === 'processing') return 'processing';
        if (parentStatus === 'failed' && !url) return 'failed';
        if (url) return 'completed';
        return 'unavailable';
      };

      if (clip.has_facecam) {
        const variants: Array<{
          key: 'viral' | 'reaction' | 'combined';
          label: string;
          url?: string | null;
        }> = [
          { key: 'combined', label: `Combined (${(clip.reaction_layout || 'top_bottom').replace('_', '/')})`, url: clip.combined_video_url },
          { key: 'viral', label: 'Viral Gameplay', url: clip.viral_video_url || clip.video_url },
          { key: 'reaction', label: 'Streamer Reaction', url: clip.reaction_video_url },
        ];

        variants.forEach((v) => {
          rows.push({
            id: `${clip.id}_${v.key}`,
            clip,
            projectName: parentName,
            filename: extractFilename(v.url, `${baseSlug}_${v.key}`),
            variantLabel: v.label,
            variantKey: v.key,
            resolution: getPixelResolution(clip),
            format: 'MP4 (H.264)',
            exportDate: dateStr,
            status: deriveStatus(v.url),
            downloadUrl: v.url,
          });
        });
      } else {
        const url = clip.video_url || clip.viral_video_url;
        rows.push({
          id: clip.id,
          clip,
          projectName: parentName,
          filename: extractFilename(url, baseSlug),
          variantLabel: `${clip.aspect_ratio} Clip`,
          variantKey: 'viral',
          resolution: getPixelResolution(clip),
          format: 'MP4 (H.264)',
          exportDate: dateStr,
          status: deriveStatus(url),
          downloadUrl: url,
        });
      }
    };

    projects.forEach((p) => {
      (p.clips || []).forEach((c) => pushClipRows(c, p.name, p.status));
    });

    streams.forEach((s) => {
      (streamClipsMap[s.id] || []).forEach((c) =>
        pushClipRows(c, `${s.title} (${s.platform})`, 'completed')
      );
    });

    return rows.sort(
      (a, b) => new Date(b.exportDate).getTime() - new Date(a.exportDate).getTime()
    );
  }, [projects, streams, streamClipsMap]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exportRows.filter((row) => {
      const matchesQ =
        !q ||
        row.filename.toLowerCase().includes(q) ||
        row.clip.title.toLowerCase().includes(q) ||
        row.projectName.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || row.status === statusFilter;
      return matchesQ && matchesStatus;
    });
  }, [exportRows, searchQuery, statusFilter]);

  const projectsWithExports = useMemo(
    () =>
      projects.filter(
        (p) =>
          p.status === 'completed' &&
          (p.clips || []).some((c) => Boolean(c.video_url || c.viral_video_url || c.combined_video_url))
      ),
    [projects]
  );

  const handleDownloadRow = (row: ExportEntry) => {
    if (row.downloadUrl) {
      const a = document.createElement('a');
      a.href = row.downloadUrl;
      a.download = row.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#171721]">Exports</h1>
          <p className="text-sm text-[#777787] mt-1">
            Download individual rendered MP4 variants or export complete project ZIP archives.
          </p>
        </div>

        <span className="text-xs font-medium text-[#777787] bg-white border border-[#E8E7EF] px-3 py-1.5 rounded-[9px] tabular-nums self-start sm:self-auto">
          {filtered.length} export file{filtered.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Batch ZIP Downloads */}
      {projectsWithExports.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E8E7EF] shadow-subtle p-4 space-y-3">
          <div className="text-xs font-semibold text-[#171721]">Batch Project Archives (.ZIP)</div>
          <div className="flex flex-wrap gap-2.5">
            {projectsWithExports.map((p) => (
              <a
                key={p.id}
                href={api.getProjectZipUrl(p.id)}
                download={`Shortify_${p.name.replace(/[^a-z0-9]/gi, '_')}.zip`}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-[10px] border border-[#E8E7EF] bg-[#F7F7FA] hover:bg-[#F3EEFF] hover:border-[#8057F5]/40 text-xs font-medium text-[#171721] transition-colors"
              >
                <Archive className="w-3.5 h-3.5 text-[#8057F5]" />
                <span className="truncate max-w-[200px]">{p.name}</span>
                <span className="text-[10px] text-[#777787]">({p.clips.length})</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Search & Status Filter */}
      <div className="bg-white rounded-2xl border border-[#E8E7EF] p-3.5 shadow-subtle flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#777787] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by filename, clip title, or project..."
            className="w-full pl-9 pr-3 py-2 rounded-[9px] border border-[#E8E7EF] bg-[#F7F7FA] text-xs text-[#171721] placeholder:text-[#777787] focus:outline-none focus:bg-white focus:border-[#8057F5]"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ExportStatusType)}
          className="px-3 py-2 rounded-[9px] border border-[#E8E7EF] bg-white text-xs text-[#171721] focus:outline-none focus:border-[#8057F5]"
        >
          <option value="all">All Statuses</option>
          <option value="completed">Completed</option>
          <option value="processing">Processing</option>
          <option value="failed">Failed</option>
          <option value="unavailable">Download Unavailable</option>
        </select>
      </div>

      {/* Export History Table */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E8E7EF] p-12 text-center max-w-md mx-auto">
          <Download className="w-10 h-10 text-[#777787] opacity-40 mx-auto mb-3" />
          <h3 className="font-heading text-sm font-semibold text-[#171721]">No exports found</h3>
          <p className="text-xs text-[#777787] mt-1">
            Rendered MP4 outputs from your projects and streams will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E8E7EF] shadow-card overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[#E8E7EF] text-[11px] font-semibold uppercase tracking-wider text-[#777787]">
                <th className="py-3 px-4">Clip & File</th>
                <th className="py-3 px-4">Variant</th>
                <th className="py-3 px-4">Resolution</th>
                <th className="py-3 px-4">Format</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E7EF] text-xs">
              {filtered.map((row) => (
                <tr key={row.id} className="hover:bg-[#F7F7FA]/60 transition-colors">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-12 rounded-lg bg-[#11121A] overflow-hidden shrink-0 border border-[#E8E7EF] flex items-center justify-center">
                        {row.clip.thumbnail_url ? (
                          <img
                            src={row.clip.thumbnail_url}
                            alt={row.clip.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Film className="w-4 h-4 text-[#777787]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[#171721] truncate max-w-[240px]">
                          {row.filename}
                        </div>
                        <div className="text-[11px] text-[#777787] truncate max-w-[240px]">
                          {row.clip.title} • {row.projectName}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-4 text-[#171721] font-medium">{row.variantLabel}</td>
                  <td className="py-3 px-4 text-[#777787] tabular-nums">{row.resolution}</td>
                  <td className="py-3 px-4 text-[#777787] font-mono text-[11px]">{row.format}</td>
                  <td className="py-3 px-4 text-[#777787] tabular-nums">
                    {new Date(row.exportDate).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </td>

                  <td className="py-3 px-4">
                    {row.status === 'completed' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#22C55E] bg-[#22C55E]/10 px-2.5 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" />
                        Completed
                      </span>
                    )}
                    {row.status === 'processing' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8057F5] bg-[#F3EEFF] px-2.5 py-0.5 rounded-full">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Processing
                      </span>
                    )}
                    {row.status === 'failed' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#EF4444] bg-[#EF4444]/10 px-2.5 py-0.5 rounded-full">
                        <AlertCircle className="w-3 h-3" />
                        Failed
                      </span>
                    )}
                    {row.status === 'unavailable' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#777787] bg-[#F7F7FA] px-2.5 py-0.5 rounded-full">
                        <Ban className="w-3 h-3" />
                        Unavailable
                      </span>
                    )}
                  </td>

                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      disabled={row.status !== 'completed' || !row.downloadUrl}
                      onClick={() => handleDownloadRow(row)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] text-xs font-medium transition-colors ${
                        row.status === 'completed' && row.downloadUrl
                          ? 'bg-[#8057F5] hover:bg-[#6F44EB] text-white'
                          : 'bg-[#F7F7FA] text-[#777787] border border-[#E8E7EF] cursor-not-allowed'
                      }`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
