// Race photo album. All images are captured with the shipped controls and
// renderer. Course positions come from the same layout as the race judge.
import assert from 'node:assert/strict'
import {mkdir,writeFile,copyFile} from 'node:fs/promises'
import {join} from 'node:path'
import {routes} from '../src/world/routes.js'
import {captureRig} from './tour-capture.mjs'

const out=join(process.env.OUTPUT||'deliverables/Competition','screenshots')
const ui=process.env.UI_DIR||'work/race/competition'
await mkdir(out,{recursive:true})
const views=['pack','jump','pack','feed','pack','pack','log','feed',
  'pack','jump','coin','log','pack','feed','pack','line']
const chase=new Set([1,2,5,9,12,14])
const {page,b,click,button,wait,camera,rideTo,jpeg,home}=await captureRig({width:1680,height:945,rate:30})
try{
  for(const [i,t] of routes.entries()){
    await click('#raceNow')
    await button('world-'+t.world)
    await button('route-'+i)
    await button('ride')
    await wait('ride')
    await camera(chase.has(i),true)
    const s=await page.evaluate(view=>{
      const r=ridge.race
      const zones=r.plan.layout
      return {pack:16,coin:35,jump:r.course.JUMPS[0]+12,feed:zones.stations[0].s-13,
        log:zones.hurdles[1].s-10,line:r.course.FINISH-20}[view]
    },views[i])
    const progress=await rideTo(s)
    assert.equal(progress.mode,'ride')
    const filename='trail-'+String(i+1).padStart(2,'0')+'-'+t.id+'.jpg'
    await writeFile(join(out,filename),await jpeg(94))
    console.log(filename,views[i],progress.at)
    await home()
  }
  assert.deepEqual(page.errors,[])
}finally{await b.close()}
for(const label of ['camp','boost','station','final','result','replay','store','arena','duel','knockout','race','cup','profile','card']){
  const photo='alpine-'+label+'.jpg'
  await copyFile(join(ui,photo),join(out,photo))
}
