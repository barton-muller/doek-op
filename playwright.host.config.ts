import { defineConfig, devices } from '@playwright/test';

// Connect-flow test against the local Gitea (env/: `gitea-up`). A separate build with VITE_ALLOW_LOCAL_HOST=1 allows the
// http://localhost:3000 host; the normal build and its CSP never do.
export default defineConfig({
  testDir: 'tests-host',
  webServer: {
    command: 'VITE_ALLOW_LOCAL_HOST=1 npx vite build --outDir dist-local && npx vite preview --outDir dist-local --port 4174 --strictPort',
    url: 'http://localhost:4174', reuseExistingServer: false, timeout: 120_000,
  },
  use: { baseURL: 'http://localhost:4174', serviceWorkers: 'block', ...devices['Pixel 7'] },
});
