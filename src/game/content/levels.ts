import { t as tr } from '../../i18n.js';
import type { LevelStat, TalentDef, Meta, Rarity } from '../types.js';

export const MASTERY_SLOT_CAP = 3;
export const MASTERY_CARDS = {
  fieldNotes: { path: 'survey', icon: 'scroll', cap: 0 },
  stipend: { path: 'survey', icon: 'coin', cap: 0 },
  deduction: { path: 'survey', icon: 'flag', cap: 4 },
  foresight: { path: 'survey', icon: 'shield', cap: 3 },
  edge: { path: 'duel', icon: 'sword', cap: 5 },
  stamina: { path: 'duel', icon: 'heart', cap: 0 },
  freshGuard: { path: 'duel', icon: 'shield', cap: 0 },
  aftercare: { path: 'duel', icon: 'fang', cap: 3 },
  charges: { path: 'blast', icon: 'bomb', cap: 0 },
  fieldChemist: { path: 'blast', icon: 'venom', cap: 0 },
  powder: { path: 'blast', icon: 'flame', cap: 5 },
  salvage: { path: 'blast', icon: 'sparkle', cap: 2 },
} as const;
export type MasteryId = keyof typeof MASTERY_CARDS;
export const MASTERY_PATHS = ['survey', 'duel', 'blast'] as const;
export const masteryName = (id: string) => tr('mastery.' + id + '.name');
export const masteryDesc = (id: string) => tr('mastery.' + id + '.desc');

export const LEVEL_DRAW_COUNT = 3;
export const LEVEL_REROLL_BASE = 4;     // 本批首次重置的金币
export const LEVEL_REROLL_STEP = 4;     // 每次重置的涨价
export const LEVEL_STATS: LevelStat[] = [
  { id: 'atk', icon: 'sword', vals: { common: 1, rare: 2, epic: 3 } },
  { id: 'def', icon: 'shield', vals: { common: 1, rare: 2, epic: 3 } },
  { id: 'maxHp', icon: 'heart', vals: { common: 6, rare: 12, epic: 18 } },
  { id: 'gold', icon: 'coin', vals: { common: 10, rare: 20, epic: 30 } },
  { id: 'heal', icon: 'potion', vals: { common: 10, rare: 20, epic: 30 } },
  { id: 'xpFloor', icon: 'book', vals: { common: 4, rare: 8, epic: 12 } },
  // 每层成长只出史诗档：一局抽不到几次，拿到一次就是「+1 攻/防 每层」
  { id: 'atkFloor', icon: 'sword', minRarity: 'epic', vals: { common: 1, rare: 1, epic: 1 } },
  { id: 'defFloor', icon: 'shield', minRarity: 'epic', vals: { common: 1, rare: 1, epic: 1 } },
  { id: 'goldKill', icon: 'coin', vals: { common: 1, rare: 2, epic: 3 } },
  { id: 'healKill', icon: 'fang', vals: { common: 1, rare: 2, epic: 3 } },
  // 每击杀经验是全表最强的一项：从稀有起步，不出普通档，压低出现概率
  { id: 'xpKill', icon: 'sparkle', minRarity: 'rare', vals: { common: 2, rare: 2, epic: 3 } },
];
// 牌池有 11 类，如果等概率出现，核心三项（攻/防/血）每级只有约 27% 的机会露面，
// 整体强度会被稀释。这里给不同类一点出现权重：面板型常驻，情境型偶尔出现。
export const LEVEL_WEIGHT: Record<string, number> = {
  atk: 2.0, def: 2.0, maxHp: 2.0,
  gold: 1.1, heal: 1.1,
  atkFloor: 1.0, defFloor: 1.0,
  goldKill: 0.8, healKill: 0.8, xpFloor: 0.9,
  xpKill: 1.0,
};

