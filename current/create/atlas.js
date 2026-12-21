import {heard} from './dialogue.js'
import {esc as e,role} from './model.js'

// Lab's curved paths and Studio's ring / focus filter, using only projected evidence.
const loc=(d,i)=>i===-1?'在途':d.places.find(x=>x.id===i)?.name
const actor=(d,k)=>d.people.find(x=>role(x)===k)?.name||'未公开'
const kinds={dissolve:'取消约定',ask:'请求',yes:'答应',no:'婉拒',hold:'待确认',task:'行动',offer:'报价',take:'接受',pass:'谢绝',finish:'交付',move:'移动',pay:'付款',loan:'申请',agree:'同意授权',deny:'拒绝授权',claim:'领取',withdraw:'撤回',revoke:'撤销'}
const bare=(d,g,t)=>[g.path[t-1]].flat().map(id=>g.frames[t-1].choices.find(o=>o.id===id)).filter(Boolean)
function projected(d,g){
 const rows=[]
 for(let t=1;t<=g.step;t++){
  for(const x of bare(d,g,t))if(x.peer)rows.push({t,from:g.seat,to:x.peer,kind:x.kind,text:'发起 · '+d.actions[x.index].name,layer:'sent'})
  for(const [i,j,k,a,to] of g.frames[t].events){
    if(i!==t-1||k==='contact'||!d.actions[a])continue
    rows.push({t,from:role(d.people[j]),to:to||null,kind:k,text:(to===g.seat?'收到 · ':'旁观 · ')+d.actions[a].name,layer:'seen'})
  }
 }
 return rows.concat(g.disclosed?.messages||[])
}
function diagram(d,rows,focus){
 const nodes=d.people.map(role),n=nodes.length
 const positions=Object.fromEntries(nodes.map((name,i)=>{
  const a=i*2*Math.PI/n-Math.PI/2
  return [name,[165+124*Math.cos(a),128+102*Math.sin(a)]]
 }))
 const edges=new Map()
 for(const row of rows){
  if(!positions[row.from]||!positions[row.to]||row.from===row.to)continue
  const k=row.from+'>'+row.to
  if(!edges.has(k))edges.set(k,[])
  edges.get(k).push(row)
 }
 const curves=[...edges.values()].map(list=>{
   const {from,to}=list[0],[x,y]=positions[from],[u,v]=positions[to]
   const l=Math.hypot(u-x,v-y)||1,dx=(u-x)/l,dy=(v-y)/l
   const hot=focus===from||focus===to
   return '<path d="M '+x+' '+y+' Q '+((x+u)/2-19*dy)+' '+((y+v)/2+19*dx)+' '+(u-28*dx-5*dy)+' '+(v-28*dy+5*dx)+'" fill="none" stroke="#11766b" stroke-width="'+Math.min(4,1+list.length/2)+'" opacity="'+(hot?1:.23)+'" marker-end="url(#atlasTip)"><title>'+e(actor(d,from)+' → '+actor(d,to)+' · '+list.length)+' 条</title></path>'
 }).join('')
 return '<svg viewBox="0 0 330 256" role="group" aria-label="选择一人查看轨迹"><defs><marker id="atlasTip" markerWidth="6" markerHeight="6" viewBox="0 0 10 10" refX="9" refY="5" orient="auto"><path d="M0 0 L10 5 L0 10Z" fill="#11766b"/></marker></defs>'+curves+nodes.map(k=>{
  const [x,y]=positions[k]
  return '<g data-person="'+k+'" tabindex="0" role="button" aria-label="'+e(actor(d,k))+'" transform="translate('+x+' '+y+')"><rect x="-29" y="-19" width="58" height="38" rx="18" fill="'+(focus===k?'#165b55':'#f3e7d0')+'"/><text text-anchor="middle" y="5" font-size="13" fill="'+(focus===k?'white':'#263e39')+'">'+e(actor(d,k).slice(0,4))+'</text></g>'
 }).join('')+'</svg>'
}

