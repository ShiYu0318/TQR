"""Generate a tri-view silhouette QR sculpture and export a watertight STL.

usage:
  python scripts/make_sculpture.py --mode 3qr --method bridge+strut URL_TOP URL_FRONT URL_SIDE
  python scripts/make_sculpture.py --mode 2qr_wall --method bridge+strut URL_TOP URL_FRONT
  python scripts/make_sculpture.py --mode 2qr_logo --logo heart --method bridge+strut URL_TOP URL_FRONT

methods: strut | bridge+strut | bridge | free | dust   (bridge / free / dust give several separate pieces)

The report is one JSON line on stdout; progress and warnings go to stderr.
exit codes: 0 done; 2 bad arguments; 3 the STL was written but a QR view is not certified (see --allow-uncertified)
"""
import argparse, json, sys
from pathlib import Path
import numpy as np
from qrcode.exceptions import DataOverflowError
from tqr.export_manifold import mask_to_mesh
from tqr.qr3 import DecoderMissing, to_image, zbar_decode, zxing_decode
from tqr.tri import (build_views, connect_pieces, evaluate_views, feasible_set, printed_pieces, project, solve_bridge,
                     solve_free_greedy, solve_strut, strut_fine, strut_views)

LINKS = {"3qr": 3, "2qr_wall": 2, "2qr_logo": 2}


def number(name, test, rule, kind=float):
    def parse(text):
        try:
            x = kind(text)
        except ValueError:
            raise argparse.ArgumentTypeError(f"{name} must be a number, not {text!r}")
        if not test(x):
            raise argparse.ArgumentTypeError(f"{name} must be {rule}, not {text}")
        return x
    return parse


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description="Tri-view silhouette QR sculpture to a watertight STL.",
                                 epilog="exit codes: 0 done; 2 bad arguments; 3 the STL was written but a QR view is not certified")
    ap.add_argument("links", nargs="+", help="top, front and side link (3qr) or top and front link (2qr_*)")
    ap.add_argument("--mode", default="3qr", choices=list(LINKS))
    ap.add_argument("--method", default="bridge+strut", choices=["strut", "bridge+strut", "bridge", "free", "dust"])
    ap.add_argument("--level", default="H", choices=["L", "M", "Q", "H"], help="error-correction level (default H)")
    ap.add_argument("--logo", choices=["heart", "star", "ring", "text"], help="side image for 2qr_logo (default heart)")
    ap.add_argument("--logo-text", help="text for --logo text (default NCU); implies --logo text")
    ap.add_argument("--budget", type=number("budget", lambda x: 0 < x <= 1, "above 0 and at most 1"), default=0.5,
                    help="share of the error correction that bridges may use (default 0.5)")
    ap.add_argument("--boost", type=number("boost", lambda x: x >= 0, "0 or more", int), default=0,
                    help="QR versions to add on top of the smallest that fits")
    ap.add_argument("--module-mm", type=number("module-mm", lambda x: 0 < x < float("inf"), "above 0"), default=3.0)
    ap.add_argument("--strut", type=number("strut", lambda x: 0.05 <= x <= 0.34, "between 0.05 and 0.34"), default=0.2,
                    help="strut width as a fraction of the module, rounded to 1/k (default 0.2)")
    ap.add_argument("--relaxed", action="store_true", help="let bridges darken separator, timing and alignment modules; not certified")
    ap.add_argument("--allow-uncertified", action="store_true", help="exit 0 even if a QR view is not certified")
    ap.add_argument("--out", default="sculpture.stl")
    a = ap.parse_args(argv)
    if len(a.links) != LINKS[a.mode]:
        ap.error(f"--mode {a.mode} takes {LINKS[a.mode]} links, got {len(a.links)}")
    if any(not l.strip() for l in a.links):
        ap.error("links must not be empty")
    if (a.logo or a.logo_text is not None) and a.mode != "2qr_logo":
        ap.error("--logo and --logo-text need --mode 2qr_logo")
    if a.logo_text is not None:
        if not a.logo_text.strip():
            ap.error("--logo-text must not be empty")
        if a.logo not in (None, "text"):
            ap.error("--logo-text goes with --logo text")
        a.logo = "text"
    if not Path(a.out).resolve().parent.is_dir():
        ap.error(f"the folder of --out does not exist: {a.out}")
    return ap, a


