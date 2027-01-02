import {clamp,lerp} from '../math.js'

// The replay samples actual player motion. A small signed integer per
// channel keeps a 90 s ghost below 100 KiB even in browser text storage.
const fields = {
  s:16,u:1000,height:30,speed:900,du:750,lean:16000,steer:16000,
  pedal:16000,brake:16000,air:200,vy:200,compress:16000,press:16000,
  balance:16000,skid:16000,boost:16000,rough:16000,hit:16000,fallTime:1000
}
const scales=Object.entries(fields)
const stride=scales.length+5
const timeAt=(data,i)=>(data[i] & 65535)+(data[i+1] & 65535)*65536

// Keep the original record stride and ground / air / fall codes. The
// unused upper range stores rotation phase plus direction for tricks.
function poseCode(r){
  if(r.mode==='fall'||r.eliminated&&!r.pack)return r.side*2
  if(r.grounded)return 0
  if(!r.stunt)return 1
  return Math.sign(r.stunt)*(3+(Math.abs(r.stunt)-1)*8192+Math.round(clamp(r.spin)*8191))
}
const trickOf=code=>Math.abs(code)<3?0:Math.sign(code)*Math.min(4,1+Math.floor((Math.abs(code)-3)/8192))
const phaseOf=code=>((Math.abs(code)-3)&8191)/8191

function writeTime(data,i,seconds) {
  const ms=Math.round(seconds*1000)
  data[i]=ms&65535
  data[i+1]=ms>>>16
}

export function recorder() {
  let data=new Int16Array(2048*stride), used=0, last=-1, interval=1/15
  let field=null
  function add(r,end=false) {
    if (!end && r.elapsed-last<interval-.0001) return
    const same=Math.round(r.elapsed*1000)===Math.round(last*1000)
    if (same) used-=stride
    if (used===data.length) {
      if(data.length<stride*8192) {
        const next=new Int16Array(data.length*2)
        next.set(data)
        data=next
      } else {
        for(let i=0;i<used;i+=stride*2) data.copyWithin(i/2,i,i+stride)
        interval*=2
        used/=2
      }
    }
    writeTime(data,used,r.elapsed)
    writeTime(data,used+2,r.time)
    data[used+4]=poseCode(r)
    for (const [i,[key,scale]] of scales.entries()) {
      data[used+5+i]=clamp(Math.round(r[key]*scale),-32768,32767)
    }
    last=r.elapsed
    used+=stride
    if(end&&r.pack){
      const b=r.pack
      field={seed:b.plan.seed,taken:[...b.taken],out:[...b.out],lastPass:b.highlight,
        bursts:b.burstTimes.slice(),efforts:power,eliminated:r.eliminated}
    }
  }
  // Only record changes in sprint effort. 0..32 is enough for the
  // camera and jersey animation without changing the legacy tape stride.
  const power=[]
  function record(r,end=false){
    if(r.pack){
      const sample=Math.round(r.pack.effort*32)
      if(sample!==(power.at(-1)?.[1]??0)&&power.length<4096)power.push([Math.round(r.elapsed*1000),sample])
    }
    add(r,end)
  }
  return {add:record,finish:()=>new Replay(data.slice(0,used)).attach(field)}
}

