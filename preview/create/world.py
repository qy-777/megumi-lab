"""Lab's data-only world authoring contract. Only the public SDK executes a turn."""
from functools import lru_cache
import json
from megumi import PlanSpace, World, HumanSeat, SeatPolicy, history_fingerprint

KINDS=('ask','task','deal','pledge')
PLEDGE=('loan','agree','deny','withdraw','revoke','pay','claim')
class Problem(ValueError):
    def __init__(self,field,message):
        self.field=field
        super().__init__(message)

def check(ok,field,why):
    if not ok:raise Problem(field,why)

def members(d,a,key):
    team=a.get(key+'Team','')
    if not team:return a[key]
    ids=[p['id'] for p in d['people'] if p.get('team','').strip()==team]
    check(ids,'actions',f'没有人属于「{team}」，请检查职责分组')
    return sorted(set(ids+a[key]))

def resolve(d):
    # Resolve author-defined groups, leaving reusable source and old inputs intact.
    actions=[]
    for i,a in enumerate(d['actions']):
        owners=members(d,a,'owners')
        if a['kind']=='deal':
            owners=[p['id'] for p in d['people'] if p['id']!=a['offer']['seller'] and (not owners or p['id'] in owners)]
            check(owners,f'actions.{i}.owners','请选择至少一名不同于持有人的接收者')
        actions.append(dict(a,owners=owners,targets=members(d,a,'targets')))
    return dict(d,actions=actions)

def predicates(d,clauses,at,policy=False,any_mode=False):
    check(isinstance(clauses,list) and len(clauses)<=12,at,'最多 12 项条件')
    for row in clauses:
        kind,ref,value=row['kind'],row['ref'],row['value']
        check(type(value) is int and 0<=value<=9999 and type(ref) is int,at,'请检查条件数量和对象')
        if kind=='here':ok=any(p['id']==ref for p in d['people'])
        elif kind=='at':ok=any(p['id']==ref for p in d['places'])
        elif kind=='meter':ok=any(x['id']==ref for x in d.get('meters',[]))
        elif kind=='goods':ok=any(p['id']==ref and (policy or p['type']=='goods') for p in d.get('stock',[]))
        elif kind=='done':ok=any(a.get('id',i)==ref and a['kind']!='pledge' for i,a in enumerate(d['actions']))
        elif kind=='inbox':ok=any(a.get('id',i)==ref and (a['kind']=='ask' or a['kind']=='task' and (a['public'] or a.get('directed'))) for i,a in enumerate(d['actions'])) and any(p['id']==row.get('sender') for p in d['people']) and 1<=value<=9999
        elif kind=='since':ok=1<=value<=d['rounds']
        else:ok=kind=='score' or (policy and kind=='energy')
        check(ok,at,'组合条件的类型、范围或对象已失效，请检查')
    if not policy and not any_mode:check(sum(x['kind']=='inbox' for x in clauses)<=1,at,'行动门禁当前最多一条送达证据')

def leaves(tree,depth=0):
    if not tree and depth==0:return
    check(type(tree) is dict and depth<16,'actions','条件分组不能超过 16 层')
    if 'kind' in tree:
        yield tree
        return
    check(len(tree)==1 and next(iter(tree)) in ('all','any','not'),'actions','条件组结构无效')
    op,items=next(iter(tree.items()))
    if op=='not':items=[items]
    check(isinstance(items,list) and items,'actions','条件组不可为空')
    for node in items:yield from leaves(node,depth+1)

def validate_rules(d,by_id):
    people={p['id'] for p in d['people']}
    for i,p in enumerate(d['people']):
        path=f'people.{i}.rules'
        rules=p.get('rules',[])
        check(type(rules) is list and len(rules)<=20,path,'每个角色最多 20 条条件行为')
        for j,r in enumerate(rules):
            def valid(ok,why):check(ok,path,f'第 {j+1} 条行为 · '+why)
            valid(type(r) is dict,'格式损坏')
            if 'motive' in r:valid(type(r['motive']) is int and r['motive'] in [x['id'] for x in p.get('motives',[])],'请重新选择本人的动机')
            if 'phase' in r:valid(type(r['phase']) is int and 0<=r['phase']<len(d.get('cycle',{}).get('phases',[])),'阶段已移除，请重新排期')
            predicates(d,r.get('checks',[]),path,True)
            valid(r.get('when') in ('sentYes','stock','above','below','always','ready','busy','low','seen','rejected','accepted','here','done','received'),'请重新选择条件')
            for key in ('peer','action','place','value','priority','weight','source','event'):
                valid(type(r.get(key)) is int,'请填写整数')
            valid(0<=r['value']<=9999 and 1<=r['priority']<=99 and 1<=r['weight']<=99,'优先级和权重须在 1 到 99 内')
            if r['when'] in ('stock','above','below'):valid(r.get('stock') in [x['id'] for x in d.get('stock',[])],'请指定资源')
            kind=r.get('kind')
            valid(kind in PLEDGE+('ask','task','cancel','yes','no','hold','finish','move','idle','offer','take','pass'),'请选择行动')
            valid(all(r[k]==-1 or r[k] in people-{p['id']} for k in ('peer','source')),'指定的对象已删除或是自己')
            valid(r['action']==-1 or r['action'] in by_id and by_id[r['action']]['kind']==('pledge' if kind in PLEDGE else 'task' if kind in ('task','cancel') else 'deal' if kind in ('take','pass','offer') else 'ask'),'行动已删除或类型已变')
            if kind=='cancel' and r['action']!=-1:valid(by_id[r['action']].get('process',{}).get('cancel'),'该行动不允许取消')
            if r['when']=='done' or r['event']!=-1:valid(r['event'] in by_id,'请选择要检查的行动')
            if kind=='hold' and r['action']!=-1:valid(by_id[r['action']].get('hold'),'请先给该请求设置待确认回复')
            if kind=='move':valid(r['place'] in [x['id'] for x in d['places']],'目的地已删除')
            if kind=='finish' and r['action']!=-1:valid(by_id[r['action']]['follow'],'该请求没有交割步骤')

