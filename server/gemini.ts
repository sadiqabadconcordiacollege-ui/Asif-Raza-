import { GoogleGenAI } from '@google/genai';
import {
  STUDIO_BACKDROPS,
  computeScenePlan,
  getStylePreset,
  type CameraMoveId,
  type CharacterProfile,
  type SceneItem,
  type VideoStyleId,
  type VoiceGenderId,
  type VoiceLanguageId,
} from '../src/shared/types.ts';
import { newId } from './storage.ts';

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Open Settings > Secrets to set your Gemini API key.',
    );
  }
  return key;
}

// Shared standard client for gemini-helium text/JSON planning
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated v1beta client for gemini-3.8-flash-lite-tts
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function ensureClientKey(): void {
  getApiKey();
}

export function getVoiceConfig(language: VoiceLanguageId, gender: VoiceGenderId): {
  languageCode: string;
  voice: string;
  styleHint: string;
  nativeLanguageName: string;
} {
  if (language === 'urdu') {
    return {
      languageCode: 'ur-PK',
      voice: gender === 'female' ? 'Kore' : 'Charon',
      styleHint:
        gender === 'female'
          ? 'Warm, natural Pakistani Urdu vlog storyteller, clear pacing, engaging tone'
          : 'Warm, grounded Pakistani Urdu documentary and vlog narrator, natural conversational cadence',
      nativeLanguageName: 'Urdu (اردو Nastaliq script)',
    };
  }
  if (language === 'hindi') {
    return {
      languageCode: 'hi-IN',
      voice: gender === 'female' ? 'Kore' : 'Fenrir',
      styleHint:
        gender === 'female'
          ? 'Expressive, natural Hindi vlog narrator, friendly and crisp articulation'
          : 'Warm, conversational Hindi storyteller and documentary narrator, steady pace',
      nativeLanguageName: 'Hindi (हिन्दी Devanagari script)',
    };
  }
  return {
    languageCode: 'en-US',
    voice: gender === 'female' ? 'Zephyr' : 'Puck',
    styleHint:
      gender === 'female'
        ? 'Crisp, warm documentary and travel vlog narrator, natural human inflection'
        : 'Engaging, grounded male vlog and cinematic storyteller, natural pacing',
    nativeLanguageName: 'English',
  };
}

export interface GeneratedStoryboard {
  title: string;
  logline: string;
  characters: CharacterProfile[];
  scenes: SceneItem[];
}

const VALID_CAMERA_MOVES: CameraMoveId[] = [
  'zoom_in',
  'zoom_out',
  'pan_left',
  'pan_right',
  'drift',
];

const VALID_BACKDROP_IDS = STUDIO_BACKDROPS.map((b) => b.id);

function normalizeError(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return new Error(
      'Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
    );
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return new Error(
      'Gemini API rate limit or quota reached. Please wait a moment and try again, or upgrade your API key in Settings > Secrets.',
    );
  }
  return err instanceof Error ? err : new Error(msg);
}

