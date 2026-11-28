// Page recognition for printed templates with a QR code and four corner
// fiducials. Everything runs locally on the pixels it is given.
//
// 1. Downscale and convert to gray.
// 2. Decode the QR code (jsQR). Its corners give a first, local homography
//    and the page orientation.
// 3. Binarize adaptively and find dark connected components.
// 4. Keep a few plausible fiducial candidates near each predicted corner and
//    choose the combination whose homography best reproduces the QR corners.
//    The final homography rests on the four fiducials (wide baseline, so
//    small errors stay small across the page).
// 5. Measure the dark fraction inside every sample circle.
// 6. Grade the result from fiducials, geometric consistency, blur, light,
//    contrast, and resolution.

import jsQR from 'jsqr';
import { applyHomography, fitHomography, invertHomography, polygonArea, type Matrix, type Point } from './homography.ts';
import { adaptiveThreshold, connectedComponents, downscale, halve, sampleGray, toGray, type Component, type GrayImage, type RgbaImage } from './image.ts';

/** Template geometry in millimeters, origin top-left (see `@paperloop/documents`). */
export interface VisionTemplate {
  readonly width: number;
  readonly height: number;
  /** Centers, in the order top-left, top-right, bottom-right, bottom-left. */
  readonly fiducials: readonly Point[];
  readonly fiducialSize: number;
  /** QR symbol corners: top-left, top-right, bottom-right, bottom-left. */
  readonly qrCorners: readonly Point[];
  readonly samples: readonly { readonly id: string; readonly center: Point; readonly radius: number }[];
  /** Printed circle outlines, used to verify the geometry. */
  readonly rings: readonly { readonly center: Point; readonly radius: number }[];
}

export type Quality = 'good' | 'check' | 'poor';
export type QualityIssue =
  | 'fiducials.missing'
  | 'geometry.inconsistent'
  | 'image.blurry'
  | 'image.dark'
  | 'image.lowContrast'
  | 'image.lowResolution';

export interface QualityMetrics {
  readonly fiducialsFound: number;
  /** Share of printed circle outlines found where the homography puts them, 0–1. */
  readonly alignment: number;
  /** Largest distance between a QR corner seen by jsQR and where the final homography puts it. */
  readonly qrErrorMm: number;
  /** Median 10–90 % edge width across the fiducials. */
  readonly blurMm: number;
  /** Median paper brightness, 0–255. */
  readonly paper: number;
  /** (paper − ink) / paper at the fiducials, 0–1. */
  readonly contrast: number;
  readonly pxPerMm: number;
}

export interface PageRecognition {
  readonly qrText: string;
  /** Size of the processed (downscaled) image the coordinates below refer to. */
  readonly width: number;
  readonly height: number;
  /** Processed size ÷ original size. */
  readonly scale: number;
  /** Template millimeters → processed image pixels. */
  readonly homography: Matrix;
  readonly fiducials: readonly (Point | null)[];
  readonly fractions: ReadonlyMap<string, number>;
  readonly quality: Quality;
  readonly issues: readonly QualityIssue[];
  readonly metrics: QualityMetrics;
}

export type RecognitionErrorCode = 'image.empty' | 'qr.notFound' | 'geometry.degenerate';

export interface RecognizeOptions {
  /** Longest side after downscaling. Default 1600. */
  readonly maxSide?: number;
}

const MAX_FIDUCIAL_DISTANCE_MM = 25;

/**
 * Finds and decodes the QR code. Tries the image as given, a denoised copy,
 * the original resolution (when the caller downscaled), and a half-size copy.
 * Corners are returned in the coordinates of `image`.
 */
