import type { GameState, SpiralLayout, Tile } from './types.js';

type SpiralBoard = Pick<GameState, 'rift' | 'tiles'>;
const compileLayout = (layout: readonly string[]) => {
  const size = { cols: layout[0].length, rows: layout.length };
  const sections = [...layout.join('')].map(c => c === '.' ? -1 : c.charCodeAt(0) - 'A'.charCodeAt(0));
  const edges = Array.from({ length: Math.max(...sections) }, () => [] as number[]);
  for (const [i, section] of sections.entries()) {
    if (section < 0 || section >= edges.length) continue;
    const { cols } = size;
    const x = i % cols;
    if (sections[i - cols] === section + 1 || sections[i + cols] === section + 1 ||
        (x > 0 && sections[i - 1] === section + 1) || (x < cols - 1 && sections[i + 1] === section + 1)) {
      edges[section].push(i);
    }
  }
  return { size, sections, edges };
};

// 漩涡：三格等宽的直道绕成方形螺旋，隔一格留空，仅在中央房间留一道门。
const vortex = {
  ...compileLayout([
    'BBBBBBBBBBBBBBBBBBB',
    'BBBBBBBBBBBBBBBBBBB',
    'BBBBBBBBBBBBBBBBBBB',
    'CCC.............AAA',
    'CCC.FFFFFFFFFFF.AAA',
    'CCC.FFFFFFFFFFF.AAA',
    'CCC.FFFFFFFFFFF.AAA',
    'CCC.GGG.....EEE.AAA',
    'CCC.GGG.....EEE.AAA',
    'CCC.GGG..JJ.EEE.AAA',
    'CCC.GGG..JJ.EEE.AAA',
    'CCC.GGG..I..EEE.AAA',
    'CCC.GGGHHHH.EEE.AAA',
    'CCC.GGGHHHH.EEE.AAA',
    'CCC.GGGHHHH.EEE.AAA',
    'CCC.........EEE.AAA',
    'CCCDDDDDDDDDDDD.AAA',
    'CCCDDDDDDDDDDDD.AAA',
    'CCCDDDDDDDDDDDD.AAA',
  ]),
  entry: [359, 360],
  exit: 9 * 19 + 9,
  chest: 9 * 19 + 10,
  traps: [
    new Set([0, 47, 89, 106, 113, 122, 137, 139, 172, 183, 196, 206, 207, 211, 215, 227, 263, 285, 323, 358]),
    new Set([8, 19, 41, 51, 59, 95, 112, 123, 133, 154, 195, 196, 204, 208, 209, 227, 265, 303, 312, 344, 358]),
  ],
  monsters: [
    [74, 90, 130, 171, 235, 282, 308, 348],
    [12, 53, 80, 92, 114, 147, 187, 236, 307],
  ],
};

// 保留旧版地形供已进入的档案继续。
const wideRows = [
    'DDDDDDDDDCCCCCCCCCC',
    'DDDDDDDDDCCCCCCCCCC',
    'DD...............BB',
    'DD.JJJJJJIIIIIII.BB',
    'DD.JJJJJJIIIIIII.BB',
    'DD.JJ........HHH.BB',
    'DD.JJ.OONNNN..HH.BB',
    'DD.JJ.OONNNNN.HH.BB',
    'DD.KK.OO....N.HH.BB',
    'DD.KK.OO.PP.N.HH.BB',
    'EE.KK.OO.PP.N.HH.BB',
    'EE.KK.PPPP..M.GG.BB',
    'EE.KK.PPPP.MM.GG.BB',
    'EE.KK......MM.GG.AA',
    'EE.LLLLLLMMMM.GG.AA',
    'EE.LLLLLLMMMM.GG.AA',
    'EE............FF.AA',
    'EEEEEEFFFFFFFFFF.AA',
    'EEEEEEFFFFFFFFFF.AA',
];
const wide = {
  ...compileLayout(wideRows),
  entry: [359, 360],
  exit: 9 * 19 + 9,
  chest: 9 * 19 + 10,
  traps: [
    new Set([0, 1, 18, 20, 35, 60, 61, 91, 108, 120, 158, 234, 258, 271, 288, 297, 325]),
    new Set([0, 18, 19, 35, 39, 60, 71, 91, 99, 110, 121, 218, 237, 258, 288, 290, 325]),
  ],
};

