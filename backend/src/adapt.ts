import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import type { AdaptPhase, AdaptResult, AdaptSource, Language, ReasoningEffort, ServerMessage } from '@algoviz/shared';
import { createProject } from './projects';
import { ADAPTER_DIR, billing, claudeConfigured, claudeCredentialEnv, ensureAdapterImage } from './claude';
import { docker, RUNNERS_DIR } from './docker';
import { LANGUAGES } from './languages';
import { testRun, type TestRunResult } from './testRun';
import { deleteUpload, uploadPath } from './uploads';

/** Nombre total d'essais du programme produit (1er jet + réparations). */
const MAX_ATTEMPTS = Number(process.env.ALGOVIZ_ADAPT_ATTEMPTS ?? 3);
/** Durée max d'un tour de l'agent (lecture du projet + écriture). */
const AGENT_TIMEOUT_MS = Number(process.env.ALGOVIZ_ADAPT_TIMEOUT_MS ?? 20 * 60_000);
/** Le programme adapté doit tenir en moins de temps qu'une vraie exécution. */
const TEST_TIMEOUT_MS = 60_000;
const MAX_REPO_MB = 200;
const MAX_CODE_SIZE = 512 * 1024;
const MAX_EVENTS = 300_000;
const EXAMPLES_FILE = resolve(ADAPTER_DIR, '../frontend/src/examples.ts');

const EXT_TO_LANG: Record<string, Language> = { py: 'python', cpp: 'cpp', go: 'go', rs: 'rust', js: 'javascript' };

class Cancelled extends Error {}

interface AgentTurn {
  sessionId: string | null;
  costUsd: number | null;
  isError: boolean;
  result: string;
}

/**
 * Une adaptation : récupère le projet, demande à Claude Code (dans un conteneur jetable) de le
 * réécrire en un programme AlgoViz, l'exécute dans le runner isolé et renvoie les erreurs à
 * l'agent jusqu'à ce que le programme compile, se termine et émette des événements viz.
 */
export class Adaptation {
  private readonly abort = new AbortController();
  private readonly container = `algoviz-adapt-${randomUUID().slice(0, 12)}`;
  private readonly startedAt = Date.now();
  private cloneDir: string | null = null;
  private costUsd = 0;
  private costKnown = false;

  constructor(
    private readonly source: AdaptSource,
    private readonly model: string | null,
    private readonly effort: ReasoningEffort | null,
    private readonly send: (msg: ServerMessage) => void,
  ) {}

  cancel() {
    this.abort.abort();
  }

  get cancelled() {
    return this.abort.signal.aborted;
  }

  async run() {
    try {
      await this.execute();
    } catch (e) {
      if (e instanceof Cancelled || this.cancelled) this.phase('cancelled', 'Adaptation annulée');
      else this.phase('failed', (e as Error).message);
    } finally {
      await this.cleanup();
    }
  }

  private phase(phase: AdaptPhase, detail?: string, attempt?: number) {
    this.send({ type: 'adapt-status', phase, detail, attempt, maxAttempts: MAX_ATTEMPTS });
  }

  private log(text: string) {
    this.send({ type: 'adapt-log', text: text.endsWith('\n') ? text : text + '\n' });
  }

  private check() {
    if (this.cancelled) throw new Cancelled();
  }

