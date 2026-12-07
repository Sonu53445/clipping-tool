import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Project,
  Clip,
  SystemSettings,
  ProjectSettings,
  SystemTelemetry,
  NotificationItem,
  NavTab,
  LiveStream,
  YouTubeInspectResult,
} from './types';
import { Language } from './i18n/translations';
import { api } from './services/api';
import { Sidebar } from './components/common/Sidebar';
import { TopBar } from './components/common/TopBar';
import { NotificationDrawer } from './components/common/NotificationDrawer';
import { RemotePairingModal } from './components/remote/RemotePairingModal';
import { ToastContainer, ToastMessage } from './components/common/Toast';
import { ClipPreviewModal } from './components/common/ClipPreviewModal';
import { OverviewDashboard } from './components/overview/OverviewDashboard';
import { NewProjectView } from './components/create/NewProjectView';
import { ProcessingView } from './components/processing/ProcessingView';
import { ResultsGallery } from './components/results/ResultsGallery';
import { ClipEditor } from './components/editor/ClipEditor';
import { ProjectsView } from './components/projects/ProjectsView';
import { AllClipsView } from './components/clips/AllClipsView';
import { ExportsView } from './components/exports/ExportsView';
import { SettingsView } from './components/settings/SettingsView';
import { HelpView } from './components/help/HelpView';
import { LiveStreamsView } from './components/streams/LiveStreamsView';

const durationPresetToRange = (preset?: '15-30' | '30-60' | '60-90'): [number, number] => {
  if (preset === '15-30') return [15, 30];
  if (preset === '60-90') return [60, 90];
  return [30, 60];
};

