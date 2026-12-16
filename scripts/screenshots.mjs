// Regenerates the README screenshots in docs/img from the production build: npm run build && npm run screenshots
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';

const PORT = 4188;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const base = `http://localhost:${PORT}/`;
for (let i = 0; i < 50; i++) { try { await fetch(base); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }

const browser = await chromium.launch();
async function shot(name, hash, { width = 412, height = 860, scheme = 'light', theme = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: scheme, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.goto(base + hash);
  await page.waitForTimeout(700);
  const nameField = page.getByRole('textbox', { name: 'Jouw naam' });
  if (hash === '#/today' && await nameField.count()) { await nameField.first().fill('Sam'); await page.getByRole('button', { name: 'Verder' }).click(); await page.waitForTimeout(900); }
  if (theme) {
    await page.evaluate((t) => { const s = document.querySelector('m-select'); s.value = t; s.dispatchEvent(new Event('change', { bubbles: true })); }, theme);
    await page.waitForTimeout(400);
  }
  await page.screenshot({ path: `docs/img/${name}.png` });
  await ctx.close();
}

await shot('panel-today', '#/today');
await shot('panel-settings', '#/settings');
await shot('panel-dark', '#/today', { scheme: 'dark' });
await shot('wide', '#/today', { width: 1280, height: 720 });
await browser.close();
server.kill();
