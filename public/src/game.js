// 破砖深渊 — 纯逻辑层（无 DOM，可在 Node 中直接测试）
// 文案一律走 i18n：本文件只产出 key 与参数，不产出任何面向玩家的字串。
import { t as tr, ref } from './i18n.js';

export const COLS = 7;
export const ROWS = 9;
export const SIZE = COLS * ROWS;
export const MAX_FLOOR = 50;
export const BOSS_EVERY = 10;
export const MINI_EVERY = 5;   // 每 5 层一只小 BOSS（10/20/30 由关底 Boss 顶替）
export const SAVE_VERSION = 20;
export const isBossFloor = (f) => f % BOSS_EVERY === 0;
export const isFinalFloor = (f) => f >= MAX_FLOOR;
export const ENDING_IDS = ['failure', 'normal', 'deep', 'perfect'];

// ---------- 主题区域 ----------
// 50 层分五章。前三章沿用主题机制；后两章是隐藏区域，P1 先不叠新主题。
export const ACTS = 5;
export const THEMED_ACTS = 3;
export const THEMES = ['inferno', 'totem', 'grave'];
export const actOf = (f) => Math.min(ACTS, Math.ceil(f / BOSS_EVERY));
export const zoneDepth = (f) => ((f - 1) % BOSS_EVERY) + 1;
export const themeOf = (s) => (s.actThemes && s.actThemes[actOf(s.floor)]) || null;
export const themeAt = (s, f) => (s.actThemes && s.actThemes[actOf(f)]) || null;
export const themeName = (id) => tr('theme.' + id + '.name');
export const themeDesc = (id) => tr('theme.' + id + '.desc');
// ---------- 叙事：三幕 / 旅途纪事 ----------
// 每一幕的地脉主题不同，但真正变化的是「源」渗出来的症状（热 / 注视 / 回收）。
export const actTitle = (f) => 'act.' + actOf(f) + '.name';
export const actLine = (f) => 'act.' + actOf(f) + '.line';
// 旅途纪事按「抵达过的最深层」逐章解锁：1 / 3 / 10 / 11 / 20 / 25 / 30
export const LORE_CHAPTERS = [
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
export const loreUnlocked = (deep) => LORE_CHAPTERS.filter((c) => (deep || 0) >= c.at).length;

export const themeIcon = (id) => (id === 'inferno' ? 'flame' : id === 'totem' ? 'totem' : 'skull');
// 第二区固定「火 / 图腾」二选一；第三区给第二区没选的那个 + 墓园。
export function themePairFor(s, act) {
  if (act <= 1 || act > THEMED_ACTS) return [];
  if (act === 2) return ['inferno', 'totem'];
  return [s.actThemes[2] === 'inferno' ? 'totem' : 'inferno', 'grave'];
}

// gold 是开局金币：第一层必定落一个消耗品商店（见 planEvents），而第 1 层的
// 消耗品单价被深度折扣压到 20，所以三档难度开局都至少买得起一件。
// 初始旗数与难度无关：三档都是 3 面，难度只调威胁/数值
export const START_FLAGS = 3;
export const DIFFICULTIES = {
  easy: { id: 'easy', threat: 0.78, power: 0.80, loot: 1.35, hp: 12, gold: 8, potions: 2 },
  normal: { id: 'normal', threat: 1, power: 0.98, loot: 1, hp: 10, gold: 6, potions: 2 },
  hard: { id: 'hard', threat: 1.22, power: 1.08, loot: 0.8, hp: 8, gold: 5, potions: 1 },
};
export const difficultyName = (d) => tr('difficulty.' + d.id + '.name');
export const difficultyTag = (d) => tr('difficulty.' + d.id + '.tag');

// 两条构筑轴：推理流把「插对的旗」换成战力，体魄流把「生命上限」换成战力。
// 所有加成都是确定性的加减，预演数字仍然等于实际结算。
export const SHOP_ELIXIR_HP = 3;
export const BOMB_DAMAGE = 6;         // 炸弹基础固定伤害：前期杂兵一发带走，后期精英与龙王炸不死
// 临时护盾：先于生命承伤，每进入新层清空；只在战斗中生效（陷阱/火/图腾不吸盾）。
export const SHIELD_CAP = 6;
export const SHIELD_POTION_GAIN = 3;
export const RELIC_SHIELD_LANTERN = 2;   // 守夜灯：每层开始的护盾
export const RELIC_SHIELD_CORE_BONUS = 2; // 盾芯：护盾药剂额外护盾

// 理智：0–100。高于 80 英勇，低于 60 恐慌，低于 20 绝望；只影响面板，不引入随机。
export const SANITY_MAX = 100;
export const SANITY_START = 100;
export const SANITY_VALOR = 80;
export const SANITY_PANIC = 60;
export const SANITY_DESPAIR = 20;
// 状态：燃烧/中毒按「战斗交换或下行一层」结算一次，持续回合数写在状态上。
export const BURN_TURNS = 5;
export const BURN_DMG = 1;         // 没有技能值时的灼伤兜底
export const POISON_TURNS = 10;
export const DEFBREAK_TURNS = 5;
export const FOCUS_TURNS = 5;
export const SOLVE_DEF_CUT = 1;        // 识破基础收益：本层全体怪物防御 −1
export const SOLVE_FLAG_GOLD = 2;      // 每面插对的旗换 4 金币
export const SOLVE_PERFECT_XP = 3;    // 剩余威胁全部插旗（完美识破）的额外经验
export const RELIC_SIEGE_CAP = 2;      // 破阵：旗帜换防御削减的上限
export const RELIC_MORALE_CAP = 2;     // 夺气：旗帜换攻击削减的上限
export const RELIC_MIND_XP = 10;       // 全识：完美识破的额外经验
export const RELIC_MIND_DEF = 1;       // 全识：完美识破再削防御
export const RELIC_SURVEY_CAP = 2;     // 测绘师：卷轴探明威胁换攻击的上限
export const RELIC_VIGOR_STEP = 4;    // 血气方刚：每 4 点生命上限换 1 攻击
export const RELIC_VIGOR_CAP = 3;     // 血气方刚：派生攻击上限
export const RELIC_RECOIL = 2;         // 反震甲：每次被反击反弹的伤害
export const STRATA_DEF = 1;           // 层岩誓约：每下行一层的防御成长
export const STRATA_HP = 1;            // 层岩誓约：每下行一层的生命上限成长

// ---------- 地城机关 ----------
// 机关是叠加在地板之上的额外层级：不替代格子内容，也不改变「数字只数威胁」的规则。
// 每 5 次有效操作结算一次地城时钟：魔法图腾脉冲、火势蔓延都挂在这一拍上。
export const HAZARD_TICK = 5;
// 事件格：每层落一个。商店只占少数，其余是可直接搜刮的遗骸类事件。
// 事件不是威胁，不计入邻格数字；出现即亮在棋盘上。
export const SHOP_KINDS = ['shopSupply', 'shopRelic', 'shrine'];
export const REMAINS_KINDS = ['corpse', 'bones', 'tomb'];
export const EVENT_KINDS = [...SHOP_KINDS, ...REMAINS_KINDS];
export const EVENT_ITEMS = {
  shopSupply: ['potion', 'scroll', 'bomb', 'shield', 'antidote'],
  shopRelic: ['relic'],
  shrine: ['whet', 'elixir', 'pouch'],
};
// 每个事件格的库存：买一件少一件，买空售罄；下一层的新事件格才刷新。
// 永久属性（神龛）每格各 1 件，配合价格递增双重防止金币无限换战力。
// 转盘：钻石级隐藏事件。权重固定，结果由种子随机；UI 只负责把指针停到对应扇区。
export const WHEEL_OUTCOMES = [
  { id: 'gold', weight: 22, gold: 25 },
  { id: 'bombs', weight: 15, n: 3 },
  { id: 'potions', weight: 15, n: 3 },
  { id: 'scrolls', weight: 12, n: 2 },
  { id: 'relicCommon', weight: 12, rarity: 'common' },
  { id: 'relicEpic', weight: 4, rarity: 'epic' },
  { id: 'doll', weight: 12 },
  { id: 'relicTwo', weight: 8, n: 2, rarity: 'common' },
  { id: 'shield', weight: 12, n: 3 },
];
// 流血的匣子：每段伸手都要付固定生命，奖励逐段升级；可以随时收手。
export const BOX_STAGES = [
  { cost: 5, rarity: 'common' },
  { cost: 10, rarity: 'rare' },
  { cost: 15, rarity: 'epic' },
  { cost: 20, rarity: 'epic', gold: 25 },
];
export const BOX_BREAK_ATK = 30;       // 攻击力达到这个值才能砸开匣子
export const EVENT_STOCK = {
  shopSupply: { potion: 2, scroll: 2, bomb: 2, shield: 2, antidote: 2 },
  shopRelic: { relic: 3 },
  shrine: { whet: 1, elixir: 1, pouch: 1 },
};
// 遗骸类事件：每次搜索只结算一件，权重合计 100。
const REMAINS_PLAYER_KEY = { potion: 'potions', bomb: 'bombs', scroll: 'scrolls', antidote: 'antidotes' };
export const REMAINS_LOOT = {
  corpse: [
    { id: 'gold', w: 34, min: 5, max: 12 },
    { id: 'potion', w: 18, n: 1 },
    { id: 'bomb', w: 14, n: 1 },
    { id: 'scroll', w: 12, n: 1 },
    { id: 'antidote', w: 10, n: 1 },
    { id: 'relic', w: 12, rarity: 'common' },
  ],
  bones: [
    { id: 'gold', w: 24, min: 4, max: 10 },
    { id: 'bomb', w: 22, n: 2 },
    { id: 'scroll', w: 18, n: 1 },
    { id: 'shield', w: 20, n: 5 },
    { id: 'relic', w: 16, rarity: 'common' },
  ],
  tomb: [
    { id: 'gold', w: 26, min: 8, max: 16 },
    { id: 'potion', w: 20, n: 2 },
    { id: 'shield', w: 18, n: 6 },
    { id: 'scroll', w: 12, n: 1 },
    { id: 'relic', w: 14, rarity: 'common' },
    { id: 'relic', w: 10, rarity: 'rare' },
  ],
};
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
export function shopDepthMult(f) {
  const depth = Math.max(1, Math.floor(Number(f) || 1));
  return Math.min(1, SHOP_PRICE_FLOOR1 + SHOP_PRICE_STEP * (depth - 1));
}
// 基准单价（第 SHOP_PRICE_FULL_FLOOR 层及以后的实际价格）。
export const SHOP = [
  { id: 'potion', icon: 'potion', base: 10 },
  { id: 'whet', icon: 'sword', base: 20 },
  { id: 'plate', icon: 'shield', base: 20 },
  { id: 'elixir', icon: 'flask', base: 20 },
  { id: 'pouch', icon: 'flag', base: 20 },
  { id: 'scroll', icon: 'scroll', base: 10 },
  { id: 'bomb', icon: 'bomb', base: 10 },
  { id: 'shield', icon: 'shield', base: 10 },
  { id: 'antidote', icon: 'flask', base: 10 },
];
// 遗物按品级定价：遗物商店会亮出具体一件，购买前就知道品级与价格。
export const RELIC_PRICE = { common: 25, rare: 35, epic: 50 };
const SHOP_PARAMS = { elixir: { hp: SHOP_ELIXIR_HP }, bomb: { dmg: BOMB_DAMAGE } };
// 护盾药剂的实际数值：拿不拿盾芯，购买前就要在描述里看到
export const shieldGain = (s) => SHIELD_POTION_GAIN + (s && hasRelic(s, 'shieldCore') ? RELIC_SHIELD_CORE_BONUS : 0);
export function gainShield(s, n, out) {
  const p = s.player;
  const before = p.shield || 0;
  p.shield = Math.min(SHIELD_CAP, Math.max(0, before + Math.max(0, n)));
  const gained = p.shield - before;
  if (gained > 0) ev(out, 'shield', { amount: gained });
  return gained;
}
export const shopName = (it) => tr('shop.' + it.id + '.name');
export const shopDesc = (it, s) => {
  if (it.id === 'pouch') return tr('shop.pouch.desc', { have: Math.min(FLAG_BONUS_CAP, (s && s.flagBonus) || 0), cap: FLAG_BONUS_CAP });
  if (it.id === 'shield') return tr('shop.shield.desc', { n: shieldGain(s) });
  if (it.id === 'antidote') return tr('shop.antidote.desc');
  return tr('shop.' + it.id + '.desc', it.id === 'bomb' && s ? { dmg: bombBase(s) } : SHOP_PARAMS[it.id]);
};

// 每个区域一套怪物：换区换的不只是名字，还有族群构成与首领。
// min/max 读的是区内深度（1–10），所以每个区域都从低阶怪起步、到高阶怪收尾；
// 数值模板保持同一套，区域只改变敌人的面孔，不额外抬高或压低这 10 层的强度。
const ROSTERS = {
  base: [
    { id: 'bat', icon: 'bat', race: 'beast', hp: 0.7, atk: 1.15, def: 0, min: 1, max: 3 },
    { id: 'slime', icon: 'slime', race: 'ooze', hp: 1.35, atk: 0.78, def: 0, min: 1, max: 4 },
    { id: 'skeleton', icon: 'skeleton', race: 'undead', hp: 1, atk: 1, def: 1, min: 2, max: 6 },
    { id: 'spider', icon: 'spider', race: 'beast', hp: 0.85, atk: 1.28, def: 0, min: 3, max: 7 },
    { id: 'orc', icon: 'orc', race: 'humanoid', hp: 1.12, atk: 1.18, def: 1, min: 4, max: 8 },
    { id: 'golem', icon: 'golem', race: 'construct', hp: 1.55, atk: 0.9, def: 3, min: 5, max: 8 },
    { id: 'wraith', icon: 'wraith', race: 'undead', hp: 0.92, atk: 1.12, def: 4, min: 6, max: 8 },
  ],
  inferno: [
    { id: 'emberBat', icon: 'bat', race: 'beast', hp: 0.7, atk: 1.15, def: 0, min: 1, max: 3 },
    { id: 'magmaSlime', icon: 'slime', race: 'elemental', hp: 1.35, atk: 0.78, def: 0, min: 1, max: 4 },
    { id: 'cinderBone', icon: 'skeleton', race: 'undead', hp: 1, atk: 1, def: 1, min: 2, max: 6 },
    { id: 'ashSpider', icon: 'spider', race: 'beast', hp: 0.85, atk: 1.28, def: 0, min: 3, max: 7 },
    { id: 'emberImp', icon: 'orc', race: 'demon', hp: 1.12, atk: 1.18, def: 1, min: 4, max: 8 },
    { id: 'obsidianGolem', icon: 'golem', race: 'construct', hp: 1.55, atk: 0.9, def: 3, min: 5, max: 8 },
    { id: 'emberWraith', icon: 'wraith', race: 'elemental', hp: 0.92, atk: 1.12, def: 4, min: 6, max: 8 },
  ],
  totem: [
    { id: 'altarBat', icon: 'bat', race: 'beast', hp: 0.7, atk: 1.15, def: 0, min: 1, max: 3 },
    { id: 'mudPuppet', icon: 'slime', race: 'construct', hp: 1.35, atk: 0.78, def: 0, min: 1, max: 4 },
    { id: 'runeBone', icon: 'skeleton', race: 'undead', hp: 1, atk: 1, def: 1, min: 2, max: 6 },
    { id: 'totemSpider', icon: 'spider', race: 'beast', hp: 0.85, atk: 1.28, def: 0, min: 3, max: 7 },
    { id: 'totemOrc', icon: 'orc', race: 'humanoid', hp: 1.12, atk: 1.18, def: 1, min: 4, max: 8 },
    { id: 'stoneWarden', icon: 'golem', race: 'construct', hp: 1.55, atk: 0.9, def: 3, min: 5, max: 8 },
    { id: 'oathWraith', icon: 'wraith', race: 'undead', hp: 0.92, atk: 1.12, def: 4, min: 6, max: 8 },
  ],
  grave: [
    { id: 'cryptBat', icon: 'bat', race: 'beast', hp: 0.7, atk: 1.15, def: 0, min: 1, max: 3 },
    { id: 'corpseWax', icon: 'slime', race: 'ooze', hp: 1.35, atk: 0.78, def: 0, min: 1, max: 4 },
    { id: 'risenBone', icon: 'skeleton', race: 'undead', hp: 1, atk: 1, def: 1, min: 2, max: 6 },
    { id: 'cryptSpider', icon: 'spider', race: 'beast', hp: 0.85, atk: 1.28, def: 0, min: 3, max: 7 },
    { id: 'ghoul', icon: 'orc', race: 'undead', hp: 1.12, atk: 1.18, def: 1, min: 4, max: 8 },
    { id: 'tombGolem', icon: 'golem', race: 'construct', hp: 1.55, atk: 0.9, def: 3, min: 5, max: 8 },
    { id: 'wailWraith', icon: 'wraith', race: 'undead', hp: 0.92, atk: 1.12, def: 4, min: 6, max: 8 },
  ],
};
// 精英都持钥、穿同一副守卫甲，只换族群与名号；Boss 的图标随区域换，血条上能直接看出换了敌人。
const ELITES = {
  base: { id: 'guardian', icon: 'guardian', race: 'construct', hp: 1, atk: 1, def: 0 },
  inferno: { id: 'emberWarden', icon: 'guardian', race: 'construct', hp: 1, atk: 1, def: 0 },
  totem: { id: 'totemWarden', icon: 'guardian', race: 'construct', hp: 1, atk: 1, def: 0 },
  grave: { id: 'graveKeeper', icon: 'guardian', race: 'undead', hp: 1, atk: 1, def: 0 },
};
// 小 BOSS：不拿钥匙、但比钥匙守卫更硬，击杀掉宝箱
const MINIS = {
  base: { id: 'miniWarden', icon: 'crown', race: 'construct', hp: 1, atk: 1, def: 1 },
  inferno: { id: 'miniEmber', icon: 'crown', race: 'demon', hp: 1, atk: 1, def: 1 },
  totem: { id: 'miniTotem', icon: 'crown', race: 'construct', hp: 1, atk: 1, def: 1 },
  grave: { id: 'miniGrave', icon: 'crown', race: 'undead', hp: 1, atk: 1, def: 1 },
};
const BOSSES = {
  base: { id: 'dragon', icon: 'dragon', race: 'dragon', hp: 1, atk: 1, def: 0 },
  inferno: { id: 'infernoLord', icon: 'flame', race: 'demon', hp: 1, atk: 1, def: 0 },
  totem: { id: 'totemColossus', icon: 'totem', race: 'construct', hp: 1, atk: 1, def: 0 },
  grave: { id: 'graveLord', icon: 'skull', race: 'undead', hp: 1, atk: 1, def: 0 },
};
// 30/40 层是新章的占位首领，真正机制留到后续内容期。
const SPECIAL_BOSSES = {
  30: { id: 'abyssSovereign', icon: 'dragon', race: 'elemental', hp: 60, atk: 18, def: 3, xp: 12, gold: 80 },
  40: { id: 'gatekeeper', icon: 'guardian', race: 'construct', hp: 75, atk: 20, def: 4, xp: 14, gold: 100 },
};

// 怪物技能值：着火/剧毒的初始强度由怪种决定，不再用全局固定数。
const MOB_SKILLS = {
  emberBat: { burn: 1 },
  magmaSlime: { burn: 1 },
  cinderBone: { burn: 1 },
  ashSpider: { burn: 1, poison: 1 },
  emberImp: { burn: 2 },
  obsidianGolem: { burn: 1 },
  emberWraith: { burn: 1 },
  mudPuppet: { poison: 1 },
  totemSpider: { poison: 2 },
  corpseWax: { poison: 1 },
  cryptSpider: { poison: 3 },
  ghoul: { poison: 2 },
  emberWarden: { burn: 2 },
  totemWarden: { poison: 2 },
  graveKeeper: { poison: 3 },
  miniEmber: { burn: 3 },
  miniTotem: { poison: 2 },
  miniGrave: { poison: 3 },
  dragon: { burn: 2, poison: 2 },
  infernoLord: { burn: 4 },
  totemColossus: { poison: 4 },
  graveLord: { poison: 6 },
  abyssSovereign: { poison: 4 },
  gatekeeper: { burn: 3 },
};
export const mobSkills = (m) => (m && (m.burn || m.poison)) ? { burn: m.burn || 0, poison: m.poison || 0 } : null;

// 最终首领：大地心脏。不是一条总血条，而是同一格连续三场首领战：
// 外壳、触手、核心各自满血、各自一条血条，击败前一个才会出现下一个。
export const HEART = {
  order: ['shell', 'tentacle', 'core'],
  shell: { hp: 36, atk: 0, def: 9 },
  tentacle: { hp: 48, atk: 16, def: 2, sanity: 8, poison: 8, burn: 8 },
  core: { hp: 36, atk: 12, def: 3, grow: 5, heal: 6, sanity: 8, doom: 5 },
};

export const RACES = ['beast', 'ooze', 'undead', 'humanoid', 'construct', 'demon', 'elemental', 'dragon'];
// 不再给每一小层起名：显示「大层名 · 第 N 层」，深度仍由 zoneDepth 给出
export const floorName = (f) => tr('chapter.' + actOf(f)) + ' · ' + tr('floor.idx', { n: zoneDepth(f) });
export const mobName = (m) => tr('mob.' + m.id + '.name');
export const mobFlavor = (m) => tr('mob.' + m.id + '.flavor');
export const heartPhaseName = (m) => tr('mob.heart.phase.' + (m && m.phaseId ? m.phaseId : 'shell'));
export const heartDoomLeft = (m) => Math.max(0, HEART.core.doom - ((m && m.doomCharge) || 0));
export function mobDisplayName(m) {
  const base = mobName(m);
  if (!m || !m.finalBoss) return base;
  const name = base + ' · ' + heartPhaseName(m);
  return m.phaseId === 'core' ? name + ' · ' + tr('ui.boss.doom', { n: heartDoomLeft(m) }) : name;
}
export const raceName = (id) => tr('race.' + id);
export const mobRace = (m) => (m && RACES.includes(m.race) ? raceName(m.race) : '');

// ---------- 日志残页：前两批远征者留下的东西 ----------
// 第 10 层之后，每下一层都有概率在一具遗体上捡到一页；每个区带掉落池不同。
export const LOG_FROM = 11;
export const LOG_CHANCE = 0.45;
export const LOG_ZONES = [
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
export const logZoneOf = (f) => (LOG_ZONES.find((z) => f >= z.from && f <= z.to) || LOG_ZONES[0]).id;
export const LOG_PAGES = [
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
export const logPagesOf = (zone) => LOG_PAGES.filter((p) => p.zone === zone);
// 掉一页：只看当前层、当前区带的池子，本局不重复；最后一层必出一页
export function rollLogPage(s) {
  if (s.floor < LOG_FROM) return null;
  const zone = logZoneOf(s.floor);
  const found = new Set(s.logFound || []);
  const pool = logPagesOf(zone).filter((p) => !found.has(p.id));
  if (!pool.length) return null;
  const chance = (s.floor >= 30 && s.floor <= 30) || s.floor >= 50 ? 1 : LOG_CHANCE;
  if (rand(s) > chance) return null;
  return pool[Math.floor(rand(s) * pool.length)].id;
}

// ---------- 遗物 ----------
// 设计红线：遗物只改变「代价与收益」，不改变「信息量」——不自动标雷、不透视威胁，
// 战斗全程保持确定性（无命中 / 暴击 / 浮动），预演数字永远等于实际结算。
export const RELIC_RARITY = {
  common: { weight: 60, color: '#8fd8ff' },
  rare: { weight: 30, color: '#c9a3ff' },
  epic: { weight: 10, color: '#ffd54a' },
};
export const RELIC_CATS = ['explore', 'combat', 'supply', 'pact'];
export const rarityName = (id) => tr('rarity.' + id);
export const catName = (id) => tr('cat.' + id);
export const RELIC_DRAW_COUNT = 3;
// 一局能拿到的遗物必须远少于池子，构筑才有取舍。守卫每 2 层才掉一次，龙王另给一次。
export const RELIC_EVERY = 2;
export const isRelicFloor = (f) => !isBossFloor(f) && f % RELIC_EVERY === 0;
export const RELIC_WHET_CAP = 6;
export const RELIC_BANNER_CAP = 12;
export const RELIC_WARD_CHARGES = 3;
export const RELIC_FLAG_BONUS = 3;
export const ALTAR_FLAG_BONUS = 2;
// 旗子成长加成封顶：没有这个上限，金币够多就能一路加下去，旗数迟早超过单层威胁总量。
// +9 配合难度基数得到 13/12/11 面，深渊与炼狱仍低于各层威胁数；地窖从第 4 层起会追平或略超。
export const FLAG_BONUS_CAP = 9;
export const RELIC_TALLY_XP = 2;        // 结绳：每面插对的旗换经验
export const RELIC_TRAP_FLAG_GOLD = 2;  // 拾荒爪：每面插对的陷阱换金币
export const RELIC_CHRONICLE_HEAL = 0.15; // 编年史：完美识破回复生命上限的 15%
export const RELIC_HEART_GAIN = 1;      // 噬心：每次击杀的生命上限成长
export const RELIC_HEART_CAP = 6;      // 噬心：击杀累积的次数上限
export const RELIC_PAINT_ATK = 2;       // 战纹：攻击加成
export const RELIC_PAINT_HP = 3;        // 战纹：生命上限代价
export const RELIC_WHETSTONE_ATK = 1;   // 磨刀石：永久攻击
export const RELIC_RIB_DEF = 1;         // 护心骨：永久防御
export const RELIC_BLOOD_SAC_HP = 3;    // 血囊：永久生命上限
export const RELIC_THORN_MAIL = 1;      // 荆棘甲：每次被反击反弹的伤害
export const RELIC_PADDED_REDUCE = 1;   // 甲衬：固定减伤（减免后至少仍受 1 点）
export const RELIC_PENNANT_FLAGS = 2;   // 号旗：旗子上限
export const RELIC_LOOT_SACK_GOLD = 1;  // 战利品袋：每次击杀额外金币
export const RELIC_POWDER_DMG = 6;     // 火药桶：炸弹伤害 +30
export const RELIC_BLAST_MUL = 2;       // 烈性炸药：炸弹伤害翻倍
export const RELIC_SIEGE_MUL = 2;       // 破城雷管：对精英与龙王的炸弹伤害翻倍
export const RELIC_FUSE_XP = 0.5;       // 引信：炸弹击杀额外经验
export const RELIC_FORGE_GROW = 1;      // 锻膛：每次炸弹击杀，炸弹基础伤害永久 +5
export const RELIC_BOMB_CACHE = 2;      // 军械箱：获得时立刻补充 6 枚炸弹
export const RELIC_REROLL_BASE = 5;    // 遗物重置：本批首次重置的金币
export const RELIC_REROLL_STEP = 4;    // 遗物重置：每次重置的涨价
export const RELIC_REROLL_DISCOUNT = 5;// 典当票：每批首次重置直接免费（等于基础价）
export const RELIC_RATION_HEAL = 0.1;   // 干粮：下行额外回复
export const RELIC_TORCH_GOLD = 4;     // 火把：炸弹清除目标的额外金币
export const RELIC_TORCH_SHOP = 0.5;    // 火把：炸弹售价倍率
export const RELIC_WARD_DEF = 2;        // 龙鳞护符：防御
export const RELIC_ELITE_DMG = 3;     // 破守者：对钥匙守卫与龙王的伤害加成
export const RELIC_TRAP_MUL = 0.5;      // 钉底靴：陷阱伤害倍率
export const RELIC_PLATE_STEP = 10;     // 骨甲：每 40 生命上限换 1 点固定减伤
export const RELIC_PLATE_CAP = 2;       // 骨甲：固定减伤上限
export const RELIC_VOW_HP = 8;         // 静默誓约：生命上限加成
export const RELIC_VOW_DEF = 2;         // 静默誓约：防御加成
export const RELIC_VOW_ATK = 2;         // 静默誓约：攻击代价
export const GREEDY_HEART_SHOP = 1.2;   // 贪婪之心：商店价格倍率
export const RELIC_BOUNTY_GOLD = 2;     // 赏金令：每次击杀额外金币
export const RELIC_MIDAS_STEP = 12;     // 点金手：每 12 金币换 1 攻击与 1 防御
export const RELIC_MIDAS_CAP = 3;      // 点金手：派生攻防上限
export const RELIC_DEED_GOLD = 8;      // 矿脉契：每次下行的金币
export const RELIC_INTEREST_RATE = 0.1; // 高利贷：每次下行按当前金币结算的利息
export const RELIC_AMBUSH_HALF = 0.5;   // 定神符：偷袭伤害减半
export const RELIC_BELL_CHEST = 1;      // 寻宝铃：每层额外宝箱
export const RELIC_GREEDY_KILL_GOLD = 1.5; // 贪婪之心：击杀金币倍率
export const RELIC_KILL_POTION_CHANCE = 0.15; // 猎手水囊：击杀掉药水的概率
export const RELIC_POTION_FLAT = 3;     // 浓炼药液：每瓶药水额外回复

// ---------- 升级奖励 ----------
// 升级不只涨基础面板：每次升级三选一，让「升级」也成为构筑决策。
// 数值刻意给得克制：这张表一局会被抽到 40 次以上，单点数字会被放大成主要成长来源。
//   · 面板型：攻击 / 防御 / 生命上限（立刻生效）
//   · 每层型：金币 / 回血 / 经验 / 攻击 / 防御（下楼时结算，按层数累积）
//   · 每击杀型：经验 / 金币 / 回血（击杀时结算）
// `minRarity` 让特别强的项从更低的出现概率起步（目前只有每击杀经验）。
export const LEVEL_DRAW_COUNT = 3;
export const LEVEL_REROLL_BASE = 4;     // 本批首次重置的金币
export const LEVEL_REROLL_STEP = 4;     // 每次重置的涨价
export const LEVEL_STATS = [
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
export const LEVEL_WEIGHT = {
  atk: 2.0, def: 2.0, maxHp: 2.0,
  gold: 1.1, heal: 1.1,
  atkFloor: 1.0, defFloor: 1.0,
  goldKill: 0.8, healKill: 0.8, xpFloor: 0.9,
  xpKill: 1.0,
};

export const levelStat = (id) => LEVEL_STATS.find((st) => st.id === id);
export const levelStatName = (st) => tr('level.' + st.id + '.name');

// 每层成长：拿到一次就是「每进入新层 +1」，下楼时直接累加（不再拆成每 4 层）。
// 靠 minRarity: 'epic' 控制出现频率，不靠把数字摊薄。
export const levelChoiceStat = (id) => id.split(':')[0];
export const levelChoiceRarity = (id) => id.split(':')[1];
export const levelChoiceAmount = (id) => levelStat(levelChoiceStat(id)).vals[levelChoiceRarity(id)];
export const levelChoiceDesc = (id) => tr('level.' + levelChoiceStat(id) + '.desc', { n: levelChoiceAmount(id) });
export const levelBonusValue = (s, id) => tr('level.bonus.val.' + id, { n: (s.levelTaken || {})[id] || 0 });
export const levelBonusCount = (s) =>
  LEVEL_STATS.filter((st) => ((s.levelTaken || {})[st.id] || 0) > 0).length;

// ---------- 天赋（职业） ----------
// 每局开局选一个，整局不可更换；效果常驻，UI 里占遗物条第一格。
export const TALENTS = [
  { id: 'gladiator', icon: 'sword', color: '#ffab2e' },
  { id: 'brawler', icon: 'hand', color: '#ff6b8a' },
  { id: 'treasureHunter', icon: 'chest', color: '#ffd54a' },
  { id: 'healer', icon: 'flask', color: '#5ce8a4' },
];
export const talentById = (id) => TALENTS.find((t) => t.id === id);
export const talentName = (t) => tr('talent.' + t.id + '.name');
export const talentDesc = (t) => tr('talent.' + t.id + '.desc');
export const talentFlavor = (t) => tr('talent.' + t.id + '.flavor');
export const talentWho = (t) => tr('talent.' + t.id + '.who');
export const hasTalent = (s, id) => s.talent === id;
// 天赋勋章存在跨局 meta 里：每个天赋首次通关点亮一枚，鼓励换职业重开。
export function sanitizeMedals(raw) {
  const out = {};
  for (const t of TALENTS) if (raw && raw[t.id]) out[t.id] = true;
  return out;
}
export function awardTalentMedal(meta, id) {
  if (!talentById(id)) return false;
  meta.medals = sanitizeMedals(meta.medals);
  if (meta.medals[id]) return false;
  meta.medals[id] = true;
  return true;
}
export const talentMedalCount = (meta) => TALENTS.filter((t) => meta && meta.medals && meta.medals[t.id]).length;

// 医者：每层直接入包 1 瓶；服药额外回复 10 点，并永久 +10 生命上限。
export const HEALER_POTION_HEAL = 1;
export const HEALER_POTION_MAXHP = 1;

// 格斗家：每 5 杀随机长一项，四类等概率
export const BRAWLER_EVERY = 8;
export const BRAWLER_HP = 1;
export const BRAWLER_DEF = 1;
export const BRAWLER_ATK = 1;
export const BRAWLER_HEAL = 1;
export const BRAWLER_TYPES = ['hp', 'def', 'atk', 'heal'];

// 探险家（宝藏猎人）：亲手翻空地时，每格有 5% 额外发现一只遗物宝箱（每层最多 1 只）。
// 满程约 200 次翻格，按每层封顶算，期望约 +0.05×翻格数、且实际大多被 1 只/层钳住。
export const CHEST_FIND_CHANCE = 0.03;

// 越深越容易遇到高品质遗物。权重随层数连续漂移：
// 第 1 层 60/30/10，第 30 层 30/45/30，中间平滑过渡。
// 抽档与抽件分开掷，池子里增减同档遗物只改同类出场率，不会带偏整体曲线。
export function relicRarityWeights(floor = 1) {
  const t = Math.max(0, Math.min(1, (floor - 1) / (MAX_FLOOR - 1)));
  return {
    common: RELIC_RARITY.common.weight * (1 - 0.5 * t),
    rare: RELIC_RARITY.rare.weight * (1 + 0.5 * t),
    epic: RELIC_RARITY.epic.weight * (1 + 2 * t),
  };
}

export const RELICS = [
  { id: 'spikeSoles', icon: 'rl-spikeSoles', cat: 'explore', rarity: 'common' },
  { id: 'carefulStep', icon: 'rl-carefulStep', cat: 'explore', rarity: 'common' },
  { id: 'trapSalvage', icon: 'rl-trapSalvage', cat: 'explore', rarity: 'common' },
  { id: 'tally', icon: 'rl-tally', cat: 'explore', rarity: 'common' },
  { id: 'pennant', icon: 'rl-pennant', cat: 'explore', rarity: 'common' },
  { id: 'blastWave', icon: 'rl-blastWave', cat: 'explore', rarity: 'common' },
  { id: 'bannerLord', icon: 'rl-bannerLord', cat: 'explore', rarity: 'rare' },
  { id: 'bannerBearer', icon: 'rl-bannerBearer', cat: 'explore', rarity: 'rare' },
  { id: 'cartographer', icon: 'rl-cartographer', cat: 'explore', rarity: 'rare' },
  { id: 'chronicle', icon: 'rl-chronicle', cat: 'explore', rarity: 'rare' },
  { id: 'perfectMind', icon: 'rl-perfectMind', cat: 'explore', rarity: 'epic' },
  { id: 'steadyNerve', icon: 'rl-steadyNerve', cat: 'explore', rarity: 'epic' },
  { id: 'treasureBell', icon: 'rl-treasureBell', cat: 'explore', rarity: 'epic' },

  { id: 'thornMail', icon: 'rl-thornMail', cat: 'combat', rarity: 'common' },
  { id: 'whetstone', icon: 'rl-whetstone', cat: 'combat', rarity: 'common' },
  { id: 'ribguard', icon: 'rl-ribguard', cat: 'combat', rarity: 'common' },
  { id: 'bloodSac', icon: 'rl-bloodSac', cat: 'combat', rarity: 'common' },
  { id: 'spikedMail', icon: 'rl-spikedMail', cat: 'combat', rarity: 'common' },
  { id: 'dragonWard', icon: 'rl-dragonWard', cat: 'combat', rarity: 'rare' },
  { id: 'guardianBane', icon: 'rl-guardianBane', cat: 'combat', rarity: 'rare' },
  { id: 'vampiricEdge', icon: 'rl-vampiricEdge', cat: 'combat', rarity: 'common' },
  { id: 'heartEater', icon: 'rl-heartEater', cat: 'combat', rarity: 'rare' },
  { id: 'fuse', icon: 'fuse', cat: 'combat', rarity: 'rare' },
  { id: 'warPaint', icon: 'rl-warPaint', cat: 'combat', rarity: 'common' },
  { id: 'momentum', icon: 'rl-momentum', cat: 'combat', rarity: 'epic' },
  { id: 'bonePlate', icon: 'rl-bonePlate', cat: 'combat', rarity: 'epic' },
  { id: 'bastion', icon: 'rl-bastion', cat: 'combat', rarity: 'epic' },
  { id: 'whetSoul', icon: 'rl-whetSoul', cat: 'combat', rarity: 'rare' },
  { id: 'siegeBreak', icon: 'rl-siegeBreak', cat: 'combat', rarity: 'rare' },
  { id: 'moraleBreak', icon: 'rl-moraleBreak', cat: 'combat', rarity: 'rare' },
  { id: 'recoilMail', icon: 'rl-recoilMail', cat: 'combat', rarity: 'rare' },
  { id: 'vigor', icon: 'rl-vigor', cat: 'combat', rarity: 'rare' },

  { id: 'ironStomach', icon: 'rl-ironStomach', cat: 'supply', rarity: 'common' },
  { id: 'wardLantern', icon: 'rl-wardLantern', cat: 'supply', rarity: 'common' },
  { id: 'mindBell', icon: 'rl-mindBell', cat: 'supply', rarity: 'common' },
  { id: 'wormwood', icon: 'rl-wormwood', cat: 'supply', rarity: 'common' },
  { id: 'wetFelt', icon: 'rl-wetFelt', cat: 'supply', rarity: 'common' },
  { id: 'alchemist', icon: 'rl-alchemist', cat: 'supply', rarity: 'rare' },
  { id: 'shieldCore', icon: 'rl-shieldCore', cat: 'supply', rarity: 'rare' },
  { id: 'rosary', icon: 'rl-rosary', cat: 'supply', rarity: 'rare' },
  { id: 'mint', icon: 'rl-mint', cat: 'supply', rarity: 'common' },
  { id: 'lootSack', icon: 'rl-lootSack', cat: 'supply', rarity: 'common' },
  { id: 'bounty', icon: 'rl-bounty', cat: 'supply', rarity: 'rare' },
  { id: 'deed', icon: 'rl-deed', cat: 'supply', rarity: 'common' },
  { id: 'usury', icon: 'rl-usury', cat: 'supply', rarity: 'rare' },
  { id: 'deepPockets', icon: 'rl-deepPockets', cat: 'supply', rarity: 'common' },
  { id: 'torch', icon: 'torch', cat: 'supply', rarity: 'common' },
  { id: 'altarGrace', icon: 'rl-altarGrace', cat: 'supply', rarity: 'rare' },
  { id: 'rations', icon: 'rl-rations', cat: 'supply', rarity: 'common' },
  { id: 'prospector', icon: 'rl-prospector', cat: 'supply', rarity: 'common' },
  { id: 'powderKeg', icon: 'rl-powderKeg', cat: 'supply', rarity: 'common' },
  { id: 'bombBag', icon: 'rl-bombBag', cat: 'supply', rarity: 'common' },
  { id: 'bombCache', icon: 'rl-bombCache', cat: 'supply', rarity: 'common' },
  { id: 'blastCharge', icon: 'rl-blastCharge', cat: 'supply', rarity: 'rare' },
  { id: 'siegeBlast', icon: 'rl-siegeBlast', cat: 'supply', rarity: 'epic' },
  { id: 'forge', icon: 'rl-forge', cat: 'supply', rarity: 'rare' },
  { id: 'pawnTicket', icon: 'rl-pawnTicket', cat: 'supply', rarity: 'common' },
  { id: 'hunterFlask', icon: 'rl-hunterFlask', cat: 'supply', rarity: 'epic' },
  { id: 'richBrew', icon: 'rl-richBrew', cat: 'supply', rarity: 'epic' },

  { id: 'bloodPact', icon: 'rl-bloodPact', cat: 'pact', rarity: 'epic' },
  { id: 'glassCannon', icon: 'rl-glassCannon', cat: 'pact', rarity: 'epic' },
  { id: 'greedyHeart', icon: 'rl-greedyHeart', cat: 'pact', rarity: 'rare' },
  { id: 'midas', icon: 'rl-midas', cat: 'pact', rarity: 'epic' },
  { id: 'strataOath', icon: 'rl-strataOath', cat: 'pact', rarity: 'epic' },
  { id: 'vow', icon: 'rl-vow', cat: 'pact', rarity: 'epic' },
];

// 一局最多能拿到的遗物数：遗物层守卫 + 中途倒下的每一位龙王
export const RELIC_MAX_DRAWS = Array.from({ length: MAX_FLOOR }, (_, k) => k + 1)
  .filter(isRelicFloor).length + Math.floor((MAX_FLOOR - 1) / BOSS_EVERY);

// 描述里出现的平衡数字由这里注入，改数值不必改译文，翻译不必碰数字
const RELIC_PARAMS = {
  bannerBearer: { n: RELIC_FLAG_BONUS, cap: FLAG_BONUS_CAP },
  cartographer: { cap: RELIC_SURVEY_CAP },
  perfectMind: { xp: RELIC_MIND_XP, def: RELIC_MIND_DEF },
  tally: { xp: RELIC_TALLY_XP },
  trapSalvage: { gold: RELIC_TRAP_FLAG_GOLD },
  chronicle: { pct: Math.round(RELIC_CHRONICLE_HEAL * 100) },
  whetSoul: { cap: RELIC_WHET_CAP },
  siegeBreak: { cap: RELIC_SIEGE_CAP },
  moraleBreak: { cap: RELIC_MORALE_CAP },
  recoilMail: { n: RELIC_RECOIL },
  vigor: { step: RELIC_VIGOR_STEP, cap: RELIC_VIGOR_CAP },
  heartEater: { gain: RELIC_HEART_GAIN, hp: RELIC_HEART_GAIN * RELIC_HEART_CAP },
  warPaint: { atk: RELIC_PAINT_ATK, hp: RELIC_PAINT_HP },
  whetstone: { atk: RELIC_WHETSTONE_ATK },
  ribguard: { def: RELIC_RIB_DEF },
  wardLantern: { n: RELIC_SHIELD_LANTERN },
  mindBell: { n: 5 },
  rosary: { n: 4 },
  wormwood: { n: 1 },
  wetFelt: { n: 1 },
  shieldCore: { n: RELIC_SHIELD_CORE_BONUS },
  bloodSac: { hp: RELIC_BLOOD_SAC_HP },
  thornMail: { n: RELIC_THORN_MAIL },
  spikedMail: { n: RELIC_PADDED_REDUCE },
  pennant: { n: RELIC_PENNANT_FLAGS, cap: FLAG_BONUS_CAP },
  lootSack: { gold: RELIC_LOOT_SACK_GOLD },
  bounty: { gold: RELIC_BOUNTY_GOLD },
  midas: { step: RELIC_MIDAS_STEP, cap: RELIC_MIDAS_CAP },
  deed: { gold: RELIC_DEED_GOLD },
  usury: { pct: Math.round(RELIC_INTEREST_RATE * 100) },
  powderKeg: { dmg: RELIC_POWDER_DMG },
  blastCharge: { mul: RELIC_BLAST_MUL },
  siegeBlast: { mul: RELIC_SIEGE_MUL },
  bombCache: { n: RELIC_BOMB_CACHE },
  fuse: { pct: Math.round(RELIC_FUSE_XP * 100) },
  forge: { n: RELIC_FORGE_GROW },
  pawnTicket: { gold: 5 },
  bonePlate: { step: RELIC_PLATE_STEP, cap: RELIC_PLATE_CAP },
  torch: { gold: RELIC_TORCH_GOLD },
  rations: { pct: Math.round(RELIC_RATION_HEAL * 100) },
  strataOath: { def: STRATA_DEF, hp: STRATA_HP },
  vow: { hp: RELIC_VOW_HP, def: RELIC_VOW_DEF, atk: RELIC_VOW_ATK },
  greedyHeart: { pct: Math.round((GREEDY_HEART_SHOP - 1) * 100) },
  treasureBell: { n: RELIC_BELL_CHEST },
  hunterFlask: { pct: Math.round(RELIC_KILL_POTION_CHANCE * 100) },
  richBrew: { n: RELIC_POTION_FLAT },
  dragonWard: { def: RELIC_WARD_DEF },
  guardianBane: { n: RELIC_ELITE_DMG },
};
export const relicName = (r) => tr('relic.' + r.id + '.name');
export const relicDesc = (r) => tr('relic.' + r.id + '.desc', RELIC_PARAMS[r.id]);
export const relicFlavor = (r) => tr('relic.' + r.id + '.flavor');

export const relicById = (id) => RELICS.find((r) => r.id === id);

// ---------- RNG ----------
function rand(s) {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (s, a, b) => a + Math.floor(rand(s) * (b - a + 1));
const pick = (s, arr) => arr[Math.floor(rand(s) * arr.length)];
function shuffle(s, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// 大地之门的位置必须与随机数无关：planFloor 在选天赋时会重跑一次，
// 若在这里消耗 rand，同一层的门会换位置，甚至影响后续生成。
function hash32(a, b) {
  let h = (a | 0) ^ Math.imul(b | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
// 一局只开一扇门：由种子挑一个主题区（11..29）的非 Boss 层
export function doorFloorFor(seed) {
  // 大地之门仍只在前三章（第 11–29 层）出现，不进入隐藏区域。
  const span = 29 - DOOR_MIN_FLOOR + 1;
  let f = DOOR_MIN_FLOOR + (hash32(seed | 0, 0x51ed) % span);
  while (isBossFloor(f)) f--;
  return f;
}
// 隐藏事件：一整局各出现一次，位置由种子决定，且避开 Boss 层、彼此不同层。
function hiddenEventFloor(seed, salt, lo, hi) {
  let f = lo + (hash32(seed | 0, salt) % (hi - lo + 1));
  while (isBossFloor(f)) f = f < hi ? f + 1 : lo;
  return f;
}
export const wheelFloorFor = (seed) => hiddenEventFloor(seed, 0x7a11, 6, 24);
export function sacrificeFloorFor(seed) {
  let f = hiddenEventFloor(seed, 0x5ac1, 4, 26);
  if (f === wheelFloorFor(seed)) f = f < 26 ? f + 1 : f - 1;
  while (isBossFloor(f)) f = f < 26 ? f + 1 : 4;
  return f;
}
export function libraryFloorFor(seed) {
  let f = 31 + (hash32(seed | 0, 0x11b2) % 9); // 31–39，避开 40 层首领
  return f;
}
export function crackChanceFor(sanity) {
  return sanity < 10 ? 0.6 : sanity < 20 ? 0.3 : 0;
}
export function hutFloorFor(seed) {
  let f = hiddenEventFloor(seed, 0x4ca7, 4, 24);
  while (f === wheelFloorFor(seed) || f === sacrificeFloorFor(seed)) f = f < 24 ? f + 1 : 4;
  while (isBossFloor(f)) f = f < 24 ? f + 1 : 4;
  return f;
}
// 日记：保证给一页（优先当前区带，其次任意未收集页）
export function grantLogPage(s) {
  const found = new Set(s.logFound || []);
  let pool = logPagesOf(logZoneOf(s.floor)).filter((p) => !found.has(p.id));
  if (!pool.length) pool = LOG_PAGES.filter((p) => !found.has(p.id));
  if (!pool.length) return null;
  const page = pool[Math.floor(rand(s) * pool.length)];
  s.logFound = (s.logFound || []).concat(page.id);
  return page.id;
}

function applyDoll(s, out) {
  const p = s.player;
  s.doll = true;
  p.atk = Math.max(1, p.atk - 1);
  p.def = Math.max(0, p.def - 1);
  p.maxHp = Math.max(1, p.maxHp - 2);
  p.hp = Math.min(p.hp, p.maxHp);
  syncRelicMods(s);
  loseSanity(s, 10, out);
}

function grantRandomRelic(s, rarity, out, list) {
  const pool = relicPool(s).filter((r) => r.rarity === rarity);
  if (!pool.length) { addGold(s, 10, out); return null; }
  const r = pool[Math.floor(rand(s) * pool.length)];
  if (list) list.push(r.id);
  grantRelic(s, r.id, out);
  return r.id;
}

export function wheelOutcomeAt(index) {
  return WHEEL_OUTCOMES[index] || WHEEL_OUTCOMES[0];
}

export function spinWheel(s, i) {
  const out = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || t.kind !== 'wheel' || t.used) return out;
  t.used = true;
  t.kind = 'empty';
  s.wheelUsed = true;
  s.pendingWheel = -1;
  const total = WHEEL_OUTCOMES.reduce((a, o) => a + o.weight, 0);
  let x = rand(s) * total, idx = WHEEL_OUTCOMES.length - 1;
  for (let k = 0; k < WHEEL_OUTCOMES.length; k++) { x -= WHEEL_OUTCOMES[k].weight; if (x < 0) { idx = k; break; } }
  const o = WHEEL_OUTCOMES[idx];
  t.wheelIndex = idx;
  t.wheelOutcome = o.id;
  t.wheelRelics = [];
  if (o.id === 'gold') addGold(s, o.gold, out);
  else if (o.id === 'bombs') s.player.bombs += o.n;
  else if (o.id === 'potions') s.player.potions += o.n;
  else if (o.id === 'scrolls') s.player.scrolls += o.n;
  else if (o.id === 'shield') gainShield(s, o.n, out);
  else if (o.id === 'doll') applyDoll(s, out);
  else if (o.id === 'relicTwo') { grantRandomRelic(s, o.rarity, out, t.wheelRelics); grantRandomRelic(s, o.rarity, out, t.wheelRelics); }
  else if (o.rarity) grantRandomRelic(s, o.rarity, out, t.wheelRelics);
  if (o.id !== 'relicCommon' && o.id !== 'relicEpic' && o.id !== 'relicTwo') say(s, 'log.wheel.' + o.id, o, o.id === 'doll' ? 'bad' : 'good');
  ev(out, 'wheelResult', { i, index: idx, id: o.id, relics: t.wheelRelics.slice() });
  return out;
}

export function boxChoose(s, i, action) {
  const out = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || t.kind !== 'sacrifice' || t.used || !s.box) return out;
  const p = s.player;
  const stage = s.box.stage || 0;
  if (action === 'stop') {
    // 适可而止＝彻底收手：匣子沉回岩缝，之后不能再回来
    if ((s.box.stage || 0) > 0) {
      t.used = true;
      t.kind = 'empty';
      t.boxRelics = null;
      s.box.done = true;
      s.sacrificeUsed = true;
      say(s, 'log.box.stop', 'magic');
    }
    s.pendingSacrifice = -1;
    ev(out, 'boxStop', { i });
    return out;
  }

  if (action === 'attack') {
    if (p.atk < BOX_BREAK_ATK) {
      say(s, 'log.box.attack.weak', { need: BOX_BREAK_ATK, atk: p.atk }, 'warn');
      ev(out, 'boxAttackWeak', { i });
      return out;
    }
    // 砸开：匣子不再是祭坛，而是一场无法回避的精英战；匣中之物在战后结算
    t.kind = 'monster';
    t.revealed = true;
    t.used = true;
    t.boxBroken = true;
    t.boxRelics = [];
    const epic = relicPool(s).filter((r) => r.rarity === 'epic');
    t.robLoot = epic.length ? [epic[Math.floor(rand(s) * epic.length)].id] : [];
    t.lootGold = 25;
    const m = makeMob(s, s.floor, DIFFICULTIES[s.difficulty], 'elite');
    m.id = 'boxGuardian';
  m.burn = 0; m.poison = 0;
    m.hp = m.maxHp = Math.max(1, Math.round(m.maxHp * 1.35));
    m.elite = true;
    t.mob = m;
    s.box.done = true;
    s.sacrificeUsed = true;
    s.pendingSacrifice = -1;
    s.pendingCombat = i;
    s.forcedCombat = i;
    say(s, 'log.box.attack.break', 'bad');
    ev(out, 'boxBreak', { i });
    return out;
  }

  if (action !== 'reach') return out;
  if (stage >= BOX_STAGES.length) return out;
  const st = BOX_STAGES[stage];
  if (p.hp <= st.cost) { say(s, 'log.box.no', { cost: st.cost }, 'warn'); ev(out, 'deny'); return out; }
  maybeKeyHandle(s, out, 'sacrifice');
  hurt(s, st.cost, out, 'sacrifice');
  if (s.status !== 'playing') return out;
  loseSanity(s, 3, out);
  t.boxRelics = t.boxRelics || [];
  const rid = grantRandomRelic(s, st.rarity, out, t.boxRelics);
  if (st.gold) addGold(s, st.gold, out);
  s.box.stage = stage + 1;
  if (s.box.stage >= BOX_STAGES.length) {
    s.box.done = true;
    t.used = true;
    s.sacrificeUsed = true;
  }
  say(s, 'log.box.reach', { cost: st.cost, stage: s.box.stage }, 'magic');
  if (rid) say(s, 'log.box.got', { name: ref('relic.' + rid + '.name') }, 'good');
  ev(out, 'boxReach', { i, stage: s.box.stage, cost: st.cost, relic: rid });
  return out;
}


export function libraryChoose(s, i, action) {
  const out = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || t.kind !== 'library' || t.used) return out;
  t.used = true;
  t.kind = 'empty';
  s.libraryUsed = true;
  s.pendingLibrary = -1;
  if (action === 'read') {
    s.bookChapter = true;
    s.sanityMax = Math.max(20, (s.sanityMax || SANITY_MAX) - 20);
    s.player.sanity = Math.min(s.player.sanity, s.sanityMax);
    s.player.maxHp = Math.max(1, s.player.maxHp - 2);
    s.player.hp = Math.min(s.player.hp, s.player.maxHp);
    syncRelicMods(s);
    say(s, 'log.library.read', { max: s.sanityMax }, 'bad');
    ev(out, 'library', { action, sanityMax: s.sanityMax });
  } else {
    say(s, 'log.library.leave', 'warn');
    ev(out, 'library', { action: 'leave' });
  }
  return out;
}

export function crackChoose(s, i, action) {
  const out = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || t.kind !== 'crack' || t.used) return out;
  if (action === 'give' && !s.bookChapter) { say(s, 'log.crack.no', 'warn'); ev(out, 'deny'); return out; }
  t.used = true;
  t.kind = 'empty';
  s.crackUsed = true;
  s.pendingCrack = -1;
  if (action === 'give') {
    s.bookChapter = false;
    s.crackAccepted = true;
    say(s, 'log.crack.give', 'magic');
    ev(out, 'crack', { action: 'give' });
  } else {
    say(s, 'log.crack.refuse', 'warn');
    ev(out, 'crack', { action: 'refuse' });
  }
  return out;
}

// 地底小屋：一局一次。进门即结算，不再做二次选择。
export function hutEnter(s, i) {
  const out = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || t.kind !== 'hut' || t.used) return out;
  t.used = true;
  s.hutUsed = true;
  s.pendingHut = -1;
  const p = s.player;
  maybeKeyHandle(s, out, 'hut');
  // 随机 3 项，不是把整张桌子都端上来
  const pool = ['heal', 'sanity', 'potion', 'magic', 'gold'];
  const picks = [];
  while (picks.length < 3 && pool.length) picks.push(pool.splice(Math.floor(rand(s) * pool.length), 1)[0]);
  let healed = 0;
  let gold = 0;
  let sane = 0;
  let potion = 0;
  let magic = 0;
  if (picks.includes('heal')) healed = heal(s, Math.ceil(p.maxHp * 0.5), out);
  if (picks.includes('sanity')) { const before = p.sanity; gainSanity(s, 20, out); sane = p.sanity - before; }
  if (picks.includes('potion')) { p.potions++; potion = 1; }
  if (picks.includes('magic')) { p.magicPotions = (p.magicPotions || 0) + 1; magic = 1; }
  if (picks.includes('gold')) gold = addGold(s, 1 + Math.floor(rand(s) * 20), out);
  const page = grantLogPage(s);
  say(s, 'log.hut.enter', { hp: healed, gold }, 'good');
  if (page) {
    say(s, 'log.hut.diary', { title: ref('log.' + page + '.title') }, 'magic');
    ev(out, 'logPage', { id: page });
  }
  ev(out, 'hut', { i, hp: healed, gold, page, picks, sane, potion, magic });
  return out;
}

export function useAntidote(s) {
  const out = [];
  if (s.status !== 'playing') return out;
  const p = s.player;
  if ((p.antidotes || 0) <= 0) { say(s, 'log.no.antidote', 'warn'); ev(out, 'deny'); return out; }
  if (!p.poison) { say(s, 'log.antidote.none', 'warn'); ev(out, 'deny'); return out; }
  p.antidotes--;
  p.poison = null;
  say(s, 'log.antidote.cure', 'good');
  return out;
}

function rollRemains(s, kind) {
  const table = REMAINS_LOOT[kind] || REMAINS_LOOT.corpse;
  const total = table.reduce((a, e) => a + e.w, 0);
  let x = rand(s) * total;
  for (const e of table) { x -= e.w; if (x < 0) return e; }
  return table[table.length - 1];
}

function maybeKeyHandle(s, out, kind) {
  if (s.keyHandle || s.floor !== s.keyHandleFloor || s.keyHandleKind !== kind) return;
  s.keyHandle = true;
  say(s, 'log.key.handle', 'magic');
  ev(out, 'keyPart', { part: 'handle' });
}

// 尸体 / 骸骨 / 墓碑：搜索一次，结果落在资源或遗物上。遗骸不会重复产出。
export function remainsSearch(s, i) {
  const out = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || !REMAINS_KINDS.includes(t.kind) || t.used) return out;
  const p = s.player;
  const kind = t.kind;
  const who = ref('event.' + kind + '.name');
  const drop = rollRemains(s, kind);
  maybeKeyHandle(s, out, kind);
  t.used = true;
  t.kind = 'empty';
  s.pendingEvent = -1;
  let loot = null;
  if (drop.id === 'gold') {
    const n = addGold(s, ri(s, drop.min, drop.max), out);
    loot = { type: 'gold', n };
    say(s, 'log.remains.gold', { who, n }, 'good');
  } else if (drop.id === 'shield') {
    const n = gainShield(s, drop.n, out);
    if (n > 0) {
      loot = { type: 'shield', n };
      say(s, 'log.remains.shield', { who, n }, 'good');
    } else {
      const gold = addGold(s, ri(s, 6, 10), out);
      loot = { type: 'gold', n: gold };
      say(s, 'log.remains.gold', { who, n: gold }, 'good');
    }
  } else if (drop.id === 'relic') {
    const has = relicPool(s).some((r) => r.rarity === drop.rarity);
    const rid = has ? grantRandomRelic(s, drop.rarity, out) : null;
    if (rid) {
      loot = { type: 'relic', relic: rid, rarity: drop.rarity };
      say(s, 'log.remains.relic', { who, name: ref('relic.' + rid + '.name') }, 'magic');
    } else {
      const gold = addGold(s, 10, out);
      loot = { type: 'gold', n: gold };
      say(s, 'log.remains.gold', { who, n: gold }, 'good');
    }
  } else {
    const key = REMAINS_PLAYER_KEY[drop.id];
    p[key] = (p[key] || 0) + drop.n;
    loot = { type: 'item', id: drop.id, n: drop.n };
    say(s, 'log.remains.item', { who, item: ref('shop.' + drop.id + '.name'), n: drop.n }, 'good');
  }
  t.remainsLoot = loot;
  ev(out, 'remains', { i, kind, loot });
  return out;
}

// ---------- geometry ----------
export const idx = (x, y) => y * COLS + x;
export const xy = (i) => ({ x: i % COLS, y: Math.floor(i / COLS) });
export function neighbors(i) {
  const { x, y } = xy(i);
  const out = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS) out.push(idx(nx, ny));
    }
  return out;
}
const isThreat = (t) => t.kind === 'monster' || t.kind === 'elite' || t.kind === 'trap' || t.kind === 'boss' || t.kind === 'mini';
// 会打架的格子（含小 BOSS）：点它进战斗、卷轴标记它、双击连锁翻到它都要走同一条路
const isMobKind = (k) => k === 'monster' || k === 'elite' || k === 'boss' || k === 'mini';
// 数字只统计「尚未探明」的威胁：探明或清除后数字会减小，快速展开因此始终可用
const liveHidden = (t) => isThreat(t) && !t.revealed;
function hiddenThreatCount(s, i) {
  return neighbors(i).reduce((a, j) => a + (liveHidden(s.tiles[j]) ? 1 : 0), 0);
}
export function recalc(s) {
  for (const t of s.tiles) t.n = hiddenThreatCount(s, t.i);
}

