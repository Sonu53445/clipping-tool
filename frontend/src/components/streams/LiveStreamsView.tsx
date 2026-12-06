import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { LiveStream, Clip } from '../../types';

interface LiveStreamsViewProps {
  onBack: () => void;
  onOpenPreview?: (clip: Clip) => void;
}

export const LiveStreamsView: React.FC<LiveStreamsViewProps> = ({ onBack, onOpenPreview }) => {
  const [streams, setStreams] = useState<LiveStream[]>([]);
  const [selectedStreamId, setSelectedStreamId] = useState<string | null>(null);
  const [streamClips, setStreamClips] = useState<Clip[]>([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [previewingClip, setPreviewingClip] = useState<Clip | null>(null);
  const [clipVariants, setClipVariants] = useState<Record<string, 'viral' | 'reaction' | 'combined'>>({});
  const [switchingLayoutClipId, setSwitchingLayoutClipId] = useState<string | null>(null);

  const getEffectiveVideoUrl = (clip: Clip, variant?: 'viral' | 'reaction' | 'combined') => {
    const v = variant || clipVariants[clip.id] || (clip.has_facecam ? 'combined' : 'viral');
    if (v === 'reaction' && clip.reaction_video_url) return clip.reaction_video_url;
    if (v === 'combined' && clip.combined_video_url) return clip.combined_video_url;
    return clip.viral_video_url || clip.video_url;
  };

  const handleSwitchLayout = async (clip: Clip, layout: 'top_bottom' | 'side_by_side' | 'pip') => {
    try {
      setSwitchingLayoutClipId(clip.id);
      const updated = await api.switchClipLayout(clip.id, layout);
      if (updated) {
        clip.combined_video_url = updated.combined_video_url;
        clip.combined_video_path = updated.combined_video_path;
        clip.reaction_layout = updated.reaction_layout;
        setStreamClips(prev => [...prev]);
        if (previewingClip && previewingClip.id === clip.id) {
          setPreviewingClip({ ...previewingClip, ...updated });
        }
      }
    } catch (err: any) {
      alert('Could not switch layout: ' + (err.message || 'Error'));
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
      const fallbackUrl = api.getClipDownloadUrl(clip.id, variant);
      window.open(fallbackUrl, '_blank');
    }
  };

  // Form State for new stream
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

  const handleStartStream = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newUrl.trim()) {
      setErrorMsg('Please enter a stream title and URL.');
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
        aspect_ratio: newAspectRatio
      });
      setIsModalOpen(false);
      setNewTitle('');
      setNewUrl('');
      setNewChannel('');
      await loadStreams();
      if (res && res.stream_id) {
        setSelectedStreamId(res.stream_id);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to start stream monitoring.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStopStream = async (streamId: string) => {
    await api.stopLiveStream(streamId);
    await loadStreams();
  };

  const activeStream = streams.find(s => s.id === selectedStreamId);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fadeIn">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-gray-100 pb-6">
        <div>
          <button
            onClick={onBack}
            className="inline-flex items-center text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors mb-2"
          >
            ← Back to Dashboard
          </button>
          <div className="flex items-center space-x-3">
            <h1 className="text-2xl font-black text-gray-900 tracking-tight">Live Streams & Highlight Miner</h1>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800 animate-pulse">
              ● 24/7 Engine
            </span>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            Continuously ingest live streams, transcribe rolling 60–90s segments, and auto-export viral vertical clips.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center px-5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-sm font-semibold rounded-xl shadow-md hover:from-purple-700 hover:to-indigo-700 transition-all transform active:scale-95"
        >
          <span className="mr-2">📡</span> Monitor New Live Stream
        </button>
      </div>

      {/* Main Content: Stream Selection & Clips */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Monitored Streams List */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wider">
              Monitored Streams ({streams.length})
            </h2>
          </div>

          {streams.length === 0 ? (
            <div className="p-8 text-center bg-gray-50 rounded-2xl border border-dashed border-gray-200">
              <span className="text-3xl block mb-2">📡</span>
              <p className="text-sm font-semibold text-gray-700">No active streams</p>
              <p className="text-xs text-gray-400 mt-1 mb-4">
                Monitor YouTube Live, Twitch, or RTMP feeds to mine clips continuously.
              </p>
              <button
                onClick={() => setIsModalOpen(true)}
                className="text-xs font-semibold text-purple-600 hover:text-purple-700 underline"
              >
                + Add your first stream
              </button>
            </div>
          ) : (
            <div className="space-y-3">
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
                        ? 'bg-purple-50/50 border-purple-300 shadow-sm ring-2 ring-purple-500/20'
                        : 'bg-white border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-gray-100 text-gray-700">
                            {stream.platform}
                          </span>
                          <span
                            className={`inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                              isLive
                                ? 'bg-red-100 text-red-700'
                                : isReconnecting
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {isLive && <span className="w-1.5 h-1.5 rounded-full bg-red-600 mr-1.5 animate-ping" />}
                            {stream.status.toUpperCase()}
                          </span>
                        </div>
                        <h3 className="font-bold text-gray-900 text-sm mt-2 line-clamp-1">{stream.title}</h3>
                        <p className="text-xs text-gray-500 mt-0.5">{stream.channel_name || 'Creator'}</p>
                      </div>

                      {isLive && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStopStream(stream.id);
                          }}
                          className="px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-red-200"
                        >
                          Stop
                        </button>
                      )}
                    </div>

                    <div className="mt-3 pt-3 border-t border-gray-100/80 flex items-center justify-between text-[11px] text-gray-500">
                      <span>Segments: <strong className="text-gray-800">{stream.segments_recorded || 0}</strong></span>
                      <span>Clips Mined: <strong className="text-purple-600 font-bold">{stream.clips_generated || 0}</strong></span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Stream Details & Mined Clips Gallery */}
        <div className="lg:col-span-2 space-y-6">
          {activeStream ? (
            <>
              {/* Active Stream Info Banner */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-gray-900 to-gray-800 text-white shadow-md">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="text-xs px-2 py-0.5 rounded bg-white/20 text-white font-medium">
                        {activeStream.platform}
                      </span>
                      <span className="text-xs text-gray-300 font-mono">
                        {activeStream.channel_name}
                      </span>
                    </div>
                    <h2 className="text-lg font-bold mt-1 text-white">{activeStream.title}</h2>
                    <p className="text-xs text-gray-400 mt-1 font-mono break-all line-clamp-1">
                      Folder: {activeStream.output_folder}/clips
                    </p>
                  </div>

                  <div className="flex items-center space-x-4 shrink-0 bg-white/10 px-4 py-2.5 rounded-xl border border-white/10">
                    <div className="text-center">
                      <span className="text-xs text-gray-300 block">Clips Mined</span>
                      <span className="text-lg font-black text-yellow-400">{streamClips.length}</span>
                    </div>
                    <div className="h-6 w-px bg-white/20" />
                    <div className="text-center">
                      <span className="text-xs text-gray-300 block">Status</span>
                      <span className="text-xs font-bold uppercase tracking-wider text-green-400">
                        {activeStream.status}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Mined Clips Section */}
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-bold text-gray-900 flex items-center space-x-2">
                    <span>⚡ Mined Viral Clips</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
                      {streamClips.length}
                    </span>
                  </h3>
                </div>

                {streamClips.length === 0 ? (
                  <div className="p-12 text-center bg-white rounded-2xl border border-gray-200">
                    <div className="w-10 h-10 border-2 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                    <p className="text-sm font-semibold text-gray-800">Mining live stream for viral moments...</p>
                    <p className="text-xs text-gray-400 mt-1">
                      Shortify transcribes rolling 60s segments in real-time. Clips will appear here automatically when a viral hook is detected!
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {streamClips.map((clip) => {
                      const activeVariant = clipVariants[clip.id] || 'viral';
                      const currentVideoUrl = getEffectiveVideoUrl(clip, activeVariant);
                      const isCombined = activeVariant === 'combined';
                      const isSwitching = switchingLayoutClipId === clip.id;

                      return (
                        <div
                          key={clip.id}
                          className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
                        >
                          {/* Variant Selector Tabs */}
                          <div className="p-2 bg-gray-50 border-b border-gray-200 flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => setClipVariants(prev => ({ ...prev, [clip.id]: 'viral' }))}
                                className={`px-2 py-1 text-[11px] font-bold rounded-lg transition-all ${
                                  activeVariant === 'viral'
                                    ? 'bg-purple-600 text-white shadow-xs'
                                    : 'text-gray-600 hover:bg-gray-200/70'
                                }`}
                              >
                                🔥 Viral
                              </button>
                              <button
                                onClick={() => setClipVariants(prev => ({ ...prev, [clip.id]: 'reaction' }))}
                                className={`px-2 py-1 text-[11px] font-bold rounded-lg transition-all ${
                                  activeVariant === 'reaction'
                                    ? 'bg-purple-600 text-white shadow-xs'
                                    : 'text-gray-600 hover:bg-gray-200/70'
                                }`}
                              >
                                👤 Reaction
                              </button>
                              <button
                                onClick={() => setClipVariants(prev => ({ ...prev, [clip.id]: 'combined' }))}
                                className={`px-2 py-1 text-[11px] font-bold rounded-lg transition-all ${
                                  activeVariant === 'combined'
                                    ? 'bg-purple-600 text-white shadow-xs'
                                    : 'text-gray-600 hover:bg-gray-200/70'
                                }`}
                              >
                                ⚡ Combined
                              </button>
                            </div>
                            <span className="text-[10px] font-mono font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                              1080p HD
                            </span>
                          </div>

                          {/* Layout switch buttons when Combined is active */}
                          {isCombined && (
                            <div className="px-2 py-1.5 bg-purple-50/70 border-b border-purple-100 flex items-center justify-between text-[11px]">
                              <span className="text-purple-700 font-semibold text-[10px]">Dual Layout:</span>
                              <div className="flex items-center gap-1">
                                {(['top_bottom', 'side_by_side', 'pip'] as const).map((l) => (
                                  <button
                                    key={l}
                                    disabled={isSwitching}
                                    onClick={() => handleSwitchLayout(clip, l)}
                                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                                      (clip.reaction_layout || 'top_bottom') === l
                                        ? 'bg-purple-600 text-white font-bold'
                                        : 'bg-white text-gray-700 hover:bg-purple-100 border border-purple-200'
                                    } disabled:opacity-50`}
                                  >
                                    {l === 'top_bottom' ? 'Top/Bot' : l === 'side_by_side' ? 'Split' : 'PiP'}
                                  </button>
                                ))}
                                {isSwitching && (
                                  <div className="w-3 h-3 border-2 border-purple-600 border-t-transparent rounded-full animate-spin ml-1" />
                                )}
                              </div>
                            </div>
                          )}

                          {/* Video Preview Header */}
                          <div 
                            onClick={() => setPreviewingClip(clip)}
                            className="relative aspect-[9/16] max-h-64 bg-gray-900 flex items-center justify-center cursor-pointer group"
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
                              <div className="text-gray-500 font-mono text-xs">9:16 Vertical Preview</div>
                            )}
                            <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                              <span className="w-12 h-12 rounded-full bg-white/90 text-gray-900 flex items-center justify-center text-lg shadow-lg">
                                ▶
                              </span>
                            </div>
                            <span className="absolute top-2 left-2 bg-emerald-500 text-white font-black text-[10px] px-2 py-0.5 rounded-full shadow-sm">
                              HD
                            </span>
                            <span className="absolute top-2 right-2 bg-yellow-400 text-gray-900 font-black text-xs px-2 py-0.5 rounded-full shadow-sm">
                              {clip.viral_score}/100 VIRAL
                            </span>
                          </div>

                          {/* Card Info */}
                          <div className="p-4 flex-1 flex flex-col justify-between">
                            <div>
                              <h4 className="font-bold text-gray-900 text-sm line-clamp-1">{clip.title}</h4>
                              <p className="text-xs text-gray-500 mt-1 line-clamp-2">
                                {clip.viral_reason || 'Strong opening hook detected from live speech density.'}
                              </p>
                              {clip.metadata?.hashtags && (
                                <div className="flex flex-wrap gap-1 mt-2">
                                  {clip.metadata.hashtags.slice(0, 3).map((tag, idx) => (
                                    <span key={idx} className="text-[10px] text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded font-mono">
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                              <button
                                onClick={() => setPreviewingClip(clip)}
                                className="text-xs font-semibold text-purple-600 hover:text-purple-700 flex items-center space-x-1"
                              >
                                <span>👁️</span> <span>Preview</span>
                              </button>

                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() => handleDownloadVariant(clip, activeVariant)}
                                  className="px-2.5 py-1 bg-gray-900 hover:bg-black text-white text-xs font-semibold rounded-lg shadow-sm transition-colors flex items-center gap-1"
                                >
                                  <span>⬇</span>
                                  <span>{activeVariant === 'viral' ? 'Viral HD' : activeVariant === 'reaction' ? 'Reaction HD' : 'Combined HD'}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="p-12 text-center bg-gray-50 rounded-2xl border border-gray-200 text-gray-400">
              Select or start a live stream to view mined highlights.
            </div>
          )}
        </div>
      </div>

      {/* Start Live Stream Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-gray-100 overflow-hidden">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-purple-50/50">
              <h2 className="text-base font-bold text-gray-900">Monitor New Live Stream</h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleStartStream} className="p-6 space-y-4">
              {errorMsg && (
                <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl border border-red-200">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Platform</label>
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
                  className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 bg-white focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none"
                >
                  <option value="YouTube Live">YouTube Live</option>
                  <option value="Twitch">Twitch</option>
                  <option value="RTMP">Custom RTMP Feed</option>
                  <option value="Facebook Live">Facebook Live</option>
                  <option value="Local Stream Test">Local Video Stream Test</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Stream Title</label>
                <input
                  type="text"
                  placeholder="e.g. Apex Legends Tournament or Joe Rogan Live"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Channel / Creator Name</label>
                <input
                  type="text"
                  placeholder="e.g. Shroud or Huberman Lab"
                  value={newChannel}
                  onChange={(e) => setNewChannel(e.target.value)}
                  className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                  Stream URL / Feed Address
                </label>
                <input
                  type="text"
                  placeholder={
                    newPlatform === 'Local Stream Test'
                      ? 'data/uploads/test_2min.mp4'
                      : newPlatform === 'Twitch'
                      ? 'https://twitch.tv/channelname'
                      : 'https://youtube.com/live/...'
                  }
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-purple-500 font-mono text-xs"
                  required
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  {newPlatform === 'Local Stream Test'
                    ? 'Path to a local video file to simulate 24/7 continuous stream segmenting.'
                    : 'Ingests stream using authorized HLS/RTMP pipelines with zero transcoding overhead.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Segment Duration</label>
                  <select
                    value={newDuration}
                    onChange={(e) => setNewDuration(Number(e.target.value))}
                    className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 outline-none"
                  >
                    <option value={30}>30 Seconds (Fast Hooks)</option>
                    <option value={60}>60 Seconds (Recommended)</option>
                    <option value={90}>90 Seconds (Deep Context)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Clip Output Ratio</label>
                  <select
                    value={newAspectRatio}
                    onChange={(e) => setNewAspectRatio(e.target.value as any)}
                    className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 outline-none"
                  >
                    <option value="9:16">9:16 Vertical (Shorts/Reels)</option>
                    <option value="1:1">1:1 Square (Instagram)</option>
                    <option value="16:9">16:9 Landscape</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-gray-500 hover:text-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center space-x-2 disabled:opacity-50"
                >
                  {submitting && <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />}
                  <span>Start Monitoring</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Video Preview Modal with Dual Reaction Controls */}
      {previewingClip && (() => {
        const modalVariant = clipVariants[previewingClip.id] || 'viral';
        const modalVideoUrl = getEffectiveVideoUrl(previewingClip, modalVariant);
        const isCombined = modalVariant === 'combined';
        const isSwitching = switchingLayoutClipId === previewingClip.id;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
            <div className="bg-zinc-900 border border-zinc-700/80 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl flex flex-col">
              {/* Header */}
              <div className="p-3 bg-zinc-800/90 flex items-center justify-between border-b border-zinc-700">
                <div className="flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                  <span className="text-xs font-semibold text-zinc-100 line-clamp-1">{previewingClip.title}</span>
                </div>
                <button
                  onClick={() => setPreviewingClip(null)}
                  className="p-1 text-zinc-400 hover:text-white rounded-lg transition-colors"
                >
                  ✕
                </button>
              </div>

              {/* Variant Selector Tabs */}
              <div className="p-2 bg-zinc-800 border-b border-zinc-700 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setClipVariants(prev => ({ ...prev, [previewingClip.id]: 'viral' }))}
                    className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                      modalVariant === 'viral'
                        ? 'bg-purple-600 text-white shadow-md'
                        : 'text-zinc-400 hover:bg-zinc-700 hover:text-zinc-200'
                    }`}
                  >
                    🔥 Viral
                  </button>
                  <button
                    onClick={() => setClipVariants(prev => ({ ...prev, [previewingClip.id]: 'reaction' }))}
                    className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                      modalVariant === 'reaction'
                        ? 'bg-purple-600 text-white shadow-md'
                        : 'text-zinc-400 hover:bg-zinc-700 hover:text-zinc-200'
                    }`}
                  >
                    👤 Reaction
                  </button>
                  <button
                    onClick={() => setClipVariants(prev => ({ ...prev, [previewingClip.id]: 'combined' }))}
                    className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                      modalVariant === 'combined'
                        ? 'bg-purple-600 text-white shadow-md'
                        : 'text-zinc-400 hover:bg-zinc-700 hover:text-zinc-200'
                    }`}
                  >
                    ⚡ Combined
                  </button>
                </div>
                <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-950/70 border border-emerald-700/60 px-2 py-0.5 rounded-full">
                  1080p HD
                </span>
              </div>

              {/* Layout Switcher if Combined */}
              {isCombined && (
                <div className="px-3 py-2 bg-zinc-850 border-b border-zinc-700/70 flex items-center justify-between text-xs">
                  <span className="text-zinc-400 font-medium">Layout:</span>
                  <div className="flex items-center gap-1.5">
                    {(['top_bottom', 'side_by_side', 'pip'] as const).map((l) => (
                      <button
                        key={l}
                        disabled={isSwitching}
                        onClick={() => handleSwitchLayout(previewingClip, l)}
                        className={`px-2.5 py-1 rounded text-xs transition-colors ${
                          (previewingClip.reaction_layout || 'top_bottom') === l
                            ? 'bg-purple-600 text-white font-bold shadow-xs'
                            : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 border border-zinc-700'
                        } disabled:opacity-50`}
                      >
                        {l === 'top_bottom' ? 'Top & Bottom' : l === 'side_by_side' ? 'Side by Side' : 'Picture in Picture'}
                      </button>
                    ))}
                    {isSwitching && (
                      <div className="w-3.5 h-3.5 border-2 border-purple-400 border-t-transparent rounded-full animate-spin ml-1" />
                    )}
                  </div>
                </div>
              )}

              {/* Video Player */}
              <div className="relative aspect-[9/16] max-h-[65vh] bg-black flex items-center justify-center overflow-hidden">
                {modalVideoUrl ? (
                  <video
                    key={modalVideoUrl}
                    src={modalVideoUrl}
                    controls
                    autoPlay
                    playsInline
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-zinc-500 text-xs">Processing HD clip preview...</div>
                )}
              </div>

              {/* Footer Controls */}
              <div className="p-3 bg-zinc-800/95 flex items-center justify-between border-t border-zinc-700">
                <span className="text-xs text-yellow-400 font-bold">
                  {previewingClip.viral_score}/100 Viral Score
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleDownloadVariant(previewingClip, modalVariant)}
                    className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold rounded-lg shadow-sm flex items-center gap-1.5 transition-colors"
                  >
                    <span>⬇</span>
                    <span>Download {modalVariant === 'viral' ? 'Viral' : modalVariant === 'reaction' ? 'Reaction' : 'Combined'} (1080p HD)</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
