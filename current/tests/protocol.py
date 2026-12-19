"""Run shipped commands outside the checkout, including negative and local-edit cases."""
import json
import subprocess
import sys
from tempfile import TemporaryDirectory
from pathlib import Path
import zipfile

root=Path(__file__).resolve().parents[1]
kit=Path(sys.argv[1]).resolve()
py=kit/'runtime/python.exe' if (kit/'runtime/python.exe').exists() and sys.platform=='win32' else sys.executable
def archive(path):
    with zipfile.ZipFile(path) as z:return {k:z.read(k) for k in z.namelist()}

def cmd(*args,ok=True):
    r=subprocess.run([str(py),'-B',str(kit/'kit.py'),*map(str,args)],cwd=work,capture_output=True,encoding='utf8')
    if (r.returncode==0)!=ok:raise RuntimeError(args,r.stdout,r.stderr)
    return r.stdout if ok else r.stderr

with TemporaryDirectory() as folder:
    work=Path(folder)
    ex=kit/'examples'
    assert len(json.loads(cmd('schemas','.'))['json.schemas'])==3
    hits=json.loads(cmd('impact',ex/'signal','--ref','people:1'))['explicit']
    assert any(row['file']=='parts/people/1.json' for row in hits)
    assert any('active' in row['field'] for row in hits)
    runs=json.loads(cmd('explore',ex/'signal','--seat',0,'--count',2,'--file',ex/'goals.json'))['runs']
    assert len(runs)==2 and len(runs[0]['windows'])==2
    cmd('map',ex/'minimal.json','dock.world.json','--tiled',ex/'ferry.tmj')
    trace=json.loads(cmd('plan','dock.world.json','trial.plan.json','--from-step',3,'--file',ex/'goals.json'))
    assert trace['fromStep']==3 and len(trace['prefix'])==2 and trace['options'][0]['path'][:2]==trace['prefix']
    assert json.loads((work/'trial.plan.json').read_bytes())['path']==trace['options'][0]['path']
    tiled=json.loads((ex/'ferry.tmj').read_bytes())
    props=tiled['layers'][0]['objects'][-1]['properties']
    props.extend([dict(name='firstStep',type='int',value=3),dict(name='lastStep',type='int',value=4)])
    for last in (4,2):
        props[-1]['value']=last
        (work/'window.tmj').write_text(json.dumps(tiled),encoding='utf8')
        msg=cmd('map',ex/'minimal.json',f'window{last}.json','--tiled','window.tmj',ok=last==4)
        if last==2:assert 'Tiled #33' in msg
    result=json.loads(cmd('plan','window4.json','--file',ex/'goals.json'))
    assert [r['location'] for r in result['options'][0]['observed']]==[0,0,-1,1]
    assert result['options'][1]['candidate']['present']==4
    assert len(result['options'][1]['observed'])==3
    minimal=json.loads((ex/'minimal.json').read_bytes())
    # rc21 permits long rule sets. Validate both the new positive and late failing row.
    many=minimal['world']['people'][0]['rules'][:1]*100
    minimal['world']['people'][0]['rules']=many
    (work/'many.json').write_text(json.dumps(minimal),encoding='utf8')
    cmd('check','many.json')
    for wrong,hint in [([*many,False],'type'),('not a list','type')]:
        minimal['world']['people'][1]['rules']=wrong
        (work/'badshape.json').write_text(json.dumps(minimal),encoding='utf8')
        error=cmd('check','badshape.json',ok=False)
        assert 'world.people.1.rules' in error and hint in error and len(error)<220,error
    (work/'broken.json').write_text('{"world":}',encoding='utf8')
    assert 'broken.json' in cmd('check','broken.json',ok=False)
    spec=json.loads((kit/'worldkit.spec.json').read_bytes())
    assert spec['capabilities']['channels'] and spec['capabilities']['evidence_for']
    for tag in ['court','signal','relay','cue']:
        path=ex/tag
        print(tag,cmd('expect',path,'--file',ex/(tag+'.expect.json')).strip())
        cmd('zip',path,tag+'.zip')
        cmd('join',tag+'.zip',tag+'.json')
        cmd('check',tag+'.json')
        ids=json.loads(cmd('index',path))
        assert ids['people'][0][0]==0
        for seed in [1,2,3]:
            assert json.loads(cmd('run',path,'--seed',seed))['steps']>0
    for tag,slot,alt in [('court','channels','lost'),('relay','edge','clean')]:
        member='parts/'+slot+'.json'
        dest=alt+'.zip'
        cmd('replace',ex/tag,dest,'--module',member,'--file',ex/(alt+'.json'))
        src=archive(work/(tag+'.zip')); changed=archive(work/dest)
        assert [k for k in src if src[k]!=changed[k]]==[member]
        print(alt,cmd('expect',dest,'--file',ex/(alt+'.expect.json')).strip())
        assert '实际' in cmd('expect',dest,'--file',ex/(tag+'.expect.json'),ok=False)
    for variant,patch in [('shift','relay/parts/edge.json'),('contact','contact.json')]:
        cmd('replace',ex/'cue',variant+'.zip','--module','parts/edge.json','--file',ex/patch)
        print(variant,cmd('expect',variant+'.zip','--file',ex/(variant+'.expect.json')).strip())
    cue=json.loads((work/'cue.json').read_bytes())
    orig=cmd('run','cue.json')
    cmd('detach','cue.json','cue-text.zip','--file','pose.zip')
    cmd('attach','cue-text.zip','cue-restored.zip','--file','pose.zip')
    cue['world']['people'][0]['cues'][0]['line']='新的显示文本'
    cue['world']['people'][0]['art']['yes']='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    (work/'cue-change.json').write_text(json.dumps(cue))
    for variant in ['cue-text.zip','cue-restored.zip','cue-change.json']:
        assert cmd('run',variant)==orig
    print('PASS cue picture, line, detached and restored share physical fingerprint')
    bad={'channels':[{'source':0,'target':1,'shifts':[{'from':0,'to':1,'base':100}]}]}
    # An offer cannot impersonate an announcement.
    bad['channels'][0]['shifts'][0].update({'from':2})
    (work/'bad.json').write_text(json.dumps(bad))
    assert 'parts/channels.json' in cmd('replace',ex/'court','bad.zip','--module','parts/channels.json','--file','bad.json',ok=False)
    assert not (work/'bad.zip').exists()
    large=json.loads((work/'court.json').read_bytes())
    task=large['world']['actions'][0]
    large['world']['actions'].append(dict(json.loads((ex/'minimal.json').read_bytes())['world']['actions'][0],id=4))
    for i in range(5,17):
        large['world']['actions'].append(dict(task,id=i,name=f'定向通知{i}',directed=True,public=False,targets=[1]))
    (work/'wide.json').write_text(json.dumps(large,ensure_ascii=False),encoding='utf8')
    cmd('check','wide.json')
    cmd('run','wide.json')
    cmd('zip','wide.json','wide.zip')
    cmd('join','wide.zip','wide-joined.json')
    assert json.loads((work/'wide-joined.json').read_bytes())==large
    for action in large['world']['actions'][5:]:
        action.update(owners=[],targets=[])
    (work/'over.json').write_text(json.dumps(large,ensure_ascii=False),encoding='utf8')
    # The rc21 work guard admits this dense four-seat case. Check actual execution.
    cmd('check','over.json')
    cmd('run','over.json')
    limit=json.loads((kit/'project.schema.json').read_bytes())['$defs']['world']['properties']['actions']['maxItems']
    for i in range(len(large['world']['actions']),limit+1):
        large['world']['actions'].append(dict(task,id=i,name=f'定向通知{i}'))
    (work/'overlimit.json').write_text(json.dumps(large),encoding='utf8')
    assert 'maxItems' in cmd('check','overlimit.json',ok=False)
    doc=json.loads((work/'signal.json').read_bytes())
    png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='
    doc['world']['people'][1]['art']={'present':png,'yes':png}
    doc['world']['places'][1]['image']=png
    (work/'art.json').write_text(json.dumps(doc,ensure_ascii=False),encoding='utf8')
    cmd('detach','art.json','story.zip','--file','images.zip')
    assert not any(b'base64' in s for s in archive(work/'story.zip').values())
    cmd('attach','story.zip','combined.zip','--file','images.zip')
    cmd('join','combined.zip','restored.json')
    assert json.loads((work/'restored.json').read_bytes())==doc
    assert json.loads(cmd('run','combined.zip'))==json.loads(cmd('run','story.zip'))
    print('PASS detached assets, replay, permissions, rejection, selective patch and alternate witnesses')