def validate(d):
    def number(x,at,a=0,b=99):
        check(type(x) is int and a<=x<=b,at,f'请填写 {a} 到 {b} 的整数')
    def text(x,at):
        check(type(x) is str and 0<len(x.strip())<=120,at,'请填写文字，最多 120 字')
    text(d['title'],'title')
    number(d['rounds'],'rounds',1,2**31-1)
    def catalog(rows,path,key):
        check(type(rows) is list and len(rows)<=16,path,'每组最多 16 项')
        check(len({x['id'] for x in rows})==len(rows)==len({x['name'].strip() for x in rows}),path,'编号或名称不能重复')
        for x in rows:
            number(x['id'],path,0,999999)
            number(x[key],path,1 if key=='weight' else -9999,9999)
            text(x['name'],path)
    catalog(d.get('meters',[]),'people','start')
    number(d['travel'],'travel')
    number(d.get('slots',1),'slots',1,8)
    number(d.get('detection',100),'detection',0,100)
    for key,low,high in [('places',1,8),('people',2,10),('actions',1,16)]:
        rows=d[key]
        check(low<=len(rows)<=high,key,f'需要 {low} 到 {high} 项')
        seen=set()
        for i,row in enumerate(rows):
            at=f'{key}.{i}.name'
            text(row['name'],at)
            check(row['name'].strip() not in seen,at,'重名了，请改一个方便辨认的名称')
            seen.add(row['name'].strip())
        if key!='actions':
            ids=[r['id'] for r in rows]
            check(len(ids)==len(set(ids)) and all(type(k) is int and 0<=k<1000000 for k in ids),key,'编号重复或损坏')
    locations={p['id'] for p in d['places']}
    people={p['id'] for p in d['people']}
    if 'cycle' in d:
        cycle=d['cycle']
        check(type(cycle.get('refill',False)) is bool,'rounds','请检查资源补满设置')
        phases=cycle['phases']
        text(cycle['name'],'rounds')
        check(len(phases)>0 and d['rounds']%len(phases)==0,'rounds','周期须完整覆盖总步数')
        for phase in phases:
            text(phase['name'],'rounds')
            check(isinstance(phase['active'],list) and set(phase['active'])<=people,'rounds','阶段安排含已删除实体，请重新排期')
    for i,r in enumerate(d['people']):
        at=f'people.{i}.'
        for ending in r.get('endings',[]):
            check(ending['goal'] in ('any','met','missed') and ending['title'].strip() and ending['text'].strip(),at+'name','请补全结局条件和文字')
            if 'meter' in ending:check(ending['meter'] in [x['id'] for x in d.get('meters',[])] and ending.get('op') in ('gte','lt') and type(ending.get('value')) is int,at+'name','结局引用的数值无效')
        catalog(r.get('motives',[]),at+'name','weight')
        check(r['start'] in locations,at+'start','请选择一个存在的起点')
        check(r['mode'] in ('ask','task','wait'),at+'mode','请选择自主策略')
        number(r['energy'],at+'energy',1)
        number(r['goal'],at+'goal',0)
        number(r['chance'],at+'chance',0,100)
        for key in ('normal','other'):text(r[key],at+key)
    by_id={a.get('id',i):a for i,a in enumerate(d['actions'])}
    check(len(by_id)==len(d['actions']) and all(type(k) is int and 0<=k<1000000 for k in by_id),'actions','行动编号重复或损坏')
    stock=d.get('stock',[])
    check(len(stock)<=6 and len({x['id'] for x in stock})==len(stock),'stock','物品重复或超限')
    for x in stock:
        check(x['type'] in ('supply','goods'),'stock','物品用途无效')
        for amount in [*x['start'].values(),*x['target'].values()]:number(amount,'stock',0,9999)
    def validate_costs(costs):
        for k,amount in costs.items():
            check(any(x['type']=='supply' and 's'+str(x['id'])==k for x in stock),'stock','硬消耗已失效')
            number(amount,'stock',0,9999)
    validate_costs(d.get('moveSpend',{}))
    for a in d['actions']:
        validate_costs(a.get('spend',{}))
        for kind,costs in a.get('fees',{}).items():
            check(kind in (['yes','no','hold','finish'] if a['kind']=='ask' else ['take','pass'] if a['kind']=='deal' else []),'actions','消耗阶段已失效')
            validate_costs(costs)
        if a.get('trace') or a.get('hold'):
            check(a['kind']=='ask' and (not a.get('trace') or not a['public']),'actions','只见往来限私下请求，待确认限请求')
            if a.get('hold'):text(a['hold'],'actions')
            number(a.get('holdSteps',1),'actions',1,6)
    validate_rules(d,by_id)
    def visit(key,stack,at):
        check(key not in stack,at,'协作或个人前置形成循环，请解除其中一项')
        if key not in by_id or key in visited:return
        row=by_id[key]
        for parent in [row.get('requires',-1),*(x['action'] for x in row.get('needs',[])+row.get('sellerNeeds',[]))]:
            if parent!=-1:visit(parent,stack|{key},at)
        visited.add(key)
    for i,p in enumerate(d['people']):
        goal=p.get('mission',-1)
        check(type(goal) is int,f'people.{i}.mission','个人目标编号不是有效整数')
        if goal!=-1:
            check(goal in by_id and by_id[goal]['kind']!='pledge' and p['id'] in (by_id[goal]['owners'] or people),
                f'people.{i}.mission','本人无法发起目标行动，请修改目标或发起范围')
    def require_owner(ref,owners,at):
        src=by_id.get(ref)
        check(src and src['kind']!='pledge' and set(owners).issubset(src['owners'] or people),at,'本人完成条件引用了无权发起的行动，请核对双方发起范围')
    for i,p in enumerate(d['people']):
        for rule in p.get('rules',[]):
            if rule['when']=='done':require_owner(rule['event'],[p['id']],f'people.{i}.rules')
            for c in rule.get('checks',[]):
                if c['kind']=='done':require_owner(c['ref'],[p['id']],f'people.{i}.rules')
    visited=set()
    for i,a in enumerate(d['actions']):
        at=f'actions.{i}.'
        check(type(a.get('anyCheck',False)) is bool and type(a.get('directed',False)) is bool,at+'name','请检查条件模式')
        if 'sizes' in a or a.get('directed'):
            sizes=a.get('sizes',[1])
            check(a['kind']=='task' and 1<=len(sizes)<=6 and all(type(q) is int and 1<=q<=99 for q in sizes) and len(set(sizes))==len(sizes),at+'name','普通行动可选 1 至 6 个不同数量，每档 1 至 99')
            if a.get('directed'):
                check(all(set(a['targets'] or people)-{n} for n in a['owners'] or people),at+'name','每位发起者需有一个本人以外的目标')
        if 'every' in a:
            check(a['kind'] in ('task','ask'),at+'name','只有独立行动和求助可设置周期')
            number(a['every'],at+'every',1,9999)
        # Legacy "requires" may be attached to a shared action. The original
        # target must exist, and at least one initiator must own both actions.
        # visit() and the owner intersection below validate this separately.
        for c in a.get('checks',[])+list(leaves(a.get('condition'))):
            if c['kind']=='done':require_owner(c['ref'],a['owners'] or people,at+'name')
        if 'condition' in a:
            check(a['kind'] in ('task','ask') and a['condition'] and not a.get('checks'),at+'name','请选择一组行动条件')
            for leaf in leaves(a['condition']):
                check(leaf['kind'] not in ('here','energy'),at+'name','同场和硬预算在行动卡单独设置')
                predicates(d,[leaf],at+'name')
        if 'process' in a:
            proc=a['process']
            check(a['kind']=='task' and not a.get('directed') and not a.get('sizes'),at+'name','到期复查限非定向单份行动。请分开设置发送与后续处理。')
            number(proc['duration'],at+'name',1,9999)
            check(type(proc['cancel']) is bool,at+'name','请选择是否允许取消')
            for field in ('failure','cancelGain','minimum'):number(proc[field],at+'name',-9999,9999)
            check(proc['meter']==-1 or any(x['id']==proc['meter'] for x in d.get('meters',[])),at+'name','请重新选择复查数值')
        if a.get('checks'):
            check(a['kind'] in ('task','ask'),at+'name','此类行动不支持额外门禁')
            predicates(d,a['checks'],at+'name',any_mode=a.get('anyCheck'))
        if a.get('hiddenBy',-1)!=-1:
            check(a['kind']=='task' and a['hiddenBy'] in people,at+'name','请重新选择决定结果的实体')
        number(a.get('deadline',0),at+'deadline',0,d['rounds'])
        for dep in a.get('needs',[])+a.get('sellerNeeds',[]):
            src=by_id.get(dep['action'])
            check(src and src['public'],at+'needs','协作只能引用公开行动，请移除缺失或私密的前置')
            check(dep['person'] in (src['owners'] or people),at+'needs','负责前置的角色已不在发起范围，请重新选择')
        visit(a.get('id',i),set(),at+'needs')
        seen={a.get('id',i)}
        parent=a.get('requires',-1)
        while parent!=-1:
            check(parent in by_id and by_id[parent]['kind']!='pledge' and parent not in seen,at+'requires','前置行动不存在或形成了循环，请重新选择')
            seen.add(parent)
            check(bool(set(a['owners'] or people)&set(by_id[parent]['owners'] or people)),at+'requires','两项行动没有共同发起人，请调整角色范围')
            parent=by_id[parent].get('requires',-1)
        check(type(a.get('once',False)) is bool,at+'once','请选择能否重复完成')
        check(a['kind'] in KINDS,at+'kind','未知行动类型')
        check(a['place']==-1 or a['place'] in locations,at+'place','请重新选择地点')
        for key in ('public','near','follow'):
            check(type(a[key]) is bool,at+key,'请选择是否启用')
        for key in ('owners','targets'):
            ids=a[key]
            check(type(ids) is list and len(ids)==len(set(ids)) and set(ids)<=people,at+key,'请重新选择参与者')
        for change in a.get('changes',[]):
            tags=['task'] if a['kind']=='task' else ['ask','yes','no']+(['finish'] if a['follow'] else []) if a['kind']=='ask' else []
            check(change['on'] in tags and change['who'] in (['self','peer'] if a.get('directed') or a['kind']=='ask' else ['self']),at+'name','变化的时机或接收者无效，请检查行动方式')
            check(change['meter'] in [x['id'] for x in d.get('meters',[])],at+'name','请重新选择个人数值')
            number(change['delta'],at+'name',-9999,9999)
        number(a['cost'],at+'cost')
        number(a['gain'],at+'gain')
        text(a['say'],at+'say')
        if a['kind']=='pledge':
            o=a['pledge']
            check(o['from'] in people and o['to'] in people and o['from']!=o['to'],at+'pledge.from','请指定不同的申请方与提供方')
            check(o['asset'] in [x['id'] for x in stock if x['type']=='goods'],at+'pledge.asset','需要已配置的可转交物品')
            check(not (a['public'] or a.get('requires',-1)!=-1 or a.get('needs') or a.get('spend') or a['gain'] or a['reward'] or a['owners'] or a['targets'] or a['place']!=-1 or a['near'] or a.get('deadline')),at+'name','授权使用独立双方、金额和期限，请勿叠加普通行动条件')
            for k in ('amount','term','reply','wait'):number(o[k],at+'pledge.'+k,1,9999)
            number(o['priority'],at+'pledge.priority')
            check(o['wait']<=o['reply'],at+'pledge.wait','提醒时限不能晚于答复期限')
        if a['kind']=='deal':
            o=a['offer']
            goods=[x['id'] for x in stock if x['type']=='goods']
            check(o.get('acceptPlace',-1) in locations|{-1},at+'offer.acceptPlace','请重新选择接受地点')
            check(o['seller'] in people,at+'offer.seller','请指定持有人')
            check(o['preferred']==-1 or o['preferred'] in a['owners'],at+'offer.preferred','优先人须在接收范围内')
            check(o['give'] in goods,at+'offer.give','请指定交出的物品')
            check(o['get']==-1 or (o['get'] in goods and o['get']!=o['give']),at+'offer.get','请选择另一种回报或无偿赠与')
            number(o['amount'],at+'offer.amount',1,9999)
            number(o['price'],at+'offer.price',1,9999)
            number(a['price'],at+'price')
            check(a['once'] and not a['public'],at+'name','交易限各接收人一次，交割仅双方可见')
        if a['kind']=='ask':
            for key in ('yes','no'):text(a[key],at+key)
            for key in ('reward','price'):number(a[key],at+key)
            if a['follow']:text(a['finish'],at+'finish')
            for owner in a['owners'] or people:
                check(set(a['targets'] or people)-{owner},at+'targets','每位发起人至少需要一位不同的对象')
    return d

