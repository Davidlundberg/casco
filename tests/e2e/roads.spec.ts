/** The 1774 slice on the built page, driven by taps. Pictures for review go to .qa-screenshots/roads-*.png. */
import { expect, test, type Page } from '@playwright/test';

const URL_ = './roads.html?test=1&seed=7';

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

const phase = (page: Page) => page.locator('#roads').getAttribute('data-phase');
const get = <T>(page: Page, expr: string) => page.evaluate(`(() => { const { g, sim } = window.__roads; return (${expr}); })()`) as Promise<T>;
const shot = async (page: Page, name: string) => {
  if (test.info().project.name !== 'webkit-393') return;
  await page.waitForTimeout(900);
  await page.screenshot({ path: `.qa-screenshots/roads-${name}.png`, scale: 'css' });
};
const piece = (page: Page, id: string) => page.locator(`[data-plate="${id}"]`);
const town = (page: Page, id: string) => page.locator(`.r-town[data-town="${id}"]`);
/** a card lets taps pass for a moment after it appears, as a person would need to see it first */
const tapCard = async (page: Page, key: string) => {
  await expect(page.locator(key)).toBeVisible();
  await page.waitForTimeout(450);
  await page.locator(key).tap();
};
const goOn = (page: Page) => tapCard(page, '[data-goon]');
/** the film lets a double tap on End pass */
const skip = async (page: Page) => { await page.waitForTimeout(650); await page.locator('.r-skip').tap(); };

async function start(page: Page, level = 'fair') {
  await page.locator(`[data-level="${level}"]`).tap();
  await expect(page.locator('.r-story')).toBeVisible();
  await goOn(page);
  await expect(page.locator('#roads')).toHaveAttribute('data-phase', 'orders');
  await tapCard(page, '[data-got]');
  await expect(page.locator('.r-sheet')).toHaveCount(0);
}
/** end the month and read everything that follows, up to the next orders or the ending */
async function endMonth(page: Page) {
  await page.locator('[data-end]').tap();
  await expect(page.locator('.r-news')).toBeVisible({ timeout: 10_000 });
  await goOn(page);
  if ((await phase(page)) === 'card') await goOn(page);
}

/** nothing on the map hides anything else, and everything can be tapped */
async function audit(page: Page, where: string) {
  await page.waitForTimeout(400);
  const bad = await page.evaluate(() => {
    const out: string[] = [];
    const W = innerWidth;
    const seen = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
    const name = (el: Element) => { const b = el.closest('button') ?? el; return b.getAttribute('data-town') ?? b.getAttribute('data-piece') ?? b.getAttribute('data-arrow') ?? b.getAttribute('data-plate') ?? b.className; };
    const marks = [...document.querySelectorAll('.r-town > span, .r-piece, .r-tag > span')].filter(seen);
    const bars = [...document.querySelectorAll('.r-goal, .r-foot > *')].filter(seen);
    for (let i = 0; i < marks.length; i++) {
      const a = marks[i]!.getBoundingClientRect();
      if (a.left < 0 || a.right > W) out.push(`outside ${name(marks[i]!)}`);
      for (const other of [...marks.slice(i + 1), ...bars]) {
        const b = other.getBoundingClientRect();
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`overlap ${name(marks[i]!)} with ${name(other)}`);
      }
    }
    for (const b of document.querySelectorAll('button')) {
      if (!seen(b)) continue;
      const r = b.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5) out.push(`small target ${name(b)} ${r.width}x${r.height}`);
    }
    for (const b of document.querySelectorAll('.r-piece, .r-town > span, .r-tag > span, .r-act, .r-plate, .r-end')) {
      if (!seen(b)) continue;
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!hit || !(b.closest('button') ?? b).contains(hit)) out.push(`covered ${name(b)} by ${hit?.className}`);
    }
    // words are not cut off
    for (const el of document.querySelectorAll('.r-act, .r-plate, .r-end, .r-goal, .r-keg, .r-dock h2 small')) {
      if (seen(el) && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2)) out.push(`cut ${name(el)} ${el.textContent}`);
    }
    return out;
  });
  expect.soft(bad, where).toEqual([]);
}