// ---------- combat math ----------
export const hitDamage = (atk, def) => Math.max(1, atk - def);
// 角斗士看的是「场上已显示的存活怪物」：探明即亮相，击杀后离场。
export function visibleMobs(s) {
  return s.tiles.filter((t) => t.revealed && t.mob && t.mob.hp > 0).length;
}
export function atkOf(s) {
  const p = s.player;
  let atk = p.atk;
  const sane = Number.isFinite(p.sanity) ? p.sanity : SANITY_START;
  if (sane > SANITY_VALOR) atk += 1;
  else if (sane < SANITY_PANIC) atk -= 1;
  if (sane < SANITY_DESPAIR) atk -= 1;
  if (p.focus > 0) atk += 1;
  if (hasTalent(s, 'gladiator') && visibleMobs(s) === 1) atk += 2;
  // 城垛：护盾还在时攻击 +1，逼玩家在「留着挡伤害」和「用掉换输出」之间取舍
  if (hasRelic(s, 'bastion') && (p.shield || 0) > 0) atk += 1;
  return Math.max(1, atk);
}
// 偷袭就是白挨一次普通攻击：攻击 − 防御，并按战斗同一套减伤结算。
// 小 BOSS 的攻击带破甲：玩家的防御只按 30% 生效。
// 深度越往后玩家防御涨得比怪物攻击快，不破甲的话它的每一口都会被压成 1 点。
export const MINI_PIERCE = 0.7;
export const mobPierce = (m) => (m && m.mini ? MINI_PIERCE : 0);
const incoming = (p, m) => hitDamage(m.atk, Math.floor(Math.max(0, (p.def || 0) - (p.defPenalty || 0)) * (1 - mobPierce(m))));

