/** The Cause, 1773 on the built page, played with taps only. Pictures for review go to .qa-screenshots/cause-*.png. */
import { expect, test, type Page } from '@playwright/test';

const URL_ = './cause.html?test=1&seed=7';

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // WebKit reports the style Playwright itself adds while it takes a picture, and the worker it was still fetching at a reload
  page.on('console', (m) => { if (m.type() === 'error' && !/Refused to apply a stylesheet|sw\.js due to access control/.test(m.text())) errors.push(m.text()); });
  await page.goto(URL_);
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL_);
  await page.evaluate(() => document.fonts.ready);
});
test.afterEach(() => { expect(errors).toEqual([]); });

const root = (page: Page) => page.locator('#cause');
const phase = (page: Page) => root(page).getAttribute('data-phase');
const get = <T>(page: Page, expr: string) => page.evaluate(`(() => { const { g, sim } = window.__cause; return (${expr}); })()`) as Promise<T>;
const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(700);
  await page.screenshot({ path: `.qa-screenshots/cause-${test.info().project.name.split('-')[1]}-${name}.png`, scale: 'css' });
};
/** a card lets taps pass for a moment after it appears, as a person would need to see it first */
const tapCard = async (page: Page, key: string) => {
  const at = page.locator(key).first();
  await expect(at).toBeVisible();
  await page.waitForTimeout(450);
  await at.tap();
};

/** nothing is cut off, covered, too small to read or too small to tap */
async function audit(page: Page, where: string) {
  await page.waitForTimeout(350);
  const bad = await page.evaluate(() => {
    const out: string[] = [];
    const seen = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden]');
    };
    const label = (el: Element) => `${el.className} "${(el.textContent ?? '').slice(0, 40)}"`;
    const onTop = document.querySelector('.k-veil, .k-titlepage, .f-over:not(:empty)');
    const scroller = (el: Element) => el.closest('.k-body, .t-list, .f-scroll, .k-titlein, .a-plates, .a-row-of');
    for (const b of document.querySelectorAll('button')) {
      if (!seen(b) || b.closest('.c-map')) continue;
      const r = b.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5) out.push(`small ${label(b)} ${r.width}x${r.height}`);
      for (const kid of b.querySelectorAll('b, small, span, em')) {
        if (!seen(kid)) continue;
        const k = kid.getBoundingClientRect();
        if (k.left < r.left - 2 || k.right > r.right + 2 || k.top < r.top - 3 || k.bottom > r.bottom + 3) out.push(`spills ${label(kid)} out of ${label(b)}`);
      }
      // behind a card nothing is meant to be tapped, and what is scrolled out of a list is reached by scrolling
      if (onTop && !onTop.contains(b) && !b.closest('.f-over')) continue;
      const list = scroller(b)?.getBoundingClientRect();
      if (list && (r.top < list.top - 1 || r.bottom > list.bottom + 1 || r.left < list.left - 1 || r.right > list.right + 1)) continue;
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!hit || !b.contains(hit)) out.push(`covered ${label(b)} by ${hit?.className}`);
      if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) out.push(`off screen ${label(b)}`);
    }
    const walk = document.createTreeWalker(document.querySelector('#cause')!, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement!;
      if (!n.textContent!.trim() || !seen(el)) continue;
      if (parseFloat(getComputedStyle(el).fontSize) < 11.9) out.push(`small text ${label(el)}`);
      const s = getComputedStyle(el);
      if (s.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1) out.push(`cut ${label(el)}`);
    }
    for (const el of document.querySelectorAll('.a-end, .a-secret, .a-back, .a-plate, .a-main, .a-london, .a-act, .a-dock, .a-board')) {
      if (seen(el) && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2)) out.push(`overfull ${label(el)} ${el.scrollWidth}/${el.clientWidth} ${el.scrollHeight}/${el.clientHeight}`);
    }
    const foot = document.querySelector('.a-foot');
    if (foot && seen(foot) && foot.getBoundingClientRect().top < innerHeight * .4) out.push('the foot takes more than half the screen');
    return out;
  });
  expect.soft(bad, where).toEqual([]);
}

