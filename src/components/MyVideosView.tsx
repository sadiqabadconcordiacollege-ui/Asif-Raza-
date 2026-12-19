import React from 'react';
import {
  Download,
  Film,
  Play,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  VIDEO_STYLES,
  formatBytes,
  formatDuration,
  getBackdropById,
  getStylePreset,
  type VideoProject,
} from '../shared/types.ts';

interface MyVideosViewProps {
  projects: VideoProject[];
  onSelectProject: (project: VideoProject, openEditor: boolean) => void;
  onDeleteProject: (projectId: string) => void;
  onCreateNew: () => void;
}

export function MyVideosView({
  projects,
  onSelectProject,
  onDeleteProject,
  onCreateNew,
}: MyVideosViewProps) {
  const [query, setQuery] = React.useState('');
  const [styleFilter, setStyleFilter] = React.useState<string>('all');

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (styleFilter !== 'all' && p.style !== styleFilter) return false;
      if (q && !p.title.toLowerCase().includes(q) && !p.prompt.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [projects, query, styleFilter]);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-[Plus_Jakarta_Sans] text-2xl font-bold tracking-tight text-[#F1F3F6]">
            My Videos
          </h1>
          <p className="mt-1 text-sm text-[#9BA3B4] tabular-nums">
            {projects.length} saved {projects.length === 1 ? 'project' : 'projects'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7385]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search videos..."
              className="h-10 rounded-lg border border-white/15 bg-[#12151B] pr-3 pl-9 text-sm text-[#F1F3F6] placeholder-[#6B7385] focus:border-[#E5A93C] focus:outline-none"
            />
          </div>
          <select
            value={styleFilter}
            onChange={(e) => setStyleFilter(e.target.value)}
            aria-label="Filter by style"
            className="h-10 rounded-lg border border-white/15 bg-[#12151B] px-3 text-sm text-[#F1F3F6] focus:border-[#E5A93C] focus:outline-none"
          >
            <option value="all">All Styles</option>
            {VIDEO_STYLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#12151B]/60 px-6 py-16 text-center">
          <Film className="h-10 w-10 text-[#6B7385]" />
          <p className="mt-3 text-base font-semibold text-[#F1F3F6]">
            {projects.length === 0 ? 'No saved videos yet' : 'No matching videos'}
          </p>
          <p className="mt-1 max-w-md text-sm text-[#9BA3B4]">
            {projects.length === 0
              ? 'Generate your first AI vlog or story from the Create tab and it will appear here with full editing and MP4 download.'
              : 'Try clearing your search or style filter.'}
          </p>
          {projects.length === 0 && (
            <button
              type="button"
              onClick={onCreateNew}
              className="mt-5 rounded-lg bg-[#E5A93C] px-5 py-2.5 text-sm font-semibold text-[#0B0D10] hover:bg-[#F0BA52]"
            >
              Create First Video
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => {
            const bd = getBackdropById(p.scenes[0]?.backdropId ?? getStylePreset(p.style).defaultBackdropId);
            const thumb =
              p.scenes[0]?.customMediaUrl && p.scenes[0]?.mediaType === 'image'
                ? p.scenes[0].customMediaUrl
                : bd.url;
            const hasMp4 = Boolean(p.renderedVideoUrl && p.status === 'rendered');
            const downloadHref = hasMp4 && p.renderedVideoUrl
              ? `${p.renderedVideoUrl}?download=1&name=${encodeURIComponent(
                  p.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'asif-studio-video',
                )}`
              : undefined;

            return (
              <article
                key={p.id}
                className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#12151B]"
              >
                <div className="relative aspect-video bg-black">
                  <img
                    src={thumb}
                    alt={p.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  <div className="absolute right-3 bottom-2.5 left-3 flex items-center justify-between text-xs text-white tabular-nums">
                    <span>{hasMp4 ? 'MP4 Ready' : p.status === 'error' ? 'Error' : 'Draft'}</span>
                    <span className="font-mono">
                      {formatDuration(p.renderedDurationSec ?? p.targetDurationSec)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <h2 className="line-clamp-1 font-[Plus_Jakarta_Sans] text-base font-semibold text-[#F1F3F6]">
                    {p.title}
                  </h2>
                  <p className="mt-1 text-xs text-[#9BA3B4] tabular-nums">
                    {getStylePreset(p.style).label} · {p.scenes.length} scenes · {p.resolution.toUpperCase()} · {p.aspectRatio}
                    {p.renderedFileSizeBytes ? ` · ${formatBytes(p.renderedFileSizeBytes)}` : ''}
                  </p>
                  <p className="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-[#CBD2DF]">
                    {p.logline || p.prompt}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                    {hasMp4 && (
                      <button
                        type="button"
                        onClick={() => onSelectProject(p, false)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[#E5A93C] px-3 text-xs font-semibold text-[#0B0D10] hover:bg-[#F0BA52]"
                      >
                        <Play className="h-3 w-3" />
                        Watch
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectProject(p, true)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-white/15 px-3 text-xs font-medium text-[#E2E6EE] hover:bg-white/10"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      Edit
                    </button>
                    {downloadHref && (
                      <a
                        href={downloadHref}
                        download
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-white/15 px-3 text-xs font-medium text-[#E2E6EE] hover:bg-white/10"
                      >
                        <Download className="h-3 w-3" />
                        MP4
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteProject(p.id)}
                      aria-label={`Delete ${p.title}`}
                      className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-md text-[#9BA3B4] hover:bg-red-950/50 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
