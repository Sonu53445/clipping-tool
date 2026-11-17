import React, { useState, useEffect } from 'react';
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
        api.getRemoteDevices()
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-gray-100 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-purple-50 to-indigo-50/50">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center font-bold text-lg shadow-md shadow-purple-200">
              📱
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900">Mobile Browser Remote Control</h2>
              <p className="text-xs text-gray-500">Control Shortify from any phone on the same Wi-Fi</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-white/80 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-6">
          {loading && !invitation ? (
            <div className="text-center py-8 text-gray-400">
              <div className="w-8 h-8 border-2 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <p className="text-sm">Generating secure connection invitation...</p>
            </div>
          ) : invitation ? (
            <div className="space-y-5">
              {/* Connection Box */}
              <div className="p-5 rounded-2xl bg-purple-50/60 border border-purple-200/80 text-center">
                <p className="text-xs font-semibold text-purple-700 tracking-wider uppercase mb-1">
                  1. Scan or Open URL On Your Phone
                </p>
                <div className="mt-3 flex items-center justify-center">
                  <div className="p-3 bg-white rounded-xl shadow-inner border border-purple-100 font-mono text-sm text-purple-900 break-all select-all flex items-center justify-between w-full">
                    <span>{invitation.remote_url}</span>
                    <button
                      onClick={() => handleCopy(invitation.remote_url)}
                      className="ml-2 px-3 py-1 bg-purple-600 text-white text-xs font-semibold rounded-lg hover:bg-purple-700 transition-colors shrink-0"
                    >
                      {copied ? '✓ Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-purple-100 flex items-center justify-around">
                  <div>
                    <span className="text-[11px] text-gray-500 block uppercase font-medium">Local Wi-Fi IP</span>
                    <span className="text-sm font-bold text-gray-800">{invitation.lan_ip}</span>
                  </div>
                  <div className="h-8 w-px bg-purple-200" />
                  <div>
                    <span className="text-[11px] text-gray-500 block uppercase font-medium">Pairing PIN</span>
                    <span className="text-lg font-mono font-black text-purple-700 tracking-widest">{invitation.pin}</span>
                  </div>
                </div>
              </div>

              {/* Instructions */}
              <div className="text-xs text-gray-600 space-y-2 bg-gray-50 p-4 rounded-xl border border-gray-100">
                <div className="font-semibold text-gray-800 flex items-center space-x-1.5">
                  <span>ℹ️</span>
                  <span>How it works:</span>
                </div>
                <ul className="list-disc list-inside space-y-1 pl-1 text-gray-500">
                  <li>Your phone and this PC must be connected to the same Wi-Fi.</li>
                  <li>No App Store or Play Store installation required.</li>
                  <li>Monitor CPU/RAM, start/stop live streams, and preview mined clips on your phone.</li>
                </ul>
              </div>

              {/* Authorized Paired Devices */}
              <div>
                <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2.5">
                  Authorized Devices ({devices.length})
                </h4>
                {devices.length === 0 ? (
                  <p className="text-xs text-gray-400 italic">No devices paired yet.</p>
                ) : (
                  <div className="space-y-2">
                    {devices.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-100 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-gray-800 flex items-center space-x-1.5">
                            <span>📱</span>
                            <span>{d.device_name}</span>
                          </div>
                          <span className="text-[11px] text-gray-400">
                            IP: {d.ip_address || 'Local Wi-Fi'} • Last active: {d.last_seen ? new Date(d.last_seen).toLocaleTimeString() : 'Just now'}
                          </span>
                        </div>
                        <button
                          onClick={() => handleRevoke(d.id)}
                          className="px-2.5 py-1 text-red-600 hover:bg-red-50 rounded-lg font-medium transition-colors"
                        >
                          Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
