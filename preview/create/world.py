"""Lab seat views and replay controls. Compilation and policies belong to the SDK."""
from functools import lru_cache
import json
from megumi import PlanSpace, World, HumanSeat, history_fingerprint
from megumi.worldkit import (Problem, check, resolve, compile_world, mission_id,
                             objectives, policies_for, streams_for)

PLEDGE=('loan','agree','deny','withdraw','revoke','pay','claim')

# Select author labels for fee hints. Eligibility and debits come from the SDK.
def costs_for(d,tag,idx):
    if tag=='move':return d.get('moveSpend',{})
    if tag=='idle':return {}
    a=d['actions'][idx]
    return a.get('spend',{}) if tag in ('task','ask','offer') else a.get('fees',{}).get(tag,{})

@lru_cache(maxsize=3)
def prepared(data):
    return compile_world(json.loads(data))

def snapshot(w,s,n,menu,signals,d):
    view=w.observe(s,n)
    info=view.info
    v=info.visible
    energy=int(info.budget[info.resource_names.index('energy')])
    location=int(v['loc'+n])
    inventory={}
    for x in d.get('stock',[]):
        key='s'+str(x['id'])
        inventory[key]=int(v[key+n] if x['type']=='goods' else info.budget[info.resource_names.index(key)])
    choices=[]
    locked=[]
    def decode(x):
        kind,index,to,*size=signals[x]
        return (kind,index,n if to=='receiver' else to,*size)
    legal=PlanSpace.restore(view.space).extend() if view.space else [k for k, in (view.plans or [])]
    seen=set()
    def signature(a):return a['kind'],a['index'],a['peer'],a.get('quantity')
    unlocked={signature(menu[n][key]) for key in legal if key in menu[n]}
    for k,a in menu[n].items():
        kind=a['kind']
        sig=signature(a)
        if sig in seen or (sig in unlocked and k not in legal):continue
        seen.add(sig)
        if k in legal:
            choices.append(dict(id=k,**a))
            continue
        if not view.active or kind=='move' and location==a['index']:continue
        rule=None if kind=='move' else d['actions'][a['index']]
        if kind=='cancel':continue
        if kind in PLEDGE:continue # avoid revealing unreceived requests through hints
        if kind in ('take','pass'):
            sender=next(j for j,r in enumerate(d['people']) if 'r'+str(r['id'])==a['peer'])
            if not any(t==info.turn-1 and j==sender and type(x) is int and decode(x)==('offer',a['index'],None)
                       for t,j,x in info.observations):continue
        if kind in ('yes','no','hold','finish'):
            cue='ask' if kind!='finish' else 'yes'
            sender=next(j for j,r in enumerate(d['people']) if 'r'+str(r['id'])==a['peer'])
            if not any(t==info.turn-1 and i==sender and type(x) is int and decode(x)==(cue,a['index'],n)
                       for t,i,x in info.observations):continue
        reasons=[]
        for key,amount in costs_for(d,kind,a['index']).items():
            if inventory[key]<amount*a.get('quantity',1):reasons.append(next(x['name'] for x in d['stock'] if 's'+str(x['id'])==key)+'不足')
        if a['cost']>energy:reasons.append('剩余资源不足')
        if kind in ('offer','take'):
            o=rule['offer']
            if kind=='offer' and v['quotePending'+str(rule['id'])]:reasons.append('上一份承诺还在等结算，下一步再看收据')
            if kind=='take':
                if rule['near'] and a['peer'] not in (info.present or []):reasons.append('接受时需与持有人同地')
                if o.get('acceptPlace',-1) not in (-1,location):
                    place=next(p['name'] for p in d['places'] if p['id']==o['acceptPlace'])
                    reasons.append('只能在「'+place+'」接受')
            if kind=='offer' and inventory['s'+str(o['give'])]<o['amount']:reasons.append('本人持有量不足')
            if kind=='take' and o['get']!=-1 and inventory['s'+str(o['get'])]<o['price']:reasons.append('本人支付物品不足')
        if kind in ('ask','task','offer','take'):
            if rule.get('every',1)>1 and v['cycle'+str(rule['every'])]!=1:reasons.append(f"从第 1 步起每 {rule['every']} 步开放")
            ident=rule.get('id',a['index'])
            deadline=rule.get('deadline') or d['rounds']
            duration=1 if kind in ('task','take') else 3 if rule['follow'] else 2
            if rule.get('process'):
                duration+=rule['process']['duration']
                if v[f"timer{n}_{a['index']}"]:reasons.append('仍在办理，等到期或取消后再发起')
            if info.turn+duration>deadline:reasons.append(f'第 {deadline} 步截止，已来不及完成')
            for dep in rule.get('sellerNeeds' if kind=='offer' else 'needs',[]):
                if not v[f"doner{dep['person']}_{dep['action']}"]:
                    p=next(p['name'] for p in d['people'] if p['id']==dep['person'])
                    title=next(a['name'] for j,a in enumerate(d['actions']) if a.get('id',j)==dep['action'])
                    reasons.append(f'等待{p}完成「{title}」')
            if kind=='offer':
                locked.append(dict(**a,why='、'.join(reasons+(['需前往指定地点'] if rule['place'] not in (-1,location) else [])) or '当前规则不允许'))
                continue
            if rule.get('once') and v[f'done{n}_{ident}']:reasons.append('本人已经完成，只能完成一次')
            if v.get(f'pending{n}_{ident}'):reasons.append('同一件事正在等答复')
            parent=rule.get('requires',-1)
            if parent!=-1 and not v[f'done{n}_{parent}']:
                title=next(row['name'] for j,row in enumerate(d['actions']) if row.get('id',j)==parent)
                reasons.append('本人需先完成「'+title+'」')
            if kind!='take' and rule['place'] not in (-1,location):reasons.append('需前往指定地点')
        if kind=='task' and rule.get('directed') and rule['near'] and a['peer'] not in (info.present or []):reasons.append('发送时需与对象同地')
        if kind=='ask':
            if rule['near'] and a['peer'] not in (info.present or []):reasons.append('需要双方同地')
            if any(x['action']==k and x['status']=='waiting' for x in info.requests or []):reasons.append('还在等回复')
        locked.append(dict(**a,why='、'.join(reasons) or '当前规则不允许'))
    if view.active and 'idle' in legal:choices.append(dict(id='idle',kind='idle',cost=0))
    progress=[dict(**dep,done=bool(v[f"doner{dep['person']}_{dep['action']}"]))
              for a in d['actions'] if a['public'] for dep in a.get('needs',[])]
    milestones={str(i):[f"r{p['id']}" for p in d['people']
                        if (not a['owners'] or p['id'] in a['owners']) and v[f"doner{p['id']}_{a.get('id',i)}"]]
                for i,a in enumerate(d['actions']) if a['public'] and a.get('needs')}
    receipts=[]
    for row in info.exchange_receipts or []:
        code,buyer=row['exchange'].split('_')
        index=int(code[1:])
        seller='r'+str(d['actions'][index]['offer']['seller'])
        check(n in (buyer,seller),'actions','收据席位不匹配')
        receipts.append(dict(index=index,peer=buyer if n==seller else seller,
                             step=row['step'],settled=row['settled']))
    if any(a.get('sizes') for a in d['actions']) or d.get('slots',1)>1 or d.get('moveSpend') or any(a.get('fees') for a in d['actions']):
        for item in choices:
            item['fees']={k:v*item.get('quantity',1) for k,v in costs_for(d,item['kind'],item.get('index')).items()}
    ledger={}
    if info.turn==d['rounds']:
        for ending in next(x for x in d['people'] if 'r'+str(x['id'])==n).get('endings',[]):
            if ending['goal']!='any' and objectives(v,n) is not (ending['goal']=='met'):continue
            if 'meter' in ending and (v['meter'+str(ending['meter'])+n]>=ending['value'])!=(ending['op']=='gte'):continue
            ledger['ending']=dict(title=ending['title'],text=ending['text'])
            break
    pending={}
    for i,rule in enumerate(d['actions']):
        suffix=f'{n}_{i}'
        if 'timer'+suffix in v:
            timer=int(v['timer'+suffix])
            pending[str(i)]=dict(due=timer+1 if timer else None,success=int(v['procOK'+suffix]),failure=int(v['procFail'+suffix]),cancel=int(v['procCancel'+suffix]))
    if pending:ledger['processes']=pending
    if 'motive'+n in v:ledger['motive']=int(v['motive'+n])
    if d.get('meters'):ledger['meters']={str(x['id']):int(v['meter'+str(x['id'])+n]) for x in d['meters']}
    if d.get('cycle'):ledger['active']=bool(view.active)
    acks={str(j):int(v[f'ack{n}_{j}']) for j in range(len(d['actions'])) if f'ack{n}_{j}' in v}
    if acks:ledger['acks']=acks
    if any(a['kind']=='pledge' for a in d['actions']):
        ledger['pledges']={key:row.model_dump() for key,row in (info.commitments or {}).items()}
        ledger['payments']=[x.model_dump() for x in info.commitment_receipts or []]
    return dict(**ledger,**({'space':view.space} if view.space and view.active else {}),achieved=objectives(v,n),receipts=receipts,inventory=inventory,milestones=milestones,mission=mission_id(v,n),progress=progress,completed=[i for i,a in enumerate(d['actions']) if f'done{n}_{a.get("id",i)}' in v and v[f'done{n}_{a.get("id",i)}']],
        turn=info.turn,energy=energy,location=location,present=info.present or [],score=int(v['score'+n]),
        goal=int(v['goal'+n]),ready=bool(v['ready'+n]),choices=choices,locked=locked,
        events=[[t,i,*(decode(x) if type(x) is int else ('contact',None,None))] for t,i,x in info.observations if type(x) is int or x=='⊥'],
        requests=[dict(sent=x['sent'],status=x['status'],**menu[n][x['action']]) for x in info.requests or []])

