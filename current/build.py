"""Stage one verified workshop for Pages and the optional downloadable kit."""
from pathlib import Path
from importlib.metadata import version
import asyncio
import runpy
import base64
import html
import json
import shutil
import subprocess
import sys
import zipfile

from fetch import ROOT, HERE, CACHE, LOCK, VERSION, check, digest, prepare

DIST = ROOT / "dist"
OUTPUT = ROOT / "build"
KIT = OUTPUT / "Creator-Kit"
WHEEL = f"megumi_engine-{VERSION}-py3-none-any.whl"


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2)+"\n", encoding="utf8", newline="\n")


def verify():
    prepare()
    from megumi.worldkit import authoring_spec
    spec = authoring_spec()
    manifest = json.loads((CACHE / "manifest.json").read_bytes())
    check(version("megumi-engine") == manifest["version"] == VERSION, "SDK version")
    check(manifest["sha256"][WHEEL] == LOCK["files"][WHEEL], "wheel/manifest")
    check(json.loads((CACHE / "authoring_spec.json").read_bytes()) == spec, "SDK contract")
    check(json.loads((CACHE / "capabilities.json").read_bytes())["sdk"] == VERSION, "capabilities")
    return manifest, spec


def workshop(target, manifest, spec):
    preview = target / "preview"
    create = preview / "create"
    create.mkdir(parents=True)
    for file in (HERE / "create").iterdir():
        if file.is_file() and file.suffix in {".js",".html",".css",".py",".json"}:
            shutil.copyfile(file, create / file.name)
    for file in ("author.py","tiled.py"):
        shutil.copyfile(HERE / "creator-kit" / file, create / file)
    with zipfile.ZipFile(CACHE / LOCK["audit"].split("/")[-1]) as z:
        (create / "worldkit_audit.py").write_bytes(z.read("worldkit_audit.py"))
    shutil.copyfile(HERE / "shell.css", target / "shell.css")
    py = preview / "py"
    py.mkdir()
    for name, expected in LOCK["py"].items():
        src = DIST / "preview/py" / name
        check(digest(src.read_bytes()) == expected, name)
        shutil.copyfile(src, py / name)
    engine = preview / "engine"
    engine.mkdir()
    shutil.copyfile(CACHE / "manifest.json", engine / "manifest.json")
    with zipfile.ZipFile(CACHE / "browser-sdk.zip") as z:
        for name, expected in manifest["sha256"].items():
            if name == WHEEL:
                continue
            content = z.read(name)
            check(Path(name).name == name and digest(content) == expected, name)
            (engine / name).write_bytes(content)
    return create


def index(create, spec):
    profile = {k:spec[k] for k in ("capabilities","counts","extended")}
    profile["verified"] = dict(planning=spec["capabilities"].get("planning") is True,conditions="condition" in spec and "condition" in spec["fields"]["actions"]["optional"],
                               refill="refill" in spec["fields"]["cycle"]["optional"],
                               pledges="pledge" in spec["actionKinds"], trades="deal" in spec["actionKinds"])
    write(create / "build.json", dict(version=VERSION, author=profile, manifest=LOCK["files"]["manifest.json"],
         files={p.name:digest(p.read_bytes()) for p in sorted(create.iterdir()) if p.is_file() and p.name!="build.json"}))


def stage_route(demos,name="route"):
    file = demos / (name+".json")
    subprocess.run([sys.executable,"-B","kit.py","join","examples/"+name,str(file)],cwd=KIT,check=True)
    raw = file.read_bytes()
    # Older challenge links are accepted only if changing the version alone restores their digest.
    previous = {v:digest(raw.replace(json.dumps(VERSION).encode(),json.dumps(v).encode(),1))
                for v in ("2.0.0","2.0.0rc23")}
    return dict(live=True,title=json.loads(raw)["world"]["title"],id=name,sha256=digest(raw),
                previous=previous)


