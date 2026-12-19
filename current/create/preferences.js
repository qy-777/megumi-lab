import {esc as e} from './model.js'
import {verbs} from './social.js'
const key=x=>[x.kind,x.ref,x.peer].join(':')
export function readProfile(row){
 const out={}
 if(row.strategy!==undefined){
   if(!['utility','rules'].includes(row.strategy))throw Error('请检查选策方式')
   out.strategy=row.strategy
 }
 for(const k of ['utility','forecasts'])if(Object.hasOwn(row,k)){
   if(!Array.isArray(row[k])||row[k].length>(k==='utility'?32:128))throw Error('请检查效用与预测条数')
   out[k]=structuredClone(row[k])
 }
 return out
}
function measures(d,p){
 const all=[[{kind:'score'},d.unit],[{kind:'energy'},d.resource]]
 for(const x of d.stock||[])all.push([{kind:x.type,ref:x.id},x.name+' · '+(x.type==='goods'?'实际持有':'剩余')])
 for(const x of d.meters||[])all.push([{kind:'meter',ref:x.id},x.name])
 for(const a of d.relations||[])for(const q of d.people)if(q.id!==p.id)all.push([{kind:'relation',ref:a.id,peer:q.id},a.name+' · 对'+q.name])
 return all
}
export function goalText(d,p,profile=p){
 const options=measures(d,p)
 return (profile.utility||[]).map(x=>(options.find(([q])=>key(q)===key(x))?.[1]||'未找到')+' × '+x.weight).join('，')||'没有设置结果效用'
}
export function editPreferences(d,p,profile,apply,personal=false){
 const box=document.createElement('dialog')
 box.className='assign behavior utility'
 const opts=measures(d,p),peers=d.people.filter(q=>q!==p)
 const stages=d.actions.flatMap(a=>(a.kind==='ask'?['ask','yes','no',...(a.hold?['hold']:[]),...(a.follow?['finish']:[])]:a.kind==='deal'?['offer','take','pass']:a.pledge?['loan','agree','deny','withdraw','revoke','pay','claim']:['task',...(a.process?.cancel?['cancel']:[])]).map(kind=>[kind,a.id,a.name+' · '+(verbs[kind]||({agree:'同意授权',deny:'拒绝授权',pay:'交付',claim:'支取',withdraw:'撤回',revoke:'撤销',cancel:'取消'})[kind]),!['offer','cancel'].includes(kind)&&(kind!=='task'||a.directed)]))
 for(const place of d.places)stages.push(['move',place.id,'去'+place.name,false])
 let {utility:u=[],forecasts:f=[],strategy=''}=readProfile(profile)
 const sel=(k,items,v)=>'<select data-key="'+k+'">'+items.map(([id,t])=>'<option value="'+e(id)+'" '+(id===v?'selected':'')+'>'+e(t)+'</option>').join('')+'</select>'
 const number=(k,v)=>'<input type="number" data-key="'+k+'" min="-9999" max="9999" value="'+e(v)+'" required>'
 const btn=(id,label)=>'<button data-act="'+id+'">'+label+'</button>'
 const optional=()=>u.filter(x=>!['energy','supply'].includes(x.kind))
 const label=x=>opts.find(([o])=>key(x)===key(o))?.[1]||'失效'
 const actionIndex=x=>stages.findIndex(([k,a])=>x.kind===k&&x.action===a)
 function draw(){
   box.innerHTML='<h2>'+e(p.name)+' · 在乎什么</h2><p>只按本人实际可见的结果加权。拿到一张票才多一张，发请求或对方口头同意不算。负数代表希望更少。与达标条件分开。</p>'+
    (personal?'<strong>仅本局接管，不改作品</strong>':'<label>自动操作时'+sel('strategy',[['','沿用原有默认行为（未指定）'],['rules','按条件行为'],['utility','按本人估值选单项']],strategy)+'</label>')+
    u.map((x,i)=>'<div data-u="'+i+'" class="grid"><label>在乎的结果'+sel('metric',opts.map(([q,t])=>[key(q),t]),key(x))+'</label><label>每单位权重'+number('weight',x.weight)+'</label>'+btn('remove','移除')+'</div>').join('')+
    btn('add','＋ 加一项目标')+'<h3>预计行动会怎样</h3><small>只对有预测的选项估算。物品收付是你的假设，硬消耗由引擎扣入，别重复填。空变化表示只算成本，等待估值为 0。按份行动填写每份变化。</small>'+
    f.map((x,i)=>'<section data-f="'+i+'" class="policy">'+sel('stage',stages.map((v,j)=>[j,v[2]]),actionIndex(x))+
     (stages[actionIndex(x)]?.[3]?sel('peer',[[-1,'对任何人 · 一条通用预测'],...peers.map(q=>[q.id,q.name])],x.peer??-1):'')+
     x.changes.map((c,j)=>'<div data-c="'+j+'" class="grid"><label>'+e(label(c))+' 预计变化'+number('delta',c.delta)+'</label>'+btn('drop','移除变化')+'</div>').join('')+
     sel('extra',[['','＋ 加一种变化'],...optional().filter(z=>!x.changes.some(c=>key(c)===key(z))).map(z=>[key(z),label(z)])],'')+btn('delete','删预测')+'</section>').join('')+
    (stages.length?btn('forecast','＋ 添加预测'):'')+
    (!personal?'<p>复制后仍可逐人调整。指定对象的预测和关系不能批量复制。</p>'+btn('all','应用给所有人'):'')+
    '<div class="assignFoot"><div role="alert"></div><div class="row">'+btn('cancel','取消')+btn('save',personal?'仅本局使用':'仅保存给此人')+'</div></div>'
 }
 const error=m=>box.querySelector('[role=alert]').textContent=m
 const indices=t=>[+t.closest('[data-u]')?.dataset.u,+t.closest('[data-f]')?.dataset.f,+t.closest('[data-c]')?.dataset.c]
 box.oninput=({target:t})=>{
   const [i,j,k]=indices(t),v=t.value,x=f[j],field=t.dataset.key
   if(field==='strategy')strategy=v
   if(field==='weight')u[i].weight=t.valueAsNumber
   if(field==='delta')x.changes[k].delta=t.valueAsNumber
   if(field==='peer')x.peer=+v
   if(field==='stage'){[x.kind,x.action]=stages[+v];delete x.peer;draw()}
   if(field==='metric'){
     if(f.some(r=>r.changes.some(c=>key(c)===key(u[i])))){draw();return error('请先移除引用这一项的预测变化。')}
     u[i]={...opts.find(([q])=>key(q)===v)[0],weight:u[i].weight};draw()
   }
   if(field==='extra'&&v){x.changes.push({...opts.find(([q])=>key(q)===v)[0],delta:1});draw()}
 }
 box.onclick=({target:t})=>{
   const [i,j,k]=indices(t),op=t.dataset.act
   if(!op)return
   if(op==='cancel')return box.close()
   if(op==='add'){
     const next=opts.find(([q])=>!u.some(x=>key(x)===key(q)))
     if(!next||u.length>=32)return error('没有更多结果项。')
     u.push({...next[0],weight:1})
   }
   if(op==='remove'){
     if(f.some(r=>r.changes.some(c=>key(c)===key(u[i]))))return error('请先移除相应预测变化。')
     u.splice(i,1)
   }
   if(op==='delete')f.splice(j,1)
   if(op==='drop')f[j].changes.splice(k,1)
   if(op==='forecast'){
     if(!u.length)return error('先加一项在乎的结果。')
     const [kind,action]=stages.find(([k,a])=>!f.some(x=>x.kind===k&&x.action===a))||stages[0]
     f.push({kind,action,changes:[]})
   }
   if(op==='save'||op==='all'){
     if([...box.querySelectorAll('input')].some(x=>!x.reportValidity()))return
     if(new Set(u.map(key)).size!==u.length||new Set(f.map(x=>[x.kind,x.action,x.peer??-1].join(':'))).size!==f.length)return error('同一目标或行动对象重复了，请合并。')
     if(!personal&&strategy==='utility'&&!f.length)return error('按估值选行动需至少一条预测。')
     if(op==='all'&&(u.some(x=>x.kind==='relation')||f.some(x=>x.peer>=0)))return error('请改成通用预测或仅保存给此人。')
     if(op==='all'&&!confirm('替换所有角色的目标与预测？各自的选策方式和行为保留。'))return
     const data={}
     if(u.length)data.utility=u
     if(f.length)data.forecasts=f
     if(strategy)data.strategy=strategy
     if(op==='all'&&!f.length&&d.people.some(x=>x.strategy==='utility'))return error('有角色使用估值选策，请保留预测或先调整其策略。')
     apply(data,op==='all');box.close();return
   }
   draw()
 }
 document.body.append(box);box.onclose=()=>box.remove();draw();box.showModal()
}
