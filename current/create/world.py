"""Lab seat views and replay controls. Compilation and policies belong to the SDK."""
from functools import lru_cache
import json
from megumi import SeatPolicy, PlanSpace, World, HumanSeat, history_fingerprint
from megumi.worldkit import (Problem, check, resolve, compile_world, mission_id,
                             objectives, policies_for, streams_for, relations_for, relation_events_for)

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
        if kind in ('cancel','dissolve'):continue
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
    if any(a.get('agreement') or a.get('semantics') for a in d['actions']):
        from megumi.worldkit import memory_for
        memory=memory_for(d,['r'+str(p['id']) for p in d['people']],signals,info)
        ledger['agreements']=memory['agreements']
        ledger['meanings']=[row for row in memory['events'] if row.get('semantics') and row['turn']==info.turn-1]
    if any(x.get('utility') for x in d['people']):
        from megumi.worldkit import utility_for, estimates_for
        names=['r'+str(person['id']) for person in d['people']]
        if d['people'][names.index(n)].get('utility'):
            ledger['utility']=utility_for(d,names,signals,info)
            ledger['estimates']=estimates_for(d,names,menu,signals,info,[x['id'] for x in choices])
    if d.get('relations'):
        names=['r'+str(person['id']) for person in d['people']]
        ledger['relations']=relations_for(d,names,signals,info)
        # Store each observation once across the timeline, not a growing copy per frame.
        ledger['relationEvents']=[x for x in relation_events_for(d,names,signals,info)
                                  if x['turn']==info.turn-1]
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

def terminal_activity(d,wire):
    from megumi.worldkit import audit_events
    rules=d.get('reveal') or {}
    activity={'r'+str(i):[[] for _ in range(d['rounds'])] for i in rules.get('activity',[])}
    links={('r'+str(r['from']),'r'+str(r['to']),r['action']) for r in rules.get('messages',[])}
    texts={a['id']:a['name'] for a in d['actions']}
    verbs=dict(dissolve='取消约定',ask='询问',yes='答应',no='拒绝',hold='待确认',finish='收尾',offer='提出',take='尝试接受',move='移动',task='行动',loan='申请',pay='支付',agree='同意',deny='拒绝授权',claim='领取',withdraw='撤回',revoke='撤销')
    verbs['pass']='谢绝'
    def label(x):
        return verbs.get(x['kind'],'行动')+(' · '+texts.get(x['action'],'') if x['kind']!='move' else '')
    messages=[]
    if activity or links:
        for x in audit_events(d,wire,authorized=True):
            if x['kind']=='idle':continue
            sender=x['sender']
            if sender in activity:activity[sender][x['step']-1].append(label(x))
            if x['kind']=='move':continue
            for row in x['deliveries']:
                target=row['receiver']
                if (sender,target,x['action']) not in links:continue
                result={'absent':'未送达','contact':'只见往来','content':'读到'}[row['status']]
                if row['status']=='content':result+=' '+label(row['received'])
                messages.append(dict(t=x['step'],layer='audit',to=target,text=label(x)+' → '+result,**{'from':sender}))
    return dict(activity=activity,messages=messages)

async def run(d,seed,seat,path,inspect=None,wait=False,reports=None,authorized=False,until=False,personal=None,*,cursor=None,twist=None,flow=False):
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
    # Consent only covers location IDs. Keep unrevealed routes inside the host
    # until the entire path passes replay. Never expose another seat's frame.
    allowed=d.get('curtain',[])
    check(type(allowed) is list and all(type(i) is int and 'r'+str(i) in names for i in allowed),'people','请检查终局路线授权')
    reveal={'r'+str(i):[] for i in allowed if inspect is None and 'r'+str(i)!=seat}
    display=d
    if personal and not inspect:
        from megumi.worldkit import validate
        check(set(personal)<={'utility','strategy','forecasts'},'people','本局偏好格式不正确')
        display={**d,'people':list(d['people'])}
        i=names.index(seat)
        display['people'][i]={**d['people'][i],**personal}
        validate(display)
    identity=(source,seat,seed,inspect,json.dumps(personal,sort_keys=True))
    if twist:
        from megumi.worldkit import branch_once
        check(not inspect and len(twist)==d['rounds'] and path,'actions','请从完整原局选择改动步')
        cache={}
        await run(d,seed,seat,twist,cursor=cache)
        choice=path[-1]
        wire=await branch_once(d,cache['verified'],len(path),seat,choice if isinstance(choice,list) else [choice])
        own={t:ids for t,i,ids in wire['actions'] if i==names.index(seat)}
        amended=[ids[0] if len(ids)==1 else ids for ids in (own.get(t) or ['idle'] for t in range(d['rounds']))]
        result=await run(d,seed,seat,amended,cursor=cache)
        check(cache['verified']['fingerprint']==wire['fingerprint'],'actions','对照重放不一致')
        return dict(result,path=amended)
    cached=cursor.pop('live',None) if cursor is not None else None
    if cached and cached[0]==identity and cached[1]==path[:len(cached[1])] and cached[2]==[(reports[i] if i<len(reports) else {}) for i in range(len(cached[1]))]:
        _,_,_,s,policies,frames,reveal=cached
        reveal={key:route[:-1] for key,route in reveal.items()}
        frames=frames[:-1]
    else:
        s=w.session(17,seats=policies,streams=streams_for(d,seed))
        frames=[]
    start=len(path)
    path=path.copy()
    for t in range(len(frames),d['rounds']+1):
        for key,route in reveal.items():
            route.append(int(w.observe(s,key).info.visible['loc'+key]))
        frame=snapshot(w,s,n,menu,signals,display)
        if inspect and n!=seat and t and t-1 in policies[n].trace:
            frame['decision']=policies[n].trace[t-1]
        frames.append(frame)
        if flow and not inspect and t==len(path) and t<d['rounds'] and d.get('cycle'):
            from megumi.worldkit import forced_idle
            if not frame['active'] or forced_idle(w.observe(s,n)):
                path.append('idle')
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
            cursor['live']=(identity,path,[(reports[i] if i<len(reports) else {}) for i in range(len(path))],s,policies,frames,reveal)
        return dict(frames=frames,verified=False,**extra)
    bundle=w.export(s)
    check(history_fingerprint(w.replay(bundle.to_json()))==bundle.to_dict()['fingerprint'],'actions','重放校验失败')
    if inspect is None:
        if cursor is not None:cursor['verified']=bundle.to_dict()
        extra['disclosed']=terminal_activity(d,bundle.to_dict())
    if reveal:extra['revealed']=reveal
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