export function ambushDamage(p, mob) {
  const perHit = incoming(p, mob);
  const mul = p.takeMul * (p.ambushMul ?? 1);
  // 减免有底线：小数值下把这一口压到 0 就等于无敌
  return perHit > 0 ? Math.max(1, Math.round(perHit * mul) - p.takeFlat) : 0;
}
// 生成下一场心脏首领战：每一场都是满血、独立血条，只继承死亡图腾光环与奖励面值。
function heartStageMob(base, phase) {
  const cfg = HEART[phase];
  const aAtk = (base.aura && base.aura.atk) || 0;
  const aDef = (base.aura && base.aura.def) || 0;
  return {
    id: 'heart', icon: 'heart', race: 'elemental',
    hp: cfg.hp, maxHp: cfg.hp, atk: cfg.atk + aAtk, def: cfg.def + aDef,
    xp: base.xp, gold: base.gold, burn: 0, poison: 0,
    elite: false, boss: true, mini: false, finalBoss: true,
    phaseId: phase, heartStage: HEART.order.indexOf(phase) + 1, doomCharge: 0,
    aura: base.aura,
  };
}

// 击败外壳/触手后，下一场首领在同一格满血接上；只有核心倒下才算真正通关。
function heartStageDown(s, t, out, opts = {}) {
  const m = t.mob;
  const nextId = HEART.order[m.heartStage || 1];
  if (nextId) {
    t.mob = heartStageMob(m, nextId);
    s.pendingCombat = t.i;
    say(s, 'log.heart.next.' + nextId, 'bad');
    ev(out, 'bossNext', { i: t.i, phase: nextId, stage: HEART.order.indexOf(nextId) + 1 });
    return finish(s, out);
  }
  const xp = killMob(s, t, out, { bomb: !!opts.bomb });
  if (opts.bomb) say(s, 'log.bomb.kill', { mob: ref('mob.' + m.id + '.name'), xp }, 'good');
  else if (opts.strike) say(s, 'log.kill.strike', { mob: ref('mob.' + m.id + '.name'), xp }, 'good');
  else say(s, 'log.kill', { mob: ref('mob.' + m.id + '.name'), rounds: opts.rounds || 1, take: opts.take || 0, xp }, 'good');
  return afterKill(s, t, out);
}

// 单次交换预演：外壳只反伤、不还手；触手/核心还手并追加阶段效果。
function heartForecastOnce(p, m, atk) {
  const stage = m.phaseId || 'shell';
  const rawDeal = hitDamage(atk, m.def) + (p.eliteAtkBonus || 0);
  const applied = Math.min(rawDeal, m.hp);
  const kill = applied >= m.hp;
  const reflect = stage === 'shell' ? applied : 0;
  const perHit = stage === 'shell' || kill ? 0 : incoming(p, m);
  let rawCounter = perHit > 0 ? Math.max(1, Math.round(perHit * p.takeMul) - p.takeFlat) : 0;
  if (p.freeKill) rawCounter = 0;
  let absorb = Math.min(Math.max(0, p.shield || 0), rawCounter);
  let counterHp = rawCounter - absorb;
  let take = reflect;
  let lethal = false;
  let doomLethal = false;
  let doomAfter = m.doomCharge || 0;
  let heal = 0;
  let grow = 0;
  if (reflect >= p.hp) {
    counterHp = 0;
    absorb = 0;
    lethal = true;
  } else {
    take += counterHp;
    if (take >= p.hp) lethal = true;
    if (!lethal && !kill && stage === 'core') {
      grow = HEART.core.grow;
      heal = Math.min(HEART.core.heal, Math.max(0, m.maxHp - (m.hp - applied)));
      doomAfter = (m.doomCharge || 0) + 1;
      if (doomAfter >= HEART.core.doom) { doomLethal = true; lethal = true; take = p.hp; }
    }
  }
  return {
    heart: true, deal: applied, rawDeal, rounds: 1, counters: perHit > 0 ? 1 : 0,
    take, absorb, perHit, reflect, counterHp, kill, lethal, doomLethal, doomAfter,
    heal, grow, reviveHp: 0, phase: stage,
    thorns: perHit > 0 && !lethal ? (p.thorns || 0) : 0,
  };
}

// 整场预演：只预演当前这一场首领；外壳反伤、触手/核心还手、核心终焉倒计时。
function heartForecast(p, m, atk) {
  let stage = m.phaseId || 'shell';
  let hp = m.hp;
  let atkNow = m.atk;
  let def = m.def;
  let charge = m.doomCharge || 0;
  let php = p.hp;
  let shield = Math.max(0, p.shield || 0);
  let take = 0, absorb = 0, rounds = 0, counters = 0, firstDeal = 0, perHit = 0;
  let doomLethal = false;
  while (hp > 0 && php > 0 && rounds < 80) {
    rounds++;
    const deal = hitDamage(atk, def) + (p.eliteAtkBonus || 0);
    const applied = Math.min(deal, hp);
    if (!firstDeal) firstDeal = applied;
    hp -= applied;
    if (stage === 'shell') {
      take += applied;
      php -= applied;
      continue;
    }
    if (hp <= 0) break;
    perHit = incoming(p, { atk: atkNow });
    let raw = Math.max(1, Math.round(perHit * p.takeMul) - p.takeFlat);
    if (p.freeKill) raw = 0;
    const ab = Math.min(shield, raw);
    shield -= ab;
    absorb += ab;
    const loss = raw - ab;
    take += loss;
    php -= loss;
    counters++;
    if (php <= 0) break;
    if (stage === 'core') {
      atkNow += HEART.core.grow;
      hp = Math.min(m.maxHp, hp + HEART.core.heal);
      charge++;
      if (charge >= HEART.core.doom) { doomLethal = true; take += php; php = 0; break; }
    }
  }
  return {
    heart: true, deal: firstDeal, rounds, counters, take, absorb, lethal: php <= 0,
    kill: hp <= 0, perHit, reviveHp: 0, doomLethal,
  };
}

// atk 允许传入“当前有效攻击”（角斗士翻倍）；默认仍读面板，老调用不需要改。
export function forecast(p, mob, atk = p.atk) {
  if (mob && mob.finalBoss) return heartForecast(p, mob, atk);
  const deal = hitDamage(atk, mob.def) + (mob.elite || mob.boss || mob.mini ? (p.eliteAtkBonus || 0) : 0);
  const T = p.thorns;
  // 墓园的复活是这场战斗的第二管血：预演直接把两段生命一起算进去，
  // 否则玩家看到「三回合击杀」，结算时却多挨一轮反击，数字就撒了谎。
  const reviveHp = mob.reviveHp && !mob.revived ? mob.reviveHp : 0;
  const hp = mob.hp + reviveHp;
  // 反震跟着反击走：第 r 回合玩家打 deal，怪物若没死就反击一次并吃 T 点反震。
  // 于是它可能死在第 r 次挥剑，也可能死在第 r 次反击的反震上——后者玩家仍要挨这一口。
  // 两种死法取先到的那个，回合数因此是 ceil(hp/(deal+T))，而挨打次数要多算一次。
  const rounds = Math.ceil(hp / (deal + T));
  const byThorns = T > 0 && rounds * deal + (rounds - 1) * T < hp;
  const counters = rounds - 1 + (byThorns ? 1 : 0);
  const perHit = incoming(p, mob);
  let raw = counters * perHit;
  // 减免有底线：至少 1 点，避免固定减伤把整个战斗变成免伤
  raw = counters ? Math.max(1, Math.round(raw * p.takeMul) - p.takeFlat) : 0;
  if (p.freeKill) raw = 0;
  // 临时护盾先吃伤害；预演直接给出「扣到血上的部分」，与实际结算一致
  const absorb = Math.min(Math.max(0, p.shield || 0), raw);
  const take = raw - absorb;
  return { deal, rounds, counters, take, absorb, lethal: take >= p.hp, perHit, reviveHp };
}

// ---------- 遭遇 ----------
// 怪物藏在砖下：手动翻开撞见它，就是被它偷袭——先白挨一次普通攻击，并且这一战无法回避。
// 卷轴探明、完全识破掀开的怪物不算偷袭（不是你把砖掀开的），之后点它仍是普通预演。

// ---------- creation ----------
export function createRun(difficulty = 'normal', seed = Date.now()) {
  const d = DIFFICULTIES[difficulty] || DIFFICULTIES.normal;
  const s = {
    v: SAVE_VERSION,
    seed,
    rng: seed | 0,
    difficulty: d.id,
    status: 'playing',
    ending: null,
    endingFloor: 0,
    endingAck: false,
    deathCause: '',
    keyTooth: false,
    keyHandle: false,
    keyGateOpened: false,
    keyHandleFloor: 0,
    keyHandleKind: '',
    sanityMax: SANITY_MAX,
    bookChapter: false,
    libraryUsed: false,
    libraryFloor: 0,
    crackUsed: false,
    crackAccepted: false,
    pendingLibrary: -1,
    pendingCrack: -1,
    floor: 1,
    tiles: [],
    generated: false,
    player: { hp: d.hp, maxHp: d.hp, atk: 2, def: 0, lv: 1, xp: 0, xpNext: 6, gold: d.gold, potions: 2, bombs: 1, scrolls: 1, antidotes: 0, magicPotions: 0, shield: 0, sanity: SANITY_START, burn: null, poison: null, defBreak: null, focus: 0, defPenalty: 0, takeMul: 1, takeFlat: 0, eliteAtkBonus: 0, ambushMul: 1, freeKill: false, thorns: 0, atkBonus: 0, goldBonus: 0, wardBonus: 0, killHeal: 0 },
    talent: null,
    talentPending: true,
    bought: {},
    relics: [],
    relicChoices: null,
    relicReroll: 0,
    relicState: { whet: 0, firstKill: false, trapWard: 0, survey: 0, heart: 0, bombForge: 0 },
    levelChoices: null,
    levelOffers: 0,
    levelReroll: 0,
    levelTaken: {},
    hasKey: false,
    stairsFound: false,
    stairsIndex: -1,
    bossDown: false,
    doorUsed: false,
    // 按区域存主题：[1]=首区永远常规，[2]/[3] 由 Boss 后的二选一写入
    actThemes: [null, null, null, null, null, null],
    pendingTheme: 0,
    themeChoices: null,
    hazardClock: 0,
    mode: 'explore',
    flags: 0,
    logFound: [],
    flagBonus: 0,
    solved: false,
    solvedFlags: 0,
    chestFound: false,
    defDebt: 0,
    pendingCombat: -1,
    forcedCombat: -1,
    pendingAltar: -1,
    pendingDoor: -1,
    pendingEvent: -1,
    pendingWheel: -1,
    pendingSacrifice: -1,
    pendingHut: -1,
    wheelUsed: false,
    sacrificeUsed: false,
    hutUsed: false,
    shopRobbed: false,
    doll: false,
    box: { stage: 0, done: false },
    eventSchedule: [],
    stats: { kills: 0, revealed: 0, goldEarned: 0, damage: 0, turns: 0, chests: 0, chestRelics: 0, brawler: { hp: 0, atk: 0, def: 0, heal: 0 } },
    log: [],
    logId: 0,
  };
  s.eventSchedule = planEvents(s);
  planKeyHandleSource(s);
  buildFloor(s);
  say(s, 'log.enter', { n: 1, name: ref('floor.1') }, 'info');
  return s;
}

// 医者的药是直接入包的，不占本层格位；首层在选定天赋时补发，之后每次进入新层发放。
function brewPotion(s, out) {
  if (!hasTalent(s, 'healer')) return;
  s.player.potions++;
  say(s, 'log.healer.brew', 'good');
  ev(out, 'item', { item: 'potion' });
}

export function chooseTalent(s, id) {
  const out = [];
  if (s.status !== 'playing' || !s.talentPending || !talentById(id)) return out;
  s.talent = id;
  s.talentPending = false;
  // 首层棋盘还没生成时，方案是按无天赋算的；补选后重算，让「每层 +1」从第一层就生效。
  if (!s.generated) s.plan = planFloor(s, s.floor, DIFFICULTIES[s.difficulty]);
  syncRelicMods(s);
  say(s, 'log.talent.pick', { name: ref('talent.' + id + '.name') }, 'magic');
  ev(out, 'talentPick', { id });
  brewPotion(s, out);
  return out;
}

function blankTiles() {
  return Array.from({ length: SIZE }, (_, i) => ({
    i, kind: 'empty', revealed: false, flagged: false, n: 0, mob: null, used: false, chest: null, relicDrop: false, fire: false,
  }));
}

export function buildFloor(s) {
  const d = DIFFICULTIES[s.difficulty];
  const f = s.floor;
  s.tiles = blankTiles();
  s.generated = false;
  s.hasKey = false;
  s.stairsFound = false;
  s.stairsIndex = -1;
  s.bossDown = false;
  s.flags = 0;
  s.solved = false;
  s.solvedFlags = 0;
  s.chestFound = false;
  s.mode = 'explore';
  s.pendingCombat = -1;
  s.forcedCombat = -1;
  s.pendingAltar = -1;
  s.pendingDoor = -1;
  s.pendingEvent = -1;
  s.pendingWheel = -1;
  s.pendingSacrifice = -1;
  s.pendingHut = -1;
  s.pendingLibrary = -1;
  s.pendingCrack = -1;
  s.endingFloor = 0;
  s.hazardClock = 0;
  s.relicState.firstKill = false;
  // 临时护盾只保一层：下楼清空，再由守夜灯之类的来源重新发放
  s.player.shield = hasRelic(s, 'wardLantern') ? Math.min(SHIELD_CAP, RELIC_SHIELD_LANTERN) : 0;
  // 祭坛「贪婪低语」借走的防御只借一层，下楼就还——代价是周转的，不是永久的
  if (s.defDebt > 0) {
    s.player.def += s.defDebt;
    say(s, 'log.debt.repay', { n: s.defDebt }, 'good');
    s.defDebt = 0;
  }
  syncRelicMods(s);
  s.plan = planFloor(s, f, d);
}

// 怪物强度按「深度」而非层号成长：前 8 层保持原始曲线，之后每两层折算一层。
// 若继续线性外推，第 30 层的怪物攻击会涨到八层的四倍，任何构筑都接不住。
const depthOf = (f) => (f <= 8 ? f : 8 + (f - 8) * 0.5);

