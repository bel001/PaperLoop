// @ts-check
import { paperloopBrandIcons } from '@paperloop/brand/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

/**
 * Dev-only route for reviewing brand work (logo family, tokens, type).
 * It is injected only by `astro dev`, so it never appears in production builds.
 * @type {import('astro').AstroIntegration}
 */
const brandPreview = {
  name: 'paperloop-brand-preview',
  hooks: {
    'astro:config:setup': ({ command, injectRoute }) => {
      if (command === 'dev') {
        injectRoute({ pattern: '/brand-preview', entrypoint: './src/dev/brand-preview.astro' });
      }
    },
  },
};

// Telemetry is disabled through ASTRO_TELEMETRY_DISABLED=1, set by scripts/pnpm.mjs.
// i18n routing (en at /, es at /es/) is added in Phase 02.
export default defineConfig({
  output: 'static',
  integrations: [brandPreview],
  vite: {
    plugins: [tailwindcss(), paperloopBrandIcons()],
  },
});
