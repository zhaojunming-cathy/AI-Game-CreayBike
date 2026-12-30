// Validate the rig in rider-local space and separately compare a sampled
// tyre crown to the analytic course. This does not test player collisions.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { Euler, Matrix4, Vector3 } from 'three';
import { createRider } from '../src/bike/rider.js';
import { BB, SHOCK_EYE, SHOCK_MOUNT, CRANK_LENGTH, CLEAT_X, GRIP, HEAD } from '../src/bike/riderBike.js';
import { guidePose } from '../src/sim/guide.js';
import { FINISH, trackX, ground } from '../src/world/course.js';
import { baked } from '../src/bike/riderOcclusion.js';

const {root, update} = createRider();
const skin=root.children[0], geo=skin.geometry, bones=skin.skeleton.bones;
const joint=name=>bones.find(b=>b.name===name);
const wheel=name=>{
  const bone=joint(name), idx=bones.indexOf(bone), indices=[];
  const {skinIndex,position}=geo.attributes;
  for(let i=0;i<position.count;i++){
    if(skinIndex.getX(i)!==idx)continue;
    const y=position.getY(i),z=position.getZ(i);
    if(y*y+z*z>.35*.35)indices.push(i*3);
  }
  return () => {
    const p=position.array, m=bone.matrixWorld.elements;
    let bottom=Infinity;
    for(const i of indices)bottom=Math.min(bottom,m[1]*p[i]+m[5]*p[i+1]+m[9]*p[i+2]+m[13]);
    return bottom;
  };
};
const rear=wheel('rear hub'),front=wheel('front hub');
const hubPairs=[['front',joint('front hub')],['rear',joint('rear hub')]];
const contacts={front:[],rear:[],frontLift:[],rearLift:[],frontAir:[],rearAir:[]};
const rootRotation=new Euler(), world=new Matrix4(), worldHub=new Matrix4();
const axis=new Vector3(1,0,0), point=new Vector3();
function checkSurface(p){
  world.makeRotationFromEuler(rootRotation.set(p.pitch,-p.heading,0,'YXZ'));
  world.setPosition(p.x,p.y,p.z);
  for(const [name,hub] of hubPairs){
    worldHub.multiplyMatrices(world,hub.matrixWorld);
    let clearance=Infinity;
    // 19 slices through the lower tyre arc, evaluated across its width.
    for(let k=-9;k<=9;k++){
      const t=k*.093, y=-.366*Math.cos(t), z=.366*Math.sin(t);
      for(const x of [-.018,.018]){
        point.set(x,y,z).applyAxisAngle(axis,-hub.rotation.x).applyMatrix4(worldHub);
        const h=ground(-point.z,point.x-trackX(-point.z));
        clearance=Math.min(clearance,point.y-h);
      }
    }
    // During the short manual before launch, the front wheel intentionally
    // leaves the ground. Record that interval separately from tyre contact.
    const phase=p.spin?'Air':p.air>.001?'Lift':'';
    contacts[name+phase].push(clearance);
  }
}
const endpoints=['R','L'].map((name,i)=>({
  side:i===0?1:-1, shoe:joint('shoe '+name), wrist:joint('forearm '+name), ankle:joint('shin '+name),
  thigh:joint('thigh '+name), upper:joint('upper arm '+name)
}));
const crank=joint('crank'),bar=joint('head tube');
const report={
  vertices:geo.attributes.position.count,triangles:geo.index.count/3,
  boneCount:bones.length,occlusionBytes:atob(baked).length,
  samples:0,groundedSamples:0,jumps:0,
  ground:{rearMin:Infinity,rearMax:-Infinity,frontMin:Infinity,frontMax:-Infinity},
  minAirWheelClearance:Infinity,worstWristError:0,worstAnkleError:0,worstCrankError:0,
  maxArmStretch:0,maxLegStretch:0,worstShockError:0,maxForkTravel:0,maxPedalStep:0
};
const a=new Vector3(),b=new Vector3();
let flying=false,lastPedal;
for(let i=0;i<=FINISH*4;i++){
  const s=i*.25;
  const p=guidePose(s,i/64,16);
  if(lastPedal!==undefined)report.maxPedalStep=Math.max(report.maxPedalStep,Math.abs(p.pedal-lastPedal));
  lastPedal=p.pedal;
  update(p);
  root.updateMatrixWorld(true);
  checkSurface(p);
  const yr=rear(),yf=front();
  if(p.spin>0){
    if(!flying)report.jumps++;
    flying=true;
    report.minAirWheelClearance=Math.min(report.minAirWheelClearance,yr+p.air,yf+p.air);
  }else{
    flying=false;report.groundedSamples++;
    const g=report.ground;
    g.rearMin=Math.min(g.rearMin,yr);g.rearMax=Math.max(g.rearMax,yr);
    g.frontMin=Math.min(g.frontMin,yf);g.frontMax=Math.max(g.frontMax,yf);
  }
  a.copy(SHOCK_EYE).sub(BB).applyMatrix4(joint('rear triangle').matrixWorld);
  b.copy(SHOCK_EYE).sub(SHOCK_MOUNT).applyMatrix4(joint('shock').matrixWorld);
  report.worstShockError=Math.max(report.worstShockError,a.distanceTo(b));
  report.maxForkTravel=Math.max(report.maxForkTravel,joint('fork lowers').position.length());
  for(const {side,shoe,wrist,ankle,upper,thigh} of endpoints){
    a.set(side*GRIP.x,GRIP.y+.036,GRIP.z+.042).sub(HEAD).applyMatrix4(bar.matrixWorld);
    b.setFromMatrixPosition(wrist.matrixWorld);
    report.worstWristError=Math.max(report.worstWristError,a.distanceTo(b));
    a.set(0,.099,.081).applyMatrix4(shoe.matrixWorld);
    b.setFromMatrixPosition(ankle.matrixWorld);
    report.worstAnkleError=Math.max(report.worstAnkleError,a.distanceTo(b));
    a.set(side*CLEAT_X,0,-side*CRANK_LENGTH).applyMatrix4(crank.matrixWorld);
    b.setFromMatrixPosition(shoe.matrixWorld);
    report.worstCrankError=Math.max(report.worstCrankError,a.distanceTo(b));
    report.maxArmStretch=Math.max(report.maxArmStretch,Math.abs(wrist.scale.y-1),Math.abs(upper.scale.y-1));
    report.maxLegStretch=Math.max(report.maxLegStretch,Math.abs(ankle.scale.y-1),Math.abs(thigh.scale.y-1));
  }
  report.samples++;
}
report.terrain={};
for(const [key,distances] of Object.entries(contacts)){
  const abs=distances.map(Math.abs).sort((a,b)=>a-b);
  report.terrain[key]={samples:abs.length,min:Math.min(...distances),max:Math.max(...distances),p95Abs:abs[Math.floor(abs.length*.95)]};
}
console.log(report);
assert.equal(report.vertices,report.occlusionBytes,'Rebake lighting with node scripts/riderBake.mjs');
for(const key of ['worstWristError','worstAnkleError','worstCrankError','worstShockError','maxArmStretch','maxLegStretch']){
  assert.ok(report[key]<1e-6,key+' exceeds tolerance');
}
for(const [key,err] of Object.entries(report.ground))assert.ok(Math.abs(err)<.0025,key+' outside 2.5mm local contact tolerance');
assert.ok(report.minAirWheelClearance>-.009);
assert.ok(report.maxPedalStep<.55,'Pedal phase discontinuity');
for (const key of ['front','rear']){
  assert.ok(report.terrain[key].p95Abs<.009,key+' 95th percentile tyre-to-ground distance');
  assert.ok(report.terrain[key].min>-.020,key+' tyre sinks below surface');
}
await writeFile(new URL('../qa/art/rider-validation.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
