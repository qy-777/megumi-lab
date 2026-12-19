"""Append the separately verified mobile collection to a completed Pages build."""
import hashlib
import io
import json
import shutil
import sys
import time
import urllib.request
import zipfile
from pathlib import Path, PurePosixPath

PIN = json.loads(Path(__file__).with_name("showcase.lock.json").read_bytes())
SEASON = json.loads(Path(__file__).with_name("season.lock.json").read_bytes())
NIGHT = json.loads(Path(__file__).with_name("night.lock.json").read_bytes())
ASSET = "https://github.com/qy-777/megumi-lab/releases/download/" + PIN["tag"] + "/showcase.zip"


def fetch(asset=ASSET):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(asset, timeout=40) as response:
                return response.read(12 * 1024 * 1024)
        except OSError:
            if attempt == 3:
                raise
            time.sleep(2 ** attempt)


def stage(dist, raw, pin=PIN, section="showcase"):
    if hashlib.sha256(raw).hexdigest() != pin["sha256"]:
        raise ValueError("showcase download checksum mismatch")
    target = dist / section
    if not (dist / "index.html").is_file():
        raise ValueError("build Lab first")
    py = dist / "preview" / "py"
    for name, digest in pin["dependencies"].items():
        if hashlib.sha256((py / name).read_bytes()).hexdigest() != digest:
            raise ValueError("showcase dependency changed: " + name)
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        names = archive.namelist()
        if len(names) != len(set(names)) or "index.html" not in names:
            raise ValueError("malformed showcase")
        if sum(x.file_size for x in archive.infolist()) > 40 * 1024 * 1024:
            raise ValueError("oversized showcase")
        for name in names:
            p = PurePosixPath(name)
            if (p.is_absolute() or ".." in p.parts or "\\" in name or ":" in name
                    or not (name in {"index.html", "shell.css"}
                            or (section in {"season", "night"} and name in {"cover-a.webp", "cover-b.webp"})
                            or name.startswith(("preview/create/", "preview/engine/")))):
                raise ValueError("invalid asset path")
        target.mkdir()
        for name in names:
            path = target / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(archive.read(name))
    dest = target / "preview" / "py"
    dest.mkdir()
    for name in pin["dependencies"]:
        shutil.copyfile(py / name, dest / name)
    print(f"Added /{section}/", pin["tag"], pin["sha256"])


if __name__ == "__main__":
    stage(Path("dist"), Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else fetch())
    url = "https://github.com/qy-777/megumi-lab/releases/download/" + SEASON["tag"] + "/season.zip"
    stage(Path("dist"), Path(sys.argv[2]).read_bytes() if len(sys.argv) > 2 else fetch(url), SEASON, "season")
    url = "https://github.com/qy-777/megumi-lab/releases/download/" + NIGHT["tag"] + "/night.zip"
    stage(Path("dist"), Path(sys.argv[3]).read_bytes() if len(sys.argv) > 3 else fetch(url), NIGHT, "night")

    home = Path("dist/index.html")
    shutil.copyfile(home, home.with_name("legacy.html"))
    template = Path("dist/night/index.html").read_text(encoding="utf8")
    if template.count("<!--root-->") != 1:
        raise ValueError("missing root marker")
    header = ('<script>if(location.hash||new URLSearchParams(location.search).has("view"))'
              'location.replace("./legacy.html"+location.search+location.hash)</script><base href="./night/">')
    home.write_text(template.replace("<!--root-->", header), encoding="utf8")