// 每层必落一个事件格，保证每层至少一个建筑。商店已压到少数，遗骸事件承担剩下的格子。
// 第 1 层固定给消耗品商店：开局金币足以买一件（第 1 层单价 20），
// 先把「点开事件格 → 花金币换补给」这件事教给玩家，也避免首层就是买不起的遗物/神龛。
const EVENT_ROLL = [
  ['shopSupply', 10],
  ['shopRelic', 6],
  ['shrine', 29],
  ['corpse', 20],
  ['bones', 18],
  ['tomb', 17],
];
function planEvents(s) {
  const list = [];
  for (let f = 1; f <= MAX_FLOOR; f++) {
    if (f === 1) { list.push({ floor: f, kind: 'shopSupply' }); continue; }
    let x = rand(s) * 100, kind = EVENT_ROLL[EVENT_ROLL.length - 1][0];
    for (const [k, w] of EVENT_ROLL) { x -= w; if (x < 0) { kind = k; break; } }
    list.push({ floor: f, kind });
  }
  // 纯随机偶尔会连续 5 个同类、或者一整局都不出遗物商店。
  // 两个约束交替修：每个区（10 层）至少一家遗物商店；同一类不连发三次。
  const NEXT = {
    shopSupply: 'corpse', shopRelic: 'shrine', shrine: 'corpse',
    corpse: 'bones', bones: 'tomb', tomb: 'corpse',
  };
  const actOf = (floor) => Math.ceil(floor / 10);
  const relicsInAct = (act) => list.filter((e) => actOf(e.floor) === act && e.kind === 'shopRelic').length;
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (let act = 1; act <= ACTS; act++) {
      if (relicsInAct(act)) continue;
      const slice = list.filter((e) => actOf(e.floor) === act);
      // 优先把遗骸格改成遗物商店，避免为了保底反而把普通商店加回来
      const spot = slice.filter((e) => REMAINS_KINDS.includes(e.kind)).pop()
        || slice.filter((e) => e.kind === 'shrine').pop()
        || slice.filter((e) => e.kind === 'shopSupply').pop() || slice[0];
      if (spot) { spot.kind = 'shopRelic'; changed = true; }
    }
    for (let i = 2; i < list.length; i++) {
      const a = list[i - 2].kind, b = list[i - 1].kind, c = list[i].kind;
      if (a !== c || b !== c) continue;
      // 拆到本区唯一一家遗物商店时，改前一层而不是改它
      if (c === 'shopRelic' && relicsInAct(actOf(list[i].floor)) <= 1) {
        list[i - 1].kind = NEXT[list[i - 1].kind];
      } else {
        list[i].kind = NEXT[c];
      }
      changed = true;
    }
    if (!changed) break;
  }
  return list;
}

// 残钥·柄：只藏在一处随机遗骸/匣子/小屋，位置由种子固定，玩家可能错过。
function planKeyHandleSource(s) {
  const cands = [];
  for (const e of s.eventSchedule) {
    if (e.floor >= 11 && e.floor <= 30 && REMAINS_KINDS.includes(e.kind)) cands.push({ floor: e.floor, kind: e.kind });
  }
  const hf = hutFloorFor(s.seed);
  if (hf >= 11 && hf <= 30) cands.push({ floor: hf, kind: 'hut' });
  const sf = sacrificeFloorFor(s.seed);
  if (sf >= 11 && sf <= 30) cands.push({ floor: sf, kind: 'sacrifice' });
  if (!cands.length) {
    // 极端情况下把 15 层的事件改成遗骸，保证第一道门的柄一定存在。
    const e = s.eventSchedule.find((x) => x.floor === 15);
    if (e) e.kind = 'corpse';
    cands.push({ floor: 15, kind: 'corpse' });
  }
  const c = cands[hash32(s.seed | 0, 0x4b49) % cands.length];
  s.keyHandleFloor = c.floor;
  s.keyHandleKind = c.kind;
}

// 宝箱数量：本身不再按层刷，只有寻宝铃这类「额外宝箱」来源；精英/关底 Boss 掉的箱子另算
export function planChestCount(f, loot, extra = 0) {
  return Math.max(0, extra);
}

function planFloor(s, f, d) {
  const boss = isBossFloor(f);
  const theme = themeAt(s, f);
  const zd = zoneDepth(f);
  // 63 格里要塞下整层内容：深层靠更狠的怪而不是更多怪施压，否则满盘都是威胁，数字就不再提供信息
  // 前 5 层是旗子最紧的时候：起手 4 只、每层 +0.85，深了才慢慢逼近 20 只上限。
  // 原来的 (6 + 1.3f) 到第 5 层就有 13 只，旗子完全跟不上。
  const monsters = Math.round(Math.min(20, Math.max(4, (4 + f * 0.85) * d.threat)) * (boss ? 0.7 : 1)) + (s.doll ? 1 : 0);
  const traps = Math.min(6, Math.max(1, Math.round((1 + f * 0.35) * d.threat)));
  const extraChests = hasRelic(s, 'treasureBell') ? RELIC_BELL_CHEST : 0;
  // 宝箱只装「值得开」的东西（永久属性 / 大额金币 / 小概率遗物），数量减半。
  const chests = planChestCount(f, d.loot, extraChests);
  // 消耗品直接摆在地板上：药水 / 炸弹 / 卷轴，翻开后点一下就能拿
  const drops = Math.max(2, Math.round((1.8 + f * 0.1) * d.loot));
  // 火只铺在灼热地狱的普通层；图腾按区内的固定轮换出现，Boss 层三座齐上；
  // 墓园是整层被动，Boss 与精英同样会复活一次。
  const firePatches = !boss && theme === 'inferno' ? INFERNO_FIRE_PATCHES[zd - 1] : 0;
  const totemTypes = theme === 'totem'
    ? (boss ? ['magic', 'death', 'summon'] : [TOTEM_CYCLE[(zd - 1) % TOTEM_CYCLE.length]])
    : [];
  return {
    monsters, traps, chests, drops,
    elite: boss || f < 2 ? 0 : 1, boss: boss ? 1 : 0,
    mini: !boss && f % MINI_EVERY === 0 ? 1 : 0,
    altar: f >= 2 ? 1 : 0, stairs: 1,
    event: (s.eventSchedule.find((e) => e.floor === f) || {}).kind || null,
    wheel: !s.wheelUsed && f === wheelFloorFor(s.seed),
    sacrifice: !s.sacrificeUsed && f === sacrificeFloorFor(s.seed),
    hut: !s.hutUsed && f === hutFloorFor(s.seed),
    library: !s.libraryUsed && f === libraryFloorFor(s.seed),
    crack: !s.crackUsed && s.bookChapter && !s.crackAccepted
      && f >= 31 && f <= 39 && s.player.sanity < 20
      && (hash32(s.seed | 0, 0x0c7a + f) % 1000) / 1000 < crackChanceFor(s.player.sanity),
    // 石墙是全地城的结构，不随主题走；Boss 层保持一对一的决斗空间。
    walls: RULES.walls && !boss && f >= WALL_MIN_FLOOR ? Math.min(WALL_MAX, WALL_MIN + Math.floor((f - WALL_MIN_FLOOR) / 8)) : 0,
    firePatches,
    totemTypes,
    revive: theme === 'grave',
    door: !s.doorUsed && f === doorFloorFor(s.seed),
  };
}

export const BAL = {
  // 怪物强度只由深度决定，不读取玩家面板：加血加防就是纯收益，不会把敌人一起喂大。
  // 前 8 层保持平缓曲线，之后用二次项追赶玩家的成长速度。
  mobHp: 2.2, mobHpF: 0.45, mobHpQ: 0.6,
  mobAtk: 0.9, mobAtkF: 0.12, mobAtkQ: 0.03,
  lvXp: 6, lvXpF: 3, lvHp: 1, lvAtk: 1, lvAtkEvery: 3, lvDefEvery: 8,
  potionPct: 0.3, prayPct: 0.45, descendPct: 0.05,
  trapBase: 2, trapF: 0,
  bloodCost: 3, bloodAtk: 1,
  shopWhet: 1, mobGold: 1, mobGoldF: 0.4, chestGold: 3, chestGoldF: 1,
};

function makeMob(s, f, d, type) {
  // 只读深度、难度、区域与怪种：世界规则不因玩家面板变化，打不过就是打不过。
  const region = themeAt(s, f) || 'base';
  const roster = ROSTERS[region];
  const zd = zoneDepth(f);
  const pool = roster.filter((b) => zd >= b.min && zd <= b.max);
  const b = type === 'elite' ? ELITES[region]
    : type === 'mini' ? MINIS[region]
      : type === 'boss' ? BOSSES[region]
        : pick(s, pool.length ? pool : roster);
  const P = d.power;
  const B = BAL;
  const depth = depthOf(f);
  const tier = Math.min(3, Math.max(1, Math.round(f / 10)));
  // 小数值：杂兵 1–6 血、1–3 攻、0–2 防；精英 5–8 攻；首领走固定阶梯
  let def = Math.min(2, Math.floor(depth / 8) + (b.def > 0 ? 1 : 0) * (depth >= 6 ? 1 : 0));
  let hp = Math.max(1, Math.round((B.mobHp + B.mobHpF * depth + B.mobHpQ * Math.max(0, depth - 8) ** 2) * b.hp * P));
  let atk = Math.max(1, Math.min(6, Math.round((B.mobAtk + B.mobAtkF * depth + B.mobAtkQ * Math.max(0, depth - 8) ** 2) * b.atk * P)));
  let xp = 1 + Math.floor(f / 10);
  let gold = Math.max(1, Math.round((BAL.mobGold + BAL.mobGoldF * f) * d.loot));
  if (type === 'elite') {
    hp = Math.round(hp * 1.8);
    atk = Math.min(8, 2 + Math.floor(depth / 5));
    def = Math.max(1, def);
    xp = 3; gold = Math.round(gold * 3);
  }
  if (type === 'mini') {
    hp = Math.round(hp * 2.2);
    atk = Math.min(8, 3 + Math.floor(depth / 5));
    def = Math.max(1, def);
    xp = 4; gold = Math.round(gold * 4);
  }
  if (type === 'boss') {
    hp = [12, 30, 50][tier - 1];
    atk = [4, 10, 15][tier - 1];
    def = tier;
    xp = 10; gold = 20 * tier;
  }
  if (type === 'boss' && SPECIAL_BOSSES[f]) {
    const sp = SPECIAL_BOSSES[f];
    return { id: sp.id, icon: sp.icon, race: sp.race, hp: sp.hp, maxHp: sp.hp, atk: sp.atk, def: sp.def, xp: sp.xp, gold: sp.gold, burn: 0, poison: 0, elite: false, boss: true, mini: false };
  }
  if (type === 'boss' && isFinalFloor(f)) {
    const st = HEART.shell;
    return {
      id: 'heart', icon: 'heart', race: 'elemental',
      hp: st.hp, maxHp: st.hp, atk: st.atk, def: st.def,
      xp: 12, gold: 80, burn: 0, poison: 0, elite: false, boss: true, mini: false,
      finalBoss: true, heartStage: 1, phaseId: 'shell', doomCharge: 0,
    };
  }
  const sk = MOB_SKILLS[b.id] || {};
  return { id: b.id, icon: b.icon, race: b.race, hp, maxHp: hp, atk, def, xp, gold, burn: sk.burn || 0, poison: sk.poison || 0, elite: type === 'elite', boss: type === 'boss', mini: type === 'mini' };
}

export function ensureBoard(s, safeIndex) {
  if (s.generated) return;
  const d = DIFFICULTIES[s.difficulty];
  const f = s.floor;
  const p = s.plan;
  const safe = new Set([safeIndex, ...neighbors(safeIndex)]);
  const pool = shuffle(s, Array.from({ length: SIZE }, (_, i) => i).filter((i) => !safe.has(i)));

  const take = (pred) => {
    for (let k = 0; k < pool.length; k++) if (!pred || pred(pool[k])) return pool.splice(k, 1)[0];
    return pool.pop();
  };
  const far = (i) => { const a = xy(i), b = xy(safeIndex); return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) >= 4; };

  if (p.stairs) { const i = take(far); s.tiles[i].kind = 'stairs'; s.stairsIndex = i; }
  let bossTile = null;
  if (p.boss) {
    const i = take(far), t = s.tiles[i];
    t.kind = 'boss';
    t.mob = makeMob(s, f, d, 'boss');
    // 龙王不藏在砖下：它是这一层的压力来源，生成即亮在棋盘上，由玩家决定何时开战。
    // 现身不等于「已探明」以外的特权：它只是不再计入邻格数字，其余规则照旧。
    t.revealed = true;
    bossTile = t;
    say(s, 'log.boss.spawn', { mob: ref('mob.' + t.mob.id + '.name') }, 'bad');
  }
  // 大地之门先占位：它要离首点远一点，也得避开阶梯与龙王的落点
  if (p.door) {
    const t = s.tiles[take(far)];
    t.kind = 'door';
    t.revealed = true;
    say(s, 'log.door.spawn', 'magic');
  }
  // 图腾按主题落位。死亡图腾必须早于所有怪物，增幅才能一次性写进本层面板；
  // Boss 层的三座图腾里，死亡图腾随后也要把 Boss 本身算进去。
  let deathTotem = null;
  for (const type of p.totemTypes) {
    const t = s.tiles[take(far)];
    t.revealed = true;
    if (type === 'magic') {
      t.kind = 'totemMagic';
      t.totem = { charges: TOTEM_MAGIC_CHARGES, dmg: magicTotemDamage(f) };
      say(s, 'log.totem.spawn', { dmg: t.totem.dmg, charges: TOTEM_MAGIC_CHARGES, tick: HAZARD_TICK }, 'bad');
    } else if (type === 'death') {
      t.kind = 'totemDeath';
      t.totem = { atk: deathAuraAtk(f), def: deathAuraDef(f) };
      deathTotem = t;
      say(s, 'log.totem.death.spawn', { atk: t.totem.atk, def: t.totem.def }, 'bad');
    } else {
      t.kind = 'totemSummon';
      t.totem = { charges: SUMMON_TOTEM_CHARGES };
      say(s, 'log.totem.summon.here', { charges: SUMMON_TOTEM_CHARGES, tick: HAZARD_TICK }, 'bad');
    }
  }
  if (deathTotem && bossTile) applyDeathAura(bossTile, deathTotem);
  // 石墙与火场先于内容落位：墙需要连成一片，晚于怪物就会只剩零散空格可长；
  // 火留在候选池里，怪物/陷阱/宝箱照常落在火上——火是叠加层，不挤走内容。
  if (p.walls) growWallCluster(s, pool, p.walls);
  if (p.firePatches) layFire(s, pool, p.firePatches);
  if (p.altar) s.tiles[take()].kind = 'altar';
  // 事件格藏在砖下：翻到只露出图标，再点一次才进入；非威胁，不影响邻格数字。
  if (p.event) {
    // 抢劫过的局不再出现遗物商店：预排的遗物铺在生成时降级成消耗品铺
    const kind = p.event === 'shopRelic' && s.shopRobbed ? 'shopSupply' : p.event;
    const t = s.tiles[take()];
    t.kind = kind;
    t.revealed = false;
    t.fire = false;
    if (SHOP_KINDS.includes(kind)) {
      t.stock = { ...EVENT_STOCK[kind] };
      // 遗物商店摆出三件：生成时按当前层稀有度权重掷定，购买前可见品级与价格，点哪件买哪件。
      if (kind === 'shopRelic') {
        t.relicOffer = rollRelicChoices(s);
        t.stock.relic = t.relicOffer.length;
      }
    }
  }
  if (p.wheel) {
    const t = s.tiles[take(far)];
    t.kind = 'wheel'; t.revealed = false; t.fire = false;
  }
  if (p.sacrifice) {
    const t = s.tiles[take(far)];
    t.kind = 'sacrifice'; t.revealed = false; t.fire = false;
  }
  if (p.hut) {
    const t = s.tiles[take(far)];
    t.kind = 'hut'; t.revealed = false; t.fire = false;
  }
  if (p.library) {
    const t = s.tiles[take(far)];
    t.kind = 'library'; t.revealed = false; t.fire = false;
  }
  if (p.crack) {
    const t = s.tiles[take(far)];
    t.kind = 'crack'; t.revealed = false; t.fire = false;
  }
  if (p.elite) {
    const t = s.tiles[take(far)];
    t.kind = 'elite';
    t.mob = makeMob(s, f, d, 'elite');
    applyDeathAura(t, deathTotem);
  }
  if (p.mini) {
    const t = s.tiles[take(far)];
    t.kind = 'mini';
    t.mob = makeMob(s, f, d, 'mini');
    applyDeathAura(t, deathTotem);
    // 小 BOSS 和关底 Boss 一样亮在棋盘上：看见它再决定打不打，不搞偷袭
    t.revealed = true;
    say(s, 'log.mini.spawn', { mob: ref('mob.' + t.mob.id + '.name') }, 'bad');
  }
  for (let k = 0; k < p.monsters; k++) {
    const t = s.tiles[take()];
    t.kind = 'monster';
    t.mob = makeMob(s, f, d, 'monster');
    applyDeathAura(t, deathTotem);
  }
  for (let k = 0; k < p.traps; k++) s.tiles[take()].kind = 'trap';
  for (let k = 0; k < p.chests; k++) { const i = take(); s.tiles[i].kind = 'chest'; s.tiles[i].chest = relicChest(); }
    // 地板补给以药水为主：每层至少一瓶，其余按权重刷
  for (let k = 0; k < p.drops; k++) {
    s.tiles[take()].kind = k === 0 ? 'potion' : pick(s, ['potion', 'potion', 'bomb', 'scroll']);
  }
  // 墓园：整层怪物都带一管半血复活，Boss 与精英也不例外。
  if (p.revive) {
    for (const t of s.tiles) {
      if (t.mob && !t.mob.finalBoss) t.mob.reviveHp = Math.max(1, Math.ceil(t.mob.maxHp * GRAVE_REVIVE_PCT));
    }
  }

  recalc(s);
  s.generated = true;
}

function magicTotemDamage(f) {
  return Math.max(1, Math.round(TOTEM_MAGIC_BASE + TOTEM_MAGIC_F * depthOf(f)));
}
const deathAuraAtk = (f) => Math.max(1, Math.ceil(depthOf(f) / TOTEM_DEATH_ATK_STEP));
const deathAuraDef = (f) => Math.max(1, Math.ceil(depthOf(f) / TOTEM_DEATH_DEF_STEP));

function applyDeathAura(t, totem) {
  if (!totem || !t.mob) return;
  t.mob.atk += totem.totem.atk;
  t.mob.def += totem.totem.def;
  t.mob.aura = { atk: totem.totem.atk, def: totem.totem.def };
}

// 从随机一点开始长出一簇四连通石墙，避免出现零散的单个墙把路堵成猜谜
function growWallCluster(s, pool, count) {
  if (!pool.length || count <= 0) return;
  const avail = new Set(pool);
  const cluster = [pool[Math.floor(rand(s) * pool.length)]];
  while (cluster.length < count) {
    const frontier = [];
    for (const i of cluster) {
      for (const j of neighbors(i)) if (avail.has(j) && !cluster.includes(j)) frontier.push(j);
    }
    if (!frontier.length) break;
    cluster.push(frontier[Math.floor(rand(s) * frontier.length)]);
  }
  for (const i of cluster) {
    s.tiles[i].kind = 'wall';
    const k = pool.indexOf(i);
    if (k >= 0) pool.splice(k, 1);
  }
}

// 火场只铺形状：横条、竖条或 3×3。格子仍留在候选池里，内容照常落在火上。
// 灼热地狱越深铺的片数越多，但同层燃烧格数始终不超过 FIRE_CAP。
function layFire(s, pool, count = 1) {
  for (let k = 0; k < count; k++) {
    if (s.tiles.filter((t) => t.fire).length >= FIRE_CAP) return;
    layFirePatch(s, pool);
  }
}
function layFirePatch(s, pool) {
  if (!pool.length) return;
  const avail = new Set(pool);
  const dry = pool.filter((i) => !s.tiles[i].fire);
  const src = dry.length ? dry : pool;
  const anchor = src[Math.floor(rand(s) * src.length)];
  const { x, y } = xy(anchor);
  const cells = [];
  const shape = Math.floor(rand(s) * 3);
  if (shape === 0) {
    const len = 3 + Math.floor(rand(s) * 3);
    const x0 = Math.min(x, COLS - len);
    for (let k = 0; k < len; k++) { const j = idx(x0 + k, y); if (avail.has(j)) cells.push(j); }
  } else if (shape === 1) {
    const len = 3 + Math.floor(rand(s) * 3);
    const y0 = Math.min(y, ROWS - len);
    for (let k = 0; k < len; k++) { const j = idx(x, y0 + k); if (avail.has(j)) cells.push(j); }
  } else {
    const ox = Math.min(x, COLS - 3), oy = Math.min(y, ROWS - 3);
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        const j = idx(ox + dx, oy + dy);
        if (avail.has(j)) cells.push(j);
      }
    }
  }
  for (const j of cells) s.tiles[j].fire = true;
}

// 遗物宝箱：内容只有遗物，开箱走 offerRelics 的三选一
const relicChest = () => ({ type: 'relic' });

// ---------- helpers ----------
// 日志存 key + 参数，不存译文：换语言、调数值都不必重新生成历史文本。
function say(s, key, params, tone = 'info') {
  if (typeof params === 'string') { tone = params; params = null; }
  s.log.push({ id: ++s.logId, k: key, p: params, tone });
  if (s.log.length > 40) s.log.shift();
}
const ev = (list, type, data = {}) => { list.push({ type, ...data }); return list; };

export function remainingThreats(s) {
  return s.tiles.filter((t) => isThreat(t) && !t.used && !(t.mob && t.mob.hp <= 0)).length;
}
// 旗子上限＝难度固定基数 + 事件投资。投资本身封顶，否则金币够多就能把旗插满整层。
export const flagBonusLeft = (s) =>
  Math.max(0, FLAG_BONUS_CAP - Math.min(FLAG_BONUS_CAP, s.flagBonus || 0));
export function flagCap(s) {
  return START_FLAGS + Math.min(FLAG_BONUS_CAP, s.flagBonus || 0);
}
// 剩余暗格全是威胁＝安全格已全部翻开，等价于扫雷已经解出。
// 这时还让玩家自己踩陷阱，是在惩罚一次成功的推理。
// 石墙是明面上的结构、永远不是威胁，不提它不构成信息缺口，不该拖住识破。
export function boardSolved(s) {
  return s.generated && s.tiles.every((t) => t.revealed || isThreat(t) || t.kind === 'wall'
    || t.kind === 'wheel' || t.kind === 'sacrifice');
}

// 石墙的解锁只看非墙邻居：墙簇内部若全是墙，也视为已满足条件，
// 否则中心格永远等不到「邻格全部揭示」，整簇就成了死结。
// 插旗等同「这一格已经处理过」：旗子挡的是误踩，不该把相邻石墙一起锁死。
export function wallOpen(s, i) {
  return neighbors(i).every((j) => {
    const t = s.tiles[j];
    return t.kind === 'wall' || t.revealed || t.flagged;
  });
}

// 火焰的灼烧：随深度成长，防御只能抵掉一半。踩一次就熄灭，不追着人烧。
export function fireDamage(s) {
  return Math.max(1, Math.round(FIRE_BASE + FIRE_F * depthOf(s.floor) - Math.floor(s.player.def / 2)));
}

export function doorTarget(s) {
  let f = Math.max(1, s.floor - DOOR_BACK);
  if (isBossFloor(f)) f--;
  return Math.max(1, f);
}

// ---------- 机关时钟 ----------
// 只按「花掉的操作」走表：标记、切换模式、查看预演都不推进机关，
// 所以玩家永远能通过思考换时间，压力只来自真正落子。
export function tickHazards(s, out) {
  s.hazardClock = (s.hazardClock || 0) + 1;
  if (s.hazardClock < HAZARD_TICK) return out;
  s.hazardClock = 0;
  pulseMagicTotems(s, out);
  if (s.status === 'playing') pulseSummonTotems(s, out);
  if (s.status === 'playing') spreadFire(s, out);
  return out;
}

function pulseMagicTotems(s, out) {
  for (const t of s.tiles) {
    if (s.status !== 'playing') return;
    if (t.kind !== 'totemMagic' || t.used || !t.totem) continue;
    t.totem.charges--;
    say(s, 'log.totem.pulse', { dmg: t.totem.dmg, left: t.totem.charges }, 'bad');
    ev(out, 'totemPulse', { i: t.i, dmg: t.totem.dmg, left: t.totem.charges });
    hurt(s, t.totem.dmg, out, 'totem', t.i);
    if (t.totem.charges <= 0) {
      t.used = true;
      say(s, 'log.totem.spent', 'good');
      ev(out, 'totemSpent', { i: t.i });
    }
  }
}

// 召唤图腾：每拍召一只精锐。精锐必须落在已探明的空格上——亮着的格子不参与数字，
// 否则召唤会凭空改掉玩家刚推理出的邻雷数。找不到空地就跳过这一拍，不消耗次数。
const findDeathTotem = (s) => s.tiles.find((t) => t.kind === 'totemDeath' && !t.used && t.totem) || null;
function summonSpot(s) {
  const cand = s.tiles.filter((t) => t.revealed && t.kind === 'empty' && !t.mob && !t.used && !t.fire && !t.relicDrop);
  if (!cand.length) return -1;
  return cand[Math.floor(rand(s) * cand.length)].i;
}
function pulseSummonTotems(s, out) {
  for (const t of s.tiles) {
    if (s.status !== 'playing') return;
    if (t.kind !== 'totemSummon' || t.used || !t.totem) continue;
    const at = summonSpot(s);
    if (at < 0) { say(s, 'log.totem.summon.nospace', 'warn'); continue; }
    t.totem.charges--;
    const u = s.tiles[at];
    u.kind = 'elite';
    u.summoned = true;
    u.mob = makeMob(s, s.floor, DIFFICULTIES[s.difficulty], 'elite');
    applyDeathAura(u, findDeathTotem(s));
    say(s, 'log.totem.summon.call', { mob: ref('mob.' + u.mob.id + '.name'), left: t.totem.charges }, 'bad');
    ev(out, 'summon', { i: t.i, at });
    if (t.totem.charges <= 0) {
      t.used = true;
      say(s, 'log.totem.summon.spent', 'good');
      ev(out, 'totemSpent', { i: t.i });
    }
  }
}

