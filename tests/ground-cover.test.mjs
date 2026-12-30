import {groundCover} from '../src/world/ground-cover.js'
import test from 'node:test'
import assert from 'node:assert/strict'

test('grass shadows cross a tile boundary and survive a full atlas wrap',()=>{
  const maps={},g=groundCover(maps,8,9)
  const {data,width,height}=maps.rootMap.value.image,ppm=height/(8*11)
  const point=(s,x=0)=>data[Math.floor((s+88)*ppm)%height*width+Math.floor(width*.5+x*ppm)]
  g.move(-1,true)
  g.plant({s:-.014,trail:.1},.1,1.15)
  assert.ok(point(-.07)>0&&point(.07)>0)
  assert.equal(point(.07,.67),0)
  g.plant({s:7.996,trail:.2},.68,.79)
  assert.ok(point(7.94,.48)>0&&point(8.04,.48)>0)
  g.commit()
  assert.ok(maps.rootMap.value.version>0)
  // The strip entering the far side is cleared before any spill is stamped.
  // The preceding strip's overlap must survive, including across the wrap.
  for(let head=0;head<=220;head++){
    g.move(head,false)
    const start=(head+8)*8
    if(head)assert.ok(point(start+.03)>0)
    assert.equal(point(start+3),0)
    assert.equal(point(start+8.02),0)
    g.plant({s:start+7.98,trail:-.12},-.12,.82)
    g.plant({s:start+3,trail:0},0,.3)
    assert.ok(point(start+3)>0)
  }
  g.move(0,true)
  assert.ok(data.every(x=>x===0))
})
