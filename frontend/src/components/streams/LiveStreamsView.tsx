import React, { useState, useEffect } from 'react';
import {
  Radio,
  Plus,
  StopCircle,
  Play,
  Download,
  Loader2,
  Flame,
  User,
  Layers,
  Eye,
  X,
  ArrowLeft,
  Sliders,
  AlertCircle,
} from 'lucide-react';
import { api } from '../../services/api';
import { LiveStream, Clip } from '../../types';
import { ClipPreviewModal } from '../common/ClipPreviewModal';

interface LiveStreamsViewProps {
  onBack: () => void;
  onOpenEditor?: (clip: Clip) => void;
  embedded?: boolean;
}

export const LiveStreamsView: React.FC<LiveStreamsViewProps> = ({
  onBack,
  onOpenEditor,
  embedded = false,
}) => {
  const [streams, setStreams] = useState<LiveStream[]>([]);
  const [selectedStreamId, setSelectedStreamId] = useState<string | null>(null);
  const [streamClips, setStreamClips] = useState<Clip[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [previewingClip, setPreviewingClip] = useState<Clip | null>(null);
  const [clipVariants, setClipVariants] = useState<Record<string, 'viral' | 'reaction' | 'combined'>>({});
  const [switchingLayoutClipId, setSwitchingLayoutClipId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Form state
  const [newTitle, setNewTitle] = useState('');
  const [newPlatform, setNewPlatform] = useState('YouTube Live');
  const [newUrl, setNewUrl] = useState('');
  const [newChannel, setNewChannel] = useState('');
  const [newDuration, setNewDuration] = useState(60);
  const [newAspectRatio, setNewAspectRatio] = useState<'9:16' | '1:1' | '16:9'>('9:16');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    loadStreams();
    const interval = setInterval(loadStreams, 4000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (selectedStreamId) {
      loadStreamClips(selectedStreamId);
      const clipInterval = setInterval(() => loadStreamClips(selectedStreamId), 5000);
      return () => clearInterval(clipInterval);
    }
  }, [selectedStreamId]);

  const loadStreams = async () => {
    try {
      const list = await api.getLiveStreams();
      setStreams(list);
      if (!selectedStreamId && list.length > 0) {
        setSelectedStreamId(list[0].id);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const loadStreamClips = async (streamId: string) => {
    try {
      const clips = await api.getStreamClips(streamId);
      setStreamClips(clips);
    } catch (e) {
      console.error(e);
    }
  };

  const getEffectiveVideoUrl = (clip: Clip, variant?: 'viral' | 'reaction' | 'combined') => {
    const v = variant || clipVariants[clip.id] || (clip.has_facecam ? 'combined' : 'viral');
    if (v === 'reaction' && clip.reaction_video_url) return clip.reaction_video_url;
    if (v === 'combined' && clip.combined_video_url) return clip.combined_video_url;
    return clip.viral_video_url || clip.video_url;
  };

  const handleSwitchLayout = async (clip: Clip, layout: 'top_bottom' | 'side_by_side' | 'pip') => {
    setActionError(null);
    setSwitchingLayoutClipId(clip.id);
    try {
      const updated = await api.switchClipLayout(clip.id, layout);
      if (updated) {
        setStreamClips((prev) => prev.map((c) => (c.id === clip.id ? { ...c, ...updated } : c)));
        if (previewingClip?.id === clip.id) {
          setPreviewingClip({ ...previewingClip, ...updated });
        }
      }
    } catch (err: any) {
      setActionError(err.message || 'Could not switch reaction layout.');
    } finally {
      setSwitchingLayoutClipId(null);
    }
  };

  const handleDownloadVariant = (clip: Clip, variant: 'viral' | 'reaction' | 'combined') => {
    const url = getEffectiveVideoUrl(clip, variant);
    if (url) {
      const a = document.createElement('a');
      a.href = url;
      a.download = `${clip.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${variant}_HD.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else {
      window.open(api.getClipDownloadUrl(clip.id, variant), '_blank');
    }
  };

  const handleStartStream = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newUrl.trim()) {
      setErrorMsg('Please enter both a stream title and stream URL.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.startLiveStream({
        title: newTitle.trim(),
        platform: newPlatform,
        stream_url: newUrl.trim(),
        channel_name: newChannel.trim() || 'Creator',
        segment_duration: newDuration,
        aspect_ratio: newAspectRatio,
      });
      setIsModalOpen(false);
      setNewTitle('');
      setNewUrl('');
      setNewChannel('');
      await loadStreams();
      if (res?.stream_id) {
        setSelectedStreamId(res.stream_id);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to start live stream monitoring.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStopStream = async (streamId: string) => {
    await api.stopLiveStream(streamId);
    await loadStreams();
  };

  const activeStream = streams.find((s) => s.id === selectedStreamId);

  const getUrlPlaceholder = () => {
    switch (newPlatform) {
      case 'Local Stream Test':
        return 'data/uploads/test_2min.mp4';
      case 'Twitch':
        return 'https://twitch.tv/channelname';
      case 'RTMP':
        return 'rtmp://live.example.com/app/streamkey';
      case 'Facebook Live':
        return 'https://facebook.com/page/live/...';
      case 'Instagram Live':
        return 'https://instagram.com/username/live';
      default:
        return 'https://youtube.com/live/...';
    }
  };

  return (
    <div className={`${embedded ? 'space-y-5' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6'} animate-fadeIn`}>
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#E8E7EF] shadow-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          {!embedded && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#777787] hover:text-[#171721] mb-2 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Workspace</span>
            </button>
          )}
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-heading text-lg font-bold text-[#171721]">
              Live Sources & Highlight Miner
            </h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#F3EEFF] text-[#8057F5]">
              <Radio className="w-3 h-3" />
              HD Rolling Segments
            </span>
          </div>
          <p className="text-xs text-[#777787] mt-1">
            Monitor YouTube Live, Twitch, RTMP, Facebook Live, or Instagram Live streams and auto-extract 1080p viral + reaction clips.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#8057F5] hover:bg-[#6F44EB] text-white text-xs font-semibold shadow-violet transition-colors shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Live Stream</span>
        </button>
      </div>

      {actionError && (
        <div className="p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/25 text-xs text-[#EF4444] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Monitored Streams List */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#777787]">
              Monitored Streams ({streams.length})
            </h3>
          </div>

          {streams.length === 0 ? (
            <div className="p-8 text-center bg-white rounded-2xl border border-dashed border-[#E8E7EF]">
              <div className="w-10 h-10 rounded-xl bg-[#F3EEFF] text-[#8057F5] flex items-center justify-center mx-auto mb-3">
                <Radio className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-[#171721]">No live monitors running</p>
              <p className="text-[11px] text-[#777787] mt-1 mb-4 leading-relaxed">
                Connect YouTube Live, Twitch, RTMP, Facebook Live, or Instagram Live to capture highlights continuously.
              </p>
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="px-3.5 py-2 rounded-[9px] bg-[#8057F5] hover:bg-[#6F44EB] text-white text-xs font-semibold transition-colors"
              >
                Connect Live Source
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {streams.map((stream) => {
                const isSelected = stream.id === selectedStreamId;
                const isLive = stream.status === 'live';
                const isReconnecting = stream.status === 'reconnecting';

                return (
                  <div
                    key={stream.id}
                    onClick={() => setSelectedStreamId(stream.id)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-white border-[#8057F5] shadow-card ring-1 ring-[#8057F5]/20'
                        : 'bg-white border-[#E8E7EF] hover:border-[#A78BFA]/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#F7F7FA] border border-[#E8E7EF] text-[#171721]">
                            {stream.platform}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase ${
                              isLive
                                ? 'bg-[#EF4444]/10 text-[#EF4444]'
                                : isReconnecting
                                ? 'bg-[#F59E0B]/15 text-[#F59E0B]'
                                : 'bg-[#F7F7FA] text-[#777787]'
                            }`}
                          >
                            {isLive && <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444] animate-pulse" />}
                            {stream.status}
                          </span>
                        </div>
                        <h4 className="font-heading font-semibold text-sm text-[#171721] mt-2 line-clamp-1">
                          {stream.title}
                        </h4>
                        <p className="text-[11px] text-[#777787] mt-0.5">
                          {stream.channel_name || 'Creator'}
                        </p>
                      </div>

                      {isLive && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStopStream(stream.id);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#EF4444] bg-[#EF4444]/10 hover:bg-[#EF4444]/15 rounded-lg transition-colors shrink-0"
                        >
                          <StopCircle className="w-3.5 h-3.5" />
                          <span>Stop</span>
                        </button>
                      )}
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-[#E8E7EF] flex items-center justify-between text-[11px] text-[#777787] tabular-nums">
                      <span>
                        Segments: <strong className="text-[#171721]">{stream.segments_recorded || 0}</strong>
                      </span>
                      <span>
                        Mined Clips: <strong className="text-[#8057F5]">{stream.clips_generated || 0}</strong>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Mined Clips Gallery */}
        <div className="lg:col-span-8 space-y-5">
          {activeStream ? (
            <>
              {/* Active Stream Summary Banner */}
              <div className="p-5 rounded-2xl bg-[#11121A] text-white border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-white/10 text-white font-medium">
                      {activeStream.platform}
                    </span>
                    <span className="text-[#A78BFA] font-medium">{activeStream.channel_name}</span>
                  </div>
                  <h3 className="font-heading text-base font-bold text-white mt-1.5 truncate">
                    {activeStream.title}
                  </h3>
                  <p className="text-[11px] text-[#777787] mt-0.5 font-mono truncate">
                    Output: {activeStream.output_folder}/clips
                  </p>
                </div>

                <div className="flex items-center gap-4 bg-[#191A24] px-4 py-2.5 rounded-xl border border-white/[0.08] shrink-0">
                  <div className="text-center">
                    <span className="text-[10px] uppercase tracking-wider text-[#777787] block">
                      Mined
                    </span>
                    <span className="font-heading text-lg font-bold text-white tabular-nums">
                      {streamClips.length}
                    </span>
                  </div>
                  <div className="h-6 w-px bg-white/10" />
                  <div className="text-center">
                    <span className="text-[10px] uppercase tracking-wider text-[#777787] block">
                      Status
                    </span>
                    <span className="text-xs font-semibold uppercase text-[#22C55E]">
                      {activeStream.status}
                    </span>
                  </div>
                </div>
              </div>

              {streamClips.length === 0 ? (
                <div className="p-10 text-center bg-white rounded-2xl border border-[#E8E7EF]">
                  <Loader2 className="w-7 h-7 text-[#8057F5] animate-spin mx-auto mb-2.5" />
                  <p className="text-sm font-semibold text-[#171721]">
                    Monitoring stream for highlight moments...
                  </p>
                  <p className="text-xs text-[#777787] mt-1 max-w-md mx-auto">
                    Shortify ingests rolling 60–90s stream segments, detects facial/audio peaks, and exports 1080p viral + reaction clips here automatically.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {streamClips.map((clip) => {
                    const activeVariant =
                      clipVariants[clip.id] || (clip.has_facecam ? 'combined' : 'viral');
                    const currentVideoUrl = getEffectiveVideoUrl(clip, activeVariant);
                    const isCombined = activeVariant === 'combined';
                    const isSwitching = switchingLayoutClipId === clip.id;

                    return (
                      <div
                        key={clip.id}
                        className="bg-white rounded-2xl border border-[#E8E7EF] shadow-card overflow-hidden flex flex-col justify-between"
                      >
                        {/* Variant Tabs */}
                        <div className="p-2.5 bg-[#F7F7FA] border-b border-[#E8E7EF] flex items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1">
                            {(
                              [
                                { id: 'viral', label: 'Viral', icon: Flame },
                                { id: 'reaction', label: 'Reaction', icon: User },
                                { id: 'combined', label: 'Combined', icon: Layers },
                              ] as const
                            ).map((tab) => {
                              const Icon = tab.icon;
                              return (
                                <button
                                  key={tab.id}
                                  type="button"
                                  onClick={() =>
                                    setClipVariants((prev) => ({ ...prev, [clip.id]: tab.id }))
                                  }
                                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg transition-colors ${
                                    activeVariant === tab.id
                                      ? 'bg-[#8057F5] text-white'
                                      : 'text-[#777787] hover:text-[#171721]'
                                  }`}
                                >
                                  <Icon className="w-3 h-3" />
                                  <span>{tab.label}</span>
                                </button>
                              );
                            })}
                          </div>
                          <span className="text-[10px] font-semibold text-[#22C55E] bg-[#22C55E]/10 px-2 py-0.5 rounded">
                            1080p
                          </span>
                        </div>

                        {isCombined && (
                          <div className="px-3 py-1.5 bg-[#F3EEFF]/60 border-b border-[#E8E7EF] flex items-center justify-between text-[11px]">
                            <span className="text-[#8057F5] font-medium">Layout:</span>
                            <div className="flex items-center gap-1">
                              {(['top_bottom', 'side_by_side', 'pip'] as const).map((l) => (
                                <button
                                  key={l}
                                  type="button"
                                  disabled={isSwitching}
                                  onClick={() => handleSwitchLayout(clip, l)}
                                  className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                                    (clip.reaction_layout || 'top_bottom') === l
                                      ? 'bg-[#8057F5] text-white'
                                      : 'bg-white text-[#777787] border border-[#E8E7EF]'
                                  }`}
                                >
                                  {isSwitching && (clip.reaction_layout || 'top_bottom') === l ? (
                                    <Loader2 className="w-2.5 h-2.5 animate-spin inline" />
                                  ) : l === 'top_bottom' ? (
                                    'Top/Bot'
                                  ) : l === 'side_by_side' ? (
                                    'Split'
                                  ) : (
                                    'PiP'
                                  )}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div
                          onClick={() => setPreviewingClip(clip)}
                          className="relative aspect-[9/16] max-h-60 bg-[#11121A] flex items-center justify-center cursor-pointer group overflow-hidden"
                        >
                          {currentVideoUrl ? (
                            <video
                              key={currentVideoUrl}
                              src={currentVideoUrl}
                              className="w-full h-full object-cover"
                              muted
                              loop
                              onMouseEnter={(e) => (e.target as HTMLVideoElement).play().catch(() => {})}
                              onMouseLeave={(e) => (e.target as HTMLVideoElement).pause()}
                            />
                          ) : (
                            <span className="text-xs text-[#777787]">Rendering preview...</span>
                          )}
                          <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <div className="w-11 h-11 rounded-full bg-white text-[#171721] flex items-center justify-center shadow-lg">
                              <Play className="w-4 h-4 ml-0.5 fill-current" />
                            </div>
                          </div>
                          <span className="absolute top-2.5 right-2.5 bg-[#171721]/85 text-white text-[11px] font-semibold px-2 py-0.5 rounded-full">
                            {clip.viral_score}/100
                          </span>
                        </div>

                        <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                          <div>
                            <h4 className="font-heading font-semibold text-sm text-[#171721] line-clamp-1">
                              {clip.title}
                            </h4>
                            <p className="text-xs text-[#777787] mt-1 line-clamp-2">
                              {clip.viral_reason || 'Strong highlight moment detected in live stream.'}
                            </p>
                          </div>

                          <div className="pt-3 border-t border-[#E8E7EF] flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setPreviewingClip(clip)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-[#8057F5] hover:text-[#6F44EB]"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Preview</span>
                              </button>
                              {onOpenEditor && (
                                <button
                                  type="button"
                                  onClick={() => onOpenEditor(clip)}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-[#777787] hover:text-[#171721]"
                                >
                                  <Sliders className="w-3.5 h-3.5" />
                                  <span>Inspect</span>
                                </button>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDownloadVariant(clip, activeVariant)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#171721] hover:bg-[#2A2A3B] text-white text-xs font-medium transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="p-10 text-center bg-white rounded-2xl border border-[#E8E7EF] text-xs text-[#777787]">
              Select a stream on the left or add a new live source to begin mining clips.
            </div>
          )}
        </div>
      </div>

      {/* Add Live Stream Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px] animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-dropdown border border-[#E8E7EF] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E8E7EF] flex items-center justify-between">
              <h2 className="font-heading text-base font-semibold text-[#171721]">
                Monitor New Live Stream
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-[#777787] hover:text-[#171721] hover:bg-[#F7F7FA]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleStartStream} className="p-6 space-y-4">
              {errorMsg && (
                <div className="p-3 bg-[#EF4444]/10 text-[#EF4444] text-xs rounded-xl border border-[#EF4444]/25">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#171721] mb-1.5">Platform</label>
                <select
                  value={newPlatform}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewPlatform(val);
                    if (val === 'Local Stream Test' && !newUrl) {
                      setNewUrl('data/uploads/test_2min.mp4');
                      if (!newTitle) setNewTitle('Local Continuous Stream Test');
                    }
                  }}
                  className="w-full text-sm border border-[#E8E7EF] rounded-[10px] px-3 py-2 bg-white focus:border-[#8057F5] outline-none"
                >
                  <option value="YouTube Live">YouTube Live</option>
                  <option value="Twitch">Twitch</option>
                  <option value="RTMP">RTMP Feed</option>
                  <option value="Facebook Live">Facebook Live</option>
                  <option value="Instagram Live">Instagram Live</option>
                  <option value="Local Stream Test">Local Video Stream Test</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#171721] mb-1.5">
                  Stream Title
                </label>
                <input
                  type="text"
                  placeholder="e.g., Live Stream Highlights Session"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full text-sm border border-[#E8E7EF] rounded-[10px] px-3 py-2 outline-none focus:border-[#8057F5]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#171721] mb-1.5">
                  Channel / Creator Name
                </label>
                <input
                  type="text"
                  placeholder="e.g., Creator Channel"
                  value={newChannel}
                  onChange={(e) => setNewChannel(e.target.value)}
                  className="w-full text-sm border border-[#E8E7EF] rounded-[10px] px-3 py-2 outline-none focus:border-[#8057F5]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#171721] mb-1.5">
                  Stream URL / Address
                </label>
                <input
                  type="text"
                  placeholder={getUrlPlaceholder()}
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  className="w-full font-mono text-xs border border-[#E8E7EF] rounded-[10px] px-3 py-2.5 outline-none focus:border-[#8057F5]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#171721] mb-1.5">
                    Segment Length
                  </label>
                  <select
                    value={newDuration}
                    onChange={(e) => setNewDuration(Number(e.target.value))}
                    className="w-full text-xs border border-[#E8E7EF] rounded-[10px] px-3 py-2 outline-none bg-white"
                  >
                    <option value={30}>30 seconds</option>
                    <option value={60}>60 seconds</option>
                    <option value={90}>90 seconds</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#171721] mb-1.5">
                    Aspect Ratio
                  </label>
                  <select
                    value={newAspectRatio}
                    onChange={(e) => setNewAspectRatio(e.target.value as '9:16' | '1:1' | '16:9')}
                    className="w-full text-xs border border-[#E8E7EF] rounded-[10px] px-3 py-2 outline-none bg-white"
                  >
                    <option value="9:16">9:16 Vertical</option>
                    <option value="1:1">1:1 Square</option>
                    <option value="16:9">16:9 Landscape</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#777787] hover:text-[#171721] rounded-[9px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#8057F5] hover:bg-[#6F44EB] text-white text-xs font-semibold rounded-[10px] transition-colors disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Start Monitoring</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ClipPreviewModal
        clip={previewingClip}
        onClose={() => setPreviewingClip(null)}
        onOpenEditor={onOpenEditor}
        onClipUpdated={(updated) => {
          setPreviewingClip(updated);
          setStreamClips((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        }}
      />
    </div>
  );
};
