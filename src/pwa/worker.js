// build-pwa.mjs supplies revision and assets. Never touch another game or
// project sharing the same github.io origin.
const scope=self.registration.scope
const prefix='cloudbreak:'+scope+':'
const cacheName=prefix+revision
const url=path=>new URL(path,scope).href
const files=new Map(Object.entries(assets).map(([path,integrity])=>[url(path),integrity]))
const starts=new Set([scope,url('index.html'),url('Cloudbreak.html')])
const legacy=url('deliverables/Cloudbreak.html')
const request=key=>new Request(key,{cache:'no-cache',redirect:'error',integrity:files.get(key)})

self.addEventListener('install',event=>{
  // addAll is atomic. A missing texture or stale HTML on a CDN must never
  // replace the previous complete build, even if the server returns HTTP 200.
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll([...files.keys()].map(request))))
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const old=(await caches.keys()).filter(key=>key.startsWith(prefix)&&key!==cacheName)
    await Promise.all(old.map(key=>caches.delete(key)))
    await self.clients.claim()
  })())
})

async function cached(key){
  const cache=await caches.open(cacheName)
  const hit=await cache.match(key)
  if(hit)return hit
  // Handle storage eviction without storing a bad response or blocking play
  // on devices where quota has run out.
  const response=await fetch(request(key))
  if(response.ok)await cache.put(key,response.clone()).catch(()=>{})
  return response
}
self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET'||req.headers.has('Range')||!req.url.startsWith(scope))return
  let key=req.url
  if(req.mode==='navigate'){
    const path=key.split('?')[0]
    if(starts.has(path))key=url('index.html')
    else if(path===legacy)key=legacy
  }
  if(files.has(key))event.respondWith(cached(key))
})

async function check(repair){
  const cache=await caches.open(cacheName)
  const existing=new Set((await cache.keys()).map(r=>r.url))
  const missing=[...files.keys()].filter(key=>!existing.has(key))
  if(missing.length&&!repair)return false
  if(missing.length)await cache.addAll(missing.map(request))
  return true
}
self.addEventListener('message',event=>{
  if(!event.source?.url?.startsWith(scope))return
  if(event.data==='activate'){
    event.waitUntil(self.skipWaiting())
  }else if(['status','repair'].includes(event.data)&&event.ports[0]){
    event.waitUntil(check(event.data==='repair').catch(()=>false)
      .then(ready=>event.ports[0].postMessage({ready,revision})))
  }
})
