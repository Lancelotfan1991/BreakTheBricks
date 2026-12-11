#!/usr/bin/env node
/**
 * 把 game-icons.net 的单色 SVG 转成 index.html 里的 <symbol id="i-xxx">。
 *
 * 用法：node tools/build-icons.mjs [--dry]
 * 素材源默认 E:\Study\素材\game-icons.net.svg\icons\ffffff\transparent\1x1
 * 可用环境变量 GI_ROOT 覆盖。
 *
 * 保持 id 不变，所以 ui.js 里的 svg('flame') 调用和整套 CSS 都不用改。
 * 每次运行都从 tools/.index.html.orig 快照重建，MAP 是唯一事实来源：
 * 从 MAP 删掉某个 id，它就会恢复成原来的手绘图标。
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GI_ROOT = process.env.GI_ROOT || 'E:\\Study\\素材\\game-icons.net.svg\\icons\\ffffff\\transparent\\1x1';
const INDEX = join(ROOT, 'public', 'index.html');
const PREVIEW = join(ROOT, 'tools', 'icon-preview.html');
const DRY = process.argv.includes('--dry');

// id 保持不变 → ui.js / CSS 零改动
const MAP = {
  bat: 'delapouite/bat',
  slime: 'delapouite/slime',
  skeleton: 'skoll/skeleton',
  spider: 'lorc/angular-spider',
  orc: 'delapouite/orc-head',
  golem: 'delapouite/rock-golem',
  wraith: 'delapouite/floating-ghost',
  guardian: 'lorc/visored-helm',
  dragon: 'lorc/dragon-head',

  chest: 'lorc/locked-chest',
  potion: 'lorc/standing-potion',
  bomb: 'lorc/rolling-bomb',
  scroll: 'lorc/scroll-unfurled',
  trap: 'lorc/wolf-trap',
  stairs: 'delapouite/stairs',
  lock: 'lorc/padlock',
  key: 'lorc/key',
  altar: 'delapouite/sword-altar',
  sword: 'lorc/broadsword',
  shield: 'delapouite/cross-shield',
  flask: 'lorc/round-bottom-flask',
  coin: 'delapouite/coins',
  relic: 'delapouite/glowing-artifact',
  book: 'delapouite/spell-book',
  bread: 'delapouite/bread',
  torch: 'delapouite/torch',
  keg: 'delapouite/barrel',
  bag: 'delapouite/backpack',
  flame: 'carl-olsen/flame',
  sparkle: 'delapouite/sparkles',
  fang: 'lorc/bestial-fangs',
  venom: 'lorc/poison-gas',

  stall: 'delapouite/shop',
  flag: 'delapouite/corner-flag',
  eye: 'delapouite/all-seeing-eye',
  wall: 'delapouite/brick-wall',
  totem: 'delapouite/totem',
  gate: 'delapouite/dungeon-gate',
  box: 'delapouite/wooden-crate',
  house: 'delapouite/house',
  tomb: 'lorc/tombstone',
  bell: 'lorc/ringing-bell',
  scan: 'lorc/radar-sweep',
  boot: 'lorc/walking-boot',
  tally: 'delapouite/tally-mark-5',
  paint: 'delapouite/paint-brush',

  'sound-on': 'delapouite/sound-on',
  'sound-off': 'delapouite/sound-off',
  help: 'sbed/help',
  menu: 'delapouite/hamburger-menu',
};

// 每个图标最终占 512 画布的比例（光学校准，按视觉重量而不是几何尺寸）
const TARGET = 470;

// 遗物图标：遗物 id → 候选 game-icons（取第一个存在的），null 表示沿用现有图标
const RELIC_MAP = {
  spikeSoles: ['delapouite/metal-boot', 'lorc/leather-boot'],
  carefulStep: ['lorc/cat', 'delapouite/cat'],
  trapSalvage: ['delapouite/claws', 'lorc/claw-slashes'],
  blastWave: ['lorc/explosion-rays', 'lorc/bright-explosion'],
  bannerLord: ['lorc/tattered-banner', 'delapouite/knight-banner'],
  bannerBearer: ['delapouite/knight-banner', 'delapouite/vertical-banner'],
  cartographer: ['lorc/treasure-map', 'lorc/compass'],
  perfectMind: ['lorc/third-eye', 'delapouite/all-seeing-eye'],
  steadyNerve: ['delapouite/tribal-pendant', 'lorc/gem-pendant'],
  treasureBell: ['skoll/open-treasure-chest', 'lorc/ringing-bell'],
  thornMail: ['lorc/spiked-armor', 'delapouite/spiked-shoulder-armor'],
  ribguard: ['lorc/ribcage', 'lorc/backbone-shell'],
  wardLantern: ['lorc/lantern', 'delapouite/old-lantern'],
  mindBell: ['lorc/ringing-bell', 'lorc/charm'],
  wormwood: ['delapouite/herbs-bundle'],
  wetFelt: ['delapouite/rolled-cloth', 'delapouite/loincloth'],
  rosary: ['delapouite/prayer-beads'],
  shieldCore: ['delapouite/heart-shield', 'delapouite/dragon-shield'],
  bastion: ['delapouite/castle', 'delapouite/hill-fort'],
  dragonWard: ['delapouite/dragon-shield', 'lorc/dragon-head'],
  guardianBane: ['lorc/shattered-sword', 'delapouite/broken-axe', 'lorc/key'],
  vampiricEdge: ['lorc/dripping-sword', 'lorc/bloody-sword'],
  momentum: ['delapouite/arrow-wings', 'lorc/energy-arrow'],
  whetSoul: ['lorc/energy-sword', 'delapouite/ancient-sword'],
  whetstone: ['delapouite/sharp-axe', 'delapouite/stone-pile'],
  siegeBreak: ['delapouite/warhammer', 'delapouite/war-hammer', 'delapouite/thor-hammer'],
  moraleBreak: ['lorc/broken-heart', 'lorc/chewed-heart'],
  recoilMail: ['lorc/metal-scales', 'lorc/armor-vest'],
  spikedMail: ['delapouite/padded-armor', 'delapouite/leather-armor', 'delapouite/armor-vest'],
  vigor: ['lorc/muscle-up', 'lorc/muscle-fat'],
  ironStomach: ['delapouite/stomach'],
  alchemist: ['delapouite/alembic', 'lorc/bubbling-flask'],
  mint: ['lorc/crown-coin', 'delapouite/two-coins'],
  lootSack: ['lorc/knapsack'],
  bounty: ['delapouite/wanted-reward'],
  deed: ['delapouite/scroll-quill', 'lorc/tied-scroll'],
  usury: ['delapouite/money-stack', 'delapouite/pay-money'],
  deepPockets: ['lorc/shiny-purse', 'delapouite/shopping-bag'],
  altarGrace: ['lorc/prayer', 'delapouite/prayer-beads'],
  prospector: ['lorc/compass'],
  bloodPact: ['lorc/wax-seal', 'delapouite/contract'],
  glassCannon: ['lorc/cannon', 'lorc/cannon-ball'],
  greedyHeart: ['lorc/chewed-heart', 'lorc/bleeding-heart'],
  midas: ['delapouite/receive-money', 'delapouite/hand-of-god', 'delapouite/take-my-money'],
  strataOath: ['delapouite/falling-rocks', 'john-redman/rock'],
  tally: ['delapouite/knot', 'delapouite/slipknot'],
  pennant: ['delapouite/vertical-banner', 'delapouite/tower-flag'],
  chronicle: ['lorc/open-book', 'delapouite/book-cover'],
  fuse: null,
  heartEater: ['delapouite/shattered-heart', 'lorc/bleeding-heart'],
  bloodSac: ['skoll/blood', 'lorc/bloody-stash'],
  warPaint: ['lorc/warpaint', 'delapouite/paint-brush'],
  bonePlate: ['lorc/backbone-shell', 'delapouite/pelvis-bone'],
  torch: null,
  rations: ['lorc/sliced-bread', 'delapouite/bread-slice'],
  powderKeg: ['delapouite/barrel-leak', 'delapouite/barrel'],
  bombBag: ['delapouite/powder-bag', 'lorc/knapsack'],
  bombCache: ['sbed/ammo-box', 'delapouite/cargo-crate'],
  blastCharge: ['delapouite/dynamite'],
  siegeBlast: ['lorc/mine-explosion', 'delapouite/time-dynamite'],
  forge: ['lorc/anvil', 'lorc/anvil-impact'],
  pawnTicket: ['delapouite/ticket'],
  hunterFlask: ['delapouite/water-flask'],
  richBrew: ['lorc/fizzing-flask', 'lorc/bubbling-flask'],
  vow: ['delapouite/silenced', 'lorc/silence'],
};

// 需要额外翻转的图标：楼梯原图是向右上走的，竖直翻转后变成「向下走」
const FLIP_Y = new Set(['stairs']);

/* ── 极简 path 解析：只取坐标点，用于估算 bbox（忽略弧半径，避免污染） ── */
function pathBBox(d) {
  const parts = d.match(/[a-zA-Z][^a-zA-Z]*/g) || [];
  let x = 0, y = 0, sx = 0, sy = 0;
  const xs = [], ys = [];
  const push = (px, py) => { xs.push(px); ys.push(py); };
  for (const seg of parts) {
    const cmd = seg[0];
    const v = (seg.slice(1).match(/-?\d*\.?\d+(?:e-?\d+)?/gi) || []).map(Number);
    const rel = cmd === cmd.toLowerCase();
    switch (cmd.toUpperCase()) {
      case 'M': case 'L': case 'T':
        for (let i = 0; i + 1 < v.length; i += 2) {
          x = rel ? x + v[i] : v[i];
          y = rel ? y + v[i + 1] : v[i + 1];
          if (cmd.toUpperCase() === 'M' && i === 0) { sx = x; sy = y; }
          push(x, y);
        }
        break;
      case 'H':
        for (const n of v) { x = rel ? x + n : n; push(x, y); }
        break;
      case 'V':
        for (const n of v) { y = rel ? y + n : n; push(x, y); }
        break;
      case 'C':
        for (let i = 0; i + 5 < v.length; i += 6) {
          push(rel ? x + v[i] : v[i], rel ? y + v[i + 1] : v[i + 1]);
          push(rel ? x + v[i + 2] : v[i + 2], rel ? y + v[i + 3] : v[i + 3]);
          x = rel ? x + v[i + 4] : v[i + 4];
          y = rel ? y + v[i + 5] : v[i + 5];
          push(x, y);
        }
        break;
      case 'S': case 'Q':
        for (let i = 0; i + 3 < v.length; i += 4) {
          push(rel ? x + v[i] : v[i], rel ? y + v[i + 1] : v[i + 1]);
          x = rel ? x + v[i + 2] : v[i + 2];
          y = rel ? y + v[i + 3] : v[i + 3];
          push(x, y);
        }
        break;
      case 'A':
        for (let i = 0; i + 6 < v.length; i += 7) {
          x = rel ? x + v[i + 5] : v[i + 5];
          y = rel ? y + v[i + 6] : v[i + 6];
          push(x, y);
        }
        break;
      case 'Z':
        x = sx; y = sy;
        break;
      default:
        break;
    }
  }
  if (!xs.length) return { x: 0, y: 0, w: 512, h: 512 };
  const minX = Math.max(0, Math.min(...xs));
  const minY = Math.max(0, Math.min(...ys));
  const maxX = Math.min(512, Math.max(...xs));
  const maxY = Math.min(512, Math.max(...ys));
  return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
}

