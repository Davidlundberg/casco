/**
 * Casco as a player meets it: only taps on things that are on screen.
 * To come back with the new map and rules: a whole game following the goal line to a win.
 * CASCO_PAGE points at another page than the built one (the dev page, say).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

const PAGE = process.env.CASCO_PAGE ?? './';
const SAVE = 'casco.rts.v1';

interface Hook {
  g: {
    time: number; stores: { food: number; timber: number; coin: number; powder: number };
    ring: { waiting: boolean; built: number } | null; places: { known: boolean }[]; companies: { id: number; side: string }[];
  };
  select(t: { kind: 'company'; id: number }): void;
  view: { toTile(x: number, y: number): { x: number; y: number } };
}
type W = { __casco: Hook };

async function open(page: Page) {
  // a dev page must not reload under a test while files are being edited
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${PAGE}${PAGE.includes('?') ? '&' : '?'}test=1`);
  await expect(page.locator('.r-title')).toBeVisible({ timeout: 60_000 });
}
async function newGame(page: Page) {
  await open(page);
  await page.getByRole('button', { name: 'New game' }).tap();
  // the first chapter says what it is about
  const begin = page.getByRole('button', { name: 'Begin' });
  await expect(begin).toBeVisible();
  await page.waitForTimeout(450); // cards ignore a tap already on its way
  await begin.tap();
  await expect(begin).toBeHidden();
}
const toast = (page: Page) => page.locator('.r-toast:visible p');

/** tap if it is there now */
async function tapIf(target: Locator): Promise<boolean> {
  if (!(await target.first().isVisible())) return false;
  try { await target.first().tap({ timeout: 1500 }); return true; } catch { return false; }
}

/** everything a player could notice after a tap */
const seen = (page: Page) => page.evaluate(() => {
  const up = [...document.querySelectorAll('.r-toast, .r-panel, .r-strip, .r-tray, .r-placing, .r-paused, .scrim, .r-ripple')]
    .filter((e) => (e as HTMLElement).checkVisibility())
    .map((e) => `${e.className}:${e.textContent}`);
  return up.join('|');
});
/** clear the last words, tap, and require that something on screen answers */
async function answered(page: Page, what: string, tap: () => Promise<void>) {
  await page.evaluate(() => { const t = document.querySelector<HTMLElement>('.r-toast'); if (t) t.hidden = true; });
  const before = await seen(page);
  await tap();
  await expect.poll(() => seen(page), { message: `no answer to ${what}`, timeout: 3000 }).not.toBe(before);
}

test('the first two taps after New game start the palisade', async ({ page }) => {
  await newGame(page);
  const timber = await page.evaluate(() => (window as unknown as W).__casco.g.stores.timber);
  await page.locator('.r-ribbon').tap();
  await page.getByRole('button', { name: 'Build here' }).tap();
  await expect(toast(page)).toHaveText(/ started\.$/);
  const after = await page.evaluate(() => ({ ring: (window as unknown as W).__casco.g.ring, timber: (window as unknown as W).__casco.g.stores.timber }));
  expect(after.ring).toMatchObject({ waiting: false });
  expect(after.timber).toBeLessThan(timber);
});