export async function generateStoryboardWithAI(params: {
  prompt: string;
  style: VideoStyleId;
  targetDurationSec: number;
  language: VoiceLanguageId;
  voiceGender: VoiceGenderId;
}): Promise<GeneratedStoryboard> {
  ensureClientKey();
  const stylePreset = getStylePreset(params.style);
  const voiceCfg = getVoiceConfig(params.language, params.voiceGender);
  const { sceneCount, avgSceneSec } = computeScenePlan(params.targetDurationSec);

  const backdropGuide = STUDIO_BACKDROPS.map((b) => `- "${b.id}": ${b.label} (${b.category})`).join(
    '\n',
  );

  // Target ~2.2 words/sec so voiceovers naturally fit each scene duration without rushing
  const targetWordsPerScene = Math.max(12, Math.min(85, Math.round(avgSceneSec * 2.1)));

  const systemInstruction = `You are the lead director and scriptwriter at ASIF AI VIDEO STUDIO.
Write a cohesive, vivid, realistic multi-scene video storyboard and voiceover script.
Rules:
1. Write narration AND subtitle strictly in ${voiceCfg.nativeLanguageName}.
2. For Urdu, use authentic Pakistani Urdu in Urdu script (never Roman Urdu unless the user explicitly demands it).
3. For Hindi, use natural spoken Hindi in Devanagari script.
4. Keep titles, logline, visualPrompt, and character profiles in clear English so editors can inspect shots easily.
5. Maintain strict character continuity: define recurring characters in "characters" with exact name, role, appearance, and wardrobe, and reference them consistently in visualPrompt.
6. Create EXACTLY ${sceneCount} connected scenes covering a total runtime of ${params.targetDurationSec} seconds (~${avgSceneSec}s per scene).
7. Target approximately ${targetWordsPerScene} spoken words per scene narration so narration matches the pacing of the scene naturally.
8. For each scene's "backdropId", pick the best match from ONLY these IDs:
${backdropGuide}
9. Alternate camera moves naturally across scenes (zoom_in, zoom_out, pan_left, pan_right, drift) for cinematic rhythm.
10. Keep subtitles concise (1–2 readable lines summarizing the narration).`;

  const userPrompt = `Video Idea / Prompt: ${params.prompt}
Video Style: ${stylePreset.label} — ${stylePreset.description}
Target Total Duration: ${params.targetDurationSec} seconds (${sceneCount} connected scenes)
Narration Language: ${voiceCfg.nativeLanguageName} (${params.voiceGender} voice)`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: userPrompt,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            logline: { type: 'string' },
            characters: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  role: { type: 'string' },
                  appearance: { type: 'string' },
                  wardrobe: { type: 'string' },
                },
                required: ['name', 'role', 'appearance', 'wardrobe'],
              },
            },
            scenes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  narration: { type: 'string' },
                  subtitle: { type: 'string' },
                  visualPrompt: { type: 'string' },
                  durationSec: { type: 'number' },
                  cameraMove: { type: 'string' },
                  backdropId: { type: 'string' },
                },
                required: [
                  'title',
                  'narration',
                  'subtitle',
                  'visualPrompt',
                  'durationSec',
                  'cameraMove',
                  'backdropId',
                ],
              },
            },
          },
          required: ['title', 'logline', 'characters', 'scenes'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error('Gemini returned an empty storyboard response.');
    }

    const parsed = JSON.parse(rawText) as {
      title?: string;
      logline?: string;
      characters?: CharacterProfile[];
      scenes?: Array<Partial<SceneItem>>;
    };

    const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
    if (rawScenes.length === 0) {
      throw new Error('Gemini did not generate any scenes for this prompt.');
    }

    // Normalize durations so sum aligns closely with targetDurationSec
    const rawTotal = rawScenes.reduce((acc, s) => acc + Math.max(4, Number(s.durationSec) || avgSceneSec), 0);
    const scaleFactor = rawTotal > 0 ? params.targetDurationSec / rawTotal : 1;

    const scenes: SceneItem[] = rawScenes.map((s, idx) => {
      const scaledDur = Math.max(4, Math.min(90, Math.round((Number(s.durationSec) || avgSceneSec) * scaleFactor)));
      const move = VALID_CAMERA_MOVES.includes(s.cameraMove as CameraMoveId)
        ? (s.cameraMove as CameraMoveId)
        : VALID_CAMERA_MOVES[idx % VALID_CAMERA_MOVES.length];
      const backdropId =
        typeof s.backdropId === 'string' && VALID_BACKDROP_IDS.includes(s.backdropId)
          ? s.backdropId
          : stylePreset.defaultBackdropId;

      return {
        id: newId('sc'),
        title: String(s.title || `Scene ${idx + 1}`).trim(),
        narration: String(s.narration || '').trim(),
        subtitle: String(s.subtitle || s.narration || '').trim(),
        visualPrompt: String(s.visualPrompt || '').trim(),
        durationSec: scaledDur,
        cameraMove: move,
        mediaType: 'backdrop',
        backdropId,
      };
    });

    return {
      title: String(parsed.title || 'Untitled Studio Video').trim(),
      logline: String(parsed.logline || params.prompt.slice(0, 140)).trim(),
      characters: Array.isArray(parsed.characters)
        ? parsed.characters.map((c) => ({
            name: String(c.name || 'Host'),
            role: String(c.role || 'Narrator'),
            appearance: String(c.appearance || ''),
            wardrobe: String(c.wardrobe || ''),
          }))
        : [],
      scenes,
    };
  } catch (err) {
    throw normalizeError(err);
  }
}

