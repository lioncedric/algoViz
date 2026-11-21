import type { Language } from '@algoviz/shared';

export const API_INTRO: Record<Language, string> = {
  python: 'import viz',
  cpp: '#include "viz.hpp"',
  go: '// rien à importer : la variable globale `viz` est fournie',
  rust: '// le module `viz` est déclaré automatiquement',
  javascript: "const viz = require('viz');",
};

interface ApiEntry {
  what: string;
  sig: Record<Language, string>;
}

export const API: { section: string; entries: ApiEntry[] }[] = [
  {
    section: 'Tableaux (barres)',
    entries: [
      {
        what: 'Déclare / remplace un tableau',
        sig: { python: 'viz.array("a", a, label=None)', cpp: 'viz::array("a", v, "label")', go: 'viz.Array("a", a)', rust: 'viz::array("a", &v)', javascript: "viz.array('a', a, label)" },
      },
      {
        what: 'Écrit a[i] = v',
        sig: { python: 'viz.set("a", i, v)', cpp: 'viz::set("a", i, v)', go: 'viz.Set("a", i, float64(v))', rust: 'viz::set("a", i, v)', javascript: "viz.set('a', i, v)" },
      },
      {
        what: 'Échange a[i] et a[j]',
        sig: { python: 'viz.swap("a", i, j)', cpp: 'viz::swap("a", i, j)', go: 'viz.Swap("a", i, j)', rust: 'viz::swap("a", i, j)', javascript: "viz.swap('a', i, j)" },
      },
      {
        what: 'Met en évidence une comparaison',
        sig: { python: 'viz.compare("a", i, j)', cpp: 'viz::compare("a", i, j)', go: 'viz.Compare("a", i, j)', rust: 'viz::compare("a", i, j)', javascript: "viz.compare('a', i, j)" },
      },
      {
        what: 'Colore des cases (sorted, active, found, visited, pivot… ou clear)',
        sig: { python: 'viz.mark("a", [i, j], "sorted")', cpp: 'viz::mark("a", {i, j}, "sorted")', go: 'viz.Mark("a", "sorted", i, j)', rust: 'viz::mark("a", &[i, j], "sorted")', javascript: "viz.mark('a', [i, j], 'sorted')" },
      },
      {
        what: 'Pointeur nommé sous une case (indice négatif ou None pour retirer)',
        sig: { python: 'viz.pointer("a", "i", i)', cpp: 'viz::pointer("a", "i", i)', go: 'viz.Pointer("a", "i", i)', rust: 'viz::pointer("a", "i", Some(i))', javascript: "viz.pointer('a', 'i', i)" },
      },
    ],
  },
  {
    section: 'Grilles (matrices, prog. dynamique, labyrinthes)',
    entries: [
      {
        what: 'Déclare / remplace une grille',
        sig: { python: 'viz.grid("g", M, label=None, marks=None)', cpp: 'viz::grid("g", M)', go: 'viz.Grid("g", M)', rust: 'viz::grid("g", &m)', javascript: "viz.grid('g', M, label, marks)" },
      },
      {
        what: 'Modifie une case (valeur et/ou état)',
        sig: { python: 'viz.cell("g", r, c, v=None, kind=None)', cpp: 'viz::cell("g", r, c, v) / viz::cell_mark("g", r, c, "path")', go: 'viz.Cell("g", r, c, v) / viz.CellMark("g", r, c, "path")', rust: 'viz::cell("g", r, c, v) / viz::cell_mark("g", r, c, "path")', javascript: "viz.cell('g', r, c, v, kind)" },
      },
    ],
  },
  {
    section: 'Graphes',
    entries: [
      {
        what: 'Déclare un graphe (n noeuds 0..n-1, arêtes (u, v[, poids]))',
        sig: { python: 'viz.graph("G", n, edges, directed=False)', cpp: 'viz::graph("G", n, {{0,1,2.5}, ...}, false)', go: 'viz.Graph("G", n, [][2]int{{0,1}}, false) / viz.GraphW(...)', rust: 'viz::graph("G", n, &[(0, 1, 2.5)], false)', javascript: "viz.graph('G', n, [[0, 1, 2.5]], false)" },
      },
      {
        what: "État d'un noeud (+ annotation facultative)",
        sig: { python: 'viz.node("G", u, "visited", label="d=3")', cpp: 'viz::node("G", u, "visited", "d=3")', go: 'viz.Node("G", u, "visited")', rust: 'viz::node("G", u, "visited")', javascript: "viz.node('G', u, 'visited', 'd=3')" },
      },
      {
        what: "État d'une arête",
        sig: { python: 'viz.edge("G", u, v, "path")', cpp: 'viz::edge("G", u, v, "path")', go: 'viz.Edge("G", u, v, "path")', rust: 'viz::edge("G", u, v, "path")', javascript: "viz.edge('G', u, v, 'path')" },
      },
    ],
  },
  {
    section: 'Courbes et divers',
    entries: [
      {
        what: 'Ajoute un point à une courbe (convergence, coût…)',
        sig: { python: 'viz.point("err", x, y, series="Newton")', cpp: 'viz::point("err", x, y, "Newton")', go: 'viz.Point("err", x, y, "Newton")', rust: 'viz::point("err", x, y, "Newton")', javascript: "viz.point('err', x, y, 'Newton')" },
      },
      {
        what: 'Affiche une variable',
        sig: { python: 'viz.var("n", n)', cpp: 'viz::var("n", n)', go: 'viz.Var("n", n)', rust: 'viz::var("n", n)', javascript: "viz.var('n', n)" },
      },
      {
        what: "Légende de l'étape en cours",
        sig: { python: 'viz.step("Fusion de …")', cpp: 'viz::step("Fusion de …")', go: 'viz.Step("Fusion de …")', rust: 'viz::step("Fusion de …")', javascript: "viz.step('Fusion de …')" },
      },
      {
        what: "Surligne une ligne dans l'éditeur",
        sig: { python: 'viz.line()  # ligne courante', cpp: 'VIZ_LINE();', go: 'viz.Line(42)', rust: 'viz::line(line!())', javascript: 'viz.line(42)' },
      },
    ],
  },
];
