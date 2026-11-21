import { useCallback, useEffect, useRef, useState } from 'react';
import type { AdaptPhase, AdaptResult, AdaptSource, ClientMessage, Language, ReasoningEffort, RunMode, RunStatus, ServerMessage } from '@algoviz/shared';
import type { Player } from './player';

export interface ConsoleLine {
  stream: 'stdout' | 'stderr' | 'system';
  text: string;
}

const MAX_CONSOLE_CHARS = 200_000;
const MAX_ADAPT_LOG = 400;

export interface AdaptState {
  phase: AdaptPhase;
  detail: string;
  attempt?: number;
  maxAttempts?: number;
  log: string[];
  result: AdaptResult | null;
  startedAt: number;
}

export const ADAPT_ACTIVE: AdaptPhase[] = ['preparing', 'fetching', 'adapting', 'testing', 'repairing'];

export function useRunner(player: Player) {
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState<RunStatus>('idle');
  const [statusDetail, setStatusDetail] = useState('');
  const [consoleLines, setConsoleLines] = useState<ConsoleLine[]>([]);
  const [eventCount, setEventCount] = useState(0);
  const [degraded, setDegraded] = useState(false);
  const [lastExit, setLastExit] = useState<{ code: number | null; durationMs: number } | null>(null);
  const [adaptState, setAdaptState] = useState<AdaptState | null>(null);

  const appendConsole = useCallback((stream: ConsoleLine['stream'], text: string) => {
    setConsoleLines((prev) => {
      const last = prev.at(-1);
      let next: ConsoleLine[];
      if (last && last.stream === stream) next = [...prev.slice(0, -1), { stream, text: last.text + text }];
      else next = [...prev, { stream, text }];
      let total = next.reduce((n, l) => n + l.text.length, 0);
      while (total > MAX_CONSOLE_CHARS && next.length > 1) {
        total -= next[0].text.length;
        next = next.slice(1);
      }
      if (total > MAX_CONSOLE_CHARS) next = [{ stream: next[0].stream, text: next[0].text.slice(-MAX_CONSOLE_CHARS) }];
      return next;
    });
  }, []);

  useEffect(() => {
    let closed = false;
    let retry: ReturnType<typeof setTimeout>;
    const connect = () => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${location.host}/ws`);
      wsRef.current = ws;
      ws.onopen = () => setConnected(true);
      ws.onclose = () => {
        setConnected(false);
        // Le backend annule l'adaptation quand la connexion tombe.
        setAdaptState((a) => (a && ADAPT_ACTIVE.includes(a.phase) ? { ...a, phase: 'failed', detail: 'Connexion au backend perdue' } : a));
        if (!closed) retry = setTimeout(connect, 1500);
      };
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data) as ServerMessage;
        switch (msg.type) {
          case 'status':
            setStatus(msg.status);
            setStatusDetail(msg.detail ?? '');
            if (msg.status === 'error' && msg.detail) appendConsole('stderr', msg.detail + '\n');
            break;
          case 'events':
            player.push(msg.events);
            break;
          case 'output':
            appendConsole(msg.stream, msg.text);
            break;
          case 'stats':
            setEventCount(msg.eventCount);
            setDegraded(msg.degraded);
            break;
          case 'exit':
            setEventCount(msg.eventCount);
            setLastExit({ code: msg.code, durationMs: msg.durationMs });
            break;
          case 'adapt-status':
            setAdaptState((a) =>
              a && {
                ...a,
                phase: msg.phase,
                detail: msg.detail ?? '',
                attempt: msg.attempt ?? a.attempt,
                maxAttempts: msg.maxAttempts ?? a.maxAttempts,
                log: msg.phase === 'failed' && msg.detail ? [...a.log, `✗ ${msg.detail}`] : a.log,
              },
            );
            break;
          case 'adapt-log':
            setAdaptState((a) => a && { ...a, log: [...a.log, ...msg.text.replace(/\n$/, '').split('\n')].slice(-MAX_ADAPT_LOG) });
            break;
          case 'adapt-result':
            setAdaptState((a) => a && { ...a, result: msg.result });
            break;
        }
      };
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      wsRef.current?.close();
    };
  }, [player, appendConsole]);

  const send = useCallback((m: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
  }, []);

  const run = useCallback(
    (language: Language, code: string, mode: RunMode, vizEnabled: boolean) => {
      player.reset();
      setConsoleLines([]);
      setEventCount(0);
      setDegraded(false);
      setLastExit(null);
      send({ type: 'viz', enabled: vizEnabled });
      send({ type: 'run', language, code, mode });
    },
    [player, send],
  );

  const adapt = useCallback(
    (source: AdaptSource, model: string | null, effort: ReasoningEffort | null) => {
      setAdaptState({ phase: 'preparing', detail: 'Envoi de la demande', log: [], result: null, startedAt: Date.now() });
      send({ type: 'adapt', source, model, effort });
    },
    [send],
  );

  return {
    connected,
    adaptState,
    adapt,
    cancelAdapt: () => send({ type: 'adapt-cancel' }),
    resetAdapt: () => setAdaptState(null),
    status,
    statusDetail,
    consoleLines,
    eventCount,
    degraded,
    lastExit,
    run,
    stop: () => send({ type: 'stop' }),
    pause: () => send({ type: 'pause' }),
    resume: () => send({ type: 'resume' }),
    setViz: (enabled: boolean) => send({ type: 'viz', enabled }),
    clearConsole: () => setConsoleLines([]),
  };
}
