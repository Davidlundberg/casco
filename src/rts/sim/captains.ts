/** Company captains and what each company may be trained in. The captains are invented people. */
import type { Game, Skill } from '../types';
import { asG, footCompanies, note, townCompanies, type C, type G } from './state';

const CAPTAINS = ['Capt. Hale', 'Capt. Brewster', 'Capt. Tuttle', 'Capt. Ames', 'Capt. Pratt', 'Capt. Lowell'];
export const SKILLS: Record<Skill, { name: string; says: string }> = {
  marksmen: { name: 'Marksmen', says: 'They shoot a quarter truer.' },
  pioneers: { name: 'Pioneers', says: 'They dig and break gates twice as fast.' },
  lightmen: { name: 'Light men', says: 'They march a quarter faster.' },
  bayonets: { name: 'Bayonets', says: 'They are far deadlier hand to hand.' },
};
export const trained = (c: C, s: Skill) => !!c.skills?.includes(s);

/** how many choices a company is due: one after Lexington, one more after Breed's Hill */
const due = (g: G) => (g.chapters.done.lexington !== undefined ? 1 : 0) + (g.chapters.done.charlestown !== undefined ? 1 : 0);

export function stepCaptains(g: G): void {
  footCompanies(g).forEach((c, i) => {
    c.captain ??= CAPTAINS[(c.id + i) % CAPTAINS.length];
    const have = c.skills?.length ?? 0;
    if (have >= due(g) || c.choices?.length) return;
    c.choices = have === 0 ? ['marksmen', 'pioneers', 'lightmen', 'bayonets'] : (['marksmen', 'pioneers', 'lightmen', 'bayonets'] as Skill[]).filter((s) => !trained(c, s));
    note(g, `${c.captain} asks how ${c.name.toLowerCase()} should be trained.`, 'plain', c);
  });
}

export function skill(game: Game, company: number, s: Skill): boolean {
  const g = asG(game);
  const c = townCompanies(g).find((q) => q.id === company);
  if (!c?.choices?.includes(s)) return false;
  c.skills = [...(c.skills ?? []), s];
  c.choices = undefined;
  note(g, `${c.name}: ${SKILLS[s].name.toLowerCase()}.`, 'good', c);
  return true;
}
