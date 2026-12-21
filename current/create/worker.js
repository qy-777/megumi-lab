// Keep the one-response protocol for raw SDK vector runners. Only the
// interactive client opts into progress messages.
async function read(url){
 const response=await fetch(url,{cache:'no-cache'})
 if(!response.ok)throw Error(url+' HTTP '+response.status)
 return response
}
async function verified(url,sha){
 return verify(await (await read(url)).arrayBuffer(),url,sha)
}
async function verify(b,url,sha){
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')
 if(digest!==sha)throw Error(url+' 校验失败')
 return b
}
async function boot(stage){
 stage('检查 WebAssembly 支持')
 if(typeof WebAssembly!=='object'||!WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0])))
   throw Error('WebAssembly 不可用')
 if(!self.crypto?.subtle)throw Error('此页面无法安全校验文件，请使用 HTTPS')
 const rules=Promise.all([
   read('build.json').then(r=>r.json()),
   read('../engine/manifest.json').then(r=>r.arrayBuffer()),
   read('../engine/megumi_browser_runtime.zip').then(r=>r.arrayBuffer()),
   read('world.py').then(r=>r.arrayBuffer())
 ]).then(async ([build,raw,archive,mod])=>{
   authorFiles=build.files
   await verify(raw,'manifest.json',build.manifest)
   const manifest=JSON.parse(new TextDecoder().decode(raw))
   if(manifest.version!==build.version)throw Error('引擎版本不匹配')
   await Promise.all([
     verify(archive,'megumi_browser_runtime.zip',manifest.sha256['megumi_browser_runtime.zip']),
     verify(mod,'world.py',build.files['world.py'])
   ])
   return {archive,mod,manifest}
 })
 let bytes=0
 const observer=typeof PerformanceObserver==='function'?new PerformanceObserver(list=>{
   for(const row of list.getEntries())bytes+=row.encodedBodySize||0
   if(bytes)stage('运行环境已读取 '+(bytes/1e6).toFixed(2)+' MB（含缓存）')
 }):null
 observer?.observe({entryTypes:['resource']})
 let py,archive,mod,manifest
 try{
   [py,{archive,mod,manifest}]=await Promise.all([(async()=>{
     stage('加载 Python 启动脚本')
     importScripts('../py/pyodide.js')
     stage('并行加载运行环境与校验世界规则')
     return loadPyodide({indexURL:new URL('../py/',location.href).href,packages:['numpy','pyyaml','pydantic']})
   })(),rules])
 }finally{observer?.disconnect()}
 stage('加载计算依赖')
 let failed=false
 await py.loadPackage(manifest.requires,{errorCallback:()=>{failed=true}})
 if(failed)throw Error('依赖包下载或解压失败')
 stage('初始化本地引擎')
 py.unpackArchive(archive,'zip')
 py.FS.writeFile('world.py',new Uint8Array(mod))
 py.runPython(`from world import run, Problem, json, inspect_wire, rehearsal, delegate
cursor={}
async def respond(raw):
    try:
        job=json.loads(raw)
        if job.get("study") is True:
            from worldkit_audit import audit
            from megumi.worldkit import streams_for
            try:
                report=await audit(job["d"],job["spec"])
                for row in report["runs"]:
                    if not row["ok"] or row.get("masterSeed")!=17:continue
                    if row.get("streams")!=streams_for(job["d"],row["seed"]):continue
                    witness=report["witnesses"][row["witness"]]
                    actor=witness["names"].index(job["spec"]["role"])
                    own={t:ids for t,i,ids in witness["wire"]["actions"] if i==actor}
                    row["pathForRole"]=[own.get(t) or ["idle"] for t in range(job["d"]["rounds"])]
                report.pop("witnesses")
                return dict(frames=[],**report)
            except ValueError as error:return dict(error=str(error)[:280])
        if "author" in job:
            from author import browser
            return await browser(job)
        if job.get("delegate") is True:return await delegate(job["d"],job["seed"],job["seat"],job["path"],job.get("mode","step"))
        if job.get("rehearse") is True:return await rehearsal(job["d"],job["seed"])
        if "audit" in job:return await inspect_wire(**job)
        return await run(cursor=cursor,**job)
    except Problem as e:
        return dict(error=str(e),field=e.field)`)
 return py
}
let authorFiles,authorReady=false
let runtime,tail=Promise.resolve()
onmessage=({data})=>{
 tail=tail.then(async()=>{
  const id=data.id
  let phase='启动计算线程'
  const stage=value=>{phase=value;if(data.progress)postMessage({id,stage:value})}
  try{
   runtime??=await boot(stage)
   if(data.warm)return postMessage({id,ready:true})
   stage('核对行动并计算本席所见')
   if(data.job.study){
     stage('作者多局验真')
     const file='worldkit_audit.py'
     runtime.FS.writeFile(file,new Uint8Array(await verified(file,authorFiles[file])))
   }
   if(data.job.author&&!authorReady){
    for(const file of ['author.py','tiled.py'])runtime.FS.writeFile(file,new Uint8Array(await verified(file,authorFiles[file])))
    authorReady=true
   }
   runtime.globals.set('input_text',JSON.stringify(data.job))
   const result=JSON.parse(await runtime.runPythonAsync('json.dumps(await respond(input_text))'))
   postMessage({id,result})
  }catch(e){
   console.error(phase,String(e.stack||e),String(e))
   const detail=runtime?String(e).split('\n').filter(x=>/Error:/.test(x)).at(-1)?.slice(0,150):
     (e.name==='NetworkError'?'模块下载失败':String(e.message||e).trim().split('\n').at(-1).slice(0,140))
   postMessage({id,result:{retryable:!runtime,error:phase+'失败。'+(detail||'请检查世界设置。')}})
  }
 })
}