async function loadIcon(key) {
  const file = join(GI_ROOT, key.replace('/', '\\') + '.svg');
  const raw = await readFile(file, 'utf8');
  const inner = raw.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>[\s\S]*$/, '');
  return inner
    .replace(/\sfill="#fff"/gi, ' fill="currentColor"')
    .replace(/\sfill="#ffffff"/gi, ' fill="currentColor"')
    .replace(/\sstyle="[^"]*"/gi, '')
    .trim();
}

function bboxOf(inner) {
  const ds = [...inner.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]);
  const boxes = ds.map(pathBBox);
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const r = Math.max(...boxes.map((b) => b.x + b.w));
  const b = Math.max(...boxes.map((b) => b.y + b.h));
  return { x, y, w: r - x, h: b - y };
}

function toSymbol(id, inner) {
  const bb = bboxOf(inner);
  const s = Math.min(1.16, Math.max(0.68, TARGET / Math.max(bb.w, bb.h)));
  const cx = bb.x + bb.w / 2;
  const cy = bb.y + bb.h / 2;
  const sy = FLIP_Y.has(id) ? -s : s;
  const t = `translate(256 256) scale(${s.toFixed(4)} ${sy.toFixed(4)}) translate(${(-cx).toFixed(2)} ${(-cy).toFixed(2)})`;
  return { svg: `<symbol id="i-${id}" viewBox="0 0 512 512"><g transform="${t}">${inner}</g></symbol>`, scale: s, bb };
}

