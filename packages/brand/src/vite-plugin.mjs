// Serves (dev) and emits (build) the brand favicon and app icons at the site
// root, straight from packages/brand/icons. Apps never copy icon files, so
// packages/brand stays the single canonical source. Works in Vite and Astro.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ICONS = {
  'favicon.ico': 'image/x-icon',
  'favicon.svg': 'image/svg+xml',
  'favicon-16x16.png': 'image/png',
  'favicon-32x32.png': 'image/png',
  'apple-touch-icon.png': 'image/png',
  'icon-192.png': 'image/png',
  'icon-512.png': 'image/png',
  'maskable-icon-512.png': 'image/png',
};

const iconPath = (name) => fileURLToPath(new URL(`../icons/${name}`, import.meta.url));

/** @returns {import('vite').Plugin} */
export function paperloopBrandIcons() {
  return {
    name: 'paperloop-brand-icons',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = (req.url ?? '').split('?')[0]?.replace(/^\//, '') ?? '';
        const type = ICONS[name];
        if (!type) return next();
        res.setHeader('Content-Type', type);
        res.setHeader('Cache-Control', 'no-cache');
        res.end(readFileSync(iconPath(name)));
      });
    },
    generateBundle() {
      // Astro runs a client and a server build; emitting from both is harmless
      // because the server output is discarded for static sites.
      for (const name of Object.keys(ICONS)) {
        this.emitFile({ type: 'asset', fileName: name, source: readFileSync(iconPath(name)) });
      }
    },
  };
}

/** The <link> tags each app puts in <head>. No manifest yet (PWA is Phase 06). */
export const BRAND_ICON_LINKS = [
  { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
  { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
  { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
];
