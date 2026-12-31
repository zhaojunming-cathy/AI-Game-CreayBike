import * as THREE from 'three';
import { bakeCoasts, coastBounds, islandContour } from './ocean-coast.js';
import { fitLandings } from './ocean-landing.js';
import {
  seaVertex, seaFragment, cascadeVertex, cascadeFragment,
  poolVertex, poolFragment, sprayVertex, sprayFragment,
} from './ocean-shaders.js';

function oceanBed(quality) {
  // Nonuniform spacing saves geometry in the deep horizon region, preserving
  // actual swell displacement in the corridor visible below the ridge.
  const scale = quality === 'high' ? 1 : quality === 'medium' ? .72 : .46;
  const nx = 2 * Math.round(55 * scale);
  const nz = 2 * Math.round(96 * scale);
  function extent(t, radius, frequency) {
    return t * radius + Math.pow(t, frequency) * (6300 - radius);
  }
  const plane = new THREE.PlaneGeometry(1, 1, nx, nz);
  const pos = plane.getAttribute('position');
  for (let j = 0; j <= nz; ++j) {
    const z = extent(j / nz * 2 - 1, 1190, 17) - 810;
    for (let i = 0; i <= nx; ++i) {
      pos.setXYZ(j * (nx + 1) + i, extent(i / nx * 2 - 1, 710, 13), 0, z);
    }
  }
  plane.deleteAttribute('normal');
  plane.deleteAttribute('uv');
  return plane;
}

class Batch {
  position = [];
  uv = [];
  stream = [];
  plume = [];
  index = [];

