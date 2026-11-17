import React, { useState, useRef } from 'react';
import { Youtube, UploadCloud, Link as LinkIcon, FileVideo, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { Language, translations } from '../../i18n/translations';

interface VideoSourceInputProps {
  sourceType: 'youtube' | 'upload';
  onSourceTypeChange: (type: 'youtube' | 'upload') => void;
  youtubeUrl: string;
  onYoutubeUrlChange: (url: string) => void;
  selectedFile: File | null;
  onFileSelect: (file: File | null) => void;
  youtubeConfirm: boolean;
  onYoutubeConfirmChange: (confirm: boolean) => void;
  lang: Language;
}

export const VideoSourceInput: React.FC<VideoSourceInputProps> = ({
  sourceType,
  onSourceTypeChange,
  youtubeUrl,
  onYoutubeUrlChange,
  selectedFile,
  onFileSelect,
  youtubeConfirm,
  onYoutubeConfirmChange,
  lang,
}) => {
  const t = translations[lang];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);

  // Validate YouTube URL
  const handleUrlChange = (value: string) => {
    onYoutubeUrlChange(value);
    if (!value.trim()) {
      setUrlError(null);
      return;
    }
    const ytRegex = /(?:v=|\/v\/|\/embed\/|\/shorts\/|\/live\/|youtu\.be\/|\/e\/)([\w-]{11})|youtube\.com\/.*[?&]v=([\w-]{11})|^[\w-]{11}$/i;
    if (!ytRegex.test(value.trim())) {
      setUrlError('Please enter a valid YouTube video link (e.g. https://www.youtube.com/watch?v=...)');
    } else {
      setUrlError(null);
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        handleUrlChange(text.trim());
      }
    } catch {
      // Clipboard access denied or unsupported
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      validateAndSetFile(file);
    }
  };

  const validateAndSetFile = (file: File) => {
    const validExtensions = ['.mp4', '.mov', '.mkv', '.webm', '.avi'];
    const nameLower = file.name.toLowerCase();
    const isValid = validExtensions.some(ext => nameLower.endsWith(ext));
    if (!isValid) {
      alert('Please upload a video file (.mp4, .mov, .mkv, .webm)');
      return;
    }
    onFileSelect(file);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes >= 1024 * 1024 * 1024) {
      return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
    }
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  return (
    <div className="bg-white rounded-2xl border border-zinc-200 shadow-card p-6 sm:p-8">
      {/* Source Toggle Tabs */}
      <div className="flex border-b border-zinc-100 pb-5 mb-6">
        <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-100/80 rounded-xl w-full max-w-md mx-auto">
          <button
            type="button"
            onClick={() => onSourceTypeChange('youtube')}
            className={`flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-sm font-medium transition-all ${
              sourceType === 'youtube'
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Youtube className={`w-4 h-4 ${sourceType === 'youtube' ? 'text-red-600' : 'text-zinc-400'}`} />
            <span>{t.tabYouTube}</span>
          </button>

          <button
            type="button"
            onClick={() => onSourceTypeChange('upload')}
            className={`flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-sm font-medium transition-all ${
              sourceType === 'upload'
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <FileVideo className={`w-4 h-4 ${sourceType === 'upload' ? 'text-brand-600' : 'text-zinc-400'}`} />
            <span>{t.tabUpload}</span>
          </button>
        </div>
      </div>

      {/* YouTube Input View */}
      {sourceType === 'youtube' && (
        <div className="space-y-4 max-w-2xl mx-auto">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <LinkIcon className="h-4 w-4 text-zinc-400" />
            </div>
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => handleUrlChange(e.target.value)}
              placeholder={t.urlPlaceholder}
              className={`w-full pl-10 pr-24 py-3.5 rounded-xl border text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 transition-all ${
                urlError 
                  ? 'border-red-300 focus:border-red-400 focus:ring-red-100' 
                  : 'border-zinc-200 focus:border-zinc-400 focus:ring-zinc-100'
              }`}
            />
            <div className="absolute inset-y-0 right-0 pr-2 flex items-center">
              <button
                type="button"
                onClick={handlePaste}
                className="px-3 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors"
              >
                {t.pasteBtn}
              </button>
            </div>
          </div>

          {urlError && (
            <div className="flex items-center gap-1.5 text-xs text-red-600 mt-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{urlError}</span>
            </div>
          )}

          {/* YouTube confirmation checkbox */}
          <div className="flex items-start gap-2.5 pt-2">
            <input
              type="checkbox"
              id="ytConfirm"
              checked={youtubeConfirm}
              onChange={(e) => onYoutubeConfirmChange(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-400 cursor-pointer"
            />
            <label htmlFor="ytConfirm" className="text-xs text-zinc-600 cursor-pointer leading-relaxed">
              {t.youtubeConfirm}
              <span className="block text-[11px] text-zinc-400">
                Verifies video metadata, duration, and stream availability before processing starts.
              </span>
            </label>
          </div>
        </div>
      )}

      {/* Local Video Upload View */}
      {sourceType === 'upload' && (
        <div className="max-w-2xl mx-auto">
          {!selectedFile ? (
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-8 sm:p-10 text-center cursor-pointer transition-all ${
                isDragging 
                  ? 'border-brand-500 bg-brand-50/50' 
                  : 'border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50/50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/quicktime,video/x-matroska,video/webm"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    validateAndSetFile(e.target.files[0]);
                  }
                }}
                className="hidden"
              />
              <div className="w-12 h-12 rounded-xl bg-zinc-100 flex items-center justify-center mx-auto text-zinc-600 mb-3 group-hover:scale-105 transition-transform">
                <UploadCloud className="w-6 h-6 text-zinc-500" />
              </div>
              <h3 className="text-sm font-semibold text-zinc-800">
                {t.dragDropTitle}
              </h3>
              <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
                {t.dragDropSubtitle}
              </p>
              <button
                type="button"
                className="mt-4 px-4 py-2 bg-white border border-zinc-200 hover:border-zinc-300 text-zinc-700 text-xs font-medium rounded-lg shadow-2xs hover:bg-zinc-50 transition-colors"
              >
                {t.chooseFileBtn}
              </button>
            </div>
          ) : (
            <div className="border border-zinc-200 rounded-xl p-4 bg-zinc-50/60 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-900 truncate">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-zinc-500">
                    {formatFileSize(selectedFile.size)} • Ready for processing
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onFileSelect(null)}
                className="p-1.5 text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200/60 rounded-lg transition-colors"
                title="Remove video file"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
