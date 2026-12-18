// A finite cache of unedited SDK player views. No simulation or scoring in JS.
export async function openSample(id,source,adapter,read){
 const hash='63a96f5d1aab577ae439d65ab8abc3fadc47e10680ef2512105b8b3ff0e45d75'
 if(id!=='night')return null
 const bytes=await read(id+'.frames')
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
