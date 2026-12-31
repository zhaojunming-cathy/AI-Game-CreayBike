import * as THREE from 'three';
import { baked } from './riderOcclusion.js';

// All parts are authored in joint-local metres. One indexed skin, with rigid weights
// in the hinge regions, keeps the complete rider + drivetrain in one draw per pass.
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const TAU = Math.PI * 2;
const { cos, sin, abs, sign, pow } = Math;
const px = V(1, 0, 0), py = V(0, 1, 0), pz = V(0, 0, 1);
const asVec = a => a.isVector3 ? a : V(...a);
const superEllipse = (n, e) => e === 1 ? n : sign(n) * pow(abs(n), e);
const profiles = {
  cloth: [.90, 0], hide: [.73, 0], skin: [.60, 0], tire: [.84, 0],
  resin: [.38, .11], anodized: [.31, .58], metal: [.25, .84],
  glass: [.12, .42], paint: [.30, .24], ink: [.51, .14]
};

export function makeBuilder(palette = null) {
  const pos = [], rgb = [], tex = [], joints = [], weights = [], indices = [];
  const bones = [], materials = [], paintCache = new Map();
  let bone = -1, jointOrigin = V();
  function jointIndex(joint) {
    const i = bones.indexOf(joint);
    return i < 0 ? bones.push(joint) - 1 : i;
  }
  function bind(joint, origin = V()) {
    bone = jointIndex(joint);
    jointOrigin = asVec(origin);
  }
  function paint(color, finish = 'cloth') {
    const key = color * 16 + Object.keys(profiles).indexOf(finish);
    if (!paintCache.has(key)) {
      const c = new THREE.Color(palette?.get(color) ?? color);
      let index = materials.indexOf(finish);
      if (index < 0) index = materials.push(finish) - 1;
      paintCache.set(key, { r: c.r, g: c.g, b: c.b, index });
    }
    return paintCache.get(key);
  }
  function vertex(p, m, ao = 1) {
    pos.push(p.x - jointOrigin.x, p.y - jointOrigin.y, p.z - jointOrigin.z);
    rgb.push(m.r * ao, m.g * ao, m.b * ao);
    tex.push(m.index + .5, .5);
    joints.push(bone, 0, 0, 0);
    weights.push(255, 0, 0, 0);
    return pos.length / 3 - 1;
  }
  function join(lo, hi, n) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      indices.push(lo + i, hi + i, hi + j, lo + i, hi + j, lo + j);
    }
  }
  function caps(base, n, reverse) {
    const first = pos.length / 3;
    for (let j = 0; j < n; j++) {
      const v = (base + j) * 3;
      pos.push(pos[v], pos[v + 1], pos[v + 2]);
      rgb.push(rgb[v], rgb[v + 1], rgb[v + 2]);
      tex.push(tex[(base + j) * 2], .5);
      joints.push(joints[(base + j) * 4], 0, 0, 0);
      weights.push(255, 0, 0, 0);
    }
    for (let i = 2; i < n; i++) {
      if (reverse) indices.push(first, first + i, first + i - 1);
      else indices.push(first, first + i - 1, first + i);
    }
  }
  // Sections go heel to crown [+Y]. Per section:
  // [height, transverse radius, sagittal radius, z, x, occlusion, material, joint].
  // Adjacent rings may be owned by different joints. Triangles remain
  // connected through the hinge, without coplanar caps or gaps.
  function loft(rows, m, n = 12, exponent = 1, sculpt, closed = true) {
    const base = pos.length / 3, p = V(), defaultBone = bone;
    for (let k = 0; k < rows.length; k++) {
      const [y, rx, rz, z = 0, x = 0, ao = 1, mat = m, joint] = rows[k];
      bone = joint ? jointIndex(joint) : defaultBone;
      for (let j = 0; j < n; j++) {
        const a = TAU * j / n;
        p.set(x + rx * superEllipse(cos(a), exponent), y, z + rz * superEllipse(sin(a), exponent));
        const light = sculpt ? (sculpt(p, a, y, k) ?? 1) : 1;
        vertex(p, mat, light * ao);
      }
      if (k) join(base + (k - 1) * n, base + k * n, n);
    }
    bone = defaultBone;
    if (closed) {
      caps(base, n, false);
      caps(base + (rows.length - 1) * n, n, true);
    }
  }
  function oval(c, r, m, around = 12, bands = 7) {
    const [x, y, z] = c;
    const rows = [];
    for (let i = 0; i <= bands; i++) {
      const a = (i / bands - .5) * 3.08;
      rows.push([y + r[1] * sin(a), r[0] * cos(a), r[2] * cos(a), z, x, .87 + .13 * sin(a)]);
    }
    loft(rows, m, around);
  }
  // Parallel-transport a section along the path, preserving its orientation
  // through changes in pitch. A straight tube can use a radius per endpoint.
  function sweep(points, radius, m, n = 8, close = true, exponent = 1, options) {
    const base = pos.length / 3, p = V(), t = V(), x = V(), z = V();
    const path = points.map(asVec);
    const original = bone, origin = jointOrigin;
    for (let i = 0; i < path.length; i++) {
      if (i === options?.from) bind(options.joint, options.origin);
      t.subVectors(path[Math.min(i + 1, path.length - 1)], path[Math.max(0, i - 1)]).normalize();
      if (!i) x.copy(abs(t.x) < .95 ? px : py);
      x.addScaledVector(t, -t.dot(x)).normalize();
      z.crossVectors(x, t);
      const r = Array.isArray(radius) ? radius[i] : radius;
      const [rx, rz] = Array.isArray(r) ? r : [r, r];
      for (let j = 0; j < n; j++) {
        const a = TAU * j / n;
        p.copy(path[i])
          .addScaledVector(x, rx * superEllipse(cos(a), exponent))
          .addScaledVector(z, rz * superEllipse(sin(a), exponent));
        vertex(p, m);
      }
      if (i) join(base + (i - 1) * n, base + i * n, n);
    }
    bone = original; jointOrigin = origin;
    if (close) {
      caps(base, n, false);
      caps(base + (path.length - 1) * n, n, true);
    }
    // Wrap printed bands around the actual tapered tube, using the same
    // section vertices as its shell. Lift the film just above the paint.
    if (options?.bands) {
      const a = V(), b = V();
      for (const [section, start, end, skew, ink] of options.bands) {
        const edge = pos.length / 3;
        for (const t of [start, end]) for (let j = 0; j < n; j++) {
          const k = base + section * n + j;
          a.fromArray(pos, k * 3).add(origin);
          b.fromArray(pos, (k + n) * 3).add(origin);
          const u = t + skew * sin(TAU * j / n);
          const centre = p.lerpVectors(path[section], path[section + 1], u);
          vertex(a.lerp(b, u).sub(centre).multiplyScalar(1.025).add(centre), ink);
        }
        join(edge, edge + n, n);
      }
    }
  }
  const rod = (a, b, r, m, n = 8, close = true) => sweep([a, b], r, m, n, close);
  function cable(path, r, m, segments = 12, n = 5, attach) {
    const curve = new THREE.CatmullRomCurve3(path.map(asVec));
    sweep(curve.getPoints(segments), r, m, n, false, 1, attach);
  }
  // A wheel profile specified by [axial offset, radial distance, material,
  // local contact shadow]. Profile winds through the inner edge first.
  function rim(profile, n = 56, startAngle = 0, arc = TAU) {
    const base = pos.length / 3, p = V(), k = profile.length;
    const full = arc === TAU;
    for (let i = 0; i < (full ? n : n + 1); i++) {
      const a = startAngle + arc * i / n;
      for (let j = 0; j < k; j++) {
        const [x, r, m, ao = 1] = profile[j];
        vertex(p.set(x, r * cos(a), r * sin(a)), m, ao);
      }
    }
    for (let i = 0; i < n; i++) {
      const a = base + i * k, b = i === n - 1 && full ? base : a + k;
      for (let j = 0; j < k - 1; j++)
        indices.push(a + j, b + j, b + j + 1, a + j, b + j + 1, a + j + 1);
    }
  }
  function quad(a, b, c, d, m, both = false) {
    const base = pos.length / 3;
    vertex(asVec(a), m); vertex(asVec(b), m); vertex(asVec(c), m); vertex(asVec(d), m);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    if (both) quad(d, c, b, a, m);
  }
  function brick(center, dimensions, m, rotX = 0, rotY = 0) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, 0));
    const c = asVec(center);
    const [w, h, d] = dimensions.map(v => v * .5);
    const u = px.clone().applyQuaternion(q).multiplyScalar(w);
    const v = py.clone().applyQuaternion(q).multiplyScalar(h);
    const w0 = pz.clone().applyQuaternion(q).multiplyScalar(d);
    const pts = Array.from({ length: 8 }, (_, i) => c.clone()
      .addScaledVector(u, (i & 1) ? 1 : -1)
      .addScaledVector(v, (i & 2) ? 1 : -1)
      .addScaledVector(w0, (i & 4) ? 1 : -1));
    for (const [a, b, c, d] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4],
      [2, 6, 7, 3], [1, 3, 7, 5], [0, 4, 6, 2]]) quad(pts[a], pts[b], pts[c], pts[d], m);
  }
  const mark = () => pos.length;
  function reshape(start, fn) {
    const p = V();
    for (let i = start; i < pos.length; i += 3) {
      p.fromArray(pos, i);
      fn(p);
      p.toArray(pos, i);
    }
  }
  function finish() {
    const geometry = new THREE.BufferGeometry();
    const data = new Uint8Array(materials.length * 4);
    for (let i = 0; i < materials.length; i++) {
      const [rough, metallic] = profiles[materials[i]];
      data.set([255, Math.round(255 * rough), Math.round(255 * metallic), 255], i * 4);
    }
    const lut = new THREE.DataTexture(data, materials.length, 1);
    lut.needsUpdate = true;
    for (let i = 0; i < tex.length; i += 2) tex[i] /= materials.length;
    geometry.setIndex(indices);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
    geometry.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(joints, 4));
    geometry.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(weights, 4, true));
    const material = new THREE.MeshStandardMaterial({
      name: 'Jersey / woven nylon / carbon / alloys',
      vertexColors: true, roughness: 1, metalness: 1, roughnessMap: lut, metalnessMap: lut
    });
    const skin = new THREE.SkinnedMesh(geometry, material);
    skin.name = 'Pacemaker';
    skin.receiveShadow = true;
    skin.castShadow = true;
    const skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
    skin.bind(skeleton, new THREE.Matrix4());
    skin.boundingSphere = new THREE.Sphere(V(0, .8, 0), 1.65);
    return skin;
  }
  return { bind, paint, loft, oval, sweep, rod, cable, rim, quad, brick, mark, reshape, finish };
}

