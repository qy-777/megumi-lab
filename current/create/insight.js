import {atlas} from './atlas.js'
import {goalText} from './preferences.js'
import {esc as e,role} from './model.js'

// Only the public quote on a currently enabled button can enter the ranker.
export function rankOptions(options, goal, thrift=false){
 const merit=x=>[+(x.mission && x.kind==='task'),+(x.kind==='finish'),thrift?-x.cost:x.gain,
   +['yes','take','agree'].includes(x.kind),+['ask','offer','loan'].includes(x.kind),thrift?x.gain:-x.cost]
 return options.filter(x=>x.kind!=='idle').map(x=>({...x,gain:goal>0?Math.min(x.gain,goal):x.gain}))
  .sort((a,b)=>{
    const rhs=merit(b)
    return merit(a).map((s,i)=>rhs[i]-s).find(v=>v)||0
  })
}
export function advise(d,frame,picks,planMenu,game){
 const slot=document.querySelector('#advice')
 if(!slot||game.eye)return
 const p=d.people.find(x=>role(x)===game.seat),profile=game.personal||p
 const mode=game.guidance||''
 const menu=frame.space?planMenu(null,picks,frame.space):null
 const options=frame.choices.filter(x=>!menu||menu.next.has(x.id))
 const labels=new Map([...document.querySelectorAll('[data-pick]')].map(b=>[b.dataset.pick,b.querySelector('b')?.textContent]))
 const value=x=>frame.estimates?.[x.id]
 const ranked=options.filter(x=>x.kind!=='idle'&&value(x)!=null&&value(x)>0).sort((a,b)=>value(b)-value(a))
 const cheap=options.filter(x=>x.kind!=='idle').sort((a,b)=>a.cost-b.cost)
 const top=mode==='utility'?ranked:mode==='save'?cheap:mode==='reply'?cheap.filter(x=>x.kind==='yes'):[]
 const next=top[0],pick=next&&(menu?planMenu(null,picks.concat(next.id),frame.space).exact:next.id)
 const title=x=>e(labels.get(x.id)||'等待')
 const row=x=>'<li><b>'+title(x)+'</b> · '+e(d.resource)+' −'+x.cost+' · '+(value(x)==null?'未估值':'预计变化 '+value(x))+'</li>'
 slot.innerHTML='<p>帮 '+e(p.name)+' · '+e(goalText(d,p,profile))+'</p><button data-personal="1">修改本局偏好与预测</button>'+
  (!picks.length?'<button data-do="policyStep" class="assist">按'+e(p.name)+'的原策略代打本步 · '+(p.strategy==='plan'?'多步规划':p.strategy==='utility'?'本人估值':'规则与默认行为')+'</button>':'')+
  '<p>另外委托一项 · 不替换角色原策略</p><div class="row">'+[['utility','按正向估值'],['save','非等待中最省'+d.resource],['reply','明确同意请求']].map(([id,t])=>'<button data-guideby="'+id+'" class="'+(mode===id?'selected':'')+'">'+e(t)+'</button>').join('')+'</div>'+
  '<small>作者预测不是收据，硬成本已计入估值。单项建议同分按菜单顺序，自动角色同分可抽取。长期结果未知。</small>'+
  (!mode?'先选一条命名规则才可委托。':!next?'没有符合此规则的建议，请自己决定。':'')+
  '<ol>'+top.slice(0,3).map(row).join('')+'</ol>'+
  '<details><summary>为什么没选其他行动？</summary>'+options.map(row).join('')+'</details>'+
  (pick?'<button data-do="delegate" class="assist">为'+e(p.name)+'代打一步 · '+(picks.length?'已有计划 ＋ ':'')+title(next)+'</button>':'')
 return pick
}
const tally=f=>f.achieved===null?'自由体验':f.achieved?'达成目标':'未达目标'
function resources(d,f){
 const rows=[[d.unit,f.score],[d.resource,f.energy]]
 for(const q of d.stock||[])rows.push([q.name,f.inventory['s'+q.id]])
 for(const m of d.meters||[])if(f.meters)rows.push([m.name,f.meters[m.id]])
 return rows
}
function meeting(d,fs,seat){
 const seen=new Map()
 for(let i=0;i<fs.length;i++){
   for(const id of fs[i].present)if(!seen.has(id))seen.set(id,i)
 }
 return d.people.filter(p=>role(p)!==seat).map(p=>[p.name,seen.get(role(p))])
}
const when=i=>i===undefined?'未记录到同地':i===0?'开场就同地':'第 '+i+' 步后同地'
const summary=(d,f)=>(f.ending?.title||tally(f))+' · '+resources(d,f).map(r=>r.join(' ')).join(' / ')
export function recap(d,g,label,message){
 if(g.eye||!g.verified||g.step!==d.rounds)return ''
 const end=g.frames.at(-1),start=g.frames[0],old=g.origin
 const person=d.people.find(p=>role(p)===g.seat)
 const goal=end.utility==null?'':'<p>本人结果 · '+e(goalText(d,person,g.personal||person))+'　'+(end.utility==null?'':'实际效用 '+start.utility+' → '+end.utility)+(g.personal?'（本局偏好重评）':'')+'</p>'
 const stream=new Map()
 for(const row of end.events){
   if(!stream.has(row[0]))stream.set(row[0],[])
   stream.get(row[0]).push(row)
 }
 const routes=Object.entries(g.revealed||{}).filter(([k])=>d.curtain?.includes(Number(k.slice(1)))).map(([k,path])=>{
   const stops=path.flatMap((id,i)=>i&&path[i-1]===id?[]:[(i?'第 '+i+' 步后':'开场')+' · '+e(d.places.find(p=>p.id===id)?.name||'在途中')])
   return '<p><b>'+e(d.people.find(p=>role(p)===k)?.name)+'</b> '+stops.join(' → ')+'</p>'
 })
 const first=meeting(d,g.frames,g.seat)
 const decisions=g.path.map((pick,i)=>{
   const f=g.frames[i],next=g.frames[i+1],prior=resources(d,f)
   const action=[pick].flat().map(id=>f.choices.find(c=>c.id===id)).filter(Boolean)
   const delta=resources(d,next).flatMap(([k,v],j)=>prior[j][1]===v?[]:[e(k)+' '+prior[j][1]+' → '+v])
   for(const [idx,r] of Object.entries(next.processes||{})){
     const prev=f.processes?.[idx]
     if(!prev)continue
     if(!prev.due&&r.due)delta.push(e(d.actions[idx].name)+' · 第 '+r.due+' 步复查')
     for(const [k,t] of Object.entries({success:'复查通过',failure:'复查失败',cancel:'取消'}))
       if(r[k]>prev[k])delta.push(e(d.actions[idx].name)+' · '+t)
   }
   const events=(stream.get(i)||[]).map(message).join('')
   const control=f.active!==false&&f.choices.some(x=>x.kind!=='idle')
   return '<details class="beat"><summary>'+(i+1)+'　'+(g.autos?.[i]?'代打 · ':'')+(action.map(label).join(' ＋ ')||'等待下一阶段')+
     '<small>'+(delta.join('　')||'账面无净变化')+(events?'　有新动静':'')+'</small></summary>'+events+
     (control?'<button data-branch="'+i+'">从这里改选</button>':'')+'</details>'
 }).join('')
 const compare=old?.trace?'<div class="contrast"><p>'+e(old.title)+' → '+e(end.ending?.title||'本局记录')+'</p><small>当拍其他人保留原选择，之后全员重新决策。</small></div>':old?'<div class="contrast"><b>第 '+(old.i+1)+' 步起重选 · 同一开局</b><p>上次　'+e(old.summary)+'</p><p>这次　'+e(summary(d,end))+'</p><small>当步其他人保留原行动，随后你和其他人都按原角色策略重新决策，展示两次真实结果。</small></div>':''
 return '<section class="after"><small>我的结局　/　'+e(d.people.find(p=>role(p)===g.seat).name)+'</small>'+
 '<h3>'+e(d.title)+'</h3><div class="totals">'+resources(d,end).map(([k,v],i)=>'<span>'+e(k)+'<b>'+startValue(i)+' → '+v+'</b></span>').join('')+'</div>'+goal+compare+atlas(d,g,label)+
 (routes.length?'<details><summary>你不在时，他们去了哪里 · 终局授权</summary>'+routes.join('')+'<small>只揭晓地点，不推断动机或私下谈话。</small></details>':'')+
 (d.places.length>1?'<details><summary>这次碰见了谁</summary>'+first.map(([k,t])=>'<p>'+e(k)+' · '+when(t)+'</p>').join('')+'<small>只统计本席可见的同地记录。</small></details>':'')+
 '<details id="timeline"><summary>逐步看收支、来信和回应 · 换个决定</summary>'+decisions+'</details>'+
 '<details><summary>换些开局，照这次的做法再试</summary><p>另抽 8 局，逐步照搬本人的行动与估价，其余角色重新决策。若中途走不通，单列计数。</p><button data-do="sampleMore">照做 8 局</button>'+(d.places.length>1?'<button data-do="routes">只重走路线，看看能遇见谁</button>':'')+'<div id="whatIf" role="status"></div></details>'+
 '<button data-do="portrait">保存本席结局图</button></section>'
 function startValue(i){return resources(d,start)[i][1]}
}
export function checkpoint(d,g,i){
 return {i,title:g.frames.at(-1).ending?.title||'本局记录',summary:summary(d,g.frames.at(-1))}
}
export function compareRuns(d,runs){
 const valid=runs.filter(r=>r.verified),blocked=runs.length-valid.length
 const lines=['独立开局 '+runs.length+' 局 · 原计划走完 '+valid.length+' 局，无法照做 '+blocked+' 局']
 if(valid.length){
   const scored=valid.filter(r=>r.frames.at(-1).achieved!=null)
   if(scored.length)lines.push('达标 '+scored.filter(r=>r.frames.at(-1).achieved).length+' / '+scored.length+' 个有效结局')
   const meetings=valid.map(r=>meeting(d,r.frames,r.seat))
   if(d.places.length>1)meetings[0].forEach(([name],i)=>lines.push('遇见'+name+'　'+meetings.filter(row=>row[i][1]!=null).length+' / '+valid.length))
   const values=valid.map(r=>r.frames.at(-1).score)
   lines.push(d.unit+'范围 '+Math.min(...values)+' – '+Math.max(...values))
 }
 return lines.join('\n')+'\n未记录同地不代表没联系。小样本只描述这套规则，未完成的开局不计入结局统计。\n开局号 '+runs.map(r=>r.seed).join('、')
}

