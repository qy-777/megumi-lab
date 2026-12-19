import {limits} from './model.js'
import {action,deadlineWarnings,esc as e} from './model.js'

// Drafts live only in this dialog. On confirmation the editor receives ordinary task rows.
export function assignments(d,check,commit){
 const room=limits.actions-d.actions.length
 const dlg=document.createElement('dialog')
 dlg.className='assign'
 dlg.setAttribute('aria-labelledby','assign-heading')
 document.body.append(dlg)
 const by=q=>dlg.querySelector(q)
 let serial=Math.max(-1,...d.actions.map(a=>a.id))+1
 let rows=[],pending=false
 const options=(items,value)=>items.map(x=>'<option value="'+x.id+'" '+(x.id===value?'selected':'')+'>'+e(x.name)+'</option>').join('')
 const places=[{name:'任意地点',id:-1},...d.places]
 const label=(items,id)=>e(items.find(x=>x.id===id)?.name)
 const old=d.actions.filter(a=>a.public).flatMap(a=>d.people.filter(p=>
  (!a.owners.length&&!a.ownersTeam)||a.owners.includes(p.id)||(a.ownersTeam&&a.ownersTeam===p.team.trim())
 ).map(p=>({action:a.id,person:p.id,name:a.name+' · '+p.name})))
 const frame=(heading,body,buttons)=>{
  dlg.innerHTML='<div class="spread"><h2 id="assign-heading">'+heading+'</h2><button data-op="cancel">取消</button></div>'+
   '<p>公开任务 · 每项由一人完成一次，每项消耗 1 '+e(d.resource)+'，获得 1 '+e(d.unit)+'。保留原有角色策略和目标。</p>'+
   body+'<div class="assignFoot"><div role="alert"></div><div class="row">'+buttons+'</div></div>'
  dlg.scrollTop=0
 }
 const error=message=>{by('[role=alert]').textContent=message}
 const names=()=>frame('批量安排分工',
   '<label>一行一件事，先写前置任务。还能添加 '+room+' 项。<textarea rows="6" id="jobs" placeholder="检查设备&#10;确认名单&#10;开始演出"></textarea></label><small>先按角色顺序预填负责人，下一步可以修改、勾选依赖。</small>',
   '<button data-op="list" class="primary">安排负责人 →</button>')
 function make(name){
  rows.push({name,id:serial++,owner:d.people[rows.length%d.people.length].id,place:-1,parents:[],existing:[]})
 }
 function chips(r,i){
   return rows.slice(0,i).map(p=>'<label><input type="checkbox" data-parent="'+p.id+'" '+(r.parents.includes(p.id)?'checked':'')+'><span data-title="'+p.id+'">'+e(p.name||'待命名')+'</span></label>').join('')+
     (old.length?'<details><summary>已有公开行动 · '+r.existing.length+'</summary>'+old.map((p,j)=>'<label><input type="checkbox" data-old="'+j+'" '+(r.existing.includes(j)?'checked':'')+'>'+e(p.name)+'</label>').join('')+'</details>':'')
 }
 function list(){
  frame('安排负责人和前置',
   '<small>每行勾选要等的任务，可多选。全部完成后的下一步才能行动。不选就能直接开始。</small>'+
   rows.map((r,i)=>'<div class="job" data-job="'+r.id+'"><input aria-label="任务名称" data-key="name" value="'+e(r.name)+'" placeholder="任务名称">'+
    '<select aria-label="负责人" data-key="owner">'+options(d.people,r.owner)+'</select>'+
    '<select aria-label="地点" data-key="place">'+options(places,r.place)+'</select>'+
    '<div class="deps">'+(i||old.length?'<small>等</small>'+chips(r,i):'<small>无需等待</small>')+'</div>'+
    '<button data-op="remove" aria-label="移除这一行">×</button></div>').join(''),
   (rows.length<room?'<button data-op="add">＋ 一行</button>':'')+'<button class="primary" data-op="preview">预览分工 →</button>')
 }
 const person=id=>rows.find(x=>x.id===id).owner
 function draft(){
   const seen=new Set(d.actions.map(a=>a.name.trim()))
   const added=rows.map((r,i)=>{
     const name=r.name.trim()
     if(!name||name.length>120||seen.has(name)){
       const field=by('[data-job="'+r.id+'"] [data-key=name]')
       field.setAttribute('aria-invalid','true');field.focus()
       throw Error('第 '+(i+1)+' 行'+(!name?'缺少名称':name.length>120?'名称超过 120 字':'与其他行动重名')+'，请修改。')
     }
     seen.add(name)
     const needs=r.parents.map(id=>({person:person(id),action:id})).concat(r.existing.map(j=>({person:old[j].person,action:old[j].action})))
     return {...action('task',name),id:r.id,place:r.place,owners:[r.owner],public:true,once:true,say:name,needs}
   })
   return {...d,actions:d.actions.concat(added)}
 }
 function preview(){
   const next=draft()
   const summary=next.actions.slice(d.actions.length).map(a=>{
     const deps=a.needs.map(x=>label(next.actions,x.action)+'（'+label(d.people,x.person)+'）').join('、')
     return '<div class="jobPreview"><b>'+e(a.name)+'</b> · '+label(d.people,a.owners[0])+' · '+label(places,a.place)+'<br><small>'+(deps?'等待 '+deps:'无需等待')+'</small></div>'
   }).join('')
   const warnings=deadlineWarnings(next).map(x=>'<p>'+e(x.message)+'</p>').join('')
   frame('预览 · 新增 '+rows.length+' 项',summary+(warnings?'<div class="warning">截止警告 · 仍可添加'+warnings+'</div>':'')+
    '<small>只有完成记录公开。应用后仍可逐项编辑。只回应别人的角色不会主动执行任务。</small>',
    '<button data-op="back">返回修改</button><button class="primary" data-op="apply">确认添加 '+rows.length+' 项</button>')
 }
 dlg.oninput=({target:t})=>{
  const r=rows.find(x=>x.id===Number(t.closest('[data-job]')?.dataset.job))
  if(!r)return
  error('')
  const k=t.dataset.key
  if(k==='name'){
    r.name=t.value;t.removeAttribute('aria-invalid')
    dlg.querySelectorAll('[data-title="'+r.id+'"]').forEach(el=>el.textContent=r.name||'待命名')
  }else if(k)r[k]=Number(t.value)
  else if(t.type==='checkbox'){
    const existing=t.hasAttribute('data-old')
    const a=existing?r.existing:r.parents
    const key=Number(existing?t.dataset.old:t.dataset.parent)
    if(t.checked)a.push(key);else a.splice(a.indexOf(key),1)
    if(existing)t.closest('details').querySelector('summary').textContent='已有公开行动 · '+a.length
  }
 }
 dlg.onclick=async ev=>{
   const b=ev.target.closest('[data-op]')
   if(!b||pending)return
   try{
    switch(b.dataset.op){
     case 'cancel':return dlg.close()
     case 'list':{
       const items=by('#jobs').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
       if(items.length>room)return error('还可添加 '+room+' 项，未写入任何任务。')
       for(const name of items.length?items:[''])make(name)
       return list()
     }
     case 'add':make('');list();return by('[data-job="'+rows.at(-1).id+'"] input').focus()
     case 'remove':{
       const id=Number(b.closest('[data-job]').dataset.job)
       if(rows.some(r=>r.parents.includes(id)))return error('还有任务在等这一项，请先取消对应勾选。')
       rows=rows.filter(r=>r.id!==id)
       return rows.length?list():names()
     }
     case 'preview':return preview()
     case 'back':return list()
     case 'apply':{
       const next=draft()
       pending=true;b.disabled=true;error('正在检查完整作品…')
       const result=await check(next)
       if(result.error)return error('没有写入。'+result.error)
       dlg.close()
       commit(next)
       return
     }
    }
   }catch(err){error(err.message)}
   finally{pending=false;b.disabled=false}
 }
 dlg.oncancel=ev=>{if(pending)ev.preventDefault()}
 dlg.onclose=()=>dlg.remove()
 names();dlg.showModal()
}
