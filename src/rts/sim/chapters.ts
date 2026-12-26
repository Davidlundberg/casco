/**
 * The campaign. A chapter's id is also the id of its card in cards.ts (title, date, text, choices). A new chapter is a
 * new entry and a new card; saves only remember ids and the step reached, so old games pick it up.
 */
import { EARLY } from './chapters1';
import { RISING } from './chapters2';
import { LAKE_AND_HARBOUR } from './chapters3';
import { HILL_AND_SNOW } from './chapters4';
import { LAST } from './chapters5';
import type { ChapterDef } from './steps';

export type { ChapterDef, Step } from './steps';
export const CHAPTERS: ChapterDef[] = [...EARLY, ...RISING, ...LAKE_AND_HARBOUR, ...HILL_AND_SNOW, ...LAST];