test('the title, the opening card and the first map', async ({ page }) => {
  await expect(page.locator('.r-title h1')).toHaveText('Boston, 1774');
  await shot(page, '01-title');
  await page.locator('[data-level="fair"]').tap();
  await expect(page.locator('.r-story')).toContainText('1 September 1774');
  await shot(page, '02-card');
  await goOn(page);
  await expect(page.locator('.r-sheet h2')).toHaveText('How to win');
  await expect(page.locator('.r-sheet')).toContainText('You lose if two of your three leaders are taken, or both companies are broken.');
  await shot(page, '12-how-to-win');
  await tapCard(page, '[data-got]');
  await expect(page.locator('.r-teach')).toBeVisible();
  await expect(page.locator('.r-tag')).toHaveCount(await get<number>(page, 'g.intents.length'));
  await shot(page, '03-map');
  for (const width of [375, 393]) {
    await page.setViewportSize({ width, height: width === 375 ? 667 : 852 });
    await audit(page, `first map at ${width}`);
  }
});

test('pick a company, pick a place, take it back; give a leader something to do', async ({ page }) => {
  await start(page);
  await piece(page, 'barrett').tap();
  await expect(page.locator('.r-dock')).toContainText("Barrett's company");
  await expect(page.locator('.r-town.can')).not.toHaveCount(0);
  await expect(page.locator('.r-act')).toHaveCount(3);
  await audit(page, 'company in hand');
  await shot(page, '04-selected');
  await town(page, 'cambridge').tap();
  await expect(page.locator('.r-lines .r-go')).not.toHaveCount(0);
  await expect(piece(page, 'barrett').locator('.r-tick')).toBeVisible();
  await audit(page, 'with an order');
  await page.locator('.r-piece[data-piece="barrett"]').tap();
  await expect(page.locator('.r-dock')).toContainText('Ordered: March to Cambridge');
  await page.locator('[data-undo]').tap();
  await expect(piece(page, 'barrett').locator('.r-tick')).toHaveCount(0);
  await expect(page.locator('.r-lines .r-go')).toHaveCount(0);
  // Warren goes to a town, and next month speaks there
  await piece(page, 'warren').tap();
  await town(page, 'cambridge').tap();
  await endMonth(page);
  await piece(page, 'warren').tap();
  await page.locator('[data-key="act:warren:speak"]').tap();
  await expect(piece(page, 'warren').locator('.r-tick')).toBeVisible();
  await audit(page, 'second month');
});

test('a place and the Crown arrow explain themselves; the goal lights its places', async ({ page }) => {
  await start(page);
  await page.locator('.r-tag').first().tap();
  await expect(page.locator('.r-sheet')).toContainText('The Crown this month');
  await page.locator('.r-close').tap();
  await town(page, 'concord').tap();
  await expect(page.locator('.r-sheet')).toContainText('A powder store stands here.');
  await page.locator('.r-close').tap();
  await page.locator('.r-goal').tap();
  await page.locator('.r-need').nth(1).tap();
  await expect(page.locator('.r-town.lit')).toHaveCount(2);
});

test('a strike shows the fight card first', async ({ page }) => {
  await start(page);
  // play on until regulars stand in a town that a company can reach
  const find = () => get<{ company: string; place: string } | null>(page, `(() => {
    for (const f of g.forces.filter((x) => x.side === 'us')) for (const o of sim.options(g, f.id)) if (o.fight && !o.blocked) return { company: f.id, place: o.place };
    return null; })()`);
  let target = await find();
  for (let i = 0; i < 6 && !target; i++) { await endMonth(page); target = await find(); }
  expect(target, 'no Crown post or column came within reach').not.toBeNull();
  await piece(page, target!.company).tap();
  await town(page, target!.place).tap();
  await expect(page.locator('.r-strike')).toContainText(/You [\d,]+, them [\d,]+\./);
  await expect(page.locator('.r-verdict')).toBeVisible();
  await shot(page, '05-fight');
  await tapCard(page, '[data-no]');
  await expect(piece(page, target!.company).locator('.r-tick')).toHaveCount(0);
  await town(page, target!.place).tap();
  await tapCard(page, '[data-strike]');
  await expect(piece(page, target!.company).locator('.r-tick')).toBeVisible();
  await page.locator('[data-end]').tap();
  await expect(page.locator('.r-news li.fight')).not.toHaveCount(0, { timeout: 10_000 });
});

