import React from 'react';
import {
  Plus,
  UploadCloud,
  Youtube,
  Film,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Download,
  FolderKanban,
  Sparkles,
  Settings,
  Radio,
  Scissors,
  Sliders,
} from 'lucide-react';
import { Clip, NavTab, Project, SystemSettings } from '../../types';
import { MetricSkeleton, CardSkeleton } from '../common/Skeleton';

interface OverviewDashboardProps {
  projects: Project[];
  streamClips: Clip[];
  isInitialLoading: boolean;
  systemSettings: SystemSettings;
  liveStreamsCount: number;
  onNavigate: (tab: NavTab) => void;
  onStartNewWithSource: (source: 'youtube' | 'upload' | 'live') => void;
  onSelectProject: (project: Project) => void;
  onPreviewClip: (clip: Clip) => void;
}

const formatDuration = (sec?: number): string => {
  if (!sec || sec <= 0) return '—';
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${remMins}m`;
  }
  return `${mins}m ${secs.toString().padStart(2, '0')}s`;
};

const getResolutionText = (clip: Clip): string => {
  const is720 = clip.resolution === '720p';
  if (clip.aspect_ratio === '1:1') return is720 ? '720×720' : '1080×1080';
  if (clip.aspect_ratio === '16:9') return is720 ? '1280×720' : '1920×1080';
  return is720 ? '720×1280' : '1080×1920';
};

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  projects,
  streamClips,
  isInitialLoading,
  systemSettings,
  liveStreamsCount,
  onNavigate,
  onStartNewWithSource,
  onSelectProject,
  onPreviewClip,
}) => {
  const hour = new Date().getHours();
  const timeGreeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const creatorName = systemSettings.creator_name?.trim();

  // Deduplicate clips across projects + live streams by unique ID
  const clipMap = new Map<string, Clip>();
  projects.forEach((p) => (p.clips || []).forEach((c) => clipMap.set(c.id, c)));
  streamClips.forEach((c) => {
    if (!clipMap.has(c.id)) clipMap.set(c.id, c);
  });
  const allClips = Array.from(clipMap.values());

  const completedExports = allClips.filter(
    (c) =>
      c.status === 'exported' &&
      Boolean(c.video_url || c.viral_video_url || c.combined_video_url || c.reaction_video_url)
  );
  const processingCount = projects.filter((p) => p.status === 'processing').length;
  const recentProjects = projects.slice(0, 6);
  const recentExports = completedExports
    .slice()
    .sort((a, b) => new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime())
    .slice(0, 5);

  const handleDownloadClip = (clip: Clip) => {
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#171721]">
            {creatorName ? `${timeGreeting}, ${creatorName}` : `${timeGreeting}, Creator`}
          </h1>
          <p className="text-sm text-[#777787] mt-1">
            Turn long-form videos and livestreams into ready-to-publish vertical shorts.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-[10px] border border-[#E8E7EF] bg-white hover:bg-[#F7F7FA] text-xs font-medium text-[#171721] transition-colors shadow-subtle"
          >
            <Settings className="w-4 h-4 text-[#777787]" />
            <span>Preferences</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('create')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#8057F5] hover:bg-[#6F44EB] text-white text-xs font-semibold shadow-violet transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>New Project</span>
          </button>
        </div>
      </div>

      {/* Overview Statistics */}
      {isInitialLoading ? (
        <MetricSkeleton />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-[#E8E7EF] p-5 shadow-card">
            <div className="flex items-center justify-between text-xs text-[#777787]">
              <span>Total Projects</span>
              <FolderKanban className="w-4 h-4 text-[#8057F5]" />
            </div>
            <div className="font-heading text-2xl font-bold text-[#171721] mt-2 tabular-nums">
              {projects.length}
            </div>
            <div className="text-[11px] text-[#777787] mt-1">Saved in local workspace</div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E8E7EF] p-5 shadow-card">
            <div className="flex items-center justify-between text-xs text-[#777787]">
              <span>Generated Clips</span>
              <Film className="w-4 h-4 text-[#8057F5]" />
            </div>
            <div className="font-heading text-2xl font-bold text-[#171721] mt-2 tabular-nums">
              {allClips.length}
            </div>
            <div className="text-[11px] text-[#777787] mt-1">
              {streamClips.length > 0
                ? `${streamClips.length} mined from live streams`
                : 'Across all projects'}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E8E7EF] p-5 shadow-card">
            <div className="flex items-center justify-between text-xs text-[#777787]">
              <span>Completed Exports</span>
              <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
            </div>
            <div className="font-heading text-2xl font-bold text-[#171721] mt-2 tabular-nums">
              {completedExports.length}
            </div>
            <div className="text-[11px] text-[#777787] mt-1">Ready for MP4 download</div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E8E7EF] p-5 shadow-card">
            <div className="flex items-center justify-between text-xs text-[#777787]">
              <span>Processing Queue</span>
              {processingCount > 0 ? (
                <Loader2 className="w-4 h-4 text-[#8057F5] animate-spin" />
              ) : (
                <Clock className="w-4 h-4 text-[#777787]" />
              )}
            </div>
            <div className="font-heading text-2xl font-bold text-[#171721] mt-2 tabular-nums">
              {processingCount}
            </div>
            <div className="text-[11px] text-[#777787] mt-1">
              {liveStreamsCount > 0
                ? `${liveStreamsCount} live stream active`
                : processingCount > 0
                ? 'Pipeline running'
                : 'Engine idle & ready'}
            </div>
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => onStartNewWithSource('upload')}
          className="group bg-white hover:border-[#8057F5]/50 rounded-2xl border border-[#E8E7EF] p-4 text-left transition-all shadow-subtle hover:shadow-card flex items-center gap-3.5"
        >
          <div className="w-10 h-10 rounded-xl bg-[#F3EEFF] text-[#8057F5] flex items-center justify-center shrink-0">
            <UploadCloud className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-[#171721]">Upload Video</div>
            <div className="text-[11px] text-[#777787] truncate">MP4, MOV, MKV, WEBM</div>
          </div>
          <ArrowUpRight className="w-4 h-4 text-[#777787] group-hover:text-[#8057F5] transition-colors shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onStartNewWithSource('youtube')}
          className="group bg-white hover:border-[#8057F5]/50 rounded-2xl border border-[#E8E7EF] p-4 text-left transition-all shadow-subtle hover:shadow-card flex items-center gap-3.5"
        >
          <div className="w-10 h-10 rounded-xl bg-[#EF4444]/10 text-[#EF4444] flex items-center justify-center shrink-0">
            <Youtube className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-[#171721]">Import YouTube URL</div>
            <div className="text-[11px] text-[#777787] truncate">Inspect & extract highlights</div>
          </div>
          <ArrowUpRight className="w-4 h-4 text-[#777787] group-hover:text-[#8057F5] transition-colors shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onStartNewWithSource('live')}
          className="group bg-white hover:border-[#8057F5]/50 rounded-2xl border border-[#E8E7EF] p-4 text-left transition-all shadow-subtle hover:shadow-card flex items-center gap-3.5"
        >
          <div className="w-10 h-10 rounded-xl bg-[#F59E0B]/10 text-[#F59E0B] flex items-center justify-center shrink-0">
            <Radio className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-[#171721]">Live Stream Sources</div>
            <div className="text-[11px] text-[#777787] truncate">YouTube, Twitch, RTMP, FB</div>
          </div>
          <ArrowUpRight className="w-4 h-4 text-[#777787] group-hover:text-[#8057F5] transition-colors shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('clips')}
          className="group bg-white hover:border-[#8057F5]/50 rounded-2xl border border-[#E8E7EF] p-4 text-left transition-all shadow-subtle hover:shadow-card flex items-center gap-3.5"
        >
          <div className="w-10 h-10 rounded-xl bg-[#22C55E]/10 text-[#22C55E] flex items-center justify-center shrink-0">
            <Film className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-[#171721]">View All Clips</div>
            <div className="text-[11px] text-[#777787] truncate">
              {allClips.length} clip{allClips.length === 1 ? '' : 's'} in library
            </div>
          </div>
          <ArrowUpRight className="w-4 h-4 text-[#777787] group-hover:text-[#8057F5] transition-colors shrink-0" />
        </button>
      </div>

      {/* Empty First-Time Experience OR Recent Projects & Exports */}
      {isInitialLoading ? (
        <CardSkeleton count={3} />
      ) : projects.length === 0 && allClips.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E8E7EF] shadow-card p-8 sm:p-12">
          <div className="max-w-2xl mx-auto text-center space-y-6">
            <div className="w-14 h-14 rounded-2xl bg-[#F3EEFF] text-[#8057F5] flex items-center justify-center mx-auto">
              <Sparkles className="w-7 h-7" />
            </div>

            <div className="space-y-2">
              <h2 className="font-heading text-xl sm:text-2xl font-bold text-[#171721]">
                Create your first viral short clip
              </h2>
              <p className="text-sm text-[#777787] leading-relaxed">
                Import a YouTube link, drop a local video file, or connect a live broadcast.
                Shortify transcribes speech locally, detects peak reactions, crops to 9:16,
                and renders studio-ready clips.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left pt-2">
              <div className="p-3.5 rounded-xl bg-[#F7F7FA] border border-[#E8E7EF]">
                <UploadCloud className="w-4 h-4 text-[#8057F5] mb-2" />
                <div className="text-xs font-semibold text-[#171721]">1. Import Footage</div>
                <p className="text-[11px] text-[#777787] mt-0.5">
                  Local MP4/MOV/MKV, YouTube URL, or live stream feed.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7F7FA] border border-[#E8E7EF]">
                <Scissors className="w-4 h-4 text-[#8057F5] mb-2" />
                <div className="text-xs font-semibold text-[#171721]">2. AI Highlight & Facecam</div>
                <p className="text-[11px] text-[#777787] mt-0.5">
                  Multimodal hook scoring, speaker centering & dual reaction capture.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7F7FA] border border-[#E8E7EF]">
                <Sliders className="w-4 h-4 text-[#8057F5] mb-2" />
                <div className="text-xs font-semibold text-[#171721]">3. Edit & Export</div>
                <p className="text-[11px] text-[#777787] mt-0.5">
                  Refine captions, reaction layout & trim points in the dark studio.
                </p>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('create')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-[10px] bg-[#8057F5] hover:bg-[#6F44EB] text-white text-sm font-semibold shadow-violet transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Start Your First Project</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('help')}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-[10px] border border-[#E8E7EF] bg-white hover:bg-[#F7F7FA] text-xs font-medium text-[#171721] transition-colors"
              >
                <span>Read Workflow Guide</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Recent Projects */}
          <div className="xl:col-span-8 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-base font-semibold text-[#171721]">
                Recent Projects
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="text-xs font-medium text-[#8057F5] hover:text-[#6F44EB] inline-flex items-center gap-1"
              >
                <span>See all ({projects.length})</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentProjects.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E8E7EF] p-8 text-center">
                <p className="text-sm font-medium text-[#171721]">No video projects yet</p>
                <p className="text-xs text-[#777787] mt-1 mb-4">
                  Start a new project from a video file or YouTube URL.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('create')}
                  className="px-4 py-2 rounded-[10px] bg-[#8057F5] text-white text-xs font-semibold"
                >
                  New Project
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {recentProjects.map((proj) => {
                  const thumb =
                    proj.clips?.find((c) => c.thumbnail_url)?.thumbnail_url ||
                    proj.settings?.source_thumbnail;
                  const clipCount = proj.clips?.length || 0;
                  const origDur =
                    proj.duration ||
                    proj.settings?.source_duration_sec ||
                    (proj.clips?.length
                      ? Math.max(...proj.clips.map((c) => c.end_time || 0))
                      : 0);

                  return (
                    <div
                      key={proj.id}
                      onClick={() => onSelectProject(proj)}
                      className="group bg-white rounded-2xl border border-[#E8E7EF] hover:border-[#8057F5]/40 shadow-card hover:shadow-hover transition-all overflow-hidden cursor-pointer flex flex-col justify-between"
                    >
                      <div>
                        <div className="relative aspect-video bg-[#11121A] overflow-hidden">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={proj.name}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center text-[#777787] gap-1.5">
                              <Film className="w-6 h-6 opacity-50" />
                              <span className="text-[10px] font-medium uppercase tracking-wider">
                                {proj.settings?.source_type === 'youtube' ? 'YouTube' : 'Local Video'}
                              </span>
                            </div>
                          )}

                          <div className="absolute top-2.5 right-2.5">
                            {proj.status === 'completed' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#22C55E] text-white">
                                <CheckCircle2 className="w-3 h-3" />
                                Ready
                              </span>
                            )}
                            {proj.status === 'processing' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#8057F5] text-white">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                {proj.progress}%
                              </span>
                            )}
                            {proj.status === 'failed' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#EF4444] text-white">
                                <AlertCircle className="w-3 h-3" />
                                Failed
                              </span>
                            )}
                            {(proj.status === 'cancelled' || proj.status === 'draft') && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#171721]/80 text-white capitalize">
                                {proj.status}
                              </span>
                            )}
                          </div>

                          {origDur > 0 && (
                            <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-medium tabular-nums">
                              {formatDuration(origDur)}
                            </span>
                          )}
                        </div>

                        <div className="p-4">
                          <h3 className="font-heading text-sm font-semibold text-[#171721] line-clamp-1 group-hover:text-[#8057F5] transition-colors">
                            {proj.name}
                          </h3>
                          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#777787]">
                            <span>
                              {clipCount} {clipCount === 1 ? 'clip' : 'clips'}
                            </span>
                            <span>•</span>
                            <span className="truncate">{proj.settings?.category || 'General'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="px-4 py-2.5 border-t border-[#E8E7EF] flex items-center justify-between text-[11px] text-[#777787]">
                        <span>
                          {new Date(proj.created_at).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                        <span className="font-medium text-[#171721] group-hover:text-[#8057F5] inline-flex items-center gap-1 transition-colors">
                          Open Project
                          <ArrowUpRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Exports */}
          <div className="xl:col-span-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-base font-semibold text-[#171721]">
                Recent Exports
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('exports')}
                className="text-xs font-medium text-[#8057F5] hover:text-[#6F44EB] inline-flex items-center gap-1"
              >
                <span>All exports</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-[#E8E7EF] shadow-card divide-y divide-[#E8E7EF]">
              {recentExports.length === 0 ? (
                <div className="p-8 text-center">
                  <Download className="w-8 h-8 text-[#777787] opacity-40 mx-auto mb-2.5" />
                  <p className="text-xs font-medium text-[#171721]">No exports yet</p>
                  <p className="text-[11px] text-[#777787] mt-1">
                    Rendered clips ready for download will appear here.
                  </p>
                </div>
              ) : (
                recentExports.map((clip) => (
                  <div
                    key={clip.id}
                    className="p-3.5 flex items-center gap-3 hover:bg-[#F7F7FA]/60 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onPreviewClip(clip)}
                      className="w-11 h-14 rounded-lg bg-[#11121A] overflow-hidden shrink-0 border border-[#E8E7EF] flex items-center justify-center"
                      title="Preview exported clip"
                    >
                      {clip.thumbnail_url ? (
                        <img
                          src={clip.thumbnail_url}
                          alt={clip.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Film className="w-4 h-4 text-[#777787]" />
                      )}
                    </button>

                    <div className="flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => onPreviewClip(clip)}
                        className="text-xs font-semibold text-[#171721] hover:text-[#8057F5] truncate block text-left w-full"
                      >
                        {clip.title}
                      </button>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-[#777787] tabular-nums">
                        <span>{getResolutionText(clip)}</span>
                        <span>•</span>
                        <span className="text-[#22C55E] font-medium">Completed</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDownloadClip(clip)}
                      className="p-2 rounded-[9px] border border-[#E8E7EF] bg-white hover:bg-[#F7F7FA] text-[#171721] transition-colors shrink-0"
                      title="Download MP4"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
