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
export function advise(d,frame,picks,planMenu,mode){
 const slot=document.querySelector('#advice')
 if(!slot)return
 const menu=frame.space?planMenu(null,picks,frame.space):null
 const options=[]
 for(const x of frame.choices){
   if(menu&&!menu.next.has(x.id))continue
   const a=['finish','task','yes'].includes(x.kind)?d.actions[x.index]:null
   const gain=a?(x.kind==='yes'?a.reward:a.gain*(x.quantity||1)):0
   options.push({kind:x.kind,id:x.id,cost:x.cost,gain,mission:!!a&&frame.mission===a.id})
 }
 const top=rankOptions(options,frame.goal-frame.score,mode==='save').slice(0,3)
 const buttons=new Map([...document.querySelectorAll('[data-pick]')].map(b=>[b.dataset.pick,b.querySelector('b')?.textContent]))
 const line=(x,i)=>'<li><b>'+e(buttons.get(x.id)||'当前选项')+'</b><small>'+e(d.resource)+' −'+x.cost+' · '+(x.kind==='finish'?'完成已获同意的事':x.mission?'个人任务':x.gain?'顺利时可增加'+e(d.unit)+' '+x.gain:['yes','take','agree'].includes(x.kind)?'回应已收到的请求':x.kind==='ask'?'给对方一次答复的机会':'本席当前可行')+'</small></li>'
 const next=top[0]
 const pick=next&&(menu?planMenu(null,picks.concat(next.id),frame.space).exact:next.id)
 slot.innerHTML='<div class="row">'+[['goal','推进目标'],['save','保留'+e(d.resource)]].map(([id,name])=>'<button data-guideby="'+id+'" aria-pressed="'+(id===mode)+'" class="'+(id===mode?'selected':'')+'">'+name+'</button>').join('')+'</div>'+
 '<small>先看任务和收尾，再按'+(mode==='save'?'单项花费低':'可得进度高')+'排序。同分按菜单顺序。只看当前选项，不预测他人或后续收益。</small>'+
 (next?'<ol>'+top.map(line).join('')+'</ol>':'<p>没有更多可推荐的行动。</p>')+
 (pick?'<button data-do="delegate" class="assist">代打这一步 · '+(picks.length?'已有计划 ＋ ':'')+e(buttons.get(next.id))+'</button>':'')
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
 const stream=new Map()
 for(const row of end.events){
   if(!stream.has(row[0]))stream.set(row[0],[])
   stream.get(row[0]).push(row)
 }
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
 const compare=old?'<div class="contrast"><b>第 '+(old.i+1)+' 步起重选 · 同一开局</b><p>上次　'+e(old.summary)+'</p><p>这次　'+e(summary(d,end))+'</p><small>后续行动可变，展示两次真实结果。</small></div>':''
 return '<section class="after"><small>我的结局　/　'+e(d.people.find(p=>role(p)===g.seat).name)+'</small>'+
 '<h3>'+e(d.title)+'</h3><div class="totals">'+resources(d,end).map(([k,v],i)=>'<span>'+e(k)+'<b>'+startValue(i)+' → '+v+'</b></span>').join('')+'</div>'+compare+
 (d.places.length>1?'<details><summary>这次碰见了谁</summary>'+first.map(([k,t])=>'<p>'+e(k)+' · '+when(t)+'</p>').join('')+'<small>只统计本席可见的同地记录。</small></details>':'')+
 '<details id="timeline"><summary>逐步看收支、来信和回应 · 换个决定</summary>'+decisions+'</details>'+
 '<details><summary>换些开局，照这次的做法再试</summary><p>另抽 8 局，逐步照搬本人的行动与估价，其余角色重新决策。若中途走不通，单列计数。</p><button data-do="sampleMore">照做 8 局</button>'+(d.places.length>1?'<button data-do="routes">只重走路线，看看能遇见谁</button>':'')+'<div id="whatIf" role="status"></div></details>'+
 '<button data-do="portrait">保存本席结局图</button></section>'
 function startValue(i){return resources(d,start)[i][1]}
}
export function checkpoint(d,g,i){
 return {i,summary:summary(d,g.frames.at(-1))}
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
