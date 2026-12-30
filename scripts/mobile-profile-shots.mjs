// Compare the two drawing-buffer sizes for the Android frame-interval probe.
// This uses local Chrome with emulated viewport and a fixed input stream.
import {launch,prep} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const site=process.env.SITE||'http://127.0.0.1:4174/'
const browser=await launch()
const times=[144,560,1020,2472] // 60 Hz. All integrations use the same clock.
const w=864,h=327,dw=852,dh=322
const records=[],images=[]
await Promise.all(['qa/history','qa/perf','qa/shots'].map(folder=>mkdir(folder,{recursive:true})))
try{
 for(const factor of [1,.5]){
   const page=await prep(browser,w,h,{isMobile:true,hasTouch:true,deviceScaleFactor:2.625})
   try{
    await page.goto(site+'?qa&manual&q=low')
    await page.waitForFunction(()=>window.ridge)
    await page.tap('#sound')
    await page.evaluate(rate=>{
      ridge.stage.resize(innerWidth,innerHeight,rate)
      window.probeFrame=0
    },1.45*.68*factor)
    await page.tap('#go')
    for(const [index,n] of times.entries()){
      const {png,gl,state}=await page.evaluate(frame=>{
        while(window.probeFrame<frame){
          window.probeFrame++
          const final=window.probeFrame===frame
          ridge.step(1/60,{},final||window.probeFrame%6===0)
        }
        const png=document.getElementById('game').toDataURL('image/png').split(',')[1]
        return {png,gl:ridge.stage.renderer.getContext().getError(),state:ridge.read()}
      },n)
      const {size,calls,triangles,...pose}=state
      assert.equal(gl,0);assert.deepEqual(size,[dw*factor,dh*factor])
      if(factor!==1)assert.deepEqual(records[index].pose,pose)
      const image=Buffer.from(png,'base64')
      const file='qa/shots/probe-'+n+(factor===1?'-standard':'-half')+'.png'
      await writeFile(file,image)
      const picture=await sharp(image).resize(dw,dh,{kernel:'linear'}).png().toBuffer()
      images.push({input:picture,left:factor===1?0:dw+6,top:index*(dh+6)})
      records.push({n,factor,size,gl,calls,triangles,pose})
    }
    assert.deepEqual(page.errors,[])
   }finally{await page.close()}
 }
 const create={width:dw*2+6,height:(dh+6)*times.length-6,background:'#142324',channels:3}
 await sharp({create}).composite(images).jpeg({quality:96,chromaSubsampling:'4:4:4'}).toFile('qa/history/android-buffer.jpg')
 await writeFile('qa/perf/mobile-buffer.json',JSON.stringify({version:browser.version(),viewport:[w,h],records},null,2)+'\n')
 console.log('Checked',times.length,'pairs of buffer sizes at equal simulation positions')
}finally{await browser.close()}