test('everything tapped while poor gives a visible answer', async ({ page }) => {
  await newGame(page);
  const poor = () => page.evaluate(() => { const s = (window as unknown as W).__casco.g.stores; s.food = 0; s.timber = 0; s.coin = 0; s.powder = 0; });
  await poor();
  for (const store of ['food', 'timber', 'coin', 'powder']) {
    const cell = page.locator(`[data-store=${store}]`);
    await answered(page, `${store} store`, () => cell.tap());
    await answered(page, `one more on ${store}`, () => page.getByRole('button', { name: 'One more' }).tap());
    await answered(page, `${store} store again`, () => cell.tap());
  }
  await answered(page, 'population', () => page.locator('.r-pop').tap());
  await answered(page, 'the year', () => page.locator('.r-age').tap());
  await answered(page, 'advance', () => page.getByRole('button', { name: 'Advance', exact: true }).tap({ force: true }));
  await page.getByRole('button', { name: 'Not yet' }).tap();

  await page.locator('.r-build').tap();
  const types = await page.locator('.r-bt').evaluateAll((list) => list.map((e) => e.getAttribute('data-type')!));
  expect(types.length).toBeGreaterThanOrEqual(16);
  for (const type of types) {
    if (!(await page.locator('.r-tray').isVisible())) await page.locator('.r-build').tap();
    await answered(page, `tile ${type}`, () => page.locator(`.r-bt[data-type=${type}]`).tap({ force: true }));
    if (await page.locator('.r-placing').isVisible()) await page.getByRole('button', { name: 'Cancel' }).tap();
  }
  await tapIf(page.locator('.r-tray .r-x'));

  const size = page.viewportSize()!;
  for (const [fx, fy] of [[0.5, 0.45], [0.05, 0.3], [0.95, 0.35], [0.5, 0.2], [0.2, 0.7], [0.8, 0.65]]) {
    await answered(page, `the map at ${fx}, ${fy}`, () => page.touchscreen.tap(size.width * fx, size.height * fy));
    await tapIf(page.locator('.r-panel .r-x'));
    // whatever the tap opened is closed again
    const sheet = page.locator('.scrim');
    if (await sheet.first().isVisible()) await tapIf(sheet.getByRole('button', { name: /^(Close|Done|Later|Not yet)$/ }));
  }
  await answered(page, 'pause', () => page.locator('.r-pausekey').tap());
  await answered(page, 'goal while paused', () => page.locator('.r-ribbon').tap());
});

test('one finger pans and two pinch, and neither is taken for a tap', async ({ page }) => {
  await newGame(page);
  /** fingers as [id, x0, y0, x1, y1] */
  const gesture = (fingers: number[][]) => page.evaluate((list) => {
    const el = document.querySelector('#world')!;
    const send = (type: string, id: number, x: number, y: number, first: boolean) =>
      el.dispatchEvent(new PointerEvent(type, { pointerId: id, isPrimary: first, clientX: x, clientY: y, bubbles: true }));
    list.forEach(([id, x, y], i) => send('pointerdown', id, x, y, i === 0));
    for (let k = 1; k <= 6; k++) list.forEach(([id, x0, y0, x1, y1], i) => send('pointermove', id, x0 + ((x1 - x0) * k) / 6, y0 + ((y1 - y0) * k) / 6, i === 0));
    list.forEach(([id, , , x, y], i) => send('pointerup', id, x, y, i === 0));
  }, fingers);
  const tile = (x: number, y: number) => page.evaluate(([a, b]) => (window as unknown as W).__casco.view.toTile(a, b), [x, y]);
  const span = async () => { const a = await tile(100, 300), b = await tile(250, 300); return Math.hypot(a.x - b.x, a.y - b.y); };

  const from = await tile(180, 330);
  await gesture([[1, 180, 330, 240, 370]]);
  const to = await tile(180, 330);
  expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeGreaterThan(0.5);

  const wide = await span();
  await gesture([[1, 150, 350, 90, 350], [2, 220, 350, 290, 350]]);
  expect(await span()).toBeLessThan(wide * 0.9);
  await expect(page.locator('.r-panel')).toBeHidden();
  expect(await page.evaluate(() => [window.scrollX, window.scrollY, window.visualViewport?.scale])).toEqual([0, 0, 1]);
});

test('a town is saved, survives a reload and goes on', async ({ page }) => {
  await newGame(page);
  await page.locator('.r-ribbon').tap();
  await page.getByRole('button', { name: 'Build here' }).tap();
  await page.locator('.r-pausekey').tap();
  await page.getByRole('button', { name: 'Menu' }).tap();
  await page.getByRole('button', { name: 'Title screen' }).tap();
  const left = await page.evaluate(() => ({ time: (window as unknown as W).__casco.g.time, timber: (window as unknown as W).__casco.g.stores.timber }));
  expect(await page.evaluate((k) => localStorage.getItem(k)?.length ?? 0, SAVE)).toBeGreaterThan(1000);
  await page.reload();
  await expect(page.locator('.r-title')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Continue' }).tap();
  const back = await page.evaluate(() => ({ time: (window as unknown as W).__casco.g.time, timber: (window as unknown as W).__casco.g.stores.timber, ring: !!(window as unknown as W).__casco.g.ring }));
  expect(back.ring).toBe(true);
  expect(back.time).toBeGreaterThanOrEqual(left.time - 0.5);
  expect(Math.abs(back.timber - left.timber)).toBeLessThan(25);
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__casco.g.time)).toBeGreaterThan(back.time);
});

