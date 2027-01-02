import test from 'node:test'
import assert from 'node:assert/strict'
import {adaptiveQuality,graphicsProfile} from '../src/douyin/quality.js'

const gpu=(maxTextureSize=16384,hdr=true,formats=[4,2])=>({
  capabilities:{maxTextureSize,maxSamples:4},extensions:{has:()=>hdr},
  getContext:()=>({getInternalformatParameter:()=>formats})
})
function stream(q,fps,seconds){
  let changes=0
  for(let i=0;i<fps*seconds;i++)if(q.sample(1/fps))changes++
  return changes
}
function memory(){
  const values=new Map([['cloudbreak.quality','auto']])
  return {getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}
}
const high=graphicsProfile(gpu())

test('Douyin detects WebGL capabilities without assuming a CPU count or requiring native extensions',()=>{
  assert.equal(adaptiveQuality(graphicsProfile(null)).quality,'low')
  assert.equal(adaptiveQuality(graphicsProfile(gpu(4096))).quality,'low')
  assert.equal(adaptiveQuality(graphicsProfile(gpu(8192))).quality,'medium')
  assert.equal(adaptiveQuality(graphicsProfile(gpu(16384,false))).quality,'medium')
  assert.equal(adaptiveQuality(graphicsProfile(gpu(16384,true,[]))).samples,0)
  assert.equal(adaptiveQuality(high).quality,'high')
  assert.equal(adaptiveQuality(high).samples,2)
})
test('Douyin ignores isolated stalls, interrupted windows and stable 30 Hz hosts',()=>{
  const q=adaptiveQuality(high)
  stream(q,60,3)
  for(const dt of [NaN,-2,0,18,.24])assert.equal(q.sample(dt),false)
  stream(q,60,3)
  q.resized()
  stream(q,20,3)
  q.resized()
  stream(q,30,35)
  assert.equal(q.scale,1)
})
test('Douyin drops detail under sustained load and restores it gradually with hysteresis',()=>{
  const q=adaptiveQuality(high)
  stream(q,36,20)
  assert.equal(q.scale,.8)
  assert.equal(q.shadow,1024)
  assert.equal(q.samples,0)
  stream(q,20,6)
  assert.equal(q.scale,.62)
  assert.equal(q.shadow,768)
  assert.ok(q.grassRange<.7)
  assert.equal(stream(q,60,5),0)
  assert.equal(stream(q,60,55),4)
  assert.equal(q.scale,1)
  assert.equal(q.shadow,2048)
  assert.equal(q.samples,2)
  assert.equal(q.grassRange,1)
})
test('Douyin learns a cold-start tier locally without changing manual preferences or exceeding GPU limits',()=>{
  const storage=memory(),start=()=>adaptiveQuality(high,storage)
  stream(start(),18,22)
  assert.equal(start().quality,'medium')
  stream(start(),60,22)
  assert.equal(start().quality,'high')
  assert.equal(adaptiveQuality(graphicsProfile(gpu(4096)),storage).quality,'medium')
  const q=start()
  q.pressure()
  assert.equal(q.scale,.62)
  assert.equal(stream(q,60,42),0)
  assert.equal(start().quality,'medium')
  assert.equal(storage.getItem('cloudbreak.quality'),'auto')
})