export function decodeQr(image: RgbaImage, original?: RgbaImage): { text: string; corners: Point[] } | null {
  const attempt = (img: RgbaImage, factor: number) => {
    const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
    if (!code || !code.data) return null;
    const l = code.location;
    const corners = [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner].map((p) => ({ x: p.x * factor, y: p.y * factor }));
    return { text: code.data, corners };
  };
  const tries: (() => ReturnType<typeof attempt>)[] = [
    () => attempt(image, 1),
    () => attempt(smooth(image), 1),
    () => {
      if (!original || original.width <= image.width) return null;
      const large = downscale(original, 2400).image;
      return attempt(large, image.width / large.width);
    },
    () => {
      if (Math.min(image.width, image.height) < 400) return null;
      const half = halve(image);
      return attempt(half, image.width / half.width);
    },
  ];
  for (const run of tries) {
    const found = run();
    if (found) return found;
  }
  return null;
}

/** 3×3 box filter, which removes most sensor noise before QR binarization. */
function smooth(image: RgbaImage): RgbaImage {
  const { width: w, height: h, data } = image;
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 3; c++) {
        let s = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= w) continue;
            s += data[(yy * w + xx) * 4 + c]!;
            n++;
          }
        }
        out[(y * w + x) * 4 + c] = s / n;
      }
      out[(y * w + x) * 4 + 3] = 255;
    }
  }
  return { width: w, height: h, data: out };
}

export function prepare(input: RgbaImage, maxSide = 1600): { image: RgbaImage; gray: GrayImage; scale: number } | null {
  if (input.width < 32 || input.height < 32 || input.data.length !== input.width * input.height * 4) return null;
  const { image, scale } = downscale(input, maxSide);
  return { image, gray: toGray(image), scale };
}

export function recognizePage(
  input: RgbaImage,
  template: VisionTemplate | ((qrText: string) => VisionTemplate | null),
  options: RecognizeOptions = {},
): { ok: true; value: PageRecognition } | { ok: false; error: RecognitionErrorCode | 'template.unknown'; qrText?: string } {
  const prepared = prepare(input, options.maxSide ?? 1600);
  if (!prepared) return { ok: false, error: 'image.empty' };
  const { image, gray, scale } = prepared;
  const qr = decodeQr(image, input);
  if (!qr) return { ok: false, error: 'qr.notFound' };
  const tpl = typeof template === 'function' ? template(qr.text) : template;
  if (!tpl) return { ok: false, error: 'template.unknown', qrText: qr.text };

  const hQr = fitHomography(tpl.qrCorners, qr.corners);
  if (!hQr) return { ok: false, error: 'geometry.degenerate', qrText: qr.text };

  const window = Math.max(15, Math.round(Math.min(gray.width, gray.height) / 12));
  const mask = adaptiveThreshold(gray, window);

  const fiducialArea = (h: Matrix, c: Point) => {
    const r = tpl.fiducialSize / 2;
    return polygonArea([{ x: c.x - r, y: c.y - r }, { x: c.x + r, y: c.y - r }, { x: c.x + r, y: c.y + r }, { x: c.x - r, y: c.y + r }].map((p) => applyHomography(h, p)));
  };
  const areas = tpl.fiducials.map((c) => fiducialArea(hQr, c));
  const components = connectedComponents(mask, gray.width, gray.height, Math.max(4, Math.min(...areas) * 0.2), Math.max(...areas) * 6);

  const { found, homography: h } = locateFiducials(tpl, qr.corners, hQr, components, fiducialArea, mask, gray);
  const fiducialsFound = found.filter(Boolean).length;
  const aligned = alignment(mask, gray.width, gray.height, h, tpl.rings);

  // Samples.
  const fractions = new Map<string, number>();
  for (const s of tpl.samples) fractions.set(s.id, darkFraction(mask, gray.width, gray.height, h, s.center, s.radius));

  // Quality.
  const inverse = invertHomography(h);
  const qrErrorMm = inverse ? Math.max(...qr.corners.map((p, i) => distance(applyHomography(inverse, p), tpl.qrCorners[i]!))) : Infinity;
  const pxPerMm = Math.sqrt(polygonArea([{ x: 0, y: 0 }, { x: tpl.width, y: 0 }, { x: tpl.width, y: tpl.height }, { x: 0, y: tpl.height }].map((p) => applyHomography(h, p))) / (tpl.width * tpl.height));
  const paper = median(paperSamples(gray, h, tpl));
  const ink = median(tpl.fiducials.map((c) => sampleGray(gray, ...xy(applyHomography(h, c)))).filter(Number.isFinite));
  const contrast = paper > 0 && Number.isFinite(ink) ? Math.max(0, (paper - ink) / paper) : 0;
  const blurMm = median(tpl.fiducials.flatMap((c) => edgeWidths(gray, h, c, tpl.fiducialSize)));

  const issues: QualityIssue[] = [];
  if (fiducialsFound < 4) issues.push('fiducials.missing');
  if (!(qrErrorMm <= 3) || !(aligned >= MIN_ALIGNMENT)) issues.push('geometry.inconsistent');
  if (!(blurMm <= 0.9)) issues.push('image.blurry');
  if (!(paper >= 90)) issues.push('image.dark');
  if (!(contrast >= 0.4)) issues.push('image.lowContrast');
  if (!(pxPerMm >= 3)) issues.push('image.lowResolution');
  const hard = issues.includes('fiducials.missing') || !(qrErrorMm <= 6) || !(aligned >= MIN_ALIGNMENT);
  const quality: Quality = hard || issues.length >= 2 ? 'poor' : issues.length === 1 ? 'check' : 'good';

  return {
    ok: true,
    value: {
      qrText: qr.text,
      width: gray.width,
      height: gray.height,
      scale,
      homography: h,
      fiducials: found,
      fractions,
      quality,
      issues,
      metrics: { fiducialsFound, alignment: aligned, qrErrorMm, blurMm, paper, contrast, pxPerMm },
    },
  };
}

