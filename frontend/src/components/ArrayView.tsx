import { useState } from 'react';
import type { ArrayState } from '@algoviz/shared';
import { markColor, markLabel } from './marks';
import { fmt, useWidth } from './useWidth';

const CHART_H = 190;
const GAP = 2;

export function ArrayView({ a }: { a: ArrayState }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const n = a.values.length;
  let max = 0;
  let min = 0;
  for (const v of a.values) {
    if (v > max) max = v;
    if (v < min) min = v;
  }
  const span = max - min || 1;
  const zeroY = (max / span) * CHART_H;
  const slot = n ? width / n : width;
  const barW = Math.max(1, slot - (slot > 4 ? GAP : 0));
  const showValues = n <= 40 && slot >= 16;
  const showIndex = n <= 60 && slot >= 12;

  // Pointeurs : regroupés par indice pour les empiler.
  const byIndex = new Map<number, string[]>();
  for (const [name, i] of Object.entries(a.pointers)) {
    if (i < 0 || i >= n) continue;
    byIndex.set(i, [...(byIndex.get(i) ?? []), name]);
  }
  const maxStack = Math.max(0, ...[...byIndex.values()].map((v) => v.length));
  const top = showValues ? 16 : 4;
  const indexH = showIndex ? 16 : 0;
  const ptrH = maxStack ? 10 + maxStack * 14 : 0;
  const H = top + CHART_H + indexH + ptrH;

  const colorOf = (i: number): string => {
    if (a.swap && (a.swap[0] === i || a.swap[1] === i)) return 'var(--mark-swap)';
    if (a.compare && (a.compare[0] === i || a.compare[1] === i)) return 'var(--mark-compare)';
    if (a.touched === i) return 'var(--mark-touched)';
    const m = a.marks[i];
    return m ? markColor(m) : 'var(--bar)';
  };

  const stateOf = (i: number): string => {
    if (a.swap && (a.swap[0] === i || a.swap[1] === i)) return 'échange';
    if (a.compare && (a.compare[0] === i || a.compare[1] === i)) return 'comparaison';
    if (a.marks[i]) return markLabel(a.marks[i]);
    return '';
  };

  return (
    <div className="struct">
      <div className="struct-head">
        <span className="struct-title">{a.label ?? a.id}</span>
        <span className="struct-meta">
          {hover !== null && hover < n
            ? `${a.id}[${hover}] = ${fmt(a.values[hover])}${stateOf(hover) ? ` · ${stateOf(hover)}` : ''}`
            : `${n} éléments`}
        </span>
      </div>
      <div ref={ref} className="struct-body" onMouseLeave={() => setHover(null)}>
        <svg width={width} height={H} role="img" aria-label={`Tableau ${a.id}`}>
          <line x1={0} x2={width} y1={top + zeroY} y2={top + zeroY} className="axis" />
          {a.values.map((v, i) => {
            const h = Math.max(Math.abs(v) / span * CHART_H, v === 0 ? 0 : 1.5);
            const y = v >= 0 ? top + zeroY - h : top + zeroY;
            const x = i * slot + (slot - barW) / 2;
            return (
              <g key={i}>
                <rect
                  x={i * slot}
                  y={0}
                  width={slot}
                  height={H}
                  fill="transparent"
                  onMouseEnter={() => setHover(i)}
                />
                <rect x={x} y={y} width={barW} height={h} rx={Math.min(3, barW / 3)} fill={colorOf(i)} pointerEvents="none" />
                {showValues && (
                  <text x={x + barW / 2} y={v >= 0 ? y - 4 : y + h + 11} className="val" textAnchor="middle" pointerEvents="none">
                    {fmt(v)}
                  </text>
                )}
                {showIndex && (
                  <text x={x + barW / 2} y={top + CHART_H + 12} className="idx" textAnchor="middle" pointerEvents="none">
                    {i}
                  </text>
                )}
              </g>
            );
          })}
          {[...byIndex.entries()].map(([i, names]) => {
            const cx = i * slot + slot / 2;
            const y0 = top + CHART_H + indexH + 2;
            return (
              <g key={i} pointerEvents="none">
                <path d={`M${cx} ${y0} l5 7 h-10 z`} className="ptr-caret" />
                {names.map((nm, k) => (
                  <text key={nm} x={cx} y={y0 + 19 + k * 14} className="ptr-label" textAnchor="middle">
                    {nm}
                  </text>
                ))}
              </g>
            );
          })}
          {hover !== null && hover < n && (
            <rect x={hover * slot} y={top} width={slot} height={CHART_H} className="hover-band" pointerEvents="none" />
          )}
        </svg>
      </div>
    </div>
  );
}
