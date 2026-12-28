/** The season played out on the map: everyone who moved walks at once. A tap skips it. */
import type { Beat, SiteId } from '../types';
import type { MapData, MapPiece, MapView } from './parts';

/** together about five seconds: the walking, then what it changed */
const WALK_MS = 2600, LOOK_MS = 2400;

/** a town that is ours now and was not, or the other way about */
export interface Flip { place: SiteId; ours: boolean }
/** a town whose dots moved, and where they stood */
export interface Moved { place: SiteId; from: number }

interface Walk { piece: string; path: SiteId[]; men: number }

/** the single steps of the story joined into one road for each piece */
export function walksOf(beats: Beat[]): Walk[] {
  const out = new Map<string, Walk>();
  for (const b of beats) {
    if (b.kind !== 'move' || b.from === b.to) continue;
    const had = out.get(b.piece);
    if (had) had.path.push(b.to);
    else out.set(b.piece, { piece: b.piece, path: [b.from, b.to], men: b.men });
  }
  return [...out.values()];
}

/** the board as it stands, with those who have since left the map put back at the end of their road */
function filmed(data: MapData, walks: Walk[]): MapData {
  const pieces: MapPiece[] = data.pieces.map((p) => ({ ...p, tick: false, picked: false }));
  for (const w of walks) {
    const at = w.path[w.path.length - 1]!;
    const had = pieces.find((p) => p.id === w.piece);
    if (had) had.at = at;
    else if (w.men) pieces.push({ id: w.piece, kind: 'crown', at, name: 'The regulars', men: w.men, tick: false, picked: false, guns: false });
  }
  return { ...data, pieces, arrows: [], lines: [], can: null, lit: [] };
}

export function movedOf(beats: Beat[]): Moved[] {
  const out = new Map<SiteId, number>();
  for (const b of beats) if (b.kind === 'support' && !out.has(b.place)) out.set(b.place, b.from);
  return [...out].map(([place, from]) => ({ place, from }));
}

export function createFilm(map: MapView, done: () => void) {
  let timer = 0;
  let running = false;
  function stop() {
    if (!running) return;
    running = false;
    clearTimeout(timer);
    map.settle();
    done();
  }
  return {
    get running() { return running; },
    skip: stop,
    cancel() { running = false; clearTimeout(timer); map.settle(); },
    /** towns stand as they were until everyone has arrived, then their dots move and their flags go up */
    play(data: MapData, walks: Walk[], flips: Flip[], moved: Moved[], speed: number) {
      running = true;
      const end = filmed(data, walks);
      const was = (s: MapData['spots'][number]) => ({
        ...s, hat: null, held: flips.some((f) => f.place === s.id) ? !s.held : s.held,
        support: moved.find((m) => m.place === s.id)?.from ?? s.support,
      });
      map.set({ ...end, spots: end.spots.map(was) });
      for (const w of walks) map.travel(w.piece, w.path, WALK_MS / speed);
      timer = window.setTimeout(() => {
        map.settle();
        map.set(end);
        const first = flips[0] ?? moved[0];
        if (first) map.show(first.place);
        for (const m of moved) map.flash(m.place);
        for (const f of flips) map.flag(f.place, f.ours);
        timer = window.setTimeout(stop, LOOK_MS / speed);
      }, (walks.length ? WALK_MS + 100 : LOOK_MS) / speed);
    },
  };
}
