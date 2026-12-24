import { createBoardMist } from './boardMist.js';
import { createMapCamera } from './mapCamera.js';
import * as G from './game.js';
import { t as tr } from './i18n.js';
import { audio } from './audio.js';
import { fx } from './fx.js';
import type { GameState, GameEvent, Tile, Mob, RelicDef, EndingId, Mode, ShopKind, ForecastResult } from './game/types.js';

type MetaRecord = {
  wins: number; runs: number; deep: number;
  medals: Record<string, boolean>; logs: Record<string, number>; endings: Record<string, boolean>;
}
interface TileButton extends HTMLButtonElement { _sig?: string; _n?: number }
interface TileView { cls: string; inner: string; n: number; label: string }
interface HeldTile extends TileView { flag: boolean }
interface Point { x: number; y: number }
interface FlyDef { icon: string; sel: string; cls: string; color: string }
// 事件总线是异构的：同一条 GameEvent 在不同 type 下携带不同载荷，这里按 UI 用到的字段统一声明
interface FxEvent {
  type: string;
  i: number; at: number; amount: number; dmg: number; left: number; cap: number; cost: number; lv: number; xp: number;
  on: boolean; boss: boolean; source: string; kind: string; id: string; item: string; phase: string;
  tiles: number[]; flagged: number[]; count: number; perfect: boolean; mob: Mob;
  [key: string]: unknown;
}
interface ExchangeSnap { i: number; mob: number; me: number; mobMax: number; meMax: number }
interface RemainsLootView { type: string; n?: number; id?: string; relic?: string }
interface HutResult { page?: string; picks?: string[]; hp?: number; sane?: number; gold?: number; [key: string]: unknown }
interface StatusInfo { name: string; desc: string; now: string | boolean | null | undefined }

const END_ICON: Record<EndingId, string> = { failure: 'skull', normal: 'gate', deep: 'stairs', perfect: 'heart' };

const $ = (s: string): HTMLElement => document.querySelector(s) as HTMLElement;
const RUN_KEY = 'bbr.run';
const META_KEY = 'bbr.meta';
const SEEN_KEY = 'bbr.seen';

const el: Record<string, HTMLElement> = {
  title: $('#screen-title'), game: $('#screen-game'), board: $('#board'), wrap: $('#boardWrap'),
  frame: $('.board-frame'), mapViewport: $('#mapViewport'), mapWorld: $('#mapWorld'),
  floorNum: $('#floorNum'), floorName: $('#floorName'), floorSub: $('#floorSub'),
  hpFill: $('#hpFill'), hpText: $('#hpText'), hpBar: $('.hud-hp'), hpCells: $('#hpCells'),
  shieldChip: $('#shieldChip'), shieldVal: $('#shieldVal'),
  dollChip: $('#dollChip'),
  sanityBtn: $('#sanityBtn'), sanityText: $('#sanityText'), statusChips: $('#statusChips'),
  sanityFx: $('#sanityFx'),
  atk: $('#atkVal'), def: $('#defVal'), gold: $('#goldVal'), lv: $('#lvNum'), ring: $('#xpRing'),
  threat: $('#threatVal'), threatChip: $('#threatChip'), keyChip: $('#keyChip'), keyToothChip: $('#keyToothChip'), keyHandleChip: $('#keyHandleChip'), bookChapterChip: $('#bookChapterChip'), themeChip: $('#themeChip'),
  cons: $('#actConsumables'), consLabel: $('#consLabel'), consCount: $('#consCount'), flag: $('#flagCount'),
  log: $('#logLine'), ticker: $('.ticker'),
  scrim: $('#scrim'), sheet: $('#sheet'), sheetBody: $('#sheetBody'),
  toast: $('#toast'), combatPop: $('#combatPop'), floorCard: $('#floorCard'), fcDepth: $('#fcDepth'), fcName: $('#fcName'), fcAct: $('#fcAct'),
  diffGrid: $('#diffGrid'), record: $('#record'), medals: $('#medals'), btnPrimary: $('#btnPrimary'), btnNewRun: $('#btnNewRun'), actionbar: $('#actionbar'),
  relicBar: $('#relicBar'), relicSlots: $('#relicSlots'),
  bossBar: $('#bossBar'), bossName: $('#bossName'), bossFill: $('#bossFill'), bossCells: $('#bossCells'),
  bossHp: $('#bossHp'), bossAtk: $('#bossAtk'),
};

// 全局唯一可变状态。函数入口用局部 const S 收窄（确定非空处用 state!），
// 避免在几百处读点重复写断言，也让「哪些函数允许无局运行」一眼可见。
let state: GameState | null = null;
let difficulty: string = localStorage.getItem('bbr.diff') || 'normal';
let meta: MetaRecord = loadMeta();
let tiles: TileButton[] = [];
let sheetKind: string | null = null;
let lastSanityBand: ReturnType<typeof sanityBand> | null = null;
let sheetLock = false;
let busy = false;
// 行囊两段式：第一次点选，第二次确认使用；抽屉重绘时靠它保住选中项
let consSel: string | null = null;
// 玩家已经确认过「这层还有东西没处理，仍然下楼」
let descendAck = false;
let toastTimer = 0;
// 首次开局先选天赋，选完再把玩法说明推上来，两个锁定抽屉不抢同一张 sheet
let firstRunHelp = false;
// 识破时状态已一次性翻完，DOM 却要按节奏回放：solveHold 暂存掀开前的砖面，solveAnim 标记本格正在掀
let solveHold: Map<number, HeldTile> | null = null;
const solveAnim = new Map<number, boolean>();
let solveTimers: number[] = [];

function loadMeta(): MetaRecord {
  try {
    const m: MetaRecord = Object.assign({ wins: 0, runs: 0, deep: 0, medals: {}, logs: {}, endings: {} }, JSON.parse(localStorage.getItem(META_KEY) || '{}'));
    if (!m.endings || typeof m.endings !== 'object') m.endings = {};
    if (!m.logs || typeof m.logs !== 'object') m.logs = {};
    m.medals = G.sanitizeMedals(m.medals);
    return m;
  } catch { return { wins: 0, runs: 0, deep: 0, medals: {}, logs: {}, endings: {} }; }
}
function saveMeta() { localStorage.setItem(META_KEY, JSON.stringify(meta)); }
function saveRun() {
  const S = state;
  if (S?.status === 'playing') localStorage.setItem(RUN_KEY, G.serialize(S));
}

/* ─────────── 棋盘尺寸 ─────────── */
const tilePresses = new Set<() => void>();
const cancelTilePresses = () => { for (const cancel of tilePresses) cancel(); };
const mapCamera = createMapCamera(el.mapViewport, el.mapWorld, cancelTilePresses);
function fitBoard() {
  if (!el.wrap || el.game.hidden) return;
  const spiral = state?.rift?.room === 'spiral';
  const r = el.wrap.getBoundingClientRect();
  const cs = getComputedStyle(el.frame);
  const pad = parseFloat(cs.paddingLeft) * 2 + parseFloat(cs.borderLeftWidth) * 2;
  const { cols, rows } = G.boardSizeOf(state!);
  const gap = spiral ? 0 : cols > G.COLS ? 3 : 4;
  const t = Math.floor(Math.min((r.width - pad - gap * (cols - 1)) / cols, (r.height - pad - gap * (rows - 1)) / rows));
  const size = Math.max(spiral ? 4 : cols > G.COLS ? 18 : 26, Math.min(64, t));
  el.board.style.setProperty('--board-cols', String(cols));
  document.documentElement.style.setProperty('--tile', size + 'px');
  document.documentElement.style.setProperty('--gap', gap + 'px');
  mapCamera.redraw();
}

/* ─────────── 棋盘渲染 ─────────── */
const svg = (id: string, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const sanityBand = (n: number) => ({ valor: 'silent', '': 'sway', panic: 'whisper', despair: 'hear', breakdown: 'breakdown' } as const)[G.sanityStateAt(n)];
const detectorOffInBand = (band: ReturnType<typeof sanityBand>) => band === 'hear' || band === 'breakdown';
const SANITY_DESCRIPTION = {
  despairAtk: G.SANITY_DESPAIR_ATK_PENALTY, despairDef: G.SANITY_DESPAIR_DEF_PENALTY,
  breakdownAtk: G.SANITY_BREAKDOWN_ATK_PENALTY, breakdownDef: G.SANITY_BREAKDOWN_DEF_PENALTY,
  despairHp: Math.round(G.SANITY_DESPAIR_HP_PENALTY * 100), breakdownHp: Math.round(G.SANITY_BREAKDOWN_HP_PENALTY * 100),
};
function resetSanityFx() {
  if (el.sanityFx) {
    el.sanityFx.hidden = true;
    el.sanityFx.removeAttribute('style');
  }
  if (el.board) el.board.classList.remove('detector-down');
  lastSanityBand = null;
}

let syncBoardMist: ReturnType<typeof createBoardMist> | undefined;

function buildBoard() {
  clearSolve();
  cancelTilePresses();
  el.board.innerHTML = '';
  tiles = [];
  const frag = document.createDocumentFragment();
  const S = state!;
  const spiral = S.rift?.room === 'spiral';
  const { cols, rows } = G.boardSizeOf(S);
  for (let i = 0; i < S.tiles.length; i++) {
    const b = document.createElement('button') as TileButton;
    b.className = 'tile tile-hidden';
    b.type = 'button';
    b.dataset.i = String(i);
    b.setAttribute('role', 'gridcell');
    bindTile(b, i);
    frag.appendChild(b);
    tiles.push(b);
  }
  el.board.appendChild(frag);
  syncBoardMist = spiral ? createBoardMist(el.board, cols, rows) : undefined;
  el.wrap.classList.toggle('map-camera-on', spiral);
  if (spiral) el.mapViewport.setAttribute('aria-label', tr('ui.map.viewport'));
  else el.mapViewport.removeAttribute('aria-label');
  mapCamera.setEnabled(spiral);
  fitBoard();
}

function bindTile(b: TileButton, i: number) {
  const S = state!;
  let timer = 0, longed = false, sx = 0, sy = 0;
  const clear = () => { clearTimeout(timer); timer = 0; tilePresses.delete(clear); };
  b.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || mapCamera.hasGesture()) return;
    sx = e.clientX; sy = e.clientY; longed = false;
    clear();
    tilePresses.add(clear);
    timer = setTimeout(() => {
      clear();
      longed = true;
      if (!S.tiles[i].revealed) doFlag(i);
      else openDetail(i);
    }, 420);
  });
  b.addEventListener('pointermove', (e) => {
    if (timer && (Math.abs(e.clientX - sx) > 12 || Math.abs(e.clientY - sy) > 12)) clear();
  });
  b.addEventListener('pointerup', clear);
  b.addEventListener('pointercancel', () => { clear(); longed = false; });
  b.addEventListener('pointerleave', clear);
  b.addEventListener('contextmenu', (e) => { e.preventDefault(); clear(); longed = true; doFlag(i); });
  b.addEventListener('click', () => { if (longed) { longed = false; return; } doTap(i); });
}

const numBadge = (n: number) => `<span class="tile-num${n ? '' : ' tile-zero'}">${n}</span>`;
// 图标格左上角的邻格威胁数：解完一层后不再画暗 0（和其它格一致）
const iconNum = (n: number) => (n || !state!.solved) ? numBadge(n) : '';

function tileView(t: Tile): TileView {
  const S = state!;
  const rev = t.revealed;
  let cls = 'tile', inner = '', n = 0, label = G.tileLabel(t, S);
  const spiral = G.spiralTileState(S, t.i);
  if (spiral === 'void' || spiral === 'fog') return { cls: cls + ' tile-' + spiral, inner, n, label };
  if (!rev) {
    if (spiral === 'edge') {
      cls += ' tile-fog-edge';
      label += ' · ' + tr('ui.rift.spiralEdge');
    }
    cls += t.flagged ? ' tile-hidden tile-flag' : ' tile-hidden';
    if (t.kind === 'wall') {
      cls += ' tile-wall';
      inner = svg('wall');
    } else if (t.fire) {
      cls += ' tile-fire';
      inner = svg('flame') + (t.flagged ? `<span class="tile-fire-flag">${svg('flag')}</span>` : '');
    } else if (t.autoFlag) {
      // 卷轴打上的记号：不揭怪，只标一个红色感叹号（相当于自动插旗）
      cls += ' tile-scout';
      inner = '<span class="tile-scout-mark">!</span>';
    } else if (t.flagged) inner = svg('flag');
    const { cols } = G.boardSizeOf(S);
    label = tr('ui.board.pos', { row: Math.floor(t.i / cols) + 1, col: (t.i % cols) + 1, label });
    return { cls, inner, n, label };
  }
  cls += ' tile-rev';
  // 拆开的石墙：和阶梯一样保留邻雷数，否则它附近的推断会少一条线索
  if (t.kind === 'wall') {
    cls += ' tile-wall-open';
    n = t.n;
    inner = svg('wall') + iconNum(n);
    return { cls, inner, n, label };
  }
  if (!t.used && (t.kind === 'rift' || t.kind === 'riftExit' || t.kind === 'exchange')) {
    cls += ' tile-rift-event tile-pick' + (t.kind === 'riftExit' && !G.riftExitReady(S) ? ' tile-rift-locked' : '');
    n = t.n;
    inner = svg(t.kind === 'exchange' ? 'relic' : t.kind === 'riftExit' ? 'stairs' : 'gate') + iconNum(n);
    if (t.kind === 'riftExit' && !G.riftExitReady(S)) inner += '<span class="boss-node-signal">' + svg('lock') + '</span>';
    return { cls, inner, n, label };
  }
  if (t.kind === 'bossNode') {
    const ready = G.bossNodeReady(S, t);
    cls += ' tile-boss-node' + (ready ? ' tile-node-ready' : ' tile-node-dormant');
    const kind = t.bossNode!;
    const icon = kind === 'furnace' || kind === 'riftHeat' ? 'flame' : kind === 'riftTotem' ? 'totem'
      : kind === 'riftGrave' ? 'skull' : kind === 'innerSeal' || kind === 'outerSeal' ? 'lock' : 'sparkle';
    n = t.n;
    inner = svg(icon) + iconNum(n) + (ready ? '<span class="boss-node-signal" aria-hidden="true">!</span>' : '');
    label += ' · ' + tr(ready ? 'ui.boss.node.ready' : 'ui.boss.node.dormant');
    return { cls, inner, n, label };
  }
  if (t.kind === 'door') {
    cls += ` tile-gate${t.used ? ' tile-used' : ' tile-pick'}`;
    n = t.n;
    inner = svg('gate') + iconNum(n);
    return { cls, inner, n, label };
  }
  if (t.kind === 'totemMagic' || t.kind === 'totemDeath' || t.kind === 'totemSummon') {
    const kind = t.kind === 'totemMagic' ? 'magic' : t.kind === 'totemDeath' ? 'death' : 'summon';
    cls += ` tile-totem tile-totem-${kind}${t.used ? ' tile-used' : ''}`;
    n = t.n;
    inner = svg('totem') + iconNum(n);
    if (!t.used) {
      inner += kind === 'death'
        ? `<span class="tile-aura">${svg('skull')}</span>`
        : `<span class="tile-charge">${t.totem!.charges!}</span>`;
    }
    return { cls, inner, n, label };
  }
  if (t.mob && t.mob.hp > 0) {
    const m = t.mob;
    cls += t.kind === 'boss' ? ' tile-boss' : t.kind === 'mini' ? ' tile-mini' : t.kind === 'elite' ? ' tile-elite' : ' tile-mob';
    if (t.summoned) cls += ' tile-summoned';
    if (m.reviveHp && !m.revived) cls += ' tile-revive';
    // 裸数字会被误读成邻雷数，三项属性各带图标；攻/防为 0 的怪省略该格，省出横向空间
    // 图标居中；三围各占一角，尺寸统一：血右上、攻左下、防右下（0 也显示）
    inner = `<span class="tile-art">${svg(m.icon)}</span>`
      + `<span class="ts-hp">${svg('heart')}<b>${m.hp}</b></span>`
      + `<span class="ts-atk">${svg('sword')}<b>${m.atk}</b></span>`
      + `<span class="ts-def">${svg('shield')}<b>${m.def}</b></span>`;
    // 召唤出来的精锐不掉钥匙：角标改成法术纹，避免玩家误以为它是钥匙守卫
    if (t.summoned) inner += `<span class="tile-summon">${svg('sparkle')}</span>`;
    else if (t.kind !== 'monster') inner += `<span class="tile-crown">${svg(t.kind === 'boss' || t.kind === 'mini' ? 'crown' : 'key')}</span>`;
    if (m.reviveHp && !m.revived) inner += `<span class="tile-revive-badge">${svg('skull')}</span>`;
    if (m.poison) inner += `<span class="tile-poison" title="${tr('ui.status.poison.name')}">${svg('fang')}</span>`;
    // 已现身但还没打的怪：红色感叹号提醒「点它会进战斗」，避免误触
    inner += '<span class="tile-alert" aria-hidden="true">!</span>';
    label += ' ' + tr('ui.board.stats', { hp: m.hp, atk: m.atk, def: m.def });
    return { cls, inner, n, label };
  }
  if (t.kind === 'stairs') {
    cls += ' tile-stairs';
    n = t.n;
    inner = svg('stairs');
    const locked = !G.canDescend(S);
    if (locked) { inner += `<span class="tile-lock">${svg('lock')}</span>`; label += tr('ui.board.locked'); }
    // 阶梯格同样要交出邻格威胁数：数字缩进左上角徽章，出口图形与推理线索两不误
    if (n || !S.solved) inner += `<span class="tile-num${n ? '' : ' tile-zero'}">${n}</span>`;
    return { cls, inner, n, label };
  }
  // 精英/龙王留下的遗物：和宝箱一样留在地板上，点一下才开始三选一
  if (t.relicDrop) {
    cls += ' tile-relic tile-pick tile-drop';
    return { cls, inner: svg('relic'), n, label };
  }
  if (!t.used) {
    if (t.kind === 'trap') { cls += ' tile-trap'; n = t.n; inner = svg('trap') + iconNum(n); return { cls, inner, n, label }; }
    if (t.kind === 'chest') {
      const type = t.chest?.type;
      const offering = G.riftOffering(S, t.i);
      if (offering) {
        cls += ' tile-rift-event tile-pick' + (offering.canPay ? '' : ' tile-rift-locked');
        const icon = offering.type === 'bellBlood' ? 'heart' : offering.type === 'bellGold' ? 'coin' : 'bomb';
        inner = svg(icon) + '<b class="rift-cost">' + offering.cost + '</b>';
        return { cls, inner, n, label };
      }
      cls += ' tile-chest tile-pick' + (type?.startsWith('vault') ? ' tile-rift-event' : '');
      inner = svg(type === 'vaultRelic' ? 'sword' : type === 'vaultSupply' ? 'potion' : type === 'vaultGold' ? 'coin' : 'chest');
      return { cls, inner, n, label };
    }
    if (t.kind === 'potion') { cls += ' tile-potion tile-pick'; inner = svg('potion'); return { cls, inner, n, label }; }
    if (t.kind === 'bomb') { cls += ' tile-bomb tile-pick'; inner = svg('bomb'); return { cls, inner, n, label }; }
    if (t.kind === 'scroll') { cls += ' tile-scroll tile-pick'; inner = svg('scroll'); return { cls, inner, n, label }; }
    if (t.kind === 'altar') { cls += ' tile-altar'; n = t.n; inner = svg('altar') + iconNum(n); return { cls, inner, n, label }; }
    if (t.kind === 'shopSupply') { cls += ' tile-event tile-supply tile-pick'; n = t.n; inner = svg('stall') + iconNum(n); return { cls, inner, n, label }; }
    if (t.kind === 'shopRelic') { cls += ' tile-event tile-relicshop tile-pick'; n = t.n; inner = svg('relic') + iconNum(n); return { cls, inner, n, label }; }
    if (t.kind === 'shrine') { cls += ' tile-event tile-shrine tile-pick'; n = t.n; inner = svg('altar') + iconNum(n); return { cls, inner, n, label }; }
    if (t.kind === 'corpse') { cls += ' tile-event tile-corpse tile-pick'; n = t.n; inner = svg('skull') + iconNum(n); return { cls, inner, n, label }; }
    if (t.kind === 'bones') { cls += ' tile-event tile-bones tile-pick'; n = t.n; inner = svg('fang') + iconNum(n); return { cls, inner, n, label }; }
    if (t.kind === 'tomb') { cls += ' tile-event tile-tomb tile-pick'; n = t.n; inner = svg('tomb') + iconNum(n); return { cls, inner, n, label }; }
    if (t.kind === 'wheel') { cls += ' tile-event tile-wheel tile-pick'; n = t.n; inner = svg('wheel') + iconNum(n); return { cls, inner, n, label }; }
    if (t.kind === 'sacrifice') { cls += ' tile-event tile-box tile-pick'; n = t.n; inner = svg('box') + iconNum(n); return { cls, inner, n, label }; }
    if (t.kind === 'hut') { cls += ' tile-event tile-hut tile-pick'; n = t.n; inner = svg('house') + iconNum(n); return { cls, inner, n, label }; }
    if (t.kind === 'library') { cls += ' tile-event tile-library tile-pick'; n = t.n; inner = svg('book') + iconNum(n); return { cls, inner, n, label }; }
    if (t.kind === 'crack') { cls += ' tile-event tile-crack tile-pick'; n = t.n; inner = svg('sparkle') + iconNum(n); return { cls, inner, n, label }; }
  }
  if (t.kind === 'sacrifice' && t.used) { cls += ' tile-event tile-box tile-used'; inner = svg('box'); n = t.n; return { cls, inner, n, label }; }
  if (t.kind === 'hut' && t.used) { cls += ' tile-event tile-hut tile-used'; inner = svg('house'); n = t.n; return { cls, inner, n, label }; }
  if (t.kind === 'library' && t.used) { cls += ' tile-event tile-library tile-used'; inner = svg('book'); n = t.n; return { cls, inner, n, label }; }
  if (t.kind === 'crack' && t.used) { cls += ' tile-event tile-crack tile-used'; inner = svg('sparkle'); n = t.n; return { cls, inner, n, label }; }
  // 占用失效后必须和空地一样给出邻雷数，否则这些格子会成为推断雷位的信息黑洞
  n = t.n;
  // 搜空的事件格与空地表现一致：同样的数字、同样的底色
  const looksEmpty = t.kind === 'empty'
    || ((t.kind === 'corpse' || t.kind === 'bones' || t.kind === 'tomb' || t.kind === 'wheel') && t.used);
  cls += ' tile-clue' + (looksEmpty ? (n ? '' : ' tile-empty') : ' tile-dead');
  // 数字只统计未探明的威胁，翻开怪物后会减小；减到 0 时留一个暗 0，
  // 否则空白格会被当成「这里没给信息」，玩家以为数字丢了。
  // 但整层解完后满屏暗 0 只是噪声：这时不再画数字。
  inner = n ? `<span class="tile-num">${n}</span>`
    : S.solved ? '' : '<span class="tile-num tile-zero">0</span>';
  return { cls, inner, n, label };
}

