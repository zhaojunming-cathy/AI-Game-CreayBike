// Black-box test of the shipping UI. No query flags, state injection,
// test hooks or time acceleration. Keep all output under the ignored work tree.
import {firefox,webkit} from 'playwright'
import {pathToFileURL} from 'node:url'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {launch,prep} from './browser.mjs'

const dir=process.env.TRACE_DIR||'work/tour/acceptance'
const url=process.env.SITE||pathToFileURL(resolve('deliverables/Cloudbreak.html')).href
const settings=process.argv.slice(2)
await mkdir(dir,{recursive:true})

for(const name of settings.length?settings:['chrome']){
  const browser=name==='chrome'?await launch():await ({webkit,firefox})[name].launch({headless:true})
  const tag=name+(url.startsWith('file:')?'-offline':'-web')
  const report={name,version:browser.version(),offline:url.startsWith('file:'),requests:[],checks:[]}
  const verify=(state,title)=>{
    assert.ok(state,title)
    report.checks.push(title)
    console.log(tag,title)
  }
  try {
    const w=Number(process.env.WIDTH)||1280,h=Number(process.env.HEIGHT)||800
    const p=await prep(browser,w,h)
    p.setDefaultTimeout(35000)
    report.errors=p.errors
    const screenshot=label=>p.screenshot({path:dir+'/'+tag+'-'+label+'.jpg',quality:94})
    const click=selector=>p.locator(selector).click()
    const board=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('cloudbreak.tour.v1')))
    const waitMode=mode=>p.waitForSelector(`body[data-screen="${mode}"]`,{timeout:160000})
    if(report.offline)await p.context().setOffline(true)
    p.on('request',req=>{if(/^https?:/.test(req.url()))report.requests.push(req.url())})
    const before=performance.now()
    await p.goto(url,{waitUntil:'domcontentloaded'})
    await p.waitForSelector('#go')
    report.loadMs=Math.round(performance.now()-before)
    verify(!await p.evaluate(()=>!!window.ridge),'public entry')
    verify(await p.locator('#startName').innerText()==='初见云海','first ride selected')
    await screenshot('home')
    await click('#campNav [data-do=garage]')
    await click('[data-do=frame-enduro]')
    await click('button[data-part=tires][data-index="2"]')
    await click('[data-do=garage-appearance]')
    await click('[data-do=paint-1]')
    await click('[data-do=fitted]')
    const saved=await board()
    verify(saved.bike==='enduro'&&saved.setups.enduro.tires===2&&saved.setups.enduro.paint===1,'bike saved')
    await click('#campNav [data-do=career]')
    await p.keyboard.press('KeyW')
    verify(await p.isVisible('#hub'),'menu blocks riding keys')
    await click('[data-do=slot-1]')
    verify(await p.isVisible('[data-do=recommended]')&&!await p.isVisible('[data-do=ride]'),'locked heat')
    await click('[data-do=recommended]')
    await click('.race-card [data-do=garage]')
    await click('[data-do=frame-trail]')
    await click('[data-do=fitted]')
    verify(await p.isVisible('.race-card [data-do=ride]'),'back to selected heat')
    await p.evaluate(()=>{
      const times=[],lows=[]
      let last
      function measure(now) {
        const mode=document.body.dataset.screen
        if(mode==='finish')return
        if(mode==='ride'){
          if(last){
            times.push(now-last)
            if(now-last>60)lows.push([Math.round(now-last),document.getElementById('meters').textContent])
          }
          last=now
        }else last=null
        requestAnimationFrame(measure)
      }
      requestAnimationFrame(measure)
      window.ridingFrames=()=>{
        const ordered=times.slice(2).sort((a,b)=>a-b)
        const q=t=>Math.round(ordered[Math.floor(ordered.length*t)]*10)/10
        return {frames:ordered.length,median:q(.5),p95:q(.95),p99:q(.99),fps:Math.round(ordered.length*10000/ordered.reduce((a,b)=>a+b,0))/10,lows:lows.slice(0,20)}
      }
    })
    await click('.race-card [data-do=ride]')
    await waitMode('ride')
    const start=performance.now()
    verify(await p.isVisible('#gridStart')&&await p.locator('#raceDots i').count()===8,'eight riders on the starting grid')
    await screenshot('start')
    await p.keyboard.press('p')
    await waitMode('paused')
    const count=await p.locator('#gridStart b').textContent()
    await p.waitForTimeout(900)
    verify(count===await p.locator('#gridStart b').textContent()&&parseInt(await p.textContent('#meters'))===0,'countdown pauses at the line')
    await click('#continue')
    await p.keyboard.down('w')
    await p.waitForSelector('#gridStart[data-step="0"]')
    verify(await p.locator('#gridStart b').textContent()==='出发','countdown resumes')
    await p.waitForFunction(()=>parseInt(document.querySelector('#meters').innerText)>20)
    await p.keyboard.press('p')
    await waitMode('paused')
    const value=await p.locator('#timer').textContent()
    await p.keyboard.up('w')
    await p.waitForTimeout(180)
    verify(value===await p.locator('#timer').textContent(),'pause freezes race')
    await click('#continue')
    await p.keyboard.down('w')
    await p.waitForFunction(()=>parseInt(document.querySelector('#meters').innerText)>=102&&document.querySelector('#sprint.available'))
    await p.keyboard.press('b')
    await p.waitForSelector('#sprint.running',{timeout:3000})
    verify((await p.locator('#sprintText').innerText()).includes('s'),'keyboard sprint starts from the public entry')
    await screenshot('burst')
    await p.waitForFunction(()=>document.querySelector('#clockPenalty').textContent.includes('罚时'))
    await screenshot('penalty')
    await waitMode('finish')
    await p.keyboard.up('w')
    report.wallSeconds=+(0.001*(performance.now()-start)).toFixed(2)
    report.performance=await p.evaluate(()=>window.ridingFrames())
    report.result=await p.locator('#finishPanel').innerText()
    console.log(tag,report.wallSeconds,report.performance)
    await screenshot('result')
    verify(await p.locator('#classRows li').count()===8&&report.result.includes('均速')&&report.result.includes('极速'),'standings and speed summary')
    const first=await board()
    verify(first.league.earned>0,'race rewards credited')
    verify(first.stars['career-windward-0']>=1&&first.stats.rides===1,'first star')
    verify(first.boards['career-windward-0.clear.standard'][0].splits.length===2,'split record')
    await click('#watch')
    await click('#playReplay')
    await click('#highlight')
    await click('#rateReplay')
    await click('#cameraReplay')
    await p.locator('#scrub').focus()
    await p.keyboard.press('ArrowRight')
    await screenshot('replay')
    await click('#exitReplay')
    assert.deepEqual(await board(),first)
    verify(await p.isVisible('#finishPanel'),'replay leaves scores unchanged')
    await click('#practice')
    await waitMode('ride')
    verify((await p.locator('#rideName').textContent()).includes('练习'),'practice')
    await click('#pause')
    await click('#home')
    await waitMode('ready')
    await p.reload()
    await p.waitForSelector('#go')
    verify(await p.locator('#startName').innerText()==='穿过潮门','resume after reload')
    await p.keyboard.press('Enter')
    await waitMode('ride')
    verify((await p.locator('#checked').innerText()).endsWith('/ 4'),'second heat')
    await p.keyboard.press('Escape')
    await click('#home')
    await click('#campNav [data-do=profile]')
    verify(await p.locator('#ranking li').count()===1,'one ranking row')
    assert.deepEqual(await board(),first)
    const selection=new URL(url)
    selection.searchParams.set('trail','mirage')
    selection.searchParams.set('mode','style')
    await p.goto(selection.href,{waitUntil:'domcontentloaded'})
    await p.waitForSelector('#hub [data-do="ride"]')
    verify(await p.isVisible('[data-do="style"][aria-pressed="true"]')&&await p.isVisible('[data-do="route-10"][aria-pressed="true"]'),'field guide opens a selected freestyle course')
    await click('#leaveHub')
    await waitMode('ready')
    assert.deepEqual(await board(),first)
    verify(await p.locator('#startName').innerText()==='穿过潮门','direct selection preserves career')
    verify(!report.offline||!report.requests.length,'no unexpected network requests')
    verify(!p.errors.length,'no browser errors')
    report.passed=true
  }catch(error){
    report.error=error.message
    process.exitCode=1
    console.error(tag,error.message)
  }finally{
    await writeFile(dir+'/'+tag+'.json',JSON.stringify(report,null,2)+'\n')
    await browser.close()
  }
}
