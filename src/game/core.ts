import { t as tr } from '../i18n.js';
import type { RiftRoom, SpiralLayout, ThemeState } from './types.js';
import { spiralSize } from './spiral.js';
import { DIFFICULTIES, difficultyName, difficultyTag, BAL } from './content/config.js';
export { DIFFICULTIES, difficultyName, difficultyTag, BAL };

export const COLS = 7;
export const ROWS = 9;
export const SIZE = COLS * ROWS;
const BOARD_DIMENSIONS = { cols: COLS, rows: ROWS };
export const RIFT_ROOMS = ['swamp', 'plaza', 'treasure', 'reliquary', 'cinder', 'spiral'] as const;
const RIFT_DIMENSIONS: Record<Exclude<RiftRoom, 'spiral'>, { cols: number; rows: number }> = {
  swamp: BOARD_DIMENSIONS, plaza: { cols: 9, rows: 11 }, treasure: { cols: 5, rows: 7 }, reliquary: { cols: 5, rows: 7 }, cinder: { cols: 5, rows: 7 }, vault: { cols: 5, rows: 7 },
};
export function boardSizeOf(s: { rift?: { room: RiftRoom; spiralLayout?: SpiralLayout } | null }) {
  if (s.rift?.room === 'spiral') return spiralSize(s);
  return (s.rift && RIFT_DIMENSIONS[s.rift.room]) || BOARD_DIMENSIONS;
}
export const MAX_FLOOR = 50;
export const BOSS_EVERY = 10;
export const MINI_EVERY = 5;   // 每 5 层一只小 BOSS（10/20/30 由关底 Boss 顶替）
export const SAVE_VERSION = 20;
export const isBossFloor = (f: number): boolean => f % BOSS_EVERY === 0;
export const isFinalFloor = (f: number): boolean => f >= MAX_FLOOR;
export const ENDING_IDS = ['failure', 'normal', 'deep', 'perfect'];

// ---------- 主题区域 ----------
// 50 层分五章。前三章沿用主题机制；后两章是隐藏区域，P1 先不叠新主题。
export const ACTS = 5;
export const THEMED_ACTS = 3;
export const THEMES = ['inferno', 'totem', 'grave'];
export const actOf = (f: number): number => Math.min(ACTS, Math.ceil(f / BOSS_EVERY));
export const zoneDepth = (f: number): number => ((f - 1) % BOSS_EVERY) + 1;
export const themeOf = (s: ThemeState & { rift?: unknown }): string | null => s.rift ? null : (s.actThemes && s.actThemes[actOf(s.floor)]) || null;
export const themeAt = (s: ThemeState, f: number): string | null => (s.actThemes && s.actThemes[actOf(f)]) || null;
export const themeName = (id: string): string => tr('theme.' + id + '.name');
export const themeDesc = (id: string): string => tr('theme.' + id + '.desc');
// ---------- 叙事：三幕 / 旅途纪事 ----------
// 每一幕的地脉主题不同，但真正变化的是「源」渗出来的症状（热 / 注视 / 回收）。
export const actTitle = (f: number): string => 'act.' + actOf(f) + '.name';
export const actLine = (f: number): string => 'act.' + actOf(f) + '.line';
// 旅途纪事按「抵达过的最深层」逐章解锁：1 / 3 / 10 / 11 / 20 / 25 / 30
export const themeIcon = (id: string): string => (id === 'inferno' ? 'flame' : id === 'totem' ? 'totem' : 'skull');
// 第二区固定「火 / 图腾」二选一；第三区给第二区没选的那个 + 墓园。
export function themePairFor(s: ThemeState, act: number): string[] {
  if (act <= 1 || act > THEMED_ACTS) return [];
  if (act === 2) return ['inferno', 'totem'];
  return [(s.actThemes && s.actThemes[2]) === 'inferno' ? 'totem' : 'inferno', 'grave'];
}

