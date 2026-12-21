import {role} from './model.js'
import {heard} from './dialogue.js'

// Derive cues exclusively from the current seat's prefix, including after rewinds.
export function sceneCues(d,g,rules=[],onceTogether=[]){
 const {step,seat,frames,path}=g,now=frames[step]
 const phases=d.cycle?.phases||[]
 const active=t=>frames[t].active!==false&&!phases[t%phases.length]?.replyOnly&&g.autos?.[t]!=='被动'
 const inputs=[]
 const add=(t,event,speaker,action,target,line)=>{
   const peer=speaker===seat?target:speaker
   if(target&&speaker!==seat&&target!==seat)return
   inputs.push({t,event,speaker,action,target,line,peer})
 }
 for(let t=0;t<step;t++){
   const before=frames[t],after=frames[t+1]
   for(const id of [path[t]].flat()){
     const x=before.choices.find(x=>x.id===id)
     if(!x||!['yes','no','ask','task'].includes(x.kind))continue
     const a=d.actions[x.index]
     add(t,x.kind,seat,a.id,x.peer,a[['ask','task'].includes(x.kind)?'say':x.kind])
   }
   for(const [time,i,k,index,to] of now.events){
     if(time!==t||k==='contact'||role(d.people[i])===seat)continue
     const a=d.actions[index]
     if(a)add(t,k,role(d.people[i]),a.id,to,heard(d,now.events,t,i,k,index)||a[['ask','task'].includes(k)?'say':k])
   }
   for(const p of d.people){
     const id=role(p),here=after.present.includes(id)
     if(id!==seat&&before.present.includes(id)!==here)add(t,here?'arrive':'leave',id)
   }
 }
 // A presentation filter for one continuous encounter. The SDK menu stays intact.
 const result=[]
 for(const x of now.choices){
   if(!['task','ask'].includes(x.kind)||!x.peer)continue
   const action=d.actions[x.index].id
   if(!onceTogether.includes(action))continue
   const prior=inputs.findLast(ev=>ev.peer===x.peer&&ev.action===action&&ev.event===x.kind)
   if(prior&&frames.slice(prior.t,step+1).every(frame=>frame.present.includes(x.peer)&&frame.location===now.location))
     result.push({peer:x.peer,hidden:[x],suggestions:[],replies:[]})
 }
 for(const rule of rules){
   const matches=inputs.filter(x=>x.event===rule.event&&
     (rule.speaker==null||x.speaker==='r'+rule.speaker)&&
     (rule.target==null||x.target==='r'+rule.target)&&
     (rule.action==null||x.action===rule.action)&&
     (!rule.whenText||x.line?.includes(rule.whenText)))
   const last=matches.at(-1)
   if(!last)continue
   const {peer,t}=last
   const elapsed=frames.slice(t+1,step).filter((_,i)=>active(t+1+i)).length
   if(elapsed!==(rule.delay||0))continue
   if(rule.together&&frames.slice(t+1,step+1).some(frame=>!frame.present.includes(peer)))continue
   // A fresh exchange outranks a delayed ambient beat involving the same peer.
   const resumed=elapsed>0&&inputs.some(x=>x.peer===peer&&x.t>t&&x.target&&x.speaker!==seat)
   const text=!resumed&&rule.texts?.[(matches.length-1)%rule.texts.length]
   const choices=now.choices.filter(x=>x.peer===peer&&['ask','task'].includes(x.kind)||x.kind==='task'&&!x.peer)
   const suggestions=choices.filter(x=>rule.suggest?.includes(d.actions[x.index].id))
   const hidden=choices.filter(x=>rule.hide?.includes(d.actions[x.index].id))
   const replies=[]
   for(const r of rule.replies||[]){
     const x=typeof r.use==='number'?choices.find(x=>d.actions[x.index].id===r.use):
       now.choices.find(x=>x.kind==='move'&&r.use==='move:'+x.index)
     if(x)replies.push({...r,id:x.id})
   }
   result.push({t,peer,text,suggestions,hidden,replies})
 }
 return result.reverse()
}

// Keep the native choice buttons (and their SDK identifiers) as the source of
// truth. A line of dialogue can offer an alternate caption for a legal input.
export function stageChoices(box,d,g,nodes,cues){
 const acts=box.querySelector('.acts'),drawer=box.querySelector('.drawer')
 const choices=new Map(nodes.map(x=>[x.id,acts.querySelector('[data-pick="'+CSS.escape(x.id)+'"]')]))
 const responses=document.createElement('div')
 responses.className='responses'
 const more=document.createElement('details')
 more.className='otherActions'
 more.innerHTML='<summary>还可以做什么</summary>'
 const context=document.createElement('div')
 context.className='conversation'
 const tools=box.parentElement.querySelector('.playbar')
 const pilot=acts.querySelector('.pilot')
 if(tools)drawer.querySelector('summary').after(tools)
 if(pilot&&!g.tour)drawer.append(pilot)
 const coach=acts.querySelector('#coach')
 if(coach)drawer.append(coach)
 drawer.querySelector('summary').textContent='换人、重来、托管与记录'
 const history=box.parentElement.querySelector('.extraTools')
 if(history)drawer.append(history)
 const rack=box.querySelector('.rack')
 const title=box.querySelector('.pickTitle')
 acts.prepend(responses,context)
 acts.append(rack,title,more)
 for(const group of acts.querySelectorAll('.family'))group.remove()
 const selected=cues.find(c=>c.replies.length||c.suggestions.length)?.peer
 const update=key=>{
   context.replaceChildren()
   const offered=new Set(),preferred=new Set(),hidden=new Set(cues.flatMap(c=>c.hidden.map(x=>x.id)))
   for(const cue of cues){
     if(key!=='all'&&key!==cue.peer)continue
     for(const x of cue.suggestions)preferred.add(x.id)
     for(const r of cue.replies){
       const native=choices.get(r.id)
       if(!native||offered.has(r.id)||hidden.has(r.id))continue
       const b=document.createElement('button')
       b.className='answer'
       b.textContent=r.label
       b.dataset.reply=r.id
       b.dataset.line=r.text||''
       context.append(b)
       offered.add(r.id)
     }
   }
   const active=key==='all'?selected:key
   const others=[]
   let foreground=0
   for(const x of nodes){
     const b=choices.get(x.id)
     if(!b)continue
     if(['yes','no','hold'].includes(x.kind)){
       b.hidden=false
       responses.append(b)
       continue
     }
     if(hidden.has(x.id)||b.hidden&&x.kind!=='idle')continue
     if(x.kind==='move'&&key==='all')continue
     if(preferred.has(x.id)&&!offered.has(x.id)){
       context.append(b)
       continue
     }
     if(x.kind==='idle'){
       b.hidden=false
       b.textContent='先不说话'
       context.append(b)
       continue
     }
     if(!offered.has(x.id)&&(key!=='all'||!offered.size&&foreground<2&&(!active||x.peer===active))){
       context.append(b)
       foreground++
     }else if(!offered.has(x.id))others.push(b)
   }
   for(const b of others)more.append(b)
   more.hidden=others.length===0
   more.open=false
   context.before(title)
 }
 // A hidden holder retains every native option so filters and rewinds can
 // always restore it, even when no route is currently in focus.
 const holder=document.createElement('div')
 holder.hidden=true
 acts.append(holder)
 for(const b of choices.values())if(b)holder.append(b)
 return key=>{
   for(const b of choices.values())if(b)holder.append(b)
   update(key)
 }
}
