"""End-to-end policy probes. Change only author policy or one travel price in memory."""
import asyncio,json
from pathlib import Path
from megumi import history_fingerprint
from megumi.worldkit import compile_world, policies_for, streams_for

async def play(name,role,seed,price=None):
    d=json.loads((Path(__file__).resolve().parents[2]/'dist/night/preview/create/demos'/f'{name}.json').read_bytes())['world']
    if price is not None:
        d['routes'][0]['cost']=price
    if name!='tide':
        person=next(x for x in d['people'] if x['id']==role)
        person.update(strategy='plan',rules=[],horizon=6,utility=[dict(kind='score',weight=1),dict(kind='energy',weight=1)],
                      forecasts=[dict(kind='ask',action=i,attempts=1,**(dict(peer=d['actions'][i]['targets'][0],meetAt=0) if name=='b' else {}),changes=[dict(kind='score',delta=5)]) for i in (range(2) if name=='a' else range(10))])
    w,n,m,s=compile_world(d)
    policies=policies_for(d,n,m,s,diagnostics=True)
    session=w.session(17,seats=policies,streams=streams_for(d,seed))
    async for _ in session.stream(auto=True):
        pass
    wire=w.export(session).to_dict()
    assert history_fingerprint(w.replay(wire))==wire['fingerprint']
    rows=policies[f'r{role}'].diagnostics
    paths=[x.get('planning',{}).get('path',[]) for x in rows.values()]
    mine=[(t+1,ids) for t,i,ids in wire['actions'] if i==n.index(f'r{role}')]
    print(name,role,seed,price,wire['fingerprint'],mine,max(paths,key=len))
    return mine,paths

async def main():
    for row in [('a',1,14),('b',0,4),('tide',1,0),('tide',1,1),('tide',1,0,8)]:
        mine,paths=await play(*row)
        if row[0]=='a':
            assert any(len(path)>1 for path in paths)
        if row[0]=='b':
            assert all(mine[t][1] != ['idle'] for t in [0,2,4])
        if row[0]=='tide':
            if len(row)==4:
                assert paths[0][0]['action']==20 and mine[0][1]==[paths[0][0]['id']]
            else:
                assert [m['step'] for m in paths[0]]==[1,2,3,5]
                assert all(mine[m['step']-1][1]==[m['id']] for m in paths[0])
                assert (mine[-1][1]==['idle']) == bool(row[2])
asyncio.run(main())
