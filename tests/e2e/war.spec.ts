/** The campaign screens on the built page, driven by taps on what is visible. Pictures go to .qa-screenshots/war3-*.png. */
import { expect, test, type Page } from '@playwright/test';

const URL_ = './?test=1&seed=7';

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // WebKit reports the style Playwright itself adds while it takes a picture
  page.on('console', (m) => { if (m.type() === 'error' && !/Refused to apply a stylesheet/.test(m.text())) errors.push(m.text()); });
  await page.goto(URL_);
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL_);
  await page.evaluate(() => document.fonts.ready);
});
test.afterEach(() => { expect(errors).toEqual([]); });

const phase = (page: Page) => page.locator('#war').getAttribute('data-phase');
const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(700);
  await page.screenshot({ path: `.qa-screenshots/war3-${name}-${test.info().project.name.split('-')[1]}.png` });
};

/** everything on screen can be read, reached and is big enough */
async function audit(page: Page, where: string, opening = false) {
  await page.waitForTimeout(600);
  // a panel still sliding in is not yet where it will stand
  await page.evaluate(() => Promise.all([...document.querySelectorAll('.w-sheet, .w-card, .w-scrim')].flatMap((el) => el.getAnimations())
    .filter((an) => Number.isFinite(an.effect?.getComputedTiming().endTime as number)).map((an) => an.finished.catch(() => null))));
  // the camera eases home: look once it has stopped
  if (opening) await page.waitForFunction(() => {
    const land = document.querySelector<HTMLElement>('.w-land')!, w = window as any;
    const still = w.__was === land.style.transform;
    w.__was = land.style.transform;
    return still;
  }, null, { polling: 400 });
  const bad = await page.evaluate((opening) => {
    const out: string[] = [];
    const W = innerWidth, H = innerHeight;
    const seen = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
    const name = (el: Element) => (el.getAttribute('aria-label') || el.textContent || el.className.toString()).trim().slice(0, 40);
    const modal = document.querySelector('.w-scrim, .w-sheet, .w-title');
    for (const b of document.querySelectorAll('button')) {
      if (!seen(b)) continue;
      // what lies under an open card, or has scrolled out of its list, is not on offer
      if (modal && !modal.contains(b)) continue;
      // once the map has been moved, what lies on it may pass under the bars
      if (!opening && b.matches('.w-town, .w-army')) continue;
      const r = b.getBoundingClientRect();
      const list = b.closest('.w-list, .w-scroll');
      if (list) { const l = list.getBoundingClientRect(); if (r.top < l.top - 1 || r.bottom > l.bottom + 1) continue; }
      if (r.width < 47.5 || r.height < 47.5) out.push(`small ${name(b)} ${r.width}x${r.height}`);
      if (r.left < -0.5 || r.right > W + 0.5 || r.top < -0.5 || r.bottom > H + 0.5) out.push(`outside ${name(b)}`);
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!hit || !b.contains(hit)) out.push(`covered ${name(b)} by ${hit?.className}`);
    }
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement!;
      if (!n.textContent!.trim() || !seen(el) || el.closest('.w-army small, svg, noscript, script')) continue;
      if (parseFloat(getComputedStyle(el).fontSize) < 16) out.push(`tiny text ${n.textContent!.trim().slice(0, 30)}`);
    }
    for (const el of document.querySelectorAll('.w-card, .w-sheet, .w-field-panel, .w-titlebox')) {
      const r = el.getBoundingClientRect();
      if (r.top < -0.5 || r.bottom > H + 0.5 || r.left < -0.5 || r.right > W + 0.5) out.push(`panel outside ${el.className}`);
      if (el.scrollHeight > el.clientHeight + 2) out.push(`panel cut ${el.className} ${el.scrollHeight}>${el.clientHeight}`);
    }
    for (const t of document.querySelectorAll('.w-sheet h2, .w-card h1, .w-field-panel h2')) {
      const r = t.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (seen(t) && !t.closest('section')!.contains(hit)) out.push(`heading covered ${name(t)}`);
    }
    if (opening) {
      const marks = [...document.querySelectorAll('.w-town span, .w-army')].filter(seen);
      const bars = [...document.querySelectorAll('.w-toprow, .w-goal, .w-keys')].filter(seen);
      for (let i = 0; i < marks.length; i++) {
        const a = marks[i].getBoundingClientRect();
        const label = name(marks[i].closest('button')!);
        if (a.left < 0 || a.right > W || a.top < 0 || a.bottom > H) out.push(`mark outside ${label}`);
        for (const other of [...marks.slice(i + 1), ...bars]) {
          const b = other.getBoundingClientRect();
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`overlap ${label} with ${name(other.closest('button') ?? other)}`);
        }
      }
    }
    return out;
  }, opening);
  expect.soft(bad, where).toEqual([]);
}