function renderBoard(popSet?: Set<number>) {
  const S = state!;
  for (let i = 0; i < state!.tiles.length; i++) {
    const t = S.tiles[i], b = tiles[i];
    const held = solveHold && solveHold.get(i);
    const v = held || tileView(t);
    const sig = v.cls + '|' + v.inner + '|' + v.n;
    if (b._sig !== sig) {
      const shifted = !held && t.revealed && b._n != null && b._n !== v.n;
      b.className = v.cls;
      const spiral = G.spiralTileState(S, i);
      b.disabled = spiral === 'void';
      b.tabIndex = spiral === 'void' || spiral === 'fog' ? -1 : 0;
      if (spiral === 'fog') b.setAttribute('aria-disabled', 'true');
      else b.removeAttribute('aria-disabled');
      b.innerHTML = v.inner;
      b.dataset.n = v.n ? String(v.n) : '';
      b.setAttribute('aria-label', v.label);
      b.title = t.revealed && (t.chest?.type.startsWith('vault') || G.riftOffering(state!, t.i) || t.kind === 'riftExit') ? v.label : '';
      b._sig = sig;
      // 数字变小是「你刚探明了那处威胁」的结果，闪一下让玩家看见因果，而不是以为数字丢了
      if (shifted) {
        b.classList.add('num-shift');
        setTimeout(() => b.classList.remove('num-shift'), 620);
      }
      if (solveAnim.has(i)) {
        b.classList.add('solve-out');
        if (solveAnim.get(i)) b.classList.add('was-flag');
        solveLater(() => b.classList.remove('solve-out', 'was-flag'), 480);
      } else if (popSet && popSet.has(i)) {
        b.classList.add('pop');
        setTimeout(() => b.classList.remove('pop'), 360);
      }
    } else if (b.getAttribute('aria-label') !== v.label) b.setAttribute('aria-label', v.label);
    b._n = v.n;
  }
  syncBoardMist?.(S.tiles.map(t => G.spiralTileState(S, t.i) === 'fog'));
  solveAnim.clear();
  el.board.classList.remove('mode-explore', 'mode-flag', 'mode-bomb', 'mode-scroll');
  el.board.classList.add('mode-' + S.mode);
}

/* ─────────── HUD ─────────── */
let prev: Record<string, number> = {};
let prevFlag: number | null = null;
function bump(node: HTMLElement) { node.classList.remove('bump'); void node.offsetWidth; node.classList.add('bump'); setTimeout(() => node.classList.remove('bump'), 460); }

/* ─────────── 龙王血条 ─────────── */
let bossAnnounced = false;
let bossDying = false;
let bossShown = false;

function bossTile(): Tile | null {
  const S = state;
  if (!S || !S.tiles) return null;
  return S.tiles.find((t) => t.kind === 'boss' && t.revealed && t.mob && t.mob.hp > 0) || null;
}

function resetBossUi() {
  bossAnnounced = false;
  bossDying = false;
  bossShown = false;
  el.bossBar.hidden = true;
  el.bossBar.classList.remove('dying');
  document.body.classList.remove('boss-floor');
}

function updateBossBar() {
  const t = bossTile();
  const show = !!t || bossDying;
  el.bossBar.hidden = !show;
  // 血条出现/消失会挤压棋盘，必须重算格子尺寸，否则龙王层会被顶出可视区
  if (show !== bossShown) { bossShown = show; fitBoard(); }
  // 龙王倒下后红雾留到结算，别在击杀瞬间突然褪色
  document.body.classList.toggle('boss-floor', !!t || bossDying);
  if (!t) return;
  const m = t.mob!;
  el.bossName.textContent = G.mobDisplayName(m);
  el.bossFill.style.transform = `scaleX(${Math.max(0, m.hp / m.maxHp)})`;
  paintCells(el.bossCells, m.hp, m.maxHp);
  el.bossHp.textContent = `${m.hp} / ${m.maxHp}`;
  el.bossAtk.textContent = String(m.atk);
  el.bossBar.setAttribute('aria-label', tr('ui.boss.aria', { name: G.mobDisplayName(m), hp: m.hp, max: m.maxHp, atk: m.atk }));
}

// 龙王第一次亮在棋盘上：咆哮、震屏、红光，一次把「这一层不一样」说完
function announceBoss() {
  const t = bossTile();
  if (!t || bossAnnounced) return;
  bossAnnounced = true;
  const b = tiles[t.i];
  const c = fx.center(b);
  audio.play('boss');
  fx.flash('boss');
  fx.shake(el.game, 'heavy');
  fx.haptic('heavy');
  fx.ring(c.x, c.y, '#ff4fd8', 280);
  fx.magic(c.x, c.y);
  b.classList.add('boss-in');
  setTimeout(() => b.classList.remove('boss-in'), 1300);
  toast(tr('ui.toast.boss', { name: G.mobDisplayName(t.mob!) }), 'magic');
}

function markBossFelled(mob: Mob) {
  bossDying = true;
  el.bossBar.classList.add('dying');
  el.bossFill.style.transform = 'scaleX(0)';
  el.bossHp.textContent = `0 / ${mob.maxHp}`;
  fx.flash('boss');
  fx.shake(el.game, 'heavy');
  fx.rumble(520);
  audio.play('boss');
}

function renderHud() {
  const S = state!;
  const p = S.player;
  el.floorNum.textContent = String(S.floor);
  el.floorName.textContent = S.rift ? G.riftName(S.rift.room) : G.floorName(S.floor);
  el.wrap.dataset.rift = S.rift?.room ?? '';
  document.body.classList.toggle('boss-duel-active', G.bossFightIndex(S) >= 0);
  el.floorSub.textContent = S.rift?.room === 'vault' ? tr('ui.rift.vaultHint')
    : S.rift?.room === 'swamp' ? tr('ui.rift.swampHint')
    : S.rift?.room === 'reliquary' ? tr('ui.rift.reliquaryHint')
    : S.rift?.room === 'spiral' ? tr('ui.rift.spiralHint')
    : S.rift?.room === 'cinder' ? tr(S.rift.timeLeft ? 'ui.rift.cinderHint' : 'ui.rift.cinderCold', { n: S.rift.timeLeft ?? 0 })
    : tr('ui.hud.depth', { n: S.floor });
  const pct = Math.max(0, p.hp / G.maxHpOf(p));
  el.hpFill.style.transform = `scaleX(${pct})`;
  el.hpText.textContent = `${p.hp} / ${G.maxHpOf(p)}`;
  paintCells(el.hpCells, p.hp, G.maxHpOf(p));
  el.hpBar.classList.toggle('is-capped', G.maxHpOf(p) < p.maxHp);
  el.hpBar.title = G.maxHpOf(p) < p.maxHp ? tr('ui.hud.hp.sanityCap', { cap: G.maxHpOf(p), base: p.maxHp }) : '';
  el.hpBar.classList.toggle('low', pct <= 0.3);
  // HUD 显示当前有效攻击；理智、遗物和职业都可能使它不同于基础攻击。
  const atkNow = G.atkOf(S);
  const defNow = G.defOf(S);
  el.atk.textContent = String(atkNow); el.def.textContent = String(defNow); el.gold.textContent = String(p.gold);
  const atkChip = el.atk.parentElement!;
  atkChip.classList.toggle('doubled', atkNow !== p.atk);
  atkChip.title = atkNow !== p.atk ? tr('ui.hud.atk.modified', { atk: atkNow, base: p.atk }) : '';
  atkChip.setAttribute('aria-label', tr(atkNow !== p.atk ? 'ui.hud.atk.modified' : 'ui.hud.atk', { atk: atkNow, base: p.atk }));
  // 祭坛借走的防御要让人看见「是借的」，否则玩家会以为永久亏了
  el.dollChip.hidden = !S.doll;
  if (S.doll) el.dollChip.setAttribute('aria-label', tr('ui.chip.doll.aria'));
  const sane = Number.isFinite(p.sanity) ? p.sanity : G.SANITY_START;
  const band = sanityBand(sane);
  el.sanityText.textContent = `${sane}/${S.sanityMax || G.SANITY_MAX}`;
  el.sanityBtn.classList.remove('band-silent', 'band-sway', 'band-whisper', 'band-hear', 'band-breakdown');
  el.sanityBtn.classList.add('band-' + band);
  el.sanityBtn.setAttribute('aria-label', tr('ui.hud.sanity.aria', { n: sane, max: S.sanityMax || G.SANITY_MAX }));
  // 前景雾会从边缘向内压：先起灰雾，再叠黑雾，最后染红。恢复后逐层退潮。
  if (el.sanityFx) {
    el.sanityFx.hidden = false;
    const fade = (start: number, span: number) => Math.max(0, Math.min(1, (start - sane) / span)).toFixed(2);
    el.sanityFx.style.setProperty('--fog-g', fade(G.SANITY_VALOR, 35));
    el.sanityFx.style.setProperty('--fog-b', fade(G.SANITY_PANIC, 48));
    el.sanityFx.style.setProperty('--fog-r', fade(25, 25));
    el.sanityFx.style.setProperty('--fog-wave', fade(G.SANITY_VALOR, 100));
  }
  const detectorDown = detectorOffInBand(band);
  el.board.classList.toggle('detector-down', detectorDown);
  if (lastSanityBand && lastSanityBand !== band) {
    const detectorChanged = detectorDown !== detectorOffInBand(lastSanityBand);
    const notice = band === 'breakdown' ? 'ui.toast.sanity.breakdown'
      : detectorChanged ? (detectorDown ? 'ui.toast.detector.down' : 'ui.toast.detector.up')
      : lastSanityBand === 'breakdown' ? 'ui.toast.sanity.recover' : 'ui.toast.sanity.' + band;
    const worsening = band === 'breakdown' || (lastSanityBand !== 'breakdown' && (detectorDown || band === 'whisper'));
    toast(tr(notice), worsening ? 'bad' : 'good');
    fx.flash(detectorDown && worsening ? 'hurt' : 'magic');
  }
  lastSanityBand = band;
  const sts: { id: string; icon: string; val: string | number; turns: number | null; name: string }[] = [];
  if (p.burn) sts.push({ id: 'burn', icon: 'flame', val: p.burn.dmg, turns: p.burn.turns, name: tr('ui.status.burn.name') });
  if (p.poison) sts.push({ id: 'poison', icon: 'venom', val: p.poison.dmg, turns: p.poison.turns, name: tr('ui.status.poison.name') });
  if (p.defBreak) sts.push({ id: 'defBreak', icon: 'shield', val: '−' + p.defBreak.amount, turns: p.defBreak.turns, name: tr('ui.status.defBreak.name') });
  if (p.focus > 0) sts.push({ id: 'focus', icon: 'sparkle', val: '+1', turns: p.focus, name: tr('ui.status.focus.name') });
  if (p.antidotes > 0) sts.push({ id: 'antidote', icon: 'potion', val: p.antidotes, turns: null, name: tr('ui.status.antidote.name') });
  el.statusChips.hidden = !sts.length;
  const stSig = sts.map((st) => st.id + st.val + st.turns).join('|');
  if (el.statusChips.dataset.sig !== stSig) { el.statusChips.dataset.sig = stSig; setTimeout(fitBoard, 0); }
  el.statusChips.innerHTML = sts.map((st) => {
    const turns = st.turns == null ? tr('ui.status.antidote.unit') : tr('ui.status.turns', { n: st.turns });
    const aria = tr('ui.status.dock.aria', { name: st.name, value: st.val, turns });
    return `<button class="chip chip-status st-${st.id}" data-status="${st.id}" aria-label="${aria}"><svg class="ic"><use href="#i-${st.icon}"/></svg><b>${st.val}</b><em>${turns}</em></button>`;
  }).join('');
  el.shieldChip.hidden = !(p.shield > 0);
  el.shieldVal.textContent = String(p.shield || 0);
  if (p.shield > 0) el.shieldChip.setAttribute('aria-label', tr('ui.hud.shield.aria', { n: p.shield }));
  const defChip = el.def.parentElement!;
  defChip.classList.toggle('debt', S.defDebt > 0);
  defChip.title = S.defDebt > 0 ? tr('ui.hud.def.debt', { n: S.defDebt }) : '';
  defChip.setAttribute('aria-label', S.defDebt > 0
    ? tr('ui.hud.def.aria.debt', { def: defNow, n: S.defDebt })
    : tr('ui.hud.def', { def: defNow }));
  el.lv.textContent = String(p.lv);
  el.ring.style.strokeDashoffset = String(119.4 * (1 - p.xp / p.xpNext));
  // 剩余威胁＝还没清除的怪物与陷阱总数，是扫雷式演绎的关键读数
  const remain = S.generated ? G.remainingThreats(S) : 0;
  el.threat.textContent = String(remain);
  el.threatChip.hidden = !S.generated;
  el.threatChip.setAttribute('aria-label', tr('ui.hud.threat.aria', { n: remain }));
  const cap = G.flagCap(S);
  el.keyChip.hidden = !S.hasKey;
  el.keyToothChip.hidden = !S.keyTooth;
  el.keyHandleChip.hidden = !S.keyHandle;
  if (S.keyTooth) el.keyToothChip.setAttribute('aria-label', tr('ui.chip.key.tooth.aria'));
  if (S.keyHandle) el.keyHandleChip.setAttribute('aria-label', tr('ui.chip.key.handle.aria'));
  el.bookChapterChip.hidden = !S.bookChapter;
  // 主题是这一区所有机关的来源，必须在 HUD 常驻，否则玩家不知道火/图腾/复活为何出现
  const theme = G.themeOf(S);
  el.themeChip.hidden = !theme;
  if (theme) {
    el.themeChip.className = 'chip chip-theme theme-' + theme;
    el.themeChip.querySelector('use')!.setAttribute('href', '#i-' + G.themeIcon(theme));
    el.themeChip.querySelector('b')!.textContent = G.themeName(theme);
    el.themeChip.setAttribute('aria-label', tr('ui.hud.theme.aria', { name: G.themeName(theme), desc: G.themeDesc(theme) }));
  }
  el.wrap.dataset.theme = theme || '';
  // 行囊按当前投放模式切换外观：没有独立的炸弹/卷轴按钮，状态必须由这一格承担
  const totalCons = p.potions + p.bombs + p.scrolls + (p.antidotes || 0) + (p.magicPotions || 0);
  const consMode = S.mode === 'bomb' || S.mode === 'scroll' ? S.mode : '';
  const consN = consMode === 'bomb' ? p.bombs : consMode === 'scroll' ? p.scrolls : totalCons;
  el.cons.querySelector('use')!.setAttribute('href', '#i-' + (consMode || 'bag'));
  el.consLabel.textContent = tr(consMode === 'bomb' ? 'ui.act.bomb' : consMode === 'scroll' ? 'ui.act.scroll' : 'ui.act.consumables');
  el.consCount.textContent = String(consN);
  el.cons.classList.toggle('is-on', !!consMode);
  el.cons.classList.toggle('empty', consN === 0);
  el.cons.setAttribute('aria-label', tr('ui.cons.aria', { n: totalCons }));
  // 标记按钮右上角＝还能插几面旗，和卷轴/炸弹/药水的角标同一套语言
  const flagLeft = Math.max(0, cap - S.flags);
  el.flag.textContent = String(flagLeft);
  el.flag.parentElement!.classList.toggle('empty', flagLeft === 0);
  el.flag.parentElement!.setAttribute('aria-label', tr('ui.hud.flag.aria', { left: flagLeft, cap }));
  if (prevFlag != null && prevFlag !== flagLeft) bump(el.flag.parentElement!);
  prevFlag = flagLeft;
  const shown: Record<string, number> = { atk: atkNow, def: p.def, gold: p.gold, lv: p.lv };
  for (const k of ['atk', 'def', 'gold', 'lv']) if (prev[k] != null && prev[k] !== shown[k]) bump(el[k].parentElement!.classList.contains('chip') ? el[k].parentElement! : el.lv.parentElement!);
  prev = shown;

  // 下行入口只有棋盘上的阶梯格本身：阶梯是明牌，锁着的阶梯自带锁标与提示文案，
  // 底部再放一个常驻按钮只是重复入口（且大多数时候是禁用态），这里不再同步它。
  for (const b of el.actionbar.querySelectorAll<HTMLElement>('[data-mode]')) b.classList.toggle('is-on', b.dataset.mode === S.mode);

  const last = S.log[S.log.length - 1];
  if (last && el.log.dataset.id !== String(last.id)) {
    el.log.dataset.id = String(last.id);
    el.log.textContent = tr(last.k, last.p ?? undefined);
    el.ticker.className = 'ticker t-' + last.tone;
    el.log.classList.remove('in'); void el.log.offsetWidth; el.log.classList.add('in');
  }
  updateBossBar();
}

// 血条分格：一格 = 1 颗心；上限超过 20 时一格代表 2+ 颗，保证格子数不超过 20
function paintCells(box: HTMLElement, hp: number, maxHp: number) {
  if (!box) return;
  const max = Math.max(1, maxHp);
  const seg = max <= 20 ? 1 : Math.ceil(max / 20);
  const count = Math.ceil(max / seg);
  if (box.dataset.count !== String(count)) {
    box.dataset.count = String(count);
    box.innerHTML = Array.from({ length: count }, () => '<i><b></b></i>').join('');
  }
  const cells = box.children;
  for (let k = 0; k < count; k++) {
    const filled = Math.max(0, Math.min(1, (hp - k * seg) / seg));
    const bar = cells[k].firstElementChild as HTMLElement | null;
    if (bar) bar.style.width = `${filled * 100}%`;
    cells[k].classList.toggle('empty', filled <= 0);
  }
}

function render(popSet?: Set<number>) {
  const S = state;
  // 纪事解锁看「抵达过的最深层」：跨局累计、只增不减，存在 bbr.meta 里
  if (S && S.floor > (meta.deep || 0)) { meta.deep = S.floor; saveMeta(); }
  renderBoard(popSet); renderHud(); renderRelics(); announceBoss();
}

/* ─────────── 遗物 ─────────── */
const rarityColor = (r: RelicDef) => G.RELIC_RARITY[r.rarity].color;

function relicNote(s: GameState, r: RelicDef) {
  if (r.id === 'whetSoul') return `${s.relicState.whet}/${G.RELIC_WHET_CAP}`;
  if (r.id === 'carefulStep') return `${s.relicState.trapWard}`;
  if (r.id === 'momentum') return s.relicState.firstKill ? tr('ui.relic.note.used') : tr('ui.relic.note.ready');
  if (r.id === 'cartographer') return `${s.relicState.survey}/${G.RELIC_SURVEY_CAP}`;
  if (r.id === 'vigor') return `+${s.player.atkBonus}`;
  if (r.id === 'heartEater') return `${s.relicState.heart}/${G.RELIC_HEART_CAP}`;
  return '';
}

function renderRelics() {
  const S = state!;
  const list = S.relics;
  const t = S.talent ? G.talentById(S.talent!)! : null;
  el.relicBar.hidden = false;
  // 天赋占首格：它是整局的「职业」，不参与遗物池与图鉴
  const tChip = t ? `<button class="relic-chip relic-talent" data-act="bonus" style="--rc:${t.color}" aria-label="${tr('ui.talent.chip.aria', { name: G.talentName(t), desc: G.talentDesc(t) })}">
    ${svg(t.icon)}<em>${tr('ui.talent.badge')}</em></button>` : '';
  const detectorOff = (Number.isFinite(S.player.sanity) ? S.player.sanity : G.SANITY_START) < G.SANITY_DESPAIR;
  const toolChip = `<button class="relic-chip relic-tool${detectorOff ? ' is-off' : ''}" data-act="detector" style="--rc:#7fd6ff" title="${tr(detectorOff ? 'ui.detector.offline' : 'ui.detector.online')}" aria-label="${tr(detectorOff ? 'ui.detector.aria.off' : 'ui.detector.aria')}">
    ${svg('scan')}</button>`;
  const html = tChip + toolChip + list.map((id) => {
    const r = G.relicById(id)!, note = relicNote(S, r);
    return `<button class="relic-chip" data-act="codex" style="--rc:${rarityColor(r)}" aria-label="${tr('ui.relic.chip.aria', { name: G.relicName(r), desc: G.relicDesc(r) })}">
      ${svg(r.icon)}${note ? `<em>${note}</em>` : ''}</button>`;
  }).join('');
  if (el.relicSlots.innerHTML !== html) el.relicSlots.innerHTML = html;
}

