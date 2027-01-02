import test from 'node:test'
import assert from 'node:assert/strict'
import {rewardedAds} from '../src/rewards/ads.js'
import {createCollection,editions,editionBike} from '../src/rewards/collection.js'
import {buildBike} from '../src/game/garage.js'

const [arc,ember,aurora]=editions
const profile={bike:'trail',setups:{dh:{tires:2,wheels:2},free:{brakes:1},enduro:{suspension:1}}}
function memory(){
  const store=new Map()
  return {getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
}
function fakeAd(platform,options={}){
  let created=0,shows=0,loads=0
  const close=new Set(),error=new Set()
  const ad={
    onError:fn=>error.add(fn),offError:fn=>error.delete(fn),
    onClose:fn=>close.add(fn),offClose:fn=>close.delete(fn),
    load(){loads++;return Promise.resolve()},
    show(){shows++;return options.failFirst&&shows===1?Promise.reject(Error('not ready')):Promise.resolve()}
  }
  const host={createRewardedVideoAd({adUnitId}){assert.equal(adUnitId,'unit');created++;return ad}}
  const ads=rewardedAds({platform,host,unitId:' unit ',timeout:300,...options})
  return {ads,close,error,counts:()=>[created,shows,loads]}
}

test('default, web, local SDK, debug, missing units and wrong hosts cannot request an ad',async()=>{
  let requests=0
  const host={environment:'local',ad:{requestAd(){requests++}},createRewardedVideoAd(){requests++}}
  for(const settings of [{},{platform:'web',unitId:'valid'},{platform:'douyin',unitId:' '},
    {platform:'wechat'},{platform:'wechat',unitId:'valid',debug:true},{platform:'crazygames'},
    {platform:'douyin',debug:true,simulate:()=>requests++}]){
    const ads=rewardedAds({...settings,host})
    assert.equal(ads.available(),false)
    assert.equal(await ads.play('trial'),'unavailable')
  }
  assert.equal(requests,0)
})
for(const platform of ['douyin','wechat'])test(platform+' only rewards an explicit full view, cleans up and reuses one player',async()=>{
  const {ads,close,error,counts}=fakeAd(platform)
  assert.deepEqual(counts(),[0,0,0])
  let old
  for(const result of [undefined,{isEnded:false},{isEnded:true}]){
    const pending=ads.play('shards')
    assert.equal(await ads.play('trial'),'unavailable')
    assert.equal(close.size,1)
    old?.({isEnded:true})
    old=[...close][0]
    old(result)
    old({isEnded:true})
    assert.equal(await pending,result?.isEnded?'completed':'cancelled')
    assert.equal(close.size+error.size,0)
  }
  const failure=ads.play('trial')
  for(const fn of error)fn(new Error('no fill'))
  assert.equal(await failure,'unavailable')
  assert.equal(error.size+close.size,0)
  assert.deepEqual(counts(),[1,4,0])
})
test('WeChat reloads and retries once, errors and timeout grant nothing',async()=>{
  const t=fakeAd('wechat',{failFirst:true})
  const request=t.ads.play('trial')
  await new Promise(done=>setImmediate(done))
  assert.deepEqual(t.counts(),[1,2,1])
  for(const fn of t.close)fn({isEnded:true})
  assert.equal(await request,'completed')
  const failed=fakeAd('douyin',{failFirst:true})
  assert.equal(await failed.ads.play('trial'),'unavailable')
  const slow=fakeAd('douyin',{timeout:5})
  const late=slow.ads.play('trial')
  const old=[...slow.close][0]
  assert.equal(await late,'timeout')
  old({isEnded:true})
  assert.equal(slow.close.size+slow.error.size,0)
  assert.equal(slow.ads.busy,false)
})
test('CrazyGames requires the live SDK, only adFinished grants and errors release the lock',async()=>{
  let callbacks
  const host={environment:'crazygames',ad:{requestAd(type,events){assert.equal(type,'rewarded');callbacks=events}}}
  const ads=rewardedAds({host,platform:'crazygames'})
  const a=ads.play('trial')
  callbacks.adStarted()
  callbacks.adError()
  callbacks.adFinished()
  assert.equal(await a,'unavailable')
  const b=ads.play('trial')
  callbacks.adStarted()
  callbacks.adFinished()
  callbacks.adFinished()
  assert.equal(await b,'completed')
})
test('limited bikes use the same frame, suspension and performance tuning',()=>{
  for(const item of editions){
    const original=buildBike(item.base,profile.setups[item.base])
    const given=editionBike(item,profile)
    for(const key of Object.keys(original)){
      if(['fitted','gripStyle','color','kit','decal','model','name'].includes(key))continue
      assert.deepEqual(given[key],original[key],item.id+' / '+key)
    }
  }
})
test('finish once, no rewards for aborts, replay, training or free play, automatic next target',()=>{
  const storage=memory(),ads=rewardedAds(),book=createCollection({ads,storage})
  const event={mode:'career'},completed={finished:true}
  assert.equal(book.equip(arc),false)
  for(const e of [{mode:'practice'},{mode:'classic'},{mode:'free'},{recordedBuild:{}}]){
    book.begin(profile,e)
    assert.equal(book.finish(e,completed),undefined)
  }
  assert.equal(book.finish(event,{finished:true,eliminated:true}),undefined)
  assert.equal(book.finish(event,{}),undefined)
  for(let i=1;i<=arc.need;i++){
    book.begin(profile,event)
    assert.equal(book.finish(event,completed).total,i)
    assert.equal(book.finish(event,completed),undefined)
  }
  assert.ok(book.owned(arc))
  assert.equal(book.target(),ember)
  assert.ok(book.track(aurora))
  assert.ok(book.equip(arc))
  assert.ok(book.toggle())
  const next=createCollection({ads,storage})
  assert.equal(next.selected(),arc)
  assert.equal(next.target(),aurora)
  assert.equal(next.data.effects,false)
  assert.equal(next.equip(null),true)
  assert.equal(next.selected(),undefined)
})
test('preview rewards are isolated and trials are redeemed once at the starting line',async()=>{
  const storage=memory()
  let accept=false
  const ads=rewardedAds({platform:'douyin',simulate:()=>accept})
  const book=createCollection({ads,storage})
  assert.equal(await book.watch('trial',arc),'cancelled')
  assert.equal(book.remaining('trial'),3)
  accept=true
  const pending=book.watch('trial',arc)
  assert.equal(book.track(ember),false)
  assert.equal(await book.watch('shards',arc),'unavailable')
  assert.equal(await pending,'trial')
  const next=createCollection({ads,storage})
  assert.equal(next.selected(),arc)
  assert.equal(await next.watch('trial',ember),'unavailable')
  assert.equal(next.begin(profile,{mode:'practice'}),undefined)
  const race={},stage={setCourse(){}}
  next.startRide(profile,{mode:'career'},race,stage)
  assert.equal(race.bike.edition,arc)
  next.startRide(profile,{mode:'career'},race,stage)
  assert.equal(race.bike.id,profile.bike)
  assert.equal(next.remaining('trial'),2)
  assert.equal(createCollection({ads:rewardedAds(),storage}).remaining('trial'),3)
})
test('daily limits survive reload, respect the day boundary and never over-credit shards',async()=>{
  const storage=memory(),ads=rewardedAds({platform:'douyin',simulate:()=>true})
  let date=1
  const opts={storage,ads,day:()=>date}
  let book=createCollection(opts)
  book.finish({mode:'career'},{finished:true})
  for(const n of [2,2,1]){
    assert.equal((await book.watch('shards',arc)).n,n)
    book=createCollection(opts)
  }
  assert.equal(book.remaining('shards'),0)
  assert.equal(await book.watch('shards',ember),'unavailable')
  assert.equal(book.remaining('trial'),3)
  date++
  assert.equal(book.remaining('shards'),3)
  assert.equal((await book.watch('shards',ember)).n,2)
  assert.equal(book.remaining('shards'),2)
  assert.equal(await book.watch('trial',arc),'unavailable')
})
test('bad or unwritable storage never grants unearned ownership or burns a reward',async()=>{
  const storage={getItem:()=>'{',setItem:()=>{throw Error('full')}}
  const book=createCollection({storage,ads:rewardedAds({platform:'douyin',simulate:()=>true})})
  assert.equal(await book.watch('shards',arc),'storage')
  assert.equal(book.remaining('shards'),3)
  assert.equal(book.data.shards.arc,0)
  assert.equal(book.busy,false)
})

test('Douyin count takes precedence when supplied, with only one grant for multiple views',async()=>{
  const {ads,close}=fakeAd('douyin')
  const book=createCollection({storage:memory(),ads})
  for(const [res,n] of [[{count:0,isEnded:true},0],[{count:2},2],[{count:1},4]]){
    const request=book.watch('shards',arc)
    for(const fn of close)fn(res)
    await request
    assert.equal(book.data.shards.arc,n)
  }
})