const CANDIDATES_PER_CORNER = 5;
const MAX_CONSISTENCY_ERROR_MM = 4;

/** Below this share of printed circle outlines found, the geometry is not trusted. */
export const MIN_ALIGNMENT = 0.6;
const ALIGNMENT_RINGS = 24;

/**
 * Share of printed circle outlines that appear where `h` puts them. For each
 * ring, 16 directions are probed across a ±0.35 mm band around the radius;
 * a direction counts when any probe is dark. A wrong homography puts most
 * probes on blank paper or background.
 */
function alignment(mask: Uint8Array, width: number, height: number, h: Matrix, rings: VisionTemplate['rings']): number {
  if (rings.length === 0) return 1;
  let hits = 0;
  let total = 0;
  for (const ring of rings) {
    for (let k = 0; k < 16; k++) {
      const angle = (k * Math.PI) / 8;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      total++;
      for (const dr of [-0.35, -0.175, 0, 0.175, 0.35]) {
        const p = applyHomography(h, { x: ring.center.x + cos * (ring.radius + dr), y: ring.center.y + sin * (ring.radius + dr) });
        const x = Math.round(p.x);
        const y = Math.round(p.y);
        if (x >= 0 && y >= 0 && x < width && y < height && mask[y * width + x]) {
          hits++;
          break;
        }
      }
    }
  }
  return hits / total;
}

/**
 * True when a dark component sits on much lighter surroundings, as a printed
 * fiducial does on paper: the median of a frame around its bounding box must
 * be at least 1.5 times the median inside the box's central half.
 */
function onPaper(gray: GrayImage, c: Component): boolean {
  const w = c.maxX - c.minX + 1;
  const h = c.maxY - c.minY + 1;
  const inside: number[] = [];
  const frame: number[] = [];
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < gray.width && y < gray.height ? gray.data[y * gray.width + x]! : Number.NaN);
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) inside.push(at(Math.round(c.minX + w * (0.25 + (0.5 * i) / 7)), Math.round(c.minY + h * (0.25 + (0.5 * j) / 7))));
    const t = i / 7;
    const pad = 0.4;
    frame.push(
      at(Math.round(c.minX + w * t), Math.round(c.minY - h * pad)),
      at(Math.round(c.minX + w * t), Math.round(c.maxY + h * pad)),
      at(Math.round(c.minX - w * pad), Math.round(c.minY + h * t)),
      at(Math.round(c.maxX + w * pad), Math.round(c.minY + h * t)),
    );
  }
  const a = median(inside);
  const b = median(frame);
  return Number.isFinite(a) && Number.isFinite(b) && b >= 1.5 * Math.max(a, 1);
}

