import React from 'react';
import { Bell, X, Sparkles, Radio, AlertTriangle, StopCircle, CheckCircle2 } from 'lucide-react';
import { NotificationItem } from '../../types';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  onMarkRead: (id: string) => void;
  onClearAll: () => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
  notifications,
  onMarkRead,
  onClearAll,
}) => {
  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const renderBadge = (type: string) => {
    switch (type) {
      case 'viral_clip':
      case 'success':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#22C55E]">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Clip Ready
          </span>
        );
      case 'stream_started':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#8057F5]">
            <Radio className="w-3.5 h-3.5" />
            Stream Active
          </span>
        );
      case 'stream_reconnect':
      case 'system_alert':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#F59E0B]">
            <AlertTriangle className="w-3.5 h-3.5" />
            Notice
          </span>
        );
      case 'stream_stopped':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#777787]">
            <StopCircle className="w-3.5 h-3.5" />
            Stream Stopped
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#8057F5]">
            <Sparkles className="w-3.5 h-3.5" />
            Update
          </span>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-white border-l border-[#E8E7EF] shadow-dropdown flex flex-col animate-fadeIn">
          {/* Header */}
          <div className="px-5 py-4 border-b border-[#E8E7EF] flex items-center justify-between bg-white">
            <div className="flex items-center gap-2.5">
              <span className="font-heading text-base font-semibold text-[#171721]">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="bg-[#F3EEFF] text-[#8057F5] text-[11px] font-semibold px-2 py-0.5 rounded-full">
                  {unreadCount} new
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAll}
                  className="text-xs font-medium text-[#777787] hover:text-[#EF4444] transition-colors px-2 py-1 rounded-lg"
                >
                  Clear All
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-[#777787] hover:text-[#171721] hover:bg-[#F7F7FA]"
                aria-label="Close notifications"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[#F7F7FA]">
            {notifications.length === 0 ? (
              <div className="text-center py-16 px-6 bg-white rounded-2xl border border-[#E8E7EF]">
                <div className="w-10 h-10 rounded-xl bg-[#F7F7FA] text-[#777787] flex items-center justify-center mx-auto mb-3">
                  <Bell className="w-5 h-5" />
                </div>
                <p className="text-sm font-medium text-[#171721]">No notifications yet</p>
                <p className="text-xs text-[#777787] mt-1 leading-relaxed">
                  Pipeline updates, live stream highlight alerts, and hardware notices will appear here.
                </p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => !n.is_read && onMarkRead(n.id)}
                  className={`p-3.5 rounded-xl border text-xs transition-all cursor-pointer ${
                    n.is_read
                      ? 'bg-white border-[#E8E7EF] text-[#777787]'
                      : 'bg-white border-[#8057F5]/40 text-[#171721] shadow-subtle'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    {renderBadge(n.type)}
                    <span className="text-[10px] text-[#777787] tabular-nums">
                      {n.created_at
                        ? new Date(n.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : ''}
                    </span>
                  </div>
                  <p className="leading-relaxed">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
