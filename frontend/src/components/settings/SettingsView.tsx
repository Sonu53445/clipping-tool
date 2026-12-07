import React, { useState, useEffect } from 'react';
import {
  Cpu,
  HardDrive,
  Key,
  Sparkles,
  CheckCircle2,
  ShieldCheck,
  Globe,
  Save,
  User,
  Type,
  Download,
  Sliders,
  Info,
} from 'lucide-react';
import { AspectRatio, CaptionStyle, Project, SystemSettings } from '../../types';
import { Language, translations } from '../../i18n/translations';

interface SettingsViewProps {
  settings: SystemSettings;
  projects: Project[];
  onSave: (newSettings: Partial<SystemSettings>) => Promise<void> | void;
  lang: Language;
  onToggleLang: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings: initialSettings,
  projects,
  onSave,
  lang,
  onToggleLang,
}) => {
  const t = translations[lang];
  const [settings, setSettings] = useState<SystemSettings>(initialSettings);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    setSettings(initialSettings);
  }, [initialSettings]);

  const handleSave = async () => {
    await onSave(settings);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const totalProjectBytes = projects.reduce((sum, p) => sum + (p.disk_usage_bytes || 0), 0);
  const totalProjectMb = (totalProjectBytes / (1024 * 1024)).toFixed(1);

  return (
    <div className="max-w-4xl mx-auto py-7 px-4 sm:px-6 space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E8E7EF] pb-5">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#171721]">Settings</h1>
          <p className="text-sm text-[#777787] mt-1">
            Configure creator profile, default project & caption preferences, AI engines, and local storage.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#8057F5] hover:bg-[#6F44EB] text-white text-xs font-semibold rounded-[10px] shadow-violet transition-colors self-start sm:self-auto"
        >
          {savedSuccess ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
          <span>{savedSuccess ? 'Settings Saved' : 'Save Settings'}</span>
        </button>
      </div>

      {/* 1. Profile & Appearance */}
      <div className="bg-white rounded-2xl border border-[#E8E7EF] p-6 shadow-card space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#F3EEFF] text-[#8057F5] flex items-center justify-center">
            <User className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-heading text-sm font-semibold text-[#171721]">
              Profile & Appearance
            </h2>
            <p className="text-xs text-[#777787]">
              Personalize your studio greeting and interface language
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#171721] mb-1.5">
              Creator Display Name
            </label>
            <input
              type="text"
              value={settings.creator_name || ''}
              onChange={(e) => setSettings({ ...settings, creator_name: e.target.value })}
              placeholder="e.g., Alex or Studio Team"
              className="w-full px-3.5 py-2 rounded-[10px] border border-[#E8E7EF] text-sm text-[#171721] focus:outline-none focus:border-[#8057F5]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#171721] mb-1.5">
              Interface Language
            </label>
            <button
              type="button"
              onClick={onToggleLang}
              className="w-full px-3.5 py-2 rounded-[10px] border border-[#E8E7EF] bg-[#F7F7FA] hover:bg-[#EAE9F2] text-xs font-semibold text-[#171721] flex items-center justify-between transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#8057F5]" />
                <span>{lang === 'en' ? 'English (Active)' : 'हिन्दी / Hindi (Active)'}</span>
              </span>
              <span className="text-[#8057F5]">Switch</span>
            </button>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#F7F7FA] border border-[#E8E7EF] text-xs text-[#777787]">
          Studio workspace uses Shortify&apos;s dual-mode visual architecture: light dashboard surface (`#F7F7FA`) and dark non-linear Video Editing Studio (`#11121A`).
        </div>
      </div>

      {/* 2. Video & Subtitle Defaults */}
      <div className="bg-white rounded-2xl border border-[#E8E7EF] p-6 shadow-card space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#F3EEFF] text-[#8057F5] flex items-center justify-center">
            <Sliders className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-heading text-sm font-semibold text-[#171721]">
              Default Video & Subtitle Preferences
            </h2>
            <p className="text-xs text-[#777787]">
              Applied automatically whenever you open New Project or the Editing Studio
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#171721] mb-1.5">
              Default Aspect Ratio
            </label>
            <select
              value={settings.default_aspect_ratio || '9:16'}
              onChange={(e) =>
                setSettings({ ...settings, default_aspect_ratio: e.target.value as AspectRatio })
              }
              className="w-full px-3 py-2 rounded-[10px] border border-[#E8E7EF] bg-white text-xs text-[#171721]"
            >
              <option value="9:16">9:16 Vertical</option>
              <option value="1:1">1:1 Square</option>
              <option value="16:9">16:9 Landscape</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#171721] mb-1.5">
              Clip Length Preset
            </label>
            <select
              value={settings.default_clip_duration || '30-60'}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  default_clip_duration: e.target.value as '15-30' | '30-60' | '60-90',
                })
              }
              className="w-full px-3 py-2 rounded-[10px] border border-[#E8E7EF] bg-white text-xs text-[#171721]"
            >
              <option value="15-30">15–30 seconds</option>
              <option value="30-60">30–60 seconds</option>
              <option value="60-90">60–90 seconds</option>
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1 text-xs font-medium text-[#171721] mb-1.5">
              <Type className="w-3.5 h-3.5 text-[#777787]" />
              Caption Style
            </label>
            <select
              value={settings.default_caption_style || 'animated'}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  default_caption_style: e.target.value as CaptionStyle,
                })
              }
              className="w-full px-3 py-2 rounded-[10px] border border-[#E8E7EF] bg-white text-xs text-[#171721]"
            >
              <option value="animated">Karaoke Animated</option>
              <option value="premium">Premium Boxed</option>
              <option value="basic">Clean Minimal</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#171721] mb-1.5">
              Subtitle Language
            </label>
            <select
              value={settings.default_subtitle_language || 'en'}
              onChange={(e) =>
                setSettings({ ...settings, default_subtitle_language: e.target.value })
              }
              className="w-full px-3 py-2 rounded-[10px] border border-[#E8E7EF] bg-white text-xs text-[#171721]"
            >
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="es">Spanish</option>
              <option value="fr">French</option>
            </select>
          </div>
        </div>
      </div>

      {/* 3. Export & Speech Engine */}
      <div className="bg-white rounded-2xl border border-[#E8E7EF] p-6 shadow-card space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#F3EEFF] text-[#8057F5] flex items-center justify-center">
            <Download className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-heading text-sm font-semibold text-[#171721]">
              Export & Speech Recognition Engine
            </h2>
            <p className="text-xs text-[#777787]">
              Configure default MP4 render resolution and Faster-Whisper INT8 model footprint
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              { id: '1080p' as const, title: '1080p Full HD', desc: 'Sharpest studio quality (1080×1920 vertical)' },
              { id: '720p' as const, title: '720p HD', desc: 'Faster FFmpeg CPU encoding & smaller files' },
            ]
          ).map((resOpt) => {
            const active = (settings.default_export_resolution || '1080p') === resOpt.id;
            return (
              <button
                key={resOpt.id}
                type="button"
                onClick={() =>
                  setSettings({ ...settings, default_export_resolution: resOpt.id })
                }
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  active
                    ? 'border-[#8057F5] bg-[#F3EEFF]/50'
                    : 'border-[#E8E7EF] bg-white hover:border-[#A78BFA]/60'
                }`}
              >
                <div className="text-xs font-semibold text-[#171721]">{resOpt.title}</div>
                <div className="text-[11px] text-[#777787] mt-0.5">{resOpt.desc}</div>
              </button>
            );
          })}
        </div>

        <div>
          <label className="flex items-center gap-1.5 text-xs font-medium text-[#171721] mb-2">
            <Sparkles className="w-3.5 h-3.5 text-[#8057F5]" />
            <span>{t.whisperModel}</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { id: 'tiny', name: 'Tiny', desc: t.whisperTiny, ram: '~500 MB RAM' },
              { id: 'base', name: 'Base', desc: t.whisperBase, ram: '~1 GB RAM' },
              { id: 'small', name: 'Small', desc: t.whisperSmall, ram: '~2 GB RAM' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() =>
                  setSettings({ ...settings, whisper_model: m.id as 'tiny' | 'base' | 'small' })
                }
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  settings.whisper_model === m.id
                    ? 'border-[#8057F5] bg-[#F3EEFF]/50'
                    : 'border-[#E8E7EF] bg-white hover:border-[#A78BFA]/60'
                }`}
              >
                <div className="text-xs font-semibold text-[#171721]">{m.name}</div>
                <div className="text-[11px] text-[#777787] mt-0.5">{m.desc}</div>
                <div className="text-[10px] text-[#8057F5] mt-2 font-mono">{m.ram}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4. Optional Hybrid Cloud Key */}
      <div className="bg-white rounded-2xl border border-[#E8E7EF] p-6 shadow-card space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#F3EEFF] text-[#8057F5] flex items-center justify-center">
            <Key className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-heading text-sm font-semibold text-[#171721]">
              {t.cloudAiHeading}
            </h2>
            <p className="text-xs text-[#777787]">
              Optional text-only transcript hook acceleration (video media stays local)
            </p>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/25 text-xs text-[#171721] flex items-start gap-2">
          <Info className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
          <span>{t.cloudAiDesc}</span>
        </div>

        <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#F7F7FA] border border-[#E8E7EF]">
          <div>
            <div className="text-xs font-semibold text-[#171721]">
              Hybrid Gemini Transcript Scoring
            </div>
            <div className="text-[11px] text-[#777787]">
              Falls back automatically to local heuristic scoring when disabled or offline
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSettings({ ...settings, cloud_enabled: !settings.cloud_enabled })}
            className={`px-3 py-1.5 rounded-[9px] text-xs font-semibold transition-colors ${
              settings.cloud_enabled !== false
                ? 'bg-[#22C55E] text-white'
                : 'bg-white border border-[#E8E7EF] text-[#777787]'
            }`}
          >
            {settings.cloud_enabled !== false ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#171721] mb-1.5">
            Google Gemini API Key
          </label>
          <input
            type="password"
            value={settings.gemini_api_key || settings.cloud_gemini_key || ''}
            onChange={(e) =>
              setSettings({
                ...settings,
                gemini_api_key: e.target.value,
                cloud_gemini_key: e.target.value,
              })
            }
            placeholder="AIza..."
            className="w-full px-3 py-2 text-xs border border-[#E8E7EF] rounded-[10px] font-mono focus:outline-none focus:border-[#8057F5]"
          />
        </div>
      </div>

      {/* 5. Hardware & Storage Telemetry */}
      <div className="bg-white rounded-2xl border border-[#E8E7EF] p-6 shadow-card space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#F7F7FA] text-[#171721] border border-[#E8E7EF] flex items-center justify-center">
            <HardDrive className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-heading text-sm font-semibold text-[#171721]">
              Storage & Hardware Profile
            </h2>
            <p className="text-xs text-[#777787]">
              Local disk capacity and 8 GB RAM safe execution settings
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-[#F7F7FA] border border-[#E8E7EF]">
            <span className="text-[11px] text-[#777787] block">Drive Free Space</span>
            <span className="font-heading text-base font-bold text-[#171721] tabular-nums">
              {settings.disk_free_gb ? `${settings.disk_free_gb} GB` : '—'}
            </span>
            {settings.disk_total_gb ? (
              <span className="text-[10px] text-[#777787] block">
                of {settings.disk_total_gb} GB total
              </span>
            ) : null}
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F7FA] border border-[#E8E7EF]">
            <span className="text-[11px] text-[#777787] block">Tracked Project Data</span>
            <span className="font-heading text-base font-bold text-[#171721] tabular-nums">
              {totalProjectBytes > 0 ? `${totalProjectMb} MB` : `${projects.length} projects`}
            </span>
            <span className="text-[10px] text-[#777787] block">Delete unused projects to reclaim space</span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F7FA] border border-[#E8E7EF]">
            <span className="text-[11px] text-[#777787] block">Concurrency Profile</span>
            <span className="font-heading text-base font-bold text-[#171721] inline-flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-[#8057F5]" />
              {settings.max_parallel_jobs || 1} Job Lock
            </span>
            <span className="text-[10px] text-[#777787] flex items-center gap-1 mt-0.5 text-[#22C55E]">
              <ShieldCheck className="w-3 h-3" />
              FFmpeg libx264 Fast
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
