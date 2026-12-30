import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {makeRidge} from '../src/world/land.js'
import {createBoulders} from '../src/world/boulders.js'

function visit(){
  const scene=new T.Scene()
  const terrain=makeRidge(scene,{},'high')
  const rocks=createBoulders(scene,{},'high',{shade(){}})
  return s=>{
    terrain.update({s})
    rocks.update({s})
    return scene
  }
}
function visible(scene){
  const signature=new Map()
  for(const mesh of scene.children){
    if(!mesh.visible)continue
    const g=mesh.geometry
    const h=createHash('sha256')
    for(const attribute of [g.index,...Object.values(g.attributes)])if(attribute){
       const {array}=attribute
       h.update(new Uint8Array(array.buffer,array.byteOffset,array.byteLength))
    }
    h.update(JSON.stringify([mesh.receiveShadow,mesh.castShadow,g.boundingSphere]))
    assert.equal(signature.has(mesh.name),false,mesh.name)
    signature.set(mesh.name,h.digest('hex'))
  }
  return signature
}

test('A partial rock or land tile never enters view, even across a crash, seek or immediate restart',()=>{
  const continuous=visit(),discontinuous=visit()
  const at=[1,54.99,55,109.5,110.5,513.02,494,495,711,1600,0,518,516,404,5]
  let last=0
  for(const s of at){
    if(s>last)for(let p=last+.45;p<s;p+=.45)continuous(p)
    const a=visible(continuous(s)),b=visible(discontinuous(s))
    assert.ok(a.size&&[...a.keys()].some(n=>n.startsWith('Rockfall ')))
    assert.deepEqual(a,b,'visible objects at '+s)
    last=s
  }
})

test('Ridge surfaces have stable topology and correctly sized indices at each detail level',()=>{
  for(const quality of ['high','medium','low']){
    const scene=new T.Scene()
    const land=makeRidge(scene,{},quality)
    const buffers=new Set()
    for(const s of [0,34,513.1,799,1452,1600,0]){
      land.update({s})
      for(const {geometry:g} of scene.children){
        if(buffers.has(g.index))continue
        buffers.add(g.index)
        const n=g.attributes.position.count
        assert.ok(n>0&&g.index.count%3===0)
        assert.ok(g.index.array.every(i=>i>=0&&i<n))
        assert.equal(g.attributes.normal.count,n)
      }
    }
    assert.equal(buffers.size,2)
  }
})