def costs_for(d,tag,idx):
    if tag=='move':return d.get('moveSpend',{})
    if tag=='idle':return {}
    a=d['actions'][idx]
    return a.get('spend',{}) if tag in ('task','ask','offer') else a.get('fees',{}).get(tag,{})

def compile_world(d):
    d=resolve(d)
    validate(d)
    roles=d['people']
    names=['r'+str(p['id']) for p in roles]
    locations=[p['id'] for p in d['places']]
    initial,visible,draws,actors,groups,channels,gates,requests,meetings={},{},{},{},{},{},{},{},{}
    effects,acts,signals=[],[],[]
    # Public activity descriptors. No sampled fact or other seat's goal enters a policy.
    menu={n:{} for n in names}
    def signal(tag):
        kind,index,to,*amount=tag
        if to and not d['actions'][index]['public'] and d.get('format')=='megumi-lab-creator/2':
            tag=(kind,index,'receiver',*amount)
        if tag not in signals:signals.append(tag)
        return signals.index(tag)
    pairs={}
    accounts,exchanges,pledges={},{},{}
    slots=d.get('slots',1)
    processes=[]
    if any(c['kind']=='since' for a in d['actions'] for c in a.get('checks',[])+list(leaves(a.get('condition')))):
        initial['calendar']=1
        effects.append(dict(add={'calendar':1}))
    traces={}
    def cost_map(tag,idx,cost):
        extra=costs_for(d,tag,idx)
        return {'slot':1,**({'energy':cost} if cost else {}),**extra}
    def apply_changes(a,tag,owner,target,add):
        for row in a.get('changes',[]):
            if row['on']==tag:
                key='meter'+str(row['meter'])+(owner if row['who']=='self' else target)
                add[key]=add.get(key,0)+row['delta']
    def family(i,a):
        owners=[n for n,r in zip(names,roles) if not a['owners'] or r['id'] in a['owners']]
        targets=[n for n,r in zip(names,roles) if (not a['targets'] or r['id'] in a['targets']) and any(n!=x for x in owners)]
        key=a.get('id',i)
        done='done{owner}_'+str(key)
        pending='pending{owner}_'+str(key)
        def group(kind,cost,reverse=False,**fields):
            send,recv=(targets,owners) if reverse else (owners,targets)
            name=kind+str(key)
            if a['public']:
                fields.update(public=True,signal={n:signal((kind,i,n)) for n in recv})
            else:fields['signal']=signal((kind,i,recv[0]))
            if slots>1:fields['max_per_step']=1
            changes=fields.get('add',{})
            apply_changes(a,kind,'{owner}','{target}',changes)
            if changes:fields['add']=changes
            pairs[name]=dict(owners=send,targets=recv,cost=cost_map(kind,i,cost),**fields)
            for n in send:
                for m in recv:
                    if m!=n:menu[n][f'{name}_{n}_{m}']=dict(kind=kind,index=i,peer=m,cost=cost)
            return name
        fields={}
        if a.get('once'):
            fields.update(below={done:1,pending:1},set_state={pending:1})
        if a.get('every',1)>1:fields.setdefault('below',{})['cycle'+str(a['every'])]=2
        needs={f"doner{dep['person']}_{dep['action']}":1 for dep in a.get('needs',[])}
        if a.get('requires',-1)!=-1:needs['done{owner}_'+str(a['requires'])]=1
        if a['place']!=-1:needs['at{owner}_'+str(a['place'])]=1
        if needs:fields['at_least']=needs
        if a['near']:fields['colocated']=True
        fields['remaining']=d['rounds']-(a.get('deadline') or d['rounds'])+(3 if a['follow'] else 2)
        ask=group('ask',a['cost'],answers=['yes'+str(key),'no'+str(key)],within=1,**fields)
        reward={'score{owner}':a['reward']}
        grant={}
        if not a['follow']:
            reward['score{target}']=a['gain']
            grant['set_state']={'done{target}_'+str(key):1}
        yes=group('yes',a['price'],True,received=ask,add=reward,**grant)
        group('no',0,True,received=ask)
        if a['follow']:group('finish',0,received=yes,add={'score{owner}':a['gain']},set_state={done:1})

    def put(n,tag,idx,peer,cost,gate=None,effect=None,private=False,quantity=None):
        aid='a'+str(len(acts))
        target=None if tag in ('move','cancel') or tag in PLEDGE[1:] else signal((tag,idx,peer,quantity) if quantity else (tag,idx,peer))
        fees=cost_map(tag,idx,cost)
        if quantity:
            fees={k:v if k=='slot' else v*quantity for k,v in fees.items()}
        acts.append(dict(id=aid,signal=target,cost=fees))
        actors[n]['actions'].append(aid)
        menu[n][aid]=dict(kind=tag,index=idx,peer=peer,cost=cost*(quantity or 1))
        if quantity:menu[n][aid]['quantity']=quantity
        if target is not None and private:
            groups[aid]=[n,peer] if peer else [n]
            channels[aid]=[aid]
            if d['actions'][idx].get('trace'):
                others=[k for k in names if k not in groups[aid]]
                if others:traces[aid]=others
        if gate:gates[aid]=gate
        if tag in ('task','ask','yes','no','finish') and d['actions'][idx].get('changes') and not d['actions'][idx].get('process'):
            effect=dict(effect or {})
            add=dict(effect.get('add',{}))
            apply_changes(d['actions'][idx],tag,n,peer,add)
            if add:effect['add']=add
        if effect:effects.append(dict(actions=[aid],**effect))
        return aid
    for n,p in zip(names,roles):
        actors[n]=dict(stable_actor_id=n,actions=[],budget=dict(slot=slots,energy=p['energy']))
        for x in d.get('stock',[]):
            key='s'+str(x['id'])
            if x['type']=='supply':
                actors[n]['budget'][key]=x['start'].get(n,0)
            else:
                accounts[key+n]=dict(owner=n,asset=key)
                initial[key+n]=x['start'].get(n,0)
                visible_goal='want'+key+n
                initial[visible_goal]=x['target'].get(n,0)
        initial.update({'loc'+n:p['start'],'score'+n:0,'ready'+n:0,'goal'+n:p['goal']})
        visible[n]=['loc'+n,'score'+n,'ready'+n,'goal'+n]
        for x in d.get('meters',[]):
            field='meter'+str(x['id'])+n
            visible[n].append(field)
            initial[field]=x['start']
        if p.get('motives'):
            field='motive'+n
            visible[n].append(field)
            initial[field]=0
            draws[field]=dict(rows={'*':{'type'+str(x['id']):dict(weight=x['weight'],state={field:x['id']}) for x in p['motives']}})
        if p.get('reception'):actors[n]['reception']=p['reception']
        for key,account in accounts.items():
            if account['owner']==n:visible[n].extend([key,'want'+key])
        if p.get('mission',-1)!=-1:
            initial['mission'+n]=p['mission']
            visible[n].append('mission'+n)
        draws['condition'+n]=dict(rows={'*':{
            'ready':dict(weight=p['chance'],state={'ready'+n:1}),
            'busy':dict(weight=100-p['chance'],state={'ready'+n:0})}})
        for k in locations:
            initial[f'at{n}_{k}']=int(p['start']==k)
            visible[n].append(f'at{n}_{k}')
            put(n,'move',k,None,d['travel'],dict(below={f'at{n}_{k}':1}),
                dict(set_state={'loc'+n:k,**{f'at{n}_{j}':int(j==k) for j in locations}}))
    if 'calendar' in initial:
        for fields in visible.values():fields.append('calendar')
    for period in sorted({a.get('every',1) for a in d['actions']}-{1}):
        key='cycle'+str(period)
        initial[key]=1
        for fields in visible.values():fields.append(key)
        effects.extend([dict(below={key:period},add={key:1}),dict(at_least={key:period},set_state={key:1})])
    # A shared follow-up can explicitly read the initiator's own prior flag
    # even when that initiator cannot set it. Keep just these read dependencies.
    required={(owner,a['requires']) for a in d['actions'] if a.get('requires',-1)!=-1
              for owner in (a['owners'] or [p['id'] for p in roles])}
    # One private completion flag per initiator and authored action, independent of recipient.
    for i,a in enumerate(d['actions']):
        use_family=d.get('format')=='megumi-lab-creator/2' and a['kind']=='ask' and not (a.get('hold') or a.get('trace') or a.get('checks') or a.get('condition'))
        if use_family:family(i,a)
        if a['kind']=='pledge':
            o=a['pledge']
            provider='r'+str(o['from'])
            client='r'+str(o['to'])
            asset='s'+str(o['asset'])
            def bind(tag,owner,peer):
                return put(owner,tag,i,peer,a['cost'],private=True)
            pact=dict(request=bind('loan',client,provider),accept=bind('agree',provider,client),
                decline=bind('deny',provider,client),withdraw=bind('withdraw',client,provider),
                revoke=bind('revoke',provider,client),source=asset+provider,target=asset+client,
                amount=o['amount'],wait=o['wait'],reply=o['reply'],term=o['term'],priority=o['priority'],
                pay={bind('pay',provider,client):1})
            if o['claim']:pact['claim']={bind('claim',client,provider):1}
            pledges['p'+str(a['id'])]=pact
        if a['kind']=='deal':
            o=a['offer']
            seller='r'+str(o['seller'])
            give='s'+str(o['give'])
            pay='s'+str(o['get'])
            pending_quote='quotePending'+str(a['id'])
            initial[pending_quote]=0
            visible[seller].append(pending_quote)
            effects.append(dict(at_least={pending_quote:1},set_state={pending_quote:0}))
            available={give+seller:o['amount']}
            for dep in a.get('sellerNeeds',[]):available[f"doner{dep['person']}_{dep['action']}"]=1
            if a['place']!=-1:available[f'at{seller}_{a["place"]}']=1
            offer=put(seller,'offer',i,None,a['cost'],dict(at_least=available,below={pending_quote:1},remaining=d['rounds']-(a.get('deadline') or d['rounds'])+2),dict(set_state={pending_quote:1}))
            groups[offer]=[seller]+['r'+str(x) for x in a['owners']]
            channels[offer]=[offer]
        for n,r in zip(names,roles):
            done=f'done{n}_{a.get("id",i)}'
            pending=f'pending{n}_{a.get("id",i)}'
            eligible=a['kind']!='pledge' and (not a['owners'] or r['id'] in a['owners'])
            if eligible or (r['id'],a.get('id',i)) in required or d.get('completionLayout')=='dense':
                initial[done]=0
                visible[n].append(done)
            if not eligible:continue
            gate={}
            if a.get('once'):
                gate['below']={done:1}
                if a['kind']=='ask':
                    # Until the next simultaneous response has settled, prevent a
                    # second recipient accepting the same one-off request.
                    initial[pending]=0
                    visible[n].append(pending)
                    gate['below'][pending]=1
                    effects.append(dict(at_least={pending:1},add={pending:-1}))
            if use_family or a['kind']=='pledge':continue
            if a.get('requires',-1)!=-1:
                before=f'done{n}_{a["requires"]}'
                gate['at_least']={before:1}
            for dep in a.get('needs',[]):
                key=f"doner{dep['person']}_{dep['action']}"
                gate.setdefault('at_least',{})[key]=1
            deadline=a.get('deadline') or d['rounds']
            if deadline!=d['rounds']:gate['remaining']=d['rounds']-deadline+1
            if a['place']!=-1 and a['kind']!='deal':gate.setdefault('at_least',{})[f'at{n}_{a["place"]}']=1
            if a['kind']=='deal':
                received_gate=dict(sender=seller,symbols=[str(signal(('offer',i,None)))],within=1)
                gate['received']=received_gate
                if o.get('acceptPlace',-1)!=-1:
                    gate.setdefault('at_least',{})[f"at{n}_{o['acceptPlace']}"]=1
                if o['get']!=-1:gate.setdefault('at_least',{})[pay+n]=o['price']
                take=put(n,'take',i,seller,a['price'],gate,private=True)
                if a['near']:meetings[take]=dict(require=[seller])
                put(n,'pass',i,seller,0,dict(received=received_gate,below={done:1}),private=True)
                legs=[dict(source=give+seller,target=give+n,amount=o['amount'])]
                if o['get']!=-1:legs.append(dict(source=pay+n,target=pay+seller,amount=o['price']))
                exchanges[f'x{i}_{n}']=dict(consent={n:take},previous={seller:offer},legs=legs,
                    priority=1 if r['id']==o['preferred'] else 0,exclusive_group='quote'+str(a['id']),completed=done,receipts=True)
                continue
            if a.get('every',1)>1:gate.setdefault('below',{})['cycle'+str(a['every'])]=2
            clauses=a.get('checks',[])
            def received_clause(c):
                ref,value=c['ref'],c['value']
                j=next(j for j,src in enumerate(d['actions']) if src.get('id',j)==ref)
                sender='r'+str(c['sender'])
                check(sender!=n,'actions','不能接收自己的求助，请指定发起范围')
                src=d['actions'][j]
                check(not src['owners'] or c['sender'] in src['owners'],'actions','证据发送者须有权发起对应行动')
                tag=('task',j,None) if src['kind']=='task' else ('ask',j,n)
                if src['kind']=='task':
                    peer=n if src.get('directed') else None
                    if peer:check(not src['targets'] or r['id'] in src['targets'],'actions','本席不在这条定向消息的接收范围')
                    tags=[('task',j,peer,q) for q in src['sizes']] if src.get('sizes') else [('task',j,peer)]
                else:tags=[tag]
                return dict(sender=sender,symbols=[str(signal(x)) for x in tags],within=value)
            def compile_condition(node):
                if 'not' in node:return {'not':compile_condition(node['not'])}
                for op in ('all','any'):
                    if op in node:return {op:[compile_condition(x) for x in node[op]]}
                kind,ref,value=node['kind'],node['ref'],node['value']
                if kind=='inbox':return dict(received=received_clause(node))
                field={'at':f'at{n}_{ref}','meter':'meter'+str(ref)+n,'score':'score'+n,'goods':'s'+str(ref)+n,'done':f'done{n}_{ref}','since':'calendar'}[kind]
                return dict(at_least={field:1 if kind in ('done','at') else value})
            if a.get('condition'):gate['condition']=compile_condition(a['condition'])
            if a.get('process') and a.get('anyCheck') and clauses:
                gate['condition']=compile_condition({'any':clauses})
                clauses=[]
            variants=[]
            base=gate
            for clauses in ([[c] for c in clauses] if clauses and a.get('anyCheck') else [clauses]):
                gate={k:dict(v) if isinstance(v,dict) else v for k,v in base.items()}
                present=[]
                for c in clauses:
                    kind,ref,value=c['kind'],c['ref'],c['value']
                    if kind=='at':
                        gate.setdefault('at_least',{})[f'at{n}_{ref}']=1
                    elif kind=='here':
                        check('r'+str(ref)!=n,'actions','同地条件不可指定发起者本人，请缩小范围')
                        present.append('r'+str(ref))
                    elif kind=='inbox':
                        gate['received']=received_clause(c)
                    else:
                        field={'meter':'meter'+str(ref)+n,'score':'score'+n,'goods':'s'+str(ref)+n,'done':f'done{n}_{ref}','since':'calendar'}[kind]
                        needed=gate.setdefault('at_least',{})
                        needed[field]=max(needed.get(field,0),1 if kind=='done' else value)
                variants.append((gate,present))
            success=dict(add={'score'+n:a['gain']},set_state={done:1})
            private=not a['public']
            if a['kind']=='task':
                if a.get('process'):
                    proc=a['process']
                    suffix=f'{n}_{i}'
                    timer='timer'+suffix
                    ok,bad,abort=['proc'+x+suffix for x in ('OK','Fail','Cancel')]
                    for field in (timer,ok,bad,abort):
                        initial[field]=0
                        visible[n].append(field)
                    (gate,present),=variants
                    gate.setdefault('below',{})[timer]=1
                    gate['remaining']=d['rounds']-deadline+proc['duration']+1
                    task=put(n,'task',i,None,a['cost'],gate,private=private)
                    if present:meetings[task]=dict(require=sorted(set(present)))
                    add={'score'+n:a['gain'],ok:1}
                    apply_changes(a,'task',n,None,add)
                    process=dict(timer=timer,start=task,duration=proc['duration'],success={done:1},
                                 success_add=add,failure_add={bad:1,'score'+n:proc['failure']})
                    if proc['cancel']:
                        process['cancel']=put(n,'cancel',i,None,0,dict(at_least={timer:1}))
                        process['cancel_add']={abort:1,'score'+n:proc['cancelGain']}
                    limits={}
                    if a.get('hiddenBy',-1)!=-1:limits['readyr'+str(a['hiddenBy'])]=1
                    if proc['meter']!=-1:limits['meter'+str(proc['meter'])+n]=proc['minimum']
                    if limits:process['at_least']=limits
                    processes.append(process)
                    continue
                if a.get('hiddenBy',-1)!=-1:
                    success['at_least']={'readyr'+str(a['hiddenBy']):1}
                    receipt=f'ack{n}_{i}'
                    initial[receipt]=0
                    visible[n].append(receipt)
                    success['add'][receipt]=1
                peers=[p for p,b in zip(names,roles) if p!=n and (not a['targets'] or b['id'] in a['targets'])] if a.get('directed') else [None]
                for peer in peers:
                    for q in a.get('sizes',[None]):
                        outcome=dict(success,add={**success['add'],'score'+n:a['gain']*(q or 1)})
                        for gate,present in variants:
                            task=put(n,'task',i,peer,a['cost'],gate,outcome,private,q)
                            required=present+([peer] if peer and a['near'] else [])
                            if required:meetings[task]=dict(require=sorted(set(required)))
                continue
            for m,b in zip(names,roles):
                if m==n or a['targets'] and b['id'] not in a['targets']:continue
                asks=[]
                for gate,present in variants:
                    ask=put(n,'ask',i,m,a['cost'],dict(gate,remaining=d['rounds']-deadline+(3 if a['follow'] else 2)),private=private)
                    if a.get('once'):effects.append(dict(actions=[ask],set_state={pending:1+a.get('holdSteps',1) if a.get('hold') else 1}))
                    if a['near'] or present:meetings[ask]=dict(require=sorted(set(present+([m] if a['near'] else []))))
                    asks.append(ask)
                def received(sender,kind,to):
                    return dict(received=dict(sender=sender,symbols=[str(signal((kind,i,to)))],within=1))
                reply=received(n,'ask',m)
                award={'score'+m:a['reward']}
                if not a['follow']:award['score'+n]=a['gain']
                put(m,'yes',i,n,a['price'],reply,dict(add=award,set_state={} if a['follow'] else {done:1}),private)
                put(m,'no',i,n,0,reply,private=private)
                requests[ask]=dict(sender=m,within=1,answers=[signal((k,i,n)) for k in ('yes','no')])
                if a.get('hold'):
                    # Only a real deferral opens the following turn, once.
                    mark=f'defer{i}_{m}_{n}'
                    span=a.get('holdSteps',1)
                    closed=mark+'Closed'
                    initial.update({mark:0,closed:0})
                    visible[m].extend([mark,closed])
                    put(m,'hold',i,n,0,dict(reply,remaining=d['rounds']-deadline+(3 if a['follow'] else 2)),dict(set_state={mark:span,closed:0}),private)
                    effects.append(dict(at_least={mark:1},add={mark:-1}))
                    late=dict(at_least={mark:1},below={closed:1},remaining=d['rounds']-deadline+(2 if a['follow'] else 1))
                    put(m,'yes',i,n,a['price'],late,dict(add=award,set_state={closed:1,**({} if a['follow'] else {done:1})}),private)
                    put(m,'no',i,n,0,late,dict(set_state={closed:1}),private=private)
                    requests[ask].update(within=1+span,partial=[signal(('hold',i,n))])
                for alternate in asks[:-1]:requests[alternate]=requests[ask]
                if a['follow']:
                    put(n,'finish',i,m,0,received(m,'yes',n),success,private)
    for i,a in enumerate(d['actions']):
        if a['public'] and a.get('needs'):
            for n in names:
                key=f'done{n}_{a.get("id",i)}'
                if key not in initial:continue
                for fields in visible.values():
                    if key not in fields:fields.append(key)
        for dep in a.get('needs',[])+a.get('sellerNeeds',[]):
            key=f"doner{dep['person']}_{dep['action']}"
            for fields in visible.values():
                if key not in fields:fields.append(key)
    edges=[dict(source=n,target=m,detection=d.get("detection",100)/100,disclosure=1) for n in names for m in names if m!=n]
    short='cycle' not in d and d['rounds']<=12
    runtime=dict(phases=[dict(id=f'step{i}',active=names) for i in range(d['rounds'] if short else 1)],
        renewable=['slot'],initial_state=initial,visible_fields=visible,initial_distribution=draws,
        groups=groups,channels=channels,effects=effects,availability=gates,
        social=dict(positions={n:'loc'+n for n in names},requests=requests,meetings=meetings))
    raw=dict(rounds=1 if short else d['rounds'],signal_count=max(2,len(signals)),actors=actors,noise=[1,1,1],actions=acts,
             edges=edges,runtime=runtime)
    if d.get('cycle'):
        phases=d['cycle']['phases']
        if d['cycle'].get('refill'):runtime['cycle_renewable']=['energy']
        raw['rounds']=d['rounds']//len(phases)
        runtime['phases']=[dict(id=f'phase{i}',active=[n for n,r in zip(names,roles) if r['id'] in p['active']]) for i,p in enumerate(phases)]
    if traces:runtime['contact_traces']=traces
    if slots>1:
        runtime['compact_plans']=True
        for a in acts:a['max_per_step']=1
        mutex=[]
        for n in names:
            conflicts={}
            for key,row in menu[n].items():
                tag,j,peer=row['kind'],row['index'],row['peer']
                if tag=='move':group=('movement',)
                elif tag in ('yes','no','hold','pass','take'):group=('reply',j,peer)
                elif tag in ('ask','finish') and d['actions'][j].get('once'):group=('once',j)
                elif tag=='task':group=('task',j,None if d['actions'][j].get('once') else peer)
                elif tag=='ask':group=('ask',j,peer)
                else:continue
                conflicts.setdefault(group,[]).append(key)
            mutex.extend(keys for keys in conflicts.values() if len(keys)>1)
        runtime['mutex']=mutex
    if accounts:
        runtime['systems']=dict(accounts=accounts,exchanges=exchanges)
    if processes:runtime.setdefault('systems',{})['processes']=processes
    if pledges:runtime['systems']['commitments']=pledges
    if pairs:raw['blueprint']={'pairs':pairs}
    try:w=World.from_yaml(json.dumps(raw))
    except Exception as exc:
        if 'initial state exceeds replay capacity' in str(exc):raise Problem('actions','初始状态超出 SDK 重放容量，请缩小行动的发起范围或减少个人数值。') from exc
        if 'sandbox' in str(exc).lower() or type(exc).__name__=='SandboxLimitError':
            if 'max_turns' in str(exc):raise Problem('rounds',f'当前 SDK 拒绝了 {d["rounds"]} 步的安排：{str(exc)[:120]}') from exc
            advice='请缩小发起人或对象范围，或减少人数、步数与行动。'
            if pairs and len(signals)>32:
                advice='公开请求的每个阶段都要区分对象。可减少步数、缩小参与范围或减少其他行动。'
            raise Problem('actions',f'当前共 {d["rounds"]} 步，展开为 {sum(map(len,menu.values()))} 个动作、{len(signals)} 个信号。超出沙箱限制。'+advice+' '+str(exc)[:120]) from exc
        raise
    return w,names,menu,signals

