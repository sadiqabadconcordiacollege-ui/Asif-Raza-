import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { VideoProject } from '../src/shared/types.ts';

export const DATA_ROOT = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.join(DATA_ROOT, 'uploads');
export const AUDIO_DIR = path.join(DATA_ROOT, 'audio');
export const RENDERS_DIR = path.join(DATA_ROOT, 'renders');
export const TEMP_DIR = path.join(DATA_ROOT, 'tmp');
const PROJECTS_FILE = path.join(DATA_ROOT, 'projects.json');

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;
const SAFE_FILE_RE = /^[a-zA-Z0-9_.-]{1,120}$/;

export function ensureDataDirs(): void {
  for (const dir of [DATA_ROOT, UPLOADS_DIR, AUDIO_DIR, RENDERS_DIR, TEMP_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

export function newId(prefix: string): string {
  const rand = crypto.randomBytes(6).toString('hex');
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function isValidId(value: unknown): value is string {
  return typeof value === 'string' && SAFE_ID_RE.test(value);
}

export function isValidFileName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    SAFE_FILE_RE.test(value) &&
    !value.includes('..') &&
    !value.startsWith('.')
  );
}

export function resolveInside(baseDir: string, fileName: string): string | null {
  if (!isValidFileName(fileName)) return null;
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, fileName);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return resolvedTarget;
}

export function resolveBackdropFile(fileName: string): string | null {
  if (!isValidFileName(fileName)) return null;
  const candidates = [
    path.resolve(process.cwd(), 'src', 'assets', 'images'),
    path.resolve(process.cwd(), 'dist', 'src', 'assets', 'images'),
  ];
  for (const base of candidates) {
    const candidate = path.resolve(base, fileName);
    if (candidate.startsWith(base + path.sep) && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function loadProjects(): VideoProject[] {
  ensureDataDirs();
  if (!fs.existsSync(PROJECTS_FILE)) return [];
  try {
    const raw = fs.readFileSync(PROJECTS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as VideoProject[]) : [];
  } catch {
    return [];
  }
}

export function saveProjects(projects: VideoProject[]): void {
  ensureDataDirs();
  const tmpFile = `${PROJECTS_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(projects, null, 2), 'utf-8');
  fs.renameSync(tmpFile, PROJECTS_FILE);
}

export function getProjectById(id: string): VideoProject | null {
  if (!isValidId(id)) return null;
  return loadProjects().find((p) => p.id === id) ?? null;
}

export function upsertProject(project: VideoProject): VideoProject {
  const projects = loadProjects();
  const idx = projects.findIndex((p) => p.id === project.id);
  const updated: VideoProject = {
    ...project,
    updatedAt: new Date().toISOString(),
  };
  if (idx >= 0) {
    projects[idx] = updated;
  } else {
    projects.unshift(updated);
  }
  saveProjects(projects);
  return updated;
}

export function deleteProjectById(id: string): boolean {
  if (!isValidId(id)) return false;
  const projects = loadProjects();
  const target = projects.find((p) => p.id === id);
  if (!target) return false;

  // Clean up generated audio/renders safely
  if (target.renderedVideoFile) {
    const full = resolveInside(RENDERS_DIR, target.renderedVideoFile);
    if (full && fs.existsSync(full)) {
      fs.rmSync(full, { force: true });
    }
  }
  for (const scene of target.scenes) {
    if (scene.audioFile) {
      const full = resolveInside(AUDIO_DIR, scene.audioFile);
      if (full && fs.existsSync(full)) {
        fs.rmSync(full, { force: true });
      }
    }
  }

  saveProjects(projects.filter((p) => p.id !== id));
  return true;
}
