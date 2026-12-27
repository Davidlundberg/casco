/** The campaign screens on the built page, driven by taps on what is visible. Pictures for review go to .qa-screenshots/long-*.png. */
import { expect, test, type Page } from '@playwright/test';

const URL_ = './?test=1&seed=7';

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // WebKit reports the style Playwright itself adds while it takes a picture
  // WebKit also reports the service worker it was still fetching when the test loaded the page again
  page.on('console', (m) => { if (m.type() === 'error' && !/Refused to apply a stylesheet|sw\.js due to access control/.test(m.text())) errors.push(m.text()); });
  await page.goto(URL_);
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL_);
  await page.evaluate(() => document.fonts.ready);
});
test.afterEach(() => { expect(errors).toEqual([]); });

const phase = (page: Page) => page.locator('#war').getAttribute('data-phase');
/** the named pictures are the phone's own, one screen each */
const shot = async (page: Page, name: string) => {
  if (test.info().project.name !== 'webkit-393') return;
  await page.waitForTimeout(900);
  await page.screenshot({ path: `.qa-screenshots/long-${name}.png`, scale: 'css' });
};
const get = <T>(page: Page, expr: string) => page.evaluate(`(() => { const { w, sim } = window.__war; return (${expr}); })()`) as Promise<T>;
const back = (page: Page) => page.getByRole('button', { name: 'Back', exact: true }).tap();

/** everything on screen can be read, reached and is big enough */
async function audit(page: Page, where: string, opening = false) {
  await page.waitForTimeout(500);
  // a panel still sliding in is not yet where it will stand
  await page.evaluate(() => Promise.all([...document.querySelectorAll('.w-sheet, .w-card, .w-scrim, .w-date, .w-piece, .w-army')].flatMap((el) => el.getAnimations())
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
    const modal = document.querySelector('.w-ask') ?? document.querySelector('.w-scrim, .w-sheet, .w-title');
    for (const b of document.querySelectorAll('button')) {
      if (!seen(b)) continue;
      // what lies under an open card, or has scrolled out of its list, is not on offer
      if (modal && !modal.contains(b)) continue;
      // once the map has been moved, what lies on it may pass under the bars
      if (!opening && b.matches('.w-town, .w-army, .w-piece')) continue;
      const r = b.getBoundingClientRect();
      const list = b.closest('.w-list, .w-scroll');
      if (list) { const l = list.getBoundingClientRect(); if (r.top < l.top - 1 || r.bottom > l.bottom + 1) continue; }
      if (r.width < 43.5 || r.height < 43.5) out.push(`small ${name(b)} ${r.width}x${r.height}`);
      if (r.left < -0.5 || r.right > W + 0.5 || r.top < -0.5 || r.bottom > H + 0.5) out.push(`outside ${name(b)}`);
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!hit || !b.contains(hit)) out.push(`covered ${name(b)} by ${hit?.className}`);
    }
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement!;
      if (!n.textContent!.trim() || !seen(el) || el.closest('svg, noscript, script')) continue;
      if (parseFloat(getComputedStyle(el).fontSize) < 12) out.push(`tiny text ${n.textContent!.trim().slice(0, 30)}`);
    }
    for (const el of document.querySelectorAll('.w-card, .w-sheet, .w-field-panel, .w-titlebox, .w-ways, .w-goal, .w-toprow')) {
      if (!seen(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.top < -0.5 || r.bottom > H + 0.5 || r.left < -0.5 || r.right > W + 0.5) out.push(`panel outside ${el.className}`);
      if (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2) out.push(`panel cut ${el.className} ${el.scrollWidth}x${el.scrollHeight}>${el.clientWidth}x${el.clientHeight}`);
    }
    // nothing scrolls sideways
    for (const el of [document.documentElement, ...document.querySelectorAll('.w-list, .w-scroll')]) {
      if (el.scrollWidth > el.clientWidth + 1) out.push(`sideways scroll ${el.className}`);
    }
    // the goal plate is never under a sheet or a card
    const plate = document.querySelector('.w-goal');
    if (plate && seen(plate) && !document.querySelector('.w-battle')) {
      const a = plate.getBoundingClientRect();
      for (const s of document.querySelectorAll('.w-sheet, .w-card')) {
        const b = s.getBoundingClientRect();
        if (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`goal plate covered by ${s.className}`);
      }
    }
    for (const t of document.querySelectorAll('.w-sheet h2, .w-card h1, .w-field-panel h2')) {
      const r = t.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!document.querySelector('.w-ask') && seen(t) && !t.closest('section')!.contains(hit)) out.push(`heading covered ${name(t)}`);
    }
    if (opening) {
      const marks = [...document.querySelectorAll('.w-town span:not(span span), .w-army, .w-piece')].filter(seen);
      const bars = [...document.querySelectorAll('.w-toprow, .w-goal, .w-hint, .w-idle, .w-keys')].filter(seen);
      for (let i = 0; i < marks.length; i++) {
        const a = marks[i].getBoundingClientRect();
        const label = name(marks[i].closest('button')!);
        if (a.left < 0 || a.right > W || a.top < 0 || a.bottom > H) out.push(`mark outside ${label}`);
        for (const other of [...marks.slice(i + 1), ...bars]) {
          const b = other.getBoundingClientRect();
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`overlap ${label} with ${name(other.closest("button") ?? other)}`);
        }
      }
    }
    return out;
  }, opening);
  expect.soft(bad, where).toEqual([]);
}

