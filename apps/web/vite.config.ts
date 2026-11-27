import { paperloopBrandIcons } from '@paperloop/brand/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// PWA, IndexedDB, and i18n are added in Phases 03 and 06.
export default defineConfig({
  plugins: [react(), paperloopBrandIcons()],
});
