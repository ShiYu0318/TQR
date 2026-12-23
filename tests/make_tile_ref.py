"""Write tests/fixtures/js_ref_tile.json: five-view tiles built by egg2.build_tile2, which the JS port in
src/js/qqr_core.js must reproduce voxel by voxel (packages/tri-core/test/tile.test.js).

usage (from any directory):  python tests/make_tile_ref.py
"""
import base64
import json
import zlib
from pathlib import Path

import numpy as np

from tqr.egg2 import VIEWS, build_tile2
from tqr.qr3 import qr_matrix

OUT = Path(__file__).resolve().parent / "fixtures" / "js_ref_tile.json"

SETS = {
    # the demo tile's links, all version 3, with the make_tile.py geometry
    "demo": (["https://s.gd/top5", "https://s.gd/nor1", "https://s.gd/eas3", "https://s.gd/sou2", "https://s.gd/wes4"],
             dict(p=12, h=10, border=4)),
    # links that need different versions on their own, brought to the largest; another geometry
    "mixed": (["https://example.com/a", "https://a.co", "https://example.com/tile/north/side/42",
               "https://example.org/s", "HTTPS://B.CO/7"], dict(p=7, h=5, border=2)),
}


def pack(a):
    """uint8 array -> base64 of its deflated bytes, C order"""
    return base64.b64encode(zlib.compress(np.ascontiguousarray(a, np.uint8).tobytes(), 9)).decode()


ref = {}
for name, (links, geo) in SETS.items():
    natural = [(qr_matrix(u).shape[0] - 17) // 4 for u in links]
    version = max(natural)
    Q = {v: qr_matrix(u, version=version) for v, u in zip(VIEWS, links)}
    G, _, rots = build_tile2(Q, **geo)
    walls = G[:, :, 1:-1]
    assert (walls == walls[:, :, :1]).all()              # so floor, one wall layer and cap hold the whole array
    ref[name] = {"links": links, "natural": natural, "version": version, **geo, "shape": list(G.shape),
                 "rots": [int(rots[v]) for v in VIEWS], "qr": [pack(Q[v]) for v in VIEWS],
                 "floor": pack(G[:, :, 0]), "wall": pack(G[:, :, 1]), "cap": pack(G[:, :, -1])}
    print(f"{name}: versions {natural} -> {version}, voxels {G.shape}")
OUT.write_text(json.dumps(ref, separators=(",", ":")))
print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KB)")
