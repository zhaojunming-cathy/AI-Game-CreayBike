// Use a disposable, non-incognito Chrome profile. This exercises the browser's
// install checks, not just a manifest parser. No access to personal profiles.
import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {mkdtemp,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,extname} from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const out=process.env.TRACE_DIR||'work/pwa/'+(process.env.SITE?'live':'local')
await mkdir(out,{recursive:true})
const sitePath='/AI-Game-CreayBike/'
const report={checks:[],errors:[]}
const pass=description=>{console.log('PASS',description);report.checks.push(description)}
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json',
  '.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.txt':'text/plain'}
const digest=bytes=>'sha256-'+createHash('sha256').update(bytes).digest('base64')

// Mirror Pages under a non-root scope. A broken deployment returns a *200*
// containing stale content, so the integrity check really has to work.
async function serve(){
  const files=new Map()
  for(const file of await readdir('dist',{recursive:true,withFileTypes:true})){
    if(!file.isFile())continue
    const path=join(file.parentPath,file.name)
    files.set(path.slice(5).replaceAll('\\','/'),await readFile(path))
  }
  const html=files.get('index.html'),sw=files.get('sw.js').toString()
  const version=sw.match(/revision='(\w+)'/)[1]
  const newer=html.toString().replace('<html ','<html data-build="second" ')
  const nextWorker=sw.replace(version,'second').replace(digest(html),digest(newer))
  assert.deepEqual(files.get('Cloudbreak.html'),html)
  const manifest=JSON.parse(files.get('manifest.webmanifest'))
  for(const image of [...manifest.icons,...manifest.screenshots]){
    const {width,height}=await sharp(files.get(image.src.slice(2))).metadata()
    assert.equal(image.sizes,width+'x'+height)
  }
  const state={offline:false,broken:false,next:false,version}
  const server=createServer((req,res)=>{
    if(state.offline)return req.socket.destroy()
    const url=new URL(req.url,'http://localhost')
    const path=url.pathname.slice(sitePath.length)||'index.html'
    if(!url.pathname.startsWith(sitePath)||!files.has(path)){res.writeHead(404);res.end();return}
    let data=files.get(path)
    if(state.broken&&path==='THIRD_PARTY_LICENSES.txt')data='Stale response'
    if(state.next&&path==='index.html')data=newer
    if(state.next&&path==='sw.js')data=nextWorker
    res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream','Cache-Control':'no-store'})
    res.end(data)
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  state.url='http://127.0.0.1:'+server.address().port+sitePath
  state.close=()=>{server.closeAllConnections();server.close()}
  return state
}

const host=process.env.SITE?null:await serve()
const root=new URL(process.env.SITE||host.url).href
assert.ok(root.endsWith('/'),'SITE must be the published project root ending in /')
report.root=root
const profile=await mkdtemp(join(tmpdir(),'cloudbreak-web-'))
let ctx
async function open(extra={}){
  const browser=process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:
    existsSync('/Applications/Google Chrome.app')?{channel:'chrome'}:{channel:'chromium'}
  ctx=await chromium.launchPersistentContext(profile,{...browser,headless:true,
    viewport:{width:1280,height:800},args:['--enable-gpu','--no-first-run','--no-default-browser-check'],...extra})
  ctx.setDefaultTimeout(45000)
  report.browser=ctx.browser().version()
  ctx.on('weberror',error=>report.errors.push(error.error().message))
  await ctx.addInitScript(()=>{
    window.addEventListener('beforeinstallprompt',event=>{
      setTimeout(()=>window.installOffer={trusted:event.isTrusted,prevented:event.defaultPrevented})
    })
  })
  return ctx.pages()[0]
}
async function snapshot(page,label){
  if(await page.isVisible('#installPanel')){
    await page.evaluate(async()=>{
      await document.querySelector('#installPanel img').decode()
      const backdrop=new Image()
      backdrop.src='./install/coast.jpg'
      await backdrop.decode()
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    })
  }
  await page.screenshot({path:join(out,label+'.jpg'),quality:92,scale:'css'})
}
const waitState=(p,state='ready')=>p.waitForFunction(value=>document.querySelector('#offlineState')?.dataset.state===value,state)
const save=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('cloudbreak.tour.v1')))
async function visit(p,relative='',selector='#go',offline=false){
  const response=await p.goto(new URL(relative,root).href,{waitUntil:'domcontentloaded',timeout:90000})
  assert.equal(response.status(),200)
  if(offline)assert.ok(response.fromServiceWorker(),relative+' should come from the worker')
  await p.waitForSelector(selector)
  assert.ok(!await p.evaluate(()=>!!window.ridge))
}

