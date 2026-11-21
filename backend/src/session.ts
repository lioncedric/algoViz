import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import type { WebSocket } from 'ws';
import {
  applyEvent,
  emptyState,
  isVizEvent,
  PHASE_PREFIX,
  REASONING_EFFORTS,
  VIZ_PREFIX,
  type ClientMessage,
  type Language,
  type RunMode,
  type RunStatus,
  type ServerMessage,
  type VizEvent,
  type VizState,
} from '@algoviz/shared';
import { Adaptation } from './adapt';
import { docker, ensureImage, LIMITS, runArgs } from './docker';
import { isLanguage, LANGUAGES } from './languages';

/** Nombre max d'événements détaillés envoyés au navigateur par exécution. Au-delà : instantanés périodiques. */
const MAX_DETAILED_EVENTS = Number(process.env.ALGOVIZ_MAX_EVENTS ?? 300_000);
/** Si le WebSocket accumule plus que ça en attente, on passe temporairement en mode instantanés. */
const MAX_WS_BUFFER = 8 * 1024 * 1024;
const FLUSH_MS = 33;
const SNAPSHOT_MS = 250;
const MAX_CODE_SIZE = 512 * 1024;

interface Run {
  name: string;
  child: ChildProcessWithoutNullStreams;
  startedAt: number;
  state: VizState;
  eventCount: number;
  sentDetailed: number;
  pending: VizEvent[];
  dirty: boolean;
  lastSnapshot: number;
  paused: boolean;
  timeout: NodeJS.Timeout;
  stopped: boolean;
  closed: Promise<void>;
  lastStatsCount: number;
}

/** Une session = une connexion WebSocket = au plus une exécution à la fois. */
export class Session {
  private run: Run | null = null;
  private vizEnabled = true;
  private flushTimer: NodeJS.Timeout;
  private starting = false;
  private adaptation: Adaptation | null = null;

