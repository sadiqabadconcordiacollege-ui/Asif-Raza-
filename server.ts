import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import type {
  EngineCapability,
  SceneItem,
  VideoProject,
  VideoStyleId,
  VoiceGenderId,
  VoiceLanguageId,
} from './src/shared/types.ts';
import { getStylePreset } from './src/shared/types.ts';
import {
  AUDIO_DIR,
  RENDERS_DIR,
  UPLOADS_DIR,
  deleteProjectById,
  ensureDataDirs,
  getProjectById,
  isValidFileName,
  isValidId,
  loadProjects,
  newId,
  resolveInside,
  upsertProject,
} from './server/storage.ts';
import {
  generateSpeechWav,
  generateStoryboardWithAI,
  regenerateSceneWithAI,
} from './server/gemini.ts';
import {
  checkFfmpegAvailable,
  getRenderJob,
  probeDurationSec,
  startRenderJob,
} from './server/renderer.ts';

ensureDataDirs();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '4mb' }));

// Allowed MIME types for user-uploaded images and videos
const ALLOWED_UPLOAD_MIMES = new Map<string, { ext: string; kind: 'image' | 'video' }>([
  ['image/jpeg', { ext: '.jpg', kind: 'image' }],
  ['image/png', { ext: '.png', kind: 'image' }],
  ['image/webp', { ext: '.webp', kind: 'image' }],
  ['video/mp4', { ext: '.mp4', kind: 'video' }],
  ['video/webm', { ext: '.webm', kind: 'video' }],
  ['video/quicktime', { ext: '.mov', kind: 'video' }],
]);

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureDataDirs();
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const info = ALLOWED_UPLOAD_MIMES.get(file.mimetype);
    const ext = info?.ext || '.bin';
    cb(null, `${newId('media')}${ext}`);
  },
});

const uploadMiddleware = multer({
  storage: uploadStorage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_UPLOAD_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Upload JPG, PNG, WebP, MP4, WebM, or MOV.'));
    }
  },
});

function serveFileWithRanges(
  req: express.Request,
  res: express.Response,
  filePath: string,
  contentType: string,
  downloadName?: string,
): void {
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Media file not found.' });
    return;
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;

  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', 'bytes');

  if (downloadName) {
    const cleanName = downloadName.replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Disposition', `attachment; filename="${cleanName}"`);
    res.setHeader('Content-Length', String(fileSize));
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    if (Number.isNaN(start) || start >= fileSize || end >= fileSize || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Content-Length': chunkSize,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Length': fileSize });
    fs.createReadStream(filePath).pipe(res);
  }
}