test('ending the month plays the film and lists the news, and a reload keeps the game', async ({ page }) => {
  await start(page);
  await piece(page, 'barrett').tap();
  await town(page, 'cambridge').tap();
  await page.locator('[data-end]').tap();
  await expect(page.locator('#roads')).toHaveAttribute('data-phase', 'film');
  await expect(page.locator('.r-caption')).toBeVisible();
  await skip(page);
  await expect(page.locator('.r-news')).toContainText("Barrett's company marches to Cambridge.");
  await shot(page, '06-news');
  await goOn(page);
  if ((await phase(page)) === 'card') await goOn(page);
  await audit(page, 'after a month');
  const before = await get<string>(page, 'sim.save(g)');
  await page.reload();
  await page.locator('[data-continue]').tap();
  expect(await get<string>(page, 'sim.save(g)')).toBe(before);
});

test('eight months played by taps reach an ending', async ({ page }) => {
  await start(page);
  await page.evaluate('window.__roads.speed(8)');
  for (let month = 0; month < 8 && (await phase(page)) !== 'end'; month++) {
    // each piece does the first thing open to it: an act, or else a march that starts no fight
    for (const id of await get<string[]>(page, 'sim.idle(g)')) {
      const key = await get<string | null>(page, `(() => { const all = sim.options(g, '${id}').filter((o) => !o.blocked && !o.fight && !o.key.startsWith('carry'));
        const away = all.find((o) => o.kind === 'move' && g.leaders['${id}'] && g.leaders['${id}'].at === 'boston' && o.place !== 'boston');
        return (away || all.find((o) => o.kind === 'act') || all.find((o) => o.kind === 'move'))?.key ?? null; })()`);
      if (!key) continue;
      await piece(page, id).tap();
      if (key.startsWith('act')) await page.locator(`[data-key="${key}"]`).tap();
      else {
        await town(page, key.split(':')[2]!).tap();
        if (await page.locator('[data-march]').count()) await tapCard(page, '[data-march]');
      }
      await expect(page.locator('.r-dock')).toHaveCount(0);
    }
    await audit(page, `month ${month} ordered`);
    await page.locator('[data-end]').tap();
    await expect(page.locator('.r-news')).toBeVisible({ timeout: 10_000 });
    await goOn(page);
    if ((await phase(page)) === 'card') await goOn(page);
  }
  await expect(page.locator('.r-ending')).toContainText('What really happened');
  await shot(page, '07-ending');
  await tapCard(page, '[data-again]');
  await expect(page.locator('.r-title')).toBeVisible();
  await expect(page.locator('[data-continue]')).toHaveCount(0);
  // being put away does not write the finished game back
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  expect(await page.evaluate(() => localStorage.getItem('casco.roads.v1'))).toBeNull();
});

/** redraw after the test has changed the board by hand */
const redraw = (page: Page) => page.evaluate(() => { dispatchEvent(new Event('resize')); });

test('every road is drawn between the places it joins', async ({ page }) => {
  await start(page);
  const joined = await get<string[]>(page, `Object.values(g.places).flatMap((p) => p.roads.filter((n) => p.id < n).map((n) => p.id + '-' + n))`);
  const drawn = await page.locator('.r-road[data-road]').evaluateAll((els) => els.map((e) => e.getAttribute('data-road')!));
  expect(drawn.sort()).toEqual(joined.sort());
});

