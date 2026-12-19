import {esc,parseDoc} from './model.js'

function archive(file){
 return new Promise((resolve,reject)=>{
  const r=new FileReader()
  r.onload=()=>resolve(r.result.split(',')[1])
  r.onerror=()=>reject(r.error)
  r.readAsDataURL(file)
 })
}
async function ask(run,job){
 const result=await run(job,false)
 if(result.cancelled)throw Error('已取消')
 if(result.error)throw Error(result.error)
 return result
}
export async function openModules(file,run){
 const {world,files,origins}=await ask(run,{author:'open',archive:await archive(file)})
 const d=parseDoc(world)
 return [d,{files,origins,initial:structuredClone(d)}]
}
const labels={condition_missed:'条件未满足',rank_filtered:'对象不符合筛选',no_legal_candidate:'本步没有合法对象或动作',lower_priority:'被更高优先级压过',weighted_out:'同优先级抽选未中',selected:'本轮选中'}
export function tools(app,d,layout,run,update,adopt){
 const panel=document.createElement('details')
 panel.className='panel'
 panel.innerHTML='<summary>模块工程 · 世界调试器'+(layout?' · 保留原分卷':'')+'</summary><p>仅供作者。模块 ZIP 仅含世界分卷和私人设定。保留外层台词与舞台请另存完整工程。单文件重新分卷会使用标准路径。</p><div class="row"><button type="button" id="zipOut">导出模块 ZIP</button>'+(layout?'<button type="button" id="zipNew">重新分卷下载</button>':'')+'<label>替换地点与路段 <input type="file" id="tileMap" accept=".tmj"></label></div>'+
 (d.routes?.length?'<details id="routeEdit"><summary>出发时段与通行者 · '+d.routes.length+' 条路</summary><p>含起止步。在途不受后来封路影响。留空用全程，勾选全部表示今后新增角色也可走。改完请先应用。</p>'+
 d.routes.map((r,i)=>'<details data-road="'+i+'"><summary>'+esc(d.places.find(x=>x.id===r.source)?.name)+' → '+esc(d.places.find(x=>x.id===r.target)?.name)+' · '+esc(r.duration??1)+' 步 · '+esc(d.resource)+' −'+esc(r.cost)+' · 第 '+esc(r.firstStep??1)+'–'+esc(r.lastStep??d.rounds)+' 步 · '+(r.travelers?.map(id=>esc(d.people.find(x=>x.id===id)?.name)).join('、')||'全员')+'</summary><div class="grid">'+
 ['firstStep','lastStep'].map((key,j)=>'<label>'+(j?'最晚出发':'最早出发')+'<input type="number" min="1" max="'+d.rounds+'" data-time="'+key+'" placeholder="'+(j?d.rounds:1)+'" value="'+esc(r[key]??'')+'"></label>').join('')+'</div>'+
 d.people.map(p=>'<label class="inline"><input type="checkbox" value="'+p.id+'" '+(!r.travelers||r.travelers.includes(p.id)?'checked':'')+'>'+esc(p.name)+'</label>').join('')+'</details>').join('')+
 '<button type="button" id="applyRoads">检查并应用路段修改</button><p role="alert"></p></details>':'')+
 '<h3>全自动试跑（不含刚才的玩家操作）</h3><p>从开局重新执行所有角色策略。即使开局号相同，玩家选择不同也会改变结果。</p><div class="row"><select aria-label="观察角色">'+d.people.map(p=>'<option value="r'+Number(p.id)+'">'+esc(p.name)+'</option>').join('')+'</select><label>开局号 <input id="probeSeed" type="number" min="0" max="4294967295" value="0"></label><label>第几步 <input id="probeTurn" type="number" min="1" max="'+Number(d.rounds)+'" value="1"></label><button type="button" id="debugRun">看实际选择与规划</button></div><div role="status" style="overflow-wrap:anywhere"></div>'
 app.prepend(panel)
 const get=s=>panel.querySelector(s),out=get('[role=status]')
 const capabilities=document.createElement('details')
 capabilities.innerHTML='<summary>规模、传话与实际交割 · 查本版规则</summary><p role="note"></p>'
 const input=document.createElement('label')
 input.textContent='试走 Creator Kit 路线 · 导入 plan 输出（只在当前草稿重跑，不写入规则）'
 const file=document.createElement('input')
 file.type='file';file.accept='.json';file.id='planIn'
 file.onchange=async()=>{try{if(file.files[0])await adopt(file.files[0])}catch(error){out.textContent=error.message}finally{file.value=''}}
 input.append(file)
 panel.append(input,capabilities)
 capabilities.ontoggle=async()=>{
  if(!capabilities.open)return
  const note=capabilities.querySelector('p')
  try{
   const {spec}=await ask(run,{author:'spec'})
   const base=spec.extended.base
   const extended=Object.entries(base).some(([key,n])=>d[key].length>n)
   note.textContent=(extended?'扩展规模，可用 '+spec.extended.kinds.join(' / ')+'。':'常规规模。')+
    '当前 '+d.people.length+' 席、'+d.places.length+' 地、'+d.actions.length+' 项。超过 '+base.people+' 席、'+base.places+' 地或 '+base.actions+' 项进入扩展规模，每席含等待最多 '+spec.extended.maxPerSeatIncludingIdle+' 项，最多 '+spec.extended.maxDeliveryEdges+' 条送达边，初始字段超过 '+spec.extended.compactAboveFields+' 个时压缩，初始数据最多 '+spec.extended.maxInitialBytes+' 字节。点「检查」验证实际工作量。'+
    (spec.capabilities.channels?' 信道在专业声明 channels 或对应模块中调整。公开前置仅表示已经发生，收到消息请查 inbox，成交请查收据和实际持有。':'' )
   for(const edge of d.channels||[]){
    const name=id=>id===-1?'任意':d.people.find(p=>p.id===id)?.name||'未知'
    const row=document.createElement('p')
    row.textContent=name(edge.source)+' → '+name(edge.target)+' · 察觉 '+(edge.detection??d.detection??100)+'% · 披露 '+(edge.disclosure??100)+'% · '+(edge.shifts?.length||0)+' 条替换'
    note.after(row)
   }
   capabilities.ontoggle=null
  }catch(err){note.textContent=err.message}
 }
 if(layout){
  const paths=JSON.parse(layout.files['manifest.json']).modules
  const section=document.createElement('details')
  section.innerHTML='<summary>让 AI 只改一个文件</summary><p>选原卷，复制一份给 AI，粘回完整 JSON。会保留其他卷的当前修改，检查后再应用。内容可能包含私人设定。</p><select aria-label="模块路径" style="max-width:100%">'+paths.map(x=>'<option>'+esc(x)+'</option>').join('')+'</select><button type="button" id="readPart">读取当前卷</button><textarea aria-label="待修改的模块" rows="7" style="width:100%"></textarea><button type="button" id="applyPart">检查并应用此卷</button>'
  panel.insertBefore(section,out)
  const choice=section.querySelector('select'),text=section.querySelector('textarea')
  choice.onchange=()=>{text.value=''}
  section.querySelector('#readPart').onclick=async()=>{
    try{const r=await ask(run,{author:'part',d,layout,path:choice.value});text.value=r.body;text.select();out.replaceChildren()}
    catch(err){out.textContent=err.message}
  }
  section.querySelector('#applyPart').onclick=async()=>{
    try{
      const r=await ask(run,{author:'part',d,layout,path:choice.value,body:text.value})
      const fresh=parseDoc(r.world)
      if(confirm('已通过 SDK 检查。替换 '+choice.value+' 并保留其他卷？')){
       Object.assign(layout,{files:r.files,origins:r.origins,initial:structuredClone(fresh)})
       update(fresh)
      }
    }catch(err){out.textContent=err.message}
  }
 }
 const bind=(id,handler,event='onclick')=>{if(get(id))get(id)[event]=async()=>{
  try{out.replaceChildren();await handler()}catch(e){out.textContent=e.message}
 }}
 for(const id of ['#zipOut','#zipNew'])bind(id,async()=>{
  const {archive}=await ask(run,{author:'pack',d,layout:id==='#zipOut'?layout:null})
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([Uint8Array.from(atob(archive),x=>x.charCodeAt(0))],{type:'application/zip'}))
  link.download=d.title+'.zip';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 })
 if(d.routes?.length)get('#applyRoads').onclick=async()=>{
  const next=structuredClone(d),message=get('#routeEdit [role=alert]')
  try{
   for(const box of panel.querySelectorAll('[data-road]')){
    const r=next.routes[+box.dataset.road]
    for(const t of box.querySelectorAll('[data-time]')){
      if(t.value==='')delete r[t.dataset.time]
      else if(!t.checkValidity())throw Error('请填写总步数内的出发步')
      else r[t.dataset.time]=t.valueAsNumber
    }
    const list=[...box.querySelectorAll(':checked')].map(x=>+x.value)
    if(!list.length)throw Error('每条路至少允许一名角色通行')
    const prior=r.travelers||d.people.map(x=>x.id)
    if(list.length!==prior.length||!prior.every(id=>list.includes(id))){
      if(list.length===d.people.length)delete r.travelers
      else r.travelers=list
    }
   }
   await ask(run,{author:'pack',d:next,layout})
   update(next)
  }catch(err){message.textContent=err.message}
 }
 bind('#tileMap',async()=>{
  const file=get('#tileMap').files[0];if(!file)return
  get('#tileMap').value=''
  if(file.size>15*1024**2)throw Error('地图超过 15 MB')
  const {world}=await ask(run,{author:'map',d,map:JSON.parse(await file.text())})
  if(confirm('用 '+world.places.map(x=>x.name).join('、')+' 和 '+world.routes.length+' 条单向路段替换原地图？按地点编号保留引用。'))update(parseDoc(world))
 },'onchange')
 bind('#debugRun',async()=>{
  const seed=get('#probeSeed').valueAsNumber,turn=get('#probeTurn').valueAsNumber
  if(!Number.isInteger(seed)||seed<0||seed>=2**32)throw Error('请填写有效开局号')
  const {report:r}=await ask(run,{author:'debug',d,layout,role:get('[aria-label=观察角色]').value,seed,turn})
  const line=text=>{const p=document.createElement('p');p.textContent=text;out.append(p)}
  const action=id=>id==null?'本步不行动':r.labels?.[id]?r.labels[id]+' ('+id+')':id
  const to=row=>{const target=d.people.find(p=>'r'+p.id===row.target);return target?' → '+target.name:''}
  line(r.name+' · 第 '+turn+' 步 · '+r.location.file+' · '+r.location.field+' · '+(r.active?r.selected.map(action).join(' + ')||'等待':'未轮到该席'))
  const plan=r.decision.planning
  if(plan){
    line('本人预计 · 向前看 '+plan.horizon+' 步，检查 '+plan.expanded+' 个节点。预估净值 '+(plan.estimate??'未知')+'，只执行当下决定。')
    for(const item of plan.path||[])line('第 '+item.step+' 步 · '+action(item.id)+' · '+item.kind)
    line('选策依据 · '+({chosen:'选择当前估值最高的可行首步',wait:'等待',no_positive:'没有正净值的可行计划'}[plan.reason]||plan.reason))
    const limits={attempts:'部分目标已用尽尝试次数',history:'部分方案缺少本人收到的证据',unpriced:'部分行动未估值',future_gate_or_response:'部分未来条件或回应无法预知',transition_cap:'达到搜索上限，仅比较已找到的候选'}
    if(plan.limits?.length)line('估算边界 · '+(Array.isArray(plan.limits)?plan.limits.map(k=>limits[k]||k).join('，'):plan.limits))
  }
  for(const row of r.evidence)line('决策前已见 · 第 '+row.step+' 步 · '+row.sender+to(row)+' · '+(row.action||'仅知接触')+' '+row.kind)
  for(const row of r.delivered)line('本步结算后收到 · '+row.sender+to(row)+' · '+(row.action||'只见往来')+' '+row.kind)
  line('本人地点 · '+[r.before,r.after].map(v=>d.places.find(p=>p.id===v.location)?.name||'在途中').join(' → ')+' · '+d.resource+' '+r.before.energy+' → '+r.after.energy)
  for(const item of r.transfers){
   const name=id=>d.people.find(p=>p.id===id)?.name
   const title=d.actions.find(a=>a.id===item.actionId)?.name
   line('第 '+item.turn+' 步收据 · '+title+' (#'+item.actionId+') · '+name(item.seller)+' → '+name(item.buyer)+' · '+(item.settled?'已成交':'未成交，原因未知'))
  }
  for(const [key,item] of Object.entries(r.afterGoods))line(item.name+' · '+r.beforeGoods[key].count+' → '+item.count)
  for(const [i,pass] of (r.decision.passes||[]).entries()){
   line('选择 '+(i+1)+' · 可用 '+pass.legal.map(action).join('、'))
   for(const row of pass.rules){
    const {source,rule}=r.rules[row.rule]
    line(source.file+' → '+source.field+' · '+rule.when+' → '+rule.kind+' '+(d.actions.find(x=>x.id===rule.action)?.name||'')+' · 优先级 '+row.priority+' · '+(labels[row.status]||row.status)+(row.failed?' · '+JSON.stringify(row.failed):''))
   }
  }
  const detail=document.createElement('details');detail.innerHTML='<summary>本席观测与决策记录</summary><pre style="white-space:pre-wrap"></pre>'
  detail.querySelector('pre').textContent=JSON.stringify(r,null,2);out.append(detail)
 })
}
