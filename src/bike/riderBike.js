import {limitedBikes} from '../rewards/enabled.js'
import { V, TAU } from './riderGeometry.js';

export const WHEEL_RADIUS = .366;
export const HALF_BASE = .614;
export const CRANK_LENGTH = .162;
export const CLEAT_X = .144;
export const BB = V(0, .343, .174);
export const SHOCK_MOUNT = V(0, .56, -.122);
export const SHOCK_EYE = V(0, .587, .147);
export const HEAD = V(0, .90, -.385);
export const STEER_AXIS = V(0, .902, .43).normalize();
export const GRIP = V(.335, 1.008, -.36);
const { cos, sin } = Math;

export function buildBike(g, joints, equipment = null) {
  const { bind, paint, rod, sweep, cable, rim, brick, loft, oval } = g;
  const tire = paint(0x343232, 'tire'), tread = paint(0x393735, 'tire');
  const amber = paint(0xe3b046, 'ink'), brand = paint(0xdcded7, 'ink');
  const fit = equipment?.fitted || {};
  const compound = fit.tires || 0;
  const gum = paint([0x977549,0x373b40,0x594338,0x60646c][compound], 'hide'), ring = paint(0x15191c, 'resin');
  const steel = paint(0x9ca7ab, 'metal'), disc = paint(0xc2cccd, 'metal');
  const carbon = paint(0x242932, 'resin'), graphite = paint(0x3a434b, 'anodized');
  const spoke = paint(0x686c72, 'metal'), black = paint(0x11151c, 'tire');
  const frame = paint(0x347362, 'paint'), flash = paint(0xf67524, 'paint');
  const decal = paint(0x5a2f88, 'paint'), decalAccent = paint(0x6c35b5, 'ink');
  const barGrip = paint(0x4c7791, 'resin');
  const stanchion = paint(0xbf8c3b, 'anodized'), clamp = paint(0x1e242a, 'anodized');
  const { bike, steering, slider, swingarm, damper, crank, rearHub, frontHub, legs } = joints;
  // Both wheels have a recessed alloy rim, sidewall bead, crowned rubber,
  // offset shoulder blocks, crossed spokes, brake rotor and centre axle.
  for (const front of [true, false]) {
    bind(front ? frontHub : rearHub);
    const ringAt = (x, r, a) => [x, r * cos(a), r * sin(a)];
    rim([
      [-.019, .311, tire, .45], [-.027, .317, gum, .7], [-.032, .332, gum],
      [-.031, .345, tire], [-.024, .355, tire], [0, .360, tread], [.024, .355, tire],
      [.031, .345, tire], [.032, .332, gum], [.027, .317, gum, .7], [.019, .311, tire, .45],
      [-.019, .311, tire, .45]
    ], 64);
    rim([
      [-.014, .279, ring], [-.019, .298, carbon], [-.020, .313, graphite],
      [.020, .313, graphite], [.019, .298, carbon], [.014, .279, ring], [-.014, .279, ring]
    ], 56);
    const count = [52,44,38,52][compound];
    for (let i = 0; i < count; i++) {
      const a = i * TAU / count, s = i % 2 ? -1 : 1;
      if(compound===2) {
        for (const j of [-1,1])brick(ringAt(j*.012,.361,a),[.021,.015,.023],tread,a,-j*.41);
      } else if(compound!==1)brick(ringAt(s * .005, .362, a), [.032, .008, .014], tire, a, s * .25);
      const b = a + .057;
      brick(ringAt(s * .025, .354, b), [.015, compound===2?.02:.013, .020], tread, b, s * -.21);
      if(compound===3){
        brick(ringAt(s*.025,.362,b),[.007,.004,.008],disc,b);
        brick(ringAt(-s*.009,.367,a),[.006,.004,.007],disc,a);
      }
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const a = TAU * i / 3;
        const sideMark = (r, w, start, arc, mat) => rim([
          [s * r[0], r[1] + s * w, mat], [s * r[0], r[1] - s * w, mat]
        ], 4, start, arc);
        sideMark([.0325, .333], .005, a, .26, compound===3?disc:amber);
        sideMark([.0325, .333], .005, a + .29, .052, amber);
        sideMark([.0205, .301], .007, a + .72, .21, fit.decal ? decal : brand);
        sideMark([.0205, .301], .007, a + .97, .04, fit.decal ? decalAccent : flash);
      }
      if(limitedBikes)equipment?.rimStripes?.(rim,s,decal,decalAccent)
      const hubX = (front ? .032 : .027) * s;
      rod([hubX - .003, 0, 0], [hubX + .003, 0, 0], .033, clamp, 12);
      for (let i = 0; i < 14; i++) {
        const a = (i + (s > 0 ? .5 : 0)) * TAU / 14;
        const b = a + (i % 2 ? .91 : -.91);
        rod(ringAt(hubX, .026, b), ringAt(s * .006, .288, a), .00145, spoke, 4, false);
      }
    }
    rod([-.056, 0, 0], [.056, 0, 0], .019, steel, 10);
    rim([
      [-.046, .083, steel], [-.046, .104, disc], [-.043, .104, disc],
      [-.043, .083, steel], [-.046, .083, steel]
    ], 36);
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6;
      rod(ringAt(-.0445, .016, a), ringAt(-.0445, .088, a + .43), .007, graphite, 5, false);
    }
    if (!front) {
      for (let j = 0; j < 6; j++)
        rod([.03 + j * .006, 0, 0], [.033 + j * .006, 0, 0], .095 - .011 * j, j % 2 ? spoke : clamp, 14);
    }
  }
  bind(bike);
  const seat = [0, .724, .271];
  const topRise = ({trail:0,enduro:-.024,dh:-.068,free:-.086,jump:-.12})[equipment?.id] ?? 0;
  // Each livery has its own cuts as well as a two-colour palette.
  // The fractions and slant are measured along the main down-tube span.
  const bands = fit.decal && [
    null,
    [[1,.14,.2,.08,decalAccent],[1,.24,.29,.08,decal],[1,.33,.49,.08,decal],[1,.53,.86,.08,decal]],
    [[1,.11,.38,-.08,decal],[1,.43,.5,-.08,decalAccent],[1,.65,.85,.06,decal]],
    [[1,.14,.24,.1,decal],[1,.27,.35,.1,decal],[1,.38,.43,.1,decalAccent],[1,.62,.85,-.08,decal]],
    [[1,.11,.16,0,decal],[1,.19,.24,0,decal],[1,.28,.7,0,decalAccent],[1,.74,.79,0,decal],[1,.82,.87,0,decal]]
  ][fit.decal];
  // Moulded front triangle and rocker. Shapes deliberately taper at welds.
  sweep([
    [0, .796, -.432], [0, .741, -.407], [0, .394, .011], [0, .341, .122], BB
  ], [[.047, .037], [.038, .05], [.032, .045], [.033, .039], [.036, .032]], frame, 12, true, .62, {bands});
  sweep([seat, [0, .717 + topRise, .227], [0, .806 + topRise*.55, -.261], [0, .866, -.405]],
    [[.027, .026], [.023, .023], [.022, .028], [.033, .038]], frame, 10, true, .65,
    fit.decal ? {bands:[[1,.67,.73,-.04,decalAccent],[1,.76,.94,-.04,decal]]} : undefined);
  sweep([BB, [0, .427, .215], [0, .63, .236], seat],
    [[.033, .04], [.031, .032], [.026, .024], [.024, .022]], frame, 10, true, .63);
  rod([0, .758, -.451], [0, .928, -.369], [.047, .035], frame, 12);
  rod([0, .889, -.387], [0, .910, -.377], .037, flash, 12);
  rod([-.064, BB.y, BB.z], [.064, BB.y, BB.z], .047, clamp, 14);
  if (equipment?.id === 'dh' || equipment?.id === 'enduro') {
    sweep([[0,.737,-.361],[0,.671,-.226],[0,.625,-.109]], [.025,.029,.016], frame, 10);
    rod([0,.622,-.111],SHOCK_MOUNT,.018,steel,9);
  }
  if (equipment?.id === 'free' || equipment?.id === 'jump') {
    rod([0,.574,.232],[0,.387,.05],.021,frame,10);
  }
  for (const s of [-1, 1]) {
    bind(swingarm, BB);
    const dropout = [.075 * s, WHEEL_RADIUS, HALF_BASE];
    sweep([dropout, [s * .072, .321, .424], [s * .056, .33, .262], [s * .04, .343, .174]],
      [[.011, .015], [.014, .022], [.012, .019], [.02, .022]], graphite, 8, true, .7);
    sweep([dropout, [s * .057, .573, .383], [s * .042, .645, .259]],
      [[.014, .014], [.014, .017], [.021, .023]], frame, 8, true, .78);
    rod([s * .042, .645, .259], [s * .034, .587, .147], .025, clamp, 7);
    for (const [y, z] of [[.645, .259], [.587, .147], [.366, .614]])
      rod([s * .026, y, z], [s * (z > .5 ? .088 : .061), y, z], .013, steel, 8);
    bind(bike);
    // Broken bands on the down tube.
    if (!fit.decal) for (const t of [0, .031, .062]) {
      rod([s * .039, .62 - t, -.293 + t * 1.2], [s * .039, .56 - t, -.249 + t * 1.2], .005, flash, 5);
    }
  }
  // Air shock, polished shaft, saddle and rails.
  bind(damper, SHOCK_MOUNT);
  rod(SHOCK_EYE, SHOCK_MOUNT, .016, stanchion, 10);
  rod([0, .562, -.113], [0, .58, .062], .037, clamp, 10);
  rod([0, .57, -.024], [0, .575, .026], .038, flash, 10);
  if (equipment?.id==='dh' || equipment?.id==='free' || fit.suspension===2) {
    const coil = [];
    for(let k=0;k<=80;k++){
      const t=k/80, a=t*TAU*6.5;
      coil.push([.043*cos(a),.564+t*.018+.043*sin(a),-.087+.159*t]);
    }
    sweep(coil,.0065,fit.suspension===2?paint(0xeb603a,'anodized'):stanchion,6);
  } else if (fit.suspension===1) {
    rod([0,.561,-.108],[0,.575,.038],.046,graphite,16);
    rod([0,.573,.014],[0,.574,.029],.047,stanchion,16);
  }
  bind(bike);
  rod([0, .714, .27], [0, .817, .298], .016, graphite, 10);
  rod([0, .71, .268], [0, .741, .277], .025, carbon, 10);
  for (const s of [-1, 1])
    sweep([[s * .02, .837, .17], [s * .02, .806, .295], [s * .04, .844, .383]], .005, steel, 5);
  loft([[.821, .043, .109, .302], [.835, .069, .135, .304], [.853, .074, .141, .307], [.866, .06, .105, .333]],
    black, 16, .68, p => { p.x *= Math.min(1, .235 + (p.z - .155) * 3); p.y += (p.z - .3) * .09; });
  // Cassette, jockey wheels, chain loop and chain ring.
  rod([.063, BB.y, BB.z], [.073, BB.y, BB.z], .076, graphite, 24);
  rod([.073, BB.y, BB.z], [.081, BB.y, BB.z], .053, clamp, 14);
  bind(swingarm, BB);
  sweep([[.067, .369, .615], [.07, .296, .651], [.07, .205, .571]], .011, graphite, 6);
  for (const [y, z] of [[.294, .651], [.205, .571]]) rod([.057, y, z], [.07, y, z], .023, ring, 9);
  sweep([
    [.069, .419, .174], [.059, .413, .614], [.059, .37, .659], [.06, .318, .632],
    [.06, .298, .663], [.063, .19, .58], [.063, .187, .562],
    [.069, .269, .161], [.069, .302, .107], [.069, .37, .102], [.069, .419, .174]
  ], .004, steel, 5, false);
  bind(crank, BB);
  for (const s of [-1, 1]) {
    sweep([[s * .09, BB.y, BB.z], [s * .103, BB.y, BB.z - s * CRANK_LENGTH]],
      [[.011, .024], [.01, .016]], carbon, 8, true, .60);
    rod([s * .069, BB.y, BB.z], [s * .103, BB.y, BB.z], .016, steel, 10);
    rod([s * .101, BB.y, BB.z - s * CRANK_LENGTH], [s * CLEAT_X, BB.y, BB.z - s * CRANK_LENGTH], .008, steel, 8);
  }
  for (const leg of legs) {
    bind(leg.shoe);
    brick([0, 0, 0], [.106, .015, .097], clamp);
    brick([0, -.002, 0], [.112, .012, .07], flash);
  }
  bind(swingarm, BB);
  sweep([[-.064, .448, .52], [-.055, .445, .545], [-.047, .418, .532]], [.015, .025, .019], clamp, 8);
  if(fit.brakes===1)brick([-.059,.441,.544],[.039,.041,.058],stanchion,.67);
  rod([-.071, .441, .54], [-.033, .441, .54], .01, graphite, 8);
  cable([[-.04, .447, .554], [-.055, .566, .387], [-.03, .679, .247], [-.03, .783, -.22], [-.046, .827, -.35]], .0038, black, 12, 5, { from: 6, joint: bike });
  bind(steering, HEAD);
  // Dual-leg fork, seals and bridge.
  for (const s of [-1, 1]) {
    bind(steering, HEAD);
    rod([s * .063, .505, -.573], [s * .063, .88, -.408], .018, stanchion, 12);
    bind(slider, HEAD);
    sweep([[s * .063, .331, -.618], [s * .063, .389, -.615], [s * .063, .612, -.525], [s * .063, .673, -.498]],
      [.023, .025, .026, .025], carbon, 12);
    rod([s * .063, .661, -.504], [s * .063, .683, -.493], .028, ring, 12);
    rod([s * .063, .507, -.57], [s * .063, .578, -.539], .0265, fit.decal ? decal : flash, 12);
    rod([s * .048, WHEEL_RADIUS, -HALF_BASE], [s * .082, WHEEL_RADIUS, -HALF_BASE], .014, steel, 10);
  }
  sweep([[-.064, .646, -.515], [-.052, .747, -.54], [0, .769, -.565], [.052, .747, -.54], [.064, .646, -.515]], .016, carbon, 8);
  sweep([[-.062, .452, -.585], [-.05, .428, -.532], [-.049, .406, -.51]], [.014, .024, .019], clamp, 8);
  rod([-.065, .448, -.544], [-.033, .448, -.544], .011, graphite, 8);
  rod([-.063, .424, -.517], [-.033, .424, -.517], .009, graphite, 8);
  if(fit.brakes===1)brick([-.055,.435,-.534],[.037,.041,.064],stanchion,-.63);
  bind(steering, HEAD);
  rod([-.079, .855, -.419], [.079, .855, -.419], .032, graphite, 10);
  if (equipment?.id === 'dh') {
    rod([-.084,.925,-.382],[.084,.925,-.382],.025,carbon,12);
    for (const side of [-1,1]) rod([.063*side,.843,-.426],[.063*side,.944,-.376],.02,stanchion,12);
  }
  rod([0, .915, -.373], [0, 1.004, -.331], .019, carbon, 10);
  rod([0, .992, -.338], [0, .986, -.396], .027, graphite, 9);
  sweep([[-.39, 1.008, -.352], [-.205, 1.007, -.38], [-.101, .986, -.396],
    [.101, .986, -.396], [.205, 1.007, -.38], [.39, 1.008, -.352]], [.011, .013, .017, .017, .013, .011], clamp, 10);
  for (const s of [-1, 1]) {
    rod([s * .278, 1.008, -.369], [s * .394, 1.008, -.351], .017, barGrip, 10);
    rod([s * .265, 1.006, -.369], [s * .279, 1.006, -.368], .02, fit.grips ? barGrip : flash, 8);
    sweep([[s * .249, 1.002, -.378], [s * .232, .984, -.409], [s * .325, .965, -.417]], .005, steel, 5);
    cable([[s * .235, 1, -.397], [s * .141, .947, -.501], [s * -.024, .876, -.514],
      s > 0 ? [-.041, .81, -.358] : [-.052, .602, -.545], s > 0 ? [-.035, .804, -.315] : [-.05, .437, -.539]],
      .0033, ring, 12, 5, s < 0 ? { from: 8, joint: slider, origin: HEAD } : null);
  }
  bind(bike);
}
