// Shared capture rig. Use the shipping UI and production race integrator.
// On manual time only the button / stick values and frame interval come
// from this script. No teleports, prefilled results or score overrides.
import {launch,prep} from './browser.mjs'
import {clamp,smooth} from '../src/math.js'
import {rideLine} from './line-check.mjs'
import {syncMixer} from './capture-audio.mjs'
import assert from 'node:assert/strict'

export async function captureRig({width=1920,height=1080,rate=60,frames=0}={}){
  const b=await launch()
  try{
    const page=await prep(b,width,height)
    page.setDefaultTimeout(18000)
    const cdp=await page.context().newCDPSession(page)
    const url=new URL(process.env.SITE||'http://127.0.0.1:4174/')
    url.search='?qa&tour&manual&q=high'
    if(frames)await page.addInitScript(syncMixer,{frames,rate})
    await page.addInitScript({content:`{
      const clamp=${clamp},smooth=${smooth}
      const drive=${rideLine}
      window.playStep=(policy,draw=true,dt=1/${rate})=>{
        const r=ridge.race
        const rule=policy==='mix'?'style':policy||ridge.event.rule
        const input=drive(r,rule!=='outer',rule)
        if(input.trick&&policy==='mix'&&r.trickLip%2)input.trick=1
        if(policy==='race'&&r.pack&&r.s>=86&&r.grounded&&r.pack.energy>=50&&r.pack.stamina>30&&!r.pack.sprint)input.sprint=true
        ridge.step(dt,input,draw)
      }
    }`})
    await page.goto(url.href,{waitUntil:'domcontentloaded'})
    await page.waitForSelector('#go')
    if(!frames)await page.click('#sound')
    const click=selector=>page.locator(selector).click()
    const button=name=>click('[data-do="'+name+'"]:visible')
    const key=k=>page.keyboard.press(k)
    const wait=mode=>page.waitForFunction(mode=>ridge.actions.screen()===mode,mode)
    const screen=()=>page.evaluate(()=>ridge.actions.screen())
    const jpeg=async(quality=96)=>Buffer.from((await cdp.send('Page.captureScreenshot',{
      fromSurface:true,format:'jpeg',quality,captureBeyondViewport:false,optimizeForSpeed:false})).data,'base64')
    async function home(){
      const mode=await screen()
      if(mode==='replay'){await click('#exitReplay');await wait('finish')}
      if(await screen()==='finish')await click('#toStart')
      else if(mode==='ride'||mode==='fall'||mode==='paused'){
        if(mode!=='paused')await key('p')
        await click('#home')
      }else if(mode==='menu'){
        if(await page.evaluate(()=>ridge.hub.page==='garage'))await click('#leaveHub')
        if(await screen()==='menu')await click('#leaveHub')
      }
      await wait('ready')
    }
    async function select(index,mode='time'){
      if(await screen()!=='menu')await button('trial')
      await button('world-'+Math.floor(index/4))
      await button('route-'+index)
      await button(mode)
    }
    async function launchRide(index,mode='time'){
      await select(index,mode)
      await button('ride')
      await wait('ride')
    }
    async function camera(chase,clean){
      await wait('ride')
      const actual=await page.evaluate(()=>[ridge.options.chase,document.body.classList.contains('clean')])
      if(chase!=null&&actual[0]!==chase)await key('v')
      if(clean!=null&&actual[1]!==clean)await key('h')
    }
    function rideTo(position,policy='',render=true){
      return page.evaluate(({position,policy,render})=>{
        const r=ridge.race,muted=ridge.options.mute
        if(!muted)ridge.actions.mute()
        let count=0
        while(r.active&&r.s<position&&count++<22000){
          const near=render&&r.s>position-7
          playStep(policy,near,1/60)
        }
        if(!muted)ridge.actions.mute()
        if(render)ridge.redraw()
        return {at:+r.s.toFixed(2),time:+r.elapsed.toFixed(3),mode:r.mode,crashes:r.crashes,
          hits:r.hits,points:r.points,air:+r.air.toFixed(2),stunt:r.stunt,spin:+r.spin.toFixed(2)}
      },{position,policy,render})
    }
    // Enter each stage using the normal result and start controls.
    async function completeUpTo(index,progress){
      if(await screen()==='ready'){await click('#go');await wait('ride')}
      while(true){
        const order=await page.evaluate(()=>ridge.event.order)
        if(order===index)break
        assert.ok(order<index,'career order')
        if(await screen()!=='finish')await rideTo(9999,'',false)
        await wait('finish')
        const stars=await page.locator('#medal .lit').count()
        assert.ok(stars>0,'career '+order+' failed')
        if(progress)await progress(order)
        await click('#advance')
        await wait('ride')
      }
    }
    async function drag(delta,dy=0){
      const r=await page.locator('.model-zone').boundingBox()
      const x=r.x+r.width/2,y=r.y+r.height/2
      await page.mouse.move(x,y)
      await page.mouse.down()
      await page.mouse.move(x+delta,y+dy,{steps:3})
      await page.mouse.up()
    }
    return {page,b,click,button,key,wait,screen,jpeg,home,select,launchRide,camera,rideTo,completeUpTo,drag}
  }catch(error){
    await b.close()
    throw error
  }
}