// Faces crossing a joint must be smoothed in the assembled pose, then
// transformed back into each vertex's joint frame. Treating local origins
// as one space would give boundary triangles discontinuous or inverted normals.
export function smoothJoints(mesh, stylized = true) {
  const geo = mesh.geometry;
  mesh.updateMatrixWorld(true);
  const local = geo.getAttribute('position');
  const posed = local.clone();
  const p = V();
  const index = geo.getAttribute('skinIndex');
  const bones = mesh.skeleton.bones;
  const inverse = bones.map(b => b.matrixWorld.clone().invert());
  const visibility = atob(baked);
  const valid = visibility.length === local.count;
  const shading = new Float32Array(local.count * 4);
  for (let i = 0; i < local.count; i++) {
    p.fromBufferAttribute(local, i).applyMatrix4(bones[index.getX(i)].matrixWorld);
    posed.setXYZ(i, p.x, p.y, p.z);
    const k = i * 4;
    shading[k] = p.x; shading[k + 1] = p.y; shading[k + 2] = p.z;
    shading[k + 3] = valid ? visibility.charCodeAt(i) / 255 : 1;
  }
  geo.setAttribute('riderData', new THREE.BufferAttribute(shading, 4));
  if (stylized) {
    mesh.material.onBeforeCompile = shadeRider;
    mesh.material.customProgramCacheKey = () => 'ridge-rider-1';
  }
  geo.setAttribute('position', posed);
  geo.computeVertexNormals();
  geo.setAttribute('position', local);
  const normals = geo.getAttribute('normal');
  // The two saddle panels share a curved crotch seam. Weld only their
  // coincident normals; retain separate vertex colors for the piping.
  const pelvis = bones.findIndex(b => b.name === 'pelvis');
  const seams = new Map();
  for (let i = 0; i < local.count; i++) {
    if (index.getX(i) !== pelvis) continue;
    const key = [local.getX(i), local.getY(i), local.getZ(i)].map(x => Math.round(x * 1e5)).join(',');
    if (!seams.has(key)) seams.set(key, []);
    seams.get(key).push(i);
  }
  const v = V();
  for (const ids of seams.values()) {
    if (ids.length < 2) continue;
    p.set(0, 0, 0);
    for (const i of ids) p.add(v.fromBufferAttribute(normals, i));
    p.normalize();
    for (const i of ids) normals.setXYZ(i, p.x, p.y, p.z);
  }
  for (let i = 0; i < local.count; i++) {
    p.fromBufferAttribute(normals, i).transformDirection(inverse[index.getX(i)]);
    normals.setXYZ(i, p.x, p.y, p.z);
  }
}

