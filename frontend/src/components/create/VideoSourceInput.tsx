import React, { useState, useRef } from 'react';
import {
  Youtube,
  UploadCloud,
  Link as LinkIcon,
  FileVideo,
  X,
  CheckCircle2,
  AlertCircle,
  Radio,
  Search,
  Loader2,
  Clock,
  User,
} from 'lucide-react';
import { YouTubeInspectResult } from '../../types';
import { Language, translations } from '../../i18n/translations';
import { api } from '../../services/api';

interface VideoSourceInputProps {
  sourceType: 'youtube' | 'upload' | 'live';
  onSourceTypeChange: (type: 'youtube' | 'upload' | 'live') => void;
  youtubeUrl: string;
  onYoutubeUrlChange: (url: string) => void;
  selectedFile: File | null;
  onFileSelect: (file: File | null) => void;
  youtubeConfirm: boolean;
  onYoutubeConfirmChange: (confirm: boolean) => void;
  inspectedMeta: YouTubeInspectResult | null;
  onInspectedMetaChange: (meta: YouTubeInspectResult | null) => void;
  uploadProgress: number | null;
  onCancelUpload?: () => void;
  lang: Language;
}

const YT_REGEX =
  /(?:v=|\/v\/|\/embed\/|\/shorts\/|\/live\/|youtu\.be\/|\/e\/)([\w-]{11})|youtube\.com\/.*[?&]v=([\w-]{11})|^[\w-]{11}$/i;

