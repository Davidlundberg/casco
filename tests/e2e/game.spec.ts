import { expect, test, type Page } from '@playwright/test';
import type { BattleState, TownState } from '../../src/types';

type Hook = { state: TownState; battle: BattleState | null; skip(s: number): void; setSpeed(v: 0 | 1 | 3): void; anchor(id: string): { x: number; y: number } | null };
declare global { interface Window { __casco: Hook } }

const problems = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page, baseURL }) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on('console', (m) => { if (m.type() === 'error') list.push(m.text()); });
  page.on('pageerror', (e) => list.push(e.message));
  page.on('request', (r) => { if (!r.url().startsWith(baseURL!) && !/^(data|blob):/.test(r.url())) list.push(`external request ${r.url()}`); });
});
test.afterEach(async ({ page }) => { expect(problems.get(page)).toEqual([]); });

const booted = (page: Page) => page.locator('#boot').waitFor({ state: 'detached', timeout: 120_000 }); // software WebGL is slow to build the world
const state = (page: Page) => page.evaluate(() => window.__casco.state);
const battle = (page: Page) => page.evaluate(() => window.__casco.battle);
const skip = (page: Page, s: number) => page.evaluate((n) => window.__casco.skip(n), s);
const tap = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }).first().tap();

/** nothing sticks out of the screen, and every button that can be seen is big enough to tap */
async function layoutOk(page: Page, where: string) {
  const bad = await page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('#ui button, #ui h1, #ui h2, #ui h3, #ui p, #ui strong, #ui span, #ui progress')) {
      if (el.closest('.plotnav, .sr') || el.classList.contains('sr')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
      const name = `${el.tagName} ${el.textContent?.slice(0, 30) || el.getAttribute('aria-label')}`;
      const scroller = el.closest('.tiles, .end, .frame');
      if (!el.closest('.tiles') && (r.left < -1 || r.right > innerWidth + 1)) out.push(`off the side: ${name}`);
      if (!scroller && (r.top < -1 || r.bottom > innerHeight + 1)) out.push(`off the screen: ${name}`);
      if (!el.classList.contains('medal') && el.clientWidth && el.scrollWidth > el.clientWidth + 1) out.push(`clipped: ${name}`);
      if (el.tagName === 'BUTTON' && (r.width < 44 || r.height < 44)) out.push(`small target ${r.width}x${r.height}: ${name}`);
    }
    return out;
  });
  expect(bad, where).toEqual([]);
}

async function shot(page: Page, name: string) {
  if (test.info().project.name !== 'webkit-393') return;
  const list = problems.get(page)!;
  const before = list.length;
  await page.screenshot({ path: `.qa-screenshots/ui4-e2e-${name}.png` });
  await page.waitForTimeout(100);
  // Playwright adds its own stylesheet to take a picture, and our policy rightly refuses it
  const added = list.splice(before).filter((m) => !/Refused to apply a stylesheet/.test(m));
  list.push(...added);
}

async function answerEvents(page: Page) {
  while (await page.locator('.choice').count()) {
    await page.locator('.choice').first().tap();
    await tap(page, 'Carry on');
  }
}
async function pass(page: Page, seconds: number) {
  for (let left = seconds; left > 0; left -= 10) {
    await skip(page, Math.min(10, left));
    await page.waitForTimeout(80);
    await answerEvents(page);
  }
}
/** share of the screen the interface takes: whatever is not world, sampled every 4 px */
async function covered(page: Page, where: string, limit: number) {
  const share = await page.evaluate(() => {
    const W = innerWidth, H = innerHeight, step = 4;
    const boxes: DOMRect[] = [];
    for (const el of document.querySelectorAll<Element>('#ui *')) {
      if (el.closest('.plotnav, .sr') || el.classList.contains('sr')) continue;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || s.display === 'none' || s.opacity === '0') continue;
      const paints = s.backgroundImage !== 'none' || !/rgba\(.*, 0\)|transparent/.test(s.backgroundColor) || parseFloat(s.borderTopWidth) > 0
        || /^(svg|img|progress)$/i.test(el.tagName) || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      const r = el.getBoundingClientRect();
      if (paints && r.width && r.height) boxes.push(r);
    }
    const world = document.querySelector('#world')!.getBoundingClientRect();
    let hit = 0, all = 0;
    for (let y = step / 2; y < H; y += step) {
      for (let x = step / 2; x < W; x += step) {
        all++;
        const inside = (r: DOMRect) => x >= r.left && x < r.right && y >= r.top && y < r.bottom;
        if (!inside(world) || boxes.some(inside)) hit++;
      }
    }
    return hit / all;
  });
  console.log(`${test.info().project.name} ${where}: interface covers ${(share * 100).toFixed(1)}%`);
  expect.soft(share, `${where} coverage`).toBeLessThanOrEqual(limit);
}

