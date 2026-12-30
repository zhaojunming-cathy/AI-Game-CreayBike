// Run with the development server active. Measures an isolated render batch,
// including a linear render target, the film output pass and a readback fence.
import assert from 'node:assert/strict';
import {launch,prep} from './browser.mjs';

const url=process.env.GAME_ORIGIN||'http://127.0.0.1:5173';
const browser=await launch();
try {
  for(const [quality,width,height] of [['high',1440,900],['medium',1280,720],['low',430,932]]){
    const page=await prep(browser,width,height);
    await page.goto(url+'/qa/art/atmosphere.html?isolated&quality='+quality);
    await page.waitForFunction(()=>Boolean(window.atmosphereStudy));
    const shot=async time=>{
      await page.evaluate(t=>window.atmosphereStudy.view(t,0,-14),time);
      return page.screenshot();
    };
    const still=await shot(2);
    assert.ok(!still.equals(await shot(18)),'clouds should move as the clock advances');
    assert.ok(still.equals(await shot(2)),'returning to the same time should reproduce the frame');
    const stats=await page.evaluate(()=>{
      const {gl,view,hdr,elapsed,scene,sky}=window.atmosphereStudy;
      const debug=gl.getExtension('WEBGL_debug_renderer_info');
      const gpu=debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
      const pixel=new Uint8Array(4);
      const flush=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      const {calls,triangles}=view(0);
      const samples=[];
      const frames=20;
      for(let batch=-1;batch<7;batch++){
        const begin=performance.now();
        for(let k=0;k<frames;k++) view(k/60,k*.28,-14+.3*Math.sin(k*.1));
        flush();
        if(batch>=0)samples.push((performance.now()-begin)/frames);
      }
      samples.sort((a,b)=>a-b);
      sky.dispose();
      return {gpu,hdr,elapsed,calls,triangles,batchesMs:samples.map(x=>+x.toFixed(3)),
        medianMs:+samples[3].toFixed(3),glError:gl.getError(),remaining:scene.children.length};
    });
    assert.equal(stats.calls,3);
    assert.equal(stats.glError,0);
    assert.equal(stats.remaining,0);
    assert.deepEqual(page.errors,[]);
    console.log(JSON.stringify({quality,width,height,...stats}));
    await page.close();
  }
  if (process.argv.includes('--capture')) {
    const shots=[['final','high',900,900],['wide','medium',1280,720],['portrait','low',430,932]];
    for (const [label,quality,width,height] of shots) {
      const page=await prep(browser,width,height);
      await page.goto(url+'/qa/terrain.html?q='+quality);
      await page.waitForFunction(()=>window.ready===true);
      for (const s of [0,151,820,1270]) {
        await page.evaluate(distance=>window.gotoRidge(distance),s);
        await page.screenshot({path:`qa/art/atmosphere-${label}-${s}.png`});
      }
      assert.deepEqual(page.errors,[]);
      await page.close();
    }
  }
}finally{
  await browser.close();
}
