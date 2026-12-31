// Real-time course runs via the normal requestAnimationFrame loop. Feed
// steering controls only. Collect browser presentation cadence separately
// from the physical clock and cold route preparation time.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {launch,prep} from './browser.mjs'
import {routes} from '../src/world/routes.js'
import {rideLine} from './line-check.mjs'
import {clamp,smooth} from '../src/math.js'

const path=process.env.TRACE_DIR||'work/tour/cadence'
const site=new URL(process.env.SITE||'http://127.0.0.1:4174/')
const width=Number(process.env.WIDTH)||1920,height=Number(process.env.HEIGHT)||1080
const quality=process.env.GRADE||'high'
site.search='?qa&tour&q='+quality
const indices=process.argv.length>2?process.argv.slice(2).map(Number):routes.map((_,i)=>i)
const b=await launch()
const p=await prep(b,width,height)
const report={version:b.version(),quality,width,height,errors:p.errors,runs:[]}
await mkdir(path,{recursive:true})
const file=path+'/cadence.json'
const write=()=>writeFile(file,JSON.stringify(report,null,2)+'\n')
p.setDefaultTimeout(20000)
const click=selector=>p.locator(selector).click()
const button=name=>click('[data-do="'+name+'"]:visible')
try{
  await p.addInitScript({content:`{const clamp=${clamp},smooth=${smooth};window.testRider=${rideLine}}`})
  await p.goto(site.href)
  await p.waitForFunction(()=>window.ridge)
  report.device=await p.evaluate(()=>{
    const gl=ridge.stage.renderer.getContext()
    // Override the live input reader, never the simulation or live clock.
    ridge.keys.read=()=>testRider(ridge.race)
    return {renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      size:ridge.read().size,webgl:gl.getParameter(gl.VERSION)}
  })
  console.log('Start',report.device)
  await button('trial')
  for(const index of indices){
    const route=routes[index]
    await button('world-'+route.world)
    await button('route-'+index)
    await p.evaluate(()=>{
      let first=0,last=0,elapsed=0,dist=0,draws=0,triangles=0,minScale=1,changes=0
      const times=[],lows=[]
      const mark=performance.now()
      function measure(now){
        const {race,stage}=ridge
        if(race.active) {
          if(!first)first=now
          else{
            times.push(now-last)
            if(now-last>40)lows.push({ms:Math.round(now-last),at:Math.round(race.distance)})
          }
          last=now
          minScale=Math.min(minScale,ridge.scale)
          if(dist!==race.distance)changes++
          elapsed=race.elapsed
          dist=race.distance
          draws=Math.max(draws,stage.renderer.info.render.calls)
          triangles=Math.max(triangles,stage.renderer.info.render.triangles)
        }
        if(first&&race.finished){
          const ordered=times.slice(2).sort((a,b)=>a-b)
          const q=t=>Math.round(ordered[Math.floor((ordered.length-1)*t)]*100)/100
          const gpu=stage.renderer.getContext()
          window.metrics={title:ridge.event.title,route:ridge.event.route.id,weather:race.weather,
            msToStart:Math.round(first-mark),frames:ordered.length,changes,
            runtime:+((now-first)*.001).toFixed(3),clock:+race.elapsed.toFixed(3),
            fps:+(ordered.length*1000/ordered.reduce((a,x)=>a+x,0)).toFixed(2),
            median:q(.5),p95:q(.95),p99:q(.99),max:q(1),lows:lows.slice(0,25),over40:lows.length,
            draws,triangles,minScale,geometry:stage.renderer.info.memory.geometries,
            textures:stage.renderer.info.memory.textures,programs:stage.renderer.info.programs.length,
            metres:Math.round(race.distance),gates:race.cleared,misses:race.gate-race.cleared,
            hits:race.hits,falls:race.crashes,error:gpu.getError()}
          return
        }
        requestAnimationFrame(measure)
      }
      window.metrics=null
      requestAnimationFrame(measure)
    })
    await button('ride')
    await p.waitForFunction(()=>window.metrics!==null,null,{timeout:240000})
    const row=await p.evaluate(()=>window.metrics)
    report.runs.push(row)
    await write()
    console.log(row.route,row.fps,'fps, 95th',row.p95,'99th',row.p99,'max',row.max,'ms, >40',row.over40,'init',row.msToStart,'ms, flags missed',row.misses,'falls',row.falls)
    assert.equal(row.route,route.id)
    assert.equal(row.error,0)
    assert.equal(row.falls,0)
    assert.ok(row.frames>600)
    assert.ok(row.changes>row.frames*.9)
    assert.ok(Math.abs(row.runtime-row.clock)<1.5)
    await click('#advance')
    await p.waitForFunction(()=>ridge.hub.page==='trial')
  }
  assert.equal(p.errors.length,0)
  await write()
} finally{await b.close()}