const newGame = async (page: Page, level = 'fair') => { await page.locator(`[data-level="${level}"]`).tap(); };
async function answerNews(page: Page) {
  for (let i = 0; i < 6 && (await phase(page)) === 'news'; i++) await page.locator('[data-answer]').first().tap();
}
async function start(page: Page, level = 'fair') {
  await newGame(page, level);
  await answerNews(page);
  await expect(page.locator('.w-hint')).toBeVisible();
}
/** set up a state the taps would take a long while to reach, then load it as a saved game */
async function load(page: Page, change: string) {
  await page.evaluate(`(() => { const { w, sim } = window.__war; ${change}; localStorage.setItem('casco.war.v2', JSON.stringify({ war: sim.save(w), play: null })); })()`);
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).tap();
}
const openTown = async (page: Page, id: string) => {
  await page.locator(`.w-town[data-town="${id}"]`).tap();
  await expect(page.locator('.w-town-sheet')).toBeVisible();
};
const tab = (page: Page, name: string) => page.locator(`[data-tab="${name}"]`).tap();
/** light an order and give it */
async function giveOrder(page: Page, key: string) {
  await page.locator(`[data-key="${key}"]`).tap();
  await page.locator('[data-go="give"]').tap();
  await goAhead(page);
}
/** say yes where a risk is put to the player */
async function goAhead(page: Page) {
  const go = page.locator('[data-go="go"]');
  if (await go.count()) await go.tap();
}