  private async execute() {
    if (!claudeConfigured()) throw new Error('Claude n’est pas configuré : définissez CLAUDE_CODE_OAUTH_TOKEN (ou ANTHROPIC_API_KEY) dans le fichier .env.');

    this.phase('preparing', "Préparation de l'adaptateur");
    const image = await ensureAdapterImage((l) => this.log(l));
    this.check();
    await this.startContainer(image);

    this.phase('fetching', this.source.kind === 'git' ? `Récupération de ${this.source.url}` : `Extraction de ${this.source.name ?? "l'archive"}`);
    await this.fetchProject();
    await this.copyAlgoVizMaterial();
    this.check();

    this.phase('adapting', 'Claude lit le projet et écrit la version AlgoViz', 1);
    let turn = await this.agent(this.initialPrompt(), null);
    let out = await this.readOutput(turn);

    for (let attempt = 1; ; attempt++) {
      this.phase('testing', `Essai ${attempt}/${MAX_ATTEMPTS} : compilation et exécution (${LANGUAGES[out.language].label})`, attempt);
      const test = await testRun(out.language, out.code, { timeoutMs: TEST_TIMEOUT_MS, onLog: (l) => this.log(l), signal: this.abort.signal });
      this.check();
      const problem = this.diagnose(test, out.code);
      if (!problem) {
        this.log(`✓ Essai ${attempt} réussi : ${test.eventCount.toLocaleString('fr')} événements en ${(test.durationMs / 1000).toFixed(1)} s.`);
        return this.finish(true, out, attempt);
      }
      this.log(`✗ Essai ${attempt} : ${problem.short}`);
      if (attempt >= MAX_ATTEMPTS || !turn.sessionId) {
        this.log('Nombre maximal d’essais atteint : le code est chargé tel quel dans l’éditeur.');
        return this.finish(false, out, attempt);
      }
      this.phase('repairing', `Claude corrige : ${problem.short}`, attempt + 1);
      turn = await this.agent(problem.feedback, turn.sessionId);
      out = await this.readOutput(turn);
    }
  }

  private finish(ok: boolean, out: { language: Language; code: string; title: string; summary: string }, attempts: number) {
    // Enregistré tout de suite : une adaptation coûte du temps et des tokens, elle ne doit pas se perdre.
    let projectId: string | null = null;
    try {
      const source = this.source.kind === 'git' ? this.source.url : (this.source.name ?? 'archive .zip');
      projectId = createProject({ ...out, source }).id;
      this.log(`Enregistré dans Mes projets (projects/${projectId}.json).`);
    } catch (e) {
      this.log(`Enregistrement du projet impossible : ${(e as Error).message}`);
    }
    const result: AdaptResult = {
      projectId,
      ok,
      ...out,
      attempts,
      durationMs: Date.now() - this.startedAt,
      costUsd: billing() === 'api' && this.costKnown ? Math.round(this.costUsd * 10_000) / 10_000 : null,
    };
    this.send({ type: 'adapt-result', result });
    this.phase('done', ok ? 'Programme prêt' : 'Programme livré sans test réussi');
  }

  /* --------------------------------- Conteneur --------------------------------- */

  private async startContainer(image: string) {
    const cred = claudeCredentialEnv();
    const args = [
      'run', '-d',
      '--name', this.container,
      '--label', 'algoviz=1',
      '--memory', '2g',
      '--pids-limit', '512',
      '--cap-drop', 'ALL',
      '--security-opt', 'no-new-privileges',
    ];
    for (const k of Object.keys(cred)) args.push('-e', k);
    args.push(image);
    const r = await docker(args, cred);
    if (r.code !== 0) throw new Error(`Impossible de démarrer le conteneur de l'adaptateur : ${r.stderr.trim()}`);
  }

  private async exec(cmd: string[], user?: string) {
    const r = await docker(['exec', ...(user ? ['-u', user] : []), this.container, ...cmd]);
    this.check();
    return r;
  }

  private async cleanup() {
    await docker(['rm', '-f', this.container]);
    if (this.cloneDir) rmSync(this.cloneDir, { recursive: true, force: true });
    if (this.source.kind === 'upload') deleteUpload(this.source.id);
  }

  /* ------------------------------ Récupération ------------------------------ */

