// Play the built pages without contacting a platform or requesting a real ad.
// Even an injected SDK must have no effect in generic and debugging builds.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {mkdir} from 'node:fs/promises'
import {launch,prep} from './browser.mjs'

const browser=await launch()
const dir='work/reward-hosts'
await mkdir(dir,{recursive:true})
async function run(name,base,origin,query,enabled=false,environment='crazygames'){
  const p=await prep(browser,852,393,{hasTouch:true,isMobile:true,serviceWorkers:'block'})
  const outside=[]
  await p.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin===origin){
      const file=url.pathname.slice(1)||'index.html'
      return route.fulfill({path:resolve(base,file)})
    }
    outside.push(url.href)
    if(url.href==='https://sdk.crazygames.com/crazygames-sdk-v3.js'){
      return route.fulfill({contentType:'text/javascript',body:'window.CrazyGames=window.mockSDK'})
    }
    return route.abort()
  })
  await p.addInitScript(({environment,inject})=>{
    window.requests=[]
    window.mockSDK={SDK:{
      environment,async init(){window.requests.push('init')},
      game:{gameplayStart(){window.requests.push('start')},gameplayStop(){window.requests.push('stop')}},
      ad:{requestAd(kind,callbacks){
        window.requests.push(kind)
        window.complete=callbacks.adFinished
        window.cancelAd=callbacks.adError
        callbacks.adStarted()
      }}
    }}
    if(inject)window.CrazyGames=window.mockSDK
  },{environment,inject:!enabled})
  try{
    await p.goto(origin+'/'+query)
    await p.waitForSelector('body[data-screen=ready] #go',{timeout:35000})
    assert.deepEqual(await p.evaluate(()=>window.requests),enabled?['init']:[])
    assert.deepEqual(outside,enabled?['https://sdk.crazygames.com/crazygames-sdk-v3.js']:[])
    if(base==='dist'){
      assert.equal(await p.locator('#edition-open').count(),0)
      assert.equal(await p.evaluate(()=>window.cloudbreakPlatform?.collection),undefined)
    }else{
      await p.screenshot({path:dir+'/'+name+'-camp.jpg'})
      await p.click('#edition-open')
      await p.click('#edition-ember')
      await p.click('#edition-action')
      await p.screenshot({path:dir+'/'+name+'.jpg'})
      assert.equal(await p.locator('#edition-shards').isVisible(),enabled&&environment==='crazygames')
      if(enabled&&environment==='crazygames'){
        assert.deepEqual(await p.evaluate(()=>window.requests),['init'])
        await p.click('#edition-shards')
        await p.keyboard.press('Escape')
        assert.equal(await p.locator('#edition-panel').isVisible(),true)
        await p.evaluate(()=>window.cancelAd())
        assert.equal(await p.locator('#edition-bar').getAttribute('value'),'0')
        await p.click('#edition-shards')
        await p.evaluate(()=>{window.complete();window.complete()})
        await p.waitForSelector('#edition-bar[value="2"]')
        await p.click('#edition-trial')
        await p.evaluate(()=>window.complete())
        await p.waitForSelector('#edition-normal:visible')
        assert.match(await p.locator('#edition-note').textContent(),/试骑/)
      }
      await p.click('#edition-back')
      await p.click('#go')
      await p.waitForSelector('body[data-screen=ride]')
      await p.waitForFunction(()=>window.cloudbreakPlatform.collection.data.trial===null)
      if(enabled&&environment==='crazygames'){
        assert.deepEqual(await p.evaluate(()=>window.requests),['init','rewarded','rewarded','rewarded','start'])
        await p.waitForSelector('#edition-fx:visible')
      }else if(!enabled)assert.deepEqual(await p.evaluate(()=>window.requests),[])
    }
    assert.deepEqual(p.errors,[])
    console.log('passed',name,await p.evaluate(()=>window.requests))
  }catch(error){
    await p.screenshot({path:dir+'/'+name+'-failed.jpg'})
    throw error
  }finally{await p.close()}
}
try{
  await run('web','dist','https://web.test','')
  await run('web-debug','dist','https://web.test','?qa&manual')
  await run('crazy-local','dist-crazygames','http://localhost:4174','')
  await run('crazy-debug','dist-crazygames','https://host.test','?debug')
  await run('crazy-qa','dist-crazygames','https://host.test','?qa&manual')
  await run('crazy-disabled','dist-crazygames','https://host.test','',true,'disabled')
  await run('crazy-live-mock','dist-crazygames','https://host.test','',true)
}finally{await browser.close()}
