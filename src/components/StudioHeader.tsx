import React from 'react';
import { Film, Menu, X } from 'lucide-react';

export type StudioTab = 'create' | 'editor' | 'videos' | 'engine';

interface StudioHeaderProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  hasActiveProject: boolean;
  isRendering: boolean;
  onPrimaryAction: () => void;
}

const NAV_ITEMS: { id: StudioTab; label: string }[] = [
  { id: 'create', label: 'Create' },
  { id: 'editor', label: 'Editor' },
  { id: 'videos', label: 'My Videos' },
  { id: 'engine', label: 'Engine' },
];

export function StudioHeader({
  activeTab,
  onSelectTab,
  hasActiveProject,
  isRendering,
  onPrimaryAction,
}: StudioHeaderProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const primaryLabel =
    activeTab === 'editor' && hasActiveProject
      ? isRendering
        ? 'Rendering...'
        : 'Export MP4'
      : 'New Video';

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B0D10]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('create')}
          className="flex shrink-0 items-center gap-2.5 text-left whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5A93C]"
        >
          <Film className="h-5 w-5 text-[#E5A93C]" aria-hidden="true" />
          <span className="font-[Plus_Jakarta_Sans] text-base font-bold tracking-tight text-[#F1F3F6] sm:text-lg">
            ASIF AI VIDEO STUDIO
          </span>
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary studio navigation"
          className="hidden items-center gap-7 md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5A93C] ${
                  isActive
                    ? 'text-[#F1F3F6]'
                    : 'text-[#9BA3B4] hover:text-[#F1F3F6]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    className="absolute right-0 -bottom-[1px] left-0 h-[2px] bg-[#E5A93C]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action button (+ mobile menu button) */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={activeTab === 'editor' && isRendering}
            onClick={onPrimaryAction}
            className="hidden rounded-lg bg-[#E5A93C] px-4 py-2 text-xs font-semibold text-[#0B0D10] whitespace-nowrap shrink-0 transition-colors hover:bg-[#F0BA52] disabled:cursor-not-allowed disabled:opacity-60 sm:inline-flex focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93C]"
          >
            {primaryLabel}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 text-[#E2E6EE] md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#12151B] px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    setMobileOpen(false);
                  }}
                  className={`flex min-h-[44px] items-center rounded-lg px-3 text-left text-sm font-medium ${
                    isActive
                      ? 'bg-white/10 text-[#E5A93C]'
                      : 'text-[#CBD2DF] hover:bg-white/5'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              disabled={activeTab === 'editor' && isRendering}
              onClick={() => {
                onPrimaryAction();
                setMobileOpen(false);
              }}
              className="mt-2 flex min-h-[44px] items-center justify-center rounded-lg bg-[#E5A93C] px-4 text-sm font-semibold text-[#0B0D10]"
            >
              {primaryLabel}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
