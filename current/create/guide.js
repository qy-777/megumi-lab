import {terms} from './stocks.js'
import {social,nativeConditions,action,person,parseDoc,esc as e} from './model.js'
export function problemAt(d,field){
 const [group,i,key]=String(field||'').split('.')
 const row=d[group]?.[i]
 const area=({people:'角色',places:'地点',actions:'行动',relations:'世界 → 关系与记忆',stock:'资源',rounds:'世界 → 总步数',cycle:'世界 → 周期与阶段',seat:'世界 → 我扮演谁'})[group]
 const part=({owners:'谁能发起',targets:'可以找谁',needs:'公开前置',requires:'本人前置',rules:'条件行为',cost:'发起消耗',condition:'组合条件',deadline:'截止步数',name:'名称',offer:'交易条件'})[key]
 return [area||'世界设置',row?.name|| (row?'第 '+(+i+1)+' 项':''),part].filter(Boolean).join(' → ')
}
function preview(w,start){
 const name=id=>w.people.find(x=>x.id===id)?.name
 const list=ids=>(ids.length?ids.map(name):w.people.map(x=>x.name)).join('、')
 const rows=w.actions.slice(start).map(a=>{
   const from=a.offer?name(a.offer.seller):list(a.owners)
   const to=a.offer?list(a.owners):a.kind==='ask'||a.directed?(a.targets.length?list(a.targets):'其他人'):''
   const reach=a.public?'公开发送':a.trace?'第三人仅见往来':a.offer?'受邀者可见报价，双方看收据':to?'仅双方':'仅自己'
   const details=[reach]
   if(a.offer)details.push('成交时'+terms(w,a))
   if(a.cost)details.push((a.offer?'报价方 ':'发起方 ')+w.resource+' −'+a.cost+(a.sizes?' / 份':''))
   if(a.price&&(a.kind==='ask'||a.offer))details.push((a.offer?'接受方 ':'同意方 ')+w.resource+' −'+a.price)
   return '<li><b>'+e(from)+' · '+e(a.name)+(to?' → '+e(to):'')+'</b><br>'+e(details.join(' · '))+'</li>'
 })
 return '<strong>'+e(name(w.seat))+' 的试玩路线</strong><ol>'+rows.join('')+'</ol><small>这是规则预览。行动可以并行，也可能落空。试玩时在「逐步验真」切换结算步，换视角核对消息。</small>'
}
export function workshop(d,source,check,commit,verify){
 const fresh=!d.actions.length&&!d.stock?.length&&!d.cycle&&d.people.every(x=>x.goal===3&&!x.rules?.length&&!x.strict&&x.mode==='ask'&&x.mission===-1&&!x.motives?.length&&!x.endings?.length)
 const unplanned=!d.cycle&&!d.actions.length
 const box=document.createElement('dialog')
 box.className='assign behavior'
 const opt=d.people.map(p=>'<option value="'+p.id+'">'+e(p.name)+'</option>').join('')
 const guide='<h2>谁想做什么？</h2><p>选好人物和这件事，再决定遇到什么怎样回应、之后会怎样。所有内容都能在角色和行动页修改。</p>'+
 '<label>想试什么？<select id="recipe">'+(social&&!d.cycle?'<option value="social">记住谁来帮忙，再选搭档</option>':'')+(fresh&&social?'<option value="tickets">六人抢最后一张票 · 实际到账才受益</option>':'')+(unplanned?'<option value="cycle">分阶段接单，按份办理</option>':'')+''+(nativeConditions?'<option value="due">收齐两条消息，再办理和补救</option>':'')+'<option value="race">两人争同一件东西</option><option value="motives">先了解对方，再争取支持</option><option value="consult">先转询，再答复</option><option value="pool">同时找多人帮忙</option><option value="gift">请求后交付一件物品</option></select></label>'+
 '<div class="grid"><label>我扮演<select id="asker">'+opt+'</select></label><label>找谁<select id="helper">'+opt+'</select></label></div>'+
 '<label id="third">向谁核实<select id="expert">'+opt+'<option value="-1">新建一位核实人</option></select></label>'+
 '<label>这次需要什么？<input id="item" maxlength="35" value="备用车"></label><div id="explain" class="hint"></div><div class="artRoute" id="route"></div>'
 box.innerHTML=(source?'<h2>专业声明 · 当前工程 JSON</h2><button id="verifyView">SDK 私有投影验真</button><p>同一份可视工程。这里是 Lab 作者字段，不接受脚本。未知字段会阻止应用，原工程保留。包含全部角色私密配置。</p><textarea id="declaration" spellcheck="false" rows="16"></textarea>':guide)+
 '<div class="assignFoot"><div role="alert"></div><div class="row"><button id="dismiss">取消</button><button id="applyDraft" class="primary">检查并应用</button></div></div>'
 document.body.append(box)
 const by=id=>box.querySelector('#'+id),val=id=>+by(id).value
 if(source){by('declaration').value=JSON.stringify(d,null,2);by('verifyView').onclick=verify}
 else{
  by('recipe').value=fresh?'cycle':'consult'
  by('asker').value=d.seat
  by('helper').value=d.people.find(p=>p.id!==d.seat)?.id??d.seat
  by('expert').value=d.people.find(p=>![val('asker'),val('helper')].includes(p.id))?.id??-1
  const update=()=>{
    const r=by('recipe').value
    by('helper').parentElement.hidden=r==='pool'
    by('third').hidden=!['race','consult','due','social'].includes(r)
    by('third').firstChild.textContent=r==='social'?'另一位候选人':r==='race'?'另一位买家':'向谁核实'
    by('expert').lastElementChild.textContent=r==='social'?'新建另一位候选人':r==='race'?'新建另一位买家':'新建一位核实人'
    by('helper').parentElement.firstChild.textContent=r==='social'?'由谁挑搭档':r==='tickets'?'谁发票':r==='race'?'谁是卖家':'找谁'
    by('explain').textContent=({tickets:'保管人先报价，五人都能接受。所有买家共用一个收票预测，默认都争取拿票，实际只交给一人。也可改成不接受，省下成本。',social:'第 1 步，另一位候选人会报名。你可以主动帮忙，多付 1 单位资源，也可以等。第 2 步起，挑选者只按自己收到的消息邀请一位搭档。比较同局等待与帮忙，再切换视角看「我记得的往来」。',due:'两人分别送来消息，收齐才可开始。你可以提前补救、最后一刻取消，或等待复查。成功得 3，失败扣 2，取消不加分。',race:'卖家只有一件，两个买家各有一枚代币。另一位买家可能留着代币，也可能抢先购买。你也可以谢绝。不改已有资源，新建物品和支付目标。',motives:'对方可能重视速度，也可能想先看准备。你可以先申请，或花一步做准备。先让对方看到准备的消息，再观察答复。同意会提高你的信誉。',cycle:'第 1 步对方发信，第 2 步选办理数量，可同时登记。每份扣 1 单位资源，得 1 进度。第 3 步无人操作。共两个周期，去世界页改排期、行动页改条件与份数，试玩中展开「逐步验真」。',consult:'每步至少两项。第 1 步发问，第 2 步对方回待确认并私下转询。你只能看到转询发生。第 3 步等核实人回应，第 4 步才可能听到答复。',pool:'每步至少两项。所有其他人都可收到你的请求，每次发起消耗 1 单位精力，分别答复。',gift:'对方答应后才能确认请求。其后对方报价、你接受，收到成交收据才算拿到。新增一份库存，不改原来的持有量。'})[r]+(['cycle','motives','race','due','social','tickets'].includes(r)?'':fresh?(r==='gift'?' 只考核主角收到 1 件，其他人不计分。':' 主角获一次同意即达标，其余人不计分。'):' 保留已有目标与策略，可能需要你调整。追加规则并切换主角。')+(r==='pool'&&d.people.length===2?' 会补一位可求助的人。':'')
  }
  const refresh=()=>{
    update()
    try{by('route').innerHTML=preview(draft(),d.actions.length)}
    catch(err){by('route').textContent=err.message}
  }
  box.oninput=refresh
  box.onchange=refresh
  refresh()
 }
 function draft(){
  if(source)return parseDoc(JSON.parse(by('declaration').value))
  const w=structuredClone(d),a=val('asker'),b=val('helper'),r=by('recipe').value,item=by('item').value.trim()
  if(!item||a===b&&r!=='pool')throw Error('请填入需要的东西，并选两位不同人物。')
  if(r==='pool'&&d.people.length===2)w.people.push({...person(Math.max(...d.people.map(x=>x.id))+1,'另一位帮手',d.places[0].id),mode:'wait',goal:0})
  if(fresh)for(const x of w.people){x.goal=x.id===a&&!['gift','race'].includes(r)?1:0;x.mode='wait'}
  const p=w.people.find(x=>x.id===b)
  let c=val('expert')
  w.seat=a
  let id=Math.max(-1,...d.actions.map(x=>x.id))+1
  const add=(kind,name,fields)=>{
    const row={...action(kind,name),id:id++,gain:0,reward:0,follow:false,...fields}
    w.actions.push(row);return row.id
  }
  const rule=(when,kind,act,peer,priority,event=-1,from=-1)=>{
    p.rules??=[]
    p.rules.push({when,kind,action:act,event,source:from,peer,value:1,priority,weight:1,place:-1})
  }
  if(r==='tickets'){
   while(w.people.length<6)w.people.push({...person(Math.max(...w.people.map(q=>q.id))+1,'候选人'+(w.people.length+1),p.start),mode:'wait',goal:0})
   w.stock=[{id:0,name:item,type:'goods',start:{['r'+b]:1},target:{}}]
   const buyers=w.people.filter(q=>q.id!==b)
   const offer=add('deal','分配'+item,{owners:buyers.map(q=>q.id),once:true,cost:0,price:1,say:'只剩一份，确认要参加吗？',offer:{seller:b,give:0,get:-1,amount:1,price:1,preferred:a,acceptPlace:-1}})
   p.goal=0;p.strategy='rules';p.utility=[{kind:'goods',ref:0,weight:-1}]
   rule('always','offer',offer,-1,90)
   for(const q of buyers){
     q.goal=0;q.strategy='utility'
     q.utility=[{kind:'goods',ref:0,weight:3},{kind:'energy',weight:1}]
     q.forecasts=[{kind:'take',action:offer,changes:[{kind:'goods',ref:0,delta:1}]}]
   }
   return parseDoc(w)
  }
  if(r==='social'){
   if(w.rounds<3)throw Error('请在世界页安排至少 3 步，给搭档留出答复时间。')
   if(c===-1){
     c=Math.max(...w.people.map(x=>x.id))+1
     w.people.push({...person(c,'另一位候选人',p.start),mode:'wait',goal:0})
   }
   if([a,b].includes(c))throw Error('请选三位不同的人。')
   const other=w.people.find(x=>x.id===c)
   const ref=add('task','帮忙准备'+item,{owners:[a],directed:true,targets:[b],cost:1,once:true,say:'我来帮你做准备。'})
   const sign=add('task','报名参加'+item,{owners:[c],directed:true,targets:[b],cost:0,once:true,say:'如果还缺人，可以算我一个。'})
   const invite=add('ask','邀请搭档参与'+item,{owners:[b],targets:[a,c],once:true,deadline:3,gain:1,reward:1,say:'愿意跟我搭档吗？',yes:'好，算我一个。',no:'这次先不了。',checks:[{kind:'since',ref:-1,value:2}]})
   w.relations??=[]
   const relation=Math.max(-1,...w.relations.map(x=>x.id))+1
   w.relations.push({id:relation,name:'为'+item+'出力',start:0,events:[{kind:'task',action:ref,scope:'direct',delta:2},{kind:'task',action:sign,scope:'direct',delta:1}]})
   rule('always','ask',invite,-1,95)
   p.rules.at(-1).rank={relation,order:'max'}
   other.rules??=[]
   for(const [kind,action] of [['task',sign],['yes',invite]])other.rules.push({when:'always',kind,action,event:-1,source:-1,peer:b,value:1,priority:95,weight:1,place:-1})
   if(fresh)for(const q of w.people)if([a,b,c].includes(q.id))q.goal=1
   const me=w.people.find(x=>x.id===a)
   me.cues??=[]
   me.cues.push({relation,op:'gte',value:2,pose:'present',line:'刚才帮过忙，碰头时互相点了点头。'})
   return parseDoc(w)
  }
  if(r==='due'){
   if(w.rounds<4)throw Error('请先设置至少 4 步。')
   if(c===-1){
    c=Math.max(...w.people.map(x=>x.id))+1
    w.people.push({...person(c,'核实人',p.start),mode:'wait',goal:0})
   }
   if([a,b].includes(c))throw Error('核实消息需要两名不同的发送人。')
   const meter=Math.max(-1,...(w.meters||[]).map(m=>m.id))+1
   w.meters??=[]
   w.meters.push({id:meter,name:item+'准备度',start:0})
   if(fresh)w.people.find(x=>x.id===a).goal=3
   const evidence=[b,c].map((owner,i)=>{
     const name=i?'复核':'初审'
     const ref=add('task',item+name,{owners:[owner],directed:true,targets:[a],once:true,cost:0,say:name+'消息发给你了。'})
     const author=w.people.find(x=>x.id===owner)
     author.rules??=[]
     author.rules.push({when:'always',kind:'task',action:ref,event:-1,source:-1,peer:a,value:1,priority:80,weight:1,place:-1})
     return {kind:'inbox',sender:owner,ref,value:2}
   })
   add('task','办理'+item,{owners:[a],once:true,gain:3,say:'已申请，等待复查。',condition:{all:[...evidence,{any:[{kind:'at',ref:w.people.find(x=>x.id===a).start,value:1},{kind:'meter',ref:meter,value:1}]}]},process:{duration:2,meter,minimum:1,failure:-2,cancel:true,cancelGain:0}})
   add('task','补齐'+item+'材料',{owners:[a],once:true,say:'补充了材料。',checks:[{kind:'since',ref:-1,value:3}],changes:[{on:'task',who:'self',meter,delta:1}]})
   return parseDoc(w)
  }
  if(r==='race'){
   if(w.rounds<2)throw Error('至少需要两步才能成交。')
   if(c===-1){
    c=Math.max(...w.people.map(x=>x.id))+1
    w.people.push({...person(c,'另一位买家',p.start),mode:'wait',goal:0})
   }
   if([a,b].includes(c))throw Error('两位买家和卖家需分别指定。')
   const rival=w.people.find(x=>x.id===c)
   if(rival.motives?.length)throw Error('另一位买家已有动机。请另选一人，或在行动页添加交易。')
   rival.motives=[{id:0,name:'优先买到'+item,weight:1},{id:1,name:'保留代币',weight:1}]
   w.stock??=[]
   const key=Math.max(-1,...w.stock.map(x=>x.id))+1
   w.stock.push({id:key,name:item,type:'goods',start:{['r'+b]:1},target:{['r'+a]:1}})
   w.stock.push({id:key+1,name:item+'代币',type:'goods',start:{['r'+a]:1,['r'+c]:1},target:{['r'+b]:1}})
   const deal=add('deal','出售'+item,{owners:[a,c],once:true,cost:0,price:0,say:'只剩一件，同时接受时另一位买家优先。',offer:{seller:b,give:key,get:key+1,price:1,amount:1,preferred:c,acceptPlace:-1}})
   rule('always','offer',deal,-1,70)
   rival.rules??=[]
   for(const [motive,kind] of ['take','pass'].entries())rival.rules.push({when:'always',kind,action:deal,event:-1,source:-1,peer:b,value:1,priority:70,weight:1,place:-1,motive})
   return parseDoc(w)
  }
  if(r==='motives'){
   if(p.motives?.length)throw Error('对方已有动机。请换一个角色，或在角色页编辑原有动机。')
   if(w.rounds<3)throw Error('这组互动至少需要 3 步。')
   const player=w.people.find(x=>x.id===a)
   const meter=Math.max(-1,...(w.meters||[]).map(m=>m.id))+1
   w.meters??=[]
   w.meters.push({id:meter,name:'信誉 · '+item,start:0})
   p.motives=[{id:0,name:'想尽快办成',weight:1},{id:1,name:'需要先看到准备',weight:1}]
   const evidence=add('task','准备'+item,{owners:[a],public:true,say:'准备工作做完了。'})
   const request=add('ask','申请'+item,{owners:[a],targets:[b],say:'能支持我办这件事吗？',yes:'好，我们一起办。',no:'我还没把握，能先准备一下吗？',gain:1,once:true,changes:[{on:'yes',who:'peer',meter,delta:1}]})
   rule('received','yes',request,a,90,request,a);p.rules.at(-1).motive=0
   rule('received','yes',request,a,95,request,a)
   p.rules.at(-1).checks=[{kind:'inbox',sender:a,ref:evidence,value:w.rounds}]
   rule('received','no',request,a,89,request,a);p.rules.at(-1).motive=1
   if(!player.endings?.length)player.endings=[{goal:'any',meter,op:'gte',value:1,title:'有人愿意一起办',text:'这次，你拿到了对方的支持。'},{goal:'any',title:'还没谈妥',text:'最后一次机会过去了，申请仍未得到同意。'}]
   return parseDoc(w)
  }
  if(r==='cycle'&&unplanned){
   w.rounds=6
   w.cycle={name:'班',phases:[{name:'发单',active:[b]},{name:'办理',active:[a]},{name:'交班',active:[]}]}
   w.slots=Math.max(2,w.slots||1)
   if(fresh)w.people.find(x=>x.id===a).goal=3
   const notice=add('task',item+'通知',{owners:[b],cost:0,public:true,say:'本班可以接单。'})
   rule('always','task',notice,-1,9)
   add('task','办理'+item,{owners:[a],directed:true,targets:[b],sizes:[1,2,3],gain:1,say:'我提交了办理申请。',checks:[{kind:'inbox',sender:b,ref:notice,value:1},{kind:'at',ref:w.people.find(x=>x.id===a).start,value:1}]})
   add('task','登记本班记录',{owners:[a],cost:1,say:'已经登记。'})
   return parseDoc(w)
  }
  const ask=add('ask','申请'+item,{owners:[a],targets:r==='pool'?[]:[b],say:'能帮我安排'+item+'吗？',yes:r==='gift'?'可以，我另发交接单。':'确认可以。',no:'这次安排不了。',gain:r==='gift'?0:1,once:r!=='pool'})
  if(r!=='gift')w.slots=Math.max(2,w.slots||1)
  if(r==='consult'){
   if(c===-1){
    c=Math.max(...d.people.map(x=>x.id))+1
    w.people.push({...person(c,'核实人',p.start),mode:'wait',chance:50,normal:'可以安排',other:'暂时没有',goal:0})
   }
   if([a,b].includes(c))throw Error('核实人需要是第三人。')
   w.actions.at(-1).holdSteps=2
   w.actions.at(-1).hold='我还不确定，先帮你核实。'
   const q=add('ask','核实'+item,{owners:[b],targets:[c],trace:true,say:item+'还有吗？',yes:'有，能安排。',no:'已经没有了。'})
   rule('received','hold',ask,a,99,ask,a)
   rule('received','ask',q,c,98,ask,a)
   rule('accepted','yes',ask,a,98,q,c)
   rule('rejected','no',ask,a,98,q,c)
   rule('always','idle',-1,-1,1)
  }
  if(r==='gift'){
   w.stock??=[]
   const key=Math.max(-1,...w.stock.map(x=>x.id))+1
   w.stock.push({id:key,name:item,type:'goods',start:{['r'+b]:1},target:{['r'+a]:1}})
   const deal=add('deal','交接'+item,{owners:[a],once:true,requires:ask,cost:0,price:0,say:'请核对后领取。',offer:{seller:b,give:key,get:-1,price:1,amount:1,preferred:-1,acceptPlace:-1}})
   rule('ready','yes',ask,a,98)
   rule('sentYes','offer',deal,-1,97,ask,a)
  }
  return parseDoc(w)
 }
 by('dismiss').onclick=()=>box.close()
 box.onclose=()=>box.remove()
 by('applyDraft').onclick=async()=>{
  const status=box.querySelector('[role=alert]')
  try{
   const next=draft()
   by('applyDraft').disabled=true
   const result=await check(next)
   if(result.error)throw Error((result.field?problemAt(next,result.field)+' · ':'')+result.error)
   box.close();commit(next,result.frames[0])
  }catch(err){status.textContent=err.message;by('applyDraft').disabled=false}
 }
 box.showModal()
}
