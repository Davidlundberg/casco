/** What a person can be sent to do. Each person and town has two ways, and a third for one they trust. */
import type { Army, Beat, PersonId, TownId, War } from '../types';
import { TOWN_IDS, TOWNS } from './data';
import { addLean, armiesAt, clamp, gain, has, hid, isOurs, nameOf, newArmy, note, ourArmies, short } from './lib';

export interface Term {
  id: string; title: string; does: string; coin?: number; powder?: number; why?: string | null;
  run(w: War, beats: Beat[]): void;
}

export const TRUSTED = 75;
/** by docs/HISTORY.md: Adams is in Philadelphia in autumn 1774 and from summer 1775, Hancock from summer 1775 */
export const away = (w: War, who: PersonId): boolean =>
  (who === 'adams' && (w.season.n === 0 || w.season.n >= 3)) || (who === 'hancock' && w.season.n >= 3);

const word = (beats: Beat[], text: string, town?: TownId): void => { beats.push({ kind: 'word', text, town }); };
const got = (w: War, beats: Beat[], coin: number, powder: number, text: string): void => { gain(w, coin, powder); beats.push({ kind: 'stores', coin, powder, men: 0, text }); };
const each = (w: War, town: TownId, f: (a: Army) => void): void => armiesAt(w, town).forEach(f);
const steady = (w: War, town: TownId): void => { if (!hid(w).steady.includes(town)) hid(w).steady.push(town); };
export const sore = (w: War, town: TownId): TownId => TOWN_IDS.filter((id) => id !== town && id !== 'ticonderoga' && !has(w, id, 'meeting') && !hid(w).steady.includes(id))
  .sort((a, b) => w.towns[a].lean - w.towns[b].lean)[0] ?? 'plymouth';
const powderOf = (town: TownId): number => (['concord', 'springfield', 'portsmouth'].includes(town) ? 6 : 4);

export function muster(w: War, town: TownId, men: number, beats: Beat[]): void {
  let a = armiesAt(w, town)[0] ?? ourArmies(w).find((x) => x.id === 'ward') ?? ourArmies(w)[0];
  a ??= newArmy(w, 'ward', "Ward's militia", 'Artemas Ward', null, 0, 'cambridge', 30);
  a.men += men;
  beats.push({ kind: 'stores', coin: 0, powder: 0, men, text: `${men} men from ${nameOf(town)} join ${a.leader}.` });
}

const hear = (w: War, town: TownId, d: number, beats: Beat[], text: string): void => addLean(w, town, d, beats, text);

function adams(w: War, town: TownId): Term[] {
  const t = w.towns[town], N = nameOf(town);
  if (away(w, 'adams')) return [
    { id: 'letter', title: 'Send a sharp letter', does: 'Warms to us (+9); Crown men elsewhere stir', run: (w, b) => { hear(w, town, 9, b, `${N} reads Adams aloud.`); addLean(w, sore(w, town), -4); } },
    { id: 'congress', title: 'Ask Congress for coin', does: '3 coin; this town cools (-3)', run: (w, b) => { got(w, b, 3, 0, 'Congress sends a little coin.'); addLean(w, town, -3); } },
    { id: 'every', title: 'Write every committee', does: 'Every town warms to us (+3)', coin: 2, run: (w, b) => { for (const id of TOWN_IDS) if (id !== 'ticonderoga') addLean(w, id, 3); word(b, 'His letter is read in every town.'); } },
  ];
  const slow: Term = { id: 'slow', title: 'Win them slowly', does: 'Warms to us (+6) and never wavers', coin: 1, run: (w, b) => { steady(w, town); hear(w, town, 6, b, `${N} is patiently won.`); } };
  if (t.lean < 34) return [
    { id: 'push', title: 'Push them hard', does: 'Warms (+26); another town cools (-8)', coin: 2, run: (w, b) => { hear(w, town, 26, b, `Adams has ${N} shouting.`); const s = sore(w, town); addLean(w, s, -8, b, `Crown men in ${nameOf(s)} harden.`); } },
    slow,
    { id: 'meeting', title: 'Call a full meeting', does: 'Warms to us (+20); angers no one', coin: 3, run: (w, b) => hear(w, town, 20, b, `${N} votes to stand with the province.`) },
  ];
  return [
    { id: 'regiment', title: 'Raise a regiment', does: '400 men; this town cools (-18)', coin: 2, run: (w, b) => { muster(w, town, 400, b); hear(w, town, -18, b, `Crown men in ${N} turn against you.`); } },
    slow,
    { id: 'powder', title: 'Ask for their powder', does: `${powderOf(town)} powder; this town cools (-8)`, coin: 1, run: (w, b) => { got(w, b, 0, powderOf(town), `${N} powder is carted off by night.`); addLean(w, town, -8); } },
  ];
}

