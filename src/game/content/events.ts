import type { ShopKind, RemainsKind, EventKind, ShopItemId, WheelOutcome, BoxStage, RemainsLoot, AltarOption, RelicRarity } from '../types.js';
export const SHOP_KINDS: ShopKind[] = ['shopSupply', 'shopRelic', 'shrine'];
export const REMAINS_KINDS: RemainsKind[] = ['corpse', 'bones', 'tomb'];
export const EVENT_KINDS: EventKind[] = [...SHOP_KINDS, ...REMAINS_KINDS];
export const EVENT_ITEMS: Record<ShopKind, ShopItemId[]> = {
  shopSupply: ['potion', 'scroll', 'bomb', 'shield', 'antidote'],
  shopRelic: ['relic'],
  shrine: ['whet', 'elixir', 'pouch'],
};
// 每个事件格的库存：买一件少一件，买空售罄；下一层的新事件格才刷新。
// 永久属性（神龛）每格各 1 件，配合价格递增双重防止金币无限换战力。
// 转盘：钻石级隐藏事件。权重固定，结果由种子随机；UI 只负责把指针停到对应扇区。
export const WHEEL_OUTCOMES: WheelOutcome[] = [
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
export const BOX_STAGES: BoxStage[] = [
  { cost: 5, rarity: 'common' },
  { cost: 10, rarity: 'rare' },
  { cost: 15, rarity: 'epic' },
  { cost: 20, rarity: 'epic', gold: 25 },
];
export const BOX_BREAK_ATK = 30;       // 攻击力达到这个值才能砸开匣子
export const EVENT_STOCK: Record<ShopKind, Record<string, number>> = {
  shopSupply: { potion: 1, scroll: 2, bomb: 2, shield: 2, antidote: 2 },
  shopRelic: { relic: 3 },
  shrine: { whet: 1, elixir: 1, pouch: 1 },
};
// 遗骸类事件：每次搜索只结算一件，权重合计 100。
export const REMAINS_PLAYER_KEY: Record<string, string> = { potion: 'potions', bomb: 'bombs', scroll: 'scrolls', antidote: 'antidotes' };
export const REMAINS_LOOT: Record<RemainsKind, RemainsLoot[]> = {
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

export const SHOP: { id: ShopItemId; icon: string; base: number }[] = [
  { id: 'potion', icon: 'potion', base: 14 },
  { id: 'whet', icon: 'sword', base: 20 },
  { id: 'plate', icon: 'shield', base: 20 },
  { id: 'elixir', icon: 'flask', base: 20 },
  { id: 'pouch', icon: 'flag', base: 20 },
  { id: 'scroll', icon: 'scroll', base: 14 },
  { id: 'bomb', icon: 'bomb', base: 14 },
  { id: 'shield', icon: 'shield', base: 14 },
  { id: 'antidote', icon: 'flask', base: 14 },
];
// 遗物按品级定价：遗物商店会亮出具体一件，购买前就知道品级与价格。
export const RELIC_PRICE: Record<RelicRarity, number> = { common: 45, rare: 70, epic: 105, legendary: 165 };

export const EVENT_ROLL: [EventKind, number][] = [
  ['shopSupply', 10],
  ['shopRelic', 6],
  ['shrine', 29],
  ['corpse', 20],
  ['bones', 18],
  ['tomb', 17],
];

export const ALTAR_OPTIONS: AltarOption[] = [
  { id: 'blood', icon: 'sword' },
  { id: 'pray', icon: 'heart' },
  { id: 'greed', icon: 'coin' },
  { id: 'banner', icon: 'flag' },
];