async function drag(page: Page, dx: number, dy: number) {
  const { width, height } = page.viewportSize()!;
  const x = width / 2 - dx / 2, y = height / 2 - dy / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) { await page.mouse.move(x + (dx * i) / 6, y + (dy * i) / 6); await page.waitForTimeout(30); }
  await page.waitForTimeout(150);
  await page.mouse.up();
  await page.waitForTimeout(500);
}
/** drag the ground until the spot is clear of the plaque and buttons, then tap it, as a player would */
async function open(page: Page, id: string) {
  const { width: w, height: h } = page.viewportSize()!;
  const tray = page.locator('.tray');
  const moves: [number, number][] = [[0, 260], [0, 260], [0, -260], [0, -260], [0, -260], [0, -260], [230, 0], [0, 260], [0, 260], [-230, 0], [-230, 0], [0, -260], [0, -260], [0, 260], [230, 0], [0, 260], [0, 260]];
  await answerEvents(page);
  await page.waitForTimeout(500);
  let search = 0;
  for (let i = 0; i < 40; i++) {
    // the town keeps its own time: a card may come up while we look for the spot
    if (await page.locator('.choice').count()) await answerEvents(page);
    const a = await page.evaluate((n) => window.__casco.anchor(n), id);
    if (!a) { await drag(page, ...moves[search++ % moves.length]!); continue; }
    if (a.y <= 120 || a.y >= h - 170 || a.x <= 24 || a.x >= w - 24) {
      await drag(page, Math.max(-200, Math.min(200, w / 2 - a.x)), Math.max(-240, Math.min(240, h / 2 - 60 - a.y)));
      continue;
    }
    for (const dy of id === 'stockade' ? [0, 20, 40, -15] : [14, 30, 0, 46]) {
      await page.touchscreen.tap(a.x, a.y + dy);
      await page.waitForTimeout(120);
      if (!(await tray.isVisible())) continue;
      if ((await tray.getAttribute('data-target')) === id) { await page.waitForTimeout(1400); return; }
      await close(page);
    }
  }
  throw new Error(`cannot open ${id}`);
}
async function close(page: Page) {
  await page.locator('.tray .close').tap();
  await page.waitForTimeout(900);
}
async function build(page: Page, plot: string, verb: RegExp, choice?: string) {
  for (let i = 0; i < 30; i++) {
    await open(page, plot);
    // the town keeps its own time: an event card may arrive over the tray
    if (await page.locator('.choice').count()) { await answerEvents(page); continue; }
    if (choice) await page.locator(`.tile[data-choice="${choice}"]`).tap();
    const b = page.locator('.tray').getByRole('button', { name: verb }).first();
    const ok = (await b.getAttribute('aria-disabled')) === 'false';
    if (ok) await b.tap();
    await close(page);
    if (ok) return;
    await pass(page, 20);
  }
  throw new Error(`never affordable: ${verb}`);
}
async function muster(page: Page) {
  await tap(page, 'Muster');
  await layoutOk(page, 'muster');
  await tap(page, 'Place the companies');
  await page.waitForTimeout(1800);
}

/** nothing of ours may lie on the ground between a company and what it is about to fire at */
async function clearShot(page: Page, company: string) {
  const covered = await page.evaluate((id) => {
    const b = window.__casco.battle!;
    const c = b.companies.find((x) => x.id === id)!;
    const near = b.bands.filter((x) => x.men > 0 && x.status !== 'gone' && x.status !== 'waiting' && x.status !== 'withdrawing')
      .sort((a, z) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(z.x - c.x, z.z - c.z))[0];
    const from = window.__casco.anchor(id), to = near && window.__casco.anchor(near.id);
    if (!from || !to) return ['no anchor'];
    const boxes = [...document.querySelectorAll<HTMLElement>('.fight .standard, .fight .rangefinder, .fight .coach, .fight .caption, .fight .whose, .toast.on, .fight .order, .fight .willbar, .fight .pause')]
      .map((el) => ({ name: el.className, r: el.getBoundingClientRect() })).filter((x) => x.r.width && x.r.height);
    const out: string[] = [];
    // from the band's own spot, along the ground, down to our men's heads
    for (let k = 0; k <= 20; k++) {
      const x = to.x + ((from.x - to.x) * k) / 20, y = to.y + ((from.y + 20 - to.y) * k) / 20;
      for (const { name, r } of boxes) if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) out.push(`${name} at ${Math.round(x)},${Math.round(y)}`);
    }
    return [...new Set(out.map((o) => o.split(' at ')[0]!))];
  }, company);
  expect(covered, 'the target is in plain sight at the first volley').toEqual([]);
}

