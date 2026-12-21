"""Offline author diagnostics. Never send cross-seat rows to the player."""
import argparse
import asyncio
from copy import deepcopy
import json
import os
from pathlib import Path
from time import perf_counter

from megumi import SeatPolicy, history_fingerprint
from megumi.worldkit import (compile_world, evidence_for, policies_for, resolve,
                             streams_for, utility_for, validate)


def variants(world):
    short, swapped = deepcopy(world), deepcopy(world)
    for p in short["people"]:
        if p.get("strategy") == "plan":
            p["horizon"] = 1
    for p in swapped["people"]:
        terms = p.get("utility", [])
        score = next((x for x in terms if x["kind"] == "score"), None)
        meters = [x for x in terms if x["kind"] == "meter"]
        if score and len({x["weight"] for x in meters}) == 1:
            value = score["weight"]
            score["weight"] = meters[0]["weight"]
            for term in meters:
                term["weight"] = value
        elif terms:
            lo = min(terms, key=lambda t:t["weight"])
            hi = max(terms, key=lambda t:t["weight"])
            lo["weight"], hi["weight"] = hi["weight"], lo["weight"]
    no_task = deepcopy(world)
    individual = {a["id"] for a in world["actions"]
                  if a["kind"]=="task" and not a.get("directed")}
    for p in no_task["people"]:
        for prediction in p.get("forecasts", []):
            if prediction["kind"]=="task" and prediction["action"] in individual:
                for change in prediction["changes"]:
                    if change["kind"]=="score":
                        change["delta"]=0
    validate(no_task)
    validate(short)
    validate(swapped)
    return {"original":world, "short":short, "swap":swapped, "noTaskScore":no_task}


class Probe(SeatPolicy):
    def __init__(self, role, policies, rows, names, signals, world):
        self.role, self.policies, self.rows = role, policies, rows
        self.names, self.signals, self.world = names, signals, world

    async def decide(self, info, legal, **kwargs):
        step = info["turn"]
        row = dict(role=self.role, step=step+1, evidence=list(
            evidence_for(self.world, self.names, self.signals, info)))
        self.rows.append(row)
        for key, bots in self.policies.items():
            bot = bots[self.role]
            choice = await bot.decide(info, legal, **kwargs)
            report = bot.diagnostics[step]
            row[key] = dict(actions=choice[0], reason=report["reason"], planning=report.get("planning"))
            if key == "original":
                result = choice
        return result


async def compare(world, seed):
    start = perf_counter()
    w,names,menu,signals = compile_world(world)
    d = resolve(world)
    policies = {k:policies_for(v,names,menu,signals,diagnostics=True)
                for k,v in variants(d).items()}
    rows = []
    seats = {r:Probe(r,policies,rows,names,signals,d) for r in names}
    s = w.session(17,seats=seats,streams=streams_for(d,seed))
    async for event in s.stream(auto=True):
        pass
    bundle = w.export(s)
    digest = history_fingerprint(w.replay(bundle.to_json()))
    if digest != bundle.to_dict()["fingerprint"] or s.line.t != d["rounds"]:
        raise ValueError("incomplete or inconsistent replay")
    summary = {}
    for role,p in zip(names,d["people"]):
        own = [r for r in rows if r["role"] == role]
        plans = [r for r in own if r["original"]["planning"]]
        if any(r["original"]["planning"]["horizon"] != p["horizon"] or
               r["short"]["planning"]["horizon"] != 1 for r in plans):
            raise ValueError("unexpected planning horizon")
        summary[role] = dict(calls=len(own), planned=len(plans),
            changes={k:sum(r[k]["actions"] != r["original"]["actions"] for r in own)
                     for k in policies if k!="original"},
            utility=utility_for(d,names,signals,w.observe(s,role).info) if p.get("utility") else None)
    return dict(seed=seed, fingerprint=digest, summary=summary, rows=rows,
                seconds=round(perf_counter()-start,3))


if __name__ == "__main__":
    os.environ["MEGUMI_SANDBOX_MODE"]="1"
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project",type=Path)
    parser.add_argument("seed",type=int,nargs="+")
    parser.add_argument("--details",action="store_true")
    args = parser.parse_args()
    if args.project.is_dir():
        from kit import checked, load
        world,_ = checked(load(args.project))
    else:
        world = json.loads(args.project.read_bytes())["world"]
    for seed in args.seed:
        result = asyncio.run(compare(world,seed))
        if not args.details:
            del result["rows"]
        print(json.dumps(result),flush=True)
