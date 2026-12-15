// Renders the marbled infusion bands in src/assets, after the @eire_coffee mango-matcha drink: a bold solid base at the
// bottom edge, billowing streaks and tendrils above it, thinning to faint drifting gas that dissolves into whatever ground
// the band sits on (the gas is transparent). Colour comes from the drink: flow-green (forest base), flow-sage (banner sage
// base), flow-orange (mango base) and flow-tricolour (matcha top, milk middle, mango bottom; opaque).
// Domain-warped, vertically stretched fractal noise gives the streaks; ridged noise gives the tendrils.
// Deterministic: same seed, same picture. Flip a band in CSS for a base at the top. Run: pnpm images:flow
import sharp from 'sharp';

const WIDTH = 2400;
const HEIGHT = 600;
const SEED = 11;

function hash(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(SEED, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
const smooth = (t) => t * t * (3 - 2 * t);
const step = (a, b, x) => smooth(Math.min(1, Math.max(0, (x - a) / (b - a))));
function noise(x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const u = smooth(x - x0);
  const v = smooth(y - y0);
  const top = hash(x0, y0) * (1 - u) + hash(x0 + 1, y0) * u;
  const bottom = hash(x0, y0 + 1) * (1 - u) + hash(x0 + 1, y0 + 1) * u;
  return top * (1 - v) + bottom * v;
}
function fbm(x, y, octaves) {
  let sum = 0;
  let amplitude = 0.5;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amplitude * noise(x, y);
    total += amplitude;
    x = x * 2.03 + 17.3;
    y = y * 2.03 + 9.1;
    amplitude *= 0.5;
  }
  return sum / total;
}

// Density ramps: density 0 is clear gas (transparent), 1 is the bold base. Stops are [density, [r, g, b, alpha]].
const RAMPS = {
  orange: [
    [0.0, [255, 246, 220, 0]],
    [0.16, [255, 236, 176, 0.2]],
    [0.38, [253, 206, 84, 0.46]],
    [0.64, [248, 166, 26, 0.86]],
    [1.0, [238, 118, 8, 1]],
  ],
  green: [
    [0.0, [236, 240, 208, 0]],
    [0.16, [208, 220, 150, 0.2]],
    [0.38, [150, 174, 72, 0.46]],
    [0.66, [90, 114, 36, 0.86]],
    [1.0, [47, 53, 23, 1]],
  ],
  sage: [
    [0.0, [236, 240, 214, 0]],
    [0.16, [208, 216, 168, 0.2]],
    [0.4, [172, 180, 132, 0.46]],
    [0.68, [150, 156, 116, 0.86]],
    [1.0, [142, 146, 109, 1]],
  ],
};
function ramp(stops, d) {
  const c = Math.min(1, Math.max(0, d));
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i];
    const [t0, c0] = stops[i - 1];
    if (c <= t1) {
      const k = smooth((c - t0) / (t1 - t0));
      return c0.map((v, j) => v + (c1[j] - v) * k);
    }
  }
  return stops[stops.length - 1][1];
}

// Density of one infusion rising from the bottom edge: bold base, vertical streaks, tendrils, thin gas.
// `reach` is how high the base climbs (1 = the whole band).
function density(px, py, reach, offset) {
  const u = (px / HEIGHT) * 1.1 + offset;
  const v = (py / HEIGHT) * 1.1;
  const y01 = py / HEIGHT;
  const qx = fbm(u * 1.1, v * 1.1, 4);
  const qy = fbm(u * 1.1 + 5.2, v * 1.1 + 1.3, 4);
  const wx = u + 1.5 * qx;
  const wy = v + 0.9 * qy;
  const streaks = fbm(wx * 2.7, wy * 0.75, 6);
  const ridge = 1 - Math.abs(2 * fbm(wx * 4.6 + 3, wy * 1.5 + 7, 5) - 1);
  const tendrils = Math.pow(ridge, 5);
  const climb = (y01 - (1 - reach)) / reach;
  let d = 1.1 * Math.pow(Math.max(0, climb), 2.1) - 0.08 + 0.55 * (streaks - 0.5) + 0.5 * (tendrils - 0.2) * (1 - 0.5 * climb);
  d = Math.max(d, step(0.84, 0.995, y01));
  return Math.min(1, d);
}

async function render(name, pixel) {
  const out = Buffer.alloc(WIDTH * HEIGHT * 4);
  for (let py = 0; py < HEIGHT; py++) {
    for (let px = 0; px < WIDTH; px++) {
      const [r, g, b, a] = pixel(px, py);
      const i = (py * WIDTH + px) * 4;
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
      out[i + 3] = Math.round(a * 255);
    }
  }
  const info = await sharp(out, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } })
    .blur(2.4)
    .webp({ quality: 62, alphaQuality: 55, effort: 6 })
    .toFile(new URL(`../src/assets/${name}.webp`, import.meta.url).pathname);
  console.log(`${name}.webp ${WIDTH}x${HEIGHT} ${(info.size / 1024).toFixed(0)} KB`);
}

for (const kind of ['green', 'sage', 'orange']) {
  await render(`flow-${kind}`, (px, py) => ramp(RAMPS[kind], density(px, py, 1, 0)));
}

// The whole drink: matcha climbing down from the top, mango climbing up from the bottom, milk between. Opaque.
const MILK = [250, 248, 238];
const mix = (c, [r, g, b, a]) => [c[0] + (r - c[0]) * a, c[1] + (g - c[1]) * a, c[2] + (b - c[2]) * a];
await render('flow-tricolour', (px, py) => {
  const dGreen = density(px, HEIGHT - 1 - py, 0.5, 40);
  const dOrange = density(px, py, 0.5, 0);
  const milk = 0.88 + 0.12 * fbm((px / HEIGHT) * 2.2 + 90, (py / HEIGHT) * 1.2, 4);
  let c = MILK.map((v) => v * milk);
  c = mix(c, ramp(RAMPS.green, dGreen));
  c = mix(c, ramp(RAMPS.orange, dOrange));
  return [c[0], c[1], c[2], 1];
});
