import type { LoreChapter, LogZone, LogPage } from '../types.js';
export const LORE_CHAPTERS: LoreChapter[] = [
  { id: 1, at: 1 },
  { id: 2, at: 3 },
  { id: 3, at: 10 },
  { id: 4, at: 11 },
  { id: 5, at: 20 },
  { id: 6, at: 25 },
  { id: 7, at: 30 },
  { id: 8, at: 31 },
  { id: 9, at: 40 },
  { id: 10, at: 50 },
];
export const loreUnlocked = (deep?: number): number => LORE_CHAPTERS.filter((c) => (deep || 0) >= c.at).length;

export const LOG_FROM = 11;
export const LOG_CHANCE = 0.45;
export const LOG_ZONES: LogZone[] = [
  { id: 'seal', from: 11, to: 13 },
  { id: 'salt', from: 14, to: 16 },
  { id: 'star', from: 17, to: 19 },
  { id: 'bone', from: 20, to: 22 },
  { id: 'trench', from: 23, to: 26 },
  { id: 'time', from: 27, to: 29 },
  { id: 'eye', from: 30, to: 30 },
  { id: 'corridor', from: 31, to: 40 },
  { id: 'vein', from: 41, to: 50 },
];
export const logZoneOf = (f: number): string => (LOG_ZONES.find((z) => f >= z.from && f <= z.to) || LOG_ZONES[0]).id;
export const LOG_PAGES: LogPage[] = [
  { id: 'seal1', zone: 'seal' },
  { id: 'seal2', zone: 'seal' },
  { id: 'seal3', zone: 'seal' },
  { id: 'salt4', zone: 'salt' },
  { id: 'salt5', zone: 'salt' },
  { id: 'salt6', zone: 'salt' },
  { id: 'star7', zone: 'star' },
  { id: 'star8', zone: 'star' },
  { id: 'star9', zone: 'star' },
  { id: 'bone10', zone: 'bone' },
  { id: 'bone11', zone: 'bone' },
  { id: 'bone12', zone: 'bone' },
  { id: 'trench13', zone: 'trench' },
  { id: 'trench14', zone: 'trench' },
  { id: 'trench15', zone: 'trench' },
  { id: 'time16', zone: 'time' },
  { id: 'time17', zone: 'time' },
  { id: 'time18', zone: 'time' },
  { id: 'eye19', zone: 'eye' },
  { id: 'corridor1', zone: 'corridor' },
  { id: 'corridor2', zone: 'corridor' },
  { id: 'corridor3', zone: 'corridor' },
  { id: 'vein4', zone: 'vein' },
  { id: 'vein5', zone: 'vein' },
  { id: 'vein6', zone: 'vein' },
];
export const logPagesOf = (zone: string): LogPage[] => LOG_PAGES.filter((p) => p.zone === zone);
// 掉一页：只看当前层、当前区带的池子，本局不重复；最后一层必出一页
