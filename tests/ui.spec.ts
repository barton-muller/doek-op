import { expect, test } from '@playwright/test';

const choose = async (page, name = 'Anna') => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Jouw naam' }).fill(name);
  await page.getByRole('button', { name: 'Verder' }).click();
};
const doAll = async (page) => {
  await page.getByRole('button', { name: 'Open het gordijn' }).click();
  const checks = page.getByRole('button', { name: /afvinken$/ });
  await expect(checks).toHaveCount(2);
  return checks;
};

test('open the curtain, finish both, lights go down, take back only the last', async ({ page }) => {
  await choose(page);
  await expect(page.getByText('Tik voor je taken')).toBeVisible();
  const checks = await doAll(page);
  await page.screenshot({ path: 'test-results/today-open.png' });
  await page.getByRole('button', { name: /^Info over/ }).first().click();
  await expect(page.getByText(/volgende/)).toBeVisible();
  await checks.first().click();
  await expect(page.locator('.stage-art .card.done')).toHaveCount(1);
  await page.waitForTimeout(3000);
  await checks.nth(1).click();
  await expect(page.getByText('Klaar voor vandaag')).toBeVisible({ timeout: 12_000 });
  await page.screenshot({ path: 'test-results/today-done.png' });
  await expect(page.getByRole('button', { name: 'Ik heb een andere taak gedaan' })).toBeVisible();
  await page.getByRole('button', { name: 'Toch niet gedaan' }).click();
  await expect(page.locator('.stage-art .card')).toHaveCount(1);
  await expect(page.locator('.stage-art .card.done')).toHaveCount(0);
});

test('after finishing, one more task can be asked for and is not on the list', async ({ page }) => {
  await choose(page);
  const checks = await doAll(page);
  const titles = await page.locator('.stage-art .card h2').allTextContents();
  await checks.first().click();
  await page.waitForTimeout(3000);
  await checks.nth(1).click();
  await expect(page.getByText('Klaar voor vandaag')).toBeVisible({ timeout: 12_000 });
  await page.waitForTimeout(2000); // the celebration is still running
  await page.getByRole('button', { name: 'Ik heb zin om meer schoon te maken' }).click();
  await expect(page.locator('.stage-art .card')).toHaveCount(1);
  expect(titles).not.toContain(await page.locator('.stage-art .card h2').textContent());
});

test('with two housemates and no sync today, a notice warns that the list may differ', async ({ page }) => {
  await choose(page);
  await expect(page.getByRole('button', { name: /^Je lijst kan afwijken/ })).toHaveCount(0);
  await page.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open('doekop-db');
    open.onsuccess = () => {
      const tx = open.result.transaction('keyval', 'readwrite'), st = tx.objectStore('keyval');
      st.get('state').onsuccess = (e: any) => { const s = e.target.result; s.people.p_other = { id: 'p_other', name: 'Bas', updatedAt: 5 }; st.put(s, 'state'); };
      tx.oncomplete = () => done();
    };
  }));
  await page.reload();
  const notice = page.getByRole('button', { name: /^Je lijst kan afwijken/ });
  await expect(notice).toBeVisible();
  await page.screenshot({ path: 'test-results/today-notice.png' });
});

test('log another task you did', async ({ page }) => {
  await choose(page);
  await page.getByRole('button', { name: 'Ik heb een andere taak gedaan' }).click();
  await page.getByRole('textbox', { name: 'Zoeken' }).fill('wc');
  await page.locator('m-checkbox').first().click();
  await page.getByRole('button', { name: 'Klaar' }).click();
  await expect(page.getByRole('button', { name: 'Toch niet gedaan' })).toBeVisible({ timeout: 5000 });
});

test('the name survives a reload and the page does not scroll', async ({ page }) => {
  await choose(page, 'Bas');
  await page.reload();
  await expect(page.getByText('Wie ben jij?')).toHaveCount(0);
  await expect(page.getByText('Tik voor je taken')).toBeVisible();
  const scroll = await page.evaluate(() => { const c = document.querySelector('.content')!; return [document.documentElement.scrollHeight - innerHeight, c.scrollHeight - c.clientHeight]; });
  expect(scroll[0]).toBeLessThanOrEqual(0);
  expect(scroll[1]).toBeLessThanOrEqual(0);
});

test('add and delete a task', async ({ page }) => {
  await page.goto('/#/tasks');
  await page.getByRole('button', { name: 'Taak toevoegen' }).first().click();
  await page.getByRole('textbox', { name: 'Taak' }).fill('Planten water geven');
  await page.getByRole('button', { name: 'Opslaan' }).click();
  await expect(page.getByText('Planten water geven')).toBeVisible();
  await page.waitForTimeout(400); // the save to the device is asynchronous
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
