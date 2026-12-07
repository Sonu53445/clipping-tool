import React, { useState, useMemo } from 'react';
import {
  FolderKanban,
  Search,
  Film,
  Trash2,
  Calendar,
  CheckCircle2,
  Clock,
  AlertCircle,
  Plus,
  LayoutGrid,
  List,
  Pencil,
  Check,
  X,
  ArrowUpRight,
  Loader2,
  Sliders,
} from 'lucide-react';
import { Project, ProjectStatus } from '../../types';
import { Language, translations } from '../../i18n/translations';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface ProjectsViewProps {
  projects: Project[];
  onSelectProject: (project: Project) => void;
  onContinueEditing: (project: Project) => void;
  onRenameProject: (projectId: string, newName: string) => Promise<void> | void;
  onDeleteProject: (projectId: string) => Promise<void> | void;
  onCreateNew: () => void;
  lang: Language;
}

const formatDuration = (sec?: number): string => {
  if (!sec || sec <= 0) return '—';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}m ${s.toString().padStart(2, '0')}s`;
};

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  onSelectProject,
  onContinueEditing,
  onRenameProject,
  onDeleteProject,
  onCreateNew,
  lang,
}) => {
  const t = translations[lang];
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'clips' | 'name'>('newest');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      if (p.settings?.category) set.add(p.settings.category);
    });
    return Array.from(set);
  }, [projects]);

  const filtered = useMemo(() => {
    return projects
      .filter((p) => {
        const matchesQuery =
          p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (p.settings?.category || '').toLowerCase().includes(searchQuery.toLowerCase());
        const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
        const matchesCategory = categoryFilter === 'all' || p.settings?.category === categoryFilter;
        return matchesQuery && matchesStatus && matchesCategory;
      })
      .sort((a, b) => {
        if (sortBy === 'oldest') {
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        }
        if (sortBy === 'clips') {
          return (b.clips?.length || 0) - (a.clips?.length || 0);
        }
        if (sortBy === 'name') {
          return a.name.localeCompare(b.name);
        }
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [projects, searchQuery, statusFilter, categoryFilter, sortBy]);

  const startRename = (proj: Project, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(proj.id);
    setEditingName(proj.name);
  };

  const commitRename = async (projId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const trimmed = editingName.trim();
    if (trimmed) {
      await onRenameProject(projId, trimmed);
    }
    setEditingId(null);
  };

  const renderStatusPill = (proj: Project) => {
    if (proj.status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#22C55E] bg-[#22C55E]/10 px-2.5 py-0.5 rounded-full shrink-0">
          <CheckCircle2 className="w-3 h-3" />
          Completed
        </span>
      );
    }
    if (proj.status === 'processing') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8057F5] bg-[#F3EEFF] px-2.5 py-0.5 rounded-full shrink-0">
          <Loader2 className="w-3 h-3 animate-spin" />
          {proj.progress}%
        </span>
      );
    }
    if (proj.status === 'failed') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#EF4444] bg-[#EF4444]/10 px-2.5 py-0.5 rounded-full shrink-0">
          <AlertCircle className="w-3 h-3" />
          Failed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#777787] bg-[#F7F7FA] px-2.5 py-0.5 rounded-full capitalize shrink-0">
        <Clock className="w-3 h-3" />
        {proj.status}
      </span>
    );
  };

  const getProjDuration = (proj: Project) =>
    proj.duration ||
    proj.settings?.source_duration_sec ||
    (proj.clips?.length ? Math.max(...proj.clips.map((c) => c.end_time || 0)) : 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#171721]">My Projects</h1>
          <p className="text-sm text-[#777787] mt-1">
            Manage video imports, inspect processing status, rename, or jump back into editing.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#8057F5] hover:bg-[#6F44EB] text-white text-xs font-semibold shadow-violet transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Project</span>
        </button>
      </div>

      {/* Controls Bar */}
      <div className="bg-white rounded-2xl border border-[#E8E7EF] p-3.5 shadow-subtle flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#777787] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchProjects}
            className="w-full pl-9 pr-3 py-2 rounded-[9px] border border-[#E8E7EF] bg-[#F7F7FA] text-xs text-[#171721] placeholder:text-[#777787] focus:outline-none focus:bg-white focus:border-[#8057F5]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ProjectStatus)}
            className="px-3 py-2 rounded-[9px] border border-[#E8E7EF] bg-white text-xs text-[#171721] focus:outline-none focus:border-[#8057F5]"
          >
            <option value="all">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="processing">Processing</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-[9px] border border-[#E8E7EF] bg-white text-xs text-[#171721] focus:outline-none focus:border-[#8057F5]"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'clips' | 'name')}
            className="px-3 py-2 rounded-[9px] border border-[#E8E7EF] bg-white text-xs text-[#171721] focus:outline-none focus:border-[#8057F5]"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="clips">Most Clips</option>
            <option value="name">Name (A–Z)</option>
          </select>

          <div className="inline-flex items-center p-0.5 rounded-[9px] bg-[#F7F7FA] border border-[#E8E7EF]">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid view"
              className={`p-1.5 rounded-[7px] transition-colors ${
                viewMode === 'grid' ? 'bg-white text-[#8057F5] shadow-subtle' : 'text-[#777787]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="List view"
              className={`p-1.5 rounded-[7px] transition-colors ${
                viewMode === 'list' ? 'bg-white text-[#8057F5] shadow-subtle' : 'text-[#777787]'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Empty or Grid/List Results */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E8E7EF] p-12 text-center max-w-md mx-auto">
          <FolderKanban className="w-10 h-10 text-[#777787] opacity-40 mx-auto mb-3" />
          <h3 className="font-heading text-sm font-semibold text-[#171721]">{t.noProjectsFound}</h3>
          <p className="text-xs text-[#777787] mt-1 mb-4">
            {projects.length === 0
              ? 'Create your first project from a YouTube link or local video upload.'
              : 'Try adjusting your search or filter criteria.'}
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="px-4 py-2 bg-[#8057F5] hover:bg-[#6F44EB] text-white rounded-[10px] text-xs font-semibold transition-colors"
          >
            New Project
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((proj) => {
            const clipCount = proj.clips?.length || 0;
            const thumb =
              proj.clips?.find((c) => c.thumbnail_url)?.thumbnail_url ||
              proj.settings?.source_thumbnail;
            const dur = getProjDuration(proj);
            const isRenaming = editingId === proj.id;

            return (
              <div
                key={proj.id}
                onClick={() => !isRenaming && onSelectProject(proj)}
                className="group bg-white rounded-2xl border border-[#E8E7EF] hover:border-[#8057F5]/40 shadow-card hover:shadow-hover transition-all overflow-hidden flex flex-col justify-between cursor-pointer"
              >
                <div>
                  <div className="relative aspect-video bg-[#11121A] overflow-hidden">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={proj.name}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#777787]">
                        <Film className="w-7 h-7 opacity-40" />
                      </div>
                    )}
                    <div className="absolute top-2.5 right-2.5">{renderStatusPill(proj)}</div>
                    {dur > 0 && (
                      <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] font-medium tabular-nums">
                        {formatDuration(dur)}
                      </span>
                    )}
                  </div>

                  <div className="p-4 space-y-3">
                    {isRenaming ? (
                      <div
                        className="flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(proj.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          autoFocus
                          className="flex-1 px-2.5 py-1.5 text-xs border border-[#8057F5] rounded-lg focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={(e) => commitRename(proj.id, e)}
                          className="p-1.5 bg-[#8057F5] text-white rounded-lg"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingId(null);
                          }}
                          className="p-1.5 bg-[#F7F7FA] text-[#777787] rounded-lg"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <h3 className="font-heading text-sm font-semibold text-[#171721] line-clamp-1">
                        {proj.name}
                      </h3>
                    )}

                    <div className="grid grid-cols-2 gap-2 text-[11px] text-[#777787]">
                      <div className="flex items-center gap-1.5">
                        <Film className="w-3.5 h-3.5" />
                        <span>
                          {clipCount} {clipCount === 1 ? 'Clip' : 'Clips'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>
                          {new Date(proj.created_at).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div
                  className="px-4 py-3 border-t border-[#E8E7EF] flex items-center justify-between gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectProject(proj)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[9px] bg-[#171721] hover:bg-[#2A2A3B] text-white text-xs font-medium transition-colors"
                    >
                      <span>Open</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>

                    {proj.status === 'completed' && clipCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onContinueEditing(proj)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[9px] border border-[#E8E7EF] bg-white hover:bg-[#F3EEFF] hover:text-[#8057F5] text-xs font-medium text-[#171721] transition-colors"
                        title="Continue editing first clip in Studio"
                      >
                        <Sliders className="w-3 h-3" />
                        <span>Studio</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => startRename(proj, e)}
                      className="p-1.5 text-[#777787] hover:text-[#171721] hover:bg-[#F7F7FA] rounded-lg transition-colors"
                      title="Rename project"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setProjectToDelete(proj)}
                      className="p-1.5 text-[#777787] hover:text-[#EF4444] hover:bg-[#EF4444]/10 rounded-lg transition-colors"
                      title={t.deleteProject}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E8E7EF] shadow-card overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-[#E8E7EF] text-[11px] font-semibold uppercase tracking-wider text-[#777787]">
                <th className="py-3 px-4">Project</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Duration</th>
                <th className="py-3 px-4">Clips</th>
                <th className="py-3 px-4">Created</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E7EF] text-xs">
              {filtered.map((proj) => {
                const thumb =
                  proj.clips?.find((c) => c.thumbnail_url)?.thumbnail_url ||
                  proj.settings?.source_thumbnail;
                const clipCount = proj.clips?.length || 0;
                const isRenaming = editingId === proj.id;

                return (
                  <tr
                    key={proj.id}
                    onClick={() => !isRenaming && onSelectProject(proj)}
                    className="hover:bg-[#F7F7FA]/70 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-14 h-9 rounded-lg bg-[#11121A] overflow-hidden shrink-0 flex items-center justify-center">
                          {thumb ? (
                            <img src={thumb} alt={proj.name} className="w-full h-full object-cover" />
                          ) : (
                            <Film className="w-4 h-4 text-[#777787]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          {isRenaming ? (
                            <div
                              className="flex items-center gap-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="text"
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitRename(proj.id);
                                  if (e.key === 'Escape') setEditingId(null);
                                }}
                                autoFocus
                                className="px-2 py-1 text-xs border border-[#8057F5] rounded"
                              />
                              <button
                                type="button"
                                onClick={(e) => commitRename(proj.id, e)}
                                className="p-1 bg-[#8057F5] text-white rounded"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <div className="font-semibold text-[#171721] truncate max-w-xs">
                              {proj.name}
                            </div>
                          )}
                          <div className="text-[11px] text-[#777787]">
                            {proj.settings?.category || 'General'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">{renderStatusPill(proj)}</td>
                    <td className="py-3 px-4 text-[#777787] tabular-nums">
                      {formatDuration(getProjDuration(proj))}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#171721] tabular-nums">
                      {clipCount}
                    </td>
                    <td className="py-3 px-4 text-[#777787]">
                      {new Date(proj.created_at).toLocaleDateString()}
                    </td>
                    <td
                      className="py-3 px-4 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectProject(proj)}
                          className="px-2.5 py-1 rounded-lg bg-[#171721] text-white text-[11px] font-medium"
                        >
                          Open
                        </button>
                        {proj.status === 'completed' && clipCount > 0 && (
                          <button
                            type="button"
                            onClick={() => onContinueEditing(proj)}
                            className="px-2.5 py-1 rounded-lg border border-[#E8E7EF] text-[#171721] hover:text-[#8057F5] text-[11px] font-medium"
                          >
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => startRename(proj, e)}
                          className="p-1.5 text-[#777787] hover:text-[#171721] rounded-lg"
                          title="Rename"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setProjectToDelete(proj)}
                          className="p-1.5 text-[#777787] hover:text-[#EF4444] rounded-lg"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(projectToDelete)}
        title={t.deleteProject}
        description={t.deleteConfirm}
        itemName={projectToDelete?.name}
        confirmLabel={t.confirmDeleteBtn}
        cancelLabel={t.cancelBtn}
        destructive
        onCancel={() => setProjectToDelete(null)}
        onConfirm={async () => {
          if (projectToDelete) {
            await onDeleteProject(projectToDelete.id);
            setProjectToDelete(null);
          }
        }}
      />
    </div>
  );
};