const newGame = async (page: Page, level = 'fair') => { await page.locator(`[data-level="${level}"]`).tap(); };
async function answerNews(page: Page) {
  for (let i = 0; i < 4 && (await phase(page)) === 'news'; i++) await page.locator('[data-answer]').first().tap();
}

/** where each painted town's name stands from its pin */
const offsets = (page: Page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll<HTMLElement>('.w-pin')].map((pin) => {
  const a = pin.getBoundingClientRect(), b = document.querySelector(`.w-town[data-town="${pin.dataset.pin}"] span`)!.getBoundingClientRect();
  return [pin.dataset.pin!, [Math.round(b.x + b.width / 2 - a.x), Math.round(b.y + b.height / 2 - a.y)]];
})));
function same(now: Record<string, number[]>, was: Record<string, number[]>, where: string) {
  for (const [town, [x, y]] of Object.entries(was)) {
    // Boston's name is bigger when lit and nothing else may change it
    expect(Math.abs(now[town][0] - x), `${town} across, ${where}`).toBeLessThanOrEqual(2);
    expect(Math.abs(now[town][1] - y), `${town} down, ${where}`).toBeLessThanOrEqual(2);
  }
}

/** follow the line at the top until there are no orders left or it has nothing to say */
async function orderByHint(page: Page) {
  for (let i = 0; i < 6; i++) {
    const before = await page.evaluate(() => (window as any).__war.w.orders.length);
    const none = await page.evaluate(() => { const s = (window as any).__war; return s.w.orders.length >= s.w.ordersMax || !s.sim.hint(s.w); });
    if (none) return;
    await page.locator('.w-goal').tap();
    await expect(page.locator('.w-opt.lit')).toBeVisible();
    await page.locator('.w-give').tap();
    await expect.poll(() => page.evaluate(() => (window as any).__war.w.orders.length)).toBe(before + 1);
  }
}

/** one step of whatever the screen is asking for; returns the phase it acted on */
async function step(page: Page): Promise<string> {
  const p = (await phase(page))!;
  if (p === 'news') await page.locator('[data-answer]').first().tap();
  else if (p === 'orders') { await orderByHint(page); await page.locator('[data-go="play"]').tap(); }
  else if (p === 'playing') await page.locator('[data-go="skip"]').tap({ timeout: 3000 }).catch(() => {});
  else if (p === 'battle') {
    const on = page.locator('.w-over button');
    if (await on.count()) await on.tap();
    else await page.locator('[data-tactic]:not(.blocked)').first().tap();
  } else if (p === 'mirror') await page.getByRole('button', { name: 'Go on' }).tap();
  return p;
}

test('the first three taps each change the screen', async ({ page }) => {
  await audit(page, 'title');
  await shot(page, '1-title');
  await newGame(page);
  await expect(page.getByRole('dialog', { name: 'News' })).toBeVisible();
  await audit(page, 'news');
  await shot(page, '2-news');
  await answerNews(page);
  await expect(page.locator('.w-goal')).toBeVisible();
  await audit(page, 'opening map', true);
  await shot(page, '3-map');
  await page.locator('.w-goal').tap();
  await expect(page.locator('.w-sheet .w-opt.lit')).toBeVisible();
  await audit(page, 'town from hint');
  await shot(page, '4-town');
});

