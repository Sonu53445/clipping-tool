import React from 'react';
import {
  LayoutDashboard,
  PlusCircle,
  FolderKanban,
  Film,
  Download,
  Settings,
  HelpCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Smartphone,
  X,
} from 'lucide-react';
import { NavTab, SystemTelemetry } from '../../types';
import { Language } from '../../i18n/translations';
import { ShortifyLogo } from './ShortifyLogo';

interface SidebarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  lang: Language;
  backendOnline: boolean;
  telemetry?: SystemTelemetry | null;
  liveStreamsCount?: number;
  onOpenStreams?: () => void;
  onOpenRemotePairing?: () => void;
}

interface NavItemConfig {
  id: NavTab;
  labelEn: string;
  labelHi: string;
  icon: React.ComponentType<{ className?: string }>;
}

const WORKSPACE_ITEMS: NavItemConfig[] = [
  { id: 'overview', labelEn: 'Overview', labelHi: 'अवलोकन', icon: LayoutDashboard },
  { id: 'create', labelEn: 'New Project', labelHi: 'नया प्रोजेक्ट', icon: PlusCircle },
  { id: 'projects', labelEn: 'My Projects', labelHi: 'मेरे प्रोजेक्ट्स', icon: FolderKanban },
  { id: 'clips', labelEn: 'All Clips', labelHi: 'सभी क्लिप्स', icon: Film },
  { id: 'exports', labelEn: 'Exports', labelHi: 'एक्सपोर्ट्स', icon: Download },
];

