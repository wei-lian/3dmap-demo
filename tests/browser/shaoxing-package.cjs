// 从完整放映包启动，不开启用户的默认浏览器。需要 Playwright 和 Chromium。
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {chromium}=require('playwright')

const base=path.resolve(process.env.TOUR_PACKAGE||'artifacts/shaoxing/绍兴城市巡游放映包')
const output=process.env.TOUR_REPORT||'artifacts/shaoxing/package-test'
fs.mkdirSync(output,{recursive:true})
const report={results:[],errors:[],external:[],requests:0,successful:0}
function log(name,value=true){
  report.results.push({name,value})
  console.log(name,JSON.stringify(value))
}
async function deadline(promise,msec,message) {
  let timer
  try {
    return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),msec)})])
  }finally{clearTimeout(timer)}
}
async function serve(viaCmd,check) {
  const exe=viaCmd?process.env.ComSpec:process.execPath
  const args=viaCmd?['/d','/c','开始放映.cmd','--no-open']:[path.join(base,'shaoxing-exhibit.mjs')]
  const env={...process.env}
  if(viaCmd&&fs.existsSync(path.join(base,'runtime','node.exe'))){
    for(const key of Object.keys(env))if(key.toLowerCase()==='path')delete env[key]
    env.PATH=path.join(process.env.SystemRoot,'System32')
    assert.ok(fs.readFileSync(path.join(base,'runtime','LICENSE'),'utf8').includes('Copyright Node.js contributors'))
    log('在无全局 Node.js 的 PATH 中启动，随包保留完整许可')
  }
  const child=spawn(exe,args,{cwd:base,env,windowsHide:true,stdio:['pipe','pipe','pipe']})
  let logs=''
  const exit=once(child,'close')
  let address
  try{
    const url=new Promise((resolve,reject)=>{
      child.stderr.on('data',chunk=>{logs+=chunk})
      child.stdout.on('data',chunk=>{
        logs+=chunk
        const result=logs.match(/http:\/\/127\.0\.0\.1:\d+\/#\/shaoxing\/show\?year=2026&present=1/)
        if(result)resolve(new URL(result[0]))
      })
      child.once('error',reject)
      child.once('close',()=>reject(Error(logs)))
    })
    address=await deadline(url,12000,'启动超时，请检查 Node.js')
    log(viaCmd?'Windows 启动脚本':'只读服务器',address.href)
    await check(address)
  }finally{
    if(child.exitCode===null)child.stdin.end('\r\n')
    const [code]=await deadline(exit,12000,'本机服务未退出')
    assert.equal(code,0,logs)
    if(address){
      await assert.rejects(fetch(address.origin,{signal:AbortSignal.timeout(2000)}))
      log('回车后服务关闭')
    }
  }
}

async function verifyHTTP(url) {
  for(const [name,expected] of [
    ['/','text/html'],['/shaoxing/tour/city.json','application/json'],
    ['/shaoxing/tour/cards/luxun-study.webp','image/webp'],['/shaoxing/blocks.bin','application/octet-stream']
  ]){
    const response=await fetch(url.origin+name,{method:'HEAD'})
    assert.equal(response.status,200,name)
    assert.equal(response.headers.get('content-type').split(';')[0],expected)
    assert.ok(Number(response.headers.get('content-length'))>0)
  }
  assert.equal((await fetch(url.origin+'/missing.txt')).status,404)
  assert.equal((await fetch(url.origin+'/shaoxing-exhibit.mjs')).status,404)
  assert.equal((await fetch(url.origin+'/',{method:'POST'})).status,405)
  log('首页、模型、配图与配置可读，目录外的启动脚本不公开，写入方法不可用')
}

async function show(url) {
  const browser=await chromium.launch({headless:true,executablePath:process.env.TOUR_CHROME,
    args:['--mute-audio','--enable-gpu',...(process.platform==='win32'?['--use-angle=d3d11']:[])]})
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  page.setDefaultTimeout(45000)
  page.on('pageerror',error=>report.errors.push(error.message))
  page.on('console',msg=>{if(msg.type()==='error')report.errors.push(msg.text())})
  page.on('request',request=>{
    const target=new URL(request.url())
    if(!['http:','https:'].includes(target.protocol))return
    report.requests++
    if(target.origin!==url.origin)report.external.push(request.url())
  })
  page.on('response',response=>{
    if(response.status()>=400)report.errors.push(response.status()+' '+response.url())
    else if(response.url().startsWith(url.origin))report.successful++
  })
  await page.route('**/*',route=>{
    const target=new URL(route.request().url())
    if(['http:','https:'].includes(target.protocol)&&target.origin!==url.origin)return route.abort()
    return route.continue()
  })
  await page.addInitScript(()=>{
    const start=AudioBufferSourceNode.prototype.start
    window.narration=[]
    AudioBufferSourceNode.prototype.start=function(...args){
      window.narration.push({time:args[1]||0,seconds:this.buffer?.duration})
      return start.apply(this,args)
    }
  })
  const click=label=>page.getByRole('button',{name:label,exact:true}).first().click()
  const shot=async name=>{
    await page.waitForTimeout(850)
    await page.waitForFunction(()=>{
      const c=document.querySelector('.tour-curtain')
      return c&&!c.getAnimations().length&&c.width<=300&&!document.querySelector('.tour-loading')
    })
    await page.screenshot({path:path.join(output,name+'.jpg'),quality:94,type:'jpeg'})
  }
  try{
    await page.goto(url.href)
    await page.waitForSelector('.tour-player.opening')
    await shot('01-entrance')
    await click('全屏开讲')
    await page.waitForFunction(()=>document.fullscreenElement&&window.narration.length>0)
    await page.waitForTimeout(1300)
    await click('暂停巡游')
    const first=await page.evaluate(()=>window.narration[0])
    assert.equal(first.time,0)
    assert.ok(first.seconds>1)
    log('一次点击进入全屏与首句讲解',first)
    const scrub=page.locator('.scrub input')
    for(const [time,key,title] of [[34,'02-driving','行车'],[63,'03-hometown','鲁迅故里'],
      [88,'04-school','三味书屋'],[102,'05-bridge','八字桥'],[122,'06-stone','石梁'],[129,'07-route','水乡文脉']]){
      await scrub.fill(String(time))
      await scrub.blur()
      await page.waitForFunction(t=>document.querySelector('.chapter-title')?.innerText.includes(t),title)
      await page.waitForSelector('.tour-loading',{state:'hidden'})
      await shot(key)
      if(key==='02-driving')assert.equal(await page.locator('.car-speed strong').innerText(),'41')
      log('实包浏览器镜头',title)
    }
    await click('巡游目录')
    const audioCount=await page.evaluate(()=>window.narration.length)
    await click('先讲城市数据，再进古城')
    await page.waitForFunction(n=>window.narration.length>n,audioCount)
    await page.waitForTimeout(1950)
    await click('暂停巡游')
    await shot('08-report')
    const reportClip=await page.evaluate(()=>window.narration.at(-1))
    assert.equal(reportClip.time,0)
    const clips=JSON.parse(fs.readFileSync(path.join(base,'dist/shaoxing/tour/voice/index.json'),'utf8'))
    assert.ok(Math.abs(reportClip.seconds-clips['report-overview-0'].duration)<.01)
    assert.match(await page.locator('.tour-subtitle').innerText(),/演示数据.*535\.3万人/)
    assert.equal(await page.locator('.tour-label.has-value:visible').count(),6)
    log('离线专题播报、人口热力和六个区县柱',reportClip)
    await click('退出全屏')
    await page.waitForFunction(()=>!document.fullscreenElement)
    await page.getByRole('link',{name:'返回绍兴地图'}).click()
    await page.waitForSelector('.sx-show')
    await page.waitForSelector('.sx-canvas canvas')
    await page.waitForSelector('.sx-status',{state:'hidden'})
    await page.waitForTimeout(1000)
    log('返回原有地图')
    assert.deepEqual(report.external,[])
    assert.deepEqual(report.errors,[])
    log('禁止外网情况下放映成功')
  }catch(e){
    await page.screenshot({path:path.join(output,'failure.jpg')}).catch(()=>{})
    throw e
  }finally{
    await browser.close()
  }
}

async function run(){
  await serve(false,verifyHTTP)
  await serve(process.platform==='win32',show)
}
run().catch(e=>{report.errors.push(e.stack);console.error(e);process.exitCode=1}).finally(()=>{
  fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2))
})
