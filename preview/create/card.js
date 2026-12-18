// Read-only character card adapter. Never interpret markup, templates, URLs or instructions.
const maxText=1024*1024
const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes)
const excerpt=(s,n)=>typeof s==='string'?s.slice(0,n):''

export function readJSON(bytes){
  if(bytes.length>maxText)throw Error('角色数据请控制在 1 MB 内。')
  const obj=JSON.parse(decode(bytes))
  const version={chara_card_v2:'2.0',chara_card_v3:'3.0'}
  if(!obj||!Object.hasOwn(version,obj.spec)||obj.spec_version!==version[obj.spec]||
    typeof obj.data?.name!=='string'||!obj.data.name.trim())throw Error('请选择 V2 或 V3 角色卡。')
  const d=obj.data,entries=d.character_book?.entries
  const notes=[['介绍',d.description],['性格',d.personality],['场景',d.scenario],
    ['开场',d.first_mes],['对白示例',d.mes_example]].map(([k,v])=>v?k+' · '+excerpt(v,1500):'')
  if(Array.isArray(entries))for(const row of entries.slice(0,5)){
    if(typeof row?.content==='string')notes.push('世界书 · '+excerpt(row.content,400))
  }
  return {name:d.name.trim().slice(0,20),notes:notes.filter(Boolean).join('\n').slice(0,8000)}
}

function crc(bytes){
  let value=-1
  for(const x of bytes){
    value^=x
    for(let i=0;i<8;i++)value=(value>>>1)^((value&1)?0xedb88320:0)
  }
  return (value^-1)>>>0
}

export function readPNG(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const fail=()=>{throw Error('PNG 结构、尺寸或角色数据不合法。')}
  if(![137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n))fail()
  const records=new Map()
  let pos=8,count=0,done=false
  while(pos+12<=bytes.length){
    const len=view.getUint32(pos),start=pos+8,end=start+len
    if(end+4>bytes.length||++count>2048)fail()
    const type=String.fromCharCode(...bytes.subarray(pos+4,start))
    if(count===1){
      if(type!=='IHDR'||len!==13||view.getUint32(start)>4096||view.getUint32(start+4)>4096)fail()
    }
    if(type==='tEXt'){
      const data=bytes.subarray(start,end),nul=data.indexOf(0)
      if(nul===4||nul===5){
        const key=String.fromCharCode(...data.subarray(0,nul)).toLowerCase()
        if(key==='chara'||key==='ccv3'){
          if(records.has(key)||len>1.4*maxText||crc(bytes.subarray(pos+4,end))!==view.getUint32(end))fail()
          records.set(key,data.subarray(nul+1))
        }
      }
    }
    pos=end+4
    if(type==='IEND'){done=true;break}
  }
  if(!done||pos!==bytes.length)fail()
  const encoded=records.get('ccv3')??records.get('chara')
  if(!encoded)throw Error('PNG 中没有找到 chara 或 ccv3 角色卡。')
  return readJSON(Uint8Array.from(atob(decode(encoded)),c=>c.charCodeAt(0)))
}

export async function importCard(file){
  if(!file||file.size>8*maxText)throw Error('请选择 8 MB 以内的 PNG 或 JSON 文件。')
  const bytes=new Uint8Array(await file.arrayBuffer())
  if(bytes[0]!==137)return readJSON(bytes)
  const result=readPNG(bytes)
  // Only keep pixels for preview, never pass the original file to a renderer or a model.
  const image=await createImageBitmap(new Blob([bytes],{type:'image/png'}))
  const canvas=document.createElement('canvas'),side=Math.min(image.width,image.height)
  canvas.width=canvas.height=112
  canvas.getContext('2d').drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,112,112)
  image.close()
  return {...result,avatar:canvas.toDataURL()}
}
