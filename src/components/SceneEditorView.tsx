import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Film,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  ASPECT_RATIOS,
  MUSIC_MOODS,
  RESOLUTIONS,
  STUDIO_BACKDROPS,
  TRANSITIONS,
  VOICE_LANGUAGES,
  formatBytes,
  formatDuration,
  getBackdropById,
  type AspectRatioId,
  type CameraMoveId,
  type CharacterProfile,
  type MusicMoodId,
  type RenderJobStatus,
  type ResolutionId,
  type SceneItem,
  type TransitionId,
  type VideoProject,
  type VoiceGenderId,
  type VoiceLanguageId,
} from '../shared/types.ts';

interface SceneEditorViewProps {
  project: VideoProject;
  renderJob: RenderJobStatus | null;
  onSaveProject: (project: VideoProject) => Promise<void>;
  onRenderProject: (project: VideoProject) => Promise<void>;
  onRegenerateScene: (sceneId: string, instruction: string) => Promise<void>;
  onGenerateSceneAudio: (sceneId: string, narration: string) => Promise<void>;
  onUploadSceneMedia: (sceneId: string, file: File) => Promise<void>;
  onBackToCreate: () => void;
}

const CAMERA_MOVES: { id: CameraMoveId; label: string }[] = [
  { id: 'zoom_in', label: 'Slow Zoom In' },
  { id: 'zoom_out', label: 'Slow Zoom Out' },
  { id: 'pan_left', label: 'Pan Left' },
  { id: 'pan_right', label: 'Pan Right' },
  { id: 'drift', label: 'Cinematic Drift' },
];