export async function regenerateSceneWithAI(params: {
  projectTitle: string;
  projectPrompt: string;
  style: VideoStyleId;
  language: VoiceLanguageId;
  voiceGender: VoiceGenderId;
  characters: CharacterProfile[];
  sceneIndex: number;
  totalScenes: number;
  previousScene?: SceneItem;
  nextScene?: SceneItem;
  instruction?: string;
  durationSec: number;
}): Promise<Pick<SceneItem, 'title' | 'narration' | 'subtitle' | 'visualPrompt' | 'cameraMove' | 'backdropId'>> {
  ensureClientKey();
  const voiceCfg = getVoiceConfig(params.language, params.voiceGender);
  const stylePreset = getStylePreset(params.style);
  const targetWords = Math.max(12, Math.min(85, Math.round(params.durationSec * 2.1)));

  const systemInstruction = `You are revising Scene ${params.sceneIndex + 1} of ${params.totalScenes} for a cohesive video in ASIF AI VIDEO STUDIO.
Write narration and subtitle strictly in ${voiceCfg.nativeLanguageName}.
Maintain exact character consistency from the Character Bible.
Keep narration around ${targetWords} words to match ${params.durationSec}s pacing.
Pick backdropId strictly from: ${VALID_BACKDROP_IDS.join(', ')}.
Pick cameraMove strictly from: ${VALID_CAMERA_MOVES.join(', ')}.`;

  const input = `Project Title: ${params.projectTitle}
Main Prompt: ${params.projectPrompt}
Style: ${stylePreset.label}
Characters: ${JSON.stringify(params.characters)}
Previous Scene: ${params.previousScene ? `${params.previousScene.title} — ${params.previousScene.narration}` : 'Opening scene'}
Next Scene: ${params.nextScene ? `${params.nextScene.title} — ${params.nextScene.narration}` : 'Closing scene'}
Director Revision Note: ${params.instruction?.trim() || 'Make this scene richer, more cinematic, and emotionally engaging while staying connected to adjacent scenes.'}`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            narration: { type: 'string' },
            subtitle: { type: 'string' },
            visualPrompt: { type: 'string' },
            cameraMove: { type: 'string' },
            backdropId: { type: 'string' },
          },
          required: ['title', 'narration', 'subtitle', 'visualPrompt', 'cameraMove', 'backdropId'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as Partial<SceneItem>;
    return {
      title: String(parsed.title || `Scene ${params.sceneIndex + 1}`).trim(),
      narration: String(parsed.narration || '').trim(),
      subtitle: String(parsed.subtitle || parsed.narration || '').trim(),
      visualPrompt: String(parsed.visualPrompt || '').trim(),
      cameraMove: VALID_CAMERA_MOVES.includes(parsed.cameraMove as CameraMoveId)
        ? (parsed.cameraMove as CameraMoveId)
        : 'zoom_in',
      backdropId:
        typeof parsed.backdropId === 'string' && VALID_BACKDROP_IDS.includes(parsed.backdropId)
          ? parsed.backdropId
          : stylePreset.defaultBackdropId,
    };
  } catch (err) {
    throw normalizeError(err);
  }
}

export async function generateSpeechWav(params: {
  text: string;
  language: VoiceLanguageId;
  voiceGender: VoiceGenderId;
}): Promise<Buffer> {
  ensureClientKey();
  const trimmed = params.text.trim();
  if (!trimmed) {
    throw new Error('Cannot synthesize voiceover for empty narration text.');
  }

  const voiceCfg = getVoiceConfig(params.language, params.voiceGender);

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: trimmed,
          annotations: [
            {
              type: 'speech_metadata',
              style: voiceCfg.styleHint,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: voiceCfg.languageCode,
            voice: voiceCfg.voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new Error(`TTS did not return audio data (status: ${interaction.status ?? 'unknown'})`);
    }
    return Buffer.from(audio.data, 'base64');
  } catch (err) {
    throw normalizeError(err);
  }
}
