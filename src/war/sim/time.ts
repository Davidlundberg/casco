/** Turns and dates. Month 0 is September 1765; a turn is a season in peace and a month in war. */
import type { Turn, War } from '../types';

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;

export const monthIndex = (year: number, month: number): number => (year - 1765) * 12 + (month - 9);
/** December 1776: the turn that holds it is the last */
export const LAST_MONTH = monthIndex(1776, 12);

const calendarMonth = (month: number): number => (month + 8) % 12;

export function turnAt(n: number, month: number, war: boolean): Turn {
  const cal = calendarMonth(month);
  const season = cal >= 8 && cal <= 10 ? 'Autumn' : cal >= 2 && cal <= 4 ? 'Spring' : cal >= 5 && cal <= 7 ? 'Summer' : 'Winter';
  return { n, month, name: war ? MONTH_NAMES[cal]! : season, year: 1765 + Math.floor((month + 8) / 12), pace: war ? 'month' : 'season' };
}

/** December to March: hard frost, sleds can move and the flats can freeze */
export const isWinter = (w: War): boolean => { const c = calendarMonth(w.when.month); return c === 11 || c <= 2; };
export const steps = (w: War): number => (w.when.pace === 'month' ? 1 : 2);
/** the share of a season's income, pay and drift that one turn carries */
export const share = (w: War): number => (w.when.pace === 'month' ? 0.5 : 1);
