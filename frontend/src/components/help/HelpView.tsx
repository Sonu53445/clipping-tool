import React from 'react';
import {
  Video,
  Zap,
  ShieldCheck,
  Cpu,
  Keyboard,
  Radio,
  Layers,
} from 'lucide-react';
import { Language } from '../../i18n/translations';

interface HelpViewProps {
  lang: Language;
}

export const HelpView: React.FC<HelpViewProps> = ({ lang: _lang }) => {
  return (
    <div className="max-w-5xl mx-auto py-7 px-4 sm:px-6 space-y-6 animate-fadeIn">
      <div className="border-b border-[#E8E7EF] pb-5">
        <h1 className="font-heading text-2xl font-bold text-[#171721]">Help & Support</h1>
        <p className="text-sm text-[#777787] mt-1">
          Workflow guides, live-stream dual reaction setup, studio shortcuts, and performance tips.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-[#E8E7EF] p-6 shadow-card space-y-3">
          <div className="w-9 h-9 rounded-xl bg-[#F3EEFF] text-[#8057F5] flex items-center justify-center">
            <Video className="w-5 h-5" />
          </div>
          <h3 className="font-heading text-sm font-semibold text-[#171721]">How Shortify Works</h3>
          <ol className="text-xs text-[#777787] space-y-1.5 list-decimal list-inside leading-relaxed">
            <li>
              <strong className="text-[#171721]">Import Source:</strong> Inspect a YouTube URL, drop local footage (MP4/MOV/MKV/WEBM), or start a Live Source monitor.
            </li>
            <li>
              <strong className="text-[#171721]">Transcription & Scoring:</strong> Whisper extracts word-level timestamps while audio and facial expression peaks locate hooks.
            </li>
            <li>
              <strong className="text-[#171721]">Dual Extraction:</strong> Corner webcams are cropped and blurred-background reaction clips match exact gameplay timestamps.
            </li>
            <li>
              <strong className="text-[#171721]">Studio Edit & Export:</strong> Adjust captions, aspect ratios, trim range, and render clean 1080p MP4s.
            </li>
          </ol>
        </div>

        <div className="bg-white rounded-2xl border border-[#E8E7EF] p-6 shadow-card space-y-3">
          <div className="w-9 h-9 rounded-xl bg-[#F3EEFF] text-[#8057F5] flex items-center justify-center">
            <Keyboard className="w-5 h-5" />
          </div>
          <h3 className="font-heading text-sm font-semibold text-[#171721]">
            Editing Studio Shortcuts
          </h3>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {[
              { key: 'Space', desc: 'Play / Pause' },
              { key: 'M', desc: 'Mute / Unmute' },
              { key: '← / →', desc: 'Seek -1s / +1s' },
              { key: 'I / O', desc: 'Set Start / End' },
              { key: 'Ctrl + Z', desc: 'Undo Edit' },
              { key: 'Ctrl + Y', desc: 'Redo Edit' },
            ].map((sc) => (
              <div
                key={sc.key}
                className="flex items-center justify-between p-2 rounded-lg bg-[#F7F7FA] border border-[#E8E7EF]"
              >
                <span className="text-[#777787]">{sc.desc}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#E8E7EF] font-mono text-[10px] font-semibold text-[#171721]">
                  {sc.key}
                </kbd>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E8E7EF] p-6 shadow-card space-y-3">
          <div className="w-9 h-9 rounded-xl bg-[#F59E0B]/10 text-[#F59E0B] flex items-center justify-center">
            <Layers className="w-5 h-5" />
          </div>
          <h3 className="font-heading text-sm font-semibold text-[#171721]">
            Streamer Dual-Reaction Clips
          </h3>
          <p className="text-xs text-[#777787] leading-relaxed">
            When a persistent corner facecam is detected, Shortify outputs three synchronized files for every moment: Viral Gameplay, vertical Streamer Reaction with blurred backdrop fallback, and Combined dual-screen MP4 (switchable between Top & Bottom, Side by Side, and PiP).
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E8E7EF] p-6 shadow-card space-y-3">
          <div className="w-9 h-9 rounded-xl bg-[#22C55E]/10 text-[#22C55E] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="font-heading text-sm font-semibold text-[#171721]">100% Local & Private</h3>
          <p className="text-xs text-[#777787] leading-relaxed">
            Video decoding, Whisper speech recognition, MediaPipe facial tracking, and FFmpeg exports run locally on your Windows machine. Video files never leave your computer.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E8E7EF] p-6 shadow-card space-y-3">
          <div className="w-9 h-9 rounded-xl bg-[#EF4444]/10 text-[#EF4444] flex items-center justify-center">
            <Radio className="w-5 h-5" />
          </div>
          <h3 className="font-heading text-sm font-semibold text-[#171721]">Live Stream Miner</h3>
          <p className="text-xs text-[#777787] leading-relaxed">
            Open <strong>New Project → Live Sources</strong> to monitor YouTube Live, Twitch, RTMP, Facebook Live, or Instagram Live streams. Rolling 60–90s segments are captured and mined automatically into 1080p highlights.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E8E7EF] p-6 shadow-card space-y-3">
          <div className="w-9 h-9 rounded-xl bg-[#F3EEFF] text-[#8057F5] flex items-center justify-center">
            <Cpu className="w-5 h-5" />
          </div>
          <h3 className="font-heading text-sm font-semibold text-[#171721]">
            8 GB RAM Optimization Tips
          </h3>
          <p className="text-xs text-[#777787] leading-relaxed">
            Jobs run sequentially through a single-worker lock to prevent memory exhaustion. Use the <strong>Base</strong> or <strong>Tiny</strong> Whisper model for fastest transcription, and choose 720p in Settings when rapid previews matter more than 1080p bitrate.
          </p>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-white border border-[#E8E7EF] flex items-center gap-3 text-xs text-[#777787]">
        <Zap className="w-4 h-4 text-[#8057F5] shrink-0" />
        <span>
          Algorithmic viral scores are heuristic engagement estimates derived from hook pacing, audio spikes, and visible reactions—not viewership guarantees.
        </span>
      </div>
    </div>
  );
};
