import {esc as e} from './model.js'
// The renderer and the decision prompt share exactly one SDK-authorized view.
export function seatPreview(input,planMenu){
 const {view,role,watch}=input
 const details=view.info
 const picker=planMenu(view.plans||[],[],view.space)
 const hint=picker.next.has(watch)?'attempt_available':'attempt_unavailable'
 const prompt=JSON.stringify({role,view,watch,hint})
 const holder=document.createElement('section')
 holder.className='policy'
 holder.dataset.hint=hint
 const pairs=Object.entries(details.visible||{}).map(([k,v])=>e(k)+' '+e(v))
 holder.innerHTML='<b>'+e(role)+' · 第 '+(view.step+1)+' 步</b><p>'+details.resource_names.map((k,i)=>e(k)+' '+details.budget[i]).join('　')+'</p>'+
  '<p>'+pairs.join(' · ')+'</p><p>已见消息 '+e(JSON.stringify(details.observations))+'</p>'+
  '<div class="row" id="proofChoices"></div><p id="proofPlan"></p>'+
  '<small>'+e(watch)+(hint==='attempt_available'?' · 可以尝试，结果未知':' · 当前不可尝试')+'</small>'+
  '<details><summary>本席完整决策输入</summary><pre style="white-space:pre-wrap">'+e(prompt)+'</pre></details>'
 const choices=holder.querySelector('#proofChoices')
 const picks=[]
 function update(){
   const {next,exact}=planMenu(view.plans||[],picks,view.space)
   choices.replaceChildren()
   for(const key of next){
     const b=document.createElement('button');b.textContent=key
     b.onclick=()=>{picks.push(key);update()}
     choices.append(b)
   }
   if(picks.length){
     const undo=document.createElement('button');undo.textContent='撤下一项'
     undo.onclick=()=>{picks.pop();update()}
     choices.append(undo)
   }
   holder.querySelector('#proofPlan').textContent=exact?'合法组合 '+JSON.stringify(exact):'点选行动核对组合，不推进时间'
 }
 update()
 return holder
}
export function verifyDialog(run){
 const box=document.createElement('dialog')
 box.className='assign behavior'
 box.innerHTML='<h2>SDK 私有投影验真</h2><p>独立核对纯数据 SDK 世界和已指定的多人行动。不会替换你的表单工程。仅作者可看全局输入和指纹。单席预览只使用该席位的公开 API 结果。</p>'+
 '<label>SDK 世界 JSON<textarea rows="4" id="wireDoc"></textarea></label>'+
 '<label>回放输入 JSON · 角色、关注动作、随机坐标与按步列出的行动<textarea rows="4" id="wireSteps">'+
 '{"role":"tx","watch":"transmit","seed":21,"streams":{"policy":7},"steps":[]}</textarea></label>'+
 '<div class="row"><button id="inspectWire">逐步核对</button><button id="exitWire">返回修改</button></div><p role="alert"></p><div id="proofFrames"></div>'
 document.body.append(box)
 box.onclose=()=>box.remove()
 const by=id=>box.querySelector('#'+id)
 by('exitWire').onclick=()=>box.close()
 by('inspectWire').onclick=async()=>{
   const alert=box.querySelector('[role=alert]'),frames=by('proofFrames')
   alert.textContent='';frames.replaceChildren()
   try{
    const audit=JSON.parse(by('wireSteps').value)
    const {planMenu}=await import('../engine/action_menu.js')
    const result=await run({audit,raw:JSON.parse(by('wireDoc').value)})
    if(result.cancelled)return
    if(result.error)throw Error(result.error)
    for(const view of result.frames)frames.append(seatPreview({view,role:audit.role,watch:audit.watch},planMenu))
    const status=document.createElement('p')
    status.id='proofReplay'
    status.textContent=result.fingerprint||'尚未到终局'
    frames.append(status)
   }catch(err){alert.textContent=err.message}
 }
 box.showModal()
}
