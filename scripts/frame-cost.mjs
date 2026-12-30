// Isolate GPU work and JS submission from display refresh, and report separately.
// No gl.finish, sync readback, or timestamp polling inside the actual render.
import {launch,prep} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const url=process.env.SITE||'http://127.0.0.1:4174/'
const [phase='cost',ids='hd,desktop,balanced,phone,economy',count='50']=process.argv.slice(2)
const presets={hd:[1920,1080,'high',1],desktop:[1536,900,'high',1],balanced:[1280,720,'medium',1],phone:[390,844,'medium',3],economy:[390,844,'low',3],retina:[1512,902,'high',2]}
const out=[]
const b=await launch()
await mkdir('qa/perf',{recursive:true})
try{
 for(const preset of ids.split(',')){
  const [width,height,quality,dpr]=presets[preset]
  const p=await prep(b,width,height,{isMobile:dpr===3,hasTouch:dpr===3,deviceScaleFactor:dpr})
  await p.goto(url+'?qa&manual&q='+quality)
  await p.waitForFunction(()=>window.ridge)
  await p.click('#sound');await p.click('#go')
  const report=await p.evaluate(async n=>{
    const gpu=ridge.stage.renderer.getContext()
    const ext=gpu.getExtension('EXT_disjoint_timer_query_webgl2')
    const result={initial:ridge.read(),renderer:gpu.getParameter(gpu.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),timer:!!ext,samples:[],batches:[]}
    const raf=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    const pending=[]
    let invalid=0
    function collect(){
      if(!ext)return
      if(gpu.getParameter(ext.GPU_DISJOINT_EXT)){
        invalid+=pending.length
        while(pending.length)gpu.deleteQuery(pending.shift().q)
      }
      while(pending.length&&gpu.getQueryParameter(pending[0].q,gpu.QUERY_RESULT_AVAILABLE)){
        const {q,sample}=pending.shift()
        const ns=gpu.getQueryParameter(q,gpu.QUERY_RESULT)
        if(ns>0&&ns<1e10)sample.gpu=+(ns/1e6).toFixed(4)
        else invalid++
        gpu.deleteQuery(q)
      }
    }
    // Flush work from the previous zone before timing an uncapped batch. One
    // read per batch provides a sanity check on invalid or quantised GPU timers.
    const px=new Uint8Array(4)
    const fence=()=>gpu.readPixels(2,2,1,1,gpu.RGBA,gpu.UNSIGNED_BYTE,px)
    for(const from of [0,135,410,590,734,1040,1228,1496]){
      while(ridge.race.s<from)ridge.step(1/60,{},false)
      for(let k=0;k<9;k++){ridge.step(1/60,{});await raf()}
      collect()
      for(let i=0;i<n;i++){
        const q=ext?gpu.createQuery():null
        if(q)gpu.beginQuery(ext.TIME_ELAPSED_EXT,q)
        const start=performance.now()
        ridge.step(1/60,{})
        const cpu=performance.now()-start
        if(q)gpu.endQuery(ext.TIME_ELAPSED_EXT)
        const {s,calls,triangles}=ridge.read()
        const sample={zone:from,s:+s.toFixed(2),calls,triangles,cpu:+cpu.toFixed(3)}
        result.samples.push(sample)
        if(q)pending.push({q,sample})
        await raf();collect()
      }
      for(let i=0;i<60&&pending.length;i++){await raf();collect()}
      ridge.step(1/60,{});fence()
      const start=performance.now(),frames=18
      for(let k=0;k<frames;k++)ridge.step(1/60,{})
      fence()
      const ms=performance.now()-start
      result.batches.push({from,frames,ms:+ms.toFixed(2),perFrame:+(ms/frames).toFixed(2)})
      await raf()
    }
    const stats=column=>{
      const values=result.samples.map(s=>s[column]).filter(Number.isFinite).sort((a,b)=>a-b)
      const n=values.length
      if(!n)return null
      const percentile=f=>values[Math.ceil(f*n)-1]
      return {n,mean:+(values.reduce((x,y)=>x+y,0)/n).toFixed(3),median:percentile(.5),p95:percentile(.95),p99:percentile(.99),max:values.at(-1)}
    }
    result.invalid=invalid;result.pending=pending.length;result.error=gpu.getError()
    result.cpu=stats('cpu');result.gpu=stats('gpu')
    result.batchMean=+(result.batches.reduce((a,v)=>a+v.ms,0)/result.batches.reduce((a,v)=>a+v.frames,0)).toFixed(3)
    return result
  },+count)
  console.log(preset,report.initial.size,'CPU',report.cpu,'GPU',report.gpu,'batch',report.batchMean,'gl',report.error,'invalid',report.invalid)
  report.name=preset;report.errors=p.errors
  report.viewport={width,height,dpr,quality};out.push(report)
  await writeFile('qa/perf/'+phase+'.json',JSON.stringify(out,null,2))
  assert.equal(p.errors.length,0);assert.equal(report.error,0)
  await p.close()
 }
}finally{await b.close()}
