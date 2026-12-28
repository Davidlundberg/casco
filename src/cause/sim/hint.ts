/** The hint: one concrete thing worth doing now, true and safe, with where to tap. Dangers come first; the rest takes turns. */
import type { BuildOption, Force, Game, Goal, PersonId, PlaceId } from '../types';
import { BUILDINGS, BUILDS, COMPANY, ENLIST, LAST_TURN, NATIONS, NATION_IDS, NEED, PATIENCE, PLACES, PLACE_IDS, SEATS, SPOKEN, TOWN_IDS } from './data';
import { buildOptions } from './economy';
import { built, companies, crownAt, garrison, hid, listed, nameOf, willBe } from './lib';
import { patienceFloor } from './london';
import type { Outlook } from './outlook';
import { MUSTER, actsOf, candidates, pieces, refusal } from './options';
import { preview } from './season';

export type Hint = NonNullable<Goal['hint']>;
const say = (text: string, places: PlaceId[] = [], piece: string | null = null): Hint => ({ text, places, piece });
const SURE = 0.9, GOOD = 0.6, PEOPLE_HINTS = 3;

/** the same advice is given in two seasons at most: after that the player has seen it and does not want it */
const HINTED = 2;

/** `to`: where the season would end with the orders given */
export function hint(g: Game, to: Outlook): Hint {
  const h = hid(g);
  const willHold = (p: PlaceId): boolean => to.held.includes(p);
  const stepsAfter = (p: PlaceId): number => to.support[p];
  const free = pieces(g).filter((id) => !g.orders.some((o) => o.piece === id));
  const freePeople = free.filter((id) => id in g.people) as PersonId[];
  const freeCompanies = companies(g).filter((c) => free.includes(c.id));
  const can = (piece: string, act: string, place: PlaceId | 'london' | 'oneida' | 'stockbridge'): boolean =>
    actsOf(g, piece).includes(act) && candidates(g, piece, act).includes(place) && !refusal(g, piece, act, place);
  const name = (id: PersonId): string => g.people[id].name;
  const goals = [...h.marches.map((m) => m.path[m.path.length - 1]), ...(h.fleet && h.fleet.lands <= g.turn ? [h.fleet.to] : [])];
  const chance = (p: PlaceId, ids: string[]): number => preview(g, p, ids)?.chance ?? 0;
  /** a company that can go without giving up a town, and is not where the regulars are marching */
  const spare = (c: Force): boolean => {
    if (goals.includes(c.at)) return false;
    return !g.places[c.at].held || willBe(g, c.at).length > 1 || (g.places[c.at].support >= SPOKEN && stepsAfter(c.at) >= SPOKEN);
  };
  /** a bold act now leaves Boston's port open, or costs nothing any more */
  const boldIsFree = g.war || g.patience === PATIENCE || g.patience <= patienceFloor(g);
  /** cannon are of use only against regulars who hold a town, or are on their way to one */
  const enemy = g.war && (!!garrison(g) || !!h.fleet || g.forces.some((f) => f.role === 'post' && f.id !== 'fort'));
  const price = g.war || g.patience <= patienceFloor(g) ? '' : ' London’s patience falls a step.';

  function table(): Hint | null {
    const all = Object.values(g.people), waiting = all.filter((p) => p.known && !p.seated && !p.fallen);
    if (all.filter((p) => p.seated && !p.fallen).length < SEATS && waiting.length) {
      return say(`A seat is empty. Open the table and take in ${waiting[0].name}.`);
    }
    const guns = g.places.ticonderoga.held && enemy && !companies(g).some((c) => c.guns) && waiting.some((p) => p.id === 'knox') && !h.swapped;
    const out = (['franklin', 'hancock', 'revere'] as const).find((id) => g.people[id].seated && g.people[id].at !== 'london');
    return guns && out ? say(`Seat Henry Knox in place of ${name(out)}. He can bring the cannon.`) : null;
  }

  function danger(): Hint | null {
    for (const at of new Set(goals)) {
      const p = g.places[at], here = willBe(g, at), threat = h.fleet?.to === at && !h.marches.some((m) => m.path[m.path.length - 1] === at) ? 'Regulars land at' : 'Regulars march on';
      if (!p.held && p.store !== 'us') continue;
      if (here.length && chance(at, []) >= GOOD) continue;
      const c = freeCompanies.find((x) => x.at !== at && spare(x) && can(x.id, 'march', at) && chance(at, [x.id]) >= GOOD);
      if (c) return say(`${threat} ${nameOf(at)}. March ${c.name} there to meet them.`, [at], c.id);
      if (freePeople.includes('revere') && can('revere', 'warn', at) && here.length) return say(`Send Paul Revere to warn ${nameOf(at)}. Twice as many townsmen will turn out.`, [at], 'revere');
      const hidden = p.store !== 'us' || h.stash >= g.turn || built(g, at, 'cellars') || g.orders.some((o) => o.act === 'hide' && o.place === at);
      const who = hidden || here.length ? undefined : [...freePeople].sort((x, y) => Number(x === 'jadams') - Number(y === 'jadams')).find((id) => can(id, 'hide', at));
      if (who) return say(`${threat} ${nameOf(at)}. Send ${name(who)} to hide the powder.`, [at], who);
    }
    return null;
  }

  function sureWin(): Hint | null {
    for (const c of freeCompanies) {
      if (g.places[c.at].store === 'crown' && boldIsFree && can(c.id, 'seize', c.at)) {
        return say(`Have ${c.name} seize the powder at ${nameOf(c.at)}.${price}`, [c.at], c.id);
      }
      if (!spare(c)) continue;
      const foe = g.forces.find((f) => f.side === 'crown' && f.role !== 'column' && (f.id === 'fort' ? boldIsFree : g.war)
        && !willBe(g, f.at).length && can(c.id, 'march', f.at) && chance(f.at, [c.id]) >= SURE);
      if (foe) {
        return say(foe.id === 'fort' ? `March ${c.name} on Ticonderoga. They should win it.${price}`
          : `March ${c.name} on the regulars at ${nameOf(foe.at)}. They should win.`, [foe.at], c.id);
      }
    }
    return null;
  }

  function cannon(): Hint | null {
    if (enemy && freePeople.includes('knox')) {
      const c = companies(g).find((x) => can('knox', 'guns', x.at));
      if (c) return say(`Send Henry Knox to bring the cannon to ${c.name} at ${nameOf(c.at)}.`, [c.at], 'knox');
    }
    const base = garrison(g);
    if (!g.war || !base) return null;
    const near = PLACES[base.at].roads, town = nameOf(base.at);
    const c = freeCompanies.find((x) => x.guns && !goals.includes(x.at));
    if (!c) return null;
    if (near.includes(c.at)) return can(c.id, 'dig', c.at) ? say(`Have ${c.name} dig in at ${nameOf(c.at)}. Their cannon can clear ${town}.`, [c.at], c.id) : null;
    const to = near.find((p) => can(c.id, 'march', p) && !(goals.includes(p) && chance(p, [c.id]) < GOOD));
    return to ? say(`March ${c.name} to ${nameOf(to)}. From there their cannon reach ${town}.`, [to], c.id) : null;
  }

  const wanted = TOWN_IDS.filter((p) => !crownAt(g, p) && !willHold(p)).sort((a, b) => stepsAfter(b) - stepsAfter(a));

  function people(): Hint | null {
    if (freePeople.includes('franklin') && g.patience < PATIENCE && can('franklin', 'calm', 'london')) {
      return say('Have Benjamin Franklin calm London. Its patience holds off the war.', [], 'franklin');
    }
    const falling = freePeople.includes('jadams') ? h.press.find((p) => g.places[p].held && !willHold(p) && can('jadams', 'steady', p)) : undefined;
    if (falling) return say(`Send John Adams to make ${nameOf(falling)} firm, or it falls this season.`, [falling], 'jadams');
    for (const p of wanted) {
      if (stepsAfter(p) !== SPOKEN - 1 || g.places[p].support >= SPOKEN) continue;
      const who = freePeople.find((id) => id !== 'jadams' && can(id, 'speak', p)) ?? freePeople.find((id) => can(id, 'speak', p));
      if (who) return say(`Send ${name(who)} to speak in ${nameOf(p)}. One step more and it is yours.`, [p], who);
    }
    if (freePeople.includes('hancock')) {
      const port = PLACE_IDS.find((p) => willHold(p) && can('hancock', 'route', p));
      if (port) return say(`Send John Hancock to open a trade route from ${nameOf(port)}.`, [port], 'hancock');
    }
    const nation = LAST_TURN - g.turn > 3 && freePeople.length > 1 ? NATION_IDS.find((n) => !g.nations[n].trade && g.nations[n].promise === 'none') : undefined;
    const envoy = nation && freePeople.find((id) => id !== 'jadams' && can(id, 'envoy', nation));
    if (envoy && nation) return { text: `Send ${name(envoy)} as an envoy to the ${NATIONS[nation].short}. Trade brings coin.`, places: [], piece: envoy };
    for (const p of wanted) {
      const act = g.places[p].support < SPOKEN ? 'speak' : 'steady';
      const who = freePeople.find((id) => can(id, act, p));
      if (who) return say(`Send ${name(who)} to ${act === 'speak' ? `speak in ${nameOf(p)}` : `make ${nameOf(p)} firm`}. It comes a step to you.`, [p], who);
    }
    return null;
  }

  function army(): Hint | null {
    for (const p of wanted) {
      const c = freeCompanies.find((x) => x.at !== p && spare(x) && can(x.id, 'march', p) && !(goals.includes(p) && chance(p, [x.id]) < GOOD));
      if (c) return say(`March ${c.name} to ${nameOf(p)}. It is yours while they stand there.`, [p], c.id);
    }
    const base = wanted.length ? TOWN_IDS.find((p) => can(MUSTER, 'raise', p) && PLACES[p].roads.some((q) => (wanted as PlaceId[]).includes(q))) : undefined;
    if (base && !g.orders.some((o) => o.piece === MUSTER)) return say(`Raise a new company at ${nameOf(base)}, near towns still to win.`, [base], MUSTER);
    return null;
  }

  function build(): Hint | null {
    const open = PLACE_IDS.filter((p) => willHold(p)).map((p) => ({ p, rows: buildOptions(g, p).filter((b) => !b.blocked) })).filter((x) => x.rows.length);
    const row = (p: PlaceId, kind: BuildOption['kind']): BuildOption | undefined => open.find((x) => x.p === p)?.rows.find((b) => b.kind === kind);
    const tell = (p: PlaceId, b: BuildOption, why: string): Hint => {
      const name = BUILDINGS[b.kind].name.toLowerCase();
      return say(`${b.level > 1 ? `Enlarge the ${name} in ${nameOf(p)} to level ${b.level}` : `Build a ${name} in ${nameOf(p)}`} for ${b.price} coin. ${why}`, [p]);
    };
    const house = (p: PlaceId): BuildOption | undefined => (built(g, p, 'meeting') < 2 ? row(p, 'meeting') : undefined);
    const guard = h.press.find((p) => g.places[p].support >= SPOKEN && !willHold(p) && house(p));
    if (guard) return tell(guard, house(guard)!, 'It saves a step you would lose.');
    const trade = open.flatMap(({ p, rows }) => rows.filter((b) => b.group === 'trade' && !(p === 'boston' && g.shut) && !(g.war && b.kind === 'wharf')).map((b) => {
      const coin = BUILDINGS[b.kind].coin!, more = coin[b.level - 1] - (coin[b.level - 2] ?? 0);
      return { p, b, more, left: more * (LAST_TURN - g.turn) - b.price };
    })).filter((x) => x.left > 0).sort((a, b) => b.left - a.left)[0];
    const loose = (p: PlaceId): number => PLACES[p].roads.filter((q) => (wanted as PlaceId[]).includes(q)).length;
    const press = open.filter(({ p }) => loose(p) > built(g, p, 'press') && row(p, 'press')).sort((a, b) => loose(b.p) - loose(a.p))[0];
    const camp = garrison(g) ? companies(g).find((c) => c.drill < COMPANY.drill && !built(g, c.at, 'drill') && row(c.at, 'drill')) : undefined;
    // a town that is yours by its own will, with nobody there to keep it
    const alone = g.turn < 4 ? undefined : open.find(({ p }) => g.places[p].support === SPOKEN && !willBe(g, p).length && house(p));
    const rows: (Hint | null)[] = [
      trade ? tell(trade.p, trade.b, `${trade.more} more coin a season.`) : null,
      press ? tell(press.p, row(press.p, 'press')!, 'It wins towns next to it.') : null,
      camp ? tell(camp.at, row(camp.at, 'drill')!, 'Men learn and grow there.') : null,
      alone ? tell(alone.p, house(alone.p)!, 'It can save a step.') : null,
    ];
    // coin early, then words, and drill where a company faces the regulars
    const order = g.turn < 4 ? [0, 1, 2] : g.turn % 2 ? [1, 3, 2, 0] : [3, 2, 1, 0];
    return order.map((i) => rows[i]).find((x) => x) ?? null;
  }

  /** coin with nothing better to do makes men */
  function enlist(): Hint | null {
    const c = enemy && g.coin >= ENLIST.coin * 2 ? [...freeCompanies].sort((a, b) => a.men - b.men).find((x) => x.men <= COMPANY.cap - ENLIST.men && can(x.id, 'enlist', x.at)) : undefined;
    return c ? say(`Pay for more men: have ${c.name} enlist ${ENLIST.men} at ${nameOf(c.at)}.`, [c.at], c.id) : null;
  }

  /** the last season is counted when it ends, so what is about to be lost comes before all else */
  function last(): Hint | null {
    if (g.turn < LAST_TURN || !to.losing.length) return null;
    const saved = to.losing.map((p) => {
      const who = freePeople.find((id) => can(id, 'steady', p)), c = freeCompanies.find((x) => x.at !== p && spare(x) && can(x.id, 'march', p) && !(goals.includes(p) && chance(p, [x.id]) < GOOD));
      return who ? say(`${nameOf(p)} will be lost. Send ${name(who)} to make it firm.`, [p], who) : c ? say(`${nameOf(p)} will be lost. March ${c.name} there.`, [p], c.id) : null;
    }).find((x) => x);
    if (saved) return saved;
    const shown = to.losing.slice(0, 3);
    return say(`About to be lost: ${listed(shown.map(nameOf))}${to.losing.length > shown.length ? ' and more' : ''}. ${to.held.length} towns are left at the count.`, shown);
  }

  /** nothing better to say: how the count stands, and on with it */
  function closing(): Hint {
    const n = to.held.length, open = pieces(g).length - g.orders.length;
    if (g.turn >= LAST_TURN) return say(n >= NEED ? `${n} towns should be yours when this season ends. That wins.` : `${n} towns should be yours at the count. You need ${NEED}.`, to.losing.slice(0, 3));
    if (to.losing.length) return say(`${listed(to.losing.slice(0, 2).map(nameOf))} may be lost this season. ${n} towns should be yours after it.`, to.losing.slice(0, 2));
    return say(open > 0 && g.turn % 2 ? `${n} towns should be yours after this season. ${open} of your pieces are still free.` : `${n} towns should be yours after this season. Go on when you are ready.`);
  }

  // it starts you off and leaves the rest to you: three people, the buildings, one march
  const given = g.orders.filter((o) => !o.again);
  const few = (f: () => Hint | null, done: number, most: number) => (): Hint | null => (done < most ? f() : null);
  const turns = [
    few(people, given.filter((o) => o.piece in g.people).length, PEOPLE_HINTS),
    few(build, h.bought.length, BUILDS),
    few(army, given.filter((o) => !(o.piece in g.people)).length, 1),
  ];
  const first = g.turn % 3;
  /** new advice, or advice of this season, or given in one season only */
  const fresh = (x: Hint): boolean => { const was = h.hinted[x.text]; return !was || was.last === g.turn || was.seasons < HINTED; };
  for (const f of [last, danger, table, sureWin, cannon, ...turns.slice(first), ...turns.slice(0, first), enlist]) {
    const found = f();
    if (!found || !fresh(found)) continue;
    const was = h.hinted[found.text];
    h.hinted[found.text] = { seasons: (was?.seasons ?? 0) + (was?.last === g.turn ? 0 : 1), last: g.turn };
    return found;
  }
  return closing();
}
