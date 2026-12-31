// Real-time public input check. Plan A/D taps from the shipping course
// data outside the browser. The only in-ride feedback is the visible
// distance counter. Do not load the QA query or step the browser clock.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
import {launch,prep} from './browser.mjs'
import {Race} from '../src/sim/race.js'
import {career,styleEvents,trailFor} from '../src/game/events.js'
import {buildBike} from '../src/game/garage.js'
import {rideLine} from './line-check.mjs'

const out=process.env.TRACE_DIR||'work/tour/keyboard'
const url=pathToFileURL(resolve(process.env.PLAY_FILE||'deliverables/Cloudbreak.html')).href
await mkdir(out,{recursive:true})
function plan(event) {
  const route=trailFor(event)
  const race=new Race(()=>{},{course:route,bike:buildBike(),weather:event.weather})
  race.start()
  const cues=[]
  let steer=0,pump=false
  while(race.active&&race.elapsed<160){
    const x=rideLine(race,true,event.rule)
    x.steer=Math.abs(x.steer)<.3?0:Math.sign(x.steer)
    x.trim=0
    if(x.trick&&race.trickLip%2)x.trick=1
    x.pump=!!x.pump
    if(x.steer!==steer||pump!==x.pump||x.trick||x.jump){
      cues.push({m:race.distance-.7,steer:x.steer,pump:x.pump,trick:x.trick,jump:x.jump})
      steer=x.steer
      pump=x.pump
    }
    race.advance(.1,x)
  }
  assert.ok(race.finished)
  return cues
}
const events=[...career.slice(0,3),styleEvents[10]]
const plans=events.map(plan)
const b=await launch()
const p=await prep(b,1440,900)
const record={browser:b.version(),offline:true,checks:[],rides:[],requests:[],errors:p.errors}
const click=selector=>p.locator(selector).click()
const wait=mode=>p.waitForSelector('body[data-screen="'+mode+'"]',{timeout:30000})
const held=new Set()
async function key(code,on){
  if(held.has(code)===on)return
  if(on){
    await p.keyboard.down(code)
    held.add(code)
  } else {
    await p.keyboard.up(code)
    held.delete(code)
  }
}
async function play(index){
  const event=events[index],cues=plans[index]
  await wait('ride')
  const start=performance.now()
  let actions=0,jumps=0,spins=0,whips=0
  await key('KeyW',true)
  for(const cue of cues){
    const state=await p.waitForFunction(m=>{
      const result=document.body.dataset.screen==='finish'
      return result?'done':parseInt(document.getElementById('meters').innerText,10)>=m?'ride':false
    },cue.m,{timeout:38000})
    const result=await state.jsonValue()
    await state.dispose()
    if(result==='done')break
    await key('KeyA',cue.steer<0)
    await key('KeyD',cue.steer>0)
    await key('ShiftLeft',cue.trick===2||cue.pump)
    if(cue.jump){await p.keyboard.press('Space');jumps++}
    if(cue.trick){
      await p.keyboard.press('KeyZ')
      if(cue.trick===2)spins++
      else whips++
      await key('ShiftLeft',cue.pump)
    }
    actions++
  }
  await wait('finish')
  for(const code of held)await key(code,false)
  const row={title:event.title,actions,jumps,spins,whips,wall:+((performance.now()-start)/1000).toFixed(2),
    ...await p.evaluate(()=>{
      const text=id=>document.getElementById(id).innerText
      return {medal:text('medal'),stars:document.querySelectorAll('#medal .lit').length,
        timeOrPoints:text('result'),flags:text('finalGate'),penalties:text('penalties'),next:text('advance')}
    })}
  record.rides.push(row)
  console.log(row)
  await p.screenshot({path:out+'/result-'+index+'.jpg',quality:90})
  assert.ok(row.stars>=1&&row.medal.includes(event.title),event.title)
  if(index<3)assert.equal(row.next,'下一关')
  else assert.ok(parseInt(row.timeOrPoints,10)>=event.bronze&&spins>0&&whips>0)
}
try {
  p.on('request',r=>{if(/^https?:/.test(r.url()))record.requests.push(r.url())})
  await p.context().setOffline(true)
  await p.goto(url)
  await wait('ready')
  assert.equal(await p.evaluate(()=>typeof window.ridge),'undefined')
  record.checks.push('Public standalone file, no QA hooks')
  await click('#go')
  await play(0)
  for(const i of [1,2]){
    await click('#advance')
    await play(i)
  }
  await click('#toStart')
  await wait('ready')
  assert.equal(await p.locator('#startName').innerText(),career[3].title)
  record.checks.push('First full trail clears and unlocks the next route')
  await click('#campNav [data-do=trial]')
  for(const name of ['world-2','route-10','style','ride'])await click('[data-do="'+name+'"]:visible')
  await play(3)
  record.checks.push('Score from Shift, Space and Z on a separate full trail')
  await p.reload()
  await wait('ready')
  assert.equal(await p.locator('#startName').innerText(),career[3].title)
  record.checks.push('Reload resumes at the second route')
  assert.deepEqual(record.errors,[])
  assert.deepEqual(record.requests,[])
  record.passed=true
}finally{
  await b.close()
  await writeFile(out+'/keyboard.json',JSON.stringify(record,null,2)+'\n')
}