export const VideoSourceInput: React.FC<VideoSourceInputProps> = ({
  sourceType,
  onSourceTypeChange,
  youtubeUrl,
  onYoutubeUrlChange,
  selectedFile,
  onFileSelect,
  youtubeConfirm,
  onYoutubeConfirmChange,
  inspectedMeta,
  onInspectedMetaChange,
  uploadProgress,
  onCancelUpload,
  lang,
}) => {
  const t = translations[lang];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [inspecting, setInspecting] = useState(false);

  const handleUrlChange = (value: string) => {
    onYoutubeUrlChange(value);
    onInspectedMetaChange(null);
    if (!value.trim()) {
      setUrlError(null);
      return;
    }
    if (!YT_REGEX.test(value.trim())) {
      setUrlError(
        'Enter a valid YouTube link (e.g., https://www.youtube.com/watch?v=... or https://youtu.be/...).'
      );
    } else {
      setUrlError(null);
    }
  };

  const handleInspectYouTube = async () => {
    const trimmed = youtubeUrl.trim();
    if (!trimmed || !YT_REGEX.test(trimmed)) {
      setUrlError('Please enter a valid YouTube URL first.');
      return;
    }
    setInspecting(true);
    setUrlError(null);
    const res = await api.inspectYouTube(trimmed);
    setInspecting(false);
    if (!res.success) {
      onInspectedMetaChange(null);
      setUrlError(res.error || 'Could not inspect this YouTube video.');
    } else {
      onInspectedMetaChange(res);
      onYoutubeConfirmChange(true);
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        handleUrlChange(text.trim());
      }
    } catch {
      // Clipboard access denied
    }
  };

  const validateAndSetFile = (file: File) => {
    const validExtensions = ['.mp4', '.mov', '.mkv', '.webm', '.avi'];
    const nameLower = file.name.toLowerCase();
    const isValid = validExtensions.some((ext) => nameLower.endsWith(ext));
    if (!isValid) {
      setFileError('Unsupported file format. Please select an MP4, MOV, MKV, WEBM, or AVI file.');
      return;
    }
    setFileError(null);
    onFileSelect(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes >= 1024 * 1024 * 1024) {
      return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
    }
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const formatDuration = (sec?: number) => {
    if (!sec) return '';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E8E7EF] shadow-card p-5 sm:p-6 space-y-5">
      {/* 3-Tab Import Switcher */}
      <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F7F7FA] border border-[#E8E7EF] rounded-xl max-w-xl">
        <button
          type="button"
          onClick={() => onSourceTypeChange('youtube')}
          className={`flex items-center justify-center gap-2 py-2 px-3 rounded-[9px] text-xs font-medium transition-colors ${
            sourceType === 'youtube'
              ? 'bg-white text-[#171721] shadow-subtle font-semibold'
              : 'text-[#777787] hover:text-[#171721]'
          }`}
        >
          <Youtube className={`w-4 h-4 ${sourceType === 'youtube' ? 'text-[#EF4444]' : ''}`} />
          <span>{t.tabYouTube}</span>
        </button>

        <button
          type="button"
          onClick={() => onSourceTypeChange('upload')}
          className={`flex items-center justify-center gap-2 py-2 px-3 rounded-[9px] text-xs font-medium transition-colors ${
            sourceType === 'upload'
              ? 'bg-white text-[#171721] shadow-subtle font-semibold'
              : 'text-[#777787] hover:text-[#171721]'
          }`}
        >
          <FileVideo className={`w-4 h-4 ${sourceType === 'upload' ? 'text-[#8057F5]' : ''}`} />
          <span>{t.tabUpload}</span>
        </button>

        <button
          type="button"
          onClick={() => onSourceTypeChange('live')}
          className={`flex items-center justify-center gap-2 py-2 px-3 rounded-[9px] text-xs font-medium transition-colors ${
            sourceType === 'live'
              ? 'bg-white text-[#171721] shadow-subtle font-semibold'
              : 'text-[#777787] hover:text-[#171721]'
          }`}
        >
          <Radio className={`w-4 h-4 ${sourceType === 'live' ? 'text-[#EF4444]' : ''}`} />
          <span>Live Sources</span>
        </button>
      </div>

      {/* A. YouTube Import */}
      {sourceType === 'youtube' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <LinkIcon className="h-4 w-4 text-[#777787]" />
              </div>
              <input
                type="url"
                value={youtubeUrl}
                onChange={(e) => handleUrlChange(e.target.value)}
                placeholder={t.urlPlaceholder}
                className={`w-full pl-10 pr-20 py-3 rounded-[10px] border text-sm text-[#171721] placeholder:text-[#777787]/60 focus:outline-none focus:ring-2 transition-all ${
                  urlError
                    ? 'border-[#EF4444] focus:ring-[#EF4444]/20'
                    : 'border-[#E8E7EF] focus:border-[#8057F5] focus:ring-[#8057F5]/15'
                }`}
              />
              <button
                type="button"
                onClick={handlePaste}
                className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 text-xs font-medium text-[#777787] hover:text-[#171721] bg-[#F7F7FA] hover:bg-[#EAE9F2] rounded-lg transition-colors"
              >
                {t.pasteBtn}
              </button>
            </div>

            <button
              type="button"
              onClick={handleInspectYouTube}
              disabled={inspecting || !youtubeUrl.trim()}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-[10px] border border-[#E8E7EF] bg-[#F7F7FA] hover:bg-[#EAE9F2] disabled:opacity-50 text-xs font-semibold text-[#171721] transition-colors shrink-0"
            >
              {inspecting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8057F5]" />
              ) : (
                <Search className="w-3.5 h-3.5 text-[#8057F5]" />
              )}
              <span>{inspecting ? 'Inspecting...' : 'Inspect Video'}</span>
            </button>
          </div>

          {urlError && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/25 text-xs text-[#EF4444]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{urlError}</span>
            </div>
          )}

          {inspectedMeta?.success && (
            <div className="p-3.5 rounded-xl bg-[#F7F7FA] border border-[#E8E7EF] flex flex-col sm:flex-row gap-3.5 items-start sm:items-center animate-fadeIn">
              {inspectedMeta.thumbnail && (
                <img
                  src={inspectedMeta.thumbnail}
                  alt={inspectedMeta.title}
                  className="w-32 aspect-video object-cover rounded-lg border border-[#E8E7EF] shrink-0"
                />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#22C55E]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Video verified & ready to import</span>
                </div>
                <p className="text-sm font-semibold text-[#171721] line-clamp-1">
                  {inspectedMeta.title}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#777787]">
                  {inspectedMeta.uploader && (
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3 h-3" />
                      {inspectedMeta.uploader}
                    </span>
                  )}
                  {inspectedMeta.duration ? (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3" />
                      {formatDuration(inspectedMeta.duration)}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          )}

          <label className="flex items-start gap-2.5 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={youtubeConfirm}
              onChange={(e) => onYoutubeConfirmChange(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#E8E7EF] text-[#8057F5] focus:ring-[#8057F5]"
            />
            <span className="text-xs text-[#171721] leading-relaxed">
              {t.youtubeConfirm}
              <span className="block text-[11px] text-[#777787]">
                Maximum video duration supported: up to 2 hours (downloaded locally during processing).
              </span>
            </span>
          </label>
        </div>
      )}

      {/* B. Local Video Upload */}
      {sourceType === 'upload' && (
        <div className="space-y-3">
          {!selectedFile ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-[#8057F5] bg-[#F3EEFF]/60'
                  : 'border-[#E8E7EF] hover:border-[#A78BFA] hover:bg-[#F7F7FA]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".mp4,.mov,.mkv,.webm,.avi,video/*"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    validateAndSetFile(e.target.files[0]);
                  }
                }}
                className="hidden"
              />
              <div className="w-11 h-11 rounded-xl bg-[#F3EEFF] text-[#8057F5] flex items-center justify-center mx-auto mb-3">
                <UploadCloud className="w-5 h-5" />
              </div>
              <h3 className="font-heading text-sm font-semibold text-[#171721]">
                {t.dragDropTitle}
              </h3>
              <p className="text-xs text-[#777787] mt-1 max-w-md mx-auto">
                Supported formats: MP4, MOV, MKV, WEBM, AVI • Recommended max: 4 GB / 2 hours.
              </p>
              <button
                type="button"
                className="mt-4 px-4 py-2 bg-white border border-[#E8E7EF] hover:bg-[#F7F7FA] text-[#171721] text-xs font-medium rounded-[10px] transition-colors shadow-subtle"
              >
                {t.chooseFileBtn}
              </button>
            </div>
          ) : (
            <div className="border border-[#E8E7EF] rounded-xl p-4 bg-[#F7F7FA] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#22C55E]/15 text-[#22C55E] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#171721] truncate">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs text-[#777787] tabular-nums">
                      {formatFileSize(selectedFile.size)} • Ready to upload & process
                    </p>
                  </div>
                </div>

                {uploadProgress === null && (
                  <button
                    type="button"
                    onClick={() => {
                      onFileSelect(null);
                      setFileError(null);
                    }}
                    className="p-1.5 text-[#777787] hover:text-[#171721] hover:bg-white rounded-lg transition-colors"
                    title="Remove selected file"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {uploadProgress !== null && (
                <div className="space-y-1.5 pt-2 border-t border-[#E8E7EF]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#171721]">
                      Uploading video to local engine...
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-[#8057F5] tabular-nums">
                        {uploadProgress}%
                      </span>
                      {onCancelUpload && (
                        <button
                          type="button"
                          onClick={onCancelUpload}
                          className="text-xs font-medium text-[#EF4444] hover:underline"
                        >
                          Cancel Upload
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white border border-[#E8E7EF] overflow-hidden">
                    <div
                      className="h-full bg-[#8057F5] transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {fileError && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/25 text-xs text-[#EF4444]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{fileError}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
