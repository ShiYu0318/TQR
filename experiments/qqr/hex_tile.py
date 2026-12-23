"""Seven-view hex tile in simulation: which directions decode (ZXing), over which elevations and azimuth offsets.
usage: python experiments/qqr/hex_tile.py [sweep|azimuth|variants|voxel] [link sets, e.g. 1,2,3]
X = the right link and nothing else, . = nothing, ! = another direction's link, M = read as mirrored"""
import sys
import numpy as np
from tqr.eggcrate import read
from tqr.egg2 import render2
from tqr.hextile import AZIMUTHS, build, feature_sizes, height_map, render, to_voxels


def links_for(seed):
    rng = np.random.default_rng(seed)
    return ["https://s.gd/" + "".join(rng.choice(list("abcdefghijkmnpqrstuvwxyz23456789"), 4)) for _ in range(7)]


def mark(im, link):
    zx = read(im)[1]
    got = {t for t, _ in zx}
    return "!" if got - {link} else "M" if any(m for _, m in zx) else "X" if got else "."


def rows(links, els, daz=0, side=range(6), top=(70, 75, 80, 85, 90), light="mixed", dist=60, res=600, **kw):
    tile = build(links, **kw)
    maps = height_map(tile)
    shot = lambda az, el: render(tile, az, el, maps=maps, light=light, dist=dist, res=res, blur=0.8 * res / 600)
    out = ["".join(mark(shot(AZIMUTHS[k] + daz, el), links[k + 1]) for el in els) for k in side]
    return out + ["top " + "".join(mark(shot(daz, el), links[0]) for el in top)] if top else out


if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else "sweep"
    sets = [int(s) for s in (sys.argv[2] if len(sys.argv) > 2 else "1,2,3").split(",")]
    els = range(25, 66, 5)
    print("elevations", list(els), "azimuths", AZIMUTHS)
    for s in sets:
        links = links_for(s)
        if what == "sweep":
            print("set", s, rows(links, els), flush=True)
        elif what == "azimuth":
            for daz in (-15, -10, -5, 5, 10, 15):
                print("set", s, "offset", daz, rows(links, (40, 45), daz, top=()), flush=True)
        elif what == "variants":
            for kw in (dict(strip=0), dict(skin=0.1), dict(skin=0.125), dict(light="flash"), dict(light="overhead"),
                       dict(dist=40), dict(dist=90), dict(res=900), dict(version=5)):
                print("set", s, kw, rows(links, (35, 40, 45, 50), top=(90,), **kw), flush=True)
        elif what == "voxel":
            G = to_voxels(build(links))
            print("set", s, "voxel model, egg2.render2 at 40 degrees:",
                  "".join(mark(render2(G, az, 40, 60 * 24), links[k + 1]) for k, az in enumerate(AZIMUTHS)), flush=True)
    print({mm: {k: round(float(v), 2) for k, v in feature_sizes(mm).items()} for mm in (5, 8)})
