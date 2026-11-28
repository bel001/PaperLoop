import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: '.', testMatch: 'production.spec.mjs', workers: 1, retries: 0,
  timeout: 30 * 60 * 1000,
  outputDir: '../../../.tmp/phase07/playwright-results',
  reporter: [['list'], ['json', { outputFile: '.tmp/phase07/playwright-report.json' }], ['html', { outputFolder: '.tmp/phase07/playwright-report', open: 'never' }]],
});
