import {launch,prep} from '../browser.mjs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {LENGTH} from '../../src/world/course.js'
const engine=process.argv[2]||'chrome'
assert.ok(['chrome','webkit','firefox'].includes(engine))
const tag=engine==='chrome'?'review':'review-'+engine
const b=engine==='chrome'?await launch():await (await import('playwright'))[engine].launch({headless:true})
const record=[]
await mkdir('qa/perf',{recursive:true})
await mkdir('qa/shots',{recursive:true})
try{
  for(const [id,width,height,touch] of [['desktop',1440,940,false],['phone',390,844,true],['tiny',320,568,true]]){
    const p=await prep(b,width,height,{hasTouch:touch,isMobile:touch&&engine!=='firefox'})
    p.setDefaultTimeout(14500)
    const remote=[]
    p.on('request',r=>{if(r.url().startsWith('http'))remote.push(r.url())})
    await p.context().setOffline(true)
    await p.goto(pathToFileURL(resolve('deliverables/Review.html')).href)
    const check=async ()=>{
      const out=await p.evaluate(async()=>{
        await Promise.all([document.fonts.ready,...Array.from(document.images,img=>img.id==='enlarged'?null:img.decode())])
        return {scroll:document.documentElement.scrollWidth,viewport:innerWidth,reference:document.getElementById('ref').naturalWidth,game:document.getElementById('real').naturalWidth}
      })
      assert.equal(out.reference,480)
      assert.equal(out.game,1080)
      assert.ok(out.scroll<=out.viewport+1,JSON.stringify(out))
    }
    const snap=label=>p.screenshot({path:'qa/shots/'+tag+'-'+id+'-'+label+'.jpg',quality:92})
    await check()
    await snap('start')
    const moments=p.locator('#moments button')
    assert.equal(await moments.count(),16)
    for(let i=0;i<16;i++){
      await moments.nth(i).click()
      await check()
      assert.ok((await p.locator('#counter').innerText()).startsWith(String(i+1).padStart(2,'0')))
    }
    await p.locator('#pair').click()
    await moments.nth(7).click()
    await p.locator('#target').click()
    assert.equal(await p.locator('.dot:visible').count(),2)
    await p.evaluate(()=>scrollTo(0,0))
    await snap('spin')
    await p.locator('#wipe').click()
    await p.locator('#slider').focus()
    await p.keyboard.press('ArrowLeft')
    assert.equal(await p.locator('#slider').inputValue(),'49')
    await check()
    await p.evaluate(()=>scrollTo(0,0))
    await snap('wipe')
    await p.locator('#xaxis').click()
    assert.ok((await p.locator('#axis').innerText()).includes('左'))
    await p.keyboard.press('ArrowRight');assert.equal(await p.locator('#step').inputValue(),'8')
    await p.locator('#track').evaluate(section=>section.scrollIntoView())
    await snap('track')
    await p.locator('#gallery button').first().click()
    assert.ok(await p.locator('#zoom').isVisible())
    await p.keyboard.press('Escape');assert.ok(!await p.locator('#zoom').isVisible())
    await p.locator('#perf').evaluate(section=>section.scrollIntoView())
    await snap('perf')
    assert.equal(await p.locator('#perfRows tr').count(),6)
    const spill=await p.locator('#perfRows td').evaluateAll(cells=>cells.filter(c=>c.scrollWidth>c.clientWidth+1).map(c=>c.textContent))
    assert.deepEqual(spill,[])
    assert.equal(await p.locator('#strips i').count(),3*75)
    assert.equal(await p.locator('#strips i.chosen').count(),3)
    assert.equal(await p.locator('#localPerf strong').count(),3)
    const worst=await p.locator('#location').inputValue()
    await p.locator('#location').focus()
    await p.keyboard.press('Home')
    assert.match(await p.locator('#zone').innerText(),/0–25 m/)
    await p.keyboard.press('End')
    assert.ok((await p.locator('#zone').innerText()).includes(Math.floor(LENGTH/25)*25+'–'+Math.round(LENGTH)+' m'))
    await p.locator('#strips>div').first().locator('i').nth(25).click()
    assert.match(await p.locator('#zone').innerText(),/625–650 m/)
    await p.locator('#slowest').click()
    assert.equal(await p.locator('#location').inputValue(),worst)
    await p.locator('.stutters').evaluate(section=>section.scrollIntoView({block:'center'}))
    await snap('timing')
    assert.equal(await p.locator('#gallery button').count(),8)
    assert.equal(await p.locator('#iterations>div').count(),6)
    assert.equal(await p.locator('a[href="./Cloudbreak.html?square"]').count(),1)
    await check()
    assert.equal(remote.length,0);assert.equal(p.errors.length,0)
    record.push({id,engine,version:b.version(),width,height,touch,images:16,requests:remote.length,errors:p.errors})
    console.log(id,'all pairs and controls ok')
    await p.close()
  }
}finally{await b.close();await writeFile('qa/perf/'+tag+'.json',JSON.stringify(record,null,2))}
