import {readChecks,readCondition} from './checks.js'
import {estimateSpec} from './estimates.js'
import {readStock} from './stocks.js'
import {cleanRule} from './behavior.js'
export let cycleBudget=false,nativeConditions=false
export function configureBuild(version){
 nativeConditions=['2.0.0rc13','2.0.0rc14'].includes(version)
 cycleBudget=nativeConditions||version==='2.0.0rc12'
}
export const format='megumi-lab-creator/2'
export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const role=p=>'r'+p.id
export const person=(id,name,start)=>({id,name,start,team:'',mission:-1,opening:'',energy:6,goal:3,mode:'ask',chance:100,normal:'愿意帮忙',other:'另有安排'})
export const action=(kind='ask',name='请求帮助')=>({name,kind,id:0,needs:[],deadline:0,ownersTeam:'',targetsTeam:'',once:false,requires:-1,owners:[],targets:[],place:-1,near:false,public:false,cost:1,gain:1,price:1,reward:1,follow:kind==='ask',say:kind==='ask'?'可以帮我一下吗？':'我完成了这件事。',yes:'好，我来帮你。',no:'这次帮不上忙。',finish:'确认完成'})
export const blank=()=>({format,title:'我的新世界',intro:'',rounds:6,travel:1,resource:'精力',unit:'进度',seat:0,places:[{id:0,name:'起点'}],people:[person(0,'角色一',0),person(1,'角色二',0)],actions:[]})
export const get=(obj,path)=>path.split('.').reduce((a,k)=>a[k],obj)
export const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0]
export const photo=p=>p.image?'<img class="photo" alt="" src="'+esc(p.image)+'">':'<span class="face">'+esc([...p.name][0]||'？')+'</span>'
export const poses={base:'平时',present:'与我同地',ask:'发来请求',hold:'请我稍等',yes:'发来同意',no:'发来拒绝',message:'其他来信'}
function localImage(value){
 if(typeof value!=='string'||value.length>600000||!/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/]+={0,2}$/.test(value))throw Error('图片格式无效，请重新选择本地图片。')
 return value
}
export function parseDoc(raw){
 if(!raw||![format,'megumi-lab-creator/1'].includes(raw.format))throw Error('请选择世界工坊导出的 JSON 文件。')
 const rules=(row,template)=>{
   const clean={}
   for(const [key,def] of Object.entries(template)){
     const v=row?.[key]
     if(key==='needs'){
       if(!Array.isArray(v)||v.length>160||!v.every(x=>Number.isSafeInteger(x?.person)&&Number.isSafeInteger(x?.action)))throw Error('请检查协作条件。')
       clean[key]=v.map(({person,action})=>({person,action}))
       continue
     }
     if(Array.isArray(def)){
       if(!Array.isArray(v)||v.length>10||!v.every(Number.isSafeInteger))throw Error('角色范围不正确。')
     }else if(typeof v!==typeof def||(typeof v==='string'&&v.length>1200)||(typeof v==='number'&&!Number.isSafeInteger(v)))throw Error('缺少字段或类型不正确 · '+key)
     clean[key]=v
   }
   return clean
 }
 const {people,places,actions,...head}=blank()
 const doc=rules(raw,head)
 if(raw.completionLayout==='dense')doc.completionLayout='dense'
 const amounts=row=>{
   if(!row||typeof row!=='object'||Array.isArray(row)||Object.entries(row).some(([k,v])=>!/^s\d{1,6}$/.test(k)||!Number.isSafeInteger(v)||v<0||v>9999))throw Error('请检查硬消耗。')
   return {...row}
 }
 for(const k of ['slots','detection'])if(Object.hasOwn(raw,k)){
   if(k==='slots'&&typeof raw[k]==='string'&&/^[1-8]$/.test(raw[k])){doc[k]=Number(raw[k]);continue}
   if(!Number.isInteger(raw[k]))throw Error(k+' 需要整数')
   doc[k]=raw[k]
 }
 const records=(a,template)=>{
   if(!Array.isArray(a)||a.length>16)throw Error('每组最多 16 项')
   return a.map(x=>rules(x,template))
 }
 if(raw.meters)doc.meters=records(raw.meters,{id:0,name:'',start:0})
 if(raw.cycle){
   if(!Array.isArray(raw.cycle.phases)||!raw.cycle.phases.length)throw Error('周期至少需要一个阶段')
   if(raw.cycle.refill&&!cycleBudget)throw Error('该工程需要每周期补满资源，请使用 rc12 或更新的工坊。旧版无法执行，未覆盖当前工程。')
   doc.cycle={...rules(raw.cycle,Object.hasOwn(raw.cycle,'refill')?{name:'',refill:false}:{name:''}),phases:raw.cycle.phases.map(x=>rules(x,{name:'',active:[]}))}
 }
 if(raw.moveSpend)doc.moveSpend=amounts(raw.moveSpend)
 if(raw.stock)doc.stock=readStock(raw.stock)
 for(const [key,template,cap] of [['places',places[0],8],['people',people[0],10],['actions',action(),16]]){
   const arr=raw[key]
   if(!Array.isArray(arr)||arr.length>cap)throw Error('文件中的角色、地点或行动数量不合适。')
   doc[key]=arr.map((row,i)=>{
     if(key==='people')row={team:'',mission:-1,opening:'',...row}
     if(key==='actions')row={needs:[],deadline:0,ownersTeam:'',targetsTeam:'',id:i,once:false,requires:-1,...row}
     const clean=rules(row,template)
     if(key==='actions'&&row.kind==='pledge')clean.pledge=rules(row.pledge,{from:0,to:1,asset:0,amount:3,wait:1,reply:2,term:4,priority:0,claim:false})
     if(key==='actions'&&row.kind==='deal'){
       if(row.sellerNeeds)clean.sellerNeeds=rules({needs:row.sellerNeeds},{needs:[]}).needs
       clean.offer=rules({preferred:-1,...row.offer},{preferred:-1,seller:0,give:0,get:-1,amount:1,price:1})
       if(Object.hasOwn(row.offer,'acceptPlace')){
         if(!Number.isSafeInteger(row.offer.acceptPlace))throw Error('无效接受地点。')
         clean.offer.acceptPlace=row.offer.acceptPlace
       }
     }
     if(key==='people'&&row.endings){
       if(!Array.isArray(row.endings)||row.endings.length>16)throw Error('最多 16 条个人结局')
       clean.endings=row.endings.map(x=>rules(x,{goal:'',title:'',text:'',...(Object.hasOwn(x,'meter')?{meter:0,op:'',value:0}:{})}))
     }
     if(key==='people'&&row.motives)clean.motives=records(row.motives,{id:0,name:'',weight:1})
     if(key==='actions'&&row.changes)clean.changes=records(row.changes,{meter:0,on:'',who:'',delta:1})
     if(key==='people'&&row.estimates)clean.estimates=estimateSpec(row.estimates)
     if(key==='people'&&row.reception){
       if(!['identity','faithful','standard'].includes(row.reception))throw Error('未知收信模式。')
       clean.reception=row.reception
     }
     if(key==='actions'&&Object.hasOwn(row,'every')){
       if(!Number.isInteger(row.every))throw Error('周期必须是整数步')
       clean.every=row.every
     }
     if(key==='actions'&&row.sizes)clean.sizes=rules(row,{sizes:[]}).sizes
     if(key==='actions'&&row.process){
       if(!nativeConditions)throw Error('到期复查需要 rc13 或更新版本。')
       clean.process=rules(row.process,{duration:2,meter:-1,minimum:1,cancel:true,failure:0,cancelGain:0})
     }
     if(key==='actions'&&row.condition){
       if(!nativeConditions||row.checks?.length)throw Error('分组条件需 rc13，不能同时设置旧条件。')
       clean.condition=readCondition(row.condition)
     }
     if(key==='actions'&&row.checks)clean.checks=readChecks(row.checks)
     if(key==='actions'&&Object.hasOwn(row,'hiddenBy')){
       if(!Number.isInteger(row.hiddenBy))throw Error('结果实体编号不正确')
       clean.hiddenBy=row.hiddenBy
     }
     if(key==='actions'&&row.fees){
       clean.fees={}
       for(const [k,c] of Object.entries(row.fees)){
         if(!['hold','yes','no','finish','take','pass'].includes(k))throw Error('未识别的消耗阶段')
         clean.fees[k]=amounts(c)
       }
     }
     if(key==='actions'&&Object.hasOwn(row,'hold')){
       if(typeof row.hold!=='string'||row.hold.length>120)throw Error('待确认回复最多 120 字')
       clean.hold=row.hold
       if(Object.hasOwn(row,'holdSteps')){if(!Number.isInteger(row.holdSteps))throw Error('请检查待确认时长');clean.holdSteps=row.holdSteps}
     }
     for(const flag of key==='people'?['strict']:key==='actions'?['trace','directed','anyCheck']:[])if(Object.hasOwn(row,flag)){
       if(typeof row[flag]!=='boolean')throw Error('请检查开关 '+flag)
       clean[flag]=row[flag]
     }
     if(key==='actions'&&row.spend){
       if(!Object.entries(row.spend).every(([k,v])=>/^s\d{1,6}$/.test(k)&&Number.isSafeInteger(v)&&v>=0&&v<=9999))throw Error('请检查硬消耗。')
       clean.spend={...row.spend}
     }
     if(key==='people'&&Object.hasOwn(row,'rules')){
       if(!Array.isArray(row.rules)||row.rules.length>20)throw Error('角色规则格式错误。')
       clean.rules=row.rules.map(cleanRule)
     }
     if(key!=='actions'&&row.image)clean.image=localImage(row.image)
     if(key==='people'&&Object.hasOwn(row,'art')){
       if(!row.art||typeof row.art!=='object'||Array.isArray(row.art))throw Error('请检查立绘设置。')
       clean.art={}
       for(const [pose,img] of Object.entries(row.art)){
         if(!Object.hasOwn(poses,pose))throw Error('未知立绘切换条件。')
         clean.art[pose]=localImage(img)
       }
     }
     return clean
   })
 }
 if(!doc.places.length||!doc.people.length)throw Error('请保留至少一个地点和一个角色。')
 function preserve(source,target,path){
   if(!source||typeof source!=='object')return
   for(const [k,v] of Object.entries(source)){
     if(!target||!Object.hasOwn(target,k))throw Error('不支持的字段 '+path+'.'+k+'，未丢弃字段或覆盖工程。')
     preserve(v,target[k],path+'.'+k)
   }
 }
 preserve(raw,doc,'world')
 return doc
}
export async function picture(file,alpha=false){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8*1024*1024)throw Error('请选择 8 MB 以内的 JPG、PNG 或 WebP 图片。')
 const bitmap=await createImageBitmap(file)
 try{
   const canvas=document.createElement('canvas')
   for(let edge=800;edge>=200;edge=Math.floor(edge*.75)){
     const scale=Math.min(1,edge/Math.max(bitmap.width,bitmap.height))
     canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale))
     canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
     const uri=canvas.toDataURL(alpha?'image/webp':'image/jpeg',.86)
     if(uri.length<=600000)return localImage(uri)
   }
   throw Error('图片过大，请缩小后重试。')
 }finally{bitmap.close()}
}
// Author lint only. Ignore travel, scarcity, competition and possible refusals.
export function deadlineWarnings(d){
 const byId=new Map(d.actions.map(a=>[a.id,a])),cache=new Map()
 function earliest(id){
   if(cache.has(id))return cache.get(id)
   const a=byId.get(id)
   if(!a)return NaN
   cache.set(id,NaN) // Invalid cycles are diagnosed by the SDK input validator.
   const parents=a.needs.map(x=>x.action)
   if(a.requires!==-1)parents.push(a.requires)
   const span=a.kind==='task'?1+(a.process?.duration||0):a.follow?3:2
   const first=Math.max(0,...parents.map(earliest))
   const finish=a.kind==='deal'?Math.max(first+1,2,...(a.sellerNeeds||[]).map(x=>earliest(x.action)+2)):first+span
   cache.set(id,finish)
   return finish
 }
 return d.actions.flatMap((a,i)=>{
   const first=earliest(a.id),limit=a.deadline||d.rounds
   if(!Number.isInteger(limit)||limit<1||!(first>limit))return []
   return [{field:'actions.'+i+'.deadline',first,limit,
     message:'「'+a.name+'」最早第 '+first+' 步完成，第 '+limit+' 步已截止。'}]
 })
}
