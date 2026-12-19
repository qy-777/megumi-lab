import {esc as e,role} from './model.js'
const save=(data,name)=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
 a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function auditor(app,d,call,watch){
 const el=document.createElement('details')
 el.className='panel';el.id='authorAudit'
 const roles=d.people.map(p=>'<option value="'+role(p)+'">'+e(p.name)+'</option>').join('')
 el.innerHTML=`<summary>多局验真 · 谁在行动，哪里会落空</summary>
 <p>作者私用。每个开局使用相同初始条件对照，其他席位按自己的规则决策。报告可能含隐私，勿作为挑战分享。</p>
 <div class="grid"><label>对照席位<select id="subject">${roles}</select></label>
 <label>起始开局号<input type="number" min="0" value="0" id="firstSeed"></label>
 <label>连续开局数（1–8）<input type="number" value="2" min="1" max="8" id="samples"></label>
 <label>这批改变什么<select id="sampleKind"><option value="streams">游戏开局号 · 主种固定 17</option><option value="master">只换物理主种 · 其余随机流固定为开局 0</option></select></label>
 <label>本席怎么做<select id="policy"><option value="both">原策略 vs 尽量等待</option><option value="auto">只用原策略</option><option value="wait">只用等待</option></select></label></div>
 <div class="grid"><label>关注哪件事<select id="tracked"><option value="">不限定事件</option>${d.actions.map(a=>'<option value="'+a.id+'">'+e(a.name)+'</option>').join('')}</select></label>
 <label>如何统计<select id="criterion"><option value="sent">本席发出相关事件（含回应）</option><option value="yes">本席收到肯定答复</option><option value="no">本席收到否定答复</option><option value="content">本席看到内容</option><option value="contact">本席只见往来</option></select></label></div>
 <label>比较哪项终值<select id="metric"><option value="score">${e(d.unit)} · 本人计分</option>${(d.meters||[]).map(x=>'<option value="meter'+x.id+'">'+e(x.name)+'</option>').join('')}</select></label><small>同一终值不代表整个结局相同。最多 8 个开局，超出可改起始号分批，或下载配置交给离线工具。</small>
 <details><summary>自定义策略、多个事件与分支</summary><p>先载入当前配置，再按 Creator Kit 的 checks.json 修改。填写后完全替代上方选项。指定的动作不合法会记录失败。</p><button id="copySpec">载入当前配置</button><textarea id="auditSpec" rows="7" style="width:100%"></textarea></details>
 <button class="primary" id="runAudit">开始验真</button> <button id="exportChecks">下载配置</button><div role="status"></div>`
 app.querySelector('#issues').after(el)
 const $=s=>el.querySelector(s),out=$('[role=status]')
 el.refresh=()=>{
   out.replaceChildren()
   for(const [id,rows] of [['tracked',d.actions],['subject',d.people],['metric',d.meters||[]]]){
     for(const opt of $('#'+id).options){
       const item=rows.find(x=>String(id==='tracked'?x.id:id==='subject'?role(x):'meter'+x.id)===opt.value)
       if(item)opt.textContent=item.name
       else if(opt.value==='score')opt.textContent=d.unit+' · 本人计分'
     }
   }
 }
 el.addEventListener('input',()=>out.replaceChildren())
 $('#subject').value='r'+d.seat
 function spec(){
   const role=$('#subject').value,start=+$('#firstSeed').value,n=+$('#samples').value
   if(!Number.isInteger(n)||n<1||n>8)throw Error('请选择 1–8 个开局')
   const strategies=$('#policy').value==='both'?['auto','wait']:[$('#policy').value]
   const action=+$('#tracked').value,kind=$('#criterion').value
   const event=kind==='sent'?{sender:role,action}:['yes','no'].includes(kind)?{receiver:role,status:'content',receivedAction:action,receivedKind:kind}:{receiver:role,status:kind,action}
   return {role,...($('#sampleKind').value==='master'?{masterSeed:'seed',streamSeed:0}:{}),outcomes:{[role]:[$('#metric').value+role]},seeds:{start,stop:start+n},strategies,events:$('#tracked').value?{focus:event}:{}}
 }
 const config=()=>$('#auditSpec').value.trim()?JSON.parse($('#auditSpec').value):spec()
 $('#copySpec').onclick=()=>{try{$('#auditSpec').value=JSON.stringify(spec(),null,2);out.replaceChildren()}catch(err){out.textContent=err.message}}
 $('#exportChecks').onclick=()=>{try{save(config(),'checks')}catch(err){out.textContent=err.message}}
 $('#runAudit').onclick=async()=>{
   try{
     const checks=config(),s=checks?.seeds,n=Array.isArray(s)?s.length:s?.stop-s?.start
     if(!Number.isInteger(n)||n<1)throw Error('请填写开局号列表或有效的 start、stop 范围')
     if(n>8||n*((checks.strategies?.length??1)+(checks.branches?.length||0))>24)throw Error('浏览器每批最多 8 个开局、24 次试跑。更大批次请用离线工具。')
     out.textContent='正在逐局验证…'
     const snapshot=JSON.stringify(d),controls=JSON.stringify(checks),world=structuredClone(d)
     for(const p of [...world.people,...world.places])for(const k of ['image','art','cues','preferences'])delete p[k]
     const result=await call({study:true,d:world,spec:checks})
     if(snapshot!==JSON.stringify(d)||controls!==JSON.stringify(config())){out.replaceChildren();return}
     if(result.cancelled){out.textContent='已取消';return}
     if(result.error)throw Error(result.error)
     const {summary,runs,branches}=result
     const who=d.people.find(x=>role(x)===checks.role)
     const strategy=k=>({auto:'原策略',wait:'尽量等待'})[k]||k
     const seats=Object.entries(summary.byStrategy).map(([k,g])=>'<h4>'+e(strategy(k))+' · '+g.passed+' 个有效局</h4>'+d.people.map(p=>{
       const r=role(p),m=g.seats[r]
       const count=runs.filter(x=>x.ok&&x.strategy===k&&x.active[r]&&!x.idleOnly.includes(r)).length
       return '<p>'+e(p.name)+'　有行动 '+count+' 局 · 仅等待 '+m.noNonIdleRuns+' 局 · 未轮到 '+m.inactiveRuns+' 局</p>'
     }).join('')).join('')
     // Only re-run coordinates that this game's controller can reproduce exactly.
     const playable=r=>r.ok&&r.masterSeed===17&&Array.isArray(r.pathForRole)
     const link=(r,i,text)=>playable(r)?'<button data-view-run="'+i+'">'+text+'</button>':text+'（离线查见证）'
     const success=runs.filter(r=>r.ok)
     const streamSummary=['initial','policy','channel'].map((key,i)=>{
       const values=[...new Set(success.map(r=>r.streams?.[key]).filter(Number.isInteger))]
       const range=values.length===1?'固定 '+values[0]:values.length?values.join('、'):'未观测'
       return ['初始化','策略','信道'][i]+' '+range
     }).join('，')
     const coordinates='<p>物理主种 '+(checks.masterSeed==='seed'?'随样本号改变':'固定 '+e(String(checks.masterSeed??17)))+
       '。有效局的实际随机流　'+e(streamSummary)+'。</p>'+
       '<small>主种固定时，同一时刻、同一路径的察觉抽样可重复。检验察觉请只换物理主种，同时核对发出次数、接触和内容。更换主种也可能影响其他物理随机事件。非游戏坐标需用同一配置离线复验。</small>'
     const same=summary.sameOutcomeDifferentPaths||[]
     const witnesses=same.slice(0,3).map(x=>'<p>'+e(Object.entries(x.outcome).map(([key,v])=>Object.entries(v).map(([field,n])=>(d.meters?.find(m=>'meter'+m.id+key===field)?.name||(field==='score'+key?d.unit:field))+' '+n).join('、')).join(' / '))+'　'+x.witnesses.map(w=>{
       const i=runs.findIndex(r=>r.ok&&r.witness===w)
       return i<0?'':link(runs[i],i,runs[i].seed+' · '+e(strategy(runs[i].strategy)))
     }).join(' ')+'</p>').join('')
     const valid=branches.filter(x=>x.ok)
     const branchInfo=branches.length?'<h4>改选验证 · 有效 '+valid.length+' / '+branches.length+'，失败 '+(branches.length-valid.length)+'</h4>'+
       branches.map(x=>'<p>开局 '+e(String(x.seed))+' · 第 '+e(String(x.step))+' 步　'+(x.ok?
         (x.outcomeChanged==null?'有效，未指定比较终值':x.outcomeChanged?'所选终值改变':'所选终值相同'):
         '失败，已排除 · '+e(x.error||'未返回有效证据'))+'</p>').join(''):''
     out.innerHTML='<h3>'+e(who.name)+' · 完成 '+summary.passed+' / '+summary.requested+'，失败 '+summary.failed+'</h3>'+coordinates+
     Object.entries(summary.byStrategy).map(([key,row])=>{
       const m=row.seats[checks.role],ok=runs.filter(r=>r.strategy===key&&r.ok)
       const u=ok.map(r=>r.utility?.[checks.role]).filter(Number.isFinite)
       return '<p><b>'+e(strategy(key))+' · '+row.passed+'/'+row.requested+'</b><br>没有非等待行动 '+m.noNonIdleRuns+' 局，完全无行动资格 '+m.inactiveRuns+' 局。'+
         (u.length?'终局效用范围 '+Math.min(...u)+' 至 '+Math.max(...u):'未得到数值效用。')+
         Object.entries(row.events).map(([k,v])=>'<br>'+e(k==='focus'&&!$('#auditSpec').value.trim()?$('#tracked').selectedOptions[0].textContent+' · '+$('#criterion').selectedOptions[0].textContent:k)+' 命中 '+v.runs+' / '+row.passed+' 局，共 '+v.matches+' 次').join('')+'</p>'
     }).join('')+'<small>仅统计所选样本，执行动作不等于送达或成交。等待本身也可能是策略。</small>'+
     '<details><summary>各席行动与空转</summary>'+seats+'</details><h4>终值相同、行动路径不同 · '+same.length+' 组</h4>'+witnesses+
     branchInfo+runs.map((r,i)=>'<p>'+r.seed+' · '+e(strategy(r.strategy))+'　'+(r.ok?link(r,i,'从本席重看'):e(r.error||'失败'))+'</p>').join('')+
     '<button id="report">下载私有报告</button>'
     $('#report').onclick=()=>save({checks,summary,runs,branches},'author-private')
     out.querySelectorAll('[data-view-run]').forEach(btn=>btn.onclick=()=>{
       const r=runs[+btn.dataset.viewRun]
       if(!playable(r))return
       if(snapshot!==JSON.stringify(d)){out.textContent='工程已更改，请重新验真';return}
       watch(checks.role,r.seed,r.pathForRole)
     })
   }catch(error){out.textContent=error.message}
 }
}