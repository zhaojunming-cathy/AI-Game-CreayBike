import * as THREE from 'three';
import { TAU, V, makeBuilder, smoothJoints } from './riderGeometry.js';
import { BB, HALF_BASE, WHEEL_RADIUS, CRANK_LENGTH, CLEAT_X, HEAD, STEER_AXIS, GRIP, SHOCK_MOUNT, SHOCK_EYE, buildBike } from './riderBike.js';
import { UPPER, FORE, THIGH, SHIN, buildRider } from './riderClothing.js';

const { sin, cos, sqrt, min, max, PI } = Math;
const up = V(0, 1, 0);
const sat = v => min(1, max(0, v));

function joint(name, parent) {
  const b = new THREE.Bone();
  b.name = name;
  if (parent) parent.add(b);
  return b;
}

function rig() {
  const turn = joint('turn');
  const bike = joint('roll', turn);
  const crank = joint('crank', bike);
  const steering = joint('head tube', bike);
  const slider = joint('fork lowers', steering);
  const swingarm = joint('rear triangle', bike);
  const damper = joint('shock', bike);
  const rearHub = joint('rear hub', swingarm);
  const frontHub = joint('front hub', slider);
  const hip = joint('pelvis', bike);
  const chest = joint('spine', bike);
  const head = joint('helmet', bike);
  const legs = [-1, 1].map(side => {
    const label = side > 0 ? 'R' : 'L';
    return {
      side, upper: joint('upper arm ' + label, bike), lower: joint('forearm ' + label, bike),
      elbow: joint('elbow ' + label, bike),
      thigh: joint('thigh ' + label, bike), shin: joint('shin ' + label, bike),
      shoe: joint('shoe ' + label, bike)
    };
  });
  crank.position.copy(BB);
  steering.position.copy(HEAD);
  swingarm.position.copy(BB);
  damper.position.copy(SHOCK_MOUNT);
  rearHub.position.set(0, WHEEL_RADIUS, HALF_BASE).sub(BB);
  frontHub.position.set(0, WHEEL_RADIUS, -HALF_BASE).sub(HEAD);
  return { bike, turn, crank, steering, slider, swingarm, damper, rearHub, frontHub, hip, chest, head, legs };
}

// Analytic two-bone IK. Each mesh points up its long axis, from distal
// to proximal joint. The pole vector chooses the bending plane. There is
// no per-frame allocation and no iterative lag between limb and contact.
function createSolver() {
  const v = V(), pole = V(), mid = V(), axis = V();
  function place(joint, from, to, length) {
    axis.subVectors(to, from);
    joint.scale.y = axis.length() / length;
    joint.position.copy(from);
    joint.quaternion.setFromUnitVectors(up, axis.normalize());
  }
  return (a, b, upper, lower, u, l, px, py, pz) => {
    v.subVectors(b, a);
    const d = v.length();
    v.multiplyScalar(1 / max(d, .00001));
    const x = (u * u - l * l + d * d) / (2 * max(d, .00001));
    pole.set(px, py, pz);
    pole.addScaledVector(v, -v.dot(pole)).normalize();
    mid.copy(a).addScaledVector(v, x).addScaledVector(pole, sqrt(max(0, u * u - x * x)));
    place(upper, mid, a, u);
    place(lower, b, mid, l);
  };
}

/**
 * Units are metres, seconds and radians. Parent owns the ground-aligned
 * root (including altitude). +X points right, -Z is the direction of travel.
 * spin spans a full takeoff-to-landing interval. wheel and pedal accumulate
 * positive forward rotation. update is a pure pose solve, safe for seeking.
 */
