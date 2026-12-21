"""Fetch immutable artifacts before installing the current workshop in its own venv."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib
import json
import sys
import time
import urllib.request

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
LOCK = json.loads((HERE / "lock.json").read_bytes())
CACHE = ROOT / "vendor/current" / LOCK["version"]
VERSION = LOCK["version"]


def digest(data):
    return hashlib.sha256(data).hexdigest()


def check(ok, message):
    if not ok:
        raise ValueError(message)


def fetch(row):
    name, url, expected = row
    check(Path(name).name == name and url.startswith("https://"), name)
    path = CACHE / name
    if path.exists():
        check(digest(path.read_bytes()) == expected, f"corrupt cache: {name}")
        return
    check("--offline" not in sys.argv, f"missing cache: {name}")
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=90) as r:
                data = r.read(64 * 1024 * 1024)
            check(digest(data) == expected, f"hash mismatch: {name}")
            path.write_bytes(data)
            return
        except OSError:
            if attempt == 3:
                raise
            time.sleep(2**attempt)


def prepare():
    CACHE.mkdir(parents=True, exist_ok=True)
    rows = [(name, LOCK.get("sources", {}).get(name, LOCK["source"]) + name, sha) for name, sha in LOCK["files"].items()]
    rows += [(LOCK["audit"].split("/")[-1], LOCK["audit"], LOCK["auditSha256"]),
             ("python.zip", LOCK["python"], LOCK["pythonSha256"])]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(fetch, rows))
    print("Verified", VERSION, LOCK["audit"].split("/")[-1])


if __name__ == "__main__":
    prepare()
