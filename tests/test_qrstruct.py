"""QR structure maps and the decodability certificate."""
import numpy as np
import pytest

from tqr import qrstruct
from tqr.egg2 import function_mask as tile_mask
from tqr.qr3 import decode_all, to_image
from tqr.qrstruct import certificate, function_classes, make_qr, structure, validate


@pytest.mark.parametrize("version", [1, 2, 6, 7, 10, 14, 21, 32, 40])
@pytest.mark.parametrize("level", "LMQH")
def test_placement_map_rebuilds_the_symbol(version, level):
    assert validate(f"v{version}", level, version)[0]


def test_self_test_reports_failure(monkeypatch, capsys):
    assert qrstruct.main() == 0
    monkeypatch.setattr(qrstruct, "validate", lambda *a: (False, 1, None))
    assert qrstruct.main() == 1


def with_errors(T, S, extra):
    """T with one wrong module in cap codewords of every block, plus `extra` more in block 0."""
    rng = np.random.default_rng(0)
    P = T.copy()
    for b, cap in enumerate(S["cap"]):
        for k in rng.choice(np.flatnonzero(S["blk"] == b), cap + (extra if b == 0 else 0), replace=False):
            P[tuple(rng.choice(np.argwhere(S["cw"] == k)))] ^= True
    return P


@pytest.mark.parametrize("version,level", [(2, "L"), (3, "H"), (5, "Q"), (7, "H")])
def test_certificate_holds_at_capacity_and_not_beyond(version, level):
    text = "https://e.x/abcd"
    T, _, _ = make_qr(text, level, version)
    S = structure(version, level)
    P = with_errors(T, S, 0)
    c = certificate(P, T, S)
    assert c["ok"] and (c["block_errors"] == S["cap"]).all()
    zb, zx = decode_all(to_image(P, px_per_cell=6, pad_cells=4))
    assert text in zb and text in zx
    assert not certificate(with_errors(T, S, 1), T, S)["ok"]


def test_certificate_refuses_any_function_module():
    T, _, _ = make_qr("abc", "H", 3)
    T2 = T.copy(); T2[0, 0] ^= True
    assert not certificate(T2, T, structure(3, "H"))["ok"]


@pytest.mark.parametrize("version", [1, 2, 6, 7, 14, 25, 40])
def test_tile_mask_covers_every_shared_pattern(version):
    n = 17 + 4 * version
    F, L = tile_mask(n), function_classes(version)
    assert F[np.isin(L, (1, 2, 3, 4))].all()
    if version >= 7:
        assert F[:6, n - 11:n - 8].all() and F[n - 11:n - 8, :6].all()
    assert not F[L == 0].any()
