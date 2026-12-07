import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto bg-white border border-[#E8E7EF] rounded-xl shadow-dropdown p-3.5 flex items-start gap-3 animate-fadeIn"
        >
          <div className="mt-0.5 shrink-0">
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />}
            {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-[#EF4444]" />}
            {toast.type === 'info' && <Info className="w-4 h-4 text-[#8057F5]" />}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-[#171721]">{toast.title}</p>
            {toast.description && (
              <p className="text-[11px] text-[#777787] mt-0.5 leading-relaxed break-words">
                {toast.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="p-1 text-[#777787] hover:text-[#171721] rounded-lg transition-colors"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
