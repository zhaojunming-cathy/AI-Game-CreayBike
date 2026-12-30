import * as THREE from 'three';

// Rows run westward, along the principal axis of the shadows. Texels are square.
export const coastBounds = new THREE.Vector4(1344, -2744, 1 / 2688, 1 / 3584);
const dimensions = { high: 2048, medium: 1536, low: 1024 };

export function islandContour(x, z, rx, rz, angle, seed, profile) {
  const sin = Math.sin(angle), cos = Math.cos(angle);
  const count = Math.max(32, Math.min(256, Math.ceil(Math.max(rx, rz) * 2.6)));
  const points = [];
  for (let j = 0; j < count; ++j) {
    const a = Math.PI * 2 * j / count;
    const r = profile
      ? profile(a)
      : 1 + .034 * Math.sin(5 * a + seed) + .026 * Math.cos(8 * a - 4 * seed)
          + .015 * Math.sin(13 * a + 9 * seed);
    const u = rx * Math.cos(a) * r, v = rz * Math.sin(a) * r;
    points.push({ x: x + u * cos + v * sin, z: z + v * cos - u * sin });
  }
  return points;
}

// Scan each polygon into a temporary height raster. Even-odd filling also handles
// narrow bays along the main ridge. Overlapping islands use the higher surface.
function stamp(land, cols, rows, cell, { points, height }) {
  if (points.length < 3) return;
  const rowOrigin = coastBounds.x - cell * .5;
  const colOrigin = coastBounds.y + cell * .5;
  const scan = [];
  const variable = typeof height === 'function';
  const scalar = variable ? 0 : Math.max(1, height);
  for (let a = points.at(-1), k = 0; k < points.length; a = points[k++]) {
    const b = points[k];
    if (a.x === b.x) continue;
    const step = (a.z - b.z) / (a.x - b.x);
    const start = Math.max(0, Math.ceil((rowOrigin - Math.max(a.x, b.x)) / cell));
    const end = Math.min(rows, Math.ceil((rowOrigin - Math.min(a.x, b.x)) / cell));
    for (let i = start; i < end; ++i) {
      const crossing = (a.z + (rowOrigin - cell * i - a.x) * step - colOrigin) / cell;
      (scan[i] ??= []).push(crossing);
    }
  }
  for (let i = 0; i < scan.length; ++i) {
    const row = scan[i];
    if (!row) continue;
    row.sort((a, b) => a - b);
    const x = rowOrigin - cell * i;
    for (let k = 1; k < row.length; k += 2) {
      const lo = Math.max(0, Math.ceil(row[k - 1]));
      const hi = Math.min(cols, Math.ceil(row[k]));
      for (let j = lo; j < hi; ++j) {
        const h = variable ? Math.max(1, height(x, colOrigin + j * cell)) : scalar;
        const index = i * cols + j;
        land[index] = Math.max(land[index], h * 2);
      }
    }
  }
}

// Separable Euclidean distance transform. Along a row, each column's candidate
// squared distance is a parabola. Construct their lower envelope in linear time.
function rowDistances(data, land, cols, rows, cell) {
  const limit = Math.ceil(96 / cell);
  const sites = new Int16Array(cols);
  const cut = new Float32Array(cols + 1);
  const squared = new Int32Array(cols);
  for (let row = rows - 1; row >= 0; --row) {
    const base = row * cols;
    let top = -1;
    for (let j = 0; j < cols; ++j) {
      const idx = (base + j) * 2;
      const d = row + 1 < rows ? Math.min(data[idx], data[idx + 2 * cols] + 1) : data[idx];
      data[idx] = d;
      if (d >= limit) continue;
      squared[j] = d * d;
      let start = -Infinity;
      while (top >= 0) {
        const p = sites[top];
        start = (squared[j] - squared[p] + j * j - p * p) / (2 * (j - p));
        if (start > cut[top]) break;
        --top;
      }
      sites[++top] = j;
      cut[top] = top ? start : -Infinity;
    }
    // Keep raw distances until all previous rows have consumed them.
    if (top < 0) {
      for (let j = 0; j < cols; ++j) land[base + j] = land[base + j] ? 0 : 255;
      continue;
    }
    cut[top + 1] = Infinity;
    let k = 0;
    for (let j = 0; j < cols; ++j) {
      while (cut[k + 1] < j) ++k;
      const p = sites[k], delta = j - p;
      const d = Math.sqrt(squared[p] + delta * delta);
      const i = base + j;
      const signed = land[i] ? -d - .5 : d - .5;
      land[i] = Math.max(0, Math.min(255, 64.5 + signed * cell * 2));
    }
  }
  for (let i = 0; i < land.length; ++i) {
    data[2 * i] = land[i];
  }
}

// The reflection pass samples a lower-resolution height field along reflected
// view rays. Keep that data separate from the full-resolution distance texture.
function reflectedHeights(land, cols, rows, stride) {
  const width = cols / stride, height = rows / stride;
  const pixels = new Uint8Array(width * height);
  const mid = stride / 2;
  for (let y = 0; y < height; ++y) {
    const start = (y * stride + mid) * cols + mid;
    for (let x = 0; x < width; ++x) {
      pixels[y * width + x] = Math.min(255, land[start + x * stride] / 4);
    }
  }
  const tex = new THREE.DataTexture(pixels, width, height, THREE.RedFormat);
  tex.name = 'Coastal reflection heights';
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function bakeCoasts(contours, quality) {
  const cols = dimensions[quality] ?? dimensions.high, rows = cols * .75;
  const cell = 3584 / cols;
  const land = new Uint16Array(cols * rows);
  for (const contour of contours) stamp(land, cols, rows, cell, contour);

  // Red is signed distance in half-meter steps from -32 to 95.5 m.
  // Green is static sky occlusion, projected along the same sun as the cliffs.
  const data = new Uint8Array(cols * rows * 2);
  const horizon = new Float32Array(cols);
  const dx = cell * .55 / .82;
  const dz = .42 / .82;
  for (let row = 0, i = 0; row < rows; ++row) {
    for (let j = cols - 1; j >= 0; --j) {
      i = row * cols + j;
      const height = land[i] * .5;
      const shade = (1 - dz) * horizon[j] + dz * horizon[Math.max(j - 1, 0)] - dx;
      horizon[j] = Math.max(.80 * height, shade, 0);
      data[i * 2 + 1] = Math.min(255, horizon[j] * 13);

      const coast = height > 0 && ((j > 0 && !land[i - 1]) || (j + 1 < cols && !land[i + 1]) ||
          (row > 0 && !land[i - cols]) || (row + 1 < rows && !land[i + cols]));
      data[2 * i] = coast ? 0 : row === 0 ? 255 : Math.min(255, 1 + data[(i - cols) * 2]);
    }
  }
  const heights = quality === 'low' ? null : reflectedHeights(land, cols, rows, quality === 'high' ? 2 : 4);
  rowDistances(data, land, cols, rows, cell);
  const tex = new THREE.DataTexture(data, cols, rows, THREE.RGFormat);
  tex.name = 'Shore distance and cliff shadows';
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return { coast: tex, heights };
}
