// Black-box file:// race. No query string, game API, time emulation, game-state
// injection or network. Only the visible metres determine the steering inputs.
import {firefox,webkit} from 'playwright'
import {launch,prep} from './browser.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {writeFile,mkdir} from 'node:fs/promises'
import {turns} from '../tests/turns.mjs'
import {clockText} from '../src/sim/race.js'
import assert from 'node:assert/strict'
const cli=process.argv.slice(2)
const tests=cli.length?cli:['webkit','firefox']
const url=pathToFileURL(resolve('deliverables/Cloudbreak.html')).href
await Promise.all(['qa/shots','qa/perf'].map(dir=>mkdir(dir,{recursive:true})))
for(const id of tests){
 assert.ok(['webkit','firefox','chrome'].includes(id))
 const b=id==='chrome'?await launch():await ({webkit,firefox})[id].launch({headless:true})
 const tag='portable-'+id
 const info={id,version:b.version(),size:[1280,800],steps:[],requests:[]}
 const store=()=>writeFile('qa/perf/'+tag+'.json',JSON.stringify(info,null,2)+'\n')
 try{
  const p=await prep(b,...info.size)
  p.setDefaultTimeout(50000)
  p.on('request',q=>{if(/^https?:/.test(q.url()))info.requests.push(q.url().split('/')[2])})
  const screenshot=label=>p.screenshot({path:'qa/shots/'+tag+'-'+label+'.jpg',quality:94})
  const waitMetres=async metres=>{
    const result=await p.waitForFunction(n=>{
      const q=id=>document.getElementById(id)
      const distance=parseInt(q('meters').textContent,10)
      if(distance>=n)return {distance,time:q('timer').textContent,passed:q('checked').textContent}
    },metres,{timeout:90000})
    const m=await result.jsonValue();await result.dispose()
    return m
  }
  const saved=()=>p.evaluate(()=>{try{return JSON.parse(localStorage.getItem('cloudbreak.windward-v2'))}catch{return null}})
  await p.context().setOffline(true)
  const load=performance.now()
  await p.goto(url,{waitUntil:'domcontentloaded'})
  await p.waitForSelector('#go')
  info.ready=+(performance.now()-load).toFixed(1)
  assert.equal(await p.evaluate(()=>!!window.ridge),false)
  assert.equal(await saved(),null)
  await screenshot('ready')
  console.log(id,'ready',info.version,info.ready)
  await p.evaluate(()=>{
    const deltas=[]
    window.readRaceIntervals=()=>deltas
    let previous=null
    function frame(t){
      const state=document.body.dataset.screen
      if(previous!==null&&t>previous)deltas.push(+(t-previous).toFixed(3))
      if(state==='finish')return
      if(state==='ride'||state==='fall')previous=t
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  const t0=performance.now()
  await p.keyboard.down('w')
  info.landmark=await waitMetres(145)
  await screenshot('run')
  for(const [at,duration] of turns){
    const key=duration<0?'a':'d',hold=Math.round(Math.abs(duration)*1000)
    const display=await waitMetres(at)
    const t=performance.now()
    await p.keyboard.down(key)
    await p.waitForTimeout(hold)
    await p.keyboard.up(key)
    const used=+(performance.now()-t).toFixed(1)
    info.steps.push({at,display,key,hold,used})
    console.log(id,at,display.distance,display.time,key,used)
  }
  await p.waitForSelector('#finishPanel')
  await p.keyboard.up('w')
  info.wall=+((performance.now()-t0)/1000).toFixed(3)
  info.result=await p.evaluate(()=>{
    const q=id=>document.getElementById(id).textContent
    return {time:q('result'),gates:q('finalGate'),medal:q('medal'),penalty:q('penalties'),speed:q('top'),longest:q('longest'),mode:document.body.dataset.screen}
  })
  info.intervals=await p.evaluate(()=>window.readRaceIntervals())
  const values=info.intervals.slice().sort((a,b)=>a-b)
  info.metrics={samples:values.length,fps:+(values.length*1000/values.reduce((a,b)=>a+b,0)).toFixed(2),
    p95:values[Math.ceil(values.length*.95)-1],max:values.at(-1),over25:values.filter(n=>n>25).length}
  info.saved=await saved()
  console.log(id,info.result,info.metrics)
  await screenshot('finish')
  await store()
  assert.equal(info.result.mode,'finish')
  assert.ok(info.metrics.samples>1)
  assert.equal(info.steps.length,13)
  if(info.saved){
     assert.equal(info.saved.splits.length,10)
     assert.equal(info.result.time,clockText(info.saved.time))
  }
  await p.reload({waitUntil:'domcontentloaded'})
  await p.waitForSelector('#go')
  info.reloaded=await saved()
  assert.deepEqual(info.reloaded,info.saved)
  await p.click('#go')
  await p.waitForFunction(()=>document.getElementById('ticks').firstElementChild.classList.contains('pass'),null,{timeout:70000})
  info.split=await p.locator('#alert').textContent()
  await screenshot('split')
  await p.keyboard.press('p')
  await p.waitForSelector('#pausePanel')
  if(info.saved)assert.match(info.split,/领先|落后|持平/)
  await p.click('#home')
  await p.waitForSelector('#go')
  assert.deepEqual(await saved(),info.saved)
  info.errors=p.errors
  assert.deepEqual(info.errors,[]);assert.deepEqual(info.requests,[])
  console.log(id,info.saved?'score restored':'file storage unavailable',info.split)
  info.passed=true
 }catch(e){
  info.error=String(e.message).split('\n')[0].replaceAll(url,'file:///Cloudbreak.html').slice(0,250)
  console.error(id,e);process.exitCode=1
 }finally{
  await store()
  await b.close()
 }
}
