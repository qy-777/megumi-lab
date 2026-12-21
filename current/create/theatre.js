import {sceneCues,stageChoices} from './scenes.js'
import {heard,book} from './dialogue.js'
import {esc as e,role} from './model.js'
import {pickCue,variant} from './stage.js'
let art={}
export function backdrop(v={}){
 art=v||{}
}
function img(path){
 return typeof path==='string'&&/^assets\/[a-zA-Z0-9_/-]+\.(webp|png|jpe?g)$/i.test(path)?art.images?.[path]||'':''
}
const initials=p=>e(p.name.split('·').at(-1).trim().slice(0,2))
const media=new Map()
function hydrate(box){
 for(const node of box.querySelectorAll('img[data-media]')){
   const url=node.dataset.media
   const hash=url.match(/^\.\/demos\/media\/([a-f0-9]{64})\.webp$/)?.[1]
   if(!hash)continue
   if(!media.has(url)){
     const integrity='sha256-'+btoa(String.fromCharCode(...hash.match(/../g).map(x=>parseInt(x,16))))
     media.set(url,fetch(url,{integrity,mode:'same-origin',redirect:'error'}).then(r=>{
       if(!r.ok)throw Error('插画下载失败')
       return r.blob()
     }).then(blob=>URL.createObjectURL(blob)))
   }
   media.get(url).then(src=>{node.src=src},()=>{
     media.delete(url)
     node.alt='插画未能下载或校验'
   })
 }
}
const image=(s,alt='')=>s?.startsWith('./demos/media/')?'<img data-media="'+e(s)+'" alt="">':s?'<img src="'+e(s)+'" alt="'+e(alt)+'" decoding="async">':''
const badge=(k,text,cls='')=>'<button class="'+cls+'" data-focus="'+e(k)+'" aria-pressed="false">'+text+'</button>'
export function mount(app,d,g){
 const journey=app.querySelector('.journey')
 if(!journey||g.eye||g.screening||g.step===d.rounds)return
 const f=g.frames[g.step],me=d.people.find(p=>role(p)===g.seat),place=d.places.find(x=>x.id===f.location)
 const left=journey.firstElementChild,right=journey.querySelector('#options')
 const box=document.createElement('section')
 box.className='theatre '+(art.theme==='ink'?'ink':'sun')
 const portraits=art.layout==='portraits'
 if(portraits)box.classList.add('portraits')
 box.tabIndex=-1
 const speakers=f.events.filter(([t,,k])=>t===f.turn-1&&k!=='contact')
 const near=d.people.filter(p=>f.present.includes(role(p))&&role(p)!==g.seat)
 const latest=left.querySelector('#latest')
 const pick=(x)=>right.querySelector('[data-pick="'+CSS.escape(x.id)+'"]')
 const nodes=f.choices.filter(x=>pick(x))
 const touched=(x,id)=>{
   const a=d.actions[x.index]
   return !!(x.fees?.['s'+id]||x.kind!=='move'&&a&&(a.spend?.['s'+id]||a.offer?.give===id||a.offer?.get===id||a.pledge?.asset===id))
 }
 const cast=near.map(p=>{
   const who=role(p),i=d.people.indexOf(p)
   const pose=variant(speakers.filter(x=>x[1]===i).at(-1)?.[2])
   const cue=p.cues?.length?pickCue(d,i,p,g.frames.slice(0,g.step),f):null
   const artset=art.people?.[p.id]||{}
   const key=cue?.pose|| (speakers.some(x=>x[1]===i)?pose:'present')
   const src=p.art?.[key]||img(artset[key])||p.art?.present||p.art?.base||p.image||img(artset.present)||img(artset.base)
   const count=!portraits&&nodes.filter(x=>x.peer===who).length
   return badge(who,(src?image(src):'<i>'+initials(p)+'</i>')+'<span>'+e(p.name)+(count?'<strong>'+count+'</strong>':'')+'</span>','figure')
 }).join('')
 const things=(d.stock||[]).map(x=>badge('item'+x.id,image(img(art.items?.[x.id]))+e(x.name)+' <b>'+e(f.inventory['s'+x.id])+'</b>')).join('')
 const moves=nodes.filter(x=>x.kind==='move').map(x=>badge('to'+x.index,'↗ '+e(d.places.find(q=>q.id===x.index)?.name))).join('')
 const remote=d.people.filter(p=>!near.includes(p)&&nodes.some(x=>x.peer===role(p))).map(p=>badge(role(p),'联系 '+e(p.name))).join('')
 const light=Object.entries(art.lighting||{}).findLast(([start,places])=>Number(start)<=g.step&&places?.[f.location])?.[1]
 const bg=place?.image||img(light?.[f.location])||img(art.places?.[f.location])
 const previous=g.frames[g.step-1]
 const meters=d.meters||[]
 const shown=art.activeMeters?meters.filter(x=>f.meters[x.id]||previous?.meters[x.id]):meters.slice(0,3)
 const gauges=shown.map(({name,id})=>{
   const value=f.meters[id],delta=previous?value-previous.meters[id]:0
   if(art.activeMeters&&[0,1].includes(value))return '<span>'+e(name)+(value?' ✓':' · 已取消')+'</span>'
   return '<span>'+e(name)+' <b>'+value+'</b>'+(delta?' ('+(delta>0?'+':'')+delta+')':'')+'</span>'
 }).join('')
 const goal=f.goal>0?'<span>'+e(d.unit)+' <b>'+(f.score>=f.goal?'✓ 已达成':f.score+'/'+f.goal)+'</b></span>':''
 const phases=d.cycle?.phases||[]
 const clock=phases.length===d.rounds?e(phases[g.step].name):phases.length?'第 '+(Math.floor(g.step/phases.length)+1)+e(d.cycle.name)+' · '+e(phases[g.step%phases.length].name):'第 '+(g.step+1)+' / '+d.rounds+' 步'
 const heading=portraits&&me.id===d.seat?'<b>'+e(d.title)+'</b>':
   '<small>'+e(d.title)+'</small><b>'+(portraits?'':'我是')+e(me.name)+'</b>'
 box.innerHTML='<header><div>'+heading+'</div><div>'+clock+'<br>'+e(d.resource)+' '+f.energy+'</div></header>'+
 '<div class="set">'+image(bg)+'<span class="here">'+e(place?.name||'在途中')+' · '+(near.length?near.length+' 人在场':'独处')+'</span><div class="company">'+(cast||'<div class="alone">'+(f.location<0?'正在赶路':'此刻，只有你')+'</div>')+'</div></div>'+
 (gauges?'<div class="gauges">'+gauges+goal+'</div>':'')+
 '<div class="spoken"></div><div class="rack">'+badge('all','全部')+things+remote+moves+'</div><div class="pickTitle" aria-live="polite"></div><div class="acts"></div>'+
 '<details class="drawer"><summary>我的目标、资源与往来记录</summary></details>'
 const spoken=box.querySelector('.spoken')
 const narrative=portraits&&Array.isArray(art.rules)&&!f.space&&!g.tour
 const cues=narrative?sceneCues(d,g,art.rules,art.onceTogether):[]
 const aside=document.createElement('details')
 aside.className='ambient'
 aside.innerHTML='<summary>'+e(art.watchLabel||'周围的动静')+'</summary>'
 if(narrative){
   box.classList.add('novel')
   const time=box.querySelector('header div:last-child')
   time.innerHTML='<time>'+clock+'</time><small>'+e(d.resource)+' '+f.energy+'</small>'
   const active=cues.find(c=>c.replies.length)?.peer
   if(active)box.querySelector('.figure[data-focus="'+CSS.escape(active)+'"]')?.classList.add('talking')
 }
 const docNote=document.createElement('p')
 if(!g.step){const intro=me.opening||d.intro
   docNote.textContent=intro.startsWith('你是'+me.name)?intro.slice(2+me.name.length).replace(/^[，。 、,]+/,''):intro
   spoken.append(docNote)
   if(me.opening&&d.intro&&me.opening!==d.intro){
     const more=document.createElement('details')
     more.innerHTML='<summary>前情</summary>'+e(d.intro)
     spoken.append(more)
   }}
 let when=0
 const say=(who,line,tag='')=>{
   const row=document.createElement('p')
   row.innerHTML='<b>'+e(who)+'</b> '+(tag?'<em>'+e(tag)+'</em> ':'')+e(line)
   if(portraits&&tag)row.classList.add('exchange')
   row.dataset.at=when;spoken.append(row)
 }
 if(!g.step&&me.id===d.seat&&Array.isArray(art.opening)){
   for(const line of art.opening)say(d.people.find(p=>p.id===line.speaker)?.name||'',line.text)
 }
 if(g.step){
   let start=g.step-1
   while(start>0&&(phases[start%phases.length]?.replyOnly||g.frames[start].active===false||g.autos?.[start]==='被动'))start--
   const turns=g.frames.slice(start,g.step)
   if(start>0&&!narrative){
     const prev=g.frames[start-1]
     const sent=[g.path[start-1]].flat().map(id=>prev.choices.find(x=>x.id===id))
       .filter(x=>x?.kind==='task'&&x.peer).map(x=>d.actions[x.index].name)
     if(sent.length){
       when=start*2-1
       say('此前已发',sent.join('、'))
     }
   }
   if(portraits&&turns.every(frame=>frame.location===f.location)){
     // Presence is observed after the actions that led to this frame.
     if(narrative)when=g.step*2
     const before=turns[0].present
     for(const p of d.people){
       const id=role(p),here=f.present.includes(id)
       if(id!==g.seat&&here!==before.includes(id))say(p.name,here?'走了进来。':'离开了。')
     }
   }
   if(portraits&&place&&turns[0].location!==f.location){
     const trace=f.events.findLast(([t,,kind,index])=>{
       const action=d.actions[index]
       return t<start&&kind==='task'&&action?.public&&action.place===f.location
     })
     if(trace){
       const [t,i,,index]=trace
       say(phases[t%phases.length]?.name||'此前',d.people[i].name+' · '+d.actions[index].name)
     }
   }
   const pending=[]
   for(const [offset,prev] of turns.entries()){
     const t=start+offset;when=t*2
     for(const id of [g.path[t]].flat()){
       const x=prev.choices.find(z=>z.id===id)
       const caption=narrative&&g.captions?.[t]
       if(caption){
         const row=document.createElement('p')
         row.textContent=caption
         row.dataset.at=when
         spoken.append(row)
       }
       if(!x||x.kind==='idle')continue
       const a=d.actions[x.index],peer=d.people.find(p=>role(p)===x.peer)
       if(x.kind==='move'){if(!caption)say('我','去'+d.places.find(p=>p.id===x.index)?.name);continue}
       if(!a)continue
       if(x.kind==='dissolve'){say('我','取消了和'+peer.name+'的约定 · '+a.name);continue}
       if(!caption)say('我'+(peer?' → '+peer.name:''),x.kind==='offer'?a.name:(typeof a[['task','ask'].includes(x.kind)?'say':x.kind]==='string'&&a[['task','ask'].includes(x.kind)?'say':x.kind]||a.name))
       if(x.kind==='ask')pending.push({x,t,peer})
     }
   }
   const current=f.events.filter(([t])=>t>=start)
   for(const [t,i,k,a,to] of [...current].sort((a,b)=>Number(b[4]===g.seat)-Number(a[4]===g.seat))){
     when=t*2+1;const sender=d.people[i]
     if(k==='contact')continue
     const action=d.actions[a]
     if(!action)continue
     const line=heard(d,f.events,t,i,k,a)||(typeof action[['task','ask'].includes(k)?'say':k]==='string'&&action[['task','ask'].includes(k)?'say':k])||action.name
     const tag=({yes:book().labels?.yes||'答复',no:book().labels?.no||'答复',hold:'待确认',ask:'邀请'})[k]||''
     if(narrative&&to!==g.seat){
       const row=document.createElement('p')
       row.textContent=sender.name+'　'+line
       aside.append(row)
       continue
     }
     if(portraits&&line.includes('\n')){
       const scene=document.createElement('p')
       scene.className='exchange'
       scene.dataset.at=when
       scene.textContent=line
       spoken.append(scene)
       continue
     }
     say(sender.name+(to&&to!==g.seat?' → '+d.people.find(p=>role(p)===to)?.name:''),line,tag)
   }
   for(const row of [...spoken.children].sort((a,b)=>a.dataset.at-b.dataset.at))spoken.append(row)
   for(const {x,t,peer} of pending)if(!current.some(([n,j,k,a,to])=>n>t&&a===x.index&&role(d.people[j])===x.peer&&to===g.seat&&['yes','no','hold'].includes(k)))say('我',peer.name+' · '+d.actions[x.index].name+'，'+(g.step===t+1||d.actions[x.index].holdSteps>1?'还在等回音。':'这次没等到回音。'))
   const unlocked=nodes.filter(x=>x.kind!=='idle'&&!turns[0].choices.some(y=>y.id===x.id))
   const names=[...new Set(unlocked.filter(x=>x.kind==='task'||x.kind==='ask').map(x=>d.actions[x.index].name))]
   if(!portraits&&!phases[g.step%phases.length]?.replyOnly&&names.length){
     const row=document.createElement('p')
     row.dataset.at=g.step*2
     row.textContent='现在可以 '
     for(const name of names){
       const option=unlocked.find(x=>['task','ask'].includes(x.kind)&&d.actions[x.index].name===name)
       const button=pick(option)
       const jump=document.createElement('button')
       jump.textContent=name+' ↓'
       jump.onclick=()=>{
         focus('all')
         const group=button.closest('details')
         if(group)group.open=true
         button.focus({preventScroll:true})
         button.scrollIntoView({block:'center'})
       }
       row.append(jump)
     }
     spoken.append(row)
   }
   if(current.some(x=>x[2]==='contact')){
     const quiet=document.createElement('details')
     quiet.innerHTML='<summary>旁边还有人说话</summary>'+e([...new Set(current.filter(x=>x[2]==='contact').map(x=>d.people[x[1]].name))].join('、'))+' · 没听清内容'
     if(narrative)aside.append(quiet)
     else spoken.append(quiet)
   }
   if(!portraits&&!spoken.textContent.trim())say('此刻','没有新的消息。')
 }
 for(const n of left.querySelectorAll('.socialCue'))spoken.append(n.cloneNode(true))
 for(const cue of cues){
   if(!cue.text)continue
   const row=document.createElement('p')
   row.className='exchange'
   row.textContent=cue.text
   spoken.append(row)
 }
 const acts=box.querySelector('.acts')
 if(typeof art.credits==='string'){
   const info=document.createElement('details')
   info.innerHTML='<summary>插画与授权</summary><p style="white-space:pre-wrap">'+e(art.credits)+'</p>'
   box.append(info)
 }
 const pilot=left.querySelector('.pilot:has([data-tour])')||right.querySelector('.pilot')
 if(pilot)acts.append(pilot)
 const notice=right.querySelector('.reply-now')
 if(notice){
   if(portraits&&!f.space&&!nodes.some(x=>x.kind==='hold'))notice.textContent='这一步过后，没回的话就错过了。'
   acts.append(notice)
 }
 const chooser=right.querySelector('#basket')
 if(chooser)acts.append(chooser)
 for(const n of [...right.querySelectorAll(':scope>.action,:scope>.family')])acts.append(n)
 const advance=right.querySelector('.hint [data-pick=idle]')?.closest('.hint')
 if(advance)acts.append(advance)
 const extra=right.querySelector('#coach')
 if(extra)acts.append(extra)
 hydrate(box)
 journey.before(box)
 box.querySelector('.drawer').append(left)
 journey.classList.add('extraTools')
 for(const x of nodes){
   const b=pick(x)||box.querySelector('[data-pick="'+CSS.escape(x.id)+'"]')
   const a=d.actions[x.index]
   if(x.kind==='dissolve')continue
   if(x.kind==='idle'){b.textContent='听听周围';continue}
   if(x.kind==='move'){b.textContent='去'+d.places.find(z=>z.id===x.index)?.name;continue}
   if(x.kind==='offer'){b.querySelector('b').textContent=a.name;continue}
   if(!a||x.kind==='move'||!['task','yes','no','ask'].includes(x.kind)||a.process||a.pledge||x.quantity)continue
   const peer=d.people.find(p=>role(p)===x.peer)
   const custom=['ask','task'].includes(x.kind)&&Array.isArray(art.labels)&&art.labels.find(l=>l.action===a.id&&(l.target===undefined||l.target===peer?.id))
   const line=custom?.label||a[['ask','task'].includes(x.kind)?'say':x.kind]
   const title=({yes:book().labels?.yes||'答复',no:book().labels?.no||'答复'})[x.kind]||a.name
   b.innerHTML='<small>'+e((peer?peer.name+' · ':'')+title)+'</small><b>'+e(line||a.name)+'</b>'
 }
 for(const family of box.querySelectorAll('.family')){
   const head=family.querySelector('summary')
   head.textContent=head.textContent.replace(/^(办理|发起|回应) · /,'').replace(/　选择对象.*$/,'')
   if(!f.space)family.querySelector(':scope>small')?.remove()
 }
 if(narrative&&aside.children.length>1)spoken.append(aside)
 for(const pact of f.agreements||[]){
   const peer=d.people.find(p=>role(p)===pact.peer)
   const action=d.actions.find(a=>a.id===pact.action)
   if(!action||!peer)continue
   const prev=previous?.agreements?.find(x=>x.peer===pact.peer&&x.action===pact.action)
   if(pact.active||prev?.active){
     const note=document.createElement('small')
     note.textContent=peer.name+' · '+action.name+' · '+(pact.active?'约好了':'约定已取消')
     spoken.append(note)
   }
 }
 const arrange=narrative?stageChoices(box,d,g,nodes,cues):null
 const focus=k=>{
   box.querySelectorAll('[data-focus]').forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.focus===k)))
   const match=x=>k==='all'||x.peer===k||(k.startsWith('item')&&touched(x,+k.slice(4)))||(k.startsWith('to')&&x.kind==='move'&&x.index===+k.slice(2))
   let count=0
   for(const x of nodes){
     const btn=box.querySelector('[data-pick="'+CSS.escape(x.id)+'"]')||pick(x)
     btn.hidden=!match(x)
     if(!btn.hidden)count++
   }
   box.querySelectorAll('.family').forEach(node=>{node.hidden=!node.querySelector('[data-pick]:not([hidden])');node.open=k!=='all'&&!node.hidden})
   arrange?.(k)
   const target=d.people.find(p=>role(p)===k)
   const desc=target?'与'+target.name+'有关的行动':k.startsWith('item')?'与此物品有关的行动':k.startsWith('to')?'确认前往':k==='all'&&portraits?'':k==='all'&&count>=7&&near.some(p=>nodes.some(x=>x.peer===role(p)))?'点人物筛选行动，点「全部」还原':'接下来'
   box.querySelector('.pickTitle').textContent=(count?desc+(f.space?' · 选好一起提交':''):'暂时没有相关行动，点「全部」返回')
 }
 box.addEventListener('click',ev=>{
   const hit=ev.target.closest('[data-focus]')
   if(hit){
     focus(hit.getAttribute('aria-pressed')==='true'?'all':hit.dataset.focus)
     const title=box.querySelector(narrative?'.conversation':'.pickTitle')
     if(title.getBoundingClientRect().top>innerHeight*.43)scrollBy({top:title.getBoundingClientRect().top-innerHeight*.32,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})
   }
 })
 focus('all')
 const morning=art.morning
 if(narrative&&morning&&g.step===morning.turn&&!g.fork){
   const promises=(f.agreements||[]).filter(x=>x.active&&art.reunion?.actions?.includes(x.action))
   const met=f.location===morning.place&&near.find(p=>promises.some(x=>x.peer===role(p)))
   const present=met||near[0]
   const line=met?morning.together:promises.length?morning.missed:present?morning.company:morning.alone
   const panel=document.createElement('section')
   panel.className='dawn'
   const voice=key=>present&&morning[key]?.[present.id]?'<p>'+e(present.name)+'　'+e(morning[key][present.id])+'</p>':''
   const answer=photo=>{
     g.reviewMorning=false
     g.morning={photo,turn:g.step,peer:present?.id}
     panel.innerHTML='<p>'+e(photo?morning.taken:morning.skipped)+'</p>'+voice(photo?'afterPhoto':'afterSkip')
   }
   if(g.morning&&!g.reviewMorning)answer(g.morning.photo)
   else{
     panel.innerHTML='<p>'+e(line)+'</p>'+voice('voices')
     for(const photo of [true,false]){
       const b=document.createElement('button')
       b.dataset.photo=String(photo)
       b.textContent=photo?morning.photo:morning.skip
       b.onclick=()=>answer(photo)
       panel.append(b)
     }
   }
   spoken.after(panel)
 }
 const alarm=art.alarm
 if(alarm&&g.step===alarm.at&&!g.fork&&!g.tour&&!f.space&&Array.isArray(alarm.choices)){
   const panel=document.createElement('section')
   panel.className='wake'
   panel.innerHTML='<b>闹钟定在几点？</b><small>闹钟响前自动等待，有人等你答复时会提前醒来。</small>'
   for(const c of alarm.choices){
     if(!Number.isInteger(c.wake)||c.wake<g.step||c.wake>=d.rounds)continue
     const button=document.createElement('button')
     button.textContent=c.label
     button.dataset.wake=c.wake
     panel.append(button)
   }
   if(panel.querySelector('button')){
     for(const child of box.children)if(!child.matches('header'))child.inert=true
     box.append(panel)
   }
 }
}

