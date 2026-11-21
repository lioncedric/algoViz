/** Correspondance état → couleur (variables CSS) et libellé français pour la légende. */
export const MARK_LABELS: Record<string, string> = {
  compare: 'comparaison',
  swap: 'échange',
  touched: 'écriture',
  active: 'actif',
  pivot: 'pivot',
  sorted: 'trié',
  done: 'terminé',
  found: 'trouvé',
  visited: 'visité',
  path: 'chemin',
  wall: 'mur',
  start: 'départ',
  goal: 'arrivée',
};

export function markColor(kind: string): string {
  return MARK_LABELS[kind] ? `var(--mark-${kind})` : 'var(--mark-other)';
}

export function markLabel(kind: string): string {
  return MARK_LABELS[kind] ?? kind;
}