/** every piece stands by its own dot, none hides a town's board, and each can be reached */
async function mapAudit(page: Page, where: string) {
  await page.waitForTimeout(350);
  const bad = await page.evaluate(() => {
    const out: string[] = [];
    const boards = [...document.querySelectorAll<HTMLElement>('.c-spot')].map((s) => ({ id: s.dataset.spot!, r: s.querySelector('.c-face')!.getBoundingClientRect() }));
    for (const el of document.querySelectorAll<HTMLElement>('.c-piece')) {
      const at = el.dataset.at!, r = el.getBoundingClientRect(), pin = document.querySelector(`[data-pin="${at}"]`)!.getBoundingClientRect();
      const far = Math.hypot(r.x + r.width / 2 - pin.x, r.y + r.height / 2 - pin.y);
      if (far > 80) out.push(`${el.dataset.piece} stands ${Math.round(far)} px from ${at}`);
      for (const b of boards) {
        const w = Math.min(r.right, b.r.right) - Math.max(r.left, b.r.left), h = Math.min(r.bottom, b.r.bottom) - Math.max(r.top, b.r.top);
        // a corner may touch; a name or its dots may not be hidden
        if (w > 6 && h > 6) out.push(`${el.dataset.piece} at ${at} covers ${b.id} by ${Math.round(w)}x${Math.round(h)}`);
      }
    }
    return out;
  });
  expect.soft(bad, `${where}: pieces`).toEqual([]);
}

/** reload and go on: the game must come back as it was */
async function reload(page: Page) {
  const was = await get<string>(page, 'sim.save(g)');
  const at = await phase(page);
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  await tapCard(page, '[data-continue]');
  expect(await get<string>(page, 'sim.save(g)')).toBe(was);
  return at;
}

