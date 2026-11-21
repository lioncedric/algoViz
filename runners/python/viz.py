"""Bibliothèque AlgoViz pour Python.

    import viz
    viz.array("a", a)
    viz.compare("a", i, j)
    viz.swap("a", i, j)
"""
import atexit
import json
import math
import sys
import time

_PREFIX = "@@VIZ@@"
_out = sys.stdout
_last_flush = time.monotonic()


def _clean(x):
    if isinstance(x, float) and not math.isfinite(x):
        return None
    if isinstance(x, (list, tuple)):
        return [_clean(v) for v in x]
    if isinstance(x, dict):
        return {k: _clean(v) for k, v in x.items()}
    return x


def emit(event):
    """Émet un événement brut (dict avec une clé "t")."""
    global _last_flush
    _out.write(_PREFIX + json.dumps(_clean(event), separators=(",", ":")) + "\n")
    now = time.monotonic()
    if now - _last_flush > 0.03:
        _out.flush()
        _last_flush = now


atexit.register(lambda: _out.flush())


# ---------- tableaux ----------
def array(id, values, label=None):
    ev = {"t": "array", "id": id, "values": list(values)}
    if label:
        ev["label"] = label
    emit(ev)


def set(id, i, v):
    emit({"t": "set", "id": id, "i": i, "v": v})


def swap(id, i, j):
    emit({"t": "swap", "id": id, "i": i, "j": j})


def compare(id, i, j):
    emit({"t": "compare", "id": id, "i": i, "j": j})


def mark(id, indices, kind="active"):
    if isinstance(indices, int):
        indices = [indices]
    emit({"t": "mark", "id": id, "indices": list(indices), "kind": kind})


def pointer(id, name, i):
    emit({"t": "pointer", "id": id, "name": name, "i": None if i is None or i < 0 else i})


# ---------- grilles ----------
def grid(id, values, label=None, marks=None):
    """marks: dict optionnel {(r, c): kind} pour marquer plusieurs cases d'un coup."""
    ev = {"t": "grid", "id": id, "values": [list(r) for r in values]}
    if label:
        ev["label"] = label
    if marks:
        ev["marks"] = {f"{r},{c}": k for (r, c), k in marks.items()}
    emit(ev)


def cell(id, r, c, v=None, kind=None):
    ev = {"t": "cell", "id": id, "r": r, "c": c}
    if v is not None:
        ev["v"] = v
    if kind is not None:
        ev["kind"] = kind
    emit(ev)


# ---------- graphes ----------
def graph(id, nodes, edges, directed=False, label=None, positions=None):
    """nodes: entier n (noeuds 0..n-1) ou liste d'identifiants.
    edges: liste de (u, v) ou (u, v, poids).
    positions: dict optionnel {noeud: (x, y)}."""
    if isinstance(nodes, int):
        nodes = list(range(nodes))
    nds = []
    for n in nodes:
        d = {"id": str(n)}
        if positions and n in positions:
            d["x"], d["y"] = positions[n]
        nds.append(d)
    eds = []
    for e in edges:
        d = {"from": str(e[0]), "to": str(e[1])}
        if len(e) > 2:
            d["w"] = e[2]
        eds.append(d)
    ev = {"t": "graph", "id": id, "nodes": nds, "edges": eds, "directed": directed}
    if label:
        ev["label"] = label
    emit(ev)


def node(id, n, kind="active", label=None):
    ev = {"t": "node", "id": id, "node": str(n), "kind": kind}
    if label is not None:
        ev["label"] = str(label)
    emit(ev)


def edge(id, u, v, kind="active"):
    emit({"t": "edge", "id": id, "from": str(u), "to": str(v), "kind": kind})


# ---------- courbes ----------
def point(id, x, y, series=None):
    ev = {"t": "point", "id": id, "x": x, "y": y}
    if series:
        ev["series"] = series
    emit(ev)


# ---------- divers ----------
def var(name, value):
    if not isinstance(value, (int, float, str, bool)) and value is not None:
        value = repr(value)[:200]
    emit({"t": "var", "name": name, "value": value})


def step(label):
    emit({"t": "step", "label": str(label)})


def line(n=None):
    if n is None:
        n = sys._getframe(1).f_lineno
    emit({"t": "line", "n": n})