function openRelicDraw() {
  const S = state!;
  const cards = S.relicChoices!.map((id) => {
    const r = G.relicById(id)!, ra = G.RELIC_RARITY[r.rarity];
    return `<button class="rcard" data-sheet="relic" data-id="${id}" style="--rc:${ra.color}">
      <span class="rcard-rar">${G.rarityName(r.rarity)}</span>
      <span class="rcard-ic">${svg(r.icon)}</span>
      <b class="rcard-name">${G.relicName(r)}</b>
      <span class="rcard-cat">${G.catName(r.cat)}</span>
      <span class="rcard-desc">${G.relicDesc(r)}</span>
      <span class="rcard-flavor">${G.relicFlavor(r)}</span>
    </button>`;
  }).join('');
  const rerollCost = G.relicRerollCost(S);
  const rerollsLeft = G.relicRerollsLeft(S);
  const rerollTx = rerollCost > 0 ? tr('ui.relic.reroll', { gold: rerollCost, left: rerollsLeft }) : tr('ui.relic.reroll.free', { left: rerollsLeft });
  openSheet('relic', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.relic.draw.title')}</h2><p class="sheet-sub">${tr('ui.relic.draw.sub', { n: S.relics.length })}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    <div class="rcards">${cards}</div>
    <div class="sheet-actions">
      <button class="btn btn-primary" data-sheet="reroll" ${S.player.gold >= rerollCost && rerollsLeft > 0 ? '' : 'disabled'}>${svg('coin')}<span>${rerollTx}</span></button>
      <button class="btn btn-ghost" data-sheet="codex">${svg('relic')}<span>${tr('ui.relic.codex.btn')}</span></button>
    </div>`);
}

// 开局选天赋：和遗物三选一同一套卡片语言，但锁定到选定为止
function openTalentDraw() {
  const cards = G.TALENTS.map((t) => {
    const done = !!meta.medals[t.id];
    return `<button class="rcard" data-sheet="talent" data-id="${t.id}" style="--rc:${t.color}">
      <span class="rcard-rar">${tr('talent.' + t.id + '.tag')}</span>
      <span class="rcard-ic">${svg(t.icon)}</span>
      <b class="rcard-name">${G.talentName(t)}</b>
      <span class="rcard-who">${G.talentWho(t)}</span>
      <span class="rcard-cat">${tr('ui.talent.card.cat')}</span>
      ${done ? `<span class="rcard-done">${svg('crown')}${tr('ui.talent.medal.earned')}</span>` : ''}
      <span class="rcard-desc">${G.talentDesc(t)}</span>
      <span class="rcard-flavor">${G.talentFlavor(t)}</span>
    </button>`;
  }).join('');
  openSheet('talent', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.talent.draw.title')}</h2><p class="sheet-sub">${tr('ui.talent.draw.sub')}</p></div>
    </div>
    <div class="rcards${G.TALENTS.length > 3 ? ' rcards-4' : ''}">${cards}</div>`, true);
}

function talentNote(s: GameState) {
  if (s.talent === 'gladiator') {
    const n = G.visibleMobs(s);
    return tr(n === 1 ? 'ui.talent.note.gladiator.on' : 'ui.talent.note.gladiator.off', { n, atk: G.atkOf(s), soloAtk: G.GLADIATOR_SOLO_ATK });
  }
  if (s.talent === 'brawler') {
    const done = s.stats.kills % G.BRAWLER_EVERY;
    const b = (s.stats && s.stats.brawler) || { hp: 0, atk: 0, def: 0, heal: 0 };
    return tr('ui.talent.note.brawler', { left: G.BRAWLER_EVERY - done, hp: b.hp, atk: b.atk, def: b.def, heal: b.heal });
  }
  if (s.talent === 'treasureHunter') {
    return tr('ui.talent.note.treasureHunter', {
      pct: Math.round(G.CHEST_FIND_CHANCE * 100),
      n: (s.stats && s.stats.chests) || 0,
    });
  }
  if (s.talent === 'healer') {
    return tr('ui.talent.note.healer', { extra: G.HEALER_POTION_HEAL, hp: G.HEALER_POTION_MAXHP });
  }
  return '';
}

// 升级三选一：和遗物抽取同一套卡片语言，选项是永久面板加成而不是遗物
function openLevelDraw() {
  const S = state!;
  const cards = S.levelChoices!.map((id) => {
    const st = G.levelStat(G.levelChoiceStat(id)), rar = G.levelChoiceRarity(id);
    const ra = G.RELIC_RARITY[rar];
    return `<button class="rcard" data-sheet="level" data-id="${id}" style="--rc:${ra.color}">
      <span class="rcard-rar">${G.rarityName(rar)}</span>
      <span class="rcard-ic">${svg(st.icon)}</span>
      <b class="rcard-name">${G.levelStatName(st)}</b>
      <span class="rcard-desc">${G.levelChoiceDesc(id)}</span>
    </button>`;
  }).join('');
  const rerollCost = G.levelRerollCost(S);
  const rerollTx = rerollCost > 0 ? tr('ui.level.reroll', { gold: rerollCost }) : tr('ui.level.reroll.free');
  openSheet('level', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.level.title')}</h2><p class="sheet-sub">${tr('ui.level.sub', { lv: S.player.lv })}</p></div>
    </div>
    <div class="rcards">${cards}</div>
    <div class="sheet-actions">
      <button class="btn btn-primary" data-sheet="levelReroll" ${S.player.gold >= rerollCost ? '' : 'disabled'}>${svg('coin')}<span>${rerollTx}</span></button>
    </div>`, true);
}

// 当前累计加成：只列已经选过的项，数值都是实打实落在面板/规则上的
function openBonus() {
  const S = state;
  if (!S) return;
  const t = S.talent ? G.talentById(S.talent!)! : null;
  const talentRow = t ? `<div class="opt opt-talent" style="--rc:${t.color}">
      <span class="opt-ic">${svg(t.icon)}</span>
      <span class="opt-tx"><b>${G.talentName(t)}（${tr('ui.talent.badge')}）</b>
        <span>${G.talentDesc(t)}</span><span class="opt-note">${talentNote(S)}</span></span></div>` : '';
  const rows = G.LEVEL_STATS
    .filter((st) => ((S.levelTaken || {})[st.id] || 0) > 0)
    .map((st) => `<div class="opt"><span class="opt-ic">${svg(st.icon)}</span>
      <span class="opt-tx"><b>${G.levelStatName(st)}</b><span>${G.levelBonusValue(S, st.id)}</span></span></div>`)
    .join('');
  const masteryRows = Object.entries(G.LEGACY_MASTERIES).filter(([id]) => G.masteryRank(S,id) > 0).map(([id,card]) =>
    `<div class="opt"><span class="opt-ic">${svg(card.icon)}</span><span class="opt-tx"><b>${G.masteryName(id)} · ×${G.masteryRank(S,id)}</b><span>${G.masteryDesc(id)}</span></span></div>`).join('');
  openSheet('bonus', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.bonus.title')}</h2><p class="sheet-sub">${tr('ui.bonus.sub', { n: G.levelBonusCount(S), lv: S.player.lv })}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    ${talentRow}
    ${masteryRows ? `<h3 class="help-h">${tr('ui.bonus.legacyMastery')}</h3>${masteryRows}` : ''}
    ${rows || (t || masteryRows ? '' : `<p class="log-empty">${tr('ui.bonus.empty')}</p>`)}
<div class="sheet-actions"><button class="btn btn-primary btn-lg" data-sheet="close">${tr('ui.btn.close')}</button></div>`);
}

// 长按已翻开的怪物 / 图腾：把数值和机制摊开讲清楚（尤其是图腾）
const DETAIL_KINDS = ['totemMagic', 'totemDeath', 'totemSummon'];
function openDetail(i: number) {
  const S = state!;
  const t = S.tiles[i];
  if (!t || !t.revealed) return;
  const rows: string[] = [];
  if (t.mob && t.mob.hp > 0) {
    const m = t.mob;
    rows.push(`<div class="statline">${tr('ui.detail.stats', { hp: m.hp, atk: m.atk, def: m.def })}</div>`);
    rows.push(`<p class="help-p">${tr('ui.detail.mob.reward', { xp: m.xp, gold: m.gold })}</p>`);
    if (t.kind === 'elite') rows.push(`<p class="help-p">${tr('ui.detail.mob.elite')}</p>`);
    if (t.kind === 'mini') rows.push(`<p class="help-p">${tr('ui.detail.mob.mini')}</p>`);
    if (t.kind === 'boss') rows.push(`<p class="help-p">${tr('ui.detail.mob.boss')}</p>`);
    if (t.summoned) rows.push(`<p class="help-p">${tr('ui.detail.mob.summoned')}</p>`);
    if (m.burn) rows.push(`<p class="help-p">${tr('ui.detail.mob.burn', { n: m.burn })}</p>`);
    if (m.poison) rows.push(`<p class="help-p">${tr('ui.detail.mob.poison', { n: m.poison })}</p>`);
    if (m.aura) rows.push(`<p class="help-p">${tr('ui.detail.mob.aura', { atk: m.aura.atk, def: m.aura.def })}</p>`);
    if (m.reviveHp && !m.revived) rows.push(`<p class="help-p">${tr('ui.detail.mob.revive', { hp: m.reviveHp })}</p>`);
    const theme = G.themeOf(S);
    if (theme === 'inferno') rows.push(`<p class="help-p">${tr('ui.detail.theme.fire')}</p>`);
    else if (theme === 'totem') rows.push(`<p class="help-p">${tr('ui.detail.theme.totem')}</p>`);
    else if (theme === 'grave') rows.push(`<p class="help-p">${tr('ui.detail.theme.grave')}</p>`);
  } else if (DETAIL_KINDS.includes(t.kind)) {
    const left = t.totem ? Math.max(0, t.totem.charges!) : 0;
    if (t.kind === 'totemMagic') rows.push(`<p class="help-p">${tr('ui.detail.totem.magic', { tick: G.HAZARD_TICK, dmg: t.totem!.dmg!, left })}</p>`);
    else if (t.kind === 'totemDeath') rows.push(`<p class="help-p">${tr('ui.detail.totem.death', { atk: t.totem!.atk!, def: t.totem!.def! })}</p>`);
    else rows.push(`<p class="help-p">${tr('ui.detail.totem.summon', { tick: G.HAZARD_TICK, left })}</p>`);
    if (t.used) rows.push(`<p class="help-p">${tr('ui.detail.totem.spent')}</p>`);
  } else {
    return;
  }
  openSheet('detail', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${G.tileLabel(t).split('，')[0]}</h2><p class="sheet-sub">${t.mob ? G.mobFlavor(t.mob) : tr('ui.detail.sub')}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    ${rows.filter(Boolean).join('')}
    <div class="sheet-actions"><button class="btn btn-primary btn-lg" data-sheet="close">${tr('ui.btn.close')}</button></div>`);
}

function openDescendConfirm(i: number, left: { items: number; mobs: number; total: number }) {
  closeSheet();
  const rows = ([
    left.items ? [svg('chest'), tr('ui.descend.confirm.items', { n: left.items })] : null,
    left.mobs ? [svg('skull'), tr('ui.descend.confirm.mobs', { n: left.mobs })] : null,
  ] as ([string, string] | null)[]).filter((r): r is [string, string] => !!r).map(([ic, tx]) => `<div class="opt"><span class="opt-ic">${ic}</span>
      <span class="opt-tx"><b>${tx}</b></span></div>`).join('');
  openSheet('descend', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.descend.confirm.title')}</h2><p class="sheet-sub">${tr('ui.descend.confirm.sub')}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    ${rows}
    <div class="sheet-actions">
      <button class="btn btn-ghost" data-sheet="close">${tr('ui.descend.confirm.stay')}</button>
      <button class="btn btn-primary" data-sheet="descendGo" data-i="${i}">${svg('down')}<span>${tr('ui.descend.confirm.go')}</span></button>
    </div>`);
}

