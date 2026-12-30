import { HEAD, GRIP } from './riderBike.js';
const { sin, cos, abs, pow } = Math;

// Nominal length, in metres, of each articulated section.
export const UPPER = .316, FORE = .281, THIGH = .44, SHIN = .425;

export function buildRider(g, joints) {
  const { bind, paint, rod, sweep, cable, brick, loft, oval, quad } = g;
  const { hip, chest, head, steering, legs } = joints;
  const jersey = paint(0xd63839), hem = paint(0xb31521), piping = paint(0xff493b);
  const shoulder = paint(0xe9453f), crimson = paint(0x8a0f19), stitch = paint(0xffba66, 'ink');
  const pack = paint(0xa83034), webbing = paint(0x221f27), trim = paint(0x512433);
  const pocket = paint(0xbc4842), bright = paint(0xff6d2b, 'ink');
  const shorts = paint(0x444b45), panel = paint(0x343a39), seam = paint(0x242b2a);
  const skin = paint(0xb95e41, 'skin'), forearm = paint(0xce7953, 'skin');
  const armor = paint(0x252832, 'resin'), shell = paint(0x313c43, 'resin'), edge = paint(0x465057, 'resin');
  const chin = paint(0x12151d, 'hide'), lining = paint(0x0c1118);
  const boot = paint(0x302f36, 'hide'), sole = paint(0x15191f, 'tire');
  const buckle = paint(0x52555a, 'anodized');
  const mirror = paint(0x327582, 'glass'), reflection = paint(0xf79d37, 'glass');
  const vents = paint(0x080b10, 'tire');
  const wrinkle = (p, a, y) => {
    const f = sin(5 * a + 29 * y) * sin(3 * a - 17 * y);
    p.x += cos(a) * .005 * f;
    p.z += sin(a) * .005 * f;
    return .96 + .09 * f;
  };
  bind(hip);
  // One continuous waistband. The upper thigh rings meet this lower
  // perimeter exactly; their inner arcs turn down into the crotch seam.
  const waist = (p, t) => {
    const c = cos(t), z = sin(t);
    p.set(.192 * c, .015 - .046 * z, -.008 + .134 * z);
    return .86 - .14 * pow(abs(z), 15);
  };
  loft([
    [0, .192, .137], [.32, .186, .135], [.36, .186, .135, 0, 0, .93, seam],
    [.67, .183, .128, 0, 0, .92, seam], [.71, .181, .128],
    [1, .181, .123, -.004, 0, .90], [.104, .161, .114, -.007, 0, .64],
    [.121, .147, .098, -.005, 0, .55]
  ], shorts, 32, 1, (p, t, y, k) => {
    if (!k) return waist(p, t);
    if (k <= 5) {
      const c = cos(t), z = sin(t);
      p.set((.192 - .011 * y) * c, .015 - .046 * z + (.059 + .037 * z) * y,
        -.008 + .004 * y + (.134 - .011 * y) * z);
    } else p.y -= .009 * sin(t);
  }, false);
  bind(chest);
  // Torso axis follows the spine. The lower rows gather over the waistband;
  // small asymmetries and local occlusion keep the jersey legible at speed.
  loft([
    [.034, .172, .121, .0, 0, .50, crimson, hip], [.042, .193, .137, .0, 0, .78, hem, hip],
    [.054, .198, .141, .0, 0, .93, jersey, hip], [.077, .195, .144, .0, 0, 1, jersey, hip],
    [.091, .184, .133, .0, 0, .71, jersey, hip], [.125, .179, .127, .028, 0, .84],
    [.143, .187, .132, .024], [.158, .163, .119, .02, 0, .80],
    [.202, .161, .116, .022, 0, .76], [.25, .171, .121, .023],
    [.30, .176, .133, .019], [.35, .19, .139, .01],
    [.40, .205, .145, .003], [.45, .223, .135, 0],
    [.491, .23, .119, 0, 0, 1, shoulder], [.526, .215, .099, .002, 0, .96],
    [.548, .149, .085, .007, 0, .81], [.563, .091, .071, .004, 0, .52, hem]
  ], jersey, 32, .93, (p, a, y, k) => {
    if (k < 5) p.y += .022 * sin(a) + .008 * cos(3 * a + 8 * y);
    const side = cos(a), back = sin(a);
    const fold = sin(4 * a - y * 14) * sin(3 * a + y * 66);
    const dt = .009 * fold * (y > .25 ? .7 : 1);
    p.x += dt * side;
    p.z += dt * back;
    const armpit = pow(abs(side), 7) * Math.max(0, 1 - Math.abs(y - .373) * 7);
    const shade = Math.max(0, back) * Math.min(1, Math.max(0, (y - .1) * 14));
    return (1 + fold * .19) * (1 - .54 * armpit - .39 * shade);
  });
  loft([[.543, .102, .083, .009], [.557, .096, .081, .008], [.565, .088, .077, .008]], crimson, 18);
  loft([[.53, .068, .070, .003, 0, .43], [.593, .066, .069, .007, 0, .72], [.66, .064, .069, .01, 0, .61]], skin, 14);
  const packStart = g.mark();
  // Low-profile hydration pack. Back, gusset, front zip, straps and bungee
  // are separate surfaces so they survive side-on views during the whip.
  loft([
    [.16, .085, .038, .153, 0, .38], [.194, .133, .054, .163, 0, .58],
    [.26, .15, .066, .166], [.385, .149, .071, .16], [.466, .139, .061, .157],
    [.512, .11, .049, .135, 0, .94], [.542, .064, .036, .113, 0, .87]
  ], trim, 20, .73);
  loft([
    [.188, .091, .032, .193, 0, .61], [.217, .129, .041, .208, 0, .86],
    [.253, .141, .052, .205], [.325, .143, .056, .203],
    [.403, .132, .052, .202], [.471, .123, .043, .187],
    [.508, .088, .033, .167, 0, .94], [.524, .05, .021, .148]
  ], pack, 20, .78, wrinkle);
  loft([
    [.213, .078, .022, .23, 0, .61], [.233, .10, .027, .233],
    [.276, .109, .031, .239], [.32, .109, .032, .236], [.366, .092, .022, .237],
    [.393, .05, .018, .235]
  ], pocket, 24, .72, (p, a, y) => {
    const f = sin(7 * a + 44 * y) * cos(13 * a - 19 * y);
    p.z += .0025 * f;
    return .93 + .11 * f;
  });
  loft([[.168, .176, .139, .03, 0, .77], [.192, .173, .137, .03]], webbing, 20, .75);
  brick([0, .182, -.108], [.066, .031, .016], armor);
  cable([[-.039, .509, .145], [-.04, .55, .147], [.009, .558, .143], [.064, .523, .144]], .007, webbing, 9);
  for (const s of [-1, 1]) {
    const sx = .11 * s;
    sweep([
      [s * .125, .21, .124], [s * .182, .244, .057], [s * .17, .268, -.079],
      [s * .128, .323, -.111], [s * .115, .421, -.13], [s * .119, .506, -.099],
      [s * .123, .549, -.054], [s * .122, .562, .01], [s * .12, .544, .084], [sx, .464, .162]
    ], [.017, .016, .017, [.019, .008], [.025, .01], [.026, .011], [.026, .011], [.024, .011], [.024, .011], .022], webbing, 8, true, .55);
    brick([s * .112, .415, -.136], [.039, .038, .014], buckle, -.07);
    cable([
      [s * .089, .222, .245], [s * .126, .287, .233], [s * .12, .39, .233],
      [s * .106, .46, .215], [s * .061, .502, .192], [0, .507, .19]
    ], .0055, trim, 15);
    cable([[s * .105, .312, .254], [s * .066, .356, .263], [0, .387, .256]], .004, crimson, 8);
    cable([[s * .097, .343, .252], [s * .038, .298, .271], [s * -.083, .254, .261]], .0034, trim, 11);
    cable([[s * .093, .339, .249], [s * .038, .386, .258], [s * -.073, .427, .246]], .0036, trim, 11);
    rod([s * .071, .426, .225], [s * .073, .427, .249], .008, webbing, 7);
    rod([s * .083, .254, .249], [s * .083, .254, .265], .007, webbing, 7);
    cable([[s * .134, .363, .218], [s * .149, .324, .198], [s * .144, .265, .159]], .008, webbing, 7);
    rod([s * .094, .253, .255], [s * .076, .235, .255], .006, stitch, 5);
    brick([s * .113, .328, .248], [.022, .049, .008], webbing, 0, s * .38);
    brick([s * .114, .334, .252], [.017, .014, .009], buckle, 0, s * .38);
    cable([[s * .144, .223, .15], [s * .136, .17, .14], [s * .137, .136, .158]], .006, webbing, 6);
  }
  cable([[.107, .456, .218], [.116, .445, .233], [.112, .409, .247]], .0038, webbing, 6);
  brick([.112, .409, .249], [.014, .022, .006], stitch, 0, .39);
  rod([-.112, .391, -.14], [.112, .391, -.14], .011, webbing, 5);
  cable([[-.11, .54, .113], [-.156, .55, -.029], [-.177, .472, -.11], [-.161, .393, -.128]], .005, paint(0x3c90a0, 'hide'));
  quad([-.019, .439, .247], [0, .454, .24], [.019, .439, .247], [0, .426, .251], stitch, true);
  // Extend the pack toward the hips without shifting the chest buckle.
  // The straps transition from chest to pack around the rib cage.
  g.reshape(packStart, p => {
    const t = Math.min(1, Math.max(0, (p.z - .035) / .111));
    p.y += (p.y - .53) * .235 * t;
    p.z -= .009 * t;
    p.x *= 1 - .045 * t;
  });
  // Helmet: a faceted in-mould outer shell, vented crown, projecting sun
  // peak, wraparound mirrored eye shield and a separate chinguard.
  bind(head);
  loft([
    [-.127, .052, .058, -.042, 0, .64], [-.116, .066, .076, -.031],
    [-.078, .079, .093, -.018], [-.036, .083, .10, -.008], [.032, .083, .092, .003]
  ], chin, 14, .85);
  loft([[-.121, .054, .037, -.086], [-.080, .075, .041, -.077], [-.039, .068, .032, -.077]], lining, 14, .85);
  loft([
    [-.084, .079, .066, .048], [-.044, .104, .093, .034],
    [.002, .114, .121, .01], [.061, .11, .123, .011], [.106, .089, .093, .01]
  ], lining, 16, .8);
  loft([
    [-.092, .083, .06, .069, 0, .5], [-.069, .107, .081, .064, 0, .76],
    [-.022, .124, .116, .034], [.025, .126, .147, .01], [.057, .126, .141, .011],
    [.069, .124, .137, .012], [.082, .118, .133, .012], [.096, .113, .124, .012],
    [.107, .106, .115, .013], [.117, .097, .106, .014], [.126, .086, .093, .016],
    [.133, .075, .082, .018], [.139, .058, .063, .019], [.143, .041, .047, .019],
    [.146, .024, .031, .019], [.147, .008, .011, .019]
  ], shell, 64, .84, (p, a, y) => {
    const smooth = x => Math.min(1, Math.max(0, x));
    const zone = smooth((y - .055) / .023) * smooth((.139 - y) / .016);
    const j = Math.round(Math.acos(Math.abs(cos(a))) * 32 / Math.PI);
    const vent = (j === 7 || j === 8 || j === 12 || j === 13) ? zone : 0;
    p.y += Math.max(0, -sin(a)) * .01 - .009 * vent;
    p.x *= 1 - .037 * vent;
    p.z *= 1 - .061 * vent;
    return (1 + .12 * sin(6 * a + .28)) * (1 - vent * .96);
  });
  for (const s of [-1, 1]) {
    // Flush stripes and covered ear ports, with a visor fastener on each side.
    quad([s * .095, .048, .117], [s * .088, .05, .126], [s * .052, .016, .154], [s * .057, .012, .152], edge, true);
    quad([s * .091, .034, .126], [s * .086, .036, .132], [s * .059, .009, .152], [s * .062, .005, .151], bright, true);
    for (let i = 0; i < 3; i++) {
      const z = .022 + .017 * i;
      rod([s * .124, .016, z], [s * .123, .036, z - .009], .004, vents, 5);
    }
    rod([s * .117, .011, -.036], [s * .132, .011, -.036], .018, edge, 8);
    rod([s * .131, .011, -.036], [s * .135, .011, -.036], .008, buckle, 8);
    sweep([
      [s * .107, .016, .021], [s * .099, -.065, .016], [s * .086, -.107, -.014],
      [s * .076, -.124, -.106], [s * .047, -.119, -.145], [0, -.113, -.154]
    ], [[.016, .024], [.021, .038], [.02, .036], [.015, .025], [.016, .023], [.016, .02]], armor, 8, true, .68);
    rod([s * .11, -.074, .004], [s * .091, -.11, -.093], .006, edge, 5);
    rod([s * .102, -.037, .006], [s * .066, -.137, -.055], .009, chin, 5);
    loft([[-.051, .013, .048, .045, s * .113], [-.016, .014, .055, .041, s * .116]], webbing, 8, .58);
  }
  loft([[-.136, .045, .013, -.159], [-.111, .052, .017, -.154], [-.072, .035, .023, -.137]], chin, 10, .64);
  for (let i = 0; i < 3; i++) {
    const y = -.119 + i * .011, z = -.173 + i * .003;
    rod([-.029, y, z], [.029, y, z], .0027, edge, 5);
  }
  loft([[-.049, .092, .048, -.084], [-.028, .109, .054, -.082], [.016, .109, .053, -.084], [.025, .096, .039, -.082]], chin, 20, .74);
  loft([
    [-.044, .086, .044, -.093, 0, .69], [-.026, .103, .047, -.095],
    [.008, .108, .051, -.092, 0, 1, reflection], [.016, .095, .045, -.094]
  ], mirror, 20, .8, (p, a, y) => { if (y < 0) p.y += .018 * pow(abs(sin(a)), 14); });
  loft([[.038, .128, .08, -.108], [.046, .13, .084, -.108], [.056, .111, .069, -.093]],
    shell, 16, .61, p => { p.y += (p.z + .1) * .135 - .016 * Math.abs(p.x) / .13; });
  brick([0, -.021, .152], [.076, .021, .008], lining, .29);
  brick([0, -.017, .157], [.038, .007, .006], bright, .29);
  for (const leg of legs) {
    const { side: s, upper, lower, elbow, thigh, shin, shoe } = leg;
    bind(upper);
    loft([
      [.093, .077, .079, 0, 0, .58, hem], [.105, .079, .081, 0, 0, .79],
      [.118, .081, .08], [.153, .077, .074, .002, 0, .78],
      [.203, .084, .085], [.256, .092, .091, .004, 0, .99, shoulder],
      [.31, .083, .085], [.357, .067, .063], [.376, .032, .04, .003, 0, .92]
    ], jersey, 16, .9, wrinkle);
    loft([[.099, .081, .082], [.107, .081, .082]], hem, 14);
    quad([s * .092, .237, .018], [s * .092, .245, .015], [s * .089, .231, -.019], [s * .089, .223, -.018], stitch, true);
    quad([s * .089, .227, .018], [s * .089, .231, .017], [s * .087, .219, -.018], [s * .087, .215, -.018], piping, true);
    bind(lower);
    loft([
      [-.029, .027, .028, 0, 0, .54], [.012, .032, .032],
      [.064, .034, .035], [.119, .039, .040, .004], [.171, .045, .048, .002],
      [.204, .048, .046], [.224, .045, .045, 0, 0, .86],
      [-.013, .044, .047, 0, 0, .89, forearm, elbow],
      [.012, .043, .046, 0, 0, .96, skin, elbow],
      [.056, .046, .048, 0, 0, .99, forearm, upper],
      [.088, .052, .054, 0, 0, .88, skin, upper],
      [.112, .053, .056, 0, 0, .64, skin, upper],
      [.156, .055, .06, 0, 0, .56, skin, upper]
    ], forearm, 16, .97, (p, a, y, k) => {
      const shadow = .91 - .09 * cos(a) * s;
      return k > 5 && k < 10 ? shadow * (.91 + .09 * cos(a) * s) : shadow;
    });
    loft([[.001, .035, .037], [.036, .036, .036], [.046, .035, .037]], chin, 12, .86);
    loft([[.038, .037, .038], [.044, .037, .038]], bright, 12);
    // Fingers and palm share the bar joint, so the grip never slides
    // along the handle, even while counter-steering at the apex.
    bind(steering, HEAD);
    const x = s * GRIP.x, y = GRIP.y, z = GRIP.z;
    oval([x, y + .021, z + .015], [.052, .034, .049], chin, 12, 6);
    oval([x, y + .04, z + .003], [.045, .019, .033], edge, 10, 5);
    rod([x - .021, y + .057, z], [x + .021, y + .057, z], .004, bright, 4);
    for (let j = 0; j < 4; j++) {
      const d = (j - 1.5) * .02 * s;
      const f = j === 0 ? .034 : 0;
      sweep([[x + d, y + .034, z - .005], [x + d, y + .017 - f * .58, z - .027 - f],
        [x + d, y - .014 - f * .59, z - .024 - f], [x + d, y - .023 - f * .48, z - f]], .011, chin, 6);
    }
    rod([x - s * .032, y + .017, z + .029], [x - s * .061, y - .019, z + .012], .015, chin, 7);

    bind(thigh);
    loft([
      [.022, .073, .077, 0, 0, .61], [.037, .085, .086, 0, 0, .81],
      [.064, .09, .095], [.093, .081, .091, .001, 0, .83], [.126, .093, .100],
      [.17, .094, .102, -.005], [.232, .093, .106, -.007],
      [.285, .095, .107, 0, 0, .92], [.33, .096, .112, 0, 0, .89],
      [.36, .097, .12, 0, 0, .86, shorts, hip],
      [.39, .101, .13, 0, 0, .87, shorts, hip],
      [.415, .102, .124, 0, 0, .94, shorts, hip],
      [.44, .09, .1, 0, 0, .94, shorts, hip]
    ], shorts, 24, .89, (p, a, y, k) => {
      if (k < 9) {
        p.y += p.z * Math.max(0, (k - 5) * .213);
        if (p.z < 0) p.z *= 1 - Math.max(0, k - 6) * .08;
        return wrinkle(p, a, y);
      }
      // Both sides share an identical crotch curve and the outer angles
      // are remapped to half of the 32-point waistband.
      const t = Math.atan2(sin(a), s * cos(a));
      const outer = abs(t) < Math.PI * 2 / 3 + .001;
      const seam = k === 12;
      if (seam && outer) return waist(p, s > 0 ? t * .75 : Math.PI - t * .75);
      if (seam) {
        const q = (abs(t) - Math.PI * 2 / 3) * 1.5;
        p.set(0, .015 - .046 * cos(q) * Math.sign(t) - .119 * sin(q), -.008 + .134 * cos(q) * Math.sign(t));
        return .65;
      }
      if (k === 11) {
        const transition = Math.max(-1, Math.min(1, t * 3 / (Math.PI * 2)));
        const fi = transition * Math.PI / 2;
        const gather = Math.max(0, -cos(t));
        p.x = s * (.108 * cos(fi) + .045 + .044 * cos(t));
        if (p.x * s < .008) p.x = s * .008;
        p.y = -.004 - .060 * sin(t) - .086 * gather;
        const front = outer ? sin(fi) : cos((abs(t) - Math.PI * 2 / 3) * 1.5) * Math.sign(t);
        p.z = -.014 + .109 * front + .037 * sin(t);
        return .99 - .30 * gather;
      }
      const h = k === 9 ? 0 : 1;
      p.x = s * (.109 + .096 * cos(t) - h * .012);
      p.y = -.043 - .081 * sin(t) + h * (.022 + .012 * sin(t)) - Math.max(0, -cos(t)) * (.054 + h * .021);
      p.z = -.062 + .117 * sin(t) + h * (.038 + .022 * sin(t));
      if (sin(t) > 0) p.z += (.004 + .003 * h) * sin(t);
      return .97 - .33 * Math.max(0, -cos(t));
    }, false);
    for (const z of [-.054, .068]) {
      const x = .093 * s;
      rod([x, .09, z], [x, .237, z + .002], .002, seam, 5);
    }
    loft([[.014, .085, .089], [.043, .089, .094]], seam, 14, .83);
    loft([
      [.122, .02, .063, .02, s * .085, .88], [.151, .025, .073, .02, s * .085],
      [.237, .022, .075, .024, s * .093], [.266, .021, .067, .026, s * .093]
    ], panel, 10, .52);
    rod([s * .114, .243, -.026], [s * .114, .247, .061], .004, buckle, 5);
    bind(shin);
    loft([
      [-.013, .037, .045, 0, 0, .59], [.066, .037, .046], [.142, .043, .052, .003],
      [.203, .052, .061, .014], [.25, .058, .068, .013],
      [.316, .061, .059, .008], [.373, .052, .057], [.428, .05, .056]
    ], skin, 14);
    loft([[-.024, .042, .051, 0, 0, .71], [.062, .04, .049], [.151, .049, .059, .003]], seam, 12);
    loft([[.122, .048, .059, .003], [.132, .049, .06, .003]], hem, 12);
    loft([[.276, .069, .073, .009], [.314, .072, .072, .005], [.39, .07, .071],
      [.427, .069, .068], [.467, .065, .064], [.484, .05, .044]], panel, 12, .84);
    loft([[.306, .045, .023, -.053], [.373, .061, .036, -.052],
      [.441, .067, .041, -.054], [.475, .046, .024, -.05]], armor, 12, .78);
    loft([[.281, .07, .076, .011], [.308, .074, .076, .011]], webbing, 12);
    bind(shoe);
    // Flat pedal shoe. The sole rests on the exposed cage of the pedal.
    loft([[.008, .052, .131, .029], [.023, .058, .145, .03], [.032, .06, .147, .03]],
      sole, 16, .55, p => { p.y += Math.max(0, -.072 - p.z) * .34; });
    loft([[.027, .059, .147, .03, 0, .72], [.046, .058, .143, .03],
      [.069, .057, .129, .035], [.084, .053, .091, .061], [.115, .051, .068, .083],
      [.122, .047, .058, .087]], boot, 16, .67);
    loft([[.094, .056, .077, .075], [.121, .054, .069, .082]], seam, 14, .72);
    for (let j = 0; j < 3; j++)
      rod([-.04, .074 + j * .009, -.034 + j * .022], [.04, .074 + j * .009, -.034 + j * .022], .006, buckle, 5);
    brick([0, .061, .166], [.057, .023, .01], bright, -.33);
    rod([s * .056, .049, .066], [s * .052, .076, .117], .005, bright, 5);
  }
}