test('the small map opens an engraved chart: tap a place, pinch, pan, double tap, one tap closes', async ({ page }) => {
  await newGame(page);
  // a new game knows only home; show the whole country, as a player who has explored it sees it
  await page.evaluate(() => { for (const p of (window as unknown as W).__casco.g.places) p.known = true; });
  await page.locator('.r-map').tap();
  const chart = page.locator('.r-chart'), area = chart.locator('.r-chartarea'), sheet = page.locator('.r-placecard');
  await expect(chart).toBeVisible();
  await expect(sheet).toBeHidden();
  const box = (await area.boundingBox())!;
  const keys = () => chart.locator('.r-place:not([hidden])').evaluateAll((list) => list.map((e) => {
    const [x, y] = e.getAttribute('data-at')!.split(',').map(Number);
    const r = e.getBoundingClientRect();
    return { id: e.getAttribute('data-place')!, x, y, w: r.width, h: r.height };
  }));
  const all = await keys();
  expect(all.length).toBeGreaterThanOrEqual(3);
  for (const k of all) {
    expect(Math.min(k.w, k.h), `${k.id} touch area`).toBeGreaterThanOrEqual(44);
    if (k.id === 'home' || !(await page.evaluate((id) => (window as unknown as W).__casco.g.places.some((p) => (p as { id?: string }).id === id), k.id))) continue;
    await page.touchscreen.tap(box.x + k.x, box.y + k.y);
    await expect(sheet.getByRole('button', { name: 'Look there' }), `sheet for ${k.id}`).toBeVisible();
    await sheet.getByRole('button', { name: 'Close' }).tap();
    await expect(sheet).toBeHidden();
  }
  // double tap on open parchment looks closer and does not leave the chart
  const open2 = [0.5, 0.3, 0.7, 0.2, 0.8].flatMap((fy) => [0.5, 0.3, 0.7].map((fx) => ({ x: box.width * fx, y: box.height * fy })));
  const before = await keys(), home = before.find((p) => p.id === 'home')!;
  const free = open2.find((p) => before.every((k) => Math.hypot(k.x - p.x, k.y - p.y) > 60))!;
  await page.touchscreen.tap(box.x + free.x, box.y + free.y);
  await page.touchscreen.tap(box.x + free.x, box.y + free.y);
  await expect.poll(async () => { const h = (await keys()).find((p) => p.id === 'home'); return h ? `${h.x},${h.y}` : ''; }).not.toBe(`${home.x},${home.y}`);
  await expect(chart).toBeVisible();
  await expect(sheet).toBeHidden();
  // an aim opens its place or the chapter's steps
  await chart.locator('.r-aim').first().tap();
  const opened = page.locator('.scrim');
  await expect(opened).toBeVisible();
  await opened.getByRole('button', { name: /^(Close|Done)$/ }).tap();
  await expect(opened).toBeHidden();
  await chart.getByRole('button', { name: 'Close the chart' }).tap();
  await expect(chart).toBeHidden();
});

