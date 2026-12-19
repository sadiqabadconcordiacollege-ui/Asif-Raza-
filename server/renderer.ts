import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import type {
  CameraMoveId,
  MusicMoodId,
  RenderJobStatus,
  SceneItem,
  VideoProject,
  VoiceLanguageId,
} from '../src/shared/types.ts';
import { getBackdropById, getVoiceDimensions } from '../src/shared/types.ts';
import {
  AUDIO_DIR,
  RENDERS_DIR,
  TEMP_DIR,
  UPLOADS_DIR,
  ensureDataDirs,
  newId,
  resolveBackdropFile,
  resolveInside,
  upsertProject,
} from './storage.ts';
import { generateSpeechWav } from './gemini.ts';

const FPS = 24;
const jobs = new Map<string, RenderJobStatus>();

export function getRenderJob(jobId: string): RenderJobStatus | undefined {
  return jobs.get(jobId);
}

function updateJob(jobId: string, patch: Partial<RenderJobStatus>): void {
  const existing = jobs.get(jobId);
  if (!existing) return;
  jobs.set(jobId, { ...existing, ...patch });
}

function runCommand(bin: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, { shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 24000) {
        stderr = stderr.slice(-16000);
      }
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        const tail = stderr.split('\n').slice(-12).join('\n').trim();
        reject(new Error(`${bin} exited with code ${code}: ${tail || 'Unknown error'}`));
      }
    });
  });
}