// 火只烧还没翻开的砖：顺着已有火场往相邻暗格爬，遇到墙、阶梯、祭坛、图腾、门自动绕开。
function spreadFire(s, out) {
  const active = s.tiles.filter((t) => t.fire && !t.revealed);
  if (!active.length || active.length >= FIRE_CAP) return;
  const blocked = (n) => n.revealed || n.fire || n.kind === 'wall' || n.kind === 'stairs'
    || n.kind === 'altar' || n.kind === 'door' || n.kind === 'totemMagic' || n.kind === 'totemDeath'
    || n.kind === 'totemSummon' || n.kind === 'boss';
  const cand = [];
  for (const t of active) for (const j of neighbors(t.i)) if (!blocked(s.tiles[j])) cand.push(j);
  if (!cand.length) return;
  const j = cand[Math.floor(rand(s) * cand.length)];
  s.tiles[j].fire = true;
  say(s, 'log.fire.spread', 'bad');
  ev(out, 'fireSpread', { i: j });
}

function breakDeathTotem(s, i, out) {
  const t = s.tiles[i];
  const atk = t.totem ? t.totem.atk : 0, def = t.totem ? t.totem.def : 0;
  for (const u of s.tiles) {
    const m = u.mob;
    if (!m || m.hp <= 0 || !m.aura) continue;
    m.atk = Math.max(0, m.atk - m.aura.atk);
    m.def = Math.max(0, m.def - m.aura.def);
    m.aura = null;
  }
  say(s, 'log.totem.death.break', { atk, def }, 'good');
  ev(out, 'totemBreak', { i });
}

function revealSolved(s, out) {
  const hidden = s.tiles.filter((t) => !t.revealed && isThreat(t));
  if (!hidden.length) return;
  s.solved = true;
  // 暗格全是威胁，所以此刻插着的每一面旗都必然插对——先记账再收回，旗帜领主才不会因完美推理而少回血
  const flagged = s.tiles.filter((t) => t.flagged).map((t) => t.i);
  s.solvedFlags = s.flags;
  for (const t of s.tiles) t.flagged = false;
  s.flags = 0;
  for (const t of hidden) {
    t.revealed = true;
    t.fire = false;
    s.stats.revealed++;
    if (t.kind === 'trap') { t.used = true; ev(out, 'disarm', { i: t.i }); }
    else ev(out, 'reveal', { i: t.i, kind: t.kind });
  }
  say(s, 'log.solved', { n: hidden.length }, 'magic');

  // 识破结算。棋盘此刻已经全亮，「插对了几面旗」不再是泄密信息，可以放心按它发奖。
  // 完美识破＝剩下的每一处威胁都被你插了旗，而不是漏标后被系统掀开。
  const correct = flagged.length;
  const trapFlags = hasRelic(s, 'trapSalvage') ? flagged.filter((i) => s.tiles[i].kind === 'trap').length : 0;
  const perfect = correct === hidden.length;
  let cutDef = SOLVE_DEF_CUT, cutAtk = 0;
  if (hasRelic(s, 'siegeBreak')) cutDef += Math.min(RELIC_SIEGE_CAP, correct);
  if (hasRelic(s, 'moraleBreak')) cutAtk += Math.min(RELIC_MORALE_CAP, correct);
  if (perfect && hasRelic(s, 'perfectMind')) cutDef += RELIC_MIND_DEF;
  for (const t of s.tiles) {
    const m = t.mob;
    if (!m || m.hp <= 0) continue;
    const d = Math.min(m.def, cutDef), a = Math.min(m.atk, cutAtk);
    if (!d && !a) continue;
    m.def -= d; m.atk -= a;
    m.cut = { def: d, atk: a };
  }
  const gold = correct || trapFlags ? addGold(s, correct * SOLVE_FLAG_GOLD + trapFlags * RELIC_TRAP_FLAG_GOLD, out) : 0;
  let xp = perfect ? SOLVE_PERFECT_XP : 0;
  if (perfect && hasRelic(s, 'perfectMind')) xp += RELIC_MIND_XP;
  if (correct && hasRelic(s, 'tally')) xp += correct * RELIC_TALLY_XP;
  if (xp) gainXp(s, xp, out);
  if (perfect) {
    s.player.focus = FOCUS_TURNS;
    gainSanity(s, 5 + (hasRelic(s, 'mindBell') ? 5 : 0), out);
    say(s, 'log.focus', 'good');
  }
  if (perfect && hasRelic(s, 'chronicle')) {
    const h = heal(s, Math.ceil(s.player.maxHp * RELIC_CHRONICLE_HEAL), out);
    say(s, 'log.chronicle', { hp: h }, 'good');
  }
  const gain = [];
  if (cutDef) gain.push(ref('log.solve.part.def', { n: cutDef }));
  if (cutAtk) gain.push(ref('log.solve.part.atk', { n: cutAtk }));
  if (gold) gain.push(ref('log.solve.part.gold', { n: gold }));
  if (xp) gain.push(ref('log.solve.part.xp', { n: xp }));
  say(s, perfect ? 'log.solve.reward.perfect' : 'log.solve.reward', { parts: gain }, 'good');
  // tiles/flagged 供 UI 逐格掀砖：状态已经一次性改完，动画只能靠这份名单回放
  ev(out, 'solved', { count: hidden.length, tiles: hidden.map((t) => t.i), flagged, perfect, cutDef, cutAtk, gold, xp });
}
// 价格倍率只来自遗物（深口袋折扣 / 贪婪之心涨价 / 火把炸弹折扣），不再随购买次数变化。
function shopMult(s, id) {
  return (hasRelic(s, 'deepPockets') ? 0.75 : 1)
    * (hasRelic(s, 'greedyHeart') ? GREEDY_HEART_SHOP : 1)
    * (id === 'bomb' && hasRelic(s, 'torch') ? RELIC_TORCH_SHOP : 1);
}
export function shopPrice(s, id) {
  const item = SHOP.find((x) => x.id === id);
  if (!item) return 0;
  // 折扣可能带出小数，统一取整到 5，避免 23、54 这类零碎价格
  const mult = shopDepthMult(s ? s.floor : 1) * shopMult(s, id);
  return Math.max(5, Math.round(item.base * mult / 5) * 5);
}
export function relicPrice(s, rarity) {
  const mult = shopDepthMult(s ? s.floor : 1) * shopMult(s, 'relic');
  return Math.max(5, Math.round((RELIC_PRICE[rarity] || RELIC_PRICE.common) * mult / 5) * 5);
}

// 角斗士：每次永久获得攻击力都额外 +1；失去攻击力（如静默誓约）不返还。
// 所有「加攻」都必须走这里，否则天赋会时灵时不灵。
function addAtk(s, n) {
  if (!n) return 0;
  const gain = n;
  s.player.atk += gain;
  return gain;
}

function gainXp(s, amount, out) {
  const p = s.player;
  const lv0 = p.lv;
  p.xp += amount;
  while (p.xp >= p.xpNext) {
    p.xp -= p.xpNext;
    p.lv++;
    p.xpNext = BAL.lvXp + BAL.lvXpF * (p.lv - 1);
    p.maxHp += BAL.lvHp;
    p.hp = Math.min(p.maxHp, p.hp + BAL.lvHp);
    const atkEvery = BAL.lvAtkEvery || 1;
    const atkUp = p.lv % atkEvery === 0 ? addAtk(s, BAL.lvAtk) : 0;
    if (p.lv % BAL.lvDefEvery === 0) p.def += 1;
    const defUp = p.lv % BAL.lvDefEvery === 0;
    say(s, defUp ? 'log.levelup.def' : 'log.levelup', { lv: p.lv, atk: atkUp, hp: BAL.lvHp, def: 1 }, 'good');
    ev(out, 'levelup', { lv: p.lv });
  }
  // 生命上限长了，血气方刚的派生攻击要跟着长
  if (p.lv > lv0) syncRelicMods(s);
}

// ---------- 升级奖励 ----------
const RARITY_ORDER = ['common', 'rare', 'epic'];

// 升级奖励的稀有度曲线：史诗刻意压低（第 1 层 5%，第 30 层 15%），
// 让「史诗档」是一局里少数几次的惊喜，而不是每次三选一都有。
export const LEVEL_RARITY_START = { common: 70, rare: 25, epic: 5 };
export const LEVEL_RARITY_END = { common: 40, rare: 45, epic: 15 };
export function levelRarityWeights(f) {
  const t = Math.min(1, Math.max(0, ((f || 1) - 1) / (MAX_FLOOR - 1)));
  return {
    common: LEVEL_RARITY_START.common + (LEVEL_RARITY_END.common - LEVEL_RARITY_START.common) * t,
    rare: LEVEL_RARITY_START.rare + (LEVEL_RARITY_END.rare - LEVEL_RARITY_START.rare) * t,
    epic: LEVEL_RARITY_START.epic + (LEVEL_RARITY_END.epic - LEVEL_RARITY_START.epic) * t,
  };
}

// 每张卡独立掷稀有度；带 minRarity 的项（如每击杀经验、每层成长）不会掉到更低的档
function rollLevelRarity(s, stat) {
  const w = levelRarityWeights(s.floor);
  const total = RARITY_ORDER.reduce((a, id) => a + w[id], 0);
  let x = rand(s) * total;
  let got = 'common';
  for (const id of RARITY_ORDER) { x -= w[id]; if (x < 0) { got = id; break; } }
  const floor = stat && stat.minRarity ? RARITY_ORDER.indexOf(stat.minRarity) : 0;
  return RARITY_ORDER[Math.max(floor, RARITY_ORDER.indexOf(got))];
}

export // 出现权重：带 minRarity 的项（史诗/稀有起步）还要乘上它所在档位的概率，
// 否则「只出史诗」会变成「每批都有史诗」，反而比普通牌更常见。
function levelDrawWeight(s, id) {
  const st = levelStat(id);
  const base = LEVEL_WEIGHT[id] || 1;
  if (!st || !st.minRarity) return base;
  const w = levelRarityWeights(s.floor);
  const total = RARITY_ORDER.reduce((a, k) => a + w[k], 0);
  return base * (w[st.minRarity] / total);
}

export function rollLevelChoices(s, exclude = []) {
  const all = LEVEL_STATS.map((st) => st.id);
  const fresh = all.filter((id) => !exclude.includes(id));
  const items = (fresh.length >= LEVEL_DRAW_COUNT ? fresh : all.slice()).slice();
  const picks = [];
  while (picks.length < LEVEL_DRAW_COUNT && items.length) {
    const total = items.reduce((a, id) => a + levelDrawWeight(s, id), 0);
    let x = rand(s) * total, at = items.length - 1;
    for (let i = 0; i < items.length; i++) {
      x -= levelDrawWeight(s, items[i]);
      if (x < 0) { at = i; break; }
    }
    const id = items.splice(at, 1)[0];
    picks.push(id + ':' + rollLevelRarity(s, levelStat(id)));
  }
  // 三张全是普通会让这一级毫无手感：保底把第一张升到稀有。
  if (picks.every((id) => levelChoiceRarity(id) === 'common')) {
    picks[0] = levelChoiceStat(picks[0]) + ':rare';
  }
  return picks;
}

function openLevelOffer(s, out) {
  s.levelOffers = Math.max(0, (s.levelOffers || 0) - 1);
  s.levelChoices = rollLevelChoices(s);
  s.levelReroll = 0;
  say(s, 'log.level.offer', 'magic');
  return ev(out, 'levelOffer', { ids: s.levelChoices });
}

// 一次获得多级时排队：当前批选完才翻出下一批，奖励不会叠成一个抽屉。
function offerLevel(s, out) {
  s.levelOffers = (s.levelOffers || 0) + 1;
  if (Array.isArray(s.levelChoices)) return out;
  return openLevelOffer(s, out);
}

export const levelRerollCost = (s) => LEVEL_REROLL_BASE + LEVEL_REROLL_STEP * (s.levelReroll || 0);

export function rerollLevel(s) {
  const out = [];
  if (s.status !== 'playing' || !Array.isArray(s.levelChoices)) return out;
  const cost = levelRerollCost(s);
  if (s.player.gold < cost) { say(s, 'log.no.gold', 'warn'); return ev(out, 'deny'); }
  s.player.gold -= cost;
  syncRelicMods(s);
  s.levelReroll = (s.levelReroll || 0) + 1;
  const prev = s.levelChoices.map(levelChoiceStat);
  s.levelChoices = rollLevelChoices(s, prev);
  return ev(out, 'reroll', { cost });
}

export function chooseLevel(s, id) {
  const out = [];
  if (s.status !== 'playing' || !Array.isArray(s.levelChoices) || !s.levelChoices.includes(id)) return out;
  const stat = levelChoiceStat(id), rarity = levelChoiceRarity(id), n = levelChoiceAmount(id);
  const p = s.player;
  let gain = n;
  if (stat === 'atk') gain = addAtk(s, n);
  else if (stat === 'def') p.def += n;
  else if (stat === 'maxHp') { p.maxHp += n; p.hp = Math.min(p.maxHp, p.hp + n); }
  s.levelTaken = s.levelTaken || {};
  s.levelTaken[stat] = (s.levelTaken[stat] || 0) + n;
  s.levelChoices = null;
  syncRelicMods(s);
  if (stat === 'heal') say(s, 'log.level.heal.pick', { n }, 'good');
  else say(s, 'log.level.choose', { name: ref('level.' + stat + '.name'), n: gain }, 'good');
  ev(out, 'levelChoose', { id, stat, rarity, n });
  if ((s.levelOffers || 0) > 0) openLevelOffer(s, out);
  return out;
}

// source 用稳定枚举（mob / trap / blood）：UI 据它选音效，译文只在渲染时解析
function hurt(s, amount, out, source, at = -1, mobId = null) {
  const p = s.player;
  p.hp = Math.max(0, p.hp - amount);
  s.stats.damage += amount;
  ev(out, 'damage', { amount, source, at });
  if (p.hp <= 0) {
    s.status = 'dead';
    s.ending = 'failure';
    s.endingFloor = 0;
    s.deathCause = source;
    s.mode = 'explore';
    const cause = source === 'mob' && mobId ? ref('mob.' + mobId + '.name') : ref('source.' + source);
    say(s, 'log.death', { floor: s.floor, cause }, 'bad');
    ev(out, 'death', { floor: s.floor });
  }
  return amount;
}

function applyMobDebuff(s, m, out) {
  if (!m) return;
  if (m.burn) { applyBurn(s, m.burn); say(s, 'log.burn.apply', { n: m.burn }, 'bad'); ev(out, 'status', { id: 'burn' }); }
  if (m.poison) { applyPoison(s, m.poison); say(s, 'log.poison.apply', { n: m.poison }, 'bad'); ev(out, 'status', { id: 'poison' }); }
  if (m.mini) { applyDefBreak(s); say(s, 'log.defbreak.apply', 'bad'); ev(out, 'status', { id: 'defBreak' }); }
}

function heal(s, amount, out) {
  const p = s.player;
  const real = Math.min(amount, p.maxHp - p.hp);
  p.hp += real;
  if (real > 0) ev(out, 'heal', { amount: real });
  return real;
}

function addGold(s, amount, out) {
  const real = Math.round(amount * (hasRelic(s, 'mint') ? 1.5 : 1));
  s.player.gold += real;
  s.stats.goldEarned += real;
  syncRelicMods(s);
  ev(out, 'gold', { amount: real });
  return real;
}

/* ─────────── 理智与状态 ─────────── */
export const sanityState = (s) => {
  const v = s && s.player ? (Number.isFinite(s.player.sanity) ? s.player.sanity : SANITY_START) : SANITY_START;
  return v > SANITY_VALOR ? 'valor' : v < SANITY_DESPAIR ? 'despair' : v < SANITY_PANIC ? 'panic' : '';
};
export function syncStatus(s) {
  const p = s.player;
  if (!p) return;
  const sane = Number.isFinite(p.sanity) ? p.sanity : SANITY_START;
  p.defPenalty = (p.defBreak ? p.defBreak.amount : 0) + (sane < SANITY_DESPAIR ? 1 : 0);
}
export function defOf(s) {
  const p = s.player;
  return Math.max(0, (p.def || 0) - (p.defPenalty || 0));
}
function sanityCross(s, before, out) {
  const a = before > SANITY_VALOR ? 'valor' : before < SANITY_DESPAIR ? 'despair' : before < SANITY_PANIC ? 'panic' : '';
  const b = sanityState(s);
  if (a === b) return;
  if (b) say(s, 'log.sanity.' + b, 'bad');
  else if (a) say(s, 'log.sanity.calm', 'good');
  ev(out, 'sanity', { value: s.player.sanity, state: b });
}
export function loseSanity(s, n, out) {
  const p = s.player;
  if (!p || !Number.isFinite(p.sanity) || n <= 0) return;
  const before = p.sanity;
  p.sanity = Math.max(0, before - n);
  sanityCross(s, before, out);
  syncStatus(s);
  if (p.sanity <= 0 && s.status === 'playing') {
    s.status = 'dead';
    s.ending = 'failure';
    s.endingFloor = 0;
    s.deathCause = 'sanity';
    say(s, 'log.death.sanity', 'bad');
    ev(out, 'death', { floor: s.floor, cause: 'sanity' });
  }
}
export function gainSanity(s, n, out) {
  const p = s.player;
  if (!p || !Number.isFinite(p.sanity) || n <= 0) return;
  const before = p.sanity;
  p.sanity = Math.min(s.sanityMax || SANITY_MAX, before + n);
  sanityCross(s, before, out);
  syncStatus(s);
}
export function applyBurn(s, value) {
  const p = s.player;
  const dmg = Math.max(1, (value || BURN_DMG) - (hasRelic(s, 'wetFelt') ? 1 : 0));
  if (p.burn) { p.burn.turns = Math.min(10, p.burn.turns + BURN_TURNS); p.burn.dmg = Math.max(p.burn.dmg, dmg); }
  else p.burn = { turns: BURN_TURNS, dmg };
}
export function applyPoison(s, value) {
  const p = s.player;
  if ((p.antidotes || 0) > 0) {
    p.antidotes--;
    say(s, 'log.antidote.auto', 'good');
    return;
  }
  const dmg = Math.max(1, (value || 1) - (hasRelic(s, 'wormwood') ? 1 : 0));
  if (p.poison) { p.poison.turns = POISON_TURNS; p.poison.dmg = Math.max(p.poison.dmg, dmg); }
  else p.poison = { turns: POISON_TURNS, dmg };
}
export function applyDefBreak(s) {
  const p = s.player;
  if (p.defBreak) {
    p.defBreak.turns = Math.min(10, p.defBreak.turns + DEFBREAK_TURNS);
    p.defBreak.amount = Math.min(2, p.defBreak.amount + 1);
  } else p.defBreak = { turns: DEFBREAK_TURNS, amount: 1 };
  syncStatus(s);
}
export function tickStatuses(s, out) {
  const p = s.player;
  if (!p || s.status !== 'playing') return;
  if (p.burn && p.burn.turns > 0) {
    const raw = p.burn.dmg;
    const absorb = Math.min(Math.max(0, p.shield || 0), raw);
    if (absorb > 0) {
      p.shield = Math.max(0, p.shield - absorb);
      say(s, 'log.shield.absorb', { n: absorb }, 'good');
      ev(out, 'shieldAbsorb', { amount: absorb });
    }
    const dmg = raw - absorb;
    if (dmg > 0) { say(s, 'log.burn.tick', { n: dmg }, 'bad'); hurt(s, dmg, out, 'burn'); }
    if (s.status !== 'playing') return;
    p.burn.dmg = Math.max(1, p.burn.dmg - 1);
    p.burn.turns--;
    if (p.burn.turns <= 0) p.burn = null;
  }
  if (p.poison && p.poison.turns > 0) {
    say(s, 'log.poison.tick', { n: p.poison.dmg }, 'bad');
    hurt(s, p.poison.dmg, out, 'poison');
    if (s.status !== 'playing') return;
    p.poison.turns--;
    if (p.poison.turns <= 0) p.poison = null;
  }
  if (p.defBreak && p.defBreak.turns > 0) {
    p.defBreak.turns--;
    if (p.defBreak.turns <= 0) p.defBreak = null;
    syncStatus(s);
  }
  if (p.focus > 0) p.focus--;
}

// ---------- reveal ----------
// 宝箱＝遗物容器：开箱直接进遗物三选一。只由精英/关底 Boss、寻宝铃与探险家发现。
function lootChest(s, i, out) {
  const t = s.tiles[i];
  t.used = true;
  s.stats.chests++;
  say(s, 'log.chest.relic', 'magic');
  ev(out, 'loot', { i });
  const pool = relicPool(s);
  if (!pool.length) return;
  s.stats.chestRelics++;
  offerRelics(s, out);
}

// 地板上的消耗品（药水 / 炸弹 / 卷轴）翻到后点一下直接进包
function pickPotion(s, i, out) {
  const t = s.tiles[i];
  t.used = true;
  const kind = t.kind === 'bomb' || t.kind === 'scroll' ? t.kind : 'potion';
  if (kind === 'bomb') s.player.bombs++;
  else if (kind === 'scroll') s.player.scrolls++;
  else s.player.potions++;
  say(s, 'log.pickup.' + kind, 'good');
  ev(out, 'item', { item: kind });
  ev(out, 'loot', { i });
}

function openTile(s, i, out, opts = {}) {
  const t = s.tiles[i];
  if (t.revealed) return;
  // 石墙只能等相邻非墙格全部翻开后手动拆，或者被炸弹强制轰开
  if (t.kind === 'wall' && !opts.force && !wallOpen(s, i)) return;
  const wasFire = t.fire;
  if (wasFire) t.fire = false;
  t.revealed = true;
  if (t.flagged) { t.flagged = false; if (t.autoFlag) t.autoFlag = false; else s.flags--; }
  s.stats.revealed++;
  ev(out, 'reveal', { i, kind: t.kind });
  const p = s.player;

  // 火是叠在地板上的额外层级：只有玩家亲手踩上去才会灼烧。
  // 卷轴、识破、连锁展开都是「探明」而不是「落脚」，因此安全。
  if (wasFire && !opts.silent) {
    const dmg = fireDamage(s);
    say(s, 'log.fire.burn', { dmg }, 'bad');
    ev(out, 'fireBurn', { i, dmg });
    hurt(s, dmg, out, 'fire', i);
    if (s.status !== 'playing') return;
  }

  if (t.kind === 'wall') return;

  if (isMobKind(t.kind)) {
    if (!opts.silent) {
      // 偷袭只发生在「你亲手掀砖」的那一刻：卷轴、识破、连锁展开都是安全探明
      const raw = ambushDamage(p, t.mob);
      const absorb = Math.min(Math.max(0, p.shield || 0), raw);
      const dmg = raw - absorb;
      const mob = ref('mob.' + t.mob.id + '.name');
      if (absorb > 0) {
        p.shield = Math.max(0, (p.shield || 0) - absorb);
        say(s, 'log.shield.absorb', { n: absorb }, 'good');
        ev(out, 'shieldAbsorb', { amount: absorb });
      }
      if (dmg > 0) {
        say(s, 'log.ambush', { mob, n: dmg }, 'bad');
        ev(out, 'ambush', { i, dmg });
        hurt(s, dmg, out, 'mob', i, t.mob.id);
      } else if (raw > 0) {
        say(s, 'log.ambush.shield', { mob }, 'good');
        ev(out, 'ambush', { i, dmg: 0 });
      } else {
        say(s, 'log.ambush.block', { mob }, 'warn');
        ev(out, 'ambush', { i, dmg: 0 });
      }
      if (s.status !== 'playing') return;
      loseSanity(s, 2, out);
      applyMobDebuff(s, t.mob, out);
      s.pendingCombat = i;
      s.forcedCombat = i;
    } else {
      say(s, 'log.encounter', { mob: ref('mob.' + t.mob.id + '.name'), hp: t.mob.hp, atk: t.mob.atk }, t.kind === 'monster' ? 'warn' : 'bad');
    }
    ev(out, 'encounter', { i });
    return;
  }
  if (t.kind === 'trap') {
    if (opts.safe) {
      t.used = true;
      say(s, 'log.trap.disarm', 'good');
      ev(out, 'disarm', { i });
    } else {
      t.used = true;
      let dmg = Math.max(2, Math.round(BAL.trapBase + BAL.trapF * depthOf(s.floor) - Math.floor(p.def / 2)));
      if (hasRelic(s, 'spikeSoles')) dmg = Math.max(1, Math.round(dmg * RELIC_TRAP_MUL));
      if (s.relicState.trapWard > 0) {
        s.relicState.trapWard--;
        say(s, 'log.trap.ward', { n: s.relicState.trapWard }, 'good');
        ev(out, 'disarm', { i });
      } else {
        say(s, 'log.trap.hit', { dmg }, 'bad');
        hurt(s, dmg, out, 'trap', i);
      }
    }
    return;
  }
  // 宝箱/药瓶/祭坛翻开后留在原地，必须再点一次才交互：探明与拾取是两步
  if (t.kind === 'chest') {
    say(s, 'log.discover.chest', 'good');
    ev(out, 'discover', { i, kind: 'chest' });
    return;
  }
  if (t.kind === 'potion' || t.kind === 'bomb' || t.kind === 'scroll') {
    say(s, 'log.discover.' + t.kind, 'good');
    ev(out, 'discover', { i, kind: t.kind });
    return;
  }
  if (t.kind === 'altar') {
    say(s, 'log.discover.altar', 'magic');
    ev(out, 'discover', { i, kind: 'altar' });
    return;
  }
  if (t.kind === 'wheel') {
    say(s, 'log.discover.wheel', 'magic');
    ev(out, 'discover', { i, kind: 'wheel' });
    return;
  }
  if (t.kind === 'sacrifice') {
    say(s, 'log.discover.sacrifice', 'magic');
    ev(out, 'discover', { i, kind: 'sacrifice' });
    return;
  }
  if (t.kind === 'hut') {
    say(s, 'log.discover.hut', 'magic');
    ev(out, 'discover', { i, kind: 'hut' });
    return;
  }
  if (t.kind === 'library') {
    say(s, 'log.discover.library', 'magic');
    ev(out, 'discover', { i, kind: 'library' });
    return;
  }
  if (t.kind === 'crack') {
    say(s, 'log.discover.crack', 'bad');
    ev(out, 'discover', { i, kind: 'crack' });
    return;
  }
  if (EVENT_KINDS.includes(t.kind)) {
    say(s, 'log.discover.' + t.kind, 'magic');
    ev(out, 'discover', { i, kind: 'event', eventKind: t.kind });
    return;
  }
  if (t.kind === 'stairs') {
    s.stairsFound = true;
    const key = isBossFloor(s.floor) ? 'log.discover.stairs.boss' : s.floor === 1 ? 'log.discover.stairs' : 'log.discover.stairs.locked';
    say(s, key, 'magic');
    ev(out, 'stairs', { i });
    return;
  }
  // 探险家：亲手翻空地时小概率额外发现一只宝箱（每层最多一只）
  if (t.kind === 'empty' && !opts.silent && hasTalent(s, 'treasureHunter')
    && !s.chestFound && rand(s) < CHEST_FIND_CHANCE) {
    s.chestFound = true;
    t.kind = 'chest';
    t.chest = relicChest();
    say(s, 'log.chest.find', 'good');
    ev(out, 'chestFound', { i });
    return;
  }
  if (!opts.noFlood && hiddenThreatCount(s, i) === 0) flood(s, i, out, opts);
}

