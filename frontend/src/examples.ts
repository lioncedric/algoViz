import type { Language, RunMode } from '@algoviz/shared';

export interface Example {
  id: string;
  title: string;
  language: Language;
  mode: RunMode;
  code: string;
}

export const EXAMPLES: Example[] = [
  {
    id: 'py-quicksort',
    title: 'Tri rapide (quicksort)',
    language: 'python',
    mode: 'manual',
    code: `import random
import viz

random.seed(7)
a = [random.randint(5, 100) for _ in range(30)]
viz.array("a", a, label="Tableau à trier")


def partition(lo, hi):
    pivot = a[hi]
    viz.mark("a", hi, "pivot")
    viz.var("pivot", pivot)
    i = lo
    viz.pointer("a", "i", i)
    for j in range(lo, hi):
        viz.pointer("a", "j", j)
        viz.compare("a", j, hi)
        if a[j] < pivot:
            a[i], a[j] = a[j], a[i]
            viz.swap("a", i, j)
            i += 1
            viz.pointer("a", "i", i)
    a[i], a[hi] = a[hi], a[i]
    viz.swap("a", i, hi)
    viz.mark("a", hi, "clear")
    viz.mark("a", i, "sorted")
    return i


def quicksort(lo, hi, depth=0):
    if lo > hi:
        return
    if lo == hi:
        viz.mark("a", lo, "sorted")
        return
    viz.step(f"quicksort(a, {lo}, {hi}), profondeur {depth}")
    viz.var("profondeur", depth)
    p = partition(lo, hi)
    quicksort(lo, p - 1, depth + 1)
    quicksort(p + 1, hi, depth + 1)


quicksort(0, len(a) - 1)
viz.pointer("a", "i", None)
viz.pointer("a", "j", None)
viz.step("Terminé !")
print("Trié :", a)
`,
  },
  {
    id: 'py-dijkstra',
    title: 'Dijkstra (plus court chemin)',
    language: 'python',
    mode: 'manual',
    code: `import heapq
import viz

n = 7
edges = [(0, 1, 4), (0, 2, 2), (1, 2, 5), (1, 3, 10), (2, 4, 3), (4, 3, 4),
         (3, 5, 11), (4, 5, 9), (2, 6, 8), (6, 5, 2)]
viz.graph("g", n, edges, label="Dijkstra depuis le noeud 0")

adj = {u: [] for u in range(n)}
for u, v, w in edges:
    adj[u].append((v, w))
    adj[v].append((u, w))

dist = [float("inf")] * n
prev = [None] * n
dist[0] = 0
viz.node("g", 0, "start", label="d=0")
pq = [(0, 0)]
done = set()

while pq:
    d, u = heapq.heappop(pq)
    if u in done:
        continue
    done.add(u)
    viz.step(f"On fixe le noeud {u} (distance {d})")
    viz.node("g", u, "active")
    for v, w in adj[u]:
        if v in done:
            continue
        viz.edge("g", u, v, "active")
        if d + w < dist[v]:
            dist[v] = d + w
            prev[v] = u
            viz.node("g", v, "visited", label=f"d={dist[v]}")
            heapq.heappush(pq, (dist[v], v))
        viz.edge("g", u, v, "clear")
    viz.node("g", u, "done")

target = 5
v = target
while prev[v] is not None:
    viz.edge("g", prev[v], v, "path")
    v = prev[v]
viz.node("g", target, "goal")
viz.step(f"Plus court chemin 0 → {target} : longueur {dist[target]}")
print("distances :", dist)
`,
  },
  {
    id: 'py-newton',
    title: 'Newton vs dichotomie (convergence)',
    language: 'python',
    mode: 'manual',
    code: `import math
import viz

# Racine réelle de f(x) = x³ − 2x − 5 (le célèbre exemple de Wallis)
f = lambda x: x**3 - 2 * x - 5
df = lambda x: 3 * x**2 - 2
root = 2.0945514815423265

viz.step("Résolution de x³ − 2x − 5 = 0 : log10 de l'erreur à chaque itération")
a, b = 2.0, 3.0      # intervalle de la dichotomie
x = 3.0              # point de départ de Newton
for k in range(45):
    m = (a + b) / 2
    viz.point("erreur", k, math.log10(abs(m - root) + 1e-17), series="Dichotomie")
    if f(a) * f(m) <= 0:
        b = m
    else:
        a = m

    if abs(x - root) > 1e-16:
        viz.point("erreur", k, math.log10(abs(x - root) + 1e-17), series="Newton")
        viz.var("x (Newton)", x)
        x = x - f(x) / df(x)
    viz.var("[a, b]", f"[{a:.12f}, {b:.12f}]")
    viz.var("itération", k)

print("Newton :", x, " dichotomie :", (a + b) / 2)
`,
  },
  {
    id: 'py-bfs-maze',
    title: 'BFS dans un labyrinthe',
    language: 'python',
    mode: 'manual',
    code: `from collections import deque
import random
import viz

R, C = 14, 24
random.seed(11)
wall = [[random.random() < 0.27 for _ in range(C)] for _ in range(R)]
start, goal = (0, 0), (R - 1, C - 1)
wall[0][0] = wall[R - 1][C - 1] = False

marks = {(r, c): "wall" for r in range(R) for c in range(C) if wall[r][c]}
marks[start], marks[goal] = "start", "goal"
# None = case vide (pas encore atteinte)
viz.grid("maze", [[None] * C for _ in range(R)], label="Distance depuis le départ (BFS)", marks=marks)

dist = {start: 0}
parent = {}
q = deque([start])
while q:
    r, c = q.popleft()
    if (r, c) == goal:
        break
    for dr, dc in ((1, 0), (0, 1), (-1, 0), (0, -1)):
        nr, nc = r + dr, c + dc
        if 0 <= nr < R and 0 <= nc < C and not wall[nr][nc] and (nr, nc) not in dist:
            dist[(nr, nc)] = dist[(r, c)] + 1
            parent[(nr, nc)] = (r, c)
            viz.cell("maze", nr, nc, v=dist[(nr, nc)], kind=None if (nr, nc) == goal else "visited")
            q.append((nr, nc))
    viz.var("taille de la file", len(q))

if goal in dist:
    p = parent[goal]
    while p != start:
        viz.cell("maze", p[0], p[1], kind="path")
        p = parent[p]
    viz.step(f"Chemin trouvé : {dist[goal]} pas")
else:
    viz.step("Pas de chemin !")
`,
  },
  {
    id: 'py-levenshtein',
    title: "Distance d'édition (prog. dynamique)",
    language: 'python',
    mode: 'manual',
    code: `import viz

s, t = "algorithme", "logarithme"
n, m = len(s), len(t)
D = [[0] * (m + 1) for _ in range(n + 1)]
for i in range(n + 1):
    D[i][0] = i
for j in range(m + 1):
    D[0][j] = j
viz.grid("D", D, label=f"Distance d'édition « {s} » → « {t} »")

for i in range(1, n + 1):
    for j in range(1, m + 1):
        cost = 0 if s[i - 1] == t[j - 1] else 1
        D[i][j] = min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + cost)
        viz.step(f"D[{i}][{j}] : '{s[i - 1]}' vs '{t[j - 1]}' → {D[i][j]}")
        viz.cell("D", i, j, v=D[i][j])

# Remontée du chemin optimal
i, j = n, m
while i > 0 or j > 0:
    viz.cell("D", i, j, kind="path")
    if i > 0 and j > 0 and D[i][j] == D[i - 1][j - 1] + (s[i - 1] != t[j - 1]):
        i, j = i - 1, j - 1
    elif i > 0 and D[i][j] == D[i - 1][j] + 1:
        i -= 1
    else:
        j -= 1
viz.cell("D", 0, 0, kind="path")
viz.step(f"Distance d'édition = {D[n][m]}")
`,
  },
  {
    id: 'py-sieve',
    title: "Crible d'Ératosthène",
    language: 'python',
    mode: 'manual',
    code: `import viz

N = 120
cols = 12
nums = [[r * cols + c + 1 for c in range(cols)] for r in range(N // cols)]
viz.grid("crible", nums, label="Nombres de 1 à 120")
pos = lambda k: divmod(k - 1, cols)

viz.cell("crible", 0, 0, kind="visited")
prime = [True] * (N + 1)
p = 2
while p * p <= N:
    if prime[p]:
        viz.step(f"{p} est premier : on barre ses multiples à partir de {p * p}")
        viz.cell("crible", *pos(p), kind="found")
        for k in range(p * p, N + 1, p):
            if prime[k]:
                prime[k] = False
                viz.cell("crible", *pos(k), kind="visited")
    p += 1
for k in range(2, N + 1):
    if prime[k]:
        viz.cell("crible", *pos(k), kind="found")
viz.step(f"{sum(prime[2:])} nombres premiers ≤ {N}")
`,
  },
  {
    id: 'py-auto',
    title: 'Auto-trace : tri par insertion (sans viz)',
    language: 'python',
    mode: 'auto',
    code: `# Mode AUTO-TRACE : aucun appel à viz !
# Les listes de nombres deviennent des barres, les nombres des variables,
# et la ligne en cours d'exécution est surlignée dans l'éditeur.
import random

random.seed(1)
data = [random.randint(1, 50) for _ in range(16)]

for i in range(1, len(data)):
    key = data[i]
    j = i - 1
    while j >= 0 and data[j] > key:
        data[j + 1] = data[j]
        j -= 1
    data[j + 1] = key

print(data)
`,
  },
  {
    id: 'cpp-selection',
    title: 'Tri par sélection',
    language: 'cpp',
    mode: 'manual',
    code: `#include <cstdlib>
#include <utility>
#include <vector>
#include "viz.hpp"

int main() {
  std::srand(42);
  std::vector<int> a(25);
  for (auto& x : a) x = 5 + std::rand() % 95;
  viz::array("a", a, "Tri par sélection");

  for (size_t i = 0; i < a.size(); ++i) {
    size_t best = i;
    viz::pointer("a", "i", i);
    viz::mark("a", best, "active");
    for (size_t j = i + 1; j < a.size(); ++j) {
      viz::pointer("a", "j", j);
      viz::compare("a", j, best);
      if (a[j] < a[best]) {
        viz::mark("a", best, "clear");
        best = j;
        viz::mark("a", best, "active");
        viz::var("minimum", a[best]);
      }
    }
    std::swap(a[i], a[best]);
    viz::swap("a", i, best);
    viz::mark("a", best, "clear");
    viz::mark("a", i, "sorted");
  }
  viz::pointer("a", "i", -1);
  viz::pointer("a", "j", -1);
  viz::step("Tableau trié");
}
`,
  },
  {
    id: 'cpp-life',
    title: 'Jeu de la vie',
    language: 'cpp',
    mode: 'manual',
    code: `#include <random>
#include <vector>
#include "viz.hpp"

int main() {
  const int R = 30, C = 44;
  std::mt19937 rng(7);
  std::vector<std::vector<int>> g(R, std::vector<int>(C));
  for (auto& row : g)
    for (auto& x : row) x = rng() % 4 == 0;
  viz::grid("vie", g, "Jeu de la vie de Conway (tore)");

  for (int gen = 1; gen <= 300; ++gen) {
    auto next = g;
    int alive = 0;
    for (int r = 0; r < R; ++r)
      for (int c = 0; c < C; ++c) {
        int k = 0;
        for (int dr = -1; dr <= 1; ++dr)
          for (int dc = -1; dc <= 1; ++dc)
            if (dr || dc) k += g[(r + dr + R) % R][(c + dc + C) % C];
        next[r][c] = g[r][c] ? (k == 2 || k == 3) : (k == 3);
        alive += next[r][c];
      }
    g = next;
    viz::grid("vie", g);
    viz::var("génération", gen);
    viz::var("cellules vivantes", alive);
  }
}
`,
  },
  {
    id: 'go-mergesort',
    title: 'Tri fusion',
    language: 'go',
    mode: 'manual',
    code: `package main

import (
	"fmt"
	"math/rand"
)

func mergeSort(a []int, lo, hi int) {
	if hi-lo < 2 {
		return
	}
	mid := (lo + hi) / 2
	mergeSort(a, lo, mid)
	mergeSort(a, mid, hi)
	viz.Step(fmt.Sprintf("Fusion de [%d, %d) et [%d, %d)", lo, mid, mid, hi))

	tmp := make([]int, 0, hi-lo)
	i, j := lo, mid
	for i < mid && j < hi {
		viz.Compare("a", i, j)
		if a[i] <= a[j] {
			tmp = append(tmp, a[i])
			i++
		} else {
			tmp = append(tmp, a[j])
			j++
		}
	}
	tmp = append(tmp, a[i:mid]...)
	tmp = append(tmp, a[j:hi]...)
	for k, v := range tmp {
		a[lo+k] = v
		viz.Set("a", lo+k, float64(v))
	}
}

func main() {
	r := rand.New(rand.NewSource(3))
	a := make([]int, 32)
	for i := range a {
		a[i] = 5 + r.Intn(95)
	}
	viz.Array("a", a)
	mergeSort(a, 0, len(a))

	all := make([]int, len(a))
	for i := range all {
		all[i] = i
	}
	viz.Mark("a", "sorted", all...)
	fmt.Println(a)
}
`,
  },
  {
    id: 'rust-binsearch',
    title: 'Recherche dichotomique',
    language: 'rust',
    mode: 'manual',
    code: `// Le module viz est ajouté automatiquement.
fn main() {
    let a: Vec<i64> = (0..40).map(|k| k * k / 3 + k).collect();
    let target = a[27];
    viz::array("a", &a);
    viz::var("cible", target);

    let (mut lo, mut hi) = (0usize, a.len());
    let mut steps = 0;
    while lo < hi {
        let mid = (lo + hi) / 2;
        steps += 1;
        viz::pointer("a", "lo", Some(lo));
        viz::pointer("a", "hi", Some(hi - 1));
        viz::pointer("a", "mid", Some(mid));
        viz::var("étapes", steps);
        viz::step(&format!("a[{}] = {} comparé à {}", mid, a[mid], target));
        if a[mid] == target {
            viz::mark("a", &[mid], "found");
            println!("Trouvé à l'indice {} en {} étapes", mid, steps);
            return;
        }
        if a[mid] < target {
            viz::mark("a", &(lo..=mid).collect::<Vec<_>>(), "visited");
            lo = mid + 1;
        } else {
            viz::mark("a", &(mid..hi).collect::<Vec<_>>(), "visited");
            hi = mid;
        }
    }
    println!("Absent");
}
`,
  },
  {
    id: 'js-dfs',
    title: 'Parcours en profondeur (DFS)',
    language: 'javascript',
    mode: 'manual',
    code: `const viz = require('viz');

const n = 10;
const edges = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6], [4, 7], [5, 8], [6, 9], [3, 7], [8, 9]];
viz.graph('g', n, edges, false, 'Parcours en profondeur (DFS) depuis 0');

const adj = Array.from({ length: n }, () => []);
for (const [u, v] of edges) {
  adj[u].push(v);
  adj[v].push(u);
}

const seen = new Array(n).fill(false);
const order = [];

function dfs(u, depth) {
  seen[u] = true;
  order.push(u);
  viz.node('g', u, 'active', \`#\${order.length}\`);
  viz.step(\`Visite du noeud \${u}, profondeur \${depth}\`);
  viz.var('ordre', order.join(' → '));
  for (const v of adj[u]) {
    if (seen[v]) continue;
    viz.edge('g', u, v, 'path');
    dfs(v, depth + 1);
    viz.step(\`Retour au noeud \${u}\`);
  }
  viz.node('g', u, 'done');
}

dfs(0, 0);
console.log('Ordre de visite :', order.join(', '));
`,
  },
];

export function defaultExample(lang: Language): Example {
  return EXAMPLES.find((e) => e.language === lang)!;
}
