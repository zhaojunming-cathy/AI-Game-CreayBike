import * as T from 'three'

// A pair of tapered ribbons follows the actual rear wheel through jumps
// and turns. The single dynamic buffer is shared by the three editions.
export function installTrail(stage,game,collection){
  if(!stage.scene)return
  const length=26,points=new Float32Array(length*3),positions=new Float32Array(length*12)
  const colors=new Float32Array(length*12),indices=[]
  for(let i=1;i<length;i++)for(const j of [0,2]){
    const a=4*(i-1)+j
    indices.push(a,a+1,a+4,a+4,a+1,a+5)
  }
  const geo=new T.BufferGeometry()
  const position=new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage)
  const color=new T.BufferAttribute(colors,3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',position)
  geo.setAttribute('color',color)
  geo.setIndex(indices)
  const line=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,forceSinglePass:true}))
  line.name='Edition trail'
  line.frustumCulled=false
  line.visible=false
  stage.scene.add(line)
  const shade=new T.Color()
  let count=0,prev=-1,edition
  stage.updates.push({update({time,s,speed,wheelSource:wheel}){
    const {race,options}=game,item=race.bike?.edition
    line.visible=false
    if(!item||!collection.data.effects||!options.chase||options.steady||!race.active||race.mode==='fall'||speed<4){
      count=0
      return
    }
    if(time<=prev||time-prev>.22||Math.abs(points[2]+s)>8)count=0
    if(item!==edition){
      edition=item
      count=0
      for(let i=0;i<length;i++)for(let j=0;j<4;j++){
        shade.set(j<2?item.accent:item.trim).multiplyScalar((1-i/length)**2*1.8).toArray(colors,(4*i+j)*3)
      }
      color.needsUpdate=true
    }
    prev=time
    points.copyWithin(3,0,points.length-3)
    points[0]=wheel.x-.60*Math.sin(wheel.heading)
    points[1]=wheel.y+.25-.60*Math.sin(wheel.pitch)
    points[2]=-s+.60*Math.cos(wheel.heading)
    count=Math.min(length,count+1)
    const intense=race.pack?.sprint>0||race.air>0
    const width=intense?.083:.04
    for(let i=0;i<count;i++){
      const f=i/length,phase=i*.62+time*9
      const wave=item.id==='aurora'?Math.sin(phase)*.16:item.id==='arc'?Math.sin(phase*7)*.06:0
      for(let j=0;j<4;j++){
        const index=12*i+j*3,side=j<2?-1:1
        positions[index]=points[3*i]+side*(.06+f*.21+wave)+width*(1-f)*(j%2?1:-1)
        positions[index+1]=points[3*i+1]+(item.id==='ember'?f*.9:wave*side)
        positions[index+2]=points[3*i+2]
      }
    }
    position.needsUpdate=true
    geo.setDrawRange(0,12*(count-1))
    line.material.opacity=intense?.96:.62
    line.visible=count>1
  }})
}

// First-person peripheral light, driven by actual speed and race time.
// The central line of sight and the HUD remain unobstructed.
export function speedFx(c,w,h,race,item){
  const boost=race.pack?.sprint>0||race.air>0
  const gain=Math.min(1,Math.max(0,(race.speed-6)/21)+(boost?.58:0))
  if(!gain||!item)return
  c.save()
  c.lineCap='round'
  for(let i=0;i<24;i++){
    const side=i%2?1:-1
    const u=(race.elapsed*(1.24+(i%5)*.13)+i*.617)%1
    const x=w*(.5+side*(.284+.25*u)),y=h*(.49+((i*17%23)/23-.46)*(.55+.65*u))
    const dx=side*(.024+.062*gain)*w,dy=(y-h*.5)*.21
    c.globalAlpha=Math.sin(u*Math.PI)*gain*(boost?.86:.57)
    c.lineWidth=(i%4===0?2.3:1.25)*Math.min(1.6,h/370)
    c.strokeStyle=i%3?item.accent:item.trim
    c.beginPath()
    c.moveTo(x,y)
    if(item.id==='arc'){
      c.lineTo(x+dx*.46,y+dy*.5+3*side)
      c.lineTo(x+dx*.54,y+dy*.5-3*side)
      c.lineTo(x+dx,y+dy)
    }else if(item.id==='ember'){
      c.lineTo(x+dx*.22,y+dy*.18-2)
      c.lineWidth*=1.6
    }else c.quadraticCurveTo(x+dx*.55,y+dy*.5+Math.sin(race.elapsed*4+i)*9,x+dx,y+dy)
    c.stroke()
  }
  c.restore()
}
