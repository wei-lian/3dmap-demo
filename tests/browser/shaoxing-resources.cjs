// 在独立 Chromium 页面记录三维资源创建与释放。只统计本次放映页使用的 WebGL 2 对象。
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const base=process.env.TOUR_BASE||'http://127.0.0.1:5173/'
const directory=process.env.TOUR_REPORT||'artifacts/shaoxing/resource-test'
const report={base,samples:[],errors:[]}
fs.mkdirSync(directory,{recursive:true})

async function run() {
  const browser=await chromium.launch({headless:true,executablePath:process.env.TOUR_CHROME,
    args:['--mute-audio','--enable-gpu',...(process.platform==='win32'?['--use-angle=d3d11']:[])]})
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}})
    page.setDefaultTimeout(40000)
    page.on('pageerror',e=>report.errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text().slice(0,240))})
    await page.addInitScript(()=>{
      const proto=WebGL2RenderingContext.prototype
      const counters=window.glCounters={}
      for(const type of ['Buffer','Texture','Framebuffer','Renderbuffer','Program','VertexArray']){
        const make='create'+type,dispose='delete'+type
        const open=proto[make],close=proto[dispose],handles=new WeakSet()
        counters[type]=0
        proto[make]=function(...args) {
          const item=open.apply(this,args)
          if(item){handles.add(item);counters[type]++}
          return item
        }
        proto[dispose]=function(item) {
          if(handles.delete(item))counters[type]--
          return close.call(this,item)
        }
      }
      document.addEventListener('webglcontextlost',()=>{window.lostGL=true},true)
    })
    await page.goto(base+'#/shaoxing/show?paused=1&year=2026')
    await page.waitForSelector('.tour-player')
    await page.waitForSelector('.tour-loading',{state:'hidden'})
    const cd=await page.context().newCDPSession(page)
    async function frame(time,name) {
      const slider=page.locator('.scrub input')
      await slider.fill(String(time))
      await slider.blur()
      await page.waitForTimeout(170)
      await page.waitForFunction(name=>{
        const c=document.querySelector('.tour-curtain')
        return document.querySelector('.chapter-title')?.innerText.includes(name)&&
          !document.querySelector('.tour-loading')&&c&&c.width<=300&&!c.getAnimations().length
      },name)
      await page.waitForTimeout(240)
    }
    for(let i=1;i<=5;i++) {
      // 用同一进度反复切换，跨越行车、书屋、桥上、船下和全市。读数均在回图后采样。
      for(const [t,n] of [[34,'行车'],[88,'三味书屋'],[102,'八字桥'],[124,'石梁'],[130,'水乡文脉'],[2,'市域航拍']])
        await frame(t,n)
      await cd.send('HeapProfiler.collectGarbage')
      const memory=await cd.send('Runtime.getHeapUsage')
      const counters=await page.evaluate(()=>({
        ...window.glCounters,lost:!!window.lostGL,
        canvases:document.querySelectorAll('.tour-world canvas').length,
        stages:document.querySelectorAll('.tour-world').length
      }))
      const mb=value=>Math.round(value/1048576*10)/10
      const sample={cycle:i,...counters,heapMiB:mb(memory.usedSize),backingMiB:mb(memory.backingStorageSize)}
      report.samples.push(sample);console.log(JSON.stringify(sample))
      assert.equal(counters.lost,false)
      assert.equal(counters.canvases,2)
      assert.equal(counters.stages,1)
    }
    const stable=report.samples.slice(1)
    for(const name of ['Buffer','Texture','Framebuffer','Renderbuffer','Program','VertexArray']) {
      const counts=stable.map(row=>row[name])
      assert.ok(Math.max(...counts)-Math.min(...counts)<=2,name+' 对象持续增长 '+counts)
    }
    assert.deepEqual(report.errors,[])
    report.passed=true
  }finally{await browser.close()}
}

run().catch(error=>{console.error(error);report.errors.push(error.stack);process.exitCode=1}).finally(()=>{
  fs.writeFileSync(path.join(directory,'report.json'),JSON.stringify(report,null,2))
})