let lastSaved = '';
function saveRunLog() {
  const S = state;
  if (!S) return;
  const st = S as unknown as {
    trace?: { f: number; t: number; d: number; g: number }[];
    history?: { f: number; t: number; k: string; p: Record<string, unknown> | null }[];
  };
  const lines: string[] = [];
  lines.push(tr('ui.log.txt.title'));
  lines.push(tr('ui.log.txt.meta', { difficulty: S.difficulty, seed: S.seed, floor: S.floor, gold: S.player.gold, lv: S.player.lv }));
  lines.push(tr('ui.log.txt.time', { time: new Date().toISOString() }));
  lines.push('');
  lines.push(tr('ui.log.txt.gold'));
  for (const x of st.trace || []) lines.push(`[F${x.f} T${x.t}] ${x.d >= 0 ? '+' : ''}${x.d} -> ${x.g}`);
  lines.push('');
  lines.push(tr('ui.log.txt.events'));
  for (const e of st.history || []) lines.push(`[F${e.f} T${e.t}] ${tr(e.k, e.p ?? undefined)}`);
  const name = `run-${S.seed}-${S.difficulty}-${S.status}`;
  fetch('/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, text: lines.join('\n') }) }).catch(() => {});
}

function maybeSaveLog() {
  const S = state;
  if (!S) return;
  const sig = `${S.floor}:${S.status}:${Math.floor(S.stats.turns / 20)}`;
  if (sig === lastSaved) return;
  lastSaved = sig;
  saveRunLog();
}

function openLog() {
  const S = state;
  if (!S) return;
  const rows = S.log.slice().reverse().map((e) =>
    `<div class="log-row lg-${e.tone}"><span class="log-dot"></span><p>${tr(e.k, e.p ?? undefined)}</p></div>`).join('');
  openSheet('log', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.log.title')}</h2><p class="sheet-sub">${tr('ui.log.sub', { n: S.log.length })}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    <div class="log-list">${rows || `<p class="log-empty">${tr('ui.log.empty')}</p>`}</div>
<div class="sheet-actions"><button class="btn btn-primary btn-lg" data-sheet="close">${tr('ui.btn.close')}</button></div>`);
}

function openCodex() {
  const S = state;
  const owned = S ? S.relics : [];
  const back = S && S.relicChoices ? 'relicBack' : 'close';
  const row = (r: RelicDef, has: boolean) => {
    const ra = G.RELIC_RARITY[r.rarity];
    return `<div class="cx ${has ? 'has' : ''}" style="--rc:${ra.color}">
      <span class="cx-ic">${svg(r.icon)}</span>
      <span class="cx-tx">
        <b>${G.relicName(r)}<i class="cx-rar">${G.rarityName(r.rarity)}</i>${has ? `<i class="cx-own">${tr('ui.codex.own')}</i>` : ''}</b>
        <span class="cx-desc">${G.relicDesc(r)}${has && S && r.id === 'treasureBell' ? ' ' + tr('ui.relic.bellLeft', { n: G.relicBellRemaining(S) }) : ''}</span>
        <span class="cx-fl">${G.relicFlavor(r)}</span>
      </span>
    </div>`;
  };
  // 本局已收集按获得顺序置顶，翻图鉴先看到自己这局的构筑
  const mine = owned.length
    ? `<div class="help-sec"><h3 class="help-h">${tr('ui.codex.mine')}<i class="cx-count">${owned.length}</i></h3>${owned.map((id) => row(G.relicById(id)!, true)).join('')}</div>`
    : '';
  const groups = G.RELIC_CATS.map((cat) => {
    const rows = G.RELICS.filter((r) => r.cat === cat).map((r) => row(r, owned.includes(r.id))).join('');
    const n = G.RELICS.filter((r) => r.cat === cat && owned.includes(r.id)).length;
    const total = G.RELICS.filter((r) => r.cat === cat).length;
    return `<div class="help-sec"><h3 class="help-h">${G.catName(cat)}<i class="cx-count">${n}/${total}</i></h3>${rows}</div>`;
  }).join('');
  openSheet('codex', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.codex.title')}</h2><p class="sheet-sub">${tr('ui.codex.sub', { total: G.RELICS.length, own: owned.length })}</p></div>
      <button class="icon-btn sheet-close" data-sheet="${back}" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    ${mine}
    ${groups}
    <div class="sheet-actions"><button class="btn btn-primary btn-lg" data-sheet="${back}">${S && S.relicChoices ? tr('ui.codex.back') : tr('ui.codex.close')}</button></div>`, !!(S && S.relicChoices));
}

/* ─────────── 事件 → 反馈 ─────────── */
function tileCenter(i: number) { return fx.center(tiles[i]); }

// 拾取物 → 背包落点：图标飞过去，落位时计数弹一下，玩家才看得清东西进了哪一格
const FLY: Record<string, FlyDef> = {
  potion: { icon: 'potion', sel: '.act-consumables', cls: 'heal', color: '#7dff5a' },
  bomb: { icon: 'bomb', sel: '.act-consumables', cls: 'crit', color: '#ffab2e' },
  scroll: { icon: 'scroll', sel: '.act-consumables', cls: 'cyan', color: '#3fe0ff' },
  weapon: { icon: 'sword', sel: '.chip-atk', cls: 'crit', color: '#ffab2e' },
  armor: { icon: 'shield', sel: '.chip-def', cls: 'cyan', color: '#3fe0ff' },
  gold: { icon: 'coin', sel: '.chip-gold', cls: 'gold', color: '#ffd54a' },
  flag: { icon: 'flag', sel: '[data-mode="flag"]', cls: 'crit', color: '#ffab2e' },
};

function flyToBag(from: Point, f: FlyDef) {
  const node = document.querySelector(f.sel) as HTMLElement | null;
  if (!node) return;
  const to = fx.center(node);
  fx.fly(from, to, f.icon, {
    cls: f.cls,
    onArrive() { bump(node); fx.ring(to.x, to.y, f.color, 46); fx.haptic('light'); },
  });
}

function consume(events: GameEvent[]) {
  const S = state!;
  const pops = new Set<number>();
  let delay = 0;
  const later = (fn: () => void, ms: number) => setTimeout(fn, ms);
  // 识破的格子留给 solveSequence 逐格回放，这里不能抢着弹开或扬尘
  const solveEv = events.find((e) => e.type === 'solved') as FxEvent | undefined;
  const solveSet = new Set<number>(solveEv ? solveEv.tiles : []);
  // item/gold 事件不带格子坐标，紧随其后的 loot 才带；先配对，别把上一层的收获算到这一格
  const flyFrom = new Map<FxEvent, FlyDef[]>();
  let bag: FlyDef[] = [];
  for (const ev of events) {
    const e = ev as FxEvent;
    if (e.type === 'item' && FLY[e.item]) bag.push(FLY[e.item]);
    else if (e.type === 'gold') bag.push(FLY.gold);
    else if (e.type === 'loot') { if (bag.length) flyFrom.set(e, bag); bag = []; }
    else bag = [];
  }
  for (const ev of events) {
    const e = ev as FxEvent;
    switch (e.type) {
      case 'reveal': {
        if (solveSet.has(e.i)) break;
        pops.add(e.i);
        if (pops.size === 1) fx.haptic('tick');
        if (pops.size <= 3) { const c = tileCenter(e.i); later(() => fx.dust(c.x, c.y), delay); delay += 26; }
        break;
      }
      case 'encounter': audio.play('open'); fx.haptic('light'); break;
      case 'bossNext': {
        toast(tr('ui.toast.heartNext', { phase: tr('mob.heart.phase.' + e.phase) }), 'bad');
        fx.flash('boss');
        fx.shake(el.game, 'heavy');
        audio.play('boss');
        break;
      }
      case 'bossCharge': {
        if (e.left <= 2) toast(tr('ui.toast.heartDoom', { n: e.left }), 'bad');
        break;
      }
      case 'logPage': {
        if (!meta.logs) meta.logs = {};
        if (!meta.logs[e.id]) {
          meta.logs[e.id] = 1;
          saveMeta();
          toast(tr('log.page.found'), 'magic');
          fx.ring(innerWidth / 2, innerHeight * 0.42, '#ffd54a', 120);
        }
        break;
      }
      case 'ambush': {
        // 偷袭是玩家自己掀开的砖：红闪落在这一格上，不给任何未探明格子的位置提示
        const c = tileCenter(e.i);
        fx.ring(c.x, c.y, '#ff3b5c', 120);
        fx.shake(el.board, 'heavy');
        fx.haptic('heavy');
        toast(tr(e.dmg > 0 ? 'ui.toast.ambush' : 'ui.toast.ambush.block', { n: e.dmg }), e.dmg > 0 ? 'bad' : 'good');
        break;
      }
      case 'flag': audio.play(e.on ? 'flag' : 'unflag'); fx.haptic('tick'); break;
      case 'flagLimit': audio.play('deny'); toast(tr('log.flag.limit', { cap: e.cap }), 'bad'); break;
      case 'damage': {
        // 伤害来源格可能已探明（陷阱 / 战斗中的怪物）；无坐标时把飘字落在血条上，避免泄露暗格
        const src = e.at >= 0 ? e.at : S.pendingCombat;
        const at = src >= 0 && S.tiles[src] && S.tiles[src].revealed ? src : -1;
        const c = at >= 0 ? tileCenter(at) : fx.center(el.hpFill);
        // 龙王的每一口都该有分量：整屏重震 + 专属红光，和普通小怪的抖动区分开
        const bossHit = at >= 0 && S.tiles[at].mob && S.tiles[at].mob.boss;
        fx.flash(bossHit ? 'boss' : 'hurt');
        fx.shake(bossHit ? el.game : el.board, bossHit ? 'heavy' : '');
        fx.blood(c.x, c.y);
        fx.float(c.x, c.y - 10, '-' + e.amount, 'dmg');
        audio.play(e.source === 'trap' || e.source === 'fire' ? 'trap' : 'hit'); fx.haptic('heavy');
        break;
      }
      case 'heal': {
        const r = el.hpFill.getBoundingClientRect();
        fx.heal(r.left + r.width * 0.5, r.top + r.height / 2);
        fx.float(r.left + r.width * 0.5, r.top - 4, '+' + e.amount, 'heal');
        fx.flash('heal'); audio.play('heal');
        break;
      }
      case 'gold': {
        const r = el.gold.getBoundingClientRect();
        fx.coins(r.left + r.width / 2, r.top + r.height / 2);
        fx.float(r.left + r.width / 2, r.top - 6, '+' + e.amount, 'gold');
        audio.play('coin');
        break;
      }
      case 'kill': {
        const c = tileCenter(e.i);
        fx.shards(c.x, c.y); fx.ring(c.x, c.y, '#ff7a3d', 54);
        fx.float(c.x, c.y - 18, '+' + (e.xp ?? e.mob.xp) + ' XP', 'xp');
        audio.play('kill'); fx.haptic('medium');
        if (e.mob.elite || e.mob.boss) fx.shake(el.board);
        if (e.mob.boss) markBossFelled(e.mob);
        break;
      }
      case 'mobHurt': {
        const c = tileCenter(e.i);
        fx.float(c.x, c.y - 10, '-' + e.amount, 'dmg');
        fx.shake(el.board, 'heavy');
        break;
      }
      case 'combat': audio.play('swing'); fx.haptic('light'); break;
      case 'levelup': {
        const r = document.getElementById('lvBadge')!.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        fx.ring(x, y, '#ffd54a', 120); fx.magic(x, y); fx.flash('gold');
        fx.float(x, y - 26, 'LEVEL ' + e.lv, 'crit');
        audio.play('levelup'); fx.haptic('heavy'); toast(tr('ui.toast.levelup', { lv: e.lv }), 'magic');
        break;
      }
      case 'item': audio.play('item'); break;
      case 'discover': {
        const c = tileCenter(e.i);
        const color = e.kind === 'chest' ? '#ffd54a' : e.kind === 'altar' ? '#ff4fd8' : '#7dff5a';
        fx.ring(c.x, c.y, color, 46);
        audio.play('sparkle');
        break;
      }
      case 'wallLock': {
        const c = tileCenter(e.i);
        fx.ring(c.x, c.y, '#9b8aa8', 70);
        audio.play('deny');
        toast(tr('ui.toast.wall.lock'), 'warn');
        break;
      }
      case 'wallFlag': audio.play('deny'); toast(tr('log.wall.flag'), 'warn'); break;
      case 'wallBreak': {
        const c = tileCenter(e.i);
        fx.shards(c.x, c.y); fx.dust(c.x, c.y);
        fx.haptic('medium');
        toast(tr('ui.toast.wall.break'), 'good');
        break;
      }
      case 'fireBurn': {
        const c = tileCenter(e.i);
        fx.ring(c.x, c.y, '#ff9f3a', 110);
        toast(tr('ui.toast.fire.burn', { n: e.dmg }), 'bad');
        break;
      }
      case 'fireSpread': {
        const c = tileCenter(e.i);
        fx.ring(c.x, c.y, '#ff9f3a', 80);
        audio.play('sparkle');
        break;
      }
      case 'totemPulse': {
        const c = tileCenter(e.i);
        fx.ring(c.x, c.y, '#c9a3ff', 120); fx.magic(c.x, c.y);
        audio.play('trap'); fx.shake(el.board); fx.haptic('medium');
        break;
      }
      case 'totemSpent': {
        const c = tileCenter(e.i);
        fx.ring(c.x, c.y, '#6b5a7d', 80);
        toast(tr('ui.toast.totem.spent'), 'good');
        break;
      }
      case 'totemBreak': {
        const c = tileCenter(e.i);
        fx.shards(c.x, c.y); fx.magic(c.x, c.y);
        audio.play('sparkle');
        toast(tr('ui.toast.totem.break'), 'magic');
        break;
      }
      case 'summon': {
        const c = tileCenter(e.at);
        fx.ring(c.x, c.y, '#c9a3ff', 130); fx.magic(c.x, c.y);
        audio.play('trap'); fx.shake(el.board); fx.haptic('medium');
        toast(tr('ui.toast.summon'), 'bad');
        break;
      }
      case 'revive': {
        const c = tileCenter(e.i);
        fx.ring(c.x, c.y, '#8fd6b8', 120); fx.magic(c.x, c.y);
        audio.play('altar');
        break;
      }
      case 'themePick': {
        fx.flash('gold'); fx.ring(innerWidth / 2, innerHeight / 2, '#ffd54a', 220);
        audio.play('levelup'); fx.haptic('heavy');
        toast(tr('ui.toast.theme', { name: G.themeName(e.id) }), 'magic');
        break;
      }
      case 'door': audio.play('stairs'); break;
      case 'relicDrop': {
        const c = tileCenter(e.i);
        fx.ring(c.x, c.y, '#c9a3ff', 110);
        fx.magic(c.x, c.y);
        audio.play('sparkle');
        break;
      }
      case 'relicPickup': audio.play('altar'); break;
      case 'levelOffer': audio.play('ui'); break;
      case 'levelChoose': {
        const r = document.getElementById('lvBadge')!.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        fx.ring(x, y, '#ffd54a', 110); fx.magic(x, y);
        break;
      }
      case 'talentPick': {
        const c = fx.center(el.lv);
        fx.ring(c.x, c.y, '#ffd54a', 150); fx.magic(c.x, c.y); fx.flash('gold');
        audio.play('levelup'); fx.haptic('heavy');
        toast(tr('ui.toast.talent', { name: G.talentName(G.talentById(e.id)!) }), 'magic');
        break;
      }
      case 'brawlerGrow': {
        const c = fx.center(el.relicBar.hidden ? el.lv : el.relicBar);
        fx.ring(c.x, c.y, '#ff6b8a', 100); fx.magic(c.x, c.y);
        audio.play('levelup');
        break;
      }
      case 'loot': {
        const c = tileCenter(e.i);
        fx.coins(c.x, c.y); fx.haptic('tick');
        for (const f of flyFrom.get(e) || []) flyToBag(c, f);
        break;
      }
      case 'key': {
        const c = tileCenter(e.i);
        fx.ring(c.x, c.y, '#ffd54a', 100); fx.coins(c.x, c.y); fx.flash('gold');
        audio.play('key'); fx.haptic('heavy'); toast(tr('ui.toast.key'), 'magic');
        break;
      }
      case 'stairs': { const c = tileCenter(e.i); fx.portal(c.x, c.y); audio.play('stairs'); fx.haptic('medium'); toast(tr('ui.toast.stairs'), 'magic'); break; }
      case 'altar': audio.play('altar'); break;
      case 'event': audio.play('altar'); break;
      case 'altarUsed': { const c = tileCenter(e.i); fx.magic(c.x, c.y); break; }
      case 'bomb': { const c = tileCenter(e.i); fx.boom(c.x, c.y); fx.shake(el.board); audio.play('bomb'); fx.haptic('heavy'); break; }
      case 'disarm': { if (solveSet.has(e.i)) break; const c = tileCenter(e.i); fx.dust(c.x, c.y); break; }
      case 'scroll': { const c = tileCenter(e.i); fx.magic(c.x, c.y); fx.ring(c.x, c.y, '#3fe0ff', 110); audio.play('scroll'); break; }
      case 'reroll': {
        const r = el.gold.getBoundingClientRect();
        fx.float(r.left + r.width / 2, r.top - 6, '-' + e.cost, 'gold');
        audio.play('coin');
        break;
      }
      case 'buy': audio.play('coin'); break;
      case 'relicOffer': audio.play('altar'); break;
      case 'relicGain': {
        const r = G.relicById(e.id)!;
        const c = fx.center(el.relicBar.hidden ? el.lv : el.relicBar);
        fx.ring(c.x, c.y, rarityColor(r), 130); fx.magic(c.x, c.y); fx.flash('gold');
        audio.play('levelup'); fx.haptic('heavy'); toast(tr('ui.toast.relic', { name: G.relicName(r) }), 'magic');
        break;
      }
      case 'bossDown': {
        // 龙王倒下只是这一层的封印松开，血条留一口气再退场，避免玩家以为本局结束了
        toast(tr('ui.toast.boss.down'), 'magic');
        later(() => { bossDying = false; updateBossBar(); }, 1200);
        break;
      }
      case 'deny': audio.play('deny'); break;
      case 'locked': audio.play('locked'); toast(tr(e.boss ? 'ui.toast.locked.boss' : 'ui.toast.locked'), 'bad'); break;
      case 'bossEngage': fx.flash('boss'); fx.shake(el.board); fx.haptic('heavy'); toast(tr('ui.boss.duel.lock'), 'warn'); break;
      case 'bossOpening': toast(tr('ui.boss.openingUsed'), 'warn'); break;
      case 'bossWard': audio.play('deny'); toast(tr('ui.boss.node.blocked'), 'warn'); break;
      case 'bossNodeLit': { const c = tileCenter(e.i); fx.magic(c.x, c.y); toast(tr('ui.boss.node.lit'), 'magic'); break; }
      case 'bossNodeClear': { const c = tileCenter(e.i); fx.magic(c.x, c.y); break; }
      case 'blocked': audio.play('deny'); fx.shake(el.board); fx.haptic('light'); toast(tr('ui.toast.lethal'), 'bad'); break;
      case 'fogBlocked': toast(tr('log.rift.fogBlocked'), 'warn'); break;
      case 'fogLift': audio.play('open'); fx.haptic('light'); break;
      case 'chord': audio.play('open'); fx.haptic('medium'); break;
      case 'chordHint': {
        audio.play('deny');
        for (const j of G.neighbors(e.i, G.boardSizeOf(S))) if (!S.tiles[j].revealed) { tiles[j].classList.add('hint'); setTimeout(() => tiles[j].classList.remove('hint'), 1500); }
        break;
      }
      case 'mode': audio.play('ui'); break;
      case 'solved': holdSolve(solveEv!); audio.play('levelup'); fx.haptic('heavy'); break;
      case 'descend': fx.haptic('medium'); break;
      case 'death': fx.rumble(420); fx.shake(el.board); fx.flash('hurt'); break;
      case 'win': fx.rumble(260); later(() => fx.rumble(260), 320); break;
    }
  }
  if (pops.size && !events.some((e) => ['encounter', 'combat', 'damage', 'bomb', 'scroll', 'solved'].includes(e.type))) audio.play('reveal');
  return pops;
}

/* ─────────── 动作 ─────────── */
// 特殊事件面板可自己播放动画，但本局结算必须走同一处。
function presentAction(events: GameEvent[]): boolean {
  const S = state!;
  render(consume(events));
  if (S.status !== 'playing') {
    const bossWin = S.status === 'won' && events.some((e) => e.type === 'kill' && (e as FxEvent).mob.boss);
    endSequence(S.ending || (S.status === 'won' ? 'perfect' : 'failure'), bossWin ? 820 : 0);
    return false;
  }
  saveRun();
  return true;
}

function apply(events: GameEvent[], opts: { keepSheet?: boolean } = {}) {
  const S = state!;
  maybeSaveLog();
  if (events.some(e => e.type === 'riftTravel')) { resetBossUi(); buildBoard(); }
  if (!presentAction(events)) return;
  if (events.some((e) => e.type === 'descend' || e.type === 'doorUse' || e.type === 'riftTravel')) return descendSequence();
  const sv = events.find((e) => e.type === 'solved') as FxEvent | undefined;
  // 抽屉会盖住棋盘，这时候逐格回放没人看得见，直接落到终态
  if (sv && !S.levelChoices && !S.relicChoices && S.pendingCombat < 0 && S.pendingAltar < 0) return solveSequence(sv);
  if (sv) { clearSolve(); render(); }
  if (openDrawers()) return;
  if (!opts.keepSheet && sheetKind && !sheetLock) closeSheet();
}

function openEndingChoice() {
  const S = state!;
  const f = S.endingFloor;
  if (f !== 30 && f !== 40) return;
  const is30 = f === 30;
  const canOpen = is30 ? (S.keyTooth && S.keyHandle) : S.crackAccepted;
  const continueLabel = is30
    ? (canOpen ? 'ui.ending.offer.key30' : 'ui.ending.offer.missing')
    : (canOpen ? 'ui.ending.offer.cave40' : 'ui.ending.offer.cave.missing');
  const continueSub = is30
    ? (canOpen ? 'ui.ending.offer.key30.sub' : 'ui.ending.offer.missing.sub')
    : (canOpen ? 'ui.ending.offer.cave40.sub' : 'ui.ending.offer.cave.missing.sub');
  openSheet('ending', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.ending.offer.title', { floor: f })}</h2><p class="sheet-sub">${tr(is30 ? 'ui.ending.offer.sub30' : 'ui.ending.offer.sub40')}</p></div>
      <button class="icon-btn sheet-close" data-sheet="endingClose" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    <p class="help-p">${tr(is30 ? 'ui.ending.offer.desc30' : 'ui.ending.offer.desc40')}</p>
    ${is30 ? `<div class="statline">${tr('ui.ending.offer.parts', { tooth: tr(S.keyTooth ? 'ui.ending.offer.has' : 'ui.ending.offer.no'), handle: tr(S.keyHandle ? 'ui.ending.offer.has' : 'ui.ending.offer.no') })}</div>` : ''}
    <button class="opt" data-sheet="endingChoice" data-choice="leave">
      <span class="opt-ic">${svg('gate')}</span>
      <span class="opt-tx"><b>${tr(is30 ? 'ui.ending.offer.leave30' : 'ui.ending.offer.leave40')}</b><span>${tr(is30 ? 'ending.normal.sub' : 'ending.deep.sub', { floor: f, name: G.floorName(f) })}</span></span>
    </button>
    <button class="opt ${canOpen ? '' : 'is-off'}" data-sheet="endingChoice" data-choice="continue" ${canOpen ? '' : 'disabled'}>
      <span class="opt-ic">${svg('down')}</span>
      <span class="opt-tx"><b>${tr(continueLabel)}</b><span>${tr(continueSub)}</span></span>
    </button>
    <div class="sheet-actions"><button class="btn btn-ghost" data-sheet="endingClose">${tr('ui.ending.offer.later')}</button></div>`);
  audio.play('altar');
}

// 升级奖励优先：它锁住棋盘，选完才轮到战斗/祭坛/遗物
function openDrawers() {
  const S = state!;
  // 天赋没选之前整局锁定，优先级高于一切抽屉
  if (S.talentPending) { openTalentDraw(); return true; }
  if (G.bossFightIndex(S) >= 0) { openCombat(G.bossFightIndex(S)); return true; }
  if (S.levelChoices) { openLevelDraw(); return true; }
  if (S.relicChoices) { openRelicDraw(); return true; }
  if (S.pendingCombat >= 0) { openCombat(S.pendingCombat); return true; }
  if (S.pendingAltar >= 0) { openAltar(S.pendingAltar); return true; }
  if (S.pendingDoor >= 0) { openDoor(S.pendingDoor); return true; }
  if (S.pendingWheel >= 0) { openWheel(S.pendingWheel); return true; }
  if (S.pendingSacrifice >= 0) { openBox(S.pendingSacrifice); return true; }
  if (S.pendingHut >= 0) { openHut(S.pendingHut); return true; }
  if (S.pendingLibrary >= 0) { openLibrary(S.pendingLibrary); return true; }
  if (S.pendingCrack >= 0) { openCrack(S.pendingCrack); return true; }
  if (S.pendingEvent >= 0) { openEvent(S.pendingEvent); return true; }
  if (S.endingFloor > 0) { openEndingChoice(); return true; }
  if (S.themeChoices) { openTheme(); return true; }
  return false;
}

function guard() { const S = state; return busy || !S || S.status !== 'playing' || !!S.levelChoices || !!S.talentPending; }

function doTap(i: number) {
  const S = state!;
  if (guard()) return;
  audio.init();
  // 战斗气泡开着时：点别处就收掉（偷袭战不许跑，只给个震感）
  if (el.combatPop && !el.combatPop.hidden) {
    if (S.forcedCombat >= 0) { fx.buzz(10); return; }
    G.closePending(S);
    hideCombatPop();
  }
  if (sheetKind && !sheetLock) closeSheet();
  // 下楼前确认：这层还有没拿的东西/没逛的商店/没清的敌人时，先问一次
  const tile = S.tiles[i];
  if (!descendAck && tile && tile.kind === 'stairs' && tile.revealed && G.canDescend(S)) {
    const left = G.floorLeftovers(S);
    if (left.total > 0) { openDescendConfirm(i, left); return; }
  }
  apply(G.tapTile(S, i));
}
function doFlag(i: number) {
  const S = state!;
  if (guard()) return;
  audio.init();
  if (S.tiles[i].revealed) return;
  fx.buzz(8);
  apply(G.toggleFlag(S, i));
}

/* ─────────── 抽屉 ─────────── */
function openSheet(kind: string, html: string, lock = false) {
  const S = state;
  if (el.floorCard) el.floorCard.hidden = true;
  // 强制战期间允许翻日志/菜单，但先把战斗气泡收起来，避免压在抽屉上
  if (S && S.forcedCombat >= 0 && kind !== 'combat') hideCombatPop();
  const wasHidden = el.sheet.hidden;
  sheetKind = kind; sheetLock = lock;
  el.sheetBody.innerHTML = html;
  el.sheetBody.scrollTop = 0;
  el.scrim.hidden = false;
  el.sheet.hidden = false;
  // 同一张面板原地刷新时不重播滑入动画，逐击战斗才不会每刀弹一次。
  if (wasHidden) { el.sheet.style.animation = 'none'; void el.sheet.offsetWidth; el.sheet.style.animation = ''; }
}
function closeSheet() {
  const S = state;
  if (sheetLock) return;
  // 关掉阶梯结局面板等于「先看看」，清掉待决状态；真正做选择时先结算再关面板。
  if (sheetKind === 'ending' && S && S.endingFloor > 0) S.endingFloor = 0;
  hideCombatPop();
  clearTimeout(attackHoldTimer);
  attackHoldUsed = false;
  sheetKind = null;
  el.scrim.hidden = true;
  el.sheet.hidden = true;
  el.sheetBody.innerHTML = '';
  if (S?.status === 'playing') {
    if (S.forcedCombat >= 0) {
      // 强制战只允许「回到战斗」，关抽屉不能等于逃跑
      S.pendingCombat = S.forcedCombat;
      saveRun();
      openCombat(S.forcedCombat);
    } else {
      G.closePending(S);
      saveRun();
    }
  }
}
function forceClose() { sheetLock = false; closeSheet(); }

/* ─────────── 战斗反馈：面板内血条变化 + 震动 ─────────── */
// 不切页、不飘字：伤害只体现在玩家与怪物两条同高血条上，配轻震。
const motionReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let attackHoldTimer = 0;
let attackHoldUsed = false;

function sheetHit(node: HTMLElement | null) {
  if (!node || motionReduced()) return;
  node.classList.remove('hit');
  void node.offsetWidth;
  node.classList.add('hit');
}

// 这一击后空出来的格子闪一下；行本身轻震，替代原来的连续条滑动。
function markLostCells(row: HTMLElement | null, fromHp: number, toHp: number) {
  if (!row) return;
  const cells = row.querySelectorAll<HTMLElement>('.cpop-cells > i');
  const max = Number(row.dataset.max) || cells.length;
  const seg = max <= 20 ? 1 : Math.ceil(max / 20);
  cells.forEach((c, k) => {
    if ((k + 1) * seg > toHp && k * seg < fromHp) {
      c.classList.remove('just-lost');
      void c.offsetWidth;
      c.classList.add('just-lost');
      setTimeout(() => c.classList.remove('just-lost'), 460);
    }
  });
}

// b 记录结算前的双方血量；面板已重渲染到新值，这里标记刚空掉的格子。
function playExchangeFx(f: ForecastResult, b: ExchangeSnap) {
  const S = state!;
  if (motionReduced()) return;
  const q = (s: string) => el.combatPop.querySelector(s) as HTMLElement | null;
  const foeRow = q('.cpop-hprow[data-side="foe"]');
  const youRow = q('.cpop-hprow[data-side="you"]');
  const t = S.tiles[b.i];
  if (foeRow) { markLostCells(foeRow, b.mob, t && t.mob ? t.mob.hp : 0); sheetHit(foeRow); }
  fx.haptic('light');
  if (f.take > 0) {
    setTimeout(() => {
      if (sheetKind !== 'combat') return;
      if (youRow) { markLostCells(youRow, b.me, S.player.hp); sheetHit(youRow); }
      fx.haptic('medium');
      audio.play('hit');
    }, f.revive ? 300 : 160);
  }
}

function hideCombatPop() {
  if (el.combatPop) {
    el.combatPop.hidden = true; el.combatPop.innerHTML = '';
    el.combatPop.classList.remove('cpop-boss-duel');
    el.combatPop.removeAttribute('aria-modal'); el.combatPop.removeAttribute('aria-label'); el.combatPop.removeAttribute('role');
  }
}

// 战斗气泡：贴着怪物的格子弹出来，只给这一场要用的东西
function openCombat(i: number) {
  const S = state!;
  const t = S.tiles[i], m = t && t.mob, p = S.player;
  if (!t || !m || m.hp <= 0) { hideCombatPop(); return; }
  const f = G.previewStrike(S, i);
  const totalTake = f.statusDamage + f.take + f.capLoss;
  const totalAbsorb = f.statusAbsorb + f.absorb;
  const forced = S.forcedCombat === i;
  const duel = G.bossFightIndex(S) === i;
  const wasDuel = el.combatPop.classList.contains('cpop-boss-duel');
  el.combatPop.classList.toggle('cpop-boss-duel', !!m.boss);
  if (m.boss) {
    el.combatPop.dataset.duelTone = m.id === 'swampCrawler' ? 'mire' : m.id === 'kingdomGuard' ? 'gold' : m.finalBoss ? 'heart' : 'blood';
    el.combatPop.setAttribute('role', 'dialog');
    el.combatPop.setAttribute('aria-label', G.mobDisplayName(m));
    if (duel) el.combatPop.setAttribute('aria-modal', 'true');
  }
  const tag = t.kind === 'boss' ? tr('ui.combat.tag.boss')
    : t.kind === 'mini' ? tr('ui.combat.tag.mini')
      : t.kind === 'elite' ? tr('ui.combat.tag.elite') : '';
  const phaseTag = m.finalBoss ? G.heartPhaseName(m) : '';
  const heartSkill = m.finalBoss
    ? m.phaseId === 'shell' ? tr('ui.combat.heart.shell')
      : m.phaseId === 'tentacle' ? tr('ui.combat.heart.tentacle', { sanity: G.HEART.tentacle.sanity, poison: G.HEART.tentacle.poison, burn: G.HEART.tentacle.burn })
        : tr('ui.combat.heart.core', { grow: G.HEART.core.grow, heal: G.HEART.core.heal, sanity: G.HEART.core.sanity, left: G.heartDoomLeft(m) })
    : '';
  const ambushRaw = forced ? G.ambushDamage(p, m) : 0;
  const ambushAbs = Math.min(Math.max(0, p.shield || 0), ambushRaw);
  const ambushDmg = ambushRaw - ambushAbs;
  const ambushNote = forced
    ? (ambushDmg > 0 ? tr('ui.combat.ambush.note', { n: ambushDmg })
      : ambushAbs > 0 ? tr('ui.combat.ambush.note.shield', { n: ambushAbs })
        : tr('ui.combat.ambush.note.block'))
    : '';
  // 格子血条：每格 1 血（上限超过 20 时每格 ceil(max/20) 血）。
  // 「这一击会掉的格子」直接变暗，不用读字就知道要付几格。
  const cellRow = (hp: number, maxHp: number, loss: number) => {
    const seg = maxHp <= 20 ? 1 : Math.ceil(maxHp / 20);
    const count = Math.ceil(maxHp / seg);
    const after = Math.max(0, hp - Math.max(0, loss));
    let out = '';
    for (let k = 0; k < count; k++) {
      const have = Math.max(0, Math.min(seg, hp - k * seg));
      const left = Math.max(0, Math.min(seg, after - k * seg));
      const w = Math.round(have / seg * 100);
      const doom = have > 0 && have > left ? ' class="doom"' : '';
      out += `<i${doom}><b style="width:${w}%"></b></i>`;
    }
    return `<span class="cpop-cells">${out}</span>`;
  };
  const act = f.warded ? 'ui.boss.node.actionLocked' : f.doomLethal ? 'ui.combat.attack.doom' : f.lethal && !forced ? 'ui.combat.attack.lethal' : 'ui.combat.attack';
  // 击杀掉落：并进标题行，不再单独占一行
  const drop = t.kind === 'elite' ? tr('ui.combat.trait.elite')
    : t.kind === 'mini' ? tr('ui.combat.trait.mini')
      : t.kind === 'boss' ? (m.finalBoss ? '' : tr('ui.combat.trait.boss'))
        : t.summoned ? tr('ui.combat.trait.summoned') : '';
  const nodes = m.boss ? S.tiles.filter(v => v.kind === 'bossNode') : [];
  const activeNode = nodes.find(v => G.bossNodeReady(S, v));
  const upcoming = activeNode ?? nodes[0];
  const recoveryCost = p.potions > 0 ? G.potionTurnCost(S) : null;
  const pressure = duel && G.bossPressure(S, m);
  const canAnswer = pressure && (pressure.kind === 'breath' || pressure.kind === 'surge' && p.scrolls > 0 || pressure.kind === 'verdict' && p.shield >= 3);
  const corePulse = duel && G.corePulseReady(m);
  const shellChip = m.finalBoss && m.phaseId === 'shell' && f.deal > G.SHELL_CHIP_DAMAGE ? G.previewStrike(S, i, true) : null;
  const openingHint = m.finalBoss && Number.isFinite(G.heartOpeningCap(m)) ? tr('ui.boss.heartOpening') : '';
  const blastHint = m.finalBoss ? tr('ui.boss.heartBombs') : m.boss && !S.rift ? tr('ui.boss.bombRecoil', { pierce: Math.round(G.mobPierce(m) * 100) }) : '';
  const arenaHint = upcoming ? tr('ui.boss.node.hint.' + upcoming.bossNode)
    : m.id === 'totemColossus' && S.tiles.some(v => v.kind.startsWith('totem') && !v.used) ? tr('ui.boss.node.hint.totemColossus') : '';
  const auraNote = m.aura ? tr('ui.combat.aura', { atk: m.aura.atk, def: m.aura.def }) : '';
  const statChip = (icon: string, label: string, val: string | number) => `<span class="cpop-stat">${svg(icon)}<i>${label}</i><b>${val}</b></span>`;
  const saneNow = Number.isFinite(p.sanity) ? p.sanity : G.SANITY_START;
  const saneTag = tr('ui.hud.sanity', { n: saneNow }) + '（' + tr('ui.sanity.stage.' + sanityBand(saneNow) + '.name') + '）';
  const stTags = [saneTag];
  if (p.burn) stTags.push(tr('ui.status.burn', { turns: p.burn.turns, dmg: p.burn.dmg }));
  if (p.poison) stTags.push(tr('ui.status.poison', { turns: p.poison.turns, dmg: p.poison.dmg }));
  if (p.defBreak) stTags.push(tr('ui.status.defBreak', { n: p.defBreak.turns }));
  if (p.focus > 0) stTags.push(tr('ui.status.focus', { n: p.focus }));
  if (p.antidotes > 0) stTags.push(tr('ui.status.antidote', { n: p.antidotes }));
  const duelTargets = duel ? nodes.filter(v => G.bossNodeReady(S, v)) : [];
  const canDetox = p.antidotes > 0 && p.poison;
  el.combatPop.innerHTML = `
    ${m.boss ? `<div class="duel-banner">${svg(m.icon)}<div><small>${tr(duel ? 'ui.boss.duel.lock' : 'ui.boss.duel.entry')}</small><b>${G.mobDisplayName(m)}</b></div></div>` : ''}
    <div class="cpop-head">
      <b class="cpop-name">${G.mobName(m)}</b>
      ${tag ? `<span class="cpop-tag">${tag}</span>` : ''}
      ${phaseTag ? `<span class="cpop-tag heart">${phaseTag}</span>` : ''}
      ${drop ? `<span class="cpop-drop">${drop}</span>` : ''}
      ${m.mini ? `<span class="cpop-drop pierce">${tr('ui.combat.trait.pierce')}</span>` : ''}
      ${m.burn ? `<span class="cpop-drop burn">${tr('ui.combat.trait.burn', { n: m.burn })}</span>` : ''}
      ${m.poison ? `<span class="cpop-drop poison">${tr('ui.combat.trait.poison', { n: m.poison })}</span>` : ''}
      ${forced ? '' : `<button class="cpop-x" data-sheet="close" aria-label="${tr('ui.btn.close')}">×</button>`}
    </div>
    <div class="cpop-hprow" data-side="you" data-max="${G.maxHpOf(p)}">
      <span class="who">${tr('ui.combat.me')}</span>
      ${cellRow(p.hp, G.maxHpOf(p), totalTake)}
      <span class="num">${p.hp}/${G.maxHpOf(p)}${p.shield > 0 ? `<i class="sh">${tr('ui.combat.shield', { n: p.shield })}</i>` : ''}</span>
    </div>
    <div class="cpop-hprow" data-side="foe" data-max="${m.maxHp}">
      <span class="who">${tr('ui.combat.foe')}</span>
      ${cellRow(m.hp, m.maxHp, f.deal)}
      <span class="num">${m.hp}/${m.maxHp}</span>
    </div>
    <div class="cpop-stats">
      ${statChip('sword', tr('ui.combat.stat.atk'), m.atk)}
      ${statChip('shield', tr('ui.combat.stat.def'), m.def)}
      ${statChip('sparkle', tr('ui.combat.stat.xp'), m.xp)}
      ${statChip('coin', tr('ui.combat.stat.gold'), m.gold)}
    </div>
    ${stTags.length ? `<div class="cpop-status">${stTags.join(' · ')}</div>` : ''}
    ${heartSkill ? `<p class="cpop-warn heart">${heartSkill}</p>` : ''}
    ${f.reflect > 0 ? `<p class="cpop-warn heart">${tr('ui.combat.heart.reflect', { n: f.reflect })}</p>` : ''}
    ${f.doomLethal ? `<p class="cpop-warn heart">${tr('ui.combat.once.doom', { hp: p.hp })}</p>` : ''}
    ${f.capLoss > 0 ? `<p class="cpop-warn">${tr('ui.combat.sanityCapLoss', { n: f.capLoss })}</p>` : ''}
    ${totalAbsorb > 0 ? `<p class="cpop-warn shield">${tr('ui.combat.shield.absorb', { n: totalAbsorb })}</p>` : ''}
    ${f.lethal && !forced && !f.doomLethal ? `<p class="cpop-warn">${tr('ui.combat.once.lethal', { take: f.take, hp: p.hp })}</p>` : ''}
    ${auraNote ? `<p class="cpop-warn">${auraNote}</p>` : ''}
    ${arenaHint ? `<p class="cpop-warn heart">${arenaHint}</p>` : ''}
    ${openingHint ? `<p class="cpop-warn heart">${openingHint}</p>` : ''}
    ${blastHint ? `<p class="cpop-warn">${blastHint}</p>` : ''}
    ${pressure && !f.warded ? `<div class="duel-tools"><p class="cpop-warn heart">${tr('ui.boss.pressure.' + pressure.kind, { n: pressure.raw })}</p>${canAnswer ? `<button class="cpop-act" data-sheet="bossPressure" data-i="${i}">${tr('ui.boss.pressure.button.' + pressure.kind)}</button>` : ''}${pressure.kind === 'verdict' && p.potions > 0 ? `<button class="cpop-act" data-sheet="bossPressure" data-reserve="potion" data-i="${i}">${tr('ui.boss.pressure.button.potion')}</button>` : ''}</div>` : ''}
    ${shellChip ? `<div class="duel-tools"><button class="cpop-act" data-sheet="shellChip" data-i="${i}" ${shellChip.lethal ? 'disabled' : ''}>${tr('ui.boss.shellChip', { n: G.SHELL_CHIP_DAMAGE })}</button></div>` : ''}
    ${corePulse ? `<div class="duel-tools"><p class="cpop-warn heart">${tr('ui.boss.corePulse', { n: G.corePulsePower(S) })}</p>${p.scrolls>0 ? `<button class="cpop-act" data-sheet="corePulse" data-i="${i}">${svg('scroll')}${tr('ui.boss.corePulseButton')}</button>` : ''}</div>` : ''}
    ${recoveryCost ? `<p class="cpop-warn">${tr('ui.potionTurn.' + recoveryCost)}</p>` : ''}
    ${ambushNote ? `<p class="cpop-warn">${ambushNote}</p>` : ''}
    ${f.revive ? `<p class="cpop-warn">${tr('ui.combat.once.revive', { hp: m.reviveHp, take: f.take })}</p>` : ''}
    ${duelTargets.map(node => `<div class="duel-tools"><button class="cpop-act go" data-sheet="duelNode" data-i="${node.i}">${tr('ui.boss.duel.node', { name: G.tileLabel(node) })}</button>${p.bombs > 0 ? `<button class="cpop-act" data-sheet="duelNodeBomb" data-i="${node.i}">${svg('bomb')}${tr('ui.boss.duel.nodeBomb')}</button>` : ''}</div>`).join('')}
    <div class="cpop-acts">
      <button class="cpop-act ${f.warded || f.lethal && !forced ? 'danger' : 'go'}" data-sheet="attack" data-i="${i}">${svg('sword')}<span>${tr(act)}</span></button>
      ${p.bombs > 0 ? `<button class="cpop-act" data-sheet="bomb" data-i="${i}" aria-label="${tr('ui.boss.duel.bomb')}">${svg('bomb')}<b>${p.bombs}</b></button>` : ''}
      ${m.boss && p.potions > 0 ? `<button class="cpop-act" data-sheet="potion" data-i="${i}" aria-label="${tr('ui.boss.duel.potion')}" ${p.hp >= G.maxHpOf(p) ? 'disabled' : ''}>${svg('potion')}<b>${p.potions}</b></button>` : ''}
      ${duel && canDetox ? `<button class="cpop-act" data-sheet="duelAntidote" data-i="${i}">${tr('ui.boss.duel.detox')}</button>` : ''}
      ${m.boss && !duel ? `<button class="cpop-act" data-sheet="skip">${tr('ui.boss.duel.previewClose')}</button>` : ''}
    </div>`;
  el.combatPop.hidden = false;
  if (m.boss) { el.combatPop.style.removeProperty('left'); el.combatPop.style.removeProperty('top'); }
  if (duel && (!wasDuel || !el.combatPop.contains(document.activeElement))) (el.combatPop.querySelector<HTMLElement>('button:not(:disabled)'))?.focus({preventScroll:true});
  placeCombatPop(i);
}

// 贴在格子上方；上方放不下就翻到下方，横向夹在屏幕内
// 棋盘播抖动动画时 #board 带着 transform，格子的 getBoundingClientRect 会整体偏移
// 一次；不抵消的话，每打一下气泡就会被放到新的偏移位置上。
function boardShift() {
  const st = getComputedStyle(el.board).transform;
  if (!st || st === 'none') return { x: 0, y: 0 };
  const m = st.match(/matrix(3d)?\(([^)]+)\)/);
  if (!m) return { x: 0, y: 0 };
  const p = m[2].split(',').map(Number);
  return m[1] ? { x: p[12] || 0, y: p[13] || 0 } : { x: p[4] || 0, y: p[5] || 0 };
}

function placeCombatPop(i: number) {
  const node = el.combatPop;
  const tile = document.querySelectorAll('#board .tile')[i] as HTMLElement | undefined;
  if (!node || node.hidden || !tile || node.classList.contains('cpop-boss-duel')) return;
  const raw = tile.getBoundingClientRect();
  const sh = boardShift();
  const r = { left: raw.left - sh.x, right: raw.right - sh.x, top: raw.top - sh.y, bottom: raw.bottom - sh.y, width: raw.width };
  const w = node.offsetWidth, hgt = node.offsetHeight;
  const vw = window.innerWidth, vh = window.innerHeight;
  const gap = 8;
  const board = el.wrap.getBoundingClientRect();
  let top = r.top - hgt - gap;
  let below = false;
  // 上方不够（会压住 HUD）就翻到格子下方
  if (top < board.top + 2) { top = r.bottom + gap; below = true; }
  if (top + hgt > Math.min(vh - 8, board.bottom)) top = Math.max(board.top + 2, board.bottom - hgt - 2);
  const left = Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2));
  node.style.left = `${Math.round(left)}px`;
  node.style.top = `${Math.round(top)}px`;
  node.classList.toggle('below', below);
  const arrowX = Math.max(14, Math.min(w - 14, r.left + r.width / 2 - left));
  node.style.setProperty('--arrow-x', `${Math.round(arrowX)}px`);
}

function openAltar(i: number) {
  const S = state!;
  const p = S.player;
  const opts = G.ALTAR_OPTIONS.map((o) => {
    const dis = (o.id === 'blood' && p.hp <= G.BAL.bloodCost) || (o.id === 'greed' && p.def <= 0)
      || (o.id === 'banner' && G.flagBonusLeft(S) < G.ALTAR_FLAG_BONUS);
    const why = o.id === 'blood' ? G.altarWhy('blood')
      : o.id === 'greed' ? G.altarWhy('greed')
        : o.id === 'banner' ? G.altarWhy('banner', { left: G.flagBonusLeft(S), n: G.ALTAR_FLAG_BONUS })
          : '';
    return `<button class="opt" data-sheet="altar" data-i="${i}" data-choice="${o.id}" ${dis ? 'disabled' : ''}>
      <span class="opt-ic">${svg(o.icon)}</span>
      <span class="opt-tx"><b>${G.altarName(o)}</b><span>${G.altarDesc(o, S)}${dis ? why : ''}</span></span>
    </button>`;
  }).join('');
  openSheet('altar', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.altar.title')}</h2><p class="sheet-sub">${tr('ui.altar.sub')}</p></div>
      <button class="icon-btn sheet-close" data-sheet="skip" aria-label="${tr('ui.altar.leave.aria')}">${svg('close')}</button>
    </div>
    ${opts}
    <div class="sheet-actions"><button class="btn btn-ghost" data-sheet="skip">${tr('ui.altar.leave')}</button></div>`);
  audio.play('altar');
}

// 大地之门：点开先确认。它是整局唯一的回头路，误触的代价太重，不能一点就走。
function openDoor(i: number) {
  const S = state!;
  const to = G.doorTarget(S);
  openSheet('door', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.door.title')}</h2><p class="sheet-sub">${tr('ui.door.sub', { from: S.floor, to })}</p></div>
      <button class="icon-btn sheet-close" data-sheet="skip" aria-label="${tr('ui.door.leave')}">${svg('close')}</button>
    </div>
    <div class="gold-line">${svg('down')}<span>${tr('ui.door.depth')}</span><b>${to}</b></div>
    <div class="sheet-actions">
      <button class="btn btn-ghost" data-sheet="skip">${tr('ui.door.leave')}</button>
      <button class="btn btn-primary" data-sheet="doorGo" data-i="${i}">${svg('gate')}<span>${tr('ui.door.go')}</span></button>
    </div>`);
  audio.play('stairs');
}

// 主题二选一：只在击破 10 / 20 层 Boss 后出现。允许先关掉去拾取遗物，
// 但没选之前楼梯不会放行（game.tryDescend 会再把这张纸推回来）。
function openTheme() {
  const S = state!;
  const choices = S.themeChoices || [];
  const cards = choices.map((id) => `
    <button class="opt theme-opt theme-${id}" data-sheet="theme" data-choice="${id}">
      <span class="opt-ic">${svg(G.themeIcon(id))}</span>
      <span class="opt-tx"><b>${G.themeName(id)}</b><span>${G.themeDesc(id)}</span></span>
    </button>`).join('');
  openSheet('theme', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.theme.title', { act: S.pendingTheme })}</h2><p class="sheet-sub">${tr('ui.theme.sub')}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    ${cards}`);
  audio.play('altar');
}

let heldForExchange: string[] = [];
function openExchange(i: number, preserve = false) {
  const S = state!;
  if (!preserve) heldForExchange = [];
  const tier = G.exchangeTier(S, heldForExchange);
  const ready = G.canExchangeRelics(S, heldForExchange);
  const rows = S.relics.map(id => {
    const r = G.relicById(id)!;
    const picked = heldForExchange.includes(id);
    return `<button class="opt opt-sm exchange-item" aria-pressed="${picked}" data-sheet="exchangePick" data-i="${i}" data-id="${id}" ${!picked && heldForExchange.length >= 2 ? 'disabled' : ''}><span class="opt-ic">${svg(r.icon)}</span><span class="opt-tx"><b>${G.relicName(r)}</b><span>${G.rarityName(r.rarity)} · ${G.relicDesc(r)}</span></span></button>`;
  }).join('');
  const status = tier ? tr(ready ? 'ui.exchange.result' : 'ui.exchange.poolEmpty', { tier: G.rarityName(tier) })
    : tr(heldForExchange.length === 2 ? 'ui.exchange.maxTier' : 'ui.exchange.choose');
  openSheet('exchange', `<div class="sheet-head"><div><h2 class="sheet-title">${tr('tile.exchange')}</h2><p class="sheet-sub">${tr('ui.exchange.rules')}</p></div><button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button></div>
    <p class="help-p">${status}</p>${rows || `<p class="help-p">${tr('ui.exchange.empty')}</p>`}
    <div class="sheet-actions"><button class="btn btn-primary" data-sheet="exchangeCommit" data-i="${i}" ${ready ? '' : 'disabled'}>${tr('ui.exchange.commit')}</button></div>`);
}

function openEvent(i: number) {
  const S = state!;
  const t = S.tiles[i], p = S.player;
  const kind = t.kind;
  if (kind === 'exchange') { openExchange(i); return; }
  if ((G.REMAINS_KINDS as string[]).includes(kind)) { openRemains(i); return; }
  let rows: string, sub: string;
  // 有没有「还能买」的货：买到买不起时要把原因说清楚，否则整页灰色像是商店坏了。
  let anyForSale = false, anyAffordable = false;
  if (kind === 'shopRelic') {
    const offers = Array.isArray(t.relicOffer) ? t.relicOffer : [];
    sub = tr('ui.event.shopRelic.limit') + ' ' + tr('ui.event.shopRelic.sub', {
      common: G.relicPrice(S, 'common'),
      rare: G.relicPrice(S, 'rare'),
      epic: G.relicPrice(S, 'epic'),
    });
    rows = offers.length
      ? `<div class="rcards">${offers.map((rid) => {
          const r = G.relicById(rid)!;
          const price = G.relicPrice(S, r.rarity);
          const owned = G.hasRelic(S, rid);
          const can = !t.robbery && !owned && p.gold >= price;
          if (!owned) anyForSale = true;
          if (can) anyAffordable = true;
          const priceTx = owned ? tr('ui.event.relic.owned') : `${svg('coin')}${price}`;
          // 买不起的卡不能 disabled：店主抢劫的触发方式就是连点买不起的货，disabled 会让它永远触发不了
          return `<button class="rcard" data-sheet="eventBuy" data-i="${i}" data-id="relic" data-relic="${rid}" style="--rc:${G.RELIC_RARITY[r.rarity].color}" ${owned || t.robbery ? 'disabled' : ''}>
            <span class="rcard-rar">${G.rarityName(r.rarity)}</span>
            <span class="rcard-ic">${svg(r.icon)}</span>
            <b class="rcard-name">${G.relicName(r)}</b>
            <span class="rcard-cat">${G.catName(r.cat)}</span>
            <span class="rcard-desc">${G.relicDesc(r)}</span>
            <span class="rcard-price ${can ? '' : 'no'}">${priceTx}</span>
          </button>`;
        }).join('')}</div>`
      : `<p class="fc-note">${tr('ui.event.relic.empty')}</p>`;
  } else {
    rows = G.EVENT_ITEMS[kind as ShopKind].map((id) => {
      const it = G.SHOP.find((x) => x.id === id)!;
      const price = G.shopPrice(S, id);
      const stock = (t.stock && t.stock[id]) || 0;
      const growthLeft = G.shopGrowthLeft(S, id);
      const capped = growthLeft <= 0 || id === 'pouch' && G.flagBonusLeft(S) <= 0;
      const soldout = stock <= 0 || capped;
      const can = !soldout && p.gold >= price;
      if (!soldout) anyForSale = true;
      if (can) anyAffordable = true;
      const priceTx = soldout ? tr(capped ? 'ui.shop.full' : 'ui.shop.soldout') : `${svg('coin')}${price}`;
      return `<button class="opt" data-sheet="eventBuy" data-i="${i}" data-id="${id}" ${can ? '' : 'disabled'}>
        <span class="opt-ic">${svg(it.icon)}</span>
        <span class="opt-tx"><b>${G.shopName(it)}</b><span>${G.shopDesc(it, S)}</span></span>
        <span class="opt-stock">${Number.isFinite(growthLeft) ? tr('ui.shop.growthLeft', { n: growthLeft }) : tr('ui.event.stock', { n: stock })}</span>
        <span class="opt-price ${can ? '' : 'no'}">${priceTx}</span>
      </button>`;
    }).join('');
    // 单价随深度变化，标题下的说明必须报当前层的真实价格，不能写死
    sub = tr('ui.event.' + kind + '.sub', { price: G.shopPrice(S, G.EVENT_ITEMS[kind as ShopKind][0]) });
  }
  const statline = kind === 'shrine'
    // 旗数上限的加成记在局（S.flagBonus）上，不在 S.player 上——这里取错对象就会显示 undefined
    ? `<div class="statline">${tr('ui.event.stat.atk')} <b>${p.atk}</b> · ${tr('ui.event.stat.def')} <b>${p.def}</b> · ${tr('ui.event.stat.hp')} <b>${G.maxHpOf(p)}</b> · ${tr('ui.event.stat.flag')} <b>${Math.min(G.FLAG_BONUS_CAP, S.flagBonus || 0)}/${G.FLAG_BONUS_CAP}</b></div>`
    : '';
  // 有货但一件都买不起：告诉玩家这是「钱不够」而不是「商店没东西」。
  const hint = anyAffordable || !anyForSale ? '' : `<p class="shop-hint">${tr('ui.shop.poor')}</p>`;
  openSheet('event', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('event.' + kind + '.name')}</h2><p class="sheet-sub">${sub}</p></div>
      <button class="icon-btn sheet-close" data-sheet="skip" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    <div class="gold-line">${svg('coin')}<span>${tr('ui.shop.hold')}</span><b>${p.gold}</b></div>
    ${statline}
    ${hint}
    ${rows}
    ${kind === 'shopRelic' && t.robbery ? `<button class="opt opt-danger" data-sheet="robShop" data-i="${i}">
      <span class="opt-ic">${svg('sword')}</span>
      <span class="opt-tx"><b>${tr('ui.event.robbery')}</b><span>${tr('ui.event.robbery.sub')}</span></span>
    </button>` : ''}
    <div class="sheet-actions"><button class="btn btn-ghost" data-sheet="skip">${tr('ui.event.leave')}</button></div>`);
  audio.play('altar');
}


function remainsLootView(loot: RemainsLootView | null | undefined) {
  if (!loot) return `<p class="help-p">${tr('ui.remains.empty')}</p>`;
  let icon = 'relic';
  let text = '';
  if (loot.type === 'gold') {
    icon = 'coin';
    text = tr('ui.remains.loot.gold', { n: loot.n });
  } else if (loot.type === 'shield') {
    icon = 'shield';
    text = tr('ui.remains.loot.shield', { n: loot.n });
  } else if (loot.type === 'item') {
    const it = G.SHOP.find((x) => x.id === loot.id);
    icon = it ? it.icon : 'potion';
    text = tr('ui.remains.loot.item', { name: it ? G.shopName(it) : loot.id, n: loot.n });
  } else {
    const r = G.relicById(loot.relic!);
    icon = r ? r.icon : 'relic';
    text = tr('ui.remains.loot.relic', { name: r ? G.relicName(r) : loot.relic });
  }
  return `<div class="hut-list"><div class="hut-item">
    <span class="opt-ic">${svg(icon)}</span>
    <span class="opt-tx"><b>${text}</b></span>
  </div></div>`;
}

function openRemains(i: number) {
  const S = state!;
  const t = S.tiles[i];
  if (!t) return;
  const kind = t.kind;
  const used = t.used;
  const body = used
    ? `${t.remainsLoot ? `<p class="help-p">${tr('ui.remains.result')}</p>` : ''}
       ${remainsLootView(t.remainsLoot as RemainsLootView | null | undefined)}
       <div class="sheet-actions"><button class="btn btn-primary btn-lg" data-sheet="close">${tr('ui.remains.close')}</button></div>`
    : `<p class="help-p">${tr('ui.event.' + kind + '.desc')}</p>
       <p class="shop-hint">${tr('ui.remains.hint')}</p>
       <div class="sheet-actions">
         <button class="btn btn-primary btn-lg" data-sheet="remainsSearch" data-i="${i}">${svg('hand')}<span>${tr('ui.remains.act.' + kind)}</span></button>
         <button class="btn btn-ghost" data-sheet="skip">${tr('ui.event.leave')}</button>
       </div>`;
  openSheet('remains', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('event.' + kind + '.name')}</h2><p class="sheet-sub">${tr(used ? 'ui.remains.done' : 'ui.event.' + kind + '.sub')}</p></div>
      <button class="icon-btn sheet-close" data-sheet="${used ? 'close' : 'skip'}" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    ${body}`);
  audio.play('altar');
}

