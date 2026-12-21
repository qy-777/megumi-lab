import {artEditor} from './stage.js'
import {describeChecks,describeCondition} from './checks.js'
import {supplies,goods,terms} from './stocks.js'
import {describe} from './behavior.js'
import {social,nativeConditions,esc as e,get,photo} from './model.js'
export const tabs={world:'世界',places:'地点',people:'角色',actions:'行动',send:'导出'}
const copy={places:'移动消耗时间和资源。已有单向路网时，展开「模块工程 · 世界调试器」调整出发时段和通行者。',people:'角色也可以是设备、组织或 Agent。切换主角即可换位试玩。其他人只按自己知道的情况行动。',actions:'在世界页设置每步行动数。可让多人复用同一项行动，或只让指定角色使用。'}
export function editor(d,tab,open,playing,trade,pacts){
 const input=(path,label,opts={})=>{
   const x=get(d,path),a='data-field="'+path+'"'
   return '<label>'+label+(opts.list?'<select '+a+'>'+opts.list.map(([k,v])=>'<option value="'+e(k)+'" '+(k===x?'selected':'')+'>'+e(v)+'</option>').join('')+'</select>':
    opts.area?'<textarea '+a+' maxlength="1200" rows="3">'+e(x)+'</textarea>':
    '<input '+a+' '+(opts.num?'type="number" min="0" max="'+(opts.max||99)+'"':'maxlength="120"')+' value="'+e(x)+'" placeholder="'+e(opts.placeholder)+'">')+'</label>'
 }
 const sel=(k,label,list)=>input(k,label,{list})
 const num=(k,label,max)=>input(k,label,{num:true,max})
 const check=(k,label)=>'<label class="inline"><input type="checkbox" data-field="'+k+'" '+(get(d,k)?'checked':'')+'>'+label+'</label>'
 const teams=[...new Set(d.people.map(p=>p.team.trim()).filter(Boolean))]
 const ranges=(k,label)=>(teams.length||get(d,k+'Team')?sel(k+'Team',label+' · 整组加入',[['','按下方勾选'],...[...new Set([...teams,get(d,k+'Team')])].filter(Boolean).map(t=>[t,teams.includes(t)?t:t+'（组内无人）'])]):'')+'<div class="label">'+(get(d,k+'Team')?'还可以加选其他人':label+' · 不勾选时包括所有人')+'</div><div class="row">'+d.people.map(p=>'<label class="inline"><input type="checkbox" data-list="'+k+'" value="'+p.id+'" '+(get(d,k).includes(p.id)?'checked':'')+'>'+e(p.name)+'</label>').join('')+'</div>'
 const multi=(k,label)=>{
   const fields=ranges(k,label)
   if(d.people.length<=4)return fields
   const team=get(d,k+'Team')
   const list=get(d,k)
   const scope=[team,...d.people.filter(p=>list.includes(p.id)).map(p=>p.name)].filter(Boolean)
   return '<details class="scope" data-sheet="'+k+'" '+(open.has(k)?'open':'')+'><summary>'+label+' · '+e(scope.join('、')||'所有人')+'</summary>'+fields+'</details>'
 }
 function joint(x,k,key='needs',title='等其他人完成'){
   const deps=x[key]||[]
   const rows=[]
   for(const a of d.actions){
     if(a.id===x.id||!a.public)continue
     for(const p of d.people){
       if((a.owners.length||a.ownersTeam)&&!a.owners.includes(p.id)&&(!a.ownersTeam||a.ownersTeam!==p.team.trim()))continue
       rows.push({person:p.id,action:a.id,label:p.name+' · '+a.name})
     }
   }
   for(const dep of deps)if(!rows.some(r=>r.person===dep.person&&r.action===dep.action))
     rows.push({...dep,label:'已失效，请取消 · '+(d.actions.find(a=>a.id===dep.action)?.name||'已删除行动')})
   return '<details class="scope" data-sheet="'+k+key+'" '+(open.has(k+key)||deps.length?'open':'')+'><summary>'+title+' · 公开协作 '+(deps.length||'')+'</summary><p>勾选的事项都办成，下一步才可发起。只列公开行动，可叠加本人的前置。</p>'+
   (rows.map(r=>'<label class="inline"><input type="checkbox" data-need="'+k+key+'" value="'+r.person+','+r.action+'" '+(deps.some(t=>t.person===r.person&&t.action===r.action)?'checked':'')+'>'+e(r.label)+'</label>').join('')||'<small>先把其他行动设为所有人可见。</small>')+'</details>'
 }
 const where=d.places.map(p=>[p.id,p.name])
 const who=d.people.map(p=>[p.id,p.name])
 const seat=sel('seat','我扮演谁',who)
 const resource=e(d.resource),unit=e(d.unit)
 function brief(p,i){
   const id='r'+p.id,k='people.'+i+'.',key='brief.'+i
   const goals=[p.goal?d.unit+' '+p.goal:'',d.actions.find(a=>a.id===p.mission)?.name,
     ...(d.stock||[]).map(x=>x.target[id]?x.name+' '+x.target[id]:'')].filter(Boolean)
   const assets=(d.stock||[]).map((x,j)=>'<div class="stockLine"><span>'+e(x.name)+'</span>'+
     ['start',...(x.type==='goods'?['target']:[])].map(t=>'<label>'+(t==='start'?'初始':'目标')+'<input type="number" min="0" max="9999" data-field="stock.'+j+'.'+t+'.'+id+'" value="'+(x[t][id]??0)+'"></label>').join('')+'</div>').join('')
   return '<details data-sheet="'+key+'" class="brief" '+(open.has(key)?'open':'')+'><summary>'+e(p.name)+(p.id===d.seat?' · 我':'')+'　<span>'+e(goals.join('、')||'无考核')+'</span><small>行为 '+(p.rules?.length||0)+'</small></summary>'+
     '<button class="soft" data-behavior="'+i+'">设置行为 / 从他人复制</button>'+
     (p.rules||[]).map((r,j)=>'<button class="tune" data-behavior="'+i+'" data-tune="'+j+'">'+(j+1)+' · '+e(describe(d,r))+'　›</button>').join('')+
     assets+num(k+'goal',unit+'目标 · 0 不考核')+sel(k+'mission','另外还须办成',[[-1,'不指定'],...d.actions.filter(a=>!a.pledge).map(a=>[a.id,a.name])])+
     input(k+'opening','本人的开场提示 · 文字不会改变规则',{area:true})+'</details>'
 }
 const overview=tab==='world'&&(d.stock?.length||d.people.some(p=>p.rules?.length))?
   '<section class="panel overview"><h2>谁想要什么？</h2><small>点名字改目标和存量，点行为改条件。只有本人看见自己的目标和余额。收到请求后，下一步才能答复。</small>'+
   d.people.map(brief).join('')+'</section>':''
 const charges=(i,stages)=>supplies(d).length?'<details data-sheet="fees.'+i+'" '+(open.has('fees.'+i)?'open':'')+'><summary>分阶段消耗 · 每次实际执行扣除</summary>'+stages.map(([tag,title])=>'<div class="stockLine"><span>'+title+'</span>'+supplies(d).map(x=>{
   const key='s'+x.id,amount=tag==='move'?d.moveSpend?.[key]:tag==='offer'?d.actions[i].spend?.[key]:d.actions[i].fees?.[tag]?.[key]
   return '<label>'+e(x.name)+'<input type="number" min="0" max="9999" data-fee="'+tag+'" data-row="'+i+'" data-item="'+key+'" value="'+(amount??0)+'"></label>'
 }).join('')+'</div>').join('')+'</details>':''
 const world=overview+`<div class="panel"><h2>想让人体验什么？</h2>
 ${input('title','世界名称')}${input('intro','共用开场 · 所有人可见，建议第三人称',{area:true,placeholder:'例如，开演只剩十分钟，灯却灭了。'})}
 <div class="grid compact">${input('resource','消耗的资源叫什么')}${input('unit','目标用什么计量')}
 ${d.cycle?'<p>'+d.rounds+' 步 · '+(d.rounds/d.cycle.phases.length)+' '+e(d.cycle.name)+'</p>':num('rounds','总步数 · 按世界工作量检查',2147483647)}${num('travel','每次移动消耗多少资源')}</div>
 ${social?'<button class="soft" data-dynamics="relations">关系与记忆 · '+(d.relations?.length||'添加')+'</button>':''}
 <button class="soft" data-dynamics="meters">个人数值 · ${d.meters?.length||'添加'}</button>
 <button class="soft" data-schedule>安排周期与阶段</button>${d.cycle?'<p>'+(d.rounds/d.cycle.phases.length)+' 轮 × '+d.cycle.phases.map(p=>e(p.name)+' · '+(p.active.map(id=>e(d.people.find(x=>x.id===id)?.name)).join('、')||'仅结算')).join(' → ')+'</p><small>'+(d.cycle.refill?'每轮补满'+resource+'。':'')+'新增角色或设备后请在排期里勾选其行动阶段。</small>':'<small>　默认每步全员行动，步末同时结算。</small>'}
 ${seat}
 <details class="scope" data-sheet="flow" ${open.has('flow')?'open':''}><summary>同时办几件事 · 消息送达 · 移动消耗</summary>
 <label>每人或每台设备每步最多办几件事<select data-field="slots">${Array.from({length:8},(_,i)=>'<option value="'+(i+1)+'" '+(i+1===(d.slots??1)?'selected':'')+'>'+(i+1)+' 项</option>').join('')}</select></label>
 <small>先一起决定，再同时结算。位置、资源按步初计算。多项时规则按优先级依次选可用对象，同一规则可以匹配多人。默认偏好仍只做一项。</small>
 <label>消息被察觉的概率（0–100%）<input type="number" data-field="detection" min="0" max="100" value="${d.detection??100}"></label>
 <small>只影响信息传递。没人回答也可能是没有收到。收据和真实结算独立。</small>
 ${charges('travel',[['move','每次移动']])}</details>
 <div class="hint">多人协作可以先批量添加角色和职责，再建公开行动，最后勾选需要等谁完成。最小的世界只需要两个角色、一个地点和一种请求。</div><button data-tab="places">下一步 · 布置地点 →</button></div>`
 function sheet(x,i){
   const id=tab+'.'+i,k=id+'.'
   const asset='<div class="row"><button data-image="'+id+'">'+(tab==='places'?'选场景背景':'选头像')+'</button>'+(x.image?'<button data-clear="'+id+'">移除图片</button>':'')+(tab==='people'?'<button data-card="'+id+'">读取角色卡姓名与头像</button>':'')+'</div>'
   let fields='',hint=''
   if(tab==='places'){
     fields='<div class="pair">'+photo(x)+'<div>'+input(k+'name','地点名称')+'</div></div>'+asset
     hint=d.people.filter(p=>p.start===x.id).map(p=>p.name).join('、')||'无人从这里出发'
   }else if(tab==='people'){
     hint=(x.team?x.team+' · ':'')+d.places.find(p=>p.id===x.start)?.name+' · '+x.energy+' '+d.resource
     fields=`<div class="pair">${photo(x)}<div>${input(k+'name','角色名称')}${input(k+'key','稳定身份 · 改编号时保留',{placeholder:'可自动生成'})}<button data-identities>补齐所有空白身份</button></div></div>${asset}${artEditor(x,id,open)}
       <div class="row"><button data-care="${i}">${x.strategy==='plan'?'多步规划':'在乎什么'} · ${x.utility?.length||'未设'}</button><button data-behavior="${i}">怎么行动</button><button data-control="${i}">${d.seat===x.id?'由我操作':'由策略操作 · 换我接管'}</button></div>
       <button data-curtain="${x.id}" aria-pressed="${!!d.curtain?.includes(x.id)}">${d.curtain?.includes(x.id)?'✓ 已授权 · 点击取消':'未授权 · 点击允许'}终局公开本人路线</button><small>只在重放校验后显示经过的地点，不含私信。</small>
       ${social?'<button data-dynamics="cues" data-index="'+i+'">按关系换立绘与短句 · '+(x.cues?.length||'设置')+'</button>':''}
       ${input(k+'team','职责分组 · 同名自动成组',{placeholder:'例如，后勤。留空则不分组'})}
       <div class="grid compact">${sel(k+'start','从哪里出发',where)}${num(k+'energy','起始'+resource)}
       ${num(k+'goal',unit+'目标 · 0 不考核')}
       ${sel(k+'mode','无人接管时优先做什么',[['ask','先找人合作'],['task','先独自行动'],['wait','只回应别人']])}</div>
       <small>可以只设持有量或指定行动。都不设时，不判输赢，角色仍会按策略行动。</small>
       <div class="policy"><button class="soft" data-behavior="${i}">条件行为 · ${x.rules?.length||0} 条</button>
       ${x.rules?.length?x.rules.map(r=>'<div><small>'+e(describe(d,r))+' · 优先 '+r.priority+' / 权重 '+r.weight+'</small></div>').join(''):'<small> 可选 · 让角色按已知情况改变做法</small>'}</div>
       ${d.actions.length?sel(k+'mission','个人目标还须完成 · 仅本人知道',[[-1,'只看累计'+d.unit],...d.actions.filter(a=>!a.pledge).map(a=>[a.id,a.name])]):''}
       ${trade?'<button data-estimates="'+i+'">本人估值 · '+(x.estimates?.length||'可选')+'</button>':''}
       ${trade?sel(k+'reception','收信方式',[['standard','按世界规则'],['identity','跳过本人二次解码'],['faithful','收到原始符号']])+'<small>均遵守收件权限。收信处理无法找回未被察觉的消息。</small>':''}
       ${input(k+'opening','自己的开场 / 目标说明 · 可选，仅本人开场显示',{area:true,placeholder:'我负责检票。想办法在发车前核实两张票。'})}
       <button data-endings="${i}">本人结局 · ${x.endings?.length||'添加短句'}</button>
       <button class="soft" data-dynamics="motives" data-index="${i}">随机私人动机 · ${x.motives?.length||'设置'}</button>
       ${x.motives?.length?'<p>'+x.motives.map(m=>e(m.name)+' × '+m.weight).join('　')+'<br>打开条件行为，设置不同动机下的选择。</p>':''}
       <h3 style="margin-top:20px">私下抽取的处境 · 以下两种说法都能改</h3>
       <p>可以把「愿意帮忙」改成符合题材的描述。每局抽取一次。默认策略下，自动角色有余力时会同意，没有余力或不够支付时会拒绝。真人可以自己决定。</p>
       <div class="grid">${input(k+'normal','有余力时的说明')}${input(k+'other','没余力时的说明')}</div>
       ${num(k+'chance','有余力的概率 · 0 至 100%',100)}
       ${check(k+'strict','只按规则行动，未命中就等待（无需猜测）')}
       <small>未勾选时，没有可用的条件行为时，完成已接下的事优先，其次回应一人，再按偏好行动。达到个人目标后只回应或收尾。</small>`
   }else if(x.kind==='pledge'){
     const q=k+'pledge.',p=x.pledge
     hint=(d.people.find(a=>a.id===p.from)?.name||'?')+' → '+(d.people.find(a=>a.id===p.to)?.name||'?')+' · '+p.amount+' 份'
     fields=`${input(k+'name','授权名称')}${input(k+'say','申请时说什么')}
      <div class="hint">先申请，再决定是否授权。授权不会冻结或转移存量。双方按实付记账，已付部分无法撤销。此单只办一次，复制可另开一笔。</div>
      <div class="grid">${sel(q+'to','申请方 · 收取',who)}${sel(q+'from','提供方 · 付出',who)}
      ${sel(q+'asset','交付什么',goods(d).map(x=>[x.id,x.name]))}${num(q+'amount','最多交付几份 · 每次 1',9999)}
      ${num(q+'wait','等几步后提醒',9999)}${num(q+'reply','可答复几步',9999)}${num(q+'term','同意后有效几步',9999)}
      ${num(k+'cost','每项操作消耗的'+resource)}${num(q+'priority','争抢同一库存 · 大的优先')}</div>
      ${check(q+'claim','允许申请方获授权后主动支取')}
      <p>撤回优先于同轮同意，撤销优先于同轮支取。双方同时收付只算提供方的交付。普通交易先结算。成本不退。</p>
      <button class="soft" data-pact="${i}">给提供方添加「有余力时同意，逐步交付」</button>
      <small>默认不自动授权。添加后可在角色行为中调整或删除。</small>`
   }else if(x.kind==='deal'){
     const q=goods(d).map(t=>[t.id,t.name]),o=k+'offer.'
     hint=terms(d,x)
     const invited=d.people.filter(p=>p.id!==x.offer.seller&&((!x.owners.length&&!x.ownersTeam)||x.owners.includes(p.id)||x.ownersTeam&&x.ownersTeam===p.team.trim()))
     fields=`${input(k+'name','协议名称')}
      <div class="hint">持有人先承诺。受邀者在下一步同时决定是否接受。自动角色必须命中「接受交易」规则才会接受，默认谢绝。每轮报价最多成交一份，即使库存还有余量。每人最多成交一次。库存有限时可能落空，只有结算成功才算办成。响应与收据仅双方可见。</div>
      ${sel(o+'seller','谁保管并发出承诺',who)}
      <div class="grid compact">${sel(o+'give','持有人给出',q)}${num(o+'amount','每份数量',9999)}
      ${sel(o+'get','持有人收取',[[-1,'无偿赠与'],...q])}${x.offer.get===-1?'':num(o+'price','每份收取',9999)}</div>
      ${multi(k+'owners','哪些人能接受（自动排除持有人）')}
      <label>同时接受时<select data-draw="${i}"><option value="auto">默认 · 同级抽签</option><option value="lottery" ${x.offer.arbitration?'selected':''}>同级抽签 · 可分优先级</option><option value="prefer" ${x.offer.preferred>=0?'selected':''}>明确优先给一人</option></select></label>
      ${x.offer.arbitration?invited.map(p=>'<label>'+e(p.name)+' 的优先级（高者先）<input type="number" min="0" max="9999" data-priority="'+i+'" data-buyer="'+p.id+'" value="'+e(x.offer.priorities?.['r'+p.id]??0)+'"></label>').join(''):x.offer.preferred>=0?sel(o+'preferred','优先给谁',invited.map(p=>[p.id,p.name])):''}
      <button data-identities>补齐所有空白身份</button><small>多人同级需各自稳定身份。抽签次序不保证实际成交。</small>
      <small>优先者不能支付时，其他有效申请仍有机会。每次报价机会独立。</small>
      ${invited.length?'<div class="policy"><label>给谁建议一条接受规则<select data-candidate="'+i+'">'+invited.map(p=>'<option value="'+p.id+'">'+e(p.name)+'</option>').join('')+'</select></label><button data-suggest="'+i+'">缺货才接受这份报价 →</button><br><small>打开条件行为，可改成「我已完成」等条件。点击应用才加入，已有规则保留。</small></div>':''}
      <div class="grid compact">${sel(k+'place','持有人发出地点',[[-1,'不限地点'],...where])}${sel(o+'acceptPlace','接收者接受地点',[[-1,'不限地点'],...where])}</div>
      ${check(k+'near','当面交割 · 接受这一步开始时，双方必须同地')}
      <small>只限制发出地点时，允许远程接受。接收人须在收到承诺的下一步决定，临时移动会错过。持有人要等这一步结算完才能重发同一报价。</small>
      ${input(k+'say','承诺时说什么')}
      <details class="scope" data-sheet="${id}.costs" ${open.has(id+'.costs')?'open':''}><summary>截止、条件和不可退回的成本</summary>
      ${d.rounds>60?num(k+'deadline','完成截止步 · 0 到世界结束',d.rounds):sel(k+'deadline','交割截止',[[0,'到世界结束'],...Array.from({length:Math.min(60,Math.max(0,d.rounds||0))},(_,i)=>[i+1,'第 '+(i+1)+' 步'])])}
      ${sel(k+'requires','接收者本人先完成',[[-1,'无需前置'],...d.actions.filter(a=>a!==x&&!a.pledge).map(a=>[a.id,a.name])])}
      ${joint(x,k,'sellerNeeds','报价人发出前必须等')}${joint(x,k,'needs','接收人接受前必须等')}
      <div class="grid compact">${num(k+'cost','承诺消耗 · '+resource)}${num(k+'price','尝试接受消耗 · '+resource)}</div>
      ${charges(i,[['offer','发出承诺'],['take','接受交易'],['pass','谢绝交易']])}
      <small>行动成本即使落空也会扣除。协议中的物品仅在整笔成交时转移。</small></details>`
   }else{
     const ask=x.kind==='ask'
     hint=(x.ownersTeam?x.ownersTeam+' · ':'')+(x.once?'仅一次 · ':'')+(ask?'请求别人':x.directed?'定向发送':'独自行动')+' · '+(x.public?'所有人可见':ask||x.directed?'双方可见':'仅自己可见')
     fields=`${input(k+'name','行动名称')}${sel(k+'kind','行动方式',[['ask','请求他人回应'],['task','直接行动 / 发消息']])}
       <div class="row"><button data-checks="${i}" class="soft">条件 · ${x.condition?'编辑分组':x.checks?.length?(x.anyCheck?'任选一项':'全部满足')+' ('+x.checks.length+')':'添加限制'}</button>
       ${!ask?'<button class="soft" data-sizes="'+i+'">每次办几份 · '+(x.sizes?.join(' / ')||'单份')+'</button>':''}</div>
       <small>${e(x.condition?describeCondition(d,x.condition):describeChecks(d,x.checks,x.anyCheck))}</small>
       <button data-dynamics="changes" data-index="${i}">之后怎样 · 个人数值变化 ${x.changes?.length||''}</button>
       ${check(k+'public',ask?'全员可见请求、回复与收尾':'所有人可以看见这次行动')}
       ${multi(k+'owners','谁能发起')}${!ask?check(k+'directed','向指定对象发送（无需回复）'):''}
       ${ask||x.directed?multi(k+'targets','可以找谁（自动排除自己）'):''}
       ${sel(k+'place','发起地点',[[-1,'任何地点'],...where])}
       ${ask||x.directed?check(k+'near',ask?'发起时必须在同一地点，之后可远程回复':'只能发送给同一地点的对象'):''}
       ${check(k+'once','本人只可完成一次（换对象也算同一件事）')}
       ${sel(k+'requires','需要本人已完成某行动',[[-1,'无需前置行动'],...d.actions.filter(y=>y.id!==x.id&&!y.pledge).map(y=>[y.id,y.name])])}
       ${joint(x,k)}
       ${!ask&&nativeConditions?'<button class="soft" data-delay="'+i+'">'+(x.process?'发起后 '+x.process.duration+' 步复查':'立即结算 · 改为到期复查')+'</button>':''}
       ${!ask?sel(k+'hiddenBy','结算时才检查 · 指定角色或设备处于第一种私下状态才成功',[[-1,'正常结算'],...who])+'<small>执行者在结果结算后得知成败，尝试仍消耗资源。公开消息只描述尝试。需等回执才知结果的规则仅限专业验真。</small>':''}
       <details data-sheet="${k}timing" ${open.has(k+'timing')||x.every>1?'open':''}><summary>发起周期 · ${x.every>1?'每 '+x.every+' 步':'每步'}</summary><label>每隔多少个同步决策步开放一次<input type="number" min="1" max="9999" data-field="${k}every" value="${x.every??1}"></label><small>从第 1 步起。填 2 则只在第 1、3、5…步可发起。回应和收尾按各自窗口。每步只结算一次。</small></details>
       ${d.rounds>60?num(k+'deadline','完成截止步 · 0 到世界结束',d.rounds):sel(k+'deadline','最晚第几步完成',[ [0,'到世界结束'],...Array.from({length:Math.min(60,Math.max(0,d.rounds||0))},(_,i)=>[i+1,'第 '+(i+1)+' 步'])])}
       <small>独自行动完成、请求获同意或按要求收尾后才算办成。拒绝与过期不算。</small>
       ${input(k+'say',ask?'发起时说什么':x.hiddenBy>=0?'尝试时发出的消息':'完成时留下的消息')}
       <div class="grid compact">${num(k+'cost',(x.sizes?'每份消耗 · ':'发起消耗 · ')+resource)}${num(k+'gain',(x.sizes?'每份成功获得 · ':'完成获得 · ')+unit)}</div>
       ${supplies(d).map(q=>'<label>发起额外消耗 · '+e(q.name)+'<input type="number" min="0" max="9999" data-spend="'+i+'" data-item="s'+q.id+'" value="'+(x.spend?.['s'+q.id]||0)+'"></label>').join('')}
       ${ask?`<div class="hint">发起后，对方下一步才可答复。未及时回应则过期。发起成本不退。回复可另设消耗。</div>
         <div class="grid">${input(k+'yes','同意时说什么')}${input(k+'no','拒绝时说什么')}</div>
         <div class="grid compact">${num(k+'price','同意方消耗 · '+resource)}${num(k+'reward','同意方获得 · '+unit)}</div>
         ${!x.public?check(k+'trace','第三人只看见发送者有往来，听不到内容'):''}
         ${input(k+'hold','待确认时怎么说 · 可选，留空关闭',{placeholder:'先问问，下一步再答复'})}
         ${x.hold?'<label>待确认后最多再等几步（1–6）<input type="number" min="1" max="6" data-field="'+k+'holdSteps" value="'+(x.holdSteps??1)+'"></label><small>每笔只答一次，截止仍有效。同步转询至少留两步，收到回信的下一步才能转告。</small>':''}
         ${charges(i,[['yes','答应'],['no','拒绝'],...(x.hold?[['hold','待确认']]:[]),...(x.follow?[['finish','收尾']]:[])])}
         <label class="inline"><input type="checkbox" data-agreement="${i}" ${x.agreement?'checked':''}>答应后双方都能查看和取消约定</label>
         ${x.agreement?num(k+'agreement.cancelCost','取消约定消耗',9999):''}
         ${check(k+'follow','同意后，发起人必须再做一步才有成果')}
         ${x.follow?input(k+'finish','这一步叫作什么')+'<small>收到同意后仅下一步可收尾。放弃则发起人没有成果。</small>':'<small>对方同意时，发起人直接获得成果。</small>'}` :''}`
   }
   return `<details class="sheet" data-sheet="${id}" ${open.has(id)?'open':''}><summary>${e(x.name)||'尚未命名'}<span>${e(hint)}</span></summary>${fields}
    <hr><div class="spread"><button data-remove="${id}" class="remove">删除${tabs[tab]}</button>
    ${tab!=='places'?'<button data-copy="'+id+'">复制'+tabs[tab]+'</button>':''}<button data-close="${id}">收起 ✓</button></div></details>`
 }
 const guide=tab==='actions'&&d.actions.length?'<details class="scope" data-sheet="links" '+(open.has('links')?'open':'')+'><summary>看行动如何衔接 · 谁能看见、谁来回应</summary><div id="links"></div></details>':''
 const send=`<div class="panel"><h2>把世界交给下一位玩家</h2>
 <p>工程和试玩包都包含完整规则、人物处境、概率与图片。任何拿到文件的人都可以查看或修改这些内容。不会带上试玩记录、抽样结果或角色卡原文件。</p>
 <div class="hint">仅导出你有权分享的资料。文件保存在本机，不会自动发送。</div>
 <div class="row"><button data-do="export">下载完整工程 · 含舞台与台词</button><button class="primary" data-do="package">下载试玩包</button></div>
 <p id="fileSize" role="status"></p>
 <hr><b>收到文件的人如何玩？</b><p>打开 MEGUMI Lab 的公开世界工坊，选择「打开文件」，从本机选取收到的 JSON 文件。同版本试玩包直接开玩，工程进入编辑器。旧版作品需先重新检查。</p></div>`
 const add=tab==='actions'?'<div class="row"><button class="soft" data-add="ask">＋ 新增请求</button><button data-add="task">＋ 直接行动 / 发消息</button>'+(trade?'<button data-add="deal">＋ 交易或赠与</button>':'')+(pacts?'<button data-add="pledge">＋ 分次授权</button>':'')+'</div>':'<button class="soft" data-add="'+tab+'">＋ 新增'+tabs[tab]+'</button>'
 return `<div class="bar"><b>${e(d.title)}</b><div class="row"><button data-do="home">作品库</button><button data-do="save">保存</button><button data-do="check">检查</button><button class="primary" data-do="test">${playing?'继续试玩':'试玩 →'}</button></div></div>
 <div class="row levels"><button data-do="guide">引导搭建 · 谁想做什么</button><button data-do="rehearse">导演试演 · 对比参数与行为</button><button data-do="source">专业声明</button></div>
 <div class="pills">${Object.entries(tabs).map(([k,v])=>'<button data-tab="'+k+'" class="'+(tab===k?'selected':'')+'">'+v+(Array.isArray(d[k])?' '+d[k].length:'')+'</button>').join('')}</div><div id="scale" class="muted"></div><div id="issues"></div>
 ${['world','people','actions'].includes(tab)?'<div class="row"><button data-do="stocks">资源与目标 · '+(d.stock?.length||0)+'</button><small>'+e((d.stock||[]).map(s=>s.name).join(' · ')||'可选 · 设置个人存量和消耗')+'</small></div>':''}
 ${tab==='world'?world:tab==='send'?send:`<div class="spread" style="margin-top:20px"><h2>${tabs[tab]}</h2>${add}</div>
 <p>${copy[tab]}</p>${tab==='people'?seat:''}
 ${tab==='actions'?'<button class="soft" data-do="assign">批量安排分工 →</button> <small>粘贴任务，一次安排多人协作</small>':'<details><summary>一次添加多个'+tabs[tab]+'</summary><label>用逗号或换行分开'+(tab==='people'?'，可写成 姓名/职责':'')+'<textarea id="batch" rows="3" placeholder="'+(tab==='people'?'小田/后勤，小文/后勤，安安/调度':'仓库，站台')+'"></textarea></label><button data-do="batch">全部添加</button></details>'}
 ${guide}${d[tab].map(sheet).join('')||'<div class="panel">先添加一个请求，例如「借设备」。填写发起与回复，就能试玩。</div>'}
 <div class="row">${d[tab].length>2?add:''}${tab!=='actions'?'<button data-tab="'+(tab==='places'?'people':'actions')+'">下一步 →</button>':''}</div>`}
 <div class="muted" style="margin:22px 0"><small>修改自动保留在当前页面。点「保存」可在本机作品库重新打开。编辑规则后从头试玩。</small></div>`
}