// 从右下入口沿外圈逆时针走，再绕内圈进入中心。两圈之间始终留出空隙。
// 字母只是雾段顺序，不决定砖内是否有陷阱，也不改变八邻计数。
const square = {
  ...compileLayout([
    'DDDDDDCCCCCCC',
    'DDDDDDCCCCCCC',
    'DD........BBB',
    'DD.IIHHHH..BB',
    'DD.IIHHHHH.BB',
    'EE.II...HH.BB',
    'EE.II.J.HH.BB',
    'EE.II.J.HH.BB',
    'EE.JJJJ.GG.AA',
    'EE.JJJJ.GG.AA',
    'EE......GG.AA',
    'FFFFFFGGGG.AA',
    'FFFFFFGGGG.AA',
  ]),
  entry: [167, 168],
  exit: 84,
  chest: 108,
  // 第一处转角开一格宽的观察口：两种布雷都有危险蓝边，但均可从读数推出另一侧。
  traps: [
    new Set([0, 1, 25, 36, 42, 61, 68, 120, 138, 145, 156, 165]),
    new Set([0, 11, 25, 27, 38, 43, 61, 110, 123, 138, 156, 158]),
  ],
};

// 旧档若正停在第一版回廊，沿原棋盘走完即可；下次进入才使用方形螺旋。
const legacy = {
  ...compileLayout([
    'AAABBBCCC',
    'AAABBBCCC',
    '......CCC',
    '.GGG..CCC',
    '.GGGHH.DD',
    '.GG.HH.DD',
    '.FF...DDD',
    '.FF....EE',
    '.FF....EE',
    '.FFFFEEEE',
    '.FFFFEEEE',
  ]),
  entry: [0, 9],
  exit: 49,
  chest: 41,
  traps: [
    new Set([26, 35, 38, 44, 62, 71, 87, 92]),
    new Set([8, 28, 34, 37, 50, 61, 70, 89]),
  ],
};

// 新布雷在原地形上加压；旧存档继续使用进入时的布雷与散雾规则。
const frontierHazards = [
  { traps: [80, 236, 289], mobs: [17, 72, 90, 125, 139, 235, 278, 319] },
  { traps: [120, 235, 289, 297], mobs: [17, 72, 79, 109, 125, 140, 234, 278, 318] },
];
// 两处侧龛让两列读数不再永远相同；收窄邻圈的对应位置，保留实体隔断。
const clueRows = wideRows.map((row, y) => [...row].map((tile, x) => {
  if (x === 15 && (y >= 6 && y <= 8 || y >= 17)) return '.';
  if (x === 16 && y === 7) return 'B';
  if (x === 16 && y === 18) return 'A';
  return tile;
}).join(''));
const clueLayout = { ...wide, ...compileLayout(clueRows) };
const relocatedHazards = [
  { trapFrom: 108, mobFrom: 235 },
  { trapFrom: 110, mobFrom: 109 },
];
function makeFrontierNeighbors(layout: ReturnType<typeof compileLayout>) {
  const { cols: frontierCols, rows: frontierRows } = layout.size;
  return layout.sections.map((section, i) => {
    const neighbors: number[] = [];
    if (section < 0) return neighbors;
    const x = i % frontierCols, y = Math.floor(i / frontierCols);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      if (x + dx < 0 || x + dx >= frontierCols || y + dy < 0 || y + dy >= frontierRows) continue;
      const j = i + dy * frontierCols + dx;
      if (layout.sections[j] < 0) continue;
      // 正常八邻，斜角之间至少有一侧是通道；不能跨越两个都空缺的夹角。
      if (dx && dy && layout.sections[i + dx] < 0 && layout.sections[i + dy * frontierCols] < 0) continue;
      neighbors.push(j);
    }
    return neighbors;
  });
}
const wideNeighbors = makeFrontierNeighbors(wide);
const clueNeighbors = makeFrontierNeighbors(clueLayout);
const vortexNeighbors = makeFrontierNeighbors(vortex);