test('places far off are marked apart, and an order lights its road', async ({ page }) => {
  await start(page);
  await piece(page, 'ward').tap();
  const far = await get<string[]>(page, `sim.options(g, 'ward').filter((o) => o.kind === 'move' && o.far && !o.blocked).map((o) => o.place)`);
  expect(far.length).toBeGreaterThan(0);
  await expect(page.locator('.r-town.can.far')).toHaveCount(far.length);
  await expect(town(page, far[0]!)).toContainText('tired');
  await expect(page.locator('.r-town.can:not(.far)')).not.toHaveCount(0);
  await audit(page, 'near and far');
  await shot(page, '08-far');
  await town(page, far[0]!).tap();
  if (await page.locator('[data-strike], [data-march]').count()) await tapCard(page, '[data-strike], [data-march]');
  await expect(page.locator('.r-lit')).toHaveCount(1);
});

test('the keg switch takes the powder along, with no question asked', async ({ page }) => {
  await start(page);
  await piece(page, 'barrett').tap();
  const keg = page.locator('[data-carry]');
  await expect(keg).toHaveAttribute('aria-checked', 'false');
  await keg.tap();
  await expect(keg).toHaveAttribute('aria-checked', 'true');
  const to = await get<string[]>(page, `sim.options(g, 'barrett').filter((o) => o.key.startsWith('carry:') && !o.blocked).map((o) => o.place)`);
  await expect(page.locator('.r-town.can')).toHaveCount(to.length);
  await audit(page, 'carrying');
  await shot(page, '09-carry');
  await town(page, to[0]!).tap();
  await expect(page.locator('.r-sheet')).toHaveCount(0);
  expect(await get<string>(page, `g.orders.find((o) => o.piece === 'barrett').key`)).toBe(`carry:barrett:${to[0]}`);
  // a company with no store under it has no switch
  await piece(page, 'ward').tap();
  await expect(page.locator('[data-carry]')).toHaveCount(0);
});

test('two arrows stand apart, each explains itself, and the key names the worse', async ({ page }) => {
  await start(page);
  await page.evaluate(`(() => { const { g } = window.__roads; g.intents = [
    { force: 'new', from: 'boston', path: ['cambridge', 'concord'], bySea: false, men: 700, text: 'Regulars from Boston to Concord, for the powder.', why: 'First reason.', sure: true },
    { force: 'new', from: 'boston', path: ['salem'], bySea: true, men: 300, text: 'Regulars by sea to Salem.', why: 'Second reason.', sure: false }]; })()`);
  await redraw(page);
  await expect(page.locator('.r-tag')).toHaveCount(2);
  await audit(page, 'two arrows');
  await shot(page, '10-two-arrows');
  await expect(page.locator('[data-end]')).toContainText('Nobody stands in their way at Salem');
  await page.locator('.r-tag[data-arrow="i1"]').tap();
  await expect(page.locator('.r-sheet')).toContainText('Second reason.');
  await page.locator('.r-close').tap();
  await page.locator('.r-tag[data-arrow="i0"]').tap();
  await expect(page.locator('.r-sheet')).toContainText('First reason.');
});

test('the key is quiet while a piece is idle and bright when all have orders', async ({ page }) => {
  await start(page);
  const end = page.locator('[data-end]');
  await expect(end).toHaveClass(/waiting/);
  await page.evaluate(`(() => { const { g, sim } = window.__roads; for (const id of sim.idle(g)) sim.give(g, sim.options(g, id).find((o) => !o.blocked && !o.fight).key); })()`);
  await redraw(page);
  await expect(end).toHaveClass(/ready/);
});

test('the key warns of leaders the warrants can find, until they have orders to leave', async ({ page }) => {
  await start(page);
  const end = page.locator('[data-end]');
  await expect(end).toContainText('Adams, Warren and Revere could be arrested in Boston');
  await piece(page, 'adams').tap();
  await town(page, 'cambridge').tap();
  await expect(end).toContainText('Warren and Revere could be arrested in Boston');
  await piece(page, 'warren').tap();
  await town(page, 'charlestown').tap();
  await piece(page, 'revere').tap();
  await town(page, 'worcester').tap();
  await expect(end).not.toContainText('arrested');
});

