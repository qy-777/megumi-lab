const byId=id=>document.getElementById(id)
function view(){
  const bench=location.hash==='#bench'
  byId('tests').hidden=!bench
  byId('story').hidden=bench
  document.title=(bench?'Benchmark 验收':'夜市停电')+' · MEGUMI Lab'
  for(const a of document.querySelectorAll('nav a')){
    if(a.hash===(bench?'#bench':'#play')) a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  }
  if(bench&&!byId('controls').childElementCount) loadResults()
}
window.addEventListener('hashchange',view)
byId('share').onclick=async e=>{
  const button=e.currentTarget
  try{
    await navigator.clipboard.writeText(location.href)
    button.textContent='已复制'
    setTimeout(()=>button.textContent='复制本页链接',2000)
  }catch{window.prompt('长按复制链接',location.href)}
}
async function loadResults(){
  const controls=byId('controls'), out=byId('outcome')
  out.textContent='正在读取测试结果…'
  try{
    const {cases}=await (await fetch('rules.json')).json()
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
view()
