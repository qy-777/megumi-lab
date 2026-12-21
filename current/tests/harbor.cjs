const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')

async function check(browser, root, edition) {
 const page = await browser.newPage({ viewport:{width:360,height:740}, isMobile:true, hasTouch:true, reducedMotion:'reduce' })
 const errors = []
 page.on('pageerror', e=>errors.push(e.message))
 page.on('dialog', dialog=>dialog.accept())
 page.setDefaultTimeout(60000)
 // Observe only the public seat adapter's command and response boundary.
 await page.addInitScript(()=>{
   window.results=[]
   window.Worker=class extends Worker{
     constructor(...args){
       super(...args)
       this.addEventListener('message',({data})=>{
         if(data.result?.frames?.length)window.results.push(data.result.frames.at(-1).events)
       })
     }
   }
 })
 await page.goto(root+(edition==='harbor'?'night/harbor1/':'night/harbor/'))
 await page.waitForSelector('.theatre.portraits')
 const url=new URL(page.url())
 const catalog=await (await page.request.get(new URL('./demos/index.json',url).href)).json()
 const entry=catalog.find(x=>x.id===edition)
 assert.equal(url.searchParams.get('demo'),edition)
 if(edition==='harbor')assert.equal(entry.sha256,'159446802b207268104169e6cf297b2b45e96ec9f5b1cc11ea489ccb5955cfd5')
 url.searchParams.set('seed','1944426896')
 url.searchParams.set('hash',entry.sha256)
 url.searchParams.set('sdk','2.0.0')
 await page.goto(url.href)
 await page.waitForSelector('.novel')
 const view = page.locator('.theatre')
 const turn = async()=>Number(await page.getAttribute('.journey','data-turn'))
 const place = ()=>view.locator('.here').textContent()
 const act = async button=>{
   const step = await turn()
   await button.click()
   await page.waitForFunction(t=>Number(document.querySelector('.journey')?.dataset.turn)>t,step)
 }
 const initial = await place()
 assert.equal(await view.locator('.set img').count(),await view.locator('.figure').count()+1)
 await page.waitForFunction(()=>[...document.querySelectorAll('.set img')].every(n=>n.src))
 await view.locator('.set img').evaluateAll(nodes=>Promise.all(nodes.map(n=>n.decode())))
 const restart = async()=>{
   if(await view.count())await view.locator('.drawer>summary').click()
   await page.locator('[data-do=restart]:visible').first().click()
   await page.waitForSelector('.journey[data-turn="0"]',{state:'attached'})
   assert.equal(await place(),initial)
 }
 for(const [width,height] of [[320,640],[390,844],[1280,840]]){
   await page.setViewportSize({width,height})
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
     ['.company','.rack','.spoken'].every(s=>{const n=document.querySelector(s);return n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1})))
   assert((await view.locator('.rack').boundingBox()).y<height)
 }
 await page.setViewportSize({width:360,height:740})
 const figures = view.locator('.figure')
 assert(await figures.count()>=2)
 const choices = view.locator('[data-kind=ask]:visible')
 for(const person of await figures.all()){
   await person.click()
   const peer = await person.locator('span').textContent()
   const labels = await choices.locator('small').allTextContents()
   assert(labels.length&&labels.every(label=>label.startsWith(peer+' · ')))
   assert.equal(await turn(),0)
 }
 await act(choices.first())
 assert(await view.locator('.spoken .exchange').count()>0)
 assert(await view.locator('.spoken').evaluate(n=>n.scrollHeight===n.clientHeight))
 const reply = view.locator('[data-kind=yes]:visible,[data-kind=no]:visible')
 if(await reply.count())await act(reply.first())
 await restart()
 const doc=await (await page.request.get(new URL('./demos/'+edition+'.json',url).href)).json()
 const index=doc.world.actions.findIndex(x=>x.id===8)
 const received=()=>page.evaluate(index=>window.results.at(-1).filter(([t,i,k,a,to])=>
   i===3&&['yes','no'].includes(k)&&a===index&&to==='r0'),index)
 for(const [first,expected] of [[1,'楼梯口'],[2,'三拍'],[1,null]]){
   await view.locator('.figure[data-focus=r3]').click()
   const pick=edition==='harbor2'&&first===2?'a27':'ask'+first+'_r0_r3'
   await act(view.locator('[data-pick='+pick+']:visible'))
   assert.equal(await turn(),1)
   await act(view.locator('[data-pick=yes6_r0_r3]'))
   assert.equal(await turn(),2)
   for(const repeat of [pick,'ask6_r0_r3']){
     assert.equal(await view.locator('.conversation [data-pick='+repeat+'],.otherActions [data-pick='+repeat+']').count(),0)
   }
   const answer=view.locator('[data-reply=ask8_r0_r3]')
   assert.equal(await answer.count(),1)
   if(expected){
     assert((await answer.innerText()).includes(expected))
     await act(answer)
     assert.equal(await turn(),4)
     assert.deepEqual(await received(),[[3,3,'yes',index,'r0']])
     assert((await view.locator('.spoken').innerText()).includes('听见'))
   }else{
     await act(view.locator('[data-pick=idle]:visible'))
     assert.deepEqual(await received(),[])
   }
   console.log('1944426896',first,expected||'silent',await received())
   await restart()
 }
 const dest = view.locator('[data-focus^=to]').first()
 const name = (await dest.innerText()).replace('↗','').trim()
 await dest.click()
 assert.equal(await turn(),0)
 await act(view.locator('[data-kind=move]:visible'))
 assert((await place()).includes(name))
 await restart()
 await act(view.locator('[data-pick=idle]:visible'))
 assert.equal(await place().then(s=>s.split(' · ')[0]),initial.split(' · ')[0])
 const lights=new Set()
 while(await turn()<24){
   const bg=view.locator('.set>img[src]')
   await bg.evaluate(n=>n.decode())
   lights.add(await bg.getAttribute('src'))
   await act(view.locator('[data-pick=idle]:visible'))
 }
 assert.equal(await turn(),24)
 assert(lights.size>=3)
 await page.waitForSelector('#atlas')
 await restart()
 if(edition==='harbor2'){
   // Rewording an utterance is a display-only operation. Exercise the shipped
   // dialogue adapter against identical delivered signals.
   const lines=await page.evaluate(async doc=>{
     const {heard,setBook}=await import('./dialogue.js')
     const a=doc.world.actions.findIndex(x=>x.id===6)
     const events=[[0,3,'ask',a,'r0'],[2,3,'ask',a,'r0']]
     const before=JSON.stringify([doc.world,events])
     setBook(doc.world,doc.dialogue)
     const lines=events.map(([t])=>heard(doc.world,events,t,3,'ask',a))
     const script=structuredClone(doc.dialogue)
     script.lines.find(x=>x.action===6&&x.kind==='ask'&&x.speaker===3).texts.reverse()
     setBook(doc.world,script)
     lines.push(heard(doc.world,events,0,3,'ask',a))
     setBook(doc.world,{...doc.dialogue,stage:doc.stage})
     if(JSON.stringify([doc.world,events])!==before)throw Error('dialogue mutated simulation inputs')
     return lines
   },doc)
   assert.equal(new Set(lines).size,3)
   for(const p of doc.world.people.slice(1)){
     await view.locator('.drawer>summary').click()
     await view.locator('.drawer .challenge:has([data-recast])>summary').click()
     await view.locator('[data-recast=r'+p.id+']').click()
     await page.waitForFunction(id=>new URL(document.querySelector('input[aria-label="挑战链接"]').value).searchParams.get('seat')==='r'+id,p.id)
     assert.equal(await turn(),0)
   }
   await act(view.locator('[data-pick=idle]:visible'))
   const start=await turn()
   await view.locator('.drawer>summary').click()
   await view.locator('.drawer .challenge:has([data-recast])>summary').click()
   await view.locator('[data-do=tourFromHere]').click()
   await view.locator('[data-tour=take]').waitFor()
   assert.equal(await turn(),start)
   await view.locator('[data-tour=take]').click()
   await view.locator('.conversation').waitFor()
   assert.equal(await turn(),start)
 }
 await page.close()
 assert.deepEqual(errors,[])
 console.log('PASS viewport, target isolation, request, movement, idle, lighting, 24-step replay, restart')
}

;(async()=>{
 const browser = await chromium.launch({channel:'chrome'})
 try{for(const edition of ['harbor','harbor2'])await check(browser,process.argv[2],edition)}
 finally{await browser.close()}
})()