function flood(s, start, out, opts) {
  const stack = [start];
  while (stack.length) {
    const cur = stack.pop();
    for (const j of neighbors(cur)) {
      const t = s.tiles[j];
      if (t.revealed || t.flagged) continue;
      if (isThreat(t) || t.kind === 'wall') continue;
      openTile(s, j, out, { ...opts, silent: true });
      if (s.status !== 'playing') return;
      if (t.kind === 'empty' && hiddenThreatCount(s, j) === 0) stack.push(j);
    }
  }
}

// ---------- actions ----------
export function setMode(s, mode) {
  const out = [];
  if (s.status !== 'playing') return out;
  if (mode === 'bomb' && s.player.bombs <= 0) { say(s, 'log.no.bomb', 'warn'); return out; }
  if (mode === 'scroll' && s.player.scrolls <= 0) { say(s, 'log.no.scroll', 'warn'); return out; }
  s.mode = s.mode === mode && mode !== 'explore' ? 'explore' : mode;
  ev(out, 'mode', { mode: s.mode });
  return out;
}

export function toggleFlag(s, i) {
  const out = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (t.revealed) return out;
  // 石墙不是威胁，插旗只会浪费预算，直接拒绝并说明原因
  if (t.kind === 'wall') {
    say(s, 'log.wall.flag', 'warn');
    ev(out, 'wallFlag', { i });
    return out;
  }
  // 上限是稀缺资源，拒绝时直接指出三条抬高上限的路，否则玩家只会觉得被卡住
  const cap = flagCap(s);
  if (!t.flagged && s.flags >= cap) {
    say(s, flagBonusLeft(s) > 0 ? 'log.flag.limit' : 'log.flag.limit.max', { cap }, 'warn');
    ev(out, 'flagLimit', { cap });
    return out;
  }
  t.flagged = !t.flagged;
  s.flags += t.flagged ? 1 : -1;
  ev(out, 'flag', { i, on: t.flagged });
  return out;
}

export function tapTile(s, i) {
  const r = tapInner(s, i);
  if (r.spent) {
    s.stats.turns++;
    if (s.status === 'playing') tickHazards(s, r.out);
  }
  finish(s, r.out);
  return r.out;
}

// spent 表示这次操作是否算一回合：标记、切换模式、查看预演、无效点击一律免费，
// 只有真正改变棋盘的操作才算一回合。
function tapInner(s, i) {
  const out = [];
  const free = { out, spent: false };
  if (s.status !== 'playing') return free;
  if (i < 0 || i >= SIZE) return free;
  const t = s.tiles[i];

  if (s.mode === 'flag') return { out: toggleFlag(s, i), spent: false };

  if (s.mode === 'bomb') {
    const isWall = t.kind === 'wall' && !t.revealed;
    const isDeathTotem = t.revealed && t.kind === 'totemDeath' && !t.used;
    const isSummonTotem = t.revealed && t.kind === 'totemSummon' && !t.used;
    // 魔法图腾不可摧毁：炸弹只能省下这枚，不能把机关拔掉
    if (t.kind === 'totemMagic' && !t.used) { say(s, 'log.bomb.totem', 'warn'); return free; }
    if (!isWall && !isDeathTotem && !isSummonTotem && (!t.revealed || !isThreat(t) || t.used)) { say(s, 'log.bomb.invalid', 'warn'); return free; }
    s.player.bombs--;
    s.mode = 'explore';
    ev(out, 'bomb', { i });
    if (hasRelic(s, 'torch')) {
      const got = addGold(s, RELIC_TORCH_GOLD, out);
      say(s, 'log.torch', { gold: got }, 'good');
    }
    if (hasRelic(s, 'blastWave')) sweepTraps(s, i, out);
    if (isWall) {
      openTile(s, i, out, { force: true, silent: true });
      say(s, 'log.wall.break', 'magic');
      ev(out, 'wallBreak', { i });
      return { out, spent: true };
    }
    if (isDeathTotem) {
      t.used = true;
      breakDeathTotem(s, i, out);
      return { out, spent: true };
    }
    if (isSummonTotem) {
      t.used = true;
      say(s, 'log.totem.summon.break', { left: t.totem.charges }, 'good');
      ev(out, 'totemBreak', { i });
      return { out, spent: true };
    }
    // 固定伤害打在所有会挡住路的威胁上：血少的杂兵一发带走，精英与龙王要好几枚
    const wasMob = !!t.mob && t.mob.hp > 0;
    const dmg = wasMob ? bombDamage(s, t.mob) : 0;
    if (!wasMob) {
      t.used = true;
      say(s, 'log.bomb.hit', { target: ref('tile.trap') }, 'magic');
      return { out, spent: true };
    }
    if (t.mob.finalBoss) {
      const m = t.mob;
      const applied = Math.min(dmg, m.hp);
      m.hp = Math.max(0, m.hp - applied);
      ev(out, 'mobHurt', { i, amount: applied });
      // 外壳的反伤按炸弹实际打掉的生命返还；盾不吸反伤。
      if (m.phaseId === 'shell' && applied > 0) {
        say(s, 'log.heart.reflect', { n: applied }, 'bad');
        hurt(s, applied, out, 'reflect', i, m.id);
        if (s.status !== 'playing') return { out, spent: true };
      }
      if (m.hp <= 0) return { out: heartStageDown(s, t, out, { bomb: true }), spent: true };
      say(s, 'log.bomb.wound', { mob: ref('mob.' + m.id + '.name'), dmg: applied, hp: m.hp }, 'bad');
      return { out, spent: true };
    }
    t.mob.hp = Math.max(0, t.mob.hp - dmg);
    ev(out, 'mobHurt', { i, amount: dmg });
    // 固定伤害：砸得死就按正常击杀结算（经验、金币、击杀类遗物），砸不死就只削血
    if (t.mob.hp <= 0) {
      // 墓园的复活要按真实血量结算：这一枚炸弹只打掉第一管血，它半血站起来，炸弹照样消耗。
      if (t.mob.reviveHp && !t.mob.revived) {
        t.mob.revived = true;
        t.mob.hp = t.mob.reviveHp;
        say(s, 'log.revive', { mob: ref('mob.' + t.mob.id + '.name'), hp: t.mob.reviveHp }, 'bad');
        ev(out, 'revive', { i, hp: t.mob.reviveHp });
        if (s.forcedCombat === i) s.pendingCombat = i;
        return { out, spent: true };
      }
      const xp = killMob(s, t, out, { bomb: true });
      say(s, 'log.bomb.kill', { mob: ref('mob.' + t.mob.id + '.name'), xp }, 'good');
      if (hasRelic(s, 'forge')) say(s, 'log.forge', { n: RELIC_FORGE_GROW, dmg: bombBase(s) }, 'magic');
      if (t.kind === 'boss') return { out: defeatBoss(s, t, out), spent: true };
    } else {
      // 偷袭战里没有逃跑，炸弹只是削血：它活着，战斗面板就得继续挡在面前
      if (s.forcedCombat === i) s.pendingCombat = i;
      say(s, 'log.bomb.wound', { mob: ref('mob.' + t.mob.id + '.name'), dmg, hp: t.mob.hp }, 'bad');
    }
    return { out, spent: true };
  }

  if (s.mode === 'scroll') {
    // 先把棋盘生成了再判断：卷轴也可能是这一局的第一步
    ensureBoard(s, i);
    const area = [i, ...neighbors(i)];
    // 3×3 内一格暗格都没有时，这一卷轴什么也不会翻开——按「无效点击免费」的原则拒掉，
    // 否则玩家点到自己已经翻烂的区域会白白丢掉一枚卷轴。
    if (!area.some((j) => !s.tiles[j].revealed)) { say(s, 'log.scroll.empty', 'warn'); return free; }
    s.player.scrolls--;
    s.mode = 'explore';
    ev(out, 'scroll', { i });
    const surveyed = area.filter((j) => !s.tiles[j].revealed && isThreat(s.tiles[j])).length;
    // 卷轴只探明地形，不把怪物掀出来：怪物位置改成自动标记（红色感叹号），
    // 这样「场上出现的怪物」永远来自偷袭或完美识破，不会白嫖。
    let scouted = 0;
    for (const j of area) {
      const u = s.tiles[j];
      if (u.revealed) continue;
      if (isMobKind(u.kind)) {
        if (!u.flagged) { u.flagged = true; u.autoFlag = true; scouted++; }
        continue;
      }
      openTile(s, j, out, { safe: true, silent: true, noFlood: true });
    }
    if (scouted) ev(out, 'scout', { i, n: scouted });
    say(s, 'log.scroll', 'magic');
    if (hasRelic(s, 'cartographer') && surveyed) {
      const add = Math.min(RELIC_SURVEY_CAP - s.relicState.survey, surveyed);
      if (add > 0) {
        s.relicState.survey += add;
        const gain = addAtk(s, add);
        say(s, 'log.survey', { n: surveyed, add: gain, have: s.relicState.survey, cap: RELIC_SURVEY_CAP }, 'magic');
      }
    }
    return { out, spent: true };
  }

  // 插旗格可以直接点开：旗子只挡批量展开，不挡主动开战，避免「免疫却打不了」的互锁。
  // 对所有插旗格一视同仁，不根据格内类型给不同反馈，否则点一下就能白嫖「是不是怪物」的信息。
  if (!t.revealed) {
    ensureBoard(s, i);
    // 石墙封着路时就地给出反馈，否则玩家会以为点击没生效
    if (t.kind === 'wall' && !wallOpen(s, i)) {
      say(s, 'log.wall.lock', 'warn');
      ev(out, 'wallLock', { i });
      return free;
    }
    openTile(s, i, out);
    return { out, spent: true };
  }

  // 已探明格
  if (t.kind === 'wall') return free;
  if (isMobKind(t.kind) && t.mob && t.mob.hp > 0) {
    s.pendingCombat = i;
    ev(out, 'encounter', { i });
    return free;
  }
  // 图腾：周围 8 格全部探明后可以拆掉（不再只能眼看它放电）
  if ((t.kind === 'totemMagic' || t.kind === 'totemDeath' || t.kind === 'totemSummon') && !t.used) {
    if (neighbors(i).every((j) => s.tiles[j].revealed)) {
      t.used = true;
      t.kind = 'empty';
      say(s, 'log.totem.break', 'good');
      ev(out, 'totemBreak', { i });
      return { out, spent: true };
    }
    if (t.kind === 'totemMagic') {
      say(s, 'log.totem.info', { dmg: t.totem.dmg, left: t.totem.charges }, 'warn');
      return free;
    }
  }
  if (t.kind === 'totemMagic' && !t.used) {
    say(s, 'log.totem.info', { dmg: t.totem.dmg, left: t.totem.charges }, 'warn');
    return free;
  }
  if (t.kind === 'totemDeath' && !t.used) {
    say(s, 'log.totem.death.info', { atk: t.totem.atk, def: t.totem.def }, 'warn');
    return free;
  }
  if (t.kind === 'totemSummon' && !t.used) {
    say(s, 'log.totem.summon.info', { left: t.totem.charges, tick: HAZARD_TICK }, 'warn');
    return free;
  }
  if (t.kind === 'door' && !t.used) {
    s.pendingDoor = i;
    ev(out, 'door', { i });
    return free;
  }
  // 精英/龙王死后把遗物留在地上，玩家自己踩上去才开三选一
  if (t.relicDrop) {
    t.relicDrop = false;
    say(s, 'log.relic.pick', 'magic');
    ev(out, 'relicPickup', { i });
    offerRelics(s, out);
    return free;
  }
  if (t.kind === 'hut' && !t.used) { s.pendingHut = i; ev(out, 'hut', { i }); return free; }
  if (t.kind === 'library' && !t.used) { s.pendingLibrary = i; ev(out, 'library', { i }); return free; }
  if (t.kind === 'crack' && !t.used) { s.pendingCrack = i; ev(out, 'crack', { i }); return free; }
  if (t.kind === 'wheel' && !t.used) { s.pendingWheel = i; ev(out, 'wheel', { i }); return free; }
  if (t.kind === 'sacrifice' && !t.used) { s.pendingSacrifice = i; ev(out, 'sacrifice', { i }); return free; }
  if (t.kind === 'altar' && !t.used) { s.pendingAltar = i; ev(out, 'altar', { i }); return free; }
  if (EVENT_KINDS.includes(t.kind) && !t.used) { s.pendingEvent = i; ev(out, 'event', { i, kind: t.kind }); return free; }
  if (t.kind === 'chest' && !t.used) { lootChest(s, i, out); return { out, spent: true }; }
  if ((t.kind === 'potion' || t.kind === 'bomb' || t.kind === 'scroll') && !t.used) { pickPotion(s, i, out); return { out, spent: true }; }
  if (t.kind === 'stairs') return { out: out.concat(tryDescend(s)), spent: false };
  // 能走到这里的都是空地或占用已失效的格子，数字同样支持双击展开
  if (t.n > 0) {
    const before = s.stats.revealed;
    const co = chord(s, i);
    return { out: out.concat(co), spent: s.stats.revealed > before };
  }
  return free;
}

function finish(s, out) {
  if (s.status === 'playing' && !s.solved && boardSolved(s)) revealSolved(s, out);
  recalc(s);
  return out;
}

export function chord(s, i) {
  const out = [];
  const t = s.tiles[i];
  const nb = neighbors(i);
  const flagged = nb.filter((j) => s.tiles[j].flagged).length;
  const hidden = nb.filter((j) => !s.tiles[j].revealed && !s.tiles[j].flagged);
  if (!hidden.length) return out;
  if (flagged !== t.n) {
    say(s, 'log.chord.mismatch', { n: t.n, flagged }, 'warn');
    ev(out, 'chordHint', { i, need: t.n, flagged });
    return out;
  }
  ev(out, 'chord', { i });
  for (const j of hidden) {
    if (s.status !== 'playing') break;
    const u = s.tiles[j];
    // 插错旗导致连锁翻出怪物：这是推理失误，照常吃偷袭并进入战斗
    if (isMobKind(u.kind)) {
      openTile(s, j, out);
      break;
    }
    openTile(s, j, out, { silent: true });
  }
  return finish(s, out);
}

// 冲击波遗物：炸开一处后，连带掀掉四周还没触发的陷坑。
function sweepTraps(s, i, out) {
  let swept = 0;
  for (const j of neighbors(i)) {
    const nt = s.tiles[j];
    if (nt.kind !== 'trap' || nt.used) continue;
    if (nt.flagged) { nt.flagged = false; s.flags--; }
    nt.fire = false;
    nt.used = true; nt.revealed = true; swept++;
    ev(out, 'disarm', { i: j });
  }
  if (swept) say(s, 'log.bomb.wave', { n: swept }, 'magic');
}

// 炸弹的固定伤害：基础 60（锻膛可永久成长），遗物按「加算在前、乘算在后」叠。
// 杂兵血量低时一发带走；精英与龙王血厚，只能一枚枚削。
export function bombBase(s) {
  return BOMB_DAMAGE + (hasRelic(s, 'forge') ? s.relicState.bombForge || 0 : 0);
}

export function bombDamage(s, mob) {
  let dmg = bombBase(s);
  if (hasRelic(s, 'powderKeg')) dmg += RELIC_POWDER_DMG;
  if (hasRelic(s, 'blastCharge')) dmg *= RELIC_BLAST_MUL;
  if ((mob.elite || mob.boss) && hasRelic(s, 'siegeBlast')) dmg *= RELIC_SIEGE_MUL;
  return dmg;
}

// 格斗家：每 5 杀随机长一项，四类等概率；用种子随机，回放一致。
function brawlerGrow(s, out) {
  const p = s.player;
  const type = BRAWLER_TYPES[Math.floor(rand(s) * BRAWLER_TYPES.length)];
  if (type === 'hp') { p.maxHp += BRAWLER_HP; p.hp = Math.min(p.maxHp, p.hp + BRAWLER_HP); }
  else if (type === 'def') p.def += BRAWLER_DEF;
  else if (type === 'atk') addAtk(s, BRAWLER_ATK);
  else p.killHeal += BRAWLER_HEAL;
  syncRelicMods(s);
  const n = type === 'hp' ? BRAWLER_HP : type === 'def' ? BRAWLER_DEF : type === 'atk' ? BRAWLER_ATK : BRAWLER_HEAL;
  s.stats.brawler = s.stats.brawler || { hp: 0, atk: 0, def: 0, heal: 0 };
  s.stats.brawler[type] = (s.stats.brawler[type] || 0) + n;
  say(s, 'log.brawler.' + type, { n }, 'magic');
  return ev(out, 'brawlerGrow', { stat: type, n });
}

// 击杀结算集中在一处：普攻与炸弹共用同一套经验、金币与击杀类遗物，
// 炸弹杀死的敌人不会变成「不算击杀」的黑洞。
function killMob(s, t, out, opts = {}) {
  const p = s.player, m = t.mob;
  m.hp = 0;
  t.used = true;
  if (s.forcedCombat === t.i) s.forcedCombat = -1;
  if (s.pendingCombat === t.i) s.pendingCombat = -1;
  s.stats.kills++;
  if (p.killHeal > 0) heal(s, p.killHeal, out);
  if (hasTalent(s, 'brawler') && s.stats.kills % BRAWLER_EVERY === 0) brawlerGrow(s, out);
  const xp = Math.round(m.xp * (opts.bomb && hasRelic(s, 'fuse') ? 1 + RELIC_FUSE_XP : 1))
    + ((s.levelTaken || {}).xpKill || 0);
  ev(out, 'kill', { i: t.i, mob: m, xp });
  // 升级奖励的「每击杀」收益：金币与回血在击杀瞬间结算
  const lvTaken = s.levelTaken || {};
  if (lvTaken.goldKill) addGold(s, lvTaken.goldKill, out);
  if (lvTaken.healKill) heal(s, lvTaken.healKill, out);
  if (opts.bomb && hasRelic(s, 'forge')) s.relicState.bombForge = (s.relicState.bombForge || 0) + RELIC_FORGE_GROW;
  addGold(s, Math.round((m.gold + (hasRelic(s, 'lootSack') ? RELIC_LOOT_SACK_GOLD : 0)
    + (hasRelic(s, 'bounty') ? RELIC_BOUNTY_GOLD : 0)) * (hasRelic(s, 'greedyHeart') ? RELIC_GREEDY_KILL_GOLD : 1)), out);
  gainXp(s, xp, out);
  if (hasRelic(s, 'momentum') && !s.relicState.firstKill) { s.relicState.firstKill = true; syncRelicMods(s); }
  if (hasRelic(s, 'vampiricEdge')) heal(s, 4, out);
  if (hasRelic(s, 'hunterFlask') && rand(s) < RELIC_KILL_POTION_CHANCE) {
    p.potions++;
    say(s, 'log.flask.drop', 'good');
  }
  if (hasRelic(s, 'heartEater') && s.relicState.heart < RELIC_HEART_CAP) {
    s.relicState.heart++;
    p.maxHp += RELIC_HEART_GAIN;
    p.hp = Math.min(p.maxHp, p.hp + RELIC_HEART_GAIN);
    syncRelicMods(s);
    say(s, 'log.hearteater', { gain: RELIC_HEART_GAIN, have: s.relicState.heart, cap: RELIC_HEART_CAP }, 'magic');
  }
  if (hasRelic(s, 'whetSoul') && s.relicState.whet < RELIC_WHET_CAP) {
    s.relicState.whet++;
    const gain = addAtk(s, 1);
    say(s, 'log.whet', { n: gain, have: s.relicState.whet, cap: RELIC_WHET_CAP }, 'magic');
  }
  // 召唤出来的精锐只是图腾的增援：给经验与金币，但不掉守卫钥匙、也不掉遗物，
  // 否则召唤图腾反而成了稳定的白嫖来源。
  if (t.kind === 'mini' && !t.summoned) {
    t.kind = 'chest';
    t.chest = relicChest();
    t.used = false;
    say(s, 'log.chest.drop', 'magic');
    ev(out, 'chestDrop', { i: t.i });
  }
  if (t.kind === 'elite' && !t.summoned) {
    s.hasKey = true;
    say(s, 'log.key', 'magic');
    ev(out, 'key', { i: t.i });
  }
  // 抢劫得手：剩下几件货直接进背包（不再走三选一），之后本局不会再有遗物商店
  if (Array.isArray(t.robLoot) && t.robLoot.length) {
    for (const rid of t.robLoot) if (!hasRelic(s, rid)) grantRelic(s, rid, out);
    t.robLoot = null;
  }
  if (t.lootGold) { addGold(s, t.lootGold, out); t.lootGold = 0; }
  return xp;
}

// 单次交换的预演：只算这一刀与它这一口反击，供逐击战斗使用。
export function forecastOnce(p, mob, atk = p.atk) {
  if (mob && mob.finalBoss) return heartForecastOnce(p, mob, atk);
  const deal = hitDamage(atk, mob.def) + (mob.elite || mob.boss || mob.mini ? (p.eliteAtkBonus || 0) : 0);
  const reviveHp = mob.reviveHp && !mob.revived ? mob.reviveHp : 0;
  const kill = deal >= mob.hp && !reviveHp;
  const revive = deal >= mob.hp && !!reviveHp;
  const perHit = incoming(p, mob);
  let raw = kill ? 0 : Math.max(1, Math.round(perHit * p.takeMul) - p.takeFlat);
  if (p.freeKill) raw = 0;
  const absorb = Math.min(Math.max(0, p.shield || 0), raw);
  const take = raw - absorb;
  const mobAfter = kill ? 0 : revive ? reviveHp : Math.max(1, mob.hp - deal);
  const thorns = kill ? 0 : p.thorns;
  return { deal, take, absorb, kill, revive, lethal: take >= p.hp, perHit, thorns, thornsKill: thorns > 0 && thorns >= mobAfter, mobAfter, reviveHp };
}

function afterKill(s, t, out) {
  if (t.kind === 'boss') {
    const beaten = defeatBoss(s, t, out);
    if (s.status !== 'playing') return beaten;
    tickHazards(s, beaten);
    return finish(s, beaten);
  }
  if (s.status === 'playing') tickHazards(s, out);
  return finish(s, out);
}

// 大地心脏的单次交换：击败当前这一场后，下一场满血接上；只有核心倒下才通关。
function strikeHeart(s, i, out) {
  const t = s.tiles[i], p = s.player, m = t.mob;
  const f = forecastOnce(p, m, atkOf(s));
  const forced = s.forcedCombat === i;
  // 终焉的必杀不拦：它本来就是倒计时的一部分；其余必死一击仍按普通战斗拦下。
  if (f.lethal && !f.doomLethal && !forced) {
    say(s, 'log.attack.lethal', 'bad');
    ev(out, 'blocked', { i });
    return out;
  }
  s.stats.turns++;
  ev(out, 'combat', { i, rounds: 1, take: f.take, deal: f.deal, revive: 0, heart: true });
  const applied = Math.min(f.deal, m.hp);
  m.hp = Math.max(0, m.hp - applied);
  ev(out, 'mobHurt', { i, amount: applied });
  if (f.reflect > 0) {
    say(s, 'log.heart.reflect', { n: f.reflect }, 'bad');
    hurt(s, f.reflect, out, 'reflect', i, m.id);
    if (s.status !== 'playing') return out;
  }
  if (m.hp <= 0) return heartStageDown(s, t, out, { strike: true, take: f.take });
  if (f.absorb > 0) {
    p.shield = Math.max(0, (p.shield || 0) - f.absorb);
    say(s, 'log.shield.absorb', { n: f.absorb }, 'good');
    ev(out, 'shieldAbsorb', { amount: f.absorb });
  }
  if (f.counterHp > 0) {
    hurt(s, f.counterHp, out, 'mob', i, m.id);
    if (s.status !== 'playing') return out;
  }
  if (f.counters > 0) {
    if (m.phaseId === 'tentacle') {
      loseSanity(s, HEART.tentacle.sanity, out);
      applyBurn(s, HEART.tentacle.burn);
      applyPoison(s, HEART.tentacle.poison);
      say(s, 'log.heart.tentacle', { sanity: HEART.tentacle.sanity, poison: HEART.tentacle.poison, burn: HEART.tentacle.burn }, 'bad');
      ev(out, 'status', { id: 'heartTentacle' });
    } else if (m.phaseId === 'core') {
      loseSanity(s, HEART.core.sanity, out);
      m.atk += HEART.core.grow;
      m.hp = Math.min(m.maxHp, m.hp + f.heal);
      m.doomCharge = f.doomAfter;
      say(s, 'log.heart.charge', { grow: HEART.core.grow, heal: f.heal, left: heartDoomLeft(m) }, 'bad');
      ev(out, 'bossCharge', { i, atk: m.atk, left: heartDoomLeft(m) });
      if (f.doomLethal) {
        say(s, 'log.heart.doom', 'bad');
        hurt(s, p.hp, out, 'doom', i, m.id);
        return out;
      }
    }
  }
  if (f.thorns > 0 && m.hp > 0) {
    const dmg = Math.min(f.thorns, m.hp);
    m.hp = Math.max(0, m.hp - dmg);
    ev(out, 'mobHurt', { i, amount: dmg });
    say(s, 'log.strike.thorns', { n: dmg }, 'magic');
    if (m.hp <= 0) return heartStageDown(s, t, out, { strike: true, take: f.take });
  }
  return finish(s, out);
}