def stage_preview(night, demos, name, *, source, artwork):
    folder = HERE / source
    project = json.loads((HERE / "create/demos" / (source + ".json")).read_bytes())
    check(project["runtime"] in (VERSION,"2.0.0"), "preview SDK")
    stage = json.loads((folder / "stage.json").read_bytes())
    images = {}
    for file in sorted((HERE / artwork / "assets").glob("*.webp")):
        raw = file.read_bytes()
        check(raw[:4] == b"RIFF" and raw[8:12] == b"WEBP", file.name)
        images["assets/" + file.name] = "data:image/webp;base64," + base64.b64encode(raw).decode("ascii")
    world = project["world"]
    check(stage["cover"] in images, "preview cover")
    for person in world["people"]:
        check(stage["people"][str(person["id"])]["base"] in images, "portrait")
    for place in world["places"]:
        check(stage["places"][str(place["id"])] in images, "backdrop")
    for start, changes in stage.get("lighting", {}).items():
        check(0 <= int(start) < world["rounds"], "lighting interval")
        check(all(path in images for path in changes.values()), "lighting image")
    project["stage"] = dict(stage, images=images)
    scenes = folder / "scenes.json"
    if scenes.exists():
        rules = json.loads(scenes.read_bytes())["rules"]
        action_ids = {a["id"] for a in world["actions"]}
        people = {p["id"] for p in world["people"]}
        destinations = {"move:" + str(x["id"]) for x in world["places"]}
        check(set(stage.get("onceTogether", [])) <= action_ids, "unknown encounter action")
        for rule in rules:
            check(rule["event"] in {"ask", "yes", "no", "task", "arrive", "leave"}, "scene event")
            check(all(rule[k] in people for k in ("speaker", "target") if k in rule), "scene person")
            check("action" not in rule or rule["action"] in action_ids, "scene action")
            check(0 <= rule.get("delay", 0) < world["rounds"], "scene delay")
            for key in ("suggest", "hide"):
                check(set(rule.get(key, [])) <= action_ids, "scene " + key)
            for reply in rule.get("replies", []):
                check(reply["label"] and reply["use"] in action_ids | destinations, "scene choice")
        project["stage"]["rules"] = rules
    project["dialogue"] = json.loads((folder / "dialogue.json").read_bytes())
    output = demos / (name + ".json")
    write(output, project)
    (night / source).mkdir()
    shutil.copyfile(folder / "index.html", night / source / "index.html")
    entry = dict(id=name, live=True, unlisted=True, title=world["title"], sha256=digest(output.read_bytes()))
    entry["sourceVersion"] = project["runtime"]
    # Keep the portable bundle and challenge identity intact. Only play uses
    # the small projection and immutable, individually addressed WebPs.
    media = demos / "media"
    media.mkdir(exist_ok=True)
    links = {}
    for key, uri in images.items():
        data = base64.b64decode(uri.split(",")[1])
        filename = digest(data) + ".webp"
        (media / filename).write_bytes(data)
        links[key] = "./demos/media/" + filename
    project["stage"]["images"] = links
    project["source"] = entry["sha256"]
    adapter = demos.parent / "world.py"
    run = runpy.run_path(str(adapter))["run"]
    seat = "r" + str(world["seat"])
    async def openings():
        for_seed = []
        for seed in range(8):
            result = await run(world, seed, seat, [])
            check(len(result["frames"]) == 1 and not result["verified"], "opening frame")
            for_seed.append(result["frames"][0])
        return for_seed
    project["opening"] = dict(adapter=digest(adapter.read_bytes()), seat=seat, frames=asyncio.run(openings()))
    slim = demos / (name + ".play.json")
    slim.write_text(json.dumps(project, ensure_ascii=False, separators=(",", ":")), "utf8")
    entry["play"] = digest(slim.read_bytes())
    return entry


