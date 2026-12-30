// Optional rebuild of the 8-bit environment. Start the Vite development site first.
import sharp from 'sharp'
import {launch,prep} from './browser.mjs'
import assert from 'node:assert/strict'
const b=await launch()
try{
  const p=await prep(b,480,320)
  await p.goto((process.env.DEV_SITE||'http://127.0.0.1:5173/')+'qa/art/prefilter.html')
  await p.waitForFunction(()=>window.bakeEnvironment)
  const {width,height,peak,data}=await p.evaluate(()=>bakeEnvironment())
  assert.equal(width,384);assert.equal(height,512)
  assert.ok(peak>2&&peak<6)
  const raw=Buffer.from(data,'base64')
  const dest=process.argv[2]||'public/assets/sky/valley-ldr.webp'
  const meta=await sharp(raw,{raw:{width,height,channels:3}}).webp({lossless:true,effort:6}).toFile(dest)
  const output=await sharp(dest).raw().toBuffer()
  assert.ok(output.equals(raw))
  console.log('CubeUV',width,height,peak,dest,meta.size)
}finally{await b.close()}
