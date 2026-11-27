// @ts-check
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

// Telemetry is disabled through ASTRO_TELEMETRY_DISABLED=1, set by scripts/pnpm.mjs.
// i18n routing (en at /, es at /es/) is added in Phase 02.
export default defineConfig({
  output: 'static',
  vite: {
    plugins: [tailwindcss()],
  },
});