def site(manifest, spec):
    night = DIST / "night"
    create = workshop(night, manifest, spec)
    index(create, spec)
    court = night / "court"
    court.mkdir()
    for file in ("index.html", "court-snow.webp", "court-1.webp", "court-2.webp", "court-3.webp", "court-4.webp"):
        shutil.copyfile(HERE / "court" / file, court / file)
    page = (HERE / "worlds.html").read_text("utf8")
    for file in ("cover-a.webp","cover-b.webp"):
        shutil.copyfile(HERE / file, night / file)
    demos = create / "demos"
    demos.mkdir()
    shutil.copyfile(HERE / "create/demos/index.json", demos / "index.json")
    catalog = json.loads((demos / "index.json").read_bytes())
    for item in catalog:
        file = item["id"] + ".json"
        raw = (HERE / "create/demos" / file).read_bytes()
        check(Path(file).name == file and digest(raw) == item["sha256"], file)
        (demos / file).write_bytes(raw)
        source = json.loads(raw)
        if source["runtime"] != VERSION:
            check(source["runtime"] in {"2.0.0rc22","2.0.0rc23"}, "unknown historical project")
            item["sourceVersion"]=source["runtime"]
        d = source["world"]
        cast = "".join('<option value="r%d"%s>%s</option>' % (
            p["id"], " selected" if p["id"]==d["seat"] else "", html.escape(p["name"])) for p in d["people"])
        page = page.replace("<!--cast-"+item["id"]+"-->", cast)
    if "horizon" in spec["fields"]["people"]["optional"]:
        catalog.extend(stage_route(demos,k) for k in ("route","tide"))
    catalog.append(stage_preview(night, demos, "harbor", source="harbor1", artwork="harbor"))
    catalog.append(stage_preview(night, demos, "harbor2", source="harbor", artwork="harbor"))
    original = stage_preview(night, demos, "tomorrow1", source="tomorrow1", artwork="harbor")
    original["previousId"] = "tomorrow"
    catalog.append(original)
    catalog.append(stage_preview(night, demos, "tomorrow", source="tomorrow", artwork="harbor"))
    write(demos / "index.json", catalog)
    intro = json.loads((HERE / "opening.json").read_bytes())
    config = {row["id"]:intro.get(row["id"], []) for row in catalog if row.get("play")}
    page_file = create / "index.html"
    page_file.write_text(page_file.read_text("utf8").replace('id="app"', 'id="app" data-intro="' +
                         html.escape(json.dumps(config, ensure_ascii=False)) + '"'), "utf8")
    check(page.count("<!--root-->")==1 and "<!--cast-" not in page, "landing page markers")
    (night / "index.html").write_text(page, encoding="utf8")
    home = DIST / "index.html"
    shutil.copyfile(home, DIST / "legacy.html")
    header = ('<script>if(location.hash||new URLSearchParams(location.search).has("view"))'
              'location.replace("./legacy.html"+location.search+location.hash)</script><base href="./night/">')
    home.write_text(page.replace("<!--root-->", header), encoding="utf8")


