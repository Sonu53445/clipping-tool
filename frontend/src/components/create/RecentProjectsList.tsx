import React from 'react';
import { Project } from '../../types';
import { Language, translations } from '../../i18n/translations';
import { Clock, Film, ArrowUpRight, Trash2, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

interface RecentProjectsListProps {
  projects: Project[];
  onSelectProject: (project: Project) => void;
  onDeleteProject: (projectId: string, e: React.MouseEvent) => void;
  lang: Language;
}

export const RecentProjectsList: React.FC<RecentProjectsListProps> = ({
  projects,
  onSelectProject,
  onDeleteProject,
  lang,
}) => {
  const t = translations[lang];

  if (projects.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-zinc-200/80 p-8 text-center">
        <div className="w-10 h-10 rounded-xl bg-zinc-100 flex items-center justify-center mx-auto text-zinc-400 mb-2">
          <Film className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-medium text-zinc-700">No projects yet</h3>
        <p className="text-xs text-zinc-400 mt-1">
          Paste a YouTube link or upload a local video above to create your first set of clips.
        </p>
      </div>
    );
  }

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-sm font-semibold text-zinc-900">Recent Projects</h3>
        <span className="text-xs text-zinc-400">{projects.length} saved</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {projects.map((proj) => {
          const completedClips = proj.clips ? proj.clips.length : 0;
          return (
            <div
              key={proj.id}
              onClick={() => onSelectProject(proj)}
              className="group bg-white rounded-xl border border-zinc-200 hover:border-zinc-300 shadow-2xs hover:shadow-card p-4 transition-all cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-zinc-900 line-clamp-1 group-hover:text-brand-600 transition-colors">
                    {proj.name}
                  </span>
                  
                  {proj.status === 'completed' && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      Ready
                    </span>
                  )}
                  {proj.status === 'processing' && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full shrink-0">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      {proj.progress}%
                    </span>
                  )}
                  {proj.status === 'failed' && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-red-700 bg-red-50 px-2 py-0.5 rounded-full shrink-0">
                      <AlertCircle className="w-3 h-3" />
                      Failed
                    </span>
                  )}
                  {proj.status === 'draft' && (
                    <span className="text-[10px] font-medium text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-full shrink-0">
                      Draft
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 text-xs text-zinc-500 mb-3">
                  <span className="flex items-center gap-1">
                    <Film className="w-3.5 h-3.5 text-zinc-400" />
                    {completedClips} {completedClips === 1 ? 'clip' : 'clips'}
                  </span>
                  <span className="text-zinc-300">•</span>
                  <span className="text-[11px] text-zinc-400">
                    {proj.settings?.category || 'General'}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-zinc-100 text-[11px] text-zinc-400">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatDate(proj.created_at)}
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => onDeleteProject(proj.id, e)}
                    className="p-1 text-zinc-300 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
                    title={t.deleteProject}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <div className="p-1 text-zinc-400 group-hover:text-zinc-900 group-hover:translate-x-0.5 transition-all">
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
