import { useEffect, useRef, useState } from 'react';
import type { GridState } from '@algoviz/shared';
import { markColor, markLabel } from './marks';
import { fmt, useWidth } from './useWidth';

/** Interpolation linéaire entre deux couleurs hex. */
function mix(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((k) => parseInt(a.slice(k, k + 2), 16));
  const pb = [1, 3, 5].map((k) => parseInt(b.slice(k, k + 2), 16));
  return `rgb(${pa.map((x, k) => Math.round(x + (pb[k] - x) * t)).join(',')})`;
}

function cssVar(el: Element, name: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim();
}

export function GridView({ g }: { g: GridState }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const rows = g.values.length;
  const cols = Math.max(0, ...g.values.map((r) => r.length));
  const cell = cols ? Math.max(4, Math.min(38, Math.floor(width / cols))) : 10;
  const W = cols * cell;
  const H = rows * cell;

  let vmin = Infinity;
  let vmax = -Infinity;
  for (const row of g.values) for (const v of row) {
    if (v === null) continue;
    if (v < vmin) vmin = v;
    if (v > vmax) vmax = v;
  }
  const vspan = vmax - vmin || 1;

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr;
    cv.height = H * dpr;
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const lo = cssVar(cv, '--heat-lo') || '#eef4fc';
    const hi = cssVar(cv, '--heat-hi') || '#184f95';
    const ink = cssVar(cv, '--text-primary') || '#111';
    const empty = cssVar(cv, '--surface-2') || '#f0efec';
    const resolved = new Map<string, string>();
    const resolve = (kind: string) => {
      if (!resolved.has(kind)) {
        const v = markColor(kind).match(/var\((--[^)]+)\)/)?.[1];
        resolved.set(kind, (v && cssVar(cv, v)) || '#888');
      }
      return resolved.get(kind)!;
    };
    const inset = cell >= 8 ? 1 : 0;
    const showText = cell >= 18;
    ctx.font = `${Math.min(13, Math.floor(cell * 0.42))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let r = 0; r < rows; r++) {
      const row = g.values[r];
      for (let c = 0; c < cols; c++) {
        const v = row[c] ?? null;
        const kind = g.marks[`${r},${c}`];
        const t = v === null ? 0 : (v - vmin) / vspan;
        ctx.fillStyle = kind ? resolve(kind) : v === null ? empty : mix(lo, hi, t);
        const rr = Math.min(3, cell / 5);
        ctx.beginPath();
        ctx.roundRect(c * cell + inset, r * cell + inset, cell - 2 * inset, cell - 2 * inset, rr);
        ctx.fill();
        if (showText && v !== null && kind !== 'wall') {
          const label = fmt(v);
          if (ctx.measureText(label).width < cell - 4) {
            ctx.fillStyle = kind ? '#fff' : t > 0.55 ? '#fff' : ink;
            ctx.fillText(label, c * cell + cell / 2, r * cell + cell / 2 + 0.5);
          }
        }
      }
    }
    if (g.focus) {
      const [r, c] = g.focus;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(c * cell + 1, r * cell + 1, cell - 2, cell - 2);
    }
  });

  const onMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const c = Math.floor((e.clientX - rect.left) / cell);
    const r = Math.floor((e.clientY - rect.top) / cell);
    setHover(r >= 0 && r < rows && c >= 0 && c < cols ? [r, c] : null);
  };

  let meta = `${rows} × ${cols}`;
  if (hover) {
    const [r, c] = hover;
    const kind = g.marks[`${r},${c}`];
    const v = g.values[r]?.[c] ?? null;
    meta = `${g.id}[${r}][${c}] = ${v === null ? 'vide' : fmt(v)}${kind ? ` · ${markLabel(kind)}` : ''}`;
  }

  return (
    <div className="struct">
      <div className="struct-head">
        <span className="struct-title">{g.label ?? g.id}</span>
        <span className="struct-meta">{meta}</span>
      </div>
      <div ref={ref} className="struct-body grid-body">
        <canvas
          ref={canvas}
          style={{ width: W, height: H }}
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
          role="img"
          aria-label={`Grille ${g.id}`}
        />
      </div>
    </div>
  );
}
