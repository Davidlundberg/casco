/** What happened: what matters in six rows at most, and the rest folded under one. */
import { btn, h } from '../../ui/dom';
import type { Beat, Game, PlaceId } from '../types';
import { brassKey, heading, lights, pips, portrait, sheet, siteName } from './cards-base';
import type { Cards } from './parts';

const MOST_ROWS = 6;

interface NewsLine { beat: Beat; text: string; towns: PlaceId[] }

/** Lines that say the same of several towns become one, under all their names. */
function group(g: Game, beats: Beat[]): NewsLine[] {
  const out: NewsLine[] = [];
  const same = new Map<string, NewsLine>();
  for (const beat of beats) {
    const at = beat.kind === 'word' ? beat.place : null;
    const place = at && at in g.places ? g.places[at as PlaceId] : null;
    if (beat.kind !== 'word' || !place || !beat.text.includes(place.name)) { out.push({ beat, text: beat.text, towns: [] }); continue; }
    const key = `${beat.good} ${beat.text.split(place.name).join('@')}`;
    const had = same.get(key);
    if (had) { had.towns.push(place.id); continue; }
    const made = { beat, text: beat.text, towns: [place.id] };
    same.set(key, made);
    out.push(made);
  }
  for (const n of same.values()) {
    if (n.towns.length < 2) continue;
    const name = g.places[n.towns[0]!].name;
    n.text = n.beat.text.split(name).join('each town').replace(/(^|[.!?] )each town/g, '$1Each town');
  }
  return out;
}

const badge = (good: boolean | null, word: string) => h('span', { class: `k-badge ${good === null ? '' : good ? 'good' : 'bad'}` }, word);

function row(cls: string, good: boolean | null, mark: Node, ...kids: (Node | null)[]): HTMLElement {
  return h('li', { class: `k-news ${cls} ${good === null ? '' : good ? 'good' : 'bad'}` }, h('span', { class: 'k-mark' }, mark), h('div', {}, ...kids));
}

function newsRow(g: Game, { beat, text, towns }: NewsLine): HTMLElement {
  let mark: Node;
  let good: boolean | null = null;
  let extra: Node | null = null;
  switch (beat.kind) {
    case 'fight':
      good = beat.won;
      mark = badge(good, good ? 'Won' : 'Lost');
      extra = h('small', {}, `You lost ${beat.ourLoss.toLocaleString('en-US')} men. They lost ${beat.theirLoss.toLocaleString('en-US')}.`);
      break;
    case 'secret': good = beat.ok; mark = badge(good, good ? '✓' : '✗'); break;
    case 'person': good = beat.good; mark = portrait(beat.id); break;
    case 'coin': mark = h('i', { class: 'k-coin' }); break;
    case 'word': good = beat.good; mark = badge(good, good === null ? '•' : good ? '✓' : '✗'); break;
    default: mark = badge(null, '➜');
  }
  return row(beat.kind, good, mark,
    towns.length > 1 ? h('b', {}, towns.map((id) => siteName(g, id)).join(', ')) : null,
    h('p', {}, beat.kind === 'fight' ? text.replace(/\s*We lost \d.*$/, '') : text), extra);
}

interface Change { id: PlaceId; from: number; to: number; /** who or what did it, in the rules' words */ why: Set<string> }
/** where each town stood before the season and where it stands now */
function changes(beats: Beat[]): Change[] {
  const out = new Map<PlaceId, Change>();
  for (const b of beats) {
    if (b.kind !== 'support') continue;
    const had = out.get(b.place);
    const why = b.text.includes(': ') ? b.text.slice(0, b.text.indexOf(': ')) : '';
    if (had) had.to = b.to;
    else out.set(b.place, { id: b.place, from: b.from, to: b.to, why: new Set() });
    if (why) out.get(b.place)!.why.add(why);
  }
  return [...out.values()].filter((c) => c.from !== c.to);
}