async function start(page: Page, level = 'fair') {
  await tapCard(page, `[data-level="${level}"]`);
  await expect(root(page)).toHaveAttribute('data-phase', 'card');
  await page.locator('[data-begin]').tap();
  await expect(page.locator('.k-veil')).toBeVisible();
}
/** answer the card, preferring one that lets us pick towns, and read what really happened */
async function card(page: Page) {
  const answers = page.locator('[data-answer]:not([aria-disabled])');
  await expect(page.locator('.k-veil')).toBeVisible();
  if (await answers.count()) {
    const picks = answers.filter({ hasText: 'of your choice' });
    await page.waitForTimeout(450);
    await ((await picks.count()) ? picks : answers).first().tap();
  }
  await tapCard(page, '[data-goon]');
}
async function pickTowns(page: Page) {
  while ((await phase(page)) === 'pick') {
    const id = await get<string>(page, 'g.pick.places.find((p) => !g.pick.chosen.includes(p))');
    await tapSpot(page, id);
  }
}
/** tap a town's board; a short phone may need the map dragged to it first */
async function tapSpot(page: Page, id: string) {
  const board = page.locator(`[data-spot="${id}"]`);
  const free = () => page.evaluate((spot) => {
    const el = document.querySelector(`[data-spot="${spot}"]`)!;
    const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    return el.contains(document.elementFromPoint(x, y)) ? null : [x, y];
  }, id);
  await page.waitForTimeout(150);
  for (let i = 0; i < 6; i++) {
    const at = await free();
    if (!at) break;
    const size = page.viewportSize()!;
    await page.mouse.move(size.width / 2, size.height / 2);
    await page.mouse.down();
    await page.mouse.move(size.width / 2 - Math.max(-90, Math.min(90, at[0]! - size.width / 2)), size.height / 2 - Math.max(-120, Math.min(120, at[1]! - size.height * .45)), { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(150);
  }
  await board.tap();
}

/** read on until the orders, or the end */
async function toOrders(page: Page) {
  for (let i = 0; i < 12; i++) {
    const at = await phase(page);
    if (at === 'card') await card(page);
    else if (at === 'pick') await pickTowns(page);
    else break;
  }
  if (await page.locator('[data-got]').count()) await tapCard(page, '[data-got]');
}

/** give the piece an order by tapping: its plate, an act, then the place; false when it has nothing for it */
async function orderTo(page: Page, piece: string, act: string, place: string) {
  await page.locator(`[data-plate="${piece}"]`).tap();
  const key = page.locator(`[data-act="${act}"]:not(.blocked)`);
  const hush = page.locator('[data-secret]');
  if (!(await key.count()) && (await hush.count())) await hush.tap();
  if (!(await key.count())) { await page.locator('.a-close').tap(); return false; }
  await key.tap();
  const yes = page.locator(`[data-key="${piece}:${act}:${place}"]`);
  if (await yes.count()) await yes.tap();
  else if (await get<boolean>(page, `sim.options(g, '${piece}').some((o) => o.key === '${piece}:${act}:${place}' && !o.blocked)`)) await tapSpot(page, place);
  else { await page.locator('.a-close').tap(); return false; }
  if (await page.locator('[data-yes]').count()) await tapCard(page, '[data-yes]');
  await expect(page.locator('.a-dock')).toHaveCount(0);
  return true;
}

interface Done { commanded: number; left: number; reloaded: Set<string> }
async function reloadOnce(page: Page, done: Done) {
  const at = (await phase(page))!;
  if (done.reloaded.has(at)) return;
  done.reloaded.add(at);
  expect(await reload(page)).toBe(at);
  await expect(root(page)).toHaveAttribute('data-phase', at);
}

/** the first fight is commanded, the next left to them, and so in turn */
async function battle(page: Page, done: Done) {
  const n = done.commanded + done.left;
  await reloadOnce(page, done);
  await expect(page.locator('[data-command]')).toBeVisible();
  if (!n) { await audit(page, 'battle ask'); await shot(page, 'battle-ask'); }
  if (n % 2) {
    await tapCard(page, '[data-leave]');
    done.left++;
  } else {
    await tapCard(page, '[data-command]');
    await expect(page.locator('[data-round]')).toBeVisible();
    if (!n) {
      await page.locator('[data-wing="1"]').tap();
      await page.locator('[data-tactic="hold"]').tap();
      const shift = page.locator('[data-shift]').first();
      if (await shift.count()) await shift.tap();
      await audit(page, 'battle fight');
      await shot(page, 'battle-fight');
    }
    for (let r = 0; r < 8 && (await page.locator('[data-close]').count()) === 0; r++) {
      await page.locator('[data-round]').tap();
      await page.waitForTimeout(150);
      await page.locator('.f-lanes').tap({ position: { x: 20, y: 120 } });
      await page.waitForTimeout(100);
    }
    done.commanded++;
  }
  await expect(page.locator('[data-close]')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.f-history')).toContainText('What really happened');
  if (!n) { await audit(page, 'battle over'); await shot(page, 'battle-over'); }
  await tapCard(page, '[data-close]');
}

/** End the season, and the second tap when it asks for one */
async function pressEnd(page: Page) {
  const key = page.locator('[data-end]');
  await key.tap();
  if ((await phase(page)) !== 'orders' || !(await key.count()) || !(await key.textContent())!.includes('Tap again')) return;
  await page.waitForTimeout(450);
  await key.tap();
}

/** end the season and watch it through to the next orders or the ending */
async function endSeason(page: Page, done: Done) {
  await pressEnd(page);
  for (let i = 0; i < 12; i++) {
    const at = await phase(page);
    if (at === 'film') {
      if (!done.reloaded.has('film')) {
        done.reloaded.add('film');
        await shot(page, 'film');
        // the film itself is not kept: the game comes back where it leads
        if ((await phase(page)) === 'film') await reload(page);
      } else await page.locator('[data-skip]').tap({ timeout: 5000 }).catch(() => { /* it ended by itself */ });
    } else if (at === 'battle') await battle(page, done);
    else break;
  }
  await expect(root(page)).toHaveAttribute('data-phase', 'news');
  await reloadOnce(page, done);
  expect(await page.locator('.k-newslist').first().locator('.k-news').count()).toBeLessThanOrEqual(6);
  if (!done.reloaded.has('news shot')) {
    done.reloaded.add('news shot');
    await audit(page, 'news');
    await shot(page, 'news');
    if (await page.locator('[data-also]').count()) {
      await tapCard(page, '[data-also]');
      await audit(page, 'news opened');
      await shot(page, 'news-also');
    }
  }
  await tapCard(page, '[data-goon]');
}

test('title, first card, rules, map, a company and a person ordered and taken back', async ({ page }) => {
  await audit(page, 'title');
  await shot(page, '01-title');
  await start(page);
  await audit(page, 'first card');
  await shot(page, '02-card');
  await page.waitForTimeout(450);
  await page.locator('[data-answer]:not([aria-disabled])').first().tap();
  await audit(page, 'after the card');
  await tapCard(page, '[data-goon]');
  await expect(root(page)).toHaveAttribute('data-phase', 'pick');
  await audit(page, 'picking towns');
  await shot(page, '02-pick');
  await reload(page);
  await pickTowns(page);
  await expect(page.locator('[data-got]')).toBeVisible();
  await audit(page, 'how to play');
  await shot(page, '03-how');
  await tapCard(page, '[data-got]');
  await expect(page.locator('.a-tip')).toContainText('Tap a person, then a town that glows.');
  await audit(page, 'first map');
  await mapAudit(page, 'first map');
  await shot(page, '04-map');

  await page.locator('[data-plate="adams"]').tap();
  await expect(page.locator('.c-spot.can')).not.toHaveCount(0);
  await audit(page, 'a person in hand');
  await shot(page, '05-person');
  // at most four open keys, the chosen one lit, and the secret ones behind one key
  expect(await page.locator('.a-act').count()).toBeLessThanOrEqual(4);
  await expect(page.locator('.a-act.on')).toHaveCount(1);
  await expect(page.locator('.a-act.on')).toHaveAttribute('data-act', 'rouse');
  await page.locator('[data-act="speak"]').tap();
  await expect(page.locator('.a-act.on')).toHaveAttribute('data-act', 'speak');
  await expect(page.locator('.a-does')).toContainText('a step');
  await page.locator('[data-secret]').tap();
  await expect(page.locator('.a-act.on')).toHaveCount(1);
  await audit(page, 'secret work in hand');
  await shot(page, '05-secret-work');
  await page.locator('[data-back]').tap();
  await expect(page.locator('[data-act="rouse"]')).toBeVisible();
  await page.locator('.a-close').tap();
  expect(await orderTo(page, 'adams', 'speak', 'salem')).toBe(true);
  expect(await orderTo(page, 'jadams', 'steady', 'charlestown')).toBe(true);
  await orderTo(page, 'revere', 'watch', 'boston');
  expect(await orderTo(page, 'franklin', 'calm', 'london')).toBe(true);
  const company = await get<string>(page, "g.forces.find((f) => f.at === 'worcester' && f.side === 'us').id");
  expect(await orderTo(page, company, 'march', 'springfield')).toBe(true);
  await page.locator(`[data-plate="${company}"]`).tap();
  await audit(page, 'a company with orders in hand');
  await shot(page, '06-company');
  await page.locator('[data-undo]').tap();
  expect(await get<number>(page, `g.orders.filter((o) => o.piece === '${company}').length`)).toBe(0);
  await page.locator('.a-close').tap();
  expect(await orderTo(page, company, 'march', 'springfield')).toBe(true);
  await audit(page, 'ordered map');
  await mapAudit(page, 'ordered map');
  await shot(page, '07-ordered');
  await reload(page);
  await expect(page.locator('[data-plate]')).toHaveCount(6);
});

test('a town, the table, the sheets, and a damaged save', async ({ page }) => {
  await start(page);
  await toOrders(page);
  await tapSpot(page, 'concord');
  await expect(page.locator('.t-town')).toBeVisible();
  await audit(page, 'town build');
  await shot(page, '08-town');
  const before = await get<number>(page, 'g.coin');
  const kind = await get<string>(page, "sim.town(g, 'concord').build.find((b) => !b.blocked).kind");
  await page.locator(`[data-build="${kind}"]`).tap();
  expect(await get<number>(page, 'g.coin')).toBeLessThan(before);
  await audit(page, 'town with a new building');
  await page.locator(`[data-unbuild="${kind}"]`).tap();
  expect(await get<number>(page, 'g.coin')).toBe(before);
  for (const tab of ['people', 'secret', 'army']) {
    await page.locator(`[data-tab="${tab}"]`).tap();
    await audit(page, `town ${tab}`);
    await shot(page, `09-town-${tab}`);
  }
  await page.locator('[data-tab="secret"]').tap();
  const faces = page.locator('.t-faces').first();
  await expect(faces.locator('[data-face]')).not.toHaveCount(0);
  const other = faces.locator('[data-face]:not(.on)').first();
  const who = await other.getAttribute('data-face');
  await other.tap();
  await expect(page.locator(`.t-job [data-key^="${who}:"]`).first()).toBeVisible();
  await page.locator('[data-tab="people"]').tap();
  const fold = page.locator('[data-fold]');
  await expect(page.locator('.t-row.t-no')).toHaveCount(0);
  await fold.tap();
  await expect(page.locator('.t-row.t-no')).not.toHaveCount(0);
  await audit(page, 'town people, not now');
  await page.locator('.t-list [data-key]:not([disabled])').first().tap();
  expect(await get<number>(page, 'g.orders.length')).toBeGreaterThan(0);
  await page.locator('.t-close').tap();
  await expect(page.locator('.t-town')).toHaveCount(0);

  await page.locator('[data-table]').tap();
  await audit(page, 'the table');
  await shot(page, '10-table');
  // a chair is free, so one tap on the offer seats him
  await tapCard(page, '.k-offer[data-seat="hancock"]');
  expect(await get<boolean>(page, 'g.people.hancock.seated')).toBe(true);
  await tapCard(page, '.k-veil [data-close]');
  await expect(page.locator('[data-plate]')).toHaveCount(7);
  await audit(page, 'map with seven plates');
  await shot(page, '11-seven');

  await mapAudit(page, 'seven at the table');
  await page.locator('.c-piece[data-at="boston"]:has(.c-n)').tap();
  await expect(page.locator('.a-pick')).toBeVisible();
  await audit(page, 'picking from a fan');
  await shot(page, '11-fan');
  await page.locator('.a-pick [data-plate]').first().tap();
  await expect(page.locator('.a-dock')).toBeVisible();
  await page.locator('.a-close').tap();

  await page.locator('[data-goal]').tap();
  await audit(page, 'the goal');
  await shot(page, '12-goal');
  await tapCard(page, '.k-veil [data-close]');
  await page.locator('[data-london]').tap();
  await audit(page, 'London');
  await tapCard(page, '.k-veil [data-close]');
  await tapSpot(page, 'stockbridge');
  await audit(page, 'Stockbridge');
  await tapCard(page, '.k-veil [data-close]');
  const arrows = page.locator('[data-arrow]');
  if (await arrows.count()) {
    await arrows.first().tap();
    await audit(page, 'the Crown’s plan');
    await tapCard(page, '.k-veil [data-close]');
  }
  await page.evaluate(() => localStorage.setItem('casco.cause.v1', '{"g":"{\\"v\\":1}"}'));
  await page.reload();
  await expect(page.locator('[data-level="fair"]')).toBeVisible();
  await expect(page.locator('[data-continue]')).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem('casco.cause.v1', 'not a save'));
  await page.reload();
  await expect(page.locator('[data-level="fair"]')).toBeVisible();
});

/** where each company would like to be, in turn; the first one that can be ordered is taken */
const AIMS = ['boston', 'ticonderoga', 'springfield', 'cambridge', 'charlestown', 'salem', 'providence'];
const PEOPLE: [string, string][] = [['adams', 'rouse'], ['jadams', 'steady'], ['revere', 'sway'], ['franklin', 'calm'], ['franklin', 'speak'], ['hancock', 'route'], ['warren', 'raise']];

test('a whole game of thirteen seasons, with taps only', async ({ page }) => {
  await page.evaluate(() => (window as unknown as { __cause: { speed(n: number): void } }).__cause.speed(1));
  await start(page);
  const done: Done = { commanded: 0, left: 0, reloaded: new Set() };
  await reloadOnce(page, done);
  for (let season = 0; season < 13; season++) {
    for (let i = 0; i < 6 && (await phase(page)) !== 'orders'; i++) {
      await reloadOnce(page, done);
      if ((await phase(page)) === 'card') await card(page);
      else await pickTowns(page);
    }
    if (await page.locator('[data-got]').count()) await tapCard(page, '[data-got]');
    await expect(root(page)).toHaveAttribute('data-phase', 'orders');
    await reloadOnce(page, done);

    for (const [who, act] of PEOPLE) {
      if (!(await get<boolean>(page, `sim.pieces(g).includes('${who}') && !g.orders.some((o) => o.piece === '${who}')`))) continue;
      const place = await get<string | null>(page, `sim.acts(g, '${who}').find((a) => a.act === '${act}')?.places[0] ?? null`);
      if (place) await orderTo(page, who, act, place);
    }
    for (const id of await get<string[]>(page, "g.forces.filter((f) => f.side === 'us').map((f) => f.id)")) {
      const to = await get<string | null>(page, `(() => {
        const can = sim.options(g, '${id}').filter((o) => o.act === 'march' && !o.blocked);
        const at = g.forces.find((f) => f.id === '${id}').at;
        if (at === 'concord') return null;
        const foe = can.find((o) => o.fight);
        if (foe) return foe.place;
        if (at === 'springfield' || at === 'ticonderoga') return null;
        return ${JSON.stringify(AIMS)}.find((p) => can.some((o) => o.place === p) && !g.forces.some((f) => f.at === p && f.side === 'us')) ?? null;
      })()`);
      if (to) await orderTo(page, id, 'march', to);
    }
    await mapAudit(page, `season ${season}`);
    if (season === 4) { await audit(page, 'a late map'); await shot(page, '13-late-map'); }
    if (season === 10) await shot(page, '13-later-map');
    await endSeason(page, done);
  }
  await toOrders(page);
  await expect(root(page)).toHaveAttribute('data-phase', 'end');
  await audit(page, 'the ending');
  await shot(page, '14-ending');
  await reloadOnce(page, done);
  expect(done.commanded).toBeGreaterThan(0);
  expect(done.left).toBeGreaterThan(0);
  expect([...done.reloaded].filter((x) => x !== 'news shot' && x !== 'film').sort()).toEqual(expect.arrayContaining(['battle', 'card', 'end', 'news', 'orders']));
  await tapCard(page, '[data-again]');
  await expect(page.locator('[data-level="fair"]')).toBeVisible();
});

test('a town that changes hands flies a flag during the film', async ({ page }) => {
  await start(page);
  await toOrders(page);
  // one step short, so that a speech wins it this season
  await page.evaluate(() => { (window as unknown as { __cause: { g: { places: { salem: { support: number; held: boolean } } } } }).__cause.g.places.salem.support = 1; });
  expect(await orderTo(page, 'jadams', 'steady', 'salem')).toBe(true);
  await pressEnd(page);
  await expect(page.locator('[data-spot="salem"] .c-flip.us')).toBeVisible({ timeout: 8000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `.qa-screenshots/cause-${test.info().project.name.split('-')[1]}-film-flag.png`, scale: 'css' });
});

test('falling back takes two taps, and the men are still gone after a reload', async ({ page }) => {
  await start(page);
  await toOrders(page);
  const company = await get<string>(page, "g.forces.find((f) => f.at === 'worcester' && f.side === 'us').id");
  // march on the fort from next door
  await page.evaluate((id) => { (window as unknown as { __cause: { g: { forces: { id: string; at: string }[] } } }).__cause.g.forces.find((f) => f.id === id)!.at = 'springfield'; }, company);
  expect(await orderTo(page, company, 'march', 'ticonderoga')).toBe(true);
  await pressEnd(page);
  await expect(page.locator('[data-command]')).toBeVisible({ timeout: 15_000 });
  await tapCard(page, '[data-command]');
  const back = page.locator('[data-retreat]');
  await back.tap();
  await expect(back).toHaveText('Tap again to leave the field');
  expect(await get<string>(page, 'g.battle.stage')).toBe('fight');
  await audit(page, 'sure about falling back');
  await back.tap();
  await expect(page.locator('[data-close]')).toBeVisible({ timeout: 10_000 });
  await reload(page);
  await expect(page.locator('.f-root')).toHaveAttribute('data-fled', 'true');
  await page.waitForTimeout(1500);
  await shot(page, 'battle-fled');
});

test('a double tap on the map never fights the battle', async ({ page }) => {
  await start(page);
  await page.waitForTimeout(450);
  await page.locator('[data-answer]:not([aria-disabled])').filter({ hasText: 'of your choice' }).first().tap();
  await tapCard(page, '[data-goon]');
  await expect(root(page)).toHaveAttribute('data-phase', 'pick');
  while ((await get<number>(page, 'g.pick.left')) > 1) {
    await tapSpot(page, await get<string>(page, 'g.pick.places.find((p) => !g.pick.chosen.includes(p))'));
  }
  const last = await get<string>(page, 'g.pick.places.find((p) => !g.pick.chosen.includes(p))');
  await tapSpot(page, last);
  if (await page.locator('[data-got]').count()) await tapCard(page, '[data-got]');
  await page.evaluate(() => (window as unknown as { __cause: { speed(n: number): void } }).__cause.speed(1));
  const company = await get<string>(page, "g.forces.find((f) => f.at === 'worcester' && f.side === 'us').id");
  await page.evaluate((id) => { (window as unknown as { __cause: { g: { forces: { id: string; at: string }[] } } }).__cause.g.forces.find((f) => f.id === id)!.at = 'springfield'; }, company);
  expect(await orderTo(page, company, 'march', 'ticonderoga')).toBe(true);
  await pressEnd(page);
  const leave = page.locator('[data-leave]');
  // the first tap skips the film, the second lands where the key is about to be
  await page.locator('[data-skip]').tap({ timeout: 2000 }).catch(() => { /* no film */ });
  await expect(leave).toBeVisible({ timeout: 15_000 });
  await leave.tap();
  expect(await get<string>(page, 'g.battle.stage')).toBe('ask');
  await page.waitForTimeout(450);
  await leave.tap();
  await expect(page.locator('[data-close]')).toBeVisible({ timeout: 10_000 });
});

test('a new game shows the map first, and the card folds away and comes back', async ({ page }) => {
  await tapCard(page, '[data-level="fair"]');
  await expect(page.locator('.a-banner')).toContainText('in July 1776 to win');
  await expect(page.locator('.k-veil')).toHaveCount(0);
  await audit(page, 'first minute');
  await shot(page, '00-begin');
  await page.locator('[data-begin]').tap();
  await audit(page, 'card with its map key');
  await shot(page, '00-card');
  await tapCard(page, '[data-see]');
  await expect(page.locator('.k-veil')).toHaveCount(0);
  await audit(page, 'card folded');
  await shot(page, '00-folded');
  await page.locator('[data-unfold]').tap();
  await expect(page.locator('[data-answer]').first()).toBeVisible();
});

test('two taps end a season while someone is idle, and hats sit on the towns they mean', async ({ page }) => {
  await start(page);
  await toOrders(page);
  const hats = await get<string[]>(page, "g.intents.filter((i) => i.kind === 'pressure').map((i) => i.path[0])");
  expect(hats.length).toBeGreaterThan(0);
  for (const id of hats) await expect(page.locator(`[data-spot="${id}"] [data-hat]`)).toBeVisible();
  await shot(page, '20-hats');
  await tapSpot(page, hats[0]!);
  await expect(page.locator('.t-threat')).toContainText('governor');
  await audit(page, 'a town with a hat');
  await shot(page, '20-hat-town');
  await page.locator('.t-close').tap();
  const key = page.locator('[data-end]');
  await expect(key).toContainText('no orders');
  await key.tap();
  await expect(key).toContainText('Tap again to end');
  expect(await phase(page)).toBe('orders');
  await audit(page, 'asked again');
  await shot(page, '21-again');
  await page.waitForTimeout(450);
  await key.tap();
  await expect(root(page)).not.toHaveAttribute('data-phase', 'orders');
});

test('a fleet at sea, and London’s warning', async ({ page }) => {
  await start(page);
  await toOrders(page);
  await page.evaluate(() => {
    const { g } = (window as unknown as { __cause: { g: Record<string, unknown> } }).__cause;
    g.fleet = { to: 'salem', men: 1500, turns: 2, text: '1,500 regulars are at sea. They land at Salem in 2 seasons.' };
    g.warning = 'London will shut Boston’s port next season. Win back a step to stop it.';
  });
  await page.locator('[data-plate="adams"]').tap();
  await page.locator('.a-close').tap();
  await expect(page.locator('[data-fleet]')).toContainText('1,500 men');
  await expect(page.locator('[data-fleet]')).toContainText('in 2 seasons');
  await audit(page, 'fleet and warning');
  await mapAudit(page, 'fleet and warning');
  await shot(page, '22-fleet');
  await page.locator('[data-warning]').tap();
  await expect(page.locator('.k-london')).toBeVisible();
  await tapCard(page, '.k-veil [data-close]');
});

test('a full table asks before a chair changes hands, and can take it back', async ({ page }) => {
  await start(page);
  await toOrders(page);
  await page.locator('[data-table]').tap();
  await tapCard(page, '.k-offer[data-seat="hancock"]');
  await expect(page.locator('.k-chair[data-seat="hancock"]')).toBeVisible();
  const chairs = () => page.locator('.k-chair').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.seat));
  const before = await chairs();
  await tapCard(page, '.k-offer[data-seat="warren"]');
  await page.locator('.k-chair[data-seat="revere"]').tap();
  await expect(page.locator('.k-told')).toContainText('Warren takes Revere’s seat?');
  await audit(page, 'asked at the table');
  await shot(page, '23-table-ask');
  await page.locator('.k-told [data-yes]').tap();
  await expect(page.locator('.k-chair[data-seat="warren"]')).toBeVisible();
  expect(await chairs()).toEqual(before.map((id) => (id === 'revere' ? 'warren' : id)));
  await shot(page, '23-table-changed');
  await tapCard(page, '[data-back-seat]');
  await expect(page.locator('.k-chair[data-seat="revere"]')).toBeVisible();
  expect(await get<boolean>(page, 'g.people.warren.seated')).toBe(false);
});

