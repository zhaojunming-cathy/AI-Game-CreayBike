// Lose only the test page's WebGL2 context mid-ride. Check restoration
// using rendered pixels as well as the mode and the simulation time.
import {launch,prep} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const [label='context']=process.argv.slice(2)
const site=process.env.SITE||'http://127.0.0.1:4174/'
const b=await launch(),p=await prep(b,1140,720)
await mkdir('qa/shots',{recursive:true})
await mkdir('qa/perf',{recursive:true})
const shot=async name=>{
  const src=await p.evaluate(()=>{
    ridge.stage.draw({...ridge.frame,dt:0})
    return ridge.stage.renderer.domElement.toDataURL('image/png').split(',')[1]
  })
  const img=sharp(Buffer.from(src,'base64')).removeAlpha()
  await img.clone().jpeg({quality:94}).toFile('qa/shots/'+label+'-'+name+'.jpg')
  return img.raw().toBuffer()
}
try{
  await p.goto(site+'?qa&manual&q=high')
  await p.waitForFunction(()=>window.ridge)
  await p.click('#sound');await p.click('#go')
  const before=await p.evaluate(()=>{
    for(let i=0;i<248;i++)ridge.step(1/30,{},i>239)
    return ridge.read()
  })
  assert.equal(before.mode,'ride')
  const a=await shot('before')
  await p.evaluate(()=>{
    if(!ridge.stage.renderer.getContext().getExtension('WEBGL_lose_context'))throw Error('WEBGL_lose_context unavailable')
    ridge.stage.renderer.forceContextLoss()
  })
  await p.waitForFunction(()=>ridge.race.mode==='paused'&&document.body.dataset.screen==='load')
  await p.keyboard.press('Enter')
  await p.evaluate(()=>ridge.step(1/24,{pedal:1}))
  const lost=await p.evaluate(()=>ridge.read())
  assert.equal(lost.mode,'paused');assert.equal(before.elapsed,lost.elapsed)
  await p.screenshot({path:'qa/shots/'+label+'-lost.jpg',quality:91})
  await p.evaluate(()=>ridge.stage.renderer.forceContextRestore())
  await p.waitForFunction(()=>document.body.dataset.screen==='paused'&&!ridge.stage.renderer.getContext().isContextLost())
  const c=await shot('after')
  const {restored,error}=await p.evaluate(()=>({restored:ridge.read(),error:ridge.stage.renderer.getContext().getError()}))
  assert.equal(before.s,restored.s);assert.equal(before.elapsed,restored.elapsed)
  const count=await p.evaluate(()=>ridge.stage.grove.count)
  await p.click('#continue')
  const resumed=await p.evaluate(()=>{ridge.step(1/30,{pedal:1});return ridge.read()})
  await p.screenshot({path:'qa/shots/'+label+'-resumed.jpg',quality:91})
  let sum=0,avg=0,changed=0
  assert.equal(a.length,c.length)
  for(let i=0;i<a.length;i++){
    let x=Math.abs(a[i]-c[i]);sum+=x;avg+=c[i];changed+=x>8
  }
  const record={browser:b.version(),site,before,lost,restored,resumed,error,count,byteIdentical:a.equals(c),mean:avg/c.length,meanAbsChange:sum/c.length,over8:changed/c.length,errors:p.errors}
  await writeFile('qa/perf/'+label+'.json',JSON.stringify(record,null,2))
  console.log(record)
  assert.equal(error,0);assert.equal(p.errors.length,0)
  assert.equal(resumed.mode,'ride');assert.ok(resumed.s>before.s)
  assert.ok(record.mean>16&&record.meanAbsChange<2&&record.over8<.035)
}finally{await b.close()}
