import React, { useState } from 'react';
import { Video, FolderGit2, Settings, HelpCircle, HardDrive, Globe, Radio, Bell, Smartphone, Menu, X, Cpu } from 'lucide-react';
import { Language, translations } from '../../i18n/translations';
import { SystemTelemetry } from '../../types';

interface NavbarProps {
  currentTab: string;
  onSelectTab: (tab: 'create' | 'projects' | 'streams' | 'settings' | 'help') => void;
  lang: Language;
  onToggleLang: () => void;
  backendOnline: boolean;
  freeDiskGb?: number;
  telemetry?: SystemTelemetry | null;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
  onOpenRemotePairing?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  onSelectTab,
  lang,
  onToggleLang,
  backendOnline,
  freeDiskGb = 194,
  telemetry,
  unreadNotificationsCount = 0,
  onOpenNotifications,
  onOpenRemotePairing
}) => {
  const t = translations[lang];
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const ramPct = telemetry?.ram?.percent || 0;
  const cpuPct = telemetry?.cpu?.percent || 0;
  const isHighRam = ramPct > 88;

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-zinc-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand Wordmark */}
        <div className="flex items-center gap-6">
          <button 
            onClick={() => onSelectTab('create')}
            className="flex items-center gap-2 group text-left focus:outline-none"
          >
            <div className="w-8 h-8 rounded-lg bg-zinc-900 flex items-center justify-center text-white font-bold text-base shadow-sm group-hover:bg-purple-600 transition-colors">
              S
            </div>
            <div>
              <span className="text-xl font-semibold tracking-tight text-zinc-900 group-hover:text-zinc-700 transition-colors">
                Shortify
              </span>
              <span className="hidden sm:inline-block ml-2 text-[10px] font-medium text-purple-700 bg-purple-50 border border-purple-200/60 px-1.5 py-0.5 rounded">
                Hybrid AI
              </span>
            </div>
          </button>

          {/* Desktop Navigation Links */}
          <nav className="hidden md:flex items-center space-x-1">
            <button
              onClick={() => onSelectTab('create')}
              className={`flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg transition-all ${
                currentTab === 'create'
                  ? 'bg-zinc-100 text-zinc-900 shadow-xs font-semibold'
                  : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50'
              }`}
            >
              <Video className="w-4 h-4 text-zinc-500" />
              {t.navCreate}
            </button>

            <button
              onClick={() => onSelectTab('streams')}
              className={`flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg transition-all relative ${
                currentTab === 'streams'
                  ? 'bg-purple-50 text-purple-900 font-semibold border border-purple-200/80'
                  : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50'
              }`}
            >
              <Radio className="w-4 h-4 text-red-500 animate-pulse" />
              <span>Live Streams</span>
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping absolute top-2 right-1.5" />
            </button>

            <button
              onClick={() => onSelectTab('projects')}
              className={`flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg transition-all ${
                currentTab === 'projects'
                  ? 'bg-zinc-100 text-zinc-900 shadow-xs font-semibold'
                  : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50'
              }`}
            >
              <FolderGit2 className="w-4 h-4 text-zinc-500" />
              {t.navProjects}
            </button>

            <button
              onClick={() => onSelectTab('settings')}
              className={`flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg transition-all ${
                currentTab === 'settings'
                  ? 'bg-zinc-100 text-zinc-900 shadow-xs font-semibold'
                  : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50'
              }`}
            >
              <Settings className="w-4 h-4 text-zinc-500" />
              {t.navSettings}
            </button>

            <button
              onClick={() => onSelectTab('help')}
              className={`flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg transition-all ${
                currentTab === 'help'
                  ? 'bg-zinc-100 text-zinc-900 shadow-xs font-semibold'
                  : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50'
              }`}
            >
              <HelpCircle className="w-4 h-4 text-zinc-500" />
              {t.navHelp}
            </button>
          </nav>
        </div>

        {/* Right side controls */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Dynamic Resource Telemetry Pill */}
          {telemetry ? (
            <div 
              title={`RAM: ${telemetry.ram.used_gb} GB / ${telemetry.ram.total_gb} GB (${ramPct}%)\nCPU: ${cpuPct}%\nHardware: ${telemetry.hardware_mode}`}
              className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono transition-all ${
                isHighRam 
                  ? 'bg-red-50 border-red-300 text-red-800 animate-pulse' 
                  : 'bg-zinc-50 border-zinc-200/80 text-zinc-700'
              }`}
            >
              <Cpu className={`w-3.5 h-3.5 ${isHighRam ? 'text-red-500' : 'text-zinc-400'}`} />
              <span>CPU {cpuPct}%</span>
              <span className="text-zinc-300">|</span>
              <span className={isHighRam ? 'font-bold text-red-700' : ''}>
                RAM {ramPct}%
              </span>
            </div>
          ) : (
            <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-zinc-200/80 bg-zinc-50/50 text-xs text-zinc-600">
              <span className={`w-2 h-2 rounded-full ${backendOnline ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'}`} />
              <span>{backendOnline ? t.localReady : 'Local Standalone'}</span>
            </div>
          )}

          {/* Mobile Remote Pairing Button */}
          {onOpenRemotePairing && (
            <button
              onClick={onOpenRemotePairing}
              title="Pair Phone via Local Wi-Fi"
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200/80 rounded-lg transition-colors shadow-2xs"
            >
              <Smartphone className="w-3.5 h-3.5 text-purple-600" />
              <span className="hidden sm:inline">Phone Remote</span>
            </button>
          )}

          {/* Notification Center Bell */}
          {onOpenNotifications && (
            <button
              onClick={onOpenNotifications}
              title="Notifications"
              className="relative p-2 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full ring-2 ring-white" />
              )}
            </button>
          )}

          {/* Language Toggle */}
          <button
            onClick={onToggleLang}
            title="Switch Language (English / हिन्दी)"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 border border-zinc-200 hover:border-zinc-300 rounded-lg bg-white transition-colors shadow-2xs"
          >
            <Globe className="w-3.5 h-3.5 text-zinc-500" />
            <span>{lang === 'en' ? 'हिन्दी' : 'English'}</span>
          </button>

          {/* Mobile Menu Hamburger */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Navigation Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-zinc-200 bg-white px-4 pt-2 pb-4 space-y-1 shadow-lg animate-fadeIn">
          <button
            onClick={() => { onSelectTab('create'); setMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg text-left ${
              currentTab === 'create' ? 'bg-purple-50 text-purple-700 font-bold' : 'text-zinc-700'
            }`}
          >
            <Video className="w-4 h-4 text-purple-600" />
            {t.navCreate}
          </button>

          <button
            onClick={() => { onSelectTab('streams'); setMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg text-left ${
              currentTab === 'streams' ? 'bg-purple-50 text-purple-700 font-bold' : 'text-zinc-700'
            }`}
          >
            <Radio className="w-4 h-4 text-red-500" />
            Live Streams & Miner
          </button>

          <button
            onClick={() => { onSelectTab('projects'); setMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg text-left ${
              currentTab === 'projects' ? 'bg-purple-50 text-purple-700 font-bold' : 'text-zinc-700'
            }`}
          >
            <FolderGit2 className="w-4 h-4 text-zinc-500" />
            {t.navProjects}
          </button>

          <button
            onClick={() => { onSelectTab('settings'); setMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg text-left ${
              currentTab === 'settings' ? 'bg-purple-50 text-purple-700 font-bold' : 'text-zinc-700'
            }`}
          >
            <Settings className="w-4 h-4 text-zinc-500" />
            {t.navSettings}
          </button>

          <button
            onClick={() => { onSelectTab('help'); setMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg text-left ${
              currentTab === 'help' ? 'bg-purple-50 text-purple-700 font-bold' : 'text-zinc-700'
            }`}
          >
            <HelpCircle className="w-4 h-4 text-zinc-500" />
            {t.navHelp}
          </button>

          <div className="pt-2 border-t border-zinc-100 flex items-center justify-between">
            <button
              onClick={onToggleLang}
              className="text-xs font-semibold text-zinc-600 flex items-center gap-1.5 py-1"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Language: {lang === 'en' ? 'हिन्दी' : 'English'}</span>
            </button>
            {telemetry && (
              <span className="text-[11px] font-mono text-zinc-400">
                RAM: {ramPct}% | CPU: {cpuPct}%
              </span>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