const PREFERENCE_ITEMS: NavItemConfig[] = [
  { id: 'settings', labelEn: 'Settings', labelHi: 'सेटिंग्स', icon: Settings },
  { id: 'help', labelEn: 'Help & Support', labelHi: 'मदद व सहायता', icon: HelpCircle },
];

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  lang,
  backendOnline,
  telemetry,
  liveStreamsCount = 0,
  onOpenStreams,
  onOpenRemotePairing,
}) => {
  const effectiveActive = (id: NavTab) => {
    if (currentTab === 'results' && id === 'projects') return true;
    if (currentTab === 'processing' && id === 'create') return true;
    if (currentTab === 'streams' && id === 'create') return true;
    return currentTab === id;
  };

  const renderNavItem = (item: NavItemConfig, isMobile = false) => {
    const Icon = item.icon;
    const isActive = effectiveActive(item.id);
    const label = lang === 'hi' ? item.labelHi : item.labelEn;
    const showCollapsed = collapsed && !isMobile;

    return (
      <button
        key={item.id}
        type="button"
        title={showCollapsed ? label : undefined}
        onClick={() => {
          onSelectTab(item.id);
          if (isMobile) onCloseMobile();
        }}
        className={`group relative w-full flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-[13px] font-medium transition-colors ${
          isActive
            ? 'bg-[#F3EEFF] text-[#8057F5] font-semibold'
            : 'text-[#777787] hover:text-[#171721] hover:bg-[#F7F7FA]'
        } ${showCollapsed ? 'justify-center px-2' : ''}`}
      >
        <Icon
          className={`w-[18px] h-[18px] shrink-0 transition-colors ${
            isActive ? 'text-[#8057F5]' : 'text-[#777787] group-hover:text-[#171721]'
          }`}
        />
        {!showCollapsed && <span className="truncate">{label}</span>}

        {isActive && !showCollapsed && (
          <span className="ml-auto w-1.5 h-1.5 rounded-full bg-[#8057F5]" />
        )}

        {showCollapsed && (
          <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute left-full ml-2.5 px-2.5 py-1 rounded-lg bg-[#171721] text-white text-xs font-medium whitespace-nowrap z-50 shadow-dropdown">
            {label}
          </span>
        )}
      </button>
    );
  };

  const renderSidebarBody = (isMobile = false) => {
    const showCollapsed = collapsed && !isMobile;
    const ramPct = telemetry?.ram?.percent;

    return (
      <div className="flex flex-col h-full bg-white border-r border-[#E8E7EF] select-none">
        {/* Brand Header */}
        <div
          className={`h-16 px-4 border-b border-[#E8E7EF] flex items-center ${
            showCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              onSelectTab('overview');
              if (isMobile) onCloseMobile();
            }}
            className="group flex items-center focus:outline-none rounded-lg"
            title="Shortify Studio"
          >
            <ShortifyLogo size="md" showWordmark={!showCollapsed} />
          </button>

          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1.5 text-[#777787] hover:text-[#171721] hover:bg-[#F7F7FA] rounded-lg"
              aria-label="Close navigation menu"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            !showCollapsed && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Collapse sidebar"
                className="p-1.5 text-[#777787] hover:text-[#171721] hover:bg-[#F7F7FA] rounded-lg transition-colors"
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )
          )}
        </div>

        {/* Navigation Groups */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {/* WORKSPACE */}
          <div>
            {!showCollapsed ? (
              <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#777787]">
                Workspace
              </div>
            ) : (
              <div className="flex justify-center mb-2">
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  title="Expand sidebar"
                  className="p-1.5 text-[#777787] hover:text-[#171721] hover:bg-[#F7F7FA] rounded-lg transition-colors"
                  aria-label="Expand sidebar"
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
              </div>
            )}
            <nav className="space-y-1">{WORKSPACE_ITEMS.map((item) => renderNavItem(item, isMobile))}</nav>
          </div>

          {/* PREFERENCES */}
          <div>
            {!showCollapsed && (
              <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#777787]">
                Preferences
              </div>
            )}
            <nav className="space-y-1">{PREFERENCE_ITEMS.map((item) => renderNavItem(item, isMobile))}</nav>
          </div>
        </div>

        {/* Footer Status & Utilities */}
        <div className="p-3 border-t border-[#E8E7EF] space-y-2">
          {onOpenStreams && liveStreamsCount > 0 && (
            <button
              type="button"
              onClick={() => {
                onOpenStreams();
                if (isMobile) onCloseMobile();
              }}
              title="Live Stream Monitors"
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] bg-[#EF4444]/10 text-[#EF4444] text-xs font-medium hover:bg-[#EF4444]/15 transition-colors ${
                showCollapsed ? 'justify-center px-2' : 'justify-between'
              }`}
            >
              <span className="flex items-center gap-2">
                <Radio className="w-3.5 h-3.5 shrink-0" />
                {!showCollapsed && <span>Live Monitors</span>}
              </span>
              {!showCollapsed && (
                <span className="px-1.5 py-0.5 rounded-md bg-white text-[10px] font-semibold">
                  {liveStreamsCount}
                </span>
              )}
            </button>
          )}

          {isMobile && onOpenRemotePairing && (
            <button
              type="button"
              onClick={() => {
                onOpenRemotePairing();
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] border border-[#E8E7EF] text-xs font-medium text-[#171721] hover:bg-[#F7F7FA]"
            >
              <Smartphone className="w-4 h-4 text-[#8057F5]" />
              <span>Phone Remote Pairing</span>
            </button>
          )}

          <div
            className={`flex items-center gap-2.5 px-3 py-2 rounded-[10px] bg-[#F7F7FA] border border-[#E8E7EF] ${
              showCollapsed ? 'justify-center px-2' : 'justify-between'
            }`}
            title={backendOnline ? 'Local Python/FFmpeg backend connected' : 'Offline / Browser standalone mode'}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  backendOnline ? 'bg-[#22C55E]' : 'bg-[#F59E0B]'
                }`}
              />
              {!showCollapsed && (
                <span className="text-[11px] font-medium text-[#171721] truncate">
                  {backendOnline ? 'Engine Ready' : 'Standalone Mode'}
                </span>
              )}
            </div>
            {!showCollapsed && typeof ramPct === 'number' && (
              <span className="text-[10px] font-medium text-[#777787] tabular-nums shrink-0">
                RAM {ramPct}%
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop / Tablet Persistent Collapsible Sidebar */}
      <aside
        className={`hidden md:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ease-out z-30 ${
          collapsed ? 'w-[72px]' : 'w-60'
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative w-64 max-w-[82vw] h-full z-10 shadow-dropdown">
            {renderSidebarBody(true)}
          </div>
        </div>
      )}
    </>
  );
};
