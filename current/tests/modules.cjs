// Accept an optional local, private test input. Never send the input to an external origin.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const [url,source,output]=process.argv.slice(2)
assert.equal(new URL(url).hostname,'127.0.0.1')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 const page=await b.newPage({viewport:{width:390,height:844},isMobile:true})
 page.setDefaultTimeout(35000)
 const errors=[]
 page.on('dialog',d=>d.accept())
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',route=>new URL(route.request().url()).origin===new URL(url).origin?route.continue():route.abort())
 try{
  for(const file of [source,output]){
   await page.goto(url+'night/preview/create/')
   await page.waitForSelector('[data-do=open]')
   await page.setInputFiles('#open',file)
   await page.locator('summary').filter({hasText:'模块工程'}).first().click()
   if(file===source){
    const wait=page.waitForEvent('download')
    await page.click('#zipOut')
    await (await wait).saveAs(output)
   }
   await page.click('[data-do=test]')
   await page.waitForSelector('[data-pick], [data-kind], [data-do=watchAll]',{state:'attached'})
   assert.equal(await page.locator('#debugRun,#authorAudit').count(),0)
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
   const skip=page.locator('[data-pick="idle"]').first()
   if(await skip.count()){
     await skip.evaluate(x=>{for(let a=x.parentElement;a;a=a.parentElement)if(a.tagName==='DETAILS')a.open=true})
     const before=await skip.elementHandle()
     await skip.click()
     await before.waitForElementState('hidden')
   }
   await page.setViewportSize({width:1280,height:800})
  }
  assert.deepEqual(errors,[])
  console.log('Imported, exported and reopened offline, mobile and desktop')
 }finally{await b.close()}
})()