/** hold, and volley when a company's range is good */
async function fight(page: Page, onClose: () => Promise<void>) {
  const chips = page.locator('.fight .standard');
  let pictured = false;
  for (let i = 0; i < 500; i++) {
    const b = await battle(page);
    if (!b || b.over) return;
    for (let c = 0; c < b.companies.length; c++) {
      if (b.companies[c]!.status === 'broken') continue;
      await chips.nth(c).dispatchEvent('click');
      const hold = page.locator('.order').nth(0);
      if ((await hold.getAttribute('aria-pressed')) === 'false' && (await hold.getAttribute('aria-disabled')) === 'false') await hold.tap({ force: true });
      const good = /close|point-blank/.test((await page.locator('.rangeword').textContent()) ?? '');
      const volley = page.locator('.order').nth(1);
      if (good && (await volley.getAttribute('aria-disabled')) === 'false') {
        if (!pictured) { pictured = true; await clearShot(page, b.companies[c]!.id); await onClose(); }
        await volley.tap({ force: true }); // it may go dim between the look and the tap
      }
    }
    await skip(page, 0.8);
    await page.waitForTimeout(30);
  }
}

test('from Begin to the end screen by tapping', async ({ page }) => {
  await page.goto('./?test=1');
  await booted(page);
  await expect(page.getByRole('button', { name: 'Begin' })).toBeVisible();
  await page.waitForTimeout(1200);
  await layoutOk(page, 'title');
  await shot(page, 'title');
  await tap(page, 'Begin');
  await expect(page.locator('.village .date')).toHaveAttribute('data-date', 'Spring 1754');
  await page.waitForTimeout(1800);
  await layoutOk(page, 'village');
  await shot(page, 'village');
  await covered(page, 'village', 0.15);

  await open(page, 'g1');
  await layoutOk(page, 'tray');
  await shot(page, 'tray');
  await covered(page, 'tray', 0.38);
  await close(page);

  await build(page, 'g1', /^Build Meetinghouse/, 'meetinghouse');
  expect((await state(page)).plots.find((p) => p.id === 'g1')!.building?.type).toBe('meetinghouse');

  for (let i = 0; i < 30 && !(await page.locator('.choice').count()); i++) { await skip(page, 10); await page.waitForTimeout(100); }
  await expect(page.locator('.choice')).toHaveCount(2);
  await layoutOk(page, 'event');
  await shot(page, 'event');
  await answerEvents(page);
  expect((await state(page)).seenEvents.length).toBeGreaterThan(0);

  const before = await state(page);
  await page.reload();
  await booted(page);
  await tap(page, 'Continue');
  await page.waitForTimeout(2500); // the camera flies back from the title
  const after = await state(page);
  expect(after.plots.map((p) => p.building?.type)).toEqual(before.plots.map((p) => p.building?.type));
  expect(after.seenEvents).toEqual(before.seenEvents);
  expect(after.time).toBeGreaterThanOrEqual(before.time - 1);

  await build(page, 'g3', /^Build Homestead/, 'homestead');
  await pass(page, 30);
  await build(page, 'stockade', /^Build/);
  await pass(page, 40);

  // a reload in the middle of a fight comes back to the village and says so
  await muster(page);
  await tap(page, 'Sound the alarm');
  await page.waitForTimeout(600);
  await page.reload();
  await booted(page);
  await tap(page, 'Continue');
  await expect(page.getByText('The fight was broken off')).toBeVisible();
  expect((await state(page)).phase).toBe('growing');

  await muster(page);
  await layoutOk(page, 'placement');
  await shot(page, 'placement');
  await covered(page, 'placement', 0.25);
  expect((await state(page)).phase).toBe('growing');
  await tap(page, 'Woods');
  await tap(page, 'Road');
  await tap(page, 'Sound the alarm');
  await page.waitForTimeout(600);
  await layoutOk(page, 'coach');
  await covered(page, 'coach', 0.25);
  const t0 = (await battle(page))!.time;
  await tap(page, 'Pause');
  const t = (await battle(page))!.time;
  await tap(page, 'Hold fire');
  await page.waitForTimeout(500);
  expect((await battle(page))!.time).toBe(t);
  expect(t).toBeGreaterThanOrEqual(t0);
  await expect(page.locator('.order').first()).toHaveAttribute('aria-pressed', 'true');
  await tap(page, 'Resume');

  await fight(page, async () => {
    await page.waitForTimeout(300);
    await layoutOk(page, 'battle');
    await shot(page, 'battle');
    await covered(page, 'battle', 0.25);
  });
  await expect(page.getByRole('heading', { name: /The village (holds|is raided)/ })).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1500);
  await layoutOk(page, 'end');
  const won = (await state(page)).phase === 'won';
  await shot(page, won ? 'victory' : 'loss');
  test.info().annotations.push({ type: 'result', description: won ? 'won' : 'lost' });
  console.log(`${test.info().project.name}: ${won ? 'won' : 'lost'}`);
});

test('the built page is installable and works offline', async ({ page, context, browserName }) => {
  await page.goto('./?test=1');
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
  const manifest = await (await page.request.get('manifest.webmanifest')).json();
  expect(manifest.orientation).toBe('portrait');
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(['192x192', '512x512']);
  test.skip(browserName !== 'chromium', 'offline reload is only checked in chromium');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForTimeout(1500);
  await context.setOffline(true);
  await page.reload();
  await booted(page);
  await expect(page.getByRole('button', { name: 'Begin' })).toBeVisible();
});