test('the Boston garrison says why it cannot be attacked', async ({ page }) => {
  await start(page);
  await page.locator('.r-piece.garrison').tap();
  await expect(page.locator('.r-sheet')).toContainText('Boston is too strong to storm.');
});

test('the fight card shows what each side is worth, once the rules say', async ({ page }) => {
  await start(page);
  const stub = (strength: string) => page.evaluate(`(() => { const { sim } = window.__roads; window.__preview ??= sim.preview;
    sim.preview = (...a) => ({ ...window.__preview(...a) ?? { place: a[1], ours: 500, theirs: 400, militia: 0, chance: 0, verdict: 'You will lose.', ourLoss: [1, 2], theirLoss: [1, 2], after: 'We fall back.', for: [], against: [], better: null }, strength: ${strength} }); })()`);
  // a post next door, so a strike can be weighed at once
  await page.evaluate(`window.__roads.g.forces.push({ id: 'post9', side: 'crown', role: 'post', name: 'The Cambridge post', leader: 'Gage', at: 'cambridge', men: 300, training: 0, tired: false, supplied: true })`);
  await stub('undefined');
  await piece(page, 'ward').tap();
  await town(page, 'cambridge').tap();
  await expect(page.locator('.r-strike')).toContainText(/(company loses|companies lose|minute men go home)/i);
  await expect(page.locator('.r-worth')).toHaveCount(0);
  await tapCard(page, '[data-no]');
  await stub('[270, 550]');
  await town(page, 'cambridge').tap();
  await expect(page.locator('.r-worth')).toHaveCount(2);
  await expect(page.locator('.r-strike')).toContainText('Worth 270 in this fight');
  await expect(page.locator('.r-strike')).toContainText('Worth 550 in this fight');
  const widths = await page.locator('.r-bar i').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
  expect(widths[0]!).toBeLessThan(widths[1]!);
});

/** set the board by hand: regulars marching on Concord by way of Cambridge */
const marching = (page: Page, more = '') => page.evaluate(`(() => { const { g } = window.__roads; g.intents = [
  { force: 'new', from: 'boston', path: ['cambridge', 'concord'], bySea: false, men: 700, text: 'Regulars from Boston to Concord, for the powder.', why: 'For the powder.', sure: true }];
  // the forecast is made from what the general means to do
  Object.assign(g.hidden, { plan: { kind: 'column', path: ['cambridge', 'concord'], bySea: false, men: 700, april: false, officer: 'Gage' }, second: null }); ${more} })()`);

test('every place on a march says where the fight will come', async ({ page }) => {
  await start(page);
  await marching(page, `g.forces.find((f) => f.id === 'barrett').at = 'cambridge';`);
  await redraw(page);
  await expect(page.locator('[data-end]')).toContainText(/Cambridge: (you|it)/);
  await page.locator('.r-tag').first().tap();
  await expect(page.locator('.r-sheet')).toContainText(/They meet your men at Cambridge: (you|it)/);
  await page.locator('[data-look]').tap();
  await expect(page.locator('.r-sheet')).toContainText('700 regulars pass here on the way to Concord.');
  await expect(page.locator('.r-sheet .r-fight')).toBeVisible();
  await page.locator('.r-close').tap();
  await page.evaluate(`(() => { const { g } = window.__roads; for (const f of g.forces.filter((x) => x.side === 'us' && x.at === 'concord')) f.at = 'worcester'; })()`);
  await town(page, 'concord').tap();
  await expect(page.locator('.r-sheet')).toContainText(/They must first pass Cambridge: (you|it).* there\./);
  await expect(page.locator('.r-sheet')).not.toContainText('None of your men');
});

test('a march into the way of the regulars shows the fight card first', async ({ page }) => {
  await start(page);
  await marching(page);
  await redraw(page);
  await piece(page, 'ward').tap();
  await town(page, 'cambridge').tap();
  // a tap meant for what lay there before is let pass
  await page.locator('[data-march]').tap();
  await expect(page.locator('.r-strike h1')).toHaveText('The regulars are coming to Cambridge');
  await expect(page.locator('[data-strike]')).toHaveCount(0);
  await shot(page, '13-march-card');
  await tapCard(page, '[data-march]');
  await expect(piece(page, 'ward').locator('.r-tick')).toBeVisible();
});

