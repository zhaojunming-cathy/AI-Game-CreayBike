// Integration checks for the real bindings, gamepad polling and pointer
// capture handlers. A virtual pad and multi-touch events do not replace
// validation on physical phones or physical console controllers.
import {launch,prep} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir=process.env.TRACE_DIR||'work/tour/controls'
const site=new URL(process.env.SITE||'http://127.0.0.1:4174/')
site.search='?qa&tour&manual&q=medium'
await mkdir(dir,{recursive:true})
const b=await launch()
const p=await prep(b,844,390,{isMobile:true,hasTouch:true})
const report={browser:b.version(),checks:[],errors:p.errors}
p.on('console',m=>{if(m.type()==='warning'&&m.text().includes('INVALID_OPERATION'))p.errors.push(m.text())})
const check=(v,title)=>{
  assert.ok(v,title)
  report.checks.push(title)
  console.log('PASS',title)
}
const wait=mode=>p.waitForFunction(mode=>window.ridge?.actions.screen()===mode,mode,{timeout:10000})
const read=()=>p.evaluate(()=>ridge.keys.read())
const snapshot=name=>p.screenshot({path:dir+'/'+name+'.jpg',quality:92})
const click=selector=>p.locator(selector).click()
const step=frames=>p.evaluate(count=>{
  for(let i=0;i<count;i++)ridge.step(1/60,ridge.keys.read(),i===count-1)
  return ridge.read()
},frames)
const button=name=>p.locator('[data-do="'+name+'"]:visible')
async function center(selector,id){
  const r=await p.locator(selector).boundingBox()
  return {x:r.x+r.width/2,y:r.y+r.height/2,id}
}
const session=await p.context().newCDPSession(p)
async function touch(type,...touchPoints) {
  await session.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints})
  // Chrome coalesces pointermoves; allow a presentation tick before
  // advancing the manual clock and consuming the one-shot jump edge.
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
}
async function pad(update={}){
  await p.evaluate(async update=>{
    const input=window.pad
    input.axes=[update.x||0,0,0,update.y||0]
    for(const [index,button] of input.buttons.entries()){
      button.value=update[index]||0
      button.pressed=button.value>.5
    }
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
  },update)
}
async function press(index){
  await pad({[index]:1})
  await pad()
}
try {
  p.setDefaultTimeout(10000)
  await p.goto(site.href)
  await wait('ready')
  await p.tap('#go')
  const stick=await center('#stick',1)
  const [pump,jump,brake,pedal]=await Promise.all(['pump','jump','brake','pedal'].map(n=>center('[data-action="'+n+'"]',2)))
  await touch('Start',stick)
  const right={...stick,x:stick.x+45}
  await touch('Move',right)
  await touch('Start',right,pump)
  let input=await read()
  check(input.steer>.82&&input.pump,'steering with one finger while compressing with another')
  await step(24)
  check(await p.evaluate(()=>ridge.race.charge>.83),'pump actually supplies preload')
  await touch('Move',right,jump)
  await step(3)
  check(await p.evaluate(()=>ridge.race.launches===1&&!ridge.race.grounded&&!ridge.keys.read().jump),'slide-to-jump fires once with a charged takeoff')
  await touch('Move',right,{...jump,y:jump.y-55})
  input=await read()
  check(input.trim<-.95&&input.steer>.82&&!input.pump,'pitch and steering remain independent after jumping')
  await touch('Move',right,{...jump,x:jump.x-40,y:jump.y-4})
  await step(1)
  check(await p.evaluate(()=>Math.abs(ridge.race.stunt)===1&&ridge.keys.read().trick===0),'horizontal jump-pad flick initiates one whip')
  await step(13)
  await snapshot('multi-touch')
  await touch('End')
  check(!await p.locator('#mobileControls .down').count()&&(await read()).steer===0,'release clears all contact buttons')
  await touch('Start',pedal)
  check((await read()).pedal===1,'touch pedal')
  await touch('Move',brake)
  input=await read()
  check(input.brake===1&&!input.pedal,'touch braking without lifting the throttle finger')
  await touch('Move',{...brake,y:brake.y-52})
  input=await read()
  check(input.rear===1&&!input.brake,'slide brake to rear brake')
  await touch('Cancel')
  check(!(await read()).rear&&!await p.locator('#mobileControls .down').count(),'interrupted touch clears rear brake')
  const trickPad=await center('[data-action=trick]',3)
  for(const [dx,dy,expected] of [[-25,0,1],[25,0,2],[0,-25,3],[0,25,4],[0,0,1]]){
    await touch('Start',trickPad)
    // The game consumes one-shot requests every frame, including the one
    // between contact and the first pointermove.
    assert.equal((await read()).trick,0)
    if(dx||dy)await touch('Move',{...trickPad,x:trickPad.x+dx,y:trickPad.y+dy})
    await touch('End')
    check((await read()).trick===expected&&!(await read()).trick,'trick pad '+dx+','+dy+' selects only move '+expected)
  }
  await touch('Start',trickPad)
  await touch('Cancel')
  check(!(await read()).trick,'interrupted trick is not a tap')
  const first=await p.evaluate(()=>ridge.read())
  await p.tap('#switchView')
  check(await p.evaluate(prev=>ridge.frame.external && ridge.race.s===prev.s &&
    ridge.race.elapsed===prev.elapsed && document.querySelector('#viewMode').value==='chase',first),
    'camera tap switches to chase without consuming time or moving the bike')
  await snapshot('chase')
  await p.tap('#pause')
  const paused=await step(1)
  await p.setViewportSize({width:390,height:844})
  await wait('paused')
  check((await step(10)).elapsed===paused.elapsed,'rotation and pause freeze the official clock')
  await p.tap('#home')
  await wait('ready')
  await p.setViewportSize({width:320,height:568})
  await p.tap('#campNav [data-do=garage]')
  const model=await center('.model-zone',1)
  const leftGrip={...model,x:model.x-30},rightGrip={...model,x:model.x+30,id:2}
  await touch('Start',leftGrip)
  await touch('Start',leftGrip,rightGrip)
  await touch('Move',{...leftGrip,x:model.x-60},{...rightGrip,x:model.x+60})
  await touch('End')
  check(await p.getAttribute('.inspect-bike','aria-label')==='查看全车','two-finger pinch magnifies the 3D preview')
  await p.tap('.inspect-bike')
  check(await p.getAttribute('.inspect-bike','aria-label')==='放大细节','lens control fits the complete bike after pinching')
  await p.tap('[data-do=garage-rider]')
  // The first two kits fit on screen. Scroll down from the second row
  // first, then choose the partially advanced row with a fresh contact.
  const gear=await center('[data-do=kit-1]',1)
  await touch('Start',gear)
  for(let offset=8;offset<=56;offset+=8)await touch('Move',{...gear,y:gear.y-offset})
  await p.waitForTimeout(170)
  await touch('End')
  const scroll=await p.locator('.gear-list').evaluate(e=>e.scrollTop)
  await p.tap('[data-do=kit-1]')
  check(scroll>0 && await p.locator('.gear-list').evaluate((e,v)=>Math.abs(e.scrollTop-v)<3,scroll),'changing kit retains garage scroll on a portrait phone')
  check(await p.evaluate(()=>document.querySelector('#hubContent').scrollTop===0 &&
    document.querySelector('.model-zone').getBoundingClientRect().height>100 &&
    document.querySelector('[data-do=fitted]').getBoundingClientRect().bottom<=innerHeight),'model and return action stay visible while changing kit')
  await p.tap('[data-do=garage-appearance]')
  await p.tap('[data-do=paint-1]')
  await p.tap('[data-part=decal][data-index="3"]')
  await p.tap('[data-part=grips][data-index="2"]')
  await p.tap('[data-do=garage-performance]')
  await p.tap('[data-part=tires][data-index="2"]')
  const fitted=()=>p.evaluate(()=>{
    const data=ridge.profile.data
    const {tires,decal,grips,paint,kit}=data.setups[data.bike]
    return [tires,decal,grips,paint,kit].join()
  })
  check(await fitted()==='2,3,2,1,1','performance, paint, decals, grips and rider apply to the same bike')
  await p.tap('[data-do=stock]')
  check(await fitted()==='0,3,2,1,1','resetting performance keeps paint, decals, grips and rider')
  await p.tap('[data-do=garage-appearance]')
  await p.tap('[data-do=stock]')
  check(await fitted()==='0,0,0,0,1','resetting livery keeps the rider kit')
  await p.tap('[data-do=fitted]')
  await wait('ready')
  await p.setViewportSize({width:1280,height:800})
  await click('#settings')
  await click('#controlsHelp summary')
  await click('[data-key=left]')
  await p.keyboard.press('d')
  const controls=await p.evaluate(()=>ridge.options.bindings)
  check(controls.left==='KeyD'&&controls.right==='KeyA','duplicate keyboard assignment swaps keys')
  await click('[data-key=jump]')
  await p.keyboard.press('p')
  check((await p.locator('#controlsHelp small').innerText()).includes('固定快捷键'),'reserved keys rejected')
  await p.keyboard.press('j')
  await click('#assistLabel button[value=pro]')
  await p.keyboard.press('Escape')
  await p.reload()
  await wait('ready')
  await p.keyboard.down('d')
  await wait('ride')
  check((await read()).steer===-1&&await p.evaluate(()=>ridge.race.assist==='pro'),'remapped controls and pro assistance survive reload')
  await p.keyboard.up('d')
  check(await p.evaluate(()=>ridge.frame.external && ridge.options.chase),'follow camera selection restored on reload')
  await p.keyboard.press('v')
  check(await p.evaluate(()=>!ridge.frame.external && !ridge.options.chase &&
     document.querySelector('#switchView').getAttribute('aria-pressed')==='false'),'V returns to first person')
  await p.keyboard.press('j')
  await step(1)
  check(await p.evaluate(()=>ridge.race.launches===1),'remapped action changes physics')
  await p.keyboard.down('Shift')
  await p.keyboard.press('z')
  await p.keyboard.up('Shift')
  await step(5)
  check(await p.evaluate(()=>Math.abs(ridge.race.stunt)===2&&ridge.frame.spin>0),'keyboard pump and trick start a spin')
  await p.keyboard.down('w')
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await wait('paused')
  await p.keyboard.up('w')
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
  check(!(await read()).pedal,'focus loss pauses play and clears held controls')
  await click('#home')
  await wait('ready')
  await click('#settings')
  await click('#controlsHelp summary')
  await click('[data-key=factory]')
  await click('#assistLabel button[value=standard]')
  await click('#ok')
  await p.evaluate(()=>{
    window.pad={mapping:'standard',connected:true,index:0,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({value:0,pressed:false})),
      vibrationActuator:{playEffect(type,opts){window.rumble=[type,opts]}}}
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]})
    window.dispatchEvent(new Event('gamepadconnected'))
  })
  await pad()
  await press(13)
  check(await p.evaluate(()=>document.activeElement.id==='go'),'D-pad focuses the main action')
  await press(0)
  await wait('ride')
  await press(2)
  check(await p.evaluate(()=>ridge.frame.external && ridge.options.chase),'gamepad X switches camera')
  await press(2)
  await pad({x:-.8,y:.45,7:.8,6:.25,5:.45,1:1})
  input=await read()
  check(input.steer<-.67&&input.pedal===.8&&input.brake===.25&&input.rear===.45&&input.pump&&input.trim>.3,'standard gamepad analog axes, triggers and pump')
  await step(20)
  await pad()
  await press(0)
  await step(3)
  check(await p.evaluate(()=>ridge.race.launches===1),'A jumps during riding')
  await press(4)
  await step(2)
  check(await p.evaluate(()=>Math.abs(ridge.race.stunt)===1),'gamepad LB initiates a whip')
  await press(9)
  await wait('paused')
  await press(1)
  await wait('ride')
  await press(3)
  check(await p.evaluate(()=>ridge.race.s===0&&ridge.race.elapsed===0),'menu pause, B resume and Y restart')
  await pad({x:1,7:1})
  await step(130)
  await pad()
  check(await p.evaluate(()=>window.rumble?.[0]==='dual-rumble'),'simulated impact requests standard haptic feedback')
  await p.evaluate(()=>{
    pad.connected=false
    window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'),{gamepad:pad}))
  })
  await wait('paused')
  check(!await p.evaluate(()=>ridge.keys.connected),'disconnect pauses immediately')
  await click('#again')
  await wait('ride')
  await step(120)
  const before=await p.evaluate(()=>ridge.read())
  await p.evaluate(()=>{
    window.restore=ridge.stage.renderer.getContext().getExtension('WEBGL_lose_context')
    restore.loseContext()
  })
  await wait('load')
  await p.waitForTimeout(400)
  await p.evaluate(()=>restore.restoreContext())
  await wait('paused')
  await click('#continue')
  await wait('ride')
  const next=await step(3)
  check(next.s>before.s&&Math.abs(next.elapsed-before.elapsed-.05)<.001,'WebGL context restoration preserves progress and resumes on demand')
  await snapshot('gpu-restored')
  await p.keyboard.down('w')
  await step(4200)
  await p.keyboard.up('w')
  await wait('finish')
  await click('#openSplits')
  await wait('splits')
  await p.keyboard.press('Escape')
  await wait('finish')
  await click('#openSplits')
  await click('[data-gate="1"]')
  await wait('ride')
  check(await p.evaluate(()=>ridge.event.mode==='practice'&&ridge.event.title==='第 2 门练习'&&ridge.race.course.GATES.length===1),'individual split training starts at the selected gate')
  await step(1300)
  await wait('finish')
  await click('#advance')
  await wait('ride')
  check(await p.evaluate(()=>ridge.event.order===0&&ridge.race.course.GATES.length===2),'return from practice to the complete heat')
  check(!p.errors.length,'no uncaught exceptions or renderer errors')
} catch(error) {
  await snapshot('error').catch(()=>{})
  throw error
} finally {
  await writeFile(dir+'/controls.json',JSON.stringify(report,null,2)+'\n')
  await b.close()
}
