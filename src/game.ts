// 破砖深渊 — 纯逻辑层（无 DOM，可在 Node 中直接测试）
// 模块边界：content/* 是内容注册表；core/rng/geometry/combatMath 是无状态规则；
// 本文件保留状态机、结算与对外 API。新增怪物/事件/遗物优先改 content/*。
// 文案一律走 i18n：本文件只产出 key 与参数，不产出任何面向玩家的字串。
import { t as tr, ref } from './i18n.js';
import type { Region, ShopKind, ShopItemId, RemainsKind, Rarity, RelicRarity, EventKind, Mode, Stats, Race, EndingId, LogEntry, AltarOption, LevelStat, GameState, GameEvent, Tile, Mob, RelicDef, Difficulty, ShopItem, Tone, EventScheduleEntry, OpenOpts, KillOpts, ForecastResult, BossNodeKind, RiftRoom, BoardSnapshot } from './game/types.js';

import * as ContentMonsters from './game/content/monsters.js';
import * as ContentRelics from './game/content/relics.js';
import * as ContentEvents from './game/content/events.js';
import * as ContentLogs from './game/content/logs.js';
import * as ContentLevels from './game/content/levels.js';
export * from './game/content/monsters.js';
export * from './game/content/relics.js';
export * from './game/content/events.js';
export * from './game/content/logs.js';
export * from './game/content/levels.js';
const { ROSTERS, ELITES, MINIS, BOSSES, SPECIAL_BOSSES, MOB_SKILLS, HEART, RACES } = ContentMonsters;
const { RELICS } = ContentRelics;
const { SHOP_KINDS, REMAINS_KINDS, EVENT_KINDS, EVENT_ITEMS, WHEEL_OUTCOMES, BOX_STAGES, BOX_BREAK_ATK, EVENT_STOCK, REMAINS_PLAYER_KEY, REMAINS_LOOT, SHOP, RELIC_PRICE, EVENT_ROLL } = ContentEvents;
const { LOG_FROM, LOG_CHANCE, logZoneOf, LOG_PAGES, logPagesOf } = ContentLogs;
const { LEVEL_DRAW_COUNT, LEVEL_REROLL_BASE, LEVEL_REROLL_STEP, LEVEL_STATS, LEVEL_WEIGHT, levelStat, levelChoiceStat, levelChoiceRarity, levelChoiceAmount, talentById, hasTalent, GLADIATOR_SOLO_ATK, HEALER_POTION_HEAL, HEALER_POTION_MAXHP, BRAWLER_EVERY, BRAWLER_HP, BRAWLER_DEF, BRAWLER_ATK, BRAWLER_HEAL, CHEST_FIND_CHANCE, LEGACY_MASTERIES } = ContentLevels;
import * as Core from './game/core.js';
export * from './game/core.js';
const { DIFFICULTIES, BAL, SHOP_PARAMS, COLS, ROWS, SIZE, RIFT_ROOMS, boardSizeOf, MAX_FLOOR, BOSS_EVERY, MINI_EVERY, SAVE_VERSION, isBossFloor, isFinalFloor, ENDING_IDS, ACTS, THEMED_ACTS, THEMES, actOf, zoneDepth, themeAt, themePairFor, START_FLAGS, SHOP_ELIXIR_HP, BOMB_DAMAGE, SHIELD_CAP, SHIELD_POTION_GAIN, RELIC_SHIELD_LANTERN, RELIC_SHIELD_CORE_BONUS, SANITY_MAX, SANITY_START, SANITY_DESPAIR, SANITY_DESPAIR_ATK_PENALTY, SANITY_DESPAIR_DEF_PENALTY, SANITY_BREAKDOWN_ATK_PENALTY, SANITY_BREAKDOWN_DEF_PENALTY, maxHpOf, sanityStateAt, BURN_TURNS, BURN_DMG, POISON_TURNS, DEFBREAK_TURNS, FOCUS_TURNS, SOLVE_DEF_CUT, SOLVE_FLAG_GOLD, SOLVE_PERFECT_XP, RELIC_SIEGE_CAP, RELIC_MORALE_CAP, RELIC_MIND_XP, RELIC_MIND_DEF, RELIC_SURVEY_CAP, RELIC_VIGOR_STEP, RELIC_VIGOR_CAP, RELIC_RECOIL, STRATA_DEF, STRATA_HP, STRATA_STEP, STRATA_CAP, GROWTH_LIMITS, RELIC_RUN_REROLLS, HUNTER_RELICS_PER_ACT, HAZARD_TICK, WALL_MIN_FLOOR, WALL_MIN, WALL_MAX, RULES, FIRE_BASE, FIRE_F, FIRE_CAP, INFERNO_FIRE_PATCHES, TOTEM_MAGIC_CHARGES, TOTEM_MAGIC_BASE, TOTEM_MAGIC_F, TOTEM_DEATH_ATK_STEP, TOTEM_DEATH_DEF_STEP, SUMMON_TOTEM_CHARGES, TOTEM_CYCLE, GRAVE_REVIVE_PCT, DOOR_BACK, shopDepthMult } = Core;
import * as M_rng from './game/rng.js';
export * from './game/rng.js';
const { rand, ri, pick, shuffle, hash32, doorFloorFor, wheelFloorFor, sacrificeFloorFor, libraryFloorFor, crackChanceFor, hutFloorFor, grantLogPage } = M_rng;
import { buildSpiral, isReachableTile, isSpiralFrontier, spiralFrontierNeighbors, spiralStage, spiralTileState } from './game/spiral.js';
export { isReachableTile, spiralTileState } from './game/spiral.js';
import * as M_geometry from './game/geometry.js';
export * from './game/geometry.js';
const { idx, xy, neighbors, isThreat, isMobKind, hiddenThreatCount, recalc } = M_geometry;
const around = (s: GameState, i: number) => neighbors(i, boardSizeOf(s));
import * as M_combatMath from './game/combatMath.js';
export * from './game/combatMath.js';
const { visibleMobs, ambushDamage, incoming, heartStageMob, heartOpeningCap, forecast, forecastOnce } = M_combatMath;

export const shieldGain = (s: GameState) => SHIELD_POTION_GAIN + (s && hasRelic(s, 'shieldCore') ? RELIC_SHIELD_CORE_BONUS : 0);
export function gainShield(s: GameState, n: number, out: GameEvent[]) {
  const p = s.player;
  const before = p.shield || 0;
  p.shield = Math.min(SHIELD_CAP, Math.max(0, before + Math.max(0, n)));
  const gained = p.shield - before;
  if (gained > 0) ev(out, 'shield', { amount: gained });
  return gained;
}
export const shopName = (it: ShopItem) => tr('shop.' + it.id + '.name');
export const shopDesc = (it: ShopItem, s: GameState) => {
  if (it.id === 'pouch') return tr('shop.pouch.desc', { have: Math.min(FLAG_BONUS_CAP, (s && s.flagBonus) || 0), cap: FLAG_BONUS_CAP });
  if (it.id === 'shield') return tr('shop.shield.desc', { n: shieldGain(s) });
  if (it.id === 'antidote') return tr('shop.antidote.desc');
  return tr('shop.' + it.id + '.desc', it.id === 'bomb' && s ? { dmg: bombBase(s) } : SHOP_PARAMS[it.id as keyof typeof SHOP_PARAMS]);
};

// 每个区域一套怪物：换区换的不只是名字，还有族群构成与首领。
// min/max 读的是区内深度（1–10），所以每个区域都从低阶怪起步、到高阶怪收尾；
// 数值模板保持同一套，区域只改变敌人的面孔，不额外抬高或压低这 10 层的强度。
export const floorName = (f: number) => tr('chapter.' + actOf(f)) + ' · ' + tr('floor.idx', { n: zoneDepth(f) });
export const mobName = (m: Mob) => tr('mob.' + m.id + '.name');
export const mobFlavor = (m: Mob) => tr('mob.' + m.id + '.flavor');
export const heartPhaseName = (m: Mob) => tr('mob.heart.phase.' + (m && m.phaseId ? m.phaseId : 'shell'));
export const heartDoomLeft = (m: Mob) => Math.max(0, HEART.core.doom - ((m && m.doomCharge) || 0));
export function mobDisplayName(m: Mob) {
  const base = mobName(m);
  if (!m || !m.finalBoss) return base;
  const name = base + ' · ' + heartPhaseName(m);
  return m.phaseId === 'core' ? name + ' · ' + tr('ui.boss.doom', { n: heartDoomLeft(m) }) : name;
}
export const raceName = (id: string) => tr('race.' + id);
export const mobRace = (m: Mob) => (m && RACES.includes(m.race as Race) ? raceName(m.race) : '');

// ---------- 日志残页：前两批远征者留下的东西 ----------
// 第 10 层之后，每下一层都有概率在一具遗体上捡到一页；每个区带掉落池不同。
export function rollLogPage(s: GameState) {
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
  legendary: { weight: 1, color: '#ff9c79' },
};
export const RELIC_CATS = ['explore', 'combat', 'supply', 'pact'];
export const rarityName = (id: string) => tr('rarity.' + id);
export const catName = (id: string) => tr('cat.' + id);
export const RELIC_DRAW_COUNT = 3;
// 一局能拿到的遗物必须远少于池子，构筑才有取舍。守卫每 2 层才掉一次，龙王另给一次。
export const RELIC_EVERY = 2;
export const isRelicFloor = (f: number) => !isBossFloor(f) && f % RELIC_EVERY === 0;
export const RELIC_WHET_CAP = 6;
export const RELIC_BANNER_CAP = 6;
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
export const RELIC_BLAST_MUL = 1.5;       // 烈性炸药：炸弹伤害翻倍
export const RELIC_SIEGE_MUL = 1.5;       // 破城雷管：对精英与龙王的炸弹伤害翻倍
export const RELIC_FUSE_XP = 0.5;       // 引信：炸弹击杀额外经验
export const RELIC_FORGE_CAP = 12;
export const RELIC_FORGE_GROW = 1;      // 锻膛：每次炸弹击杀，炸弹基础伤害永久 +1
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
export const RELIC_INTEREST_CAP = 20;
export const RELIC_INTEREST_RATE = 0.1; // 高利贷：每次下行按当前金币结算的利息
export const RELIC_AMBUSH_HALF = 0.5;   // 定神符：偷袭伤害减半
export const RELIC_BELL_CHEST = 1;
export const RELIC_BELL_CAP = 4;
export const RELIC_BELL_CHANCE = .12;
export const LEGENDARY_DRAW_CHANCE = RELIC_RARITY.legendary.weight / 100;
export const relicBellRemaining = (s: GameState) => Math.max(0, RELIC_BELL_CAP - s.growth.bellFloors.length);
const bellFloorRoll = (s: GameState, floor: number) => hash32(s.seed, 0x73bf + floor) / 0x100000000;
export const RELIC_GREEDY_KILL_GOLD = 1.5; // 贪婪之心：击杀金币倍率
export const RELIC_KILL_POTION_CHANCE = 0.05; // 猎手水囊：击杀掉药水的概率
export const RELIC_POTION_FLAT = 3;     // 浓炼药液：每瓶药水额外回复

// ---------- 升级奖励 ----------
// 升级不只涨基础面板：每次升级三选一，让「升级」也成为构筑决策。
// 数值刻意给得克制：这张表一局会被抽到 40 次以上，单点数字会被放大成主要成长来源。
//   · 面板型：攻击 / 防御 / 生命上限（立刻生效）
//   · 每层型：金币 / 回血 / 经验 / 攻击 / 防御（下楼时结算，按层数累积）
//   · 每击杀型：经验 / 金币 / 回血（击杀时结算）
// `minRarity` 让特别强的项从更低的出现概率起步（目前只有每击杀经验）。
export const BRAWLER_TYPES = ['hp', 'def', 'atk', 'heal'];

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
  usury: { pct: Math.round(RELIC_INTEREST_RATE * 100), max: RELIC_INTEREST_CAP },
  powderKeg: { dmg: RELIC_POWDER_DMG },
  blastCharge: { mul: RELIC_BLAST_MUL },
  siegeBlast: { mul: RELIC_SIEGE_MUL },
  bombCache: { n: RELIC_BOMB_CACHE },
  fuse: { pct: Math.round(RELIC_FUSE_XP * 100) },
  forge: { n: RELIC_FORGE_GROW, max: RELIC_FORGE_CAP },
  pawnTicket: { gold: 5 },
  bonePlate: { step: RELIC_PLATE_STEP, cap: RELIC_PLATE_CAP },
  torch: { gold: RELIC_TORCH_GOLD },
  rations: { pct: Math.round(RELIC_RATION_HEAL * 100) },
  strataOath: { def: STRATA_DEF, hp: STRATA_HP, step: STRATA_STEP, cap: STRATA_CAP },
  vow: { hp: RELIC_VOW_HP, def: RELIC_VOW_DEF, atk: RELIC_VOW_ATK },
  greedyHeart: { pct: Math.round((GREEDY_HEART_SHOP - 1) * 100) },
  treasureBell: { n: RELIC_BELL_CHEST, cap: RELIC_BELL_CAP, pct: RELIC_BELL_CHANCE * 100 },
  hunterFlask: { pct: Math.round(RELIC_KILL_POTION_CHANCE * 100) },
  richBrew: { n: RELIC_POTION_FLAT },
  dragonWard: { def: RELIC_WARD_DEF },
  guardianBane: { n: RELIC_ELITE_DMG },
};
export const relicName = (r: RelicDef) => tr('relic.' + r.id + '.name');
export const relicDesc = (r: RelicDef) => tr('relic.' + r.id + '.desc', RELIC_PARAMS[r.id as keyof typeof RELIC_PARAMS]);
export const relicFlavor = (r: RelicDef) => tr('relic.' + r.id + '.flavor');

export const relicById = (id: string) => RELICS.find((r) => r.id === id);

function applyDoll(s: GameState, out: GameEvent[]) {
  const p = s.player;
  s.doll = true;
  p.atk = Math.max(1, p.atk - 1);
  p.def = Math.max(0, p.def - 1);
  p.maxHp = Math.max(1, p.maxHp - 2);
  p.hp = Math.min(p.hp, maxHpOf(p));
  syncRelicMods(s);
  loseSanity(s, 10, out);
}

function grantRandomRelic(s: GameState, rarity: string, out: GameEvent[], list?: string[]): string | null {
  const pool = relicPool(s).filter((r) => r.rarity === rarity);
  if (!pool.length) { addGold(s, 10, out); return null; }
  const r = pool[Math.floor(rand(s) * pool.length)];
  if (list) list.push(r.id);
  grantRelic(s, r.id, out);
  return r.id;
}

export function wheelOutcomeAt(index: number) {
  return WHEEL_OUTCOMES[index] || WHEEL_OUTCOMES[0];
}

export function spinWheel(s: GameState, i: number) {
  const out: GameEvent[] = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || t.kind !== 'wheel' || t.used) return out;
  t.used = true;
  s.wheelUsed = true;
  s.pendingWheel = -1;
  const total = WHEEL_OUTCOMES.reduce((a, o) => a + o.weight, 0);
  let x = rand(s) * total, idx = WHEEL_OUTCOMES.length - 1;
  for (let k = 0; k < WHEEL_OUTCOMES.length; k++) { x -= WHEEL_OUTCOMES[k].weight; if (x < 0) { idx = k; break; } }
  const o = WHEEL_OUTCOMES[idx];
  t.wheelIndex = idx;
  t.wheelOutcome = o.id;
  t.wheelRelics = [];
  if (o.id === 'gold') addGold(s, o.gold!, out);
  else if (o.id === 'bombs') s.player.bombs += o.n!;
  else if (o.id === 'potions') s.player.potions += o.n!;
  else if (o.id === 'scrolls') s.player.scrolls += o.n!;
  else if (o.id === 'shield') gainShield(s, o.n!, out);
  else if (o.id === 'doll') applyDoll(s, out);
  else if (o.id === 'relicTwo') { grantRandomRelic(s, o.rarity!, out, t.wheelRelics); grantRandomRelic(s, o.rarity!, out, t.wheelRelics); }
  else if (o.rarity) grantRandomRelic(s, o.rarity!, out, t.wheelRelics);
  if (o.id !== 'relicCommon' && o.id !== 'relicEpic' && o.id !== 'relicTwo') say(s, 'log.wheel.' + o.id, o, o.id === 'doll' ? 'bad' : 'good');
  ev(out, 'wheelResult', { i, index: idx, id: o.id, relics: t.wheelRelics.slice() });
  return out;
}

export function boxChoose(s: GameState, i: number, action: string) {
  const out: GameEvent[] = [];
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
  hurt(s, st.cost, out, 'sacrifice');
  if (s.status !== 'playing') return out;
  loseSanity(s, 3, out);
  maybeKeyHandle(s, out, 'sacrifice');
  t.boxRelics = t.boxRelics || [];
  const rid = grantRandomRelic(s, st.rarity!, out, t.boxRelics);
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


export function libraryChoose(s: GameState, i: number, action: string) {
  const out: GameEvent[] = [];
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
    s.player.hp = Math.min(s.player.hp, maxHpOf(s.player));
    syncRelicMods(s);
    say(s, 'log.library.read', { max: s.sanityMax }, 'bad');
    ev(out, 'library', { action, sanityMax: s.sanityMax });
  } else {
    say(s, 'log.library.leave', 'warn');
    ev(out, 'library', { action: 'leave' });
  }
  return out;
}

