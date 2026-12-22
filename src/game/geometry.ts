import { COLS, ROWS, boardSizeOf } from './core.js';
import type { RiftRoom, TileLike } from './types.js';

// ---------- geometry ----------
export const idx = (x: number, y: number, cols = COLS): number => y * cols + x;
export const xy = (i: number, cols = COLS): { x: number; y: number } => ({ x: i % cols, y: Math.floor(i / cols) });
export function neighbors(i: number, { cols, rows } = { cols: COLS, rows: ROWS }): number[] {
  const { x, y } = xy(i, cols);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) out.push(idx(nx, ny, cols));
    }
  return out;
}
export const isThreat = (t: { kind: string }): boolean => t.kind === 'monster' || t.kind === 'elite' || t.kind === 'trap' || t.kind === 'boss' || t.kind === 'mini';
// 会打架的格子（含小 BOSS）：点它进战斗、卷轴标记它、双击连锁翻到它都要走同一条路
export const isMobKind = (k: string): boolean => k === 'monster' || k === 'elite' || k === 'boss' || k === 'mini';
// 数字只统计「尚未探明」的威胁：探明或清除后数字会减小，快速展开因此始终可用
export const liveHidden = (t: { kind: string; revealed: boolean }): boolean => isThreat(t) && !t.revealed;
type Board = { tiles: TileLike[]; rift?: { room: RiftRoom } | null };
export function hiddenThreatCount(s: Board, i: number): number {
  return neighbors(i, boardSizeOf(s)).reduce((a, j) => a + (liveHidden(s.tiles[j]) ? 1 : 0), 0);
}
export function recalc(s: Board): void {
  for (const t of s.tiles) t.n = hiddenThreatCount(s, t.i);
}