// gold 是开局金币：第一层必定落一个消耗品商店（见 planEvents），而第 1 层的
// 消耗品单价被深度折扣压到 20，所以三档难度开局都至少买得起一件。
// 初始旗数与难度无关：三档都是 3 面，难度只调威胁/数值
export const START_FLAGS = 3;
export const SHOP_ELIXIR_HP = 3;
export const BOMB_DAMAGE = 6;         // 炸弹基础固定伤害：前期杂兵一发带走，后期精英与龙王炸不死
// 临时护盾：先于生命承伤，每进入新层清空；只在战斗中生效（陷阱/火/图腾不吸盾）。
export const SHIELD_CAP = 6;
export const SHIELD_POTION_GAIN = 3;
export const RELIC_SHIELD_LANTERN = 2;   // 守夜灯：每层开始的护盾
export const RELIC_SHIELD_CORE_BONUS = 2; // 盾芯：护盾药剂额外护盾

// 理智：0 进入崩溃但不结束本局；恢复到正数时回到相应档位。
export const SANITY_MAX = 100;
export const SANITY_START = 100;
export const SANITY_VALOR = 80;
export const SANITY_PANIC = 60;
export const SANITY_DESPAIR = 20;
export const SANITY_DESPAIR_ATK_PENALTY = 2;
export const SANITY_DESPAIR_DEF_PENALTY = 1;
export const SANITY_BREAKDOWN_ATK_PENALTY = 4;
export const SANITY_BREAKDOWN_DEF_PENALTY = 3;
export const SANITY_DESPAIR_HP_PENALTY = 0.15;
export const SANITY_BREAKDOWN_HP_PENALTY = 0.30;
// maxHp 是永久上限；理智只影响可用上限，不在存档中重复扣除。
export function maxHpOf(p: { maxHp: number; sanity: number }): number {
  const band = sanityStateAt(p.sanity);
  const penalty = band === 'breakdown' ? SANITY_BREAKDOWN_HP_PENALTY : band === 'despair' ? SANITY_DESPAIR_HP_PENALTY : 0;
  return Math.max(1, p.maxHp - Math.floor(p.maxHp * penalty));
}
export function sanityStateAt(value: number) {
  const n = Number.isFinite(value) ? value : SANITY_START;
  return n <= 0 ? 'breakdown' : n > SANITY_VALOR ? 'valor' : n < SANITY_DESPAIR ? 'despair' : n < SANITY_PANIC ? 'panic' : '';
}
// 状态：燃烧/中毒按「战斗交换或下行一层」结算一次，持续回合数写在状态上。
export const BURN_TURNS = 5;
export const BURN_DMG = 1;         // 没有技能值时的灼伤兜底
export const POISON_TURNS = 10;
export const DEFBREAK_TURNS = 5;
export const FOCUS_TURNS = 5;
export const SOLVE_DEF_CUT = 1;        // 识破基础收益：本层全体怪物防御 −1
export const SOLVE_FLAG_GOLD = 1;      // 每面插对的旗换 4 金币
export const SOLVE_PERFECT_XP = 3;    // 剩余威胁全部插旗（完美识破）的额外经验
export const RELIC_SIEGE_CAP = 2;      // 破阵：旗帜换防御削减的上限
export const RELIC_MORALE_CAP = 2;     // 夺气：旗帜换攻击削减的上限
export const RELIC_MIND_XP = 10;       // 全识：完美识破的额外经验
export const RELIC_MIND_DEF = 1;       // 全识：完美识破再削防御
export const RELIC_SURVEY_CAP = 2;     // 测绘师：卷轴探明威胁换攻击的上限
export const RELIC_VIGOR_STEP = 4;    // 血气方刚：每 4 点生命上限换 1 攻击
export const RELIC_VIGOR_CAP = 3;     // 血气方刚：派生攻击上限
export const RELIC_RECOIL = 2;         // 反震甲：每次被反击反弹的伤害
export const GROWTH_LIMITS = { level: 26, whet: 5, plate: 4, elixir: 5, healer: 8, brawler: 5 } as const;
export const STRATA_STEP = 4;
export const STRATA_CAP = 8;
export const RELIC_RUN_REROLLS = 10;
export const HUNTER_RELICS_PER_ACT = 2;
export const STRATA_DEF = 1;           // 层岩誓约：每下行一层的防御成长
export const STRATA_HP = 1;            // 层岩誓约：每下行一层的生命上限成长

