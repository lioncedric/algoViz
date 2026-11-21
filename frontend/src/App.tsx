import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Language, LanguageInfo, RunMode } from '@algoviz/shared';
import { API, API_INTRO } from './apiHelp';
import { Editor } from './components/Editor';
import { VizPanel } from './components/VizPanel';
import { defaultExample, EXAMPLES } from './examples';
import { Player } from './player';
import { useRunner } from './useRunner';

const FALLBACK_LANGS: LanguageInfo[] = [
  { id: 'python', label: 'Python 3.12', extensions: ['py'], autoTrace: true },
  { id: 'cpp', label: 'C++20 (g++)', extensions: ['cpp', 'cc', 'cxx', 'hpp', 'h'], autoTrace: false },
  { id: 'go', label: 'Go 1.23', extensions: ['go'], autoTrace: false },
  { id: 'rust', label: 'Rust 1.82', extensions: ['rs'], autoTrace: false },
  { id: 'javascript', label: 'JavaScript (Node 22)', extensions: ['js', 'mjs', 'cjs'], autoTrace: false },
];

const STATUS_LABEL: Record<string, string> = {
  idle: 'Prêt',
  building: "Construction de l'image",
  compiling: 'Compilation',
  running: 'En cours',
  paused: 'Suspendu',
  exited: 'Terminé',
  error: 'Erreur',
};

