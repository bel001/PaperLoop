// Planar homographies: 3×3 matrices (row-major, h33 = 1) mapping points of
// one plane to another under perspective.

export interface Point {
  readonly x: number;
  readonly y: number;
}

export type Matrix = readonly [number, number, number, number, number, number, number, number, number];

export function applyHomography(h: Matrix, p: Point): Point {
  const w = h[6] * p.x + h[7] * p.y + h[8];
  return { x: (h[0] * p.x + h[1] * p.y + h[2]) / w, y: (h[3] * p.x + h[4] * p.y + h[5]) / w };
}

export function invertHomography(h: Matrix): Matrix | null {
  const [a, b, c, d, e, f, g, i, j] = h;
  const A = e * j - f * i;
  const B = -(d * j - f * g);
  const C = d * i - e * g;
  const det = a * A + b * B + c * C;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  const m = [A, -(b * j - c * i), b * f - c * e, B, a * j - c * g, -(a * f - c * d), C, -(a * i - b * g), a * e - b * d].map((v) => v / det);
  const s = m[8]!;
  if (Math.abs(s) < 1e-12) return null;
  return m.map((v) => v / s) as unknown as Matrix;
}

/** Solves A x = b in place (Gaussian elimination, partial pivoting). */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(a[r]![col]!) > Math.abs(a[pivot]![col]!)) pivot = r;
    if (Math.abs(a[pivot]![col]!) < 1e-12) return null;
    [a[col], a[pivot]] = [a[pivot]!, a[col]!];
    [b[col], b[pivot]] = [b[pivot]!, b[col]!];
    for (let r = col + 1; r < n; r++) {
      const factor = a[r]![col]! / a[col]![col]!;
      if (factor === 0) continue;
      for (let k = col; k < n; k++) a[r]![k]! -= factor * a[col]![k]!;
      b[r]! -= factor * b[col]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = b[r]!;
    for (let k = r + 1; k < n; k++) sum -= a[r]![k]! * x[k]!;
    x[r] = sum / a[r]![r]!;
  }
  return x;
}

/** Similarity transform that moves the points' centroid to 0 and their mean distance to √2. */
function normalizer(points: readonly Point[]): Matrix {
  const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const cy = points.reduce((s, p) => s + p.y, 0) / points.length;
  const mean = points.reduce((s, p) => s + Math.hypot(p.x - cx, p.y - cy), 0) / points.length || 1;
  const k = Math.SQRT2 / mean;
  return [k, 0, -k * cx, 0, k, -k * cy, 0, 0, 1];
}

const multiply = (a: Matrix, b: Matrix): Matrix => {
  const out: number[] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out.push(a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[3 + c]! + a[r * 3 + 2]! * b[6 + c]!);
  return out as unknown as Matrix;
};

/**
 * Homography mapping `src[i]` to `dst[i]`. Exact for four points, least
 * squares for more. Coordinates are normalized first for numerical stability.
 * Returns null for degenerate input (fewer than four points, collinear sets).
 */
export function fitHomography(src: readonly Point[], dst: readonly Point[]): Matrix | null {
  if (src.length !== dst.length || src.length < 4) return null;
  const ns = normalizer(src);
  const nd = normalizer(dst);
  const s = src.map((p) => applyHomography(ns, p));
  const d = dst.map((p) => applyHomography(nd, p));
  // Normal equations of the 2n × 8 system (h33 = 1).
  const ata = Array.from({ length: 8 }, () => new Array<number>(8).fill(0));
  const atb = new Array<number>(8).fill(0);
  const addRow = (row: number[], rhs: number) => {
    for (let i = 0; i < 8; i++) {
      atb[i]! += row[i]! * rhs;
      for (let j = 0; j < 8; j++) ata[i]![j]! += row[i]! * row[j]!;
    }
  };
  for (let i = 0; i < s.length; i++) {
    const { x, y } = s[i]!;
    const { x: u, y: v } = d[i]!;
    addRow([x, y, 1, 0, 0, 0, -u * x, -u * y], u);
    addRow([0, 0, 0, x, y, 1, -v * x, -v * y], v);
  }
  const h = solve(ata, atb);
  if (!h || !h.every(Number.isFinite)) return null;
  const normalized = [...h, 1] as unknown as Matrix;
  const ndInv = invertHomography(nd);
  if (!ndInv) return null;
  const out = multiply(ndInv, multiply(normalized, ns));
  const scale = out[8];
  if (!Number.isFinite(scale) || Math.abs(scale) < 1e-12) return null;
  return out.map((v) => v / scale) as unknown as Matrix;
}

/** Area of a simple polygon (shoelace formula). */
export function polygonArea(points: readonly Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}
