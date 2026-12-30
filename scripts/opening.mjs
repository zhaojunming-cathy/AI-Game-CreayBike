import {launch,prep,hardware} from './browser.mjs'
const base=process.env.SITE||'http://127.0.0.1:4174/'
const b=await launch()
try{
 const p=await prep(b,1536,922)
 await hardware(p)
 await p.goto(base+'?qa',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.ridge)
 const snap=async n=>{
  console.log(n,await p.evaluate(()=>ridge.read()))
  await p.screenshot({path:'qa/shots/'+(process.argv[2]||'07')+'-'+n+'.jpg',quality:93})
 }
 await snap('ready')
 await p.click('#settings');await snap('help');await p.click('#closeHelp')
 await p.click('#go')
 await p.waitForTimeout(600);await snap('start')
 await p.waitForFunction(()=>ridge.race.elapsed>4.11);await snap('hill')
 await p.waitForFunction(()=>ridge.race.elapsed>8.84);await snap('lip')
 await p.waitForFunction(()=>ridge.race.elapsed>9.38);await snap('spin')
 await p.waitForFunction(()=>ridge.race.elapsed>10.13);await snap('land')
 await p.waitForFunction(()=>ridge.race.elapsed>12.5);await snap('run')
 await p.keyboard.press('p');await snap('pause')
 await p.keyboard.press('p');await p.waitForTimeout(200);await p.keyboard.down('a');await p.waitForFunction(()=>ridge.race.mode==='fall');await snap('fall');await p.keyboard.up('a')
 await p.waitForFunction(()=>ridge.race.mode==='ride'&&ridge.race.crashes>0);await snap('resume')
 if(p.errors.length)process.exitCode=1
}finally{await b.close()}
