// Exercise the production game while observing Web Audio only in the test tab.
import {webkit} from 'playwright'
import {launch,prep} from './browser.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const name=process.argv[2]||'audio-prep'
const url=process.env.SITE||pathToFileURL(resolve('deliverables/Cloudbreak.html')).href
await mkdir('qa/perf',{recursive:true})
const runs=[]
for(const engine of ['chrome','webkit']){
 const b=engine==='chrome'?await launch({args:['--enable-gpu','--autoplay-policy=user-gesture-required']}):await webkit.launch({headless:true})
 try{
  for(const mode of ['normal','muted','retry','absent']){
    const p=await prep(b,1160,720)
    if(url.startsWith('file:'))await p.context().setOffline(true)
    await p.addInitScript(mode=>{
      if(mode==='muted')localStorage.setItem('cloudbreak.mute','1')
      let count=0,connections=0,sources=0,buffers=0,ctx,meter
      const Source=window.AudioContext
      if(mode==='absent'){
        window.AudioContext=undefined
        window.webkitAudioContext=undefined
      }else{
        window.AudioContext=function(...args){
          count++
          if(mode==='retry'&&count===1)throw new Error('Gesture required')
          ctx=new Source(...args)
          return ctx
        }
        const create=BaseAudioContext.prototype.createBuffer
        BaseAudioContext.prototype.createBuffer=function(...args){
          buffers++
          return create.call(this,...args)
        }
        const start=AudioBufferSourceNode.prototype.start
        AudioBufferSourceNode.prototype.start=function(...args){
          sources++
          return start.call(this,...args)
        }
        const connect=AudioNode.prototype.connect
        AudioNode.prototype.connect=function(dest,...others){
          if(dest===this.context.destination){
            connections++
            meter=ctx.createAnalyser()
            connect.call(this,meter)
          }
          return connect.call(this,dest,...others)
        }
      }
      window.snapshotAudio=()=>{
        const samples=new Float32Array(meter?.fftSize??0)
        meter?.getFloatTimeDomainData(samples)
        const rms=samples.length?Math.sqrt(samples.reduce((a,v)=>a+v*v,0)/samples.length):0
        return {state:ctx?.state??null,count,connections,sources,buffers,rms:+rms.toFixed(6),
          mode:document.body.dataset.screen,metres:parseInt(document.getElementById('meters').textContent)||0}
      }
    },mode)
    const row={engine,version:b.version(),mode,errors:p.errors}
    runs.push(row)
    const snap=()=>p.evaluate(()=>snapshotAudio())
    const wait=state=>p.waitForFunction(state=>snapshotAudio().state===state,state,{timeout:6000})
    try{
      await p.goto(url,{waitUntil:'commit'})
      await p.waitForSelector('#go')
      await p.waitForTimeout(200)
      row.ready=await snap()
      assert.equal(row.ready.connections,0)
      assert.equal(row.ready.sources,0)
      assert.equal(row.ready.count,['muted','absent'].includes(mode)?0:1)
      assert.equal(row.ready.state,mode==='normal'?'suspended':null)
      assert.equal(row.ready.buffers,mode==='normal'?19:0)
      await p.keyboard.press('Enter')
      await p.waitForFunction(()=>snapshotAudio().metres>6)
      row.start=await snap()
      if(mode==='muted'||mode==='absent'){
        assert.equal(row.start.connections,0)
        assert.equal(row.start.count,0)
        await p.keyboard.press('m')
      }
      if(mode!=='absent'){
        await wait('running')
        await p.waitForFunction(()=>snapshotAudio().rms>.0001)
        row.playing=await snap()
        assert.equal(row.playing.count,mode==='retry'?2:1)
        assert.equal(row.playing.connections,1)
        assert.equal(row.playing.buffers,19)
        for(const [key,to,field] of [['m','suspended','muted'],['m','running','unmuted'],['p','suspended','paused'],['p','running','resumed']]){
          await p.keyboard.press(key)
          await wait(to)
          if(to==='running')await p.waitForFunction(()=>snapshotAudio().rms>.0001)
          row[field]=await snap()
          assert.equal(row[field].connections,1)
        }
        assert.equal(row.paused.mode,'paused')
        assert.equal(row.resumed.mode,'ride')
      }
      await p.waitForFunction(()=>snapshotAudio().metres>16)
      row.end=await snap()
      assert.equal(row.end.mode,'ride')
      assert.deepEqual(p.errors,[])
      console.log(engine,mode,row.ready.state,row.start.state,row.playing?.rms,row.end.metres,'m')
    }catch(e){
      row.error=e.message.slice(0,220)
      console.error(engine,mode,row.error,await snap().catch(()=>null))
      process.exitCode=1
    }finally{
      await p.close()
      await writeFile('qa/perf/'+name+'.json',JSON.stringify(runs,null,2)+'\n')
    }
  }
 }finally{await b.close()}
}