/** An evenly spread subset of rings, so checking many candidate sets stays cheap. */
function spread<T>(items: readonly T[], count: number): T[] {
  if (items.length <= count) return [...items];
  const step = (items.length - 1) / (count - 1);
  return Array.from({ length: count }, (_, i) => items[Math.round(i * step)]!);
}

/**
 * Chooses one component per corner. The QR homography is accurate near the
 * code and only roughly right at the far corners, so each corner keeps its
 * few nearest plausible candidates. Every combination must reproduce the QR
 * corners within 4 mm, and the winner is the one whose homography lands on
 * the most printed circle outlines. Dark blobs outside the page or in the
 * text do not line the circles up. Without a consistent set of four, the
 * best set of three is used together with the QR corners (graded poor).
 */
function locateFiducials(
  tpl: VisionTemplate,
  qrSeen: readonly Point[],
  hQr: Matrix,
  components: readonly Component[],
  areaAt: (h: Matrix, c: Point) => number,
  mask: Uint8Array,
  gray: GrayImage,
): { found: (Point | null)[]; homography: Matrix } {
  const none = { found: tpl.fiducials.map(() => null), homography: hQr };
  const inverse = invertHomography(hQr);
  if (!inverse) return none;
  const candidates = tpl.fiducials.map((target) => {
    const area = areaAt(hQr, target);
    return components
      .filter((c) => {
        const w = c.maxX - c.minX + 1;
        const hgt = c.maxY - c.minY + 1;
        const aspect = w / hgt;
        return c.area >= area * 0.25 && c.area <= area * 4 && aspect >= 0.4 && aspect <= 2.5 && c.area / (w * hgt) >= 0.45 && onPaper(gray, c);
      })
      .map((c) => {
        const p = applyHomography(inverse, { x: c.cx, y: c.cy });
        return { point: { x: c.cx, y: c.cy }, area: c.area, distance: Math.hypot(p.x - target.x, p.y - target.y) };
      })
      .filter((c) => c.distance <= MAX_FIDUCIAL_DISTANCE_MM * 2.4)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, CANDIDATES_PER_CORNER);
  });
  type Candidate = (typeof candidates)[number][number];
  const rings = spread(tpl.rings, ALIGNMENT_RINGS);

  const qrError = (h: Matrix): number => {
    const inv = invertHomography(h);
    if (!inv) return Infinity;
    return Math.max(...qrSeen.map((p, i) => distance(applyHomography(inv, p), tpl.qrCorners[i]!)));
  };
  const plausibleAreas = (h: Matrix, picks: readonly (Candidate | null)[]) =>
    picks.every((c, i) => {
      if (!c) return true;
      const ratio = c.area / areaAt(h, tpl.fiducials[i]!);
      return ratio >= 0.5 && ratio <= 2;
    });

  let best: { picks: (Candidate | null)[]; h: Matrix; rank: number } | null = null;
  const consider = (picks: (Candidate | null)[]) => {
    const src: Point[] = [];
    const dst: Point[] = [];
    picks.forEach((c, i) => {
      if (c) {
        src.push(tpl.fiducials[i]!);
        dst.push(c.point);
      }
    });
    const count = src.length;
    // Three fiducials alone do not fix a perspective; add the QR corners.
    const h = count === 4 ? fitHomography(src, dst) : fitHomography([...src, ...src, ...tpl.qrCorners], [...dst, ...dst, ...qrSeen]);
    if (!h || !plausibleAreas(h, picks) || qrError(h) > MAX_CONSISTENCY_ERROR_MM) return;
    const score = alignment(mask, gray.width, gray.height, h, rings);
    // Aligned sets first, then more fiducials, then better alignment.
    const rank = (score >= MIN_ALIGNMENT ? 10 : 0) + count + score;
    if (!best || rank > best.rank) best = { picks, h, rank };
  };

  const [c0, c1, c2, c3] = candidates as [Candidate[], Candidate[], Candidate[], Candidate[]];
  for (const a of c0) for (const b of c1) for (const c of c2) for (const d of c3) consider([a, b, c, d]);
  const current = best as { rank: number } | null;
  if (!current || current.rank < 14) {
    for (let skip = 0; skip < 4; skip++) {
      const lists = candidates.map((list, i) => (i === skip ? [null] : list));
      for (const a of lists[0]!) for (const b of lists[1]!) for (const c of lists[2]!) for (const d of lists[3]!) consider([a, b, c, d]);
    }
  }
  const chosen = best as { picks: (Candidate | null)[]; h: Matrix } | null;
  if (!chosen) return none;
  return { found: chosen.picks.map((c) => (c ? c.point : null)), homography: chosen.h };
}