/* ─────────── 隐藏事件：命运转盘 / 流血的匣子 ─────────── */
const WHEEL_COLORS = ['#ffab2e', '#7dff5a', '#3fe0ff', '#ff4fd8', '#ffd54a', '#c9a3ff', '#ff3b5c', '#8fd8ff', '#8d7ba3'];

function openWheel(i: number) {
  const outs = G.WHEEL_OUTCOMES;
  const seg = 360 / outs.length;
  const grad = outs.map((_, k) => `${WHEEL_COLORS[k % WHEEL_COLORS.length]} ${k * seg}deg ${(k + 1) * seg}deg`).join(',');
  const legend = outs.map((o, k) => `<span><i class="wheel-dot" style="background:${WHEEL_COLORS[k % WHEEL_COLORS.length]}"></i>${tr('ui.wheel.seg.' + o.id)}</span>`).join('');
  openSheet('wheel', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.wheel.title')}</h2><p class="sheet-sub">${tr('ui.wheel.sub')}</p></div>
      <button class="icon-btn sheet-close" data-sheet="skip" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    <div class="wheel-stage">
      <span class="wheel-pointer" aria-hidden="true"></span>
      <div class="wheel-rotor" id="wheelRotor" style="background:conic-gradient(${grad})"></div>
    </div>
    <div class="wheel-legend">${legend}</div>
    <div class="sheet-actions"><button class="btn btn-primary" data-sheet="wheelSpin" data-i="${i}">${svg('wheel')}<span>${tr('ui.wheel.spin')}</span></button></div>`);
  audio.play('altar');
}

function showWheelResult(i: number) {
  const S = state!;
  const t = S.tiles[i];
  if (!t || !t.wheelOutcome) return;
  const o = G.WHEEL_OUTCOMES[t.wheelIndex ?? 0] || {};
  const relics = (t.wheelRelics || []).map((id) => { const r = G.relicById(id); return r ? G.relicName(r) : null; }).filter(Boolean);
  let line = tr('ui.wheel.result.' + t.wheelOutcome!, { ...o });
  if (relics.length) line += '：' + relics.join('、');
  openSheet('wheel', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.wheel.title')}</h2><p class="sheet-sub">${tr('ui.wheel.seg.' + t.wheelOutcome!)}</p></div>
    </div>
    <p class="wheel-result">${line}</p>
    <div class="sheet-actions"><button class="btn btn-primary" data-sheet="skip">${tr('ui.wheel.done')}</button></div>`);
  audio.play(t.wheelOutcome === 'doll' ? 'hit' : 'altar');
}

