// SYNTHETIC test image generator for the browser acceptance. It is not a
// photograph of printed paper.
//
// It renders the first page of a PDF that the app really generated (with
// pdf.js), draws pen marks at the template v1 bubble positions, and then
// simulates a phone photo: a rotated sheet in perspective on a dark
// background, blur, a side shadow, and sensor noise. Seeds are fixed, so the
// same arguments always give the same pixels.
//
//   node render-synthetic-photo.mjs --pdf in.pdf --out out.jpg \
//     --marks "0:withdraw:1:7" --seed 11 --angle 4 --keystone 0.06 \
//     --blur 1 --noise 14 --shadow 0.35 [--bend 0.03]
//
// --marks is a comma list of line:field:place:digit (field withdraw|add,
// place 100|10|1, digit 0-9). --bend curls the page, which no perspective
// can describe, to prove that such a photo is flagged, not misread.

import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const num = (name, fallback) => Number(arg(name, String(fallback)));
const options = {
  pdf: arg('pdf'),
  out: arg('out'),
  marks: (arg('marks', '') ?? '').split(',').filter(Boolean).map((m) => {
    const [line, field, place, digit] = m.split(':');
    return { line: Number(line), field, place: Number(place), digit: Number(digit) };
  }),
  seed: num('seed', 1),
  angle: num('angle', 0),
  keystone: num('keystone', 0),
  blur: num('blur', 0),
  noise: num('noise', 0),
  shadow: num('shadow', 0),
  bend: num('bend', 0),
};
if (!options.pdf || !options.out) throw new Error('--pdf and --out are required');

const require = createRequire(import.meta.url);
// In Node, pdf.js wants a file system path (with a trailing slash), not a file: URL.
const standardFonts = join(dirname(require.resolve('pdfjs-dist/package.json')), 'standard_fonts').replaceAll('\\', '/') + '/';

const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(options.pdf)), standardFontDataUrl: standardFonts, useSystemFonts: false }).promise;
const page = await doc.getPage(1);
const viewport = page.getViewport({ scale: 150 / 72 });
const sheet = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
const sctx = sheet.getContext('2d');
sctx.fillStyle = '#ffffff';
sctx.fillRect(0, 0, sheet.width, sheet.height);
await page.render({ canvasContext: sctx, viewport, canvas: sheet }).promise;

// Pen marks at template v1 positions (mm): x = 46 or 130 + 5.2 d, y = 80 + 25 line + row.
const mm = sheet.width / 210;
let seed = options.seed;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
for (const m of options.marks) {
  const x = ((m.field === 'withdraw' ? 46 : 130) + 5.2 * m.digit) * mm;
  const y = (80 + 25 * m.line + { 100: 11, 10: 16, 1: 21 }[m.place]) * mm;
  sctx.fillStyle = 'rgba(25, 30, 70, 0.93)';
  sctx.beginPath();
  for (let k = 0; k <= 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const r = (1.5 + rnd() * 0.3) * mm;
    const px = x + Math.cos(a) * r + (rnd() - 0.5) * 0.2 * mm;
    const py = y + Math.sin(a) * r + (rnd() - 0.5) * 0.2 * mm;
    if (k) sctx.lineTo(px, py);
    else sctx.moveTo(px, py);
  }
  sctx.fill();
}

// The photo: dark table, the sheet rotated, narrower at the top (keystone).
const W = 1500;
const H = 2000;
const photo = createCanvas(W, H);
const c = photo.getContext('2d');
const bg = c.createLinearGradient(0, 0, W, H);
bg.addColorStop(0, '#6d5a45');
bg.addColorStop(1, '#3f3428');
c.fillStyle = bg;
c.fillRect(0, 0, W, H);

