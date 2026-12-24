export type Rarity = 'common' | 'rare' | 'epic';
export type RelicRarity = Rarity | 'legendary';
export type RelicCat = 'explore' | 'combat' | 'supply' | 'pact';
export type Region = 'base' | 'inferno' | 'totem' | 'grave';
export type Race = 'beast' | 'ooze' | 'undead' | 'humanoid' | 'construct' | 'demon' | 'elemental' | 'dragon';
export type HeartPhaseId = 'shell' | 'tentacle' | 'core';
export type ShopKind = 'shopSupply' | 'shopRelic' | 'shrine';
export type RemainsKind = 'corpse' | 'bones' | 'tomb';
export type EventKind = ShopKind | RemainsKind;
export type ShopItemId = 'potion' | 'scroll' | 'bomb' | 'shield' | 'antidote' | 'whet' | 'plate' | 'elixir' | 'pouch' | 'relic';

export interface RelicDef { id: string; icon: string; cat: RelicCat; rarity: RelicRarity }
export interface MobDef { id: string; icon: string; race: Race; hp: number; atk: number; def: number; min?: number; max?: number }
export interface BossDef { id: string; icon: string; race: Race; hp: number; atk: number; def: number; xp?: number; gold?: number }
export interface MobSkill { burn?: number; poison?: number }
export interface HeartStageConfig { hp: number; atk: number; def: number; sanity?: number; poison?: number; burn?: number; grow?: number; heal?: number; doom?: number }
export interface HeartConfig {
  order: HeartPhaseId[];
  shell: HeartStageConfig;
  tentacle: HeartStageConfig & { sanity: number; poison: number; burn: number };
  core: HeartStageConfig & { grow: number; heal: number; sanity: number; doom: number };
}
export interface WheelOutcome { id: string; weight: number; gold?: number; n?: number; rarity?: Rarity }
export interface BoxStage { cost: number; rarity: Rarity; gold?: number }
export interface RemainsLoot { id: string; w: number; min?: number; max?: number; n?: number; rarity?: Rarity }
export interface AltarOption { id: string; icon: string }
export interface LevelStat { id: string; icon: string; minRarity?: Rarity; vals: Record<Rarity, number> }
export interface TalentDef { id: string; icon: string; color: string }
export interface Difficulty { id: string; threat: number; power: number; loot: number; hp: number; gold: number; potions: number }
export interface LogZone { id: string; from: number; to: number }
export interface LogPage { id: string; zone: string }
export interface LoreChapter { id: number; at: number }
export interface Meta { medals?: Record<string, boolean>; [k: string]: unknown }

export interface RngState { rng: number }
export interface TileLike { i: number; kind: string; revealed: boolean; n: number }
export interface MobAttack { atk: number; mini?: boolean; armorPierce?: number }
export interface CombatPlayer {
  hp: number; atk: number; def?: number; defPenalty?: number;
  takeMul: number; takeFlat: number; ambushMul?: number;
  shield?: number; thorns: number; freeKill?: boolean; eliteAtkBonus?: number;
}
export interface CombatMob extends MobAttack {
  id?: string; icon?: string; race?: string;
  hp: number; maxHp: number; def: number;
  burn?: number; poison?: number; heartStage?: number;
  elite?: boolean; boss?: boolean; finalBoss?: boolean;
  phaseId?: HeartPhaseId; doomCharge?: number; phaseOpened?: boolean;
  reviveHp?: number; revived?: boolean;
  aura?: { atk: number; def: number } | null;
  xp: number; gold: number;
}
export interface ThemeState { floor: number; actThemes?: (string | null)[] }

