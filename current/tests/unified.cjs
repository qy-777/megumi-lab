const {chromium}=require("playwright-core"),assert=require("node:assert/strict"),fs=require("node:fs")
const url=process.argv[2]||"http://127.0.0.1:1943/"
const dir='build/checks/'+(process.argv[2]?.startsWith('https:')?'public':'local')
fs.mkdirSync(dir,{recursive:true})
;(async()=>{
const browser=await chromium.launch({channel:'chrome'})
const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
p.setDefaultTimeout(45000)
const errors=[]
p.on('pageerror',e=>errors.push(String(e)))
const shot=async n=>{assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await p.screenshot({path:dir+'/'+n+'.png'})}
try{
await p.goto(url);await shot('worlds')
for(const [id,r] of [['a',1],['b',4],['b',0],['b',3],['a',5]]){
 await p.goto(url)
 const sel=p.locator('[data-cast='+id+']')
 const name=await sel.locator('option[value=r'+r+']').innerText()
 await sel.selectOption('r'+r)
 await p.locator('article').nth(id==='a'?0:1).getByText('旁观').click()
 await p.waitForSelector('[data-tour=take]')
 assert((await p.innerText('.theatre header')).includes(name))
 await shot(id+r+'-start')
 await p.locator('[data-tour="1"]').first().click()
 await p.locator('[data-tour=take]').first().click()
 await p.waitForFunction(()=>!document.querySelector('[data-tour=take]'))
 const share=await p.locator('[aria-label=挑战链接]').inputValue()
 assert.equal(new URL(share).searchParams.get('seat'),'r'+r)
 await p.locator('.pilot details summary').first().click()
 await p.locator('[data-do=watchAll]').first().click()
 await p.waitForSelector('#atlas')
 await shot(id+r+'-end')
 if(await p.locator('[data-try]').count()){
  await p.locator('[data-try]').first().click()
  await p.waitForSelector('#atlas .contrast')
  console.log(id,r,(await p.innerText('.contrast')).slice(0,95))
 }
 await p.goto(share)
 await p.waitForSelector('.theatre')
 assert((await p.innerText('.theatre header')).includes(name))
 console.log(id,r,'ok')
}
assert.deepEqual(errors,[])
}catch(e){console.error(errors,(await p.innerText('body')).slice(0,280));throw e}finally{await browser.close()}
})()