export const levelStat = (id: string): LevelStat => LEVEL_STATS.find((st) => st.id === id)!;
export const levelStatName = (st: LevelStat): string => tr('level.' + st.id + '.name');

// 每层成长：拿到一次就是「每进入新层 +1」，下楼时直接累加（不再拆成每 4 层）。
// 靠 minRarity: 'epic' 控制出现频率，不靠把数字摊薄。
export const levelChoiceStat = (id: string): string => id.split(':')[0];
export const levelChoiceRarity = (id: string): Rarity => id.split(':')[1] as Rarity;
export const levelChoiceAmount = (id: string): number => levelStat(levelChoiceStat(id)).vals[levelChoiceRarity(id)];
export const levelChoiceDesc = (id: string): string => tr('level.' + levelChoiceStat(id) + '.desc', { n: levelChoiceAmount(id) });
export const levelBonusValue = (s: { levelTaken?: Record<string, number> }, id: string): string => tr('level.bonus.val.' + id, { n: (s.levelTaken || {})[id] || 0 });
export const levelBonusCount = (s: { levelTaken?: Record<string, number> }): number =>
  LEVEL_STATS.filter((st) => ((s.levelTaken || {})[st.id] || 0) > 0).length;

// ---------- 天赋（职业） ----------
// 每局开局选一个，整局不可更换；效果常驻，UI 里占遗物条第一格。
export const GLADIATOR_SOLO_ATK = 2;
export const HEALER_POTION_HEAL = 1;
export const HEALER_POTION_MAXHP = 1;
export const BRAWLER_EVERY = 8;
export const BRAWLER_HP = 1;
export const BRAWLER_DEF = 1;
export const BRAWLER_ATK = 1;
export const BRAWLER_HEAL = 1;
export const CHEST_FIND_CHANCE = 0.03;
export const TALENTS: TalentDef[] = [
  { id: 'gladiator', icon: 'sword', color: '#ffab2e' },
  { id: 'brawler', icon: 'hand', color: '#ff6b8a' },
  { id: 'treasureHunter', icon: 'chest', color: '#ffd54a' },
  { id: 'healer', icon: 'flask', color: '#5ce8a4' },
];
export const talentById = (id: string): TalentDef | undefined => TALENTS.find((t) => t.id === id);
export const talentName = (t: TalentDef): string => tr('talent.' + t.id + '.name');
export function talentDesc(t: TalentDef): string {
  return tr('talent.' + t.id + '.desc', {
    soloAtk: GLADIATOR_SOLO_ATK, every: BRAWLER_EVERY, hp: BRAWLER_HP, def: BRAWLER_DEF,
    atk: BRAWLER_ATK, heal: BRAWLER_HEAL, chestPct: Math.round(CHEST_FIND_CHANCE * 100),
    healerHeal: HEALER_POTION_HEAL, healerHp: HEALER_POTION_MAXHP,
  });
}
export const talentFlavor = (t: TalentDef): string => tr('talent.' + t.id + '.flavor');
export const talentWho = (t: TalentDef): string => tr('talent.' + t.id + '.who');
export const hasTalent = (s: { talent?: string | null }, id: string): boolean => s.talent === id;
// 天赋勋章存在跨局 meta 里：每个天赋首次通关点亮一枚，鼓励换职业重开。
export function sanitizeMedals(raw: unknown): Record<string, boolean> {
  const src = (raw || {}) as Record<string, unknown>;
  const out: Record<string, boolean> = {};
  for (const t of TALENTS) if (src[t.id]) out[t.id] = true;
  return out;
}
export function awardTalentMedal(meta: Meta, id: string): boolean {
  if (!talentById(id)) return false;
  meta.medals = sanitizeMedals(meta.medals);
  if (meta.medals[id]) return false;
  meta.medals[id] = true;
  return true;
}
export const talentMedalCount = (meta: Meta | null | undefined): number => TALENTS.filter((t) => meta && meta.medals && meta.medals[t.id]).length;
