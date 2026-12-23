"""Repository paths, so scripts give the same result from any working directory.

Requires an editable install (`pip install -e .`), which keeps this file inside the repository.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if not (ROOT / "experiments").is_dir():
    raise ImportError(f"tqr.paths needs the repository's experiments/ and models/, but tqr is installed in {Path(__file__).parent}. "
                      "Clone the repository and install it with `pip install -e .`")
JS = ROOT / "src" / "js"                          # tri_core.js, qr_tables.json
DATA = ROOT / "experiments" / "data"              # *.json, *.npy produced by experiments
FIGURES = ROOT / "experiments" / "figures"        # experiment screenshots and renders
MODELS = ROOT / "models"                          # printable STL files
OUT = ROOT / "experiments" / "out"                # where experiments write by default; not committed

try:  # extra paths of a local checkout, if it defines any
    from ._local_paths import *  # noqa: F401,F403
except ImportError:
    pass

UPDATE_FLAG = "--update-data"


def save_path(folder, name):
    """Where an experiment writes `name`: experiments/out/<folder>/, or the committed `folder` itself when the command
    line has --update-data."""
    d = folder if UPDATE_FLAG in sys.argv else OUT / folder.name
    d.mkdir(parents=True, exist_ok=True)
    return d / name


def script_args():
    """Command-line arguments without --update-data."""
    return [a for a in sys.argv[1:] if a != UPDATE_FLAG]