async def run(d,seed,seat,path,inspect=None,wait=False,reports=None,authorized=False,until=False,*,cursor=None):
    source=json.dumps(d,sort_keys=True)
    w,names,menu,signals=prepared(source)
    d=resolve(d)
    check(seat in names and (inspect is None or inspect in names),'people','请选择存在的角色')
    check(type(seed) is int and 0<=seed<2**32,'seed','请输入 0 至 4294967295 的整数')
    check(type(path) is list and len(path)<=d['rounds'],'actions','行动记录过长')
    policies=policies_for(d,names,menu,signals)
    profile=d['people'][names.index(seat)].get('estimates',[])
    reports=reports or []
    check(isinstance(reports,list) and len(reports)<=len(path),'people','估值记录与行动不匹配')
    if profile:
        from megumi import ExternalSeat
        spec={f'v{i}':dict(description=x['name']+' · '+x['description'],minimum=x['minimum'],maximum=x['maximum']) for i,x in enumerate(profile)}
        policies[seat]=ExternalSeat(valuation_keys=spec)
    else:
        check(not any(reports),'people','本席没有开启估值')
        policies[seat]=HumanSeat()
    # The worker owns one live public Session. Never share it across observations,
    # author edits, seeds or a changed input prefix. Failed advances invalidate it.
    n=inspect or seat
    identity=(source,seat,seed,inspect)
    cached=cursor.pop('live',None) if cursor is not None else None
    if cached and cached[0]==identity and cached[1]==path[:len(cached[1])] and cached[2]==[(reports[i] if i<len(reports) else {}) for i in range(len(cached[1]))]:
        _,_,_,s,policies,frames=cached
        frames=frames[:-1]
    else:
        s=w.session(17,seats=policies,streams=streams_for(d,seed))
        frames=[]
    start=len(path)
    path=path.copy()
    for t in range(len(frames),d['rounds']+1):
        frame=snapshot(w,s,n,menu,signals,d)
        if inspect and n!=seat and t and t-1 in policies[n].trace:
            frame['decision']=policies[n].trace[t-1]
        frames.append(frame)
        if t==len(path):
            if inspect or t==d['rounds'] or not (until or (wait and frame['achieved'] is True)):break
            if d.get('cycle') and frame['active']:break
            if t>start and frame.get('processes')!=frames[-2].get('processes'):break
            if any(x['kind'] in ('yes','no','hold','finish','take','pass','agree','deny','pay','claim','revoke','withdraw') for x in frame['choices']):break
            if t>start and (frame.get('pledges')!=frames[-2].get('pledges') or any(x['step']==t-1 for x in frame['receipts'])):break
            if until and t>start and not d.get('cycle'):
                prev=frames[-2]
                if (any(ev[0]==t-1 for ev in frame['events'])
                    or any(r['step']==t-1 for r in frame['receipts'])
                    or frame.get('pledges')!=prev.get('pledges')
                    or any(frame[k]!=prev[k] for k in ('present','requests','inventory','achieved','progress'))
                    or {x['id'] for x in frame['choices']}!={x['id'] for x in prev['choices']}):break
            path.append('idle')
        own=w.observe(s,seat)
        selection=path[t] if isinstance(path[t],list) else [path[t]]
        if not own.active:
            check(selection==['idle'],'rounds','本阶段无需本席提交')
            async for ev in s.stream(actions={}):
                if ev['event']=='waiting':raise ValueError('missing input')
            assert s.line.t==t+1
            continue
        if own.space:
            legal=PlanSpace.restore(own.space)
            check(all(x in legal.extend(selection[:i]) for i,x in enumerate(selection)) and selection,'actions','组合不合法')
            selection=list(legal.canonical(selection))
            check(tuple(selection) in legal,'actions','不能执行这组行动')
        else:check(selection in own.plans,'actions','这一选择已不可用，请重新试玩')
        if profile:
            update=reports[t] if t<len(reports) else {}
            selection=dict(actions=selection,valuations=update)
        async for ev in s.stream(actions={names.index(seat):selection}):
            if ev['event']=='waiting':raise ValueError('missing input')
        assert s.line.t==t+1
    extra={}
    if profile and authorized is True and inspect is None:
        extra['history']=[dict(before=x['before'],after=x['after'],updates=x['updates'],action=x['actual'][0] if len(x['actual'])==1 else list(x['actual']))
                          for x in s.valuation_history(seat,authorized=True)]
        if d.get('cycle'):
            for entry,tick in zip(extra['history'],(i for i,row in enumerate(frames[:-1]) if row['active']),strict=True):
                entry['tick']=tick
    if len(path)<d['rounds']:
        if cursor is not None:
            cursor['live']=(identity,path,[(reports[i] if i<len(reports) else {}) for i in range(len(path))],s,policies,frames)
        return dict(frames=frames,verified=False,**extra)
    bundle=w.export(s)
    check(history_fingerprint(w.replay(bundle.to_json()))==bundle.to_dict()['fingerprint'],'actions','重放校验失败')
    return dict(frames=frames,verified=True,version=bundle.to_dict()['version'],**extra)

async def inspect_wire(raw,audit):
    """Author-only audit. Pass only observations, never the host world, to seatPreview."""
    try:
        w=World.from_yaml(json.dumps(raw))
        seat=audit['role']
        roles=raw['actors']
        check(seat in roles and isinstance(audit['watch'],str),'world','请指定角色与关注动作')
        s=w.session(audit['seed'],seats={k:HumanSeat() for k in roles},streams=audit.get('streams',{}))
        ids={k:w.observe(s,k).info.actor for k in roles}
        frames=[]
        for actions in audit['steps']:
            frames.append(w.observe(s,seat).model_dump(mode='json'))
            async for ev in s.stream(actions={ids[k]:v for k,v in actions.items()}):
                if ev['event']=='waiting':raise ValueError('请提供全部活跃角色的动作')
        if s.state!='FINISHED':
            frames.append(w.observe(s,seat).model_dump(mode='json'))
            return dict(frames=frames)
        wire=w.export(s).to_dict()
        fp=history_fingerprint(w.replay(wire))
        check(fp==wire['fingerprint'],'world','指纹不一致')
        return dict(frames=frames,fingerprint=fp)
    except Exception as err:
        return dict(error=str(err)[:500])