test('the way to lose is on the key, ahead of the forecast, and on the goal sheet', async ({ page }) => {
  await start(page);
  for (const width of [375, 393]) {
    await page.setViewportSize({ width, height: width === 375 ? 667 : 852 });
    await page.evaluate(`window.__roads.g.goal.danger = 'If Warren or Revere is taken, you lose.'`);
    await redraw(page);
    await expect(page.locator('[data-end] .r-danger')).toContainText('If Warren or Revere is taken, you lose.');
    await expect(page.locator('[data-end]')).not.toContainText('could be arrested');
    await audit(page, `danger at ${width}`);
  }
  await shot(page, '14-danger');
  await page.locator('.r-goal').tap();
  await expect(page.locator('.r-sheet .r-peril')).toContainText('If Warren or Revere is taken');
  await expect(page.locator('.r-sheet')).toContainText('two of your three leaders');
});

test('where things stand fits one row on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await start(page);
  await page.evaluate(`window.__roads.g.goal.now = '6 of 7 towns. Both stores safe. April: 1,500 to beat.'`);
  await redraw(page);
  const [h, over] = await page.locator('.r-now').evaluate((e) => [e.getBoundingClientRect().height, e.scrollWidth - e.clientWidth]);
  expect(h).toBeLessThan(20);
  expect(over).toBeLessThanOrEqual(0);
  await expect(page.locator('.r-chevron')).toBeVisible();
  await audit(page, 'long goal line');
});

test('the ending says the result largest, and survives a reload', async ({ page }) => {
  await start(page);
  await page.evaluate(`(() => { const { g } = window.__roads; g.phase = 'end'; g.intents = []; g.turnsLeft = 0;
    g.ending = { id: 'lost', result: 'You lost.', title: 'The leaders are taken', text: 'Two are held.', you: 'You did this.', history: 'This happened.' }; })()`);
  await redraw(page);
  await expect(page.locator('.r-result')).toHaveText('You lost.');
  const size = (q: string) => page.locator(q).evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(await size('.r-result')).toBeGreaterThan(await size('.r-ending h1'));
  await shot(page, '15-result');
  await page.evaluate(() => { dispatchEvent(new Event('resize')); Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.reload();
  await expect(page.locator('[data-level]')).toHaveCount(0);
  await expect(page.locator('[data-continue]')).toHaveText('See how it ended');
  await page.locator('[data-continue]').tap();
  await expect(page.locator('.r-result')).toHaveText('You lost.');
});

test('a saved game is only replaced through New game', async ({ page }) => {
  await start(page);
  await page.reload();
  await expect(page.locator('[data-level]')).toHaveCount(0);
  await page.locator('[data-new]').tap();
  await expect(page.locator('[data-level]')).toHaveCount(3);
  await page.locator('[data-back]').tap();
  await expect(page.locator('[data-continue]')).toBeVisible();
});

test('a damaged save is dropped and the title stays usable', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('casco.roads.v1')!) as { g: string };
    const g = JSON.parse(s.g) as Record<string, unknown>;
    delete g.intents;
    (window as unknown as { broken: string }).broken = JSON.stringify({ ...s, g: JSON.stringify(g) });
  });
  const broken = await page.evaluate(() => (window as unknown as { broken: string }).broken);
  // put in as the next page opens, after the old one has saved for the last time
  await page.addInitScript((text) => { localStorage.setItem('casco.roads.v1', text); }, broken);
  await page.reload();
  // the rules refuse it, or Continue fails and drops it: either way there is a game to be had
  if (await page.locator('[data-continue]').count()) await page.locator('[data-continue]').tap();
  await page.locator('[data-level="fair"]').tap();
  await expect(page.locator('.r-story')).toBeVisible();
});

