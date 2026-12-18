const byId=id=>document.getElementById(id)
const ring=byId('ring')
let data, match, n=-1, guess
function view(){
 const bench=location.hash==='#bench'
 byId('bench').hidden=!bench
 ring.hidden=bench
 for(const a of document.querySelectorAll('.tabs a')){
    if(a.hash===(bench?'#bench':'#ring'))a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
 }
 if(bench&&!byId('controls').childElementCount)loadResults()
}
window.addEventListener('hashchange',view)
view()
const name=k=>data.players[k]?.name||'平局'
const sides=['red','blue']
const opp={red:'blue',blue:'red'}
function choose(red,blue){
 match=data.matches.find(x=>x.seats.red===red&&x.seats.blue===blue)||data.matches[0]
 n=-1
 guess=undefined
 render()
}
function player(side){
 const id=match.seats[side]
 const current=match.rounds[n-1], action=current?.seats[side]
 const who=side==='red'?'红方':'蓝方'
 const select='<select aria-label="'+who+'选手" data-side="'+side+'">'+
 Object.keys(data.players).map(k=>'<option value="'+k+'" '+(id===k?'selected':'')+(k===match.seats[opp[side]]?' disabled':'')+'>'+name(k)+'</option>').join('')+'</select>'
 const left=action?action.powerBefore-action.powerSpent:1
 return '<div class="player '+side+'"><small>'+who+'</small>'+(n<0?select:'<h3>'+name(id)+'</h3>')+
 '<p>'+data.players[id].rule+'</p>'+
 (action?'<strong>'+data.moves[action.action]+'</strong>':'')+
 '<small>重拳剩余　'+left+'</small></div>'
}
function render(){
 const {seats,rounds,result}=match
 const total=rounds[n-1]?.total||{red:0,blue:0}
 const done=n===rounds.length
 const winner=done?(result.winner?name(result.winner)+' 胜':'平局'):''
 const hit=done&&(guess===result.winner)
 const buttons=['red','tie','blue'].map(side=>'<button data-predict="'+side+'">'+(side==='tie'?'平局':name(seats[side])+' 赢')+'</button>').join('')
 const fight=rounds.slice(0,Math.max(n,0)).map(r=>{
   const [red,blue]=sides.map(s=>r.seats[s])
   const lead=sides.find(s=>r.points[s]>0)
   const title=data.moves[red.action]+' 对 '+data.moves[blue.action]
   return '<details '+(n===r.number?'open':'')+'><summary>第 '+r.number+' 回合　'+title+'　'+(lead?name(seats[lead])+' +1':'打平')+'</summary>'+
    sides.map(s=>{const a=r.seats[s]
      return '<p>'+name(seats[s])+' · '+(a.previousSignal==null?'开局没有线索':a.previousSignal?'看到对手上轮出了重拳':'知道对手上轮没出重拳')+'。可选'+a.legal.map(k=>data.moves[k]).join('、')+'。</p>'
    }).join('')+'</details>'
 }).reverse().join('')
 ring.innerHTML='<article><small>本地规则对战　/　12 场实跑回放 · 无模型参与</small>'+
 '<h1>'+(done?winner+(hit?' · 你猜中了':' · 你猜的是'+name(guess)):n<0?'重拳只有一次，谁会赢？':'你猜的是'+name(guess))+'</h1>'+
 (n<0?'<p>点名字换对手。双方同时出招，下回合才知道对方这一次有没有出重拳。</p>':'')+
 '<div class="pair">'+player('red')+'<div class="score">'+(n<0?'VS':total.red+'∶'+total.blue)+'</div>'+player('blue')+'</div>'+
 '<p class="rule">快拳打断重拳　·　重拳破格挡　·　格挡克快拳<br>每胜一回合得 1 分，同招不计分。三回合决胜。</p>'+
 (n<0?'<div class="pick">'+buttons+'</div>':done?'<div class="pick"><button data-swap>换边再看</button><button data-reset>换个对手</button></div>':'<button class="next" data-next>揭晓第 '+(n+1)+' 回合 →</button>')+
 fight+'<button class="share" data-share>发给朋友猜这场 ↗</button></article>'+
 '<small>换边会重置双方资源。分享链接只带对手组合，不带你的猜测或结果。<a href="roster.json">查看逐轮数据 ↗</a></small>'
}
ring.addEventListener('change',e=>{
 if(!e.target.dataset.side)return
 const pair={...match.seats,[e.target.dataset.side]:e.target.value}
 choose(pair.red,pair.blue)
})
ring.addEventListener('click',async e=>{
 const b=e.target.closest('button')
 if(!b)return
 const d=b.dataset
 if(d.predict){guess=match.seats[d.predict]??null;n=0}
 else if('next' in d)n++
 else if('swap'in d)return choose(match.seats.blue,match.seats.red)
 else if('reset'in d){
   const opponents=Object.keys(data.players).filter(key=>key!==match.seats.red)
   return choose(match.seats.red,opponents[(opponents.indexOf(match.seats.blue)+1)%opponents.length])
 }
 else if('share'in d){
    const url=new URL('./',location.href)
    url.search=new URLSearchParams(match.seats)
    try{await navigator.clipboard.writeText(url.href);b.textContent='已复制对局链接'}
    catch{window.prompt('长按复制对局链接',url.href)}
    return
 }else return
 render()
})
fetch('roster.json').then(r=>r.json()).then(d=>{
 data=d
 const p=new URLSearchParams(location.search)
 choose(p.get('red'),p.get('blue'))
}).catch(()=>{ring.innerHTML='<p>对局未能载入。<a href="">重新打开</a></p>'})
async function loadResults(){
  const controls=byId('controls'), out=byId('outcome')
  out.textContent='正在读取测试结果…'
  try{
    const {cases}=await (await fetch('../rules.json')).json()
    const trials=[cases[0].rows[0],cases[0].rows[1],cases[1].rows[0]]
    const labels=['原题','少一格预算','隐藏报告']
    const explanations=[
      '设备员有 3 格预算，取电池花 1 格，给冷柜供电刚好还够 2 格。',
      '取电池后只剩 1 格，给冷柜供电需要 2 格。直播仍可选，规则策略选了放弃。',
      '设备员看不到摊主的 350 元货值报告，仍然选了冷柜。这个规则策略在本题里没改主意。'
    ]
    const buttons=labels.map((name,i)=>{
      const b=document.createElement('button')
      b.textContent=name
      b.onclick=()=>select(i)
      return b
    })
    function select(i){
      buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
      const trial=trials[i], final=trial.steps[3]
      out.replaceChildren()
      function line(tag,text){const el=document.createElement(tag); el.textContent=text; out.append(el)}
      line('div','第 4 步 · 设备员分配唯一的电池')
      line('h2',final.action+'　·　全局 '+trial.score+' 分')
      line('p','此时可选　'+Object.values(final.choices).join(' / '))
      line('p',explanations[i])
      const fold=document.createElement('details')
      fold.innerHTML='<summary>逐步核对分数与信息</summary>'
      trial.steps.forEach((s,j)=>{
        const el=document.createElement('div')
        el.textContent=(j+1)+'　'+s.role+' · '+s.action+'　+'+s.points+' 分'
        fold.append(el)
      })
      fold.append('摊主报告 → 设备员　'+(trial.delivered_2_to_4?'已送达':'未送达'))
      out.append(fold)
      line('small','三人规则测试 · 种子 21 · 切换已跑完的记录，不调用模型。与五人试玩分别计分。')
    }
    controls.replaceChildren(...buttons)
    select(0)
  }catch{out.textContent='记录读取失败，请刷新重试。'}
}
