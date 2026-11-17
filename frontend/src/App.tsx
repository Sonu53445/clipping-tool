import React, { useState, useEffect } from 'react';
import { Project, Clip, SystemSettings, ProjectSettings, SystemTelemetry, NotificationItem } from './types';
import { Language, translations } from './i18n/translations';
import { api } from './services/api';
import { Navbar } from './components/common/Navbar';
import { HeroSection } from './components/create/HeroSection';
import { VideoSourceInput } from './components/create/VideoSourceInput';
import { ProjectSettingsForm } from './components/create/ProjectSettingsForm';
import { RecentProjectsList } from './components/create/RecentProjectsList';
import { ProcessingView } from './components/processing/ProcessingView';
import { ResultsGallery } from './components/results/ResultsGallery';
import { ClipEditor } from './components/editor/ClipEditor';
import { ProjectsView } from './components/projects/ProjectsView';
import { SettingsView } from './components/settings/SettingsView';
import { HelpView } from './components/help/HelpView';
import { LiveStreamsView } from './components/streams/LiveStreamsView';
import { NotificationDrawer } from './components/common/NotificationDrawer';
import { RemotePairingModal } from './components/remote/RemotePairingModal';

export const App: React.FC = () => {
  const [lang, setLang] = useState<Language>('en');
  const [currentTab, setCurrentTab] = useState<'create' | 'processing' | 'results' | 'editor' | 'projects' | 'streams' | 'settings' | 'help'>('create');
  
  // App state
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [activeClip, setActiveClip] = useState<Clip | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isRemotePairingOpen, setIsRemotePairingOpen] = useState(false);

  // Form State
  const [sourceType, setSourceType] = useState<'youtube' | 'upload'>('youtube');
  const [youtubeUrl, setYoutubeUrl] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [youtubeConfirm, setYoutubeConfirm] = useState<boolean>(false);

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
    youtube_confirm: false,
  });

  const [systemSettings, setSystemSettings] = useState<SystemSettings>({
    whisper_model: 'base',
    ffmpeg_detected: true,
    ffmpeg_path: 'ffmpeg',
    ffprobe_path: 'ffprobe',
    cloud_enabled: false,
    disk_total_gb: 475,
    disk_free_gb: 194,
    max_parallel_jobs: 1,
    interface_language: 'en',
  });

  // Load initial projects & check backend health
  useEffect(() => {
    const initApp = async () => {
      const health = await api.getHealth();
      setBackendOnline(health.status === 'ok');

      const [loadedProjects, tel, notifs] = await Promise.all([
        api.getProjects(),
        api.getTelemetry(),
        api.getNotifications()
      ]);

      if (tel) setTelemetry(tel);
      if (notifs) setNotifications(notifs);

      if (loadedProjects && loadedProjects.length > 0) {
        setProjects(loadedProjects);
      } else {
        // Provide sample starter project for immediate inspection if empty
        const initialSample: Project = {
          id: 'proj_demo_01',
          name: 'The Art of Scalable Systems — Clip Pack',
          settings: {
            name: 'The Art of Scalable Systems — Clip Pack',
            source_type: 'upload',
            mode: 'auto',
            clip_count: 3,
            duration_min: 30,
            duration_max: 60,
            aspect_ratios: ['9:16'],
            category: 'Podcast/Interview',
            spoken_language: 'auto',
            subtitle_language: 'en',
            caption_style: 'animated',
            youtube_confirm: false
          },
          status: 'completed',
          progress: 100,
          created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
          updated_at: new Date().toISOString(),
          stages: [
            { id: '1', name: 'Source Ingestion', description: 'Validated MP4 1080p source', status: 'completed', progress: 100 },
            { id: '2', name: 'Audio Extraction', description: 'Extracted 16kHz mono audio stream', status: 'completed', progress: 100 },
            { id: '3', name: 'Whisper Speech-to-Text', description: 'Full transcript aligned', status: 'completed', progress: 100 },
            { id: '4', name: 'Viral Hook Mining', description: 'Found 3 high-tempo emotional peaks', status: 'completed', progress: 100 },
            { id: '5', name: 'Clip Boundary Selection', description: '30-60s durations locked', status: 'completed', progress: 100 },
            { id: '6', name: 'AI Face Reframe', description: '9:16 vertical viewport auto-centered', status: 'completed', progress: 100 },
            { id: '7', name: 'Kinetic Captions', description: 'Karaoke word-by-word burned', status: 'completed', progress: 100 },
            { id: '8', name: 'MP4 Encoding', description: '1080p hardware-optimized export', status: 'completed', progress: 100 },
          ],
          clips: [
            {
              id: 'clip_01',
              project_id: 'proj_demo_01',
              title: 'The #1 Mistake Engineers Make with Scaling',
              start_time: 14.5,
              end_time: 52.0,
              duration: 37.5,
              aspect_ratio: '9:16',
              viral_score: 93,
              viral_reason: 'Intriguing contrarian opening in first 2 seconds, rapid conversational cadence, strong resolution.',
              caption_style: 'animated',
              caption_position: 'bottom',
              crop_x: 0,
              crop_y: 0,
              zoom: 1.0,
              face_tracking: true,
              speech_volume: 100,
              music_volume: 25,
              status: 'ready',
              metadata: {
                title: 'The #1 Mistake Engineers Make with Scaling',
                description: 'Why adding more servers rarely fixes your bottleneck. Here is the architectural truth.',
                hashtags: ['#tech', '#engineering', '#scaling', '#coding', '#software']
              },
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
            {
              id: 'clip_02',
              project_id: 'proj_demo_01',
              title: 'Why Cache Invalidation Still Breaks Everything',
              start_time: 85.0,
              end_time: 128.0,
              duration: 43.0,
              aspect_ratio: '9:16',
              viral_score: 87,
              viral_reason: 'High emotional relatability for technical audience, strong punchline with humor.',
              caption_style: 'animated',
              caption_position: 'bottom',
              crop_x: 0,
              crop_y: 0,
              zoom: 1.0,
              face_tracking: true,
              speech_volume: 100,
              music_volume: 20,
              status: 'ready',
              metadata: {
                title: 'Why Cache Invalidation Still Breaks Everything',
                description: 'There are only two hard things in Computer Science: cache invalidation and naming things.',
                hashtags: ['#programming', '#developer', '#humor', '#techshorts']
              },
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
            {
              id: 'clip_03',
              project_id: 'proj_demo_01',
              title: 'Building Resilient Microservices in 2026',
              start_time: 210.0,
              end_time: 255.0,
              duration: 45.0,
              aspect_ratio: '9:16',
              viral_score: 81,
              viral_reason: 'Actionable step-by-step insight, high density of key information.',
              caption_style: 'premium',
              caption_position: 'bottom',
              crop_x: 0,
              crop_y: 0,
              zoom: 1.0,
              face_tracking: true,
              speech_volume: 100,
              music_volume: 30,
              status: 'ready',
              metadata: {
                title: 'Building Resilient Microservices in 2026',
                description: 'The three fault-tolerant design rules you must know before deploying distributed systems.',
                hashtags: ['#devops', '#cloud', '#microservices', '#architecture']
              },
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            }
          ]
        };
        setProjects([initialSample]);
        localStorage.setItem('shortify_projects', JSON.stringify([initialSample]));
      }

      const settings = await api.getSystemSettings();
      setSystemSettings(settings);
    };

    initApp();

    const interval = setInterval(async () => {
      const [tel, notifs] = await Promise.all([
        api.getTelemetry(),
        api.getNotifications()
      ]);
      if (tel) setTelemetry(tel);
      if (notifs) setNotifications(notifs);
    }, 4000);

    return () => clearInterval(interval);
  }, []);

  const handleMarkNotificationRead = async (id: string) => {
    await api.markNotificationRead(id);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
  };

  const handleClearNotifications = async () => {
    await api.clearNotifications();
    setNotifications([]);
  };

  // Save projects to localStorage whenever updated
  const saveProjectsState = (updatedList: Project[]) => {
    setProjects(updatedList);
    localStorage.setItem('shortify_projects', JSON.stringify(updatedList));
  };

  // Real-time backend status polling for active processing project
  useEffect(() => {
    if (currentTab !== 'processing' || !activeProject) return;

    let isMounted = true;
    const pollInterval = setInterval(async () => {
      try {
        const latest = await api.getProject(activeProject.id);
        if (latest && isMounted) {
          setActiveProject(latest);
          setProjects(prev => prev.map(p => p.id === latest.id ? latest : p));

          if (latest.status === 'completed') {
            clearInterval(pollInterval);
            setTimeout(() => setCurrentTab('results'), 500);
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
  }, [currentTab, activeProject?.id]);

  const handleCreateProject = async () => {
    if (sourceType === 'youtube') {
      if (!youtubeUrl.trim()) {
        alert('Please enter a YouTube video URL.');
        return;
      }
      const ytRegex = /(?:v=|\/v\/|\/embed\/|\/shorts\/|\/live\/|youtu\.be\/|\/e\/)([\w-]{11})|youtube\.com\/.*[?&]v=([\w-]{11})|^[\w-]{11}$/i;
      if (!ytRegex.test(youtubeUrl.trim())) {
        alert('Invalid YouTube URL format. Please enter a standard YouTube link (e.g. https://www.youtube.com/watch?v=... or youtu.be/...).');
        return;
      }
    } else {
      if (!selectedFile) {
        alert('Please select or upload a video file (.mp4, .mov, .mkv, .webm) first.');
        return;
      }
    }

    setIsLoading(true);

    const projName = projectSettings.name.trim() || 
      (selectedFile ? selectedFile.name.replace(/\.[^/.]+$/, '') : (sourceType === 'youtube' ? 'YouTube Viral Clip' : 'Video Clip Project'));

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
    formData.append('whisper_model', projectSettings.whisper_model || systemSettings.whisper_model || 'base');

    try {
      const created = await api.createProject(formData);
      setActiveProject(created);
      setProjects(prev => [created, ...prev.filter(p => p.id !== created.id)]);
      setCurrentTab('processing');
    } catch (err: any) {
      console.error('Failed to create project via backend:', err);
      alert('Could not start project: ' + (err.message || 'Please check that the backend server is running on http://127.0.0.1:8000.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancelProject = async () => {
    if (activeProject) {
      await api.cancelProject(activeProject.id);
      const cancelled: Project = { ...activeProject, status: 'cancelled' };
      setActiveProject(cancelled);
      saveProjectsState(projects.map(p => p.id === activeProject.id ? cancelled : p));
    }
  };

  const handleResumeProject = async (projectId: string) => {
    try {
      await api.resumeProject(projectId);
      const updated = await api.getProject(projectId);
      if (updated) {
        setActiveProject(updated);
        saveProjectsState(projects.map(p => p.id === projectId ? updated : p));
      }
    } catch (e) {
      console.warn('Resume error:', e);
    }
  };

  const handleDeleteProject = (projectId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const updated = projects.filter(p => p.id !== projectId);
    saveProjectsState(updated);
    if (activeProject?.id === projectId) {
      setActiveProject(null);
      setCurrentTab('create');
    }
  };

  const handleOpenEditor = (clip: Clip) => {
    setActiveClip(clip);
    setCurrentTab('editor');
  };

  const handleSaveClip = (updatedClip: Clip) => {
    setActiveClip(updatedClip);
    if (activeProject) {
      const updatedClips = activeProject.clips.map(c => c.id === updatedClip.id ? updatedClip : c);
      const updatedProj = { ...activeProject, clips: updatedClips };
      setActiveProject(updatedProj);
      saveProjectsState(projects.map(p => p.id === updatedProj.id ? updatedProj : p));
    }
  };

  const canSubmit = sourceType === 'youtube' ? !!youtubeUrl.trim() : !!selectedFile;

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-900 flex flex-col font-sans">
      {/* Top Navigation */}
      <Navbar
        currentTab={currentTab}
        onSelectTab={(tab) => {
          if (tab === 'create') setActiveClip(null);
          setCurrentTab(tab);
        }}
        lang={lang}
        onToggleLang={() => setLang(l => l === 'en' ? 'hi' : 'en')}
        backendOnline={backendOnline}
        freeDiskGb={systemSettings.disk_free_gb}
        telemetry={telemetry}
        unreadNotificationsCount={notifications.filter(n => !n.is_read).length}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
        onOpenRemotePairing={() => setIsRemotePairingOpen(true)}
      />

      {/* Notification Drawer */}
      <NotificationDrawer
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        notifications={notifications}
        onMarkRead={handleMarkNotificationRead}
        onClearAll={handleClearNotifications}
      />

      {/* Remote Phone Pairing Modal */}
      <RemotePairingModal
        isOpen={isRemotePairingOpen}
        onClose={() => setIsRemotePairingOpen(false)}
      />

      {/* Main Content Area */}
      <main className="flex-1 pb-16">
        {currentTab === 'create' && (
          <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">
            <HeroSection lang={lang} />

            <VideoSourceInput
              sourceType={sourceType}
              onSourceTypeChange={setSourceType}
              youtubeUrl={youtubeUrl}
              onYoutubeUrlChange={setYoutubeUrl}
              selectedFile={selectedFile}
              onFileSelect={setSelectedFile}
              youtubeConfirm={youtubeConfirm}
              onYoutubeConfirmChange={setYoutubeConfirm}
              lang={lang}
            />

            <ProjectSettingsForm
              settings={projectSettings}
              onChange={setProjectSettings}
              onSubmit={handleCreateProject}
              isLoading={isLoading}
              canSubmit={canSubmit}
              lang={lang}
            />

            <RecentProjectsList
              projects={projects}
              onSelectProject={(proj) => {
                setActiveProject(proj);
                if (proj.status === 'completed') {
                  setCurrentTab('results');
                } else if (proj.status === 'processing') {
                  setCurrentTab('processing');
                } else {
                  setCurrentTab('create');
                }
              }}
              onDeleteProject={handleDeleteProject}
              lang={lang}
            />
          </div>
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
            lang={lang}
          />
        )}

        {currentTab === 'results' && activeProject && (
          <ResultsGallery
            project={activeProject}
            onOpenEditor={handleOpenEditor}
            onBackToDashboard={() => setCurrentTab('projects')}
            lang={lang}
          />
        )}

        {currentTab === 'editor' && activeClip && activeProject && (
          <ClipEditor
            clip={activeClip}
            project={activeProject}
            onSave={handleSaveClip}
            onBack={() => setCurrentTab('results')}
            lang={lang}
          />
        )}

        {currentTab === 'projects' && (
          <ProjectsView
            projects={projects}
            onSelectProject={(proj) => {
              setActiveProject(proj);
              if (proj.status === 'completed') {
                setCurrentTab('results');
              } else if (proj.status === 'processing') {
                setCurrentTab('processing');
              } else {
                setCurrentTab('create');
              }
            }}
            onDeleteProject={(id) => handleDeleteProject(id)}
            onCreateNew={() => {
              setActiveProject(null);
              setActiveClip(null);
              setCurrentTab('create');
            }}
            lang={lang}
          />
        )}

        {currentTab === 'settings' && (
          <SettingsView
            settings={systemSettings}
            onSave={(newSettings) => {
              setSystemSettings(prev => ({ ...prev, ...newSettings }));
              api.saveSystemSettings(newSettings);
            }}
            lang={lang}
            onToggleLang={() => setLang(l => l === 'en' ? 'hi' : 'en')}
          />
        )}

        {currentTab === 'streams' && (
          <LiveStreamsView
            onBack={() => setCurrentTab('create')}
          />
        )}

        {currentTab === 'help' && (
          <HelpView lang={lang} />
        )}
      </main>
    </div>
  );
};
