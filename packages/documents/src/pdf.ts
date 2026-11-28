// A4 PDF rendering of a document checkout (template v1). Imported through
// `@paperloop/documents/pdf` so apps can load pdf-lib only when a user asks
// for a PDF. Recognition accuracy comes before branding: black on white,
// solid fiducials, a large QR code, and open circles with nothing inside.

import type { DocumentCheckout } from '@paperloop/core';
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { encodeQrPayload } from './qr-payload.ts';
import { qrMatrix } from './qr-matrix.ts';
import {
  blockTop,
  BUBBLE_RADIUS,
  BUBBLE_STROKE,
  bubbleCenter,
  DIGIT_PITCH,
  FIDUCIAL_SIZE,
  FIDUCIALS,
  FIELDS,
  GRID_X,
  MAX_PRINTABLE_ITEMS,
  PAGE,
  PLACES,
  QR_BOX,
  ROW_OFFSETS,
  TEMPLATE_VERSION,
  type MarkField,
} from './template.ts';

/** Translated printed labels, chosen by the caller from the checkout's locale. */
export interface PrintLabels {
  readonly title: string;
  readonly workspace: string;
  readonly document: string;
  readonly baseRevision: string;
  readonly created: string;
  /** Short paragraphs, wrapped to at most five printed lines. */
  readonly instructions: readonly string[];
  readonly fields: Readonly<Record<MarkField, string>>;
  readonly footer: string;
}

/** Values already formatted for the checkout's locale (numbers, units, dates). */
export interface PrintLine {
  readonly name: string;
  /** Right-hand summary, e.g. "SKU F-01 · 10 boxes · min. 2". */
  readonly details: string;
}

export interface PrintableDocument {
  readonly checkout: DocumentCheckout;
  readonly labels: PrintLabels;
  readonly workspaceName: string;
  readonly baseRevisionText: string;
  readonly createdText: string;
  readonly lines: readonly PrintLine[];
}

export type PdfErrorCode = 'pdf.tooManyItems' | 'pdf.linesMismatch';

const MM = 72 / 25.4;
const BLACK = rgb(0, 0, 0);
const GRAY = rgb(0.35, 0.35, 0.35);
const RULE = rgb(0.75, 0.75, 0.75);

export async function renderDocumentPdf(input: PrintableDocument): Promise<{ ok: true; value: Uint8Array } | { ok: false; error: PdfErrorCode }> {
  const { checkout, labels } = input;
  if (checkout.lines.length > MAX_PRINTABLE_ITEMS) return { ok: false, error: 'pdf.tooManyItems' };
  if (input.lines.length !== checkout.lines.length || checkout.lines.length === 0) return { ok: false, error: 'pdf.linesMismatch' };

  const doc = await PDFDocument.create({ updateMetadata: false });
  const created = new Date(checkout.createdAt);
  doc.setTitle(`PaperLoop · ${labels.title} · ${checkout.documentId}`);
  doc.setCreator('PaperLoop');
  doc.setProducer('PaperLoop (pdf-lib)');
  doc.setLanguage(checkout.locale);
  doc.setCreationDate(created);
  doc.setModificationDate(created);

  const page = doc.addPage([PAGE.width * MM, PAGE.height * MM]);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const pen = new Pen(page, { regular, bold, mono });

  // Fiducials.
  for (const c of FIDUCIALS) pen.rect(c.x - FIDUCIAL_SIZE / 2, c.y - FIDUCIAL_SIZE / 2, FIDUCIAL_SIZE, FIDUCIAL_SIZE);

  // QR code (modules only; the quiet zone is the white page around it).
  const matrix = qrMatrix(encodeQrPayload(checkout, TEMPLATE_VERSION));
  const n = matrix.length;
  const module = QR_BOX.size / n;
  for (let row = 0; row < n; row++) {
    let start = -1;
    for (let col = 0; col <= n; col++) {
      const dark = col < n && matrix[row]![col]!;
      if (dark && start < 0) start = col;
      if (!dark && start >= 0) {
        pen.rect(QR_BOX.x + start * module, QR_BOX.y + row * module, (col - start) * module, module);
        start = -1;
      }
    }
  }

  // Header.
  pen.text('PaperLoop', 22, 26, 15, 'bold');
  pen.text(labels.title, 22, 33, 11, 'bold', 128);
  const meta: [string, string, 'regular' | 'mono'][] = [
    [labels.workspace, input.workspaceName, 'regular'],
    [labels.document, checkout.documentId, 'mono'],
    [labels.baseRevision, input.baseRevisionText, 'mono'],
    [labels.created, input.createdText, 'regular'],
  ];
  meta.forEach(([label, value, font], i) => {
    const y = 39.5 + 5 * i;
    pen.text(label, 22, y, 7.5, 'bold', 30, GRAY);
    pen.text(value, 53, y, font === 'mono' ? 7.5 : 8.5, font, 97);
  });

  // Instructions: wrapped, at most five lines between y 60 and 77.
  pen.line(22, 58.5, 188, 58.5, 0.3, RULE);
  pen
    .wrap(labels.instructions, 7, 'regular', 166)
    .slice(0, 5)
    .forEach((line, i) => pen.text(line, 22, 62.5 + 3.6 * i, 7, 'regular', 166));

  // Item blocks.
  checkout.lines.forEach((_, index) => {
    const y0 = blockTop(index);
    const view = input.lines[index]!;
    pen.line(22, y0 - 1.2, 188, y0 - 1.2, 0.3, RULE);
    const nameWidth = pen.text(`${index + 1}. ${view.name}`, 22, y0 + ROW_OFFSETS.title, 9.5, 'bold', 92);
    pen.textRight(view.details, 188, y0 + ROW_OFFSETS.title, 7.5, 'regular', 166 - nameWidth - 4, GRAY);
    for (const field of FIELDS) drawGrid(pen, index, field, labels.fields[field]);
  });

  pen.textCenter(`${labels.footer} · v${TEMPLATE_VERSION} · ${checkout.documentId}`, PAGE.width / 2, 284.5, 6.5, 'regular', 160, GRAY);

  return { ok: true, value: await doc.save() };
}

