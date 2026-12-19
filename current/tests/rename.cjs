const {chromium}=require('playwright-core'),assert=require('assert/strict')
const root=process.argv[2]||'http://127.0.0.1:1943/', url=root+'night/preview/create/'
;(async()=>{
 const b=await chromium.launch({channel:'chrome'}), p=await b.newPage()
 p.setDefaultTimeout(18000)
 try{
 await p.goto(root+'#life')
 await p.waitForURL('**/legacy.html#life')
 await p.goto(url)
 await p.click('[data-do=new]')
 await p.locator('[data-tab=actions]').first().click()
 await p.locator('[data-add=ask]').first().click()
 const field=p.locator('[data-field="actions.0.name"]')
 const title='请另一座观测站复核星图'
 await field.fill(title)
 await p.click('#authorAudit summary')
 await p.selectOption('#tracked',{index:1})
 assert.equal(await p.locator('#tracked option').nth(1).textContent(),title)
 await p.click('#runAudit')
 await p.waitForSelector('#report')
 assert((await p.innerText('#authorAudit')).includes(title+' · 本席发出'))
 await field.fill('第二次改名')
 assert.equal(await p.locator('#report').count(),0)
 assert.equal(await p.locator('#tracked option').nth(1).textContent(),'第二次改名')
 console.log('legacy and rename OK')
 }finally{await b.close()}
})()
