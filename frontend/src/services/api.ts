import {
  Project,
  SystemSettings,
  RoyaltyFreeMusicTrack,
  Clip,
  SystemTelemetry,
  NotificationItem,
  LiveStream,
  RemoteDevice,
  PairingInvitation,
  YouTubeInspectResult
} from '../types';

const API_ORIGIN = ((import.meta as any).env?.VITE_API_URL || '').replace(/\/+$/, '');
const API_BASE = API_ORIGIN ? `${API_ORIGIN}/api` : '/api';

export const api = {
  async getHealth(): Promise<{ status: string; ffmpeg: boolean; whisper: boolean }> {
    try {
      const res = await fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) throw new Error('Health check failed');
      return await res.json();
    } catch {
      return { status: 'offline', ffmpeg: false, whisper: false };
    }
  },

  async getSystemSettings(): Promise<SystemSettings> {
    try {
      const res = await fetch(`${API_BASE}/system/settings`, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) throw new Error('Failed to fetch settings');
      return await res.json();
    } catch {
      const stored = localStorage.getItem('shortify_system_settings');
      if (stored) {
        try {
          return JSON.parse(stored);
        } catch {
          // ignore parse failure
        }
      }
      return {
        whisper_model: 'base',
        ffmpeg_detected: false,
        ffmpeg_path: 'ffmpeg',
        ffprobe_path: 'ffprobe',
        cloud_enabled: false,
        disk_total_gb: 0,
        disk_free_gb: 0,
        max_parallel_jobs: 1,
        interface_language: 'en'
      };
    }
  },

  async saveSystemSettings(settings: Partial<SystemSettings>): Promise<boolean> {
    try {
      const existing = localStorage.getItem('shortify_system_settings');
      const merged = { ...(existing ? JSON.parse(existing) : {}), ...settings };
      localStorage.setItem('shortify_system_settings', JSON.stringify(merged));
    } catch {
      // ignore storage errors
    }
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

  async inspectYouTube(url: string): Promise<YouTubeInspectResult> {
    try {
      const res = await fetch(`${API_BASE}/youtube/inspect?url=${encodeURIComponent(url)}`, {
        signal: AbortSignal.timeout(22000)
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        return {
          success: false,
          error: data?.detail || data?.error || `Failed to inspect URL (HTTP ${res.status})`
        };
      }
      return data;
    } catch (e: any) {
      return {
        success: false,
        error: e?.message || 'Unable to reach Shortify backend to inspect YouTube video.'
      };
    }
  },

  async getProjects(): Promise<Project[]> {
    try {
      const res = await fetch(`${API_BASE}/projects`, { signal: AbortSignal.timeout(3500) });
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
  },

  createProjectWithProgress(
    formData: FormData,
    onProgress?: (percent: number) => void,
    signal?: AbortSignal
  ): Promise<Project> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE}/projects`);

      if (signal) {
        if (signal.aborted) {
          reject(new DOMException('Upload cancelled', 'AbortError'));
          return;
        }
        const abortHandler = () => xhr.abort();
        signal.addEventListener('abort', abortHandler, { once: true });
      }

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && onProgress) {
          const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
          onProgress(pct);
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            if (onProgress) onProgress(100);
            const parsed = JSON.parse(xhr.responseText);
            resolve(parsed);
          } catch {
            reject(new Error('Invalid server response while creating project.'));
          }
        } else {
          let errMessage = `Project creation failed (HTTP ${xhr.status})`;
          try {
            const errData = JSON.parse(xhr.responseText);
            errMessage = errData?.detail || errData?.message || errMessage;
          } catch {
            if (xhr.responseText) errMessage = xhr.responseText.slice(0, 260);
          }
          reject(new Error(errMessage));
        }
      };

      xhr.onerror = () => {
        reject(new Error('Network error: Unable to reach Shortify backend on http://127.0.0.1:8000.'));
      };

      xhr.onabort = () => {
        reject(new DOMException('Upload cancelled by user', 'AbortError'));
      };

      xhr.send(formData);
    });
  },

  async renameProject(id: string, name: string): Promise<Project | null> {
    try {
      const res = await fetch(`${API_BASE}/projects/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name })
      });
      if (!res.ok) throw new Error('Rename failed');
      return await res.json();
    } catch {
      const stored = localStorage.getItem('shortify_projects');
      if (stored) {
        const list: Project[] = JSON.parse(stored);
        const updated = list.map(p => (p.id === id ? { ...p, name, settings: { ...p.settings, name } } : p));
        localStorage.setItem('shortify_projects', JSON.stringify(updated));
        return updated.find(p => p.id === id) || null;
      }
      return null;
    }
  },

  async deleteProject(id: string): Promise<boolean> {
    try {
      const stored = localStorage.getItem('shortify_projects');
      if (stored) {
        const list: Project[] = JSON.parse(stored);
        localStorage.setItem('shortify_projects', JSON.stringify(list.filter(p => p.id !== id)));
      }
    } catch {
      // ignore local storage cleanup failure
    }
    try {
      const res = await fetch(`${API_BASE}/projects/${id}`, { method: 'DELETE' });
      return res.ok;
    } catch {
      return false;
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

  async getVisualAnalysis(projectId: string): Promise<any> {
    try {
      const res = await fetch(`${API_BASE}/projects/${projectId}/visual-analysis`, {
        signal: AbortSignal.timeout(3000)
      });
      if (!res.ok) return { available: false };
      return await res.json();
    } catch {
      return { available: false };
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
      return false;
    }
  },

  async deleteClip(clipId: string): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE}/clips/${clipId}`, { method: 'DELETE' });
      return res.ok;
    } catch {
      return false;
    }
  },

  async renderClip(clipId: string, updates?: Partial<Clip>): Promise<Clip | null> {
    const res = await fetch(`${API_BASE}/clips/${clipId}/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates || {})
    });
    if (!res.ok) {
      let msg = 'Render failed';
      try {
        const err = await res.json();
        msg = err?.detail || msg;
      } catch {
        // ignore parse failure
      }
      throw new Error(msg);
    }
    return await res.json();
  },

  async switchClipLayout(clipId: string, layout: 'top_bottom' | 'side_by_side' | 'pip'): Promise<Clip | null> {
    const res = await fetch(`${API_BASE}/clips/${clipId}/layout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ layout })
    });
    if (!res.ok) {
      let msg = 'Failed to switch layout';
      try {
        const err = await res.json();
        msg = err?.detail || msg;
      } catch {
        // ignore parse failure
      }
      throw new Error(msg);
    }
    return await res.json();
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
          license: 'CC0 Public Domain'
        },
        {
          id: 'upbeat-drive',
          name: 'Electronic Bounce',
          genre: 'Upbeat / High Tempo',
          duration_sec: 120,
          tempo: 'fast',
          license: 'Creative Commons 4.0 By Attribution'
        },
        {
          id: 'story-cinematic',
          name: 'Deep Resonance',
          genre: 'Cinematic / Drama',
          duration_sec: 180,
          tempo: 'medium',
          license: 'Verified Royalty Free (Commercial Use)'
        },
        {
          id: 'modern-tech',
          name: 'Silicon Horizon',
          genre: 'Ambient Tech',
          duration_sec: 135,
          tempo: 'medium',
          license: 'Creative Commons Zero'
        }
      ];
    }
  },

  // Telemetry & Hardware Safety
  async getTelemetry(): Promise<SystemTelemetry | null> {
    try {
      const res = await fetch(`${API_BASE}/system/telemetry`, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  },

  // In-App Notifications
  async getNotifications(): Promise<NotificationItem[]> {
    try {
      const res = await fetch(`${API_BASE}/notifications`, { signal: AbortSignal.timeout(2500) });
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

  // Live Stream Monitoring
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

  // Remote Mobile Pairing & Control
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
      const res = await fetch(`${API_BASE}/remote/devices`, { signal: AbortSignal.timeout(2500) });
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