const scale = (H * 0.86) / sheet.height;
const hw = (sheet.width * scale) / 2;
const hh = (sheet.height * scale) / 2;
const rot = (options.angle * Math.PI) / 180;
const k = options.keystone;
const quad = [[-hw * (1 - k), -hh], [hw * (1 - k), -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [W / 2 + x * Math.cos(rot) - y * Math.sin(rot), H / 2 + x * Math.sin(rot) + y * Math.cos(rot)]);
const src = [[0, 0], [sheet.width, 0], [sheet.width, sheet.height], [0, sheet.height]];
// Homography from the photo back to the sheet (8x8 Gaussian elimination).
const A = [];
const b = [];
for (let i = 0; i < 4; i++) {
  const [x, y] = quad[i];
  const [u, v] = src[i];
  A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
  b.push(u);
  A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
  b.push(v);
}
for (let col = 0; col < 8; col++) {
  let p = col;
  for (let r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[p][col])) p = r;
  [A[col], A[p]] = [A[p], A[col]];
  [b[col], b[p]] = [b[p], b[col]];
  for (let r = 0; r < 8; r++) {
    if (r === col) continue;
    const f = A[r][col] / A[col][col];
    for (let q = col; q < 8; q++) A[r][q] -= f * A[col][q];
    b[r] -= f * b[col];
  }
}
const m = b.map((value, i) => value / A[i][i]);

const sdata = sctx.getImageData(0, 0, sheet.width, sheet.height).data;
const out = c.getImageData(0, 0, W, H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const w = m[6] * x + m[7] * y + 1;
    let u = (m[0] * x + m[1] * y + m[2]) / w;
    const v = (m[3] * x + m[4] * y + m[5]) / w;
    if (options.bend) u += options.bend * Math.sin((v / sheet.height) * Math.PI) * sheet.width;
    if (u < 0 || v < 0 || u >= sheet.width - 1 || v >= sheet.height - 1) continue;
    const x0 = u | 0;
    const y0 = v | 0;
    const tx = u - x0;
    const ty = v - y0;
    const o = (y * W + x) * 4;
    for (let ch = 0; ch < 3; ch++) {
      const i00 = (y0 * sheet.width + x0) * 4 + ch;
      const top = sdata[i00] * (1 - tx) + sdata[i00 + 4] * tx;
      const bottom = sdata[i00 + sheet.width * 4] * (1 - tx) + sdata[i00 + sheet.width * 4 + 4] * tx;
      out.data[o + ch] = top * (1 - ty) + bottom * ty;
    }
  }
}

// Blur (separable box blur), side shadow, noise.
function boxBlur(data, radius) {
  const r = Math.round(radius);
  if (r <= 0) return;
  const tmp = new Float32Array(data.length);
  // First along rows, then along columns.
  for (const [stepA, stepB, countA, countB] of [[4, W * 4, W, H], [W * 4, 4, H, W]]) {
    for (let b2 = 0; b2 < countB; b2++) {
      for (let a = 0; a < countA; a++) {
        for (let ch = 0; ch < 3; ch++) {
          let sum = 0;
          for (let d = -r; d <= r; d++) {
            const aa = Math.min(countA - 1, Math.max(0, a + d));
            sum += data[b2 * stepB + aa * stepA + ch];
          }
          tmp[b2 * stepB + a * stepA + ch] = sum / (2 * r + 1);
        }
      }
    }
    for (let i = 0; i < data.length; i++) if (i % 4 !== 3) data[i] = tmp[i];
  }
}
boxBlur(out.data, options.blur);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    const shade = 1 - options.shadow * (x / W);
    const n = (rnd() - 0.5) * options.noise;
    for (let ch = 0; ch < 3; ch++) out.data[o + ch] = Math.max(0, Math.min(255, out.data[o + ch] * shade + n));
    out.data[o + 3] = 255;
  }
}
c.putImageData(out, 0, 0);
writeFileSync(options.out, await photo.encode('jpeg', 85));
console.log(`synthetic photo written: ${options.out} (marks: ${options.marks.length}, seed ${options.seed})`);
