// Generates every production brand asset from the editable sources in
// logo/source/. Run with: corepack pnpm --filter @paperloop/brand build:assets
//
// Authoring-time tool only. Its devDependencies (sharp, opentype.js, and the
// static @fontsource fonts used to outline text) are never shipped to users.
// Outputs are committed so the apps need no build step for brand assets.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';
import sharp from 'sharp';
import { PRODUCT_NAME, TAGLINES } from '../src/identity.ts';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const repo = join(root, '..', '..');
const require = createRequire(import.meta.url);
const out = {
  logo: join(root, 'logo'),
  icons: join(root, 'icons'),
  social: join(root, 'social'),
  marketing: join(repo, 'marketing', 'brandbook', 'assets'),
};
for (const dir of Object.values(out)) mkdirSync(dir, { recursive: true });

// ---------------------------------------------------------------- palette
const C = {
  blue: '#254CFF',
  tangerine: '#FF6B35',
  yellow: '#FFD84D',
  ink: '#101828',
  cloud: '#F8FAFF',
  muted: '#A9B4C8',
  mutedLight: '#475467',
  black: '#000000',
};

// ---------------------------------------------------------------- fonts
const loadFont = (pkg, file) => {
  const buf = readFileSync(require.resolve(`${pkg}/files/${file}`));
  return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
};
const F = {
  display: loadFont('@fontsource/space-grotesk', 'space-grotesk-latin-700-normal.woff'),
  body: loadFont('@fontsource/inter', 'inter-latin-400-normal.woff'),
  bodySemi: loadFont('@fontsource/inter', 'inter-latin-600-normal.woff'),
  mono: loadFont('@fontsource/jetbrains-mono', 'jetbrains-mono-latin-500-normal.woff'),
};

// opentype.js 2.0 toPathData() can emit NaN for some coordinates, so serialize locally.
const num = (v) => {
  if (!Number.isFinite(v)) throw new Error(`Non-finite coordinate: ${v}`);
  return String(Math.round(v * 100) / 100);
};
const pathData = (path) =>
  path.commands
    .map((c) => {
      if (c.type === 'M' || c.type === 'L') return `${c.type}${num(c.x)} ${num(c.y)}`;
      if (c.type === 'Q') return `Q${num(c.x1)} ${num(c.y1)} ${num(c.x)} ${num(c.y)}`;
      if (c.type === 'C') return `C${num(c.x1)} ${num(c.y1)} ${num(c.x2)} ${num(c.y2)} ${num(c.x)} ${num(c.y)}`;
      return 'Z';
    })
    .join('');

/**
 * Converts text to outline path data. Uses cmap + kerning directly instead of
 * opentype.js shaping (its GSUB support throws on these fonts).
 */
function textPath(font, text, x, y, size, tracking = 0) {
  const scale = size / font.unitsPerEm;
  const map = font.tables.cmap.glyphIndexMap;
  let cursor = x;
  let previous;
  const parts = [];
  for (const char of text) {
    const index = map[char.codePointAt(0)];
    if (index === undefined) throw new Error(`Glyph missing for "${char}" in ${font.names.fullName?.en}`);
    const glyph = font.glyphs.get(index);
    if (previous) {
      let kern = 0;
      try {
        kern = Number(font.getKerningValue(previous, glyph));
      } catch {
        kern = 0;
      }
      if (Number.isFinite(kern)) cursor += kern * scale;
    }
    const d = pathData(glyph.getPath(cursor, y, size));
    if (/NaN|Infinity/.test(d)) throw new Error(`Invalid outline for "${char}" in "${text}" cursor=${cursor} y=${y} size=${size} adv=${glyph.advanceWidth}`);
    if (d) parts.push(d);
    cursor += glyph.advanceWidth * scale + tracking * size;
    previous = glyph;
  }
  return { d: parts.join(''), width: cursor - x - tracking * size };
}
const measure = (font, text, size, tracking = 0) => textPath(font, text, 0, 0, size, tracking).width;
const capHeight = (font, size) => (font.tables.os2.sCapHeight / font.unitsPerEm) * size;