export type GameStatus = 'playing' | 'dead' | 'won';
export type EndingId = 'failure' | 'normal' | 'deep' | 'perfect';
export type Mode = 'explore' | 'flag' | 'bomb' | 'scroll';
export type Tone = 'info' | 'good' | 'bad' | 'warn' | 'magic';
export interface LogEntry { id: number; k: string; p?: Record<string, unknown> | null; tone: Tone }
export interface GameEvent { type: string; [key: string]: unknown }
export interface StatusBurn { turns: number; dmg: number }
export interface StatusPoison { turns: number; dmg: number }
export interface StatusDefBreak { turns: number; amount: number }
export interface Player {
  hp: number; maxHp: number; atk: number; def: number; lv: number; xp: number; xpNext: number;
  gold: number; potions: number; bombs: number; scrolls: number; antidotes: number; magicPotions: number;
  shield: number; sanity: number; burn: StatusBurn | null; poison: StatusPoison | null; defBreak: StatusDefBreak | null;
  focus: number; defPenalty: number; takeMul: number; takeFlat: number; eliteAtkBonus: number; ambushMul: number;
  freeKill: boolean; thorns: number; atkBonus: number; goldBonus: number; wardBonus: number; killHeal: number;
}
export interface Mob {
  id: string; icon: string; race: string; hp: number; maxHp: number; atk: number; def: number;
  xp: number; gold: number; burn: number; poison: number;
  elite: boolean; boss: boolean; mini: boolean;
  armorPierce?: number;
  finalBoss?: boolean; phaseId?: HeartPhaseId; heartStage?: number; doomCharge?: number; phaseOpened?: boolean; corePulseUsed?: boolean; coreSecondPulseUsed?: boolean; recoveryCaught?: boolean; pressureHandled?: number;
  aura?: { atk: number; def: number } | null; reviveHp?: number; revived?: boolean;
  cut?: { def: number; atk: number }; shopkeeper?: boolean;
}
export interface Totem { charges?: number; dmg?: number; atk?: number; def?: number }
export type BossNodeKind = 'furnace' | 'rift' | 'riftHeat' | 'riftTotem' | 'riftGrave' | 'outerSeal' | 'innerSeal';
export type SpiralLayout = 'square' | 'wide' | 'frontier' | 'frontier-clues' | 'vortex';
export type RiftRoom = 'swamp' | 'plaza' | 'treasure' | 'vault' | 'reliquary' | 'cinder' | 'spiral';
export interface Tile {
  mimic?: boolean;
  bossNode?: BossNodeKind; bossNodeFlared?: boolean;
  i: number; kind: string; revealed: boolean; flagged: boolean; n: number; remainsLoot?: unknown;
  mob: Mob | null; used: boolean; chest: { type: string } | null; relicDrop: boolean; fire: boolean;
  totem?: Totem; stock?: Record<string, number>; relicOffer?: string[]; robbery?: boolean; deny?: number;
  wheelIndex?: number; wheelOutcome?: string; wheelRelics?: string[];
  boxRelics?: string[] | null; boxBroken?: boolean; robLoot?: string[] | null; lootGold?: number;
  shopkeeper?: boolean; summoned?: boolean; autoFlag?: boolean;
}
export interface RelicState { whet: number; firstKill: boolean; trapWard: number; survey: number; heart: number; bombForge: number }
export interface BoxState { stage: number; done: boolean }
export interface Stats { kills: number; revealed: number; goldEarned: number; damage: number; turns: number; chests: number; chestRelics: number; brawler: { hp: number; atk: number; def: number; heal: number } }
export interface EventScheduleEntry { floor: number; kind: EventKind }
export interface FloorPlan {
  monsters: number; traps: number; chests: number; drops: number; elite: number; boss: number; mini: number;
  altar: number; stairs: number; event: EventKind | null; wheel: boolean; sacrifice: boolean; hut: boolean;
  library: boolean; crack: boolean; walls: number; firePatches: number; totemTypes: string[]; revive: boolean; door: boolean;
}
export interface GameState {
  v: number; seed: number; rng: number; difficulty: string; status: GameStatus;
  ending: EndingId | null; endingFloor: number; endingAck: boolean; deathCause: string;
  keyTooth: boolean; keyHandle: boolean; keyGateOpened: boolean; keyHandleFloor: number; keyHandleKind: string;
  sanityMax: number; bookChapter: boolean; libraryUsed: boolean; libraryFloor: number; crackUsed: boolean; crackAccepted: boolean;
  pendingLibrary: number; pendingCrack: number;
  floor: number; tiles: Tile[]; generated: boolean; player: Player;
  talent: string | null; talentPending: boolean; bought: Record<string, number>;
  relics: string[]; relicChoices: string[] | null; relicReroll: number; relicState: RelicState;
  levelChoices: string[] | null; levelOffers: number; levelReroll: number; levelTaken: Record<string, number>;
  hasKey: boolean; stairsFound: boolean; stairsIndex: number; bossDown: boolean; doorUsed: boolean;
  actThemes: (string | null)[]; pendingTheme: number; themeChoices: string[] | null;
  hazardClock: number; mode: Mode; flags: number; logFound: string[]; flagBonus: number;
  solved: boolean; solvedFlags: number; chestFound: boolean; defDebt: number;
  pendingCombat: number; forcedCombat: number; pendingAltar: number; pendingDoor: number; pendingEvent: number;
  pendingWheel: number; pendingSacrifice: number; pendingHut: number;
  wheelUsed: boolean; sacrificeUsed: boolean; hutUsed: boolean; shopRobbed: boolean; doll: boolean;
  box: BoxState; eventSchedule: EventScheduleEntry[]; stats: Stats; log: LogEntry[]; logId: number;
  trace?: { f: number; t: number; d: number; g: number }[];
  history?: { f: number; t: number; k: string; p: Record<string, unknown> | null }[];
  plan?: FloorPlan;
  rift?: { room: RiftRoom; timeLeft?: number; fogStage?: number; spiralLayout?: SpiralLayout; home: BoardSnapshot } | null;
  riftSeen?: RiftRoom[];
  riftUsedFloors?: number[]; exchangeUsedFloors?: number[];
  mastery?: Record<string, number>; // 旧档里已取得的专精
  floorBombRebate?: number;
  growth: { frontier: number; bloodFloors: number[]; bloodFocus: boolean; bellFloors: number[]; hunterChests: number[];
    strataSteps: number; healerHp: number; rerolls: number };
  tradedRelics?: string[];
  relicGrants?: Record<string, { atk: number; def: number; hp: number; flags: number }>;
}
export type BoardSnapshot = Pick<GameState, 'tiles' | 'generated' | 'hasKey' | 'stairsFound' | 'stairsIndex' | 'bossDown' | 'flags' | 'solved' | 'solvedFlags' | 'chestFound' | 'hazardClock' | 'plan'> & { shield: number; firstKill: boolean; bombRebate: number };
export interface ShopItem { id: ShopItemId; icon: string; base: number }

export interface OpenOpts { force?: boolean; silent?: boolean; safe?: boolean; noFlood?: boolean }
export interface KillOpts { bomb?: boolean; strike?: boolean; rounds?: number; take?: number }
export interface ForecastResult {
  heart: boolean; deal: number; rawDeal: number; rounds: number; counters: number;
  take: number; absorb: number; perHit: number; reflect: number; counterHp: number;
  kill: boolean; revive: boolean; lethal: boolean; doomLethal: boolean; doomAfter: number;
  heal: number; grow: number; reviveHp: number; phase: string;
  thorns: number; thornsKill: boolean; mobAfter: number;
}
