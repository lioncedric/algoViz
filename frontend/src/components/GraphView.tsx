import { useMemo, useState } from 'react';
import type { GraphState } from '@algoviz/shared';
import { markColor, markLabel } from './marks';
import { fmt, useWidth } from './useWidth';

type Pos = Record<string, { x: number; y: number }>;

/** Disposition force-dirigée (Fruchterman-Reingold), déterministe, dans [0,1]². */
function forceLayout(g: GraphState): Pos {
  const n = g.nodes.length;
  const pos: Pos = {};
  if (g.nodes.every((v) => typeof v.x === 'number' && typeof v.y === 'number')) {
    const xs = g.nodes.map((v) => v.x!);
    const ys = g.nodes.map((v) => v.y!);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    for (const v of g.nodes) pos[v.id] = { x: (v.x! - x0) / (x1 - x0 || 1), y: (v.y! - y0) / (y1 - y0 || 1) };
    return pos;
  }
  g.nodes.forEach((v, i) => {
    const a = (2 * Math.PI * i) / Math.max(1, n);
    pos[v.id] = { x: 0.5 + 0.4 * Math.cos(a), y: 0.5 + 0.4 * Math.sin(a) };
  });
  if (n > 300) return pos;
  const k = Math.sqrt(1 / Math.max(1, n));
  const edges = g.edges.filter((e) => pos[e.from] && pos[e.to] && e.from !== e.to);
  let temp = 0.1;
  for (let it = 0; it < 300; it++) {
    const disp: Record<string, { x: number; y: number }> = {};
    for (const v of g.nodes) disp[v.id] = { x: 0, y: 0 };
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = g.nodes[i].id;
        const b = g.nodes[j].id;
        let dx = pos[a].x - pos[b].x;
        let dy = pos[a].y - pos[b].y;
        let d = Math.hypot(dx, dy);
        if (d < 1e-4) {
          dx = 1e-3 * (i - j);
          dy = 1e-3;
          d = Math.hypot(dx, dy);
        }
        const f = (k * k) / d;
        disp[a].x += (dx / d) * f;
        disp[a].y += (dy / d) * f;
        disp[b].x -= (dx / d) * f;
        disp[b].y -= (dy / d) * f;
      }
    }
    for (const e of edges) {
      const dx = pos[e.from].x - pos[e.to].x;
      const dy = pos[e.from].y - pos[e.to].y;
      const d = Math.hypot(dx, dy) || 1e-4;
      const f = (d * d) / k;
      disp[e.from].x -= (dx / d) * f;
      disp[e.from].y -= (dy / d) * f;
      disp[e.to].x += (dx / d) * f;
      disp[e.to].y += (dy / d) * f;
    }
    for (const v of g.nodes) {
      const d = disp[v.id];
      const len = Math.hypot(d.x, d.y) || 1;
      pos[v.id].x += (d.x / len) * Math.min(len, temp);
      pos[v.id].y += (d.y / len) * Math.min(len, temp);
    }
    temp *= 0.985;
  }
  // Normalisation dans [0,1]²
  const xs = Object.values(pos).map((p) => p.x);
  const ys = Object.values(pos).map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  for (const id in pos) pos[id] = { x: (pos[id].x - x0) / (x1 - x0 || 1), y: (pos[id].y - y0) / (y1 - y0 || 1) };
  return pos;
}

export function GraphView({ g }: { g: GraphState }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layout = useMemo(() => forceLayout(g), [g.id, g.version]);
  const n = g.nodes.length;
  const R = n > 60 ? 7 : n > 25 ? 11 : 16;
  const H = Math.max(220, Math.min(460, width * 0.62));
  const pad = R + 22;
  const P = (id: string) => {
    const p = layout[id] ?? { x: 0.5, y: 0.5 };
    return { x: pad + p.x * (width - 2 * pad), y: pad + p.y * (H - 2 * pad) };
  };
  const edgeKind = (a: string, b: string) => g.edgeKinds[`${a}->${b}`] ?? (!g.directed ? g.edgeKinds[`${b}->${a}`] : undefined);
  const markerId = `arrow-${g.id.replace(/\W/g, '_')}`;

  return (
    <div className="struct">
      <div className="struct-head">
        <span className="struct-title">{g.label ?? g.id}</span>
        <span className="struct-meta">
          {hover
            ? `noeud ${hover}${g.nodeKinds[hover] ? ` · ${markLabel(g.nodeKinds[hover])}` : ''}${g.nodeLabels[hover] ? ` · ${g.nodeLabels[hover]}` : ''}`
            : `${n} noeuds · ${g.edges.length} arêtes`}
        </span>
      </div>
      <div ref={ref} className="struct-body">
        <svg width={width} height={H} role="img" aria-label={`Graphe ${g.id}`}>
          <defs>
            <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill="context-stroke" />
            </marker>
          </defs>
          {g.edges.map((e, k) => {
            const a = P(e.from);
            const b = P(e.to);
            const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
            const ux = (b.x - a.x) / d;
            const uy = (b.y - a.y) / d;
            const kind = edgeKind(e.from, e.to);
            const x1 = a.x + ux * R;
            const y1 = a.y + uy * R;
            const x2 = b.x - ux * (R + (g.directed ? 3 : 0));
            const y2 = b.y - uy * (R + (g.directed ? 3 : 0));
            return (
              <g key={k}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={kind ? markColor(kind) : 'var(--edge)'}
                  strokeWidth={kind ? 3.5 : 1.5}
                  markerEnd={g.directed ? `url(#${markerId})` : undefined}
                />
                {e.w !== undefined && e.w !== null && (
                  <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2} className="edge-w" textAnchor="middle" dominantBaseline="middle">
                    {fmt(e.w)}
                  </text>
                )}
              </g>
            );
          })}
          {g.nodes.map((v) => {
            const p = P(v.id);
            const kind = g.nodeKinds[v.id];
            const extra = g.nodeLabels[v.id];
            return (
              <g key={v.id} onMouseEnter={() => setHover(v.id)} onMouseLeave={() => setHover(null)}>
                <circle cx={p.x} cy={p.y} r={R} fill={kind ? markColor(kind) : 'var(--node)'} className="node" />
                {R >= 11 && (
                  <text x={p.x} y={p.y} className={kind ? 'node-label on-mark' : 'node-label'} textAnchor="middle" dominantBaseline="central">
                    {v.label ?? v.id}
                  </text>
                )}
                {extra && (
                  <text x={p.x} y={p.y + R + 12} className="node-extra" textAnchor="middle">
                    {extra}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