async def rehearsal(d, seed):
    """Author-only rehearsal, each policy runs through its own SDK view."""
    w,names,menu,signals=prepared(json.dumps(d,sort_keys=True))
    check(type(seed) is int and 0<=seed<2**32,'world','开局编号错误')
    d=resolve(d)
    bots=policies_for(d,names,menu,signals)
    s=w.session(17,seats=bots,streams=streams_for(d,seed))
    activity=[0]*len(names)
    uses=[0]*len(d['actions'])
    replies=0
    async for row in s.stream(auto=True):
        if row['event']!='seat_decided':continue
        i=row['actor']
        for pick in row['actions']:
            if pick=='idle':continue
            a=menu[names[i]][pick]
            activity[i]+=1
            if a['kind'] in ('task','ask','offer','loan'):uses[a['index']]+=1
            if a['kind'] in ('yes','no','take','pass','agree','deny'):replies+=1
    check(s.line.t==d['rounds'],'world','试演未走到结局')
    bundle=w.export(s)
    check(history_fingerprint(w.replay(bundle.to_json()))==bundle.to_dict()['fingerprint'],'world','试演未通过重放校验')
    ends=[snapshot(w,s,n,menu,signals,d) for n in names]
    return dict(frames=[],utility=[x.get('utility') for x in ends],rehearsed=True,activity=activity,uses=uses,replies=replies,
                goals=[x['achieved'] for x in ends],
                endings=[x.get('ending',{}).get('title') for x in ends])


async def delegate(d,seed,seat,path,mode='step'):
    # Feed the controller's prior choices through normal SDK plan validation.
    # At the boundary forward the real policy draw, projection and plan space.
    w,names,menu,signals=prepared(json.dumps(d,sort_keys=True))
    d=resolve(d)
    check(seat in names and len(path)<d['rounds'],'seat','当前不能委托')
    bots=policies_for(d,names,menu,signals)
    original=bots[seat]
    class Prefix(SeatPolicy):
        async def decide(self,info,legal,**kwargs):
            t=info['turn']
            if t<len(path):
                pick=path[t]
                return tuple(pick if isinstance(pick,list) else [pick]),{}
            return await original.decide(info,legal,**kwargs)
    bots[seat]=Prefix()
    s=w.session(17,seats=bots,streams=streams_for(d,seed))
    start=len(path)
    response={'yes','no','hold','finish','take','pass','agree','deny','pay','claim','withdraw','revoke'}
    stop=''
    index=names.index(seat)
    for t in range(d['rounds']):
        if mode=='notice' and t>=start:
            current=snapshot(w,s,seat,menu,signals,d)
            if any(x['kind'] in response for x in current['choices']):
                stop='有正在等你处理的请求或承诺'
            elif t>start:
                if any(x[0]==t-1 and x[4]==seat for x in current['events']):stop='有人直接联系你'
                elif any(x['step']==t-1 for x in current['receipts']) or current.get('payments')!=prev.get('payments'):stop='收到结算记录'
                elif current.get('acks')!=prev.get('acks'):stop='行动有了回执'
                elif current.get('relationEvents'):stop='有新的关系记录'
                elif current['achieved']!=prev['achieved']:stop='目标状态变了'
                elif set(current['present'])-set(prev['present']):stop='遇到了新的人'
                elif any(x['kind'] not in ('idle','move') and x['id'] not in {p['id'] for p in prev['choices']} for x in current['choices']):stop='出现新的行动机会'
            if stop:break
            prev=current
        chosen=None
        async for event in s.stream(auto=True,max_steps=1):
            if event['event']=='seat_decided' and event['actor']==index:
                chosen=list(event['actions'])
        check(s.line.t==t+1,'rounds','自动执行未能推进')
        if t<start:continue
        if mode=='step':
            check(chosen,'seat','本阶段无需本席行动')
            return dict(frames=[],choice=chosen if len(chosen)>1 else chosen[0])
        path.append(chosen[0] if chosen and len(chosen)==1 else chosen or 'idle')
    return dict(frames=[],path=path,stop=stop)
