import { DOOR_MIN_FLOOR, isBossFloor } from './core.js';
import { LOG_PAGES, logZoneOf, logPagesOf } from './content/logs.js';
import type { RngState } from './types.js';

// ---------- RNG ----------
export function rand(s: RngState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const ri = (s: RngState, a: number, b: number): number => a + Math.floor(rand(s) * (b - a + 1));
export const pick = <T>(s: RngState, arr: readonly T[]): T => arr[Math.floor(rand(s) * arr.length)];
export function shuffle<T>(s: RngState, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// 大地之门的位置必须与随机数无关：planFloor 在选天赋时会重跑一次，
// 若在这里消耗 rand，同一层的门会换位置，甚至影响后续生成。
export function hash32(a: number, b: number): number {
  let h = (a | 0) ^ Math.imul(b | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
// 一局只开一扇门：由种子挑一个主题区（11..29）的非 Boss 层
export function doorFloorFor(seed: number): number {
  // 大地之门仍只在前三章（第 11–29 层）出现，不进入隐藏区域。
  const span = 29 - DOOR_MIN_FLOOR + 1;
  let f = DOOR_MIN_FLOOR + (hash32(seed | 0, 0x51ed) % span);
  while (isBossFloor(f)) f--;
  return f;
}
// 隐藏事件：一整局各出现一次，位置由种子决定，且避开 Boss 层、彼此不同层。
export function hiddenEventFloor(seed: number, salt: number, lo: number, hi: number): number {
  let f = lo + (hash32(seed | 0, salt) % (hi - lo + 1));
  while (isBossFloor(f)) f = f < hi ? f + 1 : lo;
  return f;
}
export const wheelFloorFor = (seed: number): number => hiddenEventFloor(seed, 0x7a11, 6, 24);
export function sacrificeFloorFor(seed: number): number {
  let f = hiddenEventFloor(seed, 0x5ac1, 4, 26);
  if (f === wheelFloorFor(seed)) f = f < 26 ? f + 1 : f - 1;
  while (isBossFloor(f)) f = f < 26 ? f + 1 : 4;
  return f;
}
export function libraryFloorFor(seed: number): number {
  // 裂缝只在读完之后生成的新楼层出现，给第 39 层至少留一次机会。
  const f = 31 + (hash32(seed | 0, 0x11b2) % 9);
  return f === 39 ? 31 + (hash32(seed | 0, 0x11b3) % 8) : f;
}
export function crackChanceFor(sanity: number): number {
  return sanity < 10 ? 0.6 : sanity < 20 ? 0.3 : 0;
}
export function hutFloorFor(seed: number): number {
  let f = hiddenEventFloor(seed, 0x4ca7, 4, 24);
  while (f === wheelFloorFor(seed) || f === sacrificeFloorFor(seed)) f = f < 24 ? f + 1 : 4;
  while (isBossFloor(f)) f = f < 24 ? f + 1 : 4;
  return f;
}
// 日记：保证给一页（优先当前区带，其次任意未收集页）
export function grantLogPage(s: RngState & { floor: number; logFound?: string[] }): string | null {
  const found = new Set(s.logFound || []);
  let pool = logPagesOf(logZoneOf(s.floor)).filter((p) => !found.has(p.id));
  if (!pool.length) pool = LOG_PAGES.filter((p) => !found.has(p.id));
  if (!pool.length) return null;
  const page = pool[Math.floor(rand(s) * pool.length)];
  s.logFound = (s.logFound || []).concat(page.id);
  return page.id;
}
