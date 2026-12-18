// A finite cache of unedited SDK player views. No simulation or scoring in JS.
const hashes={
  "court": [
    "d0cba2d4b7a5459e1e38fac352038980ca10d54dde65387a702afe34227a780c",
    "6fb0d54fd8f2d7fa412026b6739bea38a4afd8cc780fd55694676645d94d656f",
    "6fa6e4e0ff9af91ab43311580b62d55356f07a02fd8054e950d22f9c56d197ba",
    "898319d3be7caf7f8cd6852f27b4fa0558d4ca902389af0d9e18cb74b0dd3047",
    "5703ef6505b1383d59c333f272bd8d051e5b9cb3bec1b6df5abaefffa31a0696",
    "cd4b9d88d6dfdd0f6ed873a452feffb8900c3d66b9e3611256111f459b9e926c",
    "754e5d3d67bbd9b0bfd69ab9d05f4fc2013902bc2a8b08adb3ef002ead5db042",
    "8a2f697605b1d93b5d380b1927d4bc78ae274befab28a601980f24d78d89d8ae"
  ],
  "signal": [
    "d426d3e35a57da1ee4e4568289fb94c4a3c35884e9e0888cf7ed558a86d1ed09",
    "cc4cd740bd2c3026c32e0a0cd90a03dd8b75c289362a04093a44959e01a5c45a",
    "231c552880d23b79f8f956d8e98ccfbe4e4fda7173dedfb38e7194ef2239fcf0",
    "1d894fc956a8295eb31bc052ccaea48bc38cc34212b72d386d5ecc559f867f4e",
    "8f3fe06e970bb1fbbe751e07b6081073cc6e308d1a08d52e579e236c8bbd6db8",
    "b8c1a0fd33c0ea779d6d0fc0842893a25d941dff8fd255c5ad71267ae9d295d3",
    "f23e012728a0c581d39dd2d70cc9ab0034895ec1484f6f0ded5f34ff3c44013a",
    "f0dc799ab76f2fd9d30076b012273d944d25180284bca198084250f8c9929073"
  ],
  "night": "996c2c44e310bde84c7e02d1c4e8fa2b161f78ca30e9b19fd973d43623ce364d"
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
if(hasSample(demo)&&['edit','play'].includes(params.get('mode'))){
 begin('index')
 begin(demo)
 if(params.get('mode')==='play')begin(sampleFile(demo))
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
