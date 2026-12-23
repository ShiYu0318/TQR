"""Build the five-view tile, check all five design views and export two aligned STLs (white body, black body).

usage: python scripts/make_tile.py URL_TOP URL_NORTH URL_EAST URL_SOUTH URL_WEST [--out PREFIX] [--force]
       python scripts/make_tile.py --hex URL_TOP URL_15 URL_75 URL_135 URL_195 URL_255 URL_315 [--out PREFIX] [--force]

Writes PREFIX_white.stl and PREFIX_black.stl (default prefix fiveview_tile).
With --hex it builds the seven-view tile (sevenview_tile); the side numbers are the viewer's compass bearing in degrees.
exit codes: 0 done; 2 bad arguments; 3 a design view does not decode, and no STL is written unless --force
"""
import argparse, sys
from pathlib import Path
import numpy as np
from qrcode.exceptions import DataOverflowError
from tqr.egg2 import AZ, build_tile2, render2
from tqr.eggcrate import BLACK, WHITE, read
from tqr.export_manifold import mask_to_mesh
from tqr.hextile import make as make_hex
from tqr.qr3 import DecoderMissing, qr_matrix

P, MODULE_MM = 12, 5.0


def main(argv=None):
    ap = argparse.ArgumentParser(description="Five-view QR tile as two aligned STLs.",
                                 epilog="exit codes: 0 done; 2 bad arguments; 3 a view does not decode (no STL unless --force)")
    ap.add_argument("links", nargs="+", metavar="URL", help="top, north, east, south and west link; with --hex: top, then the viewers at 15, 75, 135, 195, 255 and 315 degrees")
    ap.add_argument("--hex", action="store_true", help="seven views (six sides) instead of five")
    ap.add_argument("--out", help="prefix of the two STL files (default fiveview_tile, or sevenview_tile with --hex)")
    ap.add_argument("--force", action="store_true", help="write the STLs even if a view does not decode")
    a = ap.parse_args(argv)
    a.out = a.out or ("sevenview_tile" if a.hex else "fiveview_tile")
    if a.hex and len(a.links) != 7:
        ap.error(f"--hex takes exactly 7 links (top and six sides), got {len(a.links)}")
    if not a.hex and len(a.links) != 5:
        ap.error(f"takes exactly 5 links (top, north, east, south, west), got {len(a.links)}")
    if any(not l.strip() for l in a.links):
        ap.error("links must not be empty")
    if not Path(a.out).resolve().parent.is_dir():
        ap.error(f"the folder of --out does not exist: {a.out}")
    if a.hex:
        try:
            ok = make_hex(a.links, MODULE_MM, a.out, a.force)
        except (DataOverflowError, ValueError) as e:
            ap.error(f"a link does not fit in a QR code: {e}")
        except DecoderMissing as e:
            print(f"error: cannot check the views: {e}", file=sys.stderr)
            return 3
        if not ok and not a.force:
            print("error: a view is not readable, no STL written (use --force to write it anyway)", file=sys.stderr)
        return 0 if ok or a.force else 3
    urls = dict(zip("TNESW", a.links))
    try:
        Q = {v: qr_matrix(u) for v, u in urls.items()}
        n = max(q.shape[0] for q in Q.values())
        Q = {v: qr_matrix(u, version=(n - 17) // 4) for v, u in urls.items()}   # all five must share one QR version
    except (DataOverflowError, ValueError) as e:
        ap.error(f"a link does not fit in a QR code: {e}")
    G, _, _ = build_tile2(Q, p=P, h=10)
    scale = max(1.0, G.shape[0] / 444)                   # 444 voxels: a version 3 tile, seen at 480 px from 900 voxels
    res, dist = round(480 * scale), 900 * scale
    print(f"QR version {(n - 17) // 4}; checking the views from {dist * MODULE_MM / P / 10:.0f} cm at {res} px", file=sys.stderr, flush=True)
    failed = []
    for v, el in (("T", 90), ("N", 40), ("E", 40), ("S", 40), ("W", 40)):
        try:
            zb, zx = read(render2(G, AZ.get(v, 0), el, dist, res=res))
        except DecoderMissing as e:
            print(f"error: cannot check the views: {e}", file=sys.stderr)
            return 3
        ok = urls[v] in set(zb) | {t for t, _ in zx}
        print(v, "OK" if ok else "FAILED", flush=True)
        if not ok:
            failed.append(v)
    if failed and not a.force:
        print(f"error: {', '.join(failed)} not readable, no STL written (use --force to write it anyway)", file=sys.stderr)
        return 3
    Gz = np.concatenate([np.full(G.shape[:2] + (3,), WHITE, np.uint8), G], axis=2)
    for col, name in ((WHITE, "white"), (BLACK, "black")):
        tm, _, _ = mask_to_mesh(Gz == col, MODULE_MM / P)
        tm.export(f"{a.out}_{name}.stl")
    print(f"wrote {a.out}_white.stl / {a.out}_black.stl")
    return 0


if __name__ == "__main__":
    sys.exit(main())
