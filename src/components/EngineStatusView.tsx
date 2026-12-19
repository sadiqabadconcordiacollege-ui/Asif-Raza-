import React from 'react';
import { AlertTriangle, CheckCircle2, Lock } from 'lucide-react';
import type { EngineCapability } from '../shared/types.ts';

interface EngineStatusViewProps {
  capabilities: EngineCapability[];
  loading: boolean;
  onRefresh: () => void;
}

export function EngineStatusView({
  capabilities,
  loading,
  onRefresh,
}: EngineStatusViewProps) {
  return (
    <div className="mx-auto max-w-[1160px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-[Plus_Jakarta_Sans] text-2xl font-bold tracking-tight text-[#F1F3F6]">
            Engine &amp; Service Connections
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#9BA3B4]">
            Live overview of every AI model and rendering engine powering ASIF AI VIDEO STUDIO. Nothing is mocked — services requiring a paid API key are listed honestly below.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#12151B] px-4 text-xs font-medium text-[#E2E6EE] hover:bg-white/10 disabled:opacity-50"
        >
          {loading ? 'Checking...' : 'Refresh Status'}
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#12151B]">
        <div className="divide-y divide-white/10">
          {capabilities.map((cap) => {
            const isConnected = cap.status === 'connected';
            const isPaid = cap.status === 'paid-required';
            return (
              <div
                key={cap.id}
                className="flex flex-col justify-between gap-4 px-5 py-5 md:flex-row md:items-start"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#9BA3B4]">
                    <span>{cap.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#CBD2DF]">{cap.modelOrEngine}</span>
                  </div>
                  <h2 className="mt-1 font-[Plus_Jakarta_Sans] text-base font-semibold text-[#F1F3F6]">
                    {cap.name}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#CBD2DF]">
                    {cap.details}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2 md:pt-1">
                  {isConnected ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#22C55E]">
                      <CheckCircle2 className="h-4 w-4" />
                      Connected
                    </span>
                  ) : isPaid ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E5A93C]">
                      <Lock className="h-4 w-4" />
                      Paid API key required
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-400">
                      <AlertTriangle className="h-4 w-4" />
                      Not connected
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <section className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-[#12151B] p-5">
          <h3 className="font-[Plus_Jakarta_Sans] text-sm font-semibold text-[#F1F3F6]">
            How long videos (10–30 minutes) are built
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-[#9BA3B4]">
            The studio breaks your prompt into connected scenes matched to your chosen duration, keeps recurring character traits in the Character Bible, synthesizes WAV voiceovers per scene, renders matching H.264/AAC segments with burned-in subtitles and smooth camera motion, mixes a stereo ambient music bed, and stitches everything into one downloadable MP4 file.
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#12151B] p-5">
          <h3 className="font-[Plus_Jakarta_Sans] text-sm font-semibold text-[#F1F3F6]">
            About paid generative video &amp; images
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-[#9BA3B4]">
            Because a paid API key was not enabled for this workspace, direct AI video clips (<span className="font-mono text-xs text-[#CBD2DF]">gemini-omni-1.2-flash</span>), runtime per-scene image generation, and Lyria music are marked as unavailable. You can still upload your own real pictures and video clips to every scene and export verified MP4 videos immediately.
          </p>
        </div>
      </section>
    </div>
  );
}
