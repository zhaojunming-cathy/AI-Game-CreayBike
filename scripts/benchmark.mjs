import {launch,prep} from './browser.mjs'
import {landmarks,riderInput} from '../tests/driver.mjs'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
const url=process.env.SITE||'http://127.0.0.1:4174/'
const [label='test',seconds=21,ids='desktop,balanced,phone,economy']=process.argv.slice(2)
const configs={
  desktop:[1536,900,1,'high',false],hd:[1920,1080,1,'high',false],retina:[1512,902,2,'auto',false],
  balanced:[1280,720,1,'medium',false],phone:[390,844,3,'auto',true],economy:[390,844,3,'low',true],
  race:[1920,1080,1,'high',false],tablet:[1024,768,2,'medium',true],square:[960,960,1,'high',false],long:[1536,900,1,'auto',false]
}
const b=await launch()
const out=[]
await mkdir('qa/perf',{recursive:true})
try {
 for(const name of ids.split(',')){
  const [width,height,deviceScaleFactor,q,mobile]=configs[name]
  const p=await prep(b,width,height,{deviceScaleFactor,isMobile:mobile,hasTouch:mobile})
  await p.addInitScript(()=>{window.startEventTime=performance.now();window.unhandled=[];window.addEventListener('unhandledrejection',e=>window.unhandled.push(String(e.reason)))})
  await p.goto(url+'?qa&q='+q,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.ridge||!document.getElementById('retry').hidden,null,{timeout:50000})
  const initial=await p.evaluate(()=>{
   const gl=ridge.stage.renderer.getContext()
   return {time:performance.now(),renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
     timer:!!gl.getExtension('EXT_disjoint_timer_query_webgl2'),ua:navigator.userAgent,quality:ridge.quality,initial:ridge.read(),hdr:ridge.stage.film.hdr}
  })
  const drive=name==='race'
  if(drive)await p.keyboard.down('w')
  else if(mobile)await p.tap('#go')
  else await p.click('#go')
  const sampled=p.evaluate(async seconds=>{
    const samples=[],changes=[],stallEvents=[]
    let prev,started,lastSize='',engine=ridge.stage.renderer
    const obs=new PerformanceObserver(entries=>{for(const e of entries.getEntries())stallEvents.push([Math.round(e.startTime),Math.round(e.duration)])})
    obs.observe({type:'longtask'})
    await new Promise(resolve=>{
     function tick(now){
       if(!started){started=now;prev=now}
       const read=ridge.read()
       if(read.size.join('x')!==lastSize){
          lastSize=read.size.join('x');changes.push([+((now-started)*.001).toFixed(2),lastSize])
       }
       // A pair of callbacks may share the same timestamp at the precision
       // stored in the log. Count only elapsed intervals, not raw callbacks.
       const delta=+(now-prev).toFixed(2)
       if(delta>0){
         samples.push([+(now-started).toFixed(2),delta,Math.round(read.s*10)/10,read.calls,read.triangles,engine.info.memory.geometries])
         prev=now
       }
       if(read.mode==='finish'||now-started>=seconds*1000)return resolve()
       requestAnimationFrame(tick)
     }
     requestAnimationFrame(tick)
    })
    obs.disconnect()
    const result={samples,changes,stallEvents,final:ridge.read(),memory:{...engine.info.memory},glError:engine.getContext().getError(),unhandled:window.unhandled}
    ridge.actions.pause()
    return result
  },+seconds)
  let inputs=0
  if(drive){
    const started=performance.now()
    let previous=0
    while(performance.now()-started<Number(seconds)*1000){
      const state=await p.evaluate(()=>({...ridge.read(),du:ridge.race.du}))
      if(state.mode!=='ride'&&state.mode!=='fall')break
      const {steer}=riderInput(state,landmarks,true)
      if(steer!==previous){
        if(previous)await p.keyboard.up(previous<0?'a':'d')
        if(steer)await p.keyboard.down(steer<0?'a':'d')
        previous=steer;inputs++
      }
      await p.waitForTimeout(62)
    }
    if(previous)await p.keyboard.up(previous<0?'a':'d')
    await p.keyboard.up('w')
  }
  const {samples,...events}=await sampled
  if(drive){
    events.turnChanges=inputs
    await p.screenshot({path:'qa/shots/'+label+'-finish.jpg',quality:93})
  }
  const subset=samples.filter(a=>a[0]>2000)
  function metrics(input){
    const times=input.map(a=>a[1]).sort((a,b)=>a-b),n=times.length
    const percent=q=>times[Math.ceil(q*n)-1]
    const fps=1000*n/times.reduce((a,b)=>a+b,0)
    return {frames:n,fps:+fps.toFixed(2),median:percent(.5),p95:percent(.95),p99:percent(.99),max:times.at(-1),
      over25:times.filter(x=>x>25).length,over50:times.filter(x=>x>50).length,
      onePercentLow:+(1000/(times.slice(-Math.ceil(n*.01)).reduce((a,b)=>a+b,0)/Math.ceil(n*.01))).toFixed(2),
      draws:Math.round(input.reduce((n,r)=>n+r[3],0)/n),triangles:Math.round(input.reduce((n,r)=>n+r[4],0)/n)}
  }
  const r={name,width,height,deviceScaleFactor,q,mobile,seconds:+seconds,...initial,stats:metrics(subset),all:metrics(samples),...events,errors:p.errors}
  out.push(r)
  await writeFile('qa/perf/'+label+'-'+name+'-frames.json',JSON.stringify(samples))
  await writeFile('qa/perf/'+label+'.json',JSON.stringify(out,null,2))
  console.log(name,r.quality,r.stats,r.changes,r.errors.length,r.glError)
  if(drive){assert.equal(events.final.mode,'finish');assert.equal(events.final.cleared,10);assert.equal(events.final.penalty,0)}
  assert.ok(!r.glError&&!r.errors.length&&!r.unhandled.length)
  await p.close()
 }
}finally{await b.close()}