  private async fetchProject() {
    if (this.source.kind === 'upload') {
      const zip = uploadPath(this.source.id);
      if (!zip) throw new Error('Archive introuvable ou expirée : renvoyez le fichier.');
      let r = await docker(['cp', zip, `${this.container}:/tmp/project.zip`]);
      if (r.code !== 0) throw new Error(`Copie de l'archive impossible : ${r.stderr.trim()}`);
      // L'extraction se fait dans le conteneur jetable : une archive piégée (chemins en ../) n'y touche rien d'important.
      r = await this.exec(['sh', '-c', 'unzip -q -o /tmp/project.zip -d /workspace/repo']);
      if (r.code !== 0) throw new Error(`Extraction de l'archive impossible : ${(r.stderr || r.stdout).trim().slice(0, 500)}`);
    } else {
      const url = normalizeGitUrl(this.source.url);
      // Clonage sur l'hôte : il profite des identifiants git de l'utilisateur (repos privés).
      // Aucun code du repo n'est exécuté (pas de hooks clonés, pas de sous-modules).
      this.cloneDir = mkdtempSync(join(tmpdir(), 'algoviz-clone-'));
      const dest = join(this.cloneDir, 'repo');
      this.log(`git clone --depth 1 ${url}`);
      const r = await run('git', ['-c', 'protocol.file.allow=never', '-c', 'core.symlinks=false', 'clone', '--depth', '1', '--single-branch', '--no-tags', '--', url, dest], {
        timeoutMs: 180_000,
        signal: this.abort.signal,
        env: { GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: 'echo', GIT_LFS_SKIP_SMUDGE: '1' },
      });
      this.check();
      if (r.code !== 0) throw new Error(`git clone a échoué : ${r.stderr.trim().split('\n').slice(-3).join(' ')}`);
      rmSync(join(dest, '.git'), { recursive: true, force: true });
      const du = await run('du', ['-sk', dest], { timeoutMs: 60_000, signal: this.abort.signal });
      const mb = Number(du.stdout.split(/\s/)[0]) / 1024;
      if (mb > MAX_REPO_MB) throw new Error(`Repo trop volumineux (${Math.round(mb)} Mo, max ${MAX_REPO_MB} Mo).`);
      const cp = await docker(['cp', `${dest}/.`, `${this.container}:/workspace/repo`]);
      if (cp.code !== 0) throw new Error(`Copie du repo impossible : ${cp.stderr.trim()}`);
    }
    const count = await this.exec(['sh', '-c', 'find /workspace/repo -type f | wc -l']);
    this.log(`${count.stdout.trim()} fichiers dans le projet.`);
  }

  /** Bibliothèques viz, exemples et consignes : toujours la version courante du dépôt AlgoViz. */
  private async copyAlgoVizMaterial() {
    for (const [from, to] of [
      [`${RUNNERS_DIR}/.`, '/workspace/algoviz/runners'],
      [EXAMPLES_FILE, '/workspace/algoviz/examples.ts'],
      [join(ADAPTER_DIR, 'GUIDE.md'), '/workspace/algoviz/GUIDE.md'],
    ]) {
      const r = await docker(['cp', from, `${this.container}:${to}`]);
      if (r.code !== 0) throw new Error(`Copie de ${from} impossible : ${r.stderr.trim()}`);
    }
  }

  /* ---------------------------------- Agent ---------------------------------- */

  private initialPrompt(): string {
    const origin = this.source.kind === 'git' ? `the git repository ${this.source.url}` : `the uploaded archive ${this.source.name ?? ''}`.trim();
    return [
      `The project in /workspace/repo comes from ${origin}.`,
      'Read /workspace/algoviz/GUIDE.md first and follow it exactly: adapt this project into one self-contained AlgoViz program,',
      'written to /workspace/out/main.<ext>, plus /workspace/out/info.json.',
      'When both files are written, reply with one short French sentence summarizing what you did.',
    ].join(' ');
  }

