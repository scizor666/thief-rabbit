import type { Difficulty } from './config';
export interface Rec { name: string; time: number; win: 'escape' | 'ko'; date: string }
export const TOP = 10;
const key = (d: Difficulty) => `thief-rabbit.records.${d}`;
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function load(d: Difficulty, s: Store = localStorage): Rec[] {
  try {
    const a = JSON.parse(s.getItem(key(d)) ?? '[]');
    return Array.isArray(a) ? a.filter(r => typeof r?.time === 'number' && typeof r?.name === 'string').slice(0, TOP) : [];
  } catch { return []; }
}
export const qualifies = (d: Difficulty, time: number, s: Store = localStorage) => {
  const l = load(d, s);
  return l.length < TOP || time < l[TOP - 1].time;
};
/** Returns the new record's position, or -1 if it did not make the list. */
export function save(d: Difficulty, r: Rec, s: Store = localStorage): number {
  const l = [...load(d, s), r].sort((a, b) => a.time - b.time).slice(0, TOP);
  try { s.setItem(key(d), JSON.stringify(l)); } catch { /* private mode: play on without saving */ }
  return l.indexOf(r);
}
export const fmt = (t: number) => `${Math.floor(t / 60)}:${(t % 60 < 10 ? '0' : '') + (Math.floor(t * 10) / 10 % 60).toFixed(1)}`;
