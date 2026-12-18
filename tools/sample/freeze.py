"""Cache only SDK-rendered player frames for two sample runs. Run beside the matching workshop world.py."""
import asyncio,hashlib,json,time,sys
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
from importlib.metadata import version
from world import run
source=Path('night.json').read_bytes()
doc=json.loads(source)
assert doc['runtime']==version('megumi-engine')
d=doc['world']
seat='r'+str(d['seat'])
def packed(obj):return json.dumps(obj,ensure_ascii=False,separators=(',',':'))
def visit(q):
    seed,path=q
    async def step():
        a=d,seed,seat,path
        result=await run(*a)
        frames=result['frames']
        frame=frames[-1]
        final=len(path)==d['rounds']
        assert result['verified']==final
        opts=frame['choices']
        jumps=[0,0]
        if not final and not any(c['kind'] in ('yes','no','finish','take','pass') for c in opts):
            for k,flag in enumerate(['until','wait']):
                if (flag=='wait' and not frame['achieved']) or (flag=='until' and len(path)+1>=d['rounds']):continue
                extra=await run(*a,**{flag:True})
                assert frames==extra['frames'][:len(frames)]
                jumps[k]=len(extra['frames'])-len(frames)
        return seed,path,frame,jumps,result.get('version')
    return asyncio.run(step())
if __name__=='__main__':
    t=time.time()
    indexes={}
    codes={}
    table={}
    final_count=0
    version_id=None
    q=[(int(s),[]) for s in sys.argv[1:]]
    with ProcessPoolExecutor(12) as pool:
        for depth in range(d['rounds']+1):
            batch,q=q,[]
            for seed,path,frame,jumps,v in pool.map(visit,batch,chunksize=4):
                fid=indexes.setdefault(packed(frame),len(indexes))
                key='.'.join(map(str,[seed]+[codes[x] for x in path]))
                assert key not in table
                table[key]=[fid,*jumps] if any(jumps) else [fid]
                if v:
                    if version_id is None:version_id=v
                    assert version_id==v
                    final_count+=1
                else:
                    for c in frame['choices']:
                        codes.setdefault(c['id'],len(codes))
                        q.append((seed,path+[c['id']]))
            print(depth,len(batch),len(q),len(indexes),round(time.time()-t,1),flush=True)
    assert final_count and not q
    obj=dict(source=hashlib.sha256(source).hexdigest(),adapter=hashlib.sha256(Path('world.py').read_bytes()).hexdigest(),
             seat=seat,rounds=d["rounds"],version=version_id,branches=final_count,seeds=list(map(int,sys.argv[1:])),codes=codes,
             frames=list(map(json.loads,indexes)),paths=table)
    data=packed(obj).encode()
    print('complete',final_count,len(data),hashlib.sha256(data).hexdigest())
    Path('cache.json').write_bytes(data)