def author(manifest, spec):
    shutil.copytree(HERE / "creator-kit", KIT, ignore=shutil.ignore_patterns("__pycache__","*.pyc"))
    write(KIT / "worldkit.spec.json", spec)
    check(json.loads((KIT / "project.schema.json").read_bytes())["properties"]["runtime"]["const"]==VERSION,"Author schema version")
    schema = json.loads((KIT / "project.schema.json").read_bytes())
    module = schema["$defs"]["world"].copy()
    del module["required"]
    for key in spec["append"]:
        module["properties"][key]["minItems"] = 0
    write(KIT / "module.schema.json", {"$schema":schema["$schema"], "$defs":schema["$defs"], **module})
    write(KIT / "manifest.schema.json", {"$schema":schema["$schema"],"type":"object","additionalProperties":False,
        "required":["format","modules"],"properties":{"format":{"const":spec["format"]},"modules":{
        "type":"array","uniqueItems":True,"minItems":1,"maxItems":spec["limits"]["modules"],
        "items":{"type":"string","pattern":spec["modulePattern"],"maxLength":spec["limits"]["path"]}}}})
    write(KIT / "versions.json", dict(runtime=VERSION, wheel=LOCK["files"][WHEEL],
          schema=digest((KIT / "project.schema.json").read_bytes()), browser=LOCK["files"]["browser-sdk.zip"],
          checksums=digest((HERE / "lock.json").read_bytes())))
    declared=json.loads((CACHE / "capabilities.json").read_bytes())
    write(KIT / "capabilities.json", dict(sdk=VERSION, format=declared["format"],
        instructions="START_HERE.md", contract="worldkit.spec.json",
        **{k:spec[k] for k in ("capabilities","counts","extended","channels","routeWindows","exchangeLottery","planning","agreement","semantics")}))
    with zipfile.ZipFile(CACHE / LOCK["audit"].split("/")[-1]) as z:
        for name in ("README.md","worldkit_audit.py","checks.json","world.json","summary.example.json"):
            z.extract(name, KIT / "audit")
    create = workshop(KIT / "workshop", manifest, spec)
    html_file = create / "index.html"
    page = html_file.read_text("utf8")
    page = page[:page.index("<nav ")] + '<nav class="lab-nav"><a href="./">工坊</a>　<a href="./?mine=1">我的作品</a></nav>' + page[page.index("</header>"):]
    html_file.write_text(page, encoding="utf8")
    index(create, spec)
    demos = create / "demos"
    demos.mkdir()
    rows = []
    for name in ("signal","court","relay","cue"):
        file = demos / (name+".json")
        subprocess.run([sys.executable,"-B","kit.py","join","examples/"+name,str(file)], cwd=KIT, check=True)
        raw = file.read_bytes()
        rows.append(dict(live=True,title=json.loads(raw)["world"]["title"],id=name,sha256=digest(raw)))
    if "horizon" in spec["fields"]["people"]["optional"]:
        rows[:0]=[stage_route(demos,k) for k in ("route","tide")]
    write(demos / "index.json", rows)
    subprocess.run([sys.executable,"-B","kit.py","join","examples/studio",str(OUTPUT/"checks/third.json")],cwd=KIT,check=True)


def portable():
    runtime = KIT / "runtime"
    with zipfile.ZipFile(CACHE / "python.zip") as z:
        z.extractall(runtime)
    (runtime / "python313._pth").write_text("python313.zip\n.\nLib/site-packages\n..\n", encoding="ascii")
    dest = runtime / "Lib/site-packages"
    pip = [sys.executable,"-m","pip","install","--no-compile","--no-deps","--only-binary=:all:",
           "--platform","win_amd64","--python-version","3.13","--target",str(dest)]
    subprocess.run(pip+["--require-hashes","-r",str(HERE/"requirements.txt")],check=True)
    subprocess.run(pip+["--no-index",str(CACHE/WHEEL)],check=True)
    for path in dest.glob("*.dist-info/direct_url.json"):
        path.unlink()
    # pip-generated command shims embed the build interpreter path.
    for folder in ("bin","Scripts"):
        for path in (dest / folder).glob("*"):
            if path.is_file():
                path.unlink()
    for path in KIT.rglob("*"):
        if path.is_file():
            check(path.suffix not in (".pyc",".env",".log") and str(ROOT).encode() not in path.read_bytes(), path)
    archive = shutil.make_archive(str(KIT), "zip", KIT)
    print(archive, digest(Path(archive).read_bytes()))


if __name__ == "__main__":
    manifest, spec = verify()
    (OUTPUT / "checks").mkdir(exist_ok=True, parents=True)
    author(manifest, spec)
    if "--kit-only" not in sys.argv:
        site(manifest, spec)
    if "--zip" in sys.argv:
        portable()