test('a company has its six orders on a panel no taller than a third of the screen', async ({ page }) => {
  await newGame(page);
  await page.evaluate(() => {
    const hook = (window as unknown as W).__casco;
    hook.select({ kind: 'company', id: hook.g.companies.find((c) => c.side === 'town')!.id });
  });
  const panel = page.locator('.r-panel');
  await expect(panel.locator('.r-key')).toHaveCount(6);
  expect((await panel.boundingBox())!.height).toBeLessThan(page.viewportSize()!.height / 3);
  for (const key of await panel.locator('.r-key').all()) {
    expect((await key.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await answered(page, await key.textContent() ?? 'a key', () => key.tap({ force: true }));
    const sheet = page.locator('.r-placecard');
    if (await sheet.isVisible()) await sheet.getByRole('button', { name: 'Close' }).tap();
  }
});

/** does what the goal line says by calling the sim, so a test can reach later steps quickly */
const onward = (page: Page, seconds: number) => page.evaluate((s) => {
  type Id = { id: number };
  type Q = { id: string; dig?: number; skill?: { company: number; skill: string }; order?: { who: Id; to: unknown }; act?: { place: string; act: string }; also?: Q | null; lead: { open: string; id?: number | string; type?: string; store?: string } | null };
  const h = (window as unknown as { __casco: { g: { event: string | null; phase: string }; sim: Record<string, (...a: unknown[]) => unknown> } }).__casco;
  const follow = (q: Q | null | undefined) => {
    if (!q) return;
    if (q.dig !== undefined) h.sim.dig(h.g, q.dig);
    else if (q.skill) h.sim.skill(h.g, q.skill.company, q.skill.skill);
    else if (q.order) h.sim.order(h.g, q.order.who, q.order.to);
    else if (q.act) h.sim.placeDo(h.g, q.act.place, q.act.act);
    else if (q.lead?.open === 'build') h.sim.build(h.g, q.lead.type);
    else if (q.lead?.open === 'workers') h.sim.shift(h.g, q.lead.store, 1);
    else if (q.lead?.open === 'place') h.sim.placeDo(h.g, q.lead.id, 'go');
    else if (q.id === 'villager') h.sim.train(h.g, q.lead?.id, 'villager');
    else if (q.id === 'bell') h.sim.bell(h.g);
    else if (q.id === 'volley') h.sim.volley(h.g, q.lead?.id);
  };
  for (let t = 0; t < s && h.g.phase === 'play'; t += 2) {
    if (h.g.event) h.sim.choose(h.g, h.g.event, 0);
    h.sim.step(h.g, 2);
    const q = h.sim.goal(h.g) as Q | null;
    follow(q);
    follow(q?.also);
  }
}, seconds);

/** close whatever card, sheet, panel or strip is up, the way a player does */
async function shut(page: Page) {
  for (let i = 0; i < 4; i++) {
    const card = page.locator('.scrim');
    if (!(await card.count())) break;
    await page.waitForTimeout(450);
    await tapIf(card.getByRole('button', { name: /^(Begin|Carry on|Close|Done|Later|Not yet)$/ })) || await tapIf(card.locator('.r-choice'));
  }
  await tapIf(page.getByRole('button', { name: 'Close the chart' }));
  await tapIf(page.locator('.r-placing').getByRole('button', { name: 'Cancel' }));
  await tapIf(page.locator('.r-strip:visible .r-x, .r-panel:visible .r-x, .r-tray:visible .r-x'));
}

const goalIsOnTop = (page: Page) => page.evaluate(() => {
  const r = document.querySelector('.r-ribbon')!.getBoundingClientRect();
  const over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return over?.closest('.r-ribbon') ? '' : String(over?.closest('[class]')?.className);
});

/** what a player could see change: words, sheets, what glows, where the map stands */
const shows = (page: Page) => page.evaluate(() => {
  const view = (window as unknown as { __casco: { view: { toScreen(p: { x: number; y: number }): { x: number; y: number } } } }).__casco.view.toScreen({ x: 100, y: 90 });
  const up = [...document.querySelectorAll('.r-toast, .r-panel, .r-strip, .r-tray, .r-placing, .scrim, .r-chart, .lead')]
    .filter((e) => (e as HTMLElement).checkVisibility()).map((e) => `${e.className}:${e.textContent}`);
  return `${up.join('|')} @${Math.round(view.x / 4)},${Math.round(view.y / 4)}`;
});

test('through three chapters nothing covers the goal line, and tapping it always shows something', async ({ page }) => {
  await newGame(page);
  const tried = new Set<string>(), covered: string[] = [], mute: string[] = [];
  for (let turn = 0; turn < 260 && tried.size < 60; turn++) {
    const now = await page.evaluate(() => {
      const h = (window as unknown as { __casco: { g: { chapters: { done: object } }; sim: { goal(g: unknown): { id: string; text: string } | null } } }).__casco;
      return { done: Object.keys(h.g.chapters.done).length, goal: h.sim.goal(h.g) };
    });
    if (now.done >= 3) break;
    const under = await goalIsOnTop(page);
    if (under) covered.push(`${now.goal?.text}: under ${under}`);
    const key = `${now.goal?.id} ${now.goal?.text.replace(/\d+/g, 'n')}`;
    if (!(await page.locator('.scrim').count()) && now.goal && !tried.has(key)) {
      tried.add(key);
      await shut(page);
      await page.evaluate(() => { const t = document.querySelector<HTMLElement>('.r-toast'); if (t) t.hidden = true; });
      const before = await shows(page);
      await page.locator('.r-ribbon').tap();
      const changed = await expect.poll(() => shows(page), { timeout: 2500 }).not.toBe(before).then(() => true, () => false);
      if (!changed) mute.push(now.goal.text);
      const after = await goalIsOnTop(page);
      if (after) covered.push(`after tapping "${now.goal.text}": under ${after}`);
    }
    await shut(page);
    await onward(page, 8);
    await page.waitForTimeout(250);
  }
  expect(covered, 'goal line covered').toEqual([]);
  expect(mute, `goals that did nothing, of ${tried.size}`).toEqual([]);
  expect(tried.size).toBeGreaterThan(5);
});

for (const timber of [450, 40]) {
  test(`a stranger builds the palisade from the build tray with ${timber} timber`, async ({ page }) => {
    await newGame(page);
    await page.evaluate((n) => { (window as unknown as W).__casco.g.stores.timber = n; }, timber);
    await page.getByRole('button', { name: 'Build', exact: true }).tap();
    const tile = page.locator('.r-bt[data-type=stockade]');
    await expect(tile).toBeInViewport();
    await tile.tap();
    await page.getByRole('button', { name: 'Build here' }).tap();
    const ring = () => page.evaluate(() => (window as unknown as W).__casco.g.ring);
    if (timber > 100) {
      await expect(toast(page)).toHaveText(/ started\.$/);
      await expect.poll(async () => (await ring())?.built ?? 0, { timeout: 60_000 }).toBeGreaterThan(0.05);
    } else {
      await expect(toast(page)).toContainText('more timber');
      const plus = page.locator('.r-strip .r-step').nth(1);
      await expect(plus).toBeVisible();
      await expect(plus).toHaveClass(/lead/);
      await plus.tap();
      await expect.poll(async () => (await ring())?.waiting, { timeout: 90_000 }).toBe(false);
    }
  });
}

test('no panel passes the right edge, whatever is chosen', async ({ page }) => {
  await newGame(page);
  const out = await page.evaluate(async () => {
    type B = { id: number; type: string; built: number; hp: number; maxHp: number; queue: unknown[]; waiting: boolean; ruin: boolean };
    const h = (window as unknown as { __casco: { g: { age: number; next: number; buildings: B[]; companies: { id: number }[]; villagers: { id: number }[]; stores: Record<string, number> }; sim: { ORDER: string[] }; select(t: unknown): void } }).__casco;
    const frame = () => new Promise((r) => setTimeout(r, 350));
    const wide: string[] = [];
    const look = (what: string) => {
      for (const e of document.querySelectorAll<HTMLElement>('.r-panel *')) {
        const r = e.getBoundingClientRect();
        if (r.width && (r.right > window.innerWidth + 0.5 || r.left < -0.5)) { wide.push(`${what}: ${e.className || e.tagName} ${Math.round(r.right)}`); break; }
      }
    };
    h.g.age = 4;
    Object.assign(h.g.stores, { food: 999, timber: 999, coin: 999 });
    const like = h.g.buildings.find((b) => b.type === 'centre')!;
    for (const type of h.sim.ORDER) {
      let b = h.g.buildings.find((q) => q.type === type);
      if (!b) { b = { ...structuredClone(like), id: h.g.next++, type, built: 1, queue: [], waiting: false, ruin: false }; h.g.buildings.push(b); }
      h.select({ kind: 'building', id: b.id });
      await frame();
      look(type);
    }
    h.select({ kind: 'company', id: h.g.companies[0].id }); await frame(); look('company');
    h.select({ kind: 'villager', id: h.g.villagers[0].id }); await frame(); look('villager');
    return wide;
  });
  expect(out).toEqual([]);
});

test('the title leads to the campaign, and back out of a saved copy', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'The Revolution, 1774' }).tap();
  await expect(page.locator('#war')).toBeVisible();
  await expect(page).toHaveTitle('Boston, 1774');
  await page.screenshot({ path: `.qa-screenshots/war4-title-${test.info().project.name}.png` });
});