export class Replay {
  constructor(data) {
    this.data=data
    this.duration=timeAt(data,data.length-stride)/1000
    this.highlight=0
    let peak=0
    for(let i=0;i<data.length;i+=stride) {
      const air=data[i+5+9]
      if (air>peak) {
        this.highlight=Math.max(0,timeAt(data,i)/1000-2.5)
        peak=air
      }
    }
    this.hasAir=peak>65
    this.moments=[]
  }
  attach(field){
    if(!field||!Number.isSafeInteger(field.seed)||!Array.isArray(field.taken)||field.taken.length>512||
      !Array.isArray(field.out)||field.out.length>7||!Array.isArray(field.efforts)||field.efforts.length>4096||
      !Array.isArray(field.bursts)||!field.bursts.every(t=>Number.isFinite(t)&&t>=0&&t<=this.duration))return this
    const pair=(p,cap)=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[1])&&p[1]>=0&&p[1]<=cap
    if(!field.taken.every(v=>pair(v,this.duration+.001)&&(Number.isInteger(v[0])||/^station[0-9]$/.test(v[0])))||
      !field.out.every(v=>pair(v,86400)&&Number.isInteger(v[0]))||
      !field.efforts.every(v=>pair(v,32)&&Number.isInteger(v[0])))return this
    this.field=field
    this.variant=field.seed
    this.taken=new Map(field.taken)
    this.out=new Map(field.out)
    const moments=this.moments=[]
    const clip=(from,to,label)=>{
      const start=Math.max(0,from),end=Math.min(this.duration,to)
      if(end-start>.35&&!moments.some(m=>start<m.end+.4&&end>m.start-.4))moments.push({start,end,label})
    }
    clip(this.duration-3.7,this.duration,field.eliminated?'淘汰线':'终点冲刺')
    if(Number.isFinite(field.lastPass))clip(field.lastPass-2,field.lastPass+1.3,'超越对手')
    if(this.hasAir)clip(this.highlight+.75,this.highlight+3.9,'精彩腾空')
    for(const t of field.bursts.slice().reverse()){
      if(moments.length>=3)break
      clip(t-.4,t+2.4,'爆发提速')
    }
    moments.sort((a,b)=>a.start-b.start)
    return this
  }
  effort(elapsed){
    const samples=this.field?.efforts
    if(!samples?.length)return 0
    let lo=0,hi=samples.length
    while(lo<hi){
      const i=(lo+hi)>>>1
      if(samples[i][0]<=elapsed*1000)lo=i+1
      else hi=i
    }
    return lo?samples[lo-1][1]/32:0
  }
  sample(elapsed) {
    const data=this.data, t=clamp(elapsed,0,this.duration)*1000
    let i=0,j=data.length-stride
    while(j-i>stride) {
      const k=Math.floor((i+j)/(2*stride))*stride
      if(timeAt(data,k)>t) j=k
      else i=k
    }
    const a=timeAt(data,i), b=timeAt(data,j)
    const jump=Math.abs(data[j+5]-data[i+5])>16*9 || Math.abs(data[i+4])===2 && Math.abs(data[j+4])!==2
    const q=jump?Number(t>=b):clamp((t-a)/Math.max(1,b-a))
    const flags=data[(q<.5?i:j)+4]
    const stunt=trickOf(flags)
    const spin=stunt?lerp(trickOf(data[i+4])===stunt?phaseOf(data[i+4]):0,
      trickOf(data[j+4])===stunt?phaseOf(data[j+4]):1,q):0
    const state={elapsed:t/1000,time:lerp(timeAt(data,i+2),timeAt(data,j+2),q)/1000,
      mode:Math.abs(flags)===2?'fall':'ride',grounded:flags===0,side:Math.sign(flags),stunt,spin}
    for(const [idx,[key,scale]] of scales.entries()) {
      state[key]=lerp(data[i+5+idx],data[j+5+idx],q)/scale
    }
    return state
  }
  encode() {
    const bytes=new Uint8Array(this.data.buffer,this.data.byteOffset,this.data.byteLength)
    let text=''
    for(let i=0;i<bytes.length;i+=8192) text+=String.fromCharCode(...bytes.subarray(i,i+8192))
    return btoa(text)
  }
  static decode(string) {
    if (typeof string!=='string'||string.length>600000) return null
    try {
      const bin=atob(string)
      if (bin.length<stride*4 || bin.length%(stride*2)) return null
      const data=new Int16Array(Uint8Array.from(bin,c=>c.charCodeAt(0)).buffer)
      for(let i=0;i<data.length;i+=stride) {
        if(i && timeAt(data,i)<=timeAt(data,i-stride)) return null
        if(data[i+5]<0 || data[i+8]<0 || Math.abs(data[i+4])>32760) return null
      }
      return new Replay(data)
    } catch {return null}
  }
}
