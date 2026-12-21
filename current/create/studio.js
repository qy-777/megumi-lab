import {auditor} from './auditor.js'
import {moments,trace,diff} from './turns.js'
import {mount,backdrop,reunion,closing} from './theatre.js'
import {dialoguePanel,setBook,book} from './dialogue.js'
import {tools as moduleTools,openModules} from './modules.js'
let layout=null
import {editPreferences} from './preferences.js'
import {rehearse} from './rehearse.js'
import {advise,poster,checkpoint,compareRuns} from './insight.js'
import {buildFetch,openSample,playback,hasSample,takeEarly,sampleFile} from './instant.js'
let sample=null,sampleDoc=null,publicDemo=null,screening=null
import {dynamics,endings,delaySheet} from './dynamics.js'
import {timetable,sizes} from './schedule.js'
import {verifyDialog} from './proof.js'
import {editChecks,leaves} from './checks.js'
import {workshop,problemAt} from './guide.js'
import {estimates,report,externalDecision} from './estimates.js'
import {stocks,goods,terms} from './stocks.js'
import {behavior} from './behavior.js'
import {assignments} from './assign.js'
import {limits,configureBuild,deadlineWarnings,blank,action,esc as e,get,parseDoc,person,picture,role,seed} from './model.js'
import {editor,tabs} from './editor.js'
import {renderGame} from './play.js'
import {importCard} from './card.js'
const $=id=>document.getElementById(id),app=$('app'),storage='megumi.creation.v1.'
const buildResponse=await buildFetch
if(!buildResponse.ok)throw Error('构建清单下载失败')
const build=await buildResponse.json()
$('sdk').textContent='候选 '+build.version
configureBuild(build.author)
const pacts=build.author.verified.pledges
const trade=build.author.verified.trades
let doc,tab,mode='home',open=new Set(),game,scroll=0,id,dirty=false,serial=0,busy=false,asset,timeout
const notify=(msg,delay=3800)=>{
 clearTimeout(timeout)
 $('toast').textContent=msg;$('toast').hidden=!msg
 if(delay)timeout=setTimeout(()=>$('toast').hidden=true,delay)
}
function library(){
 const entries=[]
 try{
 for(let i=0;i<localStorage.length;i++){
   const key=localStorage.key(i)
   if(key.startsWith(storage)){
     try{const {date,world}=JSON.parse(localStorage.getItem(key));entries.push({date,title:world.title,id:key.slice(storage.length)})}catch{}
   }
 }
 }catch{}
 return entries.sort((a,b)=>b.date-a.date).map(x=>'<div class="panel spread"><div><b>'+e(x.title)+'</b><br><small>'+new Date(x.date).toLocaleString()+'</small></div><button data-load="'+e(x.id)+'">继续编辑 →</button></div>').join('')
}
function home(){
 $('intro')?.remove()
 if(new URLSearchParams(location.search).has('demo'))history.replaceState(null,'',location.pathname)
 mode='home'
 if(new URLSearchParams(location.search).has('mine')){
   app.innerHTML='<h1>我的作品</h1><p>保存在当前浏览器。换设备前请下载完整工程。</p><div class="row"><button data-do="open">从文件打开</button><a href="./">新建作品 →</a></div>'+(library()||'<p>还没有保存的作品。打开工坊，点击保存后会出现在这里。</p>')
   return
 }
 app.innerHTML=`<div class="lead"><h1>你来定规则，换个人试试</h1><p>从一次求助、一笔交易或一班调度开始。</p></div>
 <button class="launch primary guided-start" data-do="guided"><strong>跟着做第一局　→</strong><small>安排谁先行动，选对象和份数，再换个视角看消息有没有送到。</small></button>
 <div class="grid"><button class="launch" data-do="new"><strong>＋ 从空白新建</strong><small>从两个可改名的角色和一个地点开始</small></button>
 <button class="launch" data-do="sample"><strong>改编《开演前的最后一盏灯》 ↗</strong><small>借灯、回应、接上电源。看看一个请求怎样改变三个人的选择。</small></button></div>
 ${pacts?'<div class="panel"><b>先试玩，或直接改一份</b><div id="featured"></div></div>':''}
 <div class="panel spread"><div><b>收到一个世界？</b><br><small>打开工程继续编辑，或载入试玩包直接游玩。</small></div><button data-do="open">打开文件${build.files['author.py']?' · JSON / ZIP':''}</button></div>
 <p><a href="https://github.com/qy-777/megumi-lab/releases/download/lab-kit-rc23-stable1/Creator-Kit.zip">下载创作规范和离线验真工具 · Windows x64</a></p>
 <div class="spread"><h2>本机作品库</h2>${doc?'<button data-do="resume">返回当前作品</button>':''}</div>
 ${library()||'<p>尚未保存作品。保存只写入这个浏览器，下载工程可长期保留。</p>'}`
 scrollTo(0,0)
 const list=$('featured')
 if(list)fetch('./demos/index.json').then(r=>r.json()).then(entries=>{
  if(!list.isConnected)return
  list.innerHTML=entries.filter(row=>!row.unlisted&&/^[a-z0-9]+$/i.test(row.id)).map(row=>'<div class="spread"><span>'+e(row.title)+'</span><div class="row"><a href="?demo='+row.id+'&mode=play">试玩</a><a href="?demo='+row.id+'&mode=edit">改编</a></div></div>').join('')
 }).catch(()=>{list.textContent='示例清单暂时无法下载'})
 if(location.search==='?open=1'){
   app.querySelector('[data-do=open]').focus()
   history.replaceState(null,'',location.pathname)
 }
}
const published=new WeakSet()
function start(d,key,section='world',editing=true,source=null,dialogue=null){
 setBook(d,published.has(dialogue)?{...dialogue,stage:{...dialogue.stage,images:{}}}:dialogue)
 backdrop(dialogue?.stage)
 layout=source
 doc=d;tab=section;id=key||crypto.randomUUID();dirty=false;open=new Set();game=null;scroll=0;if(editing)edit()
}
function edit(){
 mode='edit'
 app.innerHTML=editor(doc,tab,open,!!game,trade,pacts)
 if(build.files['worldkit_audit.py'])auditor(app,doc,job=>withRecovery(job,false),(seat,seed,path)=>compute({...init(),seat,seed,path,step:0,tour:true,autos:path.map(()=>true)}))
 if(tab==='actions')dialoguePanel(app,doc,touch)
 if(build.files['author.py'])moduleTools(app,doc,layout,withRecovery,d=>{doc=d;touch();edit()},async file=>{
   if(file.size>1024*1024)throw Error('计划文件过大')
   const {runtime,seed,seat,path,title}=JSON.parse(await file.text())
   if(runtime!==build.version||title!==doc.title||!Number.isInteger(seed)||seed<0||seed>=2**32||
      !Array.isArray(path)||!path.length||path.length>doc.rounds||
      !path.every(row=>Array.isArray(row)&&row.length&&row.every(a=>typeof a==='string'&&a.length<128)))throw Error('请选择本作品同版本的 plan 输出')
   const name=doc.people.find(p=>role(p)===seat)?.name
   if(!name)throw Error('计划席位不存在')
   if(confirm('用当前草稿重跑 '+name+' 的 '+path.length+' 步选择？开局 '+seed+'。仅校验版本、标题与合法性，同名改稿可能产生不同结果。'))await compute({...init(),seed,seat,path,step:path.length})
 })
 if(tab==='send'){
   const size=$('fileSize')
   const blocked=[]
   for(const [key,label] of [['export','工程'],['package','试玩包']]){
     const button=app.querySelector('[data-do='+key+']')
     button.disabled=exportFile(key==='package').size>fileLimit
     if(button.disabled)blocked.push(label)
   }
   size.className=blocked.length?'warning':'muted'
   size.textContent=blocked.length?blocked.join('和')+'超过 15 MB 导入上限，已暂停下载。请减少角色立绘或地点背景后再试。':'每份文件最多 15 MB。'
 }
 scale()
}
function warnings(){
 const items=deadlineWarnings(doc)
 if(!items.length)return ''
 return '<div class="warning"><b>截止警告 · 仍可试玩</b><p>按前置并行、立即同意、不用移动估算。请求含答复至少两步，另需交割时至少三步。</p>'+
 items.map(x=>'<button data-warn="'+x.field+'">'+e(x.message)+' 调整 →</button>').join('')+'</div>'
}
function scale(){
 if(!$('scale'))return
 const issues=[]
 const {people,places,actions}=doc
 const group=(a,k)=>people.filter(p=>!a[k].length&&!a[k+'Team']||a[k].includes(p.id)||a[k+'Team']&&p.team.trim()===a[k+'Team'])
 const links=[]
 let pairs=0
 for(const k of ['people','places','actions']){
   const names=new Set()
   doc[k].forEach((row,i)=>{
     if(!row.name.trim()||names.has(row.name.trim()))issues.push([k+'.'+i+'.name','第 '+(i+1)+' 个'+tabs[k]+'缺名或重名'])
     names.add(row.name.trim())
   })
 }
 actions.forEach((a,i)=>{
   if(a.pledge){
     const p=a.pledge,name=id=>people.find(x=>x.id===id)?.name||'未指定'
     links.push('<div class="jobPreview"><button data-warn="actions.'+i+'.name">'+e(a.name)+'</button> '+e(name(p.to))+' 申请 → '+e(name(p.from))+' 决定 → 双方看实付与余额。最多 '+p.amount+' 份，授权后 '+p.term+' 步有效。</div>')
     return
   }
   const actionName=id=>actions.find(x=>x.id===id)?.name||'已失效'
   const sources=group(a,'owners').filter(p=>p.id!==a.offer?.seller)
   const direct=sources.map(p=>p.name).join('、')
   const cost=[...(a.cost?[doc.resource+' −'+a.cost]:[]),...(doc.stock||[]).filter(x=>a.spend?.['s'+x.id]).map(x=>x.name+' −'+a.spend['s'+x.id])]
   const requires=[...(a.requires===-1?[]:['本人完成「'+actionName(a.requires)+'」']),...a.needs.map(dep=>(people.find(p=>p.id===dep.person)?.name||'缺少角色')+'完成「'+actionName(dep.action)+'」')]
   const next=actions.filter(x=>x.requires===a.id||x.needs.some(dep=>dep.action===a.id))
   const advice=[]
   if(a.kind!=='deal'&&sources.length&&sources.every(p=>p.energy<a.cost||(doc.stock||[]).some(x=>(a.spend?.['s'+x.id]||0)>(x.start['r'+p.id]||0))))advice.push('发起人的初始资源都不够，请提高存量或调低成本。')
   if(a.kind==='ask'&&group(a,'targets').every(p=>p.energy<a.price))advice.push('无人付得起同意成本，请调整同意消耗。')
   const flow=a.kind==='deal'?((a.sellerNeeds||[]).length?'报价前需 '+a.sellerNeeds.map(dep=>(people.find(x=>x.id===dep.person)?.name||'已删除')+'完成'+actionName(dep.action)).join('、')+'。':'')+terms(doc,a)+' → '+direct+' 下一步可接受或谢绝。只有实际成交才换手。':
    direct+(cost.length?' · '+cost.join('，'):'')+(a.kind==='ask'?' → 下一步由 '+group(a,'targets').map(p=>p.name).join('、')+' 中被请求的人答复。同意方 '+doc.resource+' −'+a.price+'、'+doc.unit+' +'+a.reward+'。'+(a.follow?'再下一步发起人收尾才得':'同意即得'):a.sizes?' → 每份成功获得':' → 完成获得')+a.gain+' '+doc.unit
   links.push('<div class="jobPreview"><button data-warn="actions.'+i+'.name">'+e(a.name)+' ↗</button> <small>'+(a.public?'公开发送':a.kind==='ask'||a.directed?(a.trace?'第三人只见往来':'仅双方'):a.kind==='deal'?'承诺给受邀者，响应与收据仅双方':'仅本人')+'</small>'+
     (a.directed?'<small>发给 '+e(group(a,'targets').map(x=>x.name).join('、'))+' 中的其他人</small>':'')+
     (a.hold?'<p>对方可先说「'+e(a.hold)+'」，这时仍没有最终答复。</p>':'')+
     (a.near?'<small>需要双方同地</small>':'')+
     (requires.length?'<p>'+(a.kind==='deal'?'接受前需 ':'先等 ')+e(requires.join(' 和 '))+'</p>':'')+'<div>'+e(flow)+'</div>'+
     (next.length?'<small>后续可用于 '+e(next.map(x=>x.name).join('、'))+'</small>':'')+
     (advice.length?'<div class="warning">'+e(advice.join(' '))+'</div>':'')+'</div>')
   const issue=(f,msg)=>issues.push(['actions.'+i+'.'+f,a.name+' · '+msg])
   if(a.deadline>doc.rounds)issue('deadline','请调整截止步数')
   for(const k of a.kind==='task'?['owners']:['owners','targets'])
     if(a[k+'Team']&&!people.some(p=>p.team.trim()===a[k+'Team']))issue(k+'Team','职责组无人，请重新分配')
   for(const dep of a.needs){
     const src=actions.find(b=>b.id===dep.action)
     if(!src?.public||!group(src,'owners').some(p=>p.id===dep.person))issue('needs','前置失效，请检查公开范围')
   }
   if(a.kind==='ask'||a.directed)for(const p of group(a,'owners')){
     const count=group(a,'targets').filter(q=>p!==q).length
     if(!count)issue('targets',p.name+'没有可选对象，请选另一位接收者')
     pairs+=count
   }
 })
 if($('links'))$('links').innerHTML=links.join('')
 $('scale').innerHTML='<small>'+people.length+' 人 · '+places.length+' 地 · '+actions.length+' 项行动'+(pairs?' · '+pairs+' 个发送方向':'')+(pairs>20?' · 复杂世界请点检查，超限时可按职责分组':'')+'</small>'+
 (issues.length?'<br><button data-fix="'+issues[0][0]+'">定位 · '+e(issues[0][1])+'</button>':'')+warnings()
}
function touch(){app.querySelector("#authorAudit")?.refresh();delete doc.completionLayout;dirty=true;game=null;if(mode==='edit'){scale();$('issues').replaceChildren()}}
function leave(){return !dirty||confirm('当前修改还没有保存。仍要打开另一份作品吗？')}
function preparing(error){
 mode='loading'
 app.innerHTML='<div class="lead"><h1 role="status">'+(error?'试玩包未能打开':'正在准备试玩…')+'</h1>'+(error?'<p role="alert">'+e(error)+'</p>':'')+'<button id="back">返回</button></div>'
 $('back').onclick=home
 scrollTo(0,0)
}
function revealField(el){
 for(let p=el.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true
}
function fail(msg,field){
 if(mode==='edit'&&layout&&field){
  const path=Object.keys(layout.origins).filter(x=>field===x||field.startsWith(x+'.')).sort((a,b)=>b.length-a.length)[0]
  if(path){const src=layout.origins[path];msg=src.file+' → '+src.field+field.slice(path.length)+' · '+msg}
 }
 if(mode==='loading')return preparing(msg)
 if(field&&doc){
   msg=problemAt(doc,field)+' · '+msg
   const [k,i]=field.split('.')
   tab=tabs[k]?k:'world'
   if(i!==undefined)open.add(k+'.'+i)
   if(k==='actions'&&doc.actions[i]?.kind==='deal')open.add('actions.'+i+'.costs')
   if(/^actions\.\d+\.(needs|owners|targets)/.test(field))open.add(field.replace(/Team$/,''))
   edit()
 }
 if(!$('issues'))return notify(msg)
 $('issues').innerHTML='<div class="error" role="alert">'+e(msg)+'</div>'
 const el=field&&app.querySelector('[data-field="'+CSS.escape(field)+'"],[data-list="'+CSS.escape(field)+'"]')
 if(el){
   revealField(el)
   el.setAttribute('aria-invalid',true);el.focus({preventScroll:true})
   el.scrollIntoView({block:'center'})
 }else $('issues').scrollIntoView({block:'center'})
 notify(msg)
}
function save(){
 try{
  localStorage.setItem(storage+id,JSON.stringify({date:Date.now(),world:doc,layout,dialogue:book()}))
  dirty=false;notify('已保存到本机作品库。')
 }catch{notify('浏览器空间不足或禁止存储，请下载工程。')}
}
const fileLimit=15*1024*1024
function exportFile(play){
 const body=JSON.stringify({type:play?'play':'project',runtime:build.version,world:doc,presentation:book()},null,2)
 return new Blob([body],{type:'application/json'})
}
function download(play){
 const file=exportFile(play)
 if(file.size>fileLimit)return notify('超过 15 MB 导入上限，请减少图片后再导出。')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(file)
 a.download=(doc.title||'world').replace(/[^\p{L}\p{N}-]+/gu,'_')+(play?'.play.json':'.world.json')
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 notify('已生成本地文件。它包含作者设置的全部私人条件。')
}
let planMenu,picks=[]
function basket(){
 if(assistantOpen)refreshGuide()
 if(!$('basket'))return
 const {next,exact}=planMenu(null,picks,game.frames[game.step].space)
 const frame=game.frames[game.step]
 const choice=id=>frame.choices.find(x=>x.id===id)
 const selected=picks.map(choice)
 // Quote only. SDK planMenu controls appendability and submission.
 const axes=[['行动名额',doc.slots,x=>x.kind==='idle'?0:1],[doc.resource,frame.energy,x=>x.cost],
   ...(doc.stock||[]).filter(x=>x.type==='supply').map(x=>[x.name,frame.inventory['s'+x.id],a=>a.fees?.['s'+x.id]||0])]
 const totals=axes.map(([name,limit,fee])=>{
   const used=selected.reduce((sum,x)=>sum+fee(x),0)
   return {name,fee,used,left:limit-used}
 })
 $('planQuote').textContent=totals.map(x=>x.name+' 占用 '+x.used+' / 余 '+x.left).join('　')
 const buttons=Array.from(app.querySelectorAll('[data-pick]'))
 for(const el of buttons){
   el.disabled=!next.has(el.dataset.pick)
   const chosen=picks.includes(el.dataset.pick)
   el.classList.toggle('selected',chosen)
   el.setAttribute('aria-pressed',String(chosen))
   el.querySelector('.whyPlan')?.remove()
   if(el.disabled){
    const msg=document.createElement('small')
    msg.className='whyPlan'
    const x=choice(el.dataset.pick)
    const shortage=totals.filter(axis=>axis.fee(x)>axis.left).map(axis=>axis.name+'不足')
    if(x.kind==='task'&&selected.some(a=>a.kind==='task'&&x.index===a.index&&(x.peer===a.peer||doc.actions[x.index].once)))shortage.push('这项已选数量')
    msg.textContent=chosen?'已在计划中':shortage.join('、')||'不能与已选行动一起执行'
    el.append(msg)
   }
 }
 $('cart').textContent=picks.map(id=>buttons.find(x=>x.dataset.pick===id).querySelector('b').textContent).join(' ＋ ')||'选一项或多项，再一起执行。'
 app.querySelector('[data-do=commit]').disabled=!exact
 app.querySelector('[data-do=undo]').disabled=!picks.length
 for(const k of ['wait','until']){
   const el=app.querySelector('[data-do='+k+']')
   if(el)el.disabled=!!picks.length
 }
}
function screeningFrame(step){
 if(!screening||step<0||step>doc.rounds)return
 const {record}=screening
 game={...initFor(doc),seed:record.seed,package:true,screening:true,
   frames:record.frames.slice(0,step+1),path:record.path.slice(0,step),autos:Array(step).fill(true),
   step,verified:step===doc.rounds}
 if(game.verified)Object.assign(game,record.end)
 playView()
}
function showControls(){
 const {entry}=screening
 const row=document.createElement('div')
 row.className='quickwait reel'
 if(game.screening){
   row.innerHTML='<b>作者自动对照 · 第 '+game.step+' / '+doc.rounds+' 步</b><small>本席策略实跑 · 开局 '+game.seed+'。接手后按你的选择重新计算。</small>'
   const act=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;row.append(b)}
   if(entry.highlight&&game.step<entry.highlight-1)act('看第 '+entry.highlight+' 步',()=>screeningFrame(entry.highlight))
   if(game.step<doc.rounds)act('下一步',()=>screeningFrame(game.step+1))
   if(game.step+1<doc.rounds)act('看结局',()=>screeningFrame(doc.rounds))
   if(game.step>0)act('上一步',()=>screeningFrame(game.step-1))
   act(game.step===doc.rounds?'从开局接手':'从这里接手',()=>{
      if(game.step===doc.rounds)screeningFrame(0)
      game={...game,screening:false};playView();warm()
   })
 }else{
   const link=document.createElement('a')
   link.textContent='看自动原局 · 开局 '+screening.record.seed
   link.href='?demo='+publicDemo.name+'&mode=play&watch=1'
   row.append(link)
 }
 if(game.verified||game.screening){
   for(const alt of entry.compares||[]){
     const link=document.createElement('a')
     link.href='?demo='+alt.id+'&mode=play&watch=1&at='+game.step
     link.textContent='对照 · '+alt.label
     row.append(link)
   }
 }
 if(game.step)app.querySelector('#latest').append(row)
 else $('options').prepend(row)
}
function playView(){
 $('intro')?.remove()
 mode='play';picks=[];app.innerHTML=renderGame(doc,game);basket();extras();
 if(game.package&&sampleDoc===doc&&publicDemo){
   if(screening)showControls()
   if(game.opening&&game.step===0){
     const intro=document.createElement('details')
     intro.className='challenge'
     intro.innerHTML='<summary>开场 · 第 '+(game.seed+1)+' 组</summary>'+
       game.opening.map(line=>'<p>'+e(line)+'</p>').join('')+
       '<small>从八组引擎记录随机抽取首帧，后续按相同开局号在本机计算。</small>'
     app.prepend(intro)
     intro.insertAdjacentHTML('afterend','<small id="warmStatus">'+e(warmPhase||'启动计算线程')+'</small>')
   }
   const url=new URL('.',location.href)
   url.search=new URLSearchParams({demo:publicDemo.name,mode:'play',seed:game.seed,seat:game.seat,hash:publicDemo.digest,sdk:build.version})
   const box=document.createElement('details')
   box.className='challenge'
   box.innerHTML='<summary>发同题挑战 · 扫码从同一开局接管</summary><p>对方从第一步自己选。链接只含公开作品版本与开局号，不带选择、估值和结局。</p><input readonly aria-label="挑战链接"><button>复制链接</button>'
   const input=box.querySelector('input')
   input.value=url.href
   box.querySelector('button').onclick=async()=>{try{await navigator.clipboard.writeText(input.value);notify('已复制同题链接')}catch{input.select();notify('请手动复制链接')}}
   box.ontoggle=async()=>{
     if(!box.open||box.querySelector('img'))return
     if(!window.qrcode)await new Promise(resolve=>{
       const tag=document.createElement('script')
       tag.src='../py/qrcode.js'
       tag.onload=tag.onerror=resolve
       document.head.append(tag)
     })
     if(!box.open||box.querySelector('img')||!window.qrcode)return
     const qr=window.qrcode(0,'M')
     qr.addData(url.href);qr.make()
     box.insertAdjacentHTML('beforeend',qr.createImgTag(4,16,'同题二维码'))
   }
   $('options').append(box)
 }
 if(game.instant&&game.package){
   if(game.step===doc.rounds&&game.verified){
     const pivotal=game.path.findIndex((id,i)=>game.frames[i].choices.some(x=>x.id===id&&['take','pass','yes','no'].includes(x.kind)))
     const frame=pivotal<0?0:pivotal
     const card=document.createElement('div')
     card.className='quickwait'
     card.innerHTML='<button data-frame="'+frame+'">回到第 '+(frame+1)+' 步，换个决定</button><small>保留之前的经历和随机条件。重新出手后，从这里改写后续。</small>'
     app.querySelector('.options h2').after(card)
   }
   if(sample?.prefix){
     const info=document.createElement('small')
     info.className='sample-note'
     info.textContent='快速开局 · 8 组初始条件随机选一组，前四步可立即选择。后续由本机按相同种子和行动继续计算。'
     app.append(info)
   }else{
   const roll=app.querySelector('[data-do=reroll]')
   roll.textContent='换开局'
   roll.dataset.do='swapSample'
   const info=document.createElement('details')
   info.className='sample-note'
   info.innerHTML='<summary>快速试玩 · 两种开局，所有选择均可改</summary>每一步取自引擎预先算好的本席记录。填写估价、改编或自由抽取将加载完整引擎。<button data-do="reroll">自由抽取新局</button>'
   app.append(info)
   }
 }
 if(game.step===doc.rounds&&!game.eye&&game.verified&&$('atlas')){
   const graph=$('atlas'),details=document.createElement('details'),panels=app.querySelector('.journey')
   details.innerHTML='<summary>逐步回看 · 收支、目标与高级记录</summary>'
   panels.before(graph,details)
   details.append(panels)
   graph.classList.add('panel')
   for(const x of [...panels.querySelectorAll('button[data-do="portrait"],button[data-do="restart"],.contrast')])graph.append(x)
   const share=[...panels.querySelectorAll('details')].find(x=>x.querySelector('input[aria-label="挑战链接"]'))
   if(share)graph.append(share)
   const contrast=graph.querySelector('.contrast')
   if(contrast){
     contrast.insertAdjacentHTML('afterbegin',diff(doc,game))
     graph.prepend(contrast)
   }
   graph.querySelector('.verdict').insertAdjacentHTML('beforeend',reunion(doc,game))
   graph.querySelector('.verdict').insertAdjacentHTML('afterend',moments(doc,game))
   const story=closing(doc,game)
   if(story){
     const record=document.createElement('details')
     record.innerHTML='<summary>查看结局与复盘</summary>'
     record.append(...graph.childNodes)
     graph.innerHTML=story
     graph.append(record)
   }
   return focusTurn('atlas')
 }
 mount(app,doc,game)
 if(game.package&&!game.eye&&!game.screening&&doc.people.length>1){
   const panel=document.createElement('details')
   panel.className='challenge'
   panel.innerHTML='<summary>同一开局换人体验 · 观演与接管</summary><p>从第一步重新开始。换人会清空当前选择，只显示新角色自己的经历。</p>'+
     doc.people.map(p=>'<button data-recast="'+role(p)+'">'+e(p.name)+'</button>').join('')+
     '<p>也可从当前步交还给原策略。观演中可随时接管。</p>'+
     (game.step<doc.rounds&&!game.tour?'<button data-do="tourFromHere">让原策略接手并逐步观看</button>':'')
   const drawer=app.querySelector('.drawer')
   if(drawer)drawer.querySelector('summary').after(panel)
   else $('options').append(panel)
 }
 if(game.fork&&app.querySelector('.pickTitle'))app.querySelector('.pickTitle').insertAdjacentHTML('beforebegin','<div class="hint">只改第 '+(game.step+1)+' 步。其他人这一步不变，此后包括你在内的全员按原角色策略重选。</div>')
 if(app.querySelector('.theatre'))return scrollTo(0,0)
 if(game.step&&!game.eye&&matchMedia('(max-width:700px)').matches)focusTurn('latest')
 else scrollTo(0,0)
}
function focusTurn(id){
 const target=$(id)
 target.focus({preventScroll:true})
 target.scrollIntoView({block:'start',behavior:'instant'})
}
// A host can resolve an exact, authorized SDK frame here instead of starting
// the worker. The job contains local private inputs and must never be uploaded.
let worker,warmPhase='',finishWarm,waiting
const engine=()=>worker??=new Worker('./worker.js?v='+build.files['worker.js'])
// Only an explicit play intent starts speculative loading. A real job takes
// ownership of this worker immediately and queues behind boot, never behind UI.
function warm(){
 if(worker||typeof Worker!=='function'||typeof WebAssembly!=='object')return
 let w
 waiting=new Promise(resolve=>{finishWarm=resolve})
 const discard=()=>{if(w&&worker===w&&w.onmessage===receive){w.terminate();worker=null;finishWarm()}}
 const receive=({data})=>{
   if(data.id!==0)return
   if(data.stage){
     warmPhase=data.stage
     const status=$('warmStatus')
     if(status)status.textContent=data.stage
     return
   }
   if(!data.ready)return discard()
   $('warmStatus')?.remove()
   finishWarm()
   warmPhase=''
   w.onmessage=w.onerror=w.onmessageerror=null
 }
 try{
   w=engine()
   w.onmessage=receive
   w.onerror=w.onmessageerror=discard
   w.postMessage({id:0,warm:true,progress:true})
   setTimeout(discard,90000)
 }catch{discard();finishWarm()}
}
function requestFrames(job,{signal,progress}){
 return new Promise(resolve=>{
  const id=++serial
  let active=true,w
  function finish(result,discard=false){
   if(!active)return
   active=false
   signal.removeEventListener('abort',abort)
   if(w){
    w.onmessage=w.onmessageerror=w.onerror=null
    if(discard){w.terminate();if(worker===w)worker=null}
   }
   resolve(result)
  }
  const abort=()=>finish({cancelled:true},true)
  const failed=()=>finish({retryable:true,error:'计算线程或脚本无法加载。'},true)
  if(signal.aborted)return abort()
  signal.addEventListener('abort',abort,{once:true})
  try{
   if(typeof Worker!=='function')return failed()
   if(typeof WebAssembly!=='object')return finish({retryable:true,error:'当前浏览器无法使用 WebAssembly。'},true)
   w=engine()
   w.onerror=ev=>{ev.preventDefault();failed()}
   w.onmessageerror=failed
   w.onmessage=({data})=>{
    if(!active)return
    if(data?.id===0){warmPhase=data.stage||'';if(data.stage)progress(data.stage);return}
    if(data?.id!==id)return
    if(data.stage)return progress(data.stage)
    if(!data.result||(!data.result.error&&!Array.isArray(data.result.frames)))return failed()
    finish(data.result,!!data.result.retryable)
   }
   w.postMessage({id,job,progress:true})
  }catch{failed()}
 })
}
async function withRecovery(job,loading){
 const panel=loading?app.querySelector('.lead'):document.createElement('dialog')
 if(!loading){
  panel.innerHTML='<b>正在用本地 SDK 核对行动</b><p role="status"></p><button id="cancelRun">取消</button>'
  document.body.append(panel)
 }
 const status=panel.querySelector('[role=status]')
 const cancel=panel.querySelector(loading?'#back':'#cancelRun')
 const retry=document.createElement('button')
 retry.id='retryRun';retry.textContent='重试';retry.hidden=true
 panel.insertBefore(retry,cancel)
 const show=()=>{if(!loading&&!panel.open)panel.showModal()}
 try{
  show()
  for(;;){
   const controller=new AbortController()
   let clock,deadline,phase,elapsed
   retry.hidden=true
   const result=await new Promise(resolve=>{
    const stop=value=>{resolve(value);controller.abort()}
    const timeout=()=>stop({retryable:true,error:phase+'超时，未收到响应。'})
    cancel.onclick=()=>stop({cancelled:true})
    panel.oncancel=ev=>{ev.preventDefault();cancel.onclick()}
    const progress=stage=>{
     if(controller.signal.aborted)return
     phase=stage
     status.setAttribute('role','status')
     const resumed=!loading&&job.path?.length&&sample?.prefix
     const start=performance.now()
     const render=()=>{
       const secs=Math.floor((performance.now()-start)/1000)
       status.textContent=(resumed&&secs?'选择已保留。':'')+(loading?'正在准备试玩… ':'')+stage+'…'+(secs?' '+secs+' 秒':'')
     }
     render()
     clearInterval(elapsed)
     elapsed=setInterval(render,1000)
     clearTimeout(clock);clock=setTimeout(timeout,45000)
    }
    progress(worker&&warmPhase||'启动计算线程')
    deadline=setTimeout(timeout,150000)
    Promise.resolve().then(()=>requestFrames(job,{signal:controller.signal,progress}))
     .then(resolve,()=>stop({retryable:true,error:'计算线程启动失败。'}))
   })
   clearTimeout(clock);clearTimeout(deadline);clearInterval(elapsed)
   controller.abort()
   if(!result.retryable)return result
   show()
   status.setAttribute('role','alert')
   status.textContent=result.error+' 请检查网络后重试。若在应用内打开，请改用 Safari 或 Chrome。'
   retry.hidden=false
   const again=await new Promise(resolve=>{
    retry.onclick=()=>resolve(true)
    cancel.onclick=()=>resolve(false)
   })
   if(!again)return {cancelled:true}
  }
 }finally{
  if(loading){retry.remove();cancel.onclick=home}
  else{panel.close();panel.remove()}
 }
}
async function compute(next,after='play',docToCheck=doc,dialogue=null,opening=null){
 if(busy)return
 const invalid=(error,field)=>after==='assign'?{error,field}:fail(error,field)
 if(!docToCheck.resource.trim())return invalid('请命名消耗资源。','resource')
 if(!docToCheck.unit.trim())return invalid('请命名目标单位。','unit')
 if(!docToCheck.people.some(x=>role(x)===next.seat))return invalid('请选择你扮演的角色。','seat')
 const d=structuredClone(docToCheck)

 for(const p of [...d.people,...d.places]){delete p.image;delete p.art;delete p.cues;delete p.preferences}
 const loading=after==='load'
 busy=true
 let result
 try{
   const job={d,flow:!!next.flow,twist:next.twist,personal:next.eye?null:next.personal,path:next.path,seed:next.seed,seat:next.seat,inspect:next.eye,reports:next.reports||[],authorized:!!next.authorized&&!next.eye,wait:after==='wait',until:after==='until'}
   const cached=next.instant&&next.package&&sampleDoc===docToCheck?playback(sample,job):null
   result=opening||cached||await withRecovery(job,loading)
 }finally{busy=false}
 if(result.cancelled){
   if(loading)return home()
   if($('eye')&&game)$('eye').value=game.eye||game.seat
   if(after==='assign')return {error:'已取消检查。'}
   return {cancelled:true}
 }
 if(after==='assign')return result
 if(result.error)return fail(result.error,result.field)
 if(result.frames.some(x=>x.space)&&!planMenu){
   try{planMenu=(await import('../engine/action_menu.js')).planMenu}
   catch{return fail('组合菜单下载失败，请重新加载。')}
 }
 if(after==='play'&&mode==='edit')demoMode('play')
 if(loading)start(docToCheck,null,'world',false,null,dialogue)
 if(after==='check'){
   const count=result.frames[0].choices.filter(a=>a.kind!=='idle').length
   const extra=result.frames[0].active===false?'首阶段无需本席行动，可快进至本席决策点。':count?'有 '+count+' 个开场选项。':'只有等待可选。请检查发起人、资源和地点。'
   $('issues').innerHTML='<div class="hint">'+(deadlineWarnings(doc).length?'有截止警告，规则仍可开局。':'规则已通过 SDK 开局检查，')+extra+' 走完一局可验证重放。</div>'
   $('issues').scrollIntoView({block:'center'});return
 }
 if(after==='export'||after==='package')return download(after==='package')
 if(after==='wait'||after==='until'){
   next.path=next.path.concat(Array(result.frames.length-1-next.path.length).fill('idle'))
   next.step=next.path.length
   next.reports=next.path.map((_,i)=>next.reports?.[i]||{})
   if(!result.verified)notify('情况有变化，已暂停等待。')
 }
 if(next.flow){
   while(next.path.length<result.frames.length-1){next.autos[next.path.length]='被动';next.path.push('idle')}
   next.step=next.path.length;next.flow=false
 }
 if(next.twist){next.captions=[];next.step=doc.rounds;next.twist=null;next.fork=null;next.reports=[];next.autos=(next.autos||[]).slice(0,next.path.length-1)}
 if(next.morning&&(next.reviewMorning||next.path.length<=next.morning.turn||next.seat!==game?.seat||next.seed!==game?.seed||
   JSON.stringify(next.path.slice(0,next.morning.turn))!==JSON.stringify(game?.path.slice(0,next.morning.turn))))delete next.morning
 game={...next,screening:false,history:null,revealed:null,disclosed:null,...result,step:next.step??next.path.length}
 playView()
}
const initFor=d=>({seat:'r'+d.seat,seed:seed(),path:[],eye:null,package:false})
const init=(pkg=false)=>({...initFor(doc),package:pkg})
function goTab(k){tab=k;edit();scrollTo(0,0)}
async function autoplay(mode){
 if(busy||game.eye||game.step>=doc.rounds)return
 if(picks.length)return notify('请先提交计划，或撤下已选行动。')
 const start=game.step,path=game.path.slice(0,start)
 const d=structuredClone(doc)
 for(const p of [...d.people,...d.places]){delete p.image;delete p.art;delete p.cues;delete p.preferences}
 busy=true
 let result
 try{result=await withRecovery({delegate:true,mode,d,seat:game.seat,seed:game.seed,path},false)}
 finally{busy=false}
 if(!result.path)return result.error&&notify(result.error)
 if(result.path.length===start)return notify(result.stop+'，请手动选择或委托本步。')
 const autos=result.path.map((_,i)=>i<start?game.autos?.[i]:'原策略')
 const reports=result.path.map((_,i)=>i<start?game.reports?.[i]||{}:{})
 await compute({...game,path:result.path,autos,reports,captions:game.captions?.slice(0,start),step:mode==='tour'?start:result.path.length,tour:mode==='tour',instant:false,skipNote:result.stop||''})
}
async function submit(pick,values,delegated=false,line=''){
 const captions=(game.captions||[]).slice(0,game.step)
 captions[game.step]=line
 const path=game.path.slice(0,game.step).concat([pick])
 const reports=(game.reports||[]).slice(0,game.step)
 reports[game.step]=values
 const autos=(game.autos||[]).slice(0,game.step)
 autos[game.step]=delegated
 await compute({...game,flow:!game.fork,twist:game.fork,tour:false,path,reports,autos,captions,step:path.length,skipNote:''})
}
function author(source){
 workshop(doc,source,next=>compute(initFor(next),'assign',next),(next,frame)=>{
   doc=next;touch();open.clear()
   if(!source)open.add('links')
   goTab(source?'world':'actions')
   const first=frame.choices.find(c=>c.kind!=='idle'&&c.kind!=='move')
   const hint=first?'检查这局时可选「'+doc.actions[first.index].name+'」。':frame.active===false?'开场轮到其他人，快进到自己行动。':'开场可等一步，留意来信。'
   $('issues').innerHTML='<div class="hint">你扮演 '+e(doc.people.find(x=>x.id===doc.seat).name)+'。'+e(hint)+' 试玩会重新抽取开局。<button data-do="test">开始试玩</button></div>'
 },()=>verifyDialog(job=>withRecovery(job,false)))
}
let assistantOpen=false
function refreshGuide(){
 const panel=$('coach')
 if(!panel)return
 return advise(doc,game.frames[game.step],picks,planMenu,game)
}
function extras(){
 const panel=$('coach')
 if(!panel)return
 panel.open=assistantOpen
 panel.ontoggle=()=>{if(panel.isConnected){assistantOpen=panel.open;if(panel.open)refreshGuide()}}
 if(panel.open)refreshGuide()
}
async function sampleMore(onlyMoves=false){
 if(game.eye||!game.verified||game.step!==doc.rounds||busy)return
 const output=$('whatIf'),runs=[]
 const path=onlyMoves?game.path.map((pick,t)=>{
   const choices=game.frames[t].choices
   const moves=[pick].flat().filter(id=>choices.some(x=>x.id===id&&x.kind==='move'))
   return !moves.length?'idle':Array.isArray(pick)?moves:moves[0]
 }):game.path
 const d=structuredClone(doc)
 for(const p of [...d.people,...d.places]){delete p.image;delete p.art;delete p.cues;delete p.preferences}
 busy=true
 try{
   for(let i=1;i<=8;i++){
     const id=(game.seed+i)>>>0
     output.textContent='换开局推演 '+i+' / 8'
     const result=await withRecovery({d,seat:game.seat,path,reports:onlyMoves?[]:game.reports||[],seed:id,authorized:false},false)
     if(result.cancelled){output.textContent='已取消，原来的结局保持不变。';return}
     if(!result.verified&&!['actions','rounds'].includes(result.field)){
       output.textContent=result.error||'该局无法验证，已停止统计。';return
     }
     runs.push({frames:result.frames,verified:result.verified,seed:id,seat:game.seat})
   }
   output.textContent=(onlyMoves?'只重走路线，其余行动等待。\n':'照原计划。\n')+compareRuns(doc,runs)
 }finally{busy=false}
}

