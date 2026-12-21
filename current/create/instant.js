// A finite cache of unedited SDK player views. No simulation or scoring in JS.
const hashes={
  "court": [
    "2d60188000681588eca6700cccc21ba9b43123b0a27d95b26c0328e8bfa85271",
    "fbf5fc0c3826fa2fa37b6b9e85d46e54e414186575c226b968793952a46709cb",
    "11d46101dbd49d181f43713fb660f3356229196022f39a1ac1cd49c091b3b038",
    "e2c74cb29640fb630701002b1aaaf6c86d7a02b01f9766f32e187ffa3c083ab5",
    "1c3d5d0e0d7598e802c248ff170a12e7c2ba79b186296e98dbce1898f1830c06",
    "d7157106d1a2d076526d9b05ff22690a1d45c1dd316900154ef8b271b15abe08",
    "0371b170b4eb3f5bad5f72e1c929483c962e30a2c8c31b4d4ffe9b5ad3c2a748",
    "d4ddf3823e00089aa12c7dca5cc89c328109b575912173e1882918e44bbcc1e9"
  ],
  "signal": [
    "422bb8d72713fb65c5799b7e206e5d633ec57628fe63405cb69aff02959ccc9e",
    "197b1571d23f7bd06ef90e19bb308c9d19c6114d489be057135eee60d14e3553",
    "36a94eb7f3bf3a457a49c67bb2fad24bdbbc22617fc90853ba0c45187ef71501",
    "129370714a1012910eb14f7d13783df8d7c79560d046e2c1d2c7f7e5953724b6",
    "5ecaa373e51d83ad702eb0656ea1a3c6e1120177b1cf5da145db8984cac11b34",
    "5db26dff74986c2f8eed7393498fbddccfe7071c3b17b819b98b6199d127c9c3",
    "40f2bc0f93e7d72a3fb1f4bdeb4c4fabc9a1f572be50f589aa29481a1b0686e8",
    "0533dd04ae483c1cd95b5301eedc1851024b7a57262ab151b830092436f53a0b"
  ],
  "night": "3dc9dcd2ee13c91186779d5b791fda75e390c84f611bd2f270b97bbb5d9b04cc"
}
const draw=crypto.getRandomValues(new Uint32Array(1))[0]
const slot=id=>draw%hashes[id].length
export const sampleFile=id=>Array.isArray(hashes[id])?id+'.'+slot(id)+'.frames':id+'.frames'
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
export const buildFetch=fetch('build.json',{cache:'no-cache',signal:AbortSignal.timeout?.(25000)})
const compact=params.get('mode')==='play'&&Object.hasOwn(JSON.parse(document.getElementById('app').dataset.intro||'{}'),demo)
if(compact){
 begin('index')
 begin(demo+'.play')
}else if(hasSample(demo)&&['edit','play'].includes(params.get('mode'))){
 begin('index')
 begin(demo)
 if(params.get('mode')==='play'&&!document.documentElement.hasAttribute('data-live'))begin(sampleFile(demo))
}
export function takeEarly(path){
 const bytes=pending.get(path)
 pending.delete(path)
 return bytes
}
export async function openSample(id,source,adapter,read){
 const hash=hasSample(id)&&(Array.isArray(hashes[id])?hashes[id][slot(id)]:hashes[id])
 if(!hash)return null
 const bytes=await read(sampleFile(id))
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
