"""STL export must stay watertight after a write/read round trip (what scripts/stl_check.py checks), not only in memory."""
import io

import numpy as np
import pytest
import trimesh

from tqr.export_manifold import mask_to_mesh
from tqr.tri import strut_fine


def round_trip(M, scale):
    tm, _, pieces = mask_to_mesh(M, scale)
    buf = io.BytesIO()
    tm.export(buf, file_type="stl")
    buf.seek(0)
    back = trimesh.load(buf, file_type="stl")
    assert back.is_watertight
    assert len(back.split(only_watertight=False)) == pieces
    assert back.volume == pytest.approx(M.sum() * scale ** 3, rel=0.02)


def test_demo_sculpture(demo):
    V, E, _ = demo
    round_trip(strut_fine(V, E, 5), 3.0 / 5)


def test_thin_walls_touching_along_edges_and_corners():
    block = np.random.default_rng(0).random((24, 24, 8)) < 0.35
    block[:, :, 0] = True
    round_trip(block, 0.4)