// ---------- 地城机关 ----------
// 机关是叠加在地板之上的额外层级：不替代格子内容，也不改变「数字只数威胁」的规则。
// 每 5 次有效操作结算一次地城时钟：魔法图腾脉冲、火势蔓延都挂在这一拍上。
export const HAZARD_TICK = 5;
// 事件格：每层落一个。商店只占少数，其余是可直接搜刮的遗骸类事件。
// 事件不是威胁，不计入邻格数字；出现即亮在棋盘上。
export const WALL_MIN_FLOOR = 3;       // 石墙是全地城共有的结构，从第 3 层起每层都有
export const WALL_MIN = 3;             // 一簇石墙的格数
export const WALL_MAX = 5;
// 石墙暂时下线：它挡路又会吃掉可推理的格子，玩家反馈「干扰推理」。
// 机制代码保留（地图生成、拆除、炸弹轰开、帮助页都有开关），重新设计后再打开。
export const RULES = { walls: false };
export const FIRE_BASE = 1;            // 火焰：基础灼烧
export const FIRE_F = 0.15;            // 火焰：每点深度的加成
export const FIRE_CAP = 12;            // 同层同时燃烧的格数上限
// 灼热地狱：区内第 d 层铺几片火（Boss 层不铺）。越深铺得越多，但总格数受 FIRE_CAP 约束。
export const INFERNO_FIRE_PATCHES = [1, 1, 2, 2, 3, 3, 3, 4, 4, 0];
export const TOTEM_MAGIC_CHARGES = 6;  // 魔法图腾的脉冲次数
export const TOTEM_MAGIC_BASE = 1;     // 魔法图腾：每次脉冲的基础伤害
export const TOTEM_MAGIC_F = 0.12;     // 魔法图腾：每点深度的加成
export const TOTEM_DEATH_ATK_STEP = 5; // 死亡图腾：每 5 深度 +1 怪物攻击
export const TOTEM_DEATH_DEF_STEP = 6; // 死亡图腾：每 6 深度 +1 怪物防御
export const SUMMON_TOTEM_CHARGES = 3; // 召唤图腾：最多召唤 3 只精锐
// 图腾遗迹：区内非 Boss 层按 魔法→死亡→召唤 轮换；Boss 层三座齐上。
export const TOTEM_CYCLE = ['magic', 'death', 'summon'];
export const GRAVE_REVIVE_PCT = 0.5;   // 寂静墓园：怪物以半血复活一次
export const DOOR_MIN_FLOOR = 11;      // 大地之门只出现在主题区，回退 5 层
export const DOOR_BACK = 5;

// 单价 = 基准价 × 深度系数 × 遗物倍率。同一层内价格固定（不随购买次数涨价），
// 但会随深度上浮：金币收入跟着层数涨（怪物 2+f、宝箱 8+3f），单价若恒定，
// 第 1 层永远买不起、第 20 层又无处可花。基准价从第 1 层的 40% 起，
// 每下一层 +6%，第 SHOP_PRICE_FULL_FLOOR 层起回到基准价。
export const SHOP_PRICE_FLOOR1 = 0.4;
export const SHOP_PRICE_STEP = 0.06;
export const SHOP_PRICE_FULL_FLOOR = 11;
export function shopDepthMult(f: number): number {
  const depth = Math.max(1, Math.floor(Number(f) || 1));
  // 价格随深度一路上涨，不再 11 层后封顶：后期金币不会把商店买空
  return Math.min(2.5, SHOP_PRICE_FLOOR1 + SHOP_PRICE_STEP * (depth - 1));
}
// 基准单价（第 SHOP_PRICE_FULL_FLOOR 层及以后的实际价格）。
export const SHOP_PARAMS = { elixir: { hp: SHOP_ELIXIR_HP }, bomb: { dmg: BOMB_DAMAGE } };
// 护盾药剂的实际数值：拿不拿盾芯，购买前就要在描述里看到