/** all the towns that went one way, in one row, each with where it stands */
function townRow(g: Game, list: Change[], won: boolean): HTMLElement | null {
  if (!list.length) return null;
  const chips = list.map((c) => {
    const held = g.places[c.id].held;
    const turned = won ? c.from < 2 && c.to >= 2 && held : c.from >= 2 && c.to < 2 && !held;
    return h('span', { class: 'k-town' }, g.places[c.id].name, pips(c.to), turned ? h('em', {}, won ? 'yours' : 'lost') : null,
      c.why.size ? h('small', {}, [...c.why].join(', ')) : null);
  });
  return row('towns', won, badge(won, won ? '▲' : '▼'), h('b', {}, won ? 'Came toward you' : 'Fell away'), h('span', { class: 'k-towns' }, ...chips));
}

function londonRow(beats: Beat[]): HTMLElement | null {
  const all = beats.filter((b) => b.kind === 'london');
  const first = all[0], last = all.at(-1);
  if (!first || !last) return null;
  const up = last.to > first.from;
  return row('london', up, badge(up, up ? '▲' : '▼'), h('p', {}, last.text), lights(last.to));
}

/** the last step of each walk says where it ended */
function walks(beats: Beat[]): Beat[] {
  const last = new Map<string, Beat>();
  for (const b of beats) if (b.kind === 'move') last.set(b.piece, b);
  return beats.filter((b) => b.kind !== 'move' || last.get(b.piece) === b);
}

/** what the Crown did with its men and its friends */
const byCrown = (b: Beat) => (b.kind === 'word' && b.good === false && b.place !== null)
  || (b.kind === 'move' && /\bregulars (set out|march into)\b/.test(b.text));

/** the rows that open the news, and the ones folded away */
function sorted(g: Game, all: Beat[]): { first: HTMLElement[]; rest: HTMLElement[] } {
  const beats = walks(all);
  const arrested = beats.some((b) => b.kind === 'person' && !b.good);
  // a man caught is told once, by the line that says for how long
  const told = beats.filter((b) => !(arrested && b.kind === 'secret' && !b.ok && /caught/.test(b.text)));
  const fights = told.filter((b) => b.kind === 'fight');
  const arrests = told.filter((b) => b.kind === 'person' && !b.good);
  const crown = told.filter(byCrown);
  const moved = changes(told);
  const rows = (list: Beat[]) => list.map((beat) => newsRow(g, { beat, text: beat.text, towns: [] }));
  const main = [
    ...rows(fights),
    townRow(g, moved.filter((c) => c.to < c.from), false),
    townRow(g, moved.filter((c) => c.to > c.from), true),
    ...rows(arrests),
    londonRow(told),
    ...group(g, crown).map((n) => newsRow(g, n)),
  ].filter((n): n is HTMLElement => n !== null);
  const used = new Set<Beat>([...fights, ...arrests, ...crown]);
  const other = group(g, told.filter((b) => !used.has(b) && b.kind !== 'support' && b.kind !== 'london')).map((n) => newsRow(g, n));
  return { first: main.slice(0, MOST_ROWS), rest: [...main.slice(MOST_ROWS), ...other] };
}

export const news: Cards['news'] = (g, beats, on) => {
  const { first, rest } = sorted(g, beats);
  const folded = h('ul', { class: 'k-newslist' }, ...rest);
  folded.hidden = true;
  const also = rest.length ? btn([h('span', {}, `Also this season (${rest.length})`), h('b', { 'aria-hidden': 'true' }, '▾')], () => {
    folded.hidden = !folded.hidden;
    also!.setAttribute('aria-expanded', String(!folded.hidden));
  }, { class: 'k-also wood', 'data-also': true, 'aria-expanded': 'false' }) : null;
  return sheet({
    cls: 'k-decide', head: heading('What happened', g.when),
    body: [first.length ? h('ul', { class: 'k-newslist' }, ...first) : h('p', { class: 'k-text' }, 'A quiet season.'), also, rest.length ? folded : null],
    keys: [brassKey('Go on', on.goon, { 'data-goon': '' })],
  });
};