/** follow the line under the map until it has nothing to say, a few orders at most */
async function orderByHint(page: Page) {
  for (let i = 0; i < 6; i++) {
    const hint = await get<{ key: string } | null>(page, 'sim.hint(w)');
    if (!hint) return;
    const before = await get<number>(page, 'w.orders.length');
    await page.locator('.w-hint').tap();
    if (await page.locator('.w-policy.lit').count()) {
      await page.locator('.w-policy.lit').tap();
      await expect(page.locator('[data-policy="boycott"]')).toHaveAttribute('aria-checked', 'true');
      await page.locator('.w-sheet').getByRole('button', { name: 'Back', exact: true }).tap();
      continue;
    }
    if (await page.locator('.w-pieceplate').count()) {
      // a piece is in hand: tap the town it should go to, then the order
      const town = await get<string | null>(page, 'sim.hint(w).town');
      if (town) await page.locator(`.w-town[data-town="${town}"]`).tap();
      if ((await get<number>(page, 'w.orders.length')) === before) await page.locator(`.w-pieceplate [data-key="${hint.key}"]`).tap();
    } else {
      await expect(page.locator(`.w-sheet [data-key="${hint.key}"].lit`)).toBeVisible();
      await page.locator('[data-go="give"]').tap();
    }
    await goAhead(page);
    if (await page.locator('[data-go="begin"]').count()) { await page.locator('[data-go="notyet"]').tap(); return; }
    await expect.poll(() => get<number>(page, 'w.orders.length')).toBe(before + 1);
    await expect(page.locator('.w-hint')).toBeVisible();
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
async function toOrders(page: Page) {
  for (let i = 0; i < 60 && (await phase(page)) !== 'orders' && (await phase(page)) !== 'end'; i++) await step(page);
}

test('the title states the three roads, and a new game shows the goal plate', async ({ page }) => {
  await expect(page).toHaveTitle('Boston, 1765');
  await expect(page.locator('.w-title h1')).toHaveText('Boston, 1765');
  for (const road of ['By arms', 'By the purse', 'By union']) await expect(page.locator('.w-ways')).toContainText(road);
  await audit(page, 'title');
  await shot(page, '01-title');
  await page.evaluate(() => localStorage.setItem('casco.war.v1', 'old'));
  await page.reload();
  expect(await page.evaluate(() => localStorage.getItem('casco.war.v1'))).toBeNull();
  await newGame(page);
  await expect(page.getByRole('dialog', { name: 'News' })).toBeVisible();
  await expect(page.locator('.w-goal')).toBeVisible();
  await audit(page, 'news');
  await shot(page, '06-news');
  await expect(page.locator('.w-real')).toHaveText('what was really done');
  await expect(page.locator('[data-answer].lit, [data-answer][aria-pressed="true"]')).toHaveCount(0);
  await answerNews(page);
  await expect(page.locator('.w-goal .w-roadline')).toHaveCount(3);
  await expect(page.locator('.w-temperline .w-tick')).toHaveCount(3);
  await expect(page.locator('.w-date')).toContainText('1765');
  for (const k of ['coin', 'powder', 'influence']) await expect(page.locator(`[data-store="${k}"] small`)).toHaveText(/^[+-]\d+$/);
  await expect(page.locator('.w-idle')).toContainText(/not acted|Tap .+, then /);
  await audit(page, 'opening map', true);
  await shot(page, '02-map');
});

test('build in a town: coin falls, the plot fills, and the town has it next turn', async ({ page }) => {
  await start(page);
  const coin = await get<number>(page, 'w.stores.coin');
  await openTown(page, 'boston');
  await audit(page, 'town, build');
  await shot(page, '03-town-build');
  const key = await get<string>(page, "sim.choices(w, 'boston').find((c) => c.group === 'Build' && !c.blocked).key");
  const level = await get<number>(page, `w.towns.boston.built.find((b) => b.id === '${key.split('|')[2]}')?.level ?? 0`);
  await giveOrder(page, key);
  await expect.poll(() => get<number>(page, 'w.stores.coin')).toBeLessThan(coin);
  await expect(page.locator('[data-store="coin"] b')).toHaveText(String(await get<number>(page, 'w.stores.coin')));
  await expect(page.locator('.w-plot.going')).toHaveCount(1);
  await expect(page.locator(`[data-key="${key}"] .w-why`)).toBeVisible();
  await back(page);
  await page.locator('[data-go="play"]').tap();
  await expect(page.locator('#war')).not.toHaveAttribute('data-phase', 'orders');
  await toOrders(page);
  const kind = key.split('|')[2];
  await openTown(page, 'boston');
  await expect(page.locator(`[data-built-plot="${kind}"] .w-pips i.on`)).toHaveCount(level + 1);
  await expect(page.locator(`[data-built="boston:${kind}"][data-painted]`)).toBeAttached({ timeout: 20_000 });
});

test('send a person, give a secret order with its risk, and undo one', async ({ page }) => {
  await start(page);
  await openTown(page, 'boston');
  await tab(page, 'People');
  const person = await get<{ key: string; person: string }>(page, "sim.choices(w, 'boston').find((c) => c.group === 'People' && !c.blocked)");
  const row = page.locator(`[data-key="${person.key}"]`);
  await expect(row.locator('.w-face')).toBeVisible();
  await expect(row.locator('.w-says')).toBeVisible();
  await audit(page, 'town, people');
  await giveOrder(page, person.key);
  await expect.poll(() => get<boolean>(page, `w.people['${person.person}'].spent`)).toBe(true);
  await tab(page, 'Secret');
  const secret = await get<{ key: string; risk: string }>(page, "sim.choices(w, 'boston').find((c) => c.group === 'Secret' && !c.blocked)");
  await expect(page.locator(`[data-key="${secret.key}"] .w-risk`)).toHaveText(secret.risk);
  await audit(page, 'town, secret');
  await shot(page, '04-town-secret');
  await giveOrder(page, secret.key);
  await expect.poll(() => get<number>(page, 'w.orders.length')).toBe(2);
  await back(page);
  await page.locator('[data-go="orders"]').tap();
  await audit(page, 'orders');
  const influence = await get<number>(page, 'w.stores.influence');
  await page.locator(`[data-undo="${secret.key}"]`).tap();
  await expect.poll(() => get<number>(page, 'w.orders.length')).toBe(1);
  expect(await get<number>(page, 'w.stores.influence')).toBeGreaterThanOrEqual(influence);
  await page.locator('[data-undo]').tap();
  await expect(page.locator('[data-go="orders"]')).toBeHidden();
});

test('the Cause sheet: thirteen colonies, three nations, a standing choice switched and an order abroad', async ({ page }) => {
  await start(page);
  await page.locator('.w-goal').tap();
  await expect(page.getByRole('dialog', { name: 'The cause' })).toBeVisible();
  await expect(page.locator('.w-seal')).toHaveCount(13);
  await expect(page.locator('.w-count')).toContainText('of 13 stand with you');
  await expect(page.locator('[data-road-card]')).toHaveCount(3);
  await expect(page.locator('.w-ticknames')).toHaveText('troopsarrestswar');
  await expect(page.locator('.w-nation')).toHaveCount(3);
  await audit(page, 'cause');
  await shot(page, '05-cause');
  const boycott = page.locator('[data-policy="boycott"]');
  await expect(boycott).toHaveAttribute('aria-checked', 'false');
  await boycott.tap();
  await expect(boycott).toHaveAttribute('aria-checked', 'true');
  expect(await get<boolean>(page, "w.policies.find((p) => p.id === 'boycott').on")).toBe(true);
  await audit(page, 'cause, switches');
  // a colony's seal opens the letters that can go to it
  await page.locator('[data-colony="ct"]').tap();
  const letter = page.locator('[data-group="Connecticut"]');
  await expect(letter).toHaveAttribute('aria-expanded', 'true');
  await audit(page, 'cause, letters');
  const key = await get<string>(page, "sim.abroad(w).find((c) => !c.blocked && c.title.endsWith('Connecticut')).key");
  await giveOrder(page, key);
  await expect.poll(() => get<number>(page, 'w.orders.length')).toBe(1);
});

test('people, the war so far, every town, and every blocked choice answers a tap', async ({ page }) => {
  await start(page);
  let tapped = 0;
  for (const id of await page.locator('.w-town').evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.town!))) {
    await openTown(page, id);
    for (const t of await page.locator('[data-tab]').evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.tab!))) {
      await tab(page, t);
      await audit(page, `town ${id} ${t}`);
      const blocked = page.locator('.w-opt.blocked');
      if (await blocked.count()) {
        await page.evaluate(() => document.querySelector('.w-toast')!.classList.remove('on'));
        await blocked.first().tap({ force: true });
        await expect(page.locator('.w-toast.on')).toBeVisible();
        tapped++;
      }
    }
    await back(page);
    await page.waitForTimeout(600);
  }
  await page.locator('[data-go="people"]').tap();
  await expect(page.locator('.w-person[data-person]')).toHaveCount(11);
  await audit(page, 'people');
  await page.locator('.w-person[data-person="adams"]').tap();
  await expect(page.locator('.w-pieceplate')).toContainText('Samuel Adams');
  await audit(page, 'picked from the people list');
  await page.locator('[data-go="drop"]').tap();
  await page.locator('.w-date').tap();
  await expect(page.getByRole('dialog', { name: 'Your war so far' })).toBeVisible();
  await audit(page, 'your war');
  expect(tapped).toBeGreaterThan(0);
});

