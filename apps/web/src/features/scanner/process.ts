// Browser side of scanning: decode the image file, run the recognizer
// (loaded on demand), and draw what was detected over the photo. Everything
// stays in memory on this device; nothing is stored or sent.

import type { DocumentCheckout } from '@paperloop/core';
import { FAINT, FILLED, pageTemplate, readMarks, type FieldReading } from '@paperloop/documents';
import type { PageRecognition } from '@paperloop/vision';
import type { AppError } from '../../storage/errors.ts';
import { identify, sha256Hex } from './scan-model.ts';

export const MAX_IMAGE_BYTES = 30 * 1024 * 1024;
/** Longest side kept from the photo; the recognizer downscales further. */
const MAX_DECODE_SIDE = 2400;

export interface ScanResult {
  readonly checkout: DocumentCheckout;
  readonly recognition: PageRecognition;
  readonly readings: readonly FieldReading[];
  readonly imageSha256: string;
  /** JPEG data URL of the photo with the detection drawn on it. */
  readonly overlay: string;
}

async function decode(file: File): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return null;
  }
}

export async function processImage(file: File, checkouts: readonly DocumentCheckout[]): Promise<{ ok: true; value: ScanResult } | { ok: false; error: AppError }> {
  if (!file.type.startsWith('image/')) return { ok: false, error: { code: 'image.unsupported' } };
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: { code: 'image.tooLarge', details: { max: '30 MB' } } };
  const [bytes, bitmap] = await Promise.all([file.arrayBuffer(), decode(file)]);
  if (!bitmap) return { ok: false, error: { code: 'image.empty' } };

  const scale = Math.min(1, MAX_DECODE_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { ok: false, error: { code: 'image.empty' } };
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const pixels = ctx.getImageData(0, 0, width, height);

  let recognizePage: typeof import('@paperloop/vision').recognizePage;
  try {
    ({ recognizePage } = await import('@paperloop/vision'));
  } catch {
    return { ok: false, error: { code: 'app.chunkFailed' } };
  }
  let identified: ReturnType<typeof identify> | null = null;
  const result = recognizePage(pixels, (qrText) => {
    identified = identify(qrText, checkouts);
    return identified.ok ? pageTemplate(identified.checkout.lines.length) : null;
  });
  const found = identified as ReturnType<typeof identify> | null;
  if (found && !found.ok) return { ok: false, error: found.error };
  if (!result.ok || !found) {
    const code = result.ok ? 'qr.notFound' : result.error === 'template.unknown' ? 'qr.format' : result.error;
    return { ok: false, error: { code } };
  }
  const recognition = result.value;
  const readings = readMarks(found.checkout.lines, recognition.fractions);
  const overlay = drawOverlay(canvas, recognition, found.checkout.lines.length, readings);
  return { ok: true, value: { checkout: found.checkout, recognition, readings, imageSha256: await sha256Hex(bytes), overlay } };
}

/** Draws the detected page outline and the marks onto a copy of the photo. */
function drawOverlay(source: HTMLCanvasElement, rec: PageRecognition, lineCount: number, readings: readonly FieldReading[]): string {
  const out = document.createElement('canvas');
  out.width = rec.width;
  out.height = rec.height;
  const ctx = out.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(source, 0, 0, rec.width, rec.height);
  const h = rec.homography;
  const map = (x: number, y: number) => {
    const w = h[6] * x + h[7] * y + h[8];
    return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w };
  };
  const tpl = pageTemplate(lineCount);
  const line = Math.max(2, rec.width / 400);
  const blue = '#254CFF';
  const orange = '#FF6B35';

  ctx.lineWidth = line;
  ctx.strokeStyle = blue;
  ctx.beginPath();
  [map(0, 0), map(tpl.width, 0), map(tpl.width, tpl.height), map(0, tpl.height)].forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();

  const unclear = new Set(readings.filter((r) => r.status === 'unclear').map((r) => `${r.line}:${r.field === 'withdraw' ? 'w' : 'a'}`));
  for (const s of tpl.samples) {
    const fraction = rec.fractions.get(s.id) ?? 0;
    if (fraction < FAINT) continue;
    const [lineIndex, field] = s.id.split(':');
    const doubtful = unclear.has(`${lineIndex}:${field}`) || fraction < FILLED;
    const c = map(s.center.x, s.center.y);
    const edge = map(s.center.x + 2.6, s.center.y);
    const r = Math.hypot(edge.x - c.x, edge.y - c.y) || 6;
    ctx.strokeStyle = doubtful ? orange : blue;
    ctx.lineWidth = line * (doubtful ? 1.5 : 1);
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  return out.toDataURL('image/jpeg', 0.85);
}
