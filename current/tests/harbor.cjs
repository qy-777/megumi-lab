const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')

async function check(browser, root) {
 const page = await browser.newPage({ viewport:{width:360,height:740}, isMobile:true, hasTouch:true, reducedMotion:'reduce' })
 const errors = []
 page.on('pageerror', e=>errors.push(e.message))
 page.on('dialog', dialog=>dialog.accept())
 page.setDefaultTimeout(30000)
 await page.goto(root+'night/harbor/')
 await page.waitForSelector('.theatre.portraits')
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
 await view.locator('.set img').evaluateAll(nodes=>Promise.all(nodes.map(n=>n.decode())))
 const restart = async()=>{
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
   const bg=view.locator('.set>img')
   await bg.evaluate(n=>n.decode())
   lights.add(await bg.getAttribute('src'))
   await act(view.locator('[data-pick=idle]:visible'))
 }
 assert.equal(await turn(),24)
 assert(lights.size>=3)
 await page.waitForSelector('#atlas')
 await restart()
 assert.deepEqual(errors,[])
 console.log('PASS viewport, target isolation, request, movement, idle, lighting, 24-step replay, restart')
}

;(async()=>{
 const browser = await chromium.launch({channel:'chrome'})
 try{await check(browser,process.argv[2])}
 finally{await browser.close()}
})()