test('end the season: beats play on the map, a reload in the middle carries on, and it ends by itself', async ({ page }) => {
  await start(page);
  // the first turn stops at once on the card for the news just answered: watch the one after
  await page.locator('[data-go="play"]').tap();
  await toOrders(page);
  await orderByHint(page);
  await expect(page.locator('[data-go="play"]')).toHaveText('End the season');
  // slowed down, so the turn is still playing after the pictures are taken
  await page.evaluate(() => (window as any).__war.speed(0.05));
  await page.locator('[data-go="play"]').tap();
  await expect(page.locator('.w-caption')).toBeVisible();
  await page.waitForTimeout(600);
  await audit(page, 'playing');
  await shot(page, '07-playing');
  await page.locator('[data-go="faster"]').tap();
  const read = () => page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('casco.war.v2')!);
    return { n: (window as any).__war.w.when.n, beats: s.play?.units.length ?? 0, caption: s.play?.units[0]?.text ?? '' };
  });
  const before = await read();
  expect(before.beats).toBeGreaterThan(0);
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).tap();
  await expect(page.locator('.w-caption')).toHaveText(before.caption);
  expect(await read()).toEqual(before);
  const t0 = Date.now();
  await expect.poll(() => phase(page), { timeout: 25_000 }).not.toBe('playing');
  expect(Date.now() - t0).toBeLessThan(22_000);
});

test('twelve turns following the hint, then save and reload continues the same war', async ({ page }) => {
  await start(page, 'easy');
  const met = new Set<string>();
  for (let i = 0; i < 120; i++) {
    const p = (await phase(page))!;
    if (p === 'end') break;
    if (p === 'orders' && (await get<number>(page, 'w.when.n')) >= 12) break;
    if (!met.has(p)) { met.add(p); if (p === 'mirror' || p === 'battle') await audit(page, p); }
    await step(page);
  }
  expect(['orders', 'end']).toContain(await phase(page));
  const state = () => get<string>(page, 'JSON.stringify([w.when, w.stores, w.temper, w.will, w.chronicle])');
  const before = await state();
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).tap();
  expect(await state()).toBe(before);
  await toOrders(page);
  await audit(page, 'map after twelve turns', true);
});

