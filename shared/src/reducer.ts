import type {
  ArrayState,
  GraphState,
  GridState,
  PlotState,
  Structure,
  VizEvent,
  VizState,
} from './protocol';

export const MAX_PLOT_POINTS = 5000;

export function emptyState(): VizState {
  return { structures: {}, order: [], vars: {}, step: null, line: null };
}

export function cloneState(s: VizState): VizState {
  return structuredClone(s);
}

function register(state: VizState, s: Structure) {
  if (!state.structures[s.id]) state.order.push(s.id);
  state.structures[s.id] = s;
}

function getArray(state: VizState, id: string): ArrayState | null {
  const s = state.structures[id];
  return s && s.kind === 'array' ? s : null;
}

function getGrid(state: VizState, id: string): GridState | null {
  const s = state.structures[id];
  return s && s.kind === 'grid' ? s : null;
}

function getGraph(state: VizState, id: string): GraphState | null {
  const s = state.structures[id];
  return s && s.kind === 'graph' ? s : null;
}

const finite = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

/**
 * Applique un événement à l'état (mutation en place, pour la performance).
 * Les événements invalides sont ignorés silencieusement : le code utilisateur
 * ne doit jamais pouvoir faire planter le visualiseur.
 */
export function applyEvent(state: VizState, ev: VizEvent): void {
  switch (ev.t) {
    case 'array': {
      const prev = getArray(state, ev.id);
      register(state, {
        kind: 'array',
        id: ev.id,
        label: ev.label ?? prev?.label,
        values: Array.isArray(ev.values) ? ev.values.map(finite) : [],
        marks: prev && prev.values.length === ev.values?.length ? prev.marks : {},
        pointers: prev?.pointers ?? {},
        compare: null,
        swap: null,
        touched: null,
      });
      return;
    }
    case 'set': {
      const a = getArray(state, ev.id);
      if (!a || ev.i < 0) return;
      a.compare = a.swap = null;
      if (ev.i >= a.values.length) {
        for (let k = a.values.length; k < ev.i; k++) a.values.push(0);
      }
      a.values[ev.i] = finite(ev.v);
      a.touched = ev.i;
      return;
    }
    case 'swap': {
      const a = getArray(state, ev.id);
      if (!a) return;
      const { i, j } = ev;
      if (i < 0 || j < 0 || i >= a.values.length || j >= a.values.length) return;
      const tmp = a.values[i];
      a.values[i] = a.values[j];
      a.values[j] = tmp;
      a.swap = [i, j];
      a.compare = null;
      a.touched = null;
      return;
    }
    case 'compare': {
      const a = getArray(state, ev.id);
      if (!a) return;
      a.compare = [ev.i, ev.j];
      a.swap = null;
      a.touched = null;
      return;
    }
    case 'mark': {
      const a = getArray(state, ev.id);
      if (!a || !Array.isArray(ev.indices)) return;
      for (const i of ev.indices) {
        if (ev.kind === 'clear') delete a.marks[i];
        else a.marks[i] = ev.kind;
      }
      return;
    }
    case 'pointer': {
      const a = getArray(state, ev.id);
      if (!a) return;
      if (ev.i === null || ev.i < 0) delete a.pointers[ev.name];
      else a.pointers[ev.name] = ev.i;
      return;
    }
    case 'grid': {
      const prev = getGrid(state, ev.id);
      const cellValue = (v: unknown) => (v === null ? null : finite(v));
      const values = Array.isArray(ev.values) ? ev.values.map((row) => (Array.isArray(row) ? row.map(cellValue) : [])) : [];
      const sameShape =
        prev && prev.values.length === values.length && prev.values[0]?.length === values[0]?.length;
      register(state, {
        kind: 'grid',
        id: ev.id,
        label: ev.label ?? prev?.label,
        values,
        marks: ev.marks && typeof ev.marks === 'object' ? { ...ev.marks } : sameShape ? prev.marks : {},
        focus: null,
      });
      return;
    }
    case 'cell': {
      const g = getGrid(state, ev.id);
      if (!g || ev.r < 0 || ev.c < 0) return;
      while (g.values.length <= ev.r) g.values.push([]);
      const row = g.values[ev.r];
      while (row.length <= ev.c) row.push(null);
      if (ev.v !== undefined && ev.v !== null) row[ev.c] = finite(ev.v);
      const key = `${ev.r},${ev.c}`;
      if (ev.kind === 'clear') delete g.marks[key];
      else if (ev.kind) g.marks[key] = ev.kind;
      g.focus = [ev.r, ev.c];
      return;
    }
    case 'graph': {
      const prev = getGraph(state, ev.id);
      register(state, {
        kind: 'graph',
        id: ev.id,
        label: ev.label ?? prev?.label,
        nodes: (ev.nodes ?? []).map((n) => ({ ...n, id: String(n.id) })),
        edges: (ev.edges ?? []).map((e) => ({ ...e, from: String(e.from), to: String(e.to) })),
        directed: !!ev.directed,
        nodeKinds: {},
        nodeLabels: {},
        edgeKinds: {},
        version: (prev?.version ?? 0) + 1,
      });
      return;
    }
    case 'node': {
      const g = getGraph(state, ev.id);
      if (!g) return;
      const n = String(ev.node);
      if (ev.kind === 'clear') delete g.nodeKinds[n];
      else if (ev.kind) g.nodeKinds[n] = ev.kind;
      if (ev.label !== undefined) g.nodeLabels[n] = String(ev.label);
      return;
    }
    case 'edge': {
      const g = getGraph(state, ev.id);
      if (!g) return;
      const key = `${ev.from}->${ev.to}`;
      if (ev.kind === 'clear') delete g.edgeKinds[key];
      else g.edgeKinds[key] = ev.kind;
      return;
    }
    case 'point': {
      let p = state.structures[ev.id];
      if (!p) {
        p = { kind: 'plot', id: ev.id, series: {} } satisfies PlotState;
        register(state, p);
      }
      if (p.kind !== 'plot') return;
      const name = ev.series || ev.id;
      const pts = (p.series[name] ??= []);
      pts.push({ x: finite(ev.x), y: finite(ev.y) });
      if (pts.length > MAX_PLOT_POINTS) pts.splice(0, pts.length - MAX_PLOT_POINTS);
      return;
    }
    case 'var':
      state.vars[ev.name] = ev.value;
      return;
    case 'step':
      state.step = ev.label;
      return;
    case 'line':
      state.line = ev.n;
      return;
    case 'snapshot': {
      const s = cloneState(ev.state);
      state.structures = s.structures;
      state.order = s.order;
      state.vars = s.vars;
      state.step = s.step;
      state.line = s.line;
      return;
    }
  }
}

/** Validation minimale d'un objet JSON reçu du programme utilisateur. */
export function isVizEvent(x: unknown): x is VizEvent {
  return typeof x === 'object' && x !== null && typeof (x as { t?: unknown }).t === 'string' && (x as { t: string }).t !== 'snapshot';
}