const commands={
 rehearse:()=>{if(mode==='edit')rehearse(doc,job=>withRecovery(job,false),(owner,key,value)=>{owner[key]=value;touch();edit();notify('已按你的选择调整草稿，尚未保存。')})},
 nextChoice:()=>focusTurn('options'),
 sampleMore:()=>sampleMore(false),routes:()=>sampleMore(true),portrait:()=>poster(doc,game),
 tourFromHere:()=>autoplay('tour'),notice:()=>autoplay('notice'),watchAll:()=>autoplay('all'),
 policyStep:async()=>{
   if(game.eye||picks.length||!$('coach')?.open)return
   const values=report()
   if(!values)return
   const d=structuredClone(doc)
   for(const p of [...d.people,...d.places]){delete p.image;delete p.art;delete p.cues}
   busy=true
   let result
   try{result=await withRecovery({delegate:true,d,seat:game.seat,seed:game.seed,path:game.path.slice(0,game.step)},false)}
   finally{busy=false}
   if(result.choice)await submit(result.choice,values,'原策略')
   else if(result.error)notify(result.error)
 },
 delegate:async()=>{
   if(game.eye||!$('coach')?.open)return
   const pick=refreshGuide(),values=report()
   if(pick&&values)await submit(pick,values,game.guidance||'utility')
 },
 guide:()=>author(false),source:()=>author(true),
 undo:()=>{picks.pop();basket()},
 commit:async()=>{
   const {exact}=planMenu(null,picks,game.frames[game.step].space)
   const values=report()
   if(exact&&values)await submit(exact,values)
 },
 copyPrompt:async()=>{
   const text=renderGame(doc,game,true)
   $('prompt').value=text;$('prompt').hidden=false
   try{await navigator.clipboard.writeText(text);notify('已复制本席信息和选项。')}catch{$('prompt').select();notify('请复制选中的文字。')}
 },
 pasteDecision:async()=>{
   try{
     const {pick,values}=externalDecision(doc,game)
     await submit(pick,values)
   }catch(e){$('pasteError').textContent=e instanceof SyntaxError?'请粘贴完整的 JSON 对象。':e.message}
 },
 stocks:()=>stocks(doc,rows=>{
   if(rows.length)doc.stock=rows
   else delete doc.stock
   touch();edit()
 },trade),
 batch,
 assign(){
   if(doc.actions.length>=limits.actions)return notify('已达到 '+limits.actions+' 项行动，请先腾出位置。')
   assignments(doc,next=>compute(initFor(next),'assign',next),next=>{
     const count=next.actions.length-doc.actions.length
     doc=next;touch();open.clear();edit()
     notify('已添加 '+count+' 项公开任务，可逐项修改。')
     app.querySelector('[data-sheet="actions.'+(doc.actions.length-count)+'"]').scrollIntoView({block:'center'})
   })
 },
 home,save,open:()=>$('open').click(),
 guided:()=>{if(leave()){start(blank());author(false)}},
 new:()=>{if(leave())start(blank())},
 sample:async()=>{if(leave())start(parseDoc(await (await fetch('sample.json')).json()),null,'actions')},
 resume:()=>{if(game?.package)playView();else edit()},
 edit:()=>{if(game.package&&publicDemo?.compact){location.search=new URLSearchParams({demo:publicDemo.name,mode:'edit'});return}demoMode('edit');if(game.package){sampleDoc=null;game=null;notify('已复制作品设定。作者试玩将从新局开始，不继承玩家对局。')}edit();scrollTo(0,scroll)},
 test:()=>{scroll=scrollY;if(game){demoMode('play');playView()}else return compute(init())},
 check:()=>compute(init(),'check'),export:()=>download(false),package:()=>compute(init(),'package'),
 authorize:()=>compute({...game,authorized:true}),
 hideReports:()=>compute({...game,authorized:false}),
 swapSample:()=>compute({...initFor(doc),seed:sample.seeds.find(x=>x!==game.seed),instant:true,package:true}),
 restart:()=>compute({...game,fork:null,mapPeer:null,mapLayer:null,tour:false,autos:[],origin:null,skipNote:'',path:[],reports:[],captions:[],authorized:false,eye:null,step:0}),reroll:()=>compute({...init(game.package),seat:game.seat}),
 until:()=>compute({...game},'until'),
 wait:()=>compute({...game},'wait'),
 mine:()=>compute({...game,eye:null})
}
function batch(){
 const items=$('batch').value.split(/[,，、\n]/).map(s=>s.trim()).filter(Boolean)
 if(!items.length)return notify('请先输入名称。')
 const list=doc[tab], cap=limits[tab]
 if(items.length+list.length>cap)return notify('本页还能添加 '+(cap-list.length)+' 项。')
 let next=Math.max(-1,...list.map(p=>p.id))+1
 for(const value of items){
   const [name,team='']=tab==='people'?value.split('/').map(s=>s.trim()):[value]
   list.push(tab==='people'?{...person(next++,name,doc.places[0].id),team}:{name,id:next++})
 }
 touch();edit()
}
function add(k,source){
 if(['deal','pledge'].includes(k)&&!goods(doc).length){
   notify('请先添加可转交物品，设置各自持有量。')
   return commands.stocks()
 }
 const list=doc[tab],idx=list.length
 const cap=limits[tab]
 if(idx>=cap)return notify('当前表单最多 '+cap+' 项。')
 const next=Math.max(-1,...list.map(p=>p.id??-1))+1
 const label=k==='people'?'角色':k==='places'?'地点':k==='task'?'独自行动':k==='pledge'?'分次授权':k==='deal'?'交接物品':'请求帮助'
 let j=idx+1
 while(list.some(p=>p.name===label+j))j++
 const name=label+j
 if(source)list.push({...structuredClone(source),id:next,name:source.name+' 副本'+next})
 else if(k==='pledge'){
   list.push({...action(k,name),id:next,once:true,cost:0,gain:0,reward:0,price:0,say:'可以分次提供给我吗？',pledge:{to:doc.seat,from:doc.people.find(x=>x.id!==doc.seat).id,asset:goods(doc)[0].id,amount:3,wait:1,reply:2,term:4,priority:0,claim:false}})
 }
 else if(k==='deal'){
   const q=goods(doc)
   list.push({...action(k,name),id:next,once:true,cost:0,price:0,gain:0,reward:0,say:'有需要的人可以向我领取。',
     offer:{acceptPlace:-1,preferred:-1,seller:doc.people[0].id,give:q[0].id,get:-1,amount:1,price:1}})
 }else list.push(k==='people'?person(next,name,doc.places[0].id):k==='places'?{name,id:next}:{...action(k,name),id:next})
 const path=tab+'.'+idx
 open.add(path);touch();edit()
 const el=app.querySelector('[data-field="'+path+'.name"]')
 el.focus({preventScroll:true});el.select();el.scrollIntoView({block:'center'})
}
function remove(path){
 const [k,i]=path.split('.'),x=doc[k][i]
 if(doc.actions.some(a=>k==='people'&&a.hiddenBy===x.id)||[...doc.actions,...doc.people.flatMap(p=>p.rules||[])].some(a=>[...(a.checks||[]),...leaves(a.condition)].some(c=>k==='people'?(c.kind==='here'&&c.ref===x.id)||c.sender===x.id:k==='places'?c.kind==='at'&&c.ref===x.id:['done','inbox'].includes(c.kind)&&c.ref===x.id)))return notify('请先移除此项关联的组合条件或结算条件。')
 if(doc.people.some(p=>p.rules?.some(r=>(k==='places'?[r.place]:k==='people'?[r.peer,r.source]:[r.event,r.action]).includes(x.id))))return notify('该项仍被角色条件行为引用，请先修改相应规则。')
 if(k==='places'&&doc.actions.some(a=>a.offer?.acceptPlace===x.id))return notify('请先修改交易的接受地点。')
 if(k==='places'&&doc.places.length===1)return notify('请保留一个地点。')
 if(k==='people'&&doc.people.length<=2)return notify('请保留两位角色。')
 if(k==='people'&&doc.actions.some(a=>a.offer?.seller===x.id||[a.pledge?.from,a.pledge?.to].includes(x.id)||[...a.needs,...(a.sellerNeeds||[])].some(dep=>dep.person===x.id)||['owners','targets'].some(key=>a[key].length===1&&a[key][0]===x.id)))return notify('请先解除该角色的协作前置或唯一参与范围。')
 if(k==='actions'&&doc.people.some(p=>p.mission===x.id))return notify('请先更换角色的个人目标。')
 if(k==='actions'&&doc.actions.some(a=>a.requires===x.id||[...a.needs,...(a.sellerNeeds||[])].some(dep=>dep.action===x.id)))return notify('它是其他行动的前置条件，请先解除依赖。')
 const msg=k==='places'?'以此为起点的角色将移到第一个地点，限定在这里的行动会变为不限地点。':
 k==='people'?'会从参与范围移除该角色。若移除后范围为空，行动将适用于所有人。':''
 if(!confirm('删除「'+x.name+'」？'+msg))return
 doc[k].splice(+i,1)
 if(k==='places'){
   doc.people.forEach(p=>{if(p.start===x.id)p.start=doc.places[0].id})
   doc.actions.forEach(a=>{if(a.place===x.id)a.place=-1})
 }
 if(k==='people'){
   for(const a of doc.stock||[]){delete a.start['r'+x.id];delete a.target['r'+x.id]}
   for(const phase of doc.cycle?.phases||[])phase.active=phase.active.filter(id=>id!==x.id)
   if(doc.seat===x.id)doc.seat=doc.people[0].id
   for(const a of doc.actions)for(const f of ['owners','targets'])a[f]=a[f].filter(id=>id!==x.id)
 }
 open.clear();touch();edit()
}
app.addEventListener('toggle',({target})=>{
 const key=target.dataset.sheet
 if(key&&target.isConnected){if(target.open)open.add(key);else open.delete(key)}
},true)
app.oninput=({target:t})=>{
 if(mode!=='edit')return
 if(t.dataset.fee){
   const {fee,row,item}=t.dataset,a=doc.actions[row]
   const charges=fee==='move'?(doc.moveSpend??={}):fee==='offer'?(a.spend??={}):((a.fees??={})[fee]??={})
   if(!t.value||t.value==='0')delete charges[item]
   else charges[item]=Number(t.value)
   touch();return
 }
 if(t.dataset.spend!==undefined){
  const a=doc.actions[+t.dataset.spend]
  a.spend??={}
  if(t.value==='0'||t.value==='')delete a.spend[t.dataset.item]
  else a.spend[t.dataset.item]=Number(t.value)
  touch();return
 }
 if(t.dataset.priority){
   const o=doc.actions[+t.dataset.priority].offer
   o.priorities??={}
   o.priorities['r'+t.dataset.buyer]=t.value===''?0:Number(t.value)
   touch();return
 }
 const path=t.dataset.field
 if(!path)return
 const parts=path.split('.'),k=parts.pop(),obj=parts.reduce((v,n)=>v[n],doc)
 obj[k]=t.type==='checkbox'?t.checked:typeof obj[k]==='number'||(t.tagName==='SELECT'&&!['ownersTeam','targetsTeam','mode','kind','reception'].includes(k))||t.type==='number'?(t.value===''?null:Number(t.value)):t.value
 if(k==='key'&&!t.value)delete obj.key
 if(path.endsWith('.name')){
   const [group,index]=path.split('.'),id=doc[group][index].id
   const selector=group==='people'?'select[data-field="seat"]':group==='actions'?'select[data-field$=".requires"]':'select[data-field$=".start"],select[data-field$=".place"]'
   app.querySelectorAll(selector).forEach(select=>{
     for(const option of select.options)if(+option.value===id)option.textContent=t.value||'未命名'
   })
 }
 touch()
}
app.onchange=({target:t})=>{
 // A native toggle event can arrive after a change in the same frame.
 if(mode==='edit')for(const el of app.querySelectorAll('details[data-sheet]')){
   if(el.open)open.add(el.dataset.sheet);else open.delete(el.dataset.sheet)
 }
 if(t.dataset.draw){
   const a=doc.actions[+t.dataset.draw],o=a.offer,pos=scrollY
   const buyer=doc.people.find(p=>p.id!==o.seller&&((!a.owners.length&&!a.ownersTeam)||a.owners.includes(p.id)||a.ownersTeam&&a.ownersTeam===p.team.trim()))
   if(t.value==='prefer'&&!buyer){notify('先选择可接受的角色');edit();return}
   if(o.priorities&&!confirm('切换会清除这份报价的分级设置，继续吗？')){edit();return}
   delete o.priorities;delete o.arbitration
   o.preferred=t.value==='prefer'?buyer.id:-1
   if(t.value==='lottery')o.arbitration='lottery'
   touch();edit();scrollTo(0,pos);return
 }
 if(t.id==='eye')return compute({...game,eye:t.value===game.seat?null:t.value})
 if(t.dataset.agreement!==undefined){
   const a=doc.actions[+t.dataset.agreement]
   if(t.checked){
     if(a.public||a.follow||a.hold||a.gain||a.reward||a.changes?.length){
       t.checked=false
       return notify('请先改为私下请求，去掉收尾、待确认和数值变化，双方收益设为零。')
     }
     a.agreement={cancelCost:0}
   }else delete a.agreement
   touch();edit();return
 }
 if(t.dataset.need){
   if(t.dataset.need.endsWith('.sellerNeeds'))doc.actions[t.dataset.need.split('.')[1]].sellerNeeds??=[]
   const list=get(doc,t.dataset.need),[person,action]=t.value.split(',').map(Number)
   if(t.checked)list.push({person,action})
   else list.splice(list.findIndex(r=>r.action===action&&r.person===person),1)
   touch()
 }
 if(t.dataset.list){
  const a=get(doc,t.dataset.list)
  if(t.checked)a.push(+t.value);else a.splice(a.indexOf(+t.value),1)
  touch()
  if(doc.people.length>4||t.dataset.list.endsWith('.owners'))edit()
 }
 if(t.dataset.field){
  const [group,idx,key]=t.dataset.field.split('.')
  if(group==='actions'&&key==='directed'&&!t.checked)doc.actions[idx].near=false
  if(group==='actions'&&key==='public'&&t.checked)delete doc.actions[idx].trace
  if(group==='actions'&&key==='kind'&&t.value==='ask'){for(const prop of ['hiddenBy','directed','sizes'])delete doc.actions[idx][prop]}
  if(group==='actions'&&key==='kind'&&t.value==='task'){
   delete doc.actions[idx].hold;delete doc.actions[idx].agreement;delete doc.actions[idx].trace;delete doc.actions[idx].fees
  }
  if(key==='hold'){if(!t.value)delete doc.actions[idx].holdSteps;edit();return}
  const pos=scrollY
  if(t.closest('.brief')&&t.type==='number'){
    const brief=t.closest('.brief'),i=+brief.dataset.sheet.split('.')[1],p=doc.people[i]
    const names=[p.goal?doc.unit+' '+p.goal:'',doc.actions.find(a=>a.id===p.mission)?.name,...(doc.stock||[]).map(x=>x.target['r'+p.id]?x.name+' '+x.target['r'+p.id]:'')].filter(Boolean)
    brief.querySelector('summary span').textContent=names.join('、')||'无考核'
  }else if(t.matches('select,[type=checkbox]')){edit();scrollTo(0,pos)}
  else{
    const sum=t.closest('details')?.querySelector('summary')
    if(sum&&t.dataset.field.endsWith('.name'))sum.firstChild.textContent=t.value||'未命名'
  }
 }
}
function mapSelect(ev){
 const node=ev.target.closest('#atlas [data-person]')
 if(!node||!game?.verified||game.eye)return
 ev.preventDefault()
 game.mapPeer=node.dataset.person
 playView()
}
app.addEventListener('click',mapSelect)
app.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' ')mapSelect(ev)})
app.onclick=async ev=>{
 const b=ev.target.closest('button')
 if(!b||busy)return
 const k=b.dataset
 if(k.recast&&game?.package&&doc.people.some(p=>role(p)===k.recast)){
   if(game.path.length&&!confirm('清空当前选择，从同一开局换人体验？'))return
   return compute({...init(true),seed:game.seed,seat:k.recast})
 }
 if(k.tour!=null&&game?.tour){
    if(k.tour==='take'){
       const path=game.path.slice(0,game.step)
       return compute({...game,path,tour:false,autos:game.autos.slice(0,path.length),reports:(game.reports||[]).slice(0,path.length)})
    }
    game.step=Number(k.tour);return playView()
 }
 if(k.layer&&game?.verified){game.mapLayer=k.layer;game.mapPeer=null;playView();return}
 if(mode==='edit'&&b.hasAttribute('data-identities')){
   const pos=scrollY,seen=new Set(doc.people.map(x=>x.key).filter(Boolean))
   for(const p of doc.people)if(!p.key){
     do{p.key='seat_'+Array.from(crypto.getRandomValues(new Uint8Array(10)),n=>n.toString(16).padStart(2,'0')).join('')}while(seen.has(p.key))
     seen.add(p.key)
   }
   touch();edit();scrollTo(0,pos);notify('已补齐空白身份，已有身份未改动。请保存工程。');return
 }
 try{
  if(k.guideby&&!game.eye){game.guidance=k.guideby;refreshGuide();return}
  if(k.personal&&!game.eye){
    const p=doc.people.find(q=>role(q)===game.seat)
    return editPreferences(doc,p,game.personal||p,personal=>{
      personal={utility:personal.utility||[],forecasts:personal.forecasts||[],strategy:p.strategy==='plan'?'plan':'rules'}
      compute({...game,personal,guidance:'utility',instant:false})
    },true)
  }
  if(k.try&&!game.eye&&game.verified&&game.step===doc.rounds){
    const i=Number(k.at)
    if(!game.frames[i].choices.some(x=>x.id===k.try))return
    const path=game.path.slice(0,i).concat([k.try])
    const origin={...checkpoint(doc,game,i),trace:trace(doc,game)}
    return compute({...game,twist:game.path.slice(),origin,path,tour:false,reports:[],step:path.length})
  }
  if(k.branch!==undefined&&!game.eye&&game.verified){
    game.fork=game.path.slice();game.origin={...checkpoint(doc,game,+k.branch),trace:trace(doc,game)}
    game.step=+k.branch;return playView()
  }
  if(k.do)return await commands[k.do]()
  if(k.tab)return goTab(k.tab)
  if(k.load&&leave()){const saved=JSON.parse(localStorage.getItem(storage+k.load));return start(parseDoc(saved.world),k.load,'world',true,saved.layout,saved.dialogue)}
  if(k.estimates!==undefined)return estimates(doc.people[+k.estimates],spec=>{
    if(spec.length)doc.people[+k.estimates].estimates=spec
    else delete doc.people[+k.estimates].estimates
    touch();edit()
  })
  if(k.delay!=null)return delaySheet(doc,doc.actions[k.delay],()=>{touch();edit()})
  if(k.endings!=null)return endings(doc,doc.people[+k.endings],()=>{touch();edit()})
  if(k.control!=null){doc.seat=doc.people[+k.control].id;touch();edit();return}
  if(k.care!=null){
    const p=doc.people[+k.care]
    return editPreferences(doc,p,p,(profile,all)=>{for(const q of all?doc.people:[p]){
        delete q.utility;delete q.forecasts
        if(!all){delete q.strategy;delete q.horizon;if(profile.strategy)q.strategy=profile.strategy;if(profile.horizon!==undefined)q.horizon=profile.horizon}
        for(const key of ['utility','forecasts'])if(profile[key])q[key]=structuredClone(profile[key])
      }
      touch();edit()})
  }
  if(k.curtain!=null){
    const id=Number(k.curtain)
    doc.curtain=doc.curtain?.includes(id)?doc.curtain.filter(x=>x!==id):[...(doc.curtain||[]),id]
    touch();edit();return
  }
  if(k.dynamics){
    const again=()=>{touch();edit()}
    if(k.dynamics==='changes'&&!doc.meters?.length)return dynamics(doc,'meters',0,()=>{again();if(doc.meters?.length)dynamics(doc,'changes',+k.index,again)})
    return dynamics(doc,k.dynamics,+k.index,again)
  }
  if(k.schedule!==undefined)return timetable(doc,()=>{touch();edit()})
  if(k.sizes!==undefined)return sizes(doc,doc.actions[k.sizes],()=>{touch();edit()})
  if(k.checks!==undefined){
    const a=doc.actions[+k.checks]
    return editChecks(doc,a,false,(rows,any,tree)=>{if(tree){delete a.checks;delete a.anyCheck;a.condition=tree}else{delete a.condition;a.checks=rows;a.anyCheck=any}touch();edit()})
  }
  if(k.pact!==undefined){
    const a=doc.actions[+k.pact],p=doc.people.find(x=>x.id===a.pledge.from)
    if(a.pledge.from===a.pledge.to)return notify('请指定不同的申请方与提供方。')
    const list=p.rules||[]
    if(list.some(r=>r.action===a.id&&['agree','pay'].includes(r.kind)))return notify('已有授权或交付策略，请在角色中调整。')
    if(list.length>18)return notify('请为提供方留出两条规则。')
    const r={action:a.id,event:-1,source:-1,peer:a.pledge.to,value:1,priority:7,weight:1,place:-1}
    p.rules=list.concat([{...r,kind:'agree',when:'ready'},{...r,kind:'pay',when:'above',stock:a.pledge.asset,value:0}])
    touch();notify('已为'+p.name+'添加两条条件行为。');return
  }
  if(k.behavior!==undefined||k.suggest!==undefined){
   const suggested=doc.actions[k.suggest]
   const selected=suggested?doc.people.findIndex(p=>p.id===Number(app.querySelector('[data-candidate="'+k.suggest+'"]').value)):+k.behavior
   return behavior(doc,selected,rules=>{
    const p=doc.people[selected]
    if(rules.length)p.rules=rules
    else delete p.rules
    touch();edit()
    app.querySelector(suggested?'[data-suggest="'+k.suggest+'"]':'[data-behavior="'+k.behavior+'"]').scrollIntoView({block:'center'})
    if(suggested)notify('已更新'+p.name+'的条件行为，可在角色页继续编辑。')
   },suggested,k.tune)
  }
  if(k.copy)return add(tab,get(doc,k.copy))
  if(k.warn){
   if(mode==='play'){if(game.package)return;demoMode('edit')}
   tab='actions';open.add(k.warn.split('.').slice(0,2).join('.'));edit()
   const field=app.querySelector('[data-field="'+k.warn+'"]')
   if(!field)return
   revealField(field)
   field.focus({preventScroll:true});field.scrollIntoView({block:'center'});return
  }
  if(k.fix)return fail(b.textContent,k.fix)
  if(k.add)return add(k.add)
  if(k.remove)return remove(k.remove)
  if(k.close){open.delete(k.close);edit();return}
  if(k.art||k.removeArt){
    const [key,i,pose]=(k.art||k.removeArt).split('.')
    if(k.art){asset={path:key+'.'+i,pose};$('pic').click();return}
    const p=doc.people[i]
    delete p.art[pose]
    if(!Object.keys(p.art).length)delete p.art
    touch();edit();return
  }
  if(k.card||k.image){asset=k.card||k.image;$(k.card?'card':'pic').click();return}
  if(k.clear){delete get(doc,k.clear).image;touch();edit();return}
  if(k.auditstep!==undefined&&!game.package){
    game.step=+k.auditstep;playView()
    $('inspectSteps').open=true
    $('inspectSteps').scrollIntoView({block:'start'})
    return
  }
  if(k.frame!==undefined){if(game.screening)return screeningFrame(+k.frame);game.step=+k.frame;game.reviewMorning=game.morning?.turn===game.step;return playView()}
  if(k.wake!==undefined&&!game.eye&&!busy){
    const wake=Number(k.wake)
    const panel=app.querySelector('.wake')
    if(!panel||!Number.isInteger(wake)||wake>doc.rounds)return
    for(const child of panel.parentElement.children)child.inert=false
    panel.remove()
    app.classList.add('sleeping')
    try{
      while(game.step<wake){
        const frame=game.frames[game.step]
        if(!frame.choices.some(x=>x.kind==='idle')||frame.choices.some(x=>!['idle','task','ask','move','dissolve'].includes(x.kind)))break
        const values=report(),before=game
        if(!values)break
        await submit('idle',values,'熟睡')
        if(game===before||game.step<=before.step)break
        for(let i=before.step;i<Math.min(game.step,wake);i++)game.autos[i]='熟睡'
      }
    }finally{app.classList.remove('sleeping')}
    if(game.step<wake)notify('还没到闹钟响的时候，有事需要你决定。')
    return
  }
  if((k.pick||k.reply)&&!game.eye){
    if($('basket')){picks.push(k.pick);basket();return}
    const values=report()
    if(values)await submit(k.pick||k.reply,values,false,k.line)
  }
 }catch(err){notify(err.message)}
}
for(const fileId of ['pic','card','open'])$(fileId).onchange=async ev=>{
 const f=ev.target.files[0];ev.target.value=''
 if(!f)return
 try{
  if(fileId==='open'){
    if(f.size>fileLimit)throw Error('文件请控制在 15 MB 内。')
    if(f.name.toLowerCase().endsWith('.zip')){
      if(!build.files['author.py'])throw Error('当前版本不支持模块包')
      if(!leave())return
      try{
       const [d,source]=await openModules(f,withRecovery)
       start(d,null,'world',true,source)
      }catch(err){alert(err.message)}
      return
    }
    const source=JSON.parse(await f.text())
    if(source.world&&(!['project','play'].includes(source.type)||Object.keys(source).some(k=>!['type','runtime','world','presentation'].includes(k))))
      throw Error('仅接受纯数据工程或试玩包，不能导入战报或混合档案。')
    const payload=source.world||source
    if(['actions_log','bundle','replay','checkpoint','path','history','fingerprint','integrity','sampling','episode_id'].some(k=>Object.hasOwn(payload,k)))
      throw Error('请使用纯数据工程，战报不能跨版导入。')
    const d=parseDoc(payload)
    if(source.runtime==='2.0.0rc9')d.completionLayout='dense'
    if(!leave())return
    if(source.type==='play'&&source.runtime===build.version){
      notify('');preparing()
      await compute({...initFor(d),package:true},'load',d,source.presentation)
      return
    }
    start(d,null,'world',true,null,source.presentation)
    if(source.runtime&&source.runtime!==build.version){
      if((await compute(init(),'check'))?.cancelled)return
      if(!$('issues')?.querySelector('.error'))notify('已按当前版本重新检查工程。请从开场重新试玩。')
      return
    }
    if(source.type==='play')notify('请先检查规则，再重新试玩。')
    return
  }
  const target=asset
  const x=get(doc,target.path||target)
  if(target.pose){
   const img=await picture(f,true)
   if(mode!=='edit'||x!==get(doc,target.path))return
   x.art={...x.art,[target.pose]:img}
   touch();edit();return
  }
  if(fileId==='card'){
   const card=await importCard(f)
   if(!confirm('使用「'+card.name+'」的姓名和可用头像？不会读取指令或改变策略。'))return
   x.name=card.name
   if(card.avatar)x.image=await picture(await (await fetch(card.avatar)).blob())
  }else x.image=await picture(f,target.startsWith('people.'))
  touch();edit()
 }catch(err){notify(err.message)}
}
window.onbeforeunload=ev=>{if(dirty){ev.preventDefault();ev.returnValue=true}}
function demoMode(next){
 const query=new URLSearchParams(location.search)
 if(!query.has('demo'))return
 query.set('mode',next)
 history.replaceState(null,'','?'+query)
}
async function loadDemo(){
 let script=null
 const query=new URLSearchParams(location.search)
 if(!query.has('demo'))return home()
 const name=query.get('demo'),intent=query.get('mode')
 const invalid='没有找到这份示例，请返回工坊。'
 try{
   if(!/^[a-z0-9]{1,32}$/i.test(name)||!['play','edit'].includes(intent))throw Error(invalid)
   const controller=new AbortController()
   let cancelled=false
   const timer=setTimeout(()=>controller.abort(),30000)
   app.innerHTML='<div class="lead"><p role="status">正在打开示例…</p><button id="cancelDemo">返回</button></div>'
   $('cancelDemo').onclick=()=>{cancelled=true;controller.abort();home()}
   let d,openingFrame
   try{
     const read=async path=>{
       const early=await takeEarly(path)
       if(early)return early
       const response=await fetch('./demos/'+path+'.json',{mode:'same-origin',redirect:'error',signal:controller.signal,cache:'no-cache'})
       if(!response.ok)throw Error(invalid)
       return response.arrayBuffer()
     }
     const parse=bytes=>JSON.parse(new TextDecoder().decode(bytes))
     const compact=intent==='play'&&Object.hasOwn(JSON.parse(app.dataset.intro||'{}'),name)
     if(compact&&!query.has('seed')&&!query.has('seat')&&!query.has('auto'))warm()
     const catalog=parse(await read('index'))
     const prior=query.has('seed')&&catalog.find(row=>row.previousId===name&&row.sha256===query.get('hash')&&row.sourceVersion===query.get('sdk'))
     const entry=prior||catalog.find(row=>row.id===name)
     if(prior){
       const url=new URL(location.href)
       url.searchParams.set('demo',prior.id)
       location.replace(url)
       return
     }
     const bytes=await read(compact?name+'.play':name)
     if(cancelled)return
     if(!entry)throw Error(invalid)
     const opening=intent==='play'&&!entry.live&&hasSample(name)?read(sampleFile(name)).catch(()=>null):null
     if(!self.crypto?.subtle)throw Error('当前浏览器无法安全校验示例，请用 HTTPS 打开。')
     const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
     const digest=entry.sha256
     if(actual!==(compact?entry.play:digest))throw Error('示例文件已更新，请刷新重试。')
     const source=parse(bytes)
     if(source.type!=='project'||source.runtime!==(entry.sourceVersion||build.version))throw Error('示例版本不匹配。')
     d=parseDoc(source.world)
     script={...source.dialogue,stage:source.stage}
     if(compact){
       if(Object.values(script.stage.images).some(url=>typeof url!=='string'||!/^\.\/demos\/media\/[a-f0-9]{64}\.webp$/.test(url)))throw Error('舞台图片路径不匹配')
       published.add(script)
       if(source.source!==digest)throw Error('作品版本不匹配')
       if(!query.has('seed')&&!query.has('seat')&&!query.has('auto')&&source.opening?.adapter===build.files['world.py']&&source.opening.seat==='r'+d.seat)openingFrame=source.opening.frames
     }
     if(source.runtime==='2.0.0rc9')d.completionLayout='dense'
     if(intent==='play'){
       sample=null;sampleDoc=d
       screening=null
       publicDemo={name,digest,compact}
       const sdk=query.get('sdk'),hash=query.get('hash')
       const exact=hash===digest&&(sdk===build.version||!!entry.sourceVersion&&entry.sourceVersion===sdk)
       const migrated=!!hash&&entry.previous?.[sdk]===hash
       if(query.has('seed')&&(!/^\d{1,10}$/.test(query.get('seed'))||Number(query.get('seed'))>=2**32||!(exact||migrated)))throw Error('挑战版本或开局号不匹配，请向发起人索取新链接。')
       if(entry.track&&!query.has('seat')&&!query.has('auto')&&(!query.has('seed')||Number(query.get('seed'))===entry.seed)){
         try{
           const watch=query.get('watch')==='1'
           const rawRecord=await read(name+(watch?'.auto':'.open'))
           if(cancelled)return
           const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',rawRecord)),x=>x.toString(16).padStart(2,'0')).join('')
           const record=parse(rawRecord)
           if(hash!==(watch?entry.track:entry.open)||record.adapter!==build.files['world.py']||record.source!==digest||record.sdk!==build.version||record.frames.length!==(watch?d.rounds+1:1))throw Error('记录不匹配')
           if(record.frames.some(f=>f.space)&&!planMenu)planMenu=(await import('../engine/action_menu.js')).planMenu
           screening={record,entry}
           start(d,null,'world',false)
           if(watch){
             const at=Number(query.get('at'))
             screeningFrame(Number.isInteger(at)&&at>0&&at<=d.rounds?at:1)
           }
           else{
             game={...initFor(d),seed:record.seed,package:true,frames:record.frames.slice(0,1),step:0,verified:false}
             playView()
           }
           if(!watch)warm()
           return
         }catch(err){if(cancelled)return
           if(query.has('watch'))throw Error('无法验证自动记录，请刷新重试。')
           screening=null
         }
       }
       const timer=setTimeout(()=>controller.abort(),9000)
       try{if(!entry.live)sample=await openSample(name,digest,build.files['world.py'],()=>opening)}
       catch{sample=null}
       finally{clearTimeout(timer)}
       if(!cancelled&&(!sample||sample.prefix))warm()
     }
   }catch(err){
     if(cancelled)return
     throw Error(controller.signal.aborted?'示例下载超时。':err.message)
   }finally{clearTimeout(timer)}
   if(cancelled)return
   document.title=d.title+' · MEGUMI Lab'
   if(intent==='edit')return start(d,null,'world',true,null,script)
   preparing()
   if(!published.has(script)&&script.stage?.images?.[script.stage.cover]){
     const cover=document.createElement('img')
     cover.src=script.stage.images[script.stage.cover]
     cover.alt=d.title
     cover.className='playCover'
     app.querySelector('.lead').prepend(cover)
   }
   const next={...initFor(d),package:true}
   if(query.has('seat')){
      const seat=query.get('seat')
      if(!d.people.some(p=>role(p)===seat))throw Error('作品中没有这个席位')
      next.seat=seat
   }
   if(sample){next.instant=true;next.seed=sample.seeds[next.seed%sample.seeds.length]}
   if(query.has('seed'))next.seed=Number(query.get('seed'))
   if(openingFrame?.length&&waiting&&worker){
     const panel=app.querySelector('.lead')
     const status=panel.querySelector('[role=status]')
     status.id='warmStatus'
     status.textContent=warmPhase||'正在打开随机新局…'
     const peers=d.people.filter(p=>openingFrame.every(f=>f.present.includes(role(p)))&&role(p)!==next.seat)
     const row=document.createElement('div')
     row.className='row'
     let focus
     if(peers.length){
       row.innerHTML='<span>开场先看谁？</span>'
       for(const peer of peers){
         const button=document.createElement('button')
         button.textContent=peer.name
         button.dataset.first=role(peer)
         button.onclick=()=>{
           focus=role(peer)
           for(const b of row.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===button))
         }
         row.append(button)
       }
     }
     const quick=document.createElement('button')
     quick.id='quickStart'
     quick.textContent='先玩一局 · 预设开场'
     panel.prepend(row)
     panel.insertBefore(quick,$('back'))
     const choice=await Promise.race([waiting,new Promise(resolve=>{
       quick.onclick=()=>resolve('quick')
       $('back').onclick=()=>resolve('exit')
     })])
     if(choice==='exit')return home()
     if(!panel.isConnected)return
     preparing()
     if(choice==='quick'){
       next.opening=JSON.parse(app.dataset.intro)[name]
       next.seed%=openingFrame.length
       await compute(next,'load',d,script,{frames:[openingFrame[next.seed]],verified:false})
     }else await compute(next,'load',d,script)
     if(focus)app.querySelector('.figure[data-focus="'+focus+'"]')?.click()
   }else await compute(next,'load',d,script)
   if(query.has('seed')&&query.get('sdk')!==build.version)notify('旧挑战沿用原工程、席位和开局号，按 '+build.version+' 重新计算。')
   if(game&&query.get('auto')==='1'&&game.step===0&&!game.verified)await autoplay('tour')
 }catch(error){
   preparing(error.message)
   $('back').insertAdjacentHTML('beforebegin','<button id="retryDemo">重试</button>')
   $('retryDemo').onclick=loadDemo
 }
}
loadDemo()
