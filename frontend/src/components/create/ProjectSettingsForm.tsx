import React from 'react';
import { AspectRatio, Category, CaptionStyle, ProjectSettings } from '../../types';
import { Language, translations } from '../../i18n/translations';
import { Sparkles, Sliders, Layers, Clock, Globe, Subtitles, Type, ArrowRight, Cpu } from 'lucide-react';

interface ProjectSettingsFormProps {
  settings: ProjectSettings;
  onChange: (settings: ProjectSettings) => void;
  onSubmit: () => void;
  isLoading: boolean;
  canSubmit: boolean;
  lang: Language;
}

const CATEGORIES: Category[] = [
  'Podcast/Interview',
  'Education',
  'Entertainment/Funny',
  'Motivation',
  'Business/Finance',
  'Storytelling',
  'Gaming',
  'News/Commentary',
  'General',
];

const ASPECT_RATIOS: { value: AspectRatio; label: string; desc: string; icon: string }[] = [
  { value: '9:16', label: '9:16 Vertical', desc: 'TikTok, Reels, Shorts', icon: '📱' },
  { value: '1:1', label: '1:1 Square', desc: 'Instagram, LinkedIn Feed', icon: '⏹️' },
  { value: '16:9', label: '16:9 Landscape', desc: 'YouTube, Web', icon: '🖥️' },
];

