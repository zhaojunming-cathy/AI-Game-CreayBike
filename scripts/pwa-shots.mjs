// Rebuild the four web app installation previews from actual rides.
// Run against the production preview before the last build of a release.
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {launch,prep} from './browser.mjs'
import {rideLine} from './line-check.mjs'
import {clamp,smooth} from '../src/math.js'

const out=process.env.OUTPUT||'public/install'
const site=new URL(process.env.SITE||'http://127.0.0.1:4174/')
site.search='?qa&tour&manual&q=high'
await mkdir(out,{recursive:true})
const browser=await launch()
try{
  for(const mobile of [false,true]){
    const p=await prep(browser,mobile?540:1280,mobile?960:720,{hasTouch:mobile,isMobile:mobile})
    await p.addInitScript({content:`{
      const clamp=${clamp},smooth=${smooth},drive=${rideLine}
      window.approach=(position)=>{
        const r=ridge.race
        let steps=0
        while(r.active&&r.s<position&&steps++<2500)ridge.step(1/60,drive(r,true,ridge.event.rule),r.s>=position-12)
        ridge.redraw()
        return [r.s,r.air,r.stunt,r.spin,Boolean(ridge.frame.external)]
      }
    }`})
    await p.goto(site.href)
    await p.waitForSelector('#go')
    const button=key=>p.locator('[data-do="'+key+'"]:visible').click()
    for(const [index,pos,name] of [[0,16,mobile?'coast-touch':'coast'],[10,111,mobile?'mirage':'mirage-wide']]){
      if(index)await button('trial')
      else await p.click('#raceNow')
      await button('world-'+Math.floor(index/4))
      await button('route-'+index)
      await button(index?'style':'series-race')
      await button(index?'camera-chase':'camera-first')
      await button('ride')
      await p.waitForSelector('#pause')
      const [at,air,trick,rotation,chase]=await p.evaluate(n=>window.approach(n),pos)
      console.log(name,{at,air,trick,rotation,chase})
      assert.equal(chase,!!index)
      if(index)assert.ok(air>0&&Math.abs(trick)===2)
      else assert.equal(await p.evaluate(()=>ridge.stage.peloton.team.filter(r=>r.root.visible).length),7)
      await p.waitForTimeout(250)
      await writeFile(out+'/'+name+'.jpg',await p.screenshot({type:'jpeg',quality:91}))
      await p.click('#pause')
      await p.click('#home')
      await p.waitForSelector('#go')
    }
    assert.deepEqual(p.errors,[])
    await p.context().close()
  }
}finally{await browser.close()}
