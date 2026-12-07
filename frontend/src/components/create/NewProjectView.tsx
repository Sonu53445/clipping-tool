import React from 'react';
import { Language } from '../../i18n/translations';
import { ProjectSettings, YouTubeInspectResult, Clip } from '../../types';
import { VideoSourceInput } from './VideoSourceInput';
import { ProjectSettingsForm } from './ProjectSettingsForm';
import { LiveStreamsView } from '../streams/LiveStreamsView';

interface NewProjectViewProps {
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
  projectSettings: ProjectSettings;
  onProjectSettingsChange: (settings: ProjectSettings) => void;
  onSubmit: () => void;
  isLoading: boolean;
  canSubmit: boolean;
  uploadProgress: number | null;
  onCancelUpload?: () => void;
  onBackFromLive: () => void;
  onOpenStreamClipInEditor?: (clip: Clip) => void;
  lang: Language;
}

export const NewProjectView: React.FC<NewProjectViewProps> = ({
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
  projectSettings,
  onProjectSettingsChange,
  onSubmit,
  isLoading,
  canSubmit,
  uploadProgress,
  onCancelUpload,
  onBackFromLive,
  onOpenStreamClipInEditor,
  lang,
}) => {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6 animate-fadeIn">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#171721]">
          Create New Project
        </h1>
        <p className="text-sm text-[#777787] mt-1">
          Choose your video source, verify metadata, and launch Shortify&apos;s AI highlight & reaction pipeline.
        </p>
      </div>

      <VideoSourceInput
        sourceType={sourceType}
        onSourceTypeChange={onSourceTypeChange}
        youtubeUrl={youtubeUrl}
        onYoutubeUrlChange={onYoutubeUrlChange}
        selectedFile={selectedFile}
        onFileSelect={onFileSelect}
        youtubeConfirm={youtubeConfirm}
        onYoutubeConfirmChange={onYoutubeConfirmChange}
        inspectedMeta={inspectedMeta}
        onInspectedMetaChange={(meta) => {
          onInspectedMetaChange(meta);
          if (meta?.success && meta.title && !projectSettings.name.trim()) {
            onProjectSettingsChange({
              ...projectSettings,
              name: meta.title,
              source_duration_sec: meta.duration,
              source_thumbnail: meta.thumbnail,
            });
          }
        }}
        uploadProgress={uploadProgress}
        onCancelUpload={onCancelUpload}
        lang={lang}
      />

      {sourceType === 'live' ? (
        <LiveStreamsView
          embedded
          onBack={onBackFromLive}
          onOpenEditor={onOpenStreamClipInEditor}
        />
      ) : (
        <ProjectSettingsForm
          settings={projectSettings}
          onChange={onProjectSettingsChange}
          onSubmit={onSubmit}
          isLoading={isLoading}
          canSubmit={canSubmit}
          lang={lang}
        />
      )}
    </div>
  );
};