export function closing(d,g){
 if(!Array.isArray(art.roll)||g.eye||g.screening)return ''
 const choice=g.morning
 const shot=choice&&art.morning?(choice.photo?art.morning.photoTail:art.morning.skipTail):''
 return '<section class="dawn">'+[shot,...art.roll].filter(Boolean).map(line=>'<p>'+e(line)+'</p>').join('')+'</section>'
}

export function reunion(d,g){
 const rule=art.reunion
 if(!Array.isArray(rule?.actions)||!Array.isArray(rule.meters)||g.eye||g.screening)return ''
 const place=d.places.find(p=>p.id===rule.place)
 if(!place)return ''
 if(g.frames[g.step].agreements){
   const lines=[]
   for(const pact of g.frames[g.step].agreements){
     if(!rule.actions.includes(pact.action))continue
     const peer=d.people.find(p=>role(p)===pact.peer)
     const met=g.frames.findIndex((f,t)=>t>=rule.from&&g.autos?.[t]!=='熟睡'&&f.location===rule.place&&f.present.includes(pact.peer)&&f.agreements?.some(x=>x.active&&x.peer===pact.peer&&x.action===pact.action))
     const phases=d.cycle?.phases
     const step=phases?.[met]?.replyOnly?met-1:met
     const when=phases?.[step]?.name||('第 '+(step+1)+' 步')
     const outcome=met>=0?when+' 在'+place.name+'碰面'+(step>rule.from?'，比约好的时间晚':''):pact.active?'约好了，没在'+place.name+'碰面':'约定已取消'
     lines.push(peer.name+' · '+outcome)
   }
   return lines.length?'<p>'+lines.map(e).join('<br>')+'</p>':''
 }
 const accepted=new Map(),met=new Map()
 const record=(index,peer)=>{
   const i=rule.actions.indexOf(d.actions[index]?.id)
   if(i>=0&&peer!==g.seat)accepted.set(peer,rule.meters[i])
 }
 for(let t=0;t<g.step;t++){
   const before=g.frames[t],after=g.frames[t+1]
   for(const id of [g.path[t]].flat()){
     const choice=before.choices.find(x=>x.id===id)
     if(choice?.kind==='yes')record(choice.index,choice.peer)
   }
   for(const [time,sender,kind,index,to] of after.events){
     if(time===t&&kind==='yes'&&to===g.seat)record(index,role(d.people[sender]))
   }
   if(t+1<rule.from||after.location!==rule.place||g.autos?.[t+1]==='熟睡')continue
   for(const [peer,meter] of accepted){
     if(after.meters[meter]>0&&after.present.includes(peer)&&!met.has(peer))met.set(peer,t+1)
   }
 }
 const lines=[]
 for(const person of d.people){
   const peer=role(person),time=met.get(peer)
   if(!accepted.has(peer))continue
   if(time!==undefined){
     let slot=time
     while(slot>rule.from&&d.cycle?.phases[slot]?.replyOnly)slot--
     const when=d.cycle?.phases[slot]?.name||'结束时'
     lines.push(person.name+' · '+when+' 在'+place.name+'碰面'+(slot>rule.from?'，比约好的时间晚':''))
   }
   else if(g.frames[g.step].meters[accepted.get(peer)]>0)lines.push(person.name+' · 约好了，没在'+place.name+'碰面')
 }
 return '<p><b>赴约记录</b><br>'+(lines.map(e).join('<br>')||'没有仍然有效的约定。')+'</p>'
}
