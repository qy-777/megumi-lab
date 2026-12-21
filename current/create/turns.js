// Only the chosen seat's observed frames, never author audit rows.
import {esc as e,role} from './model.js'
import {heard} from './dialogue.js'
const name=(d,k)=>d.people.find(p=>role(p)===k)?.name||''
const picks=(g,i)=>[g.path[i]].flat().map(id=>g.frames[i].choices.find(x=>x.id===id)).filter(Boolean)
const title=(d,x)=>x.kind==='idle'?'暂不行动':x.kind==='move'?'去'+d.places.find(p=>p.id===x.index)?.name:
 (x.peer?name(d,x.peer)+' · ':'')+(['yes','no'].includes(x.kind)?'回应「'+(d.actions[x.index][x.kind]||d.actions[x.index].name)+'」':({take:'接受 ',pass:'谢绝 ',hold:'待定 '}[x.kind]||'')+(d.actions[x.index]?.name||x.kind))
function observed(d,g,i){
 const f=g.frames[i+1],messages=f.events.filter(r=>r[0]===i&&r[2]!=='contact'&&d.actions[r[3]])
 return messages.map(([t,j,k,a,to])=>{
   const action=d.actions[a]
   const line=heard(d,f.events,t,j,k,a)||action[k]||action.say
   return {from:role(d.people[j]),to,k,a,text:d.people[j].name+(to?' → '+name(d,to):'')+' · '+action.name+(typeof line==='string'?'「'+line+'」':'')}
 })
}
function terms(d,x){
 const a=d.actions[x.index],o=a.offer
 if(!o)return a.name
 const stock=k=>d.stock.find(v=>v.id===k)?.name||''
 return name(d,'r'+o.seller)+'给出'+o.amount+stock(o.give)+(o.get>=0?'，收取'+o.price+stock(o.get):'')
}
function receipt(d,f,i){
 return f.receipts.filter(x=>x.step===i).map(x=>name(d,x.peer)+' · '+terms(d,x)+(x.settled?' 已成交':' 未成交'))
}
function values(d,f){
 return [[d.resource,f.energy],[d.unit,f.score],...(d.stock||[]).map(x=>[x.name,f.inventory['s'+x.id]]),...(d.meters||[]).map(x=>[x.name,f.meters?.[x.id]])]
}
function delta(d,a,b){
 const old=values(d,a)
 return values(d,b).flatMap(([k,v],i)=>v!=null&&old[i][1]!==v?[k+' '+old[i][1]+' → '+v]:[])
}
export function trace(d,g){
 return g.frames.slice(1).map((f,i)=>({
  messages:observed(d,g,i).map(x=>x.text),receipts:receipt(d,f,i),
  place:d.places.find(p=>p.id===f.location)?.name||'在途',
  here:f.present.map(k=>name(d,k)),balance:values(d,f).map(([k,v])=>k+' '+v),
  menu:f.choices.map(x=>title(d,x))
 }))
}
export function diff(d,g){
 const prior=g.origin?.trace
 if(!prior)return ''
 const next=trace(d,g)
 const tags={receipts:'实际交割',messages:'来信内容或标签（不代表交割）',place:'所在地点',here:'同场',balance:'收支',menu:'选项'}
 let first='',later=''
 for(let i=g.origin.i;i<next.length;i++){
   for(const key of Object.keys(tags)){
     const list=x=>[x].flat()
     const a=list(prior[i][key]),b=list(next[i][key])
     const side=(l,r)=>l.filter(x=>!r.includes(x)).slice(0,2).join('、')||'无此项'
     if(JSON.stringify([...a].sort())===JSON.stringify([...b].sort()))continue
     const text='<p>第 '+(i+1)+' 拍 · '+tags[key]+'<br>原局　'+e(side(a,b))+'<br>改选　'+e(side(b,a))+'</p>'
     if(!first)first=text
     else if(!later&&i>g.origin.i&&['messages','receipts','here'].includes(key))later=text
   }
 }
 const all=x=>x.flatMap((y,i)=>y.receipts.map(r=>'第 '+(i+1)+' 拍 '+r).sort())
 const a=all(prior),b=all(next)
 const same=JSON.stringify(a)===JSON.stringify(b)
 const compare=same&&a.length?'<p>双方交割记录一致 · '+e(a.join('、'))+'</p>':!same?'<p>原局交割　'+e(a.join('、')||'无')+'<br>改选交割　'+e(b.join('、')||'无')+'</p>':''
 const changes=next.at(-1).balance.flatMap((v,j)=>v===prior.at(-1).balance[j]?[]:[prior.at(-1).balance[j]+' → '+v])
 return compare+'<p>终局收支 · '+e(changes.join('，')||'可见余额及计分一致')+'</p><b>最早看到的不同</b>'+(first||'<p>收支、位置、同场、选项、来信与收据均未见差异。</p>')+(later?'<b>后续差异</b>'+later:'')
}
export function moments(d,g){
 const rows=[]
 for(let i=0;i<g.step;i++){
   const f=g.frames[i],after=g.frames[i+1]
   for(const x of picks(g,i)){
   if(f.active===false)continue
   const waiting=x.kind==='idle'
   const incoming=waiting&&f.choices.some(v=>v.kind!=='idle')&&observed(d,g,i).find(r=>r.to===g.seat)
   if(waiting&&!incoming)continue
   const spent=x.kind==='ask'&&((d.stock||[]).some(v=>{
     const k='s'+v.id
     return d.actions[x.index].spend?.[k]>0&&f.inventory[k]>0&&after.inventory[k]===0
   })||x.cost>0&&f.energy>0&&after.energy===0)
   const reply=i+2<=g.step&&x.kind==='ask'&&observed(d,g,i+1).find(r=>r.from===x.peer&&r.to===g.seat&&r.a===x.index&&['yes','no','hold'].includes(r.k))
   const bills=i+2<=g.step&&x.kind==='offer'?g.frames[i+2].receipts.filter(r=>r.step===i+1&&r.index===x.index):[]
   const bill=bills.length
   const result=reply||bill?g.frames[i+2]:after
   const unrelated=!bill&&x.kind!=='take'&&result.receipts.some(r=>r.step>=i)
   const changes=unrelated?[]:delta(d,f,result)
   const options=result.choices.filter(c=>c.kind!=='idle'&&!f.choices.some(v=>v.id===c.id))
   const missing=spent&&!reply?'截至'+(i+2<=g.step?'下一拍':'终局')+'未见对应答复，不能据此判断被拒。':''
   const line=incoming?.text||reply?.text||missing||(bill?bills.map(r=>name(d,r.peer)+(r.settled?' · 成交':' · 未成交')).join('、'):x.kind==='take'?receipt(d,{receipts:after.receipts.filter(r=>r.index===x.index&&r.peer===x.peer)},i)[0]:null)
   const score=(spent?16:incoming?7:0)+(['yes','no'].includes(x.kind)?2:0)+(bill?6:reply?4:line?3:0)+(result.score!==f.score?5:0)+(changes.length>1?2:0)+(options.length?1:0)
   if(!score)continue
   const alt=!f.space&&f.choices.find(c=>c.id!==x.id&&c.kind===x.kind&&c.index!==x.index)||(!f.space&&f.choices.find(c=>c.kind==='idle'))
   rows.push({i,score,html:'<article class="turn"><b>'+e(title(d,x))+'</b>'+(line?'<p>'+e(line)+'</p>':'')+
   (unrelated?'':'<br><small>第 '+(i+1)+' 步起的同期变化（含他人行动与先前回音） · '+e(changes.slice(0,spent?changes.length:3).join('，')||'可见收支未变')+'</small>')+'<br>'+
   (alt?'<button data-try="'+e(alt.id)+'" data-at="'+i+'">改成「'+e(title(d,alt))+'」</button>':'')+
   '<button data-branch="'+i+'">自己选</button></article>'})
 }
 }
 if(!rows.length)return ''
 return '<section><h3>回到一个决定</h3><small>原局按时间列出，变化可能同时发生。改选后，当拍其余人不变，之后所有人（包括你）按角色策略重新决定。</small>'+rows.sort((a,b)=>b.score-a.score).slice(0,2).sort((a,b)=>a.i-b.i).map(r=>r.html).join('')+'</section>'
}