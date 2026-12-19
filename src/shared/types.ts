export type VideoStyleId =
  | 'pakistani-daily'
  | 'village-life'
  | 'city-life'
  | 'travel-vlog'
  | 'market-vlog'
  | 'food-vlog'
  | 'educational'
  | 'cinematic-story'
  | 'funny-video'
  | 'documentary';

export type ResolutionId = '720p' | '1080p' | '4k';
export type AspectRatioId = '16:9' | '9:16' | '1:1';
export type VoiceLanguageId = 'urdu' | 'english' | 'hindi';
export type VoiceGenderId = 'male' | 'female';
export type TransitionId = 'crossfade' | 'fade-black' | 'cut';
export type CameraMoveId = 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'drift';
export type MusicMoodId =
  | 'folk-ambient'
  | 'cinematic'
  | 'acoustic-warm'
  | 'upbeat-vlog'
  | 'documentary'
  | 'none';

export interface StudioBackdrop {
  id: string;
  label: string;
  category: string;
  fileName: string;
  url: string;
}

export const STUDIO_BACKDROPS: StudioBackdrop[] = [
  {
    id: 'village',
    label: 'Punjab Village Sunrise',
    category: 'Village Life',
    fileName: 'vlog_pakistan_village_1797700280052.jpg',
    url: '/src/assets/images/vlog_pakistan_village_1797700280052.jpg',
  },
  {
    id: 'market',
    label: 'Evening Bazaar & Chai',
    category: 'Market Vlog',
    fileName: 'vlog_karachi_market_1797700277998.jpg',
    url: '/src/assets/images/vlog_karachi_market_1797700277998.jpg',
  },
  {
    id: 'hunza',
    label: 'Hunza Valley Peaks',
    category: 'Travel Vlog',
    fileName: 'vlog_hunza_travel_1797700280581.jpg',
    url: '/src/assets/images/vlog_hunza_travel_1797700280581.jpg',
  },
  {
    id: 'lahore',
    label: 'Lahore Old City Dusk',
    category: 'City Life',
    fileName: 'vlog_lahore_city_1797700280033.jpg',
    url: '/src/assets/images/vlog_lahore_city_1797700280033.jpg',
  },
  {
    id: 'food',
    label: 'Desi Karahi & Chai',
    category: 'Food Vlog',
    fileName: 'vlog_desi_food_1797700279429.jpg',
    url: '/src/assets/images/vlog_desi_food_1797700279429.jpg',
  },
  {
    id: 'studio',
    label: 'Director Storytelling Desk',
    category: 'Documentary',
    fileName: 'vlog_studio_story_1797700281224.jpg',
    url: '/src/assets/images/vlog_studio_story_1797700281224.jpg',
  },
];

export interface VideoStylePreset {
  id: VideoStyleId;
  label: string;
  defaultBackdropId: string;
  defaultMusic: MusicMoodId;
  description: string;
}

export const VIDEO_STYLES: VideoStylePreset[] = [
  {
    id: 'pakistani-daily',
    label: 'Pakistani Daily Life',
    defaultBackdropId: 'lahore',
    defaultMusic: 'acoustic-warm',
    description: 'Authentic everyday moments, chai, family routines, and neighborhood life.',
  },
  {
    id: 'village-life',
    label: 'Village Life',
    defaultBackdropId: 'village',
    defaultMusic: 'folk-ambient',
    description: 'Sunrise mustard fields, mud-brick courtyards, morning chores, and calm rural storytelling.',
  },
  {
    id: 'city-life',
    label: 'City Life',
    defaultBackdropId: 'lahore',
    defaultMusic: 'upbeat-vlog',
    description: 'Fast-paced avenues, historic architecture, street reflections, and urban energy.',
  },
  {
    id: 'travel-vlog',
    label: 'Travel Vlog',
    defaultBackdropId: 'hunza',
    defaultMusic: 'cinematic',
    description: 'Mountain passes, hidden valleys, local hospitality, and scenic journeys.',
  },
  {
    id: 'market-vlog',
    label: 'Market Vlog',
    defaultBackdropId: 'market',
    defaultMusic: 'upbeat-vlog',
    description: 'Lantern-lit bazaars, spice stalls, craftsmanship, bargaining, and evening crowds.',
  },
  {
    id: 'food-vlog',
    label: 'Food Vlog',
    defaultBackdropId: 'food',
    defaultMusic: 'acoustic-warm',
    description: 'Sizzling karahi, tandoori naan, street snacks, and close-up culinary tales.',
  },
  {
    id: 'educational',
    label: 'Educational Video',
    defaultBackdropId: 'studio',
    defaultMusic: 'documentary',
    description: 'Clear structured explanations, historical insights, science, and practical guides.',
  },
  {
    id: 'cinematic-story',
    label: 'Cinematic Storytelling',
    defaultBackdropId: 'studio',
    defaultMusic: 'cinematic',
    description: 'Emotional arcs, atmospheric pacing, consistent characters, and rich narration.',
  },
  {
    id: 'funny-video',
    label: 'Funny Video',
    defaultBackdropId: 'market',
    defaultMusic: 'upbeat-vlog',
    description: 'Lighthearted relatable comedy, witty dialogue, and everyday playful mishaps.',
  },
  {
    id: 'documentary',
    label: 'Documentary',
    defaultBackdropId: 'hunza',
    defaultMusic: 'documentary',
    description: 'Measured editorial tone exploring culture, places, heritage, and human stories.',
  },
];

export const DURATION_PRESETS_MIN = [1, 2, 5, 10, 15, 30] as const;

