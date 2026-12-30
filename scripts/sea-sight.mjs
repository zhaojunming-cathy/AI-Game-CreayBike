import * as T from 'three'
import {ground,trackX} from '../src/world/course.js'
import {makeIslands} from '../src/world/islands.js'
import {readFileSync} from 'node:fs'
const world=new T.Scene(),lens=new T.PerspectiveCamera()
const dataset=JSON.parse(readFileSync('qa/shots/'+(process.argv[2]||'26')+'-poses.json','utf8'))
makeIslands(world,{},'high',{addContour(){},addFall(){}},{add(){}})
const cast=new T.Raycaster()
for(const f of dataset.filter(v=>v.n===+(process.argv[3]||0))){
 const {s,u,camY,camPitch,camYaw,camRoll}=f
 lens.fov=f.fov;lens.aspect=1;lens.updateProjectionMatrix()
 lens.position.set(trackX(s)+u,camY,-s)
 lens.rotation.set(camPitch,-camYaw,camRoll,'YXZ');lens.updateMatrixWorld()
 console.log('Frame',f.n, 'first obstruction for left-side rays before ocean intersection, x/-z/y')
 for(let row=0;row<9;row++){
  const y=.31+.042*row
  let a=[]
  for(let col=0;col<6;col++){
    const x=.025+.048*col
    cast.setFromCamera({x:x*2-1,y:1-2*y},lens)
    const {direction,origin}=cast.ray
    cast.far=-origin.y/direction.y
    const first=cast.intersectObjects(world.children,false)[0]
    const {x:X,z:Z,y:Y}=first?.point||cast.ray.at(cast.far,new T.Vector3())
    a.push((first?'':'~')+[X,-Z,Y].map(k=>k.toFixed()).join('/'))
  }
  console.log(y.toFixed(3),a.join('  '))
 }
}