function hancock(w: War, town: TownId): Term[] {
  const t = w.towns[town], N = nameOf(town), port = TOWNS[town].port;
  if (away(w, 'hancock')) return [
    { id: 'write', title: 'Write for money', does: '4 coin; this town cools (-4)', run: (w, b) => { got(w, b, 4, 0, `Money comes in on his letter to ${N}.`); addLean(w, town, -4); } },
    { id: 'askpowder', title: 'Ask Congress for powder', does: '3 powder', coin: 1, run: (w, b) => got(w, b, 0, 3, 'A few barrels come from Congress.') },
    { id: 'pledge', title: 'Pledge his credit', does: '7 coin; this town cools (-8)', run: (w, b) => { got(w, b, 7, 0, 'Merchants lend on his name.'); addLean(w, town, -8); } },
  ];
  const loan: Term = { id: 'loan', title: 'Borrow from merchants', does: '7 coin now; this town cools (-8)', run: (w, b) => { got(w, b, 7, 0, `${N} merchants lend, and count.`); addLean(w, town, -8); } };
  if (!port) return [loan,
    { id: 'arms', title: 'Buy arms here', does: '3 powder; warms to us (+4)', coin: 3, run: (w, b) => { got(w, b, 0, 3, `Arms are bought in ${N}.`); addLean(w, town, 4); } },
    { id: 'wages', title: 'Pay the men himself', does: 'Spirit +15 here; warms to us (+8)', coin: 2, run: (w, b) => { each(w, town, (a) => { a.spirit = clamp(a.spirit + 15, 0, 100); }); hear(w, town, 8, b, `Hancock's silver is noticed in ${N}.`); } },
  ];
  return [
    t.route
      ? { id: 'cargo', title: 'Sell a cargo', does: '4 coin; warms to us (+2)', run: (w, b) => { got(w, b, 4, 0, `A cargo from ${N} is sold.`); addLean(w, town, 2); } }
      : { id: 'route', title: 'Open a trade route', does: '+2 coin, +1 powder each season', coin: 4, why: isOurs(t) ? null : `${N} must warm to us first.`,
        run: (w, b) => { if (w.towns[town].lean < 34) return word(b, `${N} will not treat with him now.`, town); w.towns[town].route = true; b.push({ kind: 'built', town, text: `A trade route opens with ${N}.` }); note(w, `Hancock opened a trade route with ${N}.`); } },
    loan,
    { id: 'ship', title: 'Charter his own ship', does: '7 powder from abroad', coin: 4, run: (w, b) => got(w, b, 0, 7, `His ship lands powder at ${N}.`) },
  ];
}

function revere(w: War, town: TownId): Term[] {
  const N = nameOf(town);
  const warn = (w: War): void => { hid(w).warned.push(town); };
  return [
    { id: 'warn', title: 'Warn them early', does: 'Stores safe this season; warms to us (+8)', coin: 1, run: (w, b) => { warn(w); hear(w, town, 8, b, `${N} is warned and hides its stores.`); } },
    { id: 'news', title: 'Carry the Boston news', does: 'Warms to us (+12)', coin: 2, run: (w, b) => hear(w, town, 12, b, `${N} hears what was done in Boston.`) },
    { id: 'riders', title: 'Set up night riders', does: 'Stores safe; rumours always right after', coin: 3, run: (w, b) => { warn(w); if (!has(w, 'boston', 'watch')) w.towns.boston.built.push('watch'); hear(w, town, 5, b, `Riders are posted from ${N} to Boston.`); } },
  ];
}

function warren(w: War, town: TownId): Term[] {
  const N = nameOf(town);
  if (armiesAt(w, town).length && w.war) return [
    { id: 'heal', title: 'Tend the sick', does: 'One man in twelve returns, spirit +10', coin: 2, run: (w, b) => { each(w, town, (a) => { a.men += Math.round(a.men / 12); a.spirit = clamp(a.spirit + 10, 0, 100); }); word(b, `The sick at ${N} are back on their feet.`, town); } },
    { id: 'heart', title: 'Speak to the lines', does: 'Men here gain 25 spirit', coin: 1, run: (w, b) => { each(w, town, (a) => { a.spirit = clamp(a.spirit + 25, 0, 100); }); word(b, `Warren walks the lines at ${N}. Spirits rise.`, town); } },
    { id: 'beside', title: 'Stand beside them', does: 'Spirit +20, drill +10', coin: 3, run: (w, b) => { each(w, town, (a) => { a.spirit = clamp(a.spirit + 20, 0, 100); a.drill = clamp(a.drill + 10, 0, 100); }); word(b, `Warren stays with the men at ${N}.`, town); } },
  ];
  return [
    { id: 'speak', title: 'Speak to the town', does: 'Warms to us (+15)', coin: 1, run: (w, b) => hear(w, town, 15, b, `${N} hears Warren out.`) },
    { id: 'doctor', title: 'Doctor their sick', does: 'Warms to us (+8) and never wavers', coin: 2, run: (w, b) => { steady(w, town); hear(w, town, 8, b, `${N} will remember the doctor.`); } },
    { id: 'case', title: 'Make the whole case', does: 'Warms +12 here, +5 next door', coin: 3, run: (w, b) => { hear(w, town, 12, b, `${N} is persuaded.`); for (const r of TOWNS[town].roads) if (r !== 'ticonderoga') addLean(w, r, 5); } },
  ];
}

