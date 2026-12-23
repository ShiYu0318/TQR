"""Write tests/fixtures/js_ref_solver.json: QR matrices and the exact sculpture Python makes from them. tests/jstest.js
and tests/test_solver.py check that both solvers still give this output.

usage (from any directory):  python tests/make_solver_ref.py
"""
import json
from pathlib import Path

import numpy as np

from tqr.tri import build_views, connect_pieces, printed_pieces, solve_bridge, solve_strut, strut_views

OUT = Path(__file__).resolve().parent / "fixtures" / "js_ref_solver.json"
DEMO = ["https://s.gd/aaa1", "https://s.gd/bbb2", "https://s.gd/ccc3"]
CASES = [("3qr", "bridge+strut", DEMO), ("3qr", "strut", DEMO), ("2qr_wall", "bridge+strut", DEMO[:2]),
         ("3qr", "bridge+strut", ["https://example.org/first", "https://example.org/second", "https://example.org/3"])]


def reference(mode, method, links):
    views = build_views(links, mode)
    qr = [v for v in views if v.kind == "qr"]
    if method == "strut":
        V, E, _ = solve_strut(views)
    else:
        V, _ = solve_bridge(views)
        E = connect_pieces(V, views)
    return {"mode": mode, "method": method, "version": int(qr[0].S["version"]),
            "qr": ["".join(map(str, v.T.astype(int).ravel())) for v in qr],
            "cubes": np.flatnonzero(V).tolist(), "struts": E.tolist(), "printed_pieces": printed_pieces(V, E),
            "crossings": [s and [s["finder_crossings"], s["separator_crossings"]] for s in strut_views(V, E, views)]}


if __name__ == "__main__":
    ref = [reference(*c) for c in CASES]
    OUT.write_text(json.dumps(ref, separators=(",", ":")))
    print(f"wrote {OUT}: " + ", ".join(f"{len(r['cubes'])} cubes + {len(r['struts'])} struts" for r in ref))
