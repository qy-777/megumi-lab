const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true})
 p.on('pageerror',e=>{throw e})
 let unlock
 const hold=new Promise(resolve=>unlock=resolve)
 await p.route('**/pyodide.js',async r=>{await hold;await r.continue()})
 await p.addInitScript(()=>{window.Worker=class extends Worker{
  constructor(...args){super(...args);this.addEventListener('message',({data})=>{if(data.result?.frames)window.live=data.result.frames})}
 }})
 const t=Date.now()
 await p.goto(process.argv[2]+'night/tomorrow/')
 await p.click('#quickStart')
 await p.waitForSelector('.figure',{timeout:15000})
 console.log('visible',Date.now()-t)
 await p.locator('.figure').first().click()
 const action=p.locator('[data-pick]:visible').first()
 const id=await action.getAttribute('data-pick')
 console.log(id,await p.locator('body').innerText().then(s=>s.slice(0,130)))
 await p.waitForFunction(()=>[...document.querySelectorAll('.set img')].every(n=>n.naturalWidth>0))
 await action.click()
 assert(!await p.evaluate(()=>window.live))
 unlock()
 await p.waitForFunction(()=>window.live?.length===2,null,{timeout:80000})
 const frame=await p.evaluate(()=>window.live[0])
 const seed=Number((await p.locator('[aria-label="挑战链接"]').inputValue()).match(/seed=(\d+)/)[1])
 const pack=await (await p.request.get(new URL('demos/tomorrow.play.json',p.url()).href)).json()
 assert.deepEqual(frame,pack.opening.frames[seed])
 console.log('verified opening',seed)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
