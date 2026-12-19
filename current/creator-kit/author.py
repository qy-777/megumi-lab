"""Shared Lab author adapter. Does not run uploaded code or extract archive paths."""
import io
import json
import re
import zipfile
from base64 import b64encode, b64decode
from megumi.worldkit import (evidence_for, relation_events_for, assemble_project, validate_project, source_for, authoring_spec,
                             compile_world, policies_for, streams_for)
from megumi import history_fingerprint

RUNTIME = '2.0.0rc23'
MANIFEST = 'manifest.json'
GROUPS = ('people','places','actions','meters','stock','relations','routes','environment')


def dump(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, indent=2) + '\n'


def safe(path):
    spec = authoring_spec()
    return (path == MANIFEST or (len(path) <= spec['limits']['path'] and
            re.fullmatch(spec['modulePattern'], path) and '\\' not in path and
            not path.startswith('/') and '..' not in path))


def unpack(data):
    limits = authoring_spec()['limits']
    if len(data) > 15*1024**2:
        raise ValueError('ZIP 超过 15 MB')
    files = {}
    total = 0
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        if len(z.infolist()) > limits['modules']*2+4:
            raise ValueError('ZIP 文件数量超限')
        for entry in z.infolist():
            path = entry.filename
            if entry.is_dir() and safe(path+'example.json'):
                continue
            if (not safe(path) or path != entry.orig_filename or path in files
                    or entry.compress_type not in (0,8) or entry.flag_bits & 1
                    or (entry.external_attr >> 28) == 10):
                raise ValueError('不安全、重复或非 JSON 文件：'+path[:160])
            total += entry.file_size
            if total > limits['bytes']:
                raise ValueError('模块解压后超过 4 MiB，请缩小图片或改用单文件')
            files[path] = z.read(entry).decode('utf8')
    return files


def pack(files):
    checked(files)
    data = io.BytesIO()
    with zipfile.ZipFile(data,'w',zipfile.ZIP_DEFLATED) as z:
        for path,text in files.items():
            if not safe(path):
                raise ValueError(path)
            z.writestr(path,text.encode('utf8'))
    return data.getvalue()


def checked(files):
    result = validate_project(files)
    if not result['ok']:
        err = result['errors'][0]
        # Scope the improved pointer to an actual SDK rejection on this action.
        match=re.fullmatch(r'actions\.(\d+)\.name',err['field'])
        if match and err['file'] in files:
            actions=json.loads(files[err['file']]).get('actions',[])
            i=int(match[1])
            if i<len(actions) and isinstance(actions[i],dict) and actions[i].get('checks') and actions[i].get('condition'):
                raise ValueError(f"{err['file']} → actions.{i}.checks + actions.{i}.condition · 条件冲突。保留一种；把旧条件合入分组后删除 checks，或删除 condition。SDK：{err['message']}")
        raise ValueError('{file} → {field} · {message}'.format(**err))
    return assemble_project(files)


