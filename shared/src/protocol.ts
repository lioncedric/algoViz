/**
 * Protocole AlgoViz.
 *
 * Le programme de l'utilisateur écrit sur sa sortie standard des lignes de la forme
 *     @@VIZ@@{"t":"swap","id":"a","i":0,"j":3}
 * Toutes les autres lignes sont affichées telles quelles dans la console.
 * Les bibliothèques "viz" fournies pour chaque langage (runners/<lang>/) ne font
 * qu'émettre ces lignes : n'importe quel langage capable d'écrire sur stdout peut
 * donc être visualisé.
 */

export const VIZ_PREFIX = '@@VIZ@@';
export const PHASE_PREFIX = '@@PHASE@@';

export type Scalar = string | number | boolean | null;

/** Types de marquage reconnus par l'UI (couleurs dans le frontend). */
export type MarkKind =
  | 'active'
  | 'sorted'
  | 'found'
  | 'visited'
  | 'done'
  | 'path'
  | 'wall'
  | 'start'
  | 'goal'
  | 'pivot'
  | 'clear'
  | (string & {});

export interface GraphNodeDef {
  id: string;
  label?: string;
  x?: number;
  y?: number;
}

export interface GraphEdgeDef {
  from: string;
  to: string;
  w?: number | null;
}

export type VizEvent =
  // Tableaux 1D (barres)
  | { t: 'array'; id: string; values: number[]; label?: string }
  | { t: 'set'; id: string; i: number; v: number }
  | { t: 'swap'; id: string; i: number; j: number }
  | { t: 'compare'; id: string; i: number; j: number }
  | { t: 'mark'; id: string; indices: number[]; kind: MarkKind }
  | { t: 'pointer'; id: string; name: string; i: number | null }
  // Grilles 2D (matrices, tables de programmation dynamique, labyrinthes)
  /** Dans `values`, null = case vide (ni couleur de heatmap, ni texte). */
  | { t: 'grid'; id: string; values: (number | null)[][]; label?: string; marks?: Record<string, MarkKind> }
  | { t: 'cell'; id: string; r: number; c: number; v?: number; kind?: MarkKind }
  // Graphes
  | { t: 'graph'; id: string; nodes: GraphNodeDef[]; edges: GraphEdgeDef[]; directed?: boolean; label?: string }
  | { t: 'node'; id: string; node: string; kind: MarkKind; label?: string }
  | { t: 'edge'; id: string; from: string; to: string; kind: MarkKind }
  // Courbes (convergence, fonction de coût, ...)
  | { t: 'point'; id: string; x: number; y: number; series?: string }
  // Divers
  | { t: 'var'; name: string; value: Scalar }
  | { t: 'step'; label: string }
  | { t: 'line'; n: number }
  // Émis par le serveur uniquement : remplace tout l'état (reprise après masquage).
  | { t: 'snapshot'; state: VizState };

export interface ArrayState {
  kind: 'array';
  id: string;
  label?: string;
  values: number[];
  marks: Record<number, MarkKind>;
  pointers: Record<string, number>;
  compare: [number, number] | null;
  swap: [number, number] | null;
  /** Dernier indice modifié par `set`. */
  touched: number | null;
}

export interface GridState {
  kind: 'grid';
  id: string;
  label?: string;
  values: (number | null)[][];
  marks: Record<string, MarkKind>; // clé "r,c"
  focus: [number, number] | null;
}

export interface GraphState {
  kind: 'graph';
  id: string;
  label?: string;
  nodes: GraphNodeDef[];
  edges: GraphEdgeDef[];
  directed: boolean;
  nodeKinds: Record<string, MarkKind>;
  nodeLabels: Record<string, string>;
  edgeKinds: Record<string, MarkKind>; // clé "from->to"
  /** Incrémenté à chaque redéfinition de la structure (pour recalculer la disposition). */
  version: number;
}

export interface PlotState {
  kind: 'plot';
  id: string;
  series: Record<string, { x: number; y: number }[]>;
}

export type Structure = ArrayState | GridState | GraphState | PlotState;

export interface VizState {
  structures: Record<string, Structure>;
  /** Ordre d'apparition des structures (pour la mise en page). */
  order: string[];
  vars: Record<string, Scalar>;
  step: string | null;
  line: number | null;
}

/* ----------------------------- Messages WebSocket ----------------------------- */

export type Language = 'python' | 'cpp' | 'go' | 'rust' | 'javascript';
export type RunMode = 'manual' | 'auto';

export type ClientMessage =
  | { type: 'run'; language: Language; code: string; mode: RunMode }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'stop' }
  | { type: 'viz'; enabled: boolean }
  | { type: 'adapt'; source: AdaptSource; model?: string | null; effort?: ReasoningEffort | null }
  | { type: 'adapt-cancel' };

/* ------------------------------ Adaptation par IA ------------------------------ */

export const REASONING_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

/** Projet à adapter : un repo git, ou un zip envoyé au préalable par POST /api/uploads. */
export type AdaptSource = { kind: 'git'; url: string } | { kind: 'upload'; id: string; name?: string };

export type AdaptPhase = 'preparing' | 'fetching' | 'adapting' | 'testing' | 'repairing' | 'done' | 'failed' | 'cancelled';

export interface AiModel {
  value: string;
  label: string;
  description?: string;
  /** Niveaux d'effort acceptés ([] = le modèle n'en prend pas). */
  efforts: ReasoningEffort[];
}

/** Réponse de GET /api/ai. */
export interface AiStatus {
  configured: boolean;
  /** subscription = CLAUDE_CODE_OAUTH_TOKEN (abonnement Pro/Max), api = ANTHROPIC_API_KEY. */
  billing: 'subscription' | 'api' | null;
  models: AiModel[];
  defaultModel: string | null;
  defaultEffort: ReasoningEffort | null;
  error?: string;
}

/** Projet enregistré (dossier projects/ du backend). */
export interface Project {
  id: string;
  title: string;
  language: Language;
  code: string;
  summary: string;
  /** D'où vient le projet (URL du repo, nom du zip…), vide si saisi à la main. */
  source: string;
  createdAt: string;
  updatedAt: string;
}
export type ProjectSummary = Omit<Project, 'code'>;

export interface AdaptResult {
  /** Projet sous lequel le résultat a été enregistré automatiquement (null si l'enregistrement a échoué). */
  projectId: string | null;
  /** false = le programme ne passe toujours pas le test après toutes les tentatives (code livré quand même). */
  ok: boolean;
  language: Language;
  code: string;
  title: string;
  summary: string;
  attempts: number;
  durationMs: number;
  costUsd: number | null;
}

export type RunStatus = 'idle' | 'building' | 'compiling' | 'running' | 'paused' | 'exited' | 'error';

export type ServerMessage =
  | { type: 'status'; status: RunStatus; detail?: string }
  | { type: 'events'; events: VizEvent[] }
  | { type: 'output'; stream: 'stdout' | 'stderr' | 'system'; text: string }
  | { type: 'stats'; eventCount: number; degraded: boolean }
  | { type: 'exit'; code: number | null; durationMs: number; eventCount: number }
  | { type: 'adapt-status'; phase: AdaptPhase; detail?: string; attempt?: number; maxAttempts?: number }
  | { type: 'adapt-log'; text: string }
  | { type: 'adapt-result'; result: AdaptResult };

export interface LanguageInfo {
  id: Language;
  label: string;
  extensions: string[];
  autoTrace: boolean;
}

// Erreur de type volontaire : la CI doit échouer.
export const mergifyTest: number = 'pas un nombre';
