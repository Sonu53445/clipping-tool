import { 
  Project, 
  SystemSettings, 
  RoyaltyFreeMusicTrack, 
  Clip, 
  SystemTelemetry, 
  NotificationItem, 
  LiveStream, 
  RemoteDevice, 
  PairingInvitation 
} from '../types';

const API_ORIGIN = ((import.meta as any).env?.VITE_API_URL || '').replace(/\/+$/, '');
const API_BASE = API_ORIGIN ? `${API_ORIGIN}/api` : '/api';

export const api = {
  async getHealth(): Promise<{ status: string; ffmpeg: boolean; whisper: boolean }> {
    try {
      const res = await fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout(2000) });
      if (!res.ok) throw new Error('Health check failed');
      return await res.json();
    } catch {
      return { status: 'offline', ffmpeg: false, whisper: false };
    }
  },

  async getSystemSettings(): Promise<SystemSettings> {
    try {
      const res = await fetch(`${API_BASE}/system/settings`, { signal: AbortSignal.timeout(2000) });
      if (!res.ok) throw new Error('Failed to fetch settings');
      return await res.json();
    } catch {
      // Fallback local defaults
      return {
        whisper_model: 'base',
        ffmpeg_detected: false,
        ffmpeg_path: 'ffmpeg',
        ffprobe_path: 'ffprobe',
        cloud_enabled: false,
        disk_total_gb: 475,
        disk_free_gb: 194,
        max_parallel_jobs: 1,
        interface_language: 'en'
      };
    }
  },

  async saveSystemSettings(settings: Partial<SystemSettings>): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE}/system/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async getProjects(): Promise<Project[]> {
    try {
      const res = await fetch(`${API_BASE}/projects`, { signal: AbortSignal.timeout(3000) });
      if (!res.ok) throw new Error('Failed to load projects');
      return await res.json();
    } catch {
      const stored = localStorage.getItem('shortify_projects');
      return stored ? JSON.parse(stored) : [];
    }
  },

  async getProject(id: string): Promise<Project | null> {
    try {
      const res = await fetch(`${API_BASE}/projects/${id}`, { signal: AbortSignal.timeout(3000) });
      if (!res.ok) throw new Error('Failed to load project');
      return await res.json();
    } catch {
      const stored = localStorage.getItem('shortify_projects');
      if (stored) {
        const list: Project[] = JSON.parse(stored);
        return list.find(p => p.id === id) || null;
      }
      return null;
    }
  },

  async createProject(data: FormData | object): Promise<Project> {
    try {
      const isFormData = data instanceof FormData;
      const res = await fetch(`${API_BASE}/projects`, {
        method: 'POST',
        body: isFormData ? data : JSON.stringify(data),
        headers: isFormData ? undefined : { 'Content-Type': 'application/json' }
      });
      if (!res.ok) {
        let errMessage = `Project creation failed (HTTP ${res.status})`;
        try {
          const rawText = await res.text();
          if (rawText) {
            try {
              const errData = JSON.parse(rawText);
              if (typeof errData.detail === 'string') {
                errMessage = errData.detail;
              } else if (Array.isArray(errData.detail)) {
                errMessage = errData.detail.map((d: any) => d.msg || (d.loc ? `${d.loc.join('.')}: ${d.msg}` : JSON.stringify(d))).join(', ');
              } else if (errData.message) {
                errMessage = errData.message;
              } else {
                errMessage = rawText.slice(0, 300);
              }
            } catch {
              errMessage = rawText.slice(0, 300);
            }
          }
        } catch {
          errMessage = `Server returned HTTP ${res.status}: ${res.statusText || 'Unable to connect'}`;
        }
        throw new Error(errMessage);
      }
      return await res.json();
    } catch (e) {
      console.warn('API error:', e);
      throw e;
    }
  },

  async deleteProject(id: string): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE}/projects/${id}`, { method: 'DELETE' });
      return res.ok;
    } catch {
      const stored = localStorage.getItem('shortify_projects');
      if (stored) {
        const list: Project[] = JSON.parse(stored);
        localStorage.setItem('shortify_projects', JSON.stringify(list.filter(p => p.id !== id)));
      }
      return true;
    }
  },

  async cancelProject(id: string): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE}/projects/${id}/cancel`, { method: 'POST' });
      return res.ok;
    } catch {
      return false;
    }
  },

  async resumeProject(id: string): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE}/projects/${id}/resume`, { method: 'POST' });
      return res.ok;
    } catch {
      return false;
    }
  },

  async saveClip(clipId: string, updates: Partial<Clip>): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE}/clips/${clipId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      return res.ok;
    } catch {
      return true;
    }
  },

  async renderClip(clipId: string, updates?: Partial<Clip>): Promise<Clip | null> {
    try {
      const res = await fetch(`${API_BASE}/clips/${clipId}/render`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates || {})
      });
      if (!res.ok) throw new Error('Render failed');
      return await res.json();
    } catch (e) {
      console.warn('Render clip failed', e);
      return null;
    }
  },

  async switchClipLayout(clipId: string, layout: 'top_bottom' | 'side_by_side' | 'pip'): Promise<Clip | null> {
    try {
      const res = await fetch(`${API_BASE}/clips/${clipId}/layout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ layout })
      });
      if (!res.ok) throw new Error('Failed to switch layout');
      return await res.json();
    } catch (e) {
      console.warn('Switch clip layout failed', e);
      return null;
    }
  },

  getClipDownloadUrl(clipId: string, variant: 'viral' | 'reaction' | 'combined'): string {
    return `${API_BASE}/clips/${clipId}/download/${variant}`;
  },

  getProjectZipUrl(projectId: string): string {
    return `${API_BASE}/projects/${projectId}/zip`;
  },

  async getMusicTracks(): Promise<RoyaltyFreeMusicTrack[]> {
    try {
      const res = await fetch(`${API_BASE}/music/tracks`);
      if (!res.ok) throw new Error('Failed to load music');
      return await res.json();
    } catch {
      return [
        {
          id: 'lofi-chill',
          name: 'Midnight Lo-Fi Stream',
          genre: 'Lo-Fi / Relaxed',
          duration_sec: 145,
          tempo: 'slow',
          preview_url: 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=',
          license: 'CC0 Public Domain'
        },
        {
          id: 'upbeat-drive',
          name: 'Electronic Bounce',
          genre: 'Upbeat / High Tempo',
          duration_sec: 120,
          tempo: 'fast',
          preview_url: 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=',
          license: 'Creative Commons 4.0 By Attribution'
        },
        {
          id: 'story-cinematic',
          name: 'Deep Resonance',
          genre: 'Cinematic / Drama',
          duration_sec: 180,
          tempo: 'medium',
          preview_url: 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=',
          license: 'Verified Royalty Free (Commercial Use)'
        },
        {
          id: 'modern-tech',
          name: 'Silicon Horizon',
          genre: 'Ambient Tech',
          duration_sec: 135,
          tempo: 'medium',
          preview_url: 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=',
          license: 'Creative Commons Zero'
        }
      ];
    }
  },

  // -------------------------------------------------------------
  // Telemetry & Hardware Safety
  // -------------------------------------------------------------
  async getTelemetry(): Promise<SystemTelemetry | null> {
      try {
        const res = await fetch(`${API_BASE}/system/telemetry`, { signal: AbortSignal.timeout(2000) });
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    },

    // -------------------------------------------------------------
    // In-App Notifications
    // -------------------------------------------------------------
    async getNotifications(): Promise<NotificationItem[]> {
      try {
        const res = await fetch(`${API_BASE}/notifications`, { signal: AbortSignal.timeout(2000) });
        if (!res.ok) return [];
        return await res.json();
      } catch {
        return [];
      }
    },

    async markNotificationRead(id: string): Promise<boolean> {
      try {
        const res = await fetch(`${API_BASE}/notifications/${id}/read`, { method: 'POST' });
        return res.ok;
      } catch {
        return false;
      }
    },

    async clearNotifications(): Promise<boolean> {
      try {
        const res = await fetch(`${API_BASE}/notifications`, { method: 'DELETE' });
        return res.ok;
      } catch {
        return false;
      }
    },

    // -------------------------------------------------------------
    // Live Stream Monitoring
    // -------------------------------------------------------------
    async getLiveStreams(): Promise<LiveStream[]> {
      try {
        const res = await fetch(`${API_BASE}/streams`, { signal: AbortSignal.timeout(2500) });
        if (!res.ok) return [];
        return await res.json();
      } catch {
        return [];
      }
    },

    async startLiveStream(data: {
      title: string;
      platform: string;
      stream_url: string;
      channel_name?: string;
      segment_duration?: number;
      aspect_ratio?: string;
    }): Promise<any> {
      const res = await fetch(`${API_BASE}/streams/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (!res.ok) {
        let msg = 'Failed to start live stream';
        try {
          const raw = await res.text();
          const parsed = JSON.parse(raw);
          msg = parsed.detail || raw;
        } catch {
          // ignore parsing error
        }
        throw new Error(msg);
      }
      return await res.json();
    },

    async stopLiveStream(streamId: string): Promise<boolean> {
      try {
        const res = await fetch(`${API_BASE}/streams/${streamId}/stop`, { method: 'POST' });
        return res.ok;
      } catch {
        return false;
      }
    },

    async getStreamClips(streamId: string): Promise<Clip[]> {
      try {
        const res = await fetch(`${API_BASE}/streams/${streamId}/clips`, { signal: AbortSignal.timeout(3000) });
        if (!res.ok) return [];
        return await res.json();
      } catch {
        return [];
      }
    },

    // -------------------------------------------------------------
    // Remote Mobile Pairing & Control
    // -------------------------------------------------------------
    async createPairingInvitation(deviceName: string = 'Mobile Browser'): Promise<PairingInvitation | null> {
      try {
        const res = await fetch(`${API_BASE}/remote/pair`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ device_name: deviceName })
        });
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    },

    async getRemoteDevices(): Promise<RemoteDevice[]> {
      try {
        const res = await fetch(`${API_BASE}/remote/devices`, { signal: AbortSignal.timeout(2000) });
        if (!res.ok) return [];
        return await res.json();
      } catch {
        return [];
      }
    },

    async revokeRemoteDevice(deviceId: string): Promise<boolean> {
      try {
        const res = await fetch(`${API_BASE}/remote/devices/${deviceId}`, { method: 'DELETE' });
        return res.ok;
      } catch {
        return false;
      }
    }
};