const xy = (p: Point): [number, number] => [p.x, p.y];
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const centroid = (points: readonly Point[]): Point => ({
  x: points.reduce((s, p) => s + p.x, 0) / points.length,
  y: points.reduce((s, p) => s + p.y, 0) / points.length,
});

function median(values: readonly number[]): number {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (v.length === 0) return Number.NaN;
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2;
}

/** Offsets of a grid of points inside the unit disk (step 1/3). */
const DISK: readonly Point[] = (() => {
  const out: Point[] = [];
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y <= 9) out.push({ x: x / 3, y: y / 3 });
  return out;
})();

function darkFraction(mask: Uint8Array, width: number, height: number, h: Matrix, center: Point, radius: number): number {
  let dark = 0;
  let total = 0;
  for (const o of DISK) {
    const p = applyHomography(h, { x: center.x + o.x * radius, y: center.y + o.y * radius });
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    total++;
    dark += mask[y * width + x]!;
  }
  return total === 0 ? Number.NaN : dark / total;
}

/** Gray values on a coarse grid of blank page areas (margins between the fiducials). */
function paperSamples(gray: GrayImage, h: Matrix, tpl: VisionTemplate): number[] {
  const out: number[] = [];
  const m = tpl.fiducialSize;
  for (let t = 0.15; t <= 0.85; t += 0.05) {
    for (const p of [
      { x: tpl.width * t, y: m * 0.6 },
      { x: tpl.width * t, y: tpl.height - m * 0.6 },
      { x: m * 0.6, y: tpl.height * t },
      { x: tpl.width - m * 0.6, y: tpl.height * t },
    ]) {
      const q = applyHomography(h, p);
      out.push(sampleGray(gray, q.x, q.y));
    }
  }
  return out.filter(Number.isFinite);
}

/** 10–90 % widths, in mm, of the left and right edges of one fiducial. */
function edgeWidths(gray: GrayImage, h: Matrix, c: Point, size: number): number[] {
  const out: number[] = [];
  const step = 0.05;
  for (const dir of [-1, 1]) {
    const profile: number[] = [];
    // From 3 mm outside the edge to 2 mm inside it, averaged over a 5 mm
    // strip along the edge so sensor noise does not look like blur.
    for (let t = 3; t >= -2; t -= step) {
      let sum = 0;
      let n = 0;
      for (let dy = -2.5; dy <= 2.5; dy += 0.5) {
        const p = applyHomography(h, { x: c.x + dir * (size / 2 + t), y: c.y + dy });
        const v = sampleGray(gray, p.x, p.y);
        if (Number.isFinite(v)) {
          sum += v;
          n++;
        }
      }
      profile.push(n ? sum / n : Number.NaN);
    }
    if (!profile.every(Number.isFinite)) continue;
    const hi = median(profile.slice(0, 15));
    const lo = median(profile.slice(-15));
    const range = hi - lo;
    if (range < 20) continue;
    const mid = profile.findIndex((v) => v <= lo + range / 2);
    if (mid < 0) continue;
    let a = mid;
    while (a > 0 && profile[a]! < hi - 0.1 * range) a--;
    let b = mid;
    while (b < profile.length - 1 && profile[b]! > lo + 0.1 * range) b++;
    out.push((b - a) * step);
  }
  return out;
}