test('an order that begins the war asks first, and the battle is fought', async ({ page }) => {
  await start(page);
  await load(page, "const a = w.armies.find((x) => x.side === 'us'); a.at = 'springfield'; a.men = 900; a.drill = 40; a.spirit = 80; a.spent = false");
  await openTown(page, 'ticonderoga');
  await tab(page, 'Army');
  const key = await get<string>(page, "sim.choices(w, 'ticonderoga').find((c) => c.starts && !c.blocked).key");
  await giveOrder(page, key);
  await expect(page.getByRole('alertdialog')).toContainText('This begins the war. There is no going back.');
  await audit(page, 'begin the war?');
  await page.locator('[data-go="notyet"]').tap();
  expect(await get<number>(page, 'w.orders.length')).toBe(0);
  await page.locator('[data-go="give"]').tap();
  await page.locator('[data-go="begin"]').tap();
  await expect.poll(() => get<number>(page, 'w.orders.length')).toBe(1);
  await back(page);
  await page.locator('[data-go="play"]').tap();
  for (let i = 0; i < 40 && (await phase(page)) !== 'battle'; i++) await step(page);
  await expect(page.locator('.w-field')).toBeVisible();
  await audit(page, 'battle');
  await page.locator('[data-tactic]:not(.blocked)').first().tap();
  await page.waitForTimeout(400);
  await shot(page, '08-battle');
  await audit(page, 'battle after a round');
  // out of powder: the greyed orders are explained in the rules' own words, above the buttons
  await page.evaluate(() => { (window as any).__war.w.stores.powder = 0; });
  const dig = page.locator('[data-tactic="dig"]:not(.blocked)');
  if (await dig.count()) await dig.tap();
  if (await get<boolean>(page, "!!w.battle && !w.battle.over && w.battle.told.some((t) => /powder/i.test(t)) && w.battle.orders.some((o) => (o.id === 'volley' || o.id === 'charge') && o.blocked)")) {
    await expect(page.locator('.w-powder')).toContainText(/powder/i);
    await audit(page, 'battle without powder');
  }
});

