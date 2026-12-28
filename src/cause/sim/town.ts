/** What the town screen offers. People, secret and army rows are ordinary orders. */
import type { Game, Option, PersonId, PlaceId, TownView } from '../types';
import { buildOptions } from './economy';
import { companies, crownAt } from './lib';
import { MUSTER, SECRET, options, pieces } from './options';

export function town(g: Game, place: PlaceId): TownView {
  const p = g.places[place];
  const at = (piece: string): Option[] => options(g, piece).filter((o) => o.place === place);
  // one who is still in London can do nothing in any town
  const rows = pieces(g).filter((id) => id in g.people && g.people[id as PersonId].at !== 'london').flatMap(at);
  const relevant = (o: Option): boolean => (o.act !== 'hide' || p.store === 'us') && (o.act !== 'steal' || p.store === 'crown')
    && (o.act !== 'sway' || p.support <= 0) && (o.act !== 'warn' || !o.blocked);
  const army = companies(g).flatMap((c) => at(c.id)).filter((o) => o.act !== 'seize' || p.store === 'crown');
  if (!p.fort && !crownAt(g, place)) army.push(...at(MUSTER));
  return {
    build: buildOptions(g, place),
    people: rows.filter((o) => !SECRET.includes(o.act) && relevant(o)),
    secret: rows.filter((o) => SECRET.includes(o.act) && relevant(o)),
    army,
  };
}
