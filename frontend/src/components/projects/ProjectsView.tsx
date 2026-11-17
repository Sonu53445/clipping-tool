import React, { useState } from 'react';
import { Project } from '../../types';
import { Language, translations } from '../../i18n/translations';
import { 
  FolderGit2, 
  Search, 
  Film, 
  Trash2, 
  Calendar, 
  HardDrive, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  ExternalLink,
  Plus
} from 'lucide-react';

interface ProjectsViewProps {
  projects: Project[];
  onSelectProject: (project: Project) => void;
  onDeleteProject: (projectId: string) => void;
  onCreateNew: () => void;
  lang: Language;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  onSelectProject,
  onDeleteProject,
  onCreateNew,
  lang,
}) => {
  const t = translations[lang];
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);

  const filtered = projects.filter(p => {
    const matchesQuery = p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.settings?.category && p.settings.category.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCategory = categoryFilter === 'all' || p.settings?.category === categoryFilter;
    return matchesQuery && matchesCategory;
  });

  const confirmDelete = () => {
    if (projectToDelete) {
      onDeleteProject(projectToDelete.id);
      setProjectToDelete(null);
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 tracking-tight">
            {t.projectsTitle}
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            {t.projectsSubtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="flex items-center gap-2 px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>New Video Project</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchProjects}
            className="w-full pl-9 pr-4 py-2 bg-white border border-zinc-200 rounded-xl text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-xs text-zinc-500 shrink-0">Filter:</span>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 bg-white border border-zinc-200 rounded-xl text-xs text-zinc-800 focus:outline-none"
          >
            <option value="all">All Categories</option>
            <option value="Podcast/Interview">Podcast/Interview</option>
            <option value="Education">Education</option>
            <option value="Entertainment/Funny">Entertainment</option>
            <option value="Business/Finance">Business</option>
            <option value="General">General</option>
          </select>
        </div>
      </div>

      {/* Project Cards Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-12 text-center max-w-md mx-auto">
          <FolderGit2 className="w-10 h-10 text-zinc-300 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-zinc-800">{t.noProjectsFound}</h3>
          <p className="text-xs text-zinc-500 mt-1 mb-4">
            Create a new project from a YouTube link or local file to start generating viral clips.
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="px-4 py-2 bg-zinc-900 text-white rounded-xl text-xs font-medium hover:bg-zinc-800 transition-colors"
          >
            Create First Project
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map(proj => {
            const clipCount = proj.clips?.length || 0;
            return (
              <div
                key={proj.id}
                className="bg-white rounded-2xl border border-zinc-200 hover:border-zinc-300 shadow-card hover:shadow-hover transition-all p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <h3 className="text-sm font-semibold text-zinc-900 line-clamp-1">
                      {proj.name}
                    </h3>
                    {proj.status === 'completed' ? (
                      <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        Completed
                      </span>
                    ) : proj.status === 'processing' ? (
                      <span className="text-[10px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        Processing ({proj.progress}%)
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-full shrink-0">
                        {proj.status}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-zinc-500 mb-4 line-clamp-2">
                    Category: {proj.settings?.category || 'General'} • Aspect: {proj.settings?.aspect_ratios?.join(', ') || '9:16'}
                  </p>

                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-zinc-50 p-2.5 rounded-xl border border-zinc-100 mb-4 text-zinc-600">
                    <div className="flex items-center gap-1.5">
                      <Film className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{clipCount} {clipCount === 1 ? 'Clip' : 'Clips'}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{formatDate(proj.created_at)}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-zinc-100 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onSelectProject(proj)}
                    className="px-3.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium rounded-lg transition-colors shadow-2xs"
                  >
                    Open Project
                  </button>

                  <button
                    type="button"
                    onClick={() => setProjectToDelete(proj)}
                    className="p-1.5 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title={t.deleteProject}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {projectToDelete && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-dropdown border border-zinc-200 space-y-4">
            <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-5 h-5" />
            </div>

            <div className="text-center">
              <h4 className="text-sm font-semibold text-zinc-900">{t.deleteProject}</h4>
              <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
                {t.deleteConfirm}
              </p>
            </div>

            <div className="p-3 bg-zinc-50 rounded-xl text-xs font-mono text-zinc-700 text-center truncate">
              {projectToDelete.name}
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProjectToDelete(null)}
                className="flex-1 py-2 text-xs font-medium text-zinc-600 hover:text-zinc-900 bg-zinc-100 hover:bg-zinc-200 rounded-xl transition-colors"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="flex-1 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors"
              >
                {t.confirmDeleteBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
