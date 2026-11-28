// @ts-check
import { paperloopBrandIcons } from '@paperloop/brand/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { distributionLicenses } from '../../scripts/distribution-licenses.mjs';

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

// Production origin, e.g. https://paperloop.example (no trailing slash).
// Unset by default: canonical, hreflang, and Open Graph URLs fall back to
// root-relative paths. See apps/landing/.env.example and docs/deployment.md.
const site = process.env.PUBLIC_SITE_URL || undefined;

// Telemetry is disabled through ASTRO_TELEMETRY_DISABLED=1, set by scripts/pnpm.mjs.
export default defineConfig({
  ...(site ? { site } : {}),
  output: 'static',
  trailingSlash: 'ignore',
  i18n: {
    locales: ['en', 'es'],
    defaultLocale: 'en',
    routing: { prefixDefaultLocale: false },
  },
  integrations: [brandPreview],
  vite: {
    plugins: [tailwindcss(), paperloopBrandIcons(), distributionLicenses()],
  },
});