export async function probeDurationSec(filePath: string): Promise<number> {
  try {
    const { stdout } = await runCommand('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ]);
    const val = parseFloat(stdout.trim());
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

export async function checkFfmpegAvailable(): Promise<{ ok: boolean; version: string }> {
  try {
    const { stdout } = await runCommand('ffmpeg', ['-version']);
    const firstLine = stdout.split('\n')[0]?.trim() || 'ffmpeg available';
    return { ok: true, version: firstLine };
  } catch {
    return { ok: false, version: 'Not found on server PATH' };
  }
}

function escapeAssText(raw: string): string {
  return raw
    .replace(/\\/g, '')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/\r?\n/g, '\\N')
    .trim();
}

function wrapSubtitleLines(text: string, maxCharsPerLine: number): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if ((current + ' ' + w).length <= maxCharsPerLine) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  // Keep subtitles readable: max 3 lines per cue
  if (lines.length <= 3) return lines.join('\\N');
  return lines.slice(0, 3).join('\\N');
}

function formatAssTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = Math.floor(clamped % 60);
  const cs = Math.min(99, Math.round((clamped - Math.floor(clamped)) * 100));
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function buildSubtitleChunks(text: string, durationSec: number, language: VoiceLanguageId): Array<{
  start: number;
  end: number;
  text: string;
}> {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  const maxChunkChars = language === 'urdu' || language === 'hindi' ? 68 : 78;
  const maxLineChars = language === 'urdu' || language === 'hindi' ? 38 : 44;

  // Split into sentence-like phrases first
  const parts = cleaned
    .split(/(?<=[.!?۔؟।,])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let buf = '';
  for (const part of parts) {
    if (!buf) {
      buf = part;
    } else if ((buf + ' ' + part).length <= maxChunkChars) {
      buf += ' ' + part;
    } else {
      chunks.push(buf);
      buf = part;
    }
  }
  if (buf) chunks.push(buf);

  // Break overly long single chunks by word count
  const balanced: string[] = [];
  for (const c of chunks) {
    if (c.length <= maxChunkChars * 1.4) {
      balanced.push(c);
    } else {
      const ws = c.split(' ');
      let cur = '';
      for (const w of ws) {
        if (!cur) cur = w;
        else if ((cur + ' ' + w).length <= maxChunkChars) cur += ' ' + w;
        else {
          balanced.push(cur);
          cur = w;
        }
      }
      if (cur) balanced.push(cur);
    }
  }

  const totalWeight = balanced.reduce((acc, s) => acc + Math.max(8, s.length), 0);
  const startOffset = 0.25;
  const usable = Math.max(0.8, durationSec - 0.55);
  let cursor = startOffset;

  return balanced.map((chunkText, i) => {
    const share = (Math.max(8, chunkText.length) / totalWeight) * usable;
    const end = i === balanced.length - 1 ? Math.max(cursor + 0.5, durationSec - 0.25) : cursor + share;
    const item = {
      start: cursor,
      end,
      text: escapeAssText(wrapSubtitleLines(chunkText, maxLineChars)),
    };
    cursor = end;
    return item;
  });
}

function writeSceneAssFile(
  filePath: string,
  subtitleText: string,
  durationSec: number,
  width: number,
  height: number,
  language: VoiceLanguageId,
): void {
  const fontName =
    language === 'urdu'
      ? 'Noto Nastaliq Urdu'
      : language === 'hindi'
        ? 'Noto Sans Devanagari'
        : 'Liberation Sans';

  const baseSize = Math.round(Math.min(width, height) * (language === 'urdu' ? 0.048 : 0.044));
  const marginV = Math.round(height * 0.065);
  const marginLR = Math.round(width * 0.07);
  const chunks = buildSubtitleChunks(subtitleText, durationSec, language);

  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
ScaledBorderAndShadow: yes
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,${fontName},${baseSize},&H00F8FAFC,&H000000FF,&H800B0D10,&H990B0D10,0,0,0,0,100,100,0,0,3,10,0,2,${marginLR},${marginLR},${marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const lines = chunks.map(
    (c) => `Dialogue: 0,${formatAssTime(c.start)},${formatAssTime(c.end)},Default,,0,0,0,,${c.text}`,
  );
  fs.writeFileSync(filePath, header + lines.join('\n') + '\n', 'utf-8');
}

function escapeFilterPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

function buildZoompanExpr(move: CameraMoveId, totalFrames: number): { z: string; x: string; y: string } {
  const n = Math.max(1, totalFrames);
  switch (move) {
    case 'zoom_in':
      return {
        z: `min(1.16,1.0+0.16*on/${n})`,
        x: 'iw/2-(iw/zoom/2)',
        y: 'ih/2-(ih/zoom/2)',
      };
    case 'zoom_out':
      return {
        z: `max(1.0,1.16-0.16*on/${n})`,
        x: 'iw/2-(iw/zoom/2)',
        y: 'ih/2-(ih/zoom/2)',
      };
    case 'pan_left':
      return {
        z: '1.14',
        x: `(iw-iw/zoom)*(1-on/${n})`,
        y: 'ih/2-(ih/zoom/2)',
      };
    case 'pan_right':
      return {
        z: '1.14',
        x: `(iw-iw/zoom)*(on/${n})`,
        y: 'ih/2-(ih/zoom/2)',
      };
    case 'drift':
    default:
      return {
        z: `min(1.14,1.04+0.08*on/${n})`,
        x: `(iw-iw/zoom)*(0.3+0.4*on/${n})`,
        y: `(ih-ih/zoom)*(0.45+0.1*on/${n})`,
      };
  }
}

function buildMusicExpr(mood: MusicMoodId): string | null {
  switch (mood) {
    case 'folk-ambient':
      // Warm modal drone (D3 + A3 + subtle harmonic drift)
      return '0.22*sin(2*PI*146.83*t)*(0.85+0.15*sin(2*PI*0.18*t))+0.15*sin(2*PI*220*t)+0.08*sin(2*PI*293.66*t)*(0.7+0.3*sin(2*PI*0.11*t))';
    case 'cinematic':
      // Deep atmospheric pad (C2 + G2 + D3 + E3 shimmer)
      return '0.26*sin(2*PI*65.41*t)+0.16*sin(2*PI*130.81*t)*(0.8+0.2*sin(2*PI*0.14*t))+0.11*sin(2*PI*196*t)+0.06*sin(2*PI*293.66*t)*(0.6+0.4*sin(2*PI*0.08*t))';
    case 'acoustic-warm':
      // Warm fifth chord (G2 + D3 + B3)
      return '0.20*sin(2*PI*98*t)+0.15*sin(2*PI*146.83*t)+0.10*sin(2*PI*246.94*t)*(0.75+0.25*sin(2*PI*0.22*t))';
    case 'upbeat-vlog':
      // Gentle rhythmic pulse pad
      return '(0.65+0.35*sin(2*PI*1.6*t))*(0.18*sin(2*PI*174.61*t)+0.13*sin(2*PI*261.63*t)+0.09*sin(2*PI*329.63*t))';
    case 'documentary':
      // Minimal thoughtful drone (A2 + E3 + C4)
      return '0.20*sin(2*PI*110*t)*(0.85+0.15*sin(2*PI*0.12*t))+0.12*sin(2*PI*164.81*t)+0.07*sin(2*PI*261.63*t)';
    case 'none':
    default:
      return null;
  }
}

function resolveSceneVisual(scene: SceneItem): { path: string; isVideo: boolean } {
  if (scene.mediaType === 'video' && scene.customMediaFile) {
    const p = resolveInside(UPLOADS_DIR, scene.customMediaFile);
    if (p && fs.existsSync(p)) return { path: p, isVideo: true };
  }
  if (scene.mediaType === 'image' && scene.customMediaFile) {
    const p = resolveInside(UPLOADS_DIR, scene.customMediaFile);
    if (p && fs.existsSync(p)) return { path: p, isVideo: false };
  }
  const backdrop = getBackdropById(scene.backdropId);
  const bp = resolveBackdropFile(backdrop.fileName);
  if (!bp) {
    throw new Error(`Studio backdrop asset missing: ${backdrop.fileName}`);
  }
  return { path: bp, isVideo: false };
}

async function generateMusicBed(
  outPath: string,
  durationSec: number,
  mood: MusicMoodId,
): Promise<boolean> {
  const expr = buildMusicExpr(mood);
  if (!expr) return false;
  const fadeOutStart = Math.max(0.5, durationSec - 2.0);
  await runCommand('ffmpeg', [
    '-y',
    '-f',
    'lavfi',
    '-i',
    `aevalsrc=${expr}:s=44100:d=${durationSec.toFixed(2)}`,
    '-af',
    `lowpass=f=850,aecho=0.8:0.7:120:0.25,afade=t=in:st=0:d=1.2,afade=t=out:st=${fadeOutStart.toFixed(2)}:d=2.0,volume=0.16`,
    '-ac',
    '2',
    '-ar',
    '44100',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    outPath,
  ]);
  return true;
}

async function renderSceneSegment(params: {
  scene: SceneItem;
  index: number;
  totalScenes: number;
  project: VideoProject;
  width: number;
  height: number;
  segOutPath: string;
  jobDir: string;
}): Promise<number> {
  const { scene, index, totalScenes, project, width, height, segOutPath, jobDir } = params;
  const visual = resolveSceneVisual(scene);

  // Determine exact audio duration if voiceover exists
  let audioPath: string | null = null;
  let audioDur = 0;
  if (scene.audioFile) {
    const resolved = resolveInside(AUDIO_DIR, scene.audioFile);
    if (resolved && fs.existsSync(resolved)) {
      audioPath = resolved;
      audioDur = await probeDurationSec(resolved);
    }
  }

  // Ensure scene is long enough to hold the voiceover plus gentle breathing tail
  const targetDur = Math.max(
    4,
    audioDur > 0 ? Math.max(scene.durationSec, audioDur + 0.8) : scene.durationSec,
  );
  const totalFrames = Math.max(FPS * 4, Math.round(targetDur * FPS));

  // Build video filter chain
  const vfParts: string[] = [];

  if (visual.isVideo) {
    vfParts.push(
      `scale=${width}:${height}:force_original_aspect_ratio=increase`,
      `crop=${width}:${height}`,
      `fps=${FPS}`,
      'setsar=1',
      'eq=contrast=1.04:saturation=1.06',
    );
  } else {
    // Render zoompan at scaled canvas for smooth subpixel motion; cap oversample on 4K so memory stays fast
    const oversampleW = width >= 3000 ? width : Math.round(width * 1.35);
    const oversampleH = width >= 3000 ? height : Math.round(height * 1.35);
    const { z, x, y } = buildZoompanExpr(scene.cameraMove, totalFrames);
    vfParts.push(
      `scale=${oversampleW}:${oversampleH}:force_original_aspect_ratio=increase`,
      `crop=${oversampleW}:${oversampleH}`,
      `zoompan=z='${z}':x='${x}':y='${y}':d=${totalFrames}:s=${width}x${height}:fps=${FPS}`,
      'setsar=1',
      'eq=contrast=1.04:saturation=1.05',
      'vignette=PI/6',
    );
  }

  // Burn in real ASS subtitles if enabled
  if (project.includeSubtitles && (scene.subtitle || scene.narration).trim()) {
    const assPath = path.join(jobDir, `sub_${index}.ass`);
    writeSceneAssFile(
      assPath,
      scene.subtitle || scene.narration,
      targetDur,
      width,
      height,
      project.language,
    );
    vfParts.push(`subtitles='${escapeFilterPath(assPath)}'`);
  }

  // Transition fades
  const fadeDur = project.transition === 'cut' ? 0 : project.transition === 'fade-black' ? 0.5 : 0.35;
  if (fadeDur > 0) {
    if (index > 0 || project.transition === 'fade-black') {
      vfParts.push(`fade=t=in:st=0:d=${fadeDur}`);
    }
    if (index < totalScenes - 1 || project.transition === 'fade-black') {
      const fadeOutStart = Math.max(0.2, targetDur - fadeDur);
      vfParts.push(`fade=t=out:st=${fadeOutStart.toFixed(2)}:d=${fadeDur}`);
    }
  }

  vfParts.push('format=yuv420p');

  const args: string[] = ['-y'];
  if (visual.isVideo) {
    args.push('-stream_loop', '-1', '-i', visual.path);
  } else {
    args.push('-loop', '1', '-i', visual.path);
  }

  if (audioPath) {
    args.push('-i', audioPath);
  } else {
    args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
  }

  const preset = width >= 3000 ? 'ultrafast' : width >= 1900 ? 'veryfast' : 'fast';
  const crf = width >= 3000 ? '25' : '23';

  args.push(
    '-t',
    targetDur.toFixed(2),
    '-vf',
    vfParts.join(','),
    '-map',
    '0:v:0',
    '-map',
    '1:a:0',
    '-af',
    audioPath ? 'aresample=44100,aformat=channel_layouts=stereo,apad' : 'aresample=44100',
    '-c:v',
    'libx264',
    '-preset',
    preset,
    '-crf',
    crf,
    '-pix_fmt',
    'yuv420p',
    '-r',
    String(FPS),
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-ar',
    '44100',
    '-ac',
    '2',
    '-shortest',
    '-movflags',
    '+faststart',
    segOutPath,
  );

  await runCommand('ffmpeg', args);
  return targetDur;
}

export function startRenderJob(project: VideoProject, autoGenerateMissingAudio: boolean): RenderJobStatus {
  ensureDataDirs();
  const jobId = newId('job');
  const status: RenderJobStatus = {
    jobId,
    projectId: project.id,
    state: 'queued',
    progressPct: 2,
    currentSceneIndex: 0,
    totalScenes: project.scenes.length,
    message: 'Preparing render pipeline...',
    startedAt: Date.now(),
  };
  jobs.set(jobId, status);

  // Fire async pipeline without blocking the HTTP response
  void runRenderPipeline(jobId, project, autoGenerateMissingAudio);
  return status;
}

async function runRenderPipeline(
  jobId: string,
  initialProject: VideoProject,
  autoGenerateMissingAudio: boolean,
): Promise<void> {
  const jobDir = path.join(TEMP_DIR, jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  let workingProject: VideoProject = { ...initialProject, status: 'rendering', lastError: undefined };
  upsertProject(workingProject);

  try {
    const ffmpegStatus = await checkFfmpegAvailable();
    if (!ffmpegStatus.ok) {
      throw new Error('FFmpeg is not installed on the server. Cannot render MP4 output.');
    }

    const { width, height } = getVoiceDimensions(workingProject.resolution, workingProject.aspectRatio);
    const totalScenes = workingProject.scenes.length;
    if (totalScenes === 0) {
      throw new Error('Project has no scenes to render.');
    }

    // Step 1: Generate missing voiceover audio tracks via Gemini 3.8 TTS
    const voiceKey = `${workingProject.language}:${workingProject.voiceGender}`;
    if (autoGenerateMissingAudio) {
      updateJob(jobId, {
        state: 'audio',
        progressPct: 6,
        message: 'Generating natural AI voiceovers...',
      });

      const updatedScenes: SceneItem[] = [...workingProject.scenes];
      for (let i = 0; i < updatedScenes.length; i++) {
        const sc = updatedScenes[i];
        const needsAudio =
          (!sc.audioFile ||
            !resolveInside(AUDIO_DIR, sc.audioFile) ||
            !fs.existsSync(resolveInside(AUDIO_DIR, sc.audioFile) || '') ||
            sc.audioVoiceKey !== voiceKey) &&
          sc.narration.trim().length > 0;

        if (needsAudio) {
          updateJob(jobId, {
            state: 'audio',
            currentSceneIndex: i + 1,
            totalScenes,
            progressPct: 6 + Math.round((i / totalScenes) * 26),
            message: `Synthesizing ${workingProject.language} voiceover (${i + 1}/${totalScenes})...`,
          });

          const wavBuf = await generateSpeechWav({
            text: sc.narration,
            language: workingProject.language,
            voiceGender: workingProject.voiceGender,
          });
          const audioFile = `${workingProject.id}_${sc.id}_${Date.now()}.wav`;
          const audioPath = resolveInside(AUDIO_DIR, audioFile);
          if (audioPath) {
            fs.writeFileSync(audioPath, wavBuf);
            const dur = await probeDurationSec(audioPath);
            updatedScenes[i] = {
              ...sc,
              audioFile,
              audioUrl: `/api/media/audio/${audioFile}`,
              audioDurationSec: dur || undefined,
              audioVoiceKey: voiceKey,
            };
          }
        }
      }
      workingProject = { ...workingProject, scenes: updatedScenes };
      upsertProject(workingProject);
    }

    // Step 2: Render individual scene segments in FFmpeg
    const segmentPaths: string[] = [];
    let actualTotalDur = 0;

    for (let i = 0; i < totalScenes; i++) {
      const sc = workingProject.scenes[i];
      updateJob(jobId, {
        state: 'scenes',
        currentSceneIndex: i + 1,
        totalScenes,
        progressPct: 32 + Math.round((i / totalScenes) * 48),
        message: `Rendering scene ${i + 1} of ${totalScenes}: ${sc.title}`,
      });

      const segPath = path.join(jobDir, `seg_${String(i).padStart(3, '0')}.mp4`);
      const dur = await renderSceneSegment({
        scene: sc,
        index: i,
        totalScenes,
        project: workingProject,
        width,
        height,
        segOutPath: segPath,
        jobDir,
      });
      segmentPaths.push(segPath);
      actualTotalDur += dur;
    }

    // Step 3: Stitch all scenes together
    updateJob(jobId, {
      state: 'stitching',
      currentSceneIndex: totalScenes,
      totalScenes,
      progressPct: 84,
      message: 'Stitching scenes into one video...',
    });

    const listPath = path.join(jobDir, 'concat.txt');
    const listContent = segmentPaths
      .map((p) => `file '${p.replace(/'/g, "'\\''")}'`)
      .join('\n');
    fs.writeFileSync(listPath, listContent + '\n', 'utf-8');

    const stitchedPath = path.join(jobDir, 'stitched.mp4');
    await runCommand('ffmpeg', [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      listPath,
      '-c',
      'copy',
      '-movflags',
      '+faststart',
      stitchedPath,
    ]);

    // Step 4: Mix synthesized ambient background music bed if enabled
    const finalFileName = `${workingProject.id}_${Date.now()}.mp4`;
    const finalPath = resolveInside(RENDERS_DIR, finalFileName);
    if (!finalPath) {
      throw new Error('Failed to create safe output file path.');
    }

    if (workingProject.musicMood !== 'none') {
      updateJob(jobId, {
        state: 'stitching',
        progressPct: 92,
        message: 'Mixing background music and finalizing MP4...',
      });
      const musicPath = path.join(jobDir, 'music_bed.m4a');
      const madeMusic = await generateMusicBed(musicPath, Math.max(2, actualTotalDur), workingProject.musicMood);
      if (madeMusic && fs.existsSync(musicPath)) {
        await runCommand('ffmpeg', [
          '-y',
          '-i',
          stitchedPath,
          '-i',
          musicPath,
          '-filter_complex',
          '[0:a]volume=1.0[vo];[1:a]volume=0.85[bg];[vo][bg]amix=inputs=2:duration=first:dropout_transition=2[aout]',
          '-map',
          '0:v:0',
          '-map',
          '[aout]',
          '-c:v',
          'copy',
          '-c:a',
          'aac',
          '-b:a',
          '160k',
          '-movflags',
          '+faststart',
          finalPath,
        ]);
      } else {
        fs.copyFileSync(stitchedPath, finalPath);
      }
    } else {
      fs.copyFileSync(stitchedPath, finalPath);
    }

    // Verify rendered output really exists and is non-empty
    const stat = fs.statSync(finalPath);
    const verifiedDur = await probeDurationSec(finalPath);
    if (stat.size < 1000) {
      throw new Error('Rendered MP4 output appears empty or incomplete.');
    }

    const videoUrl = `/api/media/renders/${finalFileName}`;
    workingProject = {
      ...workingProject,
      status: 'rendered',
      renderedVideoFile: finalFileName,
      renderedVideoUrl: videoUrl,
      renderedDurationSec: verifiedDur || actualTotalDur,
      renderedFileSizeBytes: stat.size,
      renderedAt: new Date().toISOString(),
      lastError: undefined,
    };
    upsertProject(workingProject);

    updateJob(jobId, {
      state: 'completed',
      progressPct: 100,
      message: 'MP4 export complete and ready to download.',
      finishedAt: Date.now(),
      videoUrl,
      fileSizeBytes: stat.size,
      durationSec: verifiedDur || actualTotalDur,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    upsertProject({
      ...workingProject,
      status: 'error',
      lastError: message,
    });
    updateJob(jobId, {
      state: 'failed',
      message,
      error: message,
      finishedAt: Date.now(),
    });
  } finally {
    // Clean up temporary segments
    try {
      fs.rmSync(jobDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup error
    }
  }
}
