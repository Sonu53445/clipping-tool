import React from 'react';
import { Sparkles, ShieldCheck, Zap, Sliders } from 'lucide-react';
import { Language, translations } from '../../i18n/translations';

interface HeroSectionProps {
  lang: Language;
}

export const HeroSection: React.FC<HeroSectionProps> = ({ lang }) => {
  const t = translations[lang];

  return (
    <div className="text-center max-w-3xl mx-auto pt-6 pb-8">
      {/* Privacy & Quality Pill */}
      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-100 border border-zinc-200/80 text-xs font-medium text-zinc-700 mb-4">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
        <span>100% Private & Local Processing</span>
        <span className="text-zinc-300">•</span>
        <Sparkles className="w-3.5 h-3.5 text-brand-600" />
        <span>AI Hook Detection & 9:16 Reframing</span>
      </div>

      <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-zinc-900 leading-tight">
        {t.heroTitle}
      </h1>
      
      <p className="mt-3 text-sm sm:text-base text-zinc-600 leading-relaxed max-w-2xl mx-auto">
        {t.heroSubtitle}
      </p>

      {/* Feature tags */}
      <div className="flex flex-wrap items-center justify-center gap-4 mt-5 text-xs text-zinc-500">
        <div className="flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-amber-500" />
          <span>Karaoke Subtitles</span>
        </div>
        <span className="text-zinc-300">•</span>
        <div className="flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5 text-blue-500" />
          <span>Auto & Manual Modes</span>
        </div>
        <span className="text-zinc-300">•</span>
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-purple-500" />
          <span>Explainable Viral Scores</span>
        </div>
      </div>
    </div>
  );
};
