"""Centre logo (overlay) on QR views: the certificate must still hold against the original QR code, and the projected
silhouettes must decode with real decoders."""
import numpy as np
import pytest

from conftest import LINKS, ring
from tqr.qr3 import decode_all, to_image
from tqr.tri import build_views, center_overlay, evaluate_views, project, solve_bridge

SIZE = 9


@pytest.fixture(scope="module")
def with_logo():
    views = build_views(LINKS, "3qr", "H")
    n = views[0].T.shape[0]
    for v in views:
        v.overlay(*center_overlay(n, SIZE, ring(SIZE)))
    V, _ = solve_bridge(views)
    return views, evaluate_views(V, views), project(V)


@pytest.mark.parametrize("i", range(3))
def test_view_with_logo(with_logo, i):
    views, evals, shadows = with_logo
    v, e, d = views[i], evals[i], shadows[i]
    region = center_overlay(len(d), SIZE, ring(SIZE))[0] & ~v.func
    assert e["ok"]
    assert (e["block_errors"] < e["cap"]).all(), "no noise margin left"
    assert (d[region] == v.T[region]).mean() >= 0.9, "logo not shown"
    zb, zx = decode_all(to_image(d, px_per_cell=8, pad_cells=4))
    assert LINKS[i] in zb or LINKS[i] in zx


def test_oversized_logo_is_refused():
    v = build_views(LINKS[:2], "2qr_wall", "L")[0]
    n = v.T.shape[0]
    with pytest.raises(ValueError, match="^LOGO_TOO_LARGE"):
        v.overlay(*center_overlay(n, n - 16, np.ones((n - 16, n - 16), bool)))


def test_no_overlay_leaves_the_target_alone(demo):
    V, _, views = demo
    assert all(np.array_equal(v.Tqr, v.T) and v.pre_bad is None for v in views)
    assert all(e["ok"] for e in evaluate_views(V, views))
