import {random} from '../math.js'
import {trackX,baseY} from './course.js'
export function sculptMist(sky,falls){
  const shapes=[
   [-119,218,-272,129,51,91,.64],[96,128,-304,86,65,78,.56],
   [-82,229,-398,120,71,70,.74],[-300,338,-455,161,32,75,.60],
   [232,240,-500,95,54,73,.56],[170,345,-687,150,38,102,.53],
   [-16,267,-602,93,44,110,.57],[-149,218,-849,117,46,66,.67],
   [-73,115,-972,86,36,64,.54],[186,180,-1022,187,53,75,.58],
   [-196,150,-1267,181,35,54,.66],[117,92,-1287,148,66,83,.64],
   [-87,50,-1506,129,43,44,.52],[100,80,-1716,110,46,76,.63]
  ]
  const rand=random(3186)
  let seed=8
  for(const a of shapes)sky.addMist(...a,++seed)
  for(let i=0;i<18;i++){
    const s=294+rand()*1395
    sky.addMist(trackX(s)+(i%2===0?-1:1)*(188+rand()*447),rand()*baseY(s)*.93,-s,103+rand()*144,25+rand()*51,66+rand()*64,.36+rand()*.28,++seed)
  }
  // Lower sea haze catches sunlight where the arch opens towards the coast.
  sky.addMist(-73,262,-290,68,42,126,.45,178)
  sky.addMist(153,221,-457,117,53,112,.57,212)
  sky.addMist(-244,257,-748,174,49,103,.52,620)
  sky.addMist(83,176,-741,77,35,92,.37,668)
  sky.addMist(-72,291,-313,122,62,144,.83,174)
  sky.addMist(75,223,-302,85,63,102,.67,175)
  for(const f of falls)sky.addMist(f.x+Math.sin(f.angle)*f.runout,19,f.z+Math.cos(f.angle)*f.runout,91,67,87,.75,++seed)
}