test('hint to order, see it, undo it', async ({ page }) => {
  await newGame(page);
  await answerNews(page);
  const coin = () => page.evaluate(() => (window as any).__war.w.stores.coin as number);
  const before = await coin();
  await page.locator('.w-goal').tap();
  await page.locator('.w-give').tap();
  await expect(page.locator('[data-go="orders"]')).toContainText('1 given');
  await audit(page, 'with an order', true);
  await page.locator('[data-go="orders"]').tap();
  await audit(page, 'orders');
  await shot(page, '5-orders');
  await page.locator('[data-undo]').tap();
  await expect(page.locator('[data-go="orders"]')).toBeHidden();
  expect(await coin()).toBe(before);
});

test('every town and person opens, and every blocked choice answers a tap', async ({ page }) => {
  await newGame(page);
  await answerNews(page);
  let tapped = 0;
  const tapBlocked = async () => {
    const blocked = page.locator('.w-opt.blocked');
    for (let i = 0; i < (await blocked.count()); i++) {
      await page.evaluate(() => document.querySelector('.w-toast')!.classList.remove('on'));
      await blocked.nth(i).tap({ force: true });
      await expect(page.locator('.w-toast.on')).toBeVisible();
      tapped++;
    }
  };
  for (const id of await page.locator('.w-town').evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.town!))) {
    await page.locator(`.w-town[data-town="${id}"]`).tap();
    await expect(page.locator('.w-town-sheet'), id).toBeVisible();
    await audit(page, `town ${id}`);
    await tapBlocked();
    for (const who of await page.locator('[data-send]:not(.blocked)').evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.send!))) {
      await page.locator(`[data-send="${who}"]`).tap();
      await expect(page.locator('.w-person-sheet .w-says')).toBeVisible();
      await audit(page, `${who} to ${id}`);
      await tapBlocked();
      await page.getByRole('button', { name: 'Back' }).tap();
    }
    await page.getByRole('button', { name: 'Back' }).tap();
    await page.waitForTimeout(700);
  }
  await page.locator('[data-go="boston"]').tap();
  await shot(page, '6-boston');
  await page.getByRole('button', { name: 'Back' }).tap();
  await page.locator('[data-go="people"]').tap();
  await audit(page, 'people');
  await shot(page, '7-people');
  await page.locator('[data-person="adams"]').tap();
  await tapBlocked();
  await page.locator('[data-to]:not(.blocked)').first().tap();
  await expect(page.locator('.w-person-sheet .w-opt.lit')).toBeVisible();
  await audit(page, 'adams from the people list');
  await shot(page, '7-adams');
  await page.getByRole('button', { name: 'Back' }).tap();
  await page.getByRole('button', { name: 'Back' }).tap();
  await page.locator('[data-go="people"]').tap();
  await page.getByRole('button', { name: 'Back' }).tap();
  await page.locator('.w-season').tap();
  await audit(page, 'your war');
  expect(tapped).toBeGreaterThan(0);
});

test('a season plays on the map, and a reload in the middle carries on', async ({ page }) => {
  await newGame(page);
  await answerNews(page);
  await orderByHint(page);
  await page.locator('[data-go="play"]').tap();
  await expect(page.locator('.w-caption')).toBeVisible();
  await page.waitForTimeout(600);
  await audit(page, 'playing');
  await shot(page, '8-playing');
  await page.locator('[data-go="faster"]').tap();
  const read = () => page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('casco.war.v1')!);
    return { season: (window as any).__war.w.season.n, beats: s.play?.units.length ?? 0, caption: s.play?.units[0]?.text ?? '' };
  });
  const before = await read();
  expect(before.beats).toBeGreaterThan(0);
  await page.reload();
  await page.getByRole('button', { name: 'Carry on' }).tap();
  await expect(page.locator('.w-caption')).toHaveText(before.caption);
  expect(await read()).toEqual(before);
  // it ends by itself
  await page.evaluate(() => (window as any).__war.speed(12));
  await expect.poll(() => phase(page), { timeout: 30_000 }).not.toBe('playing');
});

