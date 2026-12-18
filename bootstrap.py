"""Fetch pinned megumi-lab inputs. Offline runs use the verified checkout-local cache."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.error import URLError
from urllib.request import urlopen
from time import sleep
from zipfile import ZipFile
import argparse
import json

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / "vendor/s1"
RELEASE = "https://github.com/qy-777/megumi/releases/download/engine-v1.0.0/"
INPUT_SHA256 = "e2c2b9f366763cc0d752e746cd133916f67271d772de7b67a2799356bd677755"
BROWSER_SHA256 = "42721171a848210688d142e54b20253e5f3d4b836dde14906c649a8330a79e2e"

WHEEL_PATH, PIN = (ROOT / "requirements-sdk.txt").read_text("utf8").strip().split(" --hash=sha256:")
WHEEL = Path(WHEEL_PATH).name


def publish(target, data):
    if target.exists() and target.read_bytes() == data:
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=target.parent, delete=False) as f:
        f.write(data)
    Path(f.name).replace(target)


def read(name, digest):
    target = CACHE / name
    if target.is_file():
        payload = target.read_bytes()
    else:
        if OFFLINE:
            raise FileNotFoundError(target)
        for attempt in range(3):
            try:
                with urlopen(RELEASE + name, timeout=60) as response:
                    payload = response.read()
                break
            except (URLError, TimeoutError):
                if attempt == 2:
                    raise
                sleep(2**attempt)
    if sha256(payload).hexdigest() != digest:
        raise ValueError(f"SHA-256 mismatch: {target}")
    publish(target, payload)
    return payload


def browser():
    release = read("browser-sdk.zip", BROWSER_SHA256)
    manifest = json.loads((CACHE / "manifest.json").read_bytes())
    with ZipFile(BytesIO(release)) as z:
        names = set(manifest["sha256"]) - {WHEEL}
        if names != set(z.namelist()):
            raise ValueError("Unexpected browser files")
        for name in names:
            data = z.read(name)
            if sha256(data).hexdigest() != manifest["sha256"][name]:
                raise ValueError(name)
            publish(CACHE / name, data)


def examples():
    with ZipFile(BytesIO(read("reference-inputs.zip", INPUT_SHA256))) as z:
        for key in ("megumi_prototype", "hierarchy_report"):
            for doc in ("scenario.yaml", "ui.yaml"):
                name = key + "/" + doc
                publish(CACHE / "examples" / name, z.read(name))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--offline", action="store_true")
    OFFLINE = parser.parse_args().offline
    read(WHEEL, PIN)
    browser()
    examples()
    print("Verified", WHEEL, PIN)
