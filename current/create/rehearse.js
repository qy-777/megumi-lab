import {esc as e} from './model.js'

// Only the author opens this sheet. Never use these aggregate results in advice.
export function rehearse(doc,run,apply){
 const box=document.createElement('dialog')
 box.className='director'
 box.setAttribute('aria-label','导演试演')
 const fields=[],goals=[]
 for(const [i,p] of doc.people.entries()){
   fields.push([p,'energy',p.name+' · '+doc.resource])
   if(p.goal||p.mission>=0||doc.stock?.some(s=>s.target?.['r'+p.id]))goals.push(['goals',i,p.name+'达标'])
 }
 fields.push([doc,'travel','移动成本'])
 for(const [i,a] of doc.actions.entries()){
   if(!a.pledge)fields.push([a,'cost',a.name+' · 发起成本'])
   goals.push(['uses',i,'发生过「'+a.name+'」'])
 }
 goals.push(['replies',0,'至少一次明确答复'])
 const options=rows=>rows.map(([, ,label],i)=>'<option value="'+i+'">'+e(label)+'</option>').join('')
 box.innerHTML='<div class="spread"><h2>导演试演</h2><button id="exitTest">关闭</button></div>'+
   '<p>让所有角色按你写的行为跑一遍，包括主角。没人接话，还是某条规则一直没出现？</p>'+
   '<label>我想观察<select id="criterion">'+options(goals)+'</select></label>'+
   '<label>抽几个开局<select id="times"><option>4</option><option>8</option><option>16</option></select></label>'+
   '<label class="paired"><input type="checkbox" id="tune"> 顺便帮我试参数</label>'+
   '<div id="variant" hidden><label>只改一项<select id="axis">'+options(fields)+'</select></label>'+
   '<div class="grid"><label>候选值 A<input id="less" type="number" min="0" max="99"></label><label>候选值 B<input id="more" type="number" min="0" max="99"></label></div>'+
   '<label>希望观察到的局数占比 (%)<input type="number" id="want" min="0" max="100" value="50"></label></div>'+
   '<p><small>固定从开局 0 起逐局对照。只在本机运行，数值是样本计数。默认行为与真人玩法可能不同，未出现也可能只是没人选择。</small></p>'+
   '<button id="runTest" class="primary">开始试演</button> <span id="trialStatus" role="status"></span><div id="findings"></div>'
 const $=id=>box.querySelector('#'+id)
 function defaults(){
   const [owner,key]=fields[+$('axis').value]
   $('less').value=Math.max(0,owner[key]-1)
   $('more').value=Math.min(99,owner[key]+1)
 }
 defaults()
 box.oninput=ev=>{
   $('variant').hidden=!$('tune').checked
   if(ev.target.id==='axis')defaults()
   $('findings').replaceChildren()
   $('trialStatus').textContent=''
 }
 box.addEventListener('cancel',ev=>{if(running)ev.preventDefault()})
 box.onclose=()=>box.remove()
 let running=false,stop=false
 $('exitTest').onclick=()=>{if(running)stop=true;else box.close()}
 $('runTest').onclick=async()=>{
   if(running)return
   const data=$('findings'),state=$('trialStatus')
   data.replaceChildren()
   const [metric,i]=goals[+$('criterion').value]
   const count=+$('times').value,tune=$('tune').checked
   if(tune&&![...box.querySelectorAll('input[type=number]')].every(x=>x.value!==''&&x.reportValidity())){
     state.textContent='请检查候选值和目标比例。';return
   }
   const [o,k,name]=fields[+$('axis').value],base=o[k],target=+$('want').value/100
   const variants=tune?[...new Set([base,+$('less').value,+$('more').value])]:[base]
   const results=[]
   const lock=on=>{
     running=on
     $('exitTest').textContent=on?'本局后停止':'关闭'
     for(const el of box.querySelectorAll('input,select,#runTest'))el.disabled=on
   }
   stop=false;lock(true)
   try{
     for(const v of variants){
       const d=structuredClone(doc)
       for(const p of [...d.places,...d.people]){delete p.image;delete p.art;delete p.cues;delete p.preferences}
       if(o===doc)d[k]=v
       else if(doc.people.includes(o))d.people[doc.people.indexOf(o)][k]=v
       else d.actions[doc.actions.indexOf(o)][k]=v
       const rows=[]
       for(let seed=0;seed<count;seed++){
         state.textContent=(tune?name+' '+v+' · ':'')+(seed+1)+' / '+count
         const row=await run({rehearse:true,d,seed})
         if(stop||row.cancelled){state.textContent='已停止，原稿未改。';return}
         if(!row.rehearsed)throw Error(row.error||'试演没有完成')
         rows.push(row)
       }
       const hit=rows.filter(row=>metric==='replies'?row.replies:row[metric][i]).length
       results.push({v,hit,rows,distance:Math.abs(hit/count-target)})
     }
     state.textContent='完成 · 原稿未改'
     const best=results.reduce((a,b)=>a.distance<=b.distance?a:b)
     const counts=(items,key,rows)=>items.map((p,i)=>'<li>'+e(p.name)+'<strong>'+rows.filter(r=>r[key][i]).length+' / '+count+' 局</strong></li>').join('')
     data.innerHTML='<h3>'+e(goals[+$('criterion').value][2])+'</h3>'+results.map(({v,hit,rows})=>
       '<section><div class="spread"><b>'+(v===base?'原稿':'候选')+(tune?' · '+e(name)+' '+v:'')+'</b><b>'+hit+' / '+count+' 局</b></div>'+
       '<progress max="'+count+'" value="'+hit+'"></progress><details '+(tune?'':'open')+'><summary>查看行动覆盖和结局</summary>'+
       '<small>有出手（含移动，不计等待）</small><ul>'+counts(doc.people,'activity',rows)+'</ul>'+
       '<small>有发起（按局计）</small><ul>'+counts(doc.actions,'uses',rows)+'</ul>'+
       '<small>每席终局实际效用 · 按开局号排列</small>'+doc.people.map((p,j)=>'<p>'+e(p.name)+'　'+rows.map(r=>r.utility[j]??'未设或未知').join(' / ')+'</p>').join('')+
       '<small>主角结局</small><ol start="0">'+rows.map(r=>'<li>'+e(r.endings[doc.people.findIndex(p=>p.id===doc.seat)]||'未设结局标题')+'</li>').join('')+'</ol></details></section>').join('')+
       (tune?'<p>最接近目标 '+$('want').value+'% 的取值为 '+results.filter(x=>x.distance===best.distance).map(x=>x.v).join('、')+'。只比较以上样本。</p>':'')
     if(tune&&best.v!==base&&results.filter(x=>x.distance===best.distance).length===1){
       const b=document.createElement('button')
       b.textContent='应用到草稿 · '+name+' '+base+' → '+best.v
       b.onclick=()=>{box.close();apply(o,k,best.v)}
       data.append(b)
     }
   }catch(err){state.textContent=err.message+'。未改原稿。'}
   finally{lock(false)}
 }
 document.body.append(box);box.showModal()
}
