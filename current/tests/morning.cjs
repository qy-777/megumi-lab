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
  const old=catalog.find(row=>row.previousId===entry.id)
  assert.equal(old.sha256,'8a59db42d6ee66046d0f291e5418ff0c3cb9a28962e6bcdab317d3d8ad92f773')
  url.search=new URLSearchParams({demo:entry.id,mode:'play',seed:1944426896,hash:old.sha256,sdk:'2.0.0'})
  await p.goto(url.href)
  await p.waitForURL(u=>u.searchParams.get('demo')===old.id)
  await p.waitForSelector('.novel')
  assert.equal(await p.evaluate(()=>window.seen[0].agreements),undefined)
  for(const [seed,wake,invite] of [[1944426896,16,true],[1944426896,18,true],[1944426896,20,true],[1944426896,18,'stay'],[29,16,false],[1944426896,16,'cancel']]){
   url.search=new URLSearchParams({demo:entry.id,mode:'play',seed,hash:entry.sha256,sdk:entry.sourceVersion||'2.1.0'})
   await p.goto(url.href)
   await p.waitForSelector('.novel')
   let alarm=false,dawn=false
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
    if(t===2&&invite==='cancel'){
     assert(await p.evaluate(()=>window.seen.at(-1).agreements.some(x=>x.active&&x.peer==='r3')))
     await p.locator('.figure[data-focus=r3]:visible,[data-focus=r3]:visible').first().click()
     await p.locator('[data-kind="dissolve"]:visible').first().click()
     await p.waitForFunction(()=>window.seen.at(-1).turn>2)
     assert(!await p.evaluate(()=>window.seen.at(-1).agreements.some(x=>x.active&&x.peer==='r3')))
     continue
    }
    if(t===20&&!dawn){
     dawn=true
     const panel=p.locator('.dawn')
     console.log(await panel.innerText())
     if(invite===true&&wake===16)assert.match(await panel.innerText(),/真的有人记着/)
     await panel.locator('[data-photo="'+String(!!invite)+'"]').click()
     assert.match(await panel.innerText(),invite?/咔嚓/:/不交作业/)
    }
    if(invite&&t===0){
     await p.locator('.figure[data-focus=r3]').click()
     const id=await p.evaluate(()=>window.seen[0].choices.filter(x=>x.kind==='ask'&&x.peer==='r3').at(-1).id)
     const inviteButton=p.locator('[data-pick="'+id+'"]:visible,[data-reply="'+id+'"]:visible').first()
     if(!await inviteButton.count())await p.locator('.otherActions summary').click()
     await inviteButton.click()
    }else if(invite&&invite!=='stay'&&t===wake){
     await p.locator('[data-focus=to1]').click()
     await p.locator('[data-pick=a1]:visible,[data-reply=a1]:visible').first().click()
    }else await p.locator('.theatre [data-pick=idle]:visible').first().click()
    await p.waitForFunction(t=>Number(document.querySelector('.journey')?.dataset.turn)>t||document.querySelector('.verdict'),t)
   }
   assert(dawn&&alarm)
   await p.waitForSelector('#atlas .dawn')
   assert.equal(await p.locator('.verdict').isVisible(),false)
   await p.locator('#atlas>details>summary').click()
   const verdict=await p.locator('.verdict').innerText()
   if(invite==='cancel')assert.match(verdict,/夏至 · 约定已取消/)
   if(invite==='stay')assert.match(verdict,/夏至 · 约好了，没在厨房碰面/)
   if(invite===true){
     const expected=wake===20?'07:00 在厨房碰面，比约好的时间晚':'06:30 在厨房碰面'
     assert(verdict.includes('夏至 · '+expected),verdict)
     const visits=await p.evaluate(()=>window.seen.filter(f=>f.turn>=18&&f.location===1&&f.present.includes('r3')).map(f=>f.turn))
     assert.equal(visits[0],Math.max(18,wake+1))
     console.log('wake',wake,'first meeting',visits[0])
   }
   if(invite===true&&wake===16){
     await p.getByText('逐步回看 · 收支、目标与高级记录',{exact:true}).click()
     await p.locator('.rewind>summary').click()
     await p.locator('.rewind [data-frame="20"]').click()
     await p.locator('[data-photo="false"]').click()
     assert.match(await p.locator('.dawn').innerText(),/不交作业/)
     await p.locator('.drawer>summary').click()
     await p.locator('.rewind>summary').click()
     await p.locator('.rewind [data-frame="16"]').click()
     await p.locator('[data-wake="20"]').click()
     await p.waitForFunction(()=>window.seen.at(-1).turn===20)
     await p.locator('[data-photo="true"]').click()
     assert.match(await p.locator('.dawn').innerText(),/咔嚓/)
     console.log('rewound morning and alarm')
   }
   assert.deepEqual(errors,[])
   console.log(seed,'complete')
  }
 }catch(e){console.error(errors,await p.locator('body').innerText().then(t=>t.slice(0,450)));throw e}
 finally{await browser.close()}
})()

