import { spawn, execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Language } from '@algoviz/shared';
import { LANGUAGES } from './languages';

const here = dirname(fileURLToPath(import.meta.url));
export const RUNNERS_DIR = resolve(here, '../../runners');

/** Limites appliquées à chaque conteneur d'exécution. */
export const LIMITS = {
  memory: process.env.ALGOVIZ_MEMORY ?? '1g',
  cpus: process.env.ALGOVIZ_CPUS ?? '1',
  pids: process.env.ALGOVIZ_PIDS ?? '256',
  timeoutMs: Number(process.env.ALGOVIZ_TIMEOUT_MS ?? 10 * 60_000),
};

/** `env` s'ajoute à l'environnement du client docker (pour `-e NOM` sans valeur : les secrets restent hors de la ligne de commande). */
export function docker(args: string[], env?: Record<string, string>): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((res) => {
    const opts = { maxBuffer: 16 * 1024 * 1024, ...(env ? { env: { ...process.env, ...env } } : {}) };
    execFile('docker', args, opts, (err, stdout, stderr) => {
      const code = err ? (typeof (err as NodeJS.ErrnoException).code === 'number' ? Number((err as NodeJS.ErrnoException).code) : 1) : 0;
      res({ code, stdout: String(stdout), stderr: String(stderr || (err && !stderr ? err.message : '')) });
    });
  });
}

export async function dockerAvailable(): Promise<{ ok: boolean; detail: string }> {
  const r = await docker(['info', '--format', '{{.ServerVersion}}']);
  return r.code === 0
    ? { ok: true, detail: `Docker ${r.stdout.trim()}` }
    : { ok: false, detail: r.stderr.trim() || 'Docker indisponible' };
}

/** Le tag de l'image dépend du contenu du dossier runner : toute modification force une reconstruction. */
export function imageTag(lang: Language): string {
  const dir = join(RUNNERS_DIR, LANGUAGES[lang].runner);
  const h = createHash('sha256');
  for (const f of readdirSync(dir).sort()) {
    h.update(f);
    h.update(readFileSync(join(dir, f)));
  }
  return `algoviz-${lang}:${h.digest('hex').slice(0, 12)}`;
}

const building = new Map<string, Promise<string>>();

/** Construit l'image du langage si elle n'existe pas encore. Retourne son tag. */
export function ensureImage(lang: Language, onLog: (line: string) => void): Promise<string> {
  return ensureImageFromDir(imageTag(lang), join(RUNNERS_DIR, LANGUAGES[lang].runner), LANGUAGES[lang].label, onLog);
}

/** Construit l'image `tag` à partir du Dockerfile de `dir` si elle n'existe pas encore. */
export function ensureImageFromDir(tag: string, dir: string, label: string, onLog: (line: string) => void): Promise<string> {
  const pending = building.get(tag);
  if (pending) {
    onLog(`Construction de l'image ${tag} déjà en cours…`);
    return pending;
  }
  const p = (async () => {
    const exists = await docker(['image', 'inspect', '--format', '{{.Id}}', tag]);
    if (exists.code === 0) return tag;
    onLog(`Première utilisation de ${label} : construction de l'image ${tag} (peut prendre quelques minutes)…`);
    await new Promise<void>((res, rej) => {
      const child = spawn('docker', ['build', '--progress=plain', '-t', tag, dir]);
      const forward = (buf: Buffer) => {
        for (const line of buf.toString().split('\n')) if (line.trim()) onLog(line);
      };
      child.stdout.on('data', forward);
      child.stderr.on('data', forward);
      child.on('error', rej);
      child.on('close', (code) => (code === 0 ? res() : rej(new Error(`docker build a échoué (code ${code})`))));
    });
    onLog(`Image ${tag} prête.`);
    return tag;
  })();
  building.set(tag, p);
  p.finally(() => building.delete(tag)).catch(() => {});
  return p;
}

export function runArgs(name: string, image: string, env: Record<string, string>): string[] {
  const args = [
    'run', '--rm', '-i',
    '--name', name,
    '--label', 'algoviz=1',
    '--network', 'none',
    '--memory', LIMITS.memory,
    '--memory-swap', LIMITS.memory,
    '--cpus', LIMITS.cpus,
    '--pids-limit', LIMITS.pids,
    '--cap-drop', 'ALL',
    '--security-opt', 'no-new-privileges',
    '--tmpfs', '/tmp:rw,exec,size=512m',
  ];
  for (const [k, v] of Object.entries(env)) args.push('-e', `${k}=${v}`);
  args.push(image);
  return args;
}
