import {esc as e,poses} from './model.js'

export const verbs={ask:'请求',yes:'同意',no:'拒绝',hold:'待确认',finish:'收尾',task:'发信',offer:'报价',take:'接受报价',pass:'谢绝报价',loan:'申请授权'}
export function sources(d){
 return d.actions.flatMap(a=>{
   const kinds=a.kind==='ask'?['ask','yes','no',...(a.hold?['hold']:[]),...(a.follow?['finish']:[])]:
    a.kind==='task'?(a.directed||a.public?['task']:[]):a.offer?['offer','take','pass']:['loan']
   return kinds.map(kind=>({action:a.id,kind,label:a.name+' · '+verbs[kind],seen:kind==='offer'||kind==='task'&&!a.directed}))
 })
}
export function socialEditor(d,type,index,done){
 const cues=type==='cues',p=d.people[index],owner=cues?p:d
 const refs=sources(d),axes=d.relations||[],rows=structuredClone(owner[type]||[])
 const box=document.createElement('dialog')
 box.className='assign behavior socialEdit'
 document.body.append(box)
 const button=(key,text)=>'<button data-social="'+key+'">'+text+'</button>'
 const field=(key,title,value,attrs)=>'<label>'+title+'<input data-key="'+key+'" '+attrs+' value="'+e(value)+'"></label>'
 const num=(key,title,x)=>field(key,title,x,'type="number" min="-9999" max="9999" required')
 function select(key,title,value,opts){
   const choices=opts.some(([v])=>v===value)?opts:[['','请重新选择'],...opts]
   return '<label>'+title+'<select data-key="'+key+'">'+choices.map(([v,t])=>'<option value="'+e(v)+'" '+(v===value?'selected':'')+'>'+e(t)+'</option>').join('')+'</select></label>'
 }
 const eventRow=(v,j)=>{
   const ref=refs.find(x=>x.action===v.action&&x.kind===v.kind)
   return '<div class="grid compact" data-event="'+j+'">'+
     select('source','看到谁做了这件事，就记在谁名下',ref?refs.indexOf(ref):-1,refs.map((r,i)=>[i,r.label]))+
     select('scope','哪些消息算数',v.scope||'direct',[...(ref?.seen?[]:[['direct','只算发给我的']]),['seen','我收到的都算，含公开消息']])+
     num('delta','每次变化 · 可填负数',v.delta)+button('drop','移除来源')+'</div>'
 }
 function card(x,i){
   const inputs=cues?select('relation','我对这个角色的记录',x.relation,axes.map(a=>[a.id,a.name]))+
    select('op','达到条件',x.op,[['gte','至少'],['lte','至多']])+num('value','数值',x.value)+
    select('place','相遇地点',x.place??-1,[[-1,'任意地点'],...d.places.map(y=>[y.id,y.name])])+
    select('event','还要刚收到此人的哪项行动消息',x.event??-1,[[-1,'只看记忆'],...d.actions.map(y=>[y.id,y.name])])+
    select('trigger','何时显示',x.trigger??'always',[['always','每次符合'],['enter','刚符合时，离开后可再触发'],['once','首次符合时']])+
    select('pose','使用这张立绘',x.pose,Object.entries(poses).map(([k,t])=>[k,t+(p.art?.[k]?'':' · 尚无图')]))+
    field('line','同地短句 · 可不填',x.line,'maxlength="100"'):
    field('name','记录什么',x.name,'maxlength="32" required')+num('start','每人对每个对象的初值',x.start)
   return '<section class="policy" data-row="'+i+'"><div class="spread"><b>第 '+(i+1)+' 条</b>'+button('delete','删除')+'</div><div class="grid">'+inputs+'</div>'+
    (cues?(i?button('up','上移优先显示'):''):x.events.map(eventRow).join('')+button('event','＋ 再记一种消息'))+'</section>'
 }
 function render(){
   const intro=cues?'同地相遇时，按观察者自己对「'+e(p.name)+'」的记录，从上往下取第一条符合的演出。没有图也能显示短句。短句只作场景描述，不会变成来信。':
     '每个人分别记住自己看到的事。比如乙答应甲，甲对乙的记录增加，乙对甲不变。只看到往来不会记分。设置后，到角色的条件行为里选「任何人」，按记录高低挑选。'
   const missing=cues&&!axes.length?'请先到世界页添加关系与记忆。':!cues&&!refs.length?'先添加请求、定向消息或公开行动，也可以在引导中选「记住谁来帮忙」。':''
   box.innerHTML='<h2>'+(cues?'同地演出 · '+e(p.name):'关系与记忆')+'</h2><p>'+intro+'</p>'+rows.map(card).join('')+
    '<div class="assignFoot"><div role="alert">'+missing+'</div><div class="row">'+button('cancel','取消')+(missing?'':button('add',cues?'＋ 条件演出':'＋ 新记录'))+button('apply','应用设置')+'</div></div>'
 }
 const error=msg=>box.querySelector('[role=alert]').textContent=msg
 const fresh=ref=>({action:ref.action,kind:ref.kind,delta:1,scope:ref.seen?'seen':'direct'})
 box.oninput=({target:t})=>{
   const key=t.dataset.key
   if(!key)return
   const row=rows[t.closest('[data-row]').dataset.row],event=t.closest('[data-event]')
   const target=event?row.events[event.dataset.event]:row
   if(key==='source'){
     if(t.value==='')return
     Object.assign(target,fresh(refs[+t.value]),{delta:target.delta})
     render()
   }else target[key]=t.type==='number'?t.valueAsNumber:['relation','place','event'].includes(key)?Number(t.value):t.value
 }
 box.onclick=ev=>{
   const op=ev.target.closest('button')?.dataset.social
   if(!op)return
   const i=Number(ev.target.closest('[data-row]')?.dataset.row),x=rows[i]
   if(op==='cancel')return box.close()
   if(op==='apply'){
     for(const input of box.querySelectorAll('input'))if(!input.reportValidity())return
     for(const [j,r] of rows.entries()){
       const fail=msg=>error('第 '+(j+1)+' 条 · '+msg)
       if(cues){
         if(!axes.some(a=>a.id===r.relation))return fail('记录已删除，请重新选择。')
         if(!r.line.trim()&&!p.art?.[r.pose])return fail('请填一句话，或先为此角色上传所选立绘。')
       }else{
         if(!r.name.trim()||!r.events.length)return fail('请填名称并至少选一种消息。')
         const used=new Set()
         for(const v of r.events){
           const ref=refs.find(a=>a.kind===v.kind&&a.action===v.action)
           if(!ref||ref.seen&&v.scope!=='seen')return fail('来源已失效，请重新选择可见消息。')
           if(used.has(ref))return fail('同一消息不能重复计入。')
           used.add(ref)
         }
       }
     }
     if(rows.length)owner[type]=rows
     else delete owner[type]
     box.close();done();return
   }
   if(op==='delete'){
     const user=!cues&&d.people.find(q=>q.rules?.some(r=>r.rank?.relation===x.id)||q.cues?.some(c=>c.relation===x.id))
     if(user)return error('请先移除「'+user.name+'」引用它的选人或演出条件。')
     rows.splice(i,1)
   }
   if(op==='up'&&i>0)rows.splice(i-1,0,...rows.splice(i,1))
   if(op==='drop')x.events.splice(+ev.target.closest('[data-event]').dataset.event,1)
   if(op==='event'){
     const next=refs.find(r=>!x.events.some(v=>r.action===v.action&&r.kind===v.kind))
     if(!next||x.events.length>=32)return error('没有更多可加入的来源。')
     x.events.push(fresh(next))
   }
   if(op==='add'){
     if(rows.length>=16)return error('最多 16 条。')
     rows.push(cues?{relation:axes[0].id,op:'gte',value:1,pose:'present',line:''}:
       {id:Math.max(-1,...rows.map(x=>x.id))+1,name:'往来 '+(rows.length+1),start:0,events:[fresh(refs[0])]})
   }
   render()
   if(op==='add')box.querySelectorAll('.policy')[rows.length-1].scrollIntoView({block:'center'})
 }
 box.onclose=()=>box.remove()
 render();box.showModal()
}
