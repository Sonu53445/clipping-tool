import React from 'react';
import { Language, translations } from '../../i18n/translations';
import { HelpCircle, ShieldCheck, Zap, Video, Sparkles, Cpu, CheckCircle2 } from 'lucide-react';

interface HelpViewProps {
  lang: Language;
}

export const HelpView: React.FC<HelpViewProps> = ({ lang }) => {
  const t = translations[lang];

  return (
    <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 space-y-8">
      <div className="border-b border-zinc-200 pb-5">
        <h1 className="text-2xl font-bold text-zinc-900 tracking-tight">
          Help, Best Practices & Architecture
        </h1>
        <p className="text-xs text-zinc-500 mt-1">
          Everything you need to know about creating high-impact vertical shorts with Shortify.
        </p>
      </div>

      {/* Guide Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* 1. Workflow */}
        <div className="bg-white rounded-2xl border border-zinc-200 p-6 shadow-card space-y-3">
          <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
            <Video className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-zinc-900">How Shortify Works</h3>
          <p className="text-xs text-zinc-600 leading-relaxed">
            1. <strong>Input:</strong> Provide a YouTube link or drop a local MP4/MOV file.<br/>
            2. <strong>Transcription:</strong> Word-level accurate timestamps are generated using Whisper.<br/>
            3. <strong>Moment Mining:</strong> Our engagement engine scans speech cadence, excitement spikes, and conversational hooks.<br/>
            4. <strong>Studio Polish:</strong> Fine-tune in the editor, customize kinetic captions, and export watermark-free 1080p clips.
          </p>
        </div>

        {/* 2. Viral Hook Secrets */}
        <div className="bg-white rounded-2xl border border-zinc-200 p-6 shadow-card space-y-3">
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Zap className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-zinc-900">The 4-Second Hook Rule</h3>
          <p className="text-xs text-zinc-600 leading-relaxed">
            On short-form platforms (TikTok, Reels, Shorts), 70% of viewers scroll away within the first 3 seconds. Shortify prioritizes clips that begin with an intriguing question, strong visual statement, or emotional contrast.
          </p>
        </div>

        {/* 3. Privacy Guarantee */}
        <div className="bg-white rounded-2xl border border-zinc-200 p-6 shadow-card space-y-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-zinc-900">100% Local & Private</h3>
          <p className="text-xs text-zinc-600 leading-relaxed">
            Unlike web-based clipping SaaS products that upload your gigabytes of footage to third-party servers, Shortify runs right on your computer. Video frames never leave your Windows 11 machine.
          </p>
        </div>

        {/* 4. 8 GB RAM Tips */}
        <div className="bg-white rounded-2xl border border-zinc-200 p-6 shadow-card space-y-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Cpu className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-zinc-900">Performance on 8 GB RAM</h3>
          <p className="text-xs text-zinc-600 leading-relaxed">
            Shortify is tailored for Windows laptops with integrated graphics. To maximize speed:
            use the default <strong>Base</strong> or <strong>Tiny</strong> Whisper model, close background heavy browser tabs during export, and export in 1080p.
          </p>
        </div>
      </div>
    </div>
  );
};
