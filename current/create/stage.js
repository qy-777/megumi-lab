import {verbs} from './social.js'
import {esc as e,role,poses} from './model.js'

export function artEditor(p,id,open){
 const images=p.art||{}
 return '<details class="scope" data-sheet="'+id+'.art" '+(open.has(id+'.art')?'open':'')+'><summary>透明立绘与回应表情 · '+Object.keys(images).length+' 张</summary>'+
   '<p>建议用透明 PNG 或 WebP。在地点页配背景。按玩家当时看到的来信切换，下一步恢复同地或平时立绘。只见往来不会显示表情。图片随工程和试玩包一起导出。</p>'+
   '<div class="artGrid">'+Object.entries(poses).map(([key,label])=>{
     const img=images[key],slot=id+'.'+key
     return '<div><button data-art="'+slot+'">'+(img?'<img alt="" src="'+e(img)+'">':'＋ ')+label+'</button>'+
       (img?'<button data-remove-art="'+slot+'" aria-label="移除'+label+'立绘">移除</button>':'')+'</div>'
   }).join('')+'</div></details>'
}

// Only render the observed room and its occupants. Remote speakers appear
// beside their delivered words, never as proof of their whereabouts.
export const variant=k=>({yes:'yes',agree:'yes',no:'no',deny:'no',ask:'ask',loan:'ask',hold:'hold'})[k]||'message'
function portrait(p,kind,here){
 const art=p.art
 if(!art)return ''
 return (kind&&art[variant(kind)])||(here&&art.present)||art.base||''
}
export function speaker(p,kind){
 if(kind==='contact')return ''
 const src=portrait(p,kind,false)
 return src?'<img class="artReply" alt="" src="'+e(src)+'">':''
}
function notebook(d,at){
 if(!at.relations||!d.relations?.length)return ''
 const latest=at.relationEvents||[]
 const rows=d.people.filter(p=>at.relations[role(p)]).map(p=>{
   const counts=d.relations.map(a=>e(a.name)+' '+at.relations[role(p)][a.id])
   const changes=latest.filter(ev=>ev.peer===role(p)).map(ev=>{
     const rule=d.actions.find(a=>a.id===ev.action)
     const axis=d.relations.find(x=>x.id===ev.relation)
     return '<div>第 '+(ev.turn+1)+' 步 · '+e(rule?.name)+'／'+e(verbs[ev.kind])+' → '+e(axis?.name)+' '+(ev.delta>0?'+':'')+ev.delta+'</div>'
   })
   return '<p><b>'+e(p.name)+'</b>　'+counts.join(' · ')+'</p>'+changes.join('')
 })
 return '<details class="socialLog"><summary>我记得的往来'+(latest.length?' · 本步新增 '+latest.length+' 条':'')+'</summary><small>这里是我对他们的记录。对方怎么想，我未必知道。回看任一步可查当时的变化。</small>'+rows.join('')+'</details>'
}
// Only the current observer's prefix participates. Rewinding needs no saved flags.
export function pickCue(d,i,p,prefix,at){
 const used=new Set()
 let previous=new Set(),cue
 for(const frame of [...prefix,at]){
   const values=frame?.present.includes(role(p))&&frame.relations?.[role(p)]
   const eligible=new Set(values?p.cues.filter(c=>Object.hasOwn(values,c.relation)&&
     (c.op==='gte'?values[c.relation]>=c.value:values[c.relation]<=c.value)&&
     ((c.place??-1)===-1||frame.location===c.place)&&
     ((c.event??-1)===-1||frame.events.some(([t,j,k,a])=>t===frame.turn-1&&j===i&&k!=='contact'&&d.actions[a]?.id===c.event))):[])
   cue=[...eligible].find(c=>!used.has(c)&&!(c.trigger==='enter'&&previous.has(c)))
   if(cue?.trigger==='once')used.add(cue)
   previous=eligible
 }
 return prefix.length!==at.turn&&['once','enter'].includes(cue?.trigger)?null:cue
}
export function scene(d,room,who,at,prefix=[]){
 const seen=new Map()
 for(const [t,i,k] of at.events)if(t===at.turn-1&&k!=='contact')seen.set(i,k)
 const cast=[],lines=[]
 for(const [i,p] of d.people.entries()){
   const self=role(p)===who
   if(!self&&!at.present.includes(role(p)))continue
   const cue=!self&&p.cues?.length&&pickCue(d,i,p,prefix,at)
   if(cue?.line)lines.push('<div><b>'+e(p.name)+'</b>　'+e(cue.line)+'</div>')
   const src=p.art?.[cue?.pose]||portrait(p,seen.get(i),!self)
   if(src)cast.push('<figure><img alt="" src="'+e(src)+'"><figcaption>'+e(p.name)+(self?' · 我':'')+'</figcaption></figure>')
 }
 const notes=(lines.length?'<div class="socialCue">'+lines.join('')+'</div>':'')+notebook(d,at)
 if(!room.image&&!cast.length)return notes
 return '<section class="artScene" aria-label="'+e(room.name)+'">'+
   (room.image?'<img class="artRoom" alt="" src="'+e(room.image)+'">':'')+
   '<div>'+cast.join('')+'</div></section>'+notes
}