  private async agent(prompt: string, resume: string | null): Promise<AgentTurn> {
    const args = [
      'exec', this.container,
      'claude', '-p', prompt,
      '--output-format', 'stream-json', '--verbose',
      // Outils de fichiers uniquement : sans shell ni web, un repo piégé ne peut pas faire fuiter le token.
      '--tools', 'Read,Glob,Grep,Write,Edit',
      '--dangerously-skip-permissions',
    ];
    if (this.model) args.push('--model', this.model);
    if (this.effort) args.push('--effort', this.effort);
    if (resume) args.push('--resume', resume);

    const child = spawn('docker', args);
    const turn: AgentTurn = { sessionId: resume, costUsd: null, isError: false, result: '' };
    let gotResult = false;
    let stderr = '';
    const kill = () => child.kill('SIGKILL');
    const timer = setTimeout(kill, AGENT_TIMEOUT_MS);
    this.abort.signal.addEventListener('abort', kill, { once: true });

    createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', (line) => {
      let msg: StreamMessage;
      try {
        msg = JSON.parse(line);
      } catch {
        return;
      }
      if (msg.type === 'system' && msg.subtype === 'init') {
        if (msg.session_id) turn.sessionId = msg.session_id;
        if (!resume && msg.model) this.log(`Modèle : ${msg.model}${this.effort ? ` · effort ${this.effort}` : ''}`);
      } else if (msg.type === 'assistant') {
        for (const block of msg.message?.content ?? []) {
          if (block.type === 'tool_use') this.log(`→ ${describeTool(block.name, block.input)}`);
          else if (block.type === 'text' && block.text?.trim()) this.log(block.text.trim().slice(0, 600));
        }
      } else if (msg.type === 'result') {
        gotResult = true;
        if (msg.session_id) turn.sessionId = msg.session_id;
        turn.isError = !!msg.is_error;
        turn.result = typeof msg.result === 'string' ? msg.result : '';
        if (typeof msg.total_cost_usd === 'number') {
          turn.costUsd = msg.total_cost_usd;
          this.costUsd += msg.total_cost_usd;
          this.costKnown = true;
        }
      }
    });
    child.stderr.on('data', (b: Buffer) => {
      stderr = (stderr + b.toString()).slice(-4000);
    });
    const code = await new Promise<number | null>((res) => {
      child.on('error', () => res(null));
      child.on('close', res);
    });
    clearTimeout(timer);
    this.abort.signal.removeEventListener('abort', kill);
    this.check();
    if (!gotResult) {
      const why = stderr.trim().split('\n').slice(-4).join(' ') || `code ${code}`;
      throw new Error(code === null ? `L'agent a dépassé le temps maximal (${AGENT_TIMEOUT_MS / 60_000} min).` : `Claude Code s'est arrêté sans résultat : ${why}`);
    }
    if (turn.isError) throw new Error(`Claude Code a signalé une erreur : ${turn.result.slice(0, 500) || stderr.trim().slice(-500)}`);
    return turn;
  }

  /** Lit main.<ext> et info.json écrits par l'agent. */
  private async readOutput(turn: AgentTurn): Promise<{ language: Language; code: string; title: string; summary: string }> {
    const ls = await this.exec(['ls', '-1', '/workspace/out']);
    const mains = ls.stdout.split('\n').filter((f) => /^main\.(py|cpp|go|rs|js)$/.test(f));
    if (mains.length !== 1) {
      throw new Error(mains.length ? `L'agent a écrit plusieurs programmes (${mains.join(', ')}).` : `L'agent n'a pas écrit /workspace/out/main.<ext>.${turn.result ? ` Sa réponse : ${turn.result.slice(0, 400)}` : ''}`);
    }
    const file = mains[0];
    const language = EXT_TO_LANG[file.split('.')[1]];
    const code = (await this.exec(['cat', `/workspace/out/${file}`])).stdout;
    let title = 'Projet adapté';
    let summary = turn.result.trim();
    const info = await this.exec(['cat', '/workspace/out/info.json']);
    if (info.code === 0) {
      try {
        const j = JSON.parse(info.stdout) as { title?: unknown; summary?: unknown };
        if (typeof j.title === 'string' && j.title.trim()) title = j.title.trim().slice(0, 120);
        if (typeof j.summary === 'string' && j.summary.trim()) summary = j.summary.trim().slice(0, 2000);
      } catch {
        /* info.json invalide : on garde la réponse finale de l'agent */
      }
    }
    return { language, code, title, summary };
  }

  /** null = test réussi ; sinon un résumé pour l'interface et le message de correction pour l'agent. */
  private diagnose(t: TestRunResult, code: string): { short: string; feedback: string } | null {
    const out = (label: string, s: string) => (s.trim() ? `\n\n${label}:\n\`\`\`\n${s.trim()}\n\`\`\`` : '');
    const both = out('stderr', t.stderrTail) + out('stdout (non-viz lines)', t.stdoutTail);
    const fix = '\n\nFix /workspace/out/main.<ext> in place (keep the same file name; update info.json if needed), following /workspace/algoviz/GUIDE.md. Reply with one short French sentence.';
    if (code.length > MAX_CODE_SIZE) return { short: 'fichier trop volumineux', feedback: `The program is ${Math.round(code.length / 1024)} KB; the limit is ${MAX_CODE_SIZE / 1024} KB. Embed a smaller input or remove unused code.${fix}` };
    if (t.timedOut) return { short: `plus de ${TEST_TIMEOUT_MS / 1000} s d'exécution`, feedback: `The program did not finish within ${TEST_TIMEOUT_MS / 1000} seconds (it must finish in under ~20 s on 1 CPU). It emitted ${t.eventCount} viz events before being killed. Use a smaller input, lower time budgets / iteration counts, and avoid emitting events in hot loops.${both}${fix}` };
    if (!t.started) return { short: 'erreur de compilation', feedback: `The program failed to compile.${both}${fix}` };
    if (t.exitCode !== 0) return { short: `arrêt avec le code ${t.exitCode}`, feedback: `The program crashed or exited with code ${t.exitCode} (it must exit with code 0).${both}${fix}` };
    if (t.eventCount === 0) return { short: 'aucun événement viz', feedback: `The program ran but emitted no viz events${t.invalidEvents ? ` (${t.invalidEvents} malformed @@VIZ@@ lines)` : ''}. Call the viz library (see /workspace/algoviz/runners/) so AlgoViz can animate the algorithm.${both}${fix}` };
    if (t.eventCount > MAX_EVENTS) return { short: `trop d'événements (${t.eventCount.toLocaleString('fr')})`, feedback: `The program emitted ${t.eventCount} viz events; keep it under ~50,000 so the replay stays readable: sample hot loops or report only meaningful changes.${fix}` };
    return null;
  }
}

