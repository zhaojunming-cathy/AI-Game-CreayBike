// Pick a physically reachable plunge point from the actual island outlines,
// independently of the water map resolution. This also keeps the visible spray
// and the larger mist bank at the same location when a shoreline changes.
// Art-directed pool centers in world meters. The peaks are tessellated
// differently on each tier, while the pools must stay in the same channels.
// The solver checks these against the current coast before accepting them.
const pools = new Map([
  [16, [-495, -1033]], [22, [-516, -282]], [29, [211, -381]], [40, [-77, -802]],
  [43, [73, -867]], [47, [-86, -1092]], [52, [98, -1300]], [54, [-97, -1455]],
]);

function footprint({ points, height }) {
  let xmin = Infinity, xmax = -Infinity, zmin = Infinity, zmax = -Infinity;
  for (const p of points) {
    xmin = Math.min(xmin, p.x);
    zmin = Math.min(zmin, p.z);
    xmax = Math.max(xmax, p.x);
    zmax = Math.max(zmax, p.z);
  }
  return { xmin, xmax, zmin, zmax, points, height };
}

// Test a disk against the polygon interior and each edge, including concavities.
function occupied({ points, xmin, xmax, zmin, zmax }, x, z, radius) {
  if (x + radius < xmin || x - radius > xmax || z + radius < zmin || z - radius > zmax) return false;
  const rr = radius * radius;
  let inside = false;
  for (let i = 0, a = points.at(-1); i < points.length; a = points[i++]) {
    const b = points[i];
    if (z + radius < Math.min(a.z, b.z) || z - radius > Math.max(a.z, b.z)) continue;
    const dx = b.x - a.x, dz = b.z - a.z;
    const vx = x - a.x, vz = z - a.z;
    if ((a.z > z) !== (b.z > z) && vx < dx * vz / dz) inside = !inside;
    const t = Math.max(0, Math.min(1, (vx * dx + vz * dz) / (dx * dx + dz * dz || 1)));
    if ((vx - t * dx) ** 2 + (vz - t * dz) ** 2 < rr) return true;
  }
  return inside;
}

function fit(fall, contours) {
  const { x, y, z, angle = 0, width, bottom = 0 } = fall;
  const h = y - bottom;
  if (bottom > 0 || h <= 0 || width <= 0) return;
  const desired = fall.runout ?? .13 * h + 3;
  const flightTime = Math.sqrt(2 * h / 9.81);
  const far = Math.max(1.25 * desired, 17 * flightTime);
  const near = Math.min(desired * .42, 3 * flightTime);
  const reach = far + width + 3;
  const coast = contours.filter(p =>
    x + reach > p.xmin && x - reach < p.xmax && z + reach > p.zmin && z - reach < p.zmax);
  const ridges = coast.filter(c => typeof c.height === 'function');
  function clear(dx, dz, clearance) {
    for (const island of coast) {
      if (occupied(island, x + dx, z + dz, clearance)) return false;
    }
    // Keep the trajectory away from tall, path-bearing terrain.
    for (const ridge of ridges) {
      for (let k = 1; k < 16; ++k) {
        const t = k / 16, u = x + dx * t, v = z + dz * t;
        if (y - h * t * t < ridge.height(u, v) + 4 && occupied(ridge, u, v, width * .55)) return false;
      }
    }
    return true;
  }
  const pool = pools.get(fall.seed);
  if (pool) {
    const dx = pool[0] - x, dz = pool[1] - z;
    const distance = Math.hypot(dx, dz), direction = Math.atan2(dx, dz);
    if (distance >= near && distance <= far && Math.cos(direction - angle) > .32 &&
        clear(dx, dz, width * .59 + 1)) {
      fall.angle = direction;
      fall.runout = distance;
      return;
    }
  }
  const candidates = [];
  for (let i = -10; i <= 10; ++i) {
    const turn = i * .12;
    const direction = angle + turn;
    const dx = Math.sin(direction), dz = Math.cos(direction);
    for (let j = Math.ceil((near - desired) / 4); j <= Math.floor((far - desired) / 4); ++j) {
      const runout = desired + j * 4;
      const cost = Math.hypot(turn * desired * 1.42, runout - desired) + Math.abs(turn) * 4;
      candidates.push({ direction, runout, cost, dx: dx * runout, dz: dz * runout });
    }
  }
  candidates.sort((a, b) => a.cost - b.cost);
  for (const clearance of [.82 * width + 1.5, .54 * width + 1, .3 * width, .5]) {
    for (const c of candidates) {
      if (!clear(c.dx, c.dz, clearance)) continue;
      fall.angle = c.direction;
      fall.runout = c.runout;
      return;
    }
  }
}

export function fitLandings(falls, contours) {
  const polygons = contours.map(footprint);
  for (const fall of falls) fit(fall, polygons);
}
