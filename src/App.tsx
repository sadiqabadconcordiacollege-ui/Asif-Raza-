import React from 'react';
import {
  type AspectRatioId,
  type EngineCapability,
  type MusicMoodId,
  type RenderJobStatus,
  type ResolutionId,
  type TransitionId,
  type VideoProject,
  type VideoStyleId,
  type VoiceGenderId,
  type VoiceLanguageId,
} from './shared/types.ts';
import { StudioHeader, type StudioTab } from './components/StudioHeader.tsx';
import { CreateStudioView } from './components/CreateStudioView.tsx';
import { SceneEditorView } from './components/SceneEditorView.tsx';
import { MyVideosView } from './components/MyVideosView.tsx';
import { EngineStatusView } from './components/EngineStatusView.tsx';

export default function App() {
  const [activeTab, setActiveTab] = React.useState<StudioTab>('create');
  const [projects, setProjects] = React.useState<VideoProject[]>([]);
  const [activeProject, setActiveProject] = React.useState<VideoProject | null>(null);
  const [capabilities, setCapabilities] = React.useState<EngineCapability[]>([]);
  const [engineLoading, setEngineLoading] = React.useState(false);
  const [isGeneratingScript, setIsGeneratingScript] = React.useState(false);
  const [renderJob, setRenderJob] = React.useState<RenderJobStatus | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const pollRef = React.useRef<number | null>(null);

  const loadProjects = React.useCallback(async () => {
    try {
      const res = await fetch('/api/projects');
      if (!res.ok) return;
      const data = (await res.json()) as { projects?: VideoProject[] };
      const list = Array.isArray(data.projects) ? data.projects : [];
      setProjects(list);
      setActiveProject((prev) => {
        if (!prev) return null;
        return list.find((p) => p.id === prev.id) ?? prev;
      });
    } catch {
      // silent retry on next action
    }
  }, []);

  const loadEngineStatus = React.useCallback(async () => {
    setEngineLoading(true);
    try {
      const res = await fetch('/api/engine-status');
      if (!res.ok) return;
      const data = (await res.json()) as { capabilities?: EngineCapability[] };
      setCapabilities(Array.isArray(data.capabilities) ? data.capabilities : []);
    } finally {
      setEngineLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadProjects();
    void loadEngineStatus();
    return () => {
      if (pollRef.current !== null) {
        window.clearInterval(pollRef.current);
      }
    };
  }, [loadProjects, loadEngineStatus]);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const pollRenderJob = React.useCallback(
    (jobId: string) => {
      stopPolling();
      const check = async () => {
        try {
          const res = await fetch(`/api/render/status/${jobId}`);
          if (!res.ok) {
            stopPolling();
            return;
          }
          const data = (await res.json()) as { job: RenderJobStatus };
          setRenderJob(data.job);
          if (data.job.state === 'completed' || data.job.state === 'failed') {
            stopPolling();
            await loadProjects();
            const pRes = await fetch(`/api/projects/${data.job.projectId}`);
            if (pRes.ok) {
              const pData = (await pRes.json()) as { project: VideoProject };
              setActiveProject(pData.project);
            }
          }
        } catch {
          // keep polling briefly on transient network hiccup
        }
      };
      void check();
      pollRef.current = window.setInterval(() => void check(), 1500);
    },
    [loadProjects],
  );

  const startRender = async (project: VideoProject) => {
    setErrorMessage(null);
    const res = await fetch(`/api/projects/${project.id}/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ autoGenerateAudio: true }),
    });
    const data = (await res.json()) as { job?: RenderJobStatus; error?: string };
    if (!res.ok || !data.job) {
      throw new Error(data.error || 'Could not start MP4 render.');
    }
    setRenderJob(data.job);
    pollRenderJob(data.job.jobId);
  };

  const handleGenerate = async (params: {
    prompt: string;
    style: VideoStyleId;
    targetDurationSec: number;
    resolution: ResolutionId;
    aspectRatio: AspectRatioId;
    language: VoiceLanguageId;
    voiceGender: VoiceGenderId;
    transition: TransitionId;
    musicMood: MusicMoodId;
    includeSubtitles: boolean;
    autoRender: boolean;
  }) => {
    setErrorMessage(null);
    setRenderJob(null);
    setIsGeneratingScript(true);

    try {
      const res = await fetch('/api/projects/generate-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = (await res.json()) as { project?: VideoProject; error?: string };
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'Script generation failed.');
      }

      const created = data.project;
      setActiveProject(created);
      await loadProjects();

      if (params.autoRender) {
        await startRender(created);
      } else {
        setActiveTab('editor');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setIsGeneratingScript(false);
    }
  };

  const handleSaveProject = async (project: VideoProject) => {
    const res = await fetch(`/api/projects/${project.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project),
    });
    const data = (await res.json()) as { project?: VideoProject; error?: string };
    if (!res.ok || !data.project) {
      throw new Error(data.error || 'Save failed.');
    }
    setActiveProject(data.project);
    setProjects((prev) => prev.map((p) => (p.id === data.project!.id ? data.project! : p)));
  };

  const handleRegenerateScene = async (sceneId: string, instruction: string) => {
    if (!activeProject) return;
    const res = await fetch(`/api/projects/${activeProject.id}/scenes/${sceneId}/regenerate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ instruction }),
    });
    const data = (await res.json()) as { project?: VideoProject; error?: string };
    if (!res.ok || !data.project) {
      throw new Error(data.error || 'Scene regeneration failed.');
    }
    setActiveProject(data.project);
    setProjects((prev) => prev.map((p) => (p.id === data.project!.id ? data.project! : p)));
  };

  const handleGenerateSceneAudio = async (sceneId: string, narration: string) => {
    if (!activeProject) return;
    const res = await fetch(`/api/projects/${activeProject.id}/scenes/${sceneId}/audio`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        narration,
        language: activeProject.language,
        voiceGender: activeProject.voiceGender,
      }),
    });
    const data = (await res.json()) as { project?: VideoProject; error?: string };
    if (!res.ok || !data.project) {
      throw new Error(data.error || 'Voiceover synthesis failed.');
    }
    setActiveProject(data.project);
    setProjects((prev) => prev.map((p) => (p.id === data.project!.id ? data.project! : p)));
  };

  const handleUploadSceneMedia = async (sceneId: string, file: File) => {
    if (!activeProject) return;
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch(`/api/projects/${activeProject.id}/scenes/${sceneId}/media`, {
      method: 'POST',
      body: fd,
    });
    const data = (await res.json()) as { project?: VideoProject; error?: string };
    if (!res.ok || !data.project) {
      throw new Error(data.error || 'Media upload failed.');
    }
    setActiveProject(data.project);
    setProjects((prev) => prev.map((p) => (p.id === data.project!.id ? data.project! : p)));
  };

  const handleDeleteProject = async (projectId: string) => {
    const res = await fetch(`/api/projects/${projectId}`, { method: 'DELETE' });
    if (!res.ok) return;
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    if (activeProject?.id === projectId) {
      setActiveProject(null);
      setRenderJob(null);
    }
  };

  const handleSelectProject = (project: VideoProject, openEditor = false) => {
    setActiveProject(project);
    setErrorMessage(null);
    setActiveTab(openEditor ? 'editor' : 'create');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isRendering = Boolean(
    renderJob &&
      (renderJob.state === 'queued' ||
        renderJob.state === 'audio' ||
        renderJob.state === 'scenes' ||
        renderJob.state === 'stitching'),
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0D10] text-[#F1F3F6]">
      <StudioHeader
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab === 'editor' && !activeProject && projects.length > 0) {
            setActiveProject(projects[0]);
          }
          setActiveTab(tab);
        }}
        hasActiveProject={Boolean(activeProject)}
        isRendering={isRendering}
        onPrimaryAction={() => {
          if (activeTab === 'editor' && activeProject) {
            void startRender(activeProject).catch((err) =>
              setErrorMessage(err instanceof Error ? err.message : 'Render failed.'),
            );
          } else {
            setActiveProject(null);
            setRenderJob(null);
            setErrorMessage(null);
            setActiveTab('create');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }}
      />

      <main className="flex-1">
        {activeTab === 'create' && (
          <CreateStudioView
            activeProject={activeProject}
            recentProjects={projects}
            renderJob={renderJob}
            isGeneratingScript={isGeneratingScript}
            errorMessage={errorMessage}
            onGenerate={(p) => void handleGenerate(p)}
            onSelectProject={handleSelectProject}
            onOpenAllVideos={() => setActiveTab('videos')}
            onOpenEngine={() => setActiveTab('engine')}
          />
        )}

        {activeTab === 'editor' && (
          activeProject ? (
            <SceneEditorView
              project={activeProject}
              renderJob={renderJob}
              onSaveProject={handleSaveProject}
              onRenderProject={startRender}
              onRegenerateScene={handleRegenerateScene}
              onGenerateSceneAudio={handleGenerateSceneAudio}
              onUploadSceneMedia={handleUploadSceneMedia}
              onBackToCreate={() => setActiveTab('create')}
            />
          ) : (
            <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center">
              <h2 className="font-[Plus_Jakarta_Sans] text-xl font-semibold text-[#F1F3F6]">
                No active video selected
              </h2>
              <p className="mt-2 text-sm text-[#9BA3B4]">
                Create a new video from a prompt or pick an existing project from My Videos to open the scene editor.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className="mt-5 rounded-lg bg-[#E5A93C] px-5 py-2.5 text-sm font-semibold text-[#0B0D10] hover:bg-[#F0BA52]"
              >
                Create Video
              </button>
            </div>
          )
        )}

        {activeTab === 'videos' && (
          <MyVideosView
            projects={projects}
            onSelectProject={handleSelectProject}
            onDeleteProject={(id) => void handleDeleteProject(id)}
            onCreateNew={() => {
              setActiveProject(null);
              setActiveTab('create');
            }}
          />
        )}

        {activeTab === 'engine' && (
          <EngineStatusView
            capabilities={capabilities}
            loading={engineLoading}
            onRefresh={() => void loadEngineStatus()}
          />
        )}
      </main>

      <footer className="mt-12 border-t border-white/10 bg-[#0B0D10]">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-[#7E8799] sm:flex-row sm:px-6 lg:px-8">
          <p>
            ASIF AI VIDEO STUDIO · Created by{' '}
            <span className="font-medium text-[#CBD2DF]">RAEES ASIF RAZA inDhEr</span>
          </p>
          <p>Real Gemini scripting &amp; narration · Server-side FFmpeg MP4 export</p>
        </div>
      </footer>
    </div>
  );
}
