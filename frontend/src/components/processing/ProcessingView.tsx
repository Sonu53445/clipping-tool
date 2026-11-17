import React, { useState } from 'react';
import { Project, StageInfo } from '../../types';
import { Language, translations } from '../../i18n/translations';
import { 
  CheckCircle2, 
  Circle, 
  Clock, 
  AlertCircle, 
  ChevronDown, 
  ChevronUp, 
  Terminal, 
  XOctagon, 
  RefreshCw,
  Sparkles,
  ArrowLeft,
  UploadCloud,
  FileVideo,
  XCircle
} from 'lucide-react';

interface ProcessingViewProps {
  project: Project;
  onCancel: () => void;
  onResume?: (projectId: string) => void;
  onBackToCreate: (sourceType?: 'youtube' | 'upload') => void;
  lang: Language;
}

export const ProcessingView: React.FC<ProcessingViewProps> = ({
  project,
  onCancel,
  onResume,
  onBackToCreate,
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

  // Stage 3 Whisper real-time details extraction
  const stage3 = stages.find(s => s.stage_key === 'stage_3' || s.name.toLowerCase().includes('whisper'));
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
    <div className="max-w-4xl mx-auto py-8 px-4 space-y-6">
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => onBackToCreate()}
          className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Dashboard</span>
        </button>

        <div className="flex items-center gap-2">
          {isProcessing && (
            <button
              type="button"
              onClick={handleCancelClick}
              disabled={isCancelling}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors disabled:opacity-50"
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
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 rounded-lg transition-colors shadow-xs disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isResuming ? 'animate-spin' : ''}`} />
              <span>{isResuming ? 'Resuming...' : 'Resume from Checkpoint'}</span>
            </button>
          )}

          {(isFailed || isCancelled) && (
            <button
              type="button"
              onClick={() => onBackToCreate()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:text-zinc-900 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Create New Project</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Processing Card */}
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              {isProcessing && (
                <>
                  <span className="w-2.5 h-2.5 rounded-full bg-brand-600 animate-ping" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-brand-600">
                    Pipeline Active
                  </span>
                </>
              )}
              {isFailed && (
                <>
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-red-600">
                    Processing Failed
                  </span>
                </>
              )}
              {isCancelled && (
                <>
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-amber-600">
                    Processing Cancelled
                  </span>
                </>
              )}
            </div>

            <h2 className="text-xl font-bold text-zinc-900">
              {project.name || 'Video Clip Project'}
            </h2>
            <p className="text-xs text-zinc-500 mt-1">
              {isFailed
                ? 'Processing stopped due to an error. See details below.'
                : isCancelled
                ? 'Job was stopped by user request. Partial files cleaned up.'
                : t.processingTitle}
            </p>
          </div>

          <div className="text-right">
            <div className={`text-3xl font-extrabold tracking-tight ${
              isFailed ? 'text-red-600' : isCancelled ? 'text-amber-600' : 'text-zinc-900'
            }`}>
              {project.progress}%
            </div>
            <div className="text-xs text-zinc-400 mt-0.5">
              {t.overallProgress}
            </div>
          </div>
        </div>

        {/* Overall Progress Bar */}
        <div className="w-full bg-zinc-100 h-2.5 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ease-out ${
              isFailed ? 'bg-red-500' : isCancelled ? 'bg-amber-500' : 'bg-zinc-900'
            }`}
            style={{ width: `${Math.max(project.progress, isFailed || isCancelled ? 10 : 3)}%` }}
          />
        </div>

        {/* Prominent Error State Banner when Failed */}
        {isFailed && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200/80 text-xs text-red-800 space-y-3 animate-in fade-in duration-300">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold text-red-900 text-sm">
                  Video Ingestion / Pipeline Failed
                </div>
                <div className="font-mono text-xs text-red-800 bg-red-100/70 p-2.5 rounded-lg border border-red-200/60 leading-relaxed">
                  {project.error_message || 'An unexpected error occurred during execution.'}
                </div>
              </div>
            </div>

            {/* Action suggestions */}
            <div className="pt-2 border-t border-red-200/70 flex flex-wrap gap-2.5 items-center">
              {onResume && (
                <button
                  type="button"
                  onClick={handleResumeClick}
                  disabled={isResuming}
                  className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-brand-300 ${isResuming ? 'animate-spin' : ''}`} />
                  <span>{isResuming ? 'Resuming...' : 'Resume from Last Checkpoint'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onBackToCreate('upload')}
                className="px-3.5 py-2 bg-white border border-red-200 hover:border-red-300 text-red-700 rounded-xl text-xs font-medium transition-colors flex items-center gap-1.5"
              >
                <UploadCloud className="w-4 h-4 text-red-600" />
                <span>Upload Local Video File Instead</span>
              </button>

              <button
                type="button"
                onClick={() => onBackToCreate('youtube')}
                className="px-3.5 py-2 bg-white border border-red-200 hover:border-red-300 text-red-700 rounded-xl text-xs font-medium transition-colors"
              >
                Try Different YouTube URL
              </button>

              <button
                type="button"
                onClick={() => onBackToCreate()}
                className="px-3 py-2 text-xs text-zinc-600 hover:text-zinc-900 transition-colors"
              >
                Back to Dashboard
              </button>
            </div>
          </div>
        )}

        {/* Cancellation Notice Banner */}
        {isCancelled && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-3">
            <XCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-amber-900">Job Terminated by User</div>
              <p className="mt-1 text-amber-700">
                Child processes and background workers were stopped, and partial files are checkpointed to disk.
              </p>
              <div className="mt-3 flex flex-wrap gap-2.5 items-center">
                {onResume && (
                  <button
                    type="button"
                    onClick={handleResumeClick}
                    disabled={isResuming}
                    className="px-3.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isResuming ? 'animate-spin' : ''}`} />
                    <span>{isResuming ? 'Resuming...' : 'Resume Job from Last Checkpoint'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onBackToCreate()}
                  className="px-3.5 py-1.5 bg-amber-900 text-white rounded-lg text-xs font-medium hover:bg-amber-800 transition-colors"
                >
                  Return to Dashboard
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Real-time Whisper Transcription Dashboard Card */}
        {isTranscribing && stage3 && (
          <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-3 animate-in fade-in duration-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-600 animate-pulse" />
                <span className="text-xs font-semibold text-zinc-900">
                  Whisper Speech-to-Text Active
                </span>
                <span className="px-2 py-0.5 rounded-full bg-zinc-200/80 text-[10px] font-mono text-zinc-700">
                  Model: {whisperModelName} (INT8 CPU)
                </span>
              </div>
              <div className="text-xs font-mono font-bold text-brand-700">
                Chunk Progress: {stage3.progress}%
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-2.5 bg-white border border-zinc-200/70 rounded-lg">
                <span className="text-[10px] uppercase tracking-wider text-zinc-400 block mb-0.5">Active Chunk</span>
                <span className="text-sm font-semibold text-zinc-900">
                  {chunkCurrent !== null && chunkTotal !== null ? `${chunkCurrent} / ${chunkTotal}` : 'Planning...'}
                </span>
              </div>

              <div className="p-2.5 bg-white border border-zinc-200/70 rounded-lg">
                <span className="text-[10px] uppercase tracking-wider text-zinc-400 block mb-0.5">Completed</span>
                <span className="text-sm font-semibold text-zinc-900">
                  {chunkCurrent !== null ? Math.max(0, chunkCurrent - 1) : 0} chunks done
                </span>
              </div>

              <div className="p-2.5 bg-white border border-zinc-200/70 rounded-lg">
                <span className="text-[10px] uppercase tracking-wider text-zinc-400 block mb-0.5">Elapsed Time</span>
                <span className="text-sm font-semibold text-zinc-900 font-mono">
                  {elapsedStr || 'Processing...'}
                </span>
              </div>

              <div className="p-2.5 bg-white border border-zinc-200/70 rounded-lg">
                <span className="text-[10px] uppercase tracking-wider text-zinc-400 block mb-0.5">Checkpointing</span>
                <span className="text-[11px] font-medium text-emerald-700 flex items-center gap-1 mt-0.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  Auto-Recovery Ready
                </span>
              </div>
            </div>

            {stage3.detail && (
              <div className="text-[11px] font-mono text-zinc-600 bg-white p-2 rounded-lg border border-zinc-200/60 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span className="truncate">{stage3.detail}</span>
              </div>
            )}
          </div>
        )}

        {/* Expandable Stages Header */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setStagesExpanded(!stagesExpanded)}
            className="w-full flex items-center justify-between py-2 text-xs font-semibold text-zinc-700 hover:text-zinc-900 border-t border-zinc-100 transition-colors"
          >
            <span className="flex items-center gap-2">
              <span>{t.detailedStages}</span>
              <span className="text-zinc-400 font-normal">
                ({stages.filter(s => s.status === 'completed').length} of {stages.length} done)
              </span>
            </span>
            {stagesExpanded ? <ChevronUp className="w-4 h-4 text-zinc-400" /> : <ChevronDown className="w-4 h-4 text-zinc-400" />}
          </button>

          {/* Stages List */}
          {stagesExpanded && (
            <div className="mt-4 space-y-3">
              {stages.map((stage, idx) => {
                const isCurrent = stage.status === 'in_progress';
                const isCompleted = stage.status === 'completed';
                const isStageFailed = stage.status === 'failed';

                return (
                  <div
                    key={stage.id || idx}
                    className={`p-3.5 rounded-xl border transition-all ${
                      isStageFailed
                        ? 'border-red-300 bg-red-50/50 shadow-2xs ring-1 ring-red-200'
                        : isCurrent
                        ? 'border-zinc-900 bg-zinc-50/70 shadow-2xs'
                        : isCompleted
                        ? 'border-zinc-100 bg-white'
                        : 'border-zinc-100 bg-zinc-50/40 text-zinc-400'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5">
                          {isCompleted ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          ) : isStageFailed ? (
                            <AlertCircle className="w-4 h-4 text-red-600" />
                          ) : isCurrent ? (
                            <div className="w-4 h-4 rounded-full border-2 border-zinc-900 border-t-transparent animate-spin" />
                          ) : (
                            <Circle className="w-4 h-4 text-zinc-300" />
                          )}
                        </div>

                        <div>
                          <div className={`text-xs font-semibold ${
                            isStageFailed ? 'text-red-700' : isCurrent ? 'text-zinc-900' : isCompleted ? 'text-zinc-700' : 'text-zinc-400'
                          }`}>
                            {stage.name}
                          </div>
                          <p className="text-[11px] text-zinc-500 mt-0.5">
                            {stage.description}
                          </p>
                          {stage.detail && (
                            <p className={`text-[11px] font-mono mt-1 px-2 py-0.5 rounded inline-block ${
                              isStageFailed 
                                ? 'text-red-800 bg-red-100/80 border border-red-200' 
                                : 'text-brand-700 bg-brand-50'
                            }`}>
                              {stage.detail}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        {isCurrent && (
                          <span className="text-xs font-semibold text-zinc-900">
                            {stage.progress}%
                          </span>
                        )}
                        {isCompleted && (
                          <span className="text-[11px] font-medium text-emerald-600">
                            Done
                          </span>
                        )}
                        {isStageFailed && (
                          <span className="text-[11px] font-medium text-red-600">
                            Failed
                          </span>
                        )}
                      </div>
                    </div>

                    {isCurrent && (
                      <div className="mt-2.5 w-full bg-zinc-200 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-brand-600 h-full rounded-full transition-all duration-300"
                          style={{ width: `${Math.max(5, stage.progress)}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Logs Toggle & Terminal Box */}
        <div className="pt-2 border-t border-zinc-100">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowLogs(!showLogs)}
              className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-800 transition-colors"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>{showLogs ? t.hideLogs : t.viewLogs}</span>
            </button>
            <span className="text-[11px] text-zinc-400 font-mono">Job ID: {project.id}</span>
          </div>

          {showLogs && (
            <div className="mt-3 p-3.5 rounded-xl bg-zinc-950 font-mono text-xs text-zinc-300 max-h-48 overflow-y-auto space-y-1">
              <div className="text-zinc-500">[Shortify Worker] Job initialized: {project.id}</div>
              <div className="text-zinc-400">[Environment] Intel Integrated Graphics safe profile (1 concurrent task)</div>
              {project.settings?.source_type === 'youtube' && (
                <div className="text-brand-300">[YouTube] Ingestion stream requested: {project.settings.source_url}</div>
              )}
              {isFailed && (
                <div className="text-red-400">[Error] {project.error_message}</div>
              )}
              {isCancelled && (
                <div className="text-amber-400">[Cancelled] Job stopped and partial scratch files purged.</div>
              )}
              {stages.map(s => (
                <div key={s.id} className={s.status === 'completed' ? 'text-emerald-400' : s.status === 'failed' ? 'text-red-400' : 'text-zinc-400'}>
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