test('a late war: grown towns are painted and nothing collides; then the ending', async ({ page }) => {
  await start(page, 'easy');
  // the rules play themselves for a while, building all they can, and the war is picked up from there
  await page.evaluate(() => {
    const { w, sim } = (window as any).__war;
    let kept = sim.save(w);
    for (let i = 0; i < 400 && w.phase !== 'end' && w.when.year < 1774 && !w.war; i++) {
      if (w.phase === 'news') sim.answer(w, w.news[0].choices[0].key);
      else if (w.phase === 'battle') { if (w.battle.over) sim.go(w); else sim.tactic(w, w.battle.orders.find((o: any) => !o.blocked).id); }
      else if (w.phase === 'mirror') sim.go(w);
      else {
        kept = sim.save(w);
        for (const id of Object.keys(w.towns)) {
          const c = sim.choices(w, id).find((x: any) => x.group === 'Build' && !x.blocked);
          if (c) sim.give(w, c.key);
        }
        for (let k = 0; k < 6; k++) { const hint = sim.hint(w); if (!hint || /storm|attack/i.test(hint.text) || sim.give(w, hint.key)) break; }
        sim.play(w);
      }
    }
    localStorage.setItem('casco.war.v2', JSON.stringify({ war: w.phase === 'end' ? kept : sim.save(w), play: null }));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).tap();
  await answerNews(page);
  await toOrders(page);
  await expect(page.locator('[data-grown][data-painted]').first()).toBeAttached({ timeout: 20_000 });
  expect(await get<number>(page, "Object.values(w.towns).filter((t) => t.size >= 3).length")).toBeGreaterThan(2);
  await page.waitForTimeout(2500);
  await audit(page, 'late map', true);
  await shot(page, '10-map-late');
  await openTown(page, 'salem');
  await audit(page, 'a built town');
  await back(page);
  await load(page, 'w.will = 0');
  await page.locator('[data-go="play"]').tap();
  await toOrders(page);
  await expect.poll(() => phase(page)).toBe('end');
  await expect(page.locator('.w-end.won')).toBeVisible();
  await expect(page.locator('.w-endroads li')).toHaveCount(3);
  await audit(page, 'ending');
  await shot(page, '09-ending');
  await page.getByRole('button', { name: 'New game' }).tap();
  await expect(page.locator('[data-level="fair"]')).toBeVisible();
});

test('tap a person, tap a lit town: the order is given, the piece goes there, and a tap on it offers to take it back', async ({ page }) => {
  await start(page);
  await expect(page.locator('.w-idle')).toContainText(/Tap .+, then /);
  const revere = page.locator('.w-piece[data-person="revere"]');
  if (!(await revere.count()) || !(await revere.isVisible())) {
    await page.locator('[data-go="people"]').tap();
    await page.locator('.w-person[data-person="revere"]').tap();
  } else await revere.tap();
  await expect(page.locator('.w-pieceplate h2')).toContainText(/Paul Revere, .*rider\.\s*Not yet sent this turn\./);
  await expect(page.locator('.w-town.can').first()).toBeVisible();
  await audit(page, 'a person in hand');
  await shot(page, '11-pick-person');
  const town = await get<string>(page, "Object.keys(w.towns).find((t) => w.towns[t].at && t !== 'boston' && sim.choices(w, t).some((c) => c.person === 'revere' && !c.blocked))");
  await page.locator(`.w-town[data-town="${town}"]`).tap();
  await expect(page.locator('.w-pieceplate [data-go="send"], .w-pieceplate .w-opt').first()).toBeVisible();
  await audit(page, 'a person and a town');
  const send = page.locator('.w-pieceplate [data-go="send"]');
  if (await send.count()) await send.tap(); else await page.locator('.w-pieceplate .w-opt:not(.blocked)').first().tap();
  await goAhead(page);
  await expect.poll(() => get<number>(page, 'w.orders.length')).toBe(1);
  await expect(page.locator('.w-pieceplate')).toHaveCount(0);
  const tag = page.locator('.w-piece.sent');
  await expect(tag).toBeVisible();
  await page.waitForTimeout(1200);
  await audit(page, 'a piece sent', true);
  // it is still there after a reload
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).tap();
  await expect(tag).toBeVisible();
  await page.waitForTimeout(600);
  await expect(tag.locator('.w-tick-sent')).toBeVisible();
  await tag.tap();
  await expect(page.locator('.w-pieceplate')).toContainText('Take it back?');
  await audit(page, 'a sent piece in hand');
  await page.locator('.w-pieceplate [data-undo]').tap();
  await expect.poll(() => get<number>(page, 'w.orders.length')).toBe(0);
  await expect(tag).toHaveCount(0);
});

test('tap an army, tap a neighbouring town: it marches when the turn plays', async ({ page }) => {
  await start(page);
  await page.locator('[data-go="play"]').tap();
  await toOrders(page);
  const march = await get<{ army: string; town: string; key: string } | null>(page, `(() => {
    for (const t of Object.keys(w.towns)) {
      const all = sim.choices(w, t);
      const c = all.find((c) => c.kind === 'march' && !c.blocked && w.towns[t].at && w.armies.find((a) => a.id === c.army && a.side === 'us'));
      if (c && all.filter((x) => x.army === c.army && !x.blocked).length === 1) return { army: c.army, town: t, key: c.key };
    }
    return null;
  })()`);
  expect(march, 'an army that can march from the start').not.toBeNull();
  const token = page.locator(`.w-army[data-army="${march!.army}"]`);
  await expect(token).toBeVisible();
  await token.tap();
  await expect(page.locator('.w-pieceplate h2')).toContainText('men.');
  await expect(page.locator(`.w-town[data-town="${march!.town}"]`)).toHaveClass(/can/);
  await audit(page, 'an army in hand');
  await shot(page, '12-pick-army');
  await page.locator(`.w-town[data-town="${march!.town}"]`).tap();
  await expect(page.locator('.w-undo')).toBeVisible();
  await expect.poll(() => get<number>(page, 'w.orders.length')).toBeGreaterThan(0);
  await audit(page, 'marching, with undo');
  await page.locator('[data-go="undo"]').tap();
  await expect.poll(() => get<number>(page, 'w.orders.length')).toBe(0);
  await token.tap();
  await page.locator(`.w-town[data-town="${march!.town}"]`).tap();
  await expect(page.locator('.w-undo')).toBeHidden({ timeout: 6000 });
  await page.locator('[data-go="play"]').tap();
  await toOrders(page);
  expect(await get<string>(page, `w.armies.find((a) => a.id === '${march!.army}').at`)).toBe(march!.town);
});

