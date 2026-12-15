import { defineConfig, devices } from '@playwright/test';

// UI tests run against the production build (`vite preview`), the same bundle that ships. Service worker is blocked so tests are deterministic.
export default defineConfig({
  testDir: 'tests',
  webServer: { command: 'npm run build && npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 120_000 },
  use: { baseURL: 'http://localhost:4173', serviceWorkers: 'block' },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
  ],
});
