import { useState } from 'react';
import type { PlotState } from '@algoviz/shared';
import { fmt, useWidth } from './useWidth';

const H = 240;
const M = { top: 12, right: 16, bottom: 28, left: 52 };

/** Graduations « rondes » couvrant [lo, hi] : le domaine est étendu aux graduations extrêmes. */
function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  const raw = (hi - lo) / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  const end = Math.ceil(hi / step - 1e-9) * step;
  for (let v = Math.floor(lo / step + 1e-9) * step; v <= end + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

/** Courbes multi-séries : une couleur catégorielle par série, dans l'ordre d'apparition. */
export function PlotView({ p }: { p: PlotState }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hoverX, setHoverX] = useState<number | null>(null);
  const names = Object.keys(p.series);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const pts of Object.values(p.series))
    for (const { x, y } of pts) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  if (!Number.isFinite(x0)) return null;
  const xt = niceTicks(x0, x1);
  const yt = niceTicks(y0, y1);
  const xa = xt[0], xb = xt.at(-1)!;
  const ya = yt[0], yb = yt.at(-1)!;
  const iw = width - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const sx = (x: number) => M.left + ((x - xa) / (xb - xa || 1)) * iw;
  const sy = (y: number) => M.top + ih - ((y - ya) / (yb - ya || 1)) * ih;
  const color = (i: number) => `var(--series-${(i % 8) + 1})`;

  // Survol : valeur de chaque série au x le plus proche.
  let readout: { name: string; i: number; x: number; y: number }[] = [];
  let snapX: number | null = null;
  if (hoverX !== null) {
    const xv = xa + ((hoverX - M.left) / iw) * (xb - xa);
    readout = names.flatMap((name, i) => {
      const pts = p.series[name];
      if (!pts.length) return [];
      let best = pts[0];
      for (const q of pts) if (Math.abs(q.x - xv) < Math.abs(best.x - xv)) best = q;
      return [{ name, i, x: best.x, y: best.y }];
    });
    if (readout.length) snapX = readout[0].x;
  }

  return (
    <div className="struct">
      <div className="struct-head">
        <span className="struct-title">{p.id}</span>
        <span className="struct-meta">
          {readout.length
            ? readout.map((r) => `${names.length > 1 ? r.name + ' : ' : ''}(${fmt(r.x)}, ${fmt(r.y)})`).join('   ')
            : `${names.reduce((n, k) => n + p.series[k].length, 0)} points`}
        </span>
      </div>
      {names.length > 1 && (
        <div className="legend">
          {names.map((name, i) => (
            <span key={name} className="legend-item">
              <span className="legend-line" style={{ background: color(i) }} />
              {name}
            </span>
          ))}
        </div>
      )}
      <div ref={ref} className="struct-body">
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={`Courbe ${p.id}`}
          onMouseMove={(e) => setHoverX(e.clientX - e.currentTarget.getBoundingClientRect().left)}
          onMouseLeave={() => setHoverX(null)}
        >
          {yt.map((v) => (
            <g key={`y${v}`}>
              <line x1={M.left} x2={width - M.right} y1={sy(v)} y2={sy(v)} className="grid-line" />
              <text x={M.left - 6} y={sy(v)} className="tick" textAnchor="end" dominantBaseline="middle">
                {fmt(v)}
              </text>
            </g>
          ))}
          {xt.map((v) => (
            <text key={`x${v}`} x={sx(v)} y={H - 8} className="tick" textAnchor="middle">
              {fmt(v)}
            </text>
          ))}
          <line x1={M.left} x2={width - M.right} y1={M.top + ih} y2={M.top + ih} className="axis" />
          {names.map((name, i) => {
            const pts = p.series[name];
            const d = pts.map((q, k) => `${k ? 'L' : 'M'}${sx(q.x).toFixed(1)} ${sy(q.y).toFixed(1)}`).join('');
            return (
              <g key={name}>
                <path d={d} fill="none" stroke={color(i)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {pts.length <= 60 &&
                  pts.map((q, k) => <circle key={k} cx={sx(q.x)} cy={sy(q.y)} r={4} fill={color(i)} className="pt" />)}
              </g>
            );
          })}
          {snapX !== null && (
            <g pointerEvents="none">
              <line x1={sx(snapX)} x2={sx(snapX)} y1={M.top} y2={M.top + ih} className="crosshair" />
              {readout.map((r) => (
                <circle key={r.name} cx={sx(r.x)} cy={sy(r.y)} r={5} fill={color(r.i)} className="pt" />
              ))}
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
