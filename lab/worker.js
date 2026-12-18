// Only data enters Python. The host supplies the adapter, S1 owns the runtime.
importScripts('./py/pyodide.js')

async function fetchBytes(path, expected) {
  const response = await fetch(path)
  if (!response.ok) throw Error('无法加载 ' + path)
  const data = new Uint8Array(await response.arrayBuffer())
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  if (Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') !== expected)
    throw Error('运行文件校验失败，请刷新页面 · ' + path)
  return data
}

const ready = (async () => {
  const release = await (await fetch('./release.json', {cache:'no-cache'})).json()
  const bytes = await fetchBytes('./engine/manifest.json', release.manifest)
  const manifest = JSON.parse(new TextDecoder().decode(bytes))
  const runtime = 'megumi_browser_runtime.zip'
  const [py, archive, adapter] = await Promise.all([
    loadPyodide({indexURL:new URL('./py/',self.location).href}),
    fetchBytes('./engine/' + runtime, manifest.sha256[runtime]),
    fetchBytes('./adapter.py', release.adapter)
  ])
  await py.loadPackage(manifest.requires)
  py.unpackArchive(archive, 'zip')
  py.FS.writeFile('lab_adapter.py', adapter)
  py.runPython("import json; from lab_adapter import run; from megumi.kernel.sandbox import effective; assert effective(False)")
  return py
})()
ready.then(()=>postMessage({ready:true})).catch(e=>postMessage({error:String(e)}))
onmessage=async({data})=>{
  try{
    const py=await ready
    py.globals.set('request_json',JSON.stringify(data))
    const result=await py.runPythonAsync('json.dumps(await run(**json.loads(request_json)),ensure_ascii=False,allow_nan=False)')
    postMessage({result:JSON.parse(result)})
  }catch(e){postMessage({error:String(e)})}
}