const html = await readFile(INDEX, 'utf8');
// 旧图标取自首次改造前的快照，跑多少次都能对比
let pristine = html;
try { pristine = await readFile(join(ROOT, 'tools', '.index.html.orig'), 'utf8'); } catch { /* 首次运行没有快照 */ }
const oldSymbols = new Map();
for (const m of pristine.matchAll(/<symbol id="i-([a-z-]+)" viewBox="0 0 32 32">[\s\S]*?<\/symbol>/g)) {
  oldSymbols.set(m[1], m[0]);
}

let out = pristine;
const report = [];
for (const [id, key] of Object.entries(MAP)) {
  if (!oldSymbols.has(id)) { console.warn(`! 快照里没有 i-${id}，跳过`); continue; }
  const inner = await loadIcon(key);
  const sym = toSymbol(id, inner);
  const live = new RegExp(`<symbol id="i-${id}" viewBox="[^"]*">[\\s\\S]*?</symbol>`);
  if (!live.test(out)) { console.warn(`! index.html 里找不到 i-${id}，跳过`); continue; }
  out = out.replace(live, sym.svg);
  report.push({ id, key, scale: +sym.scale.toFixed(3), bbox: [Math.round(sym.bb.x), Math.round(sym.bb.y), Math.round(sym.bb.w), Math.round(sym.bb.h)] });
}