function wrap(font, text, size, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(font, next, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// ---------------------------------------------------------------- symbol
const SHEET = { x: 10, y: 6, w: 42, h: 52 }; // artwork bounds inside the 64 grid

const sources = {
  primary: readFileSync(join(out.logo, 'source', 'paperloop-symbol.svg'), 'utf8'),
  small: readFileSync(join(out.logo, 'source', 'paperloop-symbol-small.svg'), 'utf8'),
};

/** Extracts the drawable elements and the class → declarations map of a source. */
function parseSource(svg) {
  const styles = {};
  const styleBlock = /<style>([\s\S]*?)<\/style>/.exec(svg)?.[1] ?? '';
  for (const [, name, body] of styleBlock.matchAll(/\.([a-z-]+)\s*\{([^}]*)\}/g)) {
    styles[name] = Object.fromEntries(
      body
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => s.split(':').map((p) => p.trim())),
    );
  }
  const elements = [...svg.matchAll(/<(path|circle)\s+class="([a-z-]+)"([^>]*)\/>/g)].map(([, tag, cls, rest]) => ({
    tag,
    cls,
    attrs: rest.trim(),
  }));
  return { styles, elements };
}

const resolveRole = (value, roles) =>
  value.replace(/var\(--pl-logo-([a-z]+),\s*(#[0-9A-Fa-f]{6})\)/g, (_, role, fallback) => roles[role] ?? fallback);

/** Full-color symbol body with explicit attributes (no CSS classes, safe to inline many times). */
function symbolBody(source, roles = {}) {
  const { styles, elements } = parseSource(source);
  return elements
    .map(({ tag, cls, attrs }) => {
      const decl = Object.entries(styles[cls] ?? {})
        .map(([k, v]) => `${k}="${resolveRole(v, roles)}"`)
        .join(' ');
      return `<${tag} ${attrs} ${decl}/>`;
    })
    .join('');
}

/**
 * Single-color symbol: the sheet in `color`, with the graph and the fold edge
 * knocked out (transparent), so it prints with one ink on any background.
 */
function monoSymbolBody(source, color, id) {
  const { styles, elements } = parseSource(source);
  const maskShapes = elements
    .map(({ tag, cls, attrs }) => {
      const s = styles[cls] ?? {};
      if (cls === 'sheet') return `<${tag} ${attrs} fill="#fff"/>`;
      if (cls === 'fold') return `<${tag} ${attrs.replace(/Z"/, '"')} fill="none" stroke="#000" stroke-width="3" stroke-linejoin="round"/>`;
      if (cls === 'edge') return `<${tag} ${attrs} fill="none" stroke="#000" stroke-width="${s['stroke-width']}" stroke-linecap="round"/>`;
      if (cls === 'commit') return `<${tag} ${attrs} fill="#000"/>`;
      if (cls === 'change') return `<${tag} ${attrs} fill="#fff" stroke="#000" stroke-width="${s['stroke-width']}"/>`;
      return '';
    })
    .join('');
  return `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">${maskShapes}</mask><rect x="0" y="0" width="64" height="64" fill="${color}" mask="url(#${id})"/>`;
}

const svgDoc = (viewBox, body, title, extra = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"${extra} role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`;

/** Symbol placed so its sheet bounds map to (x, y, height). */
const placeSymbol = (body, x, y, height) => {
  const s = height / SHEET.h;
  return `<g transform="translate(${(x - SHEET.x * s).toFixed(3)} ${(y - SHEET.y * s).toFixed(3)}) scale(${s.toFixed(5)})">${body}</g>`;
};

const symbolVariants = {
  color: (src, id) => symbolBody(src),
  black: (src, id) => monoSymbolBody(src, C.ink, id),
  white: (src, id) => monoSymbolBody(src, C.cloud, id),
  print: (src, id) => monoSymbolBody(src, C.black, id),
};

// ---------------------------------------------------------------- wordmark
// Horizontal lockup units: sheet height 52. Wordmark cap height = 55% of it,
// caps centered on the sheet; gap = 12 units (about a quarter of the sheet height).
const WM = { size: 0, tracking: -0.02 };
WM.size = (SHEET.h * 0.55) / (F.display.tables.os2.sCapHeight / F.display.unitsPerEm);
const wordmark = (x, baseline, size = WM.size) => textPath(F.display, PRODUCT_NAME, x, baseline, size, WM.tracking);
const wmBox = (() => {
  const p = F.display.getPath(PRODUCT_NAME, 0, 0, 1000);
  const b = p.getBoundingBox();
  return { left: b.x1 / 1000, right: b.x2 / 1000, top: b.y1 / 1000, bottom: b.y2 / 1000 };
})();

function horizontalLockup(variant, id) {
  const symbol = placeSymbol(symbolVariants[variant](sources.primary, id), 0, 0, SHEET.h);
  const capH = capHeight(F.display, WM.size);
  const baseline = SHEET.h / 2 + capH / 2;
  const x = SHEET.w + 12 - wmBox.left * WM.size;
  const text = wordmark(x, baseline);
  const color = { color: C.ink, dark: C.cloud, black: C.ink, white: C.cloud, print: C.black }[variant];
  const width = Math.ceil(x + text.width);
  return { body: `${symbol}<path d="${text.d}" fill="${color}"/>`, width, height: SHEET.h };
}

function verticalLockup(variant, id) {
  const size = WM.size * 0.82;
  const textWidth = measure(F.display, PRODUCT_NAME, size, WM.tracking);
  const width = Math.ceil(Math.max(textWidth, SHEET.w));
  const symbolHeight = SHEET.h * 1.25;
  const symbolWidth = (SHEET.w / SHEET.h) * symbolHeight;
  const symbol = placeSymbol(symbolVariants[variant](sources.primary, id), (width - symbolWidth) / 2, 0, symbolHeight);
  const baseline = symbolHeight + 12 + capHeight(F.display, size);
  const text = textPath(F.display, PRODUCT_NAME, (width - textWidth) / 2, baseline, size, WM.tracking);
  const color = { color: C.ink, dark: C.cloud, black: C.ink, white: C.cloud }[variant];
  const height = Math.ceil(baseline + -wmBox.bottom * 0 + size * 0.22);
  return { body: `${symbol}<path d="${text.d}" fill="${color}"/>`, width, height };
}

// ---------------------------------------------------------------- write SVG logo family
const written = [];
const write = (file, data) => {
  writeFileSync(file, data);
  written.push(file.replace(repo + '\\', '').replace(repo + '/', '').replaceAll('\\', '/'));
};
const symbolDoc = (body, title) =>
  svgDoc(`${SHEET.x} ${SHEET.y} ${SHEET.w} ${SHEET.h}`, body, title);

write(join(out.logo, 'paperloop-symbol.svg'), symbolDoc(symbolVariants.color(sources.primary, 'pl-s'), PRODUCT_NAME));
write(join(out.logo, 'paperloop-symbol-black.svg'), symbolDoc(symbolVariants.black(sources.primary, 'pl-sb'), PRODUCT_NAME));
write(join(out.logo, 'paperloop-symbol-white.svg'), symbolDoc(symbolVariants.white(sources.primary, 'pl-sw'), PRODUCT_NAME));
write(join(out.logo, 'paperloop-symbol-small.svg'), symbolDoc(symbolVariants.color(sources.small, 'pl-ss'), PRODUCT_NAME));
write(join(out.logo, 'paperloop-symbol-small-black.svg'), symbolDoc(symbolVariants.black(sources.small, 'pl-ssb'), PRODUCT_NAME));
write(join(out.logo, 'paperloop-symbol-small-white.svg'), symbolDoc(symbolVariants.white(sources.small, 'pl-ssw'), PRODUCT_NAME));

// "dark" lockups use the full-color symbol; only the wordmark color changes.
symbolVariants.dark = symbolVariants.color;
const lockupFiles = [
  ['paperloop-logo.svg', horizontalLockup('color', 'pl-h')],
  ['paperloop-horizontal-dark.svg', horizontalLockup('dark', 'pl-hd')],
  ['paperloop-horizontal-black.svg', horizontalLockup('black', 'pl-hb')],
  ['paperloop-horizontal-white.svg', horizontalLockup('white', 'pl-hw')],
  ['paperloop-print.svg', horizontalLockup('print', 'pl-hp')],
  ['paperloop-vertical-light.svg', verticalLockup('color', 'pl-v')],
  ['paperloop-vertical-dark.svg', verticalLockup('dark', 'pl-vd')],
  ['paperloop-vertical-black.svg', verticalLockup('black', 'pl-vb')],
  ['paperloop-vertical-white.svg', verticalLockup('white', 'pl-vw')],
];
for (const [file, build] of lockupFiles) {
  write(join(out.logo, file), svgDoc(`0 0 ${build.width} ${build.height}`, build.body, PRODUCT_NAME));
}

for (const [file, color] of [
  ['paperloop-wordmark.svg', C.ink],
  ['paperloop-wordmark-white.svg', C.cloud],
]) {
  const size = WM.size;
  const capH = capHeight(F.display, size);
  const x = -wmBox.left * size;
  const t = textPath(F.display, PRODUCT_NAME, x, capH, size, WM.tracking);
  const height = Math.ceil(capH + -wmBox.bottom * 0 + size * 0.22);
  write(join(out.logo, file), svgDoc(`0 0 ${Math.ceil(t.width + x)} ${height}`, `<path d="${t.d}" fill="${color}"/>`, PRODUCT_NAME));
}

// ---------------------------------------------------------------- raster helpers
const png = (svg, width, height = width) =>
  sharp(Buffer.from(svg), { density: 300 })
    .resize(width, height, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9, adaptiveFiltering: true, palette: true, quality: 100 })
    .toBuffer();

/** Square icon SVG: symbol centered on an optional background, sheet height = `fill` of the canvas. */
function iconSvg(source, sizePx, fill, background) {
  const h = sizePx * fill;
  const w = (SHEET.w / SHEET.h) * h;
  const bg = background ? `<rect width="${sizePx}" height="${sizePx}" fill="${background}"/>` : '';
  return svgDoc(`0 0 ${sizePx} ${sizePx}`, bg + placeSymbol(symbolBody(source), (sizePx - w) / 2, (sizePx - h) / 2, h), PRODUCT_NAME, ` width="${sizePx}" height="${sizePx}"`);
}

/** Minimal ICO writer with PNG-compressed entries (supported since Windows Vista). */
function ico(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  const dir = Buffer.alloc(16 * entries.length);
  let offset = 6 + dir.length;
  entries.forEach(({ size, data }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt8(0, o + 2);
    dir.writeUInt8(0, o + 3);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(data.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += data.length;
  });
  return Buffer.concat([header, dir, ...entries.map((e) => e.data)]);
}

// ---------------------------------------------------------------- icons
// Favicons use the small-size symbol; app icons use the primary symbol.
write(join(out.icons, 'favicon.svg'), iconSvg(sources.small, 64, 52 / 64).replace(/ width="64" height="64"/, ''));
const fav = {};
for (const size of [16, 32, 48]) {
  fav[size] = await png(iconSvg(size <= 32 ? sources.small : sources.primary, size, 0.94), size);
}
write(join(out.icons, 'favicon-16x16.png'), fav[16]);
write(join(out.icons, 'favicon-32x32.png'), fav[32]);
write(join(out.icons, 'favicon.ico'), ico([16, 32, 48].map((size) => ({ size, data: fav[size] }))));
write(join(out.icons, 'apple-touch-icon.png'), await png(iconSvg(sources.primary, 180, 0.66, C.cloud), 180));
write(join(out.icons, 'icon-192.png'), await png(iconSvg(sources.primary, 192, 0.86), 192));
write(join(out.icons, 'icon-512.png'), await png(iconSvg(sources.primary, 512, 0.86), 512));

// Maskable: every sheet corner must lie inside the circle of diameter 80%
// (radius 204.8 px at 512). Half-diagonal of the sheet = sqrt(21² + 26²) units.
const halfDiagonalUnits = Math.hypot(SHEET.w / 2, SHEET.h / 2);
const maskableScale = (0.4 * 512 * 0.95) / halfDiagonalUnits;
const maskableFill = (SHEET.h * maskableScale) / 512;
write(join(out.icons, 'maskable-icon-512.png'), await png(iconSvg(sources.primary, 512, maskableFill, C.cloud), 512));

// ---------------------------------------------------------------- illustration
/** Original paper-and-branch illustration used in social and presentation images. */
function paperIllustration(x, y, h) {
  const s = h / 100;
  const g = (inner) => `<g transform="translate(${x} ${y}) scale(${s})">${inner}</g>`;
  return g(`
    <g transform="rotate(9 50 50)"><rect x="18" y="4" width="64" height="86" rx="4" fill="${C.tangerine}"/></g>
    <g transform="rotate(-5 50 50)">
      <path d="M20 6H66L84 24V90A4 4 0 0 1 80 94H20A4 4 0 0 1 16 90V10A4 4 0 0 1 20 6Z" fill="${C.cloud}"/>
      <path d="M66 6V20A4 4 0 0 0 70 24H84Z" fill="${C.yellow}"/>
      <path d="M36 16V86" stroke="${C.ink}" stroke-width="3.2" stroke-linecap="round" fill="none"/>
      <path d="M36 28C36 36 60 32 60 42V58C60 68 36 64 36 72" stroke="${C.blue}" stroke-width="3.2" stroke-linecap="round" fill="none"/>
      <circle cx="36" cy="28" r="4" fill="${C.ink}"/><circle cx="36" cy="50" r="3.2" fill="${C.ink}"/><circle cx="36" cy="72" r="4" fill="${C.ink}"/>
      <circle cx="60" cy="50" r="5.5" fill="${C.tangerine}" stroke="${C.ink}" stroke-width="2"/>
      <rect x="44" y="80" width="30" height="3" rx="1.5" fill="${C.muted}"/>
    </g>`);
}

function lockupAt(variant, x, y, height, id) {
  const l = horizontalLockup(variant, id);
  const s = height / l.height;
  return { svg: `<g transform="translate(${x} ${y}) scale(${s})">${l.body}</g>`, width: l.width * s };
}

const textBlock = (font, lines, x, y, size, lineHeight, color, tracking = 0) =>
  lines.map((line, i) => `<path d="${textPath(font, line, x, y + i * size * lineHeight, size, tracking).d}" fill="${color}"/>`).join('');

/** Landscape social card. */
function socialCard(width, height, locale, footer) {
  const t = TAGLINES[locale];
  const unit = height / 630;
  const pad = 72 * unit;
  const panelX = width * 0.64;
  const lockup = lockupAt('dark', pad, pad, 44 * unit, `pl-sc-${locale}-${width}`);
  const headSize = 76 * unit;
  const headLines = wrap(F.display, t.brand, headSize, panelX - pad * 1.6);
  const headTop = 230 * unit;
  const head = headLines
    .map((line, i) =>
      `<path d="${textPath(F.display, line, pad, headTop + i * headSize * 1.04, headSize, -0.02).d}" fill="${i === headLines.length - 1 ? C.yellow : C.cloud}"/>`,
    )
    .join('');
  const subSize = 28 * unit;
  const subTop = headTop + (headLines.length - 1) * headSize * 1.04 + 64 * unit;
  const sub = textBlock(F.body, wrap(F.body, t.marketing, subSize, panelX - pad * 1.8), pad, subTop, subSize, 1.35, C.cloud);
  const foot = `<path d="${textPath(F.mono, footer, pad, height - pad + 6 * unit, 18 * unit).d}" fill="${C.muted}"/>`;
  const panel = `<rect x="${panelX}" y="0" width="${width - panelX}" height="${height}" fill="${C.blue}"/>`;
  const art = paperIllustration(panelX + (width - panelX) / 2 - height * 0.33, height * 0.17, height * 0.66);
  return svgDoc(`0 0 ${width} ${height}`, `<rect width="${width}" height="${height}" fill="${C.ink}"/>${panel}${art}${lockup.svg}${head}${sub}${foot}`, `${PRODUCT_NAME}: ${t.brand}`, ` width="${width}" height="${height}"`);
}

const footers = {
  en: 'Open source · MIT · Built for Kiroween 2026',
  es: 'Código abierto · MIT · Creado para Kiroween 2026',
};
const social = [
  ['og-en-1200x630.png', socialCard(1200, 630, 'en', footers.en), 1200, 630],
  ['og-es-1200x630.png', socialCard(1200, 630, 'es', footers.es), 1200, 630],
  ['github-social-preview-1280x640.png', socialCard(1280, 640, 'en', 'github.com/bel001/PaperLoop · Open source · MIT'), 1280, 640],
];
for (const [file, svg, w, h] of social) write(join(out.social, file), await png(svg, w, h));

// ---------------------------------------------------------------- presentations (marketing)
function bilingualSlide(width, height) {
  const unit = height / 1080;
  const pad = 120 * unit;
  const square = width === height;
  const lockup = lockupAt('dark', pad, pad, 60 * unit, `pl-bs-${width}`);
  const headSize = (square ? 96 : 110) * unit;
  const maxW = square ? width - pad * 2 : width * 0.56;
  const enLines = wrap(F.display, TAGLINES.en.brand, headSize, maxW);
  const top = (square ? 330 : 380) * unit;
  const en = enLines.map((l, i) => `<path d="${textPath(F.display, l, pad, top + i * headSize * 1.04, headSize, -0.02).d}" fill="${C.cloud}"/>`).join('');
  const esTop = top + (enLines.length - 1) * headSize * 1.04 + 90 * unit;
  const esSize = 52 * unit;
  const esLines = wrap(F.display, TAGLINES.es.brand, esSize, maxW);
  const es = esLines.map((l, i) => `<path d="${textPath(F.display, l, pad, esTop + i * esSize * 1.1, esSize, -0.02).d}" fill="${C.yellow}"/>`).join('');
  const subTop = esTop + (esLines.length - 1) * esSize * 1.1 + 76 * unit;
  const subSize = 32 * unit;
  const sub =
    textBlock(F.body, wrap(F.body, TAGLINES.en.marketing, subSize, maxW), pad, subTop, subSize, 1.4, C.cloud) +
    textBlock(F.body, wrap(F.body, TAGLINES.es.marketing, subSize, maxW), pad, subTop + subSize * 1.6, subSize, 1.4, C.muted);
  const art = square
    ? paperIllustration(width - pad - 300 * unit, height - pad - 330 * unit, 300 * unit)
    : `<rect x="${width * 0.66}" y="0" width="${width * 0.34}" height="${height}" fill="${C.blue}"/>` +
      paperIllustration(width * 0.83 - 260 * unit, height * 0.5 - 260 * unit, 520 * unit);
  const foot = `<path d="${textPath(F.mono, footers.en, pad, height - pad * 0.7, 22 * unit).d}" fill="${C.muted}"/>`;
  return svgDoc(`0 0 ${width} ${height}`, `<rect width="${width}" height="${height}" fill="${C.ink}"/>${art}${lockup.svg}${en}${es}${sub}${foot}`, PRODUCT_NAME, ` width="${width}" height="${height}"`);
}

write(join(out.marketing, 'brand-square-1080.png'), await png(bilingualSlide(1080, 1080), 1080, 1080));
write(join(out.marketing, 'brand-presentation-1920x1080.png'), await png(bilingualSlide(1920, 1080), 1920, 1080));

function overviewBoard() {
  const W = 1920;
  const H = 1080;
  const pad = 96;
  const label = (text, x, y, color = C.mutedLight) => `<path d="${textPath(F.mono, text, x, y, 16).d}" fill="${color}"/>`;
  const title = `<path d="${textPath(F.display, `${PRODUCT_NAME} brand overview`, pad, pad + 40, 48, -0.02).d}" fill="${C.ink}"/>`;
  const subtitle = `<path d="${textPath(F.body, `${TAGLINES.en.brand}  /  ${TAGLINES.es.brand}`, pad, pad + 84, 22).d}" fill="${C.mutedLight}"/>`;
  // Logo tiles
  const tileY = 240;
  const tileH = 260;
  const tile = (x, w, bg, inner, caption) =>
    `<rect x="${x}" y="${tileY}" width="${w}" height="${tileH}" rx="14" fill="${bg}" stroke="${bg === C.cloud || bg === '#FFFFFF' ? '#D0D5DD' : bg}"/>${inner}${label(caption, x + 24, tileY + tileH - 24, bg === C.ink ? C.muted : C.mutedLight)}`;
  const h1 = lockupAt('color', pad + 48, tileY + 90, 64, 'pl-ob1');
  const h2 = lockupAt('dark', pad + 640 + 48, tileY + 90, 64, 'pl-ob2');
  const tiles =
    tile(pad, 600, '#FFFFFF', h1.svg, 'Primary · light background') +
    tile(pad + 640, 600, C.ink, h2.svg, 'Dark background');
  const monoX = pad + 1252;
  const mono =
    `<rect x="${monoX}" y="${tileY}" width="264" height="${tileH}" rx="14" fill="#FFFFFF" stroke="#D0D5DD"/>` +
    placeSymbol(monoSymbolBody(sources.primary, C.ink, 'pl-obm1'), monoX + 88, tileY + 50, 110) +
    label('Monochrome black', monoX + 24, tileY + tileH - 24) +
    `<rect x="${monoX + 284}" y="${tileY}" width="264" height="${tileH}" rx="14" fill="${C.ink}"/>` +
    placeSymbol(monoSymbolBody(sources.primary, C.cloud, 'pl-obm2'), monoX + 284 + 88, tileY + 50, 110) +
    label('Monochrome white', monoX + 308, tileY + tileH - 24, C.muted);
  // Small sizes row
  const rowY = 580;
  let sx = pad;
  let sizes = '';
  for (const size of [16, 24, 32, 48, 64]) {
    const src = size <= 24 ? sources.small : sources.primary;
    sizes += placeSymbol(symbolBody(src), sx, rowY + 64 - size, size);
    sizes += label(`${size}`, sx, rowY + 96);
    sx += size + 40;
  }
  sizes += label('16–24 px: small variant · 32 px and up: primary', pad, rowY + 130);
  // Palette
  const swY = 780;
  const swatches = [
    ['Electric Blue', C.blue, C.cloud],
    ['Tangerine', C.tangerine, C.ink],
    ['Sun Yellow', C.yellow, C.ink],
    ['Deep Ink', C.ink, C.cloud],
    ['Cloud White', C.cloud, C.ink],
  ]
    .map(([name, hex, fg], i) => {
      const x = pad + i * 200;
      return `<rect x="${x}" y="${swY}" width="180" height="180" rx="14" fill="${hex}" stroke="#D0D5DD"/>` +
        `<path d="${textPath(F.bodySemi, name, x + 18, swY + 132, 20).d}" fill="${fg}"/>` +
        `<path d="${textPath(F.mono, hex, x + 18, swY + 160, 16).d}" fill="${fg}"/>`;
    })
    .join('');
  // Type
  const typeX = 1180;
  const type =
    `<path d="${textPath(F.display, 'Space Grotesk', typeX, 640, 56, -0.02).d}" fill="${C.ink}"/>` +
    `<path d="${textPath(F.body, 'Inter: Historial de auditoría, conciliación, año.', typeX, 700, 26).d}" fill="${C.ink}"/>` +
    `<path d="${textPath(F.mono, 'JetBrains Mono · REV 0042 · DOC 7F3A', typeX, 748, 22).d}" fill="${C.ink}"/>`;
  // App icons
  const iconY = 820;
  const appIcon =
    `<rect x="${typeX}" y="${iconY}" width="140" height="140" rx="32" fill="${C.cloud}" stroke="#D0D5DD"/>` +
    placeSymbol(symbolBody(sources.primary), typeX + 70 - (92 * SHEET.w) / SHEET.h / 2, iconY + 24, 92) +
    `<circle cx="${typeX + 260}" cy="${iconY + 70}" r="70" fill="${C.cloud}" stroke="#D0D5DD"/>` +
    `<circle cx="${typeX + 260}" cy="${iconY + 70}" r="56" fill="none" stroke="${C.mutedLight}" stroke-dasharray="4 4"/>` +
    placeSymbol(symbolBody(sources.primary), typeX + 260 - (maskableFill * 140 * SHEET.w) / SHEET.h / 2, iconY + 70 - (maskableFill * 140) / 2, maskableFill * 140) +
    label('App icon · maskable (80% safe zone)', typeX, iconY + 172);
  return svgDoc(`0 0 ${W} ${H}`, `<rect width="${W}" height="${H}" fill="${C.cloud}"/>${title}${subtitle}${tiles}${mono}${sizes}${swatches}${type}${appIcon}`, `${PRODUCT_NAME} brand overview`, ` width="${W}" height="${H}"`);
}
write(join(out.marketing, 'brand-overview-board.png'), await png(overviewBoard(), 1920, 1080));

console.log(`Generated ${written.length} files:`);
for (const f of written) console.log(`  ${f}`);
console.log(`Maskable: sheet height ${(maskableFill * 512).toFixed(1)} px, corner radius ratio ${(halfDiagonalUnits * maskableScale / 256).toFixed(3)} (limit 0.800)`);
