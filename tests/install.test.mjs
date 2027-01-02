import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {installGuide} from '../src/pwa/guide.js'
import {publicSelection} from '../src/game/events.js'

test('installation guide accounts for iPad desktop UA, Safari and embedded browsers',()=>{
  const apple={userAgent:'Mozilla/5.0 (Macintosh) Version/18 Safari/605.1.15',platform:'MacIntel'}
  assert.match(installGuide(apple).title,/程序坞/)
  for(const ua of [{...apple,maxTouchPoints:5},{userAgent:'iPhone OS 18 CriOS/135 Safari/605'}]){
    const guide=installGuide(ua)
    assert.match(guide.title,/主屏幕/)
    assert.match(guide.steps.join(''),/分享/)
    assert.equal(guide.separate,true)
  }
  for(const ua of ['Android Chrome/140 MicroMessenger','iPhone MicroMessenger','Android 16; wv)']){
    assert.match(installGuide({userAgent:ua}).steps[0],/浏览器中打开/)
  }
  assert.match(installGuide({userAgent:'Android Chrome/140'}).steps[0],/安装应用/)
  assert.match(installGuide({...apple,userAgent:'Chrome/140 Safari/537.36'}).steps[0],/Chrome/)
})

test('an installation opens the camp and its shortcuts work under a project subdirectory',async()=>{
  const manifest=JSON.parse(await readFile('public/manifest.webmanifest','utf8'))
  const root='https://example.org/games/mtb/'
  const source=new URL('manifest.webmanifest',root)
  assert.equal(manifest.display,'standalone')
  for(const key of ['start_url','scope'])assert.equal(new URL(manifest[key],source).href,root)
  const [race,style,classic]=manifest.shortcuts.map(s=>new URL(s.url,source))
  for(const link of [race,style,classic])assert.equal(link.pathname,new URL(root).pathname)
  assert.equal(publicSelection(race.searchParams).mode,'race')
  assert.equal(publicSelection(race.searchParams).route.id,'windward')
  assert.equal(publicSelection(style.searchParams).mode,'style')
  assert.equal(publicSelection(style.searchParams).route.id,'mirage')
  assert.ok(classic.searchParams.has('classic'))
  for(const resource of [...manifest.icons,...manifest.screenshots]){
    assert.ok(new URL(resource.src,source).href.startsWith(root+'install/'))
  }
  assert.ok(manifest.icons.some(i=>i.purpose==='maskable'&&i.sizes==='512x512'))
  for(const size of [192,512])assert.ok(manifest.icons.some(i=>i.purpose==='any'&&i.sizes===size+'x'+size))
})