test('with storage refused, Continue still offers the game in memory', async ({ page }) => {
  await page.addInitScript(() => { for (const k of ['getItem', 'setItem', 'removeItem'] as const) Storage.prototype[k] = () => { throw new Error('refused'); }; });
  await page.goto(URL_);
  await start(page);
  await page.locator('.r-goal').tap();
  await page.getByText('Title screen').tap();
  await page.locator('[data-continue]').tap();
  await expect(page.locator('#roads')).toHaveAttribute('data-phase', 'orders');
});

test('the film tells the month in order, with the men who set out, under the month being played', async ({ page }) => {
  await start(page);
  await page.evaluate(`(() => { const { g, sim } = window.__roads; window.__play = sim.play; sim.play = (x) => { window.__play(x); x.beats = [
    { kind: 'word', place: 'salem', text: '400 regulars sail from Boston for Salem.' },
    { kind: 'move', piece: 'post9', from: 'boston', to: 'salem', text: 'The regulars reach Salem.', men: 400 },
    { kind: 'support', place: 'salem', from: 0, to: -1, text: 'Salem leans to the Crown: the regulars hold the town.' },
    { kind: 'support', place: 'concord', from: 1, to: 2, text: 'Concord comes toward us: outrage at the arrest.' },
    { kind: 'support', place: 'worcester', from: 1, to: 2, text: 'Worcester comes toward us: outrage at the arrest.' },
    { kind: 'word', place: 'salem', text: 'The regulars sail back to Boston.', gone: 'post9' }]; }; })()`);
  const month = await page.locator('.r-date').textContent();
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    const note = () => {
      const c = document.querySelector('.r-caption')?.firstChild?.textContent;
      const p = document.querySelector('[data-piece="post9"]');
      const line = `${c ?? ''}|${p?.querySelector('b')?.textContent ?? ''}`;
      if (c && seen.at(-1) !== line) seen.push(line);
    };
    new MutationObserver(note).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await page.locator('[data-end]').tap();
  // a second tap at once does not skip it
  await page.locator('.r-skip').tap();
  await expect(page.locator('#roads')).toHaveAttribute('data-phase', 'film');
  await expect(page.locator('.r-date')).toHaveText(month!);
  await expect(page.locator('.r-news')).toBeVisible({ timeout: 8000 });
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  expect(seen.map((l) => l.split('|')[0]).filter((c, i, all) => all.indexOf(c) === i)).toEqual(
    ['The month goes by.', '400 regulars sail from Boston for Salem.', 'The regulars reach Salem.', 'The regulars sail back to Boston.']);
  expect(seen).toContain('The regulars reach Salem.|400');
  expect(seen.at(-1)).toBe('The regulars sail back to Boston.|');
  await expect(page.locator('.r-news')).toContainText('Concord and Worcester come toward us: outrage at the arrest.');
  await expect(page.locator('.r-date')).not.toHaveText(month!);
});

test('every leader and company fits in the hand from the second month to the fifth', async ({ page }) => {
  await start(page);
  await page.evaluate('window.__roads.speed(8)');
  for (let month = 2; month <= 5; month++) {
    await page.evaluate(`(() => { const { g, sim } = window.__roads; sim.play(g); if (g.phase === 'card') sim.read(g); })()`);
    await redraw(page);
    if ((await phase(page)) !== 'orders') break;
    for (const id of ['adams', 'warren', 'revere', 'barrett', 'ward']) {
      if (!(await piece(page, id).count()) || (await piece(page, id).getAttribute('class'))!.includes('gone')) continue;
      for (const [w, h] of [[375, 667], [393, 852]] as const) {
        await page.setViewportSize({ width: w, height: h });
        await piece(page, id).tap();
        await expect(page.locator('.r-dock')).toBeVisible();
        await audit(page, `month ${month} ${id} at ${w}`);
        const [dock, room] = await page.evaluate(() => [document.querySelector('.r-dock')!.getBoundingClientRect().height, parseFloat(getComputedStyle(document.getElementById('roads')!).getPropertyValue('--foot-h'))]);
        expect(dock, `dock for ${id} at ${w}`).toBeLessThanOrEqual(room!);
        await page.locator('.r-dock .r-close').tap();
      }
    }
  }
});

