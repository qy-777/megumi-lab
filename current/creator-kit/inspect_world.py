"""Offline author tools. The graph is an optimistic design check only."""
from author import diagnose,source_for
from collections import defaultdict


def impact(d,origins,key):
    group,num=key.split(':')
    num=int(num)
    from author import authoring_spec
    spec=authoring_spec()
    refs=spec['references']
    if group not in ('people','actions','stock','meters','places','relations'):raise ValueError('例如 --ref people:1 或 actions:3')
    found=[]
    def hit(path):
        found.append(source_for(origins,'.'.join(map(str,path))))
    def visit(v,path):
        if isinstance(v,list):
            for i,x in enumerate(v):visit(x,path+[i])
        if not isinstance(v,dict):return
        for k,x in v.items():
            p=path+[k]
            section=next((t for t in reversed(path) if isinstance(t,str)),'world')
            if section=='sellerNeeds':section='needs'
            g=refs.get(section,{}).get(k)
            if k=='id' and len(path)==2:g=path[0]
            if k=='ref':g=spec['refByKind'].get(v.get('kind'))
            if k=='sender' and v.get('kind')=='inbox':g='people'
            if k=='curtain':g='people'
            if k=='meetAt' and section=='forecasts':g='places'
            if section=='cues':g={'place':'places','relation':'relations','event':'actions'}.get(k)
            if section=='rules' and k=='place':g='places'
            if section=='endings' and k=='meter':g='meters'
            if g==group:
                if x==num:hit(p)
                if isinstance(x,list):
                    for j,n in enumerate(x):
                        if n==num:hit(p+[j])
            if k in ('priorities','start','target') and isinstance(x,dict) and group=='people' and 'r'+str(num) in x:hit(p+['r'+str(num)])
            if group=='stock' and k=='s'+str(num) and isinstance(x,int):hit(p)
            visit(x,p)
    visit(d,[])
    return dict(reference=key,explicit=found,scope='常用显式编号，另查通配、分组、默认值、文案与外部预期；不自动改写')


async def explore(d,origins,seed,count,focus,goals=None):
    if not 1<=count<=32 or seed+count>2**32:raise ValueError('连续抽样 1–32 局，种子不可越界')
    from megumi.worldkit import arbitration_for
    runs=[]
    if goals is not None:
        if focus is None or not isinstance(goals,list) or not 1<=len(goals)<=8:raise ValueError('提供 --seat 和 1–8 个窗口')
        validate_goals(d,goals)
    for n in range(seed,seed+count):
        claims=defaultdict(list)
        rows=[]; arrivals=[];summary={}
        def observe(r):
            seat=summary.setdefault(r['role'],dict(initial=r['before'],changes=[]))
            changed={k:v for k,v in r['after'].items() if r['before'].get(k)!=v}
            if changed:seat['changes'].append([r['turn'],changed])
            seat['final']=r['after']
            for x in r['transfers']:
                if r['role']=='r'+str(x['buyer']):
                    claims[r['turn'],x['actionId']].append([x['buyer'],x['settled']])
            if focus is None or r['role']=='r'+str(focus):
                arrivals.append((r['turn'],r['after']['location'],r['before']['location'],r['submitted']))
                if r['before']['location']!=r['after']['location'] or r['transfers'] or any(a['kind']!='idle' for a in r['submitted']):
                    rows.append([r['turn'],r['role'],r['submitted'],r['after']['location'],r['after']['energy']])
        fp=await diagnose(d,n,'r'+str(d['seat'] if focus is None else focus),d['rounds'],origins,collect=observe)
        windows=[]
        for x in goals or []:
            hits=[t for t,after,before,actions in arrivals if
                  (before==x['place'] if 'action' not in x else before==x['place'] and any(a['kind']=='task' and a['ref']==x['action'] for a in actions))]
            windows.append(dict(goal=x,observed=hits,within=[t for t in hits if x.get('earliest',1)<=t<=x.get('latest',d['rounds'])]))
        runs.append(dict(seats=summary,windows=windows,seed=n,fingerprint=fp,simultaneous=[dict(turn=t,action=a,potentialOrder=arbitration_for(d,n,t,a),buyerSettled=v) for (t,a),v in claims.items() if len(v)>1],steps=rows))
    return dict(scope='作者全自动抽样，seats 含所有席位的起点、跨步变化与终态（仅作者），--seat 只筛步骤与窗口，非穷举；候选顺序不保证成交，收据不代表落空原因。步骤为步号、席位、提交、步末地点、剩余主资源',runs=runs)


