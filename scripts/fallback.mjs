// Simulate device feature limits through browser APIs. This is a functional
// check of the game branches, never a performance test or a phone benchmark.
import {mkdir,writeFile} from 'node:fs/promises'
import {launch,prep} from './browser.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const url=process.env.SITE||'http://127.0.0.1:4174/'
const result=[]
const b=await launch()
for(const dir of ['qa/perf','qa/shots'])await mkdir(dir,{recursive:true})
try{
  for(const test of ['ldr','limited','adapt','retry']){
    const p=await prep(b,1040,650)
    await p.addInitScript(test=>{
      if(test==='retry'){
        if(!sessionStorage.tried){
          sessionStorage.tried='1'
          const get=HTMLCanvasElement.prototype.getContext
          HTMLCanvasElement.prototype.getContext=function(kind,...args){
            if(kind==='webgl2')return null
            return get.call(this,kind,...args)
          }
        }
      }else if(test==='adapt'){
        const raf=requestAnimationFrame.bind(window)
        window.requestAnimationFrame=fn=>raf(t=>{
          if(!window.slowRefresh||!window.ridge?.race?.active)return fn(t)
          raf(time=>fn(time))
        })
      }else{
        const proto=WebGL2RenderingContext.prototype,ex=proto.getExtension,get=proto.getParameter
        proto.getExtension=function(n){
          if(/^EXT_color_buffer_(half_)?float$/.test(n))return null
          return ex.call(this,n)
        }
        if(test==='limited'){
          Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>2})
          proto.getParameter=function(n){
            if([this.MAX_TEXTURE_SIZE,this.MAX_RENDERBUFFER_SIZE].includes(n))return 4096
            return get.call(this,n)
          }
        }
      }
    },test)
    const name='qa/shots/fallback-'+test
    const rec={test,browser:b.version(),steps:[]};result.push(rec)
    await p.goto(url+'?qa')
    if(test==='retry'){
      await p.waitForSelector('#retry:visible')
      rec.message=await p.locator('#loadingTitle').innerText()
      assert.ok(rec.message.includes('WebGL 2'))
      rec.expectedMessages=p.errors.length
      await p.screenshot({path:name+'-error.jpg',quality:90})
      p.errors.length=0
      await p.click('#retry')
      await p.waitForSelector('#go:visible')
    }
    await p.waitForFunction(()=>window.ridge,null,{timeout:20000})
    const record=async()=>{
      const state=await p.evaluate(()=>({hdr:ridge.stage.film.hdr,quality:ridge.quality,scale:ridge.scale,...ridge.read(),glError:ridge.stage.renderer.getContext().getError()}))
      rec.steps.push(state)
      console.log(test,state.quality,state.hdr,state.size,state.glError,state.s)
      return state
    }
    const initial=await record()
    if(test==='ldr'||test==='limited')assert.equal(initial.hdr,false)
    if(test==='limited')assert.equal(initial.quality,'medium')
    if(test==='adapt')await p.evaluate(()=>window.slowRefresh=true)
    await p.click('#go')
    await p.waitForFunction(()=>ridge.race.s>12)
    const jpg=await p.screenshot({path:name+'.jpg',quality:93})
    const {channels}=await sharp(jpg).stats()
    rec.std=channels.map(c=>+c.stdev.toFixed(2))
    assert.ok(rec.std.every(n=>n>20))
    if(test==='adapt'){
      await p.waitForFunction(()=>ridge.scale<1,null,{timeout:12000})
      const reduced=await record()
      assert.ok(reduced.size[0]<initial.size[0])
      await p.evaluate(()=>window.slowRefresh=false)
      await p.waitForFunction(scale=>ridge.scale>scale,reduced.scale,{timeout:32000})
      const raised=await record()
      assert.ok(raised.size[0]>reduced.size[0])
    }
    await p.keyboard.press('Space')
    await p.waitForFunction(()=>ridge.race.air>.2)
    await p.waitForFunction(()=>ridge.race.grounded)
    await p.keyboard.press('p')
    const end=await record()
    assert.equal(end.mode,'paused')
    rec.errors=p.errors
    await p.close()
  }
  for(const rec of result){
    assert.ok(rec.steps.every(step=>step.glError===0),'Graphics errors in '+rec.test)
    assert.deepEqual(rec.errors,[])
  }
}finally{
  await b.close()
  await writeFile('qa/perf/fallback.json',JSON.stringify(result,null,2))
}