const layoutFor = (s: { rift?: { spiralLayout?: SpiralLayout } | null }) => {
  const layout = s.rift?.spiralLayout;
  if (layout === 'vortex') return vortex;
  if (layout === 'frontier-clues') return clueLayout;
  return layout === 'wide' || layout === 'frontier' ? wide : layout === 'square' ? square : legacy;
};
export const isSpiralFrontier = (s: Pick<GameState, 'rift'>) =>
  s.rift?.room === 'spiral' && (s.rift.spiralLayout === 'vortex' || s.rift.spiralLayout === 'frontier' || s.rift.spiralLayout === 'frontier-clues');
export const spiralFrontierNeighbors = (s: Pick<GameState, 'rift'>, i: number): readonly number[] => {
  const layout = s.rift?.spiralLayout;
  return (layout === 'vortex' ? vortexNeighbors : layout === 'frontier-clues' ? clueNeighbors : wideNeighbors)[i] ?? [];
};
export const spiralSize = (s: Parameters<typeof layoutFor>[0]) => layoutFor(s).size;

export function buildSpiral(s: SpiralBoard & Pick<GameState, 'seed'>) {
  const layout = layoutFor(s);
  const variant = (s.seed >>> 0) % layout.traps.length;
  const newVortex = layout === vortex;
  const extra = isSpiralFrontier(s) && !newVortex ? frontierHazards[variant] : null;
  const traps = new Set([...layout.traps[variant], ...(extra?.traps ?? [])]);
  const monsters = new Set(newVortex ? vortex.monsters[variant] : extra?.mobs ?? []);
  if (s.rift?.spiralLayout === 'frontier-clues') {
    const { trapFrom, mobFrom } = relocatedHazards[variant];
    traps.delete(trapFrom); traps.add(358);
    monsters.delete(mobFrom); monsters.add(149);
  }
  const mobs: Tile[] = [];
  for (const tile of s.tiles) {
    if (layout.sections[tile.i] === -1) tile.kind = 'void';
    else if (traps.has(tile.i)) tile.kind = 'trap';
    else if (monsters.has(tile.i)) { tile.kind = 'monster'; mobs.push(tile); }
    else if (tile.i === layout.exit) tile.kind = 'riftExit';
    else if (tile.i === layout.chest) { tile.kind = 'chest'; tile.chest = { type: 'relic' }; }
    else if (layout.entry.includes(tile.i)) tile.revealed = true;
  }
  return mobs;
}

/** 只有紧贴下一段的已揭格才能开路；斜角及隔空相邻不算边缘。 */
export function spiralStage(s: SpiralBoard) {
  const { edges } = layoutFor(s);
  let stage = 0;
  while (edges[stage]?.some(i => s.tiles[i].revealed)) stage++;
  return stage;
}

export function spiralTileState(s: SpiralBoard, i: number): 'void' | 'fog' | 'edge' | null {
  if (s.rift?.room !== 'spiral') return null;
  const { sections, edges } = layoutFor(s);
  const section = sections[i];
  if (section == null || section < 0) return 'void';
  if (isSpiralFrontier(s)) {
    if (s.tiles[i].revealed) return null;
    return spiralFrontierNeighbors(s, i).some(j => s.tiles[j].revealed) ? 'edge' : 'fog';
  }
  const stage = s.rift.fogStage ?? 0;
  if (section > stage) return 'fog';
  return section === stage && edges[stage]?.includes(i) ? 'edge' : null;
}

export function isReachableTile(s: SpiralBoard, i: number) {
  const view = spiralTileState(s, i);
  return view !== 'fog' && view !== 'void';
}
