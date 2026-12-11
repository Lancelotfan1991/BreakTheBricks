import { COLS, ROWS } from './core.js';
import type { TileLike } from './types.js';

// ---------- geometry ----------
export const idx = (x: number, y: number): number => y * COLS + x;
export const xy = (i: number): { x: number; y: number } => ({ x: i % COLS, y: Math.floor(i / COLS) });
export function neighbors(i: number): number[] {
  const { x, y } = xy(i);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS) out.push(idx(nx, ny));
    }
  return out;
}
export const isThreat = (t: { kind: string }): boolean => t.kind === 'monster' || t.kind === 'elite' || t.kind === 'trap' || t.kind === 'boss' || t.kind === 'mini';
// 会打架的格子（含小 BOSS）：点它进战斗、卷轴标记它、双击连锁翻到它都要走同一条路
export const isMobKind = (k: string): boolean => k === 'monster' || k === 'elite' || k === 'boss' || k === 'mini';
// 数字只统计「尚未探明」的威胁：探明或清除后数字会减小，快速展开因此始终可用
export const liveHidden = (t: { kind: string; revealed: boolean }): boolean => isThreat(t) && !t.revealed;
export function hiddenThreatCount(s: { tiles: TileLike[] }, i: number): number {
  return neighbors(i).reduce((a, j) => a + (liveHidden(s.tiles[j]) ? 1 : 0), 0);
}
export function recalc(s: { tiles: TileLike[] }): void {
  for (const t of s.tiles) t.n = hiddenThreatCount(s, t.i);
}