export function createRider(shadowOf = null, equipment = null, bikeOnly = false, renderMode = 'game') {
  const joints = rig();
  const { turn, bike, crank, steering, slider, swingarm, damper, rearHub, frontHub, hip, chest, head, legs } = joints;
  const root = new THREE.Group();
  root.name = 'Lead rider';
  let mesh;
  if (shadowOf) {
    // Reuse exactly the same vertex/index buffers for the player's shadow.
    // Standard shadow rendering replaces this cheap, clipped colour pass
    // with a skinned depth material. The first-person lens owns the hands.
    const source=shadowOf.root.getObjectByName('Pacemaker');
    const material=new THREE.ShaderMaterial({
      colorWrite:false,depthWrite:false,depthTest:false,shadowSide:THREE.DoubleSide,
      vertexShader:'void main(){gl_Position=vec4(2.,2.,2.,1.);}',
      fragmentShader:'void main(){gl_FragColor=vec4(0.);}'
    });
    mesh=new THREE.SkinnedMesh(source.geometry,material);
    const bones=source.skeleton.bones.map(b=>turn.getObjectByName(b.name));
    mesh.bind(new THREE.Skeleton(bones,bones.map(()=>new THREE.Matrix4())),new THREE.Matrix4());
    mesh.boundingSphere=source.boundingSphere.clone();
    mesh.castShadow=true;
    mesh.name='Chase bike shadow';
    root.name='Chase rider';
  } else {
    const decal = equipment?.decal || {primary:null,accent:null}
    const grip = equipment?.gripStyle?.color || '#11151c'
    const palette = equipment && new Map([
      [0x347362,equipment.color], [0xf67524,equipment.kit.helmet],
      [0xd63839,equipment.kit.jersey], [0xe9453f,equipment.kit.jersey],
      [0x313c43,equipment.kit.helmet], [0xdcded7,0xfff7db],
      [0xb31521,equipment.kit.helmet], [0xa83034,equipment.kit.helmet],
      [0x5a2f88,decal.primary || equipment.color], [0x6c35b5,decal.accent || equipment.color],
      [0x4c7791,grip]
    ]);
    const builder = makeBuilder(palette);
    buildBike(builder, joints, equipment);
    if (!bikeOnly) buildRider(builder, joints);
    mesh = builder.finish();
    if (renderMode === 'showroom') {
      const previous = mesh.material;
      // The garage needs a deterministic studio finish. The race shader uses
      // environment reflections and a baked visibility mask, which can make
      // a painted bike read as a black silhouette in an isolated scene.
      mesh.material = new THREE.MeshStandardMaterial({
        name: 'Cloudbreak garage studio finish',
        vertexColors: true,
        roughness: .52,
        metalness: .12
      });
      previous.roughnessMap?.dispose();
      previous.metalnessMap?.dispose();
      previous.dispose();
    }
  }
  root.add(mesh);
  mesh.add(turn);

  const solve = createSolver();
  const frontScale = (equipment?.frontRadius ?? WHEEL_RADIUS) / WHEEL_RADIUS;
  const rearScale = (equipment?.rearRadius ?? WHEEL_RADIUS) / WHEEL_RADIUS;
  const width = [1,.87,1.11,1.04][equipment?.fitted.tires ?? 0];
  frontHub.scale.set(width, frontScale, frontScale);
  rearHub.scale.set(width, rearScale, rearScale);
  const rearRadius = rearHub.position.length();
  const rearAngle = Math.asin(rearHub.position.y / rearRadius);
  const eyeLocal = SHOCK_EYE.clone().sub(BB);
  const eyeAxis = SHOCK_EYE.clone().sub(SHOCK_MOUNT);
  const eyeLength = eyeAxis.length();
  eyeAxis.normalize();
  const a = V(), b = V(), toe = V();
  function update({
    time = 0, speed = 0, steer = 0, lean = 0, pitch = 0, air = 0, compress = 0,
    brake = 0, spin = 0, trick = null, pedal = 0, wheel = 0, press = 0, balance = 0, sprint = 0
  } = {}) {
    const moving = sat(speed / 7);
    const progress = sat(spin), tuck = sin(PI * progress);
    const unloaded = sat(air * 2.5) * sat(tuck * 7);
    const move = tuck * unloaded;
    const whip = sin(TAU * progress);
    const rebound = sin(time * 8.2) * .008 + sin(wheel * .64) * .005;
    const compression = sat(compress+.58*press);
    // Hands and shoes stay constrained to the bike throughout each trick.
    // A whip throws the rear to the side, a tabletop rolls the frame under
    // a counter-leaning torso. Both recover before either tyre is loaded.
    const table = trick === 'table', barspin = trick === 'barspin', tail = trick === 'whip' || trick === 'cutback';
    const sign = trick === 'reverse' || trick === 'cutback' || table ? -1 : 1;
    const hipDrive = sign * move;
    const fling = move * (1.023 + .18 * whip);
    const turnYaw = sign * (table ? .54 * fling : tail ? 1.23 * fling : progress * TAU - .19 * whip);
    const handle = -.095 * steer + .014 * sin(time * 4) * moving + hipDrive*(tail ? -.27 : table ? .21 : .24*whip)
      + (barspin ? .72 * sin(TAU * progress) : 0);
    const roll = -.96 * lean - hipDrive * ((table ? 1.03 : tail ? .53 : trick==='spin' ? -.398 : .49) + .12 * whip);
    const nose = ((tail ? .215 : table ? .19 : .335) * whip - .095 * move) * unloaded;
    // On the ground the tyre contact line is the roll axis. Move the pivot
    // towards the combined centre of mass only as the suspension unloads.
    // This keeps the wheels planted in banked turns.
    const pivotY = .77 * unloaded;
    const bankSin = Math.abs(sin(roll));
    turn.position.y = pivotY + max(0, .020 * bankSin, .032 * bankSin - .005);
    turn.rotation.set(nose, turnYaw, roll, 'YXZ');
    // The spring input comes from the terrain controller. Move the frame,
    // not the wheels. Solve rear travel on the swingarm arc; the fork slides
    // along the steering axis and its brake hose follows the lower joint.
    const travel = (.055 * compression + .009 * brake) * (1 - unloaded);
    bike.position.y = -pivotY - travel;
    const axleDrop = WHEEL_RADIUS * (1-rearScale);
    swingarm.rotation.x = rearAngle - Math.asin((rearHub.position.y + travel - axleDrop) / rearRadius);
    a.copy(eyeLocal).applyQuaternion(swingarm.quaternion).add(BB).sub(SHOCK_MOUNT);
    damper.scale.y = damper.scale.z = a.length() / eyeLength;
    damper.quaternion.setFromUnitVectors(eyeAxis, a.normalize());
    rearHub.rotation.x = -wheel/rearScale - swingarm.rotation.x;
    frontHub.rotation.x = -wheel/frontScale;
    steering.quaternion.setFromAxisAngle(STEER_AXIS, handle);
    // Caster changes the effective rolling radius in a turn. Compensate
    // along the stanchions, using the crown and shoulders of the tyre.
    a.copy(frontHub.position).applyQuaternion(steering.quaternion).add(HEAD);
    b.set(1, 0, 0).applyQuaternion(steering.quaternion);
    const sinRoll = sin(roll), cosRoll = cos(roll);
    const axisY = Math.abs(sinRoll * b.x + cosRoll * b.y);
    const radial = sqrt(max(0, 1 - axisY * axisY));
    const reach = max(WHEEL_RADIUS * frontScale * radial + .020 * axisY, .360 * frontScale * radial + .032 * axisY);
    const height = sinRoll * a.x + cosRoll * a.y + turn.position.y - pivotY;
    const correction = (1 - unloaded) * (reach - height) / max(.5, cosRoll);
    slider.position.copy(STEER_AXIS).multiplyScalar((travel + correction) / STEER_AXIS.y);
    crank.rotation.x = -pedal;

    const stroll = sin(pedal) * (.014 - .01 * unloaded);
    const drive = sprint * (1 - sat(air * 3));
    const sway = stroll + .046 * drive * sin(pedal) + .035 * lean + .065 * hipDrive;
    const bob = moving * (rebound + cos(pedal * 2) * .007) + .003 * sin(time * 2.33);
    const descent = Math.max(0, -pitch);
    const hipY = 1.023 + drive * (.087 + .02 * cos(pedal * 2)) + bob - .071 * compression - .071 * move - .019 * brake - .026 * descent - .046 * press;
    const hipZ = .206 - drive * .099 + .073 * brake + .036 * compression + .037 * unloaded - pitch * .082 + .043*balance;
    hip.position.set(sway, hipY, hipZ);
    hip.rotation.set(-.36 - .1 * compression, .038 * cos(pedal) + .08 * hipDrive, -.055 * sin(pedal));
    chest.position.copy(hip.position);
    const fold = -.78 - .135 * drive - .063 * moving - .116 * compression - .15 * move + descent * .337;
    const twist = .057 * cos(pedal) + .051 * steer + (tail ? -.12 : .23) * hipDrive;
    const bank = .54 * lean - .04 * sin(pedal) + (table ? .50 : .26) * hipDrive;
    chest.rotation.set(fold, twist, bank, 'ZYX');
    head.position.set(0, .674, -.017).applyQuaternion(chest.quaternion).add(hip.position);
    head.rotation.set(-.24 + .39 * descent + .045 * brake - .15 * move + .015 * sin(time * 5.6),
      -.17 * steer + .07 * cos(pedal) + (tail ? -.51 : .56) * hipDrive, .79 * lean + (table ? .63 : .31) * hipDrive, 'ZYX');

    for (const leg of legs) {
      const s = leg.side;
      // Pedal axle is the pivot of the flat shoe. The ankle therefore
      // changes height AND fore-aft position as the heel drops.
      toe.set(0, -s * CRANK_LENGTH * sin(pedal), -s * CRANK_LENGTH * cos(pedal));
      leg.shoe.position.copy(BB).add(toe);
      leg.shoe.position.x = CLEAT_X * s;
      leg.shoe.rotation.x = -.06 - .15 * s * sin(pedal - .52) + .12 * brake;
      a.set(.101 * s, 0, 0).applyQuaternion(hip.quaternion).add(hip.position);
      b.set(0, .099, .081).applyQuaternion(leg.shoe.quaternion).add(leg.shoe.position);
      solve(a, b, leg.thigh, leg.shin, THIGH, SHIN, s * (.128 + .09 * compression), .10, -1);
      a.set(.198 * s, .484, 0).applyQuaternion(chest.quaternion).add(chest.position);
      b.set(GRIP.x * s, GRIP.y + .036, GRIP.z + .042).sub(HEAD).applyQuaternion(steering.quaternion).add(HEAD);
      solve(a, b, leg.upper, leg.lower, UPPER, FORE, s * (.71 + .17 * compression), -.57, .74);
      leg.elbow.position.copy(leg.upper.position);
      leg.elbow.quaternion.slerpQuaternions(leg.upper.quaternion, leg.lower.quaternion, .5);
    }
  }
  update();
  if(!shadowOf)smoothJoints(mesh, renderMode !== 'showroom');
  function dispose() {
    mesh.skeleton.dispose();
    if (!shadowOf) {
      mesh.geometry.dispose();
      mesh.material.roughnessMap?.dispose();
    }
    mesh.material.dispose();
    root.removeFromParent();
  }
  return { root, update, dispose };
}