// 1. Engine capability & status endpoint (honest & transparent)
app.get('/api/engine-status', async (_req, res) => {
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const ffmpeg = await checkFfmpegAvailable();

  const capabilities: EngineCapability[] = [
    {
      id: 'script-ai',
      name: 'AI Script, Storyboard & Character Continuity',
      modelOrEngine: 'gemini-helium',
      category: 'Story & Direction',
      status: hasGeminiKey ? 'connected' : 'unavailable',
      summary: hasGeminiKey
        ? 'Connected via server-side Gemini API.'
        : 'Requires GEMINI_API_KEY in Settings > Secrets.',
      details:
        'Turns any prompt into connected multi-scene scripts (1–30 min), character bibles, camera moves, and native Urdu, English, or Hindi subtitles.',
    },
    {
      id: 'tts-ai',
      name: 'AI Natural Voiceover Narration',
      modelOrEngine: 'gemini-3.8-flash-lite-tts',
      category: 'Voice & Audio',
      status: hasGeminiKey ? 'connected' : 'unavailable',
      summary: hasGeminiKey
        ? 'Connected — Urdu (ur-PK), English (en-US), and Hindi (hi-IN) male/female voices.'
        : 'Requires GEMINI_API_KEY in Settings > Secrets.',
      details:
        'Generates genuine 24 kHz WAV narration audio saved per scene and synchronized with video duration.',
    },
    {
      id: 'ffmpeg-renderer',
      name: 'Real MP4 Video Rendering & Stitching',
      modelOrEngine: ffmpeg.ok ? ffmpeg.version.split(' Copyright')[0] : 'FFmpeg unavailable',
      category: 'Video Export',
      status: ffmpeg.ok ? 'connected' : 'unavailable',
      summary: ffmpeg.ok
        ? 'Active — exports H.264/AAC MP4 in 720p, 1080p, or 4K.'
        : 'FFmpeg binary not detected on server.',
      details:
        'Animates still visuals with smooth Ken Burns camera moves, trims/loops uploaded videos, burns in Urdu (Nastaliq), Hindi (Devanagari), or English subtitles, mixes ambient music beds, and joins all scenes into one downloadable MP4.',
    },
    {
      id: 'user-media',
      name: 'Custom Picture & Video Uploads',
      modelOrEngine: 'Studio Disk Storage (50 MB / file)',
      category: 'Media Assets',
      status: 'connected',
      summary: 'Active — upload JPG, PNG, WebP, MP4, WebM, or MOV per scene.',
      details:
        'Replace any scene backdrop with your own camera footage or photographs before exporting MP4.',
    },
    {
      id: 'omni-video',
      name: 'AI Text-to-Video Clips (Per Scene)',
      modelOrEngine: 'gemini-omni-1.2-flash',
      category: 'Paid AI Video',
      status: 'paid-required',
      summary: 'Requires a paid Gemini API key (not currently enabled).',
      details:
        'Direct generative video clips per scene need billing-enabled Gemini API access in Settings > Secrets. Without it, the studio uses cinema backdrops + your uploaded clips/images with real FFmpeg Ken Burns motion and transitions.',
    },
    {
      id: 'nano-banana',
      name: 'AI Custom Scene Image Generation',
      modelOrEngine: 'gemini-nano-banana-3 / gemini-3.1-flash-lite-image',
      category: 'Paid AI Images',
      status: 'paid-required',
      summary: 'Requires a paid Gemini API key (not currently enabled).',
      details:
        'Runtime per-scene AI image generation needs a paid Gemini API key in Settings > Secrets. The studio includes 6 high-resolution Pakistani vlog photographs and full custom photo upload support.',
    },
    {
      id: 'lyria-music',
      name: 'AI Custom Song Composition',
      modelOrEngine: 'lyria-4',
      category: 'Paid AI Music',
      status: 'paid-required',
      summary: 'Requires a paid Gemini API key (not currently enabled).',
      details:
        'Full AI-composed music tracks need a paid Gemini API key. Currently the studio generates clean harmonic ambient background music beds directly in FFmpeg for every export.',
    },
  ];

  res.json({
    ready: hasGeminiKey && ffmpeg.ok,
    hasGeminiKey,
    ffmpegOk: ffmpeg.ok,
    capabilities,
  });
});

// 2. List all saved video projects (My Videos history)
app.get('/api/projects', (_req, res) => {
  const projects = loadProjects();
  // Verify rendered MP4 files still exist on disk
  const verified = projects.map((p) => {
    if (p.renderedVideoFile) {
      const full = resolveInside(RENDERS_DIR, p.renderedVideoFile);
      if (!full || !fs.existsSync(full)) {
        return {
          ...p,
          renderedVideoFile: undefined,
          renderedVideoUrl: undefined,
          status: p.status === 'rendered' ? 'draft' : p.status,
        } as VideoProject;
      }
    }
    return p;
  });
  res.json({ projects: verified });
});

// 3. Get single project
app.get('/api/projects/:id', (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(400).json({ error: 'Invalid project ID.' });
    return;
  }
  const project = getProjectById(req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  res.json({ project });
});

// 4. Generate complete storyboard & script from prompt via Gemini Helium
app.post('/api/projects/generate-script', async (req, res) => {
  try {
    const body = req.body as Partial<VideoProject> & { prompt?: string; targetDurationSec?: number };
    const prompt = String(body.prompt || '').trim();
    if (prompt.length < 5) {
      res.status(400).json({ error: 'Please write a video idea or story prompt (at least 5 characters).' });
      return;
    }

    const style = (body.style || 'pakistani-daily') as VideoStyleId;
    const stylePreset = getStylePreset(style);
    const targetDurationSec = Math.max(20, Math.min(1800, Math.round(Number(body.targetDurationSec) || 60)));
    const resolution = body.resolution === '4k' || body.resolution === '720p' ? body.resolution : '1080p';
    const aspectRatio = body.aspectRatio === '9:16' || body.aspectRatio === '1:1' ? body.aspectRatio : '16:9';
    const language: VoiceLanguageId =
      body.language === 'urdu' || body.language === 'hindi' ? body.language : 'english';
    const voiceGender: VoiceGenderId = body.voiceGender === 'female' ? 'female' : 'male';
    const transition =
      body.transition === 'fade-black' || body.transition === 'cut' ? body.transition : 'crossfade';
    const musicMood = body.musicMood || stylePreset.defaultMusic;
    const includeSubtitles = body.includeSubtitles !== false;

    const storyboard = await generateStoryboardWithAI({
      prompt,
      style,
      targetDurationSec,
      language,
      voiceGender,
    });

    const now = new Date().toISOString();
    const project: VideoProject = {
      id: newId('vid'),
      title: storyboard.title,
      prompt,
      logline: storyboard.logline,
      style,
      targetDurationSec,
      resolution,
      aspectRatio,
      language,
      voiceGender,
      transition,
      musicMood,
      includeSubtitles,
      characters: storyboard.characters,
      scenes: storyboard.scenes,
      status: 'draft',
      createdAt: now,
      updatedAt: now,
    };

    const saved = upsertProject(project);
    res.json({ project: saved });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate video script.' });
  }
});