test('the tick leaves a four figure company readable, and the garrison is a word', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await start(page);
  await page.evaluate(`window.__roads.g.forces.find((f) => f.id === 'barrett').men = 1111`);
  await redraw(page);
  await piece(page, 'barrett').tap();
  await town(page, 'cambridge').tap();
  const [num, tick] = await page.locator('[data-piece="barrett"]').evaluate((e) => [e.querySelector('b')!, e.querySelector('.r-tick')!].map((x) => x.getBoundingClientRect().toJSON() as DOMRect));
  expect(tick!.bottom).toBeLessThanOrEqual(num!.top);
  await expect(page.locator('[data-piece="garrison"] b')).toHaveText('Garrison');
});

test('winter keeps the town in hand bright, April is green, and sideways asks to be turned', async ({ page }) => {
  await start(page);
  await page.evaluate(`window.__roads.g.month = 'January'`);
  await redraw(page);
  await piece(page, 'ward').tap();
  const at = await get<string>(page, `g.forces.find((f) => f.id === 'ward').at`);
  await expect(town(page, at)).not.toHaveClass(/dim/);
  await expect(page.locator('.r-paint')).toHaveAttribute('src', /map-winter/);
  await audit(page, 'winter in hand');
  await shot(page, '16-winter');
  await page.locator('.r-dock .r-close').tap();
  await page.evaluate(`window.__roads.g.month = 'April'`);
  await redraw(page);
  await expect(page.locator('.r-paint')).toHaveAttribute('src', /map-summer/);
  await shot(page, '17-april');
  await page.setViewportSize({ width: 852, height: 393 });
  await expect(page.locator('.r-turn')).toBeVisible();
  await page.setViewportSize({ width: 393, height: 852 });
  await expect(page.locator('.r-turn')).toBeHidden();
});

test('a sail home keeps to the water side of the Charlestown road', async ({ page }) => {
  await start(page);
  await page.evaluate(`window.__roads.g.intents = [{ force: 'column', from: 'salem', path: ['boston'], bySea: true, men: 211, text: '211 regulars sail back to Boston.', why: 'They go by sea.', sure: true }]`);
  await redraw(page);
  await expect(page.locator('.r-head')).toHaveCount(1);
  await page.waitForTimeout(400);
  const east = await page.evaluate(() => {
    const xy = (q: string) => document.querySelector(q)!.getAttribute('points')!.split(' ').map((p) => p.split(',').map(Number) as [number, number]);
    const road = xy('[data-road="boston-charlestown"]').concat(xy('[data-road="charlestown-salem"]'));
    const sail = xy('.r-arrow:not(.edge)');
    const mid = sail[Math.floor(sail.length / 2)]!;
    const near = road.reduce((a, b) => (Math.abs(b[1] - mid[1]) < Math.abs(a[1] - mid[1]) ? b : a));
    return mid[0] - near[0];
  });
  expect(east).toBeGreaterThan(18);
  await shot(page, '18-sail-home');
});

test.describe('on a small phone', () => {
  test.use({ viewport: { width: 375, height: 667 } });
  test('the first map is clear and drags under the finger', async ({ page }) => {
    await start(page);
    await audit(page, 'small first map');
    if (test.info().project.name === 'webkit-393') await page.screenshot({ path: '.qa-screenshots/roads-11-small.png', scale: 'css' });
    const where = () => page.locator('.r-pin[data-pin="cambridge"]').evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y }; });
    const before = await where();
    await page.mouse.move(200, 330);
    await page.mouse.down();
    await page.mouse.move(80, 330, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    const after = await where();
    expect(Math.abs(after.x - before.x) + Math.abs(after.y - before.y)).toBeGreaterThan(20);
    // a drag is not a tap
    await expect(page.locator('.r-sheet, .r-dock')).toHaveCount(0);
  });
});
