"""Build bounded private seat projections. Run beside world.py and pinned projects."""
import asyncio
from hashlib import sha256
from importlib.metadata import version
import json
from pathlib import Path
import sys
from world import run


async def build(name, seed, depth=4):
    raw = Path(name + ".json").read_bytes()
    project = json.loads(raw)
    assert project["runtime"] == version("megumi-engine")
    world = project["world"]
    seat = "r" + str(world["seat"])
    assert world.get("slots", 1) == 1 and depth < world["rounds"]
    frames, values, keys = {}, {}, []

    def encode(x):
        return json.dumps(x, ensure_ascii=False, separators=(",", ":"), allow_nan=False)

    async def play(seed, path, previous):
        data = await run(world, seed, seat, path)
        assert not data["verified"] and data["frames"][:-1] == previous
        f = data["frames"][-1]
        if not keys:
            keys.extend(f)
        assert set(f) == set(keys) and f["turn"] == len(path)
        cells = tuple(values.setdefault(encode(f[k]), len(values)) for k in keys)
        node = [frames.setdefault(cells, len(frames)), []]
        if len(path) < depth:
            for choice in f["choices"]:
                node[1].append(await play(seed, path + [choice["id"]], data["frames"]))
        return node

    seeds = [seed]
    roots = [await play(seed, [], []) for seed in seeds]
    result = dict(prefix=depth, source=sha256(raw).hexdigest(), seat=seat, seeds=seeds,
                  adapter=sha256(Path("world.py").read_bytes()).hexdigest(), roots=roots,
                  keys=keys, values=list(map(json.loads, values)), frames=list(frames))
    data = encode(result).encode()
    Path(f"{name}.{seed}.frames.json").write_bytes(data)
    print(name, len(frames), len(data), sha256(data).hexdigest())


for project_id in sys.argv[1:]:
    for seed in range(8):
        asyncio.run(build(project_id, seed))
