import { expect, test } from '@playwright/test';

const choose = async (page, name = 'Huisgenoot 1') => {
  await page.goto('/');
  await page.getByRole('button', { name }).click();
};

test('choose who you are, open the curtain, finish a task, take it back', async ({ page }) => {
  await choose(page);
  await expect(page.getByText('Tik voor je taken')).toBeVisible();
  await page.getByRole('button', { name: 'Open het gordijn' }).click();
  const checks = page.getByRole('button', { name: /volbracht$/ });
  await expect(checks).toHaveCount(2);
  await page.screenshot({ path: 'test-results/today-open.png' });
  const first = await checks.first().getAttribute('aria-label');
  await checks.first().click();
  await expect(page.getByText(/Volbracht:/)).toBeVisible();
  await expect(page.locator('.stage-art .card.done')).toHaveCount(1);
  await page.getByRole('button', { name: 'Toch niet gedaan' }).click({ timeout: 10_000 });
  await expect(page.locator('.stage-art .card.done')).toHaveCount(0);
  expect(first).toBeTruthy();
});

test('the choice and the day survive a reload', async ({ page }) => {
  await choose(page, 'Huisgenoot 2');
  await page.reload();
  await expect(page.getByText('Wie ben jij?')).toHaveCount(0);
  await expect(page.locator('m-button[aria-pressed=true]')).toHaveText('Huisgenoot 2');
  await expect(page.getByText('Tik voor je taken')).toBeVisible();
});

test('add and delete a task', async ({ page }) => {
  await page.goto('/#/tasks');
  await page.getByRole('button', { name: 'Taak toevoegen' }).first().click();
  await page.getByRole('textbox', { name: 'Taak' }).fill('Planten water geven');
  await page.getByRole('button', { name: 'Opslaan' }).click();
  await expect(page.getByText('Planten water geven')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Planten water geven')).toBeVisible();
  await page.getByRole('button', { name: /Planten water geven/ }).click();
  await page.getByRole('button', { name: 'Verwijderen' }).click();
  await expect(page.getByText('Planten water geven')).toHaveCount(0);
});

test('test notification is sent through the Notification API', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__shown = [];
    class N { static permission = 'granted'; static requestPermission = async () => 'granted'; constructor(t: string, o: any) { (window as any).__shown.push([t, o?.body]); } }
    (window as any).Notification = N;
  });
  await page.goto('/#/settings');
  await page.getByRole('button', { name: 'Testmelding' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__shown.length)).toBeGreaterThan(0);
});

test('no horizontal overflow', async ({ page }) => {
  await choose(page);
  for (const hash of ['today', 'tasks', 'settings']) {
    await page.goto(`/#/${hash}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  }
});
