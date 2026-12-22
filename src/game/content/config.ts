import { t as tr } from '../../i18n.js';
import type { Difficulty } from '../types.js';

export const DIFFICULTIES: Record<string, Difficulty> = {
  easy: { id: 'easy', threat: 0.78, power: 0.80, loot: 1.35, hp: 12, gold: 8, potions: 2 },
  normal: { id: 'normal', threat: 1, power: 0.98, loot: 1, hp: 10, gold: 6, potions: 2 },
  hard: { id: 'hard', threat: 1.22, power: 1.08, loot: 0.8, hp: 8, gold: 5, potions: 1 },
};
export const difficultyName = (d: { id: string }): string => tr('difficulty.' + d.id + '.name');
export const difficultyTag = (d: { id: string }): string => tr('difficulty.' + d.id + '.tag');

// 两条构筑轴：推理流把「插对的旗」换成战力，体魄流把「生命上限」换成战力。
// 所有加成都是确定性的加减，预演数字仍然等于实际结算。

export const BAL = {
  // 怪物强度只由深度决定，不读取玩家面板：加血加防就是纯收益，不会把敌人一起喂大。
  // 前 18 层保留旧曲线，之后切到缓坡，普通怪不再反超关底血量。
  mobHp: 2.2, mobHpF: 0.45, mobHpQ: 0.6, mobHpBend: 5, mobHpLateF: 1.4, mobHpLateQ: 0.035,
  mobAtk: 0.9, mobAtkF: 0.12, mobAtkQ: 0.03,
  lvXp: 6, lvXpF: 3, lvHp: 1, lvAtk: 1, lvAtkEvery: 3, lvDefEvery: 8,
  potionPct: 0.3, prayPct: 0.45, descendPct: 0.05,
  trapBase: 2, trapF: 0,
  bloodCost: 3, bloodAtk: 1,
  shopWhet: 1, mobGold: 1, mobGoldF: 0.15, chestGold: 2, chestGoldF: 0.5,
};
