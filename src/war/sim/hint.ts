/** One thing worth doing now, scored from the same choices the player sees. */
import type { Choice, PersonId, War } from '../types';
import { TOWN_IDS } from './data';
import { choices } from './choices';
import { garrison, hid, nameOf, ourArmies } from './lib';

const fortTaken = (w: War): boolean => w.towns.ticonderoga.held !== 'crown';

function send(w: War, c: Choice, id: string): [number, string] {
  const t = w.towns[c.town], N = nameOf(c.town), who = w.people[c.person!].name.split(' ').pop()!;
  const threat = w.war && w.rumour.includes(N), early = w.season.n <= 2;
  const spirit = Math.min(100, ...ourArmies(w).filter((a) => a.at === c.town).map((a) => a.spirit));
  const close = t.lean >= 8 && t.lean < 34, short = w.stores.powder < 8, poor = w.stores.coin < 6;
  const scores: Record<string, [number, string]> = {
    sleds: [92, 'Send Knox for the guns.'], teams: [95, 'Fresh teams would bring the guns safe through.'], light: [w.season.n >= 5 ? 50 : 30, 'Light guns are quick to bring.'],
    push: [close ? 66 : 32, `Adams can turn ${N}.`], meeting: [close ? 68 : 34, `A full meeting could win ${N}.`], slow: [t.lean >= 34 && t.lean < 48 ? 44 : close ? 60 : 16, `Make sure of ${N}.`],
    regiment: [w.war && t.lean >= 52 ? 50 : 26, `${N} could give you a regiment.`], powder: [short ? 57 : 20, `${N} has powder to give.`],
    letter: [close ? 62 : 24, `A letter may move ${N}.`], congress: [poor ? 50 : 20, 'Adams can ask Congress for coin.'], every: [38, 'A letter to every committee lifts all.'],
    route: [early ? 68 : 44, `A trade route with ${N} pays every season.`], cargo: [poor ? 45 : 22, 'Hancock has a cargo to sell.'], loan: [poor ? 55 : 14, 'Coin is short. Borrow.'],
    ship: [short ? 60 : 28, 'Hancock can bring powder by sea.'], arms: [short ? 48 : 22, `Buy arms at ${N}.`], wages: [spirit < 55 ? 45 : 20, 'Pay the men.'],
    write: [poor ? 50 : 18, 'Hancock can write for money.'], askpowder: [short ? 52 : 22, 'Ask Congress for powder.'], pledge: [poor ? 56 : 16, 'Hancock can pledge his credit.'],
    warn: [threat ? 60 : 8, `Warn ${N} before they come.`], news: [close ? 56 : t.lean < 50 ? 30 : 10, `${N} should hear the news.`], riders: [early ? 34 : 18, 'Night riders would watch Gage for you.'],
    speak: [close ? 64 : t.lean < 50 ? 30 : 8, `Warren can steady ${N}.`], doctor: [close ? 58 : t.lean < 48 ? 40 : 10, `Warren can keep ${N} with you.`], case: [t.lean < 55 ? 52 : 28, `Let Warren make the case at ${N}.`],
    heal: [spirit < 60 ? 50 : 36, 'Warren can get the sick back.'], heart: [spirit < 60 ? 48 : 20, `The men at ${N} need heart.`], beside: [42, `Send Warren to the men at ${N}.`],
    mend: [34, 'Knox can find you guns.'], crews: [22, 'Gun crews need practice.'], battery: [30, 'Batteries would guard the men.'],
    hard: [52, 'Let Washington drill them.'], feed: [spirit < 60 ? 50 : 24, 'See the army fed.'], regular: [58, 'Washington can make regulars of them.'],
  };
  const s = scores[id] ?? [10, `${who} can go to ${N}.`];
  return [s[0], s[1]];
}