test('regulars posted at a port stand there as their own small token', async ({ page }) => {
  await start(page);
  await load(page, `for (const t of ['salem', 'portsmouth']) w.armies.push({ id: 'post-' + t, side: 'crown', name: 'The guard at ' + t, leader: 'a British captain', leaderId: null, men: 300, at: t, to: null, drill: 70, spirit: 60, guns: 0, dug: false, seen: true, spent: false })`);
  const post = page.locator('.w-army.post[data-army="post-salem"]');
  await expect(post).toBeVisible();
  await expect(post).toHaveAccessibleName(/^Regulars/);
  // a town off the sheet tells of its guard on its plate
  await expect(page.locator('.w-town.far.post[data-town="portsmouth"] small')).toHaveText('300 regulars');
  await audit(page, 'posted regulars', true);
  await page.locator('.w-army.post[data-army="post-salem"]').tap();
  await expect(page.locator('.w-town-sheet h2')).toContainText('Salem');
});

test('after six orders the map stays clear, and each ask and refusal speaks up', async ({ page }) => {
  await start(page, 'easy');
  for (let i = 0; i < 6; i++) await orderByHint(page);
  if (await page.locator('.w-pieceplate').count()) await page.locator('[data-go="drop"]').tap();
  expect(await get<number>(page, 'w.orders.length')).toBeGreaterThanOrEqual(5);
  await expect(page.locator('.w-tag, .w-tagface')).toHaveCount(0);
  await page.waitForTimeout(3500);
  await audit(page, 'after six orders', true);
  await shot(page, '13-after-orders');
  for (const k of ['Coin', 'Powder', 'Influence']) await expect(page.locator('.w-stores')).toContainText(k);
});

test('a suggestion to switch on the boycott opens the cause with that switch framed', async ({ page }) => {
  await start(page, 'easy');
  // the rules say this only on some turns, so the sentence is put in front of whatever they suggest now
  await page.evaluate(() => {
    const { sim } = (window as any).__war, hint = sim.hint.bind(sim);
    sim.hint = (w: unknown) => { const x = hint(w); return x && { ...x, text: `Switch on the boycott in The cause: London will barely move without it. Then: ${x.text}` }; };
  });
  await page.locator('[data-go="people"]').tap();
  await back(page);
  await expect(page.locator('.w-hint')).toContainText('Switch on the boycott');
  await audit(page, 'the longest suggestion');
  expect(await page.locator('.w-hint span').last().evaluate((e) => (e as HTMLElement).offsetHeight / parseFloat(getComputedStyle(e).lineHeight))).toBeLessThan(2.2);
  await page.locator('.w-hint').tap();
  const framed = page.locator('.w-policy.lit[data-policy="boycott"]');
  await expect(framed).toBeInViewport();
  await audit(page, 'the boycott, framed');
  await framed.tap();
  await expect(page.locator('[data-policy="boycott"]')).toHaveAttribute('aria-checked', 'true');
});

test('a piece tapped on the map is walked to the suggested town, and a far town says why not', async ({ page }) => {
  await start(page);
  const hint = await get<{ key: string; town: string }>(page, 'sim.hint(w)');
  const who = await get<string>(page, `sim.choices(w, '${hint.town}').find((c) => c.key === '${hint.key}').person`);
  await page.locator(`.w-piece[data-person="${who}"]`).tap();
  await expect(page.locator('.w-pieceplate .w-pick')).toContainText(`Tap ${await get<string>(page, `w.towns.${hint.town}.name`)}.`);
  await expect(page.locator(`.w-town.aim[data-town="${hint.town}"]`)).toHaveCount(1);
  const far = await get<{ town: string; why: string } | null>(page, `Object.keys(w.towns).map((t) => { const l = sim.choices(w, t).filter((c) => c.person === '${who}'); return l.length && l.every((c) => c.blocked) ? { town: t, why: l[0].blocked } : null; }).find((x) => x) ?? null`);
  if (far) {
    await expect(page.locator(`.w-town.can[data-town="${far.town}"]`)).toHaveCount(0);
    await page.locator(`.w-town[data-town="${far.town}"]`).tap();
    await expect(page.locator('.w-pieceplate .w-why').first()).toContainText(far.why);
  }
});

