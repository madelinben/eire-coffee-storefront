// Renders src/assets/brand/celtic-knot.svg: a seamless, repeating Celtic interlace of ribbon rings (a ring on every lattice
// point, each woven over and under its four neighbours). Drawn as an alpha mask, so CSS sets the ink. Run: pnpm images:celtic
import { writeFileSync } from 'node:fs';

const S = 100; // tile edge
const R = 0.63 * S; // ring radius: only the four orthogonal neighbours overlap
const W = 9; // ribbon width
const T = 2; // ribbon outline thickness
const P = 3.4; // gap kept either side of an over strand

const circles = [[0, 0], [S, 0], [0, S], [S, S]];
const f = (n) => +n.toFixed(2);
const arc = (cx, cy, angle, half) => {
  const a0 = angle - half / R;
  const a1 = angle + half / R;
  return `M${f(cx + R * Math.cos(a0))} ${f(cy + R * Math.sin(a0))}A${R} ${R} 0 0 1 ${f(cx + R * Math.cos(a1))} ${f(cy + R * Math.sin(a1))}`;
};

// Crossings of each ring with its four neighbours, in angle order; they alternate over, under around the ring.
const theta = Math.acos(S / 2 / R);
const dirs = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const norm = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
const crossingAngles = dirs.flatMap((d) => [norm(d - theta), norm(d + theta)]).sort((a, b) => a - b);
const over = (angle) => crossingAngles.findIndex((a) => Math.abs(a - norm(angle)) < 1e-6) % 2 === 0;

// Each crossing point is shared by two rings; collect once, with the ring that passes over it.
const seen = new Map();
const crossings = [];
for (const [cx, cy] of circles) {
  for (const d of dirs) {
    for (const sign of [-1, 1]) {
      const a = norm(d + sign * theta);
      const x = cx + R * Math.cos(a);
      const y = cy + R * Math.sin(a);
      if (x < -0.01 || y < -0.01 || x > S + 0.01 || y > S + 0.01) continue;
      const key = `${f(x)},${f(y)}`;
      const entry = { cx, cy, angle: a, over: over(a) };
      if (seen.has(key)) {
        if (seen.get(key).over === entry.over) throw new Error(`weave conflict at ${key}`);
        seen.get(key).other = entry;
      } else {
        seen.set(key, entry);
        crossings.push(entry);
      }
    }
  }
}

const gap = (W / 2 + P) * 1.15;
const bridge = gap * 1.35;
const ring = ([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="${R}"/>`;
const draw = (paths, width, colour) => `<g fill="none" stroke="${colour}" stroke-width="${width}">${paths}</g>`;
const rings = circles.map(ring).join('');
const cuts = crossings.map(({ cx, cy, angle, over: isOver, other }) => {
  const under = isOver ? other : { cx, cy, angle };
  return `<path d="${arc(under.cx, under.cy, under.angle, gap)}"/>`;
}).join('');
const bridges = crossings.map(({ cx, cy, angle, over: isOver, other }) => {
  const top = isOver ? { cx, cy, angle } : other;
  return `<path d="${arc(top.cx, top.cy, top.angle, bridge)}"/>`;
}).join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}">
<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${S}" height="${S}">
<rect width="${S}" height="${S}" fill="#000"/>
${draw(rings, W, '#fff')}${draw(rings, W - 2 * T, '#000')}
${draw(cuts, W + 2 * P, '#000')}
${draw(bridges, W, '#fff')}${draw(bridges, W - 2 * T, '#000')}
</mask>
<rect width="${S}" height="${S}" mask="url(#m)"/>
</svg>
`;
writeFileSync(new URL('../src/assets/brand/celtic-knot.svg', import.meta.url), svg);
console.log(`celtic-knot.svg ${svg.length} bytes, ${crossings.length} crossings per tile`);