def mission_id(visible,seat):
    # Numeric SDK state may be float. Author IDs are integral even in policy views.
    value=visible.get('mission'+seat,-1)
    if type(value) not in (int,float) or not -1<=value<1000000 or int(value)!=value:
        raise Problem('people','个人目标编号不是有效整数')
    return int(value)


def objectives(v,n):
    # Product-level goal display and policy, computed solely from this seat's projection.
    targets=[v[k[4:]]>=value for k,value in v.items() if k.startswith('wants') and value>0]
    mission=mission_id(v,n)
    if mission!=-1:targets.append(bool(v[f'done{n}_{mission}']))
    if v['goal'+n]>0:targets.append(v['score'+n]>=v['goal'+n])
    return all(targets) if targets else None


class Local(SeatPolicy):
    def __init__(self,name,mode,menu,places,ids,rules,names,signals):
        self.rules,self.names,self.signals=rules,names,signals
        self.trace={}
        self.ids=ids
        self.name,self.mode,self.menu,self.places=name,mode,menu,places
        self.last=None
        self.combo=False
        self.strict=False

    def custom(self,info,allowed,draw):
        v=info['visible']
        n=self.name
        def applies(r):
            if 'motive' in r and v['motive'+n]!=r['motive']:return False
            if 'phase' in r and info['turn']%self.width!=r['phase']:return False
            when=r['when']
            source='r'+str(r['source'])
            if when=='always':return True
            if when=='sentYes':
                return any(row['kind']=='yes' and (r['event']==-1 or self.ids[row['index']]==r['event']) and (r['source']==-1 or row['peer']==source)
                           for key in info.get('previous',[]) or [] if (row:=self.menu.get(key)))
            if when in ('ready','busy'):return bool(v['ready'+n])==(when=='ready')
            if when in ('stock','above','below'):
                key='s'+str(r['stock'])
                current=v[key+n] if key+n in v else info['budget'][info['resource_names'].index(key)]
                return current>r['value'] if when=='above' else current<r['value'] if when=='below' else current<=r['value']
            if when=='low':return info['budget'][info['resource_names'].index('energy')]<=r['value']
            if when=='done':return bool(v[f"done{n}_{r['event']}"])
            if when=='here':return any(r['source']==-1 or x==source for x in info.get('present',[]) or [])
            for t,i,x in info['observations']:
                if t!=info['turn']-1 or type(x) is not int:continue
                if r['source']!=-1 and self.names[i]!=source:continue
                tag,index,to=self.signals[x][:3]
                if r['event']!=-1 and self.ids[index]!=r['event']:continue
                if when=='seen':return True
                if to in (n,'receiver') and tag==dict(received='ask',accepted='yes',rejected='no').get(when):return True
            return False
        def extra(c):
            k,ref,num=c['kind'],c['ref'],c['value']
            if k=='at':return v['loc'+n]==ref
            if k=='here':return 'r'+str(ref) in (info.get('present') or [])
            if k=='since':return info['turn']+1>=num
            if k=='meter':return v['meter'+str(ref)+n]>=num
            if k=='score':return v['score'+n]>=num
            if k=='done':return bool(v[f'done{n}_{ref}'])
            if k=='inbox':
                return any(t>=info['turn']-num and self.names[src]=='r'+str(c['sender']) and type(x) is int and self.signals[x][0] in ('ask','task') and self.ids[self.signals[x][1]]==ref and self.signals[x][2] in (n,'receiver',None) for t,src,x in info['observations'])
            key='energy' if k=='energy' else 's'+str(ref)
            return (v[key+n] if key+n in v else info['budget'][info['resource_names'].index(key)])>=num
        matches=[]
        for j,r in enumerate(self.rules):
            if not applies(r) or not (any if r.get('anyCheck') and r.get('checks') else all)(extra(c) for c in r.get('checks',[])):continue
            if r['kind']=='idle':
                matches.append((j,r,'idle'))
                continue
            for key in allowed:
                a=self.menu[key]
                if r['kind']!=a['kind']:continue
                if a['kind']=='move':
                    if a['index']!=r['place']:continue
                elif r['action']!=-1 and self.ids[a['index']]!=r['action']:continue
                if r['peer']!=-1 and a['peer']!='r'+str(r['peer']):continue
                matches.append((j,r,key))
                break
        if not matches:return None
        best=max(r['priority'] for _,r,_ in matches)
        options=[row for row in matches if row[1]['priority']==best]
        total=sum(r['weight'] for _,r,_ in options)
        point=draw*total
        for j,r,key in options:
            point-=r['weight']
            if point<0:break
        self.trace[info['turn']]=dict(rule=j,weight=r['weight'],total=total,id=key)
        return key

    async def decide(self,info,legal,**kwargs):
        n=self.name
        v=info['visible']
        allowed=[k for k in self.menu if (k,) in legal]
        if self.rules and isinstance(legal,PlanSpace) and self.combo:
            picks=[]
            reasons=[]
            while True:
                more=set(legal.extend(picks))
                if not more:break
                options=[key for key in self.menu if key in more]
                chosen=self.custom(info,options,kwargs['draw'])
                if not chosen or chosen=='idle' and picks:break
                if chosen not in more:raise ValueError('非法组合')
                picks.append(chosen)
                reasons.append(self.trace[info['turn']])
            if picks:
                self.trace[info['turn']]=dict(reasons[0],parts=reasons)
                return legal.canonical(picks),{}
        if self.rules:
            chosen=self.custom(info,allowed,kwargs['draw'])
            if chosen:
                if (chosen,) not in legal:raise ValueError('规则选择不合法')
                return (chosen,),{}
        if self.strict:return ('idle',),{}
        def first(kind):
            return next((k for k in allowed if self.menu[k]['kind']==kind),None)
        action=first('finish')
        if not action and first('pass'):
            action=first('pass')
            self.trace[info['turn']]=dict(fallback=True,id=action,canTake=bool(first('take')))
        if not action and first('no'):
            # Each seat can answer at most one request. Do not infer an unseen reply.
            action=(first('yes') if v['ready'+n] else None) or first('no')
        goal=mission_id(v,n)
        need=goal!=-1 and not v[f'done{n}_{goal}']
        if not action and self.mode!='wait' and objectives(v,n) is not True:
            if need:
                action=next((k for k in allowed if self.menu[k]['kind'] in ('ask','task')
                             and self.ids[self.menu[k]['index']]==goal),None)
                if action:return (action,),{}
            for kind in [self.mode,'ask' if self.mode=='task' else 'task']:
                opts=[k for k in allowed if self.menu[k]['kind']==kind]
                if opts:
                    action=opts[(opts.index(self.last)+1)%len(opts)] if self.last in opts else opts[0]
                    self.last=action
                    break
            if not action:action=first('offer')
            if not action:
                wanted=[self.places[x['index']] for x in self.menu.values() if x['kind'] in ('task','ask','offer')]
                action=next((k for k in allowed if self.menu[k]['kind']=='move' and self.menu[k]['index'] in wanted),None)
        return (action or 'idle',),{}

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
    policies={n:Local(n,r['mode'],menu[n],[a['place'] for a in d['actions']],[a.get('id',i) for i,a in enumerate(d['actions'])],r.get('rules',[]),names,signals) for n,r in zip(names,d['people'])}
    for policy,person in zip(policies.values(),d['people']):
        policy.width=len(d.get('cycle',{}).get('phases',[])) or 1
        policy.combo=d.get('slots',1)>1
        policy.strict=person.get('strict',False)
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
        s=w.session(17,seats=policies,streams={'initial':seed,'policy':seed if any(p.get('rules') for p in d['people']) else 17,'channel':seed if d.get('detection',100)!=100 else 17})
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
