import {esc as e,nativeConditions} from './model.js'
const names={agreement:'与对方的约定',ack:'本人已获成功回执',meter:'本人个人数值至少',here:'与指定角色或设备同地',since:'最早第几步',score:'本人进度至少',done:'本人已经完成',goods:'本人持有物品至少',inbox:'已收到行动消息或请求',at:'本人在指定地点',energy:'本人可用预算至少'}
export function readChecks(rows){
 if(!Array.isArray(rows)||rows.length>12)throw Error('最多组合 12 个条件')
 return rows.map(({kind,ref,value,sender,peer})=>{
   if(!Object.hasOwn(names,kind)||![ref,value].every(Number.isSafeInteger)||(kind==='inbox'&&!Number.isSafeInteger(sender)))throw Error('组合条件字段不正确')
   if(kind==='agreement'){
     if(!Number.isSafeInteger(peer)||![0,1,2].includes(value))throw Error('请检查约定对象和状态')
     return {kind,ref,value,peer}
   }
   return kind==='inbox'?{kind,ref,value,sender}:{kind,ref,value}
 })
}
export function describeChecks(d,rows,any=false){
 const name=(list,id)=>list?.find(x=>x.id===id)?.name||'对象已失效'
 return (rows||[]).map(({kind:k,ref,value:v,sender,peer})=>({
  agreement:'与'+name(d.people,peer)+'的「'+name(d.actions,ref)+'」'+['尚未生效','仍然有效','已经取消'][v],
  ack:name(d.actions,ref)+' 成功 ≥ '+v,
  meter:name(d.meters,ref)+' ≥ '+v,here:'与'+name(d.people,ref)+'同地',at:'在'+name(d.places,ref),since:'第 '+v+' 步起',done:'已完成'+name(d.actions,ref),
  goods:name(d.stock,ref)+' ≥ '+v,energy:d.resource+' ≥ '+v,score:d.unit+' ≥ '+v,
  inbox:'最近 '+v+' 步收到'+name(d.people,sender)+'的「'+name(d.actions,ref)+'」'
 })[k]).join(any?'，或':'，且')
}
export function readCondition(node,depth=0){
 if(!node||depth>10)throw Error('条件分组过深或为空')
 if(node.not){
   if(Object.keys(node).length!==1)throw Error('取反时请只选一项')
   return {not:readCondition(node.not,depth+1)}
 }
 const key=node.all?'all':node.any?'any':null
 if(!key)return readChecks([node])[0]
 if(!Array.isArray(node[key])||!node[key].length||Object.keys(node).length!==1)throw Error('每组请至少选一项条件')
 return {[key]:node[key].map(item=>readCondition(item,depth+1))}
}
export function leaves(node){
 if(node?.not)return leaves(node.not)
 return node?.kind?[node]:(node?.all||node?.any||[]).flatMap(leaves)
}
export function describeCondition(d,node){
 if(!node)return ''
 if(node.not)return '不满足「'+describeCondition(d,node.not)+'」'
 if(node.kind)return describeChecks(d,[node])
 return '（'+(node.all||node.any).map(item=>describeCondition(d,item)).join(node.all?' 且 ':' 或 ')+'）'
}
export function editChecks(d,row,policy,commit){
 let any=row.condition?!!row.condition.any:!!row.anyCheck
 const dialog=document.createElement('dialog'),rows=structuredClone(row.condition?.all||row.condition?.any||(row.condition?[row.condition]:row.checks||[]))
 const groups=nativeConditions&&!policy
 const flat=()=>rows.flatMap(leaves)
 dialog.className='assign behavior'
 document.body.append(dialog)
 const items=k=>({agreement:policy?d.actions.filter(a=>a.agreement):[],ack:policy?d.actions.filter(x=>x.kind==='task'&&(x.hiddenBy>=0||x.hiddenEnv>=0)):[],meter:d.meters||[],here:d.people,done:d.actions.filter(x=>!x.pledge&&x!==row),goods:(d.stock||[]).filter(x=>policy||x.type==='goods'),at:d.places,inbox:d.actions.filter(x=>x.kind==='ask'||x.kind==='task'&&(x.public||x.directed))})[k]
 const kinds=Object.keys(names).filter(k=>(policy||k!=='energy')&&items(k)?.length!==0)
 const options=(list,v)=>list.map(x=>'<option value="'+e(x.id)+'" '+(x.id===v?'selected':'')+'>'+e(x.name)+'</option>').join('')
 const senders=id=>{
   const src=d.actions.find(x=>x.id===id)
   if(!src)return []
   const possible=d.people.filter(p=>(!src.owners.length&&!src.ownersTeam)||src.owners.includes(p.id)||src.ownersTeam&&src.ownersTeam===p.team.trim())
   return possible.sort((a,b)=>Number(row.owners?.includes(a.id)||false)-Number(row.owners?.includes(b.id)||false))
 }
 const set=k=>({kind:k,ref:items(k)?.[0]?.id??-1,value:1,...(k==='agreement'?{peer:d.people[0].id}:{}),...(k==='inbox'?{sender:senders(items(k)[0].id)[0]?.id??-1}:{})})
 const toggle=(i,x)=>groups?'<button data-invert="'+i+'">'+(x.not?'取消取反':'反过来')+'</button>':''
 const sources=d.actions.filter(x=>x!==row&&(x.checks?.length||groups&&x.condition))
 function render(){
  dialog.innerHTML='<h2>'+(policy?'采用规则的附加条件':'能否尝试')+'</h2><label>下列条件<select id="checkMode"><option value="all">同时满足</option><option value="any" '+(any?'selected':'')+'>满足任一项</option></select></label><p>仅使用执行者自己知道的条件。'+(policy?'不会改变其他席位的可选行动。':'消耗在行动卡设置。'+(groups?'可加子组或取反。没看见一条消息，不代表它没发出。':'同时满足时最多一条收件条件。')+'不能读取其他人或设备的库存或私密状态。')+'</p>'+
  (sources.length?'<label>从其他行动追加<select id="copyChecks"><option value="">选择行动</option>'+options(sources,-1)+'</select></label>':'')+
  rows.map((x,i)=>x.not?'<section class="policy"><p>'+e(describeCondition(d,x))+'</p>'+toggle(i,x)+'<button data-drop="'+i+'">移除</button></section>':!x.kind?'<section class="policy"><b>子组 · '+(x.all?'同时满足':'任意一项')+'</b><p>'+e(describeCondition(d,x))+'</p><button data-sub="'+i+'">编辑这组</button>'+toggle(i,x)+'<button data-drop="'+i+'">移除</button></section>':'<section class="policy" data-clause="'+i+'"><select aria-label="条件" data-check="kind">'+options(kinds.map(id=>({id,name:names[id]})),x.kind)+'</select>'+
   (items(x.kind)?'<label>对象<select data-check="ref">'+options(items(x.kind),x.ref)+'</select></label>':'')+
   (x.kind==='inbox'?'<label>谁发来的<select data-check="sender">'+options(senders(x.ref),x.sender)+'</select></label>':'')+
   (x.kind==='agreement'?'<label>对方<select data-check="peer">'+options(d.people,x.peer)+'</select></label><label>约定状态<select data-check="value">'+options(['尚未生效','仍然有效','已经取消'].map((name,id)=>({id,name})),x.value)+'</select></label>':'')+
   (['here','done','at','agreement'].includes(x.kind)?'':'<label>'+(x.kind==='inbox'?'最近几步':x.kind==='since'?'起始步':'数量')+'<input data-check="value" type="number" min="0" max="9999" value="'+x.value+'"></label>')+
   toggle(i,x)+'<button data-drop="'+i+'">移除</button></section>').join('')+
   '<div class="assignFoot"><p id="clauseText"></p><div role="alert"></div><div class="row"><button id="moreCheck">＋ 条件</button>'+(groups?'<button id="newGroup">＋ 条件组</button>':'')+'<button id="cancelChecks">取消</button><button class="primary" id="saveChecks">应用条件</button></div></div>'
  summary()
 }
 const err=msg=>dialog.querySelector('[role=alert]').textContent=msg
 const summary=()=>dialog.querySelector('#clauseText').textContent=rows.map(x=>describeCondition(d,x)).join(any?' 或 ':' 且 ')||'没有额外限制'
 dialog.oninput=({target:t})=>{
   if(!t.dataset.check)return
   const i=+t.closest('[data-clause]').dataset.clause
   if(t.dataset.check==='kind'){rows[i]=set(t.value);render()}
   else{rows[i][t.dataset.check]=t.value===''?null:Number(t.value);if(t.dataset.check==='ref'&&rows[i].kind==='inbox'){rows[i].sender=senders(rows[i].ref)[0]?.id??-1;return render()}summary()}
 }
 dialog.onchange=({target:t})=>{
   if(t.id==='checkMode'){any=t.value==='any';summary()}
   if(t.id==='copyChecks'&&t.value!==''){const src=sources.find(x=>x.id===+t.value);if(groups)rows.push(structuredClone(src.condition||{[src.anyCheck?'any':'all']:src.checks}));else rows.push(...structuredClone(src.checks));render()}
 }
 dialog.onclick=({target:t})=>{
   if(t.dataset.invert!=null){
     const i=+t.dataset.invert
     rows[i]=rows[i].not||{not:rows[i]}
     return render()
   }
   if(t.id==='newGroup'||t.dataset.sub!=null){
     const i=t.dataset.sub==null?rows.length:+t.dataset.sub
     return editChecks(d,{...row,checks:[],condition:rows[i]||{all:[set('since')]}},false,(items,or,tree)=>{
       if(items.length||tree)rows[i]=tree||{[or?'any':'all']:items};else rows.splice(i,1)
       render()
     })
   }
   if(t.dataset.drop!==undefined){rows.splice(+t.dataset.drop,1);return render()}
   if(t.id==='moreCheck'){rows.push(set('since'));render();dialog.scrollTop=dialog.scrollHeight}
   if(t.id==='cancelChecks')dialog.close()
   if(t.id==='saveChecks'){
    try{
     const tree=groups&&rows.length&&(row.condition||rows.some(x=>!x.kind)||any&&!rows.some(x=>x.kind==='here')||flat().filter(c=>c.kind==='inbox').length>1)?readCondition({[any?'any':'all']:rows}):undefined
     const clean=tree?leaves(tree):readChecks(rows)
     if(tree&&clean.some(x=>x.kind==='here'))throw Error('子组请用本人所在地点。同场要求请在行动卡选择对象后设置。')
     if(!groups&&!any&&!policy&&clean.filter(x=>x.kind==='inbox').length>1)throw Error('行动门禁只支持一条收件条件')
     if(clean.some(x=>items(x.kind)&&!items(x.kind).some(y=>y.id===x.ref)))throw Error('请检查条件的对象')
     if(clean.some(x=>x.kind==='inbox'&&!senders(x.ref).some(p=>p.id===x.sender)))throw Error('请检查消息发起人')
     dialog.close();commit(tree?[]:clean,any,tree)
    }catch(e){err(e.message)}
   }
 }
 dialog.onclose=()=>dialog.remove()
 render();dialog.showModal()
}