function verdict(d,g){
 const end=g.frames.at(-1),facts=[]
 for(let i=1;i<g.frames.length;i++){
   const f=g.frames[i],before=g.frames[i-1]
   const delta=f.score-before.score,notes=new Set()
   for(const r of f.receipts.filter(x=>x.step===i-1))notes.add(actor(d,r.peer)+' · '+d.actions[r.index].name+(r.settled?' 成交':' 未成交'))
   for(const x of bare(d,g,i)){
     const a=d.actions[x.index]
     if(['yes','no','finish'].includes(x.kind)&&a&&(a.reward||a.gain))notes.add('向'+actor(d,x.peer)+kinds[x.kind]+'「'+a.name+'」')
     if(x.kind==='task'&&a?.gain)notes.add(a.name+(f.acks?.[x.index]!=null?(f.acks[x.index]>before.acks[x.index]?' 成功':' 未成功'):''))
   }
   for(const [step,j,k,a,to] of f.events){
     if(step===i-1&&to===g.seat&&['yes','no'].includes(k)&&d.actions[a]?.gain)
       notes.add(d.people[j].name+kinds[k]+'「'+d.actions[a].name+'」')
   }
   if(delta||notes.size)facts.push('<p>第 '+i+' 步　'+e([...notes].join(' · '))+(delta?'　'+e(d.unit)+(delta>0?' +':' ')+delta:'')+'</p>')
 }
 const exchanges=[],reports=[]
 for(let t=1;t<=g.step;t++){
   const messages=g.frames[t].events.filter(([at])=>at===t-1)
   for(const [at,j,k,a,to] of messages){
     const person=d.people[j]
     if(to!==g.seat||!d.actions[a])continue
     if(['yes','no','hold'].includes(k)&&t>=2&&bare(d,g,t-1).some(x=>x.peer===role(person)&&x.kind==='ask'&&x.index===a)){
       const line=heard(d,g.frames[t].events,at,j,k,a)||d.actions[a][k]||kinds[k]
       exchanges.push('我 · '+d.actions[a].name+'　'+person.name+'：「'+line+'」')
     }else if(k==='task')reports.push(person.name+'传来「'+d.actions[a].name+'」。')
   }
   for(const x of bare(d,g,t))if(['yes','no'].includes(x.kind))exchanges.push('我答'+actor(d,x.peer)+'：「'+(d.actions[x.index][x.kind]||d.actions[x.index].name)+'」')
 }
 const orders=[]
 for(const row of g.disclosed?.messages||[]){
    if(row.from!==g.seat||!bare(d,g,row.t).some(x=>['offer','task','ask'].includes(x.kind)))continue
    const picks=bare(d,g,row.t)
    if(picks.some(x=>x.kind==='offer')||picks.some(x=>x.kind==='ask'&&d.actions[x.index]?.gain)){
      const [sent,outcome]=row.text.split(' → ')
      orders.push('<p>'+e('我 · '+sent+' → '+actor(d,row.to)+' · '+(outcome==='读到 '+sent?'已读到':outcome))+'</p>')
    }
 }
 const story=exchanges.slice(-3).map(line=>'<p>'+e(line)+'</p>').join('')
 const last=reports.length?'<p>'+e(reports.slice(-2).join(' '))+'</p>':''
 const status=!end.goal||end.achieved==null?'':end.achieved?'已达成':end.goal&&end.score>0&&end.score<end.goal?'部分完成':'未达成'
 return '<div class="verdict"><strong>'+e(end.ending?.title||'本局记录')+'</strong>'+story+orders.slice(-2).join('')+last+'<p>'+e(end.ending?.text||'')+'</p><b>'+status+(end.goal?'　'+e(d.unit)+' '+end.score+' / '+end.goal:'')+'</b>'+facts.slice(-3).join('')+'</div>'
}

