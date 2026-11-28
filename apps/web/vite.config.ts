import { paperloopBrandIcons } from '@paperloop/brand/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The service worker and web app manifest are added in Phase 06.
export default defineConfig({
  plugins: [react(), paperloopBrandIcons()],
});
