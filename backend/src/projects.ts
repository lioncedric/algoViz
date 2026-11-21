import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Project, ProjectSummary } from '@algoviz/shared';
import { isLanguage } from './languages';

/** Projets enregistrés : un fichier JSON par projet, dans projects/ à la racine (modifiable par ALGOVIZ_PROJECTS_DIR). */
const DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../..', process.env.ALGOVIZ_PROJECTS_DIR ?? 'projects');
const MAX_CODE_SIZE = 512 * 1024;
const ID_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;

const file = (id: string) => join(DIR, `${id}.json`);

export function listProjects(): ProjectSummary[] {
  if (!existsSync(DIR)) return [];
  const out: ProjectSummary[] = [];
  for (const f of readdirSync(DIR)) {
    if (!f.endsWith('.json')) continue;
    try {
      const { code: _code, ...summary } = JSON.parse(readFileSync(join(DIR, f), 'utf8')) as Project;
      out.push(summary);
    } catch {
      /* fichier illisible : ignoré */
    }
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getProject(id: string): Project | null {
  if (!ID_RE.test(id) || !existsSync(file(id))) return null;
  return JSON.parse(readFileSync(file(id), 'utf8')) as Project;
}

/** Valide les champs modifiables ; lève une erreur lisible si quelque chose cloche. */
function clean(input: Partial<Project>, partial: boolean): Partial<Project> {
  const out: Partial<Project> = {};
  if (input.title !== undefined || !partial) {
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    if (!title) throw new Error('Titre manquant');
    out.title = title.slice(0, 120);
  }
  if (input.language !== undefined || !partial) {
    if (!isLanguage(input.language)) throw new Error('Langage inconnu');
    out.language = input.language;
  }
  if (input.code !== undefined || !partial) {
    if (typeof input.code !== 'string') throw new Error('Code manquant');
    if (input.code.length > MAX_CODE_SIZE) throw new Error('Code trop volumineux (512 Ko max)');
    out.code = input.code;
  }
  if (typeof input.summary === 'string') out.summary = input.summary.slice(0, 2000);
  if (typeof input.source === 'string') out.source = input.source.slice(0, 500);
  return out;
}

export function createProject(input: Partial<Project>): Project {
  const fields = clean(input, false) as Pick<Project, 'title' | 'language' | 'code'> & Partial<Project>;
  const now = new Date().toISOString();
  const project: Project = { summary: '', source: '', ...fields, id: uniqueId(fields.title), createdAt: now, updatedAt: now };
  write(project);
  return project;
}

export function updateProject(id: string, input: Partial<Project>): Project | null {
  const current = getProject(id);
  if (!current) return null;
  const project: Project = { ...current, ...clean(input, true), id, updatedAt: new Date().toISOString() };
  write(project);
  return project;
}

export function deleteProject(id: string): boolean {
  if (!ID_RE.test(id) || !existsSync(file(id))) return false;
  rmSync(file(id));
  return true;
}

/** Écriture atomique : un plantage au milieu ne laisse jamais un projet à moitié écrit. */
function write(p: Project) {
  mkdirSync(DIR, { recursive: true });
  const tmp = join(DIR, `.${p.id}.${randomUUID().slice(0, 8)}.tmp`);
  writeFileSync(tmp, JSON.stringify(p, null, 2));
  renameSync(tmp, file(p.id));
}

function uniqueId(title: string): string {
  const base =
    title
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'projet';
  let id = base;
  for (let n = 2; existsSync(file(id)); n++) id = `${base}-${n}`;
  return id;
}