// 5. Update project (edit scenes, subtitles, characters, settings)
app.put('/api/projects/:id', (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(400).json({ error: 'Invalid project ID.' });
    return;
  }
  const existing = getProjectById(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const patch = req.body as Partial<VideoProject>;
  const updated: VideoProject = {
    ...existing,
    title: typeof patch.title === 'string' ? patch.title.trim() || existing.title : existing.title,
    logline: typeof patch.logline === 'string' ? patch.logline : existing.logline,
    resolution: patch.resolution ?? existing.resolution,
    aspectRatio: patch.aspectRatio ?? existing.aspectRatio,
    language: patch.language ?? existing.language,
    voiceGender: patch.voiceGender ?? existing.voiceGender,
    transition: patch.transition ?? existing.transition,
    musicMood: patch.musicMood ?? existing.musicMood,
    includeSubtitles:
      typeof patch.includeSubtitles === 'boolean' ? patch.includeSubtitles : existing.includeSubtitles,
    characters: Array.isArray(patch.characters) ? patch.characters : existing.characters,
    scenes: Array.isArray(patch.scenes) ? patch.scenes : existing.scenes,
    updatedAt: new Date().toISOString(),
  };
  res.json({ project: upsertProject(updated) });
});

// 6. Delete project
app.delete('/api/projects/:id', (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(400).json({ error: 'Invalid project ID.' });
    return;
  }
  const ok = deleteProjectById(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  res.json({ ok: true });
});

// 7. Regenerate a single scene with AI preserving character continuity
app.post('/api/projects/:id/scenes/:sceneId/regenerate', async (req, res) => {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.sceneId)) {
      res.status(400).json({ error: 'Invalid project or scene ID.' });
      return;
    }
    const project = getProjectById(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const idx = project.scenes.findIndex((s) => s.id === req.params.sceneId);
    if (idx < 0) {
      res.status(404).json({ error: 'Scene not found.' });
      return;
    }
    const targetScene = project.scenes[idx];
    const instruction = typeof req.body?.instruction === 'string' ? req.body.instruction : undefined;

    const revised = await regenerateSceneWithAI({
      projectTitle: project.title,
      projectPrompt: project.prompt,
      style: project.style,
      language: project.language,
      voiceGender: project.voiceGender,
      characters: project.characters,
      sceneIndex: idx,
      totalScenes: project.scenes.length,
      previousScene: idx > 0 ? project.scenes[idx - 1] : undefined,
      nextScene: idx < project.scenes.length - 1 ? project.scenes[idx + 1] : undefined,
      instruction,
      durationSec: targetScene.durationSec,
    });

    const updatedScene: SceneItem = {
      ...targetScene,
      ...revised,
      // Clear previous narration audio so it will regenerate cleanly
      audioFile: undefined,
      audioUrl: undefined,
      audioDurationSec: undefined,
      audioVoiceKey: undefined,
    };

    const nextScenes = [...project.scenes];
    nextScenes[idx] = updatedScene;
    const saved = upsertProject({ ...project, scenes: nextScenes });
    res.json({ project: saved, scene: updatedScene });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to regenerate scene.' });
  }
});

// 8. Generate real WAV voiceover for a single scene
app.post('/api/projects/:id/scenes/:sceneId/audio', async (req, res) => {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.sceneId)) {
      res.status(400).json({ error: 'Invalid project or scene ID.' });
      return;
    }
    const project = getProjectById(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const idx = project.scenes.findIndex((s) => s.id === req.params.sceneId);
    if (idx < 0) {
      res.status(404).json({ error: 'Scene not found.' });
      return;
    }
    const sc = project.scenes[idx];
    const textOverride = typeof req.body?.narration === 'string' ? req.body.narration : sc.narration;
    const language = (req.body?.language || project.language) as VoiceLanguageId;
    const voiceGender = (req.body?.voiceGender || project.voiceGender) as VoiceGenderId;

    const wavBuf = await generateSpeechWav({
      text: textOverride,
      language,
      voiceGender,
    });

    const fileName = `${project.id}_${sc.id}_${Date.now()}.wav`;
    const filePath = resolveInside(AUDIO_DIR, fileName);
    if (!filePath) {
      res.status(500).json({ error: 'Unable to save generated audio file.' });
      return;
    }
    fs.writeFileSync(filePath, wavBuf);
    const dur = await probeDurationSec(filePath);

    const updatedScene: SceneItem = {
      ...sc,
      narration: textOverride,
      audioFile: fileName,
      audioUrl: `/api/media/audio/${fileName}`,
      audioDurationSec: dur || undefined,
      audioVoiceKey: `${language}:${voiceGender}`,
    };

    const nextScenes = [...project.scenes];
    nextScenes[idx] = updatedScene;
    const saved = upsertProject({ ...project, scenes: nextScenes });
    res.json({ project: saved, scene: updatedScene });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to synthesize voiceover.' });
  }
});