// 逐击结算：你砍一刀，它若还活着就还手一次；击杀不挨反击，反震跟着还手触发。
// 整场结算仍走 attack()，供模拟与测试使用。
export function strike(s, i) {
  const out = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || !t.mob || t.mob.hp <= 0) return out;
  const p = s.player, m = t.mob;
  tickStatuses(s, out);
  if (s.status !== 'playing') return out;
  if (m.finalBoss) return strikeHeart(s, i, out);
  const f = forecastOnce(p, m, atkOf(s));
  const forced = s.forcedCombat === i;
  // 普通遭遇不会被一击必死拖下水；偷袭战无路可退，只能硬吃。
  if (f.lethal && !forced) { say(s, 'log.attack.lethal', 'bad'); ev(out, 'blocked', { i }); return out; }
  s.stats.turns++;
  ev(out, 'combat', { i, rounds: 1, take: f.take, deal: f.deal, revive: f.reviveHp });

  const before = m.hp;
  m.hp = Math.max(0, m.hp - f.deal);
  ev(out, 'mobHurt', { i, amount: Math.min(f.deal, before) });
  if (m.hp <= 0) {
    // 墓园的第二管血：这一刀只打空第一管，它站起来后仍然会还手。
    if (m.reviveHp && !m.revived) {
      m.revived = true;
      m.hp = m.reviveHp;
      say(s, 'log.revive', { mob: ref('mob.' + m.id + '.name'), hp: m.reviveHp }, 'bad');
      ev(out, 'revive', { i, hp: m.reviveHp });
    } else {
      const xp = killMob(s, t, out);
      say(s, 'log.kill.strike', { mob: ref('mob.' + m.id + '.name'), xp }, 'good');
      return afterKill(s, t, out);
    }
  }

  if (f.absorb > 0) {
    p.shield = Math.max(0, (p.shield || 0) - f.absorb);
    say(s, 'log.shield.absorb', { n: f.absorb }, 'good');
    ev(out, 'shieldAbsorb', { amount: f.absorb });
  }
  if (f.take > 0) {
    hurt(s, f.take, out, 'mob', i, m.id);
    if (s.status !== 'playing') return out;
    loseSanity(s, 1, out);
  }
  applyMobDebuff(s, m, out);
  if (f.thorns > 0 && m.hp > 0) {
    const had = m.hp;
    m.hp = Math.max(0, m.hp - f.thorns);
    ev(out, 'mobHurt', { i, amount: Math.min(f.thorns, had) });
    say(s, 'log.strike.thorns', { n: Math.min(f.thorns, had) }, 'magic');
    if (m.hp <= 0) {
      const xp = killMob(s, t, out);
      say(s, 'log.kill.strike', { mob: ref('mob.' + m.id + '.name'), xp }, 'good');
      return afterKill(s, t, out);
    }
  }
  return finish(s, out);
}

// 整场 attack() 只用于测试与模拟；逐击 UI 走 strikeHeart。这里按整场预演的胜负落终态。
function attackHeart(s, t, out) {
  const p = s.player, m = t.mob;
  const f = forecast(p, m, atkOf(s));
  const forced = s.forcedCombat === t.i;
  s.pendingCombat = -1;
  if (f.lethal && !forced) {
    say(s, 'log.attack.lethal', 'bad');
    ev(out, 'blocked', { i: t.i });
    return out;
  }
  s.stats.turns++;
  ev(out, 'combat', { i: t.i, rounds: f.rounds, take: f.take, deal: f.deal, revive: 0, heart: true });
  if (f.lethal) {
    hurt(s, p.hp, out, f.doomLethal ? 'doom' : 'mob', t.i, m.id);
    return out;
  }
  if (f.absorb > 0) {
    p.shield = Math.max(0, (p.shield || 0) - f.absorb);
    say(s, 'log.shield.absorb', { n: f.absorb }, 'good');
    ev(out, 'shieldAbsorb', { amount: f.absorb });
  }
  if (f.take > 0) {
    hurt(s, f.take, out, 'mob', t.i, m.id);
    if (s.status !== 'playing') return out;
  }
  m.hp = 0;
  return heartStageDown(s, t, out, { rounds: f.rounds, take: f.take });
}

export function attack(s, i) {
  const out = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || !t.mob || t.mob.hp <= 0) return out;
  const p = s.player;
  tickStatuses(s, out);
  if (s.status !== 'playing') return out;
  if (t.mob.finalBoss) return attackHeart(s, t, out);
  const f = forecast(p, t.mob, atkOf(s));
  const forced = s.forcedCombat === i;
  s.pendingCombat = -1;
  // 普通遭遇会被必死预演拦下；偷袭战无路可退，硬拼就按必死结算
  if (f.lethal && !forced) { say(s, 'log.attack.lethal', 'bad'); ev(out, 'blocked', { i }); return out; }
  s.stats.turns++;
  ev(out, 'combat', { i, rounds: f.rounds, take: f.take, deal: f.deal, revive: f.reviveHp });
  if (f.absorb > 0) {
    p.shield = Math.max(0, (p.shield || 0) - f.absorb);
    say(s, 'log.shield.absorb', { n: f.absorb }, 'good');
    ev(out, 'shieldAbsorb', { amount: f.absorb });
  }
  if (f.take > 0) hurt(s, f.take, out, 'mob', i, t.mob.id);
  if (s.status !== 'playing') return out;
  if (f.take > 0) loseSanity(s, 1, out);
  if (f.counters > 0) applyMobDebuff(s, t.mob, out);
  // 墓园：预演已把第二管血算进回合与反击，这里只补一条叙事与动画，奖励仍然只结一次。
  if (t.mob.reviveHp && !t.mob.revived) {
    t.mob.revived = true;
    say(s, 'log.revive', { mob: ref('mob.' + t.mob.id + '.name'), hp: t.mob.reviveHp }, 'bad');
    ev(out, 'revive', { i, hp: t.mob.reviveHp });
  }
  const xp = killMob(s, t, out);
  say(s, 'log.kill', { mob: ref('mob.' + t.mob.id + '.name'), rounds: f.rounds, take: f.take, xp }, 'good');
  return afterKill(s, t, out);
}

export function closePending(s) {
  s.pendingCombat = -1;
  s.pendingAltar = -1;
  s.pendingDoor = -1;
  s.pendingEvent = -1;
  s.pendingWheel = -1;
  s.pendingSacrifice = -1;
  s.pendingHut = -1;
  s.pendingLibrary = -1;
  s.pendingCrack = -1;
  return [];
}

// 大地之门：回到 5 层之前补资源。它不给下楼奖励，只是把玩家送回一段已经走过的路。
export function useDoor(s, i) {
  const out = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || t.kind !== 'door' || t.used) return out;
  if (s.doorUsed) { say(s, 'log.door.used', 'warn'); return out; }
  t.used = true;
  s.doorUsed = true;
  s.pendingDoor = -1;
  s.floor = doorTarget(s);
  buildFloor(s);
  say(s, 'log.door.go', { n: s.floor, name: ref('chapter.' + actOf(s.floor)) }, 'magic');
  ev(out, 'doorUse', { floor: s.floor });
  brewPotion(s, out);
  return out;
}

export function usePotion(s) {
  const out = [];
  if (s.status !== 'playing') return out;
  const p = s.player;
  if (p.potions <= 0) { say(s, 'log.no.potion', 'warn'); return out; }
  if (p.hp >= p.maxHp) { say(s, 'log.hp.full', 'warn'); return out; }
  p.potions--;
  const healer = hasTalent(s, 'healer');
  if (healer) {
    p.maxHp += HEALER_POTION_MAXHP;
    syncRelicMods(s);
  }
  const pct = hasRelic(s, 'ironStomach') ? 0.38 : BAL.potionPct;
  const flat = (healer ? HEALER_POTION_HEAL : 0) + (hasRelic(s, 'richBrew') ? RELIC_POTION_FLAT : 0);
  const amount = heal(s, Math.ceil(p.maxHp * pct) + flat, out);
  if (healer) say(s, 'log.potion.healer', { n: amount, hp: HEALER_POTION_MAXHP }, 'good');
  else say(s, 'log.potion', { n: amount }, 'good');
  return out;
}

export function buy(s, id) {
  const out = [];
  if (s.status !== 'playing') return out;
  const item = SHOP.find((x) => x.id === id);
  if (!item) return out;
  if (id === 'pouch' && flagBonusLeft(s) <= 0) { say(s, 'log.flag.cap', { n: FLAG_BONUS_CAP }, 'warn'); ev(out, 'deny'); return out; }
  // 永久属性限量：小数值下无上限刷"攻击 +1"会直接把面板刷穿
  const SHOP_LIMIT = { whet: 3, plate: 2, elixir: 4 };
  if (SHOP_LIMIT[id] && (s.bought[id] || 0) >= SHOP_LIMIT[id]) { say(s, 'log.no.stock', 'warn'); ev(out, 'deny'); return out; }
  const price = shopPrice(s, id);
  if (s.player.gold < price) { say(s, 'log.no.gold', 'warn'); ev(out, 'deny'); return out; }
  s.player.gold -= price;
  s.bought[id] = (s.bought[id] || 0) + 1;
  syncRelicMods(s);
  const p = s.player;
  if (id === 'potion') p.potions++;
  if (id === 'whet') addAtk(s, BAL.shopWhet);
  if (id === 'plate') p.def += 1;
  if (id === 'elixir') { p.maxHp += SHOP_ELIXIR_HP; heal(s, SHOP_ELIXIR_HP, out); syncRelicMods(s); }
  if (id === 'pouch') s.flagBonus += 1;
  if (id === 'shield') {
    const g = gainShield(s, shieldGain(s), out);
    say(s, 'log.shield.gain', { n: g }, 'good');
  }
  if (id === 'antidote') {
    if (p.poison) { p.poison = null; say(s, 'log.antidote.cure', 'good'); }
    else { p.antidotes = (p.antidotes || 0) + 1; say(s, 'log.antidote.store', 'good'); }
  }
  if (id === 'scroll') p.scrolls++;
  if (id === 'bomb') p.bombs++;
  say(s, 'log.buy', { item: ref('shop.' + item.id + '.name'), price }, 'good');
  ev(out, 'buy', { id, price });
  return out;
}

// 事件格购买：校验类别与库存。消耗品/神龛走 buy()（固定价）；遗物按亮出的那件品级计价。
// 成交后扣库存，整格买空即标记 used；下一层的新事件格才补满库存。
export function eventBuy(s, i, id, choice) {
  const out = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || t.used || !SHOP_KINDS.includes(t.kind) || !EVENT_ITEMS[t.kind]) { ev(out, 'deny'); return out; }
  if (t.robbery) { say(s, 'log.shop.robbery.blocked', 'warn'); ev(out, 'deny'); return out; }
  if (!EVENT_ITEMS[t.kind].includes(id)) { say(s, 'log.event.wrong', 'warn'); ev(out, 'deny'); return out; }
  if ((t.stock[id] || 0) <= 0) { say(s, 'log.event.soldout', 'warn'); ev(out, 'deny'); return out; }
  if (id === 'relic') return buyRelicOffer(s, t, out, choice);
  const res = buy(s, id);
  if (res.some((e) => e.type === 'buy')) {
    t.stock[id] -= 1;
    if (EVENT_ITEMS[t.kind].every((x) => (t.stock[x] || 0) <= 0)) t.used = true;
  }
  return res;
}

// 抢劫：把整间遗物铺变成一场无法回避的战斗。赢了拿走剩余货，代价是本局再没有遗物商店。
export function robShop(s, i) {
  const out = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || t.kind !== 'shopRelic' || !t.robbery || s.shopRobbed) { ev(out, 'deny'); return out; }
  s.shopRobbed = true;
  loseSanity(s, 5, out);
  t.robbery = false;
  t.robLoot = Array.isArray(t.relicOffer) ? t.relicOffer.slice() : [];
  t.relicOffer = [];
  t.stock.relic = 0;
  t.used = true;
  t.kind = 'monster';
  t.revealed = true;
  t.shopkeeper = true;
  const m = makeMob(s, s.floor, DIFFICULTIES[s.difficulty], 'elite');
  m.id = 'shopkeeper';
  m.burn = 0; m.poison = 0;
  m.hp = m.maxHp = Math.max(1, Math.round(m.maxHp * 1.3));
  m.gold = 0;
  m.elite = true;
  t.mob = m;
  s.pendingCombat = i;
  s.forcedCombat = i;
  say(s, 'log.shop.robbery.start', 'bad');
  ev(out, 'robbery', { i });
  return out;
}

// 遗物商店摆出三件（t.relicOffer），点选哪件就按那件品级 100/150/200 计价；
// 纯商店模式：金币够就能买，买走从货架移除，三件买空熄灭，下一层补货（遗物不重复）。
function buyRelicOffer(s, t, out, rid) {
  const offers = Array.isArray(t.relicOffer) ? t.relicOffer : [];
  const r = rid && offers.includes(rid) ? relicById(rid) : null;
  if (!r || hasRelic(s, rid) || flagRelicNeed(r) > flagBonusLeft(s)) { say(s, 'log.relic.soldout', 'warn'); ev(out, 'deny'); return out; }
  const price = relicPrice(s, r.rarity);
  if (s.player.gold < price) {
    // 连续点 10 次买不起的货，店主会先动手——抢劫的入口只在这里打开
    t.deny = (t.deny || 0) + 1;
    if (t.deny >= 10 && !t.robbery) {
      t.robbery = true;
      say(s, 'log.shop.robbery.ready', 'bad');
      ev(out, 'robberyReady', { i: t.i });
    }
    say(s, 'log.no.gold', 'warn');
    ev(out, 'deny');
    return out;
  }
  t.deny = 0;
  s.player.gold -= price;
  s.bought.relic = (s.bought.relic || 0) + 1;
  t.relicOffer = offers.filter((x) => x !== rid);
  t.stock.relic = t.relicOffer.length;
  if (t.stock.relic <= 0) t.used = true;
  say(s, 'log.buy', { item: ref('relic.' + rid + '.name'), price }, 'good');
  ev(out, 'buy', { id: 'relic', price });
  grantRelic(s, rid, out);
  return out;
}

export const ALTAR_GREED_GOLD = 45;
export const ALTAR_OPTIONS = [
  { id: 'blood', icon: 'sword' },
  { id: 'pray', icon: 'heart' },
  { id: 'greed', icon: 'coin' },
  { id: 'banner', icon: 'flag' },
];
const ALTAR_PARAMS = {
  blood: { hp: BAL.bloodCost, atk: BAL.bloodAtk },
  pray: { pct: Math.round(BAL.prayPct * 100) },
  greed: { gold: ALTAR_GREED_GOLD },
  banner: { n: ALTAR_FLAG_BONUS, cap: FLAG_BONUS_CAP },
};
export const altarName = (o) => tr('altar.' + o.id + '.name');
export const altarDesc = (o) => tr('altar.' + o.id + '.desc', ALTAR_PARAMS[o.id]);
export const altarWhy = (id, params) => tr('altar.why.' + id, params);

export function altarChoose(s, i, choice) {
  const out = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || t.kind !== 'altar' || t.used) return out;
  const p = s.player;
  if (choice === 'blood' && p.hp <= BAL.bloodCost) { say(s, 'log.altar.no.blood', 'warn'); return out; }
  if (choice === 'greed' && p.def <= 0) { say(s, 'log.altar.no.def', 'warn'); return out; }
  // 加不满就别消耗祭坛：半截加成既浪费选择，也会让上限变成按 1 点跳的谜之数字
  if (choice === 'banner' && flagBonusLeft(s) < ALTAR_FLAG_BONUS) { say(s, 'log.altar.no.flag', { n: FLAG_BONUS_CAP }, 'warn'); return out; }
  t.used = true;
  s.pendingAltar = -1;
  if (choice === 'blood') {
    hurt(s, BAL.bloodCost, out, 'blood');
    if (s.status !== 'playing') return out;
    const gain = addAtk(s, BAL.bloodAtk);
    say(s, 'log.altar.blood', { n: gain }, 'magic');
  } else if (choice === 'pray') {
    const pct = hasRelic(s, 'altarGrace') ? 0.75 : BAL.prayPct;
    const h = heal(s, Math.ceil(p.maxHp * pct), out);
    gainSanity(s, 5, out);
    say(s, 'log.altar.pray', { n: h }, 'good');
  } else if (choice === 'banner') {
    s.flagBonus += ALTAR_FLAG_BONUS;
    say(s, 'log.altar.banner', { cap: flagCap(s) }, 'magic');
  } else {
    const got = addGold(s, ALTAR_GREED_GOLD, out);
    p.def -= 1;
    s.defDebt += 1;
    say(s, 'log.altar.greed', { gold: got }, 'magic');
  }
  ev(out, 'altarUsed', { i, choice });
  return out;
}

export function canDescend(s) {
  if (s.status !== 'playing' || !s.stairsFound) return false;
  // Boss 层的封印由龙王本尊镇着，不需要钥匙；其余层照旧要钥匙守卫的锈蚀钥匙
  if (isBossFloor(s.floor)) return s.bossDown;
  return s.floor === 1 || s.hasKey;
}

// 下楼前的「你还有事没办」清单：只统计真的会错过的内容
//   items：已翻开、还没拿的宝箱/消耗品/祭坛/敌人掉落
//   mobs ：还活着的敌人（HUD 本来就显示剩余威胁数，不算泄密）
// 商店/神龛这类建筑不参与判定：每层都提醒一次太烦
export function floorLeftovers(s) {
  const tiles = s.tiles || [];
  const items = tiles.filter((t) => t.revealed && !t.used
    && (t.kind === 'chest' || t.kind === 'potion' || t.kind === 'bomb'
      || t.kind === 'scroll' || t.kind === 'altar' || t.relicDrop)).length;
  const mobs = tiles.filter((t) => t.mob && t.mob.hp > 0).length;
  return { items, mobs, total: items + mobs };
}

export function tryDescend(s) {
  const out = [];
  if (s.status !== 'playing') return out;
  if (!s.stairsFound) { say(s, 'log.no.stairs', 'warn'); return out; }
  if (isBossFloor(s.floor) && !s.bossDown) { say(s, 'log.stairs.boss', 'warn'); ev(out, 'locked', { boss: true }); return out; }
  if (!isBossFloor(s.floor) && s.floor > 1 && !s.hasKey) { say(s, 'log.stairs.locked', 'warn'); ev(out, 'locked'); return out; }
  // 30/40 层首领倒下后，阶梯会先把「收手 / 继续」摆出来；P1 暂不要求钥匙。
  if (isBossFloor(s.floor) && (s.floor === 30 || s.floor === 40) && s.bossDown) {
    if (!s.endingAck) {
      s.endingFloor = s.floor;
      ev(out, 'endingOffer', { floor: s.floor });
      return out;
    }
    s.endingAck = false;
  }
  // 跨区必须先定主题：这是整局仅有的两次路线选择，不能在没选的默认值上继续往下走。
  const next = s.floor + 1;
  const nextAct = actOf(next);
  if (nextAct > actOf(s.floor) && nextAct <= THEMED_ACTS && !themeAt(s, next)) {
    s.pendingTheme = nextAct;
    s.themeChoices = themePairFor(s, nextAct);
    say(s, 'log.theme.required', 'warn');
    ev(out, 'themeRequired', { act: nextAct, choices: s.themeChoices.slice() });
    return out;
  }
  // 利息按下楼那一刻手里的金币结算，不滚入本层的通关奖励
  if (hasRelic(s, 'usury')) {
    const interest = Math.floor(s.player.gold * RELIC_INTEREST_RATE);
    if (interest > 0) {
      addGold(s, interest, out);
      say(s, 'log.usury', { n: interest }, 'good');
    }
  }
  const bonus = addGold(s, (10 + s.floor * 3) * (hasRelic(s, 'prospector') ? 2 : 1)
    + (hasRelic(s, 'deed') ? RELIC_DEED_GOLD : 0), out);
  // 升级奖励里选过「每层」类加成时，下楼这一刻结算
  const lv = s.levelTaken || {};
  if (lv.gold) say(s, 'log.level.gold', { n: addGold(s, lv.gold, out) }, 'good');
  if (lv.heal) {
    const h = heal(s, lv.heal, out);
    if (h) say(s, 'log.level.heal', { n: h }, 'good');
  }
  if (lv.atkFloor) say(s, 'log.level.atk', { n: addAtk(s, lv.atkFloor) }, 'good');
  if (lv.defFloor) {
    s.player.def += lv.defFloor;
    say(s, 'log.level.def', { n: lv.defFloor }, 'good');
  }
  if (lv.xpFloor) {
    gainXp(s, lv.xpFloor, out);
    say(s, 'log.level.xp', { n: lv.xpFloor }, 'good');
  }
  heal(s, Math.ceil(s.player.maxHp * BAL.descendPct), out);
  if (hasRelic(s, 'rations')) {
    const h = heal(s, Math.ceil(s.player.maxHp * RELIC_RATION_HEAL), out);
    say(s, 'log.rations', { hp: h }, 'good');
  }
  if (hasRelic(s, 'bannerLord')) {
    const correct = s.solvedFlags + s.tiles.filter((t) => t.flagged && !t.revealed && isThreat(t)).length;
    if (correct) {
      const h = heal(s, Math.min(RELIC_BANNER_CAP, correct * 2), out);
      say(s, 'log.bannerlord', { n: correct, hp: h }, 'good');
    }
  }
  if (hasRelic(s, 'alchemist') && s.floor % 2 === 0) { s.player.potions++; say(s, 'log.alchemist', 'good'); ev(out, 'item', { item: 'potion' }); }
  if (hasRelic(s, 'bombBag')) { s.player.bombs++; say(s, 'log.bombBag', 'good'); ev(out, 'item', { item: 'bomb' }); }
  if (hasRelic(s, 'strataOath')) {
    s.player.def += STRATA_DEF;
    s.player.maxHp += STRATA_HP;
    heal(s, STRATA_HP, out);
    syncRelicMods(s);
    say(s, 'log.strata', { def: STRATA_DEF, hp: STRATA_HP }, 'magic');
  }
  s.floor++;
  loseSanity(s, 1, out);
  if (s.bookChapter && s.status === 'playing') {
    loseSanity(s, 2, out);
    say(s, 'log.book.drain', 'bad');
  }
  if (s.status !== 'playing') return out;
  if (hasRelic(s, 'rosary')) gainSanity(s, 4, out);
  tickStatuses(s, out);
  if (s.status !== 'playing') return out;
  buildFloor(s);
  const page = rollLogPage(s);
  if (page) {
    s.logFound = (s.logFound || []).concat(page);
    say(s, 'log.page.found', {}, 'magic');
    ev(out, 'logPage', { id: page });
  }
  say(s, 'log.descend', { n: s.floor, name: ref('chapter.' + actOf(s.floor)), gold: bonus }, 'magic');
  ev(out, 'descend', { floor: s.floor });
  brewPotion(s, out);
  return out;
}

function defeatBoss(s, t, out) {
  if (isFinalFloor(s.floor)) return out.concat(winRun(s, 'perfect'));
  s.bossDown = true;
  say(s, 'log.boss.down', { mob: ref('mob.' + t.mob.id + '.name') }, 'good');
  ev(out, 'bossDown', { floor: s.floor });
  if (s.floor === 20 && !s.keyTooth) {
    s.keyTooth = true;
    say(s, 'log.key.tooth', 'magic');
    ev(out, 'keyPart', { part: 'tooth' });
  }
  // 关底 Boss 掉宝箱
  t.kind = 'chest';
  t.chest = relicChest();
  t.used = false;
  say(s, 'log.chest.drop', 'magic');
  ev(out, 'chestDrop', { i: t.i });
  // 击破第 10 / 20 层的 Boss 后，下一区的主题摆上来让玩家自己选。
  const act = actOf(s.floor);
  if (act < THEMED_ACTS && s.floor % BOSS_EVERY === 0) {
    s.pendingTheme = act + 1;
    s.themeChoices = themePairFor(s, act + 1);
    say(s, 'log.theme.offer', 'magic');
    ev(out, 'themeOffer', { act: act + 1, choices: s.themeChoices.slice() });
  }
  return out;
}

// 主题二选一。选择立刻写入下一区，真正的换区发生在下楼那一刻。
export function chooseTheme(s, id) {
  const out = [];
  if (s.status !== 'playing' || !s.themeChoices || !s.themeChoices.includes(id)) return out;
  const act = s.pendingTheme;
  if (act < 2 || act > THEMED_ACTS) return out;
  s.actThemes[act] = id;
  s.themeChoices = null;
  s.pendingTheme = 0;
  say(s, 'log.theme.pick', { name: ref('theme.' + id + '.name'), desc: ref('theme.' + id + '.desc') }, 'magic');
  ev(out, 'themePick', { id, act });
  return out;
}