def split(world, layout=None):
    """Preserve original text, order and file boundaries on in-place edits."""
    if not layout:
        parts = {'parts/base.json':{k:v for k,v in world.items() if k not in GROUPS}}
        for key in GROUPS:
            if key not in world:
                continue
            if key in ('actions','people') and world[key] and (key!='actions' or len(world[key])<=44):
                for row in world[key]:
                    parts[f"parts/{key}/{row['id']}.json"] = {key:[row]}
            else:
                parts[f'parts/{key}.json'] = {key:world[key]}
        if 'channels' in parts['parts/base.json']:
            parts['parts/channels.json']={'channels':parts['parts/base.json'].pop('channels')}
        files = {MANIFEST:dump({'format':authoring_spec()['format'],'modules':list(parts)})}
        files.update({k:dump(v) for k,v in parts.items()})
    else:
        files = layout['files'].copy()
        raw,origins = assemble_project(files)
        old = layout['initial']
        parts = {path:json.loads(files[path]) for path in json.loads(files[MANIFEST])['modules']}
        base = origins['people']['file'] if 'format' not in origins else origins['format']['file']
        for key in set(old)|set(world):
            if key in old and old[key] == world.get(key):
                continue
            if key not in GROUPS:
                obj = parts[origins.get(key,{'file':base})['file']]
                if key in world:
                    obj[key] = world[key]
                else:
                    obj.pop(key,None)
                continue
            oldrows = {row['id']:(i,row) for i,row in enumerate(old.get(key,[]))}
            owners = [path for path,obj in parts.items() if key in obj]
            for path in owners:
                if key in world:
                    parts[path][key] = []
                else:
                    del parts[path][key]
            for row in world.get(key,[]):
                path = owners[-1] if owners else list(parts)[-1]
                prev = oldrows.get(row['id'])
                if prev:
                    i,initial = prev
                    path = origins[f'{key}.{i}']['file']
                    if initial == row:
                        row = raw[key][i]
                parts[path].setdefault(key,[]).append(row)
            if key in world and not world[key] and not owners:
                parts[base][key]=[]
        for path,obj in parts.items():
            if obj != json.loads(files[path]):
                files[path] = dump(obj)
    merged,_ = checked(files)
    if layout:
        # The browser may fill optional defaults on import. Preserve absent
        # fields of untouched rows rather than serializing those UI defaults.
        normalized=json.loads(json.dumps(merged))
        for key in set(old)|set(world):
            if key in old and old[key]==world.get(key) and merged.get(key)==raw.get(key):
                normalized[key]=old[key]
            elif key in GROUPS:
                previous={row['id']:(row,base) for row,base in zip(raw.get(key,[]),old.get(key,[]))}
                for i,row in enumerate(merged.get(key,[])):
                    if row['id'] in previous and row==previous[row['id']][0]:
                        normalized[key][i]=previous[row['id']][1]
        merged=normalized
    if merged != world:
        raise ValueError('原分卷不能无损表示这次改序或默认字段变化。请选「重新分卷」并检查清单。')
    return files


async def diagnose(d, seed, role, turn, origins, *, collect=None):
    w,names,menu,signals=compile_world(d)
    if role not in names or type(turn) is not int or not 1<=turn<=d['rounds']:
        raise ValueError('请选择有效角色和步号')
    policies=policies_for(d,names,menu,signals,diagnostics=True)
    s=w.session(17,seats=policies,streams=streams_for(d,seed))
    if collect is not None:
        roles=names
    else:
        roles=[role]
    for step in range(1,turn+1):
        views={r:w.observe(s,r) for r in roles}
        selections={}
        async for ev in s.stream(auto=True,max_steps=1):
            if ev['event']=='seat_decided':
                selections[names[ev['actor']]]=list(ev['actions'])
        if collect is not None or step==turn:
            for r in roles:
                report=_report(d,r,step,origins,w,names,menu,signals,policies,s,views[r],selections.get(r,[]))
                if collect is None:return report
                collect(report)
    record=w.export(s)
    digest=history_fingerprint(w.replay(record.to_json()))
    if digest!=record.to_dict()['fingerprint']:raise ValueError('回放不一致')
    return digest