// 9. Upload user image or video for a specific scene
app.post(
  '/api/projects/:id/scenes/:sceneId/media',
  (req, res, next) => {
    uploadMiddleware.single('file')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
        return;
      }
      next();
    });
  },
  (req, res) => {
    if (!isValidId(req.params.id) || !isValidId(req.params.sceneId)) {
      res.status(400).json({ error: 'Invalid project or scene ID.' });
      return;
    }
    const project = getProjectById(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const idx = project.scenes.findIndex((s) => s.id === req.params.sceneId);
    if (idx < 0) {
      res.status(404).json({ error: 'Scene not found.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'No media file received.' });
      return;
    }

    const mimeInfo = ALLOWED_UPLOAD_MIMES.get(req.file.mimetype);
    const kind = mimeInfo?.kind || 'image';

    const updatedScene: SceneItem = {
      ...project.scenes[idx],
      mediaType: kind,
      customMediaFile: req.file.filename,
      customMediaUrl: `/api/media/uploads/${req.file.filename}`,
      customMediaName: req.file.originalname.slice(0, 80),
    };
    const nextScenes = [...project.scenes];
    nextScenes[idx] = updatedScene;
    const saved = upsertProject({ ...project, scenes: nextScenes });
    res.json({ project: saved, scene: updatedScene });
  },
);

// 10. Start real FFmpeg MP4 render job
app.post('/api/projects/:id/render', (req, res) => {
  if (!isValidId(req.params.id)) {
    res.status(400).json({ error: 'Invalid project ID.' });
    return;
  }
  const project = getProjectById(req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const autoAudio = req.body?.autoGenerateAudio !== false;
  const job = startRenderJob(project, autoAudio);
  res.json({ job });
});

// 11. Poll render job progress
app.get('/api/render/status/:jobId', (req, res) => {
  if (!isValidId(req.params.jobId)) {
    res.status(400).json({ error: 'Invalid job ID.' });
    return;
  }
  const job = getRenderJob(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: 'Render job not found.' });
    return;
  }
  res.json({ job });
});

// 12. Media serving endpoints (safe path confinement + byte ranges)
app.get('/api/media/audio/:file', (req, res) => {
  if (!isValidFileName(req.params.file)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const filePath = resolveInside(AUDIO_DIR, req.params.file);
  if (!filePath) {
    res.status(400).json({ error: 'Invalid path.' });
    return;
  }
  serveFileWithRanges(req, res, filePath, 'audio/wav');
});

app.get('/api/media/uploads/:file', (req, res) => {
  if (!isValidFileName(req.params.file)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const filePath = resolveInside(UPLOADS_DIR, req.params.file);
  if (!filePath) {
    res.status(400).json({ error: 'Invalid path.' });
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime =
    ext === '.png'
      ? 'image/png'
      : ext === '.webp'
        ? 'image/webp'
        : ext === '.mp4'
          ? 'video/mp4'
          : ext === '.webm'
            ? 'video/webm'
            : ext === '.mov'
              ? 'video/quicktime'
              : 'image/jpeg';
  serveFileWithRanges(req, res, filePath, mime);
});

app.get('/api/media/renders/:file', (req, res) => {
  if (!isValidFileName(req.params.file)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const filePath = resolveInside(RENDERS_DIR, req.params.file);
  if (!filePath) {
    res.status(400).json({ error: 'Invalid path.' });
    return;
  }
  const isDownload = req.query.download === '1';
  const titleHint = typeof req.query.name === 'string' ? req.query.name : req.params.file;
  const safeDownload = titleHint.endsWith('.mp4') ? titleHint : `${titleHint}.mp4`;
  serveFileWithRanges(
    req,
    res,
    filePath,
    'video/mp4',
    isDownload ? safeDownload : undefined,
  );
});

// Mount Vite in dev, static dist in production
async function bootstrap(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ASIF AI VIDEO STUDIO server running at http://localhost:${PORT}`);
  });
}

void bootstrap();
