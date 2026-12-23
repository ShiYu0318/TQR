"""Shared by the Python tests: run them with `pytest tests` from the repository root."""
import importlib.util
from pathlib import Path

import numpy as np
import pytest

from tqr.tri import build_views, connect_pieces, solve_bridge

ROOT = Path(__file__).resolve().parents[1]
LINKS = ["https://s.gd/aaa1", "https://s.gd/bbb2", "https://s.gd/ccc3"]


def ring(s):
    """A dark ring on a light square: a typical small centre logo."""
    yy, xx = np.mgrid[0:s, 0:s]
    r = np.hypot(yy - (s - 1) / 2, xx - (s - 1) / 2)
    return (r <= s / 2 - 0.5) & (r >= s / 2 - 2.5)


def solve(links, mode="3qr", **kw):
    """(cubes, struts, views) of a bridge+strut sculpture"""
    views = build_views(links, mode, **kw)
    V, _ = solve_bridge(views)
    return V, connect_pieces(V, views), views


def load_script(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts" / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


@pytest.fixture(scope="session")
def demo():
    return solve(LINKS)
