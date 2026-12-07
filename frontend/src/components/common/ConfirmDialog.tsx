import React from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  itemName?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  description,
  itemName,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = true,
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-dropdown border border-[#E8E7EF] space-y-4">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center mx-auto ${
            destructive ? 'bg-[#EF4444]/10 text-[#EF4444]' : 'bg-[#F3EEFF] text-[#8057F5]'
          }`}
        >
          {destructive ? <Trash2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
        </div>

        <div className="text-center space-y-1.5">
          <h4 className="font-heading text-base font-semibold text-[#171721]">{title}</h4>
          <p className="text-xs text-[#777787] leading-relaxed">{description}</p>
        </div>

        {itemName && (
          <div className="px-3 py-2 bg-[#F7F7FA] border border-[#E8E7EF] rounded-[10px] text-xs font-medium text-[#171721] text-center truncate">
            {itemName}
          </div>
        )}

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 px-3 text-xs font-medium text-[#171721] bg-[#F7F7FA] hover:bg-[#EAE9F2] border border-[#E8E7EF] rounded-[10px] transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`flex-1 py-2.5 px-3 text-xs font-semibold text-white rounded-[10px] transition-colors ${
              destructive
                ? 'bg-[#EF4444] hover:bg-[#DC2626]'
                : 'bg-[#8057F5] hover:bg-[#6F44EB]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
