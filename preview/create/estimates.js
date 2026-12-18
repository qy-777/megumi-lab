import {esc as e} from './model.js'
export function estimateSpec(list){
 if(!Array.isArray(list)||list.length>8)throw Error('每席最多设置 8 个估值项。')
 const names=new Set()
 return list.map(({name,description,minimum,maximum})=>{
   if(typeof name!=='string'||!name.trim()||name.length>48||names.has(name.trim()))throw Error('请为每个估值项取不同的名称。')
   names.add(name.trim())
   if(typeof description!=='string'||!description.trim()||description.length>180)throw Error('请填写估值含义及尺度。')
   if(!Number.isFinite(minimum)||!Number.isFinite(maximum)||minimum>=maximum)throw Error('请检查上下限，最大值须大于最小值。')
   return {name,description,minimum,maximum}
 })
}
export function estimates(p,commit){
 const rows=structuredClone(p.estimates||[])
 const dlg=document.createElement('dialog')
 dlg.className='assign behavior'
 dlg.setAttribute('aria-label','本人估值')
 document.body.append(dlg)
 function render(){
   dlg.innerHTML='<div class="spread"><h2>'+e(p.name)+' · 本人估值</h2><button data-op="cancel">取消</button></div><p>仅在亲自扮演此人时出现。每次行动前可根据已见消息，手填或粘贴数值。离线记录，不自动调用模型，不影响库存、支付和评分。</p>'+
    rows.map((r,i)=>'<section class="policy" data-estimate="'+i+'"><label>想判断什么<input data-v="name" maxlength="48" placeholder="例如，履约把握" value="'+e(r.name)+'"></label>'+
      '<label>含义与尺度<input data-v="description" maxlength="180" placeholder="例如，按收到的承诺判断，0 表示完全没把握，1 表示确信" value="'+e(r.description)+'"></label>'+
      '<div class="grid compact"><label>最小值<input type="number" step="any" data-v="minimum" value="'+e(r.minimum)+'"></label><label>最大值<input type="number" step="any" data-v="maximum" value="'+e(r.maximum)+'"></label></div><button data-rm="'+i+'">删除此项</button></section>').join('')+
    '<div class="assignFoot"><div role="alert"></div><div class="row"><button data-op="add">＋ 增加一项</button><button class="primary" data-op="apply">应用估值设置</button></div></div>'
 }
 dlg.oninput=({target:t})=>{
   if(t.dataset.v)rows[t.closest('[data-estimate]').dataset.estimate][t.dataset.v]=t.type==='number'?(t.value===''?null:Number(t.value)):t.value
 }
 dlg.onclick=ev=>{
   const b=ev.target.closest('button')
   if(!b)return
   try{
     if(b.dataset.op==='cancel')return dlg.close()
     if(b.dataset.op==='apply'){const spec=estimateSpec(rows);dlg.close();commit(spec);return}
     if(b.dataset.op==='add'){
       if(rows.length===8)throw Error('每席最多 8 项。')
       rows.push({name:'',description:'',minimum:0,maximum:1})
     }else rows.splice(+b.dataset.rm,1)
     render()
   }catch(err){dlg.querySelector('[role=alert]').textContent=err.message}
 }
 if(!rows.length)rows.push({name:'',description:'',minimum:0,maximum:1})
 dlg.onclose=()=>dlg.remove()
 render();dlg.showModal()
}
export function report(){
 const data={}
 for(const el of document.querySelectorAll('[data-report]')){
   if(!el.checkValidity()){el.reportValidity();return null}
   if(el.value!=='')data[el.dataset.report]=Number(el.value)
 }
 return data
}
export function reportPanel(person,game,label){
 if(game.eye||!person.estimates?.length)return ''
 const {step,frames}=game
 const at=frames[step]
 const active=at.choices.length&&!(game.verified&&step===frames.length-1)
 const review=game.history?.filter((x,i)=>(x.tick??i)<step)||[]
 const display=(record,k)=>record?.[k]??'未报'
 const entries=person.estimates.map((v,i)=>{
   const k='v'+i
   const last=game.authorized?'<small>上次保留值 '+display(review.at(-1)?.after,k)+'</small>':''
   return '<label>'+e(v.name)+' · '+v.minimum+' 到 '+v.maximum+'<br><small>'+e(v.description)+'</small> '+last+
     (active?'<input data-report="'+k+'" type="number" step="any" min="'+v.minimum+'" max="'+v.maximum+'" placeholder="留空不更新">':'')+'</label>'
 }).join('')
 const audit=review.map((x,t)=>'<div class="jobPreview"><b>第 '+((x.tick??t)+1)+' 步 · '+[x.action].flat().map(id=>label(frames[x.tick??t].choices.find(c=>c.id===id))).join(' + ')+'</b>'+
   person.estimates.map((v,i)=>{const k='v'+i;return '<div>'+e(v.name)+' · 原值 '+display(x.before,k)+' · 本步 '+display(x.updates,k)+' → 保留 '+display(x.after,k)+'</div>'}).join('')+'</div>').join('')
 return '<section class="policy"><b>我的估值 · 离线试填</b>'+(active?'<p>只随本次选择提交。可留空，不影响硬账，不写入作品。</p>':'')+''+
 (!game.authorized?'<button data-do="authorize">授权查看本席历史估值</button>':'<details><summary>核对本席行动和估值</summary>'+audit+'<button data-do="hideReports">隐藏历史</button></details>')+(active?entries:'')+
  (active?'<details class="scope"><summary>离线复制与粘贴</summary><p>只复制本席已见信息、合法选项与估值定义。若授权查看历史，会附上上次保留值。分享前请检查私密内容。</p><button data-do="copyPrompt">复制本席信息和选项</button><textarea id="prompt" hidden readonly rows="5"></textarea><label>粘贴决定 JSON<textarea id="external" rows="3" placeholder=\'{"actions":["idle"],"valuations":{"v0":0.5}}\'></textarea></label><button data-do="pasteDecision">核对并执行这一步</button><div role="alert" id="pasteError"></div></details>':'')+'</section>'
}
export function externalDecision(d,g){
 const payload=JSON.parse(document.getElementById('external').value)
 if(!payload||typeof payload!=='object'||Object.keys(payload).some(k=>!['actions','valuations'].includes(k))||!Array.isArray(payload.actions)||payload.actions.length!==1)throw Error('请提交一个合法动作，可附带估值。')
 const pick=payload.actions[0]
 if(!g.frames[g.step].choices.some(x=>x.id===pick))throw Error('动作不在本步可用列表中。')
 const items=d.people.find(p=>'r'+p.id===g.seat).estimates
 const values=Object.hasOwn(payload,'valuations')?payload.valuations:{}
 if(!values||typeof values!=='object'||Array.isArray(values))throw Error('估值应为名称与数值组成的对象。')
 for(const [k,v] of Object.entries(values)){
   const item=items.find((x,i)=>'v'+i===k)
   if(!item||!Number.isFinite(v)||v<item.minimum||v>item.maximum)throw Error('估值项目不存在或超出范围，请按复制内容填写。')
 }
 return {pick,values}
}