  constructor(private ws: WebSocket) {
    this.flushTimer = setInterval(() => this.run && this.flush(this.run), FLUSH_MS);
    ws.on('message', (data) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }
      this.handle(msg).catch((e) => this.system(`Erreur interne : ${(e as Error).message}`));
    });
    ws.on('close', () => {
      clearInterval(this.flushTimer);
      this.adaptation?.cancel();
      void this.stop();
    });
  }

  private send(msg: ServerMessage) {
    if (this.ws.readyState === this.ws.OPEN) this.ws.send(JSON.stringify(msg));
  }
  private status(status: RunStatus, detail?: string) {
    this.send({ type: 'status', status, detail });
  }
  private system(text: string) {
    this.send({ type: 'output', stream: 'system', text: text.endsWith('\n') ? text : text + '\n' });
  }

  private async handle(msg: ClientMessage) {
    switch (msg.type) {
      case 'run':
        return this.start(msg.language, msg.code, msg.mode);
      case 'stop':
        return this.stop();
      case 'pause':
        return this.setPaused(true);
      case 'resume':
        return this.setPaused(false);
      case 'viz':
        this.vizEnabled = !!msg.enabled;
        if (this.vizEnabled && this.run) {
          // Reprise de l'affichage : on envoie l'état courant d'un coup.
          this.run.pending = [];
          this.run.dirty = false;
          this.send({ type: 'events', events: [{ t: 'snapshot', state: this.run.state }] });
        }
        return;
      case 'adapt':
        return this.adapt(msg);
      case 'adapt-cancel':
        this.adaptation?.cancel();
        return;
    }
  }

  private async adapt(msg: Extract<ClientMessage, { type: 'adapt' }>) {
    if (this.adaptation) return this.send({ type: 'adapt-status', phase: 'failed', detail: 'Une adaptation est déjà en cours.' });
    const src = msg.source;
    const valid =
      (src?.kind === 'git' && typeof src.url === 'string' && src.url.length < 500) ||
      (src?.kind === 'upload' && typeof src.id === 'string');
    if (!valid) return this.send({ type: 'adapt-status', phase: 'failed', detail: 'Source invalide.' });
    const model = typeof msg.model === 'string' && /^[\w.\[\]:-]{1,100}$/.test(msg.model) ? msg.model : null;
    const effort = msg.effort && (REASONING_EFFORTS as readonly string[]).includes(msg.effort) ? msg.effort : null;
    const adaptation = new Adaptation(src, model, effort, (m) => this.send(m));
    this.adaptation = adaptation;
    try {
      await adaptation.run();
    } finally {
      if (this.adaptation === adaptation) this.adaptation = null;
    }
  }

  private async start(language: Language, code: string, mode: RunMode) {
    if (this.starting) return;
    if (!isLanguage(language)) return this.status('error', `Langage inconnu : ${String(language)}`);
    if (typeof code !== 'string' || code.length > MAX_CODE_SIZE) return this.status('error', 'Code absent ou trop volumineux (512 Ko max).');
    this.starting = true;
    try {
      await this.stop();
      this.status('building', `Préparation de l'image ${LANGUAGES[language].label}`);
      let image: string;
      try {
        image = await ensureImage(language, (l) => this.system(l));
      } catch (e) {
        this.status('error', (e as Error).message);
        return;
      }
      if (this.ws.readyState !== this.ws.OPEN) return;

      const name = `algoviz-${randomUUID().slice(0, 12)}`;
      const useAuto = mode === 'auto' && LANGUAGES[language].autoTrace;
      const child = spawn('docker', runArgs(name, image, { VIZ_MODE: useAuto ? 'auto' : 'manual' }));
      let markClosed!: () => void;
      const run: Run = {
        closed: new Promise<void>((r) => (markClosed = r)),
        lastStatsCount: -1,
        name,
        child,
        startedAt: Date.now(),
        state: emptyState(),
        eventCount: 0,
        sentDetailed: 0,
        pending: [],
        dirty: false,
        lastSnapshot: 0,
        paused: false,
        stopped: false,
        timeout: setTimeout(() => {
          this.system(`Temps maximal dépassé (${Math.round(LIMITS.timeoutMs / 1000)} s) : arrêt du conteneur.`);
          void this.stop();
        }, LIMITS.timeoutMs),
      };
      this.run = run;
      this.status('compiling', 'Compilation / démarrage du conteneur');

      child.stdin.on('error', () => {});
      child.stdin.end(code);

      const rl = createInterface({ input: child.stdout, crlfDelay: Infinity });
      let stdoutBuf = '';
      rl.on('line', (line) => {
        if (line.startsWith(VIZ_PREFIX)) {
          let ev: unknown;
          try {
            ev = JSON.parse(line.slice(VIZ_PREFIX.length));
          } catch {
            return;
          }
          if (isVizEvent(ev)) this.onEvent(run, ev);
        } else if (line.startsWith(PHASE_PREFIX)) {
          this.status('running', 'Exécution en cours');
          run.startedAt = Date.now();
        } else {
          stdoutBuf += line + '\n';
          if (stdoutBuf.length > 4096) {
            this.send({ type: 'output', stream: 'stdout', text: stdoutBuf });
            stdoutBuf = '';
          }
        }
      });
      const flushStdout = setInterval(() => {
        if (stdoutBuf) {
          this.send({ type: 'output', stream: 'stdout', text: stdoutBuf });
          stdoutBuf = '';
        }
      }, 100);
      child.stderr.on('data', (b: Buffer) => this.send({ type: 'output', stream: 'stderr', text: b.toString() }));
      child.on('error', (e) => this.status('error', `Impossible de lancer docker : ${e.message}`));
      child.on('close', (code) => {
        clearInterval(flushStdout);
        clearTimeout(run.timeout);
        if (this.run === run) {
          if (stdoutBuf) this.send({ type: 'output', stream: 'stdout', text: stdoutBuf });
          this.flush(run, true);
          const durationMs = Date.now() - run.startedAt;
          this.send({ type: 'exit', code: run.stopped ? null : code, durationMs, eventCount: run.eventCount });
          this.status('exited', run.stopped ? 'Arrêté' : `Terminé (code ${code})`);
          this.run = null;
        }
        markClosed();
      });
    } finally {
      this.starting = false;
    }
  }

  private onEvent(run: Run, ev: VizEvent) {
    run.eventCount++;
    applyEvent(run.state, ev);
    if (this.detailed(run)) {
      run.pending.push(ev);
      run.sentDetailed++;
    } else {
      run.dirty = true;
    }
  }

  /** Doit-on transmettre chaque événement, ou seulement des instantanés ? */
  private detailed(run: Run): boolean {
    return this.vizEnabled && run.sentDetailed < MAX_DETAILED_EVENTS && this.ws.bufferedAmount < MAX_WS_BUFFER;
  }

  private flush(run: Run, final = false) {
    if (run.pending.length) {
      const events = run.pending;
      run.pending = [];
      this.send({ type: 'events', events });
    }
    const now = Date.now();
    if (run.dirty && this.vizEnabled && (final || now - run.lastSnapshot > SNAPSHOT_MS) && this.ws.bufferedAmount < MAX_WS_BUFFER) {
      run.dirty = false;
      run.lastSnapshot = now;
      this.send({ type: 'events', events: [{ t: 'snapshot', state: run.state }] });
    }
    if (final || run.eventCount !== run.lastStatsCount) {
      run.lastStatsCount = run.eventCount;
      this.send({ type: 'stats', eventCount: run.eventCount, degraded: run.sentDetailed >= MAX_DETAILED_EVENTS });
    }
  }

  private async setPaused(paused: boolean) {
    const run = this.run;
    if (!run || run.paused === paused) return;
    // docker pause gèle réellement le processus (cgroup freezer) : l'algorithme s'arrête.
    const r = await docker([paused ? 'pause' : 'unpause', run.name]);
    if (r.code !== 0) {
      this.system(`docker ${paused ? 'pause' : 'unpause'} a échoué : ${r.stderr.trim()}`);
      return;
    }
    run.paused = paused;
    this.status(paused ? 'paused' : 'running', paused ? 'Processus suspendu' : 'Exécution en cours');
  }

  async stop() {
    const run = this.run;
    if (!run || run.stopped) return;
    run.stopped = true;
    if (run.paused) await docker(['unpause', run.name]);
    const r = await docker(['kill', run.name]);
    if (r.code !== 0) {
      // Le conteneur n'existe peut-être pas encore (phase de démarrage) : on tue le client
      // docker et on retire le conteneur dès qu'il apparaît.
      run.child.kill('SIGKILL');
      for (const delay of [500, 2000, 5000]) setTimeout(() => void docker(['rm', '-f', run.name]), delay);
    }
    await Promise.race([run.closed, new Promise((r) => setTimeout(r, 5000))]);
    if (this.run === run) this.run = null;
  }
}
