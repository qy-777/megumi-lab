import {socialEditor} from './social.js'
import {esc as e} from './model.js'

const stages={task:'直接行动成功',ask:'发出请求',yes:'答应请求',no:'拒绝请求',finish:'实际收尾'}
const options=(list,id)=>list.map(([k,name])=>'<option value="'+e(k)+'" '+(k===id?'selected':'')+'>'+e(name)+'</option>').join('')
export function dynamics(d,type,index,done){
 if(['relations','cues'].includes(type))return socialEditor(d,type,index,done)
 const who=type==='motives'?d.people[index]:type==='changes'?d.actions[index]:d
 const rows=structuredClone(who[type]||[])
 const dialog=document.createElement('dialog')
 dialog.className='assign behavior'
 document.body.append(dialog)
 const motives=type==='motives',changes=type==='changes'
 const title=motives?who.name+' · 私人动机':changes?who.name+' · 之后会怎样':'跟踪个人变化'
 const hint=motives?'每局按相对权重抽一次。只有本人知道。请在条件行为中选择不同动机对应的做法。':changes?'每次实际执行一次，改变指定一方的个人数值。按次计算，与份数无关。对方会从自己的数值变化得知后果，即使没有收到消息。':'可跟踪声望、疲劳或其他会积累的数值。每位角色各自一份，只有本人能看到。库存和硬性消耗请用资源设置。'
 const allowed=who.kind==='task'?['task']:['ask','yes','no',...(who.follow?['finish']:[])]
 const peers=who.kind==='ask'||who.directed
 const key=changes?'delta':motives?'weight':'start'
 const changesTitle=changes?'增加或减少（负数为减少）':motives?'抽取权重':'每人初始值'
 let next=Math.max(-1,...rows.map(x=>x.id??-1))+1
 function refers(v,id){
   return !!v&&typeof v==='object'&&(v.meter===id||v.kind==='meter'&&v.ref===id||Object.values(v).some(x=>refers(x,id)))
 }
 function card(x,i){
  return '<section class="policy" data-dynamic="'+i+'">'+(changes?
   '<label>什么时候<select data-key="on">'+options(allowed.map(k=>[k,stages[k]]),x.on)+'</select></label>'+
   '<label>改变谁的数值<select data-key="who">'+options([['self','做这个动作的人'],...(peers?[['peer','这个动作的对象']]:[])],x.who)+'</select></label><small>答应或拒绝时，做动作的人是答复者，对象是最初发出请求的人。</small>'+
   '<label>改变什么<select data-key="meter">'+options(d.meters.map(m=>[m.id,m.name]),x.meter)+'</select></label>':
   '<label>'+(motives?'动机':'名称')+'<input maxlength="80" data-key="name" value="'+e(x.name)+'"></label>')+
   '<label>'+changesTitle+'<input type="number" data-key="'+key+'" min="'+(motives?1:-9999)+'" max="9999" value="'+e(x[key])+'"></label>'+
   (motives?'<small data-chance></small>':'')+'<button data-drop="'+i+'">移除</button></section>'
 }
 function update(){
   const total=rows.reduce((n,x)=>n+x.weight,0)
   dialog.querySelectorAll('[data-chance]').forEach((el,i)=>el.textContent=total?'约 '+(100*rows[i].weight/total).toFixed(1)+'%':'请填写权重')
 }
 function draw(){
  dialog.innerHTML='<h2>'+e(title)+'</h2><p>'+hint+'</p>'+rows.map(card).join('')+'<button id="moreRow" '+(rows.length>=16?'disabled':'')+'>＋ '+(changes?'加一项变化':motives?'添加可能的动机':'添加个人数值')+'</button>'+
   '<div class="assignFoot"><div role="alert"></div><div class="row"><button id="dropRows">取消</button><button id="saveRows" class="primary">应用</button></div></div>'
  update()
 }
 dialog.oninput=({target:t})=>{
  const k=t.dataset.key
  if(!k)return
  rows[t.closest('[data-dynamic]').dataset.dynamic][k]=k===key||k==='meter'?(t.value===''?null:Number(t.value)):t.value
  update()
 }
 dialog.onclick=({target:t})=>{
  const error=msg=>dialog.querySelector('[role=alert]').textContent=msg
  if(t.id==='dropRows')dialog.close()
  if(t.id==='moreRow'){
    rows.push(changes?{on:allowed[0],who:'self',meter:d.meters[0].id,delta:1}:{id:next++,name:'',[key]:motives?1:0})
    draw();dialog.querySelectorAll('[data-dynamic]').item(rows.length-1).querySelector('input').focus()
  }
  if(t.dataset.drop!=null){
   const item=rows[t.dataset.drop]
   if(motives&&who.rules?.some(r=>r.motive===item.id))return error('请先修改引用这个动机的条件行为。')
   if(type==='meters'&&refers([d.actions,d.people],item.id))return error('请先修改引用这个数值的行动或行为。')
   rows.splice(+t.dataset.drop,1);draw()
  }
  if(t.id==='saveRows'){
   if(rows.some(x=>!Number.isInteger(x[key])||x[key]<(motives?1:-9999)||x[key]>9999))return error('请检查每一项的整数范围。')
   if(!changes&&(rows.some(x=>!x.name.trim())||new Set(rows.map(x=>x.name.trim())).size!==rows.length))return error('请填写名称，避免重名。')
   if(changes&&rows.some(x=>!allowed.includes(x.on)||(!peers&&x.who==='peer')))return error('行动方式已变，请移除或修改失效的变化。')
   if(rows.length)who[type]=rows;else delete who[type]
   dialog.close();done()
  }
 }
 dialog.onclose=()=>dialog.remove()
 draw();dialog.showModal()
}
export function endings(d,p,done){
 const rows=structuredClone(p.endings||[]),box=document.createElement('dialog')
 box.className='assign behavior'
 document.body.append(box)
 function render(){
  box.innerHTML='<h2>'+e(p.name)+'的结局</h2><p>只看本人最终目标和个人数值。从上往下选第一条符合的短句，不改得分。不限条件的结局可放在最后。</p>'+
   rows.map((x,i)=>'<section class="policy" data-finale="'+i+'"><div class="spread"><b>第 '+(i+1)+' 条</b><button data-up="'+i+'" '+(i?'':'disabled')+'>上移</button><button data-cut="'+i+'">移除</button></div>'+
   '<label>目标<select data-key="goal">'+options([['any','不限'],['met','已达成'],['missed','已设目标但未达成']],x.goal)+'</select></label>'+
   (d.meters?.length?'<label>还要看<select data-key="meter">'+options([[-1,'不要求'],...d.meters.map(m=>[m.id,m.name])],x.meter??-1)+'</select></label>':'')+
   (x.meter!=null?'<div class="grid compact"><select aria-label="比较" data-key="op">'+options([['gte','至少'],['lt','低于']],x.op)+'</select><input aria-label="数值" data-key="value" type="number" value="'+x.value+'"></div>':'')+
   '<label>结局标题<input maxlength="80" data-key="title" value="'+e(x.title)+'"></label><label>最后一句<textarea maxlength="320" data-key="text">'+e(x.text)+'</textarea></label></section>').join('')+
   '<button id="newEnding" '+(rows.length>=16?'disabled':'')+'>＋ 加一条结局</button><div class="assignFoot"><div role="alert"></div><div class="row"><button id="cancelEnding">取消</button><button class="primary" id="saveEnding">应用结局</button></div></div>'
 }
 box.oninput=({target:t})=>{
  const key=t.dataset.key
  if(!key)return
  const x=rows[t.closest('[data-finale]').dataset.finale]
  if(key==='meter'){
    if(t.value==='-1'){delete x.meter;delete x.op;delete x.value}
    else Object.assign(x,{meter:+t.value,op:x.op??'gte',value:x.value??1})
    return render()
  }
  x[key]=key==='value'?(t.value===''?null:+t.value):t.value
 }
 box.onclick=({target:t})=>{
  if(t.dataset.cut!=null){rows.splice(+t.dataset.cut,1);render()}
  if(t.dataset.up!=null){const i=+t.dataset.up;rows.splice(i-1,0,rows.splice(i,1)[0]);render()}
  if(t.id==='newEnding'){rows.push({goal:'any',title:'',text:''});render();box.querySelectorAll('[data-key=title]')[rows.length-1].focus()}
  if(t.id==='cancelEnding')box.close()
  if(t.id==='saveEnding'){
    if(rows.some(x=>!x.title.trim()||!x.text.trim()||x.meter!=null&&!Number.isSafeInteger(x.value)))return box.querySelector('[role=alert]').textContent='请补全标题、短句和整数条件。'
    if(rows.length)p.endings=rows;else delete p.endings
    box.close();done()
  }
 }
 box.onclose=()=>box.remove();render();box.showModal()
}
export function delaySheet(d,a,done){
 const box=document.createElement('dialog'),v=a.process||{duration:2,cancel:true,cancelGain:0,meter:-1,minimum:1,failure:0}
 box.className='assign behavior'
 document.body.append(box)
 const num=(k,label,min=-9999)=>'<label>'+label+'<input type="number" id="'+k+'" min="'+min+'" max="9999" value="'+e(v[k])+'"></label>'
 box.innerHTML='<h2>'+e(a.name)+' · 到期复查</h2>'+
 '<p>每位发起人各有一件在办。发起时扣费用，可立即发出行动消息。到期才知道结果，只有成功才计为完成。</p>'+
 num('duration','发起后几步结算',1)+'<p id="timingExample" class="hint"></p>'+
 '<label>到期检查本人的<select id="meter">'+options([[-1,'不检查数值'],...(d.meters||[]).map(x=>[x.id,x.name])],v.meter)+'</select></label>'+
 num('minimum','至少达到')+'<small>可另建一个行动，在「之后怎样」里增加这项数值来补救。私下处境要求也会在到期时一起检查。</small>'+
 '<p>成功时 '+e(d.unit)+' +'+a.gain+'，并执行行动卡上的个人数值变化。</p>'+
 num('failure','失败时增减多少'+e(d.unit))+
 '<label class="inline"><input id="allowCancel" type="checkbox" '+(v.cancel?'checked':'')+'>允许本人取消（占一次行动，到期当天也优先）</label>'+
 num('cancelGain','取消时增减多少'+e(d.unit))+
 '<p>仅限单份、非定向的直接行动。需要先发定向消息，可单独建立一个发送行动。</p>'+
 '<div class="assignFoot"><div role="alert"></div><div class="row"><button id="immediate">改为立即结算</button><button id="quitDelay">返回</button><button id="saveDelay" class="primary">应用复查</button></div></div>'
 const el=k=>box.querySelector('#'+k),value=k=>Number(el(k).value)
 function refresh(){
   const due=1+value('duration')
   el('timingExample').textContent='第 1 步开始办理，第 '+due+' 步末结算。'+(due<=2?'发起后没有空余补救步。':'最迟第 '+(due-1)+' 步补救。')+'按到期步开始时的情况复查。'
   el('minimum').parentElement.hidden=value('meter')===-1
   el('cancelGain').parentElement.hidden=!el('allowCancel').checked
 }
 box.oninput=refresh
 el('quitDelay').onclick=()=>box.close()
 el('immediate').onclick=()=>{delete a.process;box.close();done()}
 el('saveDelay').onclick=()=>{
   const err=msg=>box.querySelector('[role=alert]').textContent=msg
   if(a.directed||a.sizes)return err('请先关闭定向发送，并在份数设置中恢复单份。')
   if([...box.querySelectorAll('input[type=number]')].some(x=>!x.value||!x.checkValidity()))return err('请填写有效的整数。')
   if(value('duration')>=(a.deadline||d.rounds))return err('当前截止步之前无法完成，请缩短等待或延长排期。')
   const cancel=el('allowCancel').checked
   a.process={duration:value('duration'),meter:value('meter'),minimum:value('minimum'),failure:value('failure'),cancel,cancelGain:cancel?value('cancelGain'):0}
   box.close();done()
 }
 box.onclose=()=>box.remove()
 refresh();box.showModal()
}
