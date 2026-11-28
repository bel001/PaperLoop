import { paperloopBrandIcons } from '@paperloop/brand/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { distributionLicenses } from '../../scripts/distribution-licenses.mjs';

// Identifies a build. Phase 07 CI sets it to the commit SHA. It is shown in
// Settings and changes the bundle, so two builds always have distinct service
// workers. Restricted to a short, safe alphabet: nothing private can end up here.
const BUILD_ID = (process.env['PAPERLOOP_BUILD_ID'] ?? 'dev').trim();
if (!/^[A-Za-z0-9._-]{1,40}$/.test(BUILD_ID)) {
  throw new Error('PAPERLOOP_BUILD_ID must be 1 to 40 characters from A-Z, a-z, 0-9, ".", "_", or "-".');
}

// Colors come from the Electric Ink tokens (packages/brand/src/tokens.css):
// Cloud White for the light theme and Deep Ink for the dark one.
const CLOUD_WHITE = '#f8faff';

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: [
    react(),
    paperloopBrandIcons(),
    distributionLicenses(),
    VitePWA({
      // Our own small worker (src/sw.ts) on top of Workbox's precache: it must
      // answer "is everything stored?", which a generated worker cannot do.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      // The user decides when an update is applied. Nothing reloads by itself.
      registerType: 'prompt',
      // src/offline registers the worker itself, so the app owns its state.
      injectRegister: false,
      // The service worker exists in production builds only.
      devOptions: { enabled: false },
      manifest: {
        id: '/',
        name: 'PaperLoop',
        short_name: 'PaperLoop',
        // No description: a manifest cannot be localized per user, and the
        // plugin would otherwise copy the English one from package.json.
        description: '',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        theme_color: CLOUD_WHITE,
        background_color: CLOUD_WHITE,
        categories: ['productivity', 'business'],
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/maskable-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        buildPlugins: { vite: [distributionLicenses({ worker: true })] },
        // Everything the build emits is precached, including the lazy chunks
        // (PDF, scanner, image processing), fonts, icons, and the manifest.
        globPatterns: ['**/*.{html,js,css,woff2,svg,png,ico,webmanifest,txt}'],
        // Workbox skips larger files with only a warning, which would leave a
        // silent offline hole. The limit is explicit, and scripts/check-precache.mjs
        // fails the build if any file is missing from the precache.
        maximumFileSizeToCacheInBytes: 1024 * 1024,
        // A classic script: works in every browser that has service workers.
        rollupFormat: 'iife',
      },
    }),
  ],
});
