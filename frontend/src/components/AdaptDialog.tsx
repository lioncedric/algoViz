import { useEffect, useRef, useState } from 'react';
import type { AdaptPhase, AdaptResult, AdaptSource, AiStatus, ReasoningEffort } from '@algoviz/shared';
import { ADAPT_ACTIVE, type AdaptState } from '../useRunner';

interface Props {
  open: boolean;
  connected: boolean;
  /** Zip déposé ou choisi ailleurs dans l'interface, à présélectionner. */
  initialFile: File | null;
  state: AdaptState | null;
  onStart: (source: AdaptSource, model: string | null, effort: ReasoningEffort | null) => void;
  onCancel: () => void;
  onReset: () => void;
  onClose: () => void;
  onUse: (result: AdaptResult, run: boolean) => void;
}

const STEPS: { phase: AdaptPhase; label: string }[] = [
  { phase: 'preparing', label: 'Préparation' },
  { phase: 'fetching', label: 'Récupération' },
  { phase: 'adapting', label: 'Adaptation' },
  { phase: 'testing', label: 'Test' },
];
const STEP_INDEX: Partial<Record<AdaptPhase, number>> = { preparing: 0, fetching: 1, adapting: 2, testing: 3, repairing: 2 };
const EFFORT_LABEL: Record<ReasoningEffort, string> = { low: 'faible', medium: 'moyen', high: 'élevé', xhigh: 'très élevé', max: 'maximal' };
const PREF_KEY = 'algoviz.adapt';

function loadPrefs(): { model?: string; effort?: string; url?: string } {
  try {
    return JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}');
  } catch {
    return {};
  }
}
function savePrefs(p: { model: string; effort: string; url: string }) {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(p));
  } catch {
    /* stockage indisponible */
  }
}