/* ---------------------------------- Utilitaires ---------------------------------- */

interface StreamMessage {
  type?: string;
  subtype?: string;
  session_id?: string;
  model?: string;
  is_error?: boolean;
  result?: unknown;
  total_cost_usd?: number;
  message?: { content?: { type: string; name?: string; input?: Record<string, unknown>; text?: string }[] };
}

function describeTool(name = '?', input: Record<string, unknown> = {}): string {
  const s = (k: string) => (typeof input[k] === 'string' ? String(input[k]) : '');
  const short = (p: string) => p.replace(/^\/workspace\/(repo\/)?/, '');
  switch (name) {
    case 'Read':
      return `lit ${short(s('file_path'))}`;
    case 'Write':
      return `écrit ${short(s('file_path'))}`;
    case 'Edit':
      return `modifie ${short(s('file_path'))}`;
    case 'Glob':
      return `cherche les fichiers ${s('pattern')}`;
    case 'Grep':
      return `cherche « ${s('pattern')} »${s('path') ? ` dans ${short(s('path'))}` : ''}`;
    default:
      return name;
  }
}

/**
 * Accepte https://hôte/chemin, git@hôte:chemin ou owner/repo (GitHub). Les liens GitHub vers
 * un dossier ou un fichier (…/tree/main/src) sont ramenés au repo.
 */
export function normalizeGitUrl(input: string): string {
  const s = input.trim();
  if (/^[\w.-]+\/[\w.-]+$/.test(s)) return `https://github.com/${s}`;
  if (/^git@[\w.-]+:[\w./~-]+$/.test(s)) return s;
  if (/^https:\/\/\S+$/.test(s)) {
    const u = new URL(s);
    if (u.username || u.password) throw new Error("N'incluez pas d'identifiants dans l'URL : git utilise ceux configurés sur cette machine.");
    let path = u.pathname.replace(/\/+$/, '');
    if (u.hostname === 'github.com') path = path.split('/').slice(0, 3).join('/');
    return `${u.origin}${path}`;
  }
  throw new Error('URL non prise en charge : utilisez https://…, git@hôte:chemin ou owner/repo.');
}

function run(
  cmd: string,
  args: string[],
  opts: { timeoutMs: number; signal: AbortSignal; env?: Record<string, string> },
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((res) => {
    execFile(cmd, args, { timeout: opts.timeoutMs, signal: opts.signal, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, ...opts.env } }, (err, stdout, stderr) => {
      res({ code: err ? 1 : 0, stdout: String(stdout), stderr: String(stderr || (err ? err.message : '')) });
    });
  });
}
