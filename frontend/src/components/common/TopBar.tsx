import React from 'react';
import { Bell, Cpu, Globe, Menu, Plus, Radio, Smartphone } from 'lucide-react';
import { NavTab, SystemTelemetry } from '../../types';
import { Language } from '../../i18n/translations';
import { ShortifyLogo } from './ShortifyLogo';

interface TopBarProps {
  currentTab: NavTab;
  lang: Language;
  onToggleLang: () => void;
  onOpenMobileMenu: () => void;
  onNewProject: () => void;
  onOpenLiveStreams?: () => void;
  telemetry?: SystemTelemetry | null;
  unreadNotificationsCount: number;
  onOpenNotifications: () => void;
  onOpenRemotePairing: () => void;
  liveStreamsCount?: number;
}

const TAB_TITLES: Record<NavTab, { en: string; hi: string; subEn: string }> = {
  overview: { en: 'Overview', hi: 'अवलोकन', subEn: 'Workspace summary & recent activity' },
  create: { en: 'New Project', hi: 'नया प्रोजेक्ट', subEn: 'Import video, YouTube link, or live stream' },
  processing: { en: 'AI Processing', hi: 'एआई प्रोसेसिंग', subEn: 'Live pipeline stage monitor' },
  results: { en: 'Project Clips', hi: 'प्रोजेक्ट क्लिप्स', subEn: 'Generated highlights & paired reaction sets' },
  editor: { en: 'Editing Studio', hi: 'एडिटिंग स्टूडियो', subEn: 'Timeline, captions & framing' },
  projects: { en: 'My Projects', hi: 'मेरे प्रोजेक्ट्स', subEn: 'Saved video projects' },
  clips: { en: 'All Clips', hi: 'सभी क्लिप्स', subEn: 'Clip library across projects & streams' },
  exports: { en: 'Exports', hi: 'एक्सपोर्ट्स', subEn: 'Rendered outputs & download history' },
  streams: { en: 'Live Sources', hi: 'लाइव स्ट्रीम्स', subEn: 'Real-time stream monitor & auto-miner' },
  settings: { en: 'Settings', hi: 'सेटिंग्स', subEn: 'Engine, defaults & storage' },
  help: { en: 'Help & Support', hi: 'मदद व सहायता', subEn: 'Workflow guides & shortcuts' },
};

export const TopBar: React.FC<TopBarProps> = ({
  currentTab,
  lang,
  onToggleLang,
  onOpenMobileMenu,
  onNewProject,
  onOpenLiveStreams,
  telemetry,
  unreadNotificationsCount,
  onOpenNotifications,
  onOpenRemotePairing,
  liveStreamsCount = 0,
}) => {
  const meta = TAB_TITLES[currentTab] || TAB_TITLES.overview;
  const cpuPct = telemetry?.cpu?.percent ?? null;
  const ramPct = telemetry?.ram?.percent ?? null;
  const isHighRam = (ramPct ?? 0) > 88;

  return (
    <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-md border-b border-[#E8E7EF] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
      {/* Left: Mobile drawer button + Page context */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="md:hidden p-2 -ml-1.5 text-[#777787] hover:text-[#171721] hover:bg-[#F7F7FA] rounded-[10px]"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="md:hidden shrink-0">
          <ShortifyLogo size="sm" showWordmark={false} />
        </div>

        <div className="min-w-0">
          <h2 className="font-heading text-sm sm:text-base font-semibold text-[#171721] truncate leading-tight">
            {lang === 'hi' ? meta.hi : meta.en}
          </h2>
          <p className="hidden sm:block text-[11px] text-[#777787] truncate">{meta.subEn}</p>
        </div>
      </div>

      {/* Right utilities */}
      <div className="flex items-center gap-2 shrink-0">
        {telemetry && cpuPct !== null && ramPct !== null && (
          <div
            title={`CPU: ${cpuPct}% • RAM: ${telemetry.ram.used_gb}/${telemetry.ram.total_gb} GB (${ramPct}%)`}
            className={`hidden lg:flex items-center gap-2 px-2.5 py-1.5 rounded-[9px] border text-[11px] font-medium tabular-nums ${
              isHighRam
                ? 'bg-[#EF4444]/10 border-[#EF4444]/30 text-[#EF4444]'
                : 'bg-[#F7F7FA] border-[#E8E7EF] text-[#777787]'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>CPU {cpuPct}%</span>
            <span className="text-[#E8E7EF]">|</span>
            <span>RAM {ramPct}%</span>
          </div>
        )}

        {onOpenLiveStreams && (
          <button
            type="button"
            onClick={onOpenLiveStreams}
            title="Live Stream Monitor"
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] border text-xs font-medium transition-colors ${
              currentTab === 'streams'
                ? 'bg-[#F3EEFF] border-[#8057F5]/30 text-[#8057F5]'
                : 'bg-white border-[#E8E7EF] text-[#171721] hover:bg-[#F7F7FA]'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${liveStreamsCount > 0 ? 'text-[#EF4444]' : 'text-[#777787]'}`} />
            <span>Live</span>
            {liveStreamsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#EF4444] text-white text-[10px] leading-none">
                {liveStreamsCount}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenRemotePairing}
          title="Pair Phone Remote"
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] border border-[#E8E7EF] bg-white hover:bg-[#F7F7FA] text-xs font-medium text-[#171721] transition-colors"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#8057F5]" />
          <span className="hidden xl:inline">Phone Remote</span>
        </button>

        <button
          type="button"
          onClick={onToggleLang}
          title="Switch Language (English / हिन्दी)"
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] border border-[#E8E7EF] bg-white hover:bg-[#F7F7FA] text-xs font-medium text-[#777787] hover:text-[#171721] transition-colors"
        >
          <Globe className="w-3.5 h-3.5" />
          <span>{lang === 'en' ? 'हिन्दी' : 'EN'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenNotifications}
          title="Notifications"
          className="relative p-2 rounded-[9px] border border-[#E8E7EF] bg-white hover:bg-[#F7F7FA] text-[#777787] hover:text-[#171721] transition-colors"
          aria-label="Open notifications"
        >
          <Bell className="w-4 h-4" />
          {unreadNotificationsCount > 0 && (
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#8057F5] ring-2 ring-white" />
          )}
        </button>

        {currentTab !== 'create' && (
          <button
            type="button"
            onClick={onNewProject}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#8057F5] hover:bg-[#6F44EB] text-white text-xs font-medium shadow-subtle transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Project</span>
          </button>
        )}
      </div>
    </header>
  );
};