export function SceneEditorView({
  project,
  renderJob,
  onSaveProject,
  onRenderProject,
  onRegenerateScene,
  onGenerateSceneAudio,
  onUploadSceneMedia,
  onBackToCreate,
}: SceneEditorViewProps) {
  const [draft, setDraft] = React.useState<VideoProject>(project);
  const [selectedSceneId, setSelectedSceneId] = React.useState<string>(project.scenes[0]?.id ?? '');
  const [regenNote, setRegenNote] = React.useState('');
  const [busyAction, setBusyAction] = React.useState<string | null>(null);
  const [saveMessage, setSaveMessage] = React.useState<string | null>(null);
  const [localError, setLocalError] = React.useState<string | null>(null);
  const [showCharacters, setShowCharacters] = React.useState(false);

  // Sync draft when server updates project (new audio/media/regen/render)
  React.useEffect(() => {
    setDraft(project);
    if (project.scenes.length > 0 && !project.scenes.some((s) => s.id === selectedSceneId)) {
      setSelectedSceneId(project.scenes[0].id);
    }
  }, [project, selectedSceneId]);

  const selectedScene = draft.scenes.find((s) => s.id === selectedSceneId) ?? draft.scenes[0];
  const selectedIndex = draft.scenes.findIndex((s) => s.id === selectedScene?.id);
  const totalSec = draft.scenes.reduce((acc, s) => acc + Math.max(4, Number(s.durationSec) || 0), 0);

  const isRendering = Boolean(
    renderJob &&
      renderJob.projectId === project.id &&
      (renderJob.state === 'queued' ||
        renderJob.state === 'audio' ||
        renderJob.state === 'scenes' ||
        renderJob.state === 'stitching'),
  );

  const updateScene = (sceneId: string, patch: Partial<SceneItem>) => {
    setDraft((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s)),
    }));
  };

  const moveScene = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= draft.scenes.length) return;
    const next = [...draft.scenes];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setDraft((prev) => ({ ...prev, scenes: next }));
  };

  const addScene = () => {
    const newScene: SceneItem = {
      id: `sc_${Date.now().toString(36)}`,
      title: `Scene ${draft.scenes.length + 1}`,
      narration: '',
      subtitle: '',
      visualPrompt: 'Cinematic medium shot continuing the story.',
      durationSec: 10,
      cameraMove: 'zoom_in',
      mediaType: 'backdrop',
      backdropId: STUDIO_BACKDROPS[draft.scenes.length % STUDIO_BACKDROPS.length].id,
    };
    setDraft((prev) => ({ ...prev, scenes: [...prev.scenes, newScene] }));
    setSelectedSceneId(newScene.id);
  };

  const deleteScene = (sceneId: string) => {
    if (draft.scenes.length <= 1) return;
    const next = draft.scenes.filter((s) => s.id !== sceneId);
    setDraft((prev) => ({ ...prev, scenes: next }));
    if (selectedSceneId === sceneId) {
      setSelectedSceneId(next[0].id);
    }
  };

  const updateCharacter = (idx: number, patch: Partial<CharacterProfile>) => {
    setDraft((prev) => ({
      ...prev,
      characters: prev.characters.map((c, i) => (i === idx ? { ...c, ...patch } : c)),
    }));
  };

  const handleSave = async () => {
    setLocalError(null);
    setBusyAction('save');
    try {
      await onSaveProject(draft);
      setSaveMessage('Changes saved');
      window.setTimeout(() => setSaveMessage(null), 2500);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRender = async () => {
    setLocalError(null);
    setBusyAction('render');
    try {
      await onSaveProject(draft);
      await onRenderProject(draft);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to start render.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegen = async () => {
    if (!selectedScene) return;
    setLocalError(null);
    setBusyAction('regen');
    try {
      await onSaveProject(draft);
      await onRegenerateScene(selectedScene.id, regenNote);
      setRegenNote('');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to regenerate scene.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAudio = async () => {
    if (!selectedScene) return;
    setLocalError(null);
    setBusyAction('audio');
    try {
      await onSaveProject(draft);
      await onGenerateSceneAudio(selectedScene.id, selectedScene.narration);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to generate voiceover.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpload = async (file: File | undefined) => {
    if (!file || !selectedScene) return;
    setLocalError(null);
    setBusyAction('upload');
    try {
      await onSaveProject(draft);
      await onUploadSceneMedia(selectedScene.id, file);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const langTextClass =
    draft.language === 'urdu' ? 'font-urdu text-base' : draft.language === 'hindi' ? 'font-hindi text-sm' : 'text-sm';

  const hasVerifiedVideo = Boolean(project.renderedVideoUrl && project.status === 'rendered');
  const downloadHref =
    hasVerifiedVideo && project.renderedVideoUrl
      ? `${project.renderedVideoUrl}?download=1&name=${encodeURIComponent(
          draft.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'asif-studio-video',
        )}`
      : undefined;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Top project bar */}
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-white/10 pb-5 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-[#9BA3B4] tabular-nums">
            <button type="button" onClick={onBackToCreate} className="hover:text-[#E5A93C]">
              Create
            </button>
            <span aria-hidden="true">/</span>
            <span>{draft.scenes.length} scenes</span>
            <span aria-hidden="true">·</span>
            <span>{formatDuration(totalSec)} total</span>
            {project.renderedFileSizeBytes ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(project.renderedFileSizeBytes)} MP4</span>
              </>
            ) : null}
          </div>
          <input
            type="text"
            value={draft.title}
            onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
            aria-label="Project title"
            className="mt-1 w-full bg-transparent font-[Plus_Jakarta_Sans] text-2xl font-bold tracking-tight text-[#F1F3F6] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {saveMessage && <span className="text-xs text-[#22C55E]">{saveMessage}</span>}
          <button
            type="button"
            onClick={() => setShowCharacters((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 bg-[#12151B] px-3.5 py-2 text-xs font-medium text-[#E2E6EE] hover:bg-white/10"
          >
            <Users className="h-3.5 w-3.5" />
            Characters ({draft.characters.length})
          </button>
          <button
            type="button"
            disabled={busyAction === 'save'}
            onClick={handleSave}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 bg-[#12151B] px-3.5 py-2 text-xs font-medium text-[#E2E6EE] hover:bg-white/10 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {busyAction === 'save' ? 'Saving...' : 'Save'}
          </button>
          <button
            type="button"
            disabled={isRendering || busyAction === 'render'}
            onClick={handleRender}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#E5A93C] px-4 py-2 text-xs font-bold text-[#0B0D10] hover:bg-[#F0BA52] disabled:opacity-50"
          >
            {isRendering ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Film className="h-3.5 w-3.5" />
            )}
            {isRendering ? 'Rendering MP4...' : 'Render & Export MP4'}
          </button>
          {hasVerifiedVideo && downloadHref && (
            <a
              href={downloadHref}
              download
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#E5A93C]/50 bg-[#E5A93C]/10 px-3.5 py-2 text-xs font-semibold text-[#E5A93C] hover:bg-[#E5A93C]/20"
            >
              <Download className="h-3.5 w-3.5" />
              Download MP4
            </a>
          )}
        </div>
      </div>

      {/* Render progress bar */}
      {isRendering && renderJob && (
        <div className="mb-6 rounded-xl border border-[#E5A93C]/30 bg-[#12151B] px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-medium text-[#F1F3F6]">{renderJob.message}</span>
            <span className="font-mono text-xs text-[#E5A93C] tabular-nums">
              {renderJob.progressPct}% · Scene {Math.max(1, renderJob.currentSceneIndex)} / {renderJob.totalScenes}
            </span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-[#E5A93C] transition-[width] duration-300"
              style={{ width: `${Math.max(4, Math.min(100, renderJob.progressPct))}%` }}
            />
          </div>
        </div>
      )}

      {localError && (
        <div className="mb-6 rounded-lg border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">
          {localError}
        </div>
      )}

      {/* Global video & voice settings row */}
      <div className="mb-6 grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-[#12151B] p-4 sm:grid-cols-3 lg:grid-cols-6">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-[#9BA3B4]">Language</label>
          <select
            value={draft.language}
            onChange={(e) => setDraft((p) => ({ ...p, language: e.target.value as VoiceLanguageId }))}
            className="h-9 w-full rounded-md border border-white/15 bg-[#0B0D10] px-2 text-xs text-[#F1F3F6]"
          >
            {VOICE_LANGUAGES.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-[#9BA3B4]">Voice</label>
          <select
            value={draft.voiceGender}
            onChange={(e) => setDraft((p) => ({ ...p, voiceGender: e.target.value as VoiceGenderId }))}
            className="h-9 w-full rounded-md border border-white/15 bg-[#0B0D10] px-2 text-xs text-[#F1F3F6]"
          >
            <option value="male">Male Voice</option>
            <option value="female">Female Voice</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-[#9BA3B4]">Quality</label>
          <select
            value={draft.resolution}
            onChange={(e) => setDraft((p) => ({ ...p, resolution: e.target.value as ResolutionId }))}
            className="h-9 w-full rounded-md border border-white/15 bg-[#0B0D10] px-2 text-xs text-[#F1F3F6]"
          >
            {RESOLUTIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-[#9BA3B4]">Ratio</label>
          <select
            value={draft.aspectRatio}
            onChange={(e) => setDraft((p) => ({ ...p, aspectRatio: e.target.value as AspectRatioId }))}
            className="h-9 w-full rounded-md border border-white/15 bg-[#0B0D10] px-2 text-xs text-[#F1F3F6]"
          >
            {ASPECT_RATIOS.map((ar) => (
              <option key={ar.id} value={ar.id}>
                {ar.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-[#9BA3B4]">Transition</label>
          <select
            value={draft.transition}
            onChange={(e) => setDraft((p) => ({ ...p, transition: e.target.value as TransitionId }))}
            className="h-9 w-full rounded-md border border-white/15 bg-[#0B0D10] px-2 text-xs text-[#F1F3F6]"
          >
            {TRANSITIONS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-[#9BA3B4]">Music Bed</label>
          <select
            value={draft.musicMood}
            onChange={(e) => setDraft((p) => ({ ...p, musicMood: e.target.value as MusicMoodId }))}
            className="h-9 w-full rounded-md border border-white/15 bg-[#0B0D10] px-2 text-xs text-[#F1F3F6]"
          >
            {MUSIC_MOODS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Collapsible Character Bible for continuity */}
      {showCharacters && (
        <div className="mb-6 rounded-xl border border-white/10 bg-[#12151B] p-5">
          <h2 className="font-[Plus_Jakarta_Sans] text-sm font-semibold text-[#F1F3F6]">
            Character Bible (kept consistent across regenerated scenes)
          </h2>
          {draft.characters.length === 0 ? (
            <p className="mt-2 text-xs text-[#9BA3B4]">No recurring characters listed for this video.</p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {draft.characters.map((c, idx) => (
                <div key={idx} className="space-y-2 border-t border-white/10 pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={c.name}
                      onChange={(e) => updateCharacter(idx, { name: e.target.value })}
                      placeholder="Name"
                      className="rounded-md border border-white/15 bg-[#0B0D10] px-2.5 py-1.5 text-xs text-[#F1F3F6]"
                    />
                    <input
                      value={c.role}
                      onChange={(e) => updateCharacter(idx, { role: e.target.value })}
                      placeholder="Role"
                      className="rounded-md border border-white/15 bg-[#0B0D10] px-2.5 py-1.5 text-xs text-[#F1F3F6]"
                    />
                  </div>
                  <input
                    value={c.appearance}
                    onChange={(e) => updateCharacter(idx, { appearance: e.target.value })}
                    placeholder="Appearance details"
                    className="w-full rounded-md border border-white/15 bg-[#0B0D10] px-2.5 py-1.5 text-xs text-[#CBD2DF]"
                  />
                  <input
                    value={c.wardrobe}
                    onChange={(e) => updateCharacter(idx, { wardrobe: e.target.value })}
                    placeholder="Wardrobe / clothing"
                    className="w-full rounded-md border border-white/15 bg-[#0B0D10] px-2.5 py-1.5 text-xs text-[#CBD2DF]"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Editor Split: Scene Timeline Sidebar + Active Scene Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Scene List */}
        <aside className="flex flex-col gap-2 lg:col-span-4">
          <div className="mb-1 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F1F3F6]">Storyboard Scenes</h2>
            <button
              type="button"
              onClick={addScene}
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#E5A93C] hover:bg-white/5"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Scene
            </button>
          </div>

          <div className="flex max-h-[680px] flex-col gap-2 overflow-y-auto pr-1">
            {draft.scenes.map((sc, idx) => {
              const isSelected = sc.id === selectedScene?.id;
              const bd = getBackdropById(sc.backdropId);
              const thumb = sc.customMediaUrl && sc.mediaType === 'image' ? sc.customMediaUrl : bd.url;
              return (
                <div
                  key={sc.id}
                  className={`flex items-center gap-3 rounded-xl border p-2.5 transition-colors ${
                    isSelected
                      ? 'border-[#E5A93C] bg-[#181C24]'
                      : 'border-white/10 bg-[#12151B] hover:border-white/25'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedSceneId(sc.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-md bg-black">
                      {sc.mediaType === 'video' && sc.customMediaUrl ? (
                        <video
                          src={sc.customMediaUrl}
                          muted
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <img
                          src={thumb}
                          alt={sc.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      )}
                      <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 font-mono text-[10px] text-white tabular-nums">
                        {sc.durationSec}s
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[#F1F3F6]">
                        {idx + 1}. {sc.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[#9BA3B4]">
                        {sc.mediaType === 'video'
                          ? `Video: ${sc.customMediaName || 'uploaded'}`
                          : sc.mediaType === 'image'
                            ? `Photo: ${sc.customMediaName || 'uploaded'}`
                            : bd.label}
                        {sc.audioUrl ? ' · Voice ready' : ''}
                      </p>
                    </div>
                  </button>

                  <div className="flex flex-col gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveScene(idx, -1)}
                      aria-label="Move scene up"
                      className="rounded p-1 text-[#9BA3B4] hover:bg-white/10 hover:text-white disabled:opacity-25"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === draft.scenes.length - 1}
                      onClick={() => moveScene(idx, 1)}
                      aria-label="Move scene down"
                      className="rounded p-1 text-[#9BA3B4] hover:bg-white/10 hover:text-white disabled:opacity-25"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Active Scene Inspector */}
        {selectedScene && (
          <div className="flex flex-col gap-5 rounded-xl border border-white/10 bg-[#12151B] p-5 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex-1 min-w-[200px]">
                <label className="text-[11px] font-medium text-[#9BA3B4]">
                  Scene {selectedIndex + 1} title
                </label>
                <input
                  value={selectedScene.title}
                  onChange={(e) => updateScene(selectedScene.id, { title: e.target.value })}
                  className="mt-0.5 w-full rounded-md border border-white/15 bg-[#0B0D10] px-3 py-1.5 text-sm font-semibold text-[#F1F3F6] focus:border-[#E5A93C] focus:outline-none"
                />
              </div>

              <div className="flex items-end gap-2">
                <div>
                  <label className="text-[11px] font-medium text-[#9BA3B4]">Duration (sec)</label>
                  <input
                    type="number"
                    min={4}
                    max={90}
                    value={selectedScene.durationSec}
                    onChange={(e) =>
                      updateScene(selectedScene.id, {
                        durationSec: Math.max(4, Math.min(90, Number(e.target.value) || 8)),
                      })
                    }
                    className="mt-0.5 block h-9 w-20 rounded-md border border-white/15 bg-[#0B0D10] px-2 font-mono text-sm text-[#F1F3F6] tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-[#9BA3B4]">Camera motion</label>
                  <select
                    value={selectedScene.cameraMove}
                    onChange={(e) =>
                      updateScene(selectedScene.id, { cameraMove: e.target.value as CameraMoveId })
                    }
                    className="mt-0.5 block h-9 rounded-md border border-white/15 bg-[#0B0D10] px-2 text-xs text-[#F1F3F6]"
                  >
                    {CAMERA_MOVES.map((cm) => (
                      <option key={cm.id} value={cm.id}>
                        {cm.label}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={draft.scenes.length <= 1}
                  onClick={() => deleteScene(selectedScene.id)}
                  aria-label="Delete scene"
                  className="flex h-9 w-9 items-center justify-center rounded-md border border-white/10 text-[#9BA3B4] hover:border-red-500/40 hover:text-red-400 disabled:opacity-30"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Visual preview + Upload own photo/video */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="overflow-hidden rounded-lg border border-white/10 bg-[#090B0E]">
                <div className="relative aspect-video">
                  {selectedScene.mediaType === 'video' && selectedScene.customMediaUrl ? (
                    <video
                      src={selectedScene.customMediaUrl}
                      controls
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <img
                      src={
                        selectedScene.mediaType === 'image' && selectedScene.customMediaUrl
                          ? selectedScene.customMediaUrl
                          : getBackdropById(selectedScene.backdropId).url
                      }
                      alt={selectedScene.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
              </div>

              <div className="flex flex-col justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#F1F3F6]">Scene visual</p>
                  <p className="mt-1 text-xs text-[#9BA3B4]">
                    Pick a studio photograph below or upload your own picture or video clip (JPG, PNG, WebP, MP4, WebM, MOV up to 50 MB).
                  </p>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {STUDIO_BACKDROPS.map((bd) => {
                      const active =
                        selectedScene.mediaType === 'backdrop' &&
                        selectedScene.backdropId === bd.id;
                      return (
                        <button
                          key={bd.id}
                          type="button"
                          onClick={() =>
                            updateScene(selectedScene.id, {
                              mediaType: 'backdrop',
                              backdropId: bd.id,
                            })
                          }
                          className={`group relative aspect-video overflow-hidden rounded-md border ${
                            active ? 'border-[#E5A93C]' : 'border-white/10 opacity-75 hover:opacity-100'
                          }`}
                          title={bd.label}
                        >
                          <img
                            src={bd.url}
                            alt={bd.label}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-white/25 bg-[#0B0D10] px-4 py-2 text-xs font-medium text-[#E2E6EE] hover:border-[#E5A93C]">
                  <Upload className="h-3.5 w-3.5 text-[#E5A93C]" />
                  {busyAction === 'upload' ? 'Uploading media...' : 'Upload Your Photo or Video'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleUpload(f);
                    }}
                  />
                </label>
              </div>
            </div>

            {/* Narration Script + Voice Synthesis */}
            <div className="space-y-2 border-t border-white/10 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#F1F3F6]">
                  Voiceover narration ({draft.language})
                </label>
                <button
                  type="button"
                  disabled={busyAction === 'audio' || !selectedScene.narration.trim()}
                  onClick={handleAudio}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E5A93C]/40 bg-[#E5A93C]/10 px-3 py-1.5 text-xs font-semibold text-[#E5A93C] hover:bg-[#E5A93C]/20 disabled:opacity-40"
                >
                  {busyAction === 'audio' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Mic className="h-3.5 w-3.5" />
                  )}
                  {busyAction === 'audio'
                    ? 'Recording...'
                    : selectedScene.audioUrl
                      ? 'Re-record Voiceover'
                      : 'Generate Voiceover'}
                </button>
              </div>
              <textarea
                rows={4}
                value={selectedScene.narration}
                onChange={(e) => updateScene(selectedScene.id, { narration: e.target.value })}
                className={`w-full rounded-lg border border-white/15 bg-[#0B0D10] px-3.5 py-2.5 text-[#F1F3F6] focus:border-[#E5A93C] focus:outline-none ${langTextClass}`}
              />
              {selectedScene.audioUrl && (
                <div className="flex items-center gap-3 pt-1">
                  <audio
                    controls
                    src={selectedScene.audioUrl}
                    className="h-9 w-full max-w-md"
                  />
                  {selectedScene.audioDurationSec && (
                    <span className="font-mono text-xs text-[#9BA3B4] tabular-nums">
                      {selectedScene.audioDurationSec.toFixed(1)}s WAV
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Editable Subtitles */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#F1F3F6]">
                Burned-in subtitle text
              </label>
              <textarea
                rows={2}
                value={selectedScene.subtitle}
                onChange={(e) => updateScene(selectedScene.id, { subtitle: e.target.value })}
                className={`w-full rounded-lg border border-white/15 bg-[#0B0D10] px-3.5 py-2 text-[#E2E6EE] focus:border-[#E5A93C] focus:outline-none ${langTextClass}`}
              />
            </div>

            {/* Visual Prompt + Regenerate Scene with AI */}
            <div className="space-y-2 border-t border-white/10 pt-4">
              <label className="text-xs font-semibold text-[#F1F3F6]">
                Scene direction &amp; visual prompt
              </label>
              <textarea
                rows={2}
                value={selectedScene.visualPrompt}
                onChange={(e) => updateScene(selectedScene.id, { visualPrompt: e.target.value })}
                className="w-full rounded-lg border border-white/15 bg-[#0B0D10] px-3.5 py-2 text-xs text-[#CBD2DF] focus:border-[#E5A93C] focus:outline-none"
              />
              <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                <input
                  type="text"
                  value={regenNote}
                  onChange={(e) => setRegenNote(e.target.value)}
                  placeholder="Optional instruction to rewrite this scene (e.g. Make it funnier, add evening rain)..."
                  className="h-10 flex-1 rounded-lg border border-white/15 bg-[#0B0D10] px-3 text-xs text-[#F1F3F6] placeholder-[#6B7385] focus:border-[#E5A93C] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={busyAction === 'regen'}
                  onClick={handleRegen}
                  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#181C24] px-4 py-2 text-xs font-semibold text-[#F1F3F6] whitespace-nowrap hover:bg-white/10 disabled:opacity-50"
                >
                  {busyAction === 'regen' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Regenerate Scene
                </button>
              </div>
            </div>

            {/* Rendered video preview inside editor */}
            {hasVerifiedVideo && project.renderedVideoUrl && (
              <div className="space-y-2 border-t border-white/10 pt-4">
                <p className="text-xs font-semibold text-[#F1F3F6]">Latest exported MP4</p>
                <video
                  src={project.renderedVideoUrl}
                  controls
                  playsInline
                  className="max-h-[340px] w-full rounded-lg bg-black object-contain"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