function score(w: War, c: Choice): [number, string] {
  const h = hid(w), t = w.towns[c.town], arg = c.key.split('|')[2]!, N = nameOf(c.town);
  const threat = w.war && w.rumour.includes(N);
  const army = ourArmies(w).find((a) => a.id === c.army);
  const g = garrison(w);
  const early = w.season.n <= 2;
  switch (c.kind) {
    case 'dig':
      if (arg === 'heights') return [100, 'The guns are here. Put them on the Heights.'];
      if (arg === 'raid') return [54, 'Raid the islands and leave them hungry.'];
      return [threat ? 62 : 8, `Dig in at ${N} before they come.`];
    case 'march': {
      if (c.town === 'boston') return [c.does.includes('A fair chance') ? 48 : -1, 'The chance is fair. Storm Boston.'];
      if (army!.id === 'ward' && (army!.at === 'cambridge' || army!.at === 'charlestown') && g && w.war) return [-1, ''];
      const foe = w.armies.find((a) => a.side === 'crown' && a.at === c.town);
      if (c.town === 'ticonderoga') return [army!.id === 'ward' ? 45 : 85, 'Take Ticonderoga. Its cannon can free Boston.'];
      if (foe) return [army!.men > foe.men * 1.3 ? 75 : -1, `Drive the regulars out of ${N}.`];
      if (w.war && t.held === 'crown') return [50, `Take back ${N}.`];
      if (w.war && g && c.town === 'cambridge' && army!.id !== 'arnold') return [army!.guns >= 10 ? 90 : 46, `Bring ${army!.leader} to the lines at Cambridge.`];
      if (w.war && c.town === 'springfield' && army!.id === 'arnold' && !fortTaken(w)) return [20, 'Move towards the lake.'];
      return [threat ? 40 : -1, `Guard ${N}.`];
    }
    case 'send':
      return send(w, c, arg.split(':')[1]!);
    case 'build':
      if (arg === 'cellars') return [63, 'Hide arms in Boston while you still can.'];
      if (arg === 'powder') return [w.stores.powder < 10 ? 61 : 35, 'You will need powder.'];
      if (arg === 'press') return [early ? 58 : 25, 'A press wins towns over, season after season.'];
      if (arg === 'meeting') return [t.lean >= 24 && t.lean < 34 ? 65 : t.lean < 50 ? 42 : 12, `A meeting house keeps ${N} with you.`];
      if (arg === 'wharf') return [early && t.lean >= 34 ? 50 : 14, 'A wharf brings coin every season.'];
      if (arg === 'drill') return [early ? 40 : 24, 'A drill ground makes better soldiers.'];
      if (arg === 'works') return [threat ? 56 : 10, `A battery would hold ${N}.`];
      if (arg === 'committee') return [early ? 56 : 24, 'A committee room makes every errand cheaper.'];
      if (arg === 'hospital') return [w.war ? 46 : 12, 'A hospital gets the sick back into the ranks.'];
      if (arg === 'smithy') return [early && t.lean >= 34 ? 38 : 18, `A smithy at ${N} arms more men.`];
      if (arg === 'storehouse') return [early && t.lean >= 34 ? 45 : 20, 'A storehouse pays every season.'];
      return [28, 'Know what the regulars mean to do.'];
    case 'raise':
      if (arg === 'new-arnold') return [fortTaken(w) ? 40 : 84, 'Call Arnold. He can reach Ticonderoga from Worcester.'];
      if (arg.startsWith('new-')) return [78, `A new army can be raised at ${N}.`];
      return [w.war ? (h.stage === 0 && g ? 57 : 40) : 36, `More men for ${army!.leader}.`];
    case 'drill':
      return [army!.drill < 55 ? 43 : 18, `Drill the men at ${N}.`];
    default:
      return [0, c.title];
  }
}

/** a steady pick among near-equals, so two wars are not played the same way */
function pick(seed: number, season: number, order: number, n: number): number {
  let h = Math.imul(seed ^ 0x2c1b3c6d, 0x85ebca6b) ^ Math.imul(season * 8 + order + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) % n;
}

export function hint(w: War): { text: string; town: Choice['town']; key: string } | null {
  if (w.phase !== 'orders') return null;
  const all: { n: number; text: string; town: Choice['town']; key: string }[] = [];
  const fort = w.towns.ticonderoga, h0 = hid(w);
  const hauling = w.war && fort.held === 'us' && !h0.gunsGone;
  const wanted = w.war && !fortTaken(w) && w.season.n <= 4 && !w.armies.some((a) => a.id === 'arnold');
  // a leader is asked to do one thing: go on an errand, or march with the men
  const given = w.orders.map((o) => o.key.split('|'));
  const leads = (person: string, army: string) => w.armies.some((a) => a.id === army && a.leader === w.people[person as PersonId]?.name);
  const twice = (c: Choice) => given.some(([kind, , arg]) => (c.kind === 'send' && kind === 'march' && leads(c.person!, arg!))
    || (c.kind === 'march' && kind === 'send' && leads(arg!.split(':')[0]!, c.army!)));
  for (const town of TOWN_IDS) for (const c of choices(w, town)) {
    if (c.blocked || twice(c)) continue;
    let [n, text] = score(w, c);
    // keep enough coin back for Arnold, then for the sleds
    const saving = hauling ? c.key.startsWith('send|ticonderoga|') : wanted ? c.key === 'raise|worcester|new-arnold' : null;
    if (saving === false && c.cost.coin && w.stores.coin - c.cost.coin < 6) n -= 60;
    if (n > 0) all.push({ n, text, town, key: c.key });
  }
  if (!all.length) return null;
  const best = Math.max(...all.map((x) => x.n));
  const near = all.filter((x) => x.n >= best - (best >= 80 ? 0 : 9));
  const p = near[pick(w.seed, w.season.n, w.orders.length, near.length)]!;
  return { text: p.text, town: p.town, key: p.key };
}
