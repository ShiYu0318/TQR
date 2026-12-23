"""Command-line tools: argument errors, exit codes, and JSON on stdout only."""
import json
import subprocess
import sys

import numpy as np
import pytest

from conftest import LINKS, ROOT, load_script

sculpture, tile = load_script("make_sculpture"), load_script("make_tile")


@pytest.mark.parametrize("args,message", [
    (["a", "b"], "takes 3 links, got 2"),
    (["a", "b", "c", "--mode", "2qr_wall"], "takes 2 links, got 3"),
    (["a", "b", ""], "must not be empty"),
    (["a", "b", "c", "--budget", "0"], "budget must be above 0"),
    (["a", "b", "c", "--budget", "1.1"], "at most 1"),
    (["a", "b", "c", "--budget", "nan"], "budget must be"),
    (["a", "b", "c", "--strut", "0"], "strut must be between"),
    (["a", "b", "c", "--strut", "0.5"], "strut must be between"),
    (["a", "b", "c", "--module-mm", "0"], "module-mm must be above 0"),
    (["a", "b", "c", "--boost", "-1"], "boost must be 0 or more"),
    (["a", "b", "c", "--boost", "x"], "boost must be a number"),
    (["a", "b", "c", "--level", "Z"], "invalid choice"),
    (["a", "b", "c", "--logo-text", "hi"], "need --mode 2qr_logo"),
    (["a", "b", "--mode", "2qr_logo", "--logo", "star", "--logo-text", "hi"], "goes with --logo text"),
    (["a", "b", "c", "--out", "/no/such/folder/x.stl"], "folder of --out"),
    (["a" * 4000, "b", "c"], "does not fit"),
])
def test_make_sculpture_rejects(args, message, capsys):
    with pytest.raises(SystemExit) as e:
        sculpture.main(args)
    out, err = capsys.readouterr()
    assert e.value.code == 2 and message in err and out == ""


def test_make_sculpture_report(tmp_path, capsys):
    assert sculpture.main([*LINKS, "--out", str(tmp_path / "s.stl")]) == 0
    out, err = capsys.readouterr()
    r = json.loads(out)
    assert r["certified"] == [True] * 3 and r["finders_clean"] == [True] * 3
    assert r["printed_pieces"] == 1 and r["watertight"] and "QR version 3" in err
    assert r["decoded"] == {"zbar": [True] * 3, "zxing": [True] * 3}
    assert (tmp_path / "s.stl").stat().st_size > 0


def test_uncertified_sculpture_exits_3(tmp_path, capsys):
    args = [*LINKS, "--relaxed", "--out", str(tmp_path / "s.stl")]
    assert sculpture.main(args) == 3
    out, err = capsys.readouterr()
    assert not all(json.loads(out)["certified"]) and "--relaxed" in err and "not certified" in err
    assert sculpture.main([*args, "--allow-uncertified"]) == 0


def test_make_sculpture_without_zbar(tmp_path):
    (tmp_path / "pyzbar.py").write_text("raise ImportError('Unable to find zbar shared library')\n")
    code = f"import sys, runpy; sys.path.insert(0, {str(tmp_path)!r}); sys.argv = sys.argv[1:]; runpy.run_path(sys.argv[0], run_name='__main__')"
    r = subprocess.run([sys.executable, "-c", code, str(ROOT / "scripts/make_sculpture.py"), *LINKS, "--method", "strut",
                        "--out", str(tmp_path / "s.stl")], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    d = json.loads(r.stdout)["decoded"]
    assert d["zbar"] is None and d["zxing"] == [True] * 3 and "libzbar0" in r.stderr


@pytest.mark.parametrize("args,message", [(["a", "b", "c", "d"], "exactly 5 links"), (["a", "b", "c", "d", "e", "f"], "exactly 5 links"),
                                          (["--hex", "a", "b", "c", "d", "e"], "exactly 7 links")])
def test_make_tile_rejects(args, message, capsys):
    with pytest.raises(SystemExit) as e:
        tile.main(args)
    assert e.value.code == 2 and message in capsys.readouterr().err


def test_make_tile_writes_nothing_when_a_view_fails(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(tile, "read", lambda im: ([], []))
    monkeypatch.setattr(tile, "render2", lambda *a, **k: None)
    args = [f"https://s.gd/{x}" for x in ("top5", "nor1", "eas3", "sou2", "wes4")] + ["--out", str(tmp_path / "t")]
    assert tile.main(args) == 3 and not list(tmp_path.iterdir())
    assert tile.main([*args, "--force"]) == 0
    assert sorted(p.name for p in tmp_path.iterdir()) == ["t_black.stl", "t_white.stl"]


def test_stl_check_reads_only_what_it_is_given(tmp_path):
    np.save(tmp_path / "m.npy", np.ones((3, 3, 3), bool))
    run = lambda *a: subprocess.run([sys.executable, str(ROOT / "scripts/stl_check.py"), *map(str, a)], capture_output=True, text=True)
    r = run(tmp_path / "m.npy")
    assert r.returncode == 0 and "pieces=1" in r.stdout and "F_best" not in r.stdout
    assert run(tmp_path / "none.stl").returncode == 2


def test_paths_outside_a_checkout_fail_clearly(tmp_path):
    pkg = tmp_path / "lib" / "site-packages" / "tqr"
    pkg.mkdir(parents=True)
    (pkg / "__init__.py").touch()
    (pkg / "paths.py").write_text((ROOT / "src/tqr/paths.py").read_text())
    code = f"import sys; sys.path.insert(0, {str(pkg.parent)!r}); import tqr.paths"
    r = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True)
    assert r.returncode != 0 and "pip install -e ." in r.stderr


def test_experiments_write_outside_the_committed_data(monkeypatch):
    from tqr import paths
    monkeypatch.setattr(sys, "argv", ["x.py"])
    assert paths.save_path(paths.DATA, "a.json") == paths.OUT / "data" / "a.json"
    monkeypatch.setattr(sys, "argv", ["x.py", "N", "--update-data"])
    assert paths.save_path(paths.DATA, "a.json") == paths.DATA / "a.json" and paths.script_args() == ["N"]
