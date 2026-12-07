import React from 'react';
import { AspectRatio, Category, CaptionStyle, ProjectSettings } from '../../types';
import { Language, translations } from '../../i18n/translations';
import {
  Sparkles,
  Sliders,
  Layers,
  Clock,
  Globe,
  Subtitles,
  Type,
  ArrowRight,
  Cpu,
  Smartphone,
  Square,
  Monitor,
} from 'lucide-react';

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

const ASPECT_RATIOS: {
  value: AspectRatio;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: '9:16', label: '9:16 Vertical', desc: 'TikTok, Reels, Shorts', icon: Smartphone },
  { value: '1:1', label: '1:1 Square', desc: 'LinkedIn, Social Feed', icon: Square },
  { value: '16:9', label: '16:9 Landscape', desc: 'YouTube, Widescreen', icon: Monitor },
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

  return (
    <div className="bg-white rounded-2xl border border-[#E8E7EF] shadow-card p-5 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E8E7EF] pb-4">
        <div>
          <h2 className="font-heading text-base font-semibold text-[#171721]">
            Project Details & AI Preferences
          </h2>
          <p className="text-xs text-[#777787] mt-0.5">
            Configure highlight detection, framing, speech model, and caption styling
          </p>
        </div>

        {/* Mode Selector */}
        <div className="inline-flex items-center p-1 bg-[#F7F7FA] border border-[#E8E7EF] rounded-xl self-start">
          <button
            type="button"
            onClick={() => updateSetting('mode', 'auto')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] text-xs font-medium transition-colors ${
              settings.mode === 'auto'
                ? 'bg-white text-[#8057F5] shadow-subtle font-semibold'
                : 'text-[#777787] hover:text-[#171721]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Auto AI Highlights</span>
          </button>
          <button
            type="button"
            onClick={() => updateSetting('mode', 'manual')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] text-xs font-medium transition-colors ${
              settings.mode === 'manual'
                ? 'bg-white text-[#171721] shadow-subtle font-semibold'
                : 'text-[#777787] hover:text-[#171721]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Manual Clips</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Project Name */}
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-[#171721] mb-1.5">
            {t.projectName}
          </label>
          <input
            type="text"
            value={settings.name}
            onChange={(e) => updateSetting('name', e.target.value)}
            placeholder={t.projectNamePlaceholder}
            className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E8E7EF] text-sm text-[#171721] placeholder:text-[#777787]/60 focus:outline-none focus:border-[#8057F5] focus:ring-2 focus:ring-[#8057F5]/15 transition-all"
          />
        </div>

        {/* Number of Clips */}
        <div>
          <label className="flex items-center justify-between text-xs font-medium text-[#171721] mb-1.5">
            <span className="inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#777787]" />
              {t.clipCount}
            </span>
            <span className="text-[11px] text-[#777787]">1 to 10 clips</span>
          </label>
          <div className="grid grid-cols-5 gap-2">
            {[1, 3, 5, 8, 10].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => updateSetting('clip_count', num)}
                className={`py-2 text-xs font-semibold rounded-[9px] border transition-colors ${
                  settings.clip_count === num
                    ? 'border-[#8057F5] bg-[#F3EEFF] text-[#8057F5]'
                    : 'border-[#E8E7EF] bg-white text-[#777787] hover:text-[#171721]'
                }`}
              >
                {num}
              </button>
            ))}
          </div>
        </div>

        {/* Target Duration */}
        <div>
          <label className="flex items-center justify-between text-xs font-medium text-[#171721] mb-1.5">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#777787]" />
              Target Clip Length
            </span>
            <span className="text-xs font-semibold text-[#8057F5] tabular-nums">
              {settings.duration_min}s – {settings.duration_max}s
            </span>
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: '15–30s', min: 15, max: 30 },
              { label: '30–60s', min: 30, max: 60 },
              { label: '60–90s', min: 60, max: 90 },
            ].map((dur) => {
              const active = settings.duration_min === dur.min && settings.duration_max === dur.max;
              return (
                <button
                  key={dur.label}
                  type="button"
                  onClick={() => onChange({ ...settings, duration_min: dur.min, duration_max: dur.max })}
                  className={`py-2 text-xs font-semibold rounded-[9px] border transition-colors tabular-nums ${
                    active
                      ? 'border-[#8057F5] bg-[#F3EEFF] text-[#8057F5]'
                      : 'border-[#E8E7EF] bg-white text-[#777787] hover:text-[#171721]'
                  }`}
                >
                  {dur.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Output Aspect Ratio (backend renders single primary aspect_ratio) */}
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-[#171721] mb-1.5">
            Primary Output Aspect Ratio
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {ASPECT_RATIOS.map((item) => {
              const Icon = item.icon;
              const selected = (settings.aspect_ratios[0] || '9:16') === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => updateSetting('aspect_ratios', [item.value])}
                  className={`p-3 rounded-xl border text-left transition-colors flex items-center gap-3 ${
                    selected
                      ? 'border-[#8057F5] bg-[#F3EEFF]/60'
                      : 'border-[#E8E7EF] bg-white hover:border-[#A78BFA]/60'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      selected ? 'bg-[#8057F5] text-white' : 'bg-[#F7F7FA] text-[#777787]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#171721]">{item.label}</div>
                    <div className="text-[11px] text-[#777787]">{item.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Content Category */}
        <div>
          <label className="block text-xs font-medium text-[#171721] mb-1.5">
            {t.contentCategory}
          </label>
          <select
            value={settings.category}
            onChange={(e) => updateSetting('category', e.target.value as Category)}
            className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E8E7EF] bg-white text-sm text-[#171721] focus:outline-none focus:border-[#8057F5] cursor-pointer"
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
          <label className="flex items-center gap-1.5 text-xs font-medium text-[#171721] mb-1.5">
            <Cpu className="w-3.5 h-3.5 text-[#777787]" />
            <span>Whisper Speech Model</span>
          </label>
          <select
            value={settings.whisper_model || 'base'}
            onChange={(e) => updateSetting('whisper_model', e.target.value as 'tiny' | 'base' | 'small')}
            className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E8E7EF] bg-white text-sm text-[#171721] focus:outline-none focus:border-[#8057F5] cursor-pointer"
          >
            <option value="base">Base (Recommended • ~1 GB RAM)</option>
            <option value="tiny">Tiny (Fastest • ~500 MB RAM)</option>
            <option value="small">Small (Higher Accuracy • ~2 GB RAM)</option>
          </select>
        </div>

        {/* Subtitle Language */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-medium text-[#171721] mb-1.5">
            <Subtitles className="w-3.5 h-3.5 text-[#777787]" />
            <span>Subtitle Language</span>
          </label>
          <select
            value={settings.subtitle_language || 'en'}
            onChange={(e) => updateSetting('subtitle_language', e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E8E7EF] bg-white text-sm text-[#171721] focus:outline-none focus:border-[#8057F5] cursor-pointer"
          >
            <option value="en">English</option>
            <option value="hi">Hindi (हिन्दी)</option>
            <option value="es">Spanish</option>
            <option value="fr">French</option>
          </select>
        </div>

        {/* Spoken Language */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-medium text-[#171721] mb-1.5">
            <Globe className="w-3.5 h-3.5 text-[#777787]" />
            <span>{t.spokenLanguage}</span>
          </label>
          <select
            value={settings.spoken_language}
            onChange={(e) => updateSetting('spoken_language', e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E8E7EF] bg-white text-sm text-[#171721] focus:outline-none focus:border-[#8057F5] cursor-pointer"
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

        {/* Caption Styling */}
        <div className="md:col-span-2">
          <label className="flex items-center gap-1.5 text-xs font-medium text-[#171721] mb-2">
            <Type className="w-3.5 h-3.5 text-[#777787]" />
            <span>{t.captionStyle}</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                id: 'basic' as CaptionStyle,
                title: 'Clean Minimal',
                desc: 'Classic readable subtitle line',
              },
              {
                id: 'animated' as CaptionStyle,
                title: 'Karaoke Animated',
                desc: 'Word-by-word active highlight',
              },
              {
                id: 'premium' as CaptionStyle,
                title: 'Premium Boxed',
                desc: 'High-contrast boxed badge accent',
              },
            ].map((style) => {
              const active = settings.caption_style === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => updateSetting('caption_style', style.id)}
                  className={`p-3.5 rounded-xl border text-left transition-colors ${
                    active
                      ? 'border-[#8057F5] bg-[#F3EEFF]/45'
                      : 'border-[#E8E7EF] bg-white hover:border-[#A78BFA]/60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-[#171721]">{style.title}</span>
                    {style.id === 'animated' && (
                      <span className="text-[10px] font-medium bg-[#F3EEFF] text-[#8057F5] px-1.5 py-0.5 rounded">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#777787] mb-2.5">{style.desc}</p>
                  <div className="h-8 bg-[#11121A] rounded-lg flex items-center justify-center text-[10px] text-white font-medium">
                    {style.id === 'animated' ? (
                      <span>
                        VIRAL <span className="text-[#FACC15] font-bold underline">HOOK</span> FOUND
                      </span>
                    ) : style.id === 'premium' ? (
                      <span className="bg-[#191A24] border border-[#FACC15] px-2 py-0.5 rounded font-bold">
                        <span className="text-[#FACC15]">KEY</span> MOMENT
                      </span>
                    ) : (
                      <span>Clean bottom subtitle</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Submit */}
      <div className="pt-4 border-t border-[#E8E7EF] flex items-center justify-between gap-4">
        <span className="text-xs text-[#777787]">
          Facecam reaction pairing & 9:16 crop run automatically when a webcam overlay is detected.
        </span>
        <button
          type="button"
          onClick={onSubmit}
          disabled={!canSubmit || isLoading}
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] text-xs font-semibold transition-all shrink-0 ${
            canSubmit && !isLoading
              ? 'bg-[#8057F5] hover:bg-[#6F44EB] text-white shadow-violet'
              : 'bg-[#F7F7FA] text-[#777787] border border-[#E8E7EF] cursor-not-allowed'
          }`}
        >
          {isLoading ? (
            <>
              <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span>Starting Pipeline...</span>
            </>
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
