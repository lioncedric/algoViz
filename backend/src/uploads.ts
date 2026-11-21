import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Zips envoyés par le navigateur (POST /api/uploads), en attente d'adaptation. */
const DIR = join(tmpdir(), 'algoviz-uploads');
export const MAX_UPLOAD_BYTES = Number(process.env.ALGOVIZ_MAX_UPLOAD_MB ?? 25) * 1024 * 1024;
const MAX_AGE_MS = 60 * 60 * 1000;

export function saveUpload(data: Buffer): string {
  // Signature d'une archive zip : "PK\x03\x04" (ou "PK\x05\x06" pour un zip vide).
  if (data.length < 4 || data[0] !== 0x50 || data[1] !== 0x4b) throw new Error("Le fichier n'est pas une archive .zip");
  mkdirSync(DIR, { recursive: true });
  purgeOld();
  const id = randomUUID();
  writeFileSync(join(DIR, `${id}.zip`), data);
  return id;
}

/** Chemin du zip, ou null si l'identifiant est inconnu ou expiré. */
export function uploadPath(id: string): string | null {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const p = join(DIR, `${id}.zip`);
  return existsSync(p) ? p : null;
}

export function deleteUpload(id: string) {
  const p = uploadPath(id);
  if (p) rmSync(p, { force: true });
}

function purgeOld() {
  for (const f of readdirSync(DIR)) {
    const p = join(DIR, f);
    try {
      if (Date.now() - statSync(p).mtimeMs > MAX_AGE_MS) rmSync(p, { force: true });
    } catch {
      /* déjà supprimé */
    }
  }
}
