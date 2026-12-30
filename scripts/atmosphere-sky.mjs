// Offline HDR texture preparation. Requires node, Three.js and cwebp (libwebp).
// Upper hemisphere, encoded log2(1 + 4L)/5 before WebP; decoded in the sky pass.
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { FloatType } from 'three';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const [input, file='public/assets/sky/stratus.webp', size='6144'] = process.argv.slice(2);
const src = readFileSync(input);
const hdr = new HDRLoader().setDataType(FloatType).parse(src.buffer.slice(src.byteOffset, src.byteOffset + src.byteLength));
const { width: w, height: h, data } = hdr;
const W = +size, H = W >> 2;
const bytes = Buffer.alloc(W * H * 3);
const clamp = x => Math.min(255, Math.max(0, Math.round(255 * Math.log2(1 + 4 * x) / 5)));
for (let y = 0; y < H; y++) {
  const fy = Math.max(0, (y + 0.5) * (h / 2) / H - 0.5);
  const y0 = Math.floor(fy), yr = fy - y0;
  for (let x = 0; x < W; x++) {
    const fx = (x + 0.5) * w / W - 0.5;
    const x0 = Math.floor(fx), xr = fx - x0;
    const i = (y0 * w + (x0 + w) % w) * 4, j = (y0 * w + (x0 + 1) % w) * 4;
    for (let c = 0; c < 3; c++) {
      const a = (1 - xr) * data[i + c] + xr * data[j + c];
      const b = (1 - xr) * data[i + w * 4 + c] + xr * data[j + w * 4 + c];
      bytes[(y * W + x) * 3 + c] = clamp((1 - yr) * a + yr * b);
    }
  }
}
const inputBytes = Buffer.concat([Buffer.from(`P6\n${W} ${H}\n255\n`), bytes]);
execFileSync('cwebp', ['-quiet', '-mt', '-q', '95', '-m', '5', '-sharp_yuv', '-o', file, '--', '-'], {input: inputBytes});
console.log(input, w, h, '->', file, W, H);

// Small float panorama for PMREM. Only the upper hemisphere is photographic.
// The lower one approximates a mossy escarpment reflected over dark water.
if (process.argv[5]) {
  const { writeFileSync } = await import('node:fs');
  const width = 512, height = 256;
  const header = Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`);
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    const el = Math.PI * (.5 - (y + .5) / height);
    const lat = .255 + Math.atan(Math.tan(Math.max(0, el)) * 2.55) * (2 / Math.PI) * .745;
    const row = Math.trunc((1 - lat) * h * .5);
    for (let x = 0; x < width; x++) {
      const az = (x + .5) / width - .25;
      const col = Math.floor(((az + .719) % 1) * w);
      const i = (row * w + col) * 4;
      const j = (y * width + x) * 4;
      const dot = Math.max(0, Math.cos(el) * (.76 * Math.sin(az * Math.PI * 2) + .39 * Math.cos(az * Math.PI * 2)) + .51 * Math.sin(el));
      const glint = 4 * dot ** 22;
      const g = Math.min(1, -el * 4);
      const moss = .5 + .5 * Math.sin(az * 32 + 3 * el) * Math.cos(az * 89 - 20 * el);
      const c = [0,1,2].map(k => {
        const lit = .24 * Math.pow(data[i+k], 1.8) * [.88,1,1.1][k] + [.03,.05,.07][k];
        const world = [.058,.1,.072][k] * (.3 + moss * 1.7);
        return el > 0 ? Math.min(8, lit + glint * [1,.84,.65][k]) : [.26,.37,.42][k] * (1-g) + g * world;
      });
      const e = Math.floor(Math.log2(Math.max(...c))) + 1;
      for (let k = 0; k < 3; k++) pixels[j+k] = Math.min(255, Math.floor(c[k] * 2 ** (8 - e)));
      pixels[j+3] = e + 128;
    }
  }
  writeFileSync(process.argv[5], Buffer.concat([header, pixels]));
}
