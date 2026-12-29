import { test, expect } from '@playwright/test';
import { deviceKind, guideLink } from '../site/guide-link.js';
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
  await expect(event.locator('.birds li')).toHaveCount(52);
  await expect(event.locator('.birds a').first()).toHaveAttribute('href', 'https://www.allaboutbirds.org/guide/Northern_Shoveler');
  await expect(event.locator('.birds li[title^="Photo: "]')).toHaveCount(52);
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
  await expect(page.locator('.credits li')).toHaveCount(259);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).options({ preload: false }).analyze();
  expect(violations.map(v => v.id)).toEqual([]);
});

test('every event has a labelled map and Google Maps links', async ({ page }) => {
  await openAt(page, '2027-01-10T12:00:00-08:00');
  await expect(page.locator('.map[aria-label^="Map of California: "]')).toHaveCount(14);
  await expect(page.locator('.intro:has(a[href^="https://www.google.com/maps/"])')).toHaveCount(14);
});

test('the chevron turns when an event opens', async ({ page }) => {
  await openAt(page, '2027-01-10T12:00:00-08:00');
  const row = page.locator('#list details:not([open])').first();
  const turn = () => page.locator('.name').evaluateAll((els, name) => getComputedStyle(els.find(e => e.textContent === name), '::after').transform, name);
  const name = await row.locator('.name').textContent();
  const closed = await turn();
  await row.locator('summary').click();
  await expect.poll(turn).not.toBe(closed);
});

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
  inApp: 'Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36',
};

test('bird links suit each device', () => {
  const coot = { ebird_code: 'y00475', guide_url: 'https://www.allaboutbirds.org/guide/American_Coot' };
  const link = (userAgent, maxTouchPoints) => guideLink(coot, deviceKind({ userAgent, maxTouchPoints }));
  expect(link(UA.iphone, 5)).toBe('https://merlinbirds.org/species/y00475');
  expect(link(UA.mac, 5)).toBe('https://merlinbirds.org/species/y00475'); // iPad
  expect(link(UA.mac, 0)).toBe(coot.guide_url);
  expect(link(UA.inApp, 5)).toBe(coot.guide_url);
  expect(link(UA.android, 5)).toBe('intent://merlinbirds.org/species/y00475#Intent;scheme=https;package=com.labs.merlinbirdid.app;'
    + 'S.browser_fallback_url=https%3A%2F%2Fwww.allaboutbirds.org%2Fguide%2FAmerican_Coot;end');
});

test('phones get Merlin links on the page', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ userAgent: UA.iphone, baseURL });
  await page.goto('/?month=january');
  await expect(page.locator('.birds a').first()).toHaveAttribute('href', /^https:\/\/merlinbirds\.org\/species\/[a-z0-9]+$/);
  await page.close();
});

test('mini maps: a full-height strip on phones, a thumbnail on computers', async ({ page }) => {
  await openAt(page, '2027-01-10T12:00:00-08:00');
  const phone = page.viewportSize().width < 760;
  const name = await page.locator('#list details:not([open]) .name').first().textContent();
  const event = page.locator('#list details', { hasText: name });
  const box = part => event.locator(part).boundingBox();
  const [mini, row, track] = [await box('.mini'), await box('summary'), await box('.track')];
  if (phone) {
    expect(Math.abs(mini.x - row.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(mini.height - row.height)).toBeLessThanOrEqual(1);
    expect(track.x).toBeGreaterThan(mini.x + mini.width);
  } else expect(mini.width).toBe(50);
  await event.locator('summary').click();
  await expect(event.locator('.mini')).toBeVisible({ visible: phone });
  await expect(event.locator('.map')).toBeVisible({ visible: !phone });
});

const closedEvent = async page => {
  const name = await page.locator('#list details:not([open]) .name').first().textContent();
  return page.locator('#list details', { hasText: name });
};
const animated = event => event.locator('.panel').evaluate(p => p.getAnimations().flatMap(a => a.effect.getKeyframes().map(k => 'height' in k)));

test('events animate open and closed', async ({ page }) => {
  await openAt(page, '2027-01-10T12:00:00-08:00');
  const event = await closedEvent(page);
  const click = () => event.locator('summary').evaluate(s => s.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
  await click();
  expect(await animated(event)).toEqual([true, true]);
  await expect.poll(() => animated(event)).toEqual([]);
  await expect(event).toHaveAttribute('open', '');
  await click();
  await expect(event).not.toHaveAttribute('open');
  // Two quick taps: the second turns it around.
  await click();
  await click();
  await expect(event).not.toHaveAttribute('open');
  await expect(event).not.toHaveClass(/closing/);
});

test('reduced motion fades without moving, and the keyboard is instant', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openAt(page, '2027-01-10T12:00:00-08:00');
  const event = await closedEvent(page);
  await event.locator('summary').evaluate(s => s.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
  expect(await animated(event)).toEqual([false, false]);
  await expect.poll(() => animated(event)).toEqual([]);
  await event.locator('summary').press('Enter');
  expect(await animated(event)).toEqual([]);
  await expect(event).not.toHaveAttribute('open');
});

test('nearest events come first, with drive times from Los Angeles', async ({ page }) => {
  const names = () => page.locator('#list details.on .name').evaluateAll(els => els.map(e => e.firstChild.textContent));
  await openAt(page, '2027-01-10T12:00:00-08:00');
  expect(await names()).toEqual(['Christmas Bird Count', 'Snowy plovers on Santa Monica beach',
    'Ducks and grebes at Ballona and Malibu Lagoon', 'Geese and cranes at the Salton Sea']);
  await expect(page.locator('footer')).toContainText('from downtown Los Angeles');
  await page.locator('label:has(#f1)').click();
  await expect(page.locator('#list details:visible', { hasText: 'Mountain birds in the San Gabriels' })).toHaveCount(1);
  await expect(page.locator('#list details:visible', { hasText: 'Geese and cranes at the Salton Sea' })).toHaveCount(0);
  await page.locator('label:has(#f0)').click();
  await page.locator('label:has(#m7)').click();
  expect(await names()).toEqual(['Shorebirds on the lower LA River', 'Terns and skimmers at Bolsa Chica',
    'Mountain birds in the San Gabriels', 'Phalaropes at Mono Lake']);
});

test('changing month resets which events are open', async ({ page }) => {
  await openAt(page, '2027-01-10T12:00:00-08:00');
  const open = () => page.locator('#list details[open] .name').evaluateAll(els => els.map(e => e.firstChild.textContent));
  expect(await open()).toEqual(['Christmas Bird Count']);
  const salton = page.locator('#list details', { hasText: 'Geese and cranes at the Salton Sea' });
  await salton.locator('summary').click();
  await salton.locator('.birds li').last().scrollIntoViewIfNeeded();
  await page.locator('label:has(#m7)').click();
  expect(await open()).toEqual(['Shorebirds on the lower LA River']);
  await expect(heading(page)).toBeInViewport();
  // Switching while an event is still closing must not undo the reset.
  await page.locator('#list details[open] summary').evaluate(s => {
    s.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    document.getElementById('m8').click();
    document.getElementById('m7').click();
  });
  await page.waitForTimeout(400);
  expect(await open()).toEqual(['Shorebirds on the lower LA River']);
  // The distance filter leaves open events alone.
  await page.locator('label:has(#f1)').click();
  expect(await open()).toEqual(['Shorebirds on the lower LA River']);
});
