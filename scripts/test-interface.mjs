// Additional release checks for boot failure recovery, readable artwork,
// keyboard navigation and persistent camera choices on the production bundle.
import {launch} from './browser.mjs'
import {rideLine} from './line-check.mjs'
import {clamp,smooth} from '../src/math.js'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'

const out=process.env.TRACE_DIR||'work/interface'
const site=new URL(process.env.SITE||'http://127.0.0.1:4174/')
await mkdir(out,{recursive:true})
const browser=await launch()
const report={browser:browser.version(),checks:[],errors:[]}
const pass=msg=>{console.log('PASS',msg);report.checks.push(msg)}
async function page(w=1280,h=720){
  const p=await browser.newPage({viewport:{width:w,height:h},serviceWorkers:'block',hasTouch:w<770,isMobile:w<770})
  p.setDefaultTimeout(35000)
  p.on('pageerror',e=>report.errors.push(e.message))
  return p
}
async function layout(p,selectors){
  const failures=await p.evaluate(list=>{
    const errors=[]
    const boxes=[]
    for(const selector of list){
      const el=document.querySelector(selector)
      if(!el?.checkVisibility())continue
      const r=el.getBoundingClientRect()
      if(r.top< -2||r.left< -2||r.bottom>innerHeight+2||r.right>innerWidth+2)errors.push('outside '+selector)
      for(const [other,b] of boxes){
        if(Math.min(r.right,b.right)>Math.max(r.left,b.left)+3 && Math.min(r.bottom,b.bottom)>Math.max(r.top,b.top)+3)
          errors.push('overlap '+selector+' '+other)
      }
      boxes.push([selector,r])
    }
    return errors
  },selectors)
  assert.deepEqual(failures,[],JSON.stringify([p.viewportSize(),failures]))
}
try{
  for(const [kind,pattern,width,height] of [
    ['entry',/\/assets\/index-.*\.js$/,320,568],
    ['theme',/\/assets\/style-.*\.css$/,568,320],
    ['engine',/\/assets\/engine-.*\.js$/,1440,900],
    ['texture',/\/ground\/turf\.webp$/,320,568]
  ]){
    const p=await page(width,height)
    let intercepted=false
    await p.route(pattern,r=>{intercepted=true;return r.abort()})
    await p.goto(site.href,{waitUntil:'commit'})
    await p.waitForSelector('#retry')
    assert.ok(intercepted)
    for(const [w,h] of [[width,height],[568,320],[320,568],[390,844],[844,390]]){
      await p.setViewportSize({width:w,height:h})
      await layout(p,['.launch-title','#loadingTitle','#retry','#reduced','#loadTip'])
      if(w===width&&h===height)await p.screenshot({path:out+'/'+kind+'-error.jpg'})
    }
    await p.unroute(pattern)
    await p.click(kind==='texture'?'#reduced':'#retry')
    await p.waitForSelector('#go')
    if(kind==='texture')assert.equal(new URL(p.url()).searchParams.get('q'),'low')
    pass(kind+' failure offers a working retry')
    await p.context().close()
  }
  {
    const p=await page()
    let resume
    const wait=new Promise(resolve=>resume=resolve)
    await p.route(/\/assets\/index-.*\.js$/,async r=>{await wait;await r.continue()})
    await p.goto(site.href,{waitUntil:'commit'})
    await p.waitForSelector('#launchArt')
    await p.evaluate(()=>document.querySelector('#launchArt').decode())
    for(const [width,height] of [[2560,720],[2160,900],[1440,900],[1024,1024],[820,1180],[540,540],[320,568],[568,320],[390,844]]){
      await p.setViewportSize({width,height})
      await layout(p,['.launch-title','.load-info','#loadTip'])
      await p.screenshot({path:out+'/launch-'+width+'.jpg',quality:90})
    }
    resume()
    await p.waitForSelector('#go')
    pass('first paint with a blocked entry module on nine aspect ratios')
    await p.context().close()
  }
  const p=await page()
  site.search='?qa&tour&manual&q=medium'
  await p.addInitScript({content:`{
    const clamp=${clamp},smooth=${smooth},drive=${rideLine}
    window.complete=()=>{
      for(let i=0;i<8000&&ridge.race.active;i++){
        ridge.step(1/30,drive(ridge.race,true,ridge.event.rule),false)
      }
    }
  }`})
  await p.route(/\/ui\/ridge\.webp$/,r=>r.abort())
  await p.goto(site.href)
  await p.waitForSelector('#go')
  assert.ok(await p.getAttribute('#launchArt','hidden')!==null)
  pass('optional cover art does not block a ride')
  const button=id=>p.locator('[data-do="'+id+'"]:visible').click()
  const race=async()=>{await p.waitForSelector('#pause');await p.evaluate(()=>ridge.step(1/30,{},true))}
  const finish=async()=>{
    await p.evaluate(()=>window.complete())
    await p.waitForSelector('#toStart')
    await p.click('#toStart')
    await p.waitForSelector('#go')
  }
  await button('trial')
  await button('free')
  await p.focus('.condition button[aria-checked=true]')
  const previous=await p.inputValue('#weather')
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('ArrowRight')
  assert.notEqual(await p.inputValue('#weather'),previous)
  assert.ok(await p.evaluate(()=>document.activeElement.matches('.condition [aria-checked=true]')))
  pass('weather remains keyboard-navigable after a re-render')
  await button('time')
  await button('camera-chase')
  await button('ride')
  await race()
  assert.ok(await p.evaluate(()=>ridge.frame.external))
  await finish()
  await button('challenge')
  await button('camera-first')
  await button('ride')
  await race()
  assert.ok(await p.evaluate(()=>!ridge.frame.external))
  await p.click('#pause')
  await p.click('#help')
  assert.equal(await p.inputValue('#viewMode'),'first')
  await p.click('#ok')
  await p.click('#continue')
  await finish()
  pass('camera selection survives the transition from time trial to challenge and pause')
  await button('profile')
  await p.click('.choices-open')
  const count=await p.locator('#recordList button').count()
  assert.ok(count>=2)
  const start=await p.inputValue('#recordSelect')
  await p.keyboard.press('ArrowDown')
  assert.ok(await p.isVisible('#recordList'))
  await p.keyboard.press('Escape')
  assert.equal(await p.inputValue('#recordSelect'),start)
  assert.ok(await p.isVisible('.choices-open'))
  await p.click('.choices-open')
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('Enter')
  assert.notEqual(await p.inputValue('#recordSelect'),start)
  assert.ok(!await p.isVisible('#recordList'))
  pass('record list supports arrow navigation, cancel and confirmation')
  await p.context().close()
  for(const [file,size,alpha] of [['summit-apple-180',180,false],['summit-192',192,true],['summit-512',512,true],['summit-maskable-512',512,false]]){
    const res=await fetch(new URL('install/'+file+'.png',site))
    const png=sharp(Buffer.from(await res.arrayBuffer()))
    const meta=await png.metadata()
    assert.deepEqual([meta.width,meta.height,meta.hasAlpha],[size,size,alpha])
    const pixels=await png.ensureAlpha().raw().toBuffer()
    assert.ok(alpha?pixels[3]<5:pixels[3]===255)
    for(let i=3;i<pixels.length;i+=4){
      if(!alpha)assert.equal(pixels[i],255)
    }
  }
  pass('transparent desktop corners and opaque Apple and maskable icons')
  assert.deepEqual(report.errors,[])
  report.passed=true
}finally{
  await browser.close()
  await writeFile(out+'/interface.json',JSON.stringify(report,null,2))
}