function knox(w: War, town: TownId): Term[] {
  const N = nameOf(town), t = w.towns[town];
  if (town === 'ticonderoga') {
    if (!w.war || hid(w).gunsGone) return [];
    const why = t.held !== 'us' ? 'The fort must be ours first.' : null;
    const winter = w.season.name === 'Winter' || w.season.n >= 5;
    const haul = (w: War, b: Beat[], sure: boolean): void => {
      hid(w).gunsGone = true;
      hid(w).gunsDue = w.season.n >= 5 || w.season.name === 'Winter' ? w.season.n : w.season.n + 1;
      if (sure) hid(w).seen.push('thaw');
      word(b, 'Knox sets to work with boats and sleds. The guns are coming.', town);
      note(w, 'Knox started the guns from Ticonderoga.');
    };
    return [
      { id: 'sleds', title: 'Haul all the guns', does: winter ? '10 guns this season; a thaw may delay' : '10 guns in two seasons', coin: 6, why, run: (w, b) => haul(w, b, false) },
      { id: 'light', title: 'Bring the light pieces', does: '4 guns to Cambridge, this season', coin: 3, why, run: (w, b) => {
        hid(w).gunsGone = true;
        const a = armiesAt(w, 'cambridge')[0] ?? armiesAt(w, 'charlestown')[0] ?? ourArmies(w)[0];
        if (a) { a.guns += 4; word(b, `Four light guns reach ${a.leader}.`, a.at); }
      } },
      { id: 'teams', title: 'Hire fresh teams', does: '10 guns, fresh crews, no thaw delay', coin: 10, why, run: (w, b) => haul(w, b, true) },
    ];
  }
  if (!w.war || !armiesAt(w, town).length) return [];
  return [
    { id: 'mend', title: 'Mend old pieces', does: '+3 guns to the men here', coin: 4, powder: 1, run: (w, b) => { const a = armiesAt(w, town)[0]; if (a) { a.guns += 3; word(b, `Knox gives ${short(a)} 3 more guns.`, town); } } },
    { id: 'crews', title: 'Train gun crews', does: 'Drill +12, spirit +5', coin: 2, run: (w, b) => { each(w, town, (a) => { a.drill = clamp(a.drill + 12, 0, 100); a.spirit = clamp(a.spirit + 5, 0, 100); }); word(b, `Gun crews practise at ${N}.`, town); } },
    { id: 'battery', title: 'Lay out batteries', does: '+2 guns and the men dug in', coin: 4, run: (w, b) => { each(w, town, (a) => { a.dug = true; }); const a = armiesAt(w, town)[0]; if (a) a.guns += 2; word(b, `Knox lays out batteries at ${N}.`, town); } },
  ];
}

function washington(w: War, town: TownId): Term[] {
  if (!armiesAt(w, town).length) return [];
  const N = nameOf(town);
  return [
    { id: 'hard', title: 'Drill them hard', does: 'Drill +25, one man in twenty leaves', coin: 2, run: (w, b) => { each(w, town, (a) => { a.drill = clamp(a.drill + 25, 0, 100); a.men -= Math.round(a.men / 20); }); word(b, `Washington works the men hard at ${N}.`, town); } },
    { id: 'feed', title: 'See them fed', does: 'Men here gain 20 spirit', coin: 3, run: (w, b) => { each(w, town, (a) => { a.spirit = clamp(a.spirit + 20, 0, 100); }); word(b, `The camp at ${N} is fed and dry.`, town); } },
    { id: 'regular', title: 'Make them regulars', does: 'Drill +25, spirit +10, none leave', coin: 4, run: (w, b) => { each(w, town, (a) => { a.drill = clamp(a.drill + 25, 0, 100); a.spirit = clamp(a.spirit + 10, 0, 100); }); word(b, `The companies at ${N} become an army.`, town); } },
  ];
}

const RIDES: TownId[] = ['concord', 'salem', 'portsmouth', 'cambridge', 'worcester', 'charlestown', 'providence', 'newburyport'];

/** what `who` can do at `town`; the third way is only for one who is trusted */
export function terms(w: War, town: TownId, who: PersonId): Term[] {
  const p = w.people[who], t = w.towns[town];
  if (!p.here || !p.alive || p.side !== 'us') return [];
  if (town === 'ticonderoga') return who === 'knox' ? knox(w, town) : [];
  let list: Term[] = [];
  if (who === 'adams') list = adams(w, town);
  else if (who === 'hancock') list = town === 'boston' ? [] : TOWNS[town].port || ['cambridge', 'worcester', 'springfield'].includes(town) ? hancock(w, town) : [];
  else if (who === 'revere') list = RIDES.includes(town) && !hid(w).warned.includes(town) ? revere(w, town) : [];
  else if (who === 'warren') list = town === 'portsmouth' || town === 'springfield' || t.lean < 0 ? [] : warren(w, town);
  else if (who === 'knox') list = town === 'boston' ? [] : knox(w, town);
  else if (who === 'washington') list = washington(w, town);
  if (t.held === 'crown' && town !== 'boston') list = list.map((x) => ({ ...x, why: 'The regulars hold the town.' }));
  return list;
}