test('an unseen plan shows a question mark, and our own order turns with a tap', async ({ page }) => {
  await start(page);
  await toOrders(page);
  const company = await get<string>(page, "g.forces.find((f) => f.at === 'worcester' && f.side === 'us').id");
  await page.evaluate((id) => { (window as unknown as { __cause: { g: { forces: { id: string; at: string }[] } } }).__cause.g.forces.find((f) => f.id === id)!.at = 'springfield'; }, company);
  expect(await orderTo(page, company, 'march', 'ticonderoga')).toBe(true);
  await pressEnd(page);
  await expect(page.locator('[data-command]')).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => {
    const { g } = (window as unknown as { __cause: { g: { battle: { wings: { seen: boolean }[] } } } }).__cause;
    g.battle.wings[0]!.seen = false;
  });
  await tapCard(page, '[data-command]');
  await expect(page.locator('[data-wing="0"] .f-chip.them')).toHaveText('?');
  await expect(page.locator('.f-blind')).toHaveText('Send a scout or build a committee room to see it.');
  const was = await get<string>(page, 'g.battle.wings[0].order');
  await page.locator('[data-wing="0"] .f-chip.turns').tap();
  expect(await get<string>(page, 'g.battle.wings[0].order')).not.toBe(was);
  await expect(page.locator('[data-wing="0"]')).toHaveAttribute('aria-pressed', 'true');
  await audit(page, 'a plan unseen');
  await shot(page, '24-unseen');
  await page.locator('[data-round]').tap();
  await page.waitForTimeout(150);
  await page.locator('.f-lanes').tap({ position: { x: 20, y: 120 } });
  await page.waitForTimeout(400);
  await shot(page, '24-after-round');
});

test('a fleet bound for the south is seen above the foot, on a short phone too', async ({ page }) => {
  await start(page);
  await toOrders(page);
  await page.evaluate(() => {
    const { g } = (window as unknown as { __cause: { g: Record<string, unknown> } }).__cause;
    g.fleet = { to: 'providence', men: 4700, turns: 2, text: '4,700 regulars are at sea. They land at Providence in 2 seasons.' };
  });
  // any redraw shows it, and a new size lays the map out again
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.width, height: size.height - 1 });
  await page.setViewportSize(size);
  const fleet = page.locator('[data-fleet]');
  await expect(fleet).toContainText('4,700 men');
  await page.waitForTimeout(400);
  const box = (await fleet.boundingBox())!, foot = (await page.locator('.a-foot').boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(foot.y + 1);
  await shot(page, '22-fleet-south');
});

test('a browser that cannot keep the game says so', async ({ page }) => {
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
  await tapCard(page, '[data-level="fair"]');
  await expect(page.locator('.a-toast')).toHaveText('This browser cannot keep the game. Do not close this page.');
  await audit(page, 'cannot keep the game');
});
