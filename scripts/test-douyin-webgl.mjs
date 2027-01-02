// Boot the minigame bundle on a real WebGL 2 canvas. Use the same test
// rider as tour-journey. Only the test build exposes the simulator clock.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
import {launch,prep} from './browser.mjs'
import {rideLine} from './line-check.mjs'
import {clamp,smooth} from '../src/math.js'
import {career,challenges} from '../src/game/events.js'
import {routes} from '../src/world/routes.js'
import {bikes} from '../src/game/garage.js'

const wechat=!!process.env.CHECK_WECHAT
const dir=process.env.TRACE_DIR||'work/douyin-screens'
const quality=process.env.GRADE||'low'
const [width,height]=(process.env.SIZE||'852x393').split('x').map(Number)
await mkdir(dir,{recursive:true})
const browser=await launch()
const p=await prep(browser,width,height,{isMobile:true,hasTouch:true})
const rides=[]
const origin='http://douyin.test/'
const snapshot=async name=>{
  await p.screenshot({path:resolve(dir,name+'.jpg'),quality:93,scale:'css'})
}
const ready=page=>p.waitForFunction(name=>window.frame?.state.page===name,page,{timeout:35000})
const tap=async(selector,page)=>{
  await p.evaluate(selector=>window.touch(selector),selector)
  if(page)await ready(page)
}
const button=(name,page)=>tap('[data-do="'+name+'"]',page)

async function boot(){
  await p.route('**/*',route=>{
    const url=route.request().url()
    if(url===origin)return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;overflow:hidden"><script src="/game.js"></script></body>'})
    const path=url.slice(origin.length)
    if(!url.startsWith(origin)||! /^(game\.js|assets\/[a-z]+\/[a-z-]+\.(png|jpg))$/.test(path))return route.abort()
    return route.fulfill({path:resolve(wechat?'work/wechat-test':'work/douyin-test',path)})
  })
  await p.addInitScript({content:'{const clamp='+clamp+',smooth='+smooth+';window.rideLine='+rideLine+'}'})
  await p.addInitScript(({quality,wechat})=>{
    let main=true
    const handlers={},storage=new Map([['cloudbreak.quality',quality]])
    const tt=window[wechat?'wx':'tt']={
      loadSubpackage({success}){success()},
      manual:true,
      createCanvas(){
        const el=document.createElement('canvas')
        if(main){
          document.body.append(el)
          el.style.cssText='width:100vw;height:100vh'
          main=false
        }
        return el
      },
      createImage:()=>new Image(),
      getSystemInfoSync:()=>({platform:'devtools',windowWidth:innerWidth,windowHeight:innerHeight,pixelRatio:2,
        safeArea:{left:0,right:innerHeight,top:59,bottom:innerWidth-34}}),
      getMenuButtonBoundingClientRect:()=>({left:innerWidth-86,right:innerWidth-8,top:69,bottom:101}),
      getStorageSync:key=>storage.get(key)??'',
      setStorageSync:(key,value)=>storage.set(key,value),
      removeStorageSync:key=>storage.delete(key),
      inspect:f=>{window.frame=f}
    }
    for(const name of ['TouchStart','TouchMove','TouchEnd','TouchCancel','Hide','Show','WindowResize','MemoryWarning']){
      tt['on'+name]=handler=>{
        if(name==='Show'&&!handlers.Show)requestAnimationFrame(()=>handler({}))
        handlers[name]=handler
      }
    }
    window.fireHostEvent=name=>handlers[name]({})
    const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    function finger(name,x,y){
      const k=window.frame.layout.scale
      handlers['Touch'+name]({changedTouches:[{identifier:1,clientX:x*k,clientY:y*k}]})
    }
    window.touch=async selector=>{
      const find=()=>window.frame.areas.find(a=>a.node.matches(selector))
      for(let i=0;i<5&&!find();i++){
        const pane=window.frame.areas.find(a=>a.kind==='scroll'&&a.node.querySelector(selector))
        if(!pane)break
        const x=pane.x+6,y=pane.y+pane.h*.87
        finger('Start',x,y)
        finger('Move',x,pane.y+5)
        finger('End',x,pane.y+5)
        await next()
      }
      const a=find()
      if(!a)throw Error('Cannot tap '+selector+' on '+window.frame.state.page)
      const x=a.x+a.w/2,y=a.y+a.h/2,cap=window.frame.layout.cap
      if(cap&&x>=cap.left&&x<cap.right&&y>=cap.top&&y<cap.bottom)throw Error('Under capsule: '+selector)
      finger('Start',x,y)
      finger('End',x,y)
      await next()
      await next()
    }
  },{quality,wechat})
  await p.goto(origin)
  await ready('ready')
  assert.equal(await p.evaluate(()=>window.frame.state.renderer),'webgl2')
}

