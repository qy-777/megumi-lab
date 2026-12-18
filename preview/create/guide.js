import {blank,action,person,parseDoc,esc as e} from './model.js'
export function workshop(d,source,check,commit,verify){
 const fresh=JSON.stringify(d)===JSON.stringify(blank())
 const box=document.createElement('dialog')
 box.className='assign behavior'
 const opt=d.people.map(p=>'<option value="'+p.id+'">'+e(p.name)+'</option>').join('')
 const guide='<h2>搭一段能亲自验证的互动</h2><p>选择人物，再添加一组普通行动。以后可在可视编辑或声明中逐项修改。</p>'+
 '<label>想试什么？<select id="recipe">'+(fresh?'<option value="cycle">分阶段接单，按份办理</option>':'')+'<option value="consult">先转询，再答复</option><option value="pool">同时找多人帮忙</option><option value="gift">请求后交付一件物品</option></select></label>'+
 '<div class="grid"><label>我扮演<select id="asker">'+opt+'</select></label><label>找谁<select id="helper">'+opt+'</select></label></div>'+
 '<label id="third">向谁核实<select id="expert">'+opt+'<option value="-1">新建一位核实人</option></select></label>'+
 '<label>这次需要什么？<input id="item" maxlength="35" value="备用车"></label><div id="explain" class="hint"></div>'
 box.innerHTML=(source?'<h2>专业声明 · 当前工程 JSON</h2><button id="verifyView">SDK 私有投影验真</button><p>同一份可视工程。这里是 Lab 作者字段，不接受脚本。未知字段会阻止应用，原工程保留。包含全部角色私密配置。</p><textarea id="declaration" spellcheck="false" rows="16"></textarea>':guide)+
 '<div class="assignFoot"><div role="alert"></div><div class="row"><button id="dismiss">取消</button><button id="applyDraft" class="primary">检查并应用</button></div></div>'
 document.body.append(box)
 const by=id=>box.querySelector('#'+id),val=id=>+by(id).value
 if(source){by('declaration').value=JSON.stringify(d,null,2);by('verifyView').onclick=verify}
 else{
  by('recipe').value=fresh?'cycle':'consult'
  by('asker').value=d.seat
  by('helper').value=d.people.find(p=>p.id!==d.seat).id
  by('expert').value=d.people.find(p=>![val('asker'),val('helper')].includes(p.id))?.id??-1
  const update=()=>{
    const r=by('recipe').value
    by('helper').parentElement.hidden=r==='pool'
    by('third').hidden=r!=='consult'
    by('explain').textContent=({cycle:'第 1 步对方发信，第 2 步选办理数量，可同时登记。每份扣 1 单位资源，得 1 进度。第 3 步无人操作。共两个周期，去世界页改排期、行动页改条件与份数，试玩中展开「逐步验真」。',consult:'每步至少两项。第 1 步发问，第 2 步对方回待确认并私下转询。你只看见往来。等到对方收到核实结果，才会答复。',pool:'每步至少两项。所有其他人都可收到你的请求，每次发起消耗 1 单位精力，分别答复。',gift:'对方答应后才能确认请求。其后对方报价、你接受，收到成交收据才算拿到。新增一份库存，不改原来的持有量。'})[r]+(r==='cycle'?'':fresh?(r==='gift'?' 只考核主角收到 1 件，其他人不计分。':' 主角获一次同意即达标，其余人不计分。'):' 保留已有目标与策略，可能需要你调整。追加规则并切换主角。')+(r==='pool'&&d.people.length===2?' 会补一位可求助的人。':'')
  }
  by('recipe').onchange=update;update()
 }
 function draft(){
  if(source)return parseDoc(JSON.parse(by('declaration').value))
  const w=structuredClone(d),a=val('asker'),b=val('helper'),r=by('recipe').value,item=by('item').value.trim()
  if(!item||a===b&&r!=='pool')throw Error('请填入需要的东西，并选两位不同人物。')
  if(r==='pool'&&d.people.length===2)w.people.push({...person(Math.max(...d.people.map(x=>x.id))+1,'另一位帮手',d.places[0].id),mode:'wait',goal:0})
  if(fresh)for(const x of w.people){x.goal=x.id===a&&r!=='gift'?1:0;x.mode='wait'}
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
  if(r==='cycle'&&fresh){
   w.cycle={name:'班',phases:[{name:'发单',active:[b]},{name:'办理',active:[a]},{name:'交班',active:[]}]}
   w.slots=2
   w.people.find(x=>x.id===a).goal=3
   const notice=add('task',item+'通知',{owners:[b],cost:0,public:true,say:'本班可以接单。'})
   rule('always','task',notice,-1,9)
   add('task','办理'+item,{owners:[a],directed:true,targets:[b],sizes:[1,2,3],gain:1,say:'我提交了办理申请。',checks:[{kind:'inbox',sender:b,ref:notice,value:1},{kind:'at',ref:w.places[0].id,value:1}]})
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
   const result=await check(next)
   if(result.error)throw Error((result.field?result.field+' · ':'')+result.error)
   box.close();commit(next)
  }catch(err){status.textContent=err.message}
 }
 box.showModal()
}