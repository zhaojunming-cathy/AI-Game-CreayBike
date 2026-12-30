// No debug hooks. Drive the portable edition in a fresh, network-disabled profile.
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {launch,prep} from './browser.mjs'
const b=await launch()
const res={browser:b.version(),requests:[]}
await mkdir('qa/perf',{recursive:true});await mkdir('qa/shots',{recursive:true})
try{
 const p=await prep(b,1280,800)
 p.on('request',req=>{if(req.url().startsWith('http'))res.requests.push(req.url())})
 await p.context().setOffline(true)
 await p.goto(pathToFileURL(resolve('deliverables/Cloudbreak.html')).href)
 await p.waitForSelector('#go')
 assert.ok(!await p.evaluate(()=>window.ridge))
 const start=performance.now()
 await p.keyboard.down('w')
 await p.waitForSelector('#finishPanel',{timeout:165000})
 res.wall=(performance.now()-start)/1000
 await p.keyboard.up('w')
 res.first=await p.locator('#finishPanel').innerText()
 const getBest=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('cloudbreak.windward-v2')))
 res.stored=await getBest()
 assert.equal(res.stored.splits.length,10)
 assert.ok(res.stored.time>60&&res.stored.time<180)
 await p.screenshot({path:'qa/shots/portable-finish.jpg',quality:93})
 await p.reload()
 await p.click('#go')
 await p.waitForFunction(()=>/领先|落后|持平/.test(document.getElementById('alert').textContent),null,{timeout:35000})
 await p.waitForTimeout(230)
 res.comparison=await p.locator('#alert').textContent()
 await p.screenshot({path:'qa/shots/portable-split.jpg',quality:93})
 await p.keyboard.press('p')
 await p.click('#home')
 res.restored=await getBest()
 assert.deepEqual(res.restored,res.stored)
 res.errors=p.errors
 assert.equal(p.errors.length,0);assert.equal(res.requests.length,0)
 console.log(res)
}finally{
 await writeFile('qa/perf/portable.json',JSON.stringify(res,null,2))
 await b.close()
}
