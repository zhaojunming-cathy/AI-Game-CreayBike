import {buildBike} from '../game/garage.js'

// Editions share an existing chassis and tuning. Cosmetics never modify
// the physics coefficients or unlock ordinary garage purchases.
export const editions=[
  {id:'arc',name:'雷霆闪电',code:'VOLT',base:'dh',chassis:'速降',effect:'电弧',color:'#2c8eff',accent:'#74faff',trim:'#e0fa49',glove:'#1668cb',need:6},
  {id:'ember',name:'烈焰赤龙',code:'EMBER',base:'free',chassis:'自由骑',effect:'流火',color:'#ff4435',accent:'#ffab38',trim:'#fff1a9',glove:'#be281f',need:12},
  {id:'aurora',name:'极光幻影',code:'AURORA',base:'enduro',chassis:'耐力',effect:'极光',color:'#b471ff',accent:'#fa79e2',trim:'#6fffd1',glove:'#602fc6',need:18}
]
const find=id=>editions.find(x=>x.id===id)
const count=(n,max)=>Number.isSafeInteger(n)&&n>0?Math.min(n,max):0
const limits={trial:3,shards:3}
export function editionBike(item,profile,boon){
  const bike=buildBike(item.base,profile.setups[item.base],boon)
  const {color,accent,trim,glove}=item
  return {...bike,edition:item,name:item.name,model:item.code,color,
    fitted:{...bike.fitted,grips:1,decal:1,edition:item.id},
    rimStripes(rim,s,decal,accent){
      const segments={arc:8,ember:5,aurora:3}[item.id]
      const step=2*Math.PI/segments
      for(let j=0;j<segments;j++){
        const a=j*step
        rim([[s*.021,.311,decal],[s*.021,.295,decal]],10,a,.69*step)
        rim([[s*.021,.311,accent],[s*.021,.295,accent]],4,a+.73*step,.16*step)
      }
    },
    gripStyle:{color:accent},kit:{glove,jersey:color,helmet:trim},
    decal:{primary:accent,accent:trim}}
}

export function createCollection({storage,ads,day=()=>new Date().toDateString()}){
  const key='cloudbreak.collection.'+(ads.preview?'preview.':'')+'v1'
  let data,busy=false,settled=false,last=null
  function read(){
    let raw
    try{raw=JSON.parse(storage.getItem(key))}catch{}
    const shards=Object.fromEntries(editions.map(x=>[x.id,count(raw?.shards?.[x.id],x.need)]))
    const owned=x=>x&&shards[x.id]===x.need
    const equipped=find(raw?.equipped),trial=find(raw?.trial)
    return {shards,equipped:owned(equipped)?equipped.id:null,trial:trial&&!owned(trial)?trial.id:null,
      target:find(raw?.target)?.id||editions[0].id,effects:raw?.effects!==false,
      date:raw?.date,trialCount:count(raw?.trialCount,limits.trial),shardsCount:count(raw?.shardsCount,limits.shards)}
  }
  data=read()
  const owned=x=>data.shards[x.id]===x.need
  const target=()=>editions.find(x=>x.id===data.target&&!owned(x))||editions.find(x=>!owned(x))
  const selected=()=>find(data.trial||data.equipped)
  function save(changes){
    const next={...data,...changes}
    try{storage.setItem(key,JSON.stringify(next))}catch{return false}
    data=next
    return true
  }
  function begin(profile,event){
    settled=false
    last=null
    if(event.mode==='classic'||event.recordedBuild||event.mode==='practice')return
    const edition=selected()
    if(!edition)return
    if(data.trial&&!save({trial:null}))return
    return editionBike(edition,profile,event.boon)
  }
  function startRide(profile,event,race,stage){
    const limited=begin(profile,event)
    if(!limited&&!race.bike?.edition)return
    race.bike=limited||buildBike(profile.bike,profile.setups[profile.bike],event.boon)
    stage.setCourse(race.course,event.weather,race.bike,['style','jump','lip','airtime','launch','land'].includes(event.rule))
  }
  function grant(item,amount,extra={}){
    const n=Math.min(amount,item.need-data.shards[item.id])
    const shards={...data.shards,[item.id]:data.shards[item.id]+n}
    if(!n||!save({...extra,shards,trial:data.trial===item.id&&shards[item.id]===item.need?null:data.trial}))return null
    return {item,n,total:shards[item.id],unlocked:owned(item)}
  }
  function finish(event,race){
    const item=target()
    if(settled||!item||!race.finished||race.eliminated||['practice','free','classic'].includes(event.mode)||event.recordedBuild)return
    settled=true
    last=grant(item,1)
    return last
  }
  function remaining(kind){
    return limits[kind]-(data.date===day()?data[kind+'Count']:0)
  }
  async function watch(kind,item){
    if(busy||!Object.hasOwn(limits,kind)||!editions.includes(item)||owned(item)
      ||!remaining(kind)||kind==='trial'&&data.trial)return 'unavailable'
    busy=true
    try{
      const status=await ads.play(kind)
      if(status!=='completed')return status
      const date=day()
      const usage=date===data.date?{}:{date,trialCount:0,shardsCount:0}
      usage[kind+'Count']=limits[kind]-remaining(kind)+1
      if(kind==='trial')return save({...usage,trial:item.id,target:item.id})?'trial':'storage'
      return grant(item,2,{...usage,target:item.id})||'storage'
    }finally{busy=false}
  }
  return {get data(){return data},get busy(){return busy},get last(){return last},
    ads,begin,startRide,finish,owned,target,selected,remaining,watch,
    refresh(){if(!busy)data=read()},
    track:item=>!busy&&!owned(item)&&save({target:item.id}),
    equip:item=>!busy&&(!item||owned(item))&&save({equipped:item?.id||null,trial:null}),
    toggle:()=>!busy&&save({effects:!data.effects})}
}
