const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const root=process.argv[2]
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 const p=await b.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true})
 p.setDefaultTimeout(35000)
 const errors=[]
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('dialog',d=>d.accept())
 try{
  const t=Date.now()
  await p.goto(root)
  await p.waitForSelector('select[data-cast=a]')
  const initial=await p.evaluate(()=>performance.getEntriesByType('resource').map(e=>e.name))
  assert(!initial.some(url=>/wasm|pyodide|engine|\.json/.test(url)))
  console.log('cover ready ms',Date.now()-t)
  for(const [id,seat] of [['a','r1'],['b','r3']]){
   const start=Date.now()
   await p.goto(root+'night/preview/create/?demo='+id+'&seat='+seat+'&mode=play')
   await p.waitForSelector('.theatre')
   console.log('playable',id,Date.now()-start,'ms')
   const link=async()=>{
    const u=new URL(await p.inputValue('[aria-label=挑战链接]'))
    assert.deepEqual([...u.searchParams.keys()].sort(),['demo','hash','mode','sdk','seat','seed'])
    assert.equal(u.hash,'')
    assert.equal(u.searchParams.get('seat'),seat)
    return u.href
   }
   let old=await link()
   for(let n=0;n<8;n++){
    const kind=n%2?'restart':'reroll'
    const btn=p.locator('[data-do='+kind+']').first()
    const before=await p.locator('.theatre').elementHandle()
    await btn.evaluate(el=>{for(let a=el.parentElement;a;a=a.parentElement)if(a.tagName==='DETAILS')a.open=true})
    await btn.click()
    await before.waitForElementState('hidden')
    const next=await link()
    if(kind==='restart')assert.equal(next,old)
    assert.equal(await p.locator('#authorAudit,#debugRun').count(),0)
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    old=next
   }
   console.log('8 restarts/rerolls',id)
  }
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})()