for (const level of ['easy', 'hard']) {
  test(`a whole war on ${level}, following the hint`, async ({ page }) => {
    await newGame(page, level);
    const met = new Set<string>();
    let placed: Record<string, number[]> | null = null;
    for (let i = 0; i < 160; i++) {
      const p = (await phase(page))!;
      if (p === 'end') break;
      if (p === 'orders' || p === 'playing') {
        if (!placed) { await page.waitForTimeout(1200); placed = await offsets(page); expect(Object.keys(placed)).toHaveLength(10); }
        else same(await offsets(page), placed, `${p} step ${i}`);
      }
      if (!met.has(p)) {
        met.add(p);
        if (p === 'battle' || p === 'mirror') { await audit(page, p); await shot(page, `9-${p}-${level}`); }
      }
      if (p === 'battle' && !met.has('round') && !(await page.locator('.w-over').count())) {
        await step(page);
        met.add('round');
        await page.waitForTimeout(100);
        await audit(page, 'battle after a round');
        await shot(page, `9-battle-round-${level}`);
        continue;
      }
      if (p === 'orders' && !met.has('later') && (await page.evaluate(() => (window as any).__war.w.season.n)) >= 3) {
        met.add('later');
        await audit(page, 'map in a later season', true);
        await shot(page, `10-later-${level}`);
      }
      await step(page);
      if (p === 'playing') await page.waitForTimeout(50);
    }
    expect(await phase(page)).toBe('end');
    await audit(page, 'ending');
    await shot(page, `11-end-${level}`);
    console.log(level, [...met].join(' '), await page.evaluate(() => (window as any).__war.w.ending.id));
    await page.getByRole('button', { name: 'New game' }).tap();
    await expect(page.locator('[data-level="fair"]')).toBeVisible();
  });
}