function openBox(i: number) {
  const S = state!;
  const t = S.tiles[i], p = S.player;
  const stages = G.BOX_STAGES;
  const stage = S.box ? S.box.stage : 0;
  const st = stages[Math.min(stage, stages.length - 1)];
  const left = stages.length - stage;
  const canReach = stage < stages.length && p.hp > st.cost && !(S.box && S.box.done);
  const canBreak = p.atk >= G.BOX_BREAK_ATK;
  const got = (t.boxRelics || []).map((id) => { const r = G.relicById(id); return r ? G.relicName(r) : null; }).filter(Boolean);
  const rewardKey = left === 1 ? 'ui.box.reward.bottom'
    : st.rarity === 'epic' ? 'ui.box.reward.epic'
      : st.rarity === 'rare' ? 'ui.box.reward.rare' : 'ui.box.reward.common';
  const body = (S.box && S.box.done) || t.used
    ? `<p class="box-desc">${tr('ui.box.empty')}</p>
       ${got.length ? `<p class="box-got">${tr('ui.box.got', { name: got.join('、') })}</p>` : ''}`
    : `<p class="box-desc">${tr('ui.box.desc')}</p>
       <div class="statline">${tr('ui.event.stat.hp')} <b>${p.hp}/${G.maxHpOf(p)}</b> · ${tr('ui.event.stat.atk')} <b>${p.atk}</b> · ${tr('ui.event.stat.def')} <b>${p.def}</b></div>
       ${got.length ? `<p class="box-got">${tr('ui.box.got', { name: got.join('、') })}</p>` : ''}
       <button class="opt ${canReach ? '' : 'is-off'}" data-sheet="box" data-i="${i}" data-action="reach" ${canReach ? '' : 'disabled'}>
         <span class="opt-ic">${svg('hand')}</span>
         <span class="opt-tx"><b>${tr('ui.box.reach', { cost: st.cost })}</b><span>${tr(rewardKey)}</span></span>
         <span class="opt-stock">${stage}/${stages.length}</span>
       </button>
       ${stage > 0 ? `<button class="opt" data-sheet="box" data-i="${i}" data-action="stop">
         <span class="opt-ic">${svg('close')}</span>
         <span class="opt-tx"><b>${tr('ui.box.reach.stop')}</b><span>${tr('ui.box.reach.stop.hint')}</span></span>
       </button>` : ''}
       <button class="opt ${canBreak ? 'opt-danger' : ''}" data-sheet="box" data-i="${i}" data-action="attack">
         <span class="opt-ic">${svg('sword')}</span>
         <span class="opt-tx"><b>${tr('ui.box.attack')}</b><span>${tr(canBreak ? 'ui.box.attack.ready' : 'ui.box.attack.hint', { need: G.BOX_BREAK_ATK, atk: p.atk })}</span></span>
       </button>
       <button class="opt" data-sheet="skip">
         <span class="opt-ic">${svg('eye')}</span>
         <span class="opt-tx"><b>${tr('ui.box.ignore')}</b></span>
       </button>`;
  openSheet('box', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.box.title')}</h2><p class="sheet-sub">${tr('ui.box.sub')}</p></div>
      <button class="icon-btn sheet-close" data-sheet="skip" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    ${body}`);
  audio.play('altar');
}


/* ─────────── 理智与状态详情 ─────────── */
function openSanityInfo() {
  const S = state!;
  const p = S.player;
  const sane = Number.isFinite(p.sanity) ? p.sanity : G.SANITY_START;
  const band = sanityBand(sane);
  const rows = ['silent', 'sway', 'whisper', 'hear', 'breakdown'].map((id) => `
    <div class="sanity-stage${id === band ? ' is-now' : ''}">
      <div class="ss-head"><b>${tr('ui.sanity.stage.' + id + '.name')}</b><span>${tr('ui.sanity.stage.' + id + '.range')}</span></div>
      <p>${tr('ui.sanity.stage.' + id + '.desc', SANITY_DESCRIPTION)}</p>
    </div>`).join('');
  openSheet('info', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.sanity.title')}</h2><p class="sheet-sub">${tr('ui.sanity.sub', { n: sane, max: S.sanityMax || G.SANITY_MAX })}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    <div class="sanity-stages">${rows}</div>
    <div class="sheet-actions"><button class="btn btn-ghost" data-sheet="close">${tr('ui.btn.close')}</button></div>`);
}

function openStatusInfo(id: string) {
  const S = state!;
  const p = S.player;
  const meta = ({
    burn: { name: 'ui.status.burn.name', desc: 'ui.status.burn.desc', now: p.burn && tr('ui.status.burn.now', { dmg: p.burn.dmg, turns: p.burn.turns }) },
    poison: { name: 'ui.status.poison.name', desc: 'ui.status.poison.desc', now: p.poison && tr('ui.status.poison.now', { dmg: p.poison.dmg, turns: p.poison.turns }) },
    defBreak: { name: 'ui.status.defBreak.name', desc: 'ui.status.defBreak.desc', now: p.defBreak && tr('ui.status.defBreak.now', { n: p.defBreak.amount, turns: p.defBreak.turns }) },
    focus: { name: 'ui.status.focus.name', desc: 'ui.status.focus.desc', now: p.focus > 0 && tr('ui.status.focus.now', { turns: p.focus }) },
    antidote: { name: 'ui.status.antidote.name', desc: 'ui.status.antidote.desc', now: p.antidotes > 0 && tr('ui.status.antidote.now', { n: p.antidotes }) },
  } as Record<string, StatusInfo>)[id];
  if (!meta) return;
  openSheet('info', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr(meta.name)}</h2><p class="sheet-sub">${meta.now || tr('ui.status.none')}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    <p class="help-p">${tr(meta.desc)}</p>
    <div class="sheet-actions"><button class="btn btn-ghost" data-sheet="close">${tr('ui.btn.close')}</button></div>`);
}

function openDetectorInfo() {
  const S = state!;
  const p = S.player;
  const off = (Number.isFinite(p.sanity) ? p.sanity : G.SANITY_START) < G.SANITY_DESPAIR;
  openSheet('info', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.detector.name')}</h2><p class="sheet-sub">${tr(off ? 'ui.detector.offline' : 'ui.detector.online')}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    <p class="help-p">${tr('ui.detector.desc')}</p>
    <div class="sheet-actions"><button class="btn btn-ghost" data-sheet="close">${tr('ui.btn.close')}</button></div>`);
}

function openHut(i: number, result?: HutResult) {
  const S = state!;
  const t = S.tiles[i];
  if (!t) return;
  const head = (title: string, sub: string) => `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${title}</h2><p class="sheet-sub">${sub}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>`;
  if (result) {
    const page = result.page
      ? tr('ui.hut.reward.page', { title: tr('log.' + result.page + '.title') })
      : tr('ui.hut.reward.nopage');
    const picked: [string, string][] = [];
    if ((result.picks || []).includes('heal')) picked.push(['heart', tr('ui.hut.picked.hp', { n: result.hp })]);
    if ((result.picks || []).includes('sanity')) picked.push(['eye', tr('ui.hut.picked.sanity', { n: result.sane })]);
    if ((result.picks || []).includes('potion')) picked.push(['potion', tr('ui.hut.reward.potion')]);
    if ((result.picks || []).includes('magic')) picked.push(['flask', tr('ui.hut.reward.magic')]);
    if ((result.picks || []).includes('gold')) picked.push(['coin', tr('ui.hut.picked.gold', { n: result.gold })]);
    picked.push(['book', page]);
    openSheet('hut', `${head(tr('ui.hut.title'), tr('ui.hut.done'))}
      <div class="hut-list">${picked.map(([ic, tx]) => `<div class="hut-item"><span class="opt-ic">${svg(ic)}</span><span class="opt-tx"><b>${tx}</b></span></div>`).join('')}</div>
      <div class="sheet-actions"><button class="btn btn-primary btn-lg" data-sheet="close">${tr('ui.btn.close')}</button></div>`);
    audio.play('altar');
    return;
  }
  if (t.used) {
    openSheet('hut', `${head(tr('ui.hut.title'), tr('tile.hut.used'))}
      <p class="help-p">${tr('ui.hut.done')}</p>
      <div class="sheet-actions"><button class="btn btn-ghost" data-sheet="close">${tr('ui.btn.close')}</button></div>`);
    return;
  }
  const rewards: [string, string][] = [
    ['eye', 'ui.hut.reward.sanity'],
    ['heart', 'ui.hut.reward.hp'],
    ['potion', 'ui.hut.reward.potion'],
    ['flask', 'ui.hut.reward.magic'],
    ['coin', 'ui.hut.reward.gold'],
    ['book', 'ui.hut.reward.page'],
  ];
  const rows = rewards.map(([ic, key]) => `<div class="hut-item">
    <span class="opt-ic">${svg(ic)}</span>
    <span class="opt-tx"><b>${key === 'ui.hut.reward.gold' ? tr(key, { n: '1–20' }) : key === 'ui.hut.reward.page' ? tr('ui.hut.reward.page.unknown') : tr(key)}</b></span>
  </div>`).join('');
  openSheet('hut', `${head(tr('ui.hut.title'), tr('ui.hut.sub'))}
    <p class="help-p">${tr('ui.hut.desc')}</p>
    <p class="shop-hint">${tr('ui.hut.random')}</p>
    <div class="hut-list">${rows}</div>
    <div class="sheet-actions"><button class="btn btn-primary btn-lg" data-sheet="hutEnter" data-i="${i}">${svg('house')}<span>${tr('ui.hut.enter')}</span></button></div>`);
  audio.play('altar');
}

function openLibrary(i: number) {
  const S = state!;
  const t = S.tiles[i];
  if (!t) return;
  if (t.used) {
    openSheet('library', `
      <div class="sheet-head"><div><h2 class="sheet-title">${tr('ui.library.title')}</h2><p class="sheet-sub">${tr('ui.library.used')}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button></div>
      <div class="sheet-actions"><button class="btn btn-ghost" data-sheet="close">${tr('ui.btn.close')}</button></div>`);
    return;
  }
  openSheet('library', `
    <div class="sheet-head"><div><h2 class="sheet-title">${tr('ui.library.title')}</h2><p class="sheet-sub">${tr('ui.library.sub')}</p></div>
    <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button></div>
    <p class="help-p">${tr('ui.library.desc')}</p>
    <p class="shop-hint">${tr('ui.library.warn')}</p>
    <button class="opt opt-danger" data-sheet="libraryChoice" data-i="${i}" data-action="read">
      <span class="opt-ic">${svg('book')}</span>
      <span class="opt-tx"><b>${tr('ui.library.read')}</b><span>${tr('ui.library.read.sub')}</span></span>
    </button>
    <button class="opt" data-sheet="libraryChoice" data-i="${i}" data-action="leave">
      <span class="opt-ic">${svg('close')}</span>
      <span class="opt-tx"><b>${tr('ui.library.leave')}</b><span>${tr('ui.library.leave.sub')}</span></span>
    </button>`);
  audio.play('altar');
}

function openCrack(i: number) {
  const S = state!;
  const t = S.tiles[i];
  if (!t) return;
  if (t.used) {
    openSheet('crack', `
      <div class="sheet-head"><div><h2 class="sheet-title">${tr('ui.crack.title')}</h2><p class="sheet-sub">${tr('ui.crack.used')}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button></div>
      <div class="sheet-actions"><button class="btn btn-ghost" data-sheet="close">${tr('ui.btn.close')}</button></div>`);
    return;
  }
  const can = S.bookChapter;
  openSheet('crack', `
    <div class="sheet-head"><div><h2 class="sheet-title">${tr('ui.crack.title')}</h2><p class="sheet-sub">${tr('ui.crack.sub')}</p></div>
    <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button></div>
    <p class="help-p">${tr('ui.crack.desc')}</p>
    <button class="opt ${can ? '' : 'is-off'}" data-sheet="crackChoice" data-i="${i}" data-action="give" ${can ? '' : 'disabled'}>
      <span class="opt-ic">${svg('book')}</span>
      <span class="opt-tx"><b>${tr('ui.crack.give')}</b><span>${tr(can ? 'ui.crack.give.sub' : 'ui.crack.no')}</span></span>
    </button>
    <button class="opt" data-sheet="crackChoice" data-i="${i}" data-action="refuse">
      <span class="opt-ic">${svg('close')}</span>
      <span class="opt-tx"><b>${tr('ui.crack.refuse')}</b><span>${tr('ui.crack.refuse.sub')}</span></span>
    </button>`);
  audio.play('altar');
}

