import React from 'react';
import {
  ArrowRight,
  Clock,
  Film,
  FileText,
  Play,
  Wand2,
} from 'lucide-react';
import {
  ASPECT_RATIOS,
  DURATION_PRESETS_MIN,
  MUSIC_MOODS,
  RESOLUTIONS,
  TRANSITIONS,
  VIDEO_STYLES,
  VOICE_LANGUAGES,
  computeScenePlan,
  formatBytes,
  formatDuration,
  getBackdropById,
  getStylePreset,
  type AspectRatioId,
  type MusicMoodId,
  type RenderJobStatus,
  type ResolutionId,
  type TransitionId,
  type VideoProject,
  type VideoStyleId,
  type VoiceGenderId,
  type VoiceLanguageId,
} from '../shared/types.ts';
import { VideoMonitor } from './VideoMonitor.tsx';

interface CreateStudioViewProps {
  activeProject: VideoProject | null;
  recentProjects: VideoProject[];
  renderJob: RenderJobStatus | null;
  isGeneratingScript: boolean;
  errorMessage: string | null;
  onGenerate: (params: {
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
  }) => void;
  onSelectProject: (project: VideoProject, openEditor?: boolean) => void;
  onOpenAllVideos: () => void;
  onOpenEngine: () => void;
}

const STARTER_PROMPTS: { label: string; style: VideoStyleId; lang: VoiceLanguageId; text: string }[] = [
  {
    label: 'Punjab Village Morning',
    style: 'village-life',
    lang: 'urdu',
    text: 'A peaceful morning vlog in a Punjab village in Pakistan: waking up to golden sunrise over mustard fields, fresh tandoori paratha and lassi in a brick courtyard, greeting elders on charpai, and walking down the rural lane.',
  },
  {
    label: 'Lahore Old City Night',
    style: 'city-life',
    lang: 'urdu',
    text: 'An atmospheric evening walk through Lahore Walled City: glowing heritage archways, carved wooden jharoka balconies after light rain, evening tea at a historic stall, and warm reflections of city lights.',
  },
  {
    label: 'Hunza Valley Travel',
    style: 'travel-vlog',
    lang: 'english',
    text: 'A cinematic travel vlog exploring Hunza Valley in northern Pakistan at sunrise: snow-capped Karakoram peaks, spring apricot blossoms, winding mountain roads above the turquoise river, and warm local hospitality.',
  },
  {
    label: 'Desi Karahi Food Vlog',
    style: 'food-vlog',
    lang: 'urdu',
    text: 'A mouthwatering Pakistani street food vlog featuring sizzling iron-wok chicken karahi with fresh ginger, blistered garlic naan, and steaming clay cups of doodh patti chai under warm evening lanterns.',
  },
  {
    label: 'Evening Bazaar Walk',
    style: 'market-vlog',
    lang: 'hindi',
    text: 'A lively evening market vlog walking past glowing lanterns, spice stalls overflowing with saffron and chili, shining brassware shops, and a bustling roadside chai stall.',
  },
  {
    label: 'Documentary Storytelling',
    style: 'documentary',
    lang: 'english',
    text: 'A short documentary about the timeless art of visual storytelling — how light, sound, script, and human emotion turn everyday neighborhoods into unforgettable films.',
  },
];