function winRun(s, ending = 'perfect') {
  s.status = 'won';
  s.ending = ending;
  s.endingFloor = 0;
  say(s, 'log.win', 'good');
  return ev([], 'win', { floor: s.floor, ending });
}

// 30/40 层阶梯的选择：收手进入普通/深入结局，继续则真正下行。
export function chooseEnding(s, choice) {
  const out = [];
  if (s.status !== 'playing' || (s.endingFloor !== 30 && s.endingFloor !== 40)) return out;
  const floor = s.endingFloor;
  s.endingFloor = 0;
  if (choice === 'leave') return out.concat(winRun(s, floor === 30 ? 'normal' : 'deep'));
  if (choice !== 'continue') return out;
  if (floor === 30) {
    if (!s.keyTooth || !s.keyHandle) {
      say(s, 'log.key.missing', 'warn');
      ev(out, 'deny');
      return out;
    }
    s.keyTooth = false;
    s.keyHandle = false;
    s.keyGateOpened = true;
    say(s, 'log.key.open', 'magic');
    ev(out, 'keyOpen');
  }
  if (floor === 40 && !s.crackAccepted) {
    say(s, 'log.cave.missing', 'warn');
    ev(out, 'deny');
    return out;
  }
  s.endingAck = true;
  return out.concat(tryDescend(s));
}

// ---------- 遗物抽取 ----------
export const hasRelic = (s, id) => s.relics.includes(id);

// 战斗修正全部落在 player 上，forecast 因此无需知道遗物系统的存在，
// 预演与结算读到的永远是同一份数字。
export function syncRelicMods(s) {
  const p = s.player;
  p.takeMul = hasRelic(s, 'glassCannon') ? 2 : 1;
  p.takeFlat = (hasRelic(s, 'spikedMail') ? RELIC_PADDED_REDUCE : 0)
    + (hasRelic(s, 'bonePlate') ? Math.min(RELIC_PLATE_CAP, Math.floor(p.maxHp / RELIC_PLATE_STEP)) : 0);
  p.eliteAtkBonus = hasRelic(s, 'guardianBane') ? RELIC_ELITE_DMG : 0;
  p.ambushMul = hasRelic(s, 'steadyNerve') ? RELIC_AMBUSH_HALF : 1;
  // 龙鳞护符按派生字段写回防御：老存档加载时也能补上，重复同步不会叠加
  const wardWant = hasRelic(s, 'dragonWard') ? RELIC_WARD_DEF : 0;
  p.def += wardWant - (p.wardBonus || 0);
  p.wardBonus = wardWant;
  p.freeKill = hasRelic(s, 'momentum') && !s.relicState.firstKill;
  p.thorns = (hasRelic(s, 'recoilMail') ? RELIC_RECOIL : 0) + (hasRelic(s, 'thornMail') ? RELIC_THORN_MAIL : 0);
  // 血气方刚是派生值：按 maxHp 重算目标加成，只写回差额，重复同步才不会越叠越多
  // 小数值下派生攻击必须封顶，否则血上限/金币一涨就是几十点攻击
  const want = hasRelic(s, 'vigor') ? Math.min(RELIC_VIGOR_CAP, Math.floor(p.maxHp / RELIC_VIGOR_STEP)) : 0;
  p.atk += want - p.atkBonus;
  p.atkBonus = want;
  // 点金手同理：金币随时会被花掉，按当前持有量重算差额，花掉就收回加成。
  // 派生攻防不进 addAtk：它们会随金币/血上限回落，反复涨落不该白赚角斗士的 +1。
  const goldWant = hasRelic(s, 'midas') ? Math.min(RELIC_MIDAS_CAP, Math.floor(p.gold / RELIC_MIDAS_STEP)) : 0;
  const goldDiff = goldWant - (p.goldBonus || 0);
  p.atk += goldDiff;
  p.def += goldDiff;
  p.goldBonus = goldWant;
}

function flagRelicNeed(r) {
  if (r.id === 'pennant') return RELIC_PENNANT_FLAGS;
  if (r.id === 'bannerBearer') return RELIC_FLAG_BONUS;
  return 0;
}
// 加不满的旗子遗物不进池子：拿到手却只加一点，和直接扣掉一次三选一没区别
export function relicPool(s) {
  return RELICS.filter((r) => !hasRelic(s, r.id) && flagRelicNeed(r) <= flagBonusLeft(s));
}

function takeWeighted(s, pool, weights) {
  // 先按稀有度掷一次档位，再在档内等概率取件：
  // 这样增减同档遗物只影响同类内部出场率，不会把整体稀有度曲线带偏。
  const tiers = ['common', 'rare', 'epic'].filter((r) => pool.some((x) => x.rarity === r));
  const ws = tiers.map((r) => weights[r]);
  const total = ws.reduce((a, b) => a + b, 0);
  let x = rand(s) * total, k = 0;
  while (k < tiers.length - 1 && x >= ws[k]) { x -= ws[k]; k++; }
  const cand = pool.filter((r) => r.rarity === tiers[k]);
  return pool.splice(pool.indexOf(cand[Math.floor(rand(s) * cand.length)]), 1)[0];
}

function rollRelicChoices(s, exclude = []) {
  const all = relicPool(s);
  const fresh = all.filter((r) => !exclude.includes(r.id));
  const pool = fresh.length >= RELIC_DRAW_COUNT ? fresh : all;
  const weights = relicRarityWeights(s.floor);
  const out = [];
  while (out.length < RELIC_DRAW_COUNT && pool.length) out.push(takeWeighted(s, pool, weights).id);
  return out;
}

export function offerRelics(s, out) {
  const ids = rollRelicChoices(s);
  if (!ids.length) return out;
  s.relicChoices = ids;
  s.relicReroll = 0;
  say(s, 'log.relic.offer', 'magic');
  return ev(out, 'relicOffer', { ids });
}

// 不满意这批就去当铺重掷：每批从 5 金币起，重掷一次涨 5，典当票再减 5。
export const relicRerollCost = (s) =>
  Math.max(0, RELIC_REROLL_BASE + RELIC_REROLL_STEP * (s.relicReroll || 0)
    - (hasRelic(s, 'pawnTicket') ? RELIC_REROLL_DISCOUNT : 0));

export function rerollRelics(s) {
  const out = [];
  if (s.status !== 'playing' || !s.relicChoices) return out;
  const cost = relicRerollCost(s);
  if (s.player.gold < cost) { say(s, 'log.no.gold', 'warn'); return ev(out, 'deny'); }
  s.player.gold -= cost;
  syncRelicMods(s);
  s.relicReroll = (s.relicReroll || 0) + 1;
  const prev = s.relicChoices;
  s.relicChoices = rollRelicChoices(s, prev);
  return ev(out, 'reroll', { cost });
}

export function chooseRelic(s, id) {
  const out = [];
  if (s.status !== 'playing' || !s.relicChoices || !s.relicChoices.includes(id)) return out;
  // 三选一开出后才把上限买满的极端情况：拒绝而不是白扣一件遗物
  const r = relicById(id);
  if (r && flagRelicNeed(r) > flagBonusLeft(s)) { say(s, 'log.relic.flag.cap', { n: FLAG_BONUS_CAP }, 'warn'); return out; }
  s.relicChoices = null;
  return grantRelic(s, id, out);
}

function grantRelic(s, id, out) {
  const p = s.player;
  s.relics.push(id);
  if (id === 'bloodPact') { addAtk(s, 4); p.maxHp = Math.max(8, p.maxHp - 8); p.hp = Math.min(p.hp, p.maxHp); }
  if (id === 'glassCannon') addAtk(s, 3);
  if (id === 'warPaint') { addAtk(s, RELIC_PAINT_ATK); p.maxHp = Math.max(8, p.maxHp - RELIC_PAINT_HP); p.hp = Math.min(p.hp, p.maxHp); }
  if (id === 'whetstone') addAtk(s, RELIC_WHETSTONE_ATK);
  if (id === 'ribguard') p.def += RELIC_RIB_DEF;
  if (id === 'bloodSac') { p.maxHp += RELIC_BLOOD_SAC_HP; p.hp = Math.min(p.maxHp, p.hp + RELIC_BLOOD_SAC_HP); }
  if (id === 'pennant') s.flagBonus = Math.min(FLAG_BONUS_CAP, s.flagBonus + RELIC_PENNANT_FLAGS);
  if (id === 'vow') {
    p.maxHp += RELIC_VOW_HP;
    p.hp = Math.min(p.maxHp, p.hp + RELIC_VOW_HP);
    p.def += RELIC_VOW_DEF;
    p.atk = Math.max(1, p.atk - RELIC_VOW_ATK);
  }
  if (id === 'carefulStep') s.relicState.trapWard = RELIC_WARD_CHARGES;
  if (id === 'bannerBearer') s.flagBonus = Math.min(FLAG_BONUS_CAP, s.flagBonus + RELIC_FLAG_BONUS);
  if (id === 'bombCache') {
    p.bombs += RELIC_BOMB_CACHE;
    say(s, 'log.bombCache', { n: RELIC_BOMB_CACHE }, 'good');
  }
  syncRelicMods(s);
  const r = relicById(id);
  say(s, 'log.relic.gain', { name: ref('relic.' + r.id + '.name'), desc: ref('relic.' + r.id + '.desc', RELIC_PARAMS[r.id]) }, 'magic');
  return ev(out, 'relicGain', { id });
}

// ---------- persistence ----------
export function serialize(s) { return JSON.stringify(s); }
export function deserialize(text) {
  try {
    const s = JSON.parse(text);
    if (!s || s.v !== SAVE_VERSION || !Array.isArray(s.tiles) || s.tiles.length !== SIZE) return null;
    if (!DIFFICULTIES[s.difficulty] || !s.player) return null;
    // 升级奖励字段是后加的：老存档补默认值即可，不必整体作废。
    // 存档在本地，可能被手改，选项与累计值都按白名单重建，别把脏数据带进面板。
    const validChoice = (id) => {
      if (typeof id !== 'string') return false;
      const [stat, rarity] = id.split(':');
      return !!levelStat(stat) && ['common', 'rare', 'epic'].includes(rarity);
    };
    s.logFound = Array.isArray(s.logFound) ? s.logFound.filter((id) => LOG_PAGES.some((p) => p.id === id)) : [];
    s.levelChoices = Array.isArray(s.levelChoices) ? s.levelChoices.filter(validChoice) : null;
    if (!s.levelChoices || !s.levelChoices.length) s.levelChoices = null;
    s.levelOffers = Number.isFinite(s.levelOffers) ? Math.max(0, s.levelOffers) : 0;
    s.levelReroll = Number.isFinite(s.levelReroll) ? Math.max(0, s.levelReroll) : 0;
    const taken = s.levelTaken && typeof s.levelTaken === 'object' ? s.levelTaken : {};
    s.levelTaken = {};
    for (const st of LEVEL_STATS) {
      const n = Math.max(0, Math.floor(taken[st.id] || 0));
      if (n) s.levelTaken[st.id] = n;
    }
    // 天赋同样是后加字段：老存档没有就当作无天赋继续玩，不整档作废。
    s.talent = talentById(s.talent) ? s.talent : null;
    s.talentPending = !!s.talentPending && !s.talent;
    s.player.killHeal = Number.isFinite(s.player.killHeal) ? Math.max(0, s.player.killHeal) : 0;
    // 存档在本地，可能被手改、也可能跨版本残留：后续代码会直接把这些字段当数组/对象用，
    // 缺一个（或类型错）就会在下一层 buy() / tapTile() 里抛异常——玩家看到的是界面卡死。
    // 所以这里一律按白名单重建，而不是「有就用」。
    s.relics = Array.isArray(s.relics) ? [...new Set(s.relics.filter((id) => relicById(id)))] : [];
    s.relicChoices = Array.isArray(s.relicChoices) ? s.relicChoices.filter((id) => relicById(id)) : null;
    if (!s.relicChoices || !s.relicChoices.length) s.relicChoices = null;
    s.relicReroll = Number.isFinite(s.relicReroll) ? Math.max(0, s.relicReroll) : 0;
    const rs = s.relicState && typeof s.relicState === 'object' ? s.relicState : {};
    s.relicState = {
      whet: Math.max(0, Math.floor(rs.whet || 0)),
      firstKill: !!rs.firstKill,
      trapWard: Math.max(0, Math.floor(rs.trapWard || 0)),
      survey: Math.max(0, Math.floor(rs.survey || 0)),
      heart: Math.max(0, Math.floor(rs.heart || 0)),
      bombForge: Math.max(0, Math.floor(rs.bombForge || 0)),
    };
    s.bought = s.bought && typeof s.bought === 'object' ? s.bought : {};
    s.log = Array.isArray(s.log) ? s.log.filter((e) => e && typeof e.k === 'string') : [];
    s.logId = Number.isFinite(s.logId) ? Math.max(0, s.logId) : s.log.length;
    s.mode = ['explore', 'flag', 'bomb', 'scroll'].includes(s.mode) ? s.mode : 'explore';
    s.flags = Number.isFinite(s.flags) ? Math.max(0, Math.floor(s.flags)) : 0;
    s.flagBonus = Number.isFinite(s.flagBonus) ? Math.min(FLAG_BONUS_CAP, Math.max(0, Math.floor(s.flagBonus))) : 0;
    s.stairsIndex = Number.isFinite(s.stairsIndex) ? s.stairsIndex : -1;
    s.solvedFlags = Number.isFinite(s.solvedFlags) ? Math.max(0, Math.floor(s.solvedFlags)) : 0;
    s.defDebt = Number.isFinite(s.defDebt) ? Math.max(0, Math.floor(s.defDebt)) : 0;
    // 面板数值同样要能兜住：NaN/负数会让 HUD 与战斗预演一起算错
    const pd = DIFFICULTIES[s.difficulty];
    const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);
    s.player.maxHp = Math.max(1, Math.floor(num(s.player.maxHp, pd.hp)));
    s.player.hp = Math.min(s.player.maxHp, Math.max(0, Math.floor(num(s.player.hp, s.player.maxHp))));
    s.player.def = Math.max(0, Math.floor(num(s.player.def, 1)));
    s.player.atk = Math.max(1, Math.floor(num(s.player.atk, 2)));
    s.player.shield = Math.min(SHIELD_CAP, Math.max(0, Math.floor(num(s.player.shield, 0))));
    s.player.sanity = Math.min(SANITY_MAX, Math.max(0, num(s.player.sanity, SANITY_START)));
    const stObj = (v) => (v && typeof v === 'object' ? v : null);
    const b = stObj(s.player.burn);
    s.player.burn = b && b.turns > 0 ? { turns: Math.min(10, Math.max(0, Math.floor(b.turns))), dmg: Math.max(1, Math.floor(b.dmg || 1)) } : null;
    const po = stObj(s.player.poison);
    s.player.poison = po && po.turns > 0 ? { turns: Math.min(10, Math.max(0, Math.floor(po.turns))), dmg: Math.max(1, Math.floor(po.dmg || 1)) } : null;
    const db = stObj(s.player.defBreak);
    s.player.defBreak = db && db.turns > 0 ? { turns: Math.min(10, Math.max(0, Math.floor(db.turns))), amount: Math.min(2, Math.max(1, Math.floor(db.amount || 1))) } : null;
    s.player.focus = Math.max(0, Math.floor(num(s.player.focus, 0)));
    for (const k of ['gold', 'potions', 'bombs', 'scrolls', 'antidotes', 'magicPotions']) s.player[k] = Math.max(0, Math.floor(num(s.player[k], 0)));
    // 承伤/增伤从百分比改为具体数值：这些派生字段一律按遗物重建，
    // 老存档里的 0.75 倍承伤、0.6 倍精英承伤都已作废。龙鳞护符改成防御，按差额补上。
    const owned = s.relics;
    const relic = (id) => owned.includes(id);
    s.player.takeMul = relic('glassCannon') ? 2 : 1;
    s.player.eliteAtkBonus = relic('guardianBane') ? RELIC_ELITE_DMG : 0;
    s.player.ambushMul = relic('steadyNerve') ? RELIC_AMBUSH_HALF : 1;
    const wardWant = relic('dragonWard') ? RELIC_WARD_DEF : 0;
    s.player.def += wardWant - (Number.isFinite(s.player.wardBonus) ? s.player.wardBonus : 0);
    s.player.wardBonus = wardWant;
    syncStatus(s);
    s.stats = s.stats && typeof s.stats === 'object' ? s.stats : {};
    s.stats.chests = Number.isFinite(s.stats.chests) ? Math.max(0, s.stats.chests) : 0;
    s.stats.chestRelics = Number.isFinite(s.stats.chestRelics) ? Math.max(0, s.stats.chestRelics) : 0;
    s.stats.brawler = s.stats.brawler && typeof s.stats.brawler === 'object' ? s.stats.brawler : { hp: 0, atk: 0, def: 0, heal: 0 };
    for (const k of ['hp', 'atk', 'def', 'heal']) {
      s.stats.brawler[k] = Number.isFinite(s.stats.brawler[k]) ? Math.max(0, s.stats.brawler[k]) : 0;
    }
    // 机关字段同样是后加的：老存档补默认值，火层缺失就当没火
    s.doorUsed = !!s.doorUsed;
    s.hazardClock = Number.isFinite(s.hazardClock) ? Math.max(0, s.hazardClock) : 0;
    s.pendingDoor = Number.isFinite(s.pendingDoor) ? s.pendingDoor : -1;
    s.pendingWheel = Number.isFinite(s.pendingWheel) ? s.pendingWheel : -1;
    s.pendingHut = Number.isFinite(s.pendingHut) ? s.pendingHut : -1;
    s.pendingSacrifice = Number.isFinite(s.pendingSacrifice) ? s.pendingSacrifice : -1;
    s.wheelUsed = !!s.wheelUsed;
    s.hutUsed = !!s.hutUsed;
    s.sacrificeUsed = !!s.sacrificeUsed;
    s.shopRobbed = !!s.shopRobbed;
    s.ending = ENDING_IDS.includes(s.ending) ? s.ending : null;
    s.endingFloor = s.endingFloor === 30 || s.endingFloor === 40 ? s.endingFloor : 0;
    s.endingAck = !!s.endingAck;
    s.deathCause = typeof s.deathCause === 'string' ? s.deathCause : '';
    s.keyTooth = !!s.keyTooth;
    s.keyHandle = !!s.keyHandle;
    s.keyGateOpened = !!s.keyGateOpened;
    s.keyHandleFloor = Number.isFinite(s.keyHandleFloor) ? s.keyHandleFloor : 0;
    s.keyHandleKind = ['hut', 'sacrifice', ...REMAINS_KINDS].includes(s.keyHandleKind) ? s.keyHandleKind : '';
    s.sanityMax = Math.min(SANITY_MAX, Math.max(20, Number.isFinite(s.sanityMax) ? s.sanityMax : SANITY_MAX));
    s.player.sanity = Math.min(s.sanityMax, s.player.sanity);
    s.bookChapter = !!s.bookChapter;
    s.libraryUsed = !!s.libraryUsed;
    s.crackUsed = !!s.crackUsed;
    s.crackAccepted = !!s.crackAccepted;
    s.pendingLibrary = Number.isFinite(s.pendingLibrary) ? s.pendingLibrary : -1;
    s.pendingCrack = Number.isFinite(s.pendingCrack) ? s.pendingCrack : -1;
    s.doll = !!s.doll;
    const box = s.box && typeof s.box === 'object' ? s.box : {};
    s.box = { stage: Math.min(BOX_STAGES.length, Math.max(0, Math.floor(box.stage || 0))), done: !!box.done };
    delete s.sacrifice;
    s.pendingEvent = Number.isFinite(s.pendingEvent) ? s.pendingEvent : -1;
    s.eventSchedule = Array.isArray(s.eventSchedule)
      ? s.eventSchedule.filter((e) => e && Number.isFinite(e.floor) && EVENT_KINDS.includes(e.kind))
      : [];
    // 事件表缺失或被清洗成空时补齐到 30 层：否则从某层起就再也没有商店与神龛，
    // 而且玩家完全看不出异常。补全用确定性生成，结束后恢复随机流，不影响这一局后续的随机。
    if (new Set(s.eventSchedule.map((e) => e.floor)).size < MAX_FLOOR) {
      const kept = new Map(s.eventSchedule.map((e) => [e.floor, e.kind]));
      const rng = Number.isFinite(s.rng) ? s.rng : (Number.isFinite(s.seed) ? s.seed | 0 : 1);
      const filled = planEvents(s);
      s.rng = rng;
      s.eventSchedule = filled.map((e) => ({ floor: e.floor, kind: kept.get(e.floor) || e.kind }));
    }
    // 主题字段同样是后加的：按白名单重建，首区永远常规
    const themes = Array.isArray(s.actThemes) ? s.actThemes : [];
    s.actThemes = Array(ACTS + 1).fill(null);
    for (let a = 2; a <= THEMED_ACTS; a++) s.actThemes[a] = THEMES.includes(themes[a]) ? themes[a] : null;
    s.pendingTheme = Number.isFinite(s.pendingTheme) && s.pendingTheme >= 2 && s.pendingTheme <= THEMED_ACTS ? s.pendingTheme : 0;
    s.themeChoices = Array.isArray(s.themeChoices) ? s.themeChoices.filter((id) => THEMES.includes(id)) : null;
    if (!s.pendingTheme || !s.themeChoices || !s.themeChoices.length) s.themeChoices = null;
    for (const t of s.tiles) {
      t.fire = !!t.fire;
      t.summoned = !!t.summoned;
      if (SHOP_KINDS.includes(t.kind) && (!t.stock || typeof t.stock !== 'object')) t.stock = { ...EVENT_STOCK[t.kind] };
      if (t.kind === 'shopRelic') {
        t.relicOffer = Array.isArray(t.relicOffer) ? t.relicOffer.filter((id) => relicById(id)) : [];
        t.stock.relic = t.relicOffer.length;
      }
    }
    // 本层配方（s.plan）是生成棋盘前的唯一依据：缺了它 ensureBoard 会直接抛异常，
    // 而它是纯函数、不消耗随机数，重算一边最安全。
    if (!s.plan || typeof s.plan !== 'object') s.plan = planFloor(s, s.floor, DIFFICULTIES[s.difficulty]);
    return s;
  } catch { return null; }
}

export function tileLabel(t) {
  if (!t.revealed) {
    if (t.kind === 'wall') return tr('tile.wall');
    if (t.fire) return tr('tile.fire');
    return tr(t.flagged ? 'tile.flagged' : 'tile.hidden');
  }
  if (t.kind === 'wall') return tr('tile.wall.open');
  if (t.kind === 'door') return tr(t.used ? 'tile.door.used' : 'tile.door');
  if (t.kind === 'hut') return tr(t.used ? 'tile.hut.used' : 'tile.hut');
  if (t.kind === 'library') return tr(t.used ? 'tile.library.used' : 'tile.library');
  if (t.kind === 'crack') return tr(t.used ? 'tile.crack.used' : 'tile.crack');
  if (t.kind === 'wheel') return tr(t.used ? 'tile.wheel.used' : 'tile.wheel');
  if (t.kind === 'sacrifice') return tr(t.used ? 'tile.sacrifice.used' : 'tile.sacrifice');
  if (t.kind === 'totemMagic') return t.used ? tr('tile.totem.magic.spent') : tr('tile.totem.magic', { dmg: t.totem.dmg, left: t.totem.charges });
  if (t.kind === 'totemDeath') return t.used ? tr('tile.totem.death.spent') : tr('tile.totem.death', { atk: t.totem.atk, def: t.totem.def });
  if (t.kind === 'totemSummon') return t.used ? tr('tile.totem.summon.spent') : tr('tile.totem.summon', { left: t.totem.charges });
  if (t.mob && t.mob.hp > 0) {
    const name = ref('mob.' + t.mob.id + '.name');
    return t.mob.reviveHp && !t.mob.revived ? tr('tile.mob.revive', { name, hp: t.mob.reviveHp }) : tr('tile.mob', { name });
  }
  if (t.relicDrop) return tr('tile.relic.drop');
  if (t.kind === 'chest') {
    const nm = tr(t.used ? 'tile.chest.used' : 'tile.chest');
    return t.n ? tr('tile.spent.danger', { name: nm, n: t.n }) : nm;
  }
  if (t.kind === 'stairs') return t.n ? tr('tile.stairs.danger', { n: t.n }) : tr('tile.stairs');
  const name = t.mob ? tr('tile.mob.cleared', { name: ref('mob.' + t.mob.id + '.name') })
    : t.kind === 'trap' ? tr(t.used ? 'tile.trap.used' : 'tile.trap')
    : t.kind === 'altar' ? tr(t.used ? 'tile.altar.used' : 'tile.altar')
    : t.kind === 'chest' ? tr(t.used ? 'tile.chest.used' : 'tile.chest')
    : t.kind === 'potion' ? tr(t.used ? 'tile.potion.used' : 'tile.potion')
    : t.kind === 'bomb' ? tr(t.used ? 'tile.bomb.used' : 'tile.bomb')
    : t.kind === 'scroll' ? tr(t.used ? 'tile.scroll.used' : 'tile.scroll')
    : REMAINS_KINDS.includes(t.kind) ? tr('tile.' + t.kind + (t.used ? '.used' : ''))
    : EVENT_KINDS.includes(t.kind) ? tr('tile.' + t.kind)
    : null;
  if (name == null) return t.n ? tr('tile.danger', { n: t.n }) : tr('tile.empty');
  const spent = t.mob ? t.mob.hp <= 0 : t.used;
  return spent && t.n ? tr('tile.spent.danger', { name, n: t.n }) : name;
}