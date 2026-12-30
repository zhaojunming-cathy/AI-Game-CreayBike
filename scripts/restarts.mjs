// Launch once, render six laps, exercise each restart path. The deterministic
// clock makes two renditions of each lap comparable down to rendered pixels.
// Fixed-time replay stresses resource reuse. It is not a realtime FPS test.
import {launch,prep} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {Race} from '../src/sim/race.js'
import {riderInput,landmarks} from '../tests/driver.mjs'
import sharp from 'sharp'

const base=process.env.SITE||'http://127.0.0.1:4174/'
const width=1024,height=620
function actions(mode){
 const r=new Race(),items=[]
 const markers=[28,153,596,754,1150,1450]
 r.start()
 for(let i=0;r.active&&i<8500;i++){
    const dt=mode==='coast'?1/40:mode==='race'?1/30:1/[50,45,35,51][i%4]
    const pressed=mode==='coast'?{}:mode==='fall'&&!r.crashes?{steer:1}:riderInput(r,landmarks)
    r.advance(dt,pressed)
    const shot=markers.length&&r.s>=markers[0]?markers.shift():0
    items.push([dt,pressed,shot])
 }
 assert.ok(r.finished&&r.gate===10&&markers.length===0)
 if(mode==='coast')assert.ok(r.hits>0)
 if(mode==='race')assert.ok(!r.penalty)
 if(mode==='fall')assert.ok(r.crashes>0)
 const {elapsed,speed,cleared,hits,crashes,penalty}=r
 return {items,expect:{elapsed,speed,cleared,hits,crashes,penalty}}
}
const tapes=Object.fromEntries(['race','coast','fall'].map(k=>[k,actions(k)]))
const output={width,height,quality:'medium',laps:[]},frames=new Map()
const b=await launch()
try{
 await Promise.all(['qa/shots','qa/perf'].map(d=>mkdir(d,{recursive:true})))
 const p=await prep(b,width,height)
 await p.goto(base+'?qa&manual&q=medium')
 await p.waitForFunction(()=>window.ridge)
 const cdp=await p.context().newCDPSession(p)
 await p.click('#sound')
 async function pressure(){
    await cdp.send('HeapProfiler.collectGarbage')
    const m=await cdp.send('Runtime.getHeapUsage')
    const counters=await cdp.send('Memory.getDOMCounters')
    const stats=await p.evaluate(()=>{
       const renderer=ridge.stage.renderer
       return {...renderer.info.memory,programs:renderer.info.programs.length,
         elements:document.querySelectorAll('*').length,gl:renderer.getContext().getError()}
    })
    return {...stats,heap:m.usedSize,buffers:m.backingStorageSize,...counters}
 }
 output.initial=await pressure()
 for(const [index,[mode,op,button]] of [['race','go','#go'],['coast','replay','#restart'],['fall','start over','#toStart'],
            ['race','restart','r'],['coast','enter','Enter'],['fall','replay','#restart']].entries()){
    if(button.startsWith('#'))await p.click(button)
    else await p.keyboard.press(button)
    if(button==='#toStart')await p.click('#go')
    const init=await p.evaluate(()=>ridge.read())
    assert.ok(init.mode==='ride'&&init.elapsed===0&&init.s===0&&!init.penalty&&!init.cleared)
    const {items,expect}=tapes[mode]
    const images=[]
    for(let at=0;at<items.length;at+=48){
       const {shots,error}=await p.evaluate(block=>{
         const shots=[],g=ridge.stage.renderer
         for(const [dt,input,mark] of block){
           ridge.step(dt,input)
           if(mark)shots.push([mark,g.domElement.toDataURL('image/png').split(',')[1]])
         }
         return {shots,error:g.getContext().getError()}
       },items.slice(at,at+48))
       assert.equal(error,0)
       for(const [id,base64] of shots){
         const buf=Buffer.from(base64,'base64')
         const img=sharp(buf).removeAlpha()
         const key=mode+'-'+id
         const before=frames.get(key)
         const pixels=await img.clone().raw().toBuffer()
         const capture={id}
         if(!before)frames.set(key,pixels)
         else{
           let sum=0,max=0
           for(let i=0;i<pixels.length;i++){
             const diff=Math.abs(pixels[i]-before[i])
             sum+=diff
             max=Math.max(max,diff)
           }
           capture.mae=+(sum/pixels.length).toFixed(6)
           capture.max=max
         }
         images.push(capture)
         await img.jpeg({quality:94}).toFile('qa/shots/repeat-'+(index+1)+'-'+id+'.jpg')
       }
    }
    const result=await p.evaluate(()=>ridge.read())
    const memory=await pressure()
    assert.equal(result.mode,'finish')
    for(const key in expect){
      if(key==='speed'||key==='elapsed')assert.ok(Math.abs(result[key]-expect[key])<1e-7)
      else assert.equal(result[key],expect[key])
    }
    const summary={index:index+1,mode,op,frames:items.length,images,result,memory}
    output.laps.push(summary)
    console.log(summary.index,mode,items.length,'penalty',result.penalty,'geometry',memory.geometries,'textures',memory.textures,'programs',memory.programs,'heap',memory.heap,'image MAE',images.map(v=>v.mae??'-'))
    await p.screenshot({path:'qa/shots/restart-'+summary.index+'-finish.jpg',quality:93})
    await writeFile('qa/perf/restarts.json',JSON.stringify(output,null,2)+'\n')
    assert.equal(images.length,6)
    assert.equal(memory.gl,0)
    assert.deepEqual(p.errors,[])
 }
 const first=output.laps[2].memory
 for(const lap of output.laps.slice(3)){
    for(const key of ['geometries','textures','programs','elements'])assert.equal(lap.memory[key],first[key])
    for(const f of lap.images)assert.ok(f.mae<.75)
 }
 console.log('Completed',output.laps.reduce((s,t)=>s+t.frames,0),'rendered steps')
}finally{await b.close()}
