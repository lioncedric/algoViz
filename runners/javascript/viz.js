// Bibliothèque AlgoViz pour JavaScript (Node.js).
//   const viz = require('viz');
//   viz.array('a', a); viz.compare('a', i, j); viz.swap('a', i, j);
'use strict';
const PREFIX = '@@VIZ@@';
const clean = (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? null : v);
function emit(ev) {
  process.stdout.write(PREFIX + JSON.stringify(ev, clean) + '\n');
}
const strId = (x) => String(x);
module.exports = {
  emit,
  array: (id, values, label) => emit({ t: 'array', id, values: Array.from(values), label }),
  set: (id, i, v) => emit({ t: 'set', id, i, v }),
  swap: (id, i, j) => emit({ t: 'swap', id, i, j }),
  compare: (id, i, j) => emit({ t: 'compare', id, i, j }),
  mark: (id, indices, kind = 'active') =>
    emit({ t: 'mark', id, indices: Array.isArray(indices) ? indices : [indices], kind }),
  pointer: (id, name, i) => emit({ t: 'pointer', id, name, i: i == null || i < 0 ? null : i }),
  /** marks: objet optionnel { "r,c": kind } */
  grid: (id, values, label, marks) => emit({ t: 'grid', id, values: values.map((r) => Array.from(r)), label, marks }),
  cell: (id, r, c, v, kind) => emit({ t: 'cell', id, r, c, v, kind }),
  /** nodes: nombre n ou liste d'identifiants ; edges: [[u, v], [u, v, w], ...] */
  graph: (id, nodes, edges, directed = false, label) => {
    const list = typeof nodes === 'number' ? [...Array(nodes).keys()] : nodes;
    emit({
      t: 'graph', id, directed, label,
      nodes: list.map((n) => ({ id: strId(n) })),
      edges: edges.map((e) => ({ from: strId(e[0]), to: strId(e[1]), w: e.length > 2 ? e[2] : undefined })),
    });
  },
  node: (id, n, kind = 'active', label) => emit({ t: 'node', id, node: strId(n), kind, label }),
  edge: (id, u, v, kind = 'active') => emit({ t: 'edge', id, from: strId(u), to: strId(v), kind }),
  point: (id, x, y, series) => emit({ t: 'point', id, x, y, series }),
  var: (name, value) => emit({ t: 'var', name, value: typeof value === 'object' && value !== null ? JSON.stringify(value).slice(0, 200) : value }),
  step: (label) => emit({ t: 'step', label: String(label) }),
  line: (n) => emit({ t: 'line', n }),
};