function openConsumables(keep = false) {
  const S = state;
  if (!S) return;
  if (!keep) consSel = null;
  const p = S.player;
  const magic = p.magicPotions || 0;
  const total = p.potions + p.bombs + p.scrolls + (p.antidotes || 0) + magic;
  const defs = [
    { id: 'potion', icon: 'potion', n: p.potions, name: tr('shop.potion.name'), desc: tr('shop.potion.desc') },
    { id: 'bomb', icon: 'bomb', n: p.bombs, name: tr('shop.bomb.name'), desc: G.shopDesc(G.SHOP.find((x) => x.id === 'bomb')!, S) },
    { id: 'scroll', icon: 'scroll', n: p.scrolls, name: tr('shop.scroll.name'), desc: tr('shop.scroll.desc') },
    ...(p.antidotes > 0 ? [{ id: 'antidote', icon: 'flask', n: p.antidotes, name: tr('shop.antidote.name'), desc: tr('shop.antidote.desc') }] : []),
    ...(magic > 0 ? [{ id: 'magic', icon: 'flask', n: magic, name: tr('ui.cons.magic.name'), desc: tr('ui.cons.magic.desc') }] : []),
  ];
  const rows = defs.map((it) => {
    const sel = consSel === it.id;
    const n = it.n;
    const hint = it.id === 'potion' && p.hp >= G.maxHpOf(p) ? tr('ui.cons.hint.full')
      : it.id === 'antidote' && !p.poison ? tr('ui.cons.hint.nopoison')
        : it.id === 'magic' ? tr('ui.cons.hint.magic')
          : it.id === 'bomb' ? tr('ui.cons.hint.bomb')
            : it.id === 'scroll' ? tr('ui.cons.hint.scroll') : tr('ui.cons.hint');
    return `<button class="opt cons-row${sel ? ' is-sel' : ''}" data-sheet="${sel ? 'consUse' : 'consSelect'}" data-id="${it.id}" ${n > 0 ? '' : 'disabled'}>
      <span class="opt-ic">${svg(it.icon)}</span>
      <span class="opt-tx"><b>${it.name}</b><span class="${sel ? 'opt-note' : ''}">${sel ? hint : it.desc}</span></span>
      <span class="opt-stock">${n}</span>
    </button>`;
  }).join('');
  openSheet('consumables', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.cons.title')}</h2><p class="sheet-sub">${tr('ui.cons.sub')} · ${tr('ui.cons.count', { n: total })}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    <div class="cons-list">${rows}</div>
    <div class="sheet-actions"><button class="btn btn-ghost" data-sheet="close">${tr('ui.cons.close')}</button></div>`);
}

function useConsumable(id: string) {
  const S = state;
  if (!S) return;
  const p = S.player;
  if (id === 'potion') {
    if (p.potions <= 0) { audio.play('deny'); toast(tr('log.no.potion'), 'bad'); return; }
    if (p.hp >= G.maxHpOf(p)) { audio.play('deny'); toast(tr('ui.cons.hint.full'), 'bad'); return; }
    const evs = G.usePotion(S);
    if (!presentAction(evs)) return;
    consSel = null;
    openConsumables(true);
    return;
  }
  if (id === 'antidote') {
    if (p.antidotes <= 0) { audio.play('deny'); toast(tr('log.no.antidote'), 'bad'); return; }
    if (!p.poison) { audio.play('deny'); toast(tr('log.antidote.none'), 'bad'); return; }
    const evs = G.useAntidote(S);
    if (!presentAction(evs)) return;
    consSel = null;
    openConsumables(true);
    return;
  }
  if (id === 'magic') { audio.play('deny'); toast(tr('log.cons.magic.none'), 'bad'); return; }
  if (id === 'bomb' || id === 'scroll') {
    if ((id === 'bomb' ? p.bombs : p.scrolls) <= 0) { audio.play('deny'); toast(tr(id === 'bomb' ? 'log.no.bomb' : 'log.no.scroll'), 'bad'); return; }
    closeSheet();
    if (S.mode !== id) apply(G.setMode(S, id as Mode));
    toast(tr(id === 'bomb' ? 'log.cons.bomb.ready' : 'log.cons.scroll.ready'), 'good');
  }
}

function openLore() {
  const total = G.LOG_PAGES.length;
  const owned = (id: string) => !!(meta.logs && meta.logs[id]);
  const have = G.LOG_PAGES.filter((p) => owned(p.id)).length;
  const zones = G.LOG_ZONES.map((z) => {
    const pages = G.logPagesOf(z.id);
    const got = pages.filter((p) => owned(p.id)).length;
    const rows = pages.map((p) => {
      const ok = owned(p.id);
      const label = ok ? tr('log.' + p.id + '.title') : tr('ui.log.locked');
      const sub = ok ? tr('log.' + p.id + '.from') : tr('ui.log.locked.hint');
      return `<button class="log-row${ok ? '' : ' locked'}" ${ok ? `data-sheet="logpage" data-id="${p.id}"` : 'disabled'}>
        <span class="log-mark">${ok ? svg('scroll') : '?'}</span>
        <span class="log-tx"><b>${label}</b><span>${sub}</span></span>
      </button>`;
    }).join('');
    return `<div class="log-zone">
      <div class="log-zone-head"><b>${tr('logzone.' + z.id)}</b><span>${got}/${pages.length}</span></div>
      ${rows}
    </div>`;
  }).join('');
  openSheet('lore', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.lore.title')}</h2><p class="sheet-sub">${tr('ui.lore.sub', { n: have, total })}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    <div class="lore-list">${zones}</div>`);
}

