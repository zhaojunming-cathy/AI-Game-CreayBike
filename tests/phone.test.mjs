import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {servePhone,hosts,qrCode} from '../scripts/phone.mjs'

test('the optional phone launcher prefers Wi-Fi and omits virtual, public and loopback interfaces',async()=>{
 const slot=address=>[{address,internal:false}]
 const n=hosts({lo0:[{address:'127.0.0.1',internal:true}],utun3:slot('10.1.0.20'),docker0:slot('172.16.0.1'),
  ethernet:slot('172.31.10.22'),other:slot('172.32.10.22'),en0:slot('192.168.1.12'),VPN:slot('203.0.113.142')})
 assert.deepEqual(n.map(x=>x.address),['192.168.1.12','172.31.10.22'])
 await assert.rejects(servePhone({host:'0.0.0.0'}))
 await assert.rejects(servePhone({host:'198.51.100.50'}))
})

test('a phone preview serves only the standalone game and closes after use',async()=>{
 const file=Buffer.from('<!doctype html>云脊速降')
 const service=await servePhone({html:file})
 const {url,code}=service
 try{
    assert.ok(code.length>400&&code===qrCode(url))
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/[a-zA-Z\d_-]{12}\/$/)
    const res=await fetch(url)
    assert.equal(res.status,200)
    assert.equal(await res.text(),file.toString())
    assert.equal((await fetch(url,{method:'HEAD'})).status,200)
    assert.equal((await fetch(url,{method:'POST'})).status,405)
    for(const path of ['/','/reference.mp4','../game.js','assets/','/README.md']){
      assert.equal((await fetch(new URL(path,url))).status,404)
    }
 }finally{await service.close()}
 await assert.rejects(fetch(url))
})