async function inspect(p){
  const cdp=await ctx.newCDPSession(p)
  await cdp.send('Page.enable')
  await visit(p)
  await waitState(p)
  const info=await cdp.send('Page.getAppManifest')
  assert.deepEqual(info.errors,[])
  const {installabilityErrors}=await cdp.send('Page.getInstallabilityErrors')
  assert.deepEqual(installabilityErrors,[])
  const {appId}=await cdp.send('Page.getAppId')
  assert.equal(appId,root)
  assert.equal(info.manifest.scope,root)
  assert.equal(info.manifest.startUrl,root)
  assert.equal(info.manifest.display,'kStandalone')
  await p.waitForFunction(()=>window.installOffer?.trusted&&window.installOffer?.prevented)
  const inventory=await p.evaluate(async root=>{
    const prefix='cloudbreak:'+root+':'
    const keys=(await caches.keys()).filter(k=>k.startsWith(prefix))
    const cache=await caches.open(keys[0])
    const entries=await cache.keys()
    return {keys,files:entries.map(r=>r.url),worker:navigator.serviceWorker.controller?.scriptURL}
  },root)
  assert.equal(inventory.worker,root+'sw.js')
  assert.equal(inventory.keys.length,1)
  assert.ok(inventory.files.every(path=>path.startsWith(root)))
  for(const path of ['index.html','assets/sky/bank.webp','assets/sky/bank-mobile.webp','assets/sky/valley.hdr',
    'manifest.webmanifest','install/coast.jpg','install/mirage.jpg','install/summit-apple-180.png']){
    assert.ok(inventory.files.includes(root+path),path)
  }
  report.cache=inventory.keys[0]
  report.entries=inventory.files.length
  pass('Chrome installability, trusted install event, app identity, scope and complete cache')
  await snapshot(p,'camp')
  await p.click('#settings')
  await p.click('#installSettings')
  assert.equal(await p.innerText('#installAction'),'安装游戏')
  await p.keyboard.press('w')
  assert.equal(await p.getAttribute('body','data-screen'),'ready')
  await snapshot(p,'install')
  await p.keyboard.press('Escape')
  assert.ok(await p.isVisible('#helpPanel'))
  assert.ok(await p.locator('#installSettings').evaluate(e=>document.activeElement===e))
  await p.click('#closeHelp')
  await p.click('#campNav [data-do=garage]')
  await p.click('[data-do=frame-enduro]')
  await p.click('[data-do=garage-appearance]')
  await p.click('[data-do=paint-1]')
  await p.click('[data-do=fitted]')
  const stored=await save(p)
  assert.equal(stored.bike,'enduro')
  assert.equal(stored.setups.enduro.paint,1)
  pass('Install dialog keeps keyboard input out of the race and restores focus. Garage saved.')
  return stored
}

async function offlineRestart(stored){
  await ctx.close()
  if(host)host.offline=true
  const p=await open()
  await ctx.setOffline(true)
  await visit(p,'','#go',true)
  await waitState(p)
  assert.deepEqual(await save(p),stored)
  await p.click('#go')
  await p.waitForFunction(()=>parseInt(document.querySelector('#meters').textContent)>25)
  assert.ok(!await p.isVisible('#installGame'))
  await snapshot(p,'offline-ride')
  pass('Cold start after browser restart with no network, garage restored and real-time ride past 25 m')
  await visit(p,'Cloudbreak.html?trail=mirage&mode=style&q=low#jump','#hub [data-do=ride]',true)
  assert.match(await p.innerText('#hub'),/蜃楼飞台/)
  assert.ok(await p.isVisible('[data-do=style][aria-pressed=true]'))
  assert.equal(new URL(p.url()).hash,'#jump')
  await p.click('#hub [data-do=ride]')
  await p.waitForFunction(()=>parseInt(document.querySelector('#meters').textContent)>12)
  await snapshot(p,'offline-mirage')
  await visit(p,'index.html?classic&q=high','#go',true)
  assert.match(await p.innerText('#startChapter'),/经典风岬/)
  await visit(p,'deliverables/Cloudbreak.html?classic#start','#go',true)
  assert.equal(p.url(),root+'?classic#start')
  assert.match(await p.innerText('#startChapter'),/经典风岬/)
  assert.deepEqual(await save(p),stored)
  pass('Offline low/high quality, style race, classic and legacy URLs preserve parameters and save data')
  if(host)host.offline=false
  await ctx.setOffline(false)
  return p
}

