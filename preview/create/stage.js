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
const variant=k=>({yes:'yes',agree:'yes',no:'no',deny:'no',ask:'ask',loan:'ask',hold:'hold'})[k]||'message'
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
export function scene(d,room,who,at){
 const seen=new Map()
 for(const [t,i,k] of at.events)if(t===at.turn-1&&k!=='contact')seen.set(i,k)
 const cast=[]
 for(const [i,p] of d.people.entries()){
   const self=role(p)===who
   if(!self&&!at.present.includes(role(p)))continue
   const src=portrait(p,seen.get(i),!self)
   if(src)cast.push('<figure><img alt="" src="'+e(src)+'"><figcaption>'+e(p.name)+(self?' · 我':'')+'</figcaption></figure>')
 }
 if(!room.image&&!cast.length)return ''
 return '<section class="artScene" aria-label="'+e(room.name)+'">'+
   (room.image?'<img class="artRoom" alt="" src="'+e(room.image)+'">':'')+
   '<div>'+cast.join('')+'</div></section>'
}