const newSymbols = new Map();
for (const [id, key] of Object.entries(MAP)) {
  if (!oldSymbols.has(id)) continue;
  newSymbols.set(id, toSymbol(id, await loadIcon(key)).svg);
}

/* ── 遗物图标：独立 symbol（id = rl-<遗物id>），并回写 game.js 的 icon 字段 ── */
const relicSymbols = new Map();
const relicReport = [];
for (const [relicId, cands] of Object.entries(RELIC_MAP)) {
  if (!cands) { relicReport.push({ relicId, key: '(沿用现有)', id: '-' }); continue; }
  let key = null, inner = null;
  for (const c of cands) {
    try { inner = await loadIcon(c); key = c; break; } catch { /* 不存在就试下一个 */ }
  }
  if (!key) { console.warn(`! 遗物 ${relicId} 找不到可用图标`); continue; }
  const id = `rl-${relicId}`;
  relicSymbols.set(id, toSymbol(id, inner).svg);
  relicReport.push({ relicId, key, id });
}
out = out.replace('</defs>', [...relicSymbols.values()].join('') + '</defs>');

// game.js 里遗物的 icon 指向新 symbol，id 不变则不动
const GAME = join(ROOT, 'public', 'src', 'game.js');
const gameSrc = await readFile(GAME, 'utf8');
let gameNext = gameSrc;
for (const relicId of Object.keys(RELIC_MAP)) {
  if (!RELIC_MAP[relicId]) continue;
  const re = new RegExp(`(\\{ id: '${relicId}', icon: ')[^']+(')`);
  if (!re.test(gameNext)) { console.warn(`! game.js 里找不到遗物 ${relicId}`); continue; }
  gameNext = gameNext.replace(re, `$1rl-${relicId}$2`);
}