function openLogPage(id: string) {
  const p = G.LOG_PAGES.find((x) => x.id === id);
  if (!p) return;
  openSheet('logpage', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('log.' + id + '.title')}</h2><p class="sheet-sub">${tr('log.' + id + '.from')}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    <div class="log-page"><p>${tr('log.' + id + '.body')}</p></div>
    <div class="sheet-actions"><button class="btn btn-ghost" data-sheet="lore">${tr('ui.log.back')}</button></div>
    `);
}

function openHelp() {
  const legend: [string, string, string][] = [
    ['hand', 'ui.help.lg.hand', '#c9a3ff'],
    ['flag', 'ui.help.lg.flag', '#ffd27a'],
    ['bat', 'ui.help.lg.bat', '#ff8098'],
    ['trap', 'ui.help.lg.trap', '#ff9f3a'],
    ['guardian', 'ui.help.lg.guardian', '#ffd54a'],
    ['chest', 'ui.help.lg.chest', '#ffd54a'],
    ['potion', 'ui.help.lg.potion', '#7dff5a'],
    ['altar', 'ui.help.lg.altar', '#ff4fd8'],
    ['coin', 'ui.help.lg.supply', '#ffd54a'],
    ['relic', 'ui.help.lg.relicShop', '#c9a3ff'],
    ['altar', 'ui.help.lg.shrine', '#7dff5a'],
    ['relic', 'ui.help.lg.relic', '#c9a3ff'],
    ['flame', 'ui.help.lg.fire', '#ff9f3a'],
    ['totem', 'ui.help.lg.totem', '#c9a3ff'],
    ['skull', 'ui.help.lg.totemDeath', '#ff6b8a'],
    ['sparkle', 'ui.help.lg.totemSummon', '#7dffd4'],
    ['gate', 'ui.help.lg.door', '#8bff63'],
    ['stairs', 'ui.help.lg.stairs', '#3fe0ff'],
    ['dragon', 'ui.help.lg.dragon', '#ff8ae8'],
  ];
  if (G.RULES.walls) legend.splice(12, 0, ['wall', 'ui.help.lg.wall', '#b9a9c6']);
  const legendHtml = legend
    .map(([ic, k, c]) => `<div class="lg"><span class="lg-ic" style="color:${c}">${svg(ic)}</span><span class="lg-tx"><b>${tr(k + '.t')}</b><span>${tr(k + '.d')}</span></span></div>`).join('');
  const nums = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<span data-n="${n}" class="tile" style="position:relative"><span class="tile-num" style="font-size:14px;color:${['', '#5fe3ff', '#8bff63', '#ffd54a', '#ff9f3a', '#ff6b4a', '#ff3b5c', '#ff4fd8', '#e6dcff'][n]}">${n}</span></span>`).join('');
  const P = {
    flags: G.START_FLAGS,
    altar: G.ALTAR_FLAG_BONUS, relic: G.RELIC_FLAG_BONUS, flagCap: G.FLAG_BONUS_CAP, recoil: G.RELIC_RECOIL,
    defCut: G.SOLVE_DEF_CUT, flagGold: G.SOLVE_FLAG_GOLD, perfectXp: G.SOLVE_PERFECT_XP,
    siege: G.RELIC_SIEGE_CAP, mindXp: G.RELIC_MIND_XP, mindDef: G.RELIC_MIND_DEF, survey: G.RELIC_SURVEY_CAP,
    elixir: G.SHOP_ELIXIR_HP, vigorStep: G.RELIC_VIGOR_STEP, strataDef: G.STRATA_DEF, strataHp: G.STRATA_HP,
    bombDmg: G.BOMB_DAMAGE, powderDmg: G.RELIC_POWDER_DMG, forgeDmg: G.RELIC_FORGE_GROW, forgeCap: G.RELIC_FORGE_CAP,
    reroll: G.RELIC_REROLL_BASE, rerollStep: G.RELIC_REROLL_STEP,
    lvReroll: G.LEVEL_REROLL_BASE, lvRerollStep: G.LEVEL_REROLL_STEP,
    soloAtk: G.GLADIATOR_SOLO_ATK, every: G.BRAWLER_EVERY, hp: G.BRAWLER_HP, def: G.BRAWLER_DEF, atk: G.BRAWLER_ATK, heal: G.BRAWLER_HEAL,
    chestPct: Math.round(G.CHEST_FIND_CHANCE * 100),
    healerHeal: G.HEALER_POTION_HEAL, healerHp: G.HEALER_POTION_MAXHP,
    wallMin: G.WALL_MIN_FLOOR, wallCount: G.WALL_MIN, wallCountMax: G.WALL_MAX,
    fireBase: G.FIRE_BASE, fireF: G.FIRE_F, fireCap: G.FIRE_CAP, acts: G.ACTS,
    hazardTick: G.HAZARD_TICK, totemCharges: G.TOTEM_MAGIC_CHARGES,
    totemBase: G.TOTEM_MAGIC_BASE, totemF: G.TOTEM_MAGIC_F,
    deathAtkStep: G.TOTEM_DEATH_ATK_STEP, deathDefStep: G.TOTEM_DEATH_DEF_STEP,
    summonCharges: G.SUMMON_TOTEM_CHARGES, revivePct: Math.round(G.GRAVE_REVIVE_PCT * 100),
    doorBack: G.DOOR_BACK,
    shieldCap: G.SHIELD_CAP, shieldGain: G.SHIELD_POTION_GAIN,
    shieldLantern: G.RELIC_SHIELD_LANTERN, shieldCore: G.RELIC_SHIELD_CORE_BONUS,
  };
  openSheet('help', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.help.title')}</h2><p class="sheet-sub">${tr('ui.help.sub')}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.num.h')}</h3>
      <p class="help-p">${tr('ui.help.num.p1')}</p>
      <div class="numline">${nums}</div>
      <p class="help-p">${tr('ui.help.num.p2')}</p>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.ops.h')}</h3>
      <p class="help-p">${tr('ui.help.ops.p', P)}</p>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.cap.h')}</h3>
      <p class="help-p">${tr('ui.help.cap.p1', P)}</p>
      <p class="help-p">${tr('ui.help.cap.p2')}</p>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.combat.h')}</h3>
      <p class="help-p">${tr('ui.help.combat.p', P)}</p>
      <p class="help-p">${tr('ui.help.combat.bomb', P)}</p>
      <p class="help-p">${tr('ui.help.combat.shield', P)}</p>
      <p class="help-p"><b>${tr('ui.help.mind.h')}</b> ${tr('ui.help.mind.p', SANITY_DESCRIPTION)}</p>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.level.h')}</h3>
      <p class="help-p">${tr('ui.help.level.p', P)}</p>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.talent.h')}</h3>
      <p class="help-p">${tr('ui.help.talent.p1')}</p>
      <p class="help-p">${tr('ui.help.talent.p2', P)}</p>
      <p class="help-p">${tr('ui.help.talent.p3', P)}</p>
      <p class="help-p">${tr('ui.help.talent.p4', P)}</p>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.ambush.h')}</h3>
      <p class="help-p">${tr('ui.help.ambush.p1')}</p>
      <p class="help-p">${tr('ui.help.ambush.p2')}</p>
      <p class="help-p">${tr('ui.help.ambush.p3')}</p>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.machine.h')}</h3>
      <p class="help-p">${tr('ui.help.machine.themes', P)}</p>
      ${G.RULES.walls ? `<p class="help-p">${tr('ui.help.machine.wall', P)}</p>` : ''}
      <p class="help-p">${tr('ui.help.machine.fire', P)}</p>
      <p class="help-p">${tr('ui.help.machine.totem', P)}</p>
      <p class="help-p">${tr('ui.help.machine.grave', P)}</p>
      <p class="help-p">${tr('ui.help.machine.door', P)}</p>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.event.h')}</h3>
      <p class="help-p">${tr('ui.help.event.p')}</p>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.hidden.h')}</h3>
      <p class="help-p">${tr('ui.help.hidden.p')}</p>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.solve.h')}</h3>
      <p class="help-p">${tr('ui.help.solve.p1')}</p>
      <p class="help-p">${tr('ui.help.solve.p2')}</p>
      <p class="help-p">${tr('ui.help.solve.p3')}</p>
      <p class="help-p">${tr('ui.help.solve.p4', P)}</p>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.build.h')}</h3>
      <p class="help-p">${tr('ui.help.build.p1', P)}</p>
      <p class="help-p">${tr('ui.help.build.p2', P)}</p>
      <p class="help-p">${tr('ui.help.build.p3')}</p>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.goal.h')}</h3>
      <p class="help-p">${tr('ui.help.goal.p')}</p>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.relic.h')}</h3>
      <p class="help-p">${tr('ui.help.relic.p', { every: G.RELIC_EVERY, total: G.RELICS.length, reroll: G.RELIC_REROLL_BASE, rerollStep: G.RELIC_REROLL_STEP, pCommon: G.RELIC_PRICE.common, pRare: G.RELIC_PRICE.rare, pEpic: G.RELIC_PRICE.epic, pLegend: G.RELIC_PRICE.legendary, legendPct: G.LEGENDARY_DRAW_CHANCE * 100 })}</p>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.legend.h')}</h3>
      <div class="legend">${legendHtml}</div>
    </div>
    <div class="help-sec">
      <h3 class="help-h">${tr('ui.help.keys.h')}</h3>
      <p class="help-p">${tr('ui.help.keys.p')}</p>
      <p class="help-p" style="opacity:.5;font-size:10px">${tr('ui.help.credit')}</p>
    </div>
    <div class="sheet-actions">
      <button class="btn btn-ghost" data-sheet="codex">${svg('relic')}<span>${tr('ui.btn.codex')}</span></button>
      <button class="btn btn-primary btn-lg" data-sheet="close">${tr('ui.help.ok')}</button>
    </div>`);
}

function openMenu() {
  const S = state!;
  openSheet('menu', `
    <div class="sheet-head">
      <div><h2 class="sheet-title">${tr('ui.menu.title')}</h2><p class="sheet-sub">${tr('ui.menu.sub', { floor: S.floor, name: G.floorName(S.floor), lv: S.player.lv })}</p></div>
      <button class="icon-btn sheet-close" data-sheet="close" aria-label="${tr('ui.btn.close')}">${svg('close')}</button>
    </div>
    <button class="opt" data-sheet="sound"><span class="opt-ic">${svg(audio.enabled ? 'sound-on' : 'sound-off')}</span><span class="opt-tx"><b>${tr('ui.menu.sound.name')}</b><span>${tr('ui.menu.sound.current', { s: audio.enabled ? tr('ui.menu.sound.on') : tr('ui.menu.sound.off') })}</span></span></button>
    <button class="opt" data-sheet="help"><span class="opt-ic">${svg('help')}</span><span class="opt-tx"><b>${tr('ui.menu.help.name')}</b><span>${tr('ui.menu.help.desc')}</span></span></button>
    <button class="opt" data-sheet="codex"><span class="opt-ic">${svg('relic')}</span><span class="opt-tx"><b>${tr('ui.menu.codex.name')}</b><span>${tr('ui.menu.codex.desc', { total: G.RELICS.length, own: S.relics.length })}</span></span></button>
    <button class="opt" data-sheet="lore"><span class="opt-ic">${svg('book')}</span><span class="opt-tx"><b>${tr('ui.menu.lore.name')}</b><span>${tr('ui.menu.lore.desc', { n: G.loreUnlocked(Math.max(meta.deep || 0, S.floor)) })}</span></span></button>
    <button class="opt" data-sheet="restart"><span class="opt-ic">${svg('skull')}</span><span class="opt-tx"><b>${tr('ui.menu.restart.name')}</b><span>${tr('ui.menu.restart.desc')}</span></span></button>
    <div class="sheet-actions"><button class="btn btn-primary btn-lg" data-sheet="close">${tr('ui.menu.resume')}</button></div>`);
}

const settledRuns = new WeakSet<GameState>();
function endSequence(ending: EndingId = 'failure', animationDelay = 0) {
  const S = state!;
  if (settledRuns.has(S)) return;
  const win = ending !== 'failure';
  clearSolve();
  busy = true;
  const isNewEnding = !meta.endings[ending];
  meta.endings[ending] = true;
  meta.runs++;
  if (win) meta.wins++;
  const newMedal = win && G.awardTalentMedal(meta, S.talent!);
  // 先记结局、再清运行档；动画回调只负责展示。
  saveMeta();
  settledRuns.add(S);
  localStorage.removeItem(RUN_KEY);
  forceClose();
  audio.play(win ? 'win' : 'death');
  fx.flash(win ? 'gold' : 'hurt');
  if (win) {
    let n = 0;
    const t = setInterval(() => {
      fx.coins(Math.random() * innerWidth, innerHeight * (0.2 + Math.random() * 0.4));
      fx.ring(Math.random() * innerWidth, innerHeight * (0.2 + Math.random() * 0.5), '#ffd54a', 120);
      if (++n > 9) clearInterval(t);
    }, 190);
  }
  setTimeout(() => {
    if (state !== S) return;
    busy = false;
    const st = S.stats;
    openSheet(win ? 'win' : 'death', `
      <div class="result ${win ? 'win' : ''} ending-${ending}">
        <div class="result-ic">${svg(END_ICON[ending] || 'skull')}</div>
        <h2 class="result-title">${tr('ending.' + ending + '.name')}</h2>
        <p class="result-sub">${S.rift && !win ? tr('ui.rift.death', { room: G.riftName(S.rift.room), floor: S.floor }) : tr('ending.' + ending + '.sub', { floor: S.floor, name: G.floorName(S.floor) })}</p>
      </div>
      ${isNewEnding ? `<div class="ending-new">${tr('ui.ending.new')}</div>` : ''}
      ${newMedal ? `<div class="medal-new" style="--mc:${G.talentById(S.talent!)!.color}">
        <span class="medal-new-ic">${svg(G.talentById(S.talent!)!.icon)}</span>
        <span><b>${tr('ui.result.medal', { name: G.talentName(G.talentById(S.talent!)!) })}</b></span>
      </div>` : ''}
      <div class="res-grid">
        <div class="stat"><i>${tr('ui.result.depth')}</i><b>${S.floor}</b></div>
        <div class="stat"><i>${tr('ui.result.lv')}</i><b>${S.player.lv}</b></div>
        <div class="stat"><i>${tr('ui.result.kills')}</i><b>${st.kills}</b></div>
        <div class="stat gold"><i>${tr('ui.result.gold')}</i><b>${st.goldEarned}</b></div>
      </div>
      <div class="gold-line">${svg('sparkle')}<span>${tr('ui.result.clears')}</span><b>${meta.wins}</b><span>${tr('ui.result.runs', { n: meta.runs })}</span></div>
      <div class="gold-line">${svg('heart')}<span>${tr('ui.ending.collection')}</span><b>${G.ENDING_IDS.filter((id) => meta.endings[id]).length}/${G.ENDING_IDS.length}</b></div>
      <div class="sheet-actions">
        <button class="btn btn-ghost" data-sheet="title">${tr('ui.result.toTitle')}</button>
        <button class="btn btn-primary" data-sheet="again">${svg('down')}<span>${tr('ui.result.again')}</span></button>
      </div>`, true);
  }, (win ? 900 : 700) + animationDelay);
}

function showFloorCard() {
  const S = state!;
  el.fcDepth.textContent = tr('ui.hud.depth.short', { n: S.floor });
  el.fcName.textContent = S.rift ? G.riftName(S.rift.room) : G.floorName(S.floor);
  // 幕首（1/11/21）与终层（30）各给一句旁白，其余楼层不加噪
  const boundary = !S.rift && [1, 11, 21, 31, 41, 50].includes(S.floor);
  if (el.fcAct) {
    el.fcAct.hidden = !boundary;
    el.fcAct.innerHTML = boundary
      ? `<b>${tr(S.floor === 50 ? 'act.final.name' : G.actTitle(S.floor))}</b>${tr(S.floor === 50 ? 'act.final.line' : G.actLine(S.floor))}`
      : '';
  }
  el.floorCard.hidden = false;
  el.floorCard.style.animation = 'none'; void el.floorCard.offsetWidth; el.floorCard.style.animation = '';
}

function descendSequence() {
  busy = true;
  showFloorCard();
  const c = { x: innerWidth / 2, y: innerHeight / 2 };
  fx.portal(c.x, c.y); fx.ring(c.x, c.y, '#3fe0ff', 260);
  setTimeout(() => { buildBoard(); render(); fitBoard(); }, 620);
  setTimeout(() => {
    el.floorCard.hidden = true;
    busy = false;
    saveRun();
    // 「每层经验」加成可能在下楼瞬间触发升级
    openDrawers();
  }, 1680);
}

/* ─────────── 完全识破：收旗 + 逐格掀砖 ─────────── */
// 状态在 revealSolved 里一次翻完，DOM 却要按节奏回放：先把翻完前的砖面扣下来，
// 再一面一面收旗、一格一格掀砖。玩家看见的是「我插的旗确实对了，剩下的暗格也确实是雷」，
// 而不是一块盖住棋盘的横幅。
function holdSolve(e: FxEvent) {
  clearSolve();
  solveHold = new Map<number, HeldTile>();
  for (const i of e.tiles) {
    const b = tiles[i];
    solveHold.set(i, {
      cls: b.className.replace(/\s*(pop|num-shift|hint|solve-out|was-flag|flag-retract)\b/g, ''),
      inner: b.innerHTML,
      n: Number(b.dataset.n) || 0,
      label: b.getAttribute('aria-label') || '',
      flag: b.classList.contains('tile-flag'),
    });
  }
}

function solveLater(fn: () => void, ms: number) { solveTimers.push(setTimeout(fn, ms)); }

function clearSolve() {
  for (const id of solveTimers) clearTimeout(id);
  solveTimers = [];
  solveHold = null;
  solveAnim.clear();
  for (const b of tiles) b.classList.remove('solve-out', 'was-flag', 'flag-retract');
}

function solveSequence(e: FxEvent) {
  const S = state!;
  const bricks = e.tiles, flags = e.flagged;
  if (!bricks.length || matchMedia('(prefers-reduced-motion: reduce)').matches) { clearSolve(); render(); openDrawers(); return; }
  busy = true;
  const cap = G.flagCap(S);
  const setFlagLeft = (left: number) => { el.flag.textContent = String(cap - left); };
  toast(tr(e.perfect ? 'ui.toast.solve.perfect' : 'ui.toast.solve', { n: e.count }), 'magic');
  setFlagLeft(flags.length);
  const fStep = flags.length ? Math.max(70, Math.min(160, Math.round(560 / flags.length))) : 0;
  flags.forEach((i, k) => solveLater(() => {
    tiles[i].classList.add('flag-retract');
    flyToBag(tileCenter(i), FLY.flag);
    audio.play('unflag');
    setFlagLeft(flags.length - k - 1);
  }, k * fStep));
  const start = flags.length * fStep + 260;
  const step = Math.max(45, Math.min(110, Math.round(1000 / bricks.length)));
  bricks.forEach((i, k) => solveLater(() => {
    const wasFlag = solveHold!.get(i)!.flag;
    solveHold!.delete(i);
    solveAnim.set(i, wasFlag);
    renderBoard();
    const c = tileCenter(i);
    fx.dust(c.x, c.y);
    if (k % 2 === 0) fx.haptic('tick');
    if (k % 3 === 0) audio.play('reveal');
  }, start + k * step));
  solveLater(() => {
    clearSolve();
    busy = false;
    render(); fitBoard(); saveRun();
    const c = fx.center(el.board);
    fx.ring(c.x, c.y, '#ffd54a', 240);
    // 识破给的经验可能刚好升级：回放结束后补上三选一抽屉
    openDrawers();
  }, start + bricks.length * step + 400);
}

/* ─────────── 提示 ─────────── */
function toast(text: string, tone = '') {
  clearTimeout(toastTimer);
  el.toast.className = 'toast ' + tone;
  el.toast.textContent = text;
  el.toast.hidden = false;
  el.toast.style.animation = 'none'; void el.toast.offsetWidth; el.toast.style.animation = '';
  toastTimer = setTimeout(() => {
    el.toast.classList.add('out');
    setTimeout(() => { el.toast.hidden = true; el.toast.classList.remove('out'); }, 300);
  }, 1700);
}

/* ─────────── 流程 ─────────── */
function startRun(diff: string, seed?: number) {
  resetSanityFx();
  difficulty = diff;
  localStorage.setItem('bbr.diff', diff);
  state = G.createRun(diff, seed ?? ((Date.now() ^ (Math.random() * 0xffffff)) | 0));
  prev = {};
  busy = false;
  resetBossUi();
  forceClose();
  el.title.hidden = true;
  el.game.hidden = false;
  buildBoard();
  render();
  saveRun();
  requestAnimationFrame(fitBoard);
  audio.init();
  firstRunHelp = !localStorage.getItem(SEEN_KEY);
  if (firstRunHelp) localStorage.setItem(SEEN_KEY, '1');
  if (state.talentPending) openTalentDraw();
  else if (firstRunHelp) setTimeout(openHelp, 420);
}

function resumeRun() {
  const s = G.deserialize(localStorage.getItem(RUN_KEY) || '');
  if (!s) return false;
  state = s; difficulty = s.difficulty; prev = {};
  busy = false;
  resetBossUi();
  forceClose();
  el.title.hidden = true; el.game.hidden = false;
  buildBoard(); render();
  requestAnimationFrame(fitBoard);
  audio.init();
  openDrawers();
  return true;
}

function toTitle() {
  clearSolve();
  busy = false;
  resetBossUi();
  forceClose();
  saveRun();
  state = null;
  el.game.hidden = true;
  el.title.hidden = false;
  renderTitle();
}

function renderTitle() {
  resetSanityFx();
  el.diffGrid.innerHTML = Object.values(G.DIFFICULTIES).map((d) => {
    const c = d.id === 'easy' ? '#7dff5a' : d.id === 'normal' ? '#ffab2e' : '#ff3b5c';
    return `<button class="diff" role="radio" data-diff="${d.id}" style="--dc:${c}" aria-checked="${d.id === difficulty}">
      <b>${G.difficultyName(d)}</b><i>${G.difficultyTag(d)}</i></button>`;
  }).join('');
  const has = !!G.deserialize(localStorage.getItem(RUN_KEY) || '');
  // 有存档：中央主按钮是「继续探索」，「开始探索」退到次级；无存档：主按钮即「开始探索」
  const p = el.btnPrimary;
  p.dataset.act = has ? 'continue' : 'start';
  p.querySelector('use')!.setAttribute('href', has ? '#i-sparkle' : '#i-down');
  const ps = p.querySelector('span') as HTMLElement;
  ps.dataset.i18n = has ? 'ui.btn.continue' : 'ui.btn.start';
  ps.textContent = tr(has ? 'ui.btn.continue' : 'ui.btn.start');
  el.btnNewRun.hidden = !has;
  // 没有战绩就整行不显示，别用「第一次下潜？」这类话占位
  el.record.hidden = !meta.runs;
  if (meta.runs) el.record.innerHTML = tr('ui.title.record', { wins: meta.wins, runs: meta.runs });
  const got = G.talentMedalCount(meta);
  el.medals.innerHTML = `<p class="medal-head">${tr('ui.title.medals', { got, total: G.TALENTS.length })}</p>
    <div class="medal-row">${G.TALENTS.map((t) => {
      const has = !!meta.medals[t.id];
      return `<span class="medal${has ? ' has' : ''}" style="--mc:${t.color}" aria-label="${tr(has ? 'ui.title.medal.earned' : 'ui.title.medal.locked', { name: G.talentName(t) })}">
        <span class="medal-ic">${svg(t.icon)}</span><b>${G.talentName(t)}</b><i>${tr(has ? 'ui.medal.has' : 'ui.medal.lock')}</i>
      </span>`;
    }).join('')}</div>`;
  const endingGot = G.ENDING_IDS.filter((id) => meta.endings[id]).length;
  el.medals.innerHTML += `<p class="medal-head">${tr('ui.title.endings', { got: endingGot, total: G.ENDING_IDS.length })}</p>
    <div class="ending-row">${G.ENDING_IDS.map((id) => {
      const has = !!meta.endings[id];
      return `<span class="ending-chip${has ? ' has' : ''}" aria-label="${tr(has ? 'ui.title.ending.earned' : 'ui.title.ending.locked', { name: tr('ending.' + id + '.name') })}">
        <span class="medal-ic">${svg(has ? END_ICON[id as EndingId] : 'lock')}</span><b>${has ? tr('ending.' + id + '.name') : tr('ui.ending.locked')}</b>
      </span>`;
    }).join('')}</div>`;
  syncSound();
}

function syncSound() {
  for (const b of document.querySelectorAll<HTMLElement>('[data-act="sound"]')) {
    b.querySelector('use')!.setAttribute('href', audio.enabled ? '#i-sound-on' : '#i-sound-off');
    b.classList.toggle('is-off', !audio.enabled);
    b.setAttribute('aria-pressed', String(audio.enabled));
  }
}

/* ─────────── 输入绑定 ─────────── */
document.addEventListener('click', (e) => {
  const S = state;
  const target = e.target as HTMLElement;
  if (S && G.bossFightIndex(S) >= 0) return;
  const diff = target.closest('[data-diff]') as HTMLElement | null;
  if (diff) { difficulty = diff.dataset.diff!; localStorage.setItem('bbr.diff', difficulty); audio.play('ui'); renderTitle(); return; }
  const statusBtn = target.closest('[data-status]') as HTMLElement | null;
  if (statusBtn && S) { audio.init(); openStatusInfo(statusBtn.dataset.status!); return; }
  if (target.closest('#sanityBtn') && S) { audio.init(); openSanityInfo(); return; }
  const mode = target.closest('[data-mode]') as HTMLElement | null;
  if (mode && S) { audio.init(); apply(G.setMode(S, mode.dataset.mode as Mode)); return; }
  const act = target.closest('[data-act]') as HTMLElement | null;
  if (!act) return;
  const a = act.dataset.act;
  audio.init();
  if (a !== 'sound') audio.play('ui');
  switch (a) {
    case 'sound': audio.toggle(); syncSound(); if (sheetKind === 'menu') openMenu(); break;
    case 'start': startRun(difficulty); break;
    case 'continue': if (!resumeRun()) { toast(tr('ui.toast.noRun'), 'bad'); renderTitle(); } break;
    case 'help': openHelp(); break;
    case 'codex': openCodex(); break;
    case 'lore': openLore(); break;
    case 'bonus': if (state && !state.levelChoices && !state.talentPending) openBonus(); break;
    case 'detector': if (state) openDetectorInfo(); break;
    case 'menu': if (state && !state.talentPending) openMenu(); break;
    case 'consumables': if (state && !guard()) openConsumables(); break;
  }
});

el.ticker.addEventListener('click', () => { if (!guard()) { audio.play('ui'); openLog(); } });
el.ticker.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  if (!guard()) { audio.play('ui'); openLog(); }
});

el.scrim.addEventListener('click', () => { if (!sheetLock) { audio.play('ui'); closeSheet(); } });

// 长按攻击只亮出这一击的预演，不落子；松手后的那次 click 被吞掉，要点第二下才真的挥剑。
el.sheetBody.addEventListener('pointerdown', (e) => {
  const target = e.target as HTMLElement;
  const b = target.closest && target.closest('[data-sheet="attack"]');
  if (!b || busy) return;
  clearTimeout(attackHoldTimer);
  attackHoldUsed = false;
  attackHoldTimer = setTimeout(() => {
    const pv = el.sheetBody.querySelector<HTMLElement>('.fc-preview');
    if (!pv) return;
    attackHoldUsed = true;
    pv.hidden = false;
    el.sheetBody.scrollTop = el.sheetBody.scrollHeight;
    fx.buzz(8);
    audio.play('ui');
  }, 220);
});
for (const evt of ['pointerup', 'pointercancel', 'pointerleave']) {
  el.sheetBody.addEventListener(evt, () => clearTimeout(attackHoldTimer));
}

function onActionClick(e: MouseEvent) {
  const S = state!;
  const b = (e.target as HTMLElement).closest('[data-sheet]') as HTMLElement | null;
  if (!b) return;
  const k = b.dataset.sheet;
  audio.init();
  if (k !== 'attack') audio.play('ui');
  switch (k) {
    case 'close': closeSheet(); break;
    case 'skip': G.closePending(S); saveRun(); closeSheet(); break;
    case 'hutEnter': {
      const i = +b.dataset.i!;
      const evs = G.hutEnter(S, i);
      if (!presentAction(evs)) return;
      openHut(i, evs.find((e) => e.type === 'hut') as HutResult | undefined);
      break;
    }
    case 'consSelect': { consSel = b.dataset.id ?? null; openConsumables(true); break; }
    case 'consUse': { useConsumable(b.dataset.id!); break; }
    case 'remainsSearch': {
      const i = +b.dataset.i!;
      const evs = G.remainsSearch(S, i);
      if (!presentAction(evs)) return;
      openRemains(i);
      break;
    }
    case 'attack': {
      if (attackHoldUsed) { attackHoldUsed = false; break; }
      const i = +b.dataset.i!;
      const t = S.tiles[i];
      if (!t || !t.mob || t.mob.hp <= 0) break;
      const f = G.previewStrike(S, i);
      // 必死的一击直接交给 blocked 反馈
      if (f.blocked) { apply(G.strike(S, i)); break; }
      const snap = { i, mob: t.mob.hp, me: S.player.hp, mobMax: t.mob.maxHp, meMax: G.maxHpOf(S.player) };
      const evs = G.strike(S, i);
      const dead = !t.mob || t.mob.hp <= 0;
      if (dead || S.status !== 'playing') { forceClose(); hideCombatPop(); }
      apply(evs, { keepSheet: true });
      if (!dead && S.status === 'playing' && sheetKind === 'combat') playExchangeFx({ ...f, take: f.take + f.statusDamage + f.capLoss }, snap);
      break;
    }
    case 'duelNode':
    case 'duelNodeBomb': { G.setMode(S, k === 'duelNodeBomb' ? 'bomb' : 'explore'); apply(G.tapTile(S, +b.dataset.i!), { keepSheet: true }); break; }
    case 'duelAntidote': { apply(G.useAntidote(S), { keepSheet: true }); break; }
    case 'bomb': {
      const i = +b.dataset.i!;
      if (G.bossFightIndex(S) < 0) { forceClose(); hideCombatPop(); }
      G.setMode(S, 'bomb');
      const evs = G.tapTile(S, i);
      if (!S.tiles[i]?.mob || S.tiles[i].mob!.hp <= 0) hideCombatPop();
      apply(evs); break;
    }
    case 'bossPressure': { const i = +b.dataset.i!; if (presentAction(G.answerBossPressure(S, i, b.dataset.reserve === 'potion' ? 'potion' : 'shield'))) openCombat(i); break; }
    case 'shellChip': { const i = +b.dataset.i!; if (presentAction(G.chipHeartShell(S, i))) openCombat(i); break; }
    case 'corePulse': { const i = +b.dataset.i!; if (presentAction(G.dampenCorePulse(S))) openCombat(i); break; }
    case 'potion': { const i = +b.dataset.i!; if (presentAction(G.usePotion(S))) openCombat(i); break; }
    case 'altar': { const i = +b.dataset.i!; closeSheet(); apply(G.altarChoose(S, i, b.dataset.choice!)); break; }
    case 'box': {
      const i = +b.dataset.i!;
      const action = b.dataset.action!;
      const evs = G.boxChoose(S, i, action);
      if (!presentAction(evs)) return;
      if (S.pendingCombat === i) { closeSheet(); openCombat(i); break; }
      if (S.status === 'playing' && S.tiles[i] && S.tiles[i].kind === 'sacrifice' && !S.tiles[i].used) openBox(i);
      else closeSheet();
      break;
    }
    case 'robShop': {
      const i = +b.dataset.i!;
      closeSheet();
      apply(G.robShop(S, i));
      break;
    }
    case 'wheelSpin': {
      const i = +b.dataset.i!;
      const evs = G.spinWheel(S, i);
      if (!presentAction(evs)) return;
      const t = S.tiles[i];
      const seg = 360 / G.WHEEL_OUTCOMES.length;
      const rotor = document.getElementById('wheelRotor');
      if (rotor && t) rotor.style.transform = `rotate(${360 * 5 - (t.wheelIndex! * seg + seg / 2)}deg)`;
      (b as HTMLButtonElement).disabled = true;
      const lab = b.querySelector('span'); if (lab) lab.textContent = tr('ui.wheel.spinning');
      audio.play('altar');
      setTimeout(() => { if (sheetKind === 'wheel') showWheelResult(i); }, 3200);
      break;
    }
    case 'descendGo': {
      const i = +b.dataset.i!;
      descendAck = true;
      closeSheet();
      apply(G.tapTile(S, i));
      descendAck = false;
      break;
    }
    case 'doorGo': { const i = +b.dataset.i!; closeSheet(); apply(G.useDoor(S, i)); break; }
    case 'libraryChoice': { const i = +b.dataset.i!; const action = b.dataset.action!; const evs = G.libraryChoose(S, i, action); if (!presentAction(evs)) return; closeSheet(); break; }
    case 'crackChoice': { const i = +b.dataset.i!; const action = b.dataset.action!; const evs = G.crackChoose(S, i, action); if (!presentAction(evs)) return; closeSheet(); break; }
    case 'endingChoice': { const choice = b.dataset.choice; const evs = G.chooseEnding(S, choice!); closeSheet(); apply(evs); break; }
    case 'endingClose': { if (S) S.endingFloor = 0; saveRun(); closeSheet(); break; }
    case 'theme': { const id = b.dataset.choice; closeSheet(); apply(G.chooseTheme(S, id!)); break; }
    case 'exchangePick': {
      const id = b.dataset.id!;
      if (heldForExchange.includes(id)) heldForExchange = heldForExchange.filter(x => x !== id);
      else if (heldForExchange.length < 2) heldForExchange = [...heldForExchange, id];
      openExchange(+b.dataset.i!, true); break;
    }
    case 'exchangeCommit': { const i = +b.dataset.i!; const evs = G.exchangeRelics(S, i, heldForExchange); if (S.tiles[i]?.used) closeSheet(); apply(evs, { keepSheet: true }); break; }
    case 'eventBuy': {
      const i = +b.dataset.i!;
      const evs = G.eventBuy(S, i, b.dataset.id!, b.dataset.relic!);
      if (!presentAction(evs)) return;
      if (S.tiles[i] && !S.tiles[i].used && (G.EVENT_KINDS as string[]).includes(S.tiles[i].kind)) openEvent(i);
      else closeSheet();
      break;
    }
    case 'talent': {
      const id = b.dataset.id;
      forceClose();
      apply(G.chooseTalent(S, id!));
      break;
    }
    case 'relic': { const id = b.dataset.id; forceClose(); apply(G.chooseRelic(S, id!)); break; }
    case 'reroll': apply(G.rerollRelics(S)); break;
    case 'level': { const id = b.dataset.id; forceClose(); apply(G.chooseLevel(S, id!)); break; }
    case 'levelReroll': apply(G.rerollLevel(S)); break;
    case 'codex': openCodex(); break;
    case 'lore': openLore(); break;
    case 'logpage': openLogPage(b.dataset.id!); break;
    case 'relicBack': if (S && S.relicChoices) openRelicDraw(); else forceClose(); break;
    case 'sound': audio.toggle(); syncSound(); openMenu(); break;
    case 'help': openHelp(); break;
    case 'lore': openLore(); break;
    case 'restart': forceClose(); toTitle(); break;
    case 'title': forceClose(); toTitle(); break;
    case 'again': { const d = S ? S.difficulty : difficulty; forceClose(); startRun(d); break; }
  }
}
el.sheetBody.addEventListener('click', onActionClick);
el.combatPop.addEventListener('click', onActionClick);

document.addEventListener('keydown', (e) => {
  const S = state;
  if (S && G.bossFightIndex(S) >= 0) {
    if (e.key === 'Tab') {
      const buttons = [...el.combatPop.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
      if (buttons.length) {
        e.preventDefault();
        const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
        buttons[current < 0 ? 0 : (current + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
      }
    } else if (e.key === 'Escape') { e.preventDefault(); toast(tr('ui.boss.duel.lock'), 'warn'); }
    return;
  }
  if (e.key === 'Escape') { if (sheetKind && !sheetLock) closeSheet(); return; }
  if (!S || el.game.hidden) return;
  const focus = document.activeElement as HTMLElement | null;
  const onBoard = focus && focus.classList && focus.classList.contains('tile');
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    const { cols, rows } = G.boardSizeOf(S);
    e.preventDefault();
    let i = onBoard ? +focus!.dataset.i! : Math.floor(S.tiles.length / 2);
    const x = i % cols, y = Math.floor(i / cols);
    if (k === 'arrowup') i = G.idx(x, Math.max(0, y - 1), cols);
    if (k === 'arrowdown') i = G.idx(x, Math.min(rows - 1, y + 1), cols);
    if (k === 'arrowleft') i = G.idx(Math.max(0, x - 1), y, cols);
    if (k === 'arrowright') i = G.idx(Math.min(cols - 1, x + 1), y, cols);
    tiles[i].focus();
    return;
  }
  if (guard() || sheetKind) return;
  if (k === 'f' && onBoard) { e.preventDefault(); doFlag(+focus!.dataset.i!); }
  else if (k === '1') apply(G.setMode(S, 'explore'));
  else if (k === '2') apply(G.setMode(S, 'flag'));
  else if (k === '3') apply(G.setMode(S, 'scroll'));
  else if (k === '4') apply(G.setMode(S, 'bomb'));
  else if (k === 'q') apply(G.usePotion(S));
  else if (k === 'h') openHelp();
  else if (k === 'r') openCodex();
});

addEventListener('resize', fitBoard, { passive: true });
addEventListener('orientationchange', () => setTimeout(fitBoard, 220));
if (window.ResizeObserver) new ResizeObserver(fitBoard).observe(el.wrap);
document.addEventListener('visibilitychange', () => { if (!document.hidden) fitBoard(); });
window.addEventListener('resize', () => {
  if (el.combatPop && !el.combatPop.hidden && state && state.pendingCombat >= 0) placeCombatPop(state.pendingCombat);
});
document.addEventListener('pointerdown', () => audio.init(), { once: true });
document.addEventListener('gesturestart', (e) => e.preventDefault());

/* ─────────── 启动 ─────────── */
// 静态骨架的文案挂在 data-i18n 上，HTML 里的中文只作为无脚本时的兜底。
function applyI18n() {
  for (const n of document.querySelectorAll<HTMLElement>('[data-i18n]')) n.textContent = tr(n.dataset.i18n!);
  for (const n of document.querySelectorAll<HTMLElement>('[data-i18n-html]')) n.innerHTML = tr(n.dataset.i18nHtml!);
  for (const n of document.querySelectorAll<HTMLElement>('[data-i18n-aria]')) n.setAttribute('aria-label', tr(n.dataset.i18nAria!));
  const desc = document.querySelector<HTMLMetaElement>('meta[data-i18n-desc]');
  if (desc) desc.setAttribute('content', tr(desc.dataset.i18nDesc!));
  document.title = tr('ui.meta.title');
}

fx.init();
applyI18n();
renderTitle();
fitBoard();

// 便于自动化测试与调试
window.__game = {
  get state() { return state; },
  api: G, fx, audio,
  tap: doTap, flag: doFlag, apply,
  start: startRun, resume: resumeRun, toTitle,
  sheet: () => sheetKind,
  closeSheet, openEvent, openHelp, openCodex, openRelicDraw, openLevelDraw, openTalentDraw, openBonus, openCombat, openLog,
  setDifficulty: (d: string) => { difficulty = d; renderTitle(); },
};