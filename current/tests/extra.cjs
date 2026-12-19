const {chromium}=require('playwright-core'),assert=require('assert/strict')
const root=process.argv[2]||'http://127.0.0.1:1943/', url=root+'night/preview/create/'
;(async()=>{
 const b=await chromium.launch({channel:'chrome'}), p=await b.newPage()
 p.setDefaultTimeout(23000)
 try{
 await p.goto(root)
 const scripts=await p.evaluate(()=>performance.getEntriesByType('resource').map(x=>x.name))
 assert(!scripts.some(s=>/wasm|pyodide|engine/.test(s)))
 await p.goto(url)
 await p.click('[data-do=new]')
 await p.fill('[data-field=title]','第三份独立模板')
 await p.click('[data-do=save]')
 await p.goto(url+'?mine=1')
 await p.getByText('第三份独立模板').waitFor()
 await p.click('[data-load]')
 assert.equal(await p.inputValue('[data-field=title]'),'第三份独立模板')
 console.log('lightweight, library OK')
 await p.goto(url+'?demo=a&mode=edit')
 await p.click('#authorAudit summary')
 await p.locator('#authorAudit details summary').first().click()
 await p.fill('#auditSpec',JSON.stringify({role:'r0',branches:[{step:1,actions:['a999999']}],strategies:['auto',{name:'bad',choices:[{step:1,actions:['a999999']}]}],seeds:[0]}))
 await p.click('#runAudit')
 await p.waitForFunction(()=>document.querySelector('#report'))
 console.log((await p.innerText('#authorAudit [role=status]')).slice(0,300))
 assert.match(await p.innerText('#authorAudit [role=status]'),/完成 1 . 2，失败 1/)
 assert.match(await p.innerText('#authorAudit [role=status]'),/改选验证 · 有效 0 . 1，失败 1/)
 for(const [demo,n] of [['a',6],['b',7]]){
 for(let i=0;i<n;i++){
 await p.goto(url+'?demo='+demo+'&mode=play&seat=r'+i)
 await p.waitForSelector('.theatre')
 const share=await p.locator('[aria-label=挑战链接]').inputValue()
 assert.equal(new URL(share).searchParams.get('seat'),'r'+i)
 console.log(demo,i,'ok')
 }}
 }finally{await b.close()}
})()
