import { expect, test, type Page } from '@playwright/test';
import type { BattleState, TownState } from '../../src/types';

type Hook = { state: TownState; battle: BattleState | null; skip(s: number): void; setSpeed(v: 0 | 1 | 3): void; anchor(id: string): { x: number; y: number } | null };
declare global { interface Window { __casco: Hook } }

const problems = new WeakMap<Page, string[]>();
/** any touch that travels is a drag, and the village must never need one */
const watchForDrags = () => {
  let from: [number, number] | null = null;
  const moved = (e: PointerEvent) => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 8) sessionStorage.setItem('dragged', '1'); };
  addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; }, true);
  addEventListener('pointermove', moved, true);
  addEventListener('pointerup', (e) => { moved(e); from = null; }, true);
};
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
    for (const d of document.querySelectorAll<HTMLElement>('.tray .detail')) if (d.offsetHeight && d.scrollHeight > d.clientHeight + 1) out.push(`detail overflows by ${d.scrollHeight - d.clientHeight}: ${d.textContent?.slice(0, 40)}`);
    return out;
  });
  expect(bad, where).toEqual([]);
}

async function shot(page: Page, name: string) {
  if (test.info().project.name !== 'webkit-393') return;
  const list = problems.get(page)!;
  const before = list.length;
  await page.screenshot({ path: `.qa-screenshots/v2-ui-e2e-${name}.png` });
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

const tray = (page: Page) => page.locator('.tray');
async function close(page: Page) {
  await page.locator('.tray .close').tap();
  await page.waitForTimeout(700);
}
/** open a tray from its medallion, as a player would */
async function medallion(page: Page, name: 'Build' | 'Improve' | 'Troops') {
  await answerEvents(page);
  await page.getByRole('button', { name, exact: true }).tap();
  await expect(tray(page)).toHaveAttribute('data-view', name.toLowerCase());
  await page.waitForTimeout(600);
}
/** tap a tile that can be seen; those further along are reached with the arrow key, never by swiping */
async function pick(page: Page, key: string) {
  const tile = tray(page).locator(`.tile[data-choice="${key}"]`);
  const inSight = async () => {
    const t = (await tile.boundingBox())!, row = (await tray(page).locator('.tiles').boundingBox())!;
    return t.x >= row.x - 2 && t.x + t.width <= row.x + row.width + 2;
  };
  for (let i = 0; i < 12 && !(await inSight()); i++) {
    await page.getByRole('button', { name: 'More choices' }).tap();
    await page.waitForTimeout(600);
  }
  expect(await inSight(), `${key} can be brought into sight by tapping`).toBe(true);
  await tile.tap();
}
/** press the tray's key, waiting in town time until the stores are enough; `open` gets back to the tray */
async function press(page: Page, open: () => Promise<void>, key: string, verb: RegExp) {
  for (let i = 0; i < 30; i++) {
    await answerEvents(page);
    if (!(await tray(page).isVisible())) await open();
    if ((await tray(page).locator(`.tile[data-choice="${key}"]`).getAttribute('aria-pressed')) !== 'true') await pick(page, key);
    const b = tray(page).getByRole('button', { name: verb });
    if ((await b.getAttribute('aria-disabled')) === 'false') {
      await b.tap();
      await expect(tray(page)).toBeHidden(); // back to the whole village, to see it go up
      await page.waitForTimeout(900);
      return;
    }
    await pass(page, 20);
  }
  throw new Error(`never affordable: ${verb}`);
}
/** tapping a building in the world still opens it */
async function tapHouse(page: Page) {
  const a = (await page.evaluate(() => window.__casco.anchor('g2')))!;
  for (const dy of [30, 14, 46, 62]) {
    await page.touchscreen.tap(a.x, a.y + dy);
    await page.waitForTimeout(300);
    if (await tray(page).isVisible()) break;
  }
  await expect(tray(page)).toHaveAttribute('data-view', 'plot');
  await expect(tray(page)).toHaveAttribute('data-target', 'g2');
  await close(page);
}
/** the four medallions are large and keep to the foot of the screen */
async function commandBarOk(page: Page) {
  const boxes = await page.locator('.townbar .medal').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
  expect(boxes).toHaveLength(4);
  const h = page.viewportSize()!.height;
  for (const r of boxes) {
    expect(r.width).toBeGreaterThanOrEqual(56);
    expect(r.top).toBeGreaterThanOrEqual(h - 112);
  }
}
async function trayOk(page: Page, where: string) {
  await layoutOk(page, where);
  const { height } = (await tray(page).boundingBox())!;
  expect(height / page.viewportSize()!.height, `${where} tray height`).toBeLessThanOrEqual(0.38);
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

/** what an impatient player does first: Build, Stockade, Build. No clock is moved on. */
const wantWall = async (page: Page) => {
  await page.getByRole('button', { name: 'Build', exact: true }).tap();
  await tray(page).locator('.tile[data-choice="stockade"]').tap();
  await tray(page).getByRole('button', { name: 'Build Stockade' }).tap();
};
test('the stockade is raised by the first three taps', async ({ page }) => {
  await page.goto('./?test=1');
  await booted(page);
  await tap(page, 'Begin');
  await wantWall(page);
  await expect(page.locator('.toast')).toContainText('Stockade started');
  expect((await state(page)).stockade.level).toBe(1);
  await expect.poll(async () => (await state(page)).stockade.progress, { timeout: 200_000 }).toBe(1);
  await page.waitForTimeout(900);
  await shot(page, 'first-wall');
});
test('an old village with empty stores and a stopped clock still gets its stockade', async ({ page }) => {
  await page.goto('./?test=1');
  await booted(page);
  await tap(page, 'Begin');
  await page.evaluate(() => { window.__casco.state.res = { food: 24, timber: 50, coin: 4 }; });
  await tap(page, 'Time runs. Pause');
  await expect(page.locator('.ribbon')).toContainText('Paused');
  await wantWall(page);
  await expect(page.locator('.toast')).toContainText('Stockade ordered');
  await shot(page, 'ordered');
  await expect.poll(async () => (await state(page)).stockade.level, { timeout: 200_000 }).toBe(1);
});

test('from Begin to the end screen by tapping', async ({ page }) => {
  await page.addInitScript(watchForDrags);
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
  await commandBarOk(page);
  await shot(page, 'village');
  await covered(page, 'village', 0.2);
  // the first launch leads to Build
  await expect(page.locator('.cmd.build')).toHaveClass(/lead/);
  await expect(page.locator('.ribbon')).toContainText('Tap Build');

  await medallion(page, 'Build');
  await expect(tray(page).locator('.tile[data-choice="meetinghouse"]')).toHaveAttribute('aria-pressed', 'true');
  await trayOk(page, 'build tray');
  await shot(page, 'build');
  await press(page, () => medallion(page, 'Build'), 'meetinghouse', /^Build Meetinghouse/);
  await expect(page.locator('.toast')).toContainText('Meetinghouse started');
  expect((await state(page)).plots.some((p) => p.building?.type === 'meetinghouse')).toBe(true);
  await expect(page.locator('.cmd.build')).not.toHaveClass(/lead/);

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
  await tapHouse(page);

  // the goal itself leads to the tile that meets it
  await expect(page.locator('.ribbon')).toContainText('stockade');
  const byGoal = async () => {
    await answerEvents(page);
    await page.locator('.ribbon').tap();
    await expect(tray(page).locator('.tile[data-choice="stockade"]')).toHaveAttribute('aria-pressed', 'true');
  };
  await byGoal();
  await shot(page, 'goal-wall');
  await press(page, byGoal, 'stockade', /^Build Stockade/);
  expect((await state(page)).stockade.level).toBe(1);

  // and so does the list of needs
  const byNeed = async () => {
    await answerEvents(page);
    await tap(page, 'Muster');
    await layoutOk(page, 'needs');
    await shot(page, 'needs');
    await tap(page, 'Build: Two companies');
    await expect(tray(page).locator('.tile[data-choice="homestead"]')).toHaveAttribute('aria-pressed', 'true');
  };
  await byNeed();
  await press(page, byNeed, 'homestead', /^Build Homestead/);

  await medallion(page, 'Improve');
  await trayOk(page, 'improve tray');
  await shot(page, 'improve');
  await close(page);
  await medallion(page, 'Troops');
  await trayOk(page, 'troops tray');
  await shot(page, 'troops');
  await tray(page).getByRole('button', { name: /^Build Smithy/ }).tap();
  await expect(tray(page)).toHaveAttribute('data-view', 'build');
  await expect(tray(page).locator('.tile[data-choice="smithy"]')).toHaveAttribute('aria-pressed', 'true');
  await close(page);

  for (let i = 0; i < 20 && !(await page.locator('.ribbon').textContent())!.includes('Ready.'); i++) await pass(page, 10);
  await expect(page.locator('.ribbon')).toContainText('Ready. Call the muster.');
  await expect(page.locator('.toast')).toBeHidden(); // a passing word is not part of the standing interface
  await layoutOk(page, 'ready');
  await shot(page, 'ready');
  await covered(page, 'village ready', 0.2);
  await page.locator('.ribbon').tap();
  await expect(page.getByRole('button', { name: 'Place the companies' })).toHaveAttribute('aria-disabled', 'false');
  expect(await page.evaluate(() => sessionStorage.getItem('dragged')), 'no step drags').toBeNull();
  await tap(page, 'Place the companies');
  await expect(page.getByRole('button', { name: 'Sound the alarm' })).toBeVisible();
  await tap(page, 'Back');
  await page.waitForTimeout(1800);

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