test('the map pans, zooms and never shows an empty edge; frame times', async ({ page }) => {
  await newGame(page);
  await answerNews(page);
  await page.evaluate(() => {
    const { w, sim } = (window as any).__war;
    const all = ['meeting house', 'press', 'powder mill', 'wharf', 'drill ground', 'battery', 'hidden arms'];
    for (const t of Object.values(w.towns) as any[]) t.built = t.id === 'boston' ? all.slice(0, 4) : ['meeting house', 'wharf', 'drill ground'];
    for (const t of Object.values(w.towns) as any[]) t.route = t.id !== 'boston';
    const base = w.armies[0];
    for (const [i, at] of ['concord', 'salem', 'worcester'].entries()) w.armies.push({ ...base, id: `extra${i}`, at, men: 900 });
    localStorage.setItem('casco.war.v1', JSON.stringify({ war: sim.save(w), play: null }));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Carry on' }).tap();
  await expect(page.locator('[data-built="salem:meeting house"][data-painted]')).toBeAttached({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  await shot(page, '12-built');
  const before = await offsets(page);
  const result = await page.evaluate(async () => {
    const map = document.querySelector('.w-map') as HTMLElement, land = document.querySelector('.w-land') as HTMLElement;
    const fire = (type: string, id: number, x: number, y: number) => map.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, isPrimary: id === 1, pointerType: 'touch' }));
    const times: number[] = [];
    let last = 0, bad = 0;
    const next = () => new Promise<void>((done) => requestAnimationFrame((t) => { if (last) times.push(t - last); last = t; done(); }));
    // the sheet may start below the top bar and the hint, on the wood it lies on; nowhere else may it end
    const head = document.querySelector('.w-goal')!.getBoundingClientRect().bottom;
    const check = () => { const r = land.getBoundingClientRect(); if (r.left > 0.5 || r.top > head + 1 || r.right < innerWidth - 0.5 || r.bottom < innerHeight - 0.5) bad++; };
    fire('pointerdown', 1, 200, 400);
    for (let i = 0; i < 90; i++) { fire('pointermove', 1, 200 + Math.sin(i / 12) * 260, 400 + Math.cos(i / 15) * 320); await next(); check(); }
    fire('pointerdown', 2, 240, 440);
    for (let i = 0; i < 90; i++) { const d = 20 + Math.abs(Math.sin(i / 20)) * 260; fire('pointermove', 1, 196 - d / 2, 400 - d / 2); fire('pointermove', 2, 196 + d / 2, 400 + d / 2); await next(); check(); }
    fire('pointerup', 1, 0, 0); fire('pointerup', 2, 0, 0);
    times.sort((a, b) => a - b);
    return { bad, median: times[times.length >> 1], p95: times[Math.floor(times.length * 0.95)] };
  });
  console.log('frames', test.info().project.name, JSON.stringify(result));
  expect(result.bad).toBe(0);
  // names keep to their pins through panning and pinching
  same(await offsets(page), before, 'after panning');
  await shot(page, '12-zoomed');
});

test('no name or army collides at the opening view on three phones', async ({ page }) => {
  await newGame(page);
  await answerNews(page);
  for (const [width, height] of [[375, 667], [393, 852], [430, 932]]) {
    await page.setViewportSize({ width, height });
    await page.reload();
    await page.getByRole('button', { name: 'Carry on' }).tap();
    await audit(page, `opening ${width}x${height}`, true);
    await expect(page.locator('.w-pin')).toHaveCount(10);
  }
});

test('what is built can be seen, and a season takes no more than twenty seconds', async ({ page }) => {
  await newGame(page);
  await answerNews(page);
  const built = await page.evaluate(() => {
    const { w, sim } = (window as any).__war;
    const choice = Object.keys(w.towns).flatMap((t) => sim.choices(w, t)).find((c: any) => c.kind === 'build' && !c.blocked && /meeting|wharf/i.test(c.title));
    return { town: choice.town as string, title: choice.title as string };
  });
  await page.locator(`.w-town[data-town="${built.town}"]`).tap();
  await page.locator('.w-opt', { hasText: built.title }).tap();
  await audit(page, 'a build lit');
  await shot(page, '13-lit-build');
  await page.locator('.w-give').tap();
  await orderByHint(page);
  const t0 = Date.now();
  await page.locator('[data-go="play"]').tap();
  await expect(page.locator(`[data-built^="${built.town}:"][data-painted]`)).toBeAttached({ timeout: 22_000 });
  await shot(page, '13-rising');
  await expect(page.locator('.w-caption.sum')).toBeVisible({ timeout: 22_000 });
  await page.waitForTimeout(900);
  await audit(page, 'the season summed');
  await shot(page, '13-summed');
  await expect.poll(() => phase(page), { timeout: 22_000 }).not.toBe('playing');
  console.log('season seconds', (Date.now() - t0) / 1000);
  expect(Date.now() - t0).toBeLessThan(21_500);
  await answerNews(page);
  await expect(page.locator(`[data-built^="${built.town}:"]`).first()).toBeInViewport();
});

test('a war in progress is not thrown away by one tap on the title', async ({ page }) => {
  await newGame(page);
  await answerNews(page);
  await page.reload();
  for (const level of ['easy', 'fair', 'hard']) {
    await page.locator(`[data-level="${level}"]`).tap();
    await expect(page.getByRole('alertdialog')).toContainText('Leave this war?');
    await expect(page.getByRole('alertdialog')).toContainText('It is autumn 1774.');
    await audit(page, `leave ${level}`);
    await shot(page, '14-leave');
    await page.getByRole('button', { name: 'Keep playing' }).tap();
    await expect.poll(() => phase(page)).toBe('orders');
    await page.reload();
  }
});

test('names stand clear of their pins when the lettering arrives late', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 393, height: 852 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.route('**/*.woff2', async (route) => { await new Promise((r) => setTimeout(r, 4000)); await route.continue(); });
  await page.goto(URL_, { waitUntil: 'commit' });
  await newGame(page);
  await answerNews(page);
  await page.waitForTimeout(6000);
  const gap = await page.evaluate(() => {
    const pin = document.querySelector('[data-pin="newburyport"]')!.getBoundingClientRect();
    return pin.x - document.querySelector('.w-town[data-town="newburyport"] span')!.getBoundingClientRect().right;
  });
  expect(gap).toBeGreaterThan(6);
  await context.close();
});

test('the address the campaign was first tried at forwards to the game', async ({ page }) => {
  await page.goto('war.html');
  await expect(page.locator('[data-level="fair"]')).toBeVisible();
  expect(new URL(page.url()).pathname.endsWith('war.html')).toBe(false);
  await expect(page.locator('.w-version')).toHaveText(/^Version \d/);
});
