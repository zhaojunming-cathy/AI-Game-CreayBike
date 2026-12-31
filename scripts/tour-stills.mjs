// Offline album. Every photo is made with the live game renderer, via
// recorded control input alone. H and V are the public HUD/camera switches.
import {writeFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {routes} from '../src/world/routes.js'
import {captureRig} from './tour-capture.mjs'

const dir=process.env.OUTPUT||'deliverables/Tour/screenshots'
const log=process.env.TRACE_DIR||'work/tour/album'
const scouting=process.argv.includes('--scout')
const width=Number(process.env.WIDTH)||(scouting?1080:1920)
const height=Math.round(width*9/16)
await mkdir(dir,{recursive:true})
await mkdir(log,{recursive:true})
const rig=await captureRig({width,height})
const {b,page,click,button,wait,key,home,select,launchRide,rideTo,camera,completeUpTo,jpeg,drag}=rig
const scenes=[
 [166,0,[117,151,166,565,761,1100,1350,1520,1587]],
 [621,1,[43,226,249,441,594,621,737,948,1285]],
 [511,0,[0,86,216,387,503,557,599,770,820,1011]],
 [843,0,[87,618,822,843,873,890,1105,1347,1399]],
 [65,0,[15,45,66,79,256,489,522,700,919,1007]],
 [615,0,[35,87,328,399,554,593,624,654,911,1095]],
 [699,1,[12,112,228,389,512,699,735,853,1122,1250]],
 [683,0,[43,109,269,340,652,682,701,860,1188,1225]],
 [452,1,[0,82,139,147,151,225,452,570,718,910,984,1315]],
 [76,1,[26,51,76,92,104,355,564,666,740,1160,1307]],
 [111,1,[35,84,96,101,105,112,122,207,210,220,242,605]],
 [645,0,[42,194,362,462,500,613,648,667,703,915,1138,1465,1748]],
 [155,1,[35,119,144,161,174,192,340,564,627,705,1011,1201]],
 [421,0,[37,121,378,404,423,508,634,811,855,950,1128,1418]],
 [362,1,[20,44,92,207,324,353,365,380,429,444,657,960,1048,1355,1612]],
 [1807,1,[34,146,204,368,488,621,674,705,729,1015,1174,1471,1582,1804,1817]]
]
const ledger=[]
async function save(id,delay=115,info) {
  if(delay)await page.waitForTimeout(delay)
  await writeFile(dir+'/'+id+'.jpg',await jpeg(96))
  ledger.push({id,...info})
  console.log(id,info?JSON.stringify(info):'')
}
try {
  if(!scouting){
    await save('01-home',450)
    await button('career')
    await save('02-career')
    await button('trial')
    await select(14)
    await drag(-20,-4)
    await save('03-atlas')
    await click('#hubNav [data-do=garage]')
    await button('frame-dh')
    await click('button[data-part=tires][data-index="3"]')
    await click('button[data-part=brakes][data-index="1"]')
    await click('button[data-part=suspension][data-index="1"]')
    await drag(19,12)
    await save('04-garage')
    await button('frame-trail')
    await button('fitted')
    await button('challenge')
    await button('world-0')
    await button('route-2')
    await button('slot-1')
    await save('05-challenge')
    await button('expedition')
    await button('embark')
    await save('06-expedition')
    await home()
    await click('#go')
    await wait('ride')
    await save('07-first-ride',350,await rideTo(157))
    await rideTo(9999)
    await wait('finish')
    await save('08-stars',350)
    await click('#openSplits')
    await save('09-sectors')
    await click('#closeSplits')
    await click('#watch')
    await wait('replay')
    await click('#highlight')
    await page.evaluate(()=>ridge.replay.draw(4.75))
    await save('10-replay')
    await click('#exitReplay')
    await home()
  }
  for(const [i,[where,follow,extra]] of scenes.entries()){
    const label=String(i+1).padStart(2,'0')+'-'+routes[i].id
    await launchRide(i,i===10?'style':'time')
    await camera(!!follow,true)
    const policy=i===10?'mix':i===8||i===13?'jump':'finish'
    const list=scouting?[...new Set([...extra,where])].sort((a,b)=>a-b):[where]
    for(const s of list){
      const info=await rideTo(s,policy)
      assert.equal(info.mode,'ride')
      if(scouting){
        for(const view of [0,1]){
          await camera(Boolean(view),true)
          await save(label+'-'+s+'-'+view,0,info)
        }
      }else{
        await save('trail-'+label,110,info)
        if(i===10){
          await camera(true,false)
          await save('11-freestyle',240,info)
          await rideTo(9999,policy)
          await save('12-trick-score',300)
        }
        if(i===3){
          await camera(true,false)
          await save('13-fork',200,await rideTo(875))
        }
      }
    }
    await home()
  }
  if(!scouting){
    await cameraSetup()
    await completeUpTo(21,async order=>{
      if(order===11){
        await page.evaluate(()=>ridge.redraw())
        await save('14-coast-trophy',920)
      }
    })
    await camera(false,false)
    await save('19-precision',180,await rideTo(172))
    await completeUpTo(47)
    await camera(true,false)
    await save('15-rival',190,await rideTo(610))
    await save('16-finish',250,await rideTo(1815))
    await rideTo(9999)
    await save('17-champion',940)
    await home()
    await button('profile')
    await save('18-rider-profile')
    const total=await page.evaluate(()=>Object.entries(ridge.profile.data.stars).filter(([k])=>k.startsWith('career-')).reduce((a,[,n])=>a+n,0))
    assert.equal(total,144)
    console.log('Career stars',total)
  }
  assert.deepEqual(page.errors,[])
}finally{
  await writeFile(log+'/stills.json',JSON.stringify({width,height,ledger,errors:page.errors},null,2)+'\n')
  await b.close()
}
async function cameraSetup(){
  await click('#settings')
  await click('#viewMode + .choices button[value=first]')
  await key('Escape')
}