// Exercise buffer reallocation and recovery with a real WebGL 2 context.
// Only the frame intervals are synthetic. Use the normal resize listener
// to apply each change while the manual race clock is stopped.
async function graphics(){
  await tap('#go','ride')
  const report=await p.evaluate(()=>{
    const {ridge}=window.frame
    const {stage,actions}=ridge
    const {resolution,present}=actions.platform
    const gl=stage.renderer.getContext()
    function read(){
      present()
      if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('Graphics transition failed')
      const {quality,setting,scale,pixels,shadow,samples}=window.frame.state
      const {x,y,w,h}=window.frame.areas.find(a=>a.node.id==='sprint')
      return {quality,setting,scale,pixels,shadow,samples,button:[x,y,w,h]}
    }
    function feed(fps,seconds){
      for(let i=0;i<fps*seconds;i++){
        if(resolution.sample(1/fps)){
          window.fireHostEvent('WindowResize')
          read()
        }
      }
    }
    const initial=read()
    if(initial.setting==='auto')feed(21,10)
    const loaded=read()
    if(initial.setting==='auto')feed(60,66)
    const restored=read()
    window.fireHostEvent('MemoryWarning')
    return {initial,loaded,restored,warning:read()}
  })
  const {initial,loaded,restored,warning}=report
  assert.equal(initial.setting,quality)
  if(quality==='auto'){
    assert.ok(loaded.pixels<initial.pixels)
    assert.equal(loaded.scale,.62)
    assert.equal(loaded.samples,0)
    assert.equal(loaded.shadow,768)
    assert.deepEqual(loaded.button,initial.button)
    assert.deepEqual(warning,loaded)
  }else{
    assert.equal(initial.quality,quality)
    assert.deepEqual(warning,initial)
  }
  assert.deepEqual(restored,initial)
  assert.deepEqual(p.errors,[])
  console.log('Douyin graphics passed',JSON.stringify(report))
}

async function run(method='line'){
  await ready('ride')
  const row=await p.evaluate(method=>{
    const {ridge,document:tree}=window.frame
    const {race:r,event,step,stage,actions}=ridge
    const gl=stage.renderer.getContext()
    let count=0
    while(r.active&&count<7800){
      const input=method==='idle'?{}:method==='fall'?{steer:1,pedal:1}:window.rideLine(r,event.rule!=='outer',event.rule)
      const render=count%420===0
      step(1/30,input,render)
      if(!Number.isFinite(r.s+r.u+r.height+r.speed+ridge.frame.camY))throw Error('Invalid pose')
      if(render)actions.platform.present()
      count++
    }
    ridge.redraw()
    actions.platform.present()
    if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL error on '+event.key)
    return {key:event.key,mode:event.mode,weather:event.weather,stars:ridge.profile.data.stars[event.key],
      grade:tree.querySelectorAll('#medal .lit').length,finished:r.finished,eliminated:r.eliminated,
      bike:r.bike?.id,points:r.points,tricks:r.tricks,penalty:r.penalty,seconds:r.total,
      ...stage.renderer.info.memory}
  },method)
  rides.push(row)
  assert.ok(row.finished,row.key)
  await ready('finish')
  return row
}

async function rewards(){
  await tap('#collection-open','collection')
  for(const id of ['arc','ember','aurora']){
    await tap('#collection-'+id)
    await snapshot('collection-'+id)
  }
  await tap('#collection-trial','reward')
  await snapshot('simulate')
  await tap('#collection-complete','collection')
  await tap('#collection-back','ready')
  await tap('#go','ride')
  const drive=chase=>p.evaluate(chase=>{
    const {ridge}=window.frame
    const {options,stage,step,race,actions}=ridge
    options.chase=chase
    for(let i=0;i<45;i++){
      step(1/30,window.rideLine(race,true,ridge.event.rule),i>=30)
      if(i>=30)actions.platform.present()
    }
    const line=stage.scene.getObjectByName('Edition trail')
    return {edition:race.bike.edition?.id,visible:line.visible,count:line.geometry.drawRange.count,
      speed:race.speed,steady:options.steady,position:Array.from(line.geometry.attributes.position.array.slice(0,3))}
  },chase)
  const view=await drive(false)
  await snapshot('speed')
  assert.equal(view.edition,'aurora')
  assert.equal(view.visible,false)
  const trail=await drive(true)
  await snapshot('trail')
  console.log({view,trail})
  assert.equal(trail.visible,true)
  assert.ok(trail.count>=12&&trail.position.every(Number.isFinite))
  assert.equal((await run()).bike,'enduro')
  await snapshot('free-shard')
  await tap('#collection-open','collection')
  await tap('#collection-back','finish')
  await tap('#restart','ride')
  assert.equal(await p.evaluate(()=>window.frame.state.edition),undefined)
  assert.deepEqual(p.errors,[])
  console.log('Douyin collection WebGL passed')
}

