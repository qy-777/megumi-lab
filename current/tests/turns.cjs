const {chromium}=require('playwright-core'), assert=require('node:assert/strict')
const site=process.argv[2]||'http://127.0.0.1:1943/'
const base=site+'night/preview/create/',dir='build/checks/'+(process.argv[2]?.startsWith('https:')?'public':'local')
;(async()=>{
require('node:fs').mkdirSync(dir,{recursive:true})
const b=await chromium.launch({channel:'chrome'}),p=await b.newPage({viewport:{width:390,height:844},isMobile:true})
try{
 const index=await (await p.request.get(base+'demos/index.json')).json()
 for(const [id,seed,seat,path] of [['b',2699855205,'r3',['idle','a60','a30','a68']],['b',4,'r0',['a10','a22','a37','a46']],['b',8,'r0',['a10','a22','a37']],['a',14,'r0',['a18','a21','a34','a228','a34','a108','a49','idle']]]){
 const href=base+'?demo='+id+'&mode=play&seed='+seed+'&sdk=2.0.0rc22&hash='+index.find(x=>x.id===id).sha256+(seat==='r0'?'':'&seat='+seat+'&auto=1')
 await p.goto(href)
 if(seat==='r3'){
  await p.click('[data-tour="1"]')
  await p.click('[data-tour=take]')
  await p.waitForFunction(()=>!document.querySelector('[data-tour=take]'))
 }
 for(const pick of path){
  if(await p.locator('#atlas').count())break
  const stage=await p.locator('.theatre').elementHandle()
  const btn=p.locator('.theatre [data-pick="'+pick+'"]').first()
  await btn.evaluate(x=>{if(x.closest('details'))x.closest('details').open=true})
  await btn.click()
  await stage.waitForElementState('hidden')
 }
 await p.waitForSelector('#atlas')
 await p.screenshot({path:dir+'/end-'+seed+'.png'})
 const moments=(await p.locator('.turn').allTextContents()).join(' ')
 if(seed===14||seat==='r3')await p.locator('.turn').first().locator('..').screenshot({path:dir+'/turns-'+seed+'.png'})
 console.log('moments',seed,moments.slice(0,290))
 if(seed===14)assert.match(moments,/未见对应答复/)
 if(seed===2699855205)assert(!moments.includes('拒绝 召秦九'))
 console.log(seed,(await p.innerText('.verdict')).slice(0,180))
 if(seat==='r3'){
  await p.click('[data-try="a55"]')
  await p.waitForSelector('.contrast')
  console.log(await p.innerText('.contrast'))
  assert.match(await p.innerText('.contrast'),/交割记录一致/)
  await p.screenshot({path:dir+'/compare-'+seed+'.png'})
 }
 }
} catch(err){console.error((await p.innerText('body')).slice(0,300));throw err}finally{await b.close()}
})()