export function App() {
  const player = useMemo(() => new Player(), []);
  useEffect(() => {
    player.start();
    return () => player.dispose();
  }, [player]);
  useSyncExternalStore(player.subscribe, player.getVersion);

  const runner = useRunner(player);
  const [langs, setLangs] = useState<LanguageInfo[]>(FALLBACK_LANGS);
  const [docker, setDocker] = useState<{ ok: boolean; detail: string } | null>(null);
  const first = EXAMPLES[0];
  const [language, setLanguage] = useState<Language>(first.language);
  const [mode, setMode] = useState<RunMode>(first.mode);
  const [code, setCode] = useState(first.code);
  const [exampleId, setExampleId] = useState(first.id);
  const [vizEnabled, setVizEnabled] = useState(true);
  const [tab, setTab] = useState<'console' | 'api'>('console');
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const consoleEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch('/api/languages').then((r) => r.json()).then(setLangs).catch(() => {});
  }, []);
  useEffect(() => {
    if (!runner.connected) return;
    fetch('/api/health').then((r) => r.json()).then((h) => setDocker(h.docker)).catch(() => {});
  }, [runner.connected]);
  useEffect(() => {
    consoleEnd.current?.scrollIntoView({ block: 'nearest' });
  }, [runner.consoleLines]);

  const langInfo = langs.find((l) => l.id === language);
  const active = ['building', 'compiling', 'running', 'paused'].includes(runner.status);

  const loadExample = (id: string) => {
    const ex = EXAMPLES.find((e) => e.id === id);
    if (!ex) return;
    setExampleId(id);
    setLanguage(ex.language);
    setMode(ex.mode);
    setCode(ex.code);
  };

  const changeLanguage = (l: Language) => {
    setLanguage(l);
    const ex = defaultExample(l);
    setExampleId(ex.id);
    setMode(ex.mode);
    setCode(ex.code);
  };

  const loadFile = useCallback(
    async (file: File) => {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      const lang = langs.find((l) => l.extensions.includes(ext));
      if (!lang) {
        alert(`Extension .${ext} non reconnue. Langages pris en charge : ${langs.map((l) => l.extensions.join('/')).join(', ')}`);
        return;
      }
      setCode(await file.text());
      setLanguage(lang.id);
      setMode('manual');
      setExampleId('');
    },
    [langs],
  );

  const run = useCallback(() => {
    if (!vizEnabled) setVizEnabled(true);
    runner.run(language, code, langInfo?.autoTrace ? mode : 'manual', true);
    setTab('console');
  }, [runner, language, code, mode, langInfo, vizEnabled]);

  const toggleViz = () => {
    const next = !vizEnabled;
    setVizEnabled(next);
    runner.setViz(next);
    if (next) player.goLive();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        if (!active) run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [run, active]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden>
            <rect x="3" y="16" width="6" height="13" rx="1.5" fill="var(--series-1)" />
            <rect x="13" y="6" width="6" height="23" rx="1.5" fill="var(--series-2)" />
            <rect x="23" y="11" width="6" height="18" rx="1.5" fill="var(--series-3)" />
          </svg>
          <span>AlgoViz</span>
        </div>

        <div className="controls">
          <select value={language} onChange={(e) => changeLanguage(e.target.value as Language)} aria-label="Langage" disabled={active}>
            {langs.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
          <select value={exampleId} onChange={(e) => loadExample(e.target.value)} aria-label="Exemples" disabled={active}>
            <option value="" disabled>
              Exemples…
            </option>
            {langs.map((l) => (
              <optgroup key={l.id} label={l.label}>
                {EXAMPLES.filter((e) => e.language === l.id).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {langInfo?.autoTrace && (
            <div className="segmented" role="radiogroup" aria-label="Mode">
              <button className={mode === 'manual' ? 'on' : ''} onClick={() => setMode('manual')} disabled={active} title="Le code appelle la bibliothèque viz">
                Instrumenté
              </button>
              <button className={mode === 'auto' ? 'on' : ''} onClick={() => setMode('auto')} disabled={active} title="Trace automatique des variables, sans modifier le code">
                Auto-trace
              </button>
            </div>
          )}
          <button className="btn" onClick={() => fileInput.current?.click()} disabled={active}>
            ⇪ Importer
          </button>
          <input
            ref={fileInput}
            type="file"
            hidden
            accept={langs.flatMap((l) => l.extensions.map((x) => '.' + x)).join(',')}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void loadFile(f);
              e.target.value = '';
            }}
          />
        </div>

        <div className="run-controls">
          {!active ? (
            <button className="btn btn-primary" onClick={run} disabled={!runner.connected} title="Ctrl/⌘ + Entrée">
              ▶ Exécuter
            </button>
          ) : (
            <>
              {runner.status === 'paused' ? (
                <button className="btn" onClick={runner.resume} title="Reprendre le processus">
                  ▶ Reprendre
                </button>
              ) : (
                <button className="btn" onClick={runner.pause} disabled={runner.status !== 'running'} title="Gèle le processus (docker pause)">
                  ❚❚ Suspendre
                </button>
              )}
              <button className="btn btn-danger" onClick={runner.stop}>
                ■ Arrêter
              </button>
            </>
          )}
          <span className={`status status-${runner.status}`} title={runner.statusDetail}>
            <span className="status-dot" />
            {STATUS_LABEL[runner.status]}
            {runner.lastExit && runner.status === 'exited' && ` · ${(runner.lastExit.durationMs / 1000).toFixed(2)} s`}
          </span>
        </div>
      </header>

      {!runner.connected && <div className="banner">Backend non joignable : lancez <code>npm run dev</code> à la racine du projet. Reconnexion…</div>}
      {runner.connected && docker && !docker.ok && (
        <div className="banner">
          Docker n'est pas disponible ({docker.detail}). Démarrez Docker Desktop puis rechargez la page.
        </div>
      )}

      <main className="workspace">
        <section
          className={dragOver ? 'left drag' : 'left'}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const f = e.dataTransfer.files[0];
            if (f) void loadFile(f);
          }}
        >
          <div className="editor-wrap">
            <Editor code={code} language={language} onChange={setCode} execLine={player.state.line} />
            {dragOver && <div className="drop-hint">Déposez votre fichier source ici</div>}
          </div>
          <div className="bottom">
            <div className="tabs" role="tablist">
              <button role="tab" className={tab === 'console' ? 'on' : ''} onClick={() => setTab('console')}>
                Console
              </button>
              <button role="tab" className={tab === 'api' ? 'on' : ''} onClick={() => setTab('api')}>
                API viz
              </button>
              {tab === 'console' && (
                <button className="link" onClick={runner.clearConsole}>
                  effacer
                </button>
              )}
            </div>
            {tab === 'console' ? (
              <div className="console mono">
                {runner.consoleLines.length === 0 && !runner.lastExit && <span className="muted">La sortie du programme s'affichera ici.</span>}
                {runner.consoleLines.map((l, i) => (
                  <span key={i} className={`out-${l.stream}`}>
                    {l.text}
                  </span>
                ))}
                {runner.lastExit && (
                  <span className="out-system">
                    {runner.lastExit.code === null ? '— arrêté par l’utilisateur' : `— processus terminé (code ${runner.lastExit.code})`},{' '}
                    {runner.eventCount.toLocaleString('fr')} événements, {(runner.lastExit.durationMs / 1000).toFixed(2)} s
                    {'\n'}
                  </span>
                )}
                <div ref={consoleEnd} />
              </div>
            ) : (
              <div className="api">
                <p className="mono api-intro">{API_INTRO[language]}</p>
                {API.map((sec) => (
                  <div key={sec.section}>
                    <h4>{sec.section}</h4>
                    <table>
                      <tbody>
                        {sec.entries.map((e) => (
                          <tr key={e.what}>
                            <td className="mono">{e.sig[language]}</td>
                            <td>{e.what}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
                <p className="muted">
                  Protocole brut (pour tout autre langage) : écrire sur stdout une ligne <code>@@VIZ@@{'{"t":"swap","id":"a","i":0,"j":3}'}</code>.
                </p>
              </div>
            )}
          </div>
        </section>

        <VizPanel
          player={player}
          vizEnabled={vizEnabled}
          onToggleViz={toggleViz}
          eventCount={runner.eventCount}
          degraded={runner.degraded}
          running={active}
        />
      </main>
    </div>
  );
}
