import * as T from 'three'

// Render-independent sweep of the foreground rig. The same update is exercised
// by the visual checks in cockpit-shots.mjs, with the game's HDR and light rig.
export function survey(cockpit,camera) {
  const controls=[]
  cockpit.root.traverse(o=>{ if(o.isMesh) controls.push(o) })
  const mesh=controls.find(o=>o.name.startsWith('Rider'))
  const wheel=controls.find(o=>o.name.startsWith('29'))
  const v=new T.Vector3()
  const invalid=[]
  let triangles=0
  for(const o of controls){
    const g=o.geometry,n=g.attributes.position.count
    triangles+=g.index.count/3
    for(const [key,value] of Object.entries(g.attributes)){
      if(value.count!==n || !value.array.every(Number.isFinite))invalid.push(o.name+' '+key)
    }
    if(g.index.array.some(i=>i>=n))invalid.push(o.name+' index')
  }
  const results=[]
  camera.position.set(0,0,0)
  camera.rotation.set(0,0,0)
  camera.updateMatrixWorld()
  for(const aspect of [.38,.46,.75,1,1.37,16/9,21/9,2.8]){
    camera.aspect=aspect
    camera.updateProjectionMatrix()
    let clipped=0, yTop=1,yBottom=0, minEdge=1, minWidth=1,maxWidth=0, maxStep=0
    let lastY
    const frames=1200
    const times=[]
    for(let i=0;i<frames;i++){
      const time=i/60
      const steer=.77*Math.sin(time*1.87)+.24*Math.sin(time*4.39)
      const spin=T.MathUtils.clamp((time%5-2)/1.43,0,1)
      const air=6.4*spin*(1.-spin)
      const t=performance.now()
      cockpit.update({aspect,time,dt:1/60,steer,lean:.42*steer,air,vy:4.6*(1-2*spin),spin,
        rough:.63+.37*Math.cos(time*4.),pitch:-.24-.39*Math.sin(time*1.1),
        compress:Math.exp(-((time%5-3.48)**2)/.016),
        speed:17+6*Math.sin(time),brake:.5+.5*Math.sin(time*1.26-.2)})
      cockpit.root.updateMatrixWorld()
      times.push(performance.now()-t)
      let leftX=0
      for(const s of [-1,1]){
        v.set(s*304,26,34).applyMatrix4(mesh.matrixWorld).project(camera)
        const x=.5*(1+v.x),y=.5*(1-v.y)
        if(!Number.isFinite(x+y)||x<0||x>1||y<0||y>1)clipped++
        if(s===-1)leftX=x
        else{
          minWidth=Math.min(minWidth,x-leftX)
          maxWidth=Math.max(maxWidth,x-leftX)
          if(i>0)maxStep=Math.max(maxStep,Math.abs(y-lastY))
          lastY=y
        }
        minEdge=Math.min(minEdge,x,1-x)
        yTop=Math.min(yTop,y);yBottom=Math.max(yBottom,y)
      }
    }
    results.push({aspect,frames,clipped,minEdge,yTop,yBottom,minWidth,maxWidth,maxStep,
      avgUpdateMs:times.reduce((a,b)=>a+b,0)/times.length})
  }
  const state={time:0,dt:1/60,speed:16,aspect:1}
  cockpit.update(state)
  const start=getMatrix()
  const rest=wheel.rotation.x
  cockpit.update({...state,time:1/60})
  const delta=wheel.rotation.x-rest
  const moving=getMatrix()
  cockpit.update({...state,time:1/60,dt:0})
  const frozen=getMatrix()===moving
  cockpit.update(state)
  const restored=getMatrix()===start
  function getMatrix(){
    cockpit.root.updateMatrixWorld()
    return JSON.stringify(controls.map(o=>o.matrixWorld.toArray()))
  }
  return {triangles,batches:controls.length,invalid,results,frozen,restored,wheelRad:delta}
}

// Projection measurements for the same source timestamps as the 16 stills.
// The front wheel is a physical circle. Its projected top is the minimum over
// the visible rim, not the projection of a single point moving with rotation.
export function projected(cockpit,camera) {
  let bars, wheel
  cockpit.root.traverse(o=>{
    if(o.name.startsWith('Handlebar')) bars=o
    if(o.name.startsWith('29')) wheel=o
  })
  const loc=(body,x,y,z)=>{
    const q=new T.Vector3(x,y,z).applyMatrix4(body.matrixWorld).project(camera)
    return [.5+.5*q.x,.5-.5*q.y]
  }
  const [x,y]=loc(bars,0,0,0)
  const [lx,ly]=loc(bars,-304,26,34)
  const [rx,ry]=loc(bars,304,26,34)
  let tyre=1
  for(let j=0;j<180;j++) {
    const phase=Math.PI*2*j/180
    const p=loc(wheel,0,367*Math.cos(phase),367*Math.sin(phase))
    tyre=Math.min(tyre,p[1])
  }
  return {x,y,tyre,span:rx-lx,tilt:Math.atan2(ry-ly,rx-lx)*180/Math.PI}
}