  grid(cols, rows, point) {
    const start = this.position.length / 3;
    for (let j = 0; j <= rows; ++j) {
      for (let i = 0; i <= cols; ++i) {
        point(i / cols * 2 - 1, j / rows);
        if (i === cols || j === rows) continue;
        const a = start + j * (cols + 1) + i, b = a + cols + 1;
        this.index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('stream', new THREE.Float32BufferAttribute(this.stream, 4));
    if (this.plume.length) g.setAttribute('plume', new THREE.Float32BufferAttribute(this.plume, 1));
    g.setIndex(this.index);
    return g;
  }
}

function buildFall({ x, y, z, width, bottom = 0, angle = 0, seed = 1, runout }, batches, quality) {
  const { ribbons, pools, spray } = batches;
  const h = y - bottom;
  if (!(h > 0 && width > 0)) return;
  const sin = Math.sin(angle), cos = Math.cos(angle);
  const travel = runout ?? .13 * h + 3;
  const rate = Math.sqrt(9.81 / (2 * h));
  const sideLight = THREE.MathUtils.clamp(.5 + .5 * (.89 * sin - .456 * cos), 0, 1);
  const density = quality === 'low' ? .55 : quality === 'medium' ? .77 : 1;
  function pos(batch, side, altitude, fwd) {
    batch.position.push(x + side * cos + fwd * sin, altitude, z + fwd * cos - side * sin);
  }
  const layers = quality === 'low' ? 3 : 5;
  for (let k = 0; k < layers; ++k) {
    const id = seed * .176935 + k * .719;
    const center = k === 0 ? 0 : (k - .5) / (layers - 1) - .5 + .043 * Math.sin(id * 31.);
    const inset = Math.min(5, width * .42);
    const forward = k === 0 ? travel : travel + Math.min(width * .31, travel * .07) * Math.cos(id * 12.3);
    const cols = Math.ceil((k === 0 ? 18 : 6) * density);
    const rows = Math.ceil(33 * density);
    ribbons.grid(cols, rows, (u, v) => {
      // The first row extends inside the cliff to prevent a detached lip.
      const t = Math.max(0, (v * rows - 1) / (rows - 1));
      const puff = t * t;
      const half = k === 0 ? .59 : .083 + .105 * Math.abs(Math.cos(11.2 * id));
      const u0 = center + u * half;
      const bowed = Math.sin(14.8 * id + 15 * u0 + t * 8.);
      const edge = width * u0 * (1 + .66 * puff) + t * (1. - t) * (bowed * 3.36 + 6.1);
      const along = v === 0 ? -inset : forward * t + bowed * t * (1. - t) * 5. + .12 * k;
      pos(ribbons, edge, y - puff * h, along);
      ribbons.uv.push(u, v === 0 ? -.031 : t);
      ribbons.stream.push(id, rate, k === 0 ? .68 : .52, sideLight);
    });
  }

  const radius = .97 * width + h * .066;
  pools.grid(1, 1, (u, v) => {
    pos(pools, u * radius * 1.24, bottom + .56, travel + (v * 2 - 1) * radius);
    pools.uv.push(u, v * 2 - 1);
    pools.stream.push(seed * .718, 0, 0, sideLight);
  });

  const wisps = Math.ceil(11 * density);
  for (let k = 0; k < wisps; ++k) {
    const id = seed * .11654 + k * .319;
    const u = Math.sin(46.49 * id), v = Math.cos(83.66 * id);
    const radiusX = (.32 + .22 * (1 + v)) * radius;
    const radiusY = (.39 + .23 * (1 + u)) * radius;
    spray.grid(1, 1, (a, b) => {
      pos(spray, u * .48 * radius, bottom + radiusY * (.72 + .36 * v), travel + v * radius * .38);
      spray.uv.push(a, b * 2 - 1);
      spray.stream.push(id, radiusX, radiusY, sideLight);
      spray.plume.push(.97);
    });
  }

  // Wind tears spray off the curtain as the fall accelerates. These particles
  // share the ballistic trajectory rather than remaining fixed to the cliff.
  const trail = Math.ceil(17 * density);
  for (let k = 0; k < trail; ++k) {
    const id = seed * .27346 + k * .21569;
    const t = .22 + .76 * (k + .5) / trail;
    const side = Math.sin(id * 63.7);
    const offset = (side * width * .53 + 5 * t) * (.32 + .9 * t);
    const rx = (width * .53 + .034 * h) * (.12 + .78 * t);
    const ry = (.14 + .65 * t) * (h / trail * 2.6 + width * .42);
    spray.grid(1, 1, (a, b) => {
      pos(spray, offset, y - h * t * t, travel * t * (1. + .17 * Math.cos(id * 25.)));
      spray.uv.push(a, b * 2 - 1);
      spray.stream.push(id, rx, ry, sideLight);
      spray.plume.push(.25 + .45 * t);
    });
  }
}

export async function createOcean(scene, quality = 'high') {
  const url = `${import.meta.env.BASE_URL}assets/ocean/swell.webp`;
  const texture = await new THREE.TextureLoader().loadAsync(url);
  texture.name = 'Ocean spectrum';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = quality === 'high' ? 4 : 1;

  const clock = { value: 0 };
  const contours = [], falls = [], meshes = [];
  let coast, heights;

  function pass(name, geometry, vertexShader, fragmentShader, order, target=scene) {
    const transparent = order > 0;
    const material = new THREE.ShaderMaterial({
      name,
      vertexShader, fragmentShader,
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        swell: { value: texture }, coast: { value: coast }, heights: { value: heights },
        coastBounds: { value: coastBounds }, clock,
      },
      defines: quality === 'low' ? { ECONOMY: 1 } : {},
      fog: true, transparent, depthWrite: !transparent,
      side: transparent ? THREE.DoubleSide : THREE.FrontSide,
      forceSinglePass: true,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    // Draw opaque water after terrain, then composite foam and spray before
    // volumetric mist. The depth test rejects most sea pixels behind land.
    mesh.renderOrder = transparent ? order - 4 : 100;
    target.add(mesh);
    if(target===scene)meshes.push(mesh);
  }

  function addContour(points, height = 125) {
    contours.push({ points, height });
  }

  function addShore(x, z, rx, rz, angle = 0, seed = 1, profile = null, height = 125) {
    addContour(islandContour(x, z, rx, rz, angle, seed, profile), height);
  }

  function addFall(options) {
    falls.push(options);
  }

  function finish() {
    if (coast) return;
    fitLandings(falls, contours);
    ({ coast, heights } = bakeCoasts(contours, quality));
    contours.length = 0;
    pass('Tidal shelf', oceanBed(quality), seaVertex, seaFragment, 0);
    if (falls.length) {
      const batches = { ribbons: new Batch(), pools: new Batch(), spray: new Batch() };
      for (const fall of falls) buildFall(fall, batches, quality);
      falls.length = 0;
      pass('Whitewater', batches.pools.geometry(), poolVertex, poolFragment, 1);
      pass('Cascades', batches.ribbons.geometry(), cascadeVertex, cascadeFragment, 2);
      pass('Spindrift', batches.spray.geometry(), sprayVertex, sprayFragment, 3);
    }
  }

  function update({ time }) { clock.value = time; }

  // Other coastal stages own their shoreline raster and waterfall geometry.
  // Reuse the spectrum and the sea bed, restoring the original uniforms
  // before freeing the temporary maps.
  function coastline(group,contours,falls) {
    const sea=meshes[0].material.uniforms;
    const assets=bakeCoasts(contours,quality);
    sea.coast.value=assets.coast;
    sea.heights.value=assets.heights;
    if(falls.length) {
      const batches={ribbons:new Batch(),pools:new Batch(),spray:new Batch()};
      for(const fall of falls) buildFall(fall,batches,quality);
      pass('Tide pools',batches.pools.geometry(),poolVertex,poolFragment,1,group);
      pass('Falls',batches.ribbons.geometry(),cascadeVertex,cascadeFragment,2,group);
      pass('Spray',batches.spray.geometry(),sprayVertex,sprayFragment,3,group);
    }
    return ()=>{
      sea.coast.value=coast;
      sea.heights.value=heights;
      assets.coast.dispose();
      assets.heights?.dispose();
    };
  }

  function dispose() {
    for (const mesh of meshes) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    meshes.length = 0;
    coast?.dispose();
    heights?.dispose();
    texture.dispose();
  }

  return { addContour, addFall, addShore, finish, update, dispose, coastline };
}