export const ProjectSettingsForm: React.FC<ProjectSettingsFormProps> = ({
  settings,
  onChange,
  onSubmit,
  isLoading,
  canSubmit,
  lang,
}) => {
  const t = translations[lang];

  const updateSetting = <K extends keyof ProjectSettings>(key: K, value: ProjectSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const toggleAspectRatio = (ratio: AspectRatio) => {
    const current = [...settings.aspect_ratios];
    const index = current.indexOf(ratio);
    if (index >= 0) {
      if (current.length > 1) {
        current.splice(index, 1);
        updateSetting('aspect_ratios', current);
      }
    } else {
      current.push(ratio);
      updateSetting('aspect_ratios', current);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-zinc-200 shadow-card p-6 sm:p-8 space-y-6">
      <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">Project Configuration</h2>
          <p className="text-xs text-zinc-500">Fine-tune clipping parameters and output preferences</p>
        </div>

        {/* Mode Selector Pill */}
        <div className="flex items-center p-1 bg-zinc-100 rounded-xl">
          <button
            type="button"
            onClick={() => updateSetting('mode', 'auto')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              settings.mode === 'auto'
                ? 'bg-white text-zinc-900 shadow-2xs'
                : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-brand-600" />
            <span>Auto Clips</span>
          </button>
          <button
            type="button"
            onClick={() => updateSetting('mode', 'manual')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              settings.mode === 'manual'
                ? 'bg-white text-zinc-900 shadow-2xs'
                : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 text-zinc-600" />
            <span>Manual Mode</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Project Name */}
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-zinc-700 mb-1.5">
            {t.projectName}
          </label>
          <input
            type="text"
            value={settings.name}
            onChange={(e) => updateSetting('name', e.target.value)}
            placeholder={t.projectNamePlaceholder}
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100 transition-all"
          />
        </div>

        {/* Number of Clips */}
        <div>
          <label className="flex items-center justify-between text-xs font-medium text-zinc-700 mb-1.5">
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-zinc-400" />
              {t.clipCount}
            </span>
            <span className="text-zinc-400 text-[11px]">1 to 10 clips</span>
          </label>
          <div className="flex items-center gap-2">
            {[1, 3, 5, 8, 10].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => updateSetting('clip_count', num)}
                className={`flex-1 py-2 text-xs font-medium rounded-lg border transition-all ${
                  settings.clip_count === num
                    ? 'border-zinc-900 bg-zinc-900 text-white shadow-2xs'
                    : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300'
                }`}
              >
                {num}
              </button>
            ))}
          </div>
        </div>

        {/* Target Duration */}
        <div>
          <label className="flex items-center justify-between text-xs font-medium text-zinc-700 mb-1.5">
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-zinc-400" />
              {t.durationRange}
            </span>
            <span className="text-zinc-900 font-semibold text-xs">
              {settings.duration_min}s – {settings.duration_max}s
            </span>
          </label>
          <div className="flex items-center gap-2">
            {[
              { label: 'Short (15-30s)', min: 15, max: 30 },
              { label: 'Standard (30-60s)', min: 30, max: 60 },
              { label: 'Long (60-90s)', min: 60, max: 90 },
            ].map((dur) => (
              <button
                key={dur.label}
                type="button"
                onClick={() => {
                  updateSetting('duration_min', dur.min);
                  updateSetting('duration_max', dur.max);
                }}
                className={`flex-1 py-2 text-[11px] font-medium rounded-lg border transition-all ${
                  settings.duration_min === dur.min && settings.duration_max === dur.max
                    ? 'border-zinc-900 bg-zinc-900 text-white shadow-2xs'
                    : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300'
                }`}
              >
                {dur.label}
              </button>
            ))}
          </div>
        </div>

        {/* Aspect Ratios Selection */}
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-zinc-700 mb-1.5">
            {t.aspectRatio}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {ASPECT_RATIOS.map((item) => {
              const selected = settings.aspect_ratios.includes(item.value);
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => toggleAspectRatio(item.value)}
                  className={`p-3 rounded-xl border text-left transition-all flex items-start gap-3 ${
                    selected
                      ? 'border-zinc-900 bg-zinc-50/50 shadow-2xs ring-1 ring-zinc-900'
                      : 'border-zinc-200 bg-white hover:border-zinc-300'
                  }`}
                >
                  <span className="text-xl">{item.icon}</span>
                  <div>
                    <div className="text-xs font-semibold text-zinc-900">{item.label}</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5">{item.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Content Category */}
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1.5">
            {t.contentCategory}
          </label>
          <select
            value={settings.category}
            onChange={(e) => updateSetting('category', e.target.value as Category)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 focus:outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100 transition-all cursor-pointer"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        {/* Whisper AI Model */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 mb-1.5">
            <Cpu className="w-3.5 h-3.5 text-zinc-400" />
            <span>Whisper Engine Model</span>
          </label>
          <select
            value={settings.whisper_model || 'base'}
            onChange={(e) => updateSetting('whisper_model', e.target.value as any)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 focus:outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100 transition-all cursor-pointer"
          >
            <option value="base">Base Model (Balanced Speed & Accuracy • Default)</option>
            <option value="tiny">Tiny Model (Fastest • Low RAM ~500MB)</option>
            <option value="small">Small Model (Higher Accuracy • ~2GB RAM)</option>
          </select>
        </div>

        {/* Subtitle Output Language */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 mb-1.5">
            <Subtitles className="w-3.5 h-3.5 text-zinc-400" />
            <span>Subtitle Output Language</span>
          </label>
          <select
            value={settings.subtitle_language || 'en'}
            onChange={(e) => updateSetting('subtitle_language', e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 focus:outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100 transition-all cursor-pointer"
          >
            <option value="en">English (Default)</option>
            <option value="hi">Hindi (हिन्दी)</option>
            <option value="es">Spanish</option>
            <option value="fr">French</option>
          </select>
        </div>

        {/* Spoken Language */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 mb-1.5">
            <Globe className="w-3.5 h-3.5 text-zinc-400" />
            {t.spokenLanguage}
          </label>
          <select
            value={settings.spoken_language}
            onChange={(e) => updateSetting('spoken_language', e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 focus:outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100 transition-all cursor-pointer"
          >
            <option value="auto">Auto-detect Language</option>
            <option value="en">English</option>
            <option value="hi">Hindi (हिन्दी)</option>
            <option value="es">Spanish</option>
            <option value="fr">French</option>
            <option value="de">German</option>
            <option value="ja">Japanese</option>
          </select>
        </div>

        {/* Caption Style Selector */}
        <div className="md:col-span-2">
          <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 mb-2">
            <Type className="w-3.5 h-3.5 text-zinc-400" />
            {t.captionStyle}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                id: 'basic' as CaptionStyle,
                title: 'Clean Minimal',
                desc: 'Classic readable subtitle bar at bottom',
                preview: 'Clean bottom text',
              },
              {
                id: 'animated' as CaptionStyle,
                title: 'Karaoke Animated',
                desc: 'Word-by-word active highlight (Recommended)',
                preview: 'Viral word highlight',
              },
              {
                id: 'premium' as CaptionStyle,
                title: 'Premium Boxed',
                desc: 'Bold contrast badge with background box',
                preview: 'High impact badge',
              },
            ].map((style) => {
              const active = settings.caption_style === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => updateSetting('caption_style', style.id)}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    active
                      ? 'border-brand-600 bg-brand-50/30 ring-1 ring-brand-600'
                      : 'border-zinc-200 bg-white hover:border-zinc-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-zinc-900">{style.title}</span>
                    {style.id === 'animated' && (
                      <span className="text-[10px] bg-brand-100 text-brand-700 px-1.5 py-0.5 rounded font-medium">
                        Popular
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-500 mb-2">{style.desc}</p>
                  <div className="h-7 bg-zinc-900 rounded-md flex items-center justify-center text-[10px] text-white font-medium">
                    {style.id === 'animated' ? (
                      <span>
                        VIRAL <span className="text-yellow-400 font-bold underline">HOOK</span> FOUND
                      </span>
                    ) : style.id === 'premium' ? (
                      <span className="bg-yellow-400 text-zinc-950 px-2 py-0.5 rounded font-bold">
                        HIGH IMPACT
                      </span>
                    ) : (
                      <span>Standard clean subtitle</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Submit Button */}
      <div className="pt-4 border-t border-zinc-100 flex items-center justify-end">
        <button
          type="button"
          onClick={onSubmit}
          disabled={!canSubmit || isLoading}
          className={`flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-medium transition-all ${
            canSubmit && !isLoading
              ? 'bg-zinc-900 hover:bg-zinc-800 text-white shadow-sm hover:shadow active:scale-[0.99]'
              : 'bg-zinc-100 text-zinc-400 cursor-not-allowed'
          }`}
        >
          {isLoading ? (
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span>Preparing pipeline...</span>
            </div>
          ) : (
            <>
              <span>{t.createClipsBtn}</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
