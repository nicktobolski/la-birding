import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const heading = page => page.locator('#h');
const openAt = async (page, iso, path = '/') => {
  await page.clock.setFixedTime(new Date(iso));
  await page.goto(path);
  await expect(page.locator('#list details').first()).toBeVisible();
};

test.beforeEach(async ({ page }, info) => {
  info.errors_ = [];
  page.on('console', m => m.type() === 'error' && info.errors_.push(m.text()));
  page.on('pageerror', e => info.errors_.push(String(e)));
});
test.afterEach(({}, info) => { expect(info.errors_).toEqual([]); });

test('opens on the current month in local time', async ({ page }) => {
  await openAt(page, '2026-12-31T23:59:00-08:00');
  await expect(heading(page)).toContainText('December, this month');
  await openAt(page, '2027-01-01T00:01:00-08:00');
  await expect(heading(page)).toContainText('January, this month');
  expect(new URL(page.url()).search).toBe('');
});

test('reads the month from the address', async ({ page }) => {
  await openAt(page, '2027-01-10T12:00:00-08:00', '/?month=july');
  await expect(heading(page)).toHaveText(/^July: \d+ events in season$/);
  await expect(page.locator('#m6')).toBeChecked();
});

test('rewrites old #july links', async ({ page }) => {
  await openAt(page, '2027-01-10T12:00:00-08:00', '/#july');
  await expect(heading(page)).toContainText('July');
  await expect(page).toHaveURL(/\/\?month=july$/);
});

test('ignores an unknown month', async ({ page }) => {
  await openAt(page, '2027-01-10T12:00:00-08:00', '/?month=foo');
  await expect(heading(page)).toContainText('January, this month');
});

test('picking a month updates the address without a history entry', async ({ page }) => {
  await openAt(page, '2027-01-10T12:00:00-08:00');
  const before = await page.evaluate(() => history.length);
  await page.locator('label:has(#m4)').click();
  await expect(heading(page)).toContainText('May');
  await expect(page).toHaveURL(/\/\?month=may$/);
  await page.locator('label:has(#m8)').click();
  await expect(page).toHaveURL(/\/\?month=september$/);
  expect(await page.evaluate(() => history.length)).toBe(before);
});

test('distance filter hides events and in-season events come first', async ({ page }) => {
  await openAt(page, '2027-05-10T12:00:00-07:00');
  await page.locator('label:has(#f1)').click();
  await expect(page.locator('#list details:visible', { hasText: 'Mono Lake' })).toHaveCount(0);
  const flags = await page.locator('#list details:visible').evaluateAll(els => els.map(e => e.classList.contains('on')));
  expect(flags).toEqual([...flags].sort((a, b) => b - a));
});

test('dated entries retire after they end', async ({ page }) => {
  const festival = page.locator('#list details', { hasText: 'San Diego Bird Festival' });
  await openAt(page, '2027-02-21T20:00:00-08:00');
  await expect(festival).toContainText('February 17 to 21, 2027');
  await openAt(page, '2027-02-22T08:00:00-08:00');
  await expect(festival).toContainText('Usually February, check dates');
  await expect(page.locator('a[data-until]')).toHaveAttribute('href', 'https://sfvaudubon.org/events/');
});

for (const scheme of ['light', 'dark']) {
  test(`accessible, with no sideways scroll, in ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openAt(page, '2027-01-10T12:00:00-08:00');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).options({ preload: false }).analyze();
    expect(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`)).toEqual([]);
  });
}

test('photo grids fill on first open, in order, with credits', async ({ page }) => {
  await openAt(page, '2027-01-10T12:00:00-08:00');
  await expect(page.locator('.grids:has(li)')).toHaveCount(1);
  const event = page.locator('#list details', { hasText: 'Ducks and grebes at Ballona' });
  await event.locator('summary').click();
  await expect(event.locator('.birds li')).toHaveCount(53);
  await expect(event.locator('.birds a').first()).toHaveAttribute('href', 'https://www.allaboutbirds.org/guide/Northern_Shoveler');
  await expect(event.locator('.birds li[title^="Photo: "]')).toHaveCount(53);
  await expect(event.locator('.credit a')).toHaveAttribute('href', '/credits');
  const heights = await event.locator('.birds a').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().height)));
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
  await event.locator('.birds img').first().scrollIntoViewIfNeeded();
  await expect.poll(() => event.locator('.birds img').first().evaluate(i => i.naturalWidth)).toBeGreaterThan(0);
});

test('a photo that fails still shows the name', async ({ page }, info) => {
  await page.route('**/photos/**', r => r.abort());
  await openAt(page, '2027-01-10T12:00:00-08:00');
  const first = page.locator('.birds a').first();
  await first.scrollIntoViewIfNeeded();
  await expect(first.locator('img')).toBeHidden();
  await expect(first.locator('span')).toBeVisible();
  info.errors_.length = 0; // the blocked photos log errors by design
});

test('credits page lists every photo and is accessible', async ({ page }) => {
  await page.goto('/credits');
  await expect(page.locator('.credits li')).toHaveCount(268);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).options({ preload: false }).analyze();
  expect(violations.map(v => v.id)).toEqual([]);
});