async function tour(){
  await snapshot('camp')
  await tap('#campNav [data-do=career]','career')
  await snapshot('career')
  await button('ride','ride')
  await snapshot('ride')
  await tap('#pause','paused')
  await snapshot('pause')
  await tap('#continue','ride')
  for(const group of [career,challenges]){
    if(group===challenges){
      await tap('#hubNav [data-do=challenge]','challenge')
      await button('world-0')
      await button('ride','ride')
    }
    for(const [i,e] of group.entries()){
      const row=await run()
      assert.equal(row.key,e.key)
      assert.equal(row.stars,3,JSON.stringify(row))
      assert.equal(row.grade,3,row.key)
      if(group===career&&i===0){
        await snapshot('result')
        await tap('#openSplits','splits')
        await snapshot('splits')
        await tap('#closeSplits','finish')
        await tap('#watch','replay')
        await tap('#highlight')
        await snapshot('replay')
        await tap('#exitReplay','finish')
      }
      if(group===career&&i%12===11){
        await snapshot('final-'+e.route.world)
        console.log(i+1,'career stages completed')
      }
      await tap('#advance',i<group.length-1?'ride':group===career?'profile':'challenge')
    }
  }
  console.log('48 career stages, 32 challenges, 3 stars each')
  await button('daily')
  await button('ride','ride')
  assert.equal((await run()).mode,'daily')
  await tap('#advance','challenge')
  await tap('#hubNav [data-do=trial]','trial')
  for(const mode of ['trial','style']){
    if(mode==='style'){
      await button('style')
      await tap('.to-garage','garage')
      await button('frame-free')
      await button('stock')
      await button('fitted','trial')
    }
    for(const [i,route] of routes.entries()){
      await button('world-'+route.world)
      await button('route-'+i)
      const bike=bikes[i%bikes.length].id
      if(mode==='trial'){
        await tap('.to-garage','garage')
        await button('frame-'+bike)
        await tap('[data-part=tires][data-index="'+route.world+'"]')
        if(!i)await snapshot('garage')
        await button('garage-appearance')
        await button('paint-3')
        if(!i)await snapshot('livery')
        await button('garage-rider')
        await button('kit-2')
        if(!i)await snapshot('outfit')
        await button('fitted','trial')
      }
      await button('ride','ride')
      const row=await run()
      assert.equal(row.mode,mode)
      if(mode==='trial')assert.equal(row.bike,bike)
      else assert.ok(row.points>0&&row.tricks>0&&row.stars===3,JSON.stringify(row))
      assert.ok(row.grade>0)
      await tap('#advance','trial')
    }
    console.log(routes.length,mode,'routes completed')
  }
  await button('free')
  for(const [i,weather] of ['clear','mist','rain','dusk','night','snow'].entries()){
    await button('world-'+i%4)
    await tap('.condition [value='+weather+']')
    if(weather==='night')await snapshot('night')
    await button('ride','ride')
    const row=await run('idle')
    assert.equal(row.mode,'free')
    assert.equal(row.weather,weather)
    assert.equal(row.penalty,0)
    await tap('#advance','trial')
  }
  await button('world-0')
  await button('classic','ride')
  assert.equal((await run()).mode,'classic')
  await tap('#advance','trial')
  await tap('#hubNav [data-do=expedition]','expedition')
  await snapshot('expedition')
  await button('embark')
  for(const [i,supply] of ['grip','drive','travel','grip'].entries()){
    await button('path-'+i%2,'ride')
    const result=await run()
    assert.ok(!result.eliminated)
    await tap('#advance','expedition')
    await button('supply-'+supply)
  }
  await button('path-0','ride')
  assert.ok((await run('fall')).eliminated)
  await tap('#advance','expedition')
  await tap('#hubNav [data-do=profile]','profile')
  await snapshot('profile')
  assert.equal(await p.evaluate(()=>window.frame.document.querySelectorAll('.badge-slot .claimed').length),4)
  assert.deepEqual(p.errors,[])
  console.log('Douyin WebGL 2 passed ·',rides.length,'rides')
}

try{
  await boot()
  if(wechat){
    await tap('#collection-open','collection')
    await tap('#collection-ember')
    await tap('#collection-action')
    await snapshot('wechat-collection')
    await tap('#collection-back','ready')
    await tap('#go','ride')
    assert.ok((await run()).finished)
    assert.equal(await p.evaluate(()=>window.frame.state.shards.ember),1)
    assert.equal(await p.evaluate(()=>window.frame.state.adEnabled),false)
    assert.deepEqual(p.errors,[])
    console.log('WeChat host WebGL test passed')
  }else if(process.env.CHECK_REWARDS)await rewards()
  else if(process.env.CHECK_GRAPHICS)await graphics()
  else await tour()
}catch(error){
  await snapshot('failure').catch(()=>{})
  console.error('After',rides.length,'rides. Last ride:',rides.at(-1))
  throw error
}finally{
  await writeFile(resolve(dir,'results.json'),JSON.stringify({width,height,quality,rides,errors:p.errors},null,2))
  await browser.close()
}
