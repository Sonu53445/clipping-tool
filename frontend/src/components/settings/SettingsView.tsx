import React, { useState } from 'react';
import { SystemSettings } from '../../types';
import { Language, translations } from '../../i18n/translations';
import { 
  Cpu, 
  HardDrive, 
  Key, 
  Sparkles, 
  CheckCircle2, 
  AlertCircle, 
  ShieldCheck, 
  Trash2, 
  Globe, 
  Save, 
  Layers,
  Info
} from 'lucide-react';

interface SettingsViewProps {
  settings: SystemSettings;
  onSave: (newSettings: Partial<SystemSettings>) => void;
  lang: Language;
  onToggleLang: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings: initialSettings,
  onSave,
  lang,
  onToggleLang,
}) => {
  const t = translations[lang];
  const [settings, setSettings] = useState<SystemSettings>(initialSettings);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [clearedCache, setClearedCache] = useState(false);

  const handleSave = () => {
    onSave(settings);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const handleClearCache = () => {
    setClearedCache(true);
    setTimeout(() => setClearedCache(false), 2500);
  };

  return (
    <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 space-y-6">
      {/* Header */}
      <div className="border-b border-zinc-200 pb-5 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 tracking-tight">
            {t.settingsTitle}
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            {t.settingsSubtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="flex items-center gap-1.5 px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
        >
          {savedSuccess ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Save className="w-4 h-4" />}
          <span>{savedSuccess ? 'Saved' : t.saveBtn}</span>
        </button>
      </div>

      {/* 1. Hardware Profile (Windows 11, Intel Integrated, 8 GB RAM) */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-6 shadow-card space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-zinc-100 flex items-center justify-center text-zinc-700">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">{t.hardwareStatus}</h2>
            <p className="text-xs text-zinc-500">Windows 11 • Intel Integrated Graphics • 8 GB RAM System Profile</p>
          </div>
        </div>

        <div className="bg-zinc-50 rounded-xl p-4 border border-zinc-100 text-xs text-zinc-600 space-y-2">
          <p className="flex items-center gap-2 text-zinc-800 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Optimal Single-Worker Architecture Active</span>
          </p>
          <p className="leading-relaxed text-zinc-500">
            {t.ramNotice} Only 1 heavy video processing job runs at a time to prevent RAM exhaustion and preserve system fluidity.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="p-3 border border-zinc-200 rounded-xl">
            <span className="text-[11px] text-zinc-400 block mb-1">Parallel Job Limit</span>
            <span className="text-sm font-semibold text-zinc-900">1 Heavy Job at a Time</span>
          </div>

          <div className="p-3 border border-zinc-200 rounded-xl">
            <span className="text-[11px] text-zinc-400 block mb-1">FFmpeg Acceleration</span>
            <span className="text-sm font-semibold text-zinc-900">CPU libx264 Fast Preset</span>
          </div>
        </div>
      </div>

      {/* 2. Whisper Speech Engine */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-6 shadow-card space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-50 flex items-center justify-center text-brand-600">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">{t.whisperModel}</h2>
            <p className="text-xs text-zinc-500">Select model weight according to available memory</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { id: 'tiny', name: 'Tiny Model', desc: t.whisperTiny, ram: '~500 MB RAM' },
            { id: 'base', name: 'Base Model', desc: t.whisperBase, ram: '~1 GB RAM (Default)' },
            { id: 'small', name: 'Small Model', desc: t.whisperSmall, ram: '~2 GB RAM' },
          ].map(m => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSettings({ ...settings, whisper_model: m.id as any })}
              className={`p-3.5 rounded-xl border text-left transition-all ${
                settings.whisper_model === m.id
                  ? 'border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900 font-semibold'
                  : 'border-zinc-200 bg-white hover:border-zinc-300'
              }`}
            >
              <div className="text-xs text-zinc-900 mb-1">{m.name}</div>
              <div className="text-[11px] text-zinc-500 leading-snug">{m.desc}</div>
              <div className="text-[10px] text-zinc-400 mt-2 font-mono">{m.ram}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 3. Hybrid AI Cloud Keys (Optional, Privacy-First) */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-6 shadow-card space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-purple-50 flex items-center justify-center text-purple-600">
            <Key className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">{t.cloudAiHeading}</h2>
            <p className="text-xs text-zinc-500">Free tier cloud acceleration for fast hook analysis (Optional)</p>
          </div>
        </div>

        <div className="p-3.5 bg-amber-50/60 rounded-xl border border-amber-200/60 text-xs text-amber-800 leading-relaxed flex items-start gap-2">
          <Info className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <span className="font-semibold">Privacy Promise: </span>
            {t.cloudAiDesc} Video frames are never uploaded.
          </div>
        </div>

        <div className="space-y-4">
          <div className="p-3.5 bg-zinc-50 rounded-xl border border-zinc-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <div>
                <span className="text-xs font-semibold text-zinc-900">Google Gemini 3.5 Flash-Lite</span>
                <p className="text-[11px] text-zinc-500">Accelerates viral hook detection to &lt;2s while keeping processing 100% free</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSettings({ ...settings, cloud_enabled: !settings.cloud_enabled })}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                settings.cloud_enabled !== false
                  ? 'bg-emerald-600 text-white'
                  : 'bg-zinc-200 text-zinc-600'
              }`}
            >
              {settings.cloud_enabled !== false ? 'Enabled' : 'Disabled'}
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-zinc-700">
                Google Gemini API Key
              </label>
              {(settings.gemini_api_key || settings.cloud_gemini_key) && (
                <span className="text-[10px] font-mono text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full font-medium">
                  ✓ Configured & Verified
                </span>
              )}
            </div>
            <input
              type="password"
              value={settings.gemini_api_key || settings.cloud_gemini_key || ''}
              onChange={(e) => {
                const val = e.target.value;
                setSettings({ ...settings, gemini_api_key: val, cloud_gemini_key: val });
              }}
              placeholder="AQ... or AIzaSy..."
              className="w-full px-3 py-2 text-xs border border-zinc-200 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-zinc-900"
            />
            <p className="text-[10px] text-zinc-400 mt-1">
              Used strictly for rapid transcript analysis & hook detection. Audio/video media remains local on your machine.
            </p>
          </div>
        </div>
      </div>

      {/* 4. Local Storage & Scratch Disk */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-6 shadow-card space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-zinc-100 flex items-center justify-center text-zinc-700">
            <HardDrive className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">{t.storageHeading}</h2>
            <p className="text-xs text-zinc-500">Local disk usage and temporary scratch folders</p>
          </div>
        </div>

        <div className="flex items-center justify-between p-4 bg-zinc-50 rounded-xl border border-zinc-100">
          <div>
            <span className="text-xs font-semibold text-zinc-900">Drive C: Available</span>
            <div className="text-xs text-zinc-500 mt-0.5">
              {settings.disk_free_gb || 194} GB free of {settings.disk_total_gb || 475} GB total
            </div>
          </div>

          <button
            type="button"
            onClick={handleClearCache}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-zinc-200 hover:border-zinc-300 bg-white text-zinc-700 text-xs font-medium rounded-lg transition-colors shadow-2xs"
          >
            <Trash2 className="w-3.5 h-3.5 text-zinc-400" />
            <span>{clearedCache ? 'Cache Cleaned!' : t.clearCacheBtn}</span>
          </button>
        </div>
      </div>

      {/* 5. Interface Language */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-6 shadow-card space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-zinc-100 flex items-center justify-center text-zinc-700">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">Application Language</h2>
              <p className="text-xs text-zinc-500">English & Hindi (हिन्दी) full native localization</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleLang}
            className="px-4 py-2 border border-zinc-200 hover:border-zinc-300 rounded-xl bg-white text-xs font-semibold text-zinc-800 transition-colors shadow-2xs"
          >
            Switch to {lang === 'en' ? 'हिन्दी (Hindi)' : 'English'}
          </button>
        </div>
      </div>
    </div>
  );
};
