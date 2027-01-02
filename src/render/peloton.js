import * as T from 'three'
import {createRider} from '../bike/rider.js'
import {riders,onRoad,lineAt} from '../sim/field.js'
import {guidePose} from '../sim/guide.js'
import {clamp,smooth} from '../math.js'

// Share the authored rig's geometry and race material, replacing only the
// dyed cloth / pack vertex colours. Skin, brake rotors and rubber stay intact.
function teammate(source,entry){
  const rider=createRider(source)
  const mesh=rider.root.getObjectByName('Chase bike shadow')
  const original=source.root.getObjectByName('Pacemaker')
  mesh.material.dispose()
  mesh.material=original.material
  mesh.receiveShadow=true
  const geo=new T.BufferGeometry()
  geo.index=original.geometry.index
  geo.attributes={...original.geometry.attributes}
  const dye=new T.Color(entry.color)
  const colors=geo.attributes.color=geo.attributes.color.clone()
  for(let k=0;k<colors.count;k++){
    const r=colors.getX(k),g=colors.getY(k),b=colors.getZ(k)
    if(r>g*4.6&&b>g*.57&&b<r*.32)colors.setXYZ(k,dye.r*r*1.56,dye.g*r*1.56,dye.b*r*1.56)
  }
  mesh.geometry=geo
  mesh.name='Racer'
  rider.root.name=entry.name
  return rider
}

// Space the bunch in lateral trail coordinates, accounting for the wider
// shoulders at a fork, the narrower bridge deck and the previous frame.
export function passingLines(course,rows,team,player,dt){
  const bikes=[]
  for(const row of rows){
    const {s,u,entry}=row
    const prev=team[entry.id]
    const resume=dt>=0&&dt<.2&&prev.at!=null&&Math.abs(prev.s-s)<5
    let width=Math.min(4.5+course.splitAt(s)*.55,course.widthAt(s)-.5)
    if(course.bridgeAt(s))width=1.98
    else if(course.bridgeAt(s+4)||course.bridgeAt(s+8))width=2.03
    const range=resume?dt*6.5:100
    let min=resume?Math.max(-width,prev.at-range):-width
    let max=resume?Math.min(width,prev.at+range):width
    // Ease into a narrowing section without snapping across the road.
    if(max<min){
      if(prev.at>0)max=min
      else min=max
    }
    const at=resume?clamp(u,prev.at-dt*3.7,prev.at+dt*3.7):u
    bikes.push({s,min,max,at:clamp(at,min,max)})
  }
  const group=[...bikes,{s:player.s,at:player.at,min:player.at,max:player.at}]
  // Keep each pair on its current side until their wheels separate.
  // Look a few metres ahead so the handlebars clear before the pass.
  const pairs=[]
  for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++){
    const a=group[i],b=group[j]
    const gap=Math.abs(a.s-b.s)
    if(gap>=5)continue
    const pad=1.14*smooth(5,2,gap)
    const l=a.at<b.at?a:b,r=l===a?b:a
    pairs.push({l,r,pad})
  }
  // A correction can propagate down a row of bikes. The player has a
  // fixed position, so none of this moves the controls or the race clock.
  for(let it=0;it<10;it++){
    let changed=false
    for(const {l,r,pad} of pairs){
      const need=pad+l.at-r.at
      if(need<.0001)continue
      const left=Math.min(l.at-l.min,Math.max(need*.5,need-(r.max-r.at)))
      l.at-=left
      r.at+=Math.min(r.max-r.at,need-left)
      changed=true
    }
    if(!changed)break
  }
  return bikes
}

export function makePeloton(scene,source){
  const team=riders.map(def=>{
    const rider=teammate(source,def)
    rider.root.visible=false
    scene.add(rider.root)
    return rider
  })
  let last=-1,lastPlan
  function update(p,c){
    for(const rider of team)rider.root.visible=false
    if(!p.field){last=-1;return null}
    const {plan,elapsed,out}=p.field
    const u=p.playerX-c.trackX(p.s)
    const step=lastPlan===plan&&last>=0?elapsed-last:-1
    last=elapsed
    lastPlan=plan
    let nearest=null
    const group=onRoad(c,plan,elapsed,out).filter(row=>row.s>=p.s-5&&row.s<p.s+95)
    const lanes=passingLines(c,group,team,{s:p.s,at:u},step)
    for(const [i,row] of group.entries()){
      const {entry,s,speed}=row
      const gap=s-p.s
      const rider=team[entry.id]
      const {at}=lanes[i]
      rider.at=at
      rider.s=s
      if(gap<(p.external?-4.2:-.95))continue
      // A passing bike must never cover the lens in the rider's blind spot.
      if(!p.external&&gap<1.45&&Math.abs(u-at)<1.04)continue
      if(p.external&&gap<-.36&&Math.abs(u-at)<.86)continue
      const offset=at-row.u
      const pose=guidePose(p.s,p.time,speed,p.dt,s,d=>lineAt(c,entry,d)+offset,entry.id)
      pose.sprint=row.sprint
      pose.pedal+=entry.id*1.15
      if(entry.slip&&Math.abs((s-c.START)/(c.FINISH-c.START)-entry.slip)*(c.FINISH-c.START)<8){
        pose.lean+=Math.cos(s*.54)*.19
        pose.brake=.84
      }
      rider.root.visible=true
      rider.root.position.set(pose.x,pose.y,pose.z)
      rider.root.rotation.set(pose.pitch,-pose.heading,0,'YXZ')
      rider.update(pose)
      if(gap>0&&(!nearest||-nearest.z>s))nearest=pose
    }
    return nearest
  }
  return {update,team}
}
