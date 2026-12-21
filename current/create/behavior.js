import {readChecks,editChecks,describeChecks} from './checks.js'
import {esc as e} from './model.js'
const conditions={sentYes:'我上一步答应了',above:'本人存量高于',below:'本人存量低于',stock:'本人存量不超过',always:'只要能做',ready:'我有余力',busy:'我另有安排',low:'剩余精力不超过',received:'上一步收到求助',accepted:'上一步收到同意',rejected:'上一步收到拒绝',seen:'上一步看见行动消息',here:'有人与我同地',done:'我已完成'}
const pact={loan:'申请授权',agree:'同意授权',deny:'拒绝授权',withdraw:'撤回申请',revoke:'撤销余额',pay:'主动交付一份',claim:'支取一份'}
const actions={...pact,dissolve:'取消双方约定',cancel:'取消办理',offer:'发出交易承诺',take:'接受交易',pass:'谢绝交易',hold:'答复待确认',yes:'接受请求',no:'拒绝请求',finish:'兑现或收尾',ask:'发起请求',task:'直接行动 / 发消息',move:'前往地点',idle:'等一步'}
const base=()=>({when:'always',kind:'yes',action:-1,event:-1,source:-1,peer:-1,value:1,priority:5,weight:1,place:-1})
const asset=r=>['stock','above','below'].includes(r.when)
const event=r=>['sentYes','received','accepted','rejected','seen'].includes(r.when)
const interpersonal=r=>Object.hasOwn(pact,r.kind)||['dissolve','yes','no','hold','finish','ask','take','pass'].includes(r.kind)
export function cleanRule(r){
 if(!r||!Object.hasOwn(conditions,r.when)||!Object.hasOwn(actions,r.kind))throw Error('无法读取条件行为。')
 if(asset(r)&&!Number.isSafeInteger(r.stock))throw Error('请选择资源。')
 const out=Object.fromEntries(Object.entries(asset(r)?{...base(),stock:-1}:base()).map(([k,v])=>{
   if(typeof v==='number'&&!Number.isSafeInteger(r[k]))throw Error('行为规则需要整数参数。')
   return [k,r[k]]
 }))
 if(Object.hasOwn(r,'anyCheck')){
   if(typeof r.anyCheck!=='boolean')throw Error('请检查条件组合方式')
   out.anyCheck=r.anyCheck
 }
 for(const k of ['phase','motive'])if(Object.hasOwn(r,k)){
   if(!Number.isInteger(r[k]))throw Error('请检查动机与阶段。')
   out[k]=r[k]
 }
 if(Object.hasOwn(r,'rank')){
   if(r.peer!==-1||!Number.isSafeInteger(r.rank?.relation)||!['min','max'].includes(r.rank.order))throw Error('按关系选人需要可变对象和有效排序。')
   out.rank={relation:r.rank.relation,order:r.rank.order}
   for(const k of ['at_least','below'])if(Object.hasOwn(r.rank,k)){
     if(!Number.isSafeInteger(r.rank[k]))throw Error('关系范围需要整数')
     out.rank[k]=r.rank[k]
   }
 }
 if(r.checks)out.checks=readChecks(r.checks)
 if(r.history)out.history=structuredClone(r.history)
 return out
}
export function describe(d,r){
 const name=(list,id)=>list.find(x=>x.id===id)?.name||'已失效'
 const who=id=>id===-1?'任何人':name(d.people,id)
 const what=id=>id===-1?'':('「'+name(d.actions,id)+'」')
 let condition=conditions[r.when]
 if(event(r)||r.when==='here')condition+='（'+who(r.source)+'）'
 if(event(r)||r.when==='done')condition+=what(r.event)
 if(asset(r))condition='我的'+name(d.stock||[],r.stock)+conditions[r.when].slice(4)+' '+r.value
 if(r.when==='low')condition='剩余'+d.resource+'不超过 '+r.value
 const target=r.rank?'（优先选「'+name(d.relations||[],r.rank.relation)+'」'+(r.rank.order==='max'?'最高':'最低')+'的人）':interpersonal(r)||r.kind==='task'&&r.peer!==-1?'（'+who(r.peer)+'）':''
 return (r.phase!=null?(d.cycle?.phases[r.phase]?.name||'已移除阶段')+' · ':'')+(r.motive!=null?'指定动机 · ':'')+condition+(r.checks?.length?'，且'+'（'+describeChecks(d,r.checks,r.anyCheck)+'）':'')+' → '+actions[r.kind]+target+(r.kind==='move'?name(d.places,r.place):what(r.action))
}
export function behavior(d,index,commit,suggested,focus){
 const p=d.people[index],others=d.people.filter(x=>x!==p)
 let rules=structuredClone(p.rules||[])
 const dialog=document.createElement('dialog')
 dialog.className='assign behavior'
 dialog.setAttribute('aria-label','条件行为')
 document.body.append(dialog)
 const opt=list=>list.map(x=>[x.id,x.name])
 const people=[[-1,'任何人'],...opt(others)]
 const any=[[-1,'任一可用行动']]
 function options(items,x){
   const list=items.slice()
   if(!list.some(([k])=>k===x))list.unshift([x,'请重新选择',true])
   return list.map(([k,v,invalid])=>'<option '+(invalid?'data-invalid ':'')+'value="'+e(k)+'" '+(k===x?'selected':'')+'>'+e(v)+'</option>').join('')
 }
 function card(r,i){
   const select=(k,label,items)=>'<label>'+label+'<select data-r="'+k+'">'+options(items,r[k]??-1)+'</select></label>'
   const number=(k,label)=>'<label>'+label+'<input type="number" data-r="'+k+'" min="'+(k==='value'?0:1)+'" max="'+(k==='value'?9999:99)+'" value="'+r[k]+'"></label>'
   let fields=select('when','如果',Object.entries({...conditions,low:'剩余'+d.resource+'不超过'}).filter(([k])=>!['stock','above','below'].includes(k)||d.stock?.length))
   if(p.motives?.length||r.motive!=null)fields+=select('motive','仅当本人的动机是',[[-1,'不限'],...opt(p.motives||[])])
   if(d.cycle||r.phase!=null)fields+=select('phase','在哪个阶段',[[-1,'任何阶段'],...(d.cycle?.phases||[]).map((x,i)=>[i,x.name])])
   if(asset(r))fields+=select('stock','本人持有的资源',opt(d.stock||[]))+number('value','数量')
   if(r.when==='low')fields+=number('value','数量')
   if(event(r)||r.when==='here')fields+=select('source','来自谁 / 谁在场',people)
   if(event(r)||r.when==='done')fields+=select('event','观察哪件事',[...(r.when==='done'?[]:[[-1,'任一消息']]),...opt(d.actions.filter(a=>['seen','done'].includes(r.when)||a.kind==='ask'))])
   fields+=select('kind','就尝试',Object.entries(actions).filter(([key])=>Object.hasOwn(pact,key)?d.actions.some(a=>a.pledge):key==='dissolve'?d.actions.some(a=>a.agreement):key==='cancel'?d.actions.some(a=>a.process?.cancel):key==='hold'?d.actions.some(a=>a.hold):!['take','offer','pass'].includes(key)||d.actions.some(a=>a.kind==='deal')))
   if(r.kind==='move')fields+=select('place','目的地',opt(d.places))
   else if(r.kind!=='idle')fields+=select('action','具体行动',any.concat(opt(d.actions.filter(a=>a.kind===(Object.hasOwn(pact,r.kind)?'pledge':['task','cancel'].includes(r.kind)?'task':['take','pass','offer'].includes(r.kind)?'deal':'ask')&&(r.kind!=='dissolve'||a.agreement)&&(r.kind!=='cancel'||a.process?.cancel)&&(r.kind!=='finish'||a.follow)&&(r.kind!=='hold'||a.hold)))))
   if(interpersonal(r)||r.kind==='task'&&d.actions.some(a=>a.directed))fields+=select('peer','对谁',people)
   if((d.relations?.length&&r.peer===-1&&(interpersonal(r)||r.kind==='task'&&d.actions.some(a=>a.directed&&[a.id,-1].includes(r.action))))||r.rank){
     const items=[['','按可选名单顺序'],...(d.relations||[]).flatMap(x=>[['max:'+x.id,x.name+'最高'],['min:'+x.id,x.name+'最低']])]
     fields+='<label>多人可选时，按我记得的事选<select data-r="rank">'+options(items,r.rank?r.rank.order+':'+r.rank.relation:'')+'</select></label>'
   }
   if(r.rank)for(const [key,label] of [['at_least','至少（可留空）'],['below','低于（可留空）']])fields+='<label>'+label+'<input type="number" data-limit="'+key+'" value="'+(r.rank[key]??'')+'"></label>'
   const hint=r.kind==='move'?'出发时仍在原地。下步起才在目的地，移动必须付得起费用；已到达就不重复走。':event(r)?'只看上一步收到的消息，再走一步即失效。想持续生效，请接一项能完成的任务，后续用「我已完成」。':r.when==='done'?'完成后每一步都能触发，直到本局结束。':r.when==='always'&&['yes','no'].includes(r.kind)?'一有可答复的请求就会竞争这一步，不等待其他消息。可改为「上一步收到求助」并指定来自谁，或调低优先级。':''
   return '<section class="policy" data-rule="'+i+'"><div class="spread"><b>规则 '+(i+1)+'</b><div><button data-op="clone">复制</button> <button data-op="delete">删除</button></div></div><div class="grid compact">'+fields+
    number('priority','优先级 · 大的先选')+number('weight','同级权重')+'</div><button data-op="checks">再加条件 · '+(r.checks?.length||0)+'</button><p class="hint">'+e(describe(d,r))+'</p><small>'+hint+'</small></section>'
 }
 function render(){
   dialog.innerHTML='<div class="spread"><h2>'+e(p.name)+' · 条件行为</h2><button data-op="cancel">取消</button></div>'+
    '<p>只用这个人看得到的消息。只选最高优先级的可用规则，同级按权重抽一条。对谁选「任何人」后可按关系排序，平手或未设时取首个合法对象。未命中时沿用角色设置。组合模式会在剩余合法动作中继续选择。交易默认谢绝，不会因有余力就付款。请明确添加接受交易规则。</p>'+
    '<div class="row">'+(d.cycle&&d.places.length>1?'<button data-op="travel">＋ 按阶段去不同地点</button>':'')+'<button data-op="guard">＋ 量力而行</button><button data-op="vary">＋ 犹豫回应</button><button data-op="keep">＋ 优先兑现</button>'+(d.actions.some(x=>x.kind==='deal')?'<button data-op="take">＋ 接受指定交易</button>':'')+'</div>'+
    '<label>追加已有角色的规则<select id="fromRules"><option value="">选择角色…</option>'+others.filter(x=>x.rules?.length).map(x=>'<option value="'+x.id+'">'+e(x.name)+'</option>').join('')+'</select></label>'+
    rules.map(card).join('')+'<div class="assignFoot"><div role="alert"></div><div class="row"><button data-op="add">＋ 自定规则</button><button class="primary" data-op="save">应用行为</button></div></div>'
 }
 const error=x=>dialog.querySelector('[role=alert]').textContent=x
 const append=list=>{

   rules.push(...list);render()
   dialog.querySelectorAll('.policy')[rules.length-list.length]?.scrollIntoView({block:'center'})
 }
 dialog.oninput=({target:t})=>{
   if(t.dataset.limit){
     const rank=rules[t.closest('[data-rule]').dataset.rule].rank
     if(!t.value)delete rank[t.dataset.limit]
     else rank[t.dataset.limit]=Number(t.value)
     return
   }
   const k=t.dataset.r
   if(!k)return
   const row=t.closest('[data-rule]'),r=rules[row.dataset.rule]
   r[k]=k==='stock'||typeof base()[k]==='number'?(t.value===''?null:Number(t.value)):t.value
   if(k==='phase'||k==='motive'){if(t.value==='-1')delete r[k];else r[k]=Number(t.value)}
   if(k==='rank'){
     const [order,id]=t.value.split(':')
     if(order)r.rank={...r.rank,order,relation:Number(id)}
     else delete r.rank
   }
   if(k==='kind'||k==='peer'||k==='action'&&r.kind==='task'&&!d.actions.some(a=>a.directed&&[-1,a.id].includes(r.action)))delete r.rank
   if(k==='kind'){r.peer=-1;r.action=-1;r.place=r.kind==='move'?d.places[0].id:-1}
   if(k==='when'){if(asset(r))r.stock=d.stock[0].id;else delete r.stock;r.source=-1;r.event=r.when==='done'?d.actions[0]?.id??-1:-1}
   if(['kind','when','peer','action','rank'].includes(k)){
     const top=dialog.scrollTop;render();dialog.scrollTop=top
   }else row.querySelector('.hint').textContent=describe(d,r)
 }
 dialog.onchange=({target:t})=>{
   if(t.id==='fromRules'&&t.value!==''){const source=others.find(x=>x.id===+t.value);if(source.rules.some(r=>r.motive!=null))return error('含私人动机的行为需单独设置，避免同编号指向不同动机。');append(structuredClone(source.rules))}
 }
 dialog.onclick=ev=>{
   const b=ev.target.closest('button')
   if(!b)return
   const i=Number(b.closest('[data-rule]')?.dataset.rule)
   switch(b.dataset.op){
    case 'checks':return editChecks(d,rules[i],true,(rows,any)=>{rules[i].checks=rows;rules[i].anyCheck=any;render()})
    case 'add':return append([base()])
    case 'clone':return append([structuredClone(rules[i])])
    case 'delete':rules.splice(i,1);return render()
    case 'cancel':return dialog.close()
    case 'travel':{
      const actions=d.cycle.phases.flatMap((x,phase)=>x.active.includes(p.id)?[{...base(),kind:'move',phase,priority:8,place:p.start}]:[])
      if(!actions.length)return error('没有该角色可行动的阶段，先到世界页排期。')
      return append(actions)
    }
    case 'guard':return append([{...base(),when:'low',kind:'no',priority:8},{...base(),when:'ready'}])
    case 'take':return append([{...base(),kind:'take',action:d.actions.find(a=>a.kind==='deal').id}])
    case 'keep':return append([{...base(),kind:'finish',priority:9}])
    case 'vary':return append([{...base(),weight:2},{...base(),kind:'no'}])
    case 'save':
      for(const [j,r] of rules.entries()){
        const problem=x=>error('第 '+(j+1)+' 条 · '+x)
        if(![r.priority,r.weight].every(v=>Number.isInteger(v)&&v>0&&v<=99)||!Number.isInteger(r.value)||r.value<0||r.value>9999)return problem('请检查数量和权重，优先级和权重为 1 至 99。')
        if(r.when==='done'&&r.event===-1)return problem('先创建一项行动。')
        if(Array.from(dialog.querySelectorAll('[data-rule="'+j+'"] option:checked')).some(x=>x.hasAttribute('data-invalid')))return problem('对象或行动已失效，请重新选择。')
      }
      dialog.close();commit(rules)
   }
 }
 dialog.onclose=()=>dialog.remove()
 render();dialog.showModal()
 if(focus!==undefined)dialog.querySelector('[data-rule="'+focus+'"]')?.scrollIntoView({block:'center'})
 if(suggested)append([{...base(),when:'below',stock:suggested.offer.give,value:suggested.offer.amount,kind:'take',action:suggested.id,peer:suggested.offer.seller}])
}
