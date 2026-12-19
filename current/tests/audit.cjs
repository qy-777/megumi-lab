const {chromium}=require('playwright-core'),assert=require('assert/strict'),fs=require('fs')
const base=(process.argv[2]||'http://127.0.0.1:1943/')+'night/preview/create/'
const dir='build/checks/'+(process.argv[2]?.startsWith('https:')?'public':'local')
fs.mkdirSync(dir,{recursive:true})
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true})
 p.setDefaultTimeout(48000)
 p.on('pageerror',console.error);p.on('console',x=>{if(x.type()==='error')console.log(x.text().slice(-400))})
 try{
  for(const [id,seat] of [['c','r1'],['b','r3'],['a','r1']]){
   await p.goto(base+(id==='c'?'':'?demo='+id+'&mode=edit'))
   if(id==='c'){
    await p.waitForSelector('[data-do=open]')
    await p.locator('#open').setInputFiles('build/checks/third.json')
   }
   await p.click('#authorAudit summary')
   await p.selectOption('#subject',seat)
   await p.selectOption('#tracked',{index:1})
   await p.click('#runAudit')
   await p.waitForFunction(()=>document.querySelector('#report')||document.querySelector('#authorAudit [role=status]').innerText.length>15)
   const status=await p.innerText('#authorAudit [role=status]')
   console.log(id,status.slice(0,155))
   assert(await p.locator('#report').count())
   const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#report')])
   const report=JSON.parse(fs.readFileSync(await dl.path()))
   assert.equal(report.summary.passed,4)
   assert(!report.witnesses)
   await p.screenshot({path:dir+'/'+id+'-audit.png'})
   await p.locator('[data-view-run]').first().click()
   await p.waitForSelector('[data-tour=take]')
   assert.equal(await p.locator('#authorAudit').count(),0)
  }
 }catch(err){console.log((await p.innerText('body')).slice(0,320));throw err}finally{await b.close()}
})()