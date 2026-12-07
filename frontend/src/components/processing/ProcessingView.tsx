import React, { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Terminal,
  XOctagon,
  RefreshCw,
  ArrowLeft,
  UploadCloud,
  XCircle,
  Loader2,
  Film,
  Youtube,
  ShieldCheck,
} from 'lucide-react';
import { Project } from '../../types';
import { Language, translations } from '../../i18n/translations';

interface ProcessingViewProps {
  project: Project;
  onCancel: () => void;
  onResume?: (projectId: string) => void;
  onBackToCreate: (sourceType?: 'youtube' | 'upload') => void;
  onBackToOverview: () => void;
  lang: Language;
}

export const ProcessingView: React.FC<ProcessingViewProps> = ({
  project,
  onCancel,
  onResume,
  onBackToCreate,
  onBackToOverview,
  lang,
}) => {
  const t = translations[lang];
  const [stagesExpanded, setStagesExpanded] = useState(true);
  const [showLogs, setShowLogs] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isResuming, setIsResuming] = useState(false);

  const stages = project.stages || [];
  const isFailed = project.status === 'failed';
  const isCancelled = project.status === 'cancelled';
  const isProcessing = project.status === 'processing';
  const progressValue = Math.max(0, Math.min(100, project.progress ?? 0));

  const stage3 = stages.find(
    (s) => s.stage_key === 'stage_3' || s.name.toLowerCase().includes('whisper')
  );
  const isTranscribing = stage3?.status === 'in_progress';

  let chunkCurrent: number | null = null;
  let chunkTotal: number | null = null;
  let elapsedStr: string | null = null;

  if (stage3?.detail) {
    const chunkMatch = stage3.detail.match(/chunk\s+(\d+)\/(\d+)/i);
    if (chunkMatch) {
      chunkCurrent = parseInt(chunkMatch[1], 10);
      chunkTotal = parseInt(chunkMatch[2], 10);
    }
    const elapsedMatch = stage3.detail.match(/Elapsed:\s*([^\s•]+(?:\s+[^\s•]+)?)/i);
    if (elapsedMatch) {
      elapsedStr = elapsedMatch[1];
    }
  }

  const whisperModelName = project.settings?.whisper_model || 'base';

  const handleCancelClick = () => {
    setIsCancelling(true);
    onCancel();
    setTimeout(() => setIsCancelling(false), 2000);
  };

  const handleResumeClick = () => {
    if (onResume) {
      setIsResuming(true);
      onResume(project.id);
      setTimeout(() => setIsResuming(false), 2000);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-7 px-4 sm:px-6 space-y-6 animate-fadeIn">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToOverview}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#777787] hover:text-[#171721] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Overview</span>
        </button>

        <div className="flex items-center gap-2">
          {isProcessing && (
            <button
              type="button"
              onClick={handleCancelClick}
              disabled={isCancelling}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#EF4444] bg-[#EF4444]/10 hover:bg-[#EF4444]/15 rounded-[10px] transition-colors disabled:opacity-50"
            >
              <XOctagon className="w-3.5 h-3.5" />
              <span>{isCancelling ? 'Cancelling...' : t.cancelJob}</span>
            </button>
          )}

          {(isFailed || isCancelled) && onResume && (
            <button
              type="button"
              onClick={handleResumeClick}
              disabled={isResuming}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#8057F5] hover:bg-[#6F44EB] rounded-[10px] transition-colors shadow-subtle disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isResuming ? 'animate-spin' : ''}`} />
              <span>{isResuming ? 'Resuming...' : 'Resume from Checkpoint'}</span>
            </button>
          )}

          {(isFailed || isCancelled) && (
            <button
              type="button"
              onClick={() => onBackToCreate()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#171721] bg-white border border-[#E8E7EF] hover:bg-[#F7F7FA] rounded-[10px] transition-colors"
            >
              <span>New Project</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Workspace Card */}
      <div className="bg-white rounded-2xl border border-[#E8E7EF] shadow-card p-6 sm:p-7 space-y-6">
        {/* Project Header + Thumbnail */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-24 h-16 rounded-xl bg-[#11121A] border border-[#E8E7EF] overflow-hidden shrink-0 flex items-center justify-center">
              {project.settings?.source_thumbnail ? (
                <img
                  src={project.settings.source_thumbnail}
                  alt={project.name}
                  className="w-full h-full object-cover"
                />
              ) : project.settings?.source_type === 'youtube' ? (
                <Youtube className="w-6 h-6 text-[#EF4444]" />
              ) : (
                <Film className="w-6 h-6 text-[#A78BFA]" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1">
                {isProcessing && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8057F5]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Processing Pipeline Active
                  </span>
                )}
                {isFailed && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#EF4444]">
                    <AlertCircle className="w-3.5 h-3.5" />
                    Processing Failed
                  </span>
                )}
                {isCancelled && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#F59E0B]">
                    <XCircle className="w-3.5 h-3.5" />
                    Cancelled
                  </span>
                )}
              </div>

              <h1 className="font-heading text-lg sm:text-xl font-bold text-[#171721] truncate">
                {project.name || 'Video Clip Project'}
              </h1>
              <p className="text-xs text-[#777787] mt-0.5 truncate">
                {project.settings?.category || 'General'} • Target{' '}
                {project.settings?.clip_count || 3} clip(s) ({project.settings?.aspect_ratios?.[0] || '9:16'})
              </p>
            </div>
          </div>

          <div className="sm:text-right shrink-0">
            <div
              className={`font-heading text-3xl font-bold tabular-nums ${
                isFailed
                  ? 'text-[#EF4444]'
                  : isCancelled
                  ? 'text-[#F59E0B]'
                  : 'text-[#8057F5]'
              }`}
            >
              {progressValue}%
            </div>
            <div className="text-[11px] text-[#777787]">{t.overallProgress}</div>
          </div>
        </div>

        {/* Authentic Progress Bar */}
        <div className="w-full bg-[#F7F7FA] border border-[#E8E7EF] h-2.5 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ease-out ${
              isFailed ? 'bg-[#EF4444]' : isCancelled ? 'bg-[#F59E0B]' : 'bg-[#8057F5]'
            }`}
            style={{ width: `${progressValue}%` }}
          />
        </div>

        {/* Error State */}
        {isFailed && (
          <div className="p-4 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/25 text-xs space-y-3">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#EF4444] shrink-0 mt-0.5" />
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="font-semibold text-[#171721] text-sm">
                  Pipeline Execution Stopped
                </div>
                <div className="font-mono text-xs text-[#EF4444] bg-white p-3 rounded-lg border border-[#EF4444]/20 leading-relaxed break-words">
                  {project.error_message || 'An unexpected error occurred during processing.'}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-[#EF4444]/20 flex flex-wrap gap-2 items-center">
              {onResume && (
                <button
                  type="button"
                  onClick={handleResumeClick}
                  disabled={isResuming}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#8057F5] hover:bg-[#6F44EB] text-white rounded-[9px] text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isResuming ? 'animate-spin' : ''}`} />
                  <span>{isResuming ? 'Resuming...' : 'Resume from Checkpoint'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onBackToCreate('upload')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#E8E7EF] hover:bg-[#F7F7FA] text-[#171721] rounded-[9px] text-xs font-medium transition-colors"
              >
                <UploadCloud className="w-3.5 h-3.5 text-[#8057F5]" />
                <span>Upload Local Video File</span>
              </button>

              <button
                type="button"
                onClick={() => onBackToCreate('youtube')}
                className="px-3.5 py-2 bg-white border border-[#E8E7EF] hover:bg-[#F7F7FA] text-[#171721] rounded-[9px] text-xs font-medium transition-colors"
              >
                Try Different YouTube URL
              </button>
            </div>
          </div>
        )}

        {/* Cancelled State */}
        {isCancelled && (
          <div className="p-4 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-xs flex items-start gap-3">
            <XCircle className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
            <div className="space-y-2.5">
              <div>
                <div className="font-semibold text-[#171721]">Job Cancelled by User</div>
                <p className="text-[#777787] mt-0.5">
                  Active worker tasks were halted and completed stages remain checkpointed on disk.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {onResume && (
                  <button
                    type="button"
                    onClick={handleResumeClick}
                    disabled={isResuming}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#8057F5] hover:bg-[#6F44EB] text-white rounded-[9px] text-xs font-semibold transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isResuming ? 'animate-spin' : ''}`} />
                    <span>Resume from Checkpoint</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onBackToOverview}
                  className="px-3.5 py-1.5 bg-white border border-[#E8E7EF] text-[#171721] rounded-[9px] text-xs font-medium"
                >
                  Back to Overview
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Real-time Whisper Telemetry Card */}
        {isTranscribing && stage3 && (
          <div className="bg-[#F7F7FA] border border-[#E8E7EF] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 text-[#8057F5] animate-spin" />
                <span className="text-xs font-semibold text-[#171721]">
                  Whisper Speech-to-Text Running
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white border border-[#E8E7EF] text-[10px] font-mono text-[#777787]">
                  {whisperModelName} • INT8 CPU
                </span>
              </div>
              <span className="text-xs font-semibold text-[#8057F5] tabular-nums">
                {stage3.progress}% stage progress
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-2.5 bg-white border border-[#E8E7EF] rounded-lg">
                <span className="text-[10px] uppercase tracking-wider text-[#777787] block">
                  Active Chunk
                </span>
                <span className="text-xs font-semibold text-[#171721] tabular-nums">
                  {chunkCurrent !== null && chunkTotal !== null
                    ? `${chunkCurrent} / ${chunkTotal}`
                    : 'Initializing...'}
                </span>
              </div>
              <div className="p-2.5 bg-white border border-[#E8E7EF] rounded-lg">
                <span className="text-[10px] uppercase tracking-wider text-[#777787] block">
                  Chunks Done
                </span>
                <span className="text-xs font-semibold text-[#171721] tabular-nums">
                  {chunkCurrent !== null ? Math.max(0, chunkCurrent - 1) : 0}
                </span>
              </div>
              <div className="p-2.5 bg-white border border-[#E8E7EF] rounded-lg">
                <span className="text-[10px] uppercase tracking-wider text-[#777787] block">
                  Elapsed
                </span>
                <span className="text-xs font-semibold text-[#171721] font-mono">
                  {elapsedStr || 'Active'}
                </span>
              </div>
              <div className="p-2.5 bg-white border border-[#E8E7EF] rounded-lg">
                <span className="text-[10px] uppercase tracking-wider text-[#777787] block">
                  Recovery
                </span>
                <span className="text-[11px] font-medium text-[#22C55E] inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Checkpointed
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Stage Checklist */}
        <div className="pt-2 border-t border-[#E8E7EF]">
          <button
            type="button"
            onClick={() => setStagesExpanded(!stagesExpanded)}
            className="w-full flex items-center justify-between py-2 text-xs font-semibold text-[#171721]"
          >
            <span className="flex items-center gap-2">
              <span>{t.detailedStages}</span>
              <span className="text-[#777787] font-normal tabular-nums">
                ({stages.filter((s) => s.status === 'completed').length} / {stages.length} completed)
              </span>
            </span>
            {stagesExpanded ? (
              <ChevronUp className="w-4 h-4 text-[#777787]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#777787]" />
            )}
          </button>

          {stagesExpanded && (
            <div className="mt-3 space-y-2.5">
              {stages.map((stage, idx) => {
                const isCurrent = stage.status === 'in_progress';
                const isCompleted = stage.status === 'completed';
                const isStageFailed = stage.status === 'failed';

                return (
                  <div
                    key={stage.id || idx}
                    className={`p-3.5 rounded-xl border transition-colors ${
                      isStageFailed
                        ? 'border-[#EF4444]/40 bg-[#EF4444]/5'
                        : isCurrent
                        ? 'border-[#8057F5] bg-[#F3EEFF]/35'
                        : isCompleted
                        ? 'border-[#E8E7EF] bg-white'
                        : 'border-[#E8E7EF] bg-[#F7F7FA]/60 text-[#777787]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="mt-0.5 shrink-0">
                          {isCompleted ? (
                            <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
                          ) : isStageFailed ? (
                            <AlertCircle className="w-4 h-4 text-[#EF4444]" />
                          ) : isCurrent ? (
                            <Loader2 className="w-4 h-4 text-[#8057F5] animate-spin" />
                          ) : (
                            <Circle className="w-4 h-4 text-[#D4D3DF]" />
                          )}
                        </div>

                        <div className="min-w-0">
                          <div
                            className={`text-xs font-semibold ${
                              isStageFailed
                                ? 'text-[#EF4444]'
                                : isCurrent || isCompleted
                                ? 'text-[#171721]'
                                : 'text-[#777787]'
                            }`}
                          >
                            {stage.name}
                          </div>
                          <p className="text-[11px] text-[#777787] mt-0.5">{stage.description}</p>
                          {stage.detail && (
                            <p
                              className={`text-[11px] font-mono mt-1.5 px-2 py-0.5 rounded inline-block break-all ${
                                isStageFailed
                                  ? 'text-[#EF4444] bg-white border border-[#EF4444]/25'
                                  : 'text-[#8057F5] bg-[#F3EEFF]'
                              }`}
                            >
                              {stage.detail}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        {isCurrent && (
                          <span className="text-xs font-semibold text-[#8057F5]">
                            {stage.progress}%
                          </span>
                        )}
                        {isCompleted && (
                          <span className="text-[11px] font-medium text-[#22C55E]">Done</span>
                        )}
                        {isStageFailed && (
                          <span className="text-[11px] font-medium text-[#EF4444]">Failed</span>
                        )}
                      </div>
                    </div>

                    {isCurrent && (
                      <div className="mt-2.5 w-full bg-white border border-[#E8E7EF] h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-[#8057F5] h-full rounded-full transition-all duration-300"
                          style={{ width: `${stage.progress}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Logs Box */}
        <div className="pt-3 border-t border-[#E8E7EF]">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowLogs(!showLogs)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#777787] hover:text-[#171721] transition-colors"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>{showLogs ? t.hideLogs : t.viewLogs}</span>
            </button>
            <span className="text-[11px] text-[#777787] font-mono">Job: {project.id}</span>
          </div>

          {showLogs && (
            <div className="mt-3 p-3.5 rounded-xl bg-[#11121A] border border-white/[0.08] font-mono text-xs text-zinc-300 max-h-52 overflow-y-auto studio-scroll space-y-1">
              <div className="text-[#777787]">[Shortify Worker] Job initialized: {project.id}</div>
              <div className="text-[#777787]">
                [Profile] Single-worker sequential queue (8 GB RAM safe mode)
              </div>
              {project.settings?.source_type === 'youtube' && (
                <div className="text-[#A78BFA]">
                  [Source] YouTube URL: {project.settings.source_url}
                </div>
              )}
              {isFailed && <div className="text-[#EF4444]">[Error] {project.error_message}</div>}
              {isCancelled && (
                <div className="text-[#F59E0B]">[Cancelled] Terminated by user request.</div>
              )}
              {stages.map((s) => (
                <div
                  key={s.id}
                  className={
                    s.status === 'completed'
                      ? 'text-[#22C55E]'
                      : s.status === 'failed'
                      ? 'text-[#EF4444]'
                      : 'text-zinc-300'
                  }
                >
                  [{s.status.toUpperCase()}] {s.name} {s.detail ? `— ${s.detail}` : ''}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