def _report(d,role,turn,origins,w,names,menu,signals,policies,s,view,selected):
    index=names.index(role)
    reports=policies[role].diagnostics.get(turn-1,{})
    path=f'people.{index}'
    def locate(field):
        return source_for(origins,field) if origins else {'file':'project.json','field':'world.'+field}
    person=d['people'][index]
    after=w.observe(s,role).info
    def goods(info):
        return {str(x['id']):dict(name=x['name'],count=info.visible['s'+str(x['id'])+role])
                for x in d.get('stock',[]) if x['type']=='goods'}
    def evidence(info):
        for event in evidence_for(d,names,signals,info):
            p=d['people'][names.index(event['sender'])]
            item=dict(step=event['turn']+1,sender=p['name'],senderId=p['id'],kind=event.get('kind','contact'))
            if 'action' in event:
                a=next(row for row in d['actions'] if row['id']==event['action'])
                item.update(actionId=a['id'],action=a['name'])
            if event.get('target') is not None:item['target']=event['target']
            if 'quantity' in event:item['quantity']=event['quantity']
            yield item
    def position(info):
        return dict(location=int(info.visible['loc'+role]),energy=int(info.budget[info.resource_names.index('energy')]),
                    present=list(info.present or []),score=int(info.visible['score'+role]),
                    goods={key:x['count'] for key,x in goods(info).items()},
                    supply={str(x['id']):info.budget[info.resource_names.index('s'+str(x['id']))]
                            for x in d.get('stock',[]) if x['type']=='supply' and 's'+str(x['id']) in info.resource_names})
    def chosen(key):
        a=menu[role].get(key)
        if a is None:return dict(kind=key)
        row=dict(kind=a['kind'],target=a['peer'],ref=a['index'] if a['kind']=='move' else d['actions'][a['index']]['id'])
        if 'quantity' in a:row['quantity']=a['quantity']
        return row
    def label(key):
        item=chosen(key)
        k=item['kind']
        if k=='idle':return '等待'
        if k=='move':
            dest=next((p['name'] for p in d['places'] if p['id']==item.get('ref')),str(item.get('ref')))
            return '前往'+dest
        a=next((x for x in d['actions'] if x['id']==item.get('ref')),None)
        if not a:return key
        peer=item.get('target')
        to=' → '+d['people'][names.index(peer)]['name'] if peer in names else ''
        verb={'ask':'请求','yes':'答复','no':'答复','task':'执行','finish':'收尾',
              'offer':'提出','take':'接受','pass':'放弃','hold':'待定','withdraw':'撤回','pay':'支付'}.get(k,k)
        text=a.get(k) if k in ('yes','no','hold') else None
        return verb+'「'+a['name']+'」'+to+('：'+text if isinstance(text,str) and text else '')
    planning=reports.get('planning') or {}
    keys=list(reports.get('legal',[]))+list(selected)+[x['id'] for x in planning.get('path',[]) if x.get('id')]
    keys.extend(key for row in reports.get('passes',[]) for key in row.get('legal',[]) if isinstance(key,str))
    labels={key:label(key) for key in dict.fromkeys(keys)}
    receipts=[r for r in after.exchange_receipts or [] if r['step']==turn-1]
    def transfer(row):
        # Same public exchange key convention as the existing Lab seat adapter.
        code,buyer=row['exchange'].split('_')
        if not re.fullmatch(r'x[0-9]+',code) or buyer not in names:
            raise ValueError('未知收据编号，请检查 SDK 版本')
        a=d['actions'][int(code[1:])]
        seller=a['offer']['seller']
        if role not in (f'r{seller}',buyer):
            raise ValueError('收据席位不匹配')
        return dict(actionId=a['id'],seller=seller,buyer=int(buyer[1:]),
                    turn=row['step']+1,settled=row['settled'])
    return dict(before=position(view.info),after=position(after),submitted=[chosen(key) for key in selected],
                delivered=[x for x in evidence(after) if x["step"]==turn],
                role=role,turn=turn,name=person['name'],active=view.active,
                evidence=list(evidence(view.info)),
                beforeGoods=goods(view.info),afterGoods=goods(after),
                receipts=receipts,transfers=[transfer(r) for r in receipts],
                relationEvents=[item for item in relation_events_for(d,names,signals,after)
                                if item['turn']==turn-1],
                payments=[r.model_dump(mode='json') for r in after.commitment_receipts or []],
                location=locate(path),selected=selected,labels=labels,decision=reports,
                rules=[dict(source=locate(path+'.rules.'+str(i)),rule=r)
                       for i,r in enumerate(person.get('rules',[]))],
                observations=list(view.info.observations),trace=policies[role].trace.get(turn-1))


async def browser(job):
    try:
        op=job['author']
        if op=='spec':
            spec=authoring_spec()
            return dict(frames=[],spec={key:spec[key] for key in ('capabilities','extended')})
        if op=='open':
            files=unpack(b64decode(job['archive'],validate=True))
            d,origins=checked(files)
            return dict(frames=[],world=d,files=files,origins=origins)
        d=job['d']
        layout=job.get('layout')
        if op=='map':
            from tiled import convert
            convert(d,job['map'])
            checked(split(d))
            return dict(frames=[],world=d)
        if op=='part':
            files=split(d,layout)
            path=job['path']
            if path not in files or path==MANIFEST:
                raise ValueError('请指定已有模块')
            if 'body' not in job:
                return dict(frames=[],body=files[path])
            files[path]=job['body']
            d,origins=checked(files)
            return dict(frames=[],files=files,world=d,origins=origins)
        if op=='pack':
            return dict(frames=[],archive=b64encode(pack(split(d,layout))).decode('ascii'))
        if op=='debug':
            origins={}
            if layout:
                _,origins=checked(split(d,layout))
            return dict(frames=[],report=await diagnose(d,job['seed'],job['role'],job['turn'],origins))
        raise ValueError('未知作者操作')
    except Exception as exc:
        return dict(error=str(exc)[:500],frames=[])