export const RESOLUTIONS: { id: ResolutionId; label: string; note: string }[] = [
  { id: '720p', label: '720p HD', note: 'Fastest export' },
  { id: '1080p', label: '1080p Full HD', note: 'Recommended' },
  { id: '4k', label: '4K UHD', note: 'Slowest render' },
];

export const ASPECT_RATIOS: { id: AspectRatioId; label: string; use: string }[] = [
  { id: '16:9', label: '16:9', use: 'YouTube / Landscape' },
  { id: '9:16', label: '9:16', use: 'Shorts / Reels / TikTok' },
  { id: '1:1', label: '1:1', use: 'Square Feed' },
];

export const VOICE_LANGUAGES: { id: VoiceLanguageId; label: string; nativeLabel: string; code: string }[] = [
  { id: 'urdu', label: 'Urdu', nativeLabel: 'اردو', code: 'ur-PK' },
  { id: 'english', label: 'English', nativeLabel: 'English', code: 'en-US' },
  { id: 'hindi', label: 'Hindi', nativeLabel: 'हिन्दी', code: 'hi-IN' },
];

export const TRANSITIONS: { id: TransitionId; label: string }[] = [
  { id: 'crossfade', label: 'Crossfade' },
  { id: 'fade-black', label: 'Fade to Black' },
  { id: 'cut', label: 'Hard Cut' },
];

export const MUSIC_MOODS: { id: MusicMoodId; label: string }[] = [
  { id: 'folk-ambient', label: 'Folk Ambient Bed' },
  { id: 'cinematic', label: 'Cinematic Pad' },
  { id: 'acoustic-warm', label: 'Warm Acoustic Drone' },
  { id: 'upbeat-vlog', label: 'Lively Pulse Bed' },
  { id: 'documentary', label: 'Subtle Documentary' },
  { id: 'none', label: 'No Music' },
];

export interface CharacterProfile {
  name: string;
  role: string;
  appearance: string;
  wardrobe: string;
}

export interface SceneItem {
  id: string;
  title: string;
  narration: string;
  subtitle: string;
  visualPrompt: string;
  durationSec: number;
  cameraMove: CameraMoveId;
  mediaType: 'backdrop' | 'image' | 'video';
  backdropId: string;
  customMediaUrl?: string;
  customMediaFile?: string;
  customMediaName?: string;
  audioUrl?: string;
  audioFile?: string;
  audioDurationSec?: number;
  audioVoiceKey?: string;
}

export interface VideoProject {
  id: string;
  title: string;
  prompt: string;
  logline: string;
  style: VideoStyleId;
  targetDurationSec: number;
  resolution: ResolutionId;
  aspectRatio: AspectRatioId;
  language: VoiceLanguageId;
  voiceGender: VoiceGenderId;
  transition: TransitionId;
  musicMood: MusicMoodId;
  includeSubtitles: boolean;
  characters: CharacterProfile[];
  scenes: SceneItem[];
  status: 'draft' | 'audio-ready' | 'rendering' | 'rendered' | 'error';
  renderedVideoUrl?: string;
  renderedVideoFile?: string;
  renderedDurationSec?: number;
  renderedFileSizeBytes?: number;
  renderedAt?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RenderJobStatus {
  jobId: string;
  projectId: string;
  state: 'queued' | 'audio' | 'scenes' | 'stitching' | 'completed' | 'failed';
  progressPct: number;
  currentSceneIndex: number;
  totalScenes: number;
  message: string;
  startedAt: number;
  finishedAt?: number;
  error?: string;
  videoUrl?: string;
  fileSizeBytes?: number;
  durationSec?: number;
}

export interface EngineCapability {
  id: string;
  name: string;
  modelOrEngine: string;
  category: string;
  status: 'connected' | 'paid-required' | 'unavailable';
  summary: string;
  details: string;
}

export function getBackdropById(id?: string): StudioBackdrop {
  return STUDIO_BACKDROPS.find((b) => b.id === id) ?? STUDIO_BACKDROPS[0];
}

export function getStylePreset(id?: VideoStyleId): VideoStylePreset {
  return VIDEO_STYLES.find((s) => s.id === id) ?? VIDEO_STYLES[0];
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

export function computeScenePlan(targetDurationSec: number): {
  sceneCount: number;
  avgSceneSec: number;
} {
  const clamped = Math.max(20, Math.min(1800, Math.round(targetDurationSec)));
  let sceneCount: number;
  if (clamped <= 60) {
    sceneCount = Math.max(3, Math.round(clamped / 10));
  } else if (clamped <= 150) {
    sceneCount = Math.max(6, Math.round(clamped / 12));
  } else if (clamped <= 360) {
    sceneCount = Math.max(10, Math.round(clamped / 18));
  } else if (clamped <= 720) {
    sceneCount = Math.max(16, Math.round(clamped / 30));
  } else if (clamped <= 1080) {
    sceneCount = Math.max(20, Math.round(clamped / 40));
  } else {
    sceneCount = Math.max(24, Math.min(36, Math.round(clamped / 55)));
  }
  const avgSceneSec = Math.max(6, Math.round(clamped / sceneCount));
  return { sceneCount, avgSceneSec };
}

export function getVoiceDimensions(resolution: ResolutionId, aspectRatio: AspectRatioId): {
  width: number;
  height: number;
} {
  const longSide = resolution === '4k' ? 3840 : resolution === '1080p' ? 1920 : 1280;
  const shortSide = resolution === '4k' ? 2160 : resolution === '1080p' ? 1080 : 720;
  if (aspectRatio === '9:16') return { width: shortSide, height: longSide };
  if (aspectRatio === '1:1') return { width: shortSide, height: shortSide };
  return { width: longSide, height: shortSide };
}