export function AdaptDialog({ open, connected, initialFile, state, onStart, onCancel, onReset, onClose, onUse }: Props) {
  const prefs = useRef(loadPrefs()).current;
  const [ai, setAi] = useState<AiStatus | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiFetchError, setAiFetchError] = useState('');
  const [kind, setKind] = useState<'git' | 'zip'>('git');
  const [url, setUrl] = useState(prefs.url ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [model, setModel] = useState(prefs.model ?? '');
  const [effort, setEffort] = useState(prefs.effort ?? '');
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [now, setNow] = useState(Date.now());
  const fileInput = useRef<HTMLInputElement>(null);
  const logEnd = useRef<HTMLDivElement>(null);

  const active = !!state && ADAPT_ACTIVE.includes(state.phase);

  const loadAi = (refresh = false) => {
    setAiLoading(true);
    setAiFetchError('');
    fetch(`/api/ai${refresh ? '?refresh=1' : ''}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((s: AiStatus) => {
        setAi(s);
        setModel((m) => (m && s.models.some((x) => x.value === m) ? m : s.defaultModel ?? s.models.find((x) => x.value === 'default')?.value ?? s.models[0]?.value ?? ''));
        if (!prefs.effort && s.defaultEffort) setEffort(s.defaultEffort);
      })
      // Backend injoignable ou en redémarrage : ce n'est pas « Claude non configuré ».
      .catch((e) => setAiFetchError((e as Error).message))
      .finally(() => setAiLoading(false));
  };

  // Redemande l'état à chaque ouverture et à chaque reconnexion : le .env a pu changer et le
  // backend redémarrer entre-temps. Le backend garde la liste des modèles en cache, c'est donc peu coûteux.
  useEffect(() => {
    if (open && connected) loadAi();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, connected]);

  useEffect(() => {
    if (initialFile) {
      setKind('zip');
      setFile(initialFile);
    }
  }, [initialFile]);

  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);

  useEffect(() => {
    logEnd.current?.scrollIntoView({ block: 'nearest' });
  }, [state?.log.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const modelInfo = ai?.models.find((m) => m.value === model);
  const efforts = modelInfo?.efforts ?? [];
  const canStart = connected && !!ai?.configured && !uploading && (kind === 'git' ? url.trim().length > 0 : !!file);

  const start = async () => {
    setFormError('');
    const eff = (efforts as string[]).includes(effort) ? (effort as ReasoningEffort) : null;
    savePrefs({ model, effort, url });
    if (kind === 'git') return onStart({ kind: 'git', url: url.trim() }, model || null, eff);
    if (!file) return;
    setUploading(true);
    try {
      const r = await fetch('/api/uploads', { method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: file });
      const j = (await r.json()) as { id?: string; error?: string };
      if (!r.ok || !j.id) throw new Error(j.error ?? `Envoi impossible (HTTP ${r.status})`);
      onStart({ kind: 'upload', id: j.id, name: file.name }, model || null, eff);
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    if (!f.name.toLowerCase().endsWith('.zip')) return setFormError('Choisissez une archive .zip.');
    setFormError('');
    setFile(f);
    setKind('zip');
  };

  const elapsed = state ? Math.max(0, Math.round(((state.result ? state.startedAt + state.result.durationMs : now) - state.startedAt) / 1000)) : 0;
  const stepIdx = state ? STEP_INDEX[state.phase] : undefined;

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="adapt-title">
        <div className="modal-head">
          <h2 id="adapt-title">Adapter un projet avec Claude</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Fermer" title={active ? "Masquer (l'adaptation continue)" : 'Fermer'}>
            ✕
          </button>
        </div>

        {!state ? (
          <div className="modal-body">
            <p className="muted modal-intro">
              Claude lit le projet, le réécrit en un programme autonome qui appelle la bibliothèque <code>viz</code>, puis AlgoViz le compile et
              l'exécute. En cas d'erreur, Claude corrige et on réessaie.
            </p>

            {!ai && aiLoading && <p className="muted small">Chargement des modèles de votre compte…</p>}
            {aiFetchError && (
              <div className="notice notice-error small">
                Impossible d'obtenir l'état de Claude auprès du backend ({aiFetchError}).{' '}
                <button className="link" onClick={() => loadAi()} disabled={aiLoading}>
                  Réessayer
                </button>
              </div>
            )}
            {ai && !ai.configured && !aiLoading && (
              <div className="notice notice-warn">
                Claude n'est pas configuré. Lancez <code>claude setup-token</code>, mettez le token dans <code>CLAUDE_CODE_OAUTH_TOKEN</code> du
                fichier <code>.env</code> à la racine du projet (ou une clé dans <code>ANTHROPIC_API_KEY</code>), puis redémarrez le backend.
              </div>
            )}

            <div className="segmented" role="tablist" aria-label="Source">
              <button className={kind === 'git' ? 'on' : ''} onClick={() => setKind('git')}>
                Repo git
              </button>
              <button className={kind === 'zip' ? 'on' : ''} onClick={() => setKind('zip')}>
                Archive .zip
              </button>
            </div>

            {kind === 'git' ? (
              <label className="field">
                <span>URL du repo</span>
                <input
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && canStart && void start()}
                  placeholder="https://github.com/owner/repo ou owner/repo"
                  autoFocus
                  spellCheck={false}
                />
                <small className="muted">Les repos privés passent par les identifiants git de la machine du backend.</small>
              </label>
            ) : (
              <div
                className={dragOver ? 'dropzone drag' : 'dropzone'}
                onClick={() => fileInput.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  pickFile(e.dataTransfer.files[0]);
                }}
              >
                {file ? (
                  <>
                    <strong>{file.name}</strong> <span className="muted">· {(file.size / 1024 / 1024).toFixed(1)} Mo · cliquer pour changer</span>
                  </>
                ) : (
                  <span>Déposez une archive .zip ici, ou cliquez pour la choisir</span>
                )}
                <input ref={fileInput} type="file" accept=".zip,application/zip" hidden onChange={(e) => pickFile(e.target.files?.[0] ?? undefined)} />
              </div>
            )}

            <div className="field-row">
              <label className="field">
                <span>
                  Modèle
                  {connected && (
                    <button className="link" onClick={() => loadAi(true)} disabled={aiLoading}>
                      {aiLoading ? 'chargement…' : 'actualiser'}
                    </button>
                  )}
                </span>
                {ai?.models.length ? (
                  <select value={model} onChange={(e) => setModel(e.target.value)} title={modelInfo?.description}>
                    {ai.models.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder={aiLoading ? 'Chargement des modèles…' : 'défaut du compte (ex. opus, sonnet)'}
                    disabled={!ai?.configured}
                    spellCheck={false}
                  />
                )}
              </label>
              {(efforts.length > 0 || !ai?.models.length) && (
                <label className="field">
                  <span>Effort</span>
                  <select value={effort} onChange={(e) => setEffort(e.target.value)} disabled={!ai?.configured}>
                    <option value="">par défaut</option>
                    {(efforts.length ? efforts : (['low', 'medium', 'high', 'xhigh', 'max'] as ReasoningEffort[])).map((e) => (
                      <option key={e} value={e}>
                        {EFFORT_LABEL[e]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {modelInfo?.description && <p className="muted small">{modelInfo.description}</p>}
            {ai?.error && <p className="notice notice-warn small">Liste des modèles indisponible : {ai.error}</p>}
            {ai?.billing && (
              <p className="muted small">
                {ai.billing === 'subscription'
                  ? 'Utilise votre abonnement Claude (CLAUDE_CODE_OAUTH_TOKEN) : compte dans ses limites d’usage.'
                  : 'Facturé sur votre clé API (ANTHROPIC_API_KEY).'}
              </p>
            )}
            {formError && <p className="notice notice-error small">{formError}</p>}

            <div className="modal-actions">
              <button className="btn" onClick={onClose}>
                Annuler
              </button>
              <button className="btn btn-primary" onClick={() => void start()} disabled={!canStart}>
                {uploading ? 'Envoi…' : '✨ Adapter'}
              </button>
            </div>
          </div>
        ) : (
          <div className="modal-body">
            <ol className="steps">
              {STEPS.map((s, i) => {
                const done = state.phase === 'done' || (stepIdx !== undefined && i < stepIdx);
                const current = stepIdx === i && active;
                return (
                  <li key={s.phase} className={done ? 'done' : current ? 'current' : ''}>
                    <span className="step-dot" />
                    {s.label}
                  </li>
                );
              })}
            </ol>
            <div className="adapt-status">
              <span className={`phase phase-${state.phase}`}>{state.detail || '…'}</span>
              <span className="muted mono">
                {state.attempt && state.maxAttempts && active ? `essai ${state.attempt}/${state.maxAttempts} · ` : ''}
                {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}
              </span>
            </div>

            <div className="adapt-log mono">
              {state.log.length === 0 && <span className="muted">En attente…</span>}
              {state.log.map((l, i) => (
                <div key={i} className={l.startsWith('✓') ? 'ok' : l.startsWith('✗') ? 'ko' : l.startsWith('→') ? 'tool' : ''}>
                  {l}
                </div>
              ))}
              <div ref={logEnd} />
            </div>

            {state.result && (
              <div className={state.result.ok ? 'notice notice-ok' : 'notice notice-warn'}>
                <strong>{state.result.title}</strong>
                <p>{state.result.summary}</p>
                <p className="muted small">
                  {state.result.ok ? 'Testé avec succès' : 'Le programme ne passe pas encore le test : à corriger dans l’éditeur'} ·{' '}
                  {state.result.attempts} essai{state.result.attempts > 1 ? 's' : ''} · {(state.result.durationMs / 1000).toFixed(0)} s
                  {state.result.costUsd !== null && ` · ${state.result.costUsd.toFixed(2)} $`}
                </p>
              </div>
            )}

            <div className="modal-actions">
              {active ? (
                <>
                  <button className="btn" onClick={onClose}>
                    Masquer
                  </button>
                  <button className="btn btn-danger" onClick={onCancel}>
                    ■ Annuler l'adaptation
                  </button>
                </>
              ) : state.result ? (
                <>
                  <button className="btn" onClick={onReset}>
                    Nouvelle adaptation
                  </button>
                  {state.result.ok ? (
                    <button className="btn btn-primary" onClick={() => onUse(state.result!, true)}>
                      ▶ Ouvrir et exécuter
                    </button>
                  ) : (
                    <button className="btn btn-primary" onClick={() => onUse(state.result!, false)}>
                      Ouvrir dans l'éditeur
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button className="btn" onClick={onClose}>
                    Fermer
                  </button>
                  <button className="btn btn-primary" onClick={onReset}>
                    Réessayer
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
