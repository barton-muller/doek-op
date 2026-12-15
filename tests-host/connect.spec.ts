import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const API = 'http://localhost:3000/api/v1';
const token = (() => { try { return readFileSync(`${process.env.HOME}/dev/appdev/env/.state/gitea/token`, 'utf8').trim(); } catch { return ''; } })();
const auth = { Authorization: `token ${token}` };

test('connect with an access token, add a task, it lands in the repo', async ({ page, request }) => {
  const up = token && (await request.get(`${API}/version`).then((r) => r.ok(), () => false));
  test.skip(!up, 'local Gitea not running: cd env && nix develop --command gitea-up');

  const branch = `ui-${Date.now()}`;
  await request.post(`${API}/repos/tester/app-data/branches`, { headers: auth, data: { new_branch_name: branch } });

  await page.goto('/#/settings');
  await page.getByRole('button', { name: 'Access token' }).click();
  await page.getByRole('textbox', { name: 'Repo address' }).fill('http://localhost:3000/tester/app-data.git');
  await page.getByRole('textbox', { name: 'Access token' }).fill(token);
  await page.getByRole('textbox', { name: 'Branch (optional)' }).fill(branch);
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.getByText('tester/app-data')).toBeVisible();

  await page.getByRole('button', { name: 'Tasks' }).first().click();
  await page.getByRole('button', { name: 'Add task' }).first().click();
  await page.getByRole('textbox', { name: 'Task' }).fill('From the UI test');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: /Sync now/ }).first().click();
  await expect(page.getByRole('button', { name: /^Synced/ }).first()).toBeVisible({ timeout: 15_000 });

  const f = await request.get(`${API}/repos/tester/app-data/contents/md3-starter/tasks.json?ref=${branch}`, { headers: auth });
  expect(f.ok()).toBeTruthy();
  const body = Buffer.from((await f.json()).content, 'base64').toString();
  expect(body).toContain('From the UI test');
  await request.delete(`${API}/repos/tester/app-data/branches/${branch}`, { headers: auth });
});