function drawGrid(pen: Pen, line: number, field: MarkField, label: string) {
  const y0 = blockTop(line);
  const x0 = GRID_X[field];
  const labelLeft = field === 'withdraw' ? 22 : 106;
  pen.text(label, labelLeft, y0 + ROW_OFFSETS.digitHeader, 7.5, 'bold', x0 - labelLeft - 9);
  for (let d = 0; d <= 9; d++) pen.textCenter(String(d), x0 + DIGIT_PITCH * d, y0 + ROW_OFFSETS.digitHeader, 6.5, 'regular', 4, GRAY);
  for (const place of PLACES) {
    const first = bubbleCenter(line, field, place, 0);
    pen.textRight(String(place), x0 - 3.4, first.y + 1, 6.5, 'regular', 8, GRAY);
    for (let d = 0; d <= 9; d++) {
      const c = bubbleCenter(line, field, place, d);
      pen.circle(c.x, c.y, BUBBLE_RADIUS, BUBBLE_STROKE);
    }
  }
}

type FontName = 'regular' | 'bold' | 'mono';

/** Draws in template millimeters with a top-left origin. */
class Pen {
  private readonly charsets = new Map<FontName, Set<number>>();
  private readonly page: PDFPage;
  private readonly fonts: Record<FontName, PDFFont>;
  constructor(page: PDFPage, fonts: Record<FontName, PDFFont>) {
    this.page = page;
    this.fonts = fonts;
  }

  private y(mm: number) {
    return (PAGE.height - mm) * MM;
  }

  rect(x: number, y: number, w: number, h: number) {
    this.page.drawRectangle({ x: x * MM, y: this.y(y + h), width: w * MM, height: h * MM, color: BLACK });
  }

  line(x1: number, y1: number, x2: number, y2: number, width: number, color = BLACK) {
    this.page.drawLine({ start: { x: x1 * MM, y: this.y(y1) }, end: { x: x2 * MM, y: this.y(y2) }, thickness: width * MM, color });
  }

  circle(x: number, y: number, r: number, stroke: number) {
    this.page.drawCircle({ x: x * MM, y: this.y(y), size: r * MM, borderColor: BLACK, borderWidth: stroke * MM });
  }

  /** Replaces characters the standard font cannot encode, then shortens to fit. */
  fit(text: string, size: number, font: FontName, maxMm: number): string {
    let set = this.charsets.get(font);
    if (!set) {
      set = new Set(this.fonts[font].getCharacterSet());
      this.charsets.set(font, set);
    }
    const supported = set;
    let clean = [...text.replace(/\s+/g, ' ')].map((ch) => (supported.has(ch.codePointAt(0)!) ? ch : '?')).join('');
    const width = (s: string) => this.fonts[font].widthOfTextAtSize(s, size) / MM;
    if (width(clean) <= maxMm) return clean;
    while (clean.length > 1 && width(`${clean}…`) > maxMm) clean = clean.slice(0, -1);
    return `${clean.trimEnd()}…`;
  }

  /** Breaks paragraphs into lines that fit `maxMm`, at spaces. */
  wrap(paragraphs: readonly string[], size: number, font: FontName, maxMm: number): string[] {
    const width = (s: string) => this.fonts[font].widthOfTextAtSize(this.fit(s, size, font, Infinity), size) / MM;
    const lines: string[] = [];
    for (const paragraph of paragraphs) {
      let line = '';
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (line && width(next) > maxMm) {
          lines.push(line);
          line = word;
        } else {
          line = next;
        }
      }
      if (line) lines.push(line);
    }
    return lines;
  }

  /** Returns the drawn width in millimeters. */
  text(text: string, x: number, baseline: number, size: number, font: FontName, maxMm = 180, color = BLACK): number {
    const s = this.fit(text, size, font, maxMm);
    this.page.drawText(s, { x: x * MM, y: this.y(baseline), size, font: this.fonts[font], color });
    return this.fonts[font].widthOfTextAtSize(s, size) / MM;
  }

  textRight(text: string, right: number, baseline: number, size: number, font: FontName, maxMm: number, color = BLACK) {
    if (maxMm < 4) return;
    const s = this.fit(text, size, font, maxMm);
    const w = this.fonts[font].widthOfTextAtSize(s, size) / MM;
    this.page.drawText(s, { x: (right - w) * MM, y: this.y(baseline), size, font: this.fonts[font], color });
  }

  textCenter(text: string, center: number, baseline: number, size: number, font: FontName, maxMm: number, color = BLACK) {
    const s = this.fit(text, size, font, maxMm);
    const w = this.fonts[font].widthOfTextAtSize(s, size) / MM;
    this.page.drawText(s, { x: (center - w / 2) * MM, y: this.y(baseline), size, font: this.fonts[font], color });
  }
}