// Keep the fibre pattern in bind-pose space. Screen-space derivatives
// suppress the smaller weave as the lead rider pulls away.
function shadeRider(shader) {
  shader.vertexShader = 'attribute vec4 riderData; varying vec4 vRider;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRider = riderData;');
  shader.fragmentShader = 'varying vec4 vRider;\n' + shader.fragmentShader
    // An opaque mesh can carry a velocity-class mask in the HDR alpha channel.
    .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a=0.;')
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      float cloth = smoothstep(.67, .89, roughnessFactor);
      vec3 p = vRider.xyz;
      float fine = 1.0 - smoothstep(.0012, .006, length(fwidth(p)));
      float med = 1.0 - smoothstep(.008, .029, length(fwidth(p)));
      float fold = sin(p.x * 84. + p.y * 68. + 2.8 * sin(p.z * 59.))
                 * cos(p.y * 121. - p.z * 53. + p.x * 19.);
      vec2 uvFiber = vec2(p.x + .63 * p.z, p.y - .45 * p.z);
      float yarn = cos(uvFiber.x * 1920.) * cos(uvFiber.y * 1613.);
      vec3 seed = fract(vec3(floor(uvFiber * 630.), floor(p.z * 344.)) * .1031);
      seed += dot(seed, seed.yzx + 33.33);
      float grit = fract((seed.x + seed.y) * seed.z) - .5;
      diffuseColor.rgb *= 1. + cloth * (med * fold * .115 + fine * yarn * .09)
                         + (.07 + .14 * cloth) * grit * fine;
      diffuseColor.rgb *= mix(.79, 1., vRider.w);
      roughnessFactor = clamp(roughnessFactor + .14 * grit * fine, .10, 1.0);
    `)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      float visibility = mix(.27, 1., vRider.w);
      reflectedLight.indirectDiffuse *= visibility;
      reflectedLight.indirectSpecular *= visibility;
      reflectedLight.directSpecular *= mix(.40, 1., vRider.w);
      // Fibre backscatter and the cool sky reflected by grazing surfaces.
      float grazing = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
      float rim = grazing * (.37 + .63 * grazing) * visibility;
      vec3 siteNormal = inverseTransformDirection(normal, viewMatrix);
      float horizon = smoothstep(-.31, .78, dot(siteNormal, vec3(.48,.80,-.34)));
      vec3 reflection = mix(vec3(.044,.065,.094),vec3(.169,.146,.107),horizon);
      reflectedLight.indirectDiffuse += diffuseColor.rgb * ((.34 + .23*horizon) * cloth * rim);
      reflectedLight.indirectSpecular += reflection * rim;
    `);
}
