import test from 'node:test'
import assert from 'node:assert/strict'
import {routes,wildRoute} from '../src/world/routes.js'
import {selectCourse} from '../src/world/course.js'
import {makeTrail,classic} from '../src/world/trail-model.js'
import {flank} from '../src/world/ranges.js'
import {ridgeEnd} from '../src/world/land.js'
import {dailyEvent,recordedDaily,recordKey,publicSelection} from '../src/game/events.js'

test('distant valleys stay continuous and the last bend cannot fold the terrain',()=>{
  try{
    const deck=routes.slice(1)
    for(let i=0;i<32;i++)deck.push(wildRoute(Math.imul(0x913847,i+1)>>>0,i%4,i%2))
    for(const route of deck){
      const c=makeTrail(route)
      selectCourse(c)
      const end=ridgeEnd(route.length)
      assert.ok(end>=route.length+260&&end%48===0)
      for(let s=0;s<=end;s+=12){
        const p=c.section(s)
        for(const sign of [-1,1]){
          const [x,y]=flank(s,sign,0)
          assert.ok(Math.abs(p.x+sign*p.w*3.6-x)<1e-7)
          assert.ok(Math.abs(c.crossHeight(p,sign*p.w*3.6)-y)<1e-7)
        }
      }
      for(let s=end;s<end+1660;s+=41) {
        const base=c.trackX(s)
        assert.ok(Math.abs(base-c.trackX(route.length))<165,route.id+' excessive runout')
        for(const sign of [-1,1]){
          let prev=base
          for(const d of [0,12,56,93,139,180,211,290,350,420,512,565,720,1170,1600]){
            const [x,y,z]=flank(s,sign,d)
            assert.ok(Number.isFinite(x+y+z))
            assert.ok((x-prev)*sign>0,route.id+' folded valley')
            prev=x
          }
        }
      }
    }
  }finally{selectCourse(classic)}
})

test('previous days reconstruct exactly by date, assist and weather, and reject invented keys',()=>{
  const e=dailyEvent(new Date(2028,1,29,12))
  const key=recordKey(e,'pro')
  assert.deepEqual(recordedDaily(key),e)
  assert.equal(recordedDaily(key.replace('0229','0231')),null)
  assert.equal(recordedDaily(key.replace('pro','bogus')),null)
  assert.equal(recordedDaily(key.replace('daily','trial')),null)
  assert.equal(recordedDaily(''),null)
})

test('field guide links only preselect unlocked non-career modes',()=>{
  assert.equal(publicSelection(new URLSearchParams()),null)
  assert.equal(publicSelection(new URLSearchParams('trail=bogus')),null)
  for(const r of routes){
    for(const mode of ['trial','style','free','career','challenge','expedition']){
      const e=publicSelection(new URLSearchParams({trail:r.id,mode}))
      assert.equal(e.route.id,r.id)
      assert.equal(e.mode,['style','free'].includes(mode)?mode:'trial')
    }
  }
})