def note(text):
    print(text, file=sys.stderr, flush=True)


def decode_report(F, views, links, k):
    """Which QR views each decoder reads in the sharp orthographic image of the finished model; None if not installed."""
    out = {}
    for name, read in (("zbar", lambda im: [r.data.decode("utf-8", "replace") for r in zbar_decode(im)]),
                       ("zxing", lambda im: [r.text for r in zxing_decode(im)])):
        try:
            out[name] = [link in read(to_image(P, px_per_cell=2, pad_cells=4 * k))
                         for v, P, link in zip(views, project(F), links) if v.kind == "qr"]
        except DecoderMissing as e:
            note(f"note: not checked with {name}: {e}")
            out[name] = None
    return out


def main(argv=None):
    ap, a = parse_args(argv)
    try:
        views = build_views(a.links, a.mode, a.level, budget_frac=a.budget, logo_kind=a.logo or "heart",
                            logo_text=a.logo_text or "NCU", version_boost=a.boost, allow_func=(2, 3, 4) if a.relaxed else ())
    except (DataOverflowError, ValueError) as e:
        ap.error(f"a link does not fit in a QR code at level {a.level}: {e}")
    if a.relaxed:
        note("warning: --relaxed lets bridges darken function patterns, so views are usually not certified and may not scan")
    n, version = views[0].T.shape[0], int(views[0].S["version"])
    k = max(2, int(round(1 / a.strut)))          # strut = 1 fine voxel of k per module
    note(f"QR version {version} ({n} modules), method {a.method}")
    if a.method.startswith("bridge") and n >= 45:
        s = 2.5 * (n / 29) ** 4                  # measured: about 2.5 s at 29 modules, 14 s at 45, 34 s at 57
        note(f"large code: bridging may take about {f'{s:.0f} s' if s < 120 else f'{s / 60:.0f} min'}")
    E = np.zeros((0, 2), int)
    if a.method == "strut":
        V, E, _ = solve_strut(views)
    elif a.method.startswith("bridge"):
        V, _ = solve_bridge(views)
        if a.method == "bridge+strut":
            note("adding struts")
            E = connect_pieces(V, views)
    elif a.method == "free":
        V = solve_free_greedy(views)
    else:
        V = feasible_set(views)
    note("building the mesh")
    F = strut_fine(V, E, k) if len(E) else np.kron(V, np.ones((k, k, k), bool))
    tm, _, _ = mask_to_mesh(F, a.module_mm / k)
    tm.export(a.out)
    ev = [e for v, e in zip(views, evaluate_views(V, views)) if v.kind == "qr"]
    shown = [s for s in strut_views(V, E, views, 1 / k) if s]
    certified = [bool(e["ok"] and s["ok"]) for e, s in zip(ev, shown)]
    report = {
        "out": a.out, "qr_version": version, "level": a.level, "size_mm": round(n * a.module_mm, 1),
        "cubes": int(V.sum()), "struts": int(len(E)), "strut_width": round(1 / k, 3),
        "printed_pieces": printed_pieces(V, E), "watertight": bool(tm.is_watertight),
        "certified": certified,
        "block_errors": [list(map(int, e["block_errors"])) + ["/"] + list(map(int, e["cap"])) for e in ev],
        "finder_crossings": [s["finder_crossings"] for s in shown],
        "separator_crossings": [s["separator_crossings"] for s in shown],
        "finders_clean": [s["finders_clean"] for s in shown],
        "decoded": decode_report(F, views, a.links, k),
    }
    print(json.dumps(report, ensure_ascii=False))
    names = ("top", "front", "side")
    for name, ok in (report["decoded"] or {}).items():
        if ok and not all(ok):
            note(f"warning: {name} does not read the {', '.join(x for x, o in zip(names, ok) if not o)} view in a sharp image")
    if not all(certified):
        note(f"warning: not certified: {', '.join(x for x, o in zip(names, certified) if not o)}")
        return 0 if a.allow_uncertified else 3
    return 0


if __name__ == "__main__":
    sys.exit(main())
