import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyHomography, fitHomography, invertHomography, polygonArea, type Point } from './homography.ts';
import { adaptiveThreshold, connectedComponents, downscale, toGray } from './image.ts';
import { mulberry32 } from './synthetic.ts';

const close = (a: Point, b: Point, tolerance = 1e-6) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) <= tolerance, `${JSON.stringify(a)} vs ${JSON.stringify(b)}`);

describe('homography', () => {
  const page = [{ x: 0, y: 0 }, { x: 210, y: 0 }, { x: 210, y: 297 }, { x: 0, y: 297 }];
  const photo = [{ x: 130, y: 90 }, { x: 990, y: 160 }, { x: 1040, y: 1450 }, { x: 60, y: 1380 }];

  it('maps four points exactly and inverts', () => {
    const h = fitHomography(page, photo)!;
    page.forEach((p, i) => close(applyHomography(h, p), photo[i]!, 1e-6));
    const inv = invertHomography(h)!;
    const inside = { x: 77, y: 123 };
    close(applyHomography(inv, applyHomography(h, inside)), inside, 1e-6);
  });

  it('fits many noisy points in the least-squares sense', () => {
    const truth = fitHomography(page, photo)!;
    const random = mulberry32(5);
    const src: Point[] = [];
    const dst: Point[] = [];
    for (let i = 0; i < 40; i++) {
      const p = { x: random() * 210, y: random() * 297 };
      const q = applyHomography(truth, p);
      src.push(p);
      dst.push({ x: q.x + (random() - 0.5), y: q.y + (random() - 0.5) });
    }
    const h = fitHomography(src, dst)!;
    close(applyHomography(h, { x: 105, y: 150 }), applyHomography(truth, { x: 105, y: 150 }), 0.5);
  });

  it('rejects degenerate input', () => {
    assert.equal(fitHomography(page.slice(0, 3), photo.slice(0, 3)), null);
    const line = [0, 1, 2, 3].map((i) => ({ x: i, y: i }));
    assert.equal(fitHomography(line, photo), null);
  });

  it('computes polygon areas', () => {
    assert.equal(polygonArea(page), 210 * 297);
  });
});

describe('raster helpers', () => {
  it('binarizes dark shapes under a strong light gradient', () => {
    const w = 200;
    const h = 100;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const light = 250 - x * 0.8; // 250 on the left, 90 on the right
        const dark = (x >= 20 && x < 35 && y >= 40 && y < 55) || (x >= 165 && x < 180 && y >= 40 && y < 55);
        const v = dark ? light * 0.35 : light;
        data.set([v, v, v, 255], (y * w + x) * 4);
      }
    }
    const gray = toGray({ width: w, height: h, data });
    const mask = adaptiveThreshold(gray, 31);
    const parts = connectedComponents(mask, w, h, 50);
    assert.equal(parts.length, 2);
    for (const part of parts) {
      assert.ok(part.area >= 200 && part.area <= 225, String(part.area));
      assert.ok(Math.abs(part.cy - 47) < 1);
    }
  });

  it('downscales by area averaging', () => {
    const data = new Uint8ClampedArray(4 * 4 * 4).fill(255);
    for (let i = 0; i < 4; i++) data.set([0, 0, 0, 255], (i * 4 + i) * 4);
    const { image, scale } = downscale({ width: 4, height: 4, data }, 2);
    assert.equal(scale, 0.5);
    assert.equal(image.width, 2);
    assert.equal(image.data[0], Math.round((255 * 2) / 4));
  });
});
