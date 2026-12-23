"""Seven-view hex tile: cell geometry, decoding of all seven directions in simulation, watertight two-colour STLs."""
import io

import numpy as np
import pytest
import trimesh

from tqr import hextile as hx
from tqr.eggcrate import read

LINKS = ["https://s.gd/top5"] + [f"https://s.gd/az{a:03d}" for a in hx.AZIMUTHS]


@pytest.fixture(scope="module")
def tile():
    return hx.build(LINKS)


def test_cells_fill_a_square_lattice_and_walls_face_the_viewers():
    x, y = hx.VERTS.T
    assert abs(np.sum(x * np.roll(y, -1) - y * np.roll(x, -1)) / 2 - 1) < 1e-9
    assert sorted(map(tuple, hx.NEIGHBOUR.tolist())) == [(-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0)]
    for wall, normal in enumerate(hx.NORMALS):
        a = np.radians(hx.AZIMUTHS[hx.WALL_VIEW[wall]])
        assert np.allclose(normal, (np.sin(a), np.cos(a)))


def test_every_direction_reads_only_its_own_link_and_is_not_mirrored(tile):
    maps = hx.height_map(tile)
    for link, az, el in zip(LINKS, (0,) + hx.AZIMUTHS, (90,) + (45,) * 6):
        zbar, zxing = read(hx.render(tile, az, el, maps=maps))
        assert zxing == [(link, False)], (az, zxing)
        assert set(zbar) <= {link}


def test_stls_are_watertight_and_do_not_overlap(tile):
    back = {}
    for name, mesh in hx.meshes(tile, 5.0).items():
        buf = io.BytesIO()
        mesh.export(buf, file_type="stl")
        buf.seek(0)
        back[name] = trimesh.load(buf, file_type="stl")
        assert back[name].is_watertight and back[name].is_winding_consistent
    wall, _, _ = hx.height_map(tile)
    exact = (tile.size * 5.0) ** 2 * (1.25 + 0.42) + (wall != 6).mean() * (tile.size * 5.0) ** 2 * tile.height * 5.0
    assert abs(sum(m.volume for m in back.values()) / exact - 1) < 0.03
    shared = trimesh.boolean.intersection(list(back.values()), engine="manifold")
    assert shared.volume / exact < 0.02


def test_seven_links_are_required():
    with pytest.raises(ValueError):
        hx.build(LINKS[:5])
