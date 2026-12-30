// 本地放映只读服务。Node.js 18+，不依赖开发服务器和第三方包。
import { createServer } from 'node:http'
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const here=dirname(fileURLToPath(import.meta.url))
const root=existsSync(join(here,'dist/index.html'))?join(here,'dist'):join(here,'../dist')
const contentTypes={
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json; charset=utf-8','.bin':'application/octet-stream','.glb':'model/gltf-binary',
  '.ico':'image/x-icon','.webp':'image/webp','.svg':'image/svg+xml','.wav':'audio/wav',
  '.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'
}
if(!existsSync(join(root,'index.html'))||!existsSync(join(root,'shaoxing/tour/script.json'))){
  console.error('缺少放映文件。请完整解压放映包，或先在项目目录执行 npm run build。')
  process.exit(1)
}
// 仅响应启动时列出的构建文件，跳过符号链接、隐藏文件和其他扩展名。
const files=new Map()
function collect(folder,base='') {
  for(const entry of readdirSync(folder,{withFileTypes:true})){
    if(entry.name.startsWith('.')||entry.isSymbolicLink())continue
    const path=join(folder,entry.name)
    const key=base+'/'+entry.name
    const mime=contentTypes[extname(entry.name)]
    if(entry.isDirectory())collect(path,key)
    else if(entry.isFile()&&mime)files.set(key,{path,mime})
  }
}
collect(root)
files.set('/',files.get('/index.html'))
let host
const server=createServer((req,res)=>{
  if(req.headers.host!==host){res.writeHead(403).end();return}
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'}).end();return}
  let file
  try{file=files.get(decodeURIComponent(req.url.split('?')[0]))}catch{res.writeHead(400).end();return}
  const stat=file&&statSync(file.path,{throwIfNoEntry:false})
  if(!stat?.isFile()){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':file.mime,'Content-Length':stat.size,
    'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'})
  if(req.method==='HEAD'){res.end();return}
  const body=createReadStream(file.path)
  body.on('error',()=>res.destroy())
  res.on('close',()=>body.destroy())
  body.pipe(res)
})
const close=()=>{
  server.close()
  server.closeAllConnections?.()
  process.stdin.pause()
}
server.on('error',error=>{console.error('放映服务启动失败',error.message);process.exitCode=1})
server.listen(0,'127.0.0.1',()=>{
  host='127.0.0.1:'+server.address().port
  const url='http://'+host+'/#/shaoxing/show?year=2026&present=1'
  console.log('水城绍兴 · 本机放映')
  console.log(url)
  console.log('保持本窗口开启，在浏览器点击「全屏开讲」。回到本窗口按 Enter 结束放映。')
  if(process.platform==='win32'&&process.argv.includes('--open')){
    const browser=spawn(join(process.env.SystemRoot,'explorer.exe'),[url],{windowsHide:true,stdio:'ignore'})
    browser.on('error',()=>console.log('请复制上方网址到浏览器。'))
    browser.unref()
  }
  process.once('SIGINT',close)
  process.stdin.once('data',close)
})
