import {cycleBudget,esc as e} from './model.js'

// Work on a copy until the author confirms all changes.
function sheet(title,content,apply){
 const box=document.createElement('dialog')
 box.className='assign behavior'
 box.innerHTML='<h2>'+title+'</h2>'+content+'<div class="assignFoot"><div role="alert"></div><div class="row"><button id="cancelSheet">取消</button><button id="applySheet" class="primary">应用</button></div></div>'
 document.body.append(box)
 box.onclose=()=>box.remove()
 box.querySelector('#cancelSheet').onclick=()=>box.close()
 box.querySelector('#applySheet').onclick=()=>{
   try{apply();box.close()}catch(err){box.querySelector('[role=alert]').textContent=err.message}
 }
 box.showModal()
 return box
}
export function timetable(d,commit){
 const defaultPhases=['准备','行动','休整'].map((name,i)=>({name,active:i===2?[]:d.people.map(p=>p.id)}))
 const phases=structuredClone(d.cycle?.phases||defaultPhases)
 const original=[...phases]
 const count=d.cycle?d.rounds/phases.length:Math.max(1,Math.floor(d.rounds/3))
 const box=sheet('安排周期与阶段',
  '<p>每阶段占一步。勾选的人同时决定，步末一起结算。消息最快下一步可用。无人行动也会消耗一步。</p>'+
  '<div class="grid"><label>周期名称<input id="cycleName" maxlength="24" value="'+e(d.cycle?.name??'天')+'"></label><label>重复几次<input type="number" min="1" max="2147483647" value="'+count+'" id="repeats"></label></div>'+
  (cycleBudget?'<label class="inline"><input type="checkbox" id="refill" '+(d.cycle?.refill?'checked':'')+'>每个周期开始补满「'+e(d.resource)+'」</label><small>不勾选则全局共用。勾选后不结转余量，最后结算完不补。其他消耗品不补。</small>':'')+
  '<div id="phases"></div><button id="addPhase">＋ 阶段</button><p>每步重新分配行动名额，常规求助只能在紧接着的一步答复，记得安排接收者行动。</p><button id="flat">取消排期，恢复每步全员行动</button><p class="hint" id="schedulePreview"></p>',()=>{
   const name=find('#cycleName').value.trim(),n=+find('#repeats').value
   if(!name||phases.some(p=>!p.name.trim()))throw Error('请为周期与每个阶段起名')
   if(!Number.isInteger(n)||n<1||total()>2147483647)throw Error('请填写正整数，总步数须在整数范围内。')
   const shifts=d.people.flatMap(x=>x.rules||[]).filter(x=>x.phase!=null)
   if(shifts.some(x=>phases.indexOf(original[x.phase])<0))throw Error('有行为规则引用了移除的阶段，请先调整角色行为。')
   if(d.actions.some(a=>a.deadline>total()||a.checks?.some(c=>c.kind==='since'&&c.value>total())))throw Error('总步数过短，请先调整行动的开始或截止步数')
   for(const rule of shifts)rule.phase=phases.indexOf(original[rule.phase])
   d.cycle={name,phases};if(find('#refill')?.checked)d.cycle.refill=true;d.rounds=total();commit()
 })
 const find=s=>box.querySelector(s),total=()=>+find('#repeats').value*phases.length
 function preview(){
   find('#schedulePreview').textContent='共 '+total()+' 步（检查时核对工作量） · '+phases.map(p=>p.name+' '+(p.active.length?p.active.length+' 位':'仅结算')).join(' → ')
 }
 function draw(){
   find('#phases').innerHTML=phases.map((p,i)=>'<section class="policy"><label>第 '+(i+1)+' 阶段<input data-phase="'+i+'" maxlength="32" value="'+e(p.name)+'"></label><label class="inline"><input type="checkbox" data-reply="'+i+'" '+(p.replyOnly?'checked':'')+'>只回应已送达的请求（无回应选择时自动经过）</label><div class="row">'+d.people.map(person=>'<label class="inline"><input type="checkbox" data-active="'+i+'" value="'+person.id+'" '+(p.active.includes(person.id)?'checked':'')+'>'+e(person.name)+'</label>').join('')+'</div><button data-cut="'+i+'" '+(phases.length<2?'disabled':'')+'>移除阶段</button></section>').join('')
   preview()
 }
 box.oninput=({target:t})=>{
  if(t.dataset.reply!=null){
   if(t.checked)phases[t.dataset.reply].replyOnly=true
   else delete phases[t.dataset.reply].replyOnly
  }
  if(t.dataset.phase!=null)phases[t.dataset.phase].name=t.value
  if(t.dataset.active!=null){
   const p=phases[t.dataset.active]
   p.active=t.checked?[...p.active,+t.value]:p.active.filter(x=>x!==+t.value)
  }
  preview()
 }
 box.onclick=({target:t})=>{
  if(t.id==='flat'){if(d.people.some(x=>x.rules?.some(r=>r.phase!=null)))return box.querySelector('[role=alert]').textContent='仍有角色行为指定了阶段，请先调整行为。';delete d.cycle;box.close();commit()}
  if(t.id==='addPhase'){phases.push({name:'新阶段',active:d.people.map(p=>p.id)});draw()}
  if(t.dataset.cut!=null){phases.splice(+t.dataset.cut,1);draw()}
 }
 draw()
}
export function sizes(d,row,commit){
 const initial=row.sizes||[1,2,3]
 const box=sheet('按份设置行动',
  '<p>一次占一个行动名额。同一对象每步只能选一种数量。每份消耗和成功收益沿用行动卡，自动行动优先选第一个可用数量。</p><div id="tiers"></div><button id="addTier">＋ 新数量</button><p>费用按份扣除，即使尝试失败也消耗。每个目标单独选择。消息描述尝试份数，不代表物品交割。</p><button id="single">恢复单份</button>',()=>{
   const q=values()
   if(!q.every(x=>Number.isInteger(x)&&x>0&&x<=99)||new Set(q).size!==q.length)throw Error('请用 1 至 99 之间不重复的整数')
   row.sizes=q;commit()
 })
 const values=()=>Array.from(box.querySelectorAll('[data-size]'),x=>+x.value)
 function summary(){
   values().forEach((q,i)=>{
    const fees=(d.stock||[]).filter(x=>row.spend?.['s'+x.id]).map(x=>x.name+' −'+q*row.spend['s'+x.id])
    box.querySelector('[data-preview="'+i+'"]').textContent=[d.resource+' −'+q*row.cost,...fees,'成功时 '+d.unit+' +'+q*row.gain].join(' · ')
   })
 }
 function draw(list){
   box.querySelector('#tiers').innerHTML=list.map((x,i)=>'<div class="policy"><label>份数<input data-size="'+i+'" type="number" min="1" max="99" value="'+x+'"></label><p data-preview="'+i+'"></p><button data-remove="'+i+'" '+(list.length===1?'disabled':'')+'>移除</button></div>').join('')
   box.querySelector('#addTier').disabled=list.length>=6
   summary()
 }
 box.oninput=summary
 box.onclick=({target:t})=>{
  if(t.id==='single'){delete row.sizes;box.close();commit()}
  if(t.id==='addTier')draw([...values(),Math.max(...values())+1])
  if(t.dataset.remove!=null)draw(values().filter((_,i)=>i!==+t.dataset.remove))
 }
 draw(initial)
}
