"""Compare locked seeds. Invoke with -I on installed CPython after current/build.py."""
import asyncio
from collections import Counter
from copy import deepcopy
import json
import os
from pathlib import Path
import runpy
import sys

os.environ["MEGUMI_SANDBOX_MODE"]="1"
ROOT = Path(__file__).resolve().parents[2]
CREATE = ROOT / "dist/night/preview/create"
adapter = runpy.run_path(str(CREATE/"world.py"))
run, delegate = adapter["run"], adapter["delegate"]
compare = runpy.run_path(str(ROOT/"build/Creator-Kit/compare.py"))["compare"]
SEEDS = (*range(24),1944426896)


def world(name):
    return json.loads((CREATE/"demos"/(name+".json")).read_bytes())["world"]


def native(frame,d,kind,action,peer):
    return next((x["id"] for x in frame["choices"] if x["kind"]==kind and
                 d["actions"][x["index"]]["id"]==action and x["peer"]==peer),None)


async def branch(d,seed,first):
    async def play(path):
        return (await run(d,seed,"r0",path))["frames"][-1]
    opening = await play([])
    choice = native(opening,d,"ask" if first==1 else "task",first,"r3")
    if not choice:
        return "no_opening"
    path = [choice]
    frame = await play(path)
    path.append(native(frame,d,"yes",6,"r3") or "idle")
    before = await play(path)
    answer = native(before,d,"ask",8,"r3")
    if not answer:
        return "no_answer"
    def replies(frame):
        return [k for t,i,k,a,to in frame["events"] if t==3 and i==3 and to=="r0"
                and k in ("yes","no") and d["actions"][a]["id"]==8]
    sent = replies(await play(path+[answer,"idle"]))
    silent = replies(await play(path+["idle","idle"]))
    assert not silent, (seed,first,silent)
    return sent[0] if sent else "no_receipt"


async def seats(d,seed,result):
    cursor = {}
    for role in result["summary"]:
        auto = [r["original"]["actions"][0] for r in result["rows"] if r["role"]==role]
        assert len(auto)==d["rounds"]
        assert (await delegate(d,seed,role,[],"all"))["path"]==auto
        # A manual prefix must survive handoff, including the selected seat's own history.
        prefix = ["idle","idle"]
        step = (await delegate(d,seed,role,prefix.copy()))["choice"]
        path = (await delegate(d,seed,role,prefix.copy(),"all"))["path"]
        assert path[:3]==prefix+[step]
        assert (await delegate(d,seed,role,path[:4],"all"))["path"]==path
        await run(d,seed,role,prefix,cursor=cursor)
        replay = await run(d,seed,role,path,cursor=cursor)
        assert replay["verified"]
        assert replay["frames"]==(await run(d,seed,role,path))["frames"]
        assert all("decision" not in frame for frame in replay["frames"])
        await run(d,seed,role,prefix,cursor=cursor)
    # Changing a different role's private weights cannot change my initial projection.
    changed = deepcopy(d)
    changed["people"][1]["utility"][0]["weight"] += 1
    assert await run(changed,seed,"r0",[])==await run(d,seed,"r0",[])


async def invitations(d):
    from megumi import HumanSeat
    from megumi.worldkit import compile_world, streams_for
    w,names,menu,signals = compile_world(d)
    session = w.session(17,seats={r:HumanSeat() for r in names},streams=streams_for(d,0))
    def views():
        return [adapter["snapshot"](w,session,r,menu,signals,d) for r in names]
    async def submit(actor,kind,action,peer):
        choice = native(views()[actor],d,kind,action,names[peer])
        assert choice,(actor,kind,action,peer)
        orders = {i:[choice if i==actor else "idle"] for i in range(len(names))}
        async for _ in session.stream(actions=orders):
            pass
    await submit(0,"ask",7,1)
    assert all(f["meters"]["1"]==0 for f in views())
    await submit(1,"yes",7,0)
    frames = views()
    assert [f["meters"]["1"] for f in frames]==[1,1,0,0,0]
    # Another possible sender to r1 may neither read nor cancel r0's invitation.
    assert not native(frames[3],d,"task",5,"r1")
    assert not native(frames[1],d,"task",5,"r0")
    assert not native(frames[0],d,"ask",7,"r1")
    await submit(0,"task",5,1)
    assert all(f["meters"]["1"]==0 for f in views())
    assert all(not f["events"] for f in views()[2:])


async def main():
    old,d = world("harbor"),world("harbor2")
    await invitations(d)
    short = deepcopy(d)
    for p in short["people"]:
        assert p["strategy"]=="plan" and p["horizon"]>1
        p["horizon"]=1
    counts = Counter()
    branches = {first:Counter() for first in (1,2)}
    durations = []
    by_role = {}
    for seed in SEEDS if "--full" in sys.argv else SEEDS[-1:]:
        base = await compare(old,seed)
        result = await compare(d,seed)
        brief = await compare(short,seed)
        durations.append(result["seconds"])
        for label,game in (("old",base),("new",result),("short",brief)):
            counts[label+"Active"]+=sum(row["original"]["actions"]!=("idle",) for row in game["rows"])
        for role,summary in result["summary"].items():
            assert summary["planned"] and summary["utility"] is not None
            counts.update(summary["changes"])
            by_role.setdefault(role,Counter()).update(summary["changes"])
            counts["calls"]+=summary["calls"]
            counts["planned"]+=summary["planned"]
        for first,values in branches.items():
            outcome = await branch(d,seed,first)
            values[outcome]+=1
            if seed==SEEDS[-1]:
                assert outcome=="yes",(first,outcome)
        if seed==SEEDS[-1]:
            await seats(d,seed,result)
        print(seed,result["fingerprint"],result["seconds"],flush=True)
    print(by_role)
    print(dict(counts), branches, "max_seconds",max(durations),flush=True)
    if "--full" in sys.argv:
        assert all(row[k] for row in by_role.values() for k in ("short","swap","noTaskScore"))


if __name__=="__main__":
    asyncio.run(main())
