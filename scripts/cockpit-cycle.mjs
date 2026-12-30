// First descent, no input. This isolates foreground motion at 16 matching
// timestamp samples while advancing the game simulation at 120 Hz.
import {launch,prep} from './browser.mjs'
import {Race} from '../src/sim/race.js'
import {followCamera} from '../src/sim/camera.js'
import sharp from 'sharp'
const b=await launch()
const tab=await prep(b,480,480)
try {
  await tab.goto('http://127.0.0.1:5173/qa/art/cockpit.html')
  await tab.waitForFunction(()=>window.ready)
  const turns=[], readings=[]
  const race=new Race(), camera=followCamera()
  race.start()
  let step=0
  for (const target of [0,24,63,103,144,197,215,224,231,240,247,257,267,302,332,360]) {
    const states=[]
    while(step<=target*5) {
      const dt=step===0?0:race.advance(1/120)
      states.push({...camera.frame(race,dt,1),aspect:1})
      step++
    }
    const projection=await tab.evaluate(x=>window.runFrames(x),states)
    readings.push(Object.fromEntries(Object.entries({t:target/24, ...projection}).map(([k,v])=>[k,+v.toFixed(3)])))
    const i=turns.length
    const data=await tab.screenshot({clip:{x:0,y:270,width:480,height:210},timeout:8000})
    turns.push({input:data,left:i%4*480,top:Math.floor(i/4)*210})
  }
  console.table(readings)
  function median(key) {
    const values=readings.map(x=>x[key]).sort((a,b)=>a-b)
    return .5*(values[7]+values[8])
  }
  console.log('Square viewport medians', {stemHeight:median('y'),gripSpan:median('span')})
  await sharp({create:{width:1920,height:840,channels:3,background:'#121813'}})
    .composite(turns).jpeg({quality:93}).toFile('qa/art/cockpit-cycle.jpg')
  if(tab.errors.length)throw Error(tab.errors)
}finally{
  await b.close()
}