export function atlas(d,g,label){
 const log=projected(d,g)
 const peers=d.people.map(role).filter(k=>k!==g.seat)
 const name=k=>e(actor(d,k))
 const layer=g.mapLayer||'seen'
 const show=log.filter(x=>x.layer===layer)
 const who=peers.includes(g.mapPeer)?g.mapPeer:peers.find(k=>show.some(x=>[x.from,x.to].includes(k)))||peers[0]
 if(!who)return ''
 const route=d.curtain?.includes(Number(who.slice(1)))?g.revealed?.[who]:null
 const activity=g.disclosed?.activity?.[who]
 const timeline=[],crossings=[]
 for(let t=0;t<=g.step;t++){
   const f=g.frames[t],last=g.frames[t-1],here=f.location>=0&&f.present.includes(who)
   const other=here?f.location:route?.[t]
   if(t&&route&&!here&&route[t]>=0&&route[t-1]!==route[t]&&last.location===route[t]&&last.location!==f.location)crossings.push('第 '+t+' 步后，你离开'+e(loc(d,last.location))+'，'+name(who)+'到达这里。')
   const events=show.filter(x=>x.t===t&&(x.from===who||x.to===who))
   const updates=(f.relationEvents||[]).filter(r=>r.peer===who).map(r=>e(d.relations?.find(a=>a.id===r.relation)?.name)+' '+(r.delta>0?'+':'')+r.delta)
   const prior=timeline.at(-1)
   const choices=t?bare(d,g,t):[]
   const my=choices.filter(x=>x.kind!=='idle').map(label).join('、')
   const note=activity?.[t-1]?.map(k=>kinds[k]||k).join('、')
   if(!events.length&&!updates.length&&!my&&!note&&prior&&prior.same===here&&prior.other===other&&last.location===f.location)continue
   const pair=events.map(x=>'<p>'+name(x.from)+' → '+(x.to?name(x.to):'公开观察')+' · '+e(x.text)+'</p>').join('')
   timeline.push({same:here,other,html:'<div class="parallel '+(here?'together':'')+'"><b>'+(t||'初')+'</b><span>'+e(loc(d,f.location))+'<small>'+my+'</small></span><span>'+e(loc(d,other)??'未公开')+'<small>'+e(note||'')+'</small></span>'+pair+(updates.length?'<p>我记下的变化 · '+updates.join('，')+'</p>':'')+(t&&last.active!==false&&last.choices.some(x=>x.kind!=='idle')?'<button data-branch="'+(t-1)+'">只改第 '+t+' 步</button>':'')+'</div>'})
 }
 const layers=[['seen','我收到的'],['sent','我尝试发出'],...(g.disclosed?.messages?.length?[['audit','终局揭晓']]:[])]
 return '<section id="atlas" tabindex="-1">'+verdict(d,g)+'<details '+(g.mapLayer||g.mapPeer?'open':'')+'><summary>展开图解 · '+(d.places.length>1?'我们在哪里相遇':'消息与行动脉络')+'</summary><div class="row">'+layers.map(([k,t])=>'<button data-layer="'+k+'" aria-pressed="'+(k===layer)+'">'+t+'</button>').join('')+'</div>'+
 diagram(d,show,who)+'<small>'+(layer==='seen'?'箭头按可见对象绘制，未指明对象只列在时间线。仅见接触不推断内容。':layer==='sent'?'仅表示提交，不能证明对方收到。':'仅列获得授权的发送与投递。前后两次通信不一定有因果关系。')+' 选名字看两条路线。</small>'+
 '<div class="row">'+peers.map(k=>'<button data-person="'+k+'" aria-pressed="'+(k===who)+'">'+name(k)+'</button>').join('')+'</div>'+
 (crossings.length?'<p class="meet">'+crossings[0]+'</p>':'')+
 '<div class="parallel head"><b>步</b><b>我 · '+name(g.seat)+'</b><b>'+name(who)+'</b></div><div class="flow">'+timeline.map(x=>x.html).join('')+'</div><small>只改一步会保留当步其他选择，随后包括你在内的全员按原角色策略重新决策。步末位置 · 着色表示同地。省略无变化的等待；未授权路线仅列同地记录。</small></details></section>'
}
