// End-to-end coverage with accelerated simulation. UI decisions use visible
// buttons and progress is written by the game. Only the recorded inputs /
// elapsed deltas go through the QA bridge. No save, pose or score injection.
import assert from 'node:assert/strict'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {launch,prep,hardware} from './browser.mjs'
import {career,challenges} from '../src/game/events.js'
import {bikes} from '../src/game/garage.js'
import {routes} from '../src/world/routes.js'
import {rideLine} from './line-check.mjs'
import {clamp,smooth} from '../src/math.js'

const dir=process.env.TRACE_DIR||'work/tour/journey'
await mkdir(dir,{recursive:true})
const site=new URL(process.env.SITE||'http://127.0.0.1:4174/')
site.search='?qa&tour&manual&persist&q='+(process.env.GRADE||'high')
const b=await launch()
const p=await prep(b,1280,768)
const report={browser:b.version(),quality:site.searchParams.get('q'),rides:[],checks:[],errors:p.errors}
const snap=name=>p.screenshot({path:dir+'/'+name+'.jpg',quality:92})
const check=(value,message)=>{
  assert.ok(value,message)
  report.checks.push(message)
  console.log('PASS',message)
}
const click=selector=>p.locator(selector).click({timeout:5000})
const button=name=>click('[data-do="'+name+'"]:visible')
const ready=mode=>p.waitForFunction(mode=>window.ridge?.actions.screen()===mode,mode,{timeout:12000})
const save=()=>p.evaluate(()=>ridge.profile.data)
const start=async action=>{await action;await ready('ride')}
const menu=async action=>{await action;await ready('menu')}
const home=async action=>{await action;await ready('ready')}
const run=async (method='line')=>{
  await ready('ride')
  const row=await p.evaluate(method=>{
    const {race:r,step,stage,event}=ridge
    let ticks=0
    while(r.active&&ticks<30*260) {
      const input=method==='fall'?{pedal:1,steer:1}:method==='idle'?{}:
        testRider(r,event.rule!=='outer',event.rule)
      step(1/30,input,ticks%420===0)
      if(!Number.isFinite(r.s+r.u+r.height+r.speed+ridge.frame.camY))throw Error('non-finite pose')
      ticks++
    }
    ridge.redraw()
    const gl=stage.renderer.getContext()
    if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL error')
    const {geometries,textures}=stage.renderer.info.memory
    return {method,key:event.key,mode:event.mode,rule:event.rule,weather:event.weather,
      bike:r.bike?.id,order:event.order,title:event.title,length:Math.round(r.distance),
      total:+r.total.toFixed(3),points:r.points,tricks:r.tricks,cleared:r.cleared,flags:r.course.GATES.length,crashes:r.crashes,
      penalty:r.penalty,finished:r.finished,eliminated:r.eliminated,stars:ridge.profile.data.stars[event.key],
      grade:document.querySelectorAll('#medal .lit').length,
      next:document.querySelector('#advance').textContent,geometries,textures}
  },method)
  report.rides.push(row)
  assert.equal(row.finished,true,JSON.stringify(row))
  await ready('finish')
  await p.locator('#finishPanel').waitFor({state:'visible'})
  return row
}
try {
  await p.addInitScript({content:`{const clamp=${clamp},smooth=${smooth};window.testRider=${rideLine}}`})
  await p.goto(site.href)
  await ready('ready')
  await hardware(p)
  await menu(button('career'))
  await button('world-3')
  await button('slot-2')
  check(await p.locator('[data-do=recommended]').isVisible()&&!(await p.locator('[data-do=ride]').count()),'locked stages cannot launch')
  await button('recommended')
  await start(button('ride'))
  for(const [i,e] of career.entries()){
    const row=await run()
    assert.equal(row.order,i)
    assert.equal(row.key,e.key)
    assert.equal(row.stars,3,JSON.stringify(row))
    assert.equal(row.grade,3)
    if(i===0) {
      await click('#watch')
      await ready('replay')
      await click('#cameraReplay')
      await click('#highlight')
      await click('#exitReplay')
      await ready('finish')
      await start(click('#practice'))
      const practice=await run()
      check(practice.mode==='practice'&&(await save()).stats.rides===1,'replay and segment practice preserve career totals')
      await start(click('#advance'))
      check(await p.evaluate(()=>ridge.ghost&&ridge.ghost.duration>0),'personal ghost available on immediate restart')
      await run()
    }
    if([11,23,35,47].includes(i)) {
      await p.evaluate(()=>Promise.all(document.querySelector('#ceremony').getAnimations({subtree:true}).map(anim=>anim.finished)))
      await snap('final-'+e.route.world)
      check(row.grade===3,'chapter '+(e.route.world+1)+' complete via ordinary next-stage selection')
    }
    if(i<career.length-1)await start(click('#advance'))
  }
  await menu(click('#advance'))
  const final=await save()
  check(Object.values(final.stars).reduce((a,v)=>a+v,0)===144,'144 career stars, all 48 objectives')
  await menu(button('challenge'))
  await button('world-0')
  await start(button('ride'))
  const loss=await run('idle')
  check(loss.grade===0&&!loss.stars&&!Object.keys((await save()).boards).some(id=>id.startsWith(loss.key)),'failed clean ride grants no record or stars')
  await start(click('#restart'))
  for(const [i,e] of challenges.entries()){
    const row=await run()
    assert.equal(row.key,e.key)
    assert.equal(row.stars,3,JSON.stringify(row))
    if(i<challenges.length-1)await start(click('#advance'))
  }
  check(Object.keys((await save()).stars).length===80,'32 special challenges, including a retry')
  await menu(click('#advance'))
  await button('daily')
  await start(button('ride'))
  const daily=await run()
  await menu(click('#advance'))
  check(daily.mode==='daily'&&await p.locator('[data-do=daily][aria-pressed=true]').isVisible(),'daily course and return selection')
  await button('trial')
  for(const [i,route] of routes.entries()){
    await button('world-'+route.world)
    await button('route-'+i)
    await click('.to-garage')
    const bike=bikes[i%bikes.length].id
    await button('frame-'+bike)
    await click('button[data-part=tires][data-index="'+route.world+'"]')
    await button('garage-appearance')
    await button('paint-3')
    await button('garage-rider')
    await button('kit-2')
    const setup=(await save()).setups[bike]
    assert.deepEqual([setup.tires,setup.paint,setup.kit],[route.world,3,2])
    if(i===5){
      await start(button('test'))
      const test=await run()
      check(test.mode==='free'&&test.key==='test-creek'&&test.weather==='rain','garage test ride uses the last selected course and climate')
      await menu(click('#advance'))
      check(await p.evaluate(()=>ridge.hub.page==='garage'),'test ride returns to the selected setup')
    }
    await button('fitted')
    await start(button('ride'))
    const row=await run()
    assert.equal(row.bike,bike)
    assert.equal(row.mode,'trial')
    assert.equal(row.key,'trial-'+route.id+'-0')
    assert.ok(row.grade>0)
    await menu(click('#advance'))
  }
  check((await save()).ridden.length===5,'16 time trials with all five frames, tires and earned equipment')
  await button('style')
  await click('.to-garage')
  await button('frame-free')
  await button('stock')
  await button('fitted')
  for(const [i,route] of routes.entries()){
    await button('world-'+route.world)
    await button('route-'+i)
    await start(button('ride'))
    const row=await run()
    assert.equal(row.mode,'style')
    assert.equal(row.grade,3,JSON.stringify(row))
    assert.ok(row.tricks>0&&row.points>0)
    assert.equal(row.stars,3)
    assert.equal(await p.locator('#result').textContent(),row.points+' 分')
    if(i===10){
      await click('#watch')
      await ready('replay')
      await p.evaluate(()=>{
        for(let i=0;i<210;i++){
          const s=ridge.tape.sample(i/30)
          if(s.stunt&&s.spin>.31&&s.spin<.38){ridge.replay.draw(i/30);break}
        }
      })
      check(await p.evaluate(()=>ridge.frame.external&&['spin','reverse'].includes(ridge.frame.trick)),'freestyle replay shows the recorded rotation')
      await snap('freestyle')
      await click('#exitReplay')
      await ready('finish')
    }
    await menu(click('#advance'))
    assert.ok(await p.locator('[data-do=style][aria-pressed=true]').isVisible())
  }
  check(Object.keys((await save()).stars).length===96,'16 scored freestyle runs and return selection')
  const boardCount=Object.keys((await save()).boards).length
  await button('free')
  for(const [i,weather] of ['clear','mist','rain','dusk','night','snow'].entries()){
    await button('world-'+(i%4))
    await click('.condition button[value="'+weather+'"]')
    await start(button('ride'))
    const row=await run('idle')
    assert.equal(row.weather,weather)
    assert.equal(row.mode,'free')
    assert.equal(row.penalty,0)
    await menu(click('#advance'))
  }
  check(boardCount===Object.keys((await save()).boards).length,'all six free-ride climates are unranked and penalty-free')
  await button('world-0')
  await start(button('classic'))
  const classic=await run()
  check(classic.mode==='classic'&&classic.flags===10&&!classic.bike,'legacy start from time trials')
  await menu(click('#advance'))
  await button('expedition')
  await button('embark')
  for(let leg=0;leg<4;leg++){
    const before=(await save()).expedition
    const risk=leg%2
    await start(button('path-'+risk))
    const row=await run()
    const prize=(await save()).expedition
    assert.equal(prize.leg,leg+1)
    assert.equal(prize.score,before.score+row.length*(1+risk)+row.cleared*50)
    assert.equal(prize.reward,true)
    await menu(click('#advance'))
    await button('supply-'+['grip','drive','travel','grip'][leg])
  }
  check((await save()).longest===4,'four expedition legs including double mileage and supplies')
  await start(button('path-0'))
  const terminal=await run('fall')
  check(terminal.eliminated&&!(await save()).expedition,'final failed rescue retires the expedition')
  await menu(click('#advance'))
  await button('profile')
  check(await p.locator('.badge-slot .claimed').count()===4,'four chapter badges earned')
  await snap('profile-completed')
  const [download]=await Promise.all([p.waitForEvent('download'),button('export')])
  const path=await download.path()
  const exported=JSON.parse(await readFile(path,'utf8'))
  assert.deepEqual(exported,await save())
  await p.reload()
  await ready('ready')
  // Rehydration normalizes object property order. Compare keys and values,
  // retaining the ordering of every list of results and all split times.
  const restored=await save()
  await writeFile(dir+'/reload.json',JSON.stringify({exported,restored},null,2))
  assert.deepEqual(restored,exported)
  check(true,'complete archive survives reload')
  await menu(button('profile'))
  const count=await p.locator('#ranking li').count()
  check(count>=1&&count<=5,'ranked local records are visible')
  const archived=Object.keys(restored.boards).find(k=>k.startsWith('style-mirage-'))
  await click('.archive-select .choices-open')
  await click('#recordList button[value="'+archived+'"]')
  await button('archive')
  await ready('replay')
  await p.evaluate(()=>ridge.replay.draw(5.1))
  check(await p.evaluate(()=>ridge.race.bike.id==='free'&&ridge.event.mode==='style'&&ridge.frame.external&&ridge.replay.at>5),'personal-best playback reopens the original rider and event')
  await snap('archive')
  await menu(click('#exitReplay'))
  assert.equal(await p.locator('#recordSelect').inputValue(),archived)
  await start(button('rematch'))
  check(await p.evaluate(()=>ridge.race.assist==='standard'&&ridge.event.mode==='style'&&ridge.ghost.duration>40),'rematch restores the same score group and loads the correct ghost')
  await click('#pause')
  await home(click('#home'))
  await menu(button('profile'))
  assert.deepEqual(await save(),exported)
  await p.locator('#loadProfile').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')})
  await p.getByText(/无法读取存档/).waitFor()
  assert.deepEqual(await save(),exported)
  await p.locator('#loadProfile').setInputFiles(path)
  await p.getByText('存档已合并').waitFor()
  const merged=await save()
  assert.deepEqual(merged,exported)
  check(true,'download, reject malformed file, idempotent re-import')
  const maxTextures=Math.max(...report.rides.map(r=>r.textures))
  const maxModels=Math.max(...report.rides.map(r=>r.geometries))
  report.maxima={maxTextures,maxModels}
  check(maxTextures<75&&maxModels<830,'bounded active graphics resources after repeated route changes')
  await p.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('disabled','SecurityError')}}))
  await p.reload()
  await ready('ready')
  await start(click('#go'))
  await run()
  check(await p.evaluate(()=>!ridge.profile.saved&&ridge.profile.data.stats.rides===1),'no storage support leaves progress in memory')
  check(!p.errors.length,'no browser errors')
  console.log(report.maxima,report.rides.length,'rides')
} catch(e){
  await snap('error').catch(()=>{})
  console.error('last run',report.rides.at(-1))
  throw e
} finally {
  await writeFile(dir+'/journey.json',JSON.stringify(report,null,2)+'\n')
  await b.close()
}
