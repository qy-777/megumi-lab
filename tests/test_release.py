import hashlib
import json
from pathlib import Path
import shutil
from zipfile import ZipFile

import pytest

from lab.build import catalog
from lab.experiment import prepare
from lab.release import RELEASE, RUNTIME, publish, verify, validate_example, validators


def test_preserve_original_site_fingerprints_and_schemas():
    expected = json.loads(Path(__file__).with_name("fingerprints.json").read_bytes())
    observed = {}
    checks = dict(validators())
    for item in catalog():
        world, _, _, _, ui, *_ = prepare(item["raw"], item["id"], {})
        validate_example(checks, world, ui, item["initial"])
        observed[item["id"]] = item["initial"]["bundle"]["fingerprint"]
    assert observed == expected


def test_only_identical_browser_outputs_are_published(tmp_path):
    manifest = publish(tmp_path)
    public = tmp_path / "engine"
    expected = {n for n in manifest["sha256"] if not n.endswith(".whl")}
    assert {f.name for f in public.iterdir()} == expected | {"manifest.json"}
    for n in expected:
        assert hashlib.sha256((public / n).read_bytes()).hexdigest() == manifest["sha256"][n]
    with ZipFile(public / RUNTIME) as overlay:
        assert all(n.startswith("megumi/") for n in overlay.namelist())


@pytest.mark.parametrize("filename", [RUNTIME, "player_view.schema.json"])
def test_reject_damaged_artifact(tmp_path, filename):
    local = tmp_path / "s1"
    shutil.copytree(RELEASE, local)
    (local / filename).write_bytes(b"changed")
    with pytest.raises(ValueError, match="S1 artifact mismatch"):
        verify(local)


def test_release_inputs_are_not_vendored():
    import subprocess
    root = Path(__file__).resolve().parents[1]
    tracked = subprocess.check_output(
        ["git", "ls-files", "--", *['vendor', 'lab/examples']], cwd=root, text=True
    )
    assert tracked.splitlines() == ['vendor/s1/manifest.json']


def test_lab_import_boundary():
    import ast
    root = Path(__file__).resolve().parents[1]
    for file in (root / "lab").rglob("*.py"):
        for node in ast.walk(ast.parse(file.read_text("utf8"))):
            if isinstance(node, ast.Attribute):
                assert ast.unparse(node) != "sys.path", file
            if isinstance(node, (ast.Import, ast.ImportFrom)):
                names = [node.module or ""] if isinstance(node, ast.ImportFrom) else [n.name for n in node.names]
                for name in names:
                    assert name.split(".")[0] not in {
                        "megumi_studio", "megumi_benchmark", "apps", "tracks", "studio", "agent4cuda"
                    }, file