def validate_goals(d,goals):
    if not isinstance(goals,list) or not 1<=len(goals)<=8:raise ValueError('需要 1–8 个独立候选目标')
    for x in goals:
        if not isinstance(x,dict) or set(x)-{'place','earliest','latest','action'} or any(type(v)!=int for v in x.values()):
            raise ValueError('仅支持整数 place/earliest/latest/action')
        if not any(x.get('place')==p['id'] for p in d['places']) or not 1<=x.get('earliest',1)<=x.get('latest',d['rounds'])<=d['rounds']:
            raise ValueError('检查地点与步号窗口')
        if 'action' in x and not any(a['id']==x['action'] and a['kind']=='task' and a['place'] in (-1,x['place']) for a in d['actions']):
            raise ValueError('仅支持目标地点的直接行动')


async def rehearse(d,seat,goals,seed,first):
    from megumi import HumanSeat,PlanSpace
    from author import compile_world,policies_for,streams_for
    from megumi.worldkit import plan_route
    validate_goals(d,goals)
    role='r'+str(seat)
    w,names,menu,signals=compile_world(d)
    if not 1<=first<=d['rounds'] or role not in names:raise ValueError('检查 --from-step 与 --seat')
    # Capture only this seat's actual automatic prefix, including inactive steps.
    index=names.index(role)
    auto=w.session(17,seats=policies_for(d,names,menu,signals),streams=streams_for(d,seed))
    prefix=[]
    while True:
        info=w.observe(auto,role).info
        start=int(info.visible['loc'+role])
        if len(prefix)>=first-1 and start!=-1:break
        if len(prefix)>=d['rounds']:raise ValueError('在途直至终局，无法接手')
        selected=['idle']
        async for ev in auto.stream(auto=True,max_steps=1):
            if ev['event']=='seat_decided' and ev['actor']==index:selected=list(ev['actions'])
        prefix.append(selected)
    result=dict(scope='窗口为决策步，自动前缀后分别试走，退路不自动执行。提交不证明成交。',options=[])
    result.update(seed=seed,prefix=prefix,fromStep=len(prefix)+1,location=start,budget=dict(zip(info.resource_names,info.budget)))
    for goal in goals:
        opt=dict(goal=goal)
        result['options'].append(opt)
        lo=max(len(prefix)+1,goal.get('earliest',1))
        hi=goal.get('latest',d['rounds'])
        if lo>hi:
            opt.update(status='窗口已过')
            continue
        route=plan_route(d,names,menu,w.observe(auto,role),goal['place'],first_step=lo,last_step=hi)
        if route is None:
            opt.update(status='SDK 在当前前缀与窗口内无路')
            continue
        opt['candidate']=route
        policies=policies_for(d,names,menu,signals)
        policies[role]=HumanSeat()
        s=w.session(17,seats=policies,streams=streams_for(d,seed))
        for selection in prefix:
            own=w.observe(s,role)
            async for ev in s.stream(actions={index:selection} if own.active else {},max_steps=1):
                if ev['event']=='waiting':raise ValueError('原步骤无法重演')
        live=w.observe(s,role).info.model_dump(mode='json')
        mismatches=[k for k,v in info.model_dump(mode='json').items() if live[k]!=v]
        if mismatches:raise ValueError('接手处观察与原局不同 '+str(mismatches))
        log=opt['observed']=[]
        moves={row['step']:row for row in route['moves']}
        if 'action' in goal:moves[route['present']]=dict(action=goal['action'])
        for turn in range(len(prefix)+1,route['present']+int('action' in goal)):
            row=moves.get(turn,{})
            view=w.observe(s,role)
            legal=(list(PlanSpace.restore(view.space).extend()) if view.space else [k for k, in (view.plans or [])]) if view.active else []
            choices=[]
            for k in legal:
                a=menu[role].get(k,{})
                if not row and k=='idle':choices.append(k)
                if 'route' in row and a.get('kind')=='move' and a.get('route')==row['route']:choices.append(k)
                if 'action' in row and a.get('kind')=='task' and d['actions'][a['index']]['id']==row['action']:choices.append(k)
            if len(choices)!=1 and (view.active or row):
                opt.update(status='该方案受阻或目标不唯一',blockedAt=turn,candidates=choices)
                break
            async for ev in s.stream(actions={names.index(role):choices} if choices else {},max_steps=1):
                if ev['event']=='waiting':raise ValueError('请指定可执行的单项行动')
            current=w.observe(s,role).info
            log.append(dict(turn=turn,submitted=choices,location=current.visible['loc'+role],budget=dict(zip(current.resource_names,current.budget))))
        else:
            if not 'action' in goal and w.observe(s,role).info.visible['loc'+role]!=goal['place']:
                raise ValueError('SDK 实际到达地点与规划不一致')
            opt['path']=prefix+[r['submitted'] or ['idle'] for r in log]
            opt['status']='SDK 已走完计划，提交不证明达成'
    return result
