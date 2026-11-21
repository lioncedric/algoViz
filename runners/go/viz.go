// Bibliothèque AlgoViz pour Go. Ce fichier est copié à côté de votre main.go
// (même package main) : utilisez directement la variable globale `viz`.
//
//	viz.Array("a", a)
//	viz.Compare("a", i, j)
//	viz.Swap("a", i, j)
package main

import (
	"encoding/json"
	"math"
	"os"
	"strconv"
	"sync"
)

type vizT struct{}

// VizEdge décrit une arête pondérée pour viz.GraphW.
type VizEdge struct {
	U, V int
	W    float64
}

var viz vizT
var vizMu sync.Mutex

func vizClean(v any) any {
	switch x := v.(type) {
	case float64:
		if math.IsNaN(x) || math.IsInf(x, 0) {
			return nil
		}
	case []float64:
		out := make([]any, len(x))
		for i, f := range x {
			out[i] = vizClean(f)
		}
		return out
	case [][]float64:
		out := make([]any, len(x))
		for i, r := range x {
			out[i] = vizClean(r)
		}
		return out
	}
	return v
}

func (vizT) Emit(ev map[string]any) {
	for k, v := range ev {
		ev[k] = vizClean(v)
	}
	b, err := json.Marshal(ev)
	if err != nil {
		return
	}
	vizMu.Lock()
	os.Stdout.Write(append(append([]byte("@@VIZ@@"), b...), '\n'))
	vizMu.Unlock()
}

// ---------- tableaux ----------

// Array accepte n'importe quelle tranche de nombres ([]int, []float64, ...).
func (z vizT) Array(id string, values any) {
	z.Emit(map[string]any{"t": "array", "id": id, "values": values})
}
func (z vizT) Set(id string, i int, v float64) {
	z.Emit(map[string]any{"t": "set", "id": id, "i": i, "v": v})
}
func (z vizT) Swap(id string, i, j int) { z.Emit(map[string]any{"t": "swap", "id": id, "i": i, "j": j}) }
func (z vizT) Compare(id string, i, j int) {
	z.Emit(map[string]any{"t": "compare", "id": id, "i": i, "j": j})
}
func (z vizT) Mark(id string, kind string, indices ...int) {
	z.Emit(map[string]any{"t": "mark", "id": id, "indices": indices, "kind": kind})
}
func (z vizT) Pointer(id, name string, i int) {
	var v any = i
	if i < 0 {
		v = nil
	}
	z.Emit(map[string]any{"t": "pointer", "id": id, "name": name, "i": v})
}

// ---------- grilles ----------

func (z vizT) Grid(id string, values any) { z.Emit(map[string]any{"t": "grid", "id": id, "values": values}) }
func (z vizT) Cell(id string, r, c int, v float64) {
	z.Emit(map[string]any{"t": "cell", "id": id, "r": r, "c": c, "v": v})
}
func (z vizT) CellMark(id string, r, c int, kind string) {
	z.Emit(map[string]any{"t": "cell", "id": id, "r": r, "c": c, "kind": kind})
}

// ---------- graphes (noeuds 0..n-1) ----------

func vizNodes(n int) []map[string]any {
	nodes := make([]map[string]any, n)
	for i := range nodes {
		nodes[i] = map[string]any{"id": strconv.Itoa(i)}
	}
	return nodes
}
func (z vizT) Graph(id string, n int, edges [][2]int, directed bool) {
	eds := make([]map[string]any, len(edges))
	for i, e := range edges {
		eds[i] = map[string]any{"from": strconv.Itoa(e[0]), "to": strconv.Itoa(e[1])}
	}
	z.Emit(map[string]any{"t": "graph", "id": id, "nodes": vizNodes(n), "edges": eds, "directed": directed})
}
func (z vizT) GraphW(id string, n int, edges []VizEdge, directed bool) {
	eds := make([]map[string]any, len(edges))
	for i, e := range edges {
		eds[i] = map[string]any{"from": strconv.Itoa(e.U), "to": strconv.Itoa(e.V), "w": e.W}
	}
	z.Emit(map[string]any{"t": "graph", "id": id, "nodes": vizNodes(n), "edges": eds, "directed": directed})
}
func (z vizT) Node(id string, n int, kind string) {
	z.Emit(map[string]any{"t": "node", "id": id, "node": strconv.Itoa(n), "kind": kind})
}
func (z vizT) Edge(id string, u, v int, kind string) {
	z.Emit(map[string]any{"t": "edge", "id": id, "from": strconv.Itoa(u), "to": strconv.Itoa(v), "kind": kind})
}

// ---------- courbes ----------

func (z vizT) Point(id string, x, y float64, series string) {
	z.Emit(map[string]any{"t": "point", "id": id, "x": x, "y": y, "series": series})
}

// ---------- divers ----------

func (z vizT) Var(name string, value any) { z.Emit(map[string]any{"t": "var", "name": name, "value": value}) }
func (z vizT) Step(label string)          { z.Emit(map[string]any{"t": "step", "label": label}) }
func (z vizT) Line(n int)                 { z.Emit(map[string]any{"t": "line", "n": n}) }
