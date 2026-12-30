// Run after changes to island placement or coastline detail.
import * as T from 'three';
import assert from 'node:assert/strict';
import {makeIslands} from '../src/world/islands.js';
import {ground, trackX} from '../src/world/course.js';
import {bakeCoasts, coastBounds} from '../src/world/ocean-coast.js';
import {fitLandings} from '../src/world/ocean-landing.js';

function sample(shore, x, z) {
  const {width, height, data} = shore.image;
  const col = Math.floor((z - coastBounds.y) * coastBounds.w * width);
  const row = Math.floor((coastBounds.x - x) * coastBounds.z * height);
  return data[2 * (row * width + col)] * .5 - 32;
}

const report = [];
const cast = new T.Raycaster();
const start = new T.Vector3();
const direction = new T.Vector3();
const first = new Map();
let maxDrift = 0;
for (const quality of ['high', 'medium', 'low']) {
  const scene = new T.Scene();
  const contours = [];
  const shore = { addContour(points, height) { contours.push({points, height}); }, addFall(){} };
  const { falls } = makeIslands(scene, {}, quality, shore, {add(){}});
  const { coast } = bakeCoasts(contours, quality);
  const begin = performance.now();
  fitLandings(falls, contours);
  console.log(quality,'landing solve time in ms', (performance.now() - begin).toFixed(2));
  for (const f of falls) {
    const {x, y, z, angle, runout, width, seed} = f;
    const u = x + Math.sin(angle) * runout, v = z + Math.cos(angle) * runout;
    const gap = sample(coast, u, v);
    if (!first.has(seed)) first.set(seed, [u, v]);
    const [x0,z0] = first.get(seed);
    const drift = Math.hypot(x0-u,z0-v);
    maxDrift = Math.max(maxDrift,drift);
    let path = Infinity;
    for (let i = 0; i <= 100; i++) {
      const t=i/100, s=-(z+(v-z)*t);
      path = Math.min(path,Math.hypot(x+(u-x)*t-trackX(s),y*(1-t*t)-ground(s)));
    }
    // Raycast the center and the edges of the splash against the actual meshes.
    // A valid landing has open water all around its central impact zone.
    let hits = 0;
    for (let i=0; i<9; ++i) {
      const a=Math.PI*.25*i, r=i===8?0:width*.42;
      start.set(u+Math.cos(a)*r,-1,v+Math.sin(a)*r);
      direction.set(0,1,0);
      cast.set(start,direction);
      cast.far=8;
      if(cast.intersectObjects(scene.children,false).length) ++hits;
    }
    let bodyHits = 0;
    for (let i = 1; i < 14; ++i) {
      const a = i / 14, b = (i+1) / 14;
      start.set(x + a*(u-x), y*(1-a*a), z + a*(v-z));
      direction.set((u-x)*(b-a), y*(a*a-b*b), (v-z)*(b-a));
      cast.far = direction.length();
      cast.set(start,direction.normalize());
      if (cast.intersectObjects(scene.children, false).length) bodyHits++;
    }
    report.push({
      quality, seed, angle: +angle.toFixed(2), runout: Math.round(runout), x: Math.round(u),
      z: Math.round(v), shoreline: gap, path: +path.toFixed(1), probesBlocked: hits, bodyHits, drift: +drift.toFixed(1),
    });
  }
}
console.table(report);
assert.ok(report.length > 0);
assert.ok(report.every(row => row.shoreline > 0), 'A fall ends inside the land mask');
assert.ok(report.every(row => row.probesBlocked === 0), 'Splash touches a cliff at sea level');
assert.ok(report.every(row => row.path > 15), 'A fall intersects the riding corridor');
assert.ok(report.every(row => row.bodyHits === 0), 'Falling trajectory intersects terrain');
assert.ok(maxDrift < 1e-6, 'Pool location changes between tiers');
