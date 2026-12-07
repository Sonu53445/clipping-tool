import React, { useState, useEffect } from 'react';
import { Smartphone, X, Copy, Check, Info, Trash2, Loader2 } from 'lucide-react';
import { api } from '../../services/api';
import { PairingInvitation, RemoteDevice } from '../../types';

interface RemotePairingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RemotePairingModal: React.FC<RemotePairingModalProps> = ({ isOpen, onClose }) => {
  const [invitation, setInvitation] = useState<PairingInvitation | null>(null);
  const [devices, setDevices] = useState<RemoteDevice[]>([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadPairingData();
    }
  }, [isOpen]);

  const loadPairingData = async () => {
    setLoading(true);
    try {
      const [inv, devs] = await Promise.all([
        api.createPairingInvitation('My Mobile Phone'),
        api.getRemoteDevices(),
      ]);
      setInvitation(inv);
      setDevices(devs);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRevoke = async (id: string) => {
    await api.revokeRemoteDevice(id);
    const updated = await api.getRemoteDevices();
    setDevices(updated);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px] animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-dropdown border border-[#E8E7EF] overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E8E7EF] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F3EEFF] text-[#8057F5] flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-heading text-base font-semibold text-[#171721]">
                Mobile Browser Remote Control
              </h2>
              <p className="text-xs text-[#777787]">
                Control Shortify from any phone on the same Wi-Fi network
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#777787] hover:text-[#171721] rounded-lg hover:bg-[#F7F7FA] transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-5">
          {loading && !invitation ? (
            <div className="text-center py-10 text-[#777787]">
              <Loader2 className="w-7 h-7 text-[#8057F5] animate-spin mx-auto mb-2.5" />
              <p className="text-xs">Generating pairing invitation...</p>
            </div>
          ) : invitation ? (
            <>
              <div className="p-4 rounded-xl bg-[#F7F7FA] border border-[#E8E7EF] space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8057F5]">
                  Open URL On Your Phone
                </p>
                <div className="p-2.5 bg-white rounded-[10px] border border-[#E8E7EF] flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-[#171721] break-all select-all">
                    {invitation.remote_url}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(invitation.remote_url)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#8057F5] hover:bg-[#6F44EB] text-white text-xs font-medium rounded-[9px] transition-colors shrink-0"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-[#E8E7EF] grid grid-cols-2 gap-3 text-center">
                  <div className="bg-white rounded-[10px] border border-[#E8E7EF] py-2 px-3">
                    <span className="text-[10px] text-[#777787] uppercase tracking-wider block">
                      Local Wi-Fi IP
                    </span>
                    <span className="text-xs font-semibold text-[#171721] tabular-nums">
                      {invitation.lan_ip}
                    </span>
                  </div>
                  <div className="bg-white rounded-[10px] border border-[#E8E7EF] py-2 px-3">
                    <span className="text-[10px] text-[#777787] uppercase tracking-wider block">
                      Pairing PIN
                    </span>
                    <span className="text-sm font-mono font-bold text-[#8057F5] tracking-widest">
                      {invitation.pin}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-xs text-[#777787] space-y-1.5 bg-[#F7F7FA] p-3.5 rounded-xl border border-[#E8E7EF]">
                <div className="font-semibold text-[#171721] flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-[#8057F5]" />
                  <span>How it works</span>
                </div>
                <ul className="list-disc list-inside space-y-1 pl-1">
                  <li>Your phone and this PC must be on the same Wi-Fi network.</li>
                  <li>No app installation required; works directly in your mobile browser.</li>
                  <li>Monitor CPU/RAM, manage live streams, and preview mined clips remotely.</li>
                </ul>
              </div>

              <div>
                <h4 className="text-[11px] font-semibold text-[#777787] uppercase tracking-wider mb-2.5">
                  Authorized Devices ({devices.length})
                </h4>
                {devices.length === 0 ? (
                  <p className="text-xs text-[#777787]">No devices paired yet.</p>
                ) : (
                  <div className="space-y-2">
                    {devices.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-[#F7F7FA] border border-[#E8E7EF] text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-[#171721] flex items-center gap-1.5">
                            <Smartphone className="w-3.5 h-3.5 text-[#8057F5]" />
                            <span className="truncate">{d.device_name}</span>
                          </div>
                          <span className="text-[11px] text-[#777787]">
                            IP: {d.ip_address || 'Local Wi-Fi'} • Active:{' '}
                            {d.last_seen ? new Date(d.last_seen).toLocaleTimeString() : 'Just now'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRevoke(d.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[#EF4444] hover:bg-[#EF4444]/10 rounded-lg font-medium transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Revoke</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="p-4 rounded-xl bg-[#F7F7FA] border border-[#E8E7EF] text-xs text-[#777787] text-center">
              Pairing requires the local Shortify backend server to be online on this PC.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
