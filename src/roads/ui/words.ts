/** The plain words the screens put around what the rules say. */
import type { Force, Game, Intent, LeaderId, PlaceId } from '../types';

export const num = (n: number) => Math.round(n).toLocaleString('en-US');
export const LEADERS: LeaderId[] = ['adams', 'warren', 'revere'];
export const isLeader = (id: string): id is LeaderId => (LEADERS as string[]).includes(id);

/** "Barrett" for a board; the last word of a leader's name */
export const shortName = (name: string) => name.split(' ').pop()!;

export function supportWords(n: number): string {
  if (n >= 3) return 'Heart and soul with you';
  if (n === 2) return 'Firmly with you';
  if (n === 1) return 'Leaning your way';
  if (n === 0) return 'Not yet decided';
  if (n === -1) return 'Leaning to the Crown';
  if (n === -2) return 'With the Crown';
  return 'Held for the Crown';
}

export const goalOf = (i: Intent): PlaceId => i.path[i.path.length - 1] ?? i.from;
/** an arrow only where the Crown goes somewhere; otherwise a note by the city */
export const goes = (i: Intent) => i.path.some((p) => p !== i.from);
export const isWarrant = (i: Intent) => /arrest|warrant/i.test(i.text);
export function intentLabel(g: Game, i: Intent): string {
  if (goes(i)) return `${i.men ? `${num(i.men)}\n` : ''}to ${g.places[goalOf(i)].name}`;
  return isWarrant(i) ? 'Arrest\nwarrants' : 'Regulars\nstay in';
}

export function forceLine(f: Force): string {
  const bits = [`${num(f.men)} men`];
  if (f.side === 'us') {
    bits.push(f.training ? `drill ${f.training} of 3` : 'not drilled');
    if (f.tired) bits.push('tired');
    bits.push(f.supplied ? 'has powder' : 'cut off from powder');
  }
  return bits.join(', ');
}

export function namesList(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
