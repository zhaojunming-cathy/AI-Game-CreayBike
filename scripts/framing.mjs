// Prove we render a true 1:1 camera on demand. Compare composited browser
// screenshots with a native square viewport and check the race is untouched.
import {launch,prep} from './browser.mjs'
import {webkit} from 'playwright'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {mkdir,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'

const host=process.env.SITE||'http://127.0.0.1:4174/'
await Promise.all(['qa/perf','qa/shots'].map(d=>mkdir(d,{recursive:true})))
const results=[],shots=[]
for(const engine of ['chrome','webkit']){
 const browser=engine==='chrome'?await launch():await webkit.launch()
 try{
  if(engine==='chrome'){
   for(const [i,width,height] of [[0,720,720],[1,1280,720],[2,720,1040]]){
    const p=await prep(browser,width,height)
    await p.goto(host+'?qa&manual&q=high'+(i===1?'&square':''))
    await p.waitForFunction(()=>!!window.ridge)
    await p.click('#sound')
    if(i===2)await p.keyboard.press('c')
    await p.click('#go')
    await p.keyboard.press('h')
    await p.waitForFunction(()=>getComputedStyle(document.querySelector('#wash')).opacity==='0')
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
    let n=0
    for(const frame of [0,103,224,267,360]){
      const meta=await p.evaluate(([n,frame])=>{
         for(let j=n;j<frame;j++)ridge.step(1/24,{})
         const cam=ridge.stage.camera
         return {aspect:cam.aspect,size:ridge.read().size,s:ridge.race.s,gl:ridge.stage.renderer.getContext().getError()}
      },[n,frame])
      n=frame
      assert.deepEqual(meta.size,[720,720])
      assert.equal(meta.aspect,1)
      assert.equal(meta.gl,0)
      const screen=await p.screenshot()
      const pixels=await sharp(screen).extract({left:(width-720)/2,top:(height-720)/2,width:720,height:720}).removeAlpha().raw().toBuffer()
      const key=[0,103,224,267,360].indexOf(frame)
      if(i===0)shots.push(pixels)
      const sample=shots[key]
      let sum=0,maximum=0
      for(let j=0;j<pixels.length;j++){
         const m=Math.abs(pixels[j]-sample[j])
         sum+=m
         maximum=Math.max(maximum,m)
      }
      const mae=sum/pixels.length
      results.push({engine,width,height,frame,...meta,mae,maximum})
      if(mae>=.04)await sharp(screen).jpeg({quality:95}).toFile('qa/shots/square-'+i+'-'+frame+'-mismatch.jpg')
      assert.ok(mae<.04,'Native and fitted 1:1 pictures diverged '+JSON.stringify(results.at(-1)))
      if(frame===224)await sharp(screen).jpeg({quality:95}).toFile('qa/shots/square-'+i+'.jpg')
    }
    if(i===1){
      const before=await p.evaluate(()=>ridge.read())
      await p.keyboard.press('c')
      const after=await p.evaluate(()=>ridge.read())
      assert.deepEqual(after.size,[width,height])
      for(const key of ['mode','s','u','speed','elapsed','gate','penalty','crashes','cleared'])assert.equal(before[key],after[key])
    }
    assert.deepEqual(p.errors,[])
    await p.close()
   }
  }
  // The production HTML is used as-is with no debug hooks enabled.
  const p=await prep(browser,390,844,{isMobile:true,hasTouch:true,deviceScaleFactor:2})
  const remote=[]
  p.on('request',r=>{if(/^https?:/.test(r.url()))remote.push(r.url())})
  await p.context().setOffline(true)
  await p.goto(pathToFileURL(resolve('deliverables/Cloudbreak.html')).href)
  await p.waitForSelector('#go',{timeout:60000})
  const buffer=()=>p.locator('#game').evaluate(c=>[c.width,c.height])
  const natural=await buffer()
  const mode=async value=>{
    await p.locator('#square').setChecked(value)
    await p.tap('#ok')
  }
  await p.tap('#settings')
  await mode(true)
  const portrait=await buffer()
  assert.ok(portrait[0]===portrait[1]&&natural[0]<natural[1])
  await p.tap('#go')
  await p.waitForFunction(()=>parseInt(document.getElementById('meters').textContent)>9)
  await p.screenshot({path:'qa/shots/square-'+engine+'-tall.jpg',quality:94})
  await p.tap('#pause')
  const time=()=>p.locator('#atTime').textContent()
  const paused=await time()
  await p.setViewportSize({width:844,height:390})
  await p.waitForFunction(()=>innerWidth===844)
  await p.tap('#help')
  assert.ok(await p.isChecked('#square'))
  await mode(false)
  const wide=await buffer()
  assert.ok(wide[0]>wide[1])
  await p.tap('#help')
  await mode(true)
  assert.equal(await time(),paused)
  await p.tap('#continue')
  await p.waitForFunction(()=>parseInt(document.getElementById('meters').textContent)>38)
  await p.tap('[data-action=jump]')
  const landscape=await buffer()
  assert.equal(landscape[0],landscape[1])
  await p.screenshot({path:'qa/shots/square-'+engine+'-wide.jpg',quality:94})
  await p.tap('#pause')
  await p.tap('#home')
  await p.waitForSelector('#go')
  assert.deepEqual(remote,[])
  assert.deepEqual(p.errors,[])
  results.push({engine,version:browser.version(),natural,portrait,paused,wide,landscape,remote,errors:p.errors})
 } finally {await browser.close()}
}
await writeFile('qa/perf/framing.json',JSON.stringify(results,null,2)+'\n')
console.log('Reprojection:',results.length,'checks, max MAE',Math.max(...results.map(r=>r.mae||0)))