async function lifecycle(p,stored){
  const update=()=>p.evaluate(async()=>{
    const reg=await navigator.serviceWorker.getRegistration()
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Worker update timed out')),30000)
      reg.addEventListener('updatefound',()=>{
        const next=reg.installing
        next.addEventListener('statechange',()=>{
          if(['redundant','installed'].includes(next.state)){
            clearTimeout(timer)
            resolve(next.state)
          }
        })
      },{once:true})
      reg.update().catch(reject)
    })
  })
  await p.evaluate(async name=>{
    await caches.open('cloudbreak:https://other.invalid/game/:unrelated')
    await (await caches.open(name)).delete('./THIRD_PARTY_LICENSES.txt')
  },report.cache)
  await visit(p)
  await waitState(p,'failed')
  await p.click('#settings')
  await p.click('#installSettings')
  await p.click('#retryInstall')
  await waitState(p)
  await p.click('#closeInstall')
  await p.click('#closeHelp')
  pass('Deleted cache entries are detected and recover on retry')
  host.broken=host.next=true
  assert.equal(await update(),'redundant')
  assert.equal(await p.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting),false)
  await visit(p)
  assert.equal(await p.getAttribute('html','data-build'),null)
  await waitState(p)
  pass('A stale HTTP 200 blocks the new worker. The previous build still opens.')
  // Let the second tab register the current release before publishing
  // another one. A navigation also checks for updates and may install the
  // replacement before the explicit updatefound listener is attached.
  host.next=host.broken=false
  const other=await ctx.newPage()
  await visit(other)
  await waitState(other)
  await other.click('#go')
  await other.waitForFunction(()=>parseInt(document.querySelector('#meters').textContent)>5)
  const origin=await other.evaluate(()=>performance.timeOrigin)
  host.next=true
  assert.equal(await update(),'installed')
  await p.waitForSelector('#installGame[data-update=true]')
  assert.ok(['ride','paused','fall'].includes(await other.getAttribute('body','data-screen')))
  await p.bringToFront()
  await p.click('#installGame')
  await snapshot(p,'update')
  await Promise.all([p.waitForNavigation(),p.click('#installAction')])
  await p.waitForSelector('#go')
  await waitState(p)
  assert.equal(await p.getAttribute('html','data-build'),'second')
  assert.deepEqual(await save(p),stored)
  assert.equal(await other.evaluate(()=>performance.timeOrigin),origin)
  assert.ok(['ride','paused','fall'].includes(await other.getAttribute('body','data-screen')))
  await other.close()
  const keys=await p.evaluate(()=>caches.keys())
  assert.ok(!keys.includes(report.cache))
  assert.ok(keys.includes('cloudbreak:https://other.invalid/game/:unrelated'))
  pass('User-approved refresh preserves saves, another race and unrelated caches')
}

async function firstFailure(){
  await ctx.close()
  host.broken=true
  host.next=false
  // A fresh non-persistent context has no previously active version.
  const b=await chromium.launch({...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:
    existsSync('/Applications/Google Chrome.app')?{channel:'chrome'}:{channel:'chromium'}),args:['--enable-gpu']})
  try{
    const p=await b.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844},
      userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1'})
    await visit(p)
    await waitState(p,'failed')
    await p.click('#installGame')
    await snapshot(p,'retry')
    host.broken=false
    await p.click('#retryInstall')
    await waitState(p)
    await p.click('#closeInstall')
    await p.context().setOffline(true)
    await visit(p,'?classic','#go',true)
    pass('Failed initial download leaves online play available. Retry enables offline entry.')
    await waitState(p)
    for(const [width,height] of [[320,568],[390,844],[432,936],[568,320],[844,390]]){
      await p.setViewportSize({width,height})
      await p.tap('#installGame')
      await p.waitForSelector('#installPanel[open]')
      assert.match(await p.innerText('#installSteps'),/查看更多/)
      await snapshot(p,'guide-'+width)
      const sizing=await p.evaluate(()=>{
        const dialog=document.querySelector('#installPanel')
        const box=id=>document.getElementById(id).getBoundingClientRect()
        const icon=box('installGame'),title=box('identity')
        return {overlap:icon.x<title.right&&icon.y<title.bottom,
          overflow:dialog.scrollWidth-dialog.clientWidth,below:dialog.scrollHeight-dialog.clientHeight}
      })
      assert.ok(!sizing.overlap&&sizing.overflow<=1&&sizing.below<=1,JSON.stringify({width,...sizing}))
      await p.tap('#closeInstall')
    }
    pass('Five compact touch layouts fit the installation steps without clipping or overlap')
    // Model a cancellation separately from the trusted event tested above.
    await p.evaluate(()=>{
      const event=new Event('beforeinstallprompt',{cancelable:true})
      window.prompts=0
      event.prompt=()=>{window.prompts++}
      event.userChoice=Promise.resolve({outcome:'dismissed'})
      window.dispatchEvent(event)
    })
    await p.tap('#installGame')
    await p.tap('#installGame')
    assert.equal(await p.evaluate(()=>window.prompts),1)
    assert.ok(await p.isVisible('#installPanel'))
    await p.tap('#closeInstall')
    await p.evaluate(()=>window.dispatchEvent(new Event('appinstalled')))
    assert.ok(!await p.isVisible('#installGame'))
    pass('Dismissed offers are single-use and successful installation hides the camp button')
  }finally{await b.close()}
}
try{
  const stored=await inspect(await open())
  const p=await offlineRestart(stored)
  if(host){
    await lifecycle(p,stored)
    await firstFailure()
  }
  assert.deepEqual(report.errors,[])
}finally{
  await ctx?.close()
  host?.close()
  await rm(profile,{recursive:true,force:true})
  await writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n')
}