export function crackChoose(s: GameState, i: number, action: string) {
  const out: GameEvent[] = [];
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
export function hutEnter(s: GameState, i: number) {
  const out: GameEvent[] = [];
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
  const picks: string[] = [];
  while (picks.length < 3 && pool.length) picks.push(pool.splice(Math.floor(rand(s) * pool.length), 1)[0]);
  let healed = 0;
  let gold = 0;
  let sane = 0;
  let potion = 0;
  let magic = 0;
  if (picks.includes('heal')) healed = heal(s, Math.ceil(maxHpOf(p) * 0.5), out);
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

export function useAntidote(s: GameState) {
  const out: GameEvent[] = [];
  if (s.status !== 'playing') return out;
  const p = s.player;
  if ((p.antidotes || 0) <= 0) { say(s, 'log.no.antidote', 'warn'); ev(out, 'deny'); return out; }
  if (!p.poison) { say(s, 'log.antidote.none', 'warn'); ev(out, 'deny'); return out; }
  p.antidotes--;
  p.poison = null;
  say(s, 'log.antidote.cure', 'good');
  if (hasRelic(s, 'dregsTonic')) heal(s, 3, out);
  return out;
}

function rollRemains(s: GameState, kind: string) {
  const table = REMAINS_LOOT[kind as RemainsKind] || REMAINS_LOOT.corpse;
  const total = table.reduce((a, e) => a + e.w, 0);
  let x = rand(s) * total;
  for (const e of table) { x -= e.w; if (x < 0) return e; }
  return table[table.length - 1];
}

function maybeKeyHandle(s: GameState, out: GameEvent[], kind: string) {
  if (s.rift || s.keyHandle || s.floor !== s.keyHandleFloor || s.keyHandleKind !== kind) return;
  s.keyHandle = true;
  say(s, 'log.key.handle', 'magic');
  ev(out, 'keyPart', { part: 'handle' });
}

// 尸体 / 骸骨 / 墓碑：搜索一次，结果落在资源或遗物上。遗骸不会重复产出。
export function remainsSearch(s: GameState, i: number) {
  const out: GameEvent[] = [];
  if (s.status !== 'playing' || bossFightIndex(s) >= 0) return out;
  const t = s.tiles[i];
  if (!t || !REMAINS_KINDS.includes(t.kind as RemainsKind) || t.used) return out;
  const p = s.player;
  const kind = t.kind;
  const who = ref('event.' + kind + '.name');
  const drop = rollRemains(s, kind);
  maybeKeyHandle(s, out, kind as RemainsKind);
  t.used = true;
  s.pendingEvent = -1;
  let loot = null;
  if (drop.id === 'gold') {
    const n = addGold(s, ri(s, drop.min!, drop.max!), out);
    loot = { type: 'gold', n };
    if (!p.shield && hasRelic(s, 'ashPouch')) gainShield(s, 1, out);
    say(s, 'log.remains.gold', { who, n }, 'good');
  } else if (drop.id === 'shield') {
    const n = gainShield(s, drop.n!, out);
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
    const rid = has ? grantRandomRelic(s, drop.rarity!, out) : null;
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
    (p as unknown as Record<string, number>)[key] = ((p as unknown as Record<string, number>)[key] || 0) + drop.n!;
    loot = { type: 'item', id: drop.id, n: drop.n! };
    say(s, 'log.remains.item', { who, item: ref('shop.' + drop.id + '.name'), n: drop.n! }, 'good');
  }
  t.remainsLoot = loot;
  ev(out, 'remains', { i, kind, loot });
  if (s.rift) { s.stats.turns++; riftPulse(s, out); }
  return out;
}

// ---------- combat math ----------
export function atkOf(s: GameState) {
  const p = s.player;
  let atk = p.atk + Number(s.growth.bloodFocus && !s.rift);
  const mind = sanityStateAt(p.sanity);
  if (mind === 'valor') atk += 1;
  else if (mind === 'panic') atk -= 1;
  else if (mind === 'despair') atk -= SANITY_DESPAIR_ATK_PENALTY;
  else if (mind === 'breakdown') atk -= SANITY_BREAKDOWN_ATK_PENALTY;
  if (p.focus > 0) atk += 1 + (hasRelic(s, 'focusBlade') ? 2 : 0);
  if (!p.bombs && !p.scrolls && hasRelic(s, 'dryBlade')) atk += 2;
  if (hasTalent(s, 'gladiator') && visibleMobs(s) === 1) atk += GLADIATOR_SOLO_ATK;
  // 城垛：护盾还在时攻击 +1，逼玩家在「留着挡伤害」和「用掉换输出」之间取舍
  if (hasRelic(s, 'bastion') && (p.shield || 0) > 0) atk += 1;
  return Math.max(1, atk);
}
// 偷袭就是白挨一次普通攻击：攻击 − 防御，并按战斗同一套减伤结算。
// 小 BOSS 的攻击带破甲：玩家的防御只按 30% 生效。
// 深度越往后玩家防御涨得比怪物攻击快，不破甲的话它的每一口都会被压成 1 点。
function heartStageDown(s: GameState, t: Tile, out: GameEvent[], opts: KillOpts = {}) {
  const m = t.mob!;
  const nextId = HEART.order[m.heartStage || 1];
  if (nextId) {
    t.mob = heartStageMob(m, nextId) as Mob;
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
// ---------- 遭遇 ----------
// 怪物藏在砖下：手动翻开撞见它，就是被它偷袭——先白挨一次普通攻击，并且这一战无法回避。
// 卷轴探明、完全识破掀开的怪物不算偷袭（不是你把砖掀开的），之后点它仍是普通预演。

// ---------- creation ----------
export function createRun(difficulty: string = 'normal', seed: number = Date.now()) {
  const d = DIFFICULTIES[difficulty] || DIFFICULTIES.normal;
  const s: GameState = {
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
    rift: null, riftSeen: [], riftUsedFloors: [], exchangeUsedFloors: [],
    floorBombRebate: 0,
    tradedRelics: [], relicGrants: {},
    growth: { frontier: 1, bloodFloors: [], bloodFocus: false, bellFloors: [], hunterChests: [], strataSteps: 0, healerHp: 0, rerolls: 0 },
    tiles: [],
    generated: false,
    player: { hp: d.hp, maxHp: d.hp, atk: 2, def: 0, lv: 1, xp: 0, xpNext: 6, gold: d.gold, potions: d.potions, bombs: 1, scrolls: 1, antidotes: 0, magicPotions: 0, shield: 0, sanity: SANITY_START, burn: null, poison: null, defBreak: null, focus: 0, defPenalty: 0, takeMul: 1, takeFlat: 0, eliteAtkBonus: 0, ambushMul: 1, freeKill: false, thorns: 0, atkBonus: 0, goldBonus: 0, wardBonus: 0, killHeal: 0 },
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
  history: [],
  trace: [],
    logId: 0,
  };
  s.eventSchedule = planEvents(s);
  planKeyHandleSource(s);
  buildFloor(s);
  say(s, 'log.enter', { n: 1, name: ref('floor.1') }, 'info');
  return s;
}

// 医者的药是直接入包的，不占本层格位；首层在选定天赋时补发，之后每次进入新层发放。
function brewPotion(s: GameState, out: GameEvent[]) {
  if (!hasTalent(s, 'healer')) return;
  s.player.potions++;
  say(s, 'log.healer.brew', 'good');
  ev(out, 'item', { item: 'potion' });
}

export function chooseTalent(s: GameState, id: string) {
  const out: GameEvent[] = [];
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

function blankTiles(size = SIZE) {
  return Array.from({ length: size }, (_, i) => ({
    i, kind: 'empty', revealed: false, flagged: false, n: 0, mob: null, used: false, chest: null, relicDrop: false, fire: false,
  }));
}

function resetBoard(s: GameState) {
  const { cols, rows } = boardSizeOf(s);
  s.tiles = blankTiles(cols * rows);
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
  s.floorBombRebate = 0;
  // 临时护盾只保一层：下楼清空，再由守夜灯之类的来源重新发放
  s.player.shield = hasRelic(s, 'wardLantern') ? Math.min(SHIELD_CAP, RELIC_SHIELD_LANTERN) : 0;
}

export function buildFloor(s: GameState) {
  s.growth.bloodFocus = false;
  resetBoard(s);
  // 祭坛「贪婪低语」借走的防御只借一层，下楼就还——代价是周转的，不是永久的
  if (s.defDebt > 0) {
    s.player.def += s.defDebt;
    say(s, 'log.debt.repay', { n: s.defDebt }, 'good');
    s.defDebt = 0;
  }
  syncRelicMods(s);
  s.plan = planFloor(s, s.floor, DIFFICULTIES[s.difficulty]);
}

// 怪物强度按「深度」而非层号成长：前 8 层保持原始曲线，之后每两层折算一层。
// 若继续线性外推，第 30 层的怪物攻击会涨到八层的四倍，任何构筑都接不住。
const depthOf = (f: number) => (f <= 8 ? f : 8 + (f - 8) * 0.5);

// 每层必落一个事件格，保证每层至少一个建筑。商店已压到少数，遗骸事件承担剩下的格子。
// 第 1 层固定给消耗品商店：开局金币足以买一件（第 1 层单价 20），
// 先把「点开事件格 → 花金币换补给」这件事教给玩家，也避免首层就是买不起的遗物/神龛。
function planEvents(s: GameState): EventScheduleEntry[] {
  const list: EventScheduleEntry[] = [];
  for (let f = 1; f <= MAX_FLOOR; f++) {
    if (f === 1) { list.push({ floor: f, kind: 'shopSupply' }); continue; }
    let x = rand(s) * 100, kind: EventKind = EVENT_ROLL[EVENT_ROLL.length - 1][0];
    for (const [k, w] of EVENT_ROLL) { x -= w; if (x < 0) { kind = k; break; } }
    list.push({ floor: f, kind });
  }
  // 纯随机偶尔会连续 5 个同类、或者一整局都不出遗物商店。
  // 两个约束交替修：每个区（10 层）至少一家遗物商店；同一类不连发三次。
  const NEXT = {
    shopSupply: 'corpse', shopRelic: 'shrine', shrine: 'corpse',
    corpse: 'bones', bones: 'tomb', tomb: 'corpse',
  };
  const actOf = (floor: number) => Math.ceil(floor / 10);
  const relicsInAct = (act: number) => list.filter((e) => actOf(e.floor) === act && e.kind === 'shopRelic').length;
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (let act = 1; act <= ACTS; act++) {
      if (relicsInAct(act)) continue;
      const slice = list.filter((e) => actOf(e.floor) === act);
      // 优先把遗骸格改成遗物商店，避免为了保底反而把普通商店加回来
      const spot = slice.filter((e) => REMAINS_KINDS.includes(e.kind as RemainsKind)).pop()
        || slice.filter((e) => e.kind === 'shrine').pop()
        || slice.filter((e) => e.kind === 'shopSupply').pop() || slice[0];
      if (spot) { spot.kind = 'shopRelic' as EventKind; changed = true; }
    }
    for (let i = 2; i < list.length; i++) {
      const a = list[i - 2].kind, b = list[i - 1].kind, c = list[i].kind;
      if (a !== c || b !== c) continue;
      // 拆到本区唯一一家遗物商店时，改前一层而不是改它
      if (c === 'shopRelic' && relicsInAct(actOf(list[i].floor)) <= 1) {
        list[i - 1].kind = NEXT[list[i - 1].kind] as EventKind;
      } else {
        list[i].kind = NEXT[c] as EventKind;
      }
      changed = true;
    }
    if (!changed) break;
  }
  return list;
}

// 残钥·柄：只藏在一处随机遗骸/匣子/小屋，位置由种子固定，玩家可能错过。
function planKeyHandleSource(s: GameState) {
  const cands = [];
  for (const e of s.eventSchedule) {
    if (e.floor >= 11 && e.floor <= 30 && REMAINS_KINDS.includes(e.kind as RemainsKind)) cands.push({ floor: e.floor, kind: e.kind });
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
export function planChestCount(extra: number = 0) {
  return Math.max(0, extra);
}

// 种子与深度固定一次判定；重建不重掷，实际生成才消耗额度。
function bellChestCount(s: GameState, f: number) {
  return hasRelic(s, 'treasureBell') && !isFinalFloor(f) && relicBellRemaining(s) > 0
    && !s.growth.bellFloors.includes(f) && bellFloorRoll(s, f) < RELIC_BELL_CHANCE ? RELIC_BELL_CHEST : 0;
}

function planFloor(s: GameState, f: number, d: Difficulty) {
  const boss = isBossFloor(f);
  const theme = themeAt(s, f);
  const zd = zoneDepth(f);
  // 63 格里要塞下整层内容：深层靠更狠的怪而不是更多怪施压，否则满盘都是威胁，数字就不再提供信息
  // 前 5 层是旗子最紧的时候：起手 4 只、每层 +0.85，深了才慢慢逼近 20 只上限。
  // 原来的 (6 + 1.3f) 到第 5 层就有 13 只，旗子完全跟不上。
  const monsters = Math.round(Math.min(7, Math.max(3, (3 + f * 0.25) * d.threat)) * (boss ? 0.7 : 1)) + (s.doll ? 1 : 0);
  const traps = Math.min(6, Math.max(2, Math.round((2 + f * 0.4) * d.threat)));
  const extraChests = bellChestCount(s, f);
  // 宝箱只装「值得开」的东西（永久属性 / 大额金币 / 小概率遗物），数量减半。
  const chests = planChestCount(extraChests);
  // 消耗品直接摆在地板上：药水 / 炸弹 / 卷轴，翻开后点一下就能拿
  const drops = Math.max(1, Math.min(4, Math.round((1.8 + f * .028) * d.loot)));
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

const SWAMP_ROSTER = ROSTERS.totem.filter(m => m.id === 'mudPuppet' || m.id === 'totemSpider');

function makeMob(s: GameState, f: number, d: Difficulty, type: string): Mob {
  // 只读深度、难度、区域与怪种：世界规则不因玩家面板变化，打不过就是打不过。
  const region = (!s.rift && f > 10 ? themeAt(s, f) || 'base' : 'base') as Region;
  const roster = s.rift?.room === 'swamp' ? SWAMP_ROSTER : ROSTERS[region];
  const zd = zoneDepth(f);
  const pool = s.rift?.room === 'swamp' ? roster : roster.filter(b => zd >= (b.min ?? 1) && zd <= (b.max ?? 10));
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
  const ramp = Math.max(0, depth - 8);
  const late = Math.max(0, ramp - B.mobHpBend);
  const hpCurve = B.mobHp + B.mobHpF * depth + B.mobHpQ * Math.min(ramp, B.mobHpBend) ** 2
    + B.mobHpLateF * late + B.mobHpLateQ * late ** 2;
  let hp = Math.max(1, Math.round(hpCurve * b.hp * P));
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
  const bossPower = P / DIFFICULTIES.normal.power;
  if (type === 'boss') {
    hp = Math.round([24, 54, 108][tier - 1] * bossPower);
    atk = Math.round([5, 12, 24][tier - 1] * bossPower);
    def = tier === 1 ? 2 : 4;
    xp = 10; gold = 20 * tier;
  }
  if (type === 'boss' && SPECIAL_BOSSES[f]) {
    const sp = SPECIAL_BOSSES[f];
    const hp = Math.round(sp.hp * bossPower);
    return { id: sp.id, icon: sp.icon, race: sp.race, hp, maxHp: hp, atk: Math.round(sp.atk * bossPower), def: sp.def,
      armorPierce: f === 40 ? .25 : .20, xp: sp.xp ?? 12, gold: sp.gold ?? 80,
      burn: 0, poison: 0, elite: false, boss: true, mini: false };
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
  return { id: b.id, icon: b.icon, race: b.race, hp, maxHp: hp, atk, def, xp, gold, burn: region === 'inferno' ? sk.burn ?? 0 : 0, poison: s.rift?.room === 'swamp' ? sk.poison ?? 0 : 0, ...(type === 'boss' && f >= 20 ? { armorPierce: .2 } : {}), elite: type === 'elite', boss: type === 'boss', mini: type === 'mini' };
}

export function ensureBoard(s: GameState, safeIndex: number): void {
  if (s.generated) return;
  if (s.rift) { generateRiftBoard(s, safeIndex); return; }
  const d = DIFFICULTIES[s.difficulty];
  const f = s.floor;
  const p = s.plan!;
  const safe = new Set([safeIndex, ...neighbors(safeIndex)]);
  const pool = shuffle(s, Array.from({ length: SIZE }, (_, i) => i).filter((i) => !safe.has(i)));

  const take = (pred?: (i: number) => boolean): number => {
    for (let k = 0; k < pool.length; k++) if (!pred || pred(pool[k])) return pool.splice(k, 1)[0];
    return pool.pop()!;
  };
  const far = (i: number) => { const a = xy(i), b = xy(safeIndex); return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) >= 4; };

  if (p.stairs) { const i = take(far); s.tiles[i].kind = 'stairs'; s.stairsIndex = i; }
  let bossTile: Tile | null = null;
  if (p.boss) {
    const i = take(far), t = s.tiles[i];
    t.kind = 'boss';
    t.mob = makeMob(s, f, d, 'boss');
    // 龙王不藏在砖下：它是这一层的压力来源，生成即亮在棋盘上，由玩家决定何时开战。
    // 现身不等于「已探明」以外的特权：它只是不再计入邻格数字，其余规则照旧。
    t.revealed = true;
    bossTile = t;
    say(s, 'log.boss.spawn', { mob: ref('mob.' + t.mob!.id + '.name') }, 'bad');
    const theme = themeAt(s, f);
    let nodes: BossNodeKind[] = [];
    if (f === 40) nodes = ['outerSeal', 'innerSeal'];
    else if (f === 30) nodes = [theme === 'inferno' ? 'riftHeat' : theme === 'totem' ? 'riftTotem' : theme === 'grave' ? 'riftGrave' : 'rift'];
    else if (f === 20 && theme === 'inferno') nodes = ['furnace'];
    for (const kind of nodes) {
      const node = s.tiles[take(j => neighbors(i).includes(j))];
      node.kind = 'bossNode'; node.bossNode = kind; node.revealed = true;
    }
    if (nodes.length) say(s, 'log.boss.node.setup.' + nodes[0], 'warn');
    else if (f === 20 && theme === 'totem') say(s, 'log.boss.node.totemAdvice', 'warn');
    if (nodes[0] === 'furnace') {
      // 两块可见热区围住炉口，同时保住首点及其相邻格。
      const furnace = s.tiles.find(node => node.bossNode === 'furnace')!;
      const near = neighbors(furnace.i).filter(j => pool.includes(j));
      for (const j of [...near, ...pool.filter(j => !near.includes(j))].slice(0, 2)) s.tiles[j].fire = true;
    }
  }
  // 乱流与交换台不替换商店、残钥或其它本层事件。
  for (const kind of ['rift', 'exchange'] as const) {
    const usedFloors = kind === 'rift' ? s.riftUsedFloors : s.exchangeUsedFloors;
    if (!usedFloors?.includes(f) && specialEventFloors(s.seed, kind).includes(f)) s.tiles[take(far)].kind = kind;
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
  let deathTotem: Tile | null = null;
  for (const type of p.totemTypes) {
    const t = s.tiles[take(far)];
    t.revealed = true;
    if (type === 'magic') {
      t.kind = 'totemMagic';
      t.totem = { charges: TOTEM_MAGIC_CHARGES, dmg: magicTotemDamage(f) };
      say(s, 'log.totem.spawn', { dmg: t.totem!.dmg!, charges: TOTEM_MAGIC_CHARGES, tick: HAZARD_TICK }, 'bad');
    } else if (type === 'death') {
      t.kind = 'totemDeath';
      t.totem = { atk: deathAuraAtk(f), def: deathAuraDef(f) };
      deathTotem = t;
      say(s, 'log.totem.death.spawn', { atk: t.totem!.atk!, def: t.totem!.def! }, 'bad');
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
    if (SHOP_KINDS.includes(kind as ShopKind)) {
      t.stock = { ...EVENT_STOCK[kind as ShopKind] };
      // 遗物商店摆出三件：生成时按当前层稀有度权重掷定，购买前可见品级与价格，点哪件买哪件。
      if (kind === 'shopRelic') {
        t.relicOffer! = rollRelicChoices(s);
        t.stock!.relic = t.relicOffer!.length;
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
    say(s, 'log.mini.spawn', { mob: ref('mob.' + t.mob!.id + '.name') }, 'bad');
  }
  for (let k = 0; k < p.monsters; k++) {
    const t = s.tiles[take()];
    t.kind = 'monster';
    t.mob = makeMob(s, f, d, 'monster');
    applyDeathAura(t, deathTotem);
  }
  for (let k = 0; k < p.traps; k++) s.tiles[take()].kind = 'trap';
  // 旧档的未生成楼层可能保存了旧排期；生成时以现行额度和判定为准。
  p.chests = planChestCount(bellChestCount(s, f));
  for (let k = 0; k < p.chests; k++) {
    const tile = s.tiles[take()];
    tile.kind = 'chest'; tile.chest = { type: 'bellRelic' };
  }
  if (p.chests > 0) s.growth.bellFloors.push(f);
  // 只有补给层保底一瓶；任何主线层最多一瓶，普通层出药与深度脱钩。
  const medicineChance = s.difficulty === 'easy' ? .56 : .50;
  const medicine = f === 1 || isBossFloor(f) && !isFinalFloor(f) || rand(s) < medicineChance;
  for (let k = 0; k < p.drops; k++) {
    s.tiles[take()].kind = k === 0 && medicine ? 'potion' : pick(s, ['bomb', 'scroll']);
  }
  // 墓园：整层怪物都带一管半血复活，Boss 与精英也不例外。
  if (p.revive) {
    for (const t of s.tiles) {
      if (t.mob && !t.mob!.finalBoss) t.mob!.reviveHp = Math.max(1, Math.ceil(t.mob!.maxHp * GRAVE_REVIVE_PCT));
    }
  }

  recalc(s);
  s.generated = true;
}

// 可见的首领机关不属于暗格威胁；启用条件与伤害上限共用同一份状态。
const arenaBoss = (s: GameState) => s.tiles.find(t => t.kind === 'boss' && t.mob && t.mob.hp > 0);
const activeNode = (s: GameState, kind: BossNodeKind) => s.tiles.find(t => t.kind === 'bossNode' && t.bossNode === kind && !t.used);
const halfHealth = (m: Mob) => Math.ceil(m.maxHp / 2);
const isMidFightNode = (kind: BossNodeKind) => kind !== 'outerSeal' && kind !== 'furnace';
export function bossNodeReady(s: GameState, node: Tile) {
  const boss = arenaBoss(s)?.mob;
  return node.kind === 'bossNode' && !!node.bossNode && !node.used && !!boss
    && (!isMidFightNode(node.bossNode) || boss.hp <= halfHealth(boss));
}
function bossMidNode(s: GameState) {
  return s.tiles.find(t => t.kind === 'bossNode' && t.bossNode && !t.used && isMidFightNode(t.bossNode));
}
function arenaDamageCap(s: GameState, m: Mob): number {
  if (!m.boss) return Infinity;
  if (m.finalBoss) return heartOpeningCap(m);
  if (activeNode(s, 'outerSeal')) return 0;
  return bossMidNode(s) ? Math.max(0, m.hp - halfHealth(m)) : Infinity;
}
function arenaHitFeedback(s: GameState, m: Mob, before: number, out: GameEvent[]) {
  if (!m.boss) return;
  const mid = bossMidNode(s);
  if (mid && before > halfHealth(m) && m.hp === halfHealth(m)) {
    say(s, 'log.boss.node.lit', { node: ref('tile.bossNode.' + mid.bossNode) }, 'warn');
    ev(out, 'bossNodeLit', { i: mid.i });
  }
  const furnace = activeNode(s, 'furnace');
  if (furnace && !furnace.bossNodeFlared) {
    furnace.bossNodeFlared = true;
    applyBurn(s, 3);
    say(s, 'log.boss.node.flare', 'bad');
    ev(out, 'status', { id: 'burn' });
  }
}
function takeBossImpact(s: GameState, raw: number, t: Tile, out: GameEvent[]) {
  const absorb = Math.min(Math.max(0, s.player.shield || 0), raw);
  if (absorb > 0) {
    s.player.shield -= absorb;
    say(s, 'log.shield.absorb', { n: absorb }, 'good');
    ev(out, 'shieldAbsorb', { amount: absorb });
  }
  if (raw > absorb) hurt(s, raw - absorb, out, 'mob', t.i, t.mob?.id);
}

export function bossPressure(s: GameState, m: Mob) {
  if (s.rift || !m.boss || m.finalBoss || m.hp <= 0) return null;
  const stage = Number(m.pressureHandled ?? 0);
  const offset = s.difficulty === 'hard' ? 2 : s.difficulty === 'easy' ? -2 : 0;
  if (s.floor === 10 && !stage && m.hp < m.maxHp) return { kind: 'breath', raw: 5 + offset, stage: 1 } as const;
  if (s.floor === 20 && !stage && m.hp <= halfHealth(m)) {
    const live = activeNode(s, 'furnace') || s.tiles.some(t => t.kind === 'totemDeath' && !t.used);
    return { kind: 'surge', raw: (live ? 10 : 3) + offset, stage: 1 } as const;
  }
  if (s.floor === 30 && !stage && !bossMidNode(s) && m.hp <= halfHealth(m)) return { kind: 'rupture', raw: 9 + offset, stage: 1 } as const;
  if (s.floor === 40 && stage < 2 && !activeNode(s, 'outerSeal')) {
    if (!stage && m.hp < m.maxHp && m.hp > halfHealth(m)) return { kind: 'verdict', raw: 6 + offset, stage: 1 } as const;
    if (!bossMidNode(s) && m.hp <= halfHealth(m)) return { kind: 'verdict', raw: 9 + offset, stage: 2 } as const;
  }
  return null;
}

function resolveBossPressure(s: GameState, t: Tile, out: GameEvent[], bomb: boolean) {
  const m = t.mob!;
  const intent = bossPressure(s, m);
  if (!intent) return;
  m.pressureHandled = intent.stage;
  const interrupt = bomb && (intent.kind === 'breath' || intent.kind === 'rupture');
  if (!interrupt) takeBossImpact(s, intent.raw, t, out);
  say(s, interrupt ? 'log.boss.pressure.interrupt' : 'log.boss.pressure.hit', { n: intent.raw }, 'warn');
  ev(out, 'bossPressure', { kind: intent.kind, answer: interrupt ? 'bomb' : 'endure' });
}

export function answerBossPressure(s: GameState, i: number, reserve: 'shield' | 'potion' = 'shield') {
  const out: GameEvent[] = [];
  if (bossFightIndex(s) !== i || i < 0) return out;
  const t = s.tiles[i];
  const m = t.mob!;
  const intent = bossPressure(s, m);
  if (!intent || !['breath', 'surge', 'verdict'].includes(intent.kind)) return out;
  if (intent.kind === 'surge' && s.player.scrolls < 1) return out;
  if (intent.kind === 'verdict') {
    if (reserve === 'potion') {
      if (!s.player.potions) return out;
      s.player.potions--; // 用药瓶引开机关：不回复、不触发喝药成长。
    } else {
      if (s.player.shield < 3) return out;
      s.player.shield -= 3;
    }
  }
  if (intent.kind === 'surge') s.player.scrolls--;
  m.pressureHandled = intent.stage;
  s.stats.turns++;
  tickStatuses(s, out);
  if (intent.kind === 'breath' && s.status === 'playing') takeBossImpact(s, 2, t, out);
  if (s.status === 'playing') say(s, 'log.boss.pressure.answer', 'good');
  ev(out, 'bossPressure', { kind: intent.kind, answer: intent.kind === 'surge' ? 'scroll' : intent.kind === 'verdict' ? reserve : 'brace' });
  return out;
}

function bossBombImpact(s: GameState, m: Mob) {
  const p = s.player;
  return Math.max(1, Math.round(incoming(p, m) * p.takeMul * .5) - p.takeFlat);
}

export function bossBombRecoil(s: GameState, m: Mob) {
  const cap = arenaDamageCap(s, m);
  if (!m.boss || m.finalBoss || s.rift || !cap) return 0;
  const intent = bossPressure(s, m);
  const pressure = intent && (intent.kind === 'surge' || intent.kind === 'verdict') ? intent.raw : 0;
  const retaliation = Math.min(bombDamage(s, m), cap) >= m.hp ? 0 : bossBombImpact(s, m);
  return Math.max(0, pressure + retaliation - Math.max(0, s.player.shield || 0));
}

function clearBossNode(s: GameState, t: Tile, out: GameEvent[], bomb: boolean) {
  const kind = t.bossNode!;
  const target = arenaBoss(s);
  const boss = target?.mob;
  t.used = true; t.kind = 'empty';
  if (kind === 'furnace') for (const tile of s.tiles) tile.fire = false;
  if (boss && isMidFightNode(kind)) boss.recoveryCaught = false;
  if (!bomb) {
    if (kind === 'riftHeat') { applyBurn(s, 4); ev(out, 'status', { id: 'burn' }); }
    if (kind === 'riftTotem' || kind === 'outerSeal' || kind === 'innerSeal') { applyDefBreak(s); ev(out, 'status', { id: 'defBreak' }); }
    if (kind === 'riftGrave' && boss) {
      if (s.player.scrolls > 0) {
        s.player.scrolls--;
        boss.reviveHp = 0;
        say(s, 'log.boss.node.bind', 'good');
      } else {
        applyDefBreak(s);
        say(s, 'log.boss.node.unbound', 'warn');
        ev(out, 'status', { id: 'defBreak' });
      }
    }
  }
  if (bomb && kind === 'innerSeal' && target && boss) {
    boss.def = Math.max(0, boss.def - 4);
    say(s, 'log.boss.innerBacklash', 'warn');
    takeBossImpact(s, 7, target, out);
  }
  say(s, 'log.boss.node.cleared', { node: ref('tile.bossNode.' + kind) }, 'good');
  ev(out, 'bossNodeClear', { i: t.i, kind });
}
function denyWard(s: GameState, out: GameEvent[], i: number) {
  say(s, 'log.boss.node.locked', 'warn');
  return ev(out, 'bossWard', { i });
}

function magicTotemDamage(f: number) {
  return Math.max(1, Math.round(TOTEM_MAGIC_BASE + TOTEM_MAGIC_F * depthOf(f)));
}
const deathAuraAtk = (f: number) => Math.max(1, Math.ceil(depthOf(f) / TOTEM_DEATH_ATK_STEP));
const deathAuraDef = (f: number) => Math.max(1, Math.ceil(depthOf(f) / TOTEM_DEATH_DEF_STEP));

function applyDeathAura(t: Tile, totem: Tile | null): void {
  if (!totem || !t.mob) return;
  t.mob!.atk += totem.totem!.atk!;
  t.mob!.def += totem.totem!.def!;
  t.mob!.aura = { atk: totem.totem!.atk!, def: totem.totem!.def! };
}

// 从随机一点开始长出一簇四连通石墙，避免出现零散的单个墙把路堵成猜谜
function growWallCluster(s: GameState, pool: number[], count: number) {
  if (!pool.length || count <= 0) return;
  const avail = new Set(pool);
  const cluster = [pool[Math.floor(rand(s) * pool.length)]];
  while (cluster.length < count) {
    const frontier: number[] = [];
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
function layFire(s: GameState, pool: number[], count: number = 1) {
  for (let k = 0; k < count; k++) {
    if (s.tiles.filter((t) => t.fire).length >= FIRE_CAP) return;
    layFirePatch(s, pool);
  }
}
function layFirePatch(s: GameState, pool: number[]) {
  if (!pool.length) return;
  const avail = new Set(pool);
  const dry = pool.filter((i) => !s.tiles[i].fire);
  const src = dry.length ? dry : pool;
  const anchor = src[Math.floor(rand(s) * src.length)];
  const { x, y } = xy(anchor);
  const cells: number[] = [];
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
function say(s: GameState, key: string, params?: unknown, tone: Tone = 'info') {
  if (typeof params === 'string') { tone = params as Tone; params = null; }
  s.log.push({ id: ++s.logId, k: key, p: params as Record<string, unknown> | null, tone });
  if (s.log.length > 40) s.log.shift();
  // 完整历史：给“本局日志落盘”用，不走 UI
  const st = s as unknown as { history?: { f: number; t: number; k: string; p: Record<string, unknown> | null }[] };
  if (!st.history) st.history = [];
  st.history.push({ f: s.floor, t: s.stats.turns, k: key, p: params as Record<string, unknown> | null });
  if (st.history.length > 2000) st.history.shift();
}
const ev = (list: GameEvent[], type: string, data: Record<string, unknown> = {}): GameEvent[] => { list.push({ type, ...data }); return list; };

export function specialEventFloors(seed: number, kind: 'rift' | 'exchange'): number[] {
  if (kind === 'rift') {
    // 留出前十层学习空间，不在 31–39 层的结局探索中穿插副本。
    // 前两处最少相隔 8 层；第三处只在四分之一种子中排到深层。
    const floors = [11 + hash32(seed, 0x7b31) % 7, 25 + hash32(seed, 0x7b32) % 5];
    if (hash32(seed, 0x7b35) % 4 === 0) floors.push(42 + hash32(seed, 0x7b33) % 6);
    return floors;
  }
  return [[7,11],[16,23],[26,33],[37,45]].map(([from,to], i) => {
    const floors = Array.from({length:to-from+1}, (_, k) => from+k).filter(f => !isBossFloor(f));
    return floors[hash32(seed, 0x55a2 + i) % floors.length];
  });
}

export const riftName = (room: RiftRoom) => tr('rift.room.' + room);
export function riftExitReady(s: GameState) {
  if (s.rift?.room === 'spiral') return s.tiles.some(t => t.kind === 'riftExit' && t.revealed);
  return !!s.rift && (s.rift.room !== 'swamp' && s.rift.room !== 'plaza' || s.bossDown);
}

export function enterRift(s: GameState, i: number): GameEvent[] {
  const out: GameEvent[] = [];
  const t = s.tiles[i];
  if (s.status !== 'playing' || s.rift || s.forcedCombat >= 0 || s.riftUsedFloors?.includes(s.floor) || t?.kind !== 'rift' || !t.revealed || t.used) return out;
  t.used = true;
  t.kind = 'empty';
  (s.riftUsedFloors ??= []).push(s.floor);
  const home: BoardSnapshot = {
    tiles: s.tiles, generated: s.generated, hasKey: s.hasKey, stairsFound: s.stairsFound, stairsIndex: s.stairsIndex,
    bossDown: s.bossDown, flags: s.flags, solved: s.solved, solvedFlags: s.solvedFlags, chestFound: s.chestFound,
    hazardClock: s.hazardClock, plan: s.plan, shield: s.player.shield, firstKill: s.relicState.firstKill, bombRebate: s.floorBombRebate ?? 0,
  };
  const unseen = RIFT_ROOMS.filter(room => !s.riftSeen?.includes(room));
  const room = pick(s, unseen.length ? unseen : RIFT_ROOMS.slice());
  s.riftSeen = [...new Set([...(unseen.length ? s.riftSeen ?? [] : []), room])];
  s.rift = { room, home, ...(room === 'cinder' ? { timeLeft: 7 + hash32(s.seed, 0x72af + s.floor) % 3 } : {}) };
  if (room === 'spiral') s.rift.spiralLayout = 'vortex';
  resetBoard(s);
  s.plan = undefined;
  if (room === 'spiral') generateRiftBoard(s, 0);
  if (hasRelic(s, 'riftPass')) gainShield(s, 3, out);
  say(s, 'log.rift.enter', { room: ref('rift.room.' + room) }, 'magic');
  return ev(out, 'riftTravel', { room });
}

function exitRift(s: GameState, i: number, out: GameEvent[]) {
  if (s.forcedCombat >= 0 || !s.rift || !riftExitReady(s)) { say(s, 'log.rift.locked', 'warn'); return ev(out, 'deny'); }
  if (s.rift.room === 'plaza') {
    s.rift.room = 'vault';
    resetBoard(s);
    say(s, 'log.rift.vault', 'good');
    return ev(out, 'riftTravel', { room: 'vault' });
  }
  const { shield, firstKill, bombRebate, ...home } = s.rift.home;
  s.rift = null;
  Object.assign(s, home);
  s.player.shield = shield;
  s.relicState.firstKill = firstKill;
  s.floorBombRebate = bombRebate;
  closePending(s);
  s.mode = 'explore';
  syncRelicMods(s);
  say(s, 'log.rift.return', 'magic');
  return ev(out, 'riftTravel', { i, room: null });
}

function makeRiftMob(s: GameState, id: 'swampCrawler' | 'kingdomGuard' | 'mimic'): Mob {
  const depth = depthOf(s.floor), power = DIFFICULTIES[s.difficulty].power;
  const boss = id !== 'mimic';
  const hp = Math.round(((id === 'kingdomGuard' ? 18 : boss ? 14 : 7) + depth * (boss ? 2.4 : 1.35)) * power);
  return { id, icon: id === 'kingdomGuard' ? 'guardian' : id === 'mimic' ? 'chest' : 'venom', race: id === 'kingdomGuard' ? 'construct' : 'beast',
    hp, maxHp: hp, atk: Math.max(2, Math.round((2 + depth * (boss ? 0.55 : 0.36)) * power)), def: Math.min(4, Math.floor(depth / 5) + (id === 'kingdomGuard' ? 1 : 0)),
    xp: boss ? 12 : 4, gold: boss ? 20 + s.floor : 8 + Math.floor(s.floor / 2), burn: 0,
    poison: id === 'swampCrawler' ? 2 : 0, boss, elite: false, mini: false };
}

function generateRiftBoard(s: GameState, first: number) {
  const room = s.rift!.room;
  if (room === 'spiral') {
    for (const tile of buildSpiral(s)) tile.mob = makeMob(s, s.floor, DIFFICULTIES[s.difficulty], 'monster');
    if (!isSpiralFrontier(s)) s.rift!.fogStage = 0;
    recalc(s);
    s.generated = true;
    return;
  }
  const safe = new Set([first, ...around(s, first)]);
  const pool = shuffle(s, s.tiles.map(t => t.i).filter(i => !safe.has(i)));
  function place(kind: string, revealed = false) {
    const t = s.tiles[pool.pop()!];
    t.kind = kind; t.revealed = revealed;
    return t;
  }
  place('riftExit', true);
  if (room === 'swamp' || room === 'plaza') {
    place('boss', true).mob = makeRiftMob(s, room === 'swamp' ? 'swampCrawler' : 'kingdomGuard');
    for (let i = 0; i < (room === 'plaza' ? 18 : 5); i++) place('trap');
    for (let i = 0; i < (room === 'plaza' ? 10 : 8); i++) place(i % 3 === 0 ? 'corpse' : 'bones');
    for (let i = 0; i < (room === 'plaza' ? 5 : 3); i++) place('monster').mob = makeMob(s, s.floor, DIFFICULTIES[s.difficulty], 'monster');
    place('potion'); place('scroll');
  } else if (room === 'vault') {
    for (const type of ['vaultRelic', 'vaultSupply', 'vaultGold']) place('chest', true).chest = { type };
  } else if (room === 'reliquary') {
    for (const type of ['bellBlood', 'bellGold', 'bellBomb']) place('chest', true).chest = { type };
  } else if (room === 'cinder') {
    for (let i = 0; i < 7; i++) place('trap');
    for (const type of ['riftSupply', 'riftSupply', 'cinderMedicine']) place('chest').chest = { type };
  } else {
    for (let i = 0; i < 4; i++) {
      const t = place('chest');
      t.chest = i < 2 ? relicChest() : { type: 'riftSupply' };
      t.mimic = rand(s) < 0.28;
    }
  }
  recalc(s);
  s.generated = true;
}

function applySwampPoison(s: GameState, out: GameEvent[]) {
  if (s.rift?.room !== 'swamp' || !applyPoison(s, 1, 'add')) return;
  ev(out, 'status', { id: 'poison' });
}

function riftPulse(s: GameState, out: GameEvent[]) {
  if (s.status !== 'playing') return;
  if (s.rift?.room === 'swamp') {
    applySwampPoison(s, out);
    tickPoison(s, out);
  } else if (s.rift?.room === 'cinder' && (s.rift.timeLeft ?? 0) > 0) {
    const timeLeft = (s.rift.timeLeft ?? 0) - 1;
    s.rift.timeLeft = timeLeft;
    if (timeLeft === 0) {
      for (const t of s.tiles) if (t.kind === 'chest' && !t.used) { t.kind = 'empty'; t.chest = null; }
      say(s, 'log.rift.cinderCold', 'warn');
      ev(out, 'riftCinderCold');
    }
  }
}

export function riftOffering(s: GameState, i: number) {
  const type = s.tiles[i]?.chest?.type;
  if (s.rift?.room !== 'reliquary') return null;
  if (type === 'bellBlood') {
    const cost = Math.max(4, Math.ceil(maxHpOf(s.player) * .16));
    return { type, cost, canPay: s.player.hp > cost && relicPool(s).some(r => r.rarity !== 'legendary') };
  }
  if (type === 'bellGold') {
    const cost = 12 + s.floor;
    return { type, cost, canPay: s.player.gold >= cost };
  }
  return type === 'bellBomb' ? { type, cost: 1, canPay: s.player.bombs > 0 } : null;
}

export function remainingThreats(s: GameState) {
  return s.tiles.filter((t) => isThreat(t) && !t.used && !(t.mob && t.mob!.hp <= 0)).length;
}
// 旗子上限＝难度固定基数 + 事件投资。投资本身封顶，否则金币够多就能把旗插满整层。
export const flagBonusLeft = (s: GameState) =>
  Math.max(0, FLAG_BONUS_CAP - Math.min(FLAG_BONUS_CAP, s.flagBonus || 0));
export function flagCap(s: GameState) {
  return START_FLAGS + Math.min(FLAG_BONUS_CAP, s.flagBonus || 0);
}
// 剩余暗格全是威胁＝安全格已全部翻开，等价于扫雷已经解出。
// 这时还让玩家自己踩陷阱，是在惩罚一次成功的推理。
// 石墙是明面上的结构、永远不是威胁，不提它不构成信息缺口，不该拖住识破。
export function boardSolved(s: GameState) {
  return s.generated && s.tiles.every((t) => t.kind === 'void' || isReachableTile(s, t.i) && (t.revealed || isThreat(t) || t.kind === 'wall'
    || t.kind === 'wheel' || t.kind === 'sacrifice'));
}

// 石墙的解锁只看非墙邻居：墙簇内部若全是墙，也视为已满足条件，
// 否则中心格永远等不到「邻格全部揭示」，整簇就成了死结。
// 插旗等同「这一格已经处理过」：旗子挡的是误踩，不该把相邻石墙一起锁死。
export function wallOpen(s: GameState, i: number) {
  return around(s, i).every((j) => {
    const t = s.tiles[j];
    return t.kind === 'wall' || t.revealed || t.flagged;
  });
}

// 火焰的灼烧：随深度成长，防御只能抵掉一半。踩一次就熄灭，不追着人烧。
export function fireDamage(s: GameState) {
  return Math.max(1, Math.round(FIRE_BASE + FIRE_F * depthOf(s.floor) - Math.floor(s.player.def / 2)));
}

export function doorTarget(s: GameState) {
  let f = Math.max(1, s.floor - DOOR_BACK);
  if (isBossFloor(f)) f--;
  return Math.max(1, f);
}

// ---------- 机关时钟 ----------
// 只按「花掉的操作」走表：标记、切换模式、查看预演都不推进机关，
// 所以玩家永远能通过思考换时间，压力只来自真正落子。
export function tickHazards(s: GameState, out: GameEvent[]) {
  s.hazardClock = (s.hazardClock || 0) + 1;
  if (s.hazardClock < HAZARD_TICK) return out;
  s.hazardClock = 0;
  pulseMagicTotems(s, out);
  if (s.status === 'playing') pulseSummonTotems(s, out);
  if (s.status === 'playing') spreadFire(s, out);
  return out;
}

function pulseMagicTotems(s: GameState, out: GameEvent[]) {
  for (const t of s.tiles) {
    if (s.status !== 'playing') return;
    if (t.kind !== 'totemMagic' || t.used || !t.totem) continue;
    t.totem!.charges!--;
    say(s, 'log.totem.pulse', { dmg: t.totem!.dmg!, left: t.totem!.charges! }, 'bad');
    ev(out, 'totemPulse', { i: t.i, dmg: t.totem!.dmg!, left: t.totem!.charges! });
    hurt(s, t.totem!.dmg!, out, 'totem', t.i);
    if (t.totem!.charges! <= 0) {
      t.used = true;
      say(s, 'log.totem.spent', 'good');
      ev(out, 'totemSpent', { i: t.i });
    }
  }
}

// 召唤图腾：每拍召一只精锐。精锐必须落在已探明的空格上——亮着的格子不参与数字，
// 否则召唤会凭空改掉玩家刚推理出的邻雷数。找不到空地就跳过这一拍，不消耗次数。
const findDeathTotem = (s: GameState) => s.tiles.find((t) => t.kind === 'totemDeath' && !t.used && t.totem) || null;
function summonSpot(s: GameState) {
  const cand = s.tiles.filter((t) => t.revealed && t.kind === 'empty' && !t.mob && !t.used && !t.fire && !t.relicDrop);
  if (!cand.length) return -1;
  return cand[Math.floor(rand(s) * cand.length)].i;
}
function pulseSummonTotems(s: GameState, out: GameEvent[]) {
  for (const t of s.tiles) {
    if (s.status !== 'playing') return;
    if (t.kind !== 'totemSummon' || t.used || !t.totem) continue;
    const at = summonSpot(s);
    if (at < 0) { say(s, 'log.totem.summon.nospace', 'warn'); continue; }
    t.totem!.charges!--;
    const u = s.tiles[at];
    u.kind = 'elite';
    u.summoned = true;
    u.mob = makeMob(s, s.floor, DIFFICULTIES[s.difficulty], 'elite');
    applyDeathAura(u, findDeathTotem(s));
    say(s, 'log.totem.summon.call', { mob: ref('mob.' + u.mob.id + '.name'), left: t.totem!.charges! }, 'bad');
    ev(out, 'summon', { i: t.i, at });
    if (t.totem!.charges! <= 0) {
      t.used = true;
      say(s, 'log.totem.summon.spent', 'good');
      ev(out, 'totemSpent', { i: t.i });
    }
  }
}

// 火只烧还没翻开的砖：顺着已有火场往相邻暗格爬，遇到墙、阶梯、祭坛、图腾、门自动绕开。
function spreadFire(s: GameState, out: GameEvent[]) {
  const active = s.tiles.filter((t) => t.fire && !t.revealed);
  if (!active.length || active.length >= FIRE_CAP) return;
  const blocked = (n: Tile) => n.revealed || n.fire || n.kind === 'wall' || n.kind === 'stairs'
    || n.kind === 'altar' || n.kind === 'door' || n.kind === 'totemMagic' || n.kind === 'totemDeath'
    || n.kind === 'totemSummon' || n.kind === 'boss';
  const cand: number[] = [];
  for (const t of active) for (const j of neighbors(t.i)) if (!blocked(s.tiles[j])) cand.push(j);
  if (!cand.length) return;
  const j = cand[Math.floor(rand(s) * cand.length)];
  s.tiles[j].fire = true;
  say(s, 'log.fire.spread', 'bad');
  ev(out, 'fireSpread', { i: j });
}

function breakDeathTotem(s: GameState, i: number, out: GameEvent[]) {
  const t = s.tiles[i];
  const atk = t.totem ? t.totem!.atk! : 0, def = t.totem ? t.totem!.def! : 0;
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

function revealSolved(s: GameState, out: GameEvent[]) {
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
  const trapFlags = flagged.filter(i => s.tiles[i].kind === 'trap').length;
  if (trapFlags && !s.player.shield && hasRelic(s, 'trapChalk')) gainShield(s, 2, out);
  const perfect = correct === hidden.length;
  let cutDef = SOLVE_DEF_CUT, cutAtk = 0;
  if (hasRelic(s, 'siegeBreak')) cutDef += Math.min(RELIC_SIEGE_CAP, correct);
  if (hasRelic(s, 'moraleBreak')) cutAtk += Math.min(RELIC_MORALE_CAP, correct);
  if (perfect && hasRelic(s, 'perfectMind')) cutDef += RELIC_MIND_DEF;
  for (const t of s.tiles) {
    const m = t.mob!;
    if (!m || m.hp <= 0) continue;
    const d = Math.min(m.def, cutDef), a = Math.min(m.atk, cutAtk);
    if (!d && !a) continue;
    m.def -= d; m.atk -= a;
    m.cut = { def: d, atk: a };
  }
  const gold = correct || trapFlags ? addGold(s, correct * SOLVE_FLAG_GOLD + (hasRelic(s, 'trapSalvage') ? trapFlags * RELIC_TRAP_FLAG_GOLD : 0), out) : 0;
  const masterGold = masteryRank(s, 'deduction') * 2;
  if (masterGold) addGold(s, masterGold, out);
  if (masteryRank(s, 'foresight')) gainShield(s, masteryRank(s, 'foresight'), out);
  let xp = perfect ? SOLVE_PERFECT_XP : 0;
  if (perfect && hasRelic(s, 'perfectMind')) xp += RELIC_MIND_XP;
  if (correct && hasRelic(s, 'tally')) xp += correct * RELIC_TALLY_XP;
  if (xp) gainXp(s, xp, out);
  if (perfect) {
    s.player.focus = FOCUS_TURNS;
    if (!s.player.scrolls && hasRelic(s, 'chalkCase')) { s.player.scrolls++; ev(out, 'item', { item: 'scroll' }); }
    gainSanity(s, 5 + (hasRelic(s, 'mindBell') ? 5 : 0), out);
    say(s, 'log.focus', 'good');
  }
  if (perfect && hasRelic(s, 'chronicle')) {
    const h = heal(s, Math.ceil(maxHpOf(s.player) * RELIC_CHRONICLE_HEAL), out);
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
function shopMult(s: GameState, id: string) {
  return (hasRelic(s, 'deepPockets') ? 0.75 : 1)
    * (hasRelic(s, 'greedyHeart') ? GREEDY_HEART_SHOP : 1)
    * (id === 'bomb' && hasRelic(s, 'torch') ? RELIC_TORCH_SHOP : 1);
}
// 成长品同时有递增价格和明确的本局购买上限。
const SHOP_GROWTH: Record<string, number> = { whet: 1.8, plate: 2.2, elixir: 1.5, shield: 1.3 };
export function shopGrowthLeft(s: GameState, id: string) {
  if (id !== 'whet' && id !== 'plate' && id !== 'elixir') return Infinity;
  return Math.max(0, GROWTH_LIMITS[id] - (s.bought[id] ?? 0));
}
export function shopPrice(s: GameState, id: string) {
  const item = SHOP.find((x) => x.id === id) as ShopItem | undefined;
  if (!item) return 0;
  const grow = Math.pow(SHOP_GROWTH[id] || 1, (s && s.bought && s.bought[id]) || 0);
  // 折扣可能带出小数，统一取整到 5，避免 23、54 这类零碎价格
  const mult = shopDepthMult(s ? s.floor : 1) * shopMult(s, id);
  return Math.max(5, Math.round(item.base * mult * grow / 5) * 5);
}
export function relicPrice(s: GameState, rarity: RelicRarity) {
  const mult = shopDepthMult(s ? s.floor : 1) * shopMult(s, 'relic');
  return Math.max(5, Math.round((RELIC_PRICE[rarity] || RELIC_PRICE.common) * mult / 5) * 5);
}

// 角斗士：每次永久获得攻击力都额外 +1；失去攻击力（如静默誓约）不返还。
// 所有「加攻」都必须走这里，否则天赋会时灵时不灵。
export const masteryRank = (s: GameState, id: string): number => s.mastery?.[id] ?? 0;

function addAtk(s: GameState, n: number) {
  if (!n) return 0;
  const gain = n;
  s.player.atk += gain;
  return gain;
}

function gainXp(s: GameState, amount: number, out: GameEvent[]) {
  const p = s.player;
  const lv0 = p.lv;
  p.xp += amount;
  while (p.xp >= p.xpNext) {
    p.xp -= p.xpNext;
    p.lv++;
    p.xpNext = BAL.lvXp + BAL.lvXpF * (p.lv - 1);
    const grow = p.lv <= GROWTH_LIMITS.level;
    const hpUp = grow ? BAL.lvHp : 0;
    p.maxHp += hpUp;
    p.hp = Math.min(maxHpOf(p), p.hp + hpUp);
    const atkUp = grow && p.lv % BAL.lvAtkEvery === 0 ? addAtk(s, BAL.lvAtk) : 0;
    const defUp = grow && p.lv % BAL.lvDefEvery === 0;
    if (defUp) p.def++;
    say(s, !grow ? 'log.levelup.cap' : defUp ? 'log.levelup.def' : 'log.levelup', { lv: p.lv, atk: atkUp, hp: hpUp, def: 1 }, 'good');
    ev(out, 'levelup', { lv: p.lv });
  }
  // 生命上限长了，血气方刚的派生攻击要跟着长
  if (p.lv > lv0) syncRelicMods(s);
}

// ---------- 升级奖励 ----------
const RARITY_ORDER: Rarity[] = ['common', 'rare', 'epic'];

// 升级奖励的稀有度曲线：史诗刻意压低（第 1 层 5%，第 30 层 15%），
// 让「史诗档」是一局里少数几次的惊喜，而不是每次三选一都有。
export const LEVEL_RARITY_START = { common: 70, rare: 25, epic: 5 };
export const LEVEL_RARITY_END = { common: 40, rare: 45, epic: 15 };
export function levelRarityWeights(f: number) {
  const t = Math.min(1, Math.max(0, ((f || 1) - 1) / (MAX_FLOOR - 1)));
  return {
    common: LEVEL_RARITY_START.common + (LEVEL_RARITY_END.common - LEVEL_RARITY_START.common) * t,
    rare: LEVEL_RARITY_START.rare + (LEVEL_RARITY_END.rare - LEVEL_RARITY_START.rare) * t,
    epic: LEVEL_RARITY_START.epic + (LEVEL_RARITY_END.epic - LEVEL_RARITY_START.epic) * t,
  };
}

// 每张卡独立掷稀有度；带 minRarity 的项（如每击杀经验、每层成长）不会掉到更低的档
function rollLevelRarity(s: GameState, stat: LevelStat): Rarity {
  const w = levelRarityWeights(s.floor);
  const total = RARITY_ORDER.reduce((a, id) => a + w[id], 0);
  let x = rand(s) * total;
  let got: Rarity = 'common';
  for (const id of RARITY_ORDER) { x -= w[id]; if (x < 0) { got = id; break; } }
  const floor = stat && stat.minRarity ? RARITY_ORDER.indexOf(stat.minRarity) : 0;
  return RARITY_ORDER[Math.max(floor, RARITY_ORDER.indexOf(got))];
}

export // 出现权重：带 minRarity 的项（史诗/稀有起步）还要乘上它所在档位的概率，
// 否则「只出史诗」会变成「每批都有史诗」，反而比普通牌更常见。
function levelDrawWeight(s: GameState, id: string) {
  const st = levelStat(id);
  const base = LEVEL_WEIGHT[id] || 1;
  if (!st || !st.minRarity) return base;
  const w = levelRarityWeights(s.floor);
  const total = RARITY_ORDER.reduce((a, k) => a + w[k], 0);
  return base * (w[st.minRarity] / total);
}

export function rollLevelChoices(s: GameState, exclude: string[] = []) {
  const all = LEVEL_STATS.map((st) => st.id);
  const fresh = all.filter((id) => !exclude.includes(id));
  const items = (fresh.length >= LEVEL_DRAW_COUNT ? fresh : all.slice()).slice();
  const picks: string[] = [];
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

function openLevelOffer(s: GameState, out: GameEvent[]) {
  s.levelOffers = Math.max(0, (s.levelOffers || 0) - 1);
  s.levelChoices = rollLevelChoices(s);
  s.levelReroll = 0;
  say(s, 'log.level.offer', 'magic');
  return ev(out, 'levelOffer', { ids: s.levelChoices });
}

export const levelRerollCost = (s: GameState) => LEVEL_REROLL_BASE + LEVEL_REROLL_STEP * (s.levelReroll || 0);

export function rerollLevel(s: GameState) {
  const out: GameEvent[] = [];
  if (s.status !== 'playing' || !Array.isArray(s.levelChoices)) return out;
  const cost = levelRerollCost(s);
  if (s.player.gold < cost) { say(s, 'log.no.gold', 'warn'); return ev(out, 'deny'); }
  s.player.gold -= cost;
  traceGold(s, -cost);
  syncRelicMods(s);
  s.levelReroll = (s.levelReroll || 0) + 1;
  const prev = s.levelChoices.map(levelChoiceStat);
  s.levelChoices = rollLevelChoices(s, prev);
  return ev(out, 'reroll', { cost });
}

export function chooseLevel(s: GameState, id: string) {
  const out: GameEvent[] = [];
  if (s.status !== 'playing' || !Array.isArray(s.levelChoices) || !s.levelChoices.includes(id)) return out;
  const stat = levelChoiceStat(id), rarity = levelChoiceRarity(id), n = levelChoiceAmount(id);
  const p = s.player;
  let gain = n;
  if (stat === 'atk') gain = addAtk(s, n);
  else if (stat === 'def') p.def += n;
  else if (stat === 'maxHp') { p.maxHp += n; p.hp = Math.min(maxHpOf(p), p.hp + n); }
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
function hurt(s: GameState, amount: number, out: GameEvent[], source: string, at: number = -1, mobId: string | null = null) {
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

function applyMobDebuff(s: GameState, m: Mob, out: GameEvent[]) {
  if (!m) return;
  if (m.burn) { applyBurn(s, m.burn); say(s, 'log.burn.apply', { n: m.burn }, 'bad'); ev(out, 'status', { id: 'burn' }); }
  if (m.poison) { applyPoison(s, m.poison); say(s, 'log.poison.apply', { n: m.poison }, 'bad'); ev(out, 'status', { id: 'poison' }); }
  if (m.mini) { applyDefBreak(s); say(s, 'log.defbreak.apply', 'bad'); ev(out, 'status', { id: 'defBreak' }); }
}

function heal(s: GameState, amount: number, out: GameEvent[]) {
  const p = s.player;
  const real = Math.max(0, Math.min(amount, maxHpOf(p) - p.hp));
  p.hp += real;
  if (real > 0) ev(out, 'heal', { amount: real });
  return real;
}

// 金币流水：只记“变化”，用来复盘经济为什么膨胀
function traceGold(s: GameState, d: number) {
  const st = s as unknown as { trace?: { f: number; t: number; d: number; g: number }[] };
  if (!st.trace) st.trace = [];
  st.trace.push({ f: s.floor, t: s.stats.turns, d, g: s.player.gold });
  if (st.trace.length > 5000) st.trace.shift();
}

function addGold(s: GameState, amount: number, out: GameEvent[]) {
  const real = Math.round(amount * (hasRelic(s, 'mint') ? 1.5 : 1));
  s.player.gold += real;
  traceGold(s, real);
  s.stats.goldEarned += real;
  syncRelicMods(s);
  ev(out, 'gold', { amount: real });
  return real;
}

/* ─────────── 理智与状态 ─────────── */
export const sanityState = (s: GameState) => sanityStateAt(s?.player?.sanity ?? SANITY_START);
export function syncStatus(s: GameState) {
  const p = s.player;
  if (!p) return;
  const mind = sanityStateAt(p.sanity);
  const penalty = mind === 'breakdown' ? SANITY_BREAKDOWN_DEF_PENALTY : mind === 'despair' ? SANITY_DESPAIR_DEF_PENALTY : 0;
  p.defPenalty = (p.defBreak?.amount ?? 0) + penalty;
  p.hp = Math.min(p.hp, maxHpOf(p));
}
export function defOf(s: GameState) {
  const p = s.player;
  return Math.max(0, (p.def || 0) - (p.defPenalty || 0));
}
function sanityCross(s: GameState, before: number, out: GameEvent[]) {
  const a = sanityStateAt(before);
  const b = sanityState(s);
  if (a === b) return;
  if (a === 'breakdown') say(s, 'log.sanity.breakdown.recover', 'good');
  else if (b) say(s, 'log.sanity.' + b, 'bad');
  else if (a) say(s, 'log.sanity.calm', 'good');
  ev(out, 'sanity', { value: s.player.sanity, state: b });
}
export function loseSanity(s: GameState, n: number, out: GameEvent[]) {
  const p = s.player;
  if (!p || !Number.isFinite(p.sanity) || n <= 0) return;
  const before = p.sanity;
  p.sanity = Math.max(0, before - n);
  sanityCross(s, before, out);
  syncStatus(s);
}
export function gainSanity(s: GameState, n: number, out: GameEvent[]) {
  const p = s.player;
  if (!p || !Number.isFinite(p.sanity) || n <= 0) return;
  const before = p.sanity;
  p.sanity = Math.min(s.sanityMax || SANITY_MAX, before + n);
  sanityCross(s, before, out);
  syncStatus(s);
}
export function applyBurn(s: GameState, value: number) {
  const p = s.player;
  const dmg = Math.max(1, (value || BURN_DMG) - (hasRelic(s, 'wetFelt') ? 1 : 0));
  if (p.burn) { p.burn.turns = Math.min(10, p.burn.turns + BURN_TURNS); p.burn.dmg = Math.max(p.burn.dmg, dmg); }
  else p.burn = { turns: BURN_TURNS, dmg };
}
export function applyPoison(s: GameState, value: number, mode: 'refresh' | 'add' = 'refresh') {
  const p = s.player;
  if ((p.antidotes || 0) > 0) {
    p.antidotes--;
    say(s, 'log.antidote.auto', 'good');
    return false;
  }
  const dmg = Math.max(1, (value || 1) - (hasRelic(s, 'wormwood') ? 1 : 0));
  const current = p.poison?.dmg ?? 0;
  p.poison = { turns: POISON_TURNS, dmg: mode === 'add' ? current + dmg : Math.max(current, dmg) };
  return true;
}
export function applyDefBreak(s: GameState) {
  const p = s.player;
  if (p.defBreak) {
    p.defBreak.turns = Math.min(10, p.defBreak.turns + DEFBREAK_TURNS);
    p.defBreak.amount = Math.min(2, p.defBreak.amount + 1);
  } else p.defBreak = { turns: DEFBREAK_TURNS, amount: 1 };
  syncStatus(s);
}
function tickPoison(s: GameState, out: GameEvent[]) {
  const p = s.player;
  if (!p.poison || p.poison.turns <= 0) return;
  say(s, 'log.poison.tick', { n: p.poison.dmg }, 'bad');
  hurt(s, p.poison.dmg, out, 'poison');
  if (s.status === 'playing' && --p.poison.turns <= 0) p.poison = null;
}
export function tickStatuses(s: GameState, out: GameEvent[]) {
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
  tickPoison(s, out);
  if (s.status !== 'playing') return;
  if (p.defBreak && p.defBreak.turns > 0) {
    p.defBreak.turns--;
    if (p.defBreak.turns <= 0) p.defBreak = null;
    syncStatus(s);
  }
  if (p.focus > 0) p.focus--;
}

// ---------- reveal ----------
// 宝箱＝遗物容器：开箱直接进遗物三选一。只由精英/关底 Boss、寻宝铃与探险家发现。
function lootChest(s: GameState, i: number, out: GameEvent[]) {
  const t = s.tiles[i];
  if (t.mimic) {
    t.mimic = false; t.kind = 'monster'; t.mob = makeRiftMob(s, 'mimic');
    s.pendingCombat = i; s.forcedCombat = i;
    say(s, 'log.rift.mimic', 'bad');
    ev(out, 'encounter', { i });
    return;
  }
  t.used = true;
  s.stats.chests++;
  const type = t.chest?.type;
  if (s.rift?.room === 'vault') {
    for (const other of s.tiles) if (other.i !== i && other.kind === 'chest') other.used = true;
    say(s, 'log.rift.vaultPick', 'good');
    if (type === 'vaultSupply') {
      s.player.bombs += 2; s.player.scrolls += 2; s.player.potions++;
      return;
    }
    if (type === 'vaultGold') { addGold(s, 30 + s.floor * 2, out); return; }
    const pool = relicPool(s);
    const premium = pool.filter(r => r.rarity !== 'common');
    const choices = drawRelics(s, premium.some(r => r.rarity !== 'legendary') ? premium : pool);
    if (!choices.length) { addGold(s, 12, out); return; }
    s.stats.chestRelics++;
    s.relicChoices = choices; s.relicReroll = 0;
    ev(out, 'relicOffer', { ids: choices });
    return;
  }
  const offering = riftOffering(s, i);
  if (offering) {
    for (const other of s.tiles) if (other.kind === 'chest' && riftOffering(s, other.i)) other.used = true;
    const { type, cost } = offering;
    if (type === 'bellBlood') { hurt(s, cost, out, 'offering'); offerRelics(s, out); }
    else if (type === 'bellGold') { s.player.gold -= cost; s.player.potions++; s.player.antidotes++; }
    else { s.player.bombs--; s.player.scrolls += 2; }
    say(s, 'log.rift.offering', 'good');
    ev(out, 'riftOffering', { offering: type, cost });
    return;
  }
  if (type === 'hunterSupplies') {
    s.player.scrolls++;
    say(s, 'log.chest.hunterSupplies', 'good');
    ev(out, 'loot', { i });
    return;
  }
  if (type === 'cinderMedicine') {
    s.player.potions++; s.player.antidotes++;
    say(s, 'log.rift.supply', 'good');
    ev(out, 'loot', { i });
    return;
  }
  if (type === 'riftSupply') {
    s.player.bombs++; s.player.scrolls++;
    say(s, 'log.rift.supply', 'good');
    ev(out, 'loot', { i });
    return;
  }
  say(s, 'log.chest.relic', 'magic');
  ev(out, 'loot', { i });
  const before = s.relicChoices;
  offerRelics(s, out);
  if (s.relicChoices !== before) s.stats.chestRelics++;
  else addGold(s, 12, out);
}

// 地板上的消耗品（药水 / 炸弹 / 卷轴）翻到后点一下直接进包
function pickPotion(s: GameState, i: number, out: GameEvent[]) {
  const t = s.tiles[i];
  t.used = true;
  const kind = t.kind === 'bomb' || t.kind === 'scroll' ? t.kind : 'potion';
  if (kind === 'bomb') {
    const spare = !s.player.bombs && hasRelic(s, 'spareFuse');
    s.player.bombs += spare ? 2 : 1;
    if (spare) ev(out, 'item', { item: 'bomb' });
  } else if (kind === 'scroll') s.player.scrolls++;
  else {
    s.player.potions++;
    if (s.player.hp * 2 <= maxHpOf(s.player) && hasRelic(s, 'patchWrap')) heal(s, 2, out);
  }
  say(s, 'log.pickup.' + kind, 'good');
  ev(out, 'item', { item: kind });
  ev(out, 'loot', { i });
}

function openTile(s: GameState, i: number, out: GameEvent[], opts: OpenOpts = {}) {
  const t = s.tiles[i];
  if (t.revealed || !isReachableTile(s, i)) return;
  // 石墙只能等相邻非墙格全部翻开后手动拆，或者被炸弹强制轰开
  if (t.kind === 'wall' && !opts.force && !wallOpen(s, i)) return;
  if (isSpiralFrontier(s) && !out.some(e => e.type === 'fogLift') &&
      spiralFrontierNeighbors(s, i).some(j => spiralTileState(s, j) === 'fog')) ev(out, 'fogLift', { i });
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
    if (hasRelic(s, 'emberClasp')) gainShield(s, 2, out);
  }

  if (t.kind === 'wall') return;

  if (isMobKind(t.kind)) {
    if (!opts.silent) {
      // 偷袭只发生在「你亲手掀砖」的那一刻：卷轴、识破、连锁展开都是安全探明
      const raw = ambushDamage(p, t.mob!);
      const absorb = Math.min(Math.max(0, p.shield || 0), raw);
      const dmg = raw - absorb;
      const mob = ref('mob.' + t.mob!.id + '.name');
      if (absorb > 0) {
        p.shield = Math.max(0, (p.shield || 0) - absorb);
        say(s, 'log.shield.absorb', { n: absorb }, 'good');
        ev(out, 'shieldAbsorb', { amount: absorb });
      }
      if (dmg > 0) {
        say(s, 'log.ambush', { mob, n: dmg }, 'bad');
        ev(out, 'ambush', { i, dmg });
        hurt(s, dmg, out, 'mob', i, t.mob!.id);
      } else if (raw > 0) {
        say(s, 'log.ambush.shield', { mob }, 'good');
        ev(out, 'ambush', { i, dmg: 0 });
      } else {
        say(s, 'log.ambush.block', { mob }, 'warn');
        ev(out, 'ambush', { i, dmg: 0 });
      }
      if (s.status !== 'playing') return;
      loseSanity(s, 2, out);
      applyMobDebuff(s, t.mob!, out);
      s.pendingCombat = i;
      s.forcedCombat = i;
    } else {
      say(s, 'log.encounter', { mob: ref('mob.' + t.mob!.id + '.name'), hp: t.mob!.hp, atk: t.mob!.atk }, t.kind === 'monster' ? 'warn' : 'bad');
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
  if (t.kind === 'rift' || t.kind === 'exchange') {
    say(s, 'log.discover.' + t.kind, 'magic');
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
  if (EVENT_KINDS.includes(t.kind as EventKind)) {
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
  // 探险家：亲手翻空地时小概率额外发现一只宝箱（每层最多一只）；王国宝库只保留三选一。
  if (t.kind === 'empty' && s.rift?.room !== 'vault' && s.rift?.room !== 'reliquary' && s.rift?.room !== 'cinder' && !opts.silent && hasTalent(s, 'treasureHunter')
    && !s.chestFound && rand(s) < CHEST_FIND_CHANCE) {
    s.chestFound = true;
    t.kind = 'chest';
    const act = actOf(s.floor);
    const found = s.growth.hunterChests[act] ?? 0;
    if (found < HUNTER_RELICS_PER_ACT) {
      s.growth.hunterChests[act] = found + 1;
      t.chest = relicChest();
    } else t.chest = { type: 'hunterSupplies' };
    say(s, 'log.chest.find', 'good');
    ev(out, 'chestFound', { i });
    return;
  }
  if (!opts.noFlood && hiddenThreatCount(s, i) === 0) flood(s, i, out, opts);
}

function flood(s: GameState, start: number, out: GameEvent[], opts: OpenOpts) {
  if (isSpiralFrontier(s)) {
    // 雾边的 0 仍可带开一小片，但单次落子只额外揭开四砖，不会沿走廊跑完一段。
    const queue = [start];
    let remaining = 4;
    for (let k = 0; k < queue.length && remaining; k++) {
      for (const j of spiralFrontierNeighbors(s, queue[k])) {
        const t = s.tiles[j];
        if (t.revealed || t.flagged || isThreat(t) || !isReachableTile(s, j)) continue;
        openTile(s, j, out, { ...opts, silent: true, noFlood: true });
        if (s.status !== 'playing' || --remaining === 0) return;
        if (t.kind === 'empty' && hiddenThreatCount(s, j) === 0) queue.push(j);
      }
    }
    return;
  }
  const stack = [start];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const j of around(s, cur)) {
      const t = s.tiles[j];
      if (t.revealed || t.flagged || !isReachableTile(s, j)) continue;
      if (isThreat(t) || t.kind === 'wall') continue;
      openTile(s, j, out, { ...opts, silent: true });
      if (s.status !== 'playing') return;
      if (t.kind === 'empty' && hiddenThreatCount(s, j) === 0) stack.push(j);
    }
  }
}

// ---------- actions ----------
export function bossFightIndex(s: GameState): number {
  const i = s.forcedCombat;
  const mob = s.tiles[i]?.mob;
  return s.status === 'playing' && mob?.boss && mob.hp > 0 ? i : -1;
}

function engageBoss(s: GameState, t: Tile, out: GameEvent[]) {
  if (!t.mob?.boss || s.forcedCombat === t.i) return;
  s.forcedCombat = s.pendingCombat = t.i;
  say(s, 'log.boss.engage', { name: ref('mob.' + t.mob.id + '.name') }, 'warn');
  ev(out, 'bossEngage', { i: t.i });
}

export function setMode(s: GameState, mode: Mode) {
  if (bossFightIndex(s) >= 0 && mode !== 'explore' && mode !== 'bomb') return [];
  const out: GameEvent[] = [];
  if (s.status !== 'playing') return out;
  if (mode === 'bomb' && s.player.bombs <= 0) { say(s, 'log.no.bomb', 'warn'); return out; }
  if (mode === 'scroll' && s.player.scrolls <= 0) { say(s, 'log.no.scroll', 'warn'); return out; }
  s.mode = s.mode === mode && mode !== 'explore' ? 'explore' : mode;
  ev(out, 'mode', { mode: s.mode });
  return out;
}

function denySpiralTile(s: GameState, i: number, out: GameEvent[]) {
  const view = spiralTileState(s, i);
  if (view === 'fog') {
    say(s, 'log.rift.fogBlocked', 'warn');
    ev(out, 'fogBlocked', { i });
  }
  return view === 'fog' || view === 'void';
}

export function toggleFlag(s: GameState, i: number) {
  if (bossFightIndex(s) >= 0) return [];
  const out: GameEvent[] = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (t.revealed || denySpiralTile(s, i, out)) return out;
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

export function tapTile(s: GameState, i: number) {
  const r = tapInner(s, i);
  if (r.spent) {
    s.stats.turns++;
    if (s.status === 'playing') tickHazards(s, r.out);
    riftPulse(s, r.out);
  }
  finish(s, r.out);
  return r.out;
}

// spent 表示这次操作是否算一回合：标记、切换模式、查看预演、无效点击一律免费，
// 只有真正改变棋盘的操作才算一回合。
function tapInner(s: GameState, i: number) {
  const out: GameEvent[] = [];
  const free = { out, spent: false };
  if (s.status !== 'playing') return free;
  if (!Number.isInteger(i) || i < 0 || i >= s.tiles.length) return free;
  const t = s.tiles[i];
  const duel = bossFightIndex(s);
  if (duel >= 0 && ((i !== duel && !bossNodeReady(s, t)) || (s.mode !== 'explore' && s.mode !== 'bomb'))) {
    say(s, 'log.boss.duelLocked', 'warn');
    return { out: ev(out, 'deny'), spent: false };
  }

  if (denySpiralTile(s, i, out)) return free;
  if (s.mode === 'flag') return { out: toggleFlag(s, i), spent: false };

  if (s.mode === 'bomb') {
    const isWall = t.kind === 'wall' && !t.revealed;
    const isNode = t.kind === 'bossNode' && t.revealed;
    if (isNode && !bossNodeReady(s, t)) { denyWard(s, out, i); return free; }
    if (t.mob?.boss && arenaDamageCap(s, t.mob) === 0) { denyWard(s, out, i); return free; }
    const isDeathTotem = t.revealed && t.kind === 'totemDeath' && !t.used;
    const isSummonTotem = t.revealed && t.kind === 'totemSummon' && !t.used;
    // 魔法图腾不可摧毁：炸弹只能省下这枚，不能把机关拔掉
    if (t.kind === 'totemMagic' && !t.used) { say(s, 'log.bomb.totem', 'warn'); return free; }
    if (!isNode && !isWall && !isDeathTotem && !isSummonTotem && (!t.revealed || !isThreat(t) || t.used)) { say(s, 'log.bomb.invalid', 'warn'); return free; }
    engageBoss(s, t, out);
    s.player.bombs--;
    s.mode = 'explore';
    ev(out, 'bomb', { i });
    if (hasRelic(s, 'torch')) {
      const got = addGold(s, RELIC_TORCH_GOLD, out);
      say(s, 'log.torch', { gold: got }, 'good');
    }
    if (hasRelic(s, 'blastWave')) sweepTraps(s, i, out);
    if (isNode) { clearBossNode(s, t, out, true); return { out, spent: true }; }
    if (isWall) {
      openTile(s, i, out, { force: true, silent: true });
      say(s, 'log.wall.break', 'magic');
      ev(out, 'wallBreak', { i });
      return { out, spent: true };
    }
    if (isDeathTotem) {
      t.used = true;
      breakDeathTotem(s, i, out);
      if (hasRelic(s, 'scrapFilter')) gainShield(s, 3, out);
      return { out, spent: true };
    }
    if (isSummonTotem) {
      t.used = true;
      say(s, 'log.totem.summon.break', { left: t.totem!.charges! }, 'good');
      ev(out, 'totemBreak', { i });
      if (hasRelic(s, 'scrapFilter')) gainShield(s, 3, out);
      return { out, spent: true };
    }
    // 固定伤害打在所有会挡住路的威胁上：血少的杂兵一发带走，精英与龙王要好几枚
    const wasMob = !!t.mob && t.mob!.hp > 0;
    const dmg = wasMob ? Math.min(bombDamage(s, t.mob!), arenaDamageCap(s, t.mob!)) : 0;
    if (!wasMob) {
      t.used = true;
      say(s, 'log.bomb.hit', { target: ref('tile.trap') }, 'magic');
      return { out, spent: true };
    }
    if (!s.player.bombs && hasRelic(s, 'lastFuse')) gainShield(s, 2, out);
    if (t.mob!.finalBoss) {
      tickStatuses(s, out);
      resolveCorePulse(s, t, out);
      if (s.status !== 'playing') return { out, spent: true };
      const m = t.mob!;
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
      heartResponse(s, t, out);
      if (s.status !== 'playing') return { out, spent: true };
      say(s, 'log.bomb.wound', { mob: ref('mob.' + m.id + '.name'), dmg: applied, hp: m.hp }, 'bad');
      return { out, spent: true };
    }
    resolveBossPressure(s, t, out, true);
    if (s.status !== 'playing') return { out, spent: true };
    const before = t.mob!.hp;
    t.mob!.hp = Math.max(0, before - dmg);
    ev(out, 'mobHurt', { i, amount: Math.min(dmg, before) });
    arenaHitFeedback(s, t.mob!, before, out);
    // 固定伤害：砸得死就按正常击杀结算（经验、金币、击杀类遗物），砸不死就只削血
    if (t.mob!.hp <= 0) {
      // 墓园的复活要按真实血量结算：这一枚炸弹只打掉第一管血，它半血站起来，炸弹照样消耗。
      if (reviveMob(t.mob!, i, s, out)) {
        if (s.forcedCombat === i) s.pendingCombat = i;
        return { out, spent: true };
      }
      const forgeBefore = s.relicState.bombForge;
      const xp = killMob(s, t, out, { bomb: true });
      say(s, 'log.bomb.kill', { mob: ref('mob.' + t.mob!.id + '.name'), xp }, 'good');
      if (s.relicState.bombForge > forgeBefore) say(s, 'log.forge', { n: RELIC_FORGE_GROW, dmg: bombBase(s) }, 'magic');
      if (t.kind === 'boss') return { out: defeatBoss(s, t, out), spent: true };
    } else {
      if (t.mob!.boss && !s.rift) {
        say(s, 'log.boss.bombRecoil', 'warn');
        takeBossImpact(s, bossBombImpact(s, t.mob!), t, out);
        if (s.status !== 'playing') return { out, spent: true };
      }
      // 偷袭战里没有逃跑，炸弹只是削血：它活着，战斗面板就得继续挡在面前
      if (s.forcedCombat === i) s.pendingCombat = i;
      say(s, 'log.bomb.wound', { mob: ref('mob.' + t.mob!.id + '.name'), dmg, hp: t.mob!.hp }, 'bad');
    }
    return { out, spent: true };
  }

  if (s.mode === 'scroll') {
    // 先把棋盘生成了再判断：卷轴也可能是这一局的第一步
    ensureBoard(s, i);
    const area = [i, ...around(s, i)].filter(j => isReachableTile(s, j));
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
    if (scouted) {
      ev(out, 'scout', { i, n: scouted });
      if (hasRelic(s, 'surveyLens')) gainShield(s, 2, out);
    }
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
  if (t.kind === 'rift') return { out: enterRift(s, i), spent: false };
  if (t.kind === 'riftExit') return { out: exitRift(s, i, out), spent: false };
  if (t.kind === 'exchange' && !t.used) { s.pendingEvent = i; ev(out, 'exchange', { i }); return free; }
  if (t.kind === 'bossNode') {
    if (!bossNodeReady(s, t)) { denyWard(s, out, i); return free; }
    clearBossNode(s, t, out, false);
    return { out, spent: true };
  }
  if (t.kind === 'wall') return free;
  if (isMobKind(t.kind) && t.mob && t.mob!.hp > 0) {
    s.pendingCombat = i;
    ev(out, 'encounter', { i });
    return free;
  }
  // 图腾：周围 8 格全部探明后可以拆掉（不再只能眼看它放电）
  if ((t.kind === 'totemMagic' || t.kind === 'totemDeath' || t.kind === 'totemSummon') && !t.used) {
    if (around(s, i).every((j) => s.tiles[j].revealed)) {
      t.used = true;
      t.kind = 'empty';
      say(s, 'log.totem.break', 'good');
      ev(out, 'totemBreak', { i });
      return { out, spent: true };
    }
    if (t.kind === 'totemMagic') {
      say(s, 'log.totem.info', { dmg: t.totem!.dmg!, left: t.totem!.charges! }, 'warn');
      return free;
    }
  }
  if (t.kind === 'totemMagic' && !t.used) {
    say(s, 'log.totem.info', { dmg: t.totem!.dmg!, left: t.totem!.charges! }, 'warn');
    return free;
  }
  if (t.kind === 'totemDeath' && !t.used) {
    say(s, 'log.totem.death.info', { atk: t.totem!.atk!, def: t.totem!.def! }, 'warn');
    return free;
  }
  if (t.kind === 'totemSummon' && !t.used) {
    say(s, 'log.totem.summon.info', { left: t.totem!.charges!, tick: HAZARD_TICK }, 'warn');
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
  if (EVENT_KINDS.includes(t.kind as EventKind) && !t.used) { s.pendingEvent = i; ev(out, 'event', { i, kind: t.kind }); return free; }
  if (t.kind === 'chest' && !t.used) {
    const offering = riftOffering(s, i);
    if (offering && !offering.canPay) {
      say(s, 'log.rift.offeringDenied', 'warn');
      ev(out, 'deny');
      return free;
    }
    lootChest(s, i, out);
    return { out, spent: true };
  }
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

function finish(s: GameState, out: GameEvent[]) {
  if (s.rift?.room === 'spiral' && !isSpiralFrontier(s) && s.status === 'playing') {
    const stage = spiralStage(s);
    if (stage > (s.rift.fogStage ?? 0)) {
      s.rift.fogStage = stage;
      ev(out, 'fogLift', { stage });
    }
  }
  if (s.status === 'playing' && !s.solved && boardSolved(s)) revealSolved(s, out);
  recalc(s);
  return out;
}

export function chord(s: GameState, i: number) {
  if (bossFightIndex(s) >= 0) return [];
  const out: GameEvent[] = [];
  const t = s.tiles[i];
  if (!t?.revealed || s.status !== 'playing' || !isReachableTile(s, i)) return out;
  const nb = around(s, i).filter(j => isReachableTile(s, j));
  const flagged = nb.filter((j) => s.tiles[j].flagged).length;
  const hidden = nb.filter((j) => !s.tiles[j].revealed && !s.tiles[j].flagged);
  if (!hidden.length) return out;
  const noFlood = isSpiralFrontier(s);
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
    openTile(s, j, out, { silent: true, noFlood });
  }
  return finish(s, out);
}

// 冲击波遗物：炸开一处后，连带掀掉四周还没触发的陷坑。
function sweepTraps(s: GameState, i: number, out: GameEvent[]) {
  let swept = 0;
  for (const j of around(s, i).filter(j => isReachableTile(s, j))) {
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
export function bombBase(s: GameState) {
  return BOMB_DAMAGE + masteryRank(s, 'powder') + (hasRelic(s, 'forge') ? Math.min(RELIC_FORGE_CAP, s.relicState.bombForge || 0) : 0);
}

export function bombDamage(s: GameState, mob: Mob) {
  let dmg = bombBase(s);
  if (hasRelic(s, 'powderKeg')) dmg += RELIC_POWDER_DMG;
  // 同类倍率相加而非相乘；两件可同持，首领倍率最高 2×。
  const factor = 1 + (hasRelic(s, 'blastCharge') ? RELIC_BLAST_MUL - 1 : 0)
    + ((mob.elite || mob.boss) && hasRelic(s, 'siegeBlast') ? RELIC_SIEGE_MUL - 1 : 0);
  return Math.round(dmg * factor);
}

// 格斗家：每 5 杀随机长一项，四类等概率；用种子随机，回放一致。
function brawlerGrow(s: GameState, out: GameEvent[]) {
  const p = s.player;
  const choices = BRAWLER_TYPES.filter(id => (s.stats.brawler?.[id as keyof Stats['brawler']] ?? 0) < GROWTH_LIMITS.brawler);
  if (!choices.length) return;
  const type = pick(s, choices);
  if (type === 'hp') { p.maxHp += BRAWLER_HP; p.hp = Math.min(maxHpOf(p), p.hp + BRAWLER_HP); }
  else if (type === 'def') p.def += BRAWLER_DEF;
  else if (type === 'atk') addAtk(s, BRAWLER_ATK);
  else p.killHeal += BRAWLER_HEAL;
  syncRelicMods(s);
  const n = type === 'hp' ? BRAWLER_HP : type === 'def' ? BRAWLER_DEF : type === 'atk' ? BRAWLER_ATK : BRAWLER_HEAL;
  s.stats.brawler = s.stats.brawler || { hp: 0, atk: 0, def: 0, heal: 0 };
  s.stats.brawler[type as keyof Stats['brawler']] = (s.stats.brawler[type as keyof Stats['brawler']] || 0) + n;
  say(s, 'log.brawler.' + type, { n }, 'magic');
  return ev(out, 'brawlerGrow', { stat: type, n });
}

// 击杀结算集中在一处：普攻与炸弹共用同一套经验、金币与击杀类遗物，
// 炸弹杀死的敌人不会变成「不算击杀」的黑洞。
function reviveMob(m: Mob, i: number, s: GameState, out: GameEvent[]): boolean {
  if (!m.reviveHp || m.revived) return false;
  m.revived = true;
  m.hp = m.reviveHp;
  say(s, 'log.revive', { mob: ref('mob.' + m.id + '.name'), hp: m.reviveHp }, 'bad');
  ev(out, 'revive', { i, hp: m.reviveHp });
  return true;
}

function killMob(s: GameState, t: Tile, out: GameEvent[], opts: KillOpts = {}) {
  const p = s.player, m = t.mob!;
  m.hp = 0;
  t.used = true;
  if (s.forcedCombat === t.i) s.forcedCombat = -1;
  if (s.pendingCombat === t.i) s.pendingCombat = -1;
  s.stats.kills++;
  if (p.killHeal > 0) heal(s, p.killHeal, out);
  if (!opts.bomb && masteryRank(s, 'aftercare')) heal(s, masteryRank(s, 'aftercare'), out);
  if (opts.bomb && (s.floorBombRebate ?? 0) < masteryRank(s, 'salvage')) {
    s.floorBombRebate = (s.floorBombRebate ?? 0) + 1;
    p.bombs++;
    say(s, 'log.mastery.salvage', 'good');
    ev(out, 'item', { item: 'bomb' });
  }
  if (hasTalent(s, 'brawler') && s.stats.kills % BRAWLER_EVERY === 0) brawlerGrow(s, out);
  const xp = Math.round(m.xp * (opts.bomb && hasRelic(s, 'fuse') ? 1 + RELIC_FUSE_XP : 1))
    + ((s.levelTaken || {}).xpKill || 0);
  ev(out, 'kill', { i: t.i, mob: m, xp });
  // 升级奖励的「每击杀」收益：金币与回血在击杀瞬间结算
  const lvTaken = s.levelTaken || {};
  if (lvTaken.goldKill) addGold(s, lvTaken.goldKill, out);
  if (lvTaken.healKill) heal(s, lvTaken.healKill, out);
  if (opts.bomb && hasRelic(s, 'forge')) s.relicState.bombForge = Math.min(RELIC_FORGE_CAP, (s.relicState.bombForge || 0) + RELIC_FORGE_GROW);
  addGold(s, Math.round((m.gold + (hasRelic(s, 'lootSack') ? RELIC_LOOT_SACK_GOLD : 0)
    + (hasRelic(s, 'bounty') ? RELIC_BOUNTY_GOLD : 0)) * (hasRelic(s, 'greedyHeart') ? RELIC_GREEDY_KILL_GOLD : 1)), out);
  gainXp(s, xp, out);
  if (hasRelic(s, 'momentum') && !s.relicState.firstKill) { s.relicState.firstKill = true; syncRelicMods(s); }
  if (hasRelic(s, 'vampiricEdge') && p.hp * 2 <= maxHpOf(p)) heal(s, 2, out);
  if (hasRelic(s, 'hunterFlask') && rand(s) < RELIC_KILL_POTION_CHANCE) {
    p.potions++;
    say(s, 'log.flask.drop', 'good');
  }
  if (hasRelic(s, 'heartEater') && s.relicState.heart < RELIC_HEART_CAP) {
    s.relicState.heart++;
    p.maxHp += RELIC_HEART_GAIN;
    p.hp = Math.min(maxHpOf(p), p.hp + RELIC_HEART_GAIN);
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
  if ((t.kind === 'mini' && !t.summoned) || m.id === 'mimic') {
    t.kind = 'chest';
    t.chest = t.chest ?? relicChest();
    t.used = false;
    say(s, 'log.chest.drop', 'magic');
    ev(out, 'chestDrop', { i: t.i });
  }
  if (t.kind === 'elite' && !t.summoned) {
    if (p.defBreak && hasRelic(s, 'wardenSeal')) { p.defBreak = null; syncStatus(s); ev(out, 'relicCleanse'); }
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
function afterKill(s: GameState, t: Tile, out: GameEvent[]) {
  if (t.kind === 'boss') {
    const beaten = defeatBoss(s, t, out);
    if (s.status !== 'playing') return beaten;
    tickHazards(s, beaten);
    return finish(s, beaten);
  }
  if (s.status === 'playing') tickHazards(s, out);
  return finish(s, out);
}

// 还活着就推进阶段招式，炸弹能躲开近战反击，但不能冻结首领的回合。
export function corePulseReady(m: Mob) {
  return m.phaseId === 'core' && ((m.doomCharge ?? 0) > 0 && !m.corePulseUsed || (m.doomCharge ?? 0) >= 3 && !m.coreSecondPulseUsed);
}

function spendCorePulse(m: Mob) {
  if (!m.corePulseUsed) m.corePulseUsed = true;
  else m.coreSecondPulseUsed = true;
}

export function corePulsePower(s: GameState) {
  return s.difficulty === 'hard' ? 16 : s.difficulty === 'easy' ? 10 : 13;
}

function resolveCorePulse(s: GameState, t: Tile, out: GameEvent[]) {
  if (s.status !== 'playing' || !corePulseReady(t.mob!)) return;
  spendCorePulse(t.mob!);
  say(s, 'log.heart.pulse', { n: corePulsePower(s) }, 'bad');
  takeBossImpact(s, corePulsePower(s), t, out);
  ev(out, 'bossPulse', { i: t.i });
}

export function dampenCorePulse(s: GameState) {
  const out: GameEvent[] = [];
  const t = s.tiles[bossFightIndex(s)];
  if (!t?.mob || !corePulseReady(t.mob) || !s.player.scrolls) return out;
  s.player.scrolls--;
  s.stats.turns++;
  spendCorePulse(t.mob);
  tickStatuses(s, out);
  if (s.status === 'playing') {
    say(s, 'log.heart.pulseDamped', 'magic');
    ev(out, 'bossPulseDamped', { i: t.i });
  }
  return out;
}

function heartResponse(s: GameState, t: Tile, out: GameEvent[]) {
  const m = t.mob!;
  const wasGuarding = !m.phaseOpened && m.phaseId !== 'shell';
  m.phaseOpened = true;
  if (wasGuarding) ev(out, 'bossOpening', { i: t.i });
  if (m.phaseId === 'tentacle') {
    loseSanity(s, HEART.tentacle.sanity, out);
    applyBurn(s, HEART.tentacle.burn);
    applyPoison(s, HEART.tentacle.poison);
    say(s, 'log.heart.tentacle', { sanity: HEART.tentacle.sanity, poison: HEART.tentacle.poison, burn: HEART.tentacle.burn }, 'bad');
    ev(out, 'status', { id: 'heartTentacle' });
  } else if (m.phaseId === 'core') {
    loseSanity(s, HEART.core.sanity, out);
    const heal = Math.min(HEART.core.heal, m.maxHp - m.hp);
    m.atk += HEART.core.grow;
    m.hp += heal;
    m.doomCharge = (m.doomCharge || 0) + 1;
    say(s, 'log.heart.charge', { grow: HEART.core.grow, heal, left: heartDoomLeft(m) }, 'bad');
    ev(out, 'bossCharge', { i: t.i, atk: m.atk, left: heartDoomLeft(m) });
    if (heartDoomLeft(m) === 0) {
      say(s, 'log.heart.doom', 'bad');
      hurt(s, s.player.hp, out, 'doom', t.i, m.id);
    }
  }
}

// 大地心脏的单次交换：击败当前这一场后，下一场满血接上；只有核心倒下才通关。
function strikeHeart(s: GameState, i: number, out: GameEvent[], f: ForecastResult) {
  const t = s.tiles[i], p = s.player, m = t.mob!;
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
  if (f.counters > 0) heartResponse(s, t, out);
  if (s.status !== 'playing') return out;
  if (f.thorns > 0 && m.hp > 0) {
    const dmg = Math.min(f.thorns, m.hp);
    m.hp = Math.max(0, m.hp - dmg);
    ev(out, 'mobHurt', { i, amount: dmg });
    say(s, 'log.strike.thorns', { n: dmg }, 'magic');
    if (m.hp <= 0) return heartStageDown(s, t, out, { strike: true, take: f.take });
  }
  return finish(s, out);
}

// 预演回合前状态只在副本上推进。被拒绝的动作不消耗状态、护盾或回合。
function projectCombatStart(s: GameState): GameState {
  const p = s.player;
  const projected: GameState = {
    ...s, stats: { ...s.stats }, log: [], history: [], trace: [],
    player: { ...p, burn: p.burn && { ...p.burn }, poison: p.poison && { ...p.poison }, defBreak: p.defBreak && { ...p.defBreak } },
  };
  applySwampPoison(projected, []);
  tickStatuses(projected, []);
  return projected;
}

export const SHELL_CHIP_DAMAGE = 12;

export function previewStrike(s: GameState, i: number, chipShell = false) {
  const m = s.tiles[i].mob!;
  const next = projectCombatStart(s);
  if (next.status === 'playing' && corePulseReady(m)) takeBossImpact(next, corePulsePower(s), s.tiles[i], []);
  const intent = bossPressure(s, m);
  if (intent && next.status === 'playing' && arenaDamageCap(s, m) !== 0) takeBossImpact(next, intent.raw, s.tiles[i], []);
  const statusLethal = next.status === 'dead';
  const statusDamage = s.player.hp - next.player.hp;
  const statusAbsorb = s.player.shield - next.player.shield;
  const cap = arenaDamageCap(s, m);
  const warded = cap === 0;
  const f = forecastOnce(next.player, m, atkOf(next), chipShell && m.phaseId === 'shell' ? SHELL_CHIP_DAMAGE : cap);
  if (statusLethal || warded) Object.assign(f, {
    deal: 0, take: 0, absorb: 0, reflect: 0, thorns: 0, counters: 0,
    kill: false, revive: false, thornsKill: false, lethal: statusLethal && !warded, doomLethal: false,
  });
  const sanityLoss = m.finalBoss && f.counters > 0
    ? m.phaseId === 'tentacle' ? HEART.tentacle.sanity : m.phaseId === 'core' ? HEART.core.sanity : 0
    : f.take > 0 && !m.finalBoss ? 1 : 0;
  // 反击后才扣理智；新上限若低于剩余生命，预演也要画出被压掉的那一截。
  const capLoss = !warded && !f.lethal && sanityLoss > 0
    ? Math.max(0, next.player.hp - f.take - maxHpOf({ ...next.player, sanity: Math.max(0, next.player.sanity - sanityLoss) })) : 0;
  return { ...f, warded, capLoss, statusDamage: warded ? 0 : statusDamage, statusAbsorb: warded ? 0 : statusAbsorb, blocked: warded || f.lethal && !f.doomLethal && s.forcedCombat !== i };
}

// 逐击结算：只有接受动作后，才在实际状态上推进回合并应用刚才的预演。
export function strike(s: GameState, i: number) {
  const before = s.stats.turns;
  const out = strikeInner(s, i);
  if (s.stats.turns > before && s.rift?.room !== 'swamp') riftPulse(s, out);
  return out;
}

export function chipHeartShell(s: GameState, i: number) {
  const t = s.tiles[i];
  if (!t?.revealed || !t.mob?.finalBoss || t.mob.phaseId !== 'shell' || previewStrike(s, i, true).lethal) return [];
  return strikeInner(s, i, true);
}

function strikeInner(s: GameState, i: number, chipShell = false) {
  const out: GameEvent[] = [];
  const locked = bossFightIndex(s);
  if (s.status !== 'playing' || (locked >= 0 && locked !== i)) return out;
  const t = s.tiles[i];
  if (!t || !t.mob || t.mob!.hp <= 0) return out;
  const p = s.player, m = t.mob!;
  const f = previewStrike(s, i, chipShell);
  if (f.warded) return denyWard(s, out, i);
  if (f.blocked) { say(s, 'log.attack.lethal', 'bad'); ev(out, 'blocked', { i }); return out; }
  engageBoss(s, t, out);
  s.stats.turns++;
  applySwampPoison(s, out);
  tickStatuses(s, out);
  if (s.status !== 'playing') return out;
  if (m.finalBoss) {
    resolveCorePulse(s, t, out);
    return s.status === 'playing' ? strikeHeart(s, i, out, f) : out;
  }
  resolveBossPressure(s, t, out, false);
  if (s.status !== 'playing') return out;
  ev(out, 'combat', { i, rounds: 1, take: f.take, deal: f.deal, revive: f.reviveHp });

  const before = m.hp;
  m.hp = Math.max(0, m.hp - f.deal);
  ev(out, 'mobHurt', { i, amount: Math.min(f.deal, before) });
  arenaHitFeedback(s, m, before, out);
  if (m.hp <= 0) {
    // 墓园的第二管血：这一刀只打空第一管，它站起来后仍然会还手。
    if (!reviveMob(m, i, s, out)) {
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
    const damage = Math.min(f.thorns, had, arenaDamageCap(s, m));
    if (damage > 0) {
      m.hp -= damage;
      ev(out, 'mobHurt', { i, amount: damage });
      say(s, 'log.strike.thorns', { n: damage }, 'magic');
      arenaHitFeedback(s, m, had, out);
    }
    if (m.hp <= 0 && !reviveMob(m, i, s, out)) {
      const xp = killMob(s, t, out);
      say(s, 'log.kill.strike', { mob: ref('mob.' + m.id + '.name'), xp }, 'good');
      return afterKill(s, t, out);
    }
  }
  return finish(s, out);
}

// 整场 attack() 只用于测试与模拟；逐击 UI 走 strikeHeart。这里按整场预演的胜负落终态。
function attackHeart(s: GameState, t: Tile, out: GameEvent[]) {
  const p = s.player, m = t.mob!;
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

export function attack(s: GameState, i: number) {
  const out: GameEvent[] = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || !t.mob || t.mob!.hp <= 0) return out;
  if (s.rift || t.mob.boss || bossFightIndex(s) >= 0) return strike(s, i);
  const p = s.player;
  const next = projectCombatStart(s);
  if (s.forcedCombat !== i && (next.status === 'dead' || forecast(next.player, t.mob, atkOf(next)).lethal)) {
    s.pendingCombat = -1;
    say(s, 'log.attack.lethal', 'bad');
    ev(out, 'blocked', { i });
    return out;
  }
  tickStatuses(s, out);
  if (s.status !== 'playing') return out;
  if (t.mob!.finalBoss) return attackHeart(s, t, out);
  const f = forecast(p, t.mob!, atkOf(s));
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
  if (f.take > 0) hurt(s, f.take, out, 'mob', i, t.mob!.id);
  if (s.status !== 'playing') return out;
  if (f.take > 0) loseSanity(s, 1, out);
  if (f.counters > 0) applyMobDebuff(s, t.mob!, out);
  // 墓园：预演已把第二管血算进回合与反击，这里只补一条叙事与动画，奖励仍然只结一次。
  if (t.mob!.reviveHp && !t.mob!.revived) {
    t.mob!.revived = true;
    say(s, 'log.revive', { mob: ref('mob.' + t.mob!.id + '.name'), hp: t.mob!.reviveHp }, 'bad');
    ev(out, 'revive', { i, hp: t.mob!.reviveHp });
  }
  const xp = killMob(s, t, out);
  say(s, 'log.kill', { mob: ref('mob.' + t.mob!.id + '.name'), rounds: f.rounds, take: f.take, xp }, 'good');
  return afterKill(s, t, out);
}

export function closePending(s: GameState) {
  s.pendingCombat = bossFightIndex(s);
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
export function useDoor(s: GameState, i: number) {
  if (bossFightIndex(s) >= 0) return [];
  const out: GameEvent[] = [];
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
  return out;
}

function deepDuelTarget(s: GameState) {
  return !s.rift && s.floor >= 30 && isBossFloor(s.floor) ? s.tiles[bossFightIndex(s)] : undefined;
}

export function potionTurnCost(s: GameState): 'counter' | 'charge' | 'status' | 'swamp' | null {
  if (s.rift?.room === 'swamp') return 'swamp';
  const boss = deepDuelTarget(s)?.mob;
  if (!boss) return null;
  if (!boss.finalBoss) return boss.recoveryCaught ? 'status' : 'counter';
  return boss.phaseId === 'core' && boss.phaseOpened ? 'charge' : 'status';
}

export function usePotion(s: GameState) {
  const out: GameEvent[] = [];
  if (s.status !== 'playing') return out;
  const p = s.player;
  if (p.potions <= 0) { say(s, 'log.no.potion', 'warn'); return out; }
  if (p.hp >= maxHpOf(p)) { say(s, 'log.hp.full', 'warn'); return out; }
  p.potions--;
  const healer = hasTalent(s, 'healer');
  const bonusHp = healer && s.growth.healerHp < GROWTH_LIMITS.healer ? HEALER_POTION_MAXHP : 0;
  if (bonusHp) {
    s.growth.healerHp += bonusHp;
    p.maxHp += bonusHp;
    syncRelicMods(s);
  }
  const pct = hasRelic(s, 'ironStomach') ? 0.38 : BAL.potionPct;
  const flat = (healer ? HEALER_POTION_HEAL : 0) + (hasRelic(s, 'richBrew') ? RELIC_POTION_FLAT : 0);
  const amount = heal(s, Math.ceil(maxHpOf(p) * pct) + flat, out);
  if (bonusHp) say(s, 'log.potion.healer', { n: amount, hp: bonusHp }, 'good');
  else say(s, 'log.potion', { n: amount }, 'good');
  if (!p.potions && hasRelic(s, 'lastFlask')) gainShield(s, 2, out);
  const cost = potionTurnCost(s);
  if (cost) {
    s.stats.turns++;
    ev(out, 'potionTurn', { cost });
    if (cost === 'swamp') riftPulse(s, out);
    else {
      const t = deepDuelTarget(s)!;
      tickStatuses(s, out);
      if (s.status === 'playing') {
        if (cost === 'counter') {
          t.mob!.recoveryCaught = true;
          say(s, 'log.boss.potionCounter', 'warn');
          takeBossImpact(s, Math.ceil(bossBombImpact(s, t.mob!) / 2), t, out);
        } else if (cost === 'charge') heartResponse(s, t, out);
      }
    }
  }
  return out;
}

export function buy(s: GameState, id: string) {
  const out: GameEvent[] = [];
  if (s.status !== 'playing') return out;
  const item = SHOP.find((x) => x.id === id) as ShopItem | undefined;
  if (!item) return out;
  if (id === 'pouch' && flagBonusLeft(s) <= 0) { say(s, 'log.flag.cap', { n: FLAG_BONUS_CAP }, 'warn'); ev(out, 'deny'); return out; }
  // 永久属性限量：小数值下无上限刷"攻击 +1"会直接把面板刷穿
  if (shopGrowthLeft(s, id) <= 0) { say(s, 'log.shop.growthCap', 'warn'); return ev(out, 'deny'); }
  const price = shopPrice(s, id);
  if (s.player.gold < price) { say(s, 'log.no.gold', 'warn'); ev(out, 'deny'); return out; }
  s.player.gold -= price;
  traceGold(s, -price);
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
  if (id === 'scroll') {
    p.scrolls++;
    if (!p.bombs && hasRelic(s, 'shelfTag')) { p.bombs++; ev(out, 'item', { item: 'bomb' }); }
  }
  if (id === 'bomb') p.bombs++;
  say(s, 'log.buy', { item: ref('shop.' + item.id + '.name'), price }, 'good');
  ev(out, 'buy', { id, price });
  return out;
}

// 事件格购买：校验类别与库存。消耗品/神龛走 buy()（固定价）；遗物按亮出的那件品级计价。
// 成交后扣库存，整格买空即标记 used；下一层的新事件格才补满库存。
export function eventBuy(s: GameState, i: number, id: string, choice: string) {
  if (bossFightIndex(s) >= 0) return [];
  const out: GameEvent[] = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || t.used || !SHOP_KINDS.includes(t.kind as ShopKind) || !EVENT_ITEMS[t.kind as ShopKind]) { ev(out, 'deny'); return out; }
  if (t.robbery) { say(s, 'log.shop.robbery.blocked', 'warn'); ev(out, 'deny'); return out; }
  if (!EVENT_ITEMS[t.kind as ShopKind].includes(id as ShopItemId)) { say(s, 'log.event.wrong', 'warn'); ev(out, 'deny'); return out; }
  if ((t.stock![id] || 0) <= 0) { say(s, 'log.event.soldout', 'warn'); ev(out, 'deny'); return out; }
  if (id === 'relic') return buyRelicOffer(s, t, out, choice);
  const res = buy(s, id);
  if (res.some((e) => e.type === 'buy')) {
    t.stock![id] -= 1;
    if (EVENT_ITEMS[t.kind as ShopKind].every((x) => (t.stock![x] || 0) <= 0)) t.used = true;
  }
  return res;
}

// 抢劫：把整间遗物铺变成一场无法回避的战斗。赢了拿走剩余货，代价是本局再没有遗物商店。
export function robShop(s: GameState, i: number) {
  const out: GameEvent[] = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || t.kind !== 'shopRelic' || !t.robbery || s.shopRobbed) { ev(out, 'deny'); return out; }
  s.shopRobbed = true;
  loseSanity(s, 5, out);
  t.robbery = false;
  t.robLoot = Array.isArray(t.relicOffer!) ? t.relicOffer!.slice() : [];
  t.relicOffer! = [];
  t.stock!.relic = 0;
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

// 遗物商店摆出三件（t.relicOffer!），点选哪件就按那件品级 100/150/200 计价；
// 纯商店模式：金币够就能买，买走从货架移除，三件买空熄灭，下一层补货（遗物不重复）。
function buyRelicOffer(s: GameState, t: Tile, out: GameEvent[], rid: string) {
  const offers = Array.isArray(t.relicOffer!) ? t.relicOffer! : [];
  const r = rid && offers.includes(rid) ? relicById(rid) : null;
  if (!r || hasRelic(s, rid) || s.tradedRelics?.includes(rid) || flagRelicNeed(r) > flagBonusLeft(s)) { say(s, 'log.relic.soldout', 'warn'); ev(out, 'deny'); return out; }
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
  traceGold(s, -price);
  s.bought.relic = (s.bought.relic || 0) + 1;
  t.relicOffer! = offers.filter((x) => x !== rid);
  t.stock!.relic = t.relicOffer!.length;
  t.used = true; // 每位遗物商人只允许成交一件，未买的货不能在本摊继续扫。
  say(s, 'log.buy', { item: ref('relic.' + rid + '.name'), price }, 'good');
  ev(out, 'buy', { id: 'relic', price });
  grantRelic(s, rid, out);
  return out;
}

export const ALTAR_GREED_GOLD = 45;
const ALTAR_PARAMS = {
  blood: { hp: BAL.bloodCost, atk: BAL.bloodAtk },
  pray: { pct: Math.round(BAL.prayPct * 100) },
  greed: { gold: ALTAR_GREED_GOLD },
  banner: { n: ALTAR_FLAG_BONUS, cap: FLAG_BONUS_CAP },
};
export const altarName = (o: AltarOption): string => tr('altar.' + o.id + '.name');
export function bloodPermanent(s: GameState) {
  return !s.rift && (s.floor <= 8 || s.floor % 4 === 0) && !s.growth.bloodFloors.includes(s.floor);
}
export const altarDesc = (o: AltarOption, s?: GameState): string => tr(o.id === 'blood' && s && !bloodPermanent(s)
  ? 'altar.blood.temporary' : 'altar.' + o.id + '.desc', ALTAR_PARAMS[o.id as keyof typeof ALTAR_PARAMS]);
export const altarWhy = (id: string, params?: Record<string, unknown> | null): string => tr('altar.why.' + id, params ?? undefined);

export function altarChoose(s: GameState, i: number, choice: string) {
  if (bossFightIndex(s) >= 0) return [];
  const out: GameEvent[] = [];
  if (s.status !== 'playing') return out;
  const t = s.tiles[i];
  if (!t || t.kind !== 'altar' || t.used) return out;
  const p = s.player;
  if (choice === 'blood' && p.hp <= BAL.bloodCost) { say(s, 'log.altar.no.blood', 'warn'); return out; }
  if (choice === 'greed' && p.def <= 0) { say(s, 'log.altar.no.def', 'warn'); return out; }
  // 加不满就别消耗祭坛：半截加成既浪费选择，也会让上限变成按 1 点跳的谜之数字
  if (choice === 'banner' && flagBonusLeft(s) < ALTAR_FLAG_BONUS) { say(s, 'log.altar.no.flag', { n: FLAG_BONUS_CAP }, 'warn'); return out; }
  const permanent = choice === 'blood' && bloodPermanent(s);
  t.used = true;
  s.pendingAltar = -1;
  if (choice === 'blood') {
    hurt(s, BAL.bloodCost, out, 'blood');
    if (s.status !== 'playing') return out;
    if (permanent) {
      s.growth.bloodFloors.push(s.floor);
      say(s, 'log.altar.blood', { n: addAtk(s, BAL.bloodAtk) }, 'magic');
    } else {
      s.growth.bloodFocus = true;
      say(s, 'log.altar.bloodTemporary', 'magic');
    }
  } else if (choice === 'pray') {
    const pct = hasRelic(s, 'altarGrace') ? 0.75 : BAL.prayPct;
    const h = heal(s, Math.ceil(maxHpOf(p) * pct), out);
    if (p.sanity < SANITY_DESPAIR && hasRelic(s, 'resolvePin')) gainShield(s, 2, out);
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
  ev(out, 'altarUsed', { i, choice, permanent });
  return out;
}

export function canDescend(s: GameState) {
  if (s.rift || s.status !== 'playing' || !s.stairsFound) return false;
  // Boss 层的封印由龙王本尊镇着，不需要钥匙；其余层照旧要钥匙守卫的锈蚀钥匙
  if (isBossFloor(s.floor)) return s.bossDown;
  return s.floor === 1 || s.hasKey;
}

// 下楼前的「你还有事没办」清单：只统计真的会错过的内容
//   items：已翻开、还没拿的宝箱/消耗品/祭坛/敌人掉落
//   mobs ：还活着的敌人（HUD 本来就显示剩余威胁数，不算泄密）
// 商店/神龛这类建筑不参与判定：每层都提醒一次太烦
export function floorLeftovers(s: GameState) {
  const tiles = s.tiles || [];
  const items = tiles.filter((t) => t.revealed && !t.used
    && (t.kind === 'chest' || t.kind === 'potion' || t.kind === 'bomb'
      || t.kind === 'scroll' || t.kind === 'altar' || t.kind === 'rift' || t.kind === 'exchange' || t.relicDrop)).length;
  const mobs = tiles.filter((t) => t.mob && t.mob!.hp > 0).length;
  return { items, mobs, total: items + mobs };
}

export const floorGold = (floor: number) => 8 + Math.floor(floor * 1.6);

export function tryDescend(s: GameState) {
  if (bossFightIndex(s) >= 0) return [];
  const out: GameEvent[] = [];
  if (s.rift || s.status !== 'playing') return out;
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
    const interest = Math.min(RELIC_INTEREST_CAP, Math.floor(s.player.gold * RELIC_INTEREST_RATE));
    if (interest > 0) {
      addGold(s, interest, out);
      say(s, 'log.usury', { n: interest }, 'good');
    }
  }
  const bonus = addGold(s, floorGold(s.floor) * (hasRelic(s, 'prospector') ? 2 : 1)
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
  heal(s, Math.ceil(maxHpOf(s.player) * BAL.descendPct), out);
  if (!s.player.potions && hasRelic(s, 'tinCup')) heal(s, 2, out);
  if (hasRelic(s, 'rations')) {
    const h = heal(s, Math.ceil(maxHpOf(s.player) * RELIC_RATION_HEAL), out);
    say(s, 'log.rations', { hp: h }, 'good');
  }
  if (hasRelic(s, 'bannerLord')) {
    const correct = s.solvedFlags + s.tiles.filter((t) => t.flagged && !t.revealed && isThreat(t)).length;
    if (correct) {
      const h = heal(s, Math.min(RELIC_BANNER_CAP, correct * 2), out);
      say(s, 'log.bannerlord', { n: correct, hp: h }, 'good');
    }
  }
  if (s.floor + 1 > s.growth.frontier && (s.floor + 1) % 6 === 0 && hasRelic(s, 'alchemist')) { s.player.potions++; say(s, 'log.alchemist', 'good'); ev(out, 'item', { item: 'potion' }); }
  const deeper = next > s.growth.frontier;
  s.growth.frontier = Math.max(s.growth.frontier, next);
  if (deeper && next % 2 === 0 && hasRelic(s, 'bombBag')) { s.player.bombs++; say(s, 'log.bombBag', 'good'); ev(out, 'item', { item: 'bomb' }); }
  if (deeper && hasRelic(s, 'strataOath') && s.growth.strataSteps < STRATA_STEP * STRATA_CAP
    && ++s.growth.strataSteps % STRATA_STEP === 0) {
    s.player.def += STRATA_DEF;
    s.player.maxHp += STRATA_HP;
    heal(s, STRATA_HP, out);
    syncRelicMods(s);
    say(s, 'log.strata', { def: STRATA_DEF, hp: STRATA_HP }, 'magic');
  }
  s.floor++;
  loseSanity(s, 1, out);
  if (s.bookChapter) {
    loseSanity(s, 2, out);
    say(s, 'log.book.drain', 'bad');
  }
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
  if (deeper && s.floor % 4 === 0) brewPotion(s, out);
  return out;
}

function defeatBoss(s: GameState, t: Tile, out: GameEvent[]) {
  if (s.rift) {
    s.bossDown = true;
    t.kind = 'chest'; t.chest = relicChest(); t.used = false;
    say(s, 'log.rift.bossDown', 'good');
    ev(out, 'chestDrop', { i: t.i });
    return ev(out, 'bossDown', { floor: s.floor, side: true });
  }
  if (isFinalFloor(s.floor)) return out.concat(winRun(s, 'perfect'));
  s.bossDown = true;
  for (const node of s.tiles) if (node.kind === 'bossNode') { node.kind = 'empty'; node.used = true; }
  say(s, 'log.boss.down', { mob: ref('mob.' + t.mob!.id + '.name') }, 'good');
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
export function chooseTheme(s: GameState, id: string) {
  const out: GameEvent[] = [];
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

function winRun(s: GameState, ending = 'perfect') {
  s.status = 'won';
  s.ending = ending as EndingId;
  s.endingFloor = 0;
  say(s, 'log.win', 'good');
  return ev([], 'win', { floor: s.floor, ending });
}

// 30/40 层阶梯的选择：收手进入普通/深入结局，继续则真正下行。
export function chooseEnding(s: GameState, choice: string) {
  const out: GameEvent[] = [];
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
export const hasRelic = (s: GameState, id: string) => s.relics.includes(id);

// 战斗修正全部落在 player 上，forecast 因此无需知道遗物系统的存在，
// 预演与结算读到的永远是同一份数字。
export function syncRelicMods(s: GameState) {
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

function flagRelicNeed(r: RelicDef) {
  if (r.id === 'pennant') return RELIC_PENNANT_FLAGS;
  if (r.id === 'bannerBearer') return RELIC_FLAG_BONUS;
  return 0;
}
// 加不满的旗子遗物不进池子：拿到手却只加一点，和直接扣掉一次三选一没区别
export function relicPool(s: GameState) {
  return RELICS.filter((r) => !hasRelic(s, r.id) && !s.tradedRelics?.includes(r.id) && flagRelicNeed(r) <= flagBonusLeft(s));
}

function takeWeighted(s: GameState, pool: RelicDef[], weights: Record<Rarity, number>): RelicDef | undefined {
  // 传说用固定概率判定；普通池耗尽不会把缺口补成传说。
  const legendary = pool.filter(r => r.rarity === 'legendary');
  const chance = legendary.length ? LEGENDARY_DRAW_CHANCE : 0;
  const u = rand(s);
  if (u < chance) return pool.splice(pool.indexOf(pick(s, legendary)), 1)[0];
  const tiers = RARITY_ORDER.filter(r => pool.some(x => x.rarity === r));
  if (!tiers.length) return;
  const ws = tiers.map(r => weights[r]);
  const total = ws.reduce((a, b) => a + b, 0);
  let x = (u - chance) / (1 - chance) * total, k = 0;
  while (k < tiers.length - 1 && x >= ws[k]) { x -= ws[k]; k++; }
  return pool.splice(pool.indexOf(pick(s, pool.filter(r => r.rarity === tiers[k]))), 1)[0];
}

function drawRelics(s: GameState, candidates: RelicDef[]) {
  const pool = candidates.slice();
  const weights = relicRarityWeights(s.floor);
  const ids: string[] = [];
  for (let i = 0; i < RELIC_DRAW_COUNT && pool.length; i++) {
    const relic = takeWeighted(s, pool, weights);
    if (relic) ids.push(relic.id);
  }
  return ids;
}

function rollRelicChoices(s: GameState, exclude: string[] = []) {
  const all = relicPool(s);
  const fresh = all.filter(r => !exclude.includes(r.id));
  return drawRelics(s, fresh.length >= RELIC_DRAW_COUNT ? fresh : all);
}

export function offerRelics(s: GameState, out: GameEvent[]) {
  const ids = rollRelicChoices(s);
  if (!ids.length) return out;
  s.relicChoices = ids;
  s.relicReroll = 0;
  say(s, 'log.relic.offer', 'magic');
  return ev(out, 'relicOffer', { ids });
}

// 不满意这批就去当铺重掷：每批从 5 金币起，重掷一次涨 5，典当票再减 5。
export const relicRerollsLeft = (s: GameState) => Math.max(0, RELIC_RUN_REROLLS - s.growth.rerolls);

export const relicRerollCost = (s: GameState) =>
  Math.max(0, RELIC_REROLL_BASE + RELIC_REROLL_STEP * (s.relicReroll || 0)
    - (hasRelic(s, 'pawnTicket') ? RELIC_REROLL_DISCOUNT : 0));

export function rerollRelics(s: GameState) {
  const out: GameEvent[] = [];
  if (s.status !== 'playing' || !s.relicChoices) return out;
  if (!relicRerollsLeft(s)) { say(s, 'log.relic.rerollCap', 'warn'); return ev(out, 'deny'); }
  const cost = relicRerollCost(s);
  if (s.player.gold < cost) { say(s, 'log.no.gold', 'warn'); return ev(out, 'deny'); }
  const rng = s.rng;
  const next = rollRelicChoices(s, s.relicChoices);
  if (!next.length) { s.rng = rng; say(s, 'log.relic.noReroll', 'warn'); return ev(out, 'deny'); }
  s.player.gold -= cost;
  traceGold(s, -cost);
  syncRelicMods(s);
  s.relicReroll = (s.relicReroll || 0) + 1;
  s.growth.rerolls++;
  s.relicChoices = next;
  return ev(out, 'reroll', { cost });
}

export function chooseRelic(s: GameState, id: string) {
  const out: GameEvent[] = [];
  if (s.status !== 'playing' || !s.relicChoices || !s.relicChoices.includes(id)) return out;
  // 三选一开出后才把上限买满的极端情况：拒绝而不是白扣一件遗物
  const r = relicById(id)!;
  if (r && flagRelicNeed(r) > flagBonusLeft(s)) { say(s, 'log.relic.flag.cap', { n: FLAG_BONUS_CAP }, 'warn'); return out; }
  s.relicChoices = null;
  return grantRelic(s, id, out);
}

const RELIC_TIERS: RelicRarity[] = [...RARITY_ORDER, 'legendary'];
export function exchangeTier(s: GameState, ids: string[]): RelicRarity | null {
  if (ids.length < 1 || ids.length > 2 || new Set(ids).size !== ids.length || ids.some(id => !hasRelic(s, id) || !relicById(id))) return null;
  const best = Math.max(...ids.map(id => RELIC_TIERS.indexOf(relicById(id)!.rarity)));
  if (ids.length === 2 && best >= RELIC_TIERS.indexOf('epic')) return null;
  return RELIC_TIERS[best + ids.length - 1] ?? null;
}
function exchangeCandidates(s: GameState, ids: string[]) {
  const tier = exchangeTier(s, ids);
  const room = flagBonusLeft(s) + ids.reduce((sum, id) => sum + (s.relicGrants?.[id]?.flags ?? 0), 0);
  return tier ? RELICS.filter(r => r.rarity === tier && !hasRelic(s, r.id) && !s.tradedRelics?.includes(r.id) && flagRelicNeed(r) <= room) : [];
}
export const canExchangeRelics = (s: GameState, ids: string[]) => exchangeCandidates(s, ids).length > 0;

export function exchangeRelics(s: GameState, i: number, ids: string[]): GameEvent[] {
  const out: GameEvent[] = [];
  const t = s.tiles[i];
  if (s.status !== 'playing' || s.forcedCombat >= 0 || t?.kind !== 'exchange' || t.used || !t.revealed) return out;
  const pool = exchangeCandidates(s, ids);
  if (!pool.length) { say(s, 'log.exchange.no', 'warn'); return ev(out, 'deny'); }
  const next = pick(s, pool);
  const p = s.player;
  for (const id of ids) {
    const grant = s.relicGrants?.[id];
    if (grant) {
      p.atk = Math.max(1, p.atk - grant.atk);
      p.def -= grant.def;
      p.maxHp = Math.max(1, p.maxHp - grant.hp);
      s.flagBonus = Math.max(0, s.flagBonus - grant.flags);
      delete s.relicGrants![id];
    }
  }
  (s.tradedRelics ??= []).push(...ids);
  s.relics = s.relics.filter(id => !ids.includes(id));
  p.hp = Math.min(p.hp, maxHpOf(p));
  t.used = true; t.kind = 'empty'; s.pendingEvent = -1;
  (s.exchangeUsedFloors ??= []).push(s.floor);
  syncRelicMods(s);
  for (const tile of s.tiles.slice().reverse()) {
    if (s.flags <= flagCap(s)) break;
    if (tile.flagged && !tile.autoFlag) { tile.flagged = false; s.flags--; }
  }
  say(s, 'log.exchange.done', { n: ids.length, name: ref('relic.' + next.id + '.name') }, 'magic');
  return grantRelic(s, next.id, out);
}

function grantRelic(s: GameState, id: string, out: GameEvent[]): GameEvent[] {
  if (hasRelic(s, id) || s.tradedRelics?.includes(id)) return out;
  const p = s.player;
  const before = { atk: p.atk, def: p.def, hp: p.maxHp, flags: s.flagBonus };
  s.relics.push(id);
  if (id === 'bloodPact') { addAtk(s, 4); p.maxHp = Math.max(8, p.maxHp - 8); p.hp = Math.min(p.hp, maxHpOf(p)); }
  if (id === 'glassCannon') addAtk(s, 3);
  if (id === 'warPaint') { addAtk(s, RELIC_PAINT_ATK); p.maxHp = Math.max(8, p.maxHp - RELIC_PAINT_HP); p.hp = Math.min(p.hp, maxHpOf(p)); }
  if (id === 'whetstone') addAtk(s, RELIC_WHETSTONE_ATK);
  if (id === 'ribguard') p.def += RELIC_RIB_DEF;
  if (id === 'bloodSac') { p.maxHp += RELIC_BLOOD_SAC_HP; p.hp = Math.min(maxHpOf(p), p.hp + RELIC_BLOOD_SAC_HP); }
  if (id === 'pennant') s.flagBonus = Math.min(FLAG_BONUS_CAP, s.flagBonus + RELIC_PENNANT_FLAGS);
  if (id === 'vow') {
    p.maxHp += RELIC_VOW_HP;
    p.hp = Math.min(maxHpOf(p), p.hp + RELIC_VOW_HP);
    p.def += RELIC_VOW_DEF;
    p.atk = Math.max(1, p.atk - RELIC_VOW_ATK);
  }
  if (id === 'carefulStep') s.relicState.trapWard = RELIC_WARD_CHARGES;
  if (id === 'bannerBearer') s.flagBonus = Math.min(FLAG_BONUS_CAP, s.flagBonus + RELIC_FLAG_BONUS);
  if (id === 'fieldKit') {
    p.antidotes++; p.scrolls++;
    ev(out, 'item', { item: 'antidote' });
    ev(out, 'item', { item: 'scroll' });
  }
  if (id === 'bombCache') {
    p.bombs += RELIC_BOMB_CACHE;
    say(s, 'log.bombCache', { n: RELIC_BOMB_CACHE }, 'good');
  }
  (s.relicGrants ??= {})[id] = { atk: p.atk - before.atk, def: p.def - before.def, hp: p.maxHp - before.hp, flags: s.flagBonus - before.flags };
  syncRelicMods(s);
  const r = relicById(id)!;
  say(s, 'log.relic.gain', { name: ref('relic.' + r.id + '.name'), desc: ref('relic.' + r.id + '.desc', RELIC_PARAMS[r.id as keyof typeof RELIC_PARAMS]) }, 'magic');
  return ev(out, 'relicGain', { id });
}

// ---------- persistence ----------
export function serialize(s: GameState) {
  // history / trace 只是本局诊断数据（金币流水、完整日志），不进存档
  const { history, trace, ...rest } = s as GameState & { history?: unknown; trace?: unknown };
  return JSON.stringify(rest);
}
export function deserialize(text: string) {
  try {
    const s = JSON.parse(text);
    if (!s || s.v !== SAVE_VERSION || !Array.isArray(s.tiles)) return null;
    if (s.rift) {
      if (![...RIFT_ROOMS, 'vault'].includes(s.rift.room) || !Array.isArray(s.rift.home?.tiles) || s.rift.home.tiles.length !== SIZE) return null;
      delete s.rift.toxin; // 丢弃旧档里的环境计数，保留人物身上已经有的中毒。
      if (s.rift.room === 'cinder') s.rift.timeLeft = Math.max(0, Math.min(9, Math.floor(Number(s.rift.timeLeft) || 0)));
    }
    const dims = boardSizeOf(s);
    if (s.tiles.length !== dims.cols * dims.rows) return null;
    if (s.rift?.room === 'spiral' && !isSpiralFrontier(s)) s.rift.fogStage = spiralStage(s);
    if (!DIFFICULTIES[s.difficulty] || !s.player) return null;
    const growth = s.growth;
    const n = (value: unknown, cap: number, fallback = 0) => typeof value === 'number' && Number.isFinite(value)
      ? Math.max(0, Math.min(cap, Math.floor(value))) : fallback;
    const floors = (value: unknown) => Array.isArray(value) ? [...new Set(value.filter(f => Number.isInteger(f) && f >= 1 && f <= MAX_FLOOR))] : [];
    s.growth = {
      frontier: Math.max(s.floor, n(growth?.frontier, MAX_FLOOR, s.floor)),
      bloodFloors: floors(growth?.bloodFloors), bloodFocus: growth?.bloodFocus === true,
      bellFloors: floors(growth?.bellFloors),
      hunterChests: Array.from({ length: 6 }, (_, i) => n(growth?.hunterChests?.[i], HUNTER_RELICS_PER_ACT)),
      strataSteps: n(growth?.strataSteps, STRATA_STEP * STRATA_CAP),
      healerHp: n(growth?.healerHp, GROWTH_LIMITS.healer), rerolls: n(growth?.rerolls, RELIC_RUN_REROLLS),
    };
    // 升级奖励字段是后加的：老存档补默认值即可，不必整体作废。
    // 存档在本地，可能被手改，选项与累计值都按白名单重建，别把脏数据带进面板。
    const validChoice = (id: string) => {
      if (typeof id !== 'string') return false;
      const [stat, rarity] = id.split(':');
      return !!levelStat(stat) && ['common', 'rare', 'epic'].includes(rarity);
    };
    s.logFound = Array.isArray(s.logFound) ? s.logFound.filter((id: string) => LOG_PAGES.some((p) => p.id === id)) : [];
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
    for (const key of ['riftUsedFloors', 'exchangeUsedFloors']) {
      s[key] = Array.isArray(s[key]) ? [...new Set(s[key].filter((f: number) => Number.isInteger(f) && f >= 1 && f <= MAX_FLOOR))] : [];
    }
    s.riftSeen = Array.isArray(s.riftSeen) ? [...new Set(s.riftSeen.filter((id: string) => RIFT_ROOMS.includes(id as typeof RIFT_ROOMS[number])))] : [];
    // 旧版未选的楼层奖励没有兑现，首次载入时丢弃。已加到面板或背包的收益不追回。
    delete s.floorBuildAt;
    delete s.floorBuildChoices;
    const mastery = s.mastery;
    s.mastery = Object.fromEntries(Object.entries(LEGACY_MASTERIES).flatMap(([id, card]) => {
      const rank = Number(mastery?.[id]);
      return Number.isFinite(rank) && rank >= 1 ? [[id, Math.min(card.cap, Math.floor(rank))]] : [];
    }));
    s.floorBombRebate = Math.max(0, Math.min(2, Math.floor(Number(s.floorBombRebate) || 0)));
    s.tradedRelics = Array.isArray(s.tradedRelics) ? [...new Set(s.tradedRelics.filter((id: string) => relicById(id)))] : [];
    s.relicGrants = Object.fromEntries(Object.entries(s.relicGrants ?? {}).filter(([id, d]) => relicById(id) && d && ['atk', 'def', 'hp', 'flags'].every(k => Number.isFinite((d as Record<string, unknown>)[k]))));
    s.relics = Array.isArray(s.relics) ? [...new Set(s.relics.filter((id: string) => relicById(id)))] : [];
    s.relicChoices = Array.isArray(s.relicChoices) ? s.relicChoices.filter((id: string) => relicById(id)) : null;
    if (!s.relicChoices || !s.relicChoices.length) s.relicChoices = null;
    s.relicReroll = Number.isFinite(s.relicReroll) ? Math.max(0, s.relicReroll) : 0;
    const rs = s.relicState && typeof s.relicState === 'object' ? s.relicState : {};
    s.relicState = {
      whet: Math.max(0, Math.floor(rs.whet || 0)),
      firstKill: !!rs.firstKill,
      trapWard: Math.max(0, Math.floor(rs.trapWard || 0)),
      survey: Math.max(0, Math.floor(rs.survey || 0)),
      heart: Math.max(0, Math.floor(rs.heart || 0)),
      bombForge: Math.min(RELIC_FORGE_CAP, Math.max(0, Math.floor(rs.bombForge || 0))),
    };
    s.bought = s.bought && typeof s.bought === 'object' ? s.bought : {};
    s.log = Array.isArray(s.log) ? s.log.filter((e: LogEntry) => e && typeof e.k === 'string') : [];
    s.logId = Number.isFinite(s.logId) ? Math.max(0, s.logId) : s.log.length;
    s.mode = ['explore', 'flag', 'bomb', 'scroll'].includes(s.mode) ? s.mode : 'explore';
    s.flags = Number.isFinite(s.flags) ? Math.max(0, Math.floor(s.flags)) : 0;
    s.flagBonus = Number.isFinite(s.flagBonus) ? Math.min(FLAG_BONUS_CAP, Math.max(0, Math.floor(s.flagBonus))) : 0;
    s.stairsIndex = Number.isFinite(s.stairsIndex) ? s.stairsIndex : -1;
    s.solvedFlags = Number.isFinite(s.solvedFlags) ? Math.max(0, Math.floor(s.solvedFlags)) : 0;
    s.defDebt = Number.isFinite(s.defDebt) ? Math.max(0, Math.floor(s.defDebt)) : 0;
    // 面板数值同样要能兜住：NaN/负数会让 HUD 与战斗预演一起算错
    const pd = DIFFICULTIES[s.difficulty];
    const num = (v: unknown, fallback: number): number => (Number.isFinite(v as number) ? (v as number) : fallback);
    s.player.maxHp = Math.max(1, Math.floor(num(s.player.maxHp, pd.hp)));
    s.player.hp = Math.min(s.player.maxHp, Math.max(0, Math.floor(num(s.player.hp, s.player.maxHp))));
    s.player.def = Math.max(0, Math.floor(num(s.player.def, 1)));
    s.player.atk = Math.max(1, Math.floor(num(s.player.atk, 2)));
    s.player.shield = Math.min(SHIELD_CAP, Math.max(0, Math.floor(num(s.player.shield, 0))));
    s.player.sanity = Math.min(SANITY_MAX, Math.max(0, num(s.player.sanity, SANITY_START)));
    const stObj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' ? (v as Record<string, unknown>) : null);
    const b = stObj(s.player.burn);
    s.player.burn = b && (b.turns as number) > 0 ? { turns: Math.min(10, Math.max(0, Math.floor((b.turns as number)))), dmg: Math.max(1, Math.floor((b.dmg as number) || 1)) } : null;
    const po = stObj(s.player.poison);
    s.player.poison = po && (po.turns as number) > 0 ? { turns: Math.min(10, Math.max(0, Math.floor((po.turns as number)))), dmg: Math.max(1, Math.floor((po.dmg as number) || 1)) } : null;
    const db = stObj(s.player.defBreak);
    s.player.defBreak = db && (db.turns as number) > 0 ? { turns: Math.min(10, Math.max(0, Math.floor((db.turns as number)))), amount: Math.min(2, Math.max(1, Math.floor((db.amount as number) || 1))) } : null;
    s.player.focus = Math.max(0, Math.floor(num(s.player.focus, 0)));
    for (const k of ['gold', 'potions', 'bombs', 'scrolls', 'antidotes', 'magicPotions']) (s.player as unknown as Record<string, number>)[k] = Math.max(0, Math.floor(num((s.player as unknown as Record<string, number>)[k], 0)));
    // 承伤/增伤从百分比改为具体数值：这些派生字段一律按遗物重建，
    // 老存档里的 0.75 倍承伤、0.6 倍精英承伤都已作废。龙鳞护符改成防御，按差额补上。
    const owned = s.relics;
    const relic = (id: string) => owned.includes(id);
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
      ? s.eventSchedule.filter((e: EventScheduleEntry) => e && Number.isFinite(e.floor) && EVENT_KINDS.includes(e.kind))
      : [];
    // 事件表缺失或被清洗成空时补齐到 30 层：否则从某层起就再也没有商店与神龛，
    // 而且玩家完全看不出异常。补全用确定性生成，结束后恢复随机流，不影响这一局后续的随机。
    if (new Set(s.eventSchedule.map((e: EventScheduleEntry) => e.floor)).size < MAX_FLOOR) {
      const kept = new Map(s.eventSchedule.map((e: EventScheduleEntry) => [e.floor, e.kind]));
      const rng = Number.isFinite(s.rng) ? s.rng : (Number.isFinite(s.seed) ? s.seed | 0 : 1);
      const filled = planEvents(s);
      s.rng = rng;
      s.eventSchedule = filled.map((e: EventScheduleEntry) => ({ floor: e.floor, kind: (kept.get(e.floor) || e.kind) as EventKind }));
    }
    // 主题字段同样是后加的：按白名单重建，首区永远常规
    const themes = Array.isArray(s.actThemes) ? s.actThemes : [];
    s.actThemes = Array(ACTS + 1).fill(null);
    for (let a = 2; a <= THEMED_ACTS; a++) s.actThemes[a] = THEMES.includes(themes[a] as string) ? themes[a] : null;
    s.pendingTheme = Number.isFinite(s.pendingTheme) && s.pendingTheme >= 2 && s.pendingTheme <= THEMED_ACTS ? s.pendingTheme : 0;
    s.themeChoices = Array.isArray(s.themeChoices) ? s.themeChoices.filter((id: string) => THEMES.includes(id as string)) : null;
    if (!s.pendingTheme || !s.themeChoices || !s.themeChoices.length) s.themeChoices = null;
    for (const t of s.tiles) {
      t.fire = !!t.fire;
      t.summoned = !!t.summoned;
      if (SHOP_KINDS.includes(t.kind) && (!t.stock || typeof t.stock !== 'object')) t.stock = { ...EVENT_STOCK[t.kind as ShopKind] };
      if (t.kind === 'shopRelic') {
        t.relicOffer! = Array.isArray(t.relicOffer!) ? t.relicOffer!.filter((id: string) => relicById(id)) : [];
        t.stock!.relic = t.relicOffer!.length;
      }
    }
    // 本层配方（s.plan）是生成棋盘前的唯一依据：缺了它 ensureBoard 会直接抛异常，
    // 而它是纯函数、不消耗随机数，重算一边最安全。
    if (!s.plan || typeof s.plan !== 'object') s.plan = planFloor(s, s.floor, DIFFICULTIES[s.difficulty]);
    return s;
  } catch { return null; }
}

export function tileLabel(t: Tile, s?: GameState) {
  const view = s && spiralTileState(s, t.i);
  if (view === 'fog' || view === 'void') return tr('tile.' + view);
  if (t.kind === 'bossNode') return tr('tile.bossNode.' + t.bossNode);
  if (t.kind === 'rift' || t.kind === 'riftExit' || t.kind === 'exchange') return tr('tile.' + t.kind);
  if (t.kind === 'chest' && t.revealed && !t.used) {
    const offering = s && riftOffering(s, t.i);
    if (offering) return tr('tile.chest.' + offering.type, { cost: offering.cost });
    if (t.chest?.type.startsWith('vault') || t.chest?.type === 'cinderMedicine' || t.chest?.type === 'hunterSupplies' || t.chest?.type === 'bellRelic') return tr('tile.chest.' + t.chest.type);
  }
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
  if (t.kind === 'totemMagic') return t.used ? tr('tile.totem.magic.spent') : tr('tile.totem.magic', { dmg: t.totem!.dmg!, left: t.totem!.charges! });
  if (t.kind === 'totemDeath') return t.used ? tr('tile.totem.death.spent') : tr('tile.totem.death', { atk: t.totem!.atk!, def: t.totem!.def! });
  if (t.kind === 'totemSummon') return t.used ? tr('tile.totem.summon.spent') : tr('tile.totem.summon', { left: t.totem!.charges! });
  if (t.mob && t.mob!.hp > 0) {
    const name = ref('mob.' + t.mob!.id + '.name');
    return t.mob!.reviveHp && !t.mob!.revived ? tr('tile.mob.revive', { name, hp: t.mob!.reviveHp }) : tr('tile.mob', { name });
  }
  if (t.relicDrop) return tr('tile.relic.drop');
  if (t.kind === 'chest') {
    const nm = tr(t.used ? 'tile.chest.used' : 'tile.chest');
    return t.n ? tr('tile.spent.danger', { name: nm, n: t.n }) : nm;
  }
  if (t.kind === 'stairs') return t.n ? tr('tile.stairs.danger', { n: t.n }) : tr('tile.stairs');
  const name = t.mob ? tr('tile.mob.cleared', { name: ref('mob.' + t.mob!.id + '.name') })
    : t.kind === 'trap' ? tr(t.used ? 'tile.trap.used' : 'tile.trap')
    : t.kind === 'altar' ? tr(t.used ? 'tile.altar.used' : 'tile.altar')
    : t.kind === 'chest' ? tr(t.used ? 'tile.chest.used' : 'tile.chest')
    : t.kind === 'potion' ? tr(t.used ? 'tile.potion.used' : 'tile.potion')
    : t.kind === 'bomb' ? tr(t.used ? 'tile.bomb.used' : 'tile.bomb')
    : t.kind === 'scroll' ? tr(t.used ? 'tile.scroll.used' : 'tile.scroll')
    : REMAINS_KINDS.includes(t.kind as RemainsKind) ? tr('tile.' + t.kind + (t.used ? '.used' : ''))
    : EVENT_KINDS.includes(t.kind as EventKind) ? tr('tile.' + t.kind)
    : null;
  if (name == null) return t.n ? tr('tile.danger', { n: t.n }) : tr('tile.empty');
  const spent = t.mob ? t.mob!.hp <= 0 : t.used;
  return spent && t.n ? tr('tile.spent.danger', { name, n: t.n }) : name;
}