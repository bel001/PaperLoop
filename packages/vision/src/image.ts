// Raster helpers on plain typed arrays, so the same code runs in browsers
// (ImageData) and in Node tests.

export interface RgbaImage {
  readonly width: number;
  readonly height: number;
  /** RGBA, 4 bytes per pixel, row-major. */
  readonly data: Uint8ClampedArray;
}

export interface GrayImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

/** Box-filter downscale so the longer side is at most `maxSide`. Returns the input when already small. */
export function downscale(image: RgbaImage, maxSide: number): { image: RgbaImage; scale: number } {
  const long = Math.max(image.width, image.height);
  if (long <= maxSide) return { image, scale: 1 };
  const scale = maxSide / long;
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const out = new Uint8ClampedArray(width * height * 4);
  const fx = image.width / width;
  const fy = image.height / height;
  for (let y = 0; y < height; y++) {
    const y0 = Math.floor(y * fy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * fy));
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor(x * fx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * fx));
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let sy = y0; sy < y1; sy++) {
        let i = (sy * image.width + x0) * 4;
        for (let sx = x0; sx < x1; sx++, i += 4) {
          r += image.data[i]!;
          g += image.data[i + 1]!;
          b += image.data[i + 2]!;
          n++;
        }
      }
      const o = (y * width + x) * 4;
      out[o] = r / n;
      out[o + 1] = g / n;
      out[o + 2] = b / n;
      out[o + 3] = 255;
    }
  }
  return { image: { width, height, data: out }, scale: width / image.width };
}

/** Rec. 601 luma. */
export function toGray(image: RgbaImage): GrayImage {
  const data = new Uint8Array(image.width * image.height);
  for (let i = 0, o = 0; o < data.length; i += 4, o++) {
    data[o] = (image.data[i]! * 299 + image.data[i + 1]! * 587 + image.data[i + 2]! * 114 + 500) / 1000;
  }
  return { width: image.width, height: image.height, data };
}

/** Half-size copy (2×2 average), used to retry QR decoding on noisy images. */
export const halve = (image: RgbaImage): RgbaImage => downscale(image, Math.max(1, Math.floor(Math.max(image.width, image.height) / 2))).image;

/** Bilinear gray value at a sub-pixel position; NaN outside the image. */
export function sampleGray(image: GrayImage, x: number, y: number): number {
  if (!(x >= 0 && y >= 0 && x <= image.width - 1 && y <= image.height - 1)) return Number.NaN;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, image.width - 1);
  const y1 = Math.min(y0 + 1, image.height - 1);
  const tx = x - x0;
  const ty = y - y0;
  const d = image.data;
  const w = image.width;
  const top = d[y0 * w + x0]! * (1 - tx) + d[y0 * w + x1]! * tx;
  const bottom = d[y1 * w + x0]! * (1 - tx) + d[y1 * w + x1]! * tx;
  return top * (1 - ty) + bottom * ty;
}

/**
 * Adaptive threshold (Bradley–Roth): a pixel is dark when it is below `ratio`
 * of the mean of the surrounding `window`×`window` box. Uneven light and
 * shadows shift the local mean, not the decision. Returns 1 for dark pixels.
 */
export function adaptiveThreshold(image: GrayImage, window: number, ratio = 0.85): Uint8Array {
  const { width: w, height: h, data } = image;
  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += data[y * w + x]!;
      integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1]! + row;
    }
  }
  const half = Math.max(1, Math.floor(window / 2));
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const ya = Math.max(0, y - half);
    const yb = Math.min(h, y + half + 1);
    for (let x = 0; x < w; x++) {
      const xa = Math.max(0, x - half);
      const xb = Math.min(w, x + half + 1);
      const sum = integral[yb * (w + 1) + xb]! - integral[ya * (w + 1) + xb]! - integral[yb * (w + 1) + xa]! + integral[ya * (w + 1) + xa]!;
      const mean = sum / ((xb - xa) * (yb - ya));
      mask[y * w + x] = data[y * w + x]! < mean * ratio ? 1 : 0;
    }
  }
  return mask;
}

export interface Component {
  readonly area: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  /** Centroid. */
  readonly cx: number;
  readonly cy: number;
}

/** 8-connected components of the mask with at least `minArea` pixels (two passes, union–find). */
export function connectedComponents(mask: Uint8Array, width: number, height: number, minArea: number, maxArea = Infinity): Component[] {
  const labels = new Int32Array(width * height);
  const parent: number[] = [0];
  const find = (a: number): number => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]!]!;
      a = parent[a]!;
    }
    return a;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!mask[i]) continue;
      let label = 0;
      const take = (n: number) => {
        if (!n) return;
        if (!label) label = n;
        else if (n !== label) union(label, n);
      };
      if (x > 0) take(labels[i - 1]!);
      if (y > 0) {
        if (x > 0) take(labels[i - width - 1]!);
        take(labels[i - width]!);
        if (x < width - 1) take(labels[i - width + 1]!);
      }
      if (!label) {
        label = parent.length;
        parent.push(label);
      }
      labels[i] = label;
    }
  }
  const stats = new Map<number, { area: number; minX: number; maxX: number; minY: number; maxY: number; sx: number; sy: number }>();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const l = labels[y * width + x]!;
      if (!l) continue;
      const root = find(l);
      const s = stats.get(root);
      if (s) {
        s.area++;
        if (x < s.minX) s.minX = x;
        if (x > s.maxX) s.maxX = x;
        if (y < s.minY) s.minY = y;
        if (y > s.maxY) s.maxY = y;
        s.sx += x;
        s.sy += y;
      } else {
        stats.set(root, { area: 1, minX: x, maxX: x, minY: y, maxY: y, sx: x, sy: y });
      }
    }
  }
  const out: Component[] = [];
  for (const s of stats.values()) {
    if (s.area < minArea || s.area > maxArea) continue;
    out.push({ area: s.area, minX: s.minX, maxX: s.maxX, minY: s.minY, maxY: s.maxY, cx: s.sx / s.area, cy: s.sy / s.area });
  }
  return out;
}
