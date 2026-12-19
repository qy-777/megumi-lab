import {esc as e} from './model.js'
const kinds={ask:'请求',yes:'答应',no:'拒绝',hold:'待确认',finish:'收尾',task:'行动',offer:'报价',take:'接受报价',pass:'谢绝报价'}
let script={lines:[]}
export function book(){return script}
export function setBook(d,source){
 const rows=source?.lines??[]
 if(!Array.isArray(rows)||rows.length>1000)throw Error('台词应为 lines 数组，最多 1000 组')
 const used=new Set()
 const stage=source?.stage
 if(stage){
  if(typeof stage!=='object'||Array.isArray(stage)||Object.values(stage.images||{}).some(x=>typeof x!=='string'||!/^data:image\/(png|webp);base64,[A-Za-z0-9+/]+=*$/.test(x)))throw Error('舞台只接受内嵌 PNG/WebP 图片')
 }
 const labels=source?.labels
 if(labels&&Object.entries(labels).some(([k,v])=>!['yes','no'].includes(k)||typeof v!=='string'||v.length>12))throw Error('请检查答复标签')
 script={stage,labels,lines:rows.map(({speaker,action,kind,texts},i)=>{
   const key=[speaker,action,kind].join('/')
   if(!d.people.some(x=>x.id===speaker)||!d.actions.some(a=>a.id===action)||!Object.hasOwn(kinds,kind)||
      used.has(key)||!Array.isArray(texts)||!texts.length||texts.length>32||texts.some(t=>typeof t!=='string'||!t.trim()||t.length>250))throw Error('台词 lines.'+i+' 请检查人物、行动、类型、重复项及长度')
   used.add(key)
   return {speaker,action,kind,texts}
 })}
}
export function heard(d,events,t,i,k,index){
 if(k==='contact')return
 const row=script.lines.find(r=>r.speaker===d.people[i]?.id&&r.action===d.actions[index]?.id&&r.kind===k)
 if(!row)return
 const prior=events.filter(([step,j,kind,a])=>step<t&&j===i&&kind===k&&a===index)
 return row.texts[prior.length%row.texts.length]
}
export function dialoguePanel(app,d,touch){
 const host=document.createElement('details')
 host.className='panel'
 const opts=rows=>rows.map(x=>'<option value="'+x.id+'">'+e(x.name)+'</option>').join('')
 host.innerHTML='<summary>对白 · 按本人听到的内容换句</summary><p>选一个人及一种收到的消息，每行一句，按此前收到的次数轮换。只见往来不会触发。单独下载台词文件，工程和模块 ZIP 不含台词。</p><div class="grid"><label>谁说<select id="voice">'+opts(d.people)+'</select></label><label>收到的行动<select id="verb">'+opts(d.actions)+'</select></label><label>收到的内容<select id="speech">'+Object.entries(kinds).map(([k,t])=>'<option value="'+k+'">'+t+'</option>').join('')+'</select></label></div><textarea rows="3" style="width:100%" placeholder="每行一句，清空再应用可删除"></textarea><div class="row"><button id="applyLine">应用这组</button><button id="saveLine">下载 dialogue.json</button><label>载入台词<input type="file" accept=".json"></label></div><p role="status"></p>'
 app.prepend(host)
 const $=s=>host.querySelector(s),note=$('[role=status]'),area=$('textarea')
 const match=x=>x.speaker===+$('#voice').value&&x.action===+$('#verb').value&&x.kind===$('#speech').value
 function show(){area.value=script.lines.find(match)?.texts.join('\n')||'';note.textContent='当前 '+script.lines.length+' 组，未配置时使用原文。'}
 show()
 host.querySelectorAll('select').forEach(el=>el.onchange=show)
 $('#applyLine').onclick=()=>{
   const lines=script.lines.filter(x=>!match(x))
   if(area.value.trim())lines.push({speaker:+$('#voice').value,action:+$('#verb').value,kind:$('#speech').value,texts:area.value.split('\n').map(x=>x.trim()).filter(Boolean)})
   try{setBook(d,{lines,stage:script.stage,labels:script.labels});touch();show()}catch(err){note.textContent=err.message}
 }
 $('input').onchange=async ev=>{
   try{
     const f=ev.target.files[0];if(!f||f.size>2**20)throw Error('台词文件限 1 MiB')
     const v=JSON.parse(await f.text());if(!Array.isArray(v.lines))throw Error('缺少 lines')
     setBook(d,{...v,stage:script.stage});touch();show()
   }catch(err){note.textContent=err.message}
 }
 $('#saveLine').onclick=()=>{
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([JSON.stringify({lines:script.lines,labels:script.labels},null,2)],{type:'application/json'}))
   a.download='dialogue.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
}
