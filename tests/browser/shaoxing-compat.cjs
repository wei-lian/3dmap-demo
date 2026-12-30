// 从展厅进入原有游览和校园地图，复核跨路由导航与已有操作。
const {chromium}=require('playwright')
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require('node:path')
const folder=process.env.TOUR_REPORT||'artifacts/shaoxing/compat-test'
fs.mkdirSync(folder,{recursive:true})
const steps=[],errors=[],warnings=[]
const base=process.env.TOUR_BASE||'http://127.0.0.1:5173/'

async function run(){
  const b=await chromium.launch({headless:true,executablePath:process.env.TOUR_CHROME,
    args:['--mute-audio','--enable-gpu',...(process.platform==='win32'?['--use-angle=d3d11']:[])]})
  const p=await b.newPage({viewport:{width:1440,height:900}})
  p.setDefaultTimeout(55000)
  p.on('pageerror',e=>errors.push(String(e.message).slice(0,140)))
  p.on('console',c=>{if(c.type()==='error'&&c.location()?.url?.startsWith(base))errors.push(c.text().slice(0,250))})
  const check=async(label,filename)=>{
    await p.waitForTimeout(880)
    const title=await p.title()
    const canvases=await p.locator('canvas:visible').count()
    const summary={label,title,canvases,filename,route:p.url().split('#')[1]}
    console.log(summary)
    await p.screenshot({path:path.join(folder,filename+'.jpg'),type:'jpeg',quality:90})
    steps.push(summary)
    assert.ok(canvases>0)
    assert.equal(await p.locator('.tour-loading.failed, vite-error-overlay').count(),0)
  }
  const click=async name=>p.getByRole('button',{name,exact:true}).first().click()
  try{
    await p.goto(base+'#/shaoxing/show?year=2026&scene=hometown&paused=1')
    await p.waitForSelector('.tour-landmark')
    await p.waitForSelector('.tour-loading',{state:'hidden'})
    await p.locator('.stop-switch button').nth(1).click()
    await p.locator('.enter-map').first().click()
    await p.waitForSelector('.walk-place')
    await p.waitForSelector('.sx-status',{state:'hidden'})
    await check('景点介绍进入鲁迅故里自由漫游','01-free-walk')
    await click('第三人称')
    await p.waitForSelector('.walk-switch [aria-label="打招呼"]')
    await check('原图第三人称操作','02-person')
    await click('第一人称')
    await click('全市地图')
    await p.waitForSelector('.sx-show')
    await p.waitForSelector('.sx-status',{state:'hidden'})
    await check('返回旧图','03-atlas')
    await p.locator('.sx-show').click()
    await p.waitForSelector('.tour-player')
    await p.waitForSelector('.tour-loading',{state:'hidden'})
    await click('教育资源')
    await p.waitForTimeout(900)
    const campus=p.locator('.tour-label.schools:visible').filter({hasText:'南山'}).first()
    await campus.click()
    await p.getByRole('link',{name:/进入绍兴大学南山校区/}).click()
    await p.waitForSelector('.park-world.nanshan-world canvas')
    await p.waitForSelector('.walk-launch')
    await check('教育图层直达南山校区','04-campus')
    await p.goto(base+'#/nanchang?year=2026')
    await p.waitForSelector('.nanchang-map canvas')
    await check('南昌地图入口','05-nanchang')
    assert.equal(steps.length,5)
  }catch(e){
    errors.push(e.stack)
    await p.screenshot({path:path.join(folder,'failure.jpg'),type:'jpeg',quality:90}).catch(()=>{})
    throw e
  }finally{
    await b.close()
    fs.writeFileSync(path.join(folder,'report.json'),JSON.stringify({base,steps,errors,warnings},null,2))
  }
  assert.deepEqual(errors,[])
}
run().catch(e=>{console.error(e);process.exitCode=1})