/* ── 预览页：旧 vs 新 并排 + 遗物一览 + 真实棋盘 ── */
function buildPreview() {
  const rows = [...newSymbols.keys()].map((id) => {
    const oldSym = oldSymbols.get(id).replace(`id="i-${id}"`, `id="o-${id}"`);
    const cell = (href, color) =>
      `<span class="pv-tile" style="--tile:44px"><svg class="ic" style="color:${color}"><use href="${href}"/></svg></span>`;
    return `<div class="pv-row"><code>${id}</code>${cell(`#o-${id}`, '#b9a9c6')}${cell(`#i-${id}`, '#e6dcff')}</div>`;
  }).join('\n');

  const ids = [...newSymbols.keys()];
  const board = ids.slice(0, 49).map((id, i) =>
    `<span class="pv-tile" style="--tile:44px"><svg class="ic" style="color:${['#ff8098', '#ffd54a', '#c9a3ff', '#8bff63', '#5fe3ff'][i % 5]}"><use href="#i-${id}"/></svg></span>`).join('');

  const relicCells = relicReport.map((r) => {
    const href = r.id === '-' ? '' : `<use href="#i-${r.id}"/>`;
    return `<div class="pv-relic"><span class="pv-tile" style="--tile:44px"><svg class="ic" style="color:#e6dcff">${href}</svg></span><code>${r.relicId}</code></div>`;
  }).join('');

  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>图标对比 · 旧 / 新</title>
<style>
:root{color-scheme:dark}
body{margin:0;padding:18px;background:#0b0710;color:#d9cde8;font:13px/1.6 "PingFang SC","Microsoft YaHei",sans-serif}
h1{font-size:15px;letter-spacing:.1em;color:#ffab2e;margin:0 0 4px}
p.note{margin:0 0 16px;color:#8f81a3;font-size:12px}
.pv-row{display:flex;align-items:center;gap:10px;padding:3px 0;border-bottom:1px solid rgba(255,255,255,.05)}
.pv-row code{width:92px;color:#8f81a3;font-size:11px}
.pv-tile{width:var(--tile);height:var(--tile);border-radius:8px;display:grid;place-items:center;
  background:linear-gradient(158deg,#4a3457,#33233e 46%,#241830);border:1px solid rgba(0,0,0,.6)}
.pv-tile .ic{width:calc(var(--tile)*.66);height:calc(var(--tile)*.66)}
.pv-board{display:grid;grid-template-columns:repeat(7,44px);gap:4px;margin-top:14px}
.pv-relics{display:grid;grid-template-columns:repeat(auto-fill,72px);gap:8px;margin-top:12px}
.pv-relic{display:flex;flex-direction:column;align-items:center;gap:3px}
.pv-relic code{font-size:9px;color:#8f81a3;text-align:center;word-break:break-all}
.pv-wrap{max-width:740px}
</style></head><body><div class="pv-wrap">
<h1>图标替换预览</h1>
<p class="note">左＝原来的手绘 32px 图标，右＝game-icons.net（已按光学校准缩放到 512 画布）。单位都是真实的 44px 格子。</p>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">${[...oldSymbols.values()].map((s) => s.replace(/id="i-([a-z-]+)"/, 'id="o-$1"')).join('')}${[...newSymbols.values()].join('')}${[...relicSymbols.values()].join('')}</svg>
${rows}
<h1 style="margin-top:22px">遗物图标（${relicSymbols.size} 个）</h1>
<p class="note">每个遗物一个独立符号：id 为 rl-&lt;遗物id&gt;，game.js 的 icon 字段已同步。</p>
<div class="pv-relics">${relicCells}</div>
<h1 style="margin-top:22px">放在棋盘里是什么感觉</h1>
<div class="pv-board">${board}</div>
</div></body></html>`;
}

console.table(report);
console.table(relicReport);
console.log(`replaced ${report.length} / ${oldSymbols.size} symbols, relic icons ${relicSymbols.size}`);

if (!DRY) {
  await writeFile(PREVIEW, buildPreview(), 'utf8');
  console.log('preview → tools/icon-preview.html');
  await writeFile(INDEX, out, 'utf8');
  if (gameNext !== gameSrc) { await writeFile(GAME, gameNext, 'utf8'); console.log('game.js 遗物图标已更新'); }
  await mkdir(join(ROOT, 'tools'), { recursive: true });
  await writeFile(join(ROOT, 'tools', 'icon-report.json'), JSON.stringify({ base: report, relic: relicReport }, null, 2), 'utf8');
  console.log('index.html 已更新');
}
