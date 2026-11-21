import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import { isVizEvent, PHASE_PREFIX, VIZ_PREFIX, type Language } from '@algoviz/shared';
import { docker, ensureImage, runArgs } from './docker';

export interface TestRunResult {
  exitCode: number | null;
  timedOut: boolean;
  /** false = échec avant l'exécution (compilation). */
  started: boolean;
  eventCount: number;
  invalidEvents: number;
  stdoutTail: string;
  stderrTail: string;
  durationMs: number;
}

const TAIL = 6000;
const tail = (s: string) => (s.length > TAIL ? '…' + s.slice(-TAIL) : s);

/**
 * Exécute le code dans le runner du langage, avec les mêmes limites qu'une vraie exécution,
 * sans rien transmettre au navigateur : on compte seulement les événements et on garde la fin
 * des sorties pour les renvoyer à l'IA en cas d'échec.
 */
export async function testRun(
  language: Language,
  code: string,
  opts: { timeoutMs: number; onLog: (l: string) => void; signal: AbortSignal },
): Promise<TestRunResult> {
  const image = await ensureImage(language, opts.onLog);
  const name = `algoviz-test-${randomUUID().slice(0, 12)}`;
  const started = Date.now();
  const child = spawn('docker', runArgs(name, image, { VIZ_MODE: 'manual' }));
  let stdout = '';
  let stderr = '';
  let eventCount = 0;
  let invalidEvents = 0;
  let running = false;
  let timedOut = false;

  const kill = () => {
    void docker(['rm', '-f', name]);
    child.kill('SIGKILL');
  };
  const timer = setTimeout(() => {
    timedOut = true;
    kill();
  }, opts.timeoutMs);
  opts.signal.addEventListener('abort', kill, { once: true });

  child.stdin.on('error', () => {});
  child.stdin.end(code);
  createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', (line) => {
    if (line.startsWith(VIZ_PREFIX)) {
      try {
        if (isVizEvent(JSON.parse(line.slice(VIZ_PREFIX.length)))) eventCount++;
        else invalidEvents++;
      } catch {
        invalidEvents++;
      }
    } else if (line.startsWith(PHASE_PREFIX)) {
      running = true;
    } else if (stdout.length < 4 * TAIL) {
      stdout += line + '\n';
    } else {
      stdout = stdout.slice(-TAIL) + line + '\n';
    }
  });
  child.stderr.on('data', (b: Buffer) => {
    stderr = (stderr + b.toString()).slice(-4 * TAIL);
  });

  const exitCode = await new Promise<number | null>((res) => {
    child.on('error', () => res(null));
    child.on('close', (c) => res(c));
  });
  clearTimeout(timer);
  opts.signal.removeEventListener('abort', kill);
  return {
    exitCode: timedOut ? null : exitCode,
    timedOut,
    started: running,
    eventCount,
    invalidEvents,
    stdoutTail: tail(stdout),
    stderrTail: tail(stderr),
    durationMs: Date.now() - started,
  };
}
