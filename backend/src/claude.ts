import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REASONING_EFFORTS, type AiModel, type AiStatus, type ReasoningEffort } from '@algoviz/shared';
import { docker, ensureImageFromDir } from './docker';

const here = dirname(fileURLToPath(import.meta.url));
export const ADAPTER_DIR = resolve(here, '../../adapter');
const MODELS_TTL_MS = 60 * 60 * 1000;

/** Configuration lue dans l'environnement (ou le fichier .env à la racine). */
export const CLAUDE = {
  oauthToken: process.env.CLAUDE_CODE_OAUTH_TOKEN?.trim() ?? '',
  apiKey: process.env.ANTHROPIC_API_KEY?.trim() ?? '',
  model: process.env.CLAUDE_CODE_MODEL?.trim() || null,
  effort: parseEffort(process.env.CLAUDE_CODE_REASONING_EFFORT),
};

function parseEffort(v: string | undefined): ReasoningEffort | null {
  const e = v?.trim();
  return e && (REASONING_EFFORTS as readonly string[]).includes(e) ? (e as ReasoningEffort) : null;
}

export function claudeConfigured(): boolean {
  return !!(CLAUDE.oauthToken || CLAUDE.apiKey);
}

/**
 * Exactement un identifiant : la CLI préfère ANTHROPIC_API_KEY quand les deux sont présents,
 * ce qui facturerait l'API au lieu d'utiliser l'abonnement.
 */
export function claudeCredentialEnv(): Record<string, string> {
  return CLAUDE.oauthToken ? { CLAUDE_CODE_OAUTH_TOKEN: CLAUDE.oauthToken } : { ANTHROPIC_API_KEY: CLAUDE.apiKey };
}

export function billing(): 'subscription' | 'api' {
  return CLAUDE.oauthToken ? 'subscription' : 'api';
}

/** Seul le Dockerfile compte pour le tag : GUIDE.md est copié à chaque adaptation. */
export function adapterImageTag(): string {
  const h = createHash('sha256').update(readFileSync(join(ADAPTER_DIR, 'Dockerfile'))).digest('hex');
  return `algoviz-adapter:${h.slice(0, 12)}`;
}

export function ensureAdapterImage(onLog: (line: string) => void): Promise<string> {
  return ensureImageFromDir(adapterImageTag(), ADAPTER_DIR, "l'adaptateur IA (Claude Code)", onLog);
}

/* ------------------------------ Liste des modèles ------------------------------ */

let cache: { at: number; models: AiModel[] } | null = null;
let inflight: Promise<AiModel[]> | null = null;

/** Modèles disponibles pour le compte configuré, en cache une heure. */
export async function aiStatus(refresh = false): Promise<AiStatus> {
  const base = { defaultModel: CLAUDE.model, defaultEffort: CLAUDE.effort };
  if (!claudeConfigured()) return { configured: false, billing: null, models: [], ...base };
  if (cache && !refresh && Date.now() - cache.at < MODELS_TTL_MS) return { configured: true, billing: billing(), models: cache.models, ...base };
  try {
    inflight ??= fetchModels().finally(() => (inflight = null));
    const models = await inflight;
    cache = { at: Date.now(), models };
    return { configured: true, billing: billing(), models, ...base };
  } catch (e) {
    return { configured: true, billing: billing(), models: cache?.models ?? [], error: (e as Error).message, ...base };
  }
}

/**
 * Envoie la poignée de main `initialize` du SDK de la CLI : sa réponse liste les modèles que le
 * compte peut choisir dans /model. Aucun modèle n'est appelé, donc rien n'est consommé.
 */
async function fetchModels(): Promise<AiModel[]> {
  const image = await ensureAdapterImage(() => {});
  const init = JSON.stringify({ type: 'control_request', request_id: 'models', request: { subtype: 'initialize' } });
  const args = ['run', '--rm', '--label', 'algoviz=1', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges'];
  const cred = claudeCredentialEnv();
  for (const k of Object.keys(cred)) args.push('-e', k);
  args.push(image, 'sh', '-c', `printf '%s\\n' '${init}' | timeout 60 claude -p --input-format stream-json --output-format stream-json --verbose`);
  const r = await docker(args, cred);
  return parseClaudeModels(r.stdout, r.stderr);
}

interface ClaudeModelInfo {
  value?: string;
  displayName?: string;
  description?: string;
  supportsEffort?: boolean;
  supportedEffortLevels?: string[];
}

/** Extrait la liste des modèles de la réponse stream-json à la requête `initialize`. */
export function parseClaudeModels(stdout: string, stderr = ''): AiModel[] {
  for (const line of stdout.split('\n')) {
    if (!line.includes('"control_response"')) continue;
    let msg: { type?: string; response?: { subtype?: string; error?: string; response?: { models?: ClaudeModelInfo[] } } };
    try {
      msg = JSON.parse(line);
    } catch {
      continue;
    }
    if (msg.type !== 'control_response') continue;
    if (msg.response?.subtype === 'error') throw new Error(msg.response.error || 'Claude Code a refusé la requête');
    const models = (msg.response?.response?.models ?? [])
      .filter((m): m is ClaudeModelInfo & { value: string } => typeof m.value === 'string' && m.value !== '')
      .map((m) => ({
        value: m.value,
        label: m.displayName || m.value,
        ...(m.description ? { description: m.description } : {}),
        efforts:
          m.supportsEffort === false
            ? []
            : Array.isArray(m.supportedEffortLevels)
              ? REASONING_EFFORTS.filter((e) => m.supportedEffortLevels!.includes(e))
              : [...REASONING_EFFORTS],
      }));
    if (models.length) return models;
  }
  const hint = stderr.trim().split('\n').slice(-3).join(' ');
  throw new Error(`Claude Code n'a pas renvoyé de modèles (le token ou la clé est-il valide ?)${hint ? ` : ${hint}` : ''}`);
}
