"""Regression for LAB-REPLAY-01. Exercise installed WorldKit only."""
import asyncio
import json
from pathlib import Path
from megumi import history_fingerprint
from megumi.worldkit import views_for, branch_once, compile_world, policies_for, streams_for


async def unchanged(d,role,seed=0):
    w, names, menu, signals = compile_world(d)
    s = w.session(17,seats=policies_for(d,names,menu,signals),streams=streams_for(d,seed))
    async for _ in s.stream(auto=True):
        pass
    wire=w.export(s).to_dict()
    actor=names.index(role)
    views=await views_for(d,wire,role)
    count=0
    for t, i, ids in wire['actions']:
        if actor!=i:
            continue
        if not ids:
            assert not views[t].active
            continue
        other=await branch_once(d,wire,t+1,role,ids)
        assert wire['actions']==other['actions'], (role,t,wire['actions'],other['actions'])
        assert history_fingerprint(w.replay(other))==other['fingerprint']==wire['fingerprint']
        count+=1
    assert count
    print('same-action verified',role,count,wire['fingerprint'])


async def main():
    world=dict(rounds=4,travel=1,places=[dict(id=0)],
               people=[dict(id=0,start=0,energy=5,goal=0,chance=0,mode='task',rules=[]),
                       dict(id=1,start=0,energy=5,goal=0,chance=0,strategy='rules',rules=[])],
               actions=[dict(id=i,owners=[0],targets=[1],cost=1,gain=0,place=-1,kind='task',
                             directed=True,near=False,public=False,follow=False) for i in range(3)])
    await unchanged(world,'r1')
    docs=Path(__file__).resolve().parents[2]/'dist/night/preview/create/demos'
    for name,role,seed in [('route','r0',0),('a','r1',14),('b','r3',4)]:
        await unchanged(json.loads((docs/(name+'.json')).read_bytes())['world'],role,seed)


if __name__=='__main__':
    asyncio.run(main())
