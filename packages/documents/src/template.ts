// Template v1: the geometry of a printable document, in millimeters with the
// origin at the top-left corner of an A4 page. The layout depends only on the
// template version and the number of lines, so the scanner can recompute it
// from the QR code and the stored checkout without reading any printed text.

export const TEMPLATE_VERSION = 1;
export const MAX_PRINTABLE_ITEMS = 8;

export const PAGE = { width: 210, height: 297 } as const;

/** Solid black squares at the page corners: top-left, top-right, bottom-right, bottom-left. */
export const FIDUCIAL_SIZE = 8;
export const FIDUCIALS: readonly Point[] = [
  { x: 14, y: 14 },
  { x: 196, y: 14 },
  { x: 196, y: 283 },
  { x: 14, y: 283 },
];

/** The QR symbol's modules (quiet zone excluded). */
export const QR_BOX = { x: 156, y: 22, size: 32 } as const;
export const QR_QUIET_MODULES = 4;

export const BLOCK_TOP = 80;
export const BLOCK_HEIGHT = 25;
/** Offsets from a block's top. */
export const ROW_OFFSETS = { title: 4, digitHeader: 7.6, rows: [11, 16, 21] } as const;
export const PLACES = [100, 10, 1] as const;
export type Place = (typeof PLACES)[number];

export const FIELDS = ['withdraw', 'add'] as const;
export type MarkField = (typeof FIELDS)[number];
export const FIELD_CODES: Readonly<Record<MarkField, 'w' | 'a'>> = { withdraw: 'w', add: 'a' };
export const GRID_X: Readonly<Record<MarkField, number>> = { withdraw: 46, add: 130 };
export const DIGIT_PITCH = 5.2;
export const BUBBLE_RADIUS = 1.8;
/** Outline width. The recognizer looks for these outlines to verify its geometry. */
export const BUBBLE_STROKE = 0.3;
export const SAMPLE_RADIUS = 1.1;

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface BubbleSpec {
  /** `<line>:<w|a>:<place>:<digit>`, e.g. `0:w:10:7`. */
  readonly id: string;
  readonly line: number;
  readonly field: MarkField;
  readonly place: Place;
  readonly digit: number;
  readonly center: Point;
}

export const blockTop = (line: number): number => BLOCK_TOP + BLOCK_HEIGHT * line;

export const bubbleId = (line: number, field: MarkField, place: Place, digit: number): string =>
  `${line}:${FIELD_CODES[field]}:${place}:${digit}`;

export function bubbleCenter(line: number, field: MarkField, place: Place, digit: number): Point {
  const row = PLACES.indexOf(place);
  return { x: GRID_X[field] + DIGIT_PITCH * digit, y: blockTop(line) + ROW_OFFSETS.rows[row]! };
}

/** Every bubble of a page with `lineCount` lines, in a fixed order. */
export function bubbles(lineCount: number): BubbleSpec[] {
  if (!Number.isInteger(lineCount) || lineCount < 1 || lineCount > MAX_PRINTABLE_ITEMS) {
    throw new RangeError(`lineCount must be 1..${MAX_PRINTABLE_ITEMS}`);
  }
  const out: BubbleSpec[] = [];
  for (let line = 0; line < lineCount; line++) {
    for (const field of FIELDS) {
      for (const place of PLACES) {
        for (let digit = 0; digit <= 9; digit++) {
          out.push({ id: bubbleId(line, field, place, digit), line, field, place, digit, center: bubbleCenter(line, field, place, digit) });
        }
      }
    }
  }
  return out;
}

/** QR corners in the same order jsQR reports them: top-left, top-right, bottom-right, bottom-left. */
export function qrCorners(): Point[] {
  const { x, y, size } = QR_BOX;
  return [
    { x, y },
    { x: x + size, y },
    { x: x + size, y: y + size },
    { x, y: y + size },
  ];
}

/** Everything the recognizer needs, as plain data (see `@paperloop/vision`). */
export interface PageTemplate {
  readonly version: number;
  readonly width: number;
  readonly height: number;
  readonly fiducials: readonly Point[];
  readonly fiducialSize: number;
  readonly qrCorners: readonly Point[];
  readonly samples: readonly { readonly id: string; readonly center: Point; readonly radius: number }[];
  /** Printed circle outlines; the recognizer checks its geometry against them. */
  readonly rings: readonly { readonly center: Point; readonly radius: number }[];
}

export function pageTemplate(lineCount: number): PageTemplate {
  const all = bubbles(lineCount);
  return {
    version: TEMPLATE_VERSION,
    width: PAGE.width,
    height: PAGE.height,
    fiducials: FIDUCIALS,
    fiducialSize: FIDUCIAL_SIZE,
    qrCorners: qrCorners(),
    samples: all.map((b) => ({ id: b.id, center: b.center, radius: SAMPLE_RADIUS })),
    rings: all.map((b) => ({ center: b.center, radius: BUBBLE_RADIUS })),
  };
}
