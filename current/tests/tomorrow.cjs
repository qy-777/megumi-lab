const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const root=process.argv[2]||'http://127.0.0.1:19438/'
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 const p=await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 p.setDefaultTimeout(30000)
 const errors=[]
 p.on('pageerror',e=>errors.push(String(e)))
 await p.addInitScript(()=>{
  window.Worker=class extends Worker{
   constructor(...args){
    super(...args)
    this.addEventListener('message',({data})=>{
      if(data.result?.frames?.length)window.seen=data.result.frames
    })
   }
  }
 })
 try{
  const url=new URL('night/preview/create/',root)
  const catalog=await (await p.request.get(new URL('demos/index.json',url).href)).json()
  const entry=catalog.find(x=>x.id==='tomorrow')
  await p.goto(root+'night/tomorrow/')
  await p.waitForURL(/demo=tomorrow/)
  const act=async button=>{
   const turn=await p.getAttribute('.journey','data-turn')
   await button.click()
   await p.waitForFunction(t=>Number(document.querySelector('.journey')?.dataset.turn)>Number(t),turn)
  }
  for(const [first,label] of [[1,'楼梯口'],[6,'三拍']]){
   url.search=new URLSearchParams({demo:entry.id,mode:'play',seed:1944426896,hash:entry.sha256,sdk:'2.0.0'})
   await p.goto(url.href)
   await p.locator('.figure[data-focus=r3]').click()
   await act(p.locator('[data-pick=ask'+first+'_r0_r3]:visible'))
   await act(p.locator('[data-pick=yes6_r0_r3]:visible'))
   const spoken=p.locator('.spoken')
   assert.match(await spoken.innerText(),first===1?/你住哪间/:/该你了呀/)
   await act(p.locator('[data-reply]').filter({hasText:label}))
   const text=await spoken.innerText()
   const line=first===1?label:'敲了三下';assert(text.includes(line)&&text.indexOf(line)<text.indexOf('离开了'),text)
   console.log('response',text)
  }
  for(const [seed,wake,invite] of [[1944426896,20,true],[1944426896,16,true],[1944426896,18,true],[29,18],[7331,16]]){
   url.search=new URLSearchParams({demo:entry.id,mode:'play',seed,hash:entry.sha256,sdk:'2.0.0'})
   await p.goto(url.href)
   await p.waitForSelector('.novel')
   let alarm=false
   for(let n=0;n<26;n++){
    const t=await p.evaluate(()=>Number(document.querySelector('.journey')?.dataset.turn))
    if(!Number.isFinite(t)||t===24)break
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    if(t===16&&await p.locator('.wake').count()){
     alarm=true
     await p.locator('[data-wake="'+wake+'"]').click()
     if(wake>16)await p.waitForFunction(w=>window.seen.length>w,wake)
     const observed=await p.evaluate(()=>window.seen.slice(16).map(x=>[x.turn,x.present,x.events.length]))
     console.log(seed,wake,JSON.stringify(observed))
     assert(observed.length>=wake-15)
     continue
    }
    if(invite&&t===0){
     await p.locator('.figure[data-focus=r3]').click()
     const id=await p.evaluate(()=>window.seen[0].choices.filter(x=>x.kind==='ask'&&x.peer==='r3').at(-1).id)
     const inviteButton=p.locator('[data-pick="'+id+'"]:visible,[data-reply="'+id+'"]:visible').first()
     if(!await inviteButton.count())await p.locator('.otherActions summary').click()
     await inviteButton.click()
    }else if(invite&&wake!==18&&t===wake){
     await p.locator('[data-focus=to1]').click()
     await p.locator('[data-pick=a1]:visible,[data-reply=a1]:visible').first().click()
    }else await p.locator('.theatre [data-pick=idle]:visible').first().click()
    await p.waitForFunction(t=>Number(document.querySelector('.journey')?.dataset.turn)>t||document.querySelector('.verdict'),t)
   }
   await p.waitForSelector('.verdict')
   assert(alarm)
   assert.match(await p.locator('.verdict').innerText(),/赴约记录/)
   if(invite)assert.match(await p.locator('.verdict').innerText(),wake===16?/夏至 · 06:30 在厨房碰面/:wake===20?/夏至 · 07:00 在厨房碰面，比约好的时间晚/:/夏至 · 约好了，没在厨房碰面/)
   assert.deepEqual(errors,[])
   console.log(seed,'complete')
  }
 }catch(e){console.error(errors,await p.locator('body').innerText().then(t=>t.slice(0,450)));throw e}
 finally{await browser.close()}
})()

