import {launch,prep} from './browser.mjs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const b=await launch()
try{
 const p=await prep(b,1366,820)
 const requestNames=[]
 p.on('request',r=>{if(r.url().startsWith('http'))requestNames.push(r.url())})
 await p.context().setOffline(true)
 const url=pathToFileURL(resolve('deliverables/Cloudbreak.html')).href
 await p.goto(url+'?qa')
 await p.waitForFunction(()=>window.ridge||!document.getElementById('retry').hidden)
 assert.equal(await p.locator('body').getAttribute('data-screen'),'ready')
 await p.screenshot({path:'qa/shots/offline-start.jpg',quality:93})
 await p.keyboard.press('Enter')
 await p.waitForFunction(()=>ridge.race.s>15)
 await p.keyboard.press('Space');await p.waitForFunction(()=>ridge.race.air>.3)
 await p.waitForFunction(()=>ridge.race.grounded)
 await p.keyboard.press('p')
 const res=await p.evaluate(()=>ridge.read())
 await p.click('#home')
 assert.equal(res.mode,'paused');assert.equal(p.errors.length,0);assert.equal(requestNames.length,0)
 console.log('offline',res,'http requests',requestNames.length,'browser errors',p.errors.length)
}finally{await b.close()}
