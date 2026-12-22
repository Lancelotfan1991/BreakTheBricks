import type { MobDef, BossDef, MobSkill, HeartConfig, Race, Region } from '../types.js';
export const ROSTERS: Record<Region, MobDef[]> = {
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
export const ELITES: Record<Region, BossDef> = {
  base: { id: 'guardian', icon: 'guardian', race: 'construct', hp: 1, atk: 1, def: 0 },
  inferno: { id: 'emberWarden', icon: 'guardian', race: 'construct', hp: 1, atk: 1, def: 0 },
  totem: { id: 'totemWarden', icon: 'guardian', race: 'construct', hp: 1, atk: 1, def: 0 },
  grave: { id: 'graveKeeper', icon: 'guardian', race: 'undead', hp: 1, atk: 1, def: 0 },
};
// 小 BOSS：不拿钥匙、但比钥匙守卫更硬，击杀掉宝箱
export const MINIS: Record<Region, BossDef> = {
  base: { id: 'miniWarden', icon: 'crown', race: 'construct', hp: 1, atk: 1, def: 1 },
  inferno: { id: 'miniEmber', icon: 'crown', race: 'demon', hp: 1, atk: 1, def: 1 },
  totem: { id: 'miniTotem', icon: 'crown', race: 'construct', hp: 1, atk: 1, def: 1 },
  grave: { id: 'miniGrave', icon: 'crown', race: 'undead', hp: 1, atk: 1, def: 1 },
};
export const BOSSES: Record<Region, BossDef> = {
  base: { id: 'dragon', icon: 'dragon', race: 'dragon', hp: 1, atk: 1, def: 0 },
  inferno: { id: 'infernoLord', icon: 'flame', race: 'demon', hp: 1, atk: 1, def: 0 },
  totem: { id: 'totemColossus', icon: 'totem', race: 'construct', hp: 1, atk: 1, def: 0 },
  grave: { id: 'graveLord', icon: 'skull', race: 'undead', hp: 1, atk: 1, def: 0 },
};
// 30/40 层主线关底基准（普通难度），与各自的场地机关配合。
export const SPECIAL_BOSSES: Record<number, BossDef> = {
  30: { id: 'abyssSovereign', icon: 'dragon', race: 'elemental', hp: 108, atk: 21, def: 5, xp: 12, gold: 80 },
  40: { id: 'gatekeeper', icon: 'guardian', race: 'construct', hp: 144, atk: 24, def: 7, xp: 14, gold: 100 },
};

// 怪物技能值：着火/剧毒的初始强度由怪种决定，不再用全局固定数。
export const MOB_SKILLS: Record<string, MobSkill> = {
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
export const mobSkills = (m?: { burn?: number; poison?: number } | null): MobSkill | null => (m && (m.burn || m.poison)) ? { burn: m.burn || 0, poison: m.poison || 0 } : null;

// 最终首领：大地心脏。不是一条总血条，而是同一格连续三场首领战：
// 外壳、触手、核心各自满血、各自一条血条，击败前一个才会出现下一个。
export const HEART: HeartConfig = {
  order: ['shell', 'tentacle', 'core'],
  shell: { hp: 36, atk: 0, def: 9 },
  tentacle: { hp: 48, atk: 16, def: 2, sanity: 8, poison: 8, burn: 8 },
  core: { hp: 36, atk: 12, def: 3, grow: 5, heal: 6, sanity: 8, doom: 5 },
};

export const RACES: Race[] = ['beast', 'ooze', 'undead', 'humanoid', 'construct', 'demon', 'elemental', 'dragon'];
// 不再给每一小层起名：显示「大层名 · 第 N 层」，深度仍由 zoneDepth 给出