export function poster(d,g){
 const c=document.createElement('canvas')
 c.width=900;c.height=1160
 const ctx=c.getContext('2d')
 const ink='#153c3e',paper='#faf4df',gold='#f6be60'
 ctx.fillStyle=ink;ctx.fillRect(0,0,900,1160)
 ctx.fillStyle=paper;ctx.fillRect(45,275,810,780)
 const line=(text,y,size,color=ink)=>{
   ctx.fillStyle=color;ctx.font='600 '+size+'px system-ui,sans-serif'
   let t=text
   while(ctx.measureText(t).width>724)t=[...t].slice(0,-1).join('')
   ctx.fillText(t+(t!==text?'…':''),80,y)
 }
 const last=g.frames.at(-1)
 line('MEGUMI    /    本席复盘',103,28,gold)
 line(d.title,207,65,paper)
 line(d.people.find(p=>role(p)===g.seat).name+'   ·   '+d.rounds+' 步',367,30)
 line(last.ending?.title||tally(last),458,50)
 resources(d,last).slice(0,5).forEach(([name,v],i)=>line(name+'　'+resources(d,g.frames[0])[i][1]+' → '+v,553+i*76,34))
 line('代打 '+(g.autos||[]).filter(Boolean).length+' 步　·　'+tally(last),987,30)
 line('MEGUMI LAB     /     '+new URL('.',location.href).host,1120,24,paper)
 c.toBlob(blob=>{
   if(!blob)return
   const a=document.createElement('a')
   a.href=URL.createObjectURL(blob);a.download='MEGUMI.png';a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 })
}
