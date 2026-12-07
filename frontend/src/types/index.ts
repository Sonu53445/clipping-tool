export type AspectRatio = '9:16' | '1:1' | '16:9';

export type Category =
  | 'Entertainment/Funny'
  | 'Education'
  | 'Motivation'
  | 'Podcast/Interview'
  | 'Business/Finance'
  | 'Storytelling'
  | 'Gaming'
  | 'News/Commentary'
  | 'General';

export type CaptionStyle = 'basic' | 'animated' | 'premium';

export type ProjectStatus = 'draft' | 'processing' | 'completed' | 'failed' | 'cancelled';

export type StageStatus = 'pending' | 'in_progress' | 'completed' | 'failed' | 'skipped';

export type NavTab =
  | 'overview'
  | 'create'
  | 'processing'
  | 'results'
  | 'editor'
  | 'projects'
  | 'clips'
  | 'exports'
  | 'streams'
  | 'settings'
  | 'help';

export interface StageInfo {
  id: string;
  stage_key?: string;
  name: string;
  description: string;
  status: StageStatus;
  progress: number; // 0 to 100
  detail?: string;
  started_at?: string;
  completed_at?: string;
}

export interface WordTimestamp {
  word: string;
  start: number; // seconds
  end: number;   // seconds
}

export interface TranscriptSegment {
  id: string;
  start: number; // seconds
  end: number;   // seconds
  text: string;
  speaker?: string;
  words?: WordTimestamp[];
}

export interface ClipMetadata {
  title: string;
  description: string;
  hashtags: string[];
}

export interface Clip {
  id: string;
  project_id: string;
  title: string;
  start_time: number; // seconds
  end_time: number;   // seconds
  duration: number;   // seconds
  aspect_ratio: AspectRatio;
  resolution?: '720p' | '1080p';
  viral_score: number; // 0 to 100
  viral_reason: string;
  viral_factors?: {
    hook_strength: number;      // 0-100
    pacing_score: number;       // 0-100
    emotional_charge: number;   // 0-100
    engagement_density: number; // 0-100
  };
  thumbnail_url?: string;
  video_url?: string;
  status: 'ready' | 'rendering' | 'exported';

  // Editor parameters
  transcript_text?: string;
  segments?: TranscriptSegment[];
  subtitles_enabled?: boolean;
  caption_style: CaptionStyle;
  caption_font_size?: number;
  caption_color?: string;
  caption_highlight_color?: string;
  caption_position?: 'top' | 'middle' | 'bottom';

  // Reframing
  crop_x: number; // -50 to 50 (% offset from center)
  crop_y: number; // -50 to 50 (% offset from center)
  zoom: number;   // 1.0 to 2.5
  face_tracking: boolean;

  // Audio
  music_track_id?: string;
  music_volume: number; // 0 to 100
  speech_volume: number; // 0 to 100

  // Metadata
  metadata: ClipMetadata;

  // Dual-Video & Streamer Reaction System
  viral_video_path?: string;
  viral_video_url?: string;
  reaction_video_path?: string;
  reaction_video_url?: string;
  combined_video_path?: string;
  combined_video_url?: string;
  reaction_layout?: 'top_bottom' | 'side_by_side' | 'pip';
  has_facecam?: boolean;
  facecam_data?: {
    corner?: string;
    bbox?: number[];
    visibility_ratio?: number;
  };

  created_at: string;
  updated_at: string;
}

export interface ProjectSettings {
  name: string;
  source_type: 'youtube' | 'upload';
  source_url?: string;
  source_filename?: string;
  source_filesize_mb?: number;
  source_duration_sec?: number;
  source_thumbnail?: string;
  mode: 'auto' | 'manual';
  clip_count: number;
  duration_min: number;
  duration_max: number;
  aspect_ratios: AspectRatio[];
  category: Category;
  spoken_language: string;
  subtitle_language: string;
  caption_style: CaptionStyle;
  whisper_model?: 'tiny' | 'base' | 'small';
  youtube_confirm: boolean;
}

export interface Project {
  id: string;
  name: string;
  settings: ProjectSettings;
  status: ProjectStatus;
  progress: number; // 0 to 100
  duration?: number;
  current_stage_id?: string;
  stages: StageInfo[];
  clips: Clip[];
  transcript?: TranscriptSegment[];
  source_video_path?: string;
  source_video_url?: string;
  error_message?: string;
  created_at: string;
  updated_at: string;
  disk_usage_bytes?: number;
}

export interface SystemSettings {
  whisper_model: 'tiny' | 'base' | 'small';
  ffmpeg_detected: boolean;
  ffmpeg_path: string;
  ffprobe_path: string;
  cloud_groq_key?: string;
  cloud_openai_key?: string;
  cloud_gemini_key?: string;
  gemini_api_key?: string;
  gemini_model?: string;
  cloud_enabled: boolean;
  disk_total_gb: number;
  disk_free_gb: number;
  max_parallel_jobs: number;
  interface_language: 'en' | 'hi';
  // Persisted Creator Preferences
  creator_name?: string;
  default_aspect_ratio?: AspectRatio;
  default_clip_duration?: '15-30' | '30-60' | '60-90';
  default_caption_style?: CaptionStyle;
  default_caption_position?: 'top' | 'middle' | 'bottom';
  default_subtitle_language?: string;
  default_export_resolution?: '720p' | '1080p';
}

export interface YouTubeInspectResult {
  success: boolean;
  title?: string;
  duration?: number;
  uploader?: string;
  thumbnail?: string;
  view_count?: number;
  description?: string;
  error?: string;
}

export interface RoyaltyFreeMusicTrack {
  id: string;
  name: string;
  genre: string;
  duration_sec: number;
  tempo: 'slow' | 'medium' | 'fast';
  preview_url?: string;
  license: string;
}

export interface SystemTelemetry {
  status: string;
  health: 'healthy' | 'warning' | 'critical';
  throttling_recommended: boolean;
  cpu: {
    percent: number;
    cores: number;
    physical_cores: number;
  };
  ram: {
    percent: number;
    total_gb: number;
    used_gb: number;
    available_gb: number;
    low_memory_warning: boolean;
  };
  disk: {
    percent: number;
    total_gb: number;
    free_gb: number;
  };
  hardware_mode: string;
  cloud_engine: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title?: string;
  message: string;
  data?: any;
  link?: string;
  is_read: boolean;
  created_at: string;
}

export interface LiveStream {
  id: string;
  title: string;
  platform: 'YouTube Live' | 'Twitch' | 'RTMP' | 'Facebook Live' | 'Instagram Live' | string;
  stream_url: string;
  channel_name: string;
  status: 'starting' | 'connecting' | 'live' | 'reconnecting' | 'stopped' | 'error';
  segments_recorded: number;
  clips_generated: number;
  output_folder: string;
  error_message?: string;
  created_at: string;
}

export interface RemoteDevice {
  id: string;
  device_name: string;
  device_type: string;
  last_seen: string;
  is_active: boolean;
  ip_address?: string;
  created_at: string;
}

export interface PairingInvitation {
  pin: string;
  token: string;
  device_id: string;
  device_name: string;
  lan_ip: string;
  remote_url: string;
  instructions: string;
}
