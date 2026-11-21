"""Mode « auto-trace » : visualise un script Python SANS instrumentation.

À chaque ligne exécutée dans le fichier utilisateur, on inspecte les variables
locales du cadre courant :
  - liste de nombres          -> tableau (barres)
  - liste de listes de nombres -> grille
  - nombre / booléen / chaîne courte -> variable
et on émet uniquement les différences. Ralentit fortement le programme (sys.settrace).
"""
import os
import sys

sys.path.insert(0, "/opt/viz")
import viz  # noqa: E402

MAX_LEN = 2000
_seen = {}  # nom -> dernière valeur émise (copie)


def _is_num(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def _num_list(v):
    return isinstance(v, list) and 0 < len(v) <= MAX_LEN and all(_is_num(x) for x in v)


def _num_grid(v):
    return (
        isinstance(v, list)
        and 0 < len(v) <= 200
        and all(isinstance(r, list) and len(r) <= 200 and all(_is_num(x) for x in r) for r in v)
        and any(len(r) for r in v)
    )


def _report(frame):
    for name, value in list(frame.f_locals.items()):
        if name.startswith("_"):
            continue
        prev = _seen.get(name)
        if _num_list(value):
            if prev is not None and prev[0] == "array" and len(prev[1]) == len(value):
                diff = [i for i in range(len(value)) if prev[1][i] != value[i]]
                if not diff:
                    continue
                if len(diff) == 2 and prev[1][diff[0]] == value[diff[1]] and prev[1][diff[1]] == value[diff[0]]:
                    viz.swap(name, diff[0], diff[1])
                elif len(diff) <= 4:
                    for i in diff:
                        viz.set(name, i, value[i])
                else:
                    viz.array(name, value)
            else:
                viz.array(name, value)
            _seen[name] = ("array", list(value))
        elif _num_grid(value):
            snap = [list(r) for r in value]
            if prev is not None and prev[0] == "grid" and prev[1] == snap:
                continue
            if prev is not None and prev[0] == "grid" and len(prev[1]) == len(snap) and all(
                len(a) == len(b) for a, b in zip(prev[1], snap)
            ):
                for r, (a, b) in enumerate(zip(prev[1], snap)):
                    for c, (x, y) in enumerate(zip(a, b)):
                        if x != y:
                            viz.cell(name, r, c, v=y, kind="active")
            else:
                viz.grid(name, snap)
            _seen[name] = ("grid", snap)
        elif isinstance(value, (int, float, bool)) or (isinstance(value, str) and len(value) <= 80):
            if prev is not None and prev[0] == "var" and prev[1] == value and type(prev[1]) is type(value):
                continue
            viz.var(name, value)
            _seen[name] = ("var", value)


def main():
    path = sys.argv[1]
    with open(path) as f:
        src = f.read()
    code = compile(src, path, "exec")
    target = os.path.abspath(path)

    def tracer(frame, event, arg):
        if os.path.abspath(frame.f_code.co_filename) != target:
            return None
        if event == "line":
            viz.line(frame.f_lineno)
            _report(frame)
        elif event == "return":
            _report(frame)
        return tracer

    glb = {"__name__": "__main__", "__file__": path}
    sys.settrace(tracer)
    try:
        exec(code, glb)
    finally:
        sys.settrace(None)
        sys.stdout.flush()


if __name__ == "__main__":
    main()
