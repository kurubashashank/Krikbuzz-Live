import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45000,
  fullyParallel: false,
  workers: 2,
  retries: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'Desktop Chrome (Windows/macOS)',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'Desktop Firefox',
      use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'Desktop Safari (WebKit)',
      use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'iPhone 13 (iOS WebKit)',
      use: { ...devices['iPhone 13'] },
    },
    {
      name: 'Pixel 5 (Android Chrome)',
      use: { ...devices['Pixel 5'] },
    },
    {
      name: 'iPad (Tablet WebKit)',
      use: { ...devices['iPad (gen 7)'] },
    },
  ],
});
