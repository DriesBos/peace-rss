import { defineConfig, devices } from '@playwright/test';

/**
 * Visual regression checks for the Sass -> Tailwind migration.
 *
 *   pnpm visual:record   capture API responses and baseline screenshots
 *   pnpm visual          compare the current UI against the baselines
 *
 * Needs `pnpm dev` running on http://localhost:3000. Signs in as the local
 * account with the most feeds (or E2E_USER_ID). Everything generated lives in
 * e2e/.local/, which is gitignored because it holds feed content.
 */
export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/.local/results',
  snapshotPathTemplate: '{testDir}/.local/baselines/{projectName}/{arg}{ext}',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: true,
  workers: 4,
  reporter: [['list'], ['html', { outputFolder: 'e2e/.local/report', open: 'never' }]],
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: 'disabled', caret: 'hide' },
  },
  use: {
    baseURL: process.env.VISUAL_BASE_URL ?? 'http://localhost:3000',
    storageState: './e2e/.local/auth.json',
    reducedMotion: 'reduce',
    trace: 'off',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
  ],
});
