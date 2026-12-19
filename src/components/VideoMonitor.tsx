import React from 'react';
import {
  AlertCircle,
  Download,
  Film,
  Loader2,
  SlidersHorizontal,
} from 'lucide-react';
import {
  formatBytes,
  formatDuration,
  getBackdropById,
  getStylePreset,
  type AspectRatioId,
  type RenderJobStatus,
  type ResolutionId,
  type VideoProject,
  type VideoStyleId,
} from '../shared/types.ts';

interface VideoMonitorProps {
  project: VideoProject | null;
  renderJob: RenderJobStatus | null;
  previewStyleId: VideoStyleId;
  previewAspectRatio: AspectRatioId;
  previewResolution: ResolutionId;
  previewDurationSec: number;
  isGeneratingScript: boolean;
  onOpenEditor?: () => void;
}

export function VideoMonitor({
  project,
  renderJob,
  previewStyleId,
  previewAspectRatio,
  previewResolution,
  previewDurationSec,
  isGeneratingScript,
  onOpenEditor,
}: VideoMonitorProps) {
  const [elapsedSec, setElapsedSec] = React.useState(0);
  const [imgFailed, setImgFailed] = React.useState(false);

  const isRendering =
    renderJob &&
    (renderJob.state === 'queued' ||
      renderJob.state === 'audio' ||
      renderJob.state === 'scenes' ||
      renderJob.state === 'stitching');

  React.useEffect(() => {
    if (!isRendering || !renderJob) {
      setElapsedSec(0);
      return;
    }
    const tick = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - renderJob.startedAt) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [isRendering, renderJob]);

  const activeStyle = getStylePreset(project?.style ?? previewStyleId);
  const fallbackBackdrop = getBackdropById(
    project?.scenes?.[0]?.backdropId ?? activeStyle.defaultBackdropId,
  );
  const aspectClass =
    (project?.aspectRatio ?? previewAspectRatio) === '9:16'
      ? 'aspect-[9/16] max-h-[520px] mx-auto'
      : (project?.aspectRatio ?? previewAspectRatio) === '1:1'
        ? 'aspect-square max-h-[460px] mx-auto'
        : 'aspect-video w-full';

  const hasVerifiedVideo = Boolean(project?.renderedVideoUrl && project.status === 'rendered');
  const downloadHref = hasVerifiedVideo && project?.renderedVideoUrl
    ? `${project.renderedVideoUrl}?download=1&name=${encodeURIComponent(
        project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'asif-studio-video',
      )}`
    : undefined;

  return (
    <div className="flex flex-col gap-4">
      {/* Monitor frame */}
      <div className="relative overflow-hidden rounded-xl border border-white/10 bg-[#12151B]">
        <div className={`relative bg-[#090B0E] ${aspectClass}`}>
          {isGeneratingScript ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
              <Loader2 className="h-9 w-9 animate-spin text-[#E5A93C]" />
              <div>
                <p className="font-[Plus_Jakarta_Sans] text-base font-semibold text-[#F1F3F6]">
                  Writing script &amp; storyboard
                </p>
                <p className="mt-1 max-w-sm text-sm text-[#9BA3B4]">
                  Structuring connected scenes, character continuity, camera moves, and subtitles with Gemini.
                </p>
              </div>
            </div>
          ) : isRendering && renderJob ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-8 text-center">
              <Loader2 className="h-9 w-9 animate-spin text-[#E5A93C]" />
              <div className="w-full max-w-md space-y-2.5">
                <p className="font-[Plus_Jakarta_Sans] text-base font-semibold text-[#F1F3F6]">
                  {renderJob.message}
                </p>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-[#E5A93C] transition-[width] duration-300"
                    style={{ width: `${Math.max(4, Math.min(100, renderJob.progressPct))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between font-mono text-xs text-[#9BA3B4] tabular-nums">
                  <span>{renderJob.progressPct}%</span>
                  <span>
                    {renderJob.totalScenes > 0
                      ? `Scene ${Math.max(1, renderJob.currentSceneIndex)} / ${renderJob.totalScenes}`
                      : 'Preparing'}
                  </span>
                  <span>{formatDuration(elapsedSec)} elapsed</span>
                </div>
              </div>
            </div>
          ) : hasVerifiedVideo && project?.renderedVideoUrl ? (
            <video
              key={project.renderedVideoUrl}
              src={project.renderedVideoUrl}
              controls
              playsInline
              preload="metadata"
              className="h-full w-full bg-black object-contain"
            />
          ) : (
            <>
              {!imgFailed ? (
                <img
                  src={fallbackBackdrop.url}
                  alt={fallbackBackdrop.label}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-full w-full object-cover opacity-80"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#161B24] via-[#101318] to-[#1E1A12]">
                  <Film className="h-12 w-12 text-[#E5A93C]/50" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D10]/95 via-[#0B0D10]/35 to-transparent" />
              <div className="absolute right-0 bottom-0 left-0 p-5 sm:p-6">
                <p className="text-xs font-medium text-[#E5A93C]">
                  {project ? `${project.scenes.length} scenes drafted` : activeStyle.label}
                </p>
                <h3 className="mt-1 font-[Plus_Jakarta_Sans] text-lg font-semibold text-white sm:text-xl">
                  {project ? project.title : 'Ready to produce your video'}
                </h3>
                <p className="mt-1.5 text-sm text-[#CBD2DF]">
                  {project
                    ? 'Draft ready. Review scenes or render the full MP4 video with narration, music, and subtitles.'
                    : `${formatDuration(previewDurationSec)} target · ${previewResolution.toUpperCase()} · ${previewAspectRatio}`}
                </p>
              </div>
            </>
          )}
        </div>

        {/* Clean metadata footer bar under monitor */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 py-3 text-xs text-[#9BA3B4] tabular-nums">
          <div className="flex flex-wrap items-center gap-2">
            <span>{project ? project.resolution.toUpperCase() : previewResolution.toUpperCase()}</span>
            <span aria-hidden="true">·</span>
            <span>{project ? project.aspectRatio : previewAspectRatio}</span>
            <span aria-hidden="true">·</span>
            <span>
              {formatDuration(
                project?.renderedDurationSec ?? project?.targetDurationSec ?? previewDurationSec,
              )}
            </span>
            {project?.renderedFileSizeBytes ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(project.renderedFileSizeBytes)} MP4</span>
              </>
            ) : null}
          </div>
          <span className="text-[#CBD2DF]">
            {hasVerifiedVideo
              ? 'MP4 ready'
              : isRendering
                ? 'Rendering'
                : project
                  ? 'Draft'
                  : 'Preview backdrop'}
          </span>
        </div>
      </div>

      {/* Render error banner */}
      {renderJob?.state === 'failed' && renderJob.error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <div className="min-w-0">
            <p className="font-medium text-red-100">Render failed</p>
            <p className="mt-0.5 text-xs text-red-200/90 break-words">{renderJob.error}</p>
          </div>
        </div>
      )}

      {/* Action buttons: REAL Download MP4 + Open Editor */}
      <div className="flex flex-wrap items-center gap-3">
        {hasVerifiedVideo && downloadHref ? (
          <a
            href={downloadHref}
            download
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#E5A93C] px-5 py-2.5 text-sm font-semibold text-[#0B0D10] whitespace-nowrap transition-colors hover:bg-[#F0BA52]"
          >
            <Download className="h-4 w-4" />
            Download Video (MP4)
          </a>
        ) : (
          <button
            type="button"
            disabled
            className="inline-flex min-h-[44px] flex-1 cursor-not-allowed items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#12151B] px-5 py-2.5 text-sm font-medium text-[#707A8E] whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Download MP4 (render first)
          </button>
        )}

        {project && onOpenEditor && (
          <button
            type="button"
            onClick={onOpenEditor}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#181C24] px-4 py-2.5 text-sm font-medium text-[#F1F3F6] whitespace-nowrap transition-colors hover:bg-white/10"
          >
            <SlidersHorizontal className="h-4 w-4" />
            Edit Scenes
          </button>
        )}
      </div>
    </div>
  );
}
