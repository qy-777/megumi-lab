import ast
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


def _private_sdk_access(source):
    """Inspect imports and their local aliases without importing the inspected code."""
    nodes = list(ast.walk(ast.parse(source)))
    aliases = set()
    loaders = {"__import__", "importlib.import_module"}
    for node in nodes:
        if not isinstance(node, (ast.Import, ast.ImportFrom)) or getattr(node, "level", 0):
            continue
        for item in node.names:
            name = f"{node.module}.{item.name}" if isinstance(node, ast.ImportFrom) else item.name
            if name == "importlib.import_module":
                loaders.add(item.asname or item.name)
            elif name == "importlib" and item.asname:
                loaders.add(item.asname + ".import_module")
            if name.split(".")[0] not in {"megumi", "megumi_run_tools"}:
                continue
            if any(part.startswith("_") or part == "*" for part in name.split(".")):
                yield node.lineno, name
            aliases.add(item.asname or item.name.split(".")[0])

    for node in nodes:
        if isinstance(node, ast.Attribute):
            base, member = node.value, node.attr
        elif isinstance(node, ast.Call) and node.args:
            name = ast.unparse(node.func)
            if name in loaders:
                target = getattr(node.args[0], "value", None)
                if isinstance(target, str) and target.split(".")[0] in {"megumi", "megumi_run_tools"}:
                    yield node.lineno, target  # SDK imports must be statically reviewable.
                continue
            if name != "getattr" or len(node.args) < 2:
                continue
            base, member = node.args[0], getattr(node.args[1], "value", None)
        else:
            continue
        if not isinstance(member, str) or not member.startswith("_") or member in {"__file__", "__name__"}:
            continue
        while isinstance(base, ast.Attribute):
            base = base.value
        if isinstance(base, ast.Name) and base.id in aliases:
            yield node.lineno, member


@pytest.mark.parametrize("source", [
    "from megumi.runtime.adapter import _private as public",
    "import megumi.runtime._private as public",
    "from megumi.runtime import adapter as sdk\nsdk._private()",
    "import megumi as sdk\nsdk.runtime.adapter._private()",
    "import megumi_run_tools as tools\ngetattr(tools, '_private')",
    "from megumi import *",
    "from importlib import import_module as load\nload('megumi._internal')",
])
def test_private_sdk_access_is_detected(source):
    assert list(_private_sdk_access(source))
    assert not list(_private_sdk_access("from megumi import parse_interventions as parse\nparse([])"))


def test_public_sdk_boundary():
    root = Path(__file__).resolve().parents[1]
    files = [root / "bootstrap.py", root / "smoke.py"]
    for folder in ("lab", "tests"):
        files.extend((root / folder).rglob("*.py"))
    for file in files:
        assert not list(_private_sdk_access(file.read_text("utf8"))), file

    # The worker runs Python bootstrap strings outside the regular module tree.
    import re
    worker = (root / "lab/worker.js").read_text("utf8")
    snippets = re.findall(r"py\.runPython(?:Async)?\((.+)\)", worker)
    assert len(snippets) >= 2
    for literal in snippets:
        assert not list(_private_sdk_access(ast.literal_eval(literal))), literal


def test_release_pin_matches_manifest_and_public_api():
    from megumi import parse_interventions
    manifest = verify()
    assert manifest["version"] == "1.1.0"
    wheel = f"megumi_engine-{manifest['version']}-py3-none-any.whl"
    assert (RELEASE.parents[1] / "requirements-sdk.txt").read_text().strip() == (
        f"./vendor/s1/{wheel} --hash=sha256:{manifest['sha256'][wheel]}"
    )
    assert parse_interventions([dict(op="clamp_budget", actor=0, amount=1)]).ops[0].active(0)
