"""Printability checks for exported STLs and voxel models: watertightness, winding, volume, pieces, enclosed voids.

usage: python scripts/stl_check.py [FILE.stl | FILE.npy ...]     (no files: the models in the repository)
"""
import argparse
from pathlib import Path
import numpy as np
import trimesh
from scipy import ndimage

def check_stl(path):
    tm = trimesh.load(path)   # STL has no shared vertices: they must be merged (process=True) before any topology check
    print(f"{path}: watertight={tm.is_watertight} winding={tm.is_winding_consistent} bodies={len(tm.split(only_watertight=False))} volume={tm.volume/1000:.2f} cm3 tris={len(tm.faces)}")

def check_voids(npy):
    F = np.load(npy).astype(bool)
    lab, n = ndimage.label(~F)
    border = set(np.unique(np.concatenate([lab[0].ravel(), lab[-1].ravel(), lab[:, 0].ravel(), lab[:, -1].ravel(), lab[:, :, 0].ravel(), lab[:, :, -1].ravel()])))
    voids = [c for c in range(1, n + 1) if c not in border]
    pieces = ndimage.label(F, structure=ndimage.generate_binary_structure(3, 1))[1]
    print(f"{npy}: face-connected pieces={pieces} enclosed voids={len(voids)}")

if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Printability checks for STL files and .npy voxel models.")
    ap.add_argument("files", nargs="*", type=Path, help="default: the models in the repository")
    files = ap.parse_args().files
    if not files:
        from tqr.paths import DATA, MODELS
        files = [MODELS / f"{m}.stl" for m in ("silhouette_sculpture", "fiveview_tile_white", "fiveview_tile_black",
                                               "sculpture_bridge_strut", "sculpture_2qr_wall")] + [DATA / "F_best.npy"]
    for p in files:
        if not p.is_file():
            ap.error(f"no such file: {p}")
    for p in files:
        (check_voids if p.suffix == ".npy" else check_stl)(p)
