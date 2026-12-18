"""Check S1 artifacts without opening a source checkout or collecting its modules."""
from hashlib import sha256
from importlib.metadata import distribution
import json
from pathlib import Path
import shutil
from zipfile import ZipFile

from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parents[1]
RELEASE = ROOT / "vendor/s1"
RUNTIME = "megumi_browser_runtime.zip"
CONTRACTS = ("world", "ui", "player_view", "replay")


def verify(directory=RELEASE):
    manifest = json.loads((directory / "manifest.json").read_bytes())
    hashes = manifest["sha256"]
    wheel = f"megumi_engine-{manifest['version']}-py3-none-any.whl"
    expected = {wheel, RUNTIME, "action_menu.js", *(name + ".schema.json" for name in CONTRACTS)}
    if set(hashes) != expected:
        raise ValueError("S1 release inventory mismatch")
    for filename, digest in hashes.items():
        if sha256((directory / filename).read_bytes()).hexdigest() != digest:
            raise ValueError("S1 artifact mismatch: " + filename)
    installed = distribution("megumi-engine")
    origin = json.loads(installed.read_text("direct_url.json") or "{}")
    if (installed.version != manifest["version"]
            or origin.get("archive_info", {}).get("hashes", {}).get("sha256") != hashes[wheel]):
        raise ValueError("install the matching wheel from requirements-sdk.txt")
    with ZipFile(directory / wheel) as whl, ZipFile(directory / RUNTIME) as overlay:
        modules = {n for n in whl.namelist() if n.startswith("megumi/") and n.endswith(".py")}
        if modules != set(overlay.namelist()):
            raise ValueError("runtime inventory differs from native wheel")
        for n in modules:
            if whl.read(n) != overlay.read(n) or whl.read(n) != Path(installed.locate_file(n)).read_bytes():
                raise ValueError("runtime differs from installed SDK: " + n)
    return manifest


def publish(out):
    manifest = verify()
    target = out / "engine"
    target.mkdir(parents=True, exist_ok=True)
    for name in manifest["sha256"]:
        if name.endswith(".whl"):
            continue
        shutil.copyfile(RELEASE / name, target / name)
    shutil.copyfile(RELEASE / "manifest.json", target / "manifest.json")
    return manifest


def validators():
    for key in CONTRACTS:
        schema = json.loads((RELEASE / (key + ".schema.json")).read_bytes())
        Draft202012Validator.check_schema(schema)
        yield key, Draft202012Validator(schema)


def validate_example(checks, world, ui, run):
    checks["world"].validate(world.model_dump(mode="json"))
    checks["ui"].validate(ui.model_dump(mode="json"))
    data = json.loads(json.dumps(run, allow_nan=False))
    checks["replay"].validate(data["bundle"])
    for frame in data["frames"]:
        for menu in frame["menus"]:
            checks["player_view"].validate(menu)
