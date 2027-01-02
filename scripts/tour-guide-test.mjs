// Inspect the offline field guide and follow the same links as a player.
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'
import {launch,prep} from './browser.mjs'
import {routes} from '../src/world/routes.js'
import {makeTrail} from '../src/world/trail-model.js'
import {itemsFor} from '../src/sim/course-items.js'
const root=process.env.OUTPUT||'deliverables/Tour'
const url=pathToFileURL(resolve(root,'Cloudbreak-Guide.html')).href
const dir=process.env.TRACE_DIR||'work/tour/guide'
await mkdir(dir,{recursive:true})
const b=await launch()
const p=await prep(b,1440,900)
const report={version:b.version(),widths:[],courses:0,links:[],requests:[],errors:p.errors}
const screenshot=label=>p.screenshot({path:dir+'/'+label+'.jpg',quality:92,fullPage:true})
const click=selector=>p.locator(selector).click()
const btn=(name,id)=>click(`[data-${name}="${id}"]`)
const hit=mode=>p.locator('#ride').getAttribute('href').then(s=>new URL(s,url).searchParams.get('mode')===mode)
const check=async()=>{
  await p.evaluate(async()=>{
    await document.fonts.ready
    await Promise.all(Array.from(document.querySelectorAll('#trails img,#scene'),i=>i.decode()))
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
  })
  const errors=await p.evaluate(()=>{
    const overflow=[]
    if(document.documentElement.scrollWidth>innerWidth)overflow.push('page')
    for(const el of document.querySelectorAll('button,section,.race,aside,nav,output,.stats,dd,.freestyle,h1,h2')){
      if(el.clientWidth>0&&el.scrollWidth>el.clientWidth+3)overflow.push(el.textContent.slice(0,50))
    }
    return overflow
  })
  assert.deepEqual(errors,[])
}
try{
  await p.context().setOffline(true)
  p.on('request',r=>{if(/^https?:/.test(r.url()))report.requests.push(r.url())})
  await p.goto(url)
  await check()
  assert.equal(await p.locator('h1').textContent(),routes[0].name)
  for(const [i,t] of routes.entries()){
    const c=makeTrail(t)
    if(i%4===0)await btn('region',t.world)
    await btn('route',t.id)
    await check()
    assert.equal(await p.locator('h1').textContent(),t.name)
    assert.equal(await p.locator('.race').count(),5)
    const {stations,hurdles,sprints}=itemsFor(c)
    assert.equal(await p.locator('#profile circle').count(),c.GATES.length+c.JUMPS.length+c.bridges.length+c.forks.length+stations.length+hurdles.length+sprints.length+1)
    await btn('kind','feed')
    assert.match(await p.locator('#description').textContent(),/补给/)
    await btn('kind','log')
    assert.match(await p.locator('#description').textContent(),/倒木/)
    assert.equal((await p.locator('#stats dd').allTextContents())[1],Math.round(c.baseY(0)-c.baseY(c.FINISH))+'m')
    await btn('kind','gate')
    await p.locator('#position').focus()
    await p.keyboard.press('End')
    assert.match(await p.locator('#description').textContent(),new RegExp('第 '+c.GATES.length+' 门'))
    await click('#prev')
    assert.match(await p.locator('#description').textContent(),new RegExp('第 '+(c.GATES.length-1)+' 门'))
    assert.equal(await p.locator('[data-kind=fork]').isDisabled(),!c.forks.length)
    for(const mode of ['free','style','trial','race','duel','knockout']){
      await p.selectOption('#mode',mode)
      assert.ok(await hit(mode))
    }
    await btn('kind','all')
    if(i%4===0 || i===10 || i===14)await screenshot(t.id)
    report.courses++
  }
  await click('#after')
  assert.equal(await p.locator('h1').textContent(),routes[0].name)
  await click('#before')
  assert.equal(await p.locator('h1').textContent(),routes.at(-1).name)
  await click('#zoom')
  assert.ok(await p.isVisible('#full img'))
  await p.keyboard.press('Escape')
  await click('#learn')
  assert.ok(await p.isVisible('#controls table'))
  await p.keyboard.press('Escape')
  await btn('route','aurora')
  for(const [width,height] of [[320,568],[390,844],[568,320],[660,800],[800,600],[820,1180],[1024,768],[1280,720],[1920,1080]]){
    await p.setViewportSize({width,height})
    await check()
    await screenshot('w'+width)
    report.widths.push(width)
  }
  for(const [index,mode,button] of [[10,'style','style'],[7,'free','free'],[3,'trial','time'],[0,'race','series-race'],[11,'duel','series-duel'],[15,'knockout','series-knockout']]){
    const r=routes[index]
    await p.goto(url+'#'+r.id)
    await p.waitForFunction(name=>document.querySelector('h1').innerText===name,r.name)
    await p.selectOption('#mode',mode)
    await click('#ride')
    await p.waitForSelector('#hub [data-do=ride]')
    for(const key of [button,'route-'+index]){
      assert.ok(await p.isVisible(`[data-do="${key}"][aria-pressed=true]`))
    }
    assert.ok(!await p.evaluate(()=>window.ridge))
    await click('#hub [data-do=ride]')
    await p.waitForSelector('body[data-screen=ride]')
    await p.waitForFunction(()=>parseInt(document.getElementById('meters').textContent)>10)
    await p.keyboard.press('p')
    await p.waitForSelector('body[data-screen=paused]')
    await screenshot('open-'+r.id)
    report.links.push({id:r.id,mode})
  }
  assert.deepEqual(report.requests,[])
  assert.deepEqual(p.errors,[])
  report.passed=true
  console.log(report)
}finally{
  await b.close()
  await writeFile(dir+'/guide.json',JSON.stringify(report,null,2)+'\n')
}