export const App: React.FC = () => {
  const [lang, setLang] = useState<Language>('en');
  const [currentTab, setCurrentTab] = useState<NavTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Core workspace state
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [activeClip, setActiveClip] = useState<Clip | null>(null);
  const [activeClipIsLiveStream, setActiveClipIsLiveStream] = useState(false);
  const [previewClip, setPreviewClip] = useState<Clip | null>(null);

  // Streams & global telemetry
  const [streams, setStreams] = useState<LiveStream[]>([]);
  const [streamClipsMap, setStreamClipsMap] = useState<Record<string, Clip[]>>({});
  const [backendOnline, setBackendOnline] = useState(false);
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isRemotePairingOpen, setIsRemotePairingOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Import / New Project form state
  const [sourceType, setSourceType] = useState<'youtube' | 'upload' | 'live'>('youtube');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [youtubeConfirm, setYoutubeConfirm] = useState(false);
  const [inspectedMeta, setInspectedMeta] = useState<YouTubeInspectResult | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);

  const [projectSettings, setProjectSettings] = useState<ProjectSettings>({
    name: '',
    source_type: 'youtube',
    mode: 'auto',
    clip_count: 3,
    duration_min: 30,
    duration_max: 60,
    aspect_ratios: ['9:16'],
    category: 'Podcast/Interview',
    spoken_language: 'auto',
    subtitle_language: 'en',
    caption_style: 'animated',
    whisper_model: 'base',
    youtube_confirm: false,
  });

  const [systemSettings, setSystemSettings] = useState<SystemSettings>({
    whisper_model: 'base',
    ffmpeg_detected: false,
    ffmpeg_path: 'ffmpeg',
    ffprobe_path: 'ffprobe',
    cloud_enabled: false,
    disk_total_gb: 0,
    disk_free_gb: 0,
    max_parallel_jobs: 1,
    interface_language: 'en',
  });

  const pushToast = useCallback(
    (type: 'success' | 'error' | 'info', title: string, description?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4500);
    },
    []
  );

  const loadStreamsAndClips = useCallback(async () => {
    const streamList = await api.getLiveStreams();
    setStreams(streamList);
    if (streamList.length > 0) {
      const entries = await Promise.all(
        streamList.map(async (s) => {
          const clips = await api.getStreamClips(s.id);
          return [s.id, clips] as const;
        })
      );
      const nextMap: Record<string, Clip[]> = {};
      entries.forEach(([id, clips]) => {
        nextMap[id] = clips;
      });
      setStreamClipsMap(nextMap);
    } else {
      setStreamClipsMap({});
    }
  }, []);

  // Initial hydration
  useEffect(() => {
    const initApp = async () => {
      try {
        const [health, settings, loadedProjects, tel, notifs] = await Promise.all([
          api.getHealth(),
          api.getSystemSettings(),
          api.getProjects(),
          api.getTelemetry(),
          api.getNotifications(),
        ]);

        setBackendOnline(health.status === 'ok');
        setSystemSettings(settings);
        if (settings.interface_language === 'en' || settings.interface_language === 'hi') {
          setLang(settings.interface_language);
        }

        const [dMin, dMax] = durationPresetToRange(settings.default_clip_duration);
        setProjectSettings((prev) => ({
          ...prev,
          aspect_ratios: settings.default_aspect_ratio ? [settings.default_aspect_ratio] : prev.aspect_ratios,
          caption_style: settings.default_caption_style || prev.caption_style,
          subtitle_language: settings.default_subtitle_language || prev.subtitle_language,
          whisper_model: settings.whisper_model || prev.whisper_model,
          duration_min: dMin,
          duration_max: dMax,
        }));

        if (tel) setTelemetry(tel);
        if (notifs) setNotifications(notifs);

        // Strip legacy hardcoded demo project if present in stale localStorage
        const cleanProjects = (loadedProjects || []).filter((p) => p.id !== 'proj_demo_01');
        setProjects(cleanProjects);
        localStorage.setItem('shortify_projects', JSON.stringify(cleanProjects));

        await loadStreamsAndClips();
      } finally {
        setIsInitialLoading(false);
      }
    };

    initApp();

    const interval = setInterval(async () => {
      const [tel, notifs, health] = await Promise.all([
        api.getTelemetry(),
        api.getNotifications(),
        api.getHealth(),
      ]);
      setBackendOnline(health.status === 'ok');
      if (tel) setTelemetry(tel);
      if (notifs) setNotifications(notifs);
    }, 5000);

    return () => clearInterval(interval);
  }, [loadStreamsAndClips]);

  // Real-time backend polling for active processing project
  useEffect(() => {
    if (currentTab !== 'processing' || !activeProject) return;

    let isMounted = true;
    const pollInterval = setInterval(async () => {
      try {
        const latest = await api.getProject(activeProject.id);
        if (latest && isMounted) {
          setActiveProject(latest);
          setProjects((prev) => {
            const next = prev.map((p) => (p.id === latest.id ? latest : p));
            localStorage.setItem('shortify_projects', JSON.stringify(next));
            return next;
          });

          if (latest.status === 'completed') {
            clearInterval(pollInterval);
            pushToast('success', 'Clips ready', `${latest.clips?.length || 0} highlight(s) generated.`);
            setTimeout(() => setCurrentTab('results'), 400);
          } else if (latest.status === 'failed' || latest.status === 'cancelled') {
            clearInterval(pollInterval);
          }
        }
      } catch (e) {
        console.warn('Polling error:', e);
      }
    }, 1200);

    return () => {
      isMounted = false;
      clearInterval(pollInterval);
    };
  }, [currentTab, activeProject?.id, pushToast]);

  // Periodically refresh stream clips while viewing Overview / All Clips / Exports / Streams
  useEffect(() => {
    if (!['overview', 'clips', 'exports', 'streams'].includes(currentTab)) return;
    const timer = setInterval(() => {
      loadStreamsAndClips();
    }, 7000);
    return () => clearInterval(timer);
  }, [currentTab, loadStreamsAndClips]);

  const allStreamClips = useMemo(
    () => Object.values(streamClipsMap).flat(),
    [streamClipsMap]
  );

  const liveActiveCount = useMemo(
    () => streams.filter((s) => ['live', 'starting', 'connecting', 'reconnecting'].includes(s.status)).length,
    [streams]
  );

  const saveProjectsState = (updatedList: Project[]) => {
    setProjects(updatedList);
    localStorage.setItem('shortify_projects', JSON.stringify(updatedList));
  };

  const handleToggleLang = () => {
    setLang((prev) => {
      const next: Language = prev === 'en' ? 'hi' : 'en';
      setSystemSettings((s) => ({ ...s, interface_language: next }));
      api.saveSystemSettings({ interface_language: next });
      return next;
    });
  };

  const handleCreateProject = async () => {
    if (sourceType === 'youtube') {
      if (!youtubeUrl.trim()) {
        pushToast('error', 'Missing YouTube URL', 'Please enter a valid YouTube link.');
        return;
      }
      const ytRegex =
        /(?:v=|\/v\/|\/embed\/|\/shorts\/|\/live\/|youtu\.be\/|\/e\/)([\w-]{11})|youtube\.com\/.*[?&]v=([\w-]{11})|^[\w-]{11}$/i;
      if (!ytRegex.test(youtubeUrl.trim())) {
        pushToast('error', 'Invalid YouTube link', 'Use a standard YouTube URL (watch?v= or youtu.be/).');
        return;
      }
    } else if (sourceType === 'upload') {
      if (!selectedFile) {
        pushToast('error', 'No file selected', 'Select an MP4, MOV, MKV, WEBM, or AVI file.');
        return;
      }
    } else {
      return;
    }

    setIsCreating(true);
    if (sourceType === 'upload') setUploadProgress(0);

    const projName =
      projectSettings.name.trim() ||
      inspectedMeta?.title ||
      (selectedFile ? selectedFile.name.replace(/\.[^/.]+$/, '') : 'YouTube Viral Clip');

    const formData = new FormData();
    formData.append('name', projName);
    formData.append('source_type', sourceType);
    if (sourceType === 'youtube' && youtubeUrl.trim()) {
      formData.append('youtube_url', youtubeUrl.trim());
    }
    if (sourceType === 'upload' && selectedFile) {
      formData.append('file', selectedFile);
    }
    formData.append('mode', projectSettings.mode);
    formData.append('clip_count', projectSettings.clip_count.toString());
    formData.append('duration_min', projectSettings.duration_min.toString());
    formData.append('duration_max', projectSettings.duration_max.toString());
    formData.append('aspect_ratio', projectSettings.aspect_ratios[0] || '9:16');
    formData.append('category', projectSettings.category);
    formData.append('spoken_language', projectSettings.spoken_language);
    formData.append('subtitle_language', projectSettings.subtitle_language);
    formData.append('caption_style', projectSettings.caption_style);
    formData.append(
      'whisper_model',
      projectSettings.whisper_model || systemSettings.whisper_model || 'base'
    );

    const controller = new AbortController();
    uploadAbortRef.current = controller;

    try {
      const created =
        sourceType === 'upload'
          ? await api.createProjectWithProgress(
              formData,
              (pct) => setUploadProgress(pct),
              controller.signal
            )
          : await api.createProject(formData);

      // Preserve inspected thumbnail/duration metadata in local view if available
      if (inspectedMeta?.success) {
        created.settings = {
          ...created.settings,
          source_thumbnail: inspectedMeta.thumbnail,
          source_duration_sec: inspectedMeta.duration,
        };
      }

      setActiveProject(created);
      saveProjectsState([created, ...projects.filter((p) => p.id !== created.id)]);
      setSelectedFile(null);
      setYoutubeUrl('');
      setInspectedMeta(null);
      setCurrentTab('processing');
      pushToast('success', 'Processing started', created.name);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        pushToast('info', 'Upload cancelled', 'No project was created.');
      } else {
        pushToast(
          'error',
          'Could not start project',
          err?.message || 'Verify the backend server is running on http://127.0.0.1:8000.'
        );
      }
    } finally {
      uploadAbortRef.current = null;
      setUploadProgress(null);
      setIsCreating(false);
    }
  };

  const handleCancelUpload = () => {
    uploadAbortRef.current?.abort();
  };

  const handleCancelProject = async () => {
    if (!activeProject) return;
    await api.cancelProject(activeProject.id);
    const cancelled: Project = { ...activeProject, status: 'cancelled' };
    setActiveProject(cancelled);
    saveProjectsState(projects.map((p) => (p.id === activeProject.id ? cancelled : p)));
    pushToast('info', 'Pipeline cancelled', activeProject.name);
  };

  const handleResumeProject = async (projectId: string) => {
    try {
      await api.resumeProject(projectId);
      const updated = await api.getProject(projectId);
      if (updated) {
        setActiveProject(updated);
        saveProjectsState(projects.map((p) => (p.id === projectId ? updated : p)));
        pushToast('info', 'Resumed processing', updated.name);
      }
    } catch (e) {
      console.warn('Resume error:', e);
    }
  };

  const handleRenameProject = async (projectId: string, newName: string) => {
    const updatedServer = await api.renameProject(projectId, newName);
    const nextList = projects.map((p) =>
      p.id === projectId
        ? updatedServer || { ...p, name: newName, settings: { ...p.settings, name: newName } }
        : p
    );
    saveProjectsState(nextList);
    if (activeProject?.id === projectId) {
      setActiveProject(nextList.find((p) => p.id === projectId) || null);
    }
    pushToast('success', 'Project renamed', newName);
  };

  const handleDeleteProject = async (projectId: string) => {
    await api.deleteProject(projectId);
    const updated = projects.filter((p) => p.id !== projectId);
    saveProjectsState(updated);
    if (activeProject?.id === projectId) {
      setActiveProject(null);
      setActiveClip(null);
      setCurrentTab('projects');
    }
    pushToast('info', 'Project deleted');
  };

  const handleOpenProject = (proj: Project) => {
    setActiveProject(proj);
    if (proj.status === 'completed') {
      setCurrentTab('results');
    } else if (proj.status === 'processing' || proj.status === 'failed' || proj.status === 'cancelled') {
      setCurrentTab('processing');
    } else {
      setCurrentTab('create');
    }
  };

  const handleContinueEditingProject = (proj: Project) => {
    setActiveProject(proj);
    if (proj.clips && proj.clips.length > 0) {
      setActiveClip(proj.clips[0]);
      setActiveClipIsLiveStream(false);
      setCurrentTab('editor');
    } else {
      handleOpenProject(proj);
    }
  };

  const handleOpenEditor = (
    clip: Clip,
    parentProj?: Project,
    isLiveStream = false
  ) => {
    const targetProj =
      parentProj ||
      projects.find((p) => p.id === clip.project_id) ||
      activeProject;
    if (targetProj) setActiveProject(targetProj);
    setActiveClip(clip);
    setActiveClipIsLiveStream(isLiveStream);
    setCurrentTab('editor');
  };

  const handleSaveClip = async (updatedClip: Clip) => {
    setActiveClip(updatedClip);
    await api.saveClip(updatedClip.id, updatedClip);
    handleClipUpdatedEverywhere(updatedClip);
  };

  const handleClipUpdatedEverywhere = (updatedClip: Clip) => {
    if (activeClip?.id === updatedClip.id) {
      setActiveClip(updatedClip);
    }
    if (activeProject) {
      const hasIt = activeProject.clips?.some((c) => c.id === updatedClip.id);
      if (hasIt) {
        const nextProj = {
          ...activeProject,
          clips: activeProject.clips.map((c) => (c.id === updatedClip.id ? updatedClip : c)),
        };
        setActiveProject(nextProj);
      }
    }
    setProjects((prev) => {
      const next = prev.map((p) => ({
        ...p,
        clips: (p.clips || []).map((c) => (c.id === updatedClip.id ? updatedClip : c)),
      }));
      localStorage.setItem('shortify_projects', JSON.stringify(next));
      return next;
    });
    setStreamClipsMap((prev) => {
      const next: Record<string, Clip[]> = {};
      Object.entries(prev).forEach(([sid, list]) => {
        next[sid] = list.map((c) => (c.id === updatedClip.id ? updatedClip : c));
      });
      return next;
    });
  };

  const handleDeleteClip = async (clip: Clip) => {
    await api.deleteClip(clip.id);
    if (activeClip?.id === clip.id) setActiveClip(null);
    if (activeProject) {
      setActiveProject({
        ...activeProject,
        clips: (activeProject.clips || []).filter((c) => c.id !== clip.id),
      });
    }
    setProjects((prev) => {
      const next = prev.map((p) => ({
        ...p,
        clips: (p.clips || []).filter((c) => c.id !== clip.id),
      }));
      localStorage.setItem('shortify_projects', JSON.stringify(next));
      return next;
    });
    setStreamClipsMap((prev) => {
      const next: Record<string, Clip[]> = {};
      Object.entries(prev).forEach(([sid, list]) => {
        next[sid] = list.filter((c) => c.id !== clip.id);
      });
      return next;
    });
    pushToast('info', 'Clip deleted', clip.title);
  };

  const handleSaveSystemSettings = async (newSettings: Partial<SystemSettings>) => {
    const merged = { ...systemSettings, ...newSettings };
    setSystemSettings(merged);
    await api.saveSystemSettings(newSettings);
    const [dMin, dMax] = durationPresetToRange(merged.default_clip_duration);
    setProjectSettings((prev) => ({
      ...prev,
      aspect_ratios: merged.default_aspect_ratio ? [merged.default_aspect_ratio] : prev.aspect_ratios,
      caption_style: merged.default_caption_style || prev.caption_style,
      subtitle_language: merged.default_subtitle_language || prev.subtitle_language,
      whisper_model: merged.whisper_model || prev.whisper_model,
      duration_min: dMin,
      duration_max: dMax,
    }));
    pushToast('success', 'Settings saved');
  };

  const canSubmit =
    sourceType === 'youtube'
      ? Boolean(youtubeUrl.trim())
      : sourceType === 'upload'
      ? Boolean(selectedFile)
      : false;

  // Dark-mode full-bleed Video Editing Studio
  if (currentTab === 'editor' && activeClip && activeProject) {
    return (
      <>
        <ClipEditor
          clip={activeClip}
          project={activeProject}
          isLiveStreamProject={activeClipIsLiveStream}
          defaultExportResolution={systemSettings.default_export_resolution || '1080p'}
          onSelectClip={(selected) => setActiveClip(selected)}
          onSave={handleSaveClip}
          onBack={() =>
            setCurrentTab(activeClipIsLiveStream ? 'clips' : 'results')
          }
          onNotify={pushToast}
          lang={lang}
        />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F7FA] text-[#171721] flex font-sans">
      {/* Persistent Collapsible Sidebar */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={(tab) => {
          if (tab === 'create') {
            setActiveClip(null);
          }
          setCurrentTab(tab);
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        lang={lang}
        backendOnline={backendOnline}
        telemetry={telemetry}
        liveStreamsCount={liveActiveCount}
        onOpenStreams={() => {
          setSourceType('live');
          setCurrentTab('streams');
        }}
        onOpenRemotePairing={() => setIsRemotePairingOpen(true)}
      />

      {/* Right Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          currentTab={currentTab}
          lang={lang}
          onToggleLang={handleToggleLang}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNewProject={() => {
            setActiveClip(null);
            setSourceType('youtube');
            setCurrentTab('create');
          }}
          onOpenLiveStreams={() => setCurrentTab('streams')}
          telemetry={telemetry}
          unreadNotificationsCount={notifications.filter((n) => !n.is_read).length}
          onOpenNotifications={() => setIsNotificationsOpen(true)}
          onOpenRemotePairing={() => setIsRemotePairingOpen(true)}
          liveStreamsCount={liveActiveCount}
        />

        <main className="flex-1 pb-12">
          {currentTab === 'overview' && (
            <OverviewDashboard
              projects={projects}
              streamClips={allStreamClips}
              isInitialLoading={isInitialLoading}
              systemSettings={systemSettings}
              liveStreamsCount={liveActiveCount}
              onNavigate={(tab) => {
                if (tab === 'create') setActiveClip(null);
                setCurrentTab(tab);
              }}
              onStartNewWithSource={(src) => {
                setSourceType(src);
                setCurrentTab('create');
              }}
              onSelectProject={handleOpenProject}
              onPreviewClip={(clip) => setPreviewClip(clip)}
            />
          )}

          {currentTab === 'create' && (
            <NewProjectView
              sourceType={sourceType}
              onSourceTypeChange={setSourceType}
              youtubeUrl={youtubeUrl}
              onYoutubeUrlChange={setYoutubeUrl}
              selectedFile={selectedFile}
              onFileSelect={setSelectedFile}
              youtubeConfirm={youtubeConfirm}
              onYoutubeConfirmChange={setYoutubeConfirm}
              inspectedMeta={inspectedMeta}
              onInspectedMetaChange={setInspectedMeta}
              projectSettings={projectSettings}
              onProjectSettingsChange={setProjectSettings}
              onSubmit={handleCreateProject}
              isLoading={isCreating}
              canSubmit={canSubmit}
              uploadProgress={uploadProgress}
              onCancelUpload={handleCancelUpload}
              onBackFromLive={() => setSourceType('youtube')}
              onOpenStreamClipInEditor={(clip) => {
                const stream = streams.find((s) => s.id === clip.project_id);
                const synth: Project = {
                  id: clip.project_id,
                  name: stream?.title || 'Live Stream Highlight',
                  status: 'completed',
                  progress: 100,
                  stages: [],
                  clips: streamClipsMap[clip.project_id] || [clip],
                  created_at: clip.created_at,
                  updated_at: clip.updated_at,
                  settings: {
                    name: stream?.title || 'Live Stream',
                    source_type: 'youtube',
                    mode: 'auto',
                    clip_count: 1,
                    duration_min: 30,
                    duration_max: 60,
                    aspect_ratios: [clip.aspect_ratio],
                    category: 'Gaming',
                    spoken_language: 'auto',
                    subtitle_language: 'en',
                    caption_style: 'animated',
                    youtube_confirm: false,
                  },
                };
                handleOpenEditor(clip, synth, true);
              }}
              lang={lang}
            />
          )}

          {currentTab === 'processing' && activeProject && (
            <ProcessingView
              project={activeProject}
              onCancel={handleCancelProject}
              onResume={handleResumeProject}
              onBackToCreate={(target) => {
                if (target) setSourceType(target);
                setCurrentTab('create');
              }}
              onBackToOverview={() => setCurrentTab('overview')}
              lang={lang}
            />
          )}

          {currentTab === 'results' && activeProject && (
            <ResultsGallery
              project={activeProject}
              onOpenEditor={(clip) => handleOpenEditor(clip, activeProject, false)}
              onClipUpdated={handleClipUpdatedEverywhere}
              onBackToDashboard={() => setCurrentTab('projects')}
              lang={lang}
            />
          )}

          {currentTab === 'projects' && (
            <ProjectsView
              projects={projects}
              onSelectProject={handleOpenProject}
              onContinueEditing={handleContinueEditingProject}
              onRenameProject={handleRenameProject}
              onDeleteProject={handleDeleteProject}
              onCreateNew={() => {
                setActiveProject(null);
                setActiveClip(null);
                setSourceType('youtube');
                setCurrentTab('create');
              }}
              lang={lang}
            />
          )}

          {currentTab === 'clips' && (
            <AllClipsView
              projects={projects}
              streams={streams}
              streamClipsMap={streamClipsMap}
              onOpenEditor={(clip, parentProj, isLive) =>
                handleOpenEditor(clip, parentProj, isLive)
              }
              onDeleteClip={handleDeleteClip}
              onClipUpdated={handleClipUpdatedEverywhere}
              onCreateNew={() => setCurrentTab('create')}
            />
          )}

          {currentTab === 'exports' && (
            <ExportsView
              projects={projects}
              streams={streams}
              streamClipsMap={streamClipsMap}
            />
          )}

          {currentTab === 'streams' && (
            <LiveStreamsView
              onBack={() => setCurrentTab('overview')}
              onOpenEditor={(clip) => {
                const stream = streams.find((s) => s.id === clip.project_id);
                const synth: Project = {
                  id: clip.project_id,
                  name: stream?.title || 'Live Stream Highlight',
                  status: 'completed',
                  progress: 100,
                  stages: [],
                  clips: streamClipsMap[clip.project_id] || [clip],
                  created_at: clip.created_at,
                  updated_at: clip.updated_at,
                  settings: {
                    name: stream?.title || 'Live Stream',
                    source_type: 'youtube',
                    mode: 'auto',
                    clip_count: 1,
                    duration_min: 30,
                    duration_max: 60,
                    aspect_ratios: [clip.aspect_ratio],
                    category: 'Gaming',
                    spoken_language: 'auto',
                    subtitle_language: 'en',
                    caption_style: 'animated',
                    youtube_confirm: false,
                  },
                };
                handleOpenEditor(clip, synth, true);
              }}
            />
          )}

          {currentTab === 'settings' && (
            <SettingsView
              settings={systemSettings}
              projects={projects}
              onSave={handleSaveSystemSettings}
              lang={lang}
              onToggleLang={handleToggleLang}
            />
          )}

          {currentTab === 'help' && <HelpView lang={lang} />}
        </main>
      </div>

      {/* Drawers, Modals & Notifications */}
      <NotificationDrawer
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        notifications={notifications}
        onMarkRead={async (id) => {
          await api.markNotificationRead(id);
          setNotifications((prev) =>
            prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
          );
        }}
        onClearAll={async () => {
          await api.clearNotifications();
          setNotifications([]);
        }}
      />

      <RemotePairingModal
        isOpen={isRemotePairingOpen}
        onClose={() => setIsRemotePairingOpen(false)}
      />

      <ClipPreviewModal
        clip={previewClip}
        onClose={() => setPreviewClip(null)}
        onOpenEditor={(c) => handleOpenEditor(c)}
        onClipUpdated={(updated) => {
          setPreviewClip(updated);
          handleClipUpdatedEverywhere(updated);
        }}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))}
      />
    </div>
  );
};