test('the goal plate tells the next step whole and opens the cause', async ({ page }) => {
  await start(page);
  const next = page.locator('.w-goal .w-next');
  if (await next.isVisible()) expect(await next.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await page.locator('.w-goal').tap();
  await expect(page.locator('.w-cause-list')).toBeVisible();
});

/** where each painted town's name stands from its pin */
const offsets = (page: Page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll<HTMLElement>('.w-pin')].map((pin) => {
  const a = pin.getBoundingClientRect(), b = document.querySelector(`.w-town[data-town="${pin.dataset.pin}"] span`)!.getBoundingClientRect();
  return [pin.dataset.pin!, [Math.round(b.x + b.width / 2 - a.x), Math.round(b.y + b.height / 2 - a.y)]];
})));
function same(now: Record<string, number[]>, was: Record<string, number[]>, where: string) {
  for (const [town, [x, y]] of Object.entries(was)) {
    expect(Math.abs(now[town][0] - x), `${town} across, ${where}`).toBeLessThanOrEqual(2);
    expect(Math.abs(now[town][1] - y), `${town} down, ${where}`).toBeLessThanOrEqual(2);
  }
}

test('the map pans, zooms and never shows an empty edge', async ({ page }) => {
  await start(page);
  const before = await offsets(page);
  const bad = await page.evaluate(async () => {
    const map = document.querySelector('.w-map') as HTMLElement, land = document.querySelector('.w-land') as HTMLElement;
    const fire = (type: string, id: number, x: number, y: number) => map.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, isPrimary: id === 1, pointerType: 'touch' }));
    let bad = 0;
    const next = () => new Promise<void>((done) => requestAnimationFrame(() => done()));
    // the sheet may start below the top bar, on the wood it lies on; nowhere else may it end
    const head = document.querySelector('.w-goal')!.getBoundingClientRect().bottom;
    const check = () => { const r = land.getBoundingClientRect(); if (r.left > 0.5 || r.top > head + 1 || r.right < innerWidth - 0.5 || r.bottom < innerHeight - 0.5) bad++; };
    fire('pointerdown', 1, 200, 400);
    for (let i = 0; i < 60; i++) { fire('pointermove', 1, 200 + Math.sin(i / 9) * 260, 400 + Math.cos(i / 11) * 320); await next(); check(); }
    fire('pointerdown', 2, 240, 440);
    for (let i = 0; i < 60; i++) { const d = 20 + Math.abs(Math.sin(i / 15)) * 260; fire('pointermove', 1, 196 - d / 2, 400 - d / 2); fire('pointermove', 2, 196 + d / 2, 400 + d / 2); await next(); check(); }
    fire('pointerup', 1, 0, 0); fire('pointerup', 2, 0, 0);
    return bad;
  });
  expect(bad).toBe(0);
  same(await offsets(page), before, 'after panning');
});

test('no name or army collides at the opening view on three phones', async ({ page }) => {
  await start(page);
  for (const [width, height] of [[375, 667], [393, 852], [430, 932]]) {
    await page.setViewportSize({ width, height });
    await page.reload();
    await page.getByRole('button', { name: 'Continue' }).tap();
    await audit(page, `opening ${width}x${height}`, true);
    await expect(page.locator('.w-pin')).toHaveCount(10);
    // the three far towns can all be reached from the edge
    for (const id of ['portsmouth', 'springfield', 'ticonderoga']) await expect(page.locator(`.w-town[data-town="${id}"]`), `${id} ${width}`).toBeVisible();
  }
});

test('a war in progress is not thrown away by one tap on the title', async ({ page }) => {
  await start(page);
  await page.reload();
  for (const level of ['easy', 'fair', 'hard']) {
    await page.locator(`[data-level="${level}"]`).tap();
    await expect(page.getByRole('alertdialog')).toContainText('Leave this war?');
    await expect(page.getByRole('alertdialog')).toContainText('It is autumn 1765.');
    await audit(page, `leave ${level}`);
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

test('a suggested town far down the map is brought out from under the piece bar', async ({ page }) => {
  await start(page);
  // the rules send people south only now and then, so a southern suggestion is put in their mouth
  const pick = await page.evaluate(() => {
    const { w, sim } = (window as any).__war;
    const c = sim.choices(w, 'providence').find((x: any) => x.person && !x.blocked);
    if (c) sim.hint = () => ({ text: 'Go to Providence.', town: 'providence', key: c.key, road: 'union' });
    return c ? (c.person as string) : null;
  });
  expect(pick).not.toBeNull();
  await page.locator('[data-go="people"]').tap();
  await back(page);
  await page.locator(`.w-piece[data-person="${pick}"]`).tap();
  await expect(page.locator('.w-pieceplate .w-pick')).toContainText('Tap Providence.');
  await expect.poll(async () => {
    const town = (await page.locator('.w-town[data-town="providence"]').boundingBox())!;
    const bar = (await page.locator('.w-pieceplate').boundingBox())!;
    return bar.y - (town.y + town.height);
  }, { timeout: 4000 }).toBeGreaterThanOrEqual(0);
});
