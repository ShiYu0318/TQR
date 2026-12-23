"""Sculpture solver: error budgets, struts against finder patterns, piece count, and the output shared with JavaScript."""
import json
import warnings

import numpy as np
import pytest
from scipy import ndimage

from conftest import LINKS, ROOT, solve
from make_solver_ref import CASES, reference
from tqr.qr3 import decode_all, to_image
from tqr.qrstruct import certificate, make_qr, structure
from tqr.tri import (S6, View, build_views, connect_pieces, evaluate_views, printed_pieces, project, solve_bridge,
                     solve_free_milp, solve_strut, strut_fine, strut_views)

TRIPLES = [LINKS,
           ["https://pwyhzx", "https://kqmdnv/abcdef", "https://lrtgbo"],
           ["https://example.org/first", "https://example.org/second", "https://example.org/3"]]


@pytest.fixture(scope="module", params=range(len(TRIPLES)), ids=["demo", "short", "long"])
def sculpture(request, demo):
    links = TRIPLES[request.param]
    return (links, *(demo if request.param == 0 else solve(links)))


def test_budget_is_never_exceeded(sculpture):
    _, V, _, views = sculpture
    for e in evaluate_views(V, views):
        assert e["ok"] and (e["block_errors"] <= e["budget"]).all()


def test_one_piece_and_clean_finders(sculpture):
    _, V, E, views = sculpture
    assert printed_pieces(V, E) == 1
    for s in strut_views(V, E, views):
        assert s["ok"] and s["finders_clean"]
        assert s["finder_crossings"] == 6            # two lines over each of three rings, the fewest ZXing copes with
        assert s["separator_crossings"] <= 4


@pytest.mark.parametrize("k", [4, 5])
@pytest.mark.parametrize("turn", [0, 1, 3])           # ZXing still misses a sharp image turned by 180 degrees
def test_real_projection_decodes_when_sharp(sculpture, k, turn):
    links, V, E, _ = sculpture
    for link, P in zip(links, project(strut_fine(V, E, k))):
        zb, zx = decode_all(to_image(np.rot90(P, turn), px_per_cell=2, pad_cells=4 * k))
        assert link in zb and link in zx


def test_a_single_line_over_a_ring_is_reported(demo):
    V, E, views = demo
    n = V.shape[0]
    r0 = n - 7                                       # bottom-left finder of the top view, middle row of its core
    u = int(np.ravel_multi_index((r0 + 3, 1, n // 2), V.shape))
    s = strut_views(V, np.vstack([E, [u, u + n]]), views)[0]
    assert not s["finders_clean"] and s["finder_crossings"] == 7


def test_struts_only_method_keeps_finders_clean():
    views = build_views(LINKS, "3qr")
    V, E, _ = solve_strut(views)
    assert printed_pieces(V, E) == 1
    assert all(s["finders_clean"] for s in strut_views(V, E, views))


def test_printed_pieces_matches_the_fine_model():
    rng = np.random.default_rng(0)
    for t in range(60):
        V = rng.random((6, 6, 6)) < (0.05, 0.2, 0.4)[t % 3]
        E = []
        for a, ax in zip(rng.integers(0, 6, (12, 3)), rng.integers(0, 3, 12)):
            if a[ax] < 5:
                u = int(a @ (36, 6, 1)); E.append((u, u + (36, 6, 1)[ax]))
        E = np.array(E).reshape(-1, 2)
        assert printed_pieces(V, E) == ndimage.label(strut_fine(V, E, 3), structure=S6)[1]


def test_edge_contact_is_not_one_piece():
    V = np.zeros((3, 3, 3), bool)
    V[0, 0, 0] = V[1, 1, 0] = True
    assert printed_pieces(V, np.zeros((0, 2), int)) == 2


@pytest.mark.parametrize("k", range(4))
def test_rotated_view_keeps_its_certificate(k):
    T, version, _ = make_qr(LINKS[0])
    S = structure(version, "H")
    v = View("qr", T, S).rotate(k)
    assert certificate(v.T, v.Tqr, v.S)["ok"]
    r, c = np.argwhere(S["cw"] == 7)[0]              # one wrong data module is one wrong codeword in its own block
    P = T.copy(); P[r, c] ^= True
    e = certificate(np.rot90(P, k), v.Tqr, v.S)
    assert e["func_errors"] == 0 and e["block_errors"].tolist() == certificate(P, T, S)["block_errors"].tolist()
    assert S["func"][0, 0] and S["cw"][r, c] == 7    # the shared structure is untouched


def test_rotated_sculpture_is_certified():
    V, E, views = solve(LINKS, rots=(1, 2, 3))
    assert all(e["ok"] for e in evaluate_views(V, views))
    assert all(s["ok"] and s["finders_clean"] for s in strut_views(V, E, views))


def test_output_matches_the_reference_shared_with_javascript():
    ref = json.loads((ROOT / "tests/fixtures/js_ref_solver.json").read_text())
    assert [json.loads(json.dumps(reference(*c))) for c in CASES] == ref


def test_milp_reports_a_function_module_no_cube_can_cover():
    links = ["https://s.gd/aaa1", "https://s.gd/bbb2", "https://s.gd/ccc3"]
    fine, stuck = build_views(links, "3qr"), build_views(links, "3qr")
    stuck[1].T = stuck[1].T.copy()
    r, c = np.argwhere(stuck[0].T & (stuck[0].fclass == 1))[0]
    stuck[1].T[r] = False                            # every cube on the ray of this finder module needs a dark module here
    with pytest.warns(RuntimeWarning, match="cannot be covered"):
        V, info = solve_free_milp(stuck, time_limit=5)
    assert info["skipped"] > 0 and info["status"] == 2 and not project(V)[0][r, c]
    with warnings.catch_warnings():
        warnings.simplefilter("error")
        V, info = solve_free_milp(fine, time_limit=5)
    assert info["skipped"] == 0 and info["status"] in (0, 1)
    assert not V.any() or all(e["ok"] for e in evaluate_views(V, fine))
