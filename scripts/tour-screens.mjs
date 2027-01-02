// Inspect actual responsive layouts, including scrollable menus on compact
// landscape devices. Save evidence outside the project distribution.
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {launch,prep} from './browser.mjs'

const out=process.env.TRACE_DIR||'work/tour/screens'
await mkdir(out,{recursive:true})
const site=new URL(process.env.SITE||'http://127.0.0.1:4174/')
site.search='?qa&tour&manual&q=high'
const sizes=process.argv.slice(2)
if(!sizes.length)sizes.push('320x568','390x844','432x936','568x320','640x360','684x456','760x362','844x390','820x1180','1024x768','1280x720','1440x900','1920x1080')
const b=await launch()
const report={version:b.version(),screens:0,images:0,sizes:[],failures:[],errors:[]}
const overlapPairs=[
  ['#go','#campNav'],['#go','#actions'],['#course','#actions'],['#velocity','#actions'],['#velocity','#course'],
  ['#checked','#timer'],['#timer','#meters'],['#rideContext','#stick'],['#rideContext','.buttons'],
  ['#instruction','.buttons'],['#instruction','#stick'],['#instruction','#course'],
  ['#paceNote','#instruction'],['#stick','.buttons'],['#course','#rideContext'],
  ['#velocity','#racePlace'],['#racePlace','#course'],['#racePlace','#actions'],
  ['#sprint','#power'],['#power','#stick'],['#power','.buttons'],['#power','#ribbon'],
  ['#sprint','[data-action=brake]'],['#sprint','[data-action=trick]'],['#sprint','[data-action=pedal]'],
  ['#raceNow','#campNav'],['#raceNow','#go'],['#raceCoins','#course'],
  ['.garage-tabs','.garage-tools'],['.garage-tabs','.gear-list'],['.gear-list','[data-do=fitted]'],
  ['.replay-header','.replay-bar'],['#watch','#toStart'],['#restart','#advance'],
  ['[data-action=pump]','[data-action=jump]'],['[data-action=brake]','[data-action=pedal]']
]
async function inspect(size){
  const [w,h]=size.split('x').map(Number)
  const touch=w<1000 || h<480
  const p=await prep(b,w,h,{hasTouch:touch,isMobile:touch})
  p.setDefaultTimeout(18000)
  const screens=[]
  const click=selector=>p.locator(selector).click()
  const button=name=>click('[data-do="'+name+'"]:visible')
  const hub=name=>click('#hubNav [data-do="'+name+'"]')
  const inspectScreen=async(label,required=[],draw=true)=>{
    await p.evaluate(async()=>{
      await document.fonts.ready
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
    })
    const issues=await p.evaluate(({required,pairs})=>{
      const problems=[]
      const box=selector=>{
        const e=document.querySelector(selector)
        if(!e || !e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))return
        const bounds=e.getBoundingClientRect()
        if(bounds.width>1 && bounds.height>1)return bounds
      }
      if(document.documentElement.scrollWidth>innerWidth+2)problems.push('document width')
      for(const s of required) {
        const rect=box(s)
        if(!rect)problems.push('missing '+s)
        else if(rect.left< -2 || rect.top< -2 || rect.right>innerWidth+2 || rect.bottom>innerHeight+2)problems.push('outside '+s)
      }
      for(const [a,b] of pairs) {
        const r=box(a),s=box(b)
        if(!r||!s)continue
        const dx=Math.min(r.right,s.right)-Math.max(r.left,s.left)
        const dy=Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top)
        if(dx>3&&dy>3)problems.push('overlap '+a+' '+b+' '+Math.round(dx)+'x'+Math.round(dy))
      }
      const sprint=box('#sprint'),brake=box('[data-action=brake]'),trick=box('[data-action=trick]')
      if(sprint&&brake&&trick){
        const icon=box('#sprint svg'),label=box('#sprintText')
        const x=sprint.left+sprint.width/2,y=sprint.top+sprint.height/2
        if(Math.abs(x-brake.left-brake.width/2)>1||Math.abs(y-trick.top-trick.height/2)>1)
          problems.push('sprint misaligned with brake column or trick row')
        if(!icon||!label||label.top-icon.bottom>2||icon.top-sprint.top<7||sprint.bottom-label.bottom<7)
          problems.push('sprint icon or label too close to ring')
        if(!document.elementFromPoint(x,y)?.closest('#sprint'))problems.push('sprint touch target blocked')
      }
      for(const e of document.querySelectorAll('#hubContent,.race-card,.event-list,.mission,.segmented,.panel,.replay-bar,.gear-list,.outfits,.part,#rideGoal,#rideSecondary,#campNav,#hubNav,button')){
        if(e.clientWidth>0&&e.scrollWidth>e.clientWidth+3 && e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))
          problems.push('wide '+(e.id||e.dataset.do||e.className)+' by '+(e.scrollWidth-e.clientWidth))
      }
      return problems
    },{required,pairs:overlapPairs})
    if(issues.length)report.failures.push({size,label,issues})
    if(draw||issues.length){
      await p.screenshot({path:out+'/'+size+'-'+label+'.jpg',quality:88,scale:'css',animations:'disabled'})
      report.images++
    }
    screens.push(label)
    report.screens++
  }
  const advance=seconds=>p.evaluate(seconds=>{
    if(ridge.actions.screen()!=='ride')throw Error('Ride has not started')
    const n=Math.round(seconds*30)
    for(let i=0;i<n&&ridge.race.active;i++)ridge.step(1/30,{pedal:1},i===n-1)
    ridge.redraw()
  },seconds)
  try{
    await p.goto(site.href)
    await p.waitForSelector('#go')
    await click('#sound')
    await inspectScreen('camp',['#go','#actions','#campNav','#raceNow'])
    await click('#raceNow')
    await inspectScreen('arena',['[data-do=series-knockout]','[data-do=series-cup]'])
    await button('series-cup')
    await inspectScreen('cup',['[data-do=series-cup]'])
    await click('#leaveHub')
    await button('career')
    const menu=['#hubNav','#leaveHub']
    const launch=[...menu,'.race-foot .primary','.camera-choice']
    const garage=[...menu,'.garage-tabs','.bike-show .model-zone','.gear-list','[data-do=fitted]']
    await inspectScreen('career',launch)
    await hub('garage')
    await inspectScreen('garage',garage)
    await button('garage-appearance')
    await click('[data-part=decal][data-index="2"]')
    await inspectScreen('livery',garage)
    await button('garage-rider')
    await button('kit-1')
    await inspectScreen('outfit',garage)
    await hub('challenge')
    await button('world-3')
    await button('route-14')
    await button('slot-0')
    await inspectScreen('night',menu)
    await hub('trial')
    await button('style')
    await inspectScreen('freestyle',launch)
    await button('free')
    await inspectScreen('weather',launch)
    await hub('expedition')
    await inspectScreen('expedition',menu)
    await hub('profile')
    await inspectScreen('profile',menu)
    await click('#leaveHub')
    await click('#settings')
    await inspectScreen('settings')
    await p.keyboard.press('Escape')
    await click('#go')
    await p.waitForSelector('body[data-screen="ride"]')
    const ride=['#course','#velocity','#pause','#switchView']
    if(touch)ride.push('#stick','[data-action="jump"]','[data-action="pedal"]')
    await advance(2)
    await inspectScreen('ride',[...ride,'#racePlace','#power','#sprint'])
    await click('#pause')
    await inspectScreen('pause')
    await click('#continue')
    await advance(7)
    await inspectScreen('jump',ride)
    await advance(60)
    await p.waitForSelector('#advance')
    await inspectScreen('result',['#placement','#restart','#advance'])
    await click('#openSplits')
    await inspectScreen('splits')
    await click('#closeSplits')
    await click('#watch')
    await p.evaluate(()=>ridge.replay.draw(6))
    await inspectScreen('replay',['#exitReplay','#scrub','#playReplay','#highlight'])
    await click('#exitReplay')
    await click('#advance')
    await p.waitForSelector('body[data-screen="ride"]')
    await advance(1)
    await inspectScreen('second',ride)
    await click('#pause')
    await click('#home')
    await p.waitForSelector('body[data-screen="ready"]')
    await button('trial')
    await button('world-2')
    await button('route-10')
    await button('style')
    await button('ride')
    await p.waitForSelector('body[data-screen="ride"]')
    await advance(2.8)
    assert.ok(await p.evaluate(()=>ridge.race.elapsed>2&&ridge.event.mode==='style'))
    assert.ok(await p.locator('#sprint').isHidden(),'solo rides do not have a sprint control')
    await inspectScreen('trick',ride)
    report.sizes.push({w,h,touch,checks:screens.length})
    console.log(size,screens.length,'screens',JSON.stringify(report.failures.filter(f=>f.size===size)))
  }finally{
    report.errors.push(...p.errors)
    await p.context().close()
  }
}
try{
  for(const size of sizes)await inspect(size)
  assert.deepEqual(report.errors,[])
  assert.deepEqual(report.failures,[])
  report.passed=true
}finally{
  await b.close()
  await writeFile(out+'/screens.json',JSON.stringify(report,null,2)+'\n')
}
