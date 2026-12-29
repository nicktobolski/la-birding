import { defineConfig, devices } from '@playwright/test';

const sizes = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 900 } };
const browsers = { chromium: 'Desktop Chrome', firefox: 'Desktop Firefox', webkit: 'Desktop Safari' };

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 6,
  reporter: process.env.CI ? 'github' : 'line',
  use: { baseURL: 'http://localhost:4173', timezoneId: 'America/Los_Angeles' },
  webServer: { command: 'node scripts/serve.mjs', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI },
  projects: Object.entries(browsers).flatMap(([name, device]) =>
    Object.entries(sizes).map(([size, viewport]) => ({ name: `${name}-${size}`, use: { ...devices[device], viewport } }))),
});