export function CreateStudioView({
  activeProject,
  recentProjects,
  renderJob,
  isGeneratingScript,
  errorMessage,
  onGenerate,
  onSelectProject,
  onOpenAllVideos,
  onOpenEngine,
}: CreateStudioViewProps) {
  const [prompt, setPrompt] = React.useState('');
  const [style, setStyle] = React.useState<VideoStyleId>('pakistani-daily');
  const [durationMode, setDurationMode] = React.useState<'preset' | 'custom'>('preset');
  const [presetMinutes, setPresetMinutes] = React.useState<number>(1);
  const [customMinutes, setCustomMinutes] = React.useState<string>('3');
  const [resolution, setResolution] = React.useState<ResolutionId>('720p');
  const [aspectRatio, setAspectRatio] = React.useState<AspectRatioId>('16:9');
  const [language, setLanguage] = React.useState<VoiceLanguageId>('urdu');
  const [voiceGender, setVoiceGender] = React.useState<VoiceGenderId>('male');
  const [transition, setTransition] = React.useState<TransitionId>('crossfade');
  const [musicMood, setMusicMood] = React.useState<MusicMoodId>('acoustic-warm');
  const [includeSubtitles, setIncludeSubtitles] = React.useState(true);

  const targetDurationSec = React.useMemo(() => {
    if (durationMode === 'custom') {
      const parsed = parseFloat(customMinutes);
      if (Number.isFinite(parsed) && parsed > 0) {
        return Math.max(20, Math.min(1800, Math.round(parsed * 60)));
      }
      return 60;
    }
    return presetMinutes * 60;
  }, [durationMode, presetMinutes, customMinutes]);

  const plan = React.useMemo(() => computeScenePlan(targetDurationSec), [targetDurationSec]);

  const isBusy =
    isGeneratingScript ||
    Boolean(
      renderJob &&
        (renderJob.state === 'queued' ||
          renderJob.state === 'audio' ||
          renderJob.state === 'scenes' ||
          renderJob.state === 'stitching'),
    );

  const handleStyleSelect = (nextStyle: VideoStyleId) => {
    setStyle(nextStyle);
    const preset = getStylePreset(nextStyle);
    setMusicMood(preset.defaultMusic);
  };

  const handleSubmit = (autoRender: boolean) => {
    if (!prompt.trim() || isBusy) return;
    onGenerate({
      prompt: prompt.trim(),
      style,
      targetDurationSec,
      resolution,
      aspectRatio,
      language,
      voiceGender,
      transition,
      musicMood,
      includeSubtitles,
      autoRender,
    });
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      {/* Clean studio intro line */}
      <div className="mb-8 flex flex-col justify-between gap-3 border-b border-white/10 pb-6 md:flex-row md:items-end">
        <div>
          <h1 className="font-[Plus_Jakarta_Sans] text-2xl font-bold tracking-tight text-[#F1F3F6] sm:text-3xl">
            Create a complete AI video
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#9BA3B4] sm:text-[15px]">
            Describe any vlog, story, or documentary. ASIF AI VIDEO STUDIO writes the script, splits connected scenes, records natural Urdu, English, or Hindi voiceovers, adds subtitles and music, and renders a real MP4 file.
          </p>
        </div>
        <div className="shrink-0 text-xs text-[#9BA3B4]">
          <span>Created by </span>
          <span className="font-medium text-[#E2E6EE]">RAEES ASIF RAZA inDhEr</span>
          <span aria-hidden="true"> · </span>
          <button
            type="button"
            onClick={onOpenEngine}
            className="text-[#E5A93C] hover:underline"
          >
            Engine status
          </button>
        </div>
      </div>

      {/* Main 2-column studio split */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Left: Prompt & Production Controls */}
        <div className="flex flex-col gap-6 lg:col-span-7">
          {/* 1. Large Prompt Writing Box */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="studio-prompt"
                className="text-sm font-semibold text-[#F1F3F6]"
              >
                Video prompt
              </label>
              <span className="font-mono text-xs text-[#9BA3B4] tabular-nums">
                {prompt.length} chars
              </span>
            </div>
            <textarea
              id="studio-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={5}
              placeholder="Write your video idea or story in detail... e.g., A warm Pakistani village morning vlog starting with chai at sunrise, walking through yellow mustard fields, and meeting local farmers."
              className="w-full resize-y rounded-xl border border-white/15 bg-[#12151B] px-4 py-3.5 text-[15px] leading-relaxed text-[#F1F3F6] placeholder-[#6B7385] transition-colors focus:border-[#E5A93C] focus:outline-none"
            />

            {/* Starter prompts */}
            <div className="flex flex-wrap gap-2">
              {STARTER_PROMPTS.map((sp) => (
                <button
                  key={sp.label}
                  type="button"
                  onClick={() => {
                    setPrompt(sp.text);
                    setStyle(sp.style);
                    setLanguage(sp.lang);
                    setMusicMood(getStylePreset(sp.style).defaultMusic);
                  }}
                  className="rounded-lg border border-white/10 bg-[#12151B] px-3 py-1.5 text-xs font-medium text-[#CBD2DF] transition-colors hover:border-[#E5A93C]/50 hover:text-[#F1F3F6]"
                >
                  {sp.label}
                </button>
              ))}
            </div>
          </section>

          {/* 2. Video Duration Selector */}
          <section className="space-y-3 border-t border-white/10 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-semibold text-[#F1F3F6]">
                <Clock className="h-4 w-4 text-[#E5A93C]" aria-hidden="true" />
                Video duration
              </span>
              <span className="font-mono text-xs text-[#9BA3B4] tabular-nums">
                {plan.sceneCount} scenes · ~{plan.avgSceneSec}s each · {formatDuration(targetDurationSec)} total
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {DURATION_PRESETS_MIN.map((min) => {
                const selected = durationMode === 'preset' && presetMinutes === min;
                return (
                  <button
                    key={min}
                    type="button"
                    onClick={() => {
                      setDurationMode('preset');
                      setPresetMinutes(min);
                    }}
                    className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold tabular-nums transition-colors ${
                      selected
                        ? 'bg-[#E5A93C] text-[#0B0D10]'
                        : 'border border-white/10 bg-[#12151B] text-[#CBD2DF] hover:border-white/25'
                    }`}
                  >
                    {min} min
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setDurationMode('custom')}
                className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  durationMode === 'custom'
                    ? 'bg-[#E5A93C] text-[#0B0D10]'
                    : 'border border-white/10 bg-[#12151B] text-[#CBD2DF] hover:border-white/25'
                }`}
              >
                Custom
              </button>
              {durationMode === 'custom' && (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0.5}
                    max={30}
                    step={0.5}
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(e.target.value)}
                    aria-label="Custom duration in minutes"
                    className="h-10 w-20 rounded-lg border border-white/20 bg-[#12151B] px-2.5 font-mono text-sm text-[#F1F3F6] tabular-nums focus:border-[#E5A93C] focus:outline-none"
                  />
                  <span className="text-xs text-[#9BA3B4]">minutes (0.5–30)</span>
                </div>
              )}
            </div>
            {targetDurationSec >= 600 && (
              <p className="text-xs text-[#9BA3B4]">
                Long videos ({Math.round(targetDurationSec / 60)} min) are assembled from {plan.sceneCount} connected scenes. 720p HD renders fastest; 1080p and 4K take longer on server CPU.
              </p>
            )}
          </section>

          {/* 3. Video Style Selector (All 10 requested vlog/video styles) */}
          <section className="space-y-3 border-t border-white/10 pt-5">
            <span className="text-sm font-semibold text-[#F1F3F6]">Video style</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
              {VIDEO_STYLES.map((st) => {
                const active = style === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => handleStyleSelect(st.id)}
                    className={`min-h-[44px] rounded-lg border px-3 py-2 text-left text-xs font-medium leading-tight transition-colors ${
                      active
                        ? 'border-[#E5A93C] bg-[#E5A93C]/12 text-[#F1F3F6]'
                        : 'border-white/10 bg-[#12151B] text-[#CBD2DF] hover:border-white/25'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Voice, Quality, Ratio & Audio Controls */}
          <section className="grid grid-cols-1 gap-5 border-t border-white/10 pt-5 sm:grid-cols-2">
            {/* Voice Language */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#CBD2DF]">Voice language</label>
              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#12151B] p-1 border border-white/10">
                {VOICE_LANGUAGES.map((vl) => (
                  <button
                    key={vl.id}
                    type="button"
                    onClick={() => setLanguage(vl.id)}
                    className={`min-h-[38px] rounded-md px-2 text-xs font-semibold transition-colors ${
                      language === vl.id
                        ? 'bg-[#E5A93C] text-[#0B0D10]'
                        : 'text-[#9BA3B4] hover:text-[#F1F3F6]'
                    }`}
                  >
                    {vl.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Narration Gender */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#CBD2DF]">Narration voice</label>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#12151B] p-1 border border-white/10">
                {(['male', 'female'] as VoiceGenderId[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setVoiceGender(g)}
                    className={`min-h-[38px] rounded-md px-3 text-xs font-semibold capitalize transition-colors ${
                      voiceGender === g
                        ? 'bg-[#E5A93C] text-[#0B0D10]'
                        : 'text-[#9BA3B4] hover:text-[#F1F3F6]'
                    }`}
                  >
                    {g} Voice
                  </button>
                ))}
              </div>
            </div>

            {/* Resolution */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#CBD2DF]">Quality</label>
              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#12151B] p-1 border border-white/10">
                {RESOLUTIONS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setResolution(r.id)}
                    className={`min-h-[38px] rounded-md px-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                      resolution === r.id
                        ? 'bg-white/15 text-[#F1F3F6]'
                        : 'text-[#9BA3B4] hover:text-[#F1F3F6]'
                    }`}
                  >
                    {r.id === '1080p' ? '1080p' : r.id === '4k' ? '4K' : '720p'}
                  </button>
                ))}
              </div>
            </div>

            {/* Aspect Ratio */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#CBD2DF]">Aspect ratio</label>
              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#12151B] p-1 border border-white/10">
                {ASPECT_RATIOS.map((ar) => (
                  <button
                    key={ar.id}
                    type="button"
                    onClick={() => setAspectRatio(ar.id)}
                    className={`min-h-[38px] rounded-md px-2 text-xs font-semibold tabular-nums transition-colors ${
                      aspectRatio === ar.id
                        ? 'bg-white/15 text-[#F1F3F6]'
                        : 'text-[#9BA3B4] hover:text-[#F1F3F6]'
                    }`}
                  >
                    {ar.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Music Mood */}
            <div className="space-y-2">
              <label htmlFor="music-mood" className="block text-xs font-semibold text-[#CBD2DF]">
                Background music
              </label>
              <select
                id="music-mood"
                value={musicMood}
                onChange={(e) => setMusicMood(e.target.value as MusicMoodId)}
                className="h-10 w-full rounded-lg border border-white/15 bg-[#12151B] px-3 text-sm text-[#F1F3F6] focus:border-[#E5A93C] focus:outline-none"
              >
                {MUSIC_MOODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Transition */}
            <div className="space-y-2">
              <label htmlFor="transition-select" className="block text-xs font-semibold text-[#CBD2DF]">
                Scene transitions
              </label>
              <select
                id="transition-select"
                value={transition}
                onChange={(e) => setTransition(e.target.value as TransitionId)}
                className="h-10 w-full rounded-lg border border-white/15 bg-[#12151B] px-3 text-sm text-[#F1F3F6] focus:border-[#E5A93C] focus:outline-none"
              >
                {TRANSITIONS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Subtitles toggle */}
          <label className="flex cursor-pointer items-center gap-3 text-sm text-[#CBD2DF]">
            <input
              type="checkbox"
              checked={includeSubtitles}
              onChange={(e) => setIncludeSubtitles(e.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-[#12151B] accent-[#E5A93C]"
            />
            <span>Burn in synchronized {language === 'urdu' ? 'Urdu Nastaliq' : language === 'hindi' ? 'Hindi Devanagari' : 'English'} subtitles into MP4</span>
          </label>

          {/* Error Display */}
          {errorMessage && (
            <div className="rounded-lg border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">
              {errorMessage}
            </div>
          )}

          {/* 5. Generate Video Buttons */}
          <div className="flex flex-col gap-3 pt-1 sm:flex-row">
            <button
              type="button"
              disabled={!prompt.trim() || isBusy}
              onClick={() => handleSubmit(true)}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#E5A93C] px-6 py-3 text-sm font-bold text-[#0B0D10] transition-colors hover:bg-[#F0BA52] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93C]"
            >
              <Wand2 className="h-4 w-4" />
              {isGeneratingScript ? 'Creating Script...' : isBusy ? 'Rendering Video...' : 'Generate Video'}
            </button>
            <button
              type="button"
              disabled={!prompt.trim() || isBusy}
              onClick={() => handleSubmit(false)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#12151B] px-5 py-3 text-sm font-medium text-[#E2E6EE] whitespace-nowrap transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileText className="h-4 w-4" />
              Draft Script &amp; Edit First
            </button>
          </div>
        </div>

        {/* Right: Video Preview Monitor & Download */}
        <div className="lg:sticky lg:top-24 lg:col-span-5">
          <VideoMonitor
            project={activeProject}
            renderJob={renderJob}
            previewStyleId={style}
            previewAspectRatio={aspectRatio}
            previewResolution={resolution}
            previewDurationSec={targetDurationSec}
            isGeneratingScript={isGeneratingScript}
            onOpenEditor={activeProject ? () => onSelectProject(activeProject, true) : undefined}
          />

          <p className="mt-4 text-xs leading-relaxed text-[#7E8799]">
            Paid generative video clips (Veo / Omni Flash) and per-scene AI images are not connected on this free key. Videos render via real server-side FFmpeg using studio photographs or your own uploaded pictures and videos, paired with live Gemini scripts, TTS narration, music beds, and burned-in subtitles.{' '}
            <button type="button" onClick={onOpenEngine} className="text-[#E5A93C] hover:underline">
              View engine details
            </button>
          </p>
        </div>
      </div>

      {/* 8. My Videos History Strip */}
      <section className="mt-14 border-t border-white/10 pt-8">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="font-[Plus_Jakarta_Sans] text-lg font-semibold text-[#F1F3F6]">
            My Videos
          </h2>
          {recentProjects.length > 0 && (
            <button
              type="button"
              onClick={onOpenAllVideos}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#E5A93C] hover:underline"
            >
              View all ({recentProjects.length})
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {recentProjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#12151B]/60 px-6 py-10 text-center">
            <Film className="h-8 w-8 text-[#6B7385]" />
            <p className="mt-3 text-sm font-medium text-[#E2E6EE]">No videos yet</p>
            <p className="mt-1 max-w-md text-xs text-[#9BA3B4]">
              Write a prompt above and click Generate Video to create your first multi-scene video with narration and subtitles.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentProjects.slice(0, 4).map((p) => {
              const bd = getBackdropById(p.scenes[0]?.backdropId ?? getStylePreset(p.style).defaultBackdropId);
              const thumb = p.scenes[0]?.customMediaUrl && p.scenes[0]?.mediaType === 'image'
                ? p.scenes[0].customMediaUrl
                : bd.url;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectProject(p, p.status !== 'rendered')}
                  className="group overflow-hidden rounded-xl border border-white/10 bg-[#12151B] text-left transition-colors hover:border-[#E5A93C]/60"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-[#090B0E]">
                    <img
                      src={thumb}
                      alt={p.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                    <div className="absolute right-2.5 bottom-2.5 left-2.5 flex items-center justify-between text-xs text-white tabular-nums">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Play className="h-3 w-3 text-[#E5A93C]" />
                        {p.status === 'rendered' ? 'MP4 Ready' : 'Draft'}
                      </span>
                      <span className="font-mono">
                        {formatDuration(p.renderedDurationSec ?? p.targetDurationSec)}
                      </span>
                    </div>
                  </div>
                  <div className="p-3.5">
                    <h3 className="truncate font-[Plus_Jakarta_Sans] text-sm font-semibold text-[#F1F3F6]">
                      {p.title}
                    </h3>
                    <p className="mt-1 text-xs text-[#9BA3B4] tabular-nums">
                      {getStylePreset(p.style).label} · {p.resolution.toUpperCase()}
                      {p.renderedFileSizeBytes ? ` · ${formatBytes(p.renderedFileSizeBytes)}` : ''}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
