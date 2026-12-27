/** What the player is trying to do, and how it ends. */
import type { Ending, Game, Goal, Need, PlaceId } from '../types';
import { CROWN, LEADERS, TOWN_IDS, TOWNS_NEEDED } from './data';
import { aprilMen, companies, fmt, hid, nameOf, townsWithUs } from './lib';

/**
 * One leader is held and warrants are out: taking another loses the game. A leader ordered to
 * march counts where the order takes them, not where they stand.
 */
function dangerOf(g: Game): string | null {
  const all = Object.values(g.leaders);
  if (hid(g).plan.kind !== 'arrest' || all.filter((l) => l.held).length !== 1) return null;
  const there = all.filter((l) => !l.held && (g.orders.find((o) => o.piece === l.id && o.key.startsWith('move:'))?.key.split(':')[2] ?? l.at) === 'boston')
    .map((l) => LEADERS[l.id].name.split(' ').pop()!);
  return there.length ? `If ${listed(there, 'or')} is taken, you lose.` : null;
}

export function goalOf(g: Game): Goal {
  const h = hid(g);
  const ours = townsWithUs(g);
  const stores = TOWN_IDS.filter((p) => g.places[p].store);
  const aprilDone = h.april !== 'none';
  const towns: Need = {
    text: 'Six of the seven towns outside Boston with you (one blue pip or more)', done: ours.length >= TOWNS_NEEDED,
    places: ours.length >= TOWNS_NEEDED ? ours : TOWN_IDS.filter((p) => !ours.includes(p)),
  };
  const powder: Need = { text: 'At least one powder store safe', done: stores.length > 0, places: stores };
  const [first, relief] = CROWN[g.level].april;
  const april: Need = { text: `Turn back the April column. Word from Boston is ${fmt(first)} on the march and ${fmt(relief)} behind them: ${fmt(first + relief)} to beat.`, done: aprilDone, places: [(h.stores.concord ?? 'concord') as PlaceId] };
  const said = stores.length >= 2 ? 'Both stores safe.' : stores.length ? 'One store safe.' : 'Both stores lost.';
  const spring = aprilDone ? 'April beaten.' : `April: ${fmt(aprilMen(g.level))} to beat.`;
  return { title: 'Hold the country and save the powder', now: `${ours.length} of 7 towns. ${said} ${spring}`, needs: [towns, powder, april], danger: dangerOf(g) };
}

export const listed = (names: string[], joint = 'and'): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${joint} ${names[names.length - 1]}`);

/** one sentence for each need not met */
function missed(g: Game): string {
  const [towns, powder, april] = g.goal.needs as [Need, Need, Need];
  const n = townsWithUs(g).length;
  const out = TOWN_IDS.filter((p) => g.places[p].support < 1).map(nameOf);
  return [
    towns.done ? '' : `You needed six towns and held ${n || 'none'}: ${listed(out)} ${out.length === 1 ? 'was' : 'were'} not with you.`,
    powder.done ? '' : 'Both powder stores were lost.',
    april.done ? '' : 'The April column was not turned back.',
  ].filter(Boolean).join(' ');
}

const HISTORY = 'At Salem in February a raised drawbridge and a crowd held up Leslie, and he left without the guns. On 14 April 1775 Gage received London\'s orders to act. On the 19th the regulars marched. At Lexington eight colonists died and ten were wounded. At Concord\'s North Bridge a larger force drove the regulars back and pursued them. About 20,000 provincials then besieged Boston.';

/** the result with nothing to interpret */
export const resultOf = (id: Ending['id'], met: number): string =>
  (id === 'great' || id === 'won' ? 'You won.' : id === 'drawn' ? `Not quite: ${met} of 3 goals met.` : 'You lost.');

export function endingOf(g: Game, broken: 'leaders' | 'companies' | null): Ending {
  const h = hid(g);
  const met = g.goal.needs.filter((n) => n.done).length;
  const id: Ending['id'] = broken ? 'lost' : met === 3 ? (h.april === 'cut' ? 'great' : 'won') : met === 2 ? 'drawn' : 'lost';
  const lostBy = broken === 'leaders' ? ['The leaders are taken', 'Two of your three leaders are held. One voice is not enough to carry the towns. Move them out of Boston when the warrants are out.']
    : broken === 'companies' ? ['No army is left', 'Both companies are broken. Nothing stands between the regulars and the towns.']
      : ['The cause is on the back foot', missed(g)];
  const words: Record<Ending['id'], [string, string]> = {
    great: ['The regulars are cut off', 'The April column never got home. The country is yours, and every road knows it.'],
    won: ['The country is yours', 'The towns stand with you, there is powder in store and the column has been turned back.'],
    drawn: ['A hard spring', missed(g)],
    lost: lostBy as [string, string],
  };
  const n = townsWithUs(g).length;
  const stores = TOWN_IDS.filter((p) => g.places[p].store).length;
  const held = Object.values(g.leaders).filter((l) => l.held).map((l) => l.name);
  const men = companies(g).reduce((s, c) => s + c.men, 0);
  const plural = (k: number, one: string, many: string): string => `${k} ${k === 1 ? one : many}`;
  const you = [
    `You ended with ${n} of 7 towns, ${plural(stores, 'powder store', 'powder stores')} and ${men.toLocaleString('en-US')} men under arms.`,
    `You founded ${plural(h.committees, 'committee', 'committees')}, won ${plural(h.won, 'fight', 'fights')} and lost ${h.lost}.`,
    h.april === 'cut' ? 'The April column gave up on the road.' : h.april === 'won' ? 'You turned back the April column.' : broken ? '' : 'The April column was not turned back.',
    held.length ? `Taken by the Crown: ${held.join(' and ')}.` : '',
  ].filter(Boolean).join(' ');
  return { id, result: resultOf(id, met), title: words[id][0], text: words[id][1], you, history: HISTORY };
}
