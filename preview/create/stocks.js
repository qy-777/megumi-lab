import {esc as e} from './model.js'
export const assetKey=p=>'r'+p.id
export const supplies=d=>(d.stock||[]).filter(x=>x.type==='supply')
export const goods=d=>(d.stock||[]).filter(x=>x.type==='goods')
export function readStock(raw){
 if(!Array.isArray(raw)||raw.length>6)throw Error('资源表异常。')
 const amounts=values=>{
   if(!values||typeof values!=='object'||Array.isArray(values)||!Object.entries(values).every(([k,v])=>/^r\d{1,6}$/.test(k)&&Number.isInteger(v)&&v>=0&&v<=9999))throw Error('每项资源请填写 0 至 9999 的整数。')
   return {...values}
 }
 return raw.map(x=>{
   if(!Number.isInteger(x.id)||x.id<0||x.id>999999||!['supply','goods'].includes(x.type)||typeof x.name!=='string'||!x.name.trim()||x.name.length>60)throw Error('请检查资源名称和用途。')
   return {id:x.id,name:x.name,type:x.type,start:amounts(x.start),target:amounts(x.target)}
 })
}
export function stocks(d,commit,trade){
 const rows=structuredClone(d.stock||[])
 let next=Math.max(-1,...rows.map(x=>x.id))+1
 const box=document.createElement('dialog')
 box.className='assign stocks';box.setAttribute('aria-label','资源与目标')
 document.body.append(box)
 const linked=id=>[...d.actions,...d.people.flatMap(p=>p.rules||[])].some(row=>row.checks?.some(c=>c.kind==='goods'&&c.ref===id))||d.moveSpend?.["s"+id]>0||d.actions.some(a=>Object.values(a.fees||{}).some(x=>x["s"+id]>0)||a.pledge?.asset===id||a.offer?.give===id||a.offer?.get===id||a.spend?.['s'+id]>0)||d.people.some(p=>p.rules?.some(r=>r.stock===id))
 const err=msg=>box.querySelector('[role=alert]').textContent=msg
 function render(){
  const col=(x,k,i)=>'<div class="stockCol" data-stock="'+i+'"><div class="spread"><b>'+(x.type==='goods'?'可转交':'硬消耗')+'</b><button data-delete="'+i+'">移除</button></div>'+
    '<input aria-label="资源名称" maxlength="60" data-stock-name="'+i+'" placeholder="资源名称" value="'+e(x.name)+'">'+
    d.people.map(p=>'<div class="stockLine"><span>'+e(p.name)+'</span>'+['start',...(x.type==='goods'?['target']:[])].map(t=>'<label>'+(t==='start'?'初始':'目标')+'<input type="number" min="0" max="9999" data-amount="'+t+'" data-owner="'+assetKey(p)+'" value="'+(x[t][assetKey(p)]??0)+'"></label>').join('')+'</div>').join('')+'</div>'
  box.innerHTML='<div class="spread"><h2>资源与目标</h2><button data-op="cancel">取消</button></div><p>每人只看自己的余额。硬消耗随行动扣除，余额不足时禁用。'+
    (trade?'可转交的物品由指定角色持有，公共库存也请指定保管人。持有目标为 0 时不限。只想收够物品？请到角色页把进度目标设为 0。':'')+'</p>'+
   '<div class="inventory">'+rows.map((x,i)=>col(x,x.type,i)).join('')+'</div>'+
   '<div class="assignFoot"><div role="alert"></div><div class="row">'+(trade?'<button data-create="goods">＋ 可转交物品</button>':'')+'<button data-create="supply">＋ 硬消耗</button><button class="primary" data-op="save">应用资源</button></div></div>'
 }
 box.oninput=({target:t})=>{
  if(t.dataset.stockName!==undefined)rows[+t.dataset.stockName].name=t.value
  if(t.dataset.amount)rows[+t.closest('[data-stock]').dataset.stock][t.dataset.amount][t.dataset.owner]=t.value===''?null:Number(t.value)
 }
 box.onclick=ev=>{
  const b=ev.target.closest('button')
  if(!b)return
  const k=b.dataset
  if(k.op==='cancel')return box.close()
  if(k.create){
    if(rows.length>=6)return err('最多 6 项。')
    rows.push({id:next++,name:'',type:k.create,start:{},target:{}})
    render();box.querySelectorAll('[data-stock-name]')[rows.length-1].focus()
  }else if(k.delete!==undefined){
    if(linked(rows[k.delete].id))return err('请先解除行动或行为中的资源引用。')
    rows.splice(+k.delete,1);render()
  }else if(k.op==='save'){
    try{
      const fresh=readStock(rows)
      const names=[d.resource,d.unit,...fresh.map(x=>x.name)].map(x=>x.trim())
      if(new Set(names).size<names.length)return err('请区分资源、进度与物品的名称。')
      box.close();commit(fresh)
    }catch(e){err(e.message)}
  }
 }
 box.onclose=()=>box.remove()
 render();box.showModal()
}
export function terms(d,a){
 const o=a.offer
 if(!o)return ''
 const name=id=>d.stock?.find(x=>x.id===id)?.name||'未指定物品'
 return (d.people.find(x=>x.id===o.seller)?.name||'未指定保管人')+' 给出 '+o.amount+' '+name(o.give)+'，'+(o.get===-1?'无需回报':'换取 '+o.price+' '+name(o.get))+
  (o.acceptPlace>=0?' · 仅在'+d.places.find(p=>p.id===o.acceptPlace)?.name+'接受':'')+(a.near?' · 当面交割':' · 可远程接受')
}
