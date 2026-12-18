// A finite cache of unedited SDK player views. No simulation or scoring in JS.
const hashes={
  "court": "942e14e0b24a8c39d5393f5a010fb0422273a7842ecf91b90d61ba277d68ae61",
  "signal": "581be84e13c9f827ffa3f23e06103381a193a77c1aff84bd9c2f8ae9205d853e",
  "night": "996c2c44e310bde84c7e02d1c4e8fa2b161f78ca30e9b19fd973d43623ce364d"
}
export const hasSample=id=>Object.hasOwn(hashes,id)
// Start same-origin reads while the editor graph loads. A retry always gets
// fresh bytes. These bytes may only be used after the normal hash checks.
const pending=new Map()
function begin(path){
 const url='./demos/'+path+'.json'
 pending.set(path,fetch(url,{mode:'same-origin',redirect:'error',cache:'no-cache',
   signal:AbortSignal.timeout?.(9000)}).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null))
}
const params=new URLSearchParams(location.search)
const demo=params.get('demo')
if(hasSample(demo)&&['edit','play'].includes(params.get('mode'))){
 begin('index')
 begin(demo)
 if(params.get('mode')==='play')begin(demo+'.frames')
}
export function takeEarly(path){
 const bytes=pending.get(path)
 pending.delete(path)
 return bytes
}
export async function openSample(id,source,adapter,read){
 const hash=hasSample(id)&&hashes[id]
 if(!hash)return null
 const bytes=await read(id+'.frames')
 if(!bytes)return null
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
 if(hash!==digest)return null
 const pack=JSON.parse(new TextDecoder().decode(bytes))
 if(source!==pack.source||adapter!==pack.adapter)return null
 return pack
}

export function playback(pack,job){
 const {seat,seed,path,inspect,authorized,reports,wait,until}=job
 if(!pack||seat!==pack.seat||inspect||authorized||reports?.some(x=>x&&Object.keys(x).length))return null
 let node=pack.roots[pack.seeds.indexOf(seed)]
 if(node==null)return null
 const frames=[]
 function reveal(){
   const id=Array.isArray(node)?node[0]:node
   const cells=pack.frames[id]
   frames.push(Object.fromEntries(pack.keys.map((k,j)=>[k,pack.values[cells[j]]])))
 }
 function advance(action){
   const i=frames.at(-1).choices.findIndex(c=>c.id===action)
   if(i<0||!Array.isArray(node)||node[1][i]==null)return false
   node=node[1][i]
   reveal()
   return true
 }
 reveal()
 for(const action of path)if(!advance(action))return null
 if(until||wait){
   const count=node[until?2:3]
   if(!Number.isInteger(count))return null
   for(let i=0;i<count;i++)if(!advance('idle'))return null
 }
 const final=typeof node==='number'
 return {frames,verified:final,version:final?pack.version:undefined}
}
