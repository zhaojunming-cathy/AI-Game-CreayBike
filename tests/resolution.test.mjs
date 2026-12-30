import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolutionController} from '../src/render/resolution.js'

function feed(c,rate,seconds){
  let changes=0
  for(let i=0;i<Math.round(rate*seconds);i++)if(c.sample(1/rate))changes++
  return changes
}
test('One long frame, suspension and occasional missed refreshes keep full resolution',()=>{
  const c=resolutionController()
  feed(c,60,3)
  for(const dt of [0,.097,-1,1,Infinity,NaN])assert.equal(c.sample(dt),false)
  assert.equal(feed(c,57,15),0)
  assert.equal(c.scale,1)
})
test('Sustained load reduces pixel count, with a floor and delayed recovery',()=>{
  const c=resolutionController()
  assert.equal(feed(c,50,4),1)
  assert.ok(c.scale>.87&&c.scale<.95)
  feed(c,28,18)
  assert.equal(c.scale,.68)
  assert.equal(feed(c,60,6),0)
  assert.ok(feed(c,60,9)>0)
  feed(c,60,60)
  assert.equal(c.scale,1)
})
test('After a resize an old sample window cannot reduce the new viewport',()=>{
  const c=resolutionController()
  assert.equal(feed(c,30,3),0)
  c.resized()
  assert.equal(feed(c,60,8),0)
  assert.equal(c.scale,1)
})
