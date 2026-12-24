import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../public/src/game.js';
import { resolveEndingOffer } from './simulate.mjs';
import { survey } from '../tools/simulate-master.mjs';
import { buildSpiral } from '../public/src/game/spiral.js';
import { boundMapView, zoomMapAt } from '../public/src/mapCamera.js';

const find = (s, kind) => s.tiles.filter((t) => t.kind === kind);
// 商店价格统一取整到 5，折扣后的期望值也照此换算
const r5 = (n) => Math.max(5, Math.round(n / 5) * 5);
const firstHidden = (s) => s.tiles.find((t) => !t.revealed).i;
const hero = (o) => Object.assign(G.createRun('normal', 1).player, o);
// 宝箱现在只由精英/关底 Boss、寻宝铃、探险家发现产生；测试里按需手工放一只
function putChest(s, i) {
  const t = s.tiles[i];
  t.kind = 'chest';
  t.chest = { type: 'relic' };
  t.used = false;
  G.recalc(s);
  return t;
}

function fresh(diff = 'normal', seed = 7) {
  const s = G.createRun(diff, seed);
  G.tapTile(s, 30); // 触发棋盘生成（首点安全）
  return s;
}

function startRift(room, seed = 4261) {
  const s = fresh('normal', seed);
  const t = s.tiles.find(x => x.kind === 'empty');
  t.kind = 'rift'; t.revealed = true;
  s.riftSeen = G.RIFT_ROOMS.filter(id => id !== room);
  assert.ok(G.enterRift(s, t.i).some(e => e.type === 'riftTravel'));
  assert.equal(s.rift.room, room);
  return { s, portal: t };
}

test('漩涡：空隙和迷雾不能直接翻开、插旗、轰炸或探查', () => {
  const { s } = startRift('spiral');
  assert.deepEqual(G.boardSizeOf(s), { cols: 19, rows: 19 });
  const gap = find(s, 'void')[0];
  const exit = find(s, 'riftExit')[0];
  const playable = i => G.isReachableTile(s, i);
  assert.equal(exit.i, 9 * 19 + 9);
  const center = [exit.i, exit.i + 1, exit.i + 19, exit.i + 20];
  assert.deepEqual(center.map(i => s.tiles[i].kind), ['riftExit', 'chest', 'empty', 'empty']);
  assert.ok(center.every(i => G.spiralTileState(s, i) === 'fog'));
  assert.deepEqual(s.tiles.filter(t => t.revealed).map(t => t.i), [359,360], '入口在右下角');
  assert.deepEqual(s.tiles.filter(t => G.spiralTileState(s, t.i) === 'edge').map(t => t.i), [339,340,341,358], '只开入口读数旁的雾边格');
  assert.equal(G.spiralTileState(s, gap.i), 'void');
  assert.equal(G.spiralTileState(s, exit.i), 'fog');
  assert.equal(G.riftExitReady(s), false);
  assert.equal(G.boardSolved(s), false);
  const { turns } = s.stats;
  G.tapTile(s, gap.i);
  assert.ok(G.tapTile(s, exit.i).some(e => e.type === 'fogBlocked'));
  assert.ok(G.toggleFlag(s, exit.i).some(e => e.type === 'fogBlocked'));
  assert.equal(s.flags, 0);
  s.player.bombs = s.player.scrolls = 2;
  for (const mode of ['bomb', 'scroll']) {
    G.setMode(s, mode);
    G.tapTile(s, gap.i);
    assert.ok(G.tapTile(s, exit.i).some(e => e.type === 'fogBlocked'));
  }
  assert.equal(s.player.bombs, 2);
  assert.equal(s.player.scrolls, 2);
  assert.equal(s.stats.turns, turns);
  assert.ok(!exit.revealed && !gap.revealed);
  const edge = s.tiles.find(t => G.spiralTileState(s, t.i) === 'edge');
  const next = G.neighbors(edge.i, G.boardSizeOf(s)).find(i => G.spiralTileState(s, i) === 'fog');
  assert.ok(G.toggleFlag(s, edge.i).some(e => e.type === 'flag'));
  assert.equal(playable(next), false, '只标记边缘不会驱散');
  assert.ok(G.tapTile(s, edge.i).some(e => e.type === 'fogLift'));
  assert.equal(s.player.scrolls, 1);
  assert.equal(playable(next), true);
  assert.equal(s.tiles[next].revealed, false, '同一张卷轴不翻开刚散雾的新段');
  assert.equal(playable(exit.i), false, '中央仍然不可达');
  assert.equal(G.spiralTileState(s, 10 * 19 + 18), 'fog', '更远的同一段走廊仍是雾，不能整段开启');
});

test('漩涡：零格最多额外揭开四砖，不能整圈连锁', () => {
  const { s } = startRift('spiral');
  const before = s.tiles.filter(t => t.revealed).length;
  const action = G.tapTile(s, 341);
  assert.ok(action.some(e => e.type === 'fogLift'));
  assert.ok(s.tiles[341].revealed);
  const revealed = s.tiles.filter(t => t.revealed).length - before;
  assert.ok(revealed > 1 && revealed <= 5, '只顺带揭开四块以内的安全砖');
  assert.equal(G.spiralTileState(s, 37), 'fog', '外圈远处仍不可翻');
});

test('漩涡：两种布雷均可无伤推到中央，读档不跳段，离开回原层', () => {
  for (const seed of [4261, 4262]) {
    let { s } = startRift('spiral', seed);
    const floor = s.floor;
    const mainBefore = s.rift.home.tiles;
    const startHp = s.player.hp;
    assert.deepEqual([find(s, 'monster').length, find(s, 'trap').length], seed === 4261 ? [9,21] : [8,20]);
    assert.equal(find(s, 'bomb').length, 0, '不把增加危险误做成投放炸弹');
    assert.ok(find(s, 'monster').every(t => t.mob?.hp > 0));
    assert.deepEqual([s.tiles[359].n, s.tiles[360].n], [1,0], '入口直接给出一对能联立的读数');
    const opening = survey(s);
    assert.ok(opening.safe.has(340) && opening.safe.has(341), '两个向前的格都能由 0 推出');
    assert.ok(!opening.safe.has(358), '两条读数不能把侧边的危险误认作安全');
    assert.ok(find(s, 'monster').some(t => t.i % 19 >= 16 && t.i >= 19 * 4 && t.i < 19 * 15), '直道中段也有危险');
    s.player.scrolls = s.player.bombs = s.player.potions = 0;
    let sawTrappedEdge = false, sawMonsterEdge = false, moves = 0, nonZeroMoves = 0;
    while (!G.riftExitReady(s) || !find(s, 'chest')[0].revealed) {
      assert.ok(moves++ < 130, '不要在雾边循环或停止');
      sawTrappedEdge ||= find(s, 'trap').some(t => G.spiralTileState(s, t.i) === 'edge');
      sawMonsterEdge ||= find(s, 'monster').some(t => G.spiralTileState(s, t.i) === 'edge');
      const info = survey(s);
      const choices = [...info.safe].filter(j => G.isReachableTile(s, j) && !info.threat.has(j));
      const i = choices[0];
      assert.notEqual(i, undefined, '原型的必经路不要求盲猜');
      if (!choices.some(j => G.neighbors(j, G.boardSizeOf(s)).some(k => s.tiles[k].revealed && s.tiles[k].n === 0))) nonZeroMoves++;
      G.tapTile(s, i);
      if (moves === 20) {
        const frontier = s.tiles.filter(t => G.spiralTileState(s, t.i) === 'edge').map(t => t.i);
        const saved = JSON.parse(G.serialize(s));
        saved.rift.fogStage = 99;
        s = G.deserialize(JSON.stringify(saved));
        assert.deepEqual(s.tiles.filter(t => G.spiralTileState(s, t.i) === 'edge').map(t => t.i), frontier);
        assert.equal(G.spiralTileState(s, find(s, 'riftExit')[0].i), 'fog');
      }
    }
    assert.ok(sawTrappedEdge && sawMonsterEdge, '发亮的雾边既可能有陷阱，也可能有怪物');
    assert.ok(nonZeroMoves >= 28, '推进不只是连点零格');
    assert.equal(s.stats.kills, 0, '能用推理避开战斗');
    assert.equal(s.player.hp, startHp);
    const [reward] = find(s, 'chest');
    assert.ok(G.tapTile(s, reward.i).some(e => e.type === 'relicOffer'));
    G.chooseRelic(s, s.relicChoices[0]);
    assert.ok(G.tapTile(s, find(s, 'riftExit')[0].i).some(e => e.type === 'riftTravel'));
    assert.equal(s.rift, null);
    assert.equal(s.floor, floor);
    assert.deepEqual(s.tiles, mainBefore);
  }
});

test('漩涡：两圈直道等宽、保持隔断，中央保留四格房间', () => {
  const { s } = startRift('spiral');
  assert.equal(G.riftName('spiral'), '漩涡');
  const open = (x, y) => s.tiles[y * 19 + x].kind !== 'void';
  for (let y = 3; y <= 18; y++) {
    assert.deepEqual([15,16,17,18].map(x => open(x,y)), [false,true,true,true]);
    assert.deepEqual([0,1,2].map(x => open(x,y)), [true,true,true]);
  }
  for (let y = 7; y <= 14; y++) {
    assert.deepEqual([3,4,5,6].map(x => open(x,y)), [false,true,true,true]);
    assert.deepEqual([11,12,13,14].map(x => open(x,y)), [false,true,true,true]);
  }
  for (const y of [9,10]) assert.deepEqual([7,8,9,10,11].map(x => open(x,y)), [false,false,true,true,false]);
});

test('地图相机：缩放围绕指针，拖动限制在有效视窗，回到全图时归中', () => {
  const view = zoomMapAt({ x: -20, y: 10, scale: 1.5 }, 3, { x: 75, y: -30 });
  assert.deepEqual(view, { x: -115, y: 50, scale: 3 });
  assert.equal((75 - view.x) / view.scale, (75 + 20) / 1.5);
  assert.equal((-30 - view.y) / view.scale, (-30 - 10) / 1.5);
  const viewport = { width: 360, height: 440 }, board = { width: 340, height: 340 };
  assert.deepEqual(boundMapView({ x: 900, y: -900, scale: 2 }, viewport, board), { x: 160, y: -120, scale: 2 });
  assert.deepEqual(boundMapView(zoomMapAt(view, 0, { x: 140, y: 120 }), viewport, board), { x: 0, y: 0, scale: 1 });
  assert.equal(zoomMapAt(view, 100, { x: 0, y: 0 }).scale, 3.5);
});

test('漩涡：旧版 13×13 回廊仍可读档，不被强换成 19×19', () => {
  let { s } = startRift('spiral');
  s.rift.spiralLayout = 'square';
  s.tiles = s.tiles.slice(0, 169).map((t, i) => ({ ...t, i, kind: 'empty', revealed: false, chest: null }));
  buildSpiral(s);
  G.recalc(s);
  assert.ok(G.tapTile(s, 154).some(e => e.type === 'fogLift'));
  s = G.deserialize(G.serialize(s));
  assert.deepEqual(G.boardSizeOf(s), { cols: 13, rows: 13 });
  assert.equal(s.rift.fogStage, 1);
  assert.equal(find(s, 'riftExit')[0].i, 84);
});

test('漩涡：旧版 9×11 回廊存档可继续，不被强换成新版地图', () => {
  let { s } = startRift('spiral');
  delete s.rift.spiralLayout;
  s.tiles = s.tiles.slice(0, 99).map((t, i) => ({ ...t, i, kind: 'empty', revealed: false, chest: null }));
  buildSpiral(s);
  G.recalc(s);
  assert.ok(G.tapTile(s, 2).some(e => e.type === 'fogLift'));
  s = G.deserialize(G.serialize(s));
  assert.deepEqual(G.boardSizeOf(s), { cols: 9, rows: 11 });
  assert.equal(s.rift.fogStage, 1);
  assert.equal(find(s, 'riftExit')[0].i, 49);
  assert.ok(G.isReachableTile(s, 3));
  assert.ok(!G.isReachableTile(s, 49));
});

test('区域按主题引入怪物状态：首章无毒火，沼泽有毒，地狱有着火，墓园有复活', () => {
  const mobsAt = (floor, theme = null) => {
    const s = G.createRun('normal', 918);
    s.floor = floor;
    if (theme) s.actThemes[G.actOf(floor)] = theme;
    G.buildFloor(s);
    G.ensureBoard(s, 30);
    return s.tiles.flatMap(t => t.mob ? [t.mob] : []);
  };
  for (let f = 1; f <= 10; f++) {
    const mobs = mobsAt(f);
    assert.ok(mobs.length);
    assert.ok(mobs.every(m => !m.poison && !m.burn && !m.reviveHp));
  }
  const inferno = mobsAt(20, 'inferno');
  assert.ok(inferno.some(m => m.burn > 0));
  assert.ok(inferno.every(m => !m.poison && !m.reviveHp));
  const grave = mobsAt(29, 'grave');
  assert.ok(grave.length && grave.every(m => m.reviveHp > 0 && !m.poison && !m.burn));
  assert.ok(mobsAt(20, 'totem').every(m => !m.poison && !m.burn && !m.reviveHp));
  const { s } = startRift('swamp');
  G.ensureBoard(s, 24);
  const swamp = find(s, 'monster');
  assert.ok(swamp.length && swamp.every(t => t.mob.poison > 0 && !t.mob.burn));
});

test('选职业和进入主线新楼层不再弹三选一，可直接翻格', () => {
  const s = G.createRun('normal',713);
  const chosen=G.chooseTalent(s,'healer');
  assert.ok(chosen.some(e=>e.type==='talentPick'));
  assert.ok(!chosen.some(e=>e.type==='masteryOffer'));
  assert.ok(G.tapTile(s,30).length);
  assert.ok(s.generated);
  s.stairsFound=true;s.hasKey=true;
  const down=G.tryDescend(s);
  assert.ok(down.some(e=>e.type==='descend'));
  assert.ok(!down.some(e=>e.type==='masteryOffer'));
  assert.ok(!Object.hasOwn(s,'floorBuildChoices'));
  assert.ok(G.tapTile(s,30).length);
  assert.ok(s.generated);
});

test('旧版存档丢弃未选择的楼层弹窗，保留已兑现能力、面板和背包', () => {
  const s=fresh('normal',601);
  const data=JSON.parse(G.serialize(s));
  data.floorBuildAt=1;data.floorBuildChoices=['stamina','fieldChemist','powder'];
  data.mastery={powder:2,edge:1,fieldChemist:4,salvage:1};
  data.player.atk+=1;data.player.antidotes=4;
  const load=G.deserialize(JSON.stringify(data));
  assert.ok(load);
  assert.ok(!Object.hasOwn(load,'floorBuildChoices'));
  assert.ok(!Object.hasOwn(load,'floorBuildAt'));
  assert.equal(G.bombBase(load),G.bombBase(s)+2);
  assert.equal(G.masteryRank(load,'salvage'),1);
  assert.equal(load.player.atk,s.player.atk+1);
  assert.equal(load.player.antidotes,4);
  assert.equal(G.masteryRank(load,'stamina'),0);
});

test('等价交换：同级替换收回仍随身的属性，废弃遗物不会重进奖池', () => {
  const s = fresh('normal', 988);
  const before = s.player.atk;
  grant(s, 'whetstone');
  const added = s.relicGrants.whetstone.atk;
  assert.ok(added > 0);
  const t = s.tiles.find(x => x.kind === 'empty');
  t.kind = 'exchange'; t.revealed = true;
  assert.equal(G.exchangeTier(s, ['whetstone']), 'common');
  assert.ok(G.exchangeRelics(s, t.i, ['whetstone', 'whetstone']).some(e => e.type === 'deny'));
  assert.equal(t.used, false);
  const out = G.exchangeRelics(s, t.i, ['whetstone']);
  const newId = out.find(e => e.type === 'relicGain').id;
  assert.notEqual(newId, 'whetstone');
  assert.equal(G.relicById(newId).rarity, 'common');
  assert.equal(s.player.atk, before + s.relicGrants[newId].atk);
  assert.ok(!G.relicPool(s).some(r => r.id === 'whetstone'));
  assert.deepEqual(G.exchangeRelics(s, t.i, [newId]), []);
  assert.deepEqual(G.deserialize(G.serialize(s)).tradedRelics, ['whetstone']);
});

test('等价交换：两件按较高品级升一档；最高品级不可升档且不会先扣遗物', () => {
  const s = fresh('normal', 25);
  const t = s.tiles.find(x => x.kind === 'empty');
  t.kind = 'exchange'; t.revealed = true;
  grant(s, 'whetstone'); grant(s, 'dragonWard');
  assert.equal(G.exchangeTier(s, ['whetstone', 'dragonWard']), 'epic');
  const out = G.exchangeRelics(s, t.i, ['whetstone', 'dragonWard']);
  const epic = out.find(e => e.type === 'relicGain').id;
  assert.equal(G.relicById(epic).rarity, 'epic');
  assert.equal(s.relics.length, 1);
  const another = s.tiles.find(x => x !== t && x.kind === 'empty');
  another.kind = 'exchange'; another.revealed = true;
  grant(s, 'ironStomach');
  const pre = s.relics.slice();
  G.exchangeRelics(s, another.i, [epic, 'ironStomach']);
  assert.deepEqual(s.relics, pre);
  assert.equal(another.used, false);
});

test('王国广场是 9×11 独立地图，可续档、过守卫进宝库，再还原主线棋盘', () => {
  const { s, portal } = startRift('plaza');
  const main = s.rift.home.tiles.map(t => [t.kind, t.revealed, t.n]);
  const floor = s.floor;
  assert.deepEqual(G.boardSizeOf(s), { cols: 9, rows: 11 });
  assert.equal(s.tiles.length, 99);
  assert.deepEqual(G.neighbors(98, G.boardSizeOf(s)).sort((a,b)=>a-b), [88,89,97]);
  G.tapTile(s, 49);
  assert.equal(find(s, 'trap').length, 18);
  assert.equal(find(s, 'boss')[0].mob.id, 'kingdomGuard');
  const loaded = G.deserialize(G.serialize(s));
  assert.ok(loaded);
  assert.deepEqual(G.boardSizeOf(loaded), { cols: 9, rows: 11 });
  const exit = find(loaded, 'riftExit')[0];
  assert.ok(G.tapTile(loaded, exit.i).some(e => e.type === 'deny'));
  const boss = find(loaded, 'boss')[0];
  loaded.player.atk = 1000;
  G.strike(loaded, boss.i);
  assert.ok(G.riftExitReady(loaded));
  G.tapTile(loaded, exit.i);
  assert.equal(loaded.rift.room, 'vault');
  G.tapTile(loaded, 15);
  const rewards = find(loaded, 'chest');
  assert.equal(rewards.length, 3);
  const bombs = loaded.player.bombs;
  G.tapTile(loaded, rewards.find(t => t.chest.type === 'vaultSupply').i);
  assert.equal(loaded.player.bombs, bombs + 2);
  assert.ok(rewards.every(t => t.used), '只许带走一份，另两座宝箱锁定');
  loaded.player.gold += 13;
  const gold = loaded.player.gold;
  G.tapTile(loaded, find(loaded, 'riftExit')[0].i);
  assert.equal(loaded.rift, null);
  assert.equal(loaded.floor, floor);
  assert.equal(loaded.player.gold, gold);
  assert.equal(loaded.tiles[portal.i].used, true);
  assert.deepEqual(loaded.tiles.map(t => [t.kind, t.revealed, t.n]), main);
});

test('探险家的额外宝箱不改变王国宝库的三选一', () => {
  const { s } = startRift('plaza', 1);
  G.tapTile(s, 49);
  s.player.atk = 1000;
  G.strike(s, find(s, 'boss')[0].i);
  G.tapTile(s, find(s, 'riftExit')[0].i);
  assert.equal(s.rift.room, 'vault');
  s.talent = 'treasureHunter';
  G.tapTile(s, 15); // 此种子原本会在宝库首格冒出第四只箱子。
  assert.deepEqual(find(s, 'chest').map(t => t.chest.type).sort(), ['vaultGold', 'vaultRelic', 'vaultSupply']);
});

test('绝望沼泽有效动作直接叠加既有中毒伤害，旗标和预演不叠加', () => {
  const { s } = startRift('swamp');
  Object.assign(s.player, { hp: 40, maxHp: 40, antidotes: 0 });
  const tick = events => events.filter(e=>e.type==='damage').map(e=>[e.source,e.amount]);
  assert.deepEqual(tick(G.tapTile(s,31)), [['poison',1]]);
  const boss = find(s,'boss')[0];
  const hidden = s.tiles.find(t=>!t.revealed);
  G.toggleFlag(s,hidden.i);
  G.tapTile(s,boss.i); // 揭示已知 Boss 的预演面板是免费查看。
  assert.deepEqual(s.player.poison, { turns: G.POISON_TURNS-1, dmg: 1 });
  assert.equal(s.player.hp,39);
  const t = s.tiles.find(t=>t.kind==='empty');
  t.revealed = true; t.kind = 'potion';
  assert.deepEqual(tick(G.tapTile(s,t.i)), [['poison',2]]);
  assert.deepEqual(tick(G.usePotion(s)), [['poison',3]], '喝药也算有效回合');
  assert.deepEqual(s.player.poison, { turns: G.POISON_TURNS-1, dmg: 3 });
  s.player.antidotes = 1;
  G.useAntidote(s);
  assert.equal(s.player.poison,null);
  assert.equal(s.player.antidotes,0);
  assert.ok(!Object.hasOwn(s.rift,'toxin'));
});

test('沼泽直接叠加到怪物施加的同一个中毒；预演一致，离开仍保留', () => {
  const { s } = startRift('swamp');
  Object.assign(s.player, { hp: 40, maxHp: 40, atk: 1000 });
  G.tapTile(s,31);
  s.player.poison = { turns: 5, dmg: 3 };
  const boss = find(s,'boss')[0];
  assert.equal(G.previewStrike(s,boss.i).statusDamage,4);
  assert.deepEqual(s.player.poison,{turns:5,dmg:3});
  const events = G.strike(s,boss.i);
  assert.deepEqual(events.filter(e=>e.type==='damage').map(e=>[e.source,e.amount]), [['poison',4]]);
  G.tapTile(s,find(s,'riftExit')[0].i);
  assert.equal(s.rift,null);
  assert.deepEqual(s.player.poison,{turns:G.POISON_TURNS-1,dmg:4});
});

test('沼泽沿用解毒剂自动抵消；旧档计数丢弃，已有中毒保留', () => {
  const { s } = startRift('swamp');
  s.player.antidotes = 2;
  assert.ok(!G.tapTile(s,31).some(e=>e.type==='damage'));
  const boss = find(s,'boss')[0];
  assert.equal(G.previewStrike(s,boss.i).statusDamage,0);
  assert.equal(s.player.antidotes,1);
  const t = s.tiles.find(t=>t.kind==='empty');
  t.revealed = true; t.kind = 'potion';
  assert.ok(!G.tapTile(s,t.i).some(e=>e.type==='damage'));
  assert.equal(s.player.antidotes,0);
  assert.equal(s.player.poison,null);
  const old = JSON.parse(G.serialize(s));
  old.rift.toxin = 99;
  old.player.poison = { turns: 7, dmg: 3 };
  const loaded = G.deserialize(JSON.stringify(old));
  assert.ok(loaded);
  assert.ok(!Object.hasOwn(loaded.rift, 'toxin'));
  assert.deepEqual(loaded.player.poison,old.player.poison);
});

test('沉钟回廊付不起时不扣资源，可选择一次换取物资，再原路离开', () => {
  const { s, portal } = startRift('reliquary');
  G.tapTile(s, 17);
  const choices = find(s, 'chest');
  assert.equal(choices.length, 3);
  assert.ok(choices.every(t=>t.revealed));
  assert.ok(G.riftExitReady(s));
  const gold = choices.find(t=>t.chest.type==='bellGold');
  const blood = choices.find(t=>t.chest.type==='bellBlood');
  const bomb = choices.find(t=>t.chest.type==='bellBomb');
  s.player.hp = 1;
  assert.ok(G.tapTile(s,blood.i).some(e=>e.type==='deny'));
  assert.equal(s.player.hp,1);
  s.player.gold = 0;
  const turns = s.stats.turns;
  assert.ok(G.tapTile(s,gold.i).some(e=>e.type==='deny'));
  assert.equal(s.stats.turns, turns);
  s.player.bombs = 1;
  const scrolls = s.player.scrolls;
  assert.ok(G.tapTile(s,bomb.i).some(e=>e.type==='riftOffering'));
  assert.equal(s.player.bombs, 0);
  assert.equal(s.player.scrolls, scrolls + 2);
  assert.ok(choices.every(t=>t.used));
  G.tapTile(s,find(s,'riftExit')[0].i);
  assert.equal(s.tiles[portal.i].kind,'empty');
});

test('熔炉倒计时随存档保留，最后一回合仍可取一箱，其它箱子熄灭后不能领', () => {
  const { s } = startRift('cinder');
  assert.ok(s.rift.timeLeft >= 7 && s.rift.timeLeft <= 9);
  G.tapTile(s, 17);
  const chest = find(s,'chest')[0];
  chest.revealed = true;
  s.rift.timeLeft = 1;
  const loaded = G.deserialize(G.serialize(s));
  assert.equal(loaded.rift.timeLeft, 1);
  G.toggleFlag(loaded,loaded.tiles.find(t=>!t.revealed).i);
  assert.equal(loaded.rift.timeLeft, 1);
  const events = G.tapTile(loaded,chest.i);
  assert.ok(events.some(e=>e.type==='loot'));
  assert.ok(events.some(e=>e.type==='riftCinderCold'));
  assert.equal(loaded.rift.timeLeft, 0);
  assert.equal(find(loaded,'chest').length, 1);
  assert.ok(G.riftExitReady(loaded));
  G.tapTile(loaded, find(loaded,'riftExit')[0].i);
  assert.equal(loaded.rift,null);
});

test('宝箱房先揭出宝箱，开箱才惊动宝箱怪；击败后才能领取遗物', () => {
  const { s } = startRift('treasure');
  G.ensureBoard(s, 17);
  const chest = find(s, 'chest').find(t => t.chest.type === 'relic');
  chest.mimic = true;
  G.tapTile(s, chest.i);
  assert.equal(chest.kind, 'chest');
  assert.equal(s.pendingCombat, -1);
  G.tapTile(s, chest.i);
  assert.equal(chest.mob.id, 'mimic');
  assert.equal(s.forcedCombat, chest.i);
  assert.equal(s.relicChoices, null);
  assert.ok(G.tapTile(s, find(s, 'riftExit')[0].i).some(e => e.type === 'deny'));
  s.player.atk = 1000;
  G.strike(s, chest.i);
  assert.equal(chest.kind, 'chest');
  G.tapTile(s, chest.i);
  assert.ok(s.relicChoices?.length);
});

test('首领一旦交手，即使关闭面板或续档也只能继续战斗，击败后解锁', () => {
  const s = atFloor(G.createRun('normal', 32), 10);
  const boss = find(s, 'boss')[0];
  Object.assign(s.player,{ hp: 40, maxHp: 40, atk: 2, def: 8 });
  G.tapTile(s, boss.i);
  assert.equal(G.bossFightIndex(s), -1, '预演尚可离开');
  const out = G.strike(s, boss.i);
  assert.ok(out.some(e => e.type === 'bossEngage'));
  assert.equal(G.bossFightIndex(s), boss.i);
  G.closePending(s);
  assert.equal(s.pendingCombat, boss.i);
  assert.deepEqual(G.tryDescend(s), []);
  assert.deepEqual(G.setMode(s, 'flag'), []);
  const other = s.tiles.find(t => !t.revealed);
  assert.ok(G.tapTile(s, other.i).some(e => e.type === 'deny'));
  assert.equal(other.revealed, false);
  const copy = G.deserialize(G.serialize(s));
  assert.equal(G.bossFightIndex(copy), boss.i);
  copy.player.atk = 1000;
  assert.ok(G.strike(copy, boss.i).some(e => e.type === 'bossDown'));
  assert.equal(G.bossFightIndex(copy), -1);
});

test('棋盘规格与首点安全', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = G.createRun('normal', seed);
    assert.equal(s.tiles.length, G.SIZE);
    assert.equal(s.generated, false);
    const safe = 30;
    G.tapTile(s, safe);
    assert.equal(s.generated, true);
    for (const j of [safe, ...G.neighbors(safe)]) {
      const t = s.tiles[j];
      assert.ok(!['monster', 'elite', 'trap', 'boss'].includes(t.kind), `首点安全区 ${j} 出现威胁 ${t.kind}`);
      assert.equal(t.revealed, true, `首点安全区 ${j} 未展开`);
    }
  }
});

test('每层实体数量符合规划，且阶梯/守卫/龙王存在', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let f = 1; f <= G.MAX_FLOOR; f++) {
      const s = G.createRun(diff, 100 + f);
      s.floor = f; G.buildFloor(s); G.ensureBoard(s, 30);
      const p = s.plan;
      assert.equal(find(s, 'monster').length, p.monsters);
      assert.equal(find(s, 'trap').length, p.traps);
      assert.equal(find(s, 'chest').length, p.chests);
      // 消耗品（药水/炸弹/卷轴）直接摆在地板上，总量等于 p.drops
      assert.equal(find(s, 'potion').length + find(s, 'bomb').length + find(s, 'scroll').length, p.drops);
      assert.equal(find(s, 'elite').length, p.elite);
      assert.equal(find(s, 'boss').length, p.boss);
      assert.equal(find(s, 'mini').length, p.mini);
      assert.equal(find(s, 'stairs').length, p.stairs);
      assert.equal(find(s, 'altar').length, p.altar);
      assert.equal(find(s, 'wall').length, p.walls);
      assert.equal(find(s, 'totemMagic').length, p.totemTypes.filter((k) => k === 'magic').length);
      assert.equal(find(s, 'totemDeath').length, p.totemTypes.filter((k) => k === 'death').length);
      assert.equal(find(s, 'totemSummon').length, p.totemTypes.filter((k) => k === 'summon').length);
      assert.equal(find(s, 'door').length, p.door ? 1 : 0);
      assert.ok(s.stairsIndex >= 0, '每层都应有下行阶梯（含龙王层）');
      assert.equal(p.stairs, 1);
      const bossFloor = G.isBossFloor(f);
      assert.equal(p.boss, bossFloor ? 1 : 0);
      assert.equal(p.elite, !bossFloor && f >= 2 ? 1 : 0);
      if (f >= 2 && !bossFloor) assert.equal(find(s, 'elite')[0].mob.elite, true);
      if (bossFloor) assert.equal(find(s, 'boss')[0].mob.boss, true);
      const occupied = s.tiles.filter((t) => t.kind !== 'empty').length;
      assert.equal(find(s, 'wheel').length, p.wheel ? 1 : 0);
      assert.equal(find(s, 'sacrifice').length, p.sacrifice ? 1 : 0);
      assert.equal(find(s, 'hut').length, p.hut ? 1 : 0);
      assert.equal(find(s, 'library').length, p.library ? 1 : 0);
      assert.equal(find(s, 'crack').length, p.crack ? 1 : 0);
      assert.equal(find(s, 'bossNode').length, f === 30 ? 1 : f === 40 ? 2 : 0);
      assert.equal(find(s, 'rift').length, Number(G.specialEventFloors(s.seed, 'rift').includes(f)));
      assert.equal(find(s, 'exchange').length, Number(G.specialEventFloors(s.seed, 'exchange').includes(f)));
      const specials = find(s, 'rift').length + find(s, 'exchange').length + find(s, 'bossNode').length + p.walls + p.totemTypes.length + (p.door ? 1 : 0) + (p.event ? 1 : 0)
        + (p.wheel ? 1 : 0) + (p.sacrifice ? 1 : 0) + (p.hut ? 1 : 0)
        + (p.library ? 1 : 0) + (p.crack ? 1 : 0);
      assert.equal(occupied, p.monsters + p.traps + p.chests + p.drops + p.elite + p.boss + p.mini + p.stairs + p.altar + specials);
      assert.ok(p.monsters <= 20, `第 ${f} 层怪物数量应封顶`);
      assert.ok(p.traps <= 6, `第 ${f} 层陷阱数量应封顶`);
      assert.ok(p.chests <= 8, `第 ${f} 层宝箱数量应封顶`);
    }
  }
});

test('乱流仅在指定区段出现 2–3 处，且与等价交换独立', () => {
  let third = 0;
  for (let seed = 0; seed < 4096; seed++) {
    const floors = G.specialEventFloors(seed, 'rift');
    assert.deepEqual(floors, G.specialEventFloors(seed, 'rift'));
    assert.ok(floors.length === 2 || floors.length === 3);
    assert.ok(floors[0] >= 11 && floors[0] <= 17);
    assert.ok(floors[1] >= 25 && floors[1] <= 29);
    if (floors.length === 3) {
      third++;
      assert.ok(floors[2] >= 42 && floors[2] <= 47);
    }
    assert.ok(floors.every((f, i) => !G.isBossFloor(f) && (!i || f - floors[i-1] >= 8)));
    assert.equal(G.specialEventFloors(seed, 'exchange').length, 4);
  }
  assert.ok(third >= 4096 * .22 && third <= 4096 * .28, '少数种子才有第三处乱流');
});

test('泛洪露出的宝箱与药水保持未拾取，点击后才收入行囊', () => {
  for (const seed of [1, 5, 7, 42, 99, 123, 2024]) {
    const s = G.createRun('normal', seed);
    G.tapTile(s, 31);
    for (const t of s.tiles) {
      if ((t.kind === 'chest' || t.kind === 'potion') && t.revealed) {
        assert.equal(t.used, false, `种子 ${seed} 的 ${t.kind} 被自动拾取了`);
      }
    }
    const chest = s.tiles.find((t) => t.kind === 'chest' && t.revealed && !t.used);
    if (!chest) continue;
    const b = { ...s.player };
    G.tapTile(s, chest.i);
    assert.equal(chest.used, true, '点击后宝箱应开启');
    const p = s.player;
    assert.ok(p.gold > b.gold || p.potions > b.potions || p.atk > b.atk || p.def > b.def || p.scrolls > b.scrolls || p.bombs > b.bombs, '点击宝箱应获得战利品');
    const after = { ...s.player };
    G.tapTile(s, chest.i);
    assert.deepEqual({ ...s.player }, after, '空宝箱不应重复掉落');
  }
});

test('直接点击的宝箱只揭示，必须再点一次才开启', () => {
  const s = G.createRun('normal', 33);
  G.ensureBoard(s, 0);
  const chest = putChest(s, s.tiles.find((t) => !t.revealed && t.kind === 'empty').i);
  G.tapTile(s, chest.i);
  assert.equal(chest.revealed, true);
  assert.equal(chest.used, false, '翻开只是看见宝箱，不等于开启');
  G.tapTile(s, chest.i);
  assert.equal(chest.used, true, '第二次点击才开启');
  assert.ok(Array.isArray(s.relicChoices) && s.relicChoices.length, '开箱进入遗物三选一');

  const s2 = G.createRun('normal', 33);
  G.ensureBoard(s2, 0);
  const target = putChest(s2, s2.tiles.find((t) => !t.revealed && t.kind === 'empty').i);
  G.setMode(s2, 'scroll');
  G.tapTile(s2, target.i);
  assert.equal(s2.tiles[target.i].revealed, true);
  assert.equal(s2.tiles[target.i].used, false, '卷轴不应自动开箱');
  G.tapTile(s2, target.i);
  assert.equal(s2.tiles[target.i].used, true);
  assert.ok(Array.isArray(s2.relicChoices) && s2.relicChoices.length, '手动开箱同样进三选一');
});

test('地面药水需点击拾取，标签区分未拾取与已拾取', () => {
  const s = G.createRun('normal', 12);
  G.ensureBoard(s, 0);
  const pot = find(s, 'potion')[0];
  G.setMode(s, 'scroll');
  G.tapTile(s, pot.i);
  assert.equal(pot.revealed, true);
  assert.equal(pot.used, false);
  assert.equal(G.tileLabel(pot), '治疗药水');
  const n = s.player.potions;
  G.tapTile(s, pot.i);
  assert.equal(pot.used, true);
  assert.equal(s.player.potions, n + 1);
  assert.ok(G.tileLabel(pot).startsWith('空地'), '拾取后变空地（可能带邻格危险数）');
  G.tapTile(s, pot.i);  assert.equal(s.player.potions, n + 1, '已拾取不应重复获得');
});

const hiddenAround = (s, i) => G.neighbors(i).filter((j) => {
  const u = s.tiles[j];
  return ['monster', 'elite', 'trap', 'boss'].includes(u.kind) && !u.revealed;
});

test('空宝箱仍给出邻雷数与危险标签，且可双击展开', () => {
  let chorded = 0;
  for (let seed = 1; seed <= 80 && chorded < 3; seed++) {
    const s = G.createRun('normal', seed);
    G.tapTile(s, 30);
    const spot = s.tiles.find((t) => t.kind === 'empty' && !t.revealed);
    if (!spot) continue;
    // 手工放一只宝箱：现在宝箱来自精英/Boss/探险家，不再按层刷
    const chest = putChest(s, spot.i);
    G.tapTile(s, chest.i);
    assert.equal(chest.revealed, true);
    G.tapTile(s, chest.i);
    assert.equal(chest.used, true, '翻开后还要点一次才开箱');
    G.closePending(s);
    s.relicChoices = null;
    assert.equal(chest.n, hiddenAround(s, chest.i).length, `空宝箱 ${chest.i} 邻雷数错误`);
    if (!chest.n) continue;
    assert.equal(G.tileLabel(chest), `空宝箱，危险 ${chest.n}`);

    const nb = G.neighbors(chest.i);
    const threats = hiddenAround(s, chest.i);
    const safe = nb.filter((j) => !s.tiles[j].revealed && !threats.includes(j));
    if (!safe.length) continue;
    for (const j of threats) G.toggleFlag(s, j);
    const before = s.tiles.filter((t) => t.revealed).length;
    const evs = G.tapTile(s, chest.i);
    assert.ok(evs.some((e) => e.type === 'chord'), '空宝箱格应支持双击展开');
    assert.ok(s.tiles.filter((t) => t.revealed).length > before, '双击应展开邻格');
    chorded++;
  }
  assert.ok(chorded >= 3, `可双击的空宝箱样本不足：${chorded}`);
});

test('下行阶梯保留邻雷数，标签带上危险数', () => {
  let seen = 0;
  for (let seed = 1; seed <= 80 && seen < 3; seed++) {
    const s = G.createRun('normal', seed);
    G.tapTile(s, 30);
    const st = s.tiles.find((t) => t.kind === 'stairs');
    if (!st || st.revealed) continue;
    G.tapTile(s, st.i);
    assert.equal(st.revealed, true);
    const want = hiddenAround(s, st.i).length;
    assert.equal(st.n, want, `阶梯 ${st.i} 邻雷数错误`);
    assert.equal(G.tileLabel(st), want ? `下行阶梯，危险 ${want}` : '下行阶梯');
    if (want) seen++;
  }
  assert.ok(seen >= 3, `有数字的阶梯样本不足：${seen}`);
});

test('已拾取药水与已清除怪物同样保留邻雷数', () => {
  let potSeen = 0, mobSeen = 0;
  for (let seed = 1; seed <= 80 && (potSeen < 2 || mobSeen < 2); seed++) {
    const s = G.createRun('normal', seed);
    G.tapTile(s, 30);
    const pot = s.tiles.find((t) => t.kind === 'potion' && !t.revealed);
    if (pot && potSeen < 2) {
      G.tapTile(s, pot.i);
      G.tapTile(s, pot.i);
      assert.equal(pot.used, true);
      const want = hiddenAround(s, pot.i).length;
      assert.equal(pot.n, want);
      assert.equal(G.tileLabel(pot), want ? `空地，危险 ${want}` : '空地');
      if (want) potSeen++;
    }
    const mob = s.tiles.find((t) => t.mob && t.mob.hp > 0 && !t.revealed);
    if (mob && mobSeen < 2) {
      Object.assign(s.player, { atk: 999, hp: 9999, maxHp: 9999 });
      G.tapTile(s, mob.i);
      G.attack(s, mob.i);
      if (mob.mob.hp > 0) continue;
      const want = hiddenAround(s, mob.i).length;
      assert.equal(mob.n, want);
      assert.equal(G.tileLabel(mob), want ? `${G.mobName(mob.mob)}（已清除），危险 ${want}` : `${G.mobName(mob.mob)}（已清除）`);
      if (want) mobSeen++;
    }
  }
  assert.ok(potSeen >= 2, `有数字的已拾取药水样本不足：${potSeen}`);
  assert.ok(mobSeen >= 2, `有数字的已清除怪物样本不足：${mobSeen}`);
});

test('数字等于周围未探明威胁数，且随清除递减', () => {
  const s = fresh('normal', 21);
  const check = () => {
    for (const t of s.tiles) {
      const want = G.neighbors(t.i).filter((j) => {
        const u = s.tiles[j];
        return ['monster', 'elite', 'trap', 'boss'].includes(u.kind) && !u.revealed;
      }).length;
      assert.equal(t.n, want, `格 ${t.i} 数字错误`);
    }
  };
  check();
  const mob = find(s, 'monster')[0];
  G.tapTile(s, mob.i);
  if (s.pendingCombat >= 0) G.attack(s, s.pendingCombat);
  G.recalc(s);
  check();
});

test('战斗数学：先手、回合数、反击伤害', () => {
  const p = hero({ hp: 40, atk: 10, def: 3 });
  const mob = { hp: 25, atk: 8, def: 2 };
  const f = G.forecast(p, mob);
  assert.equal(f.deal, 8);
  assert.equal(f.rounds, 4);       // ceil(25/8)
  assert.equal(f.perHit, 5);
  assert.equal(f.take, 15);        // (4-1)*5
  assert.equal(f.lethal, false);
  assert.equal(G.forecast(hero({ hp: 10, atk: 10, def: 3 }), mob).lethal, true);
  // 一击必杀 → 无伤
  assert.equal(G.forecast(hero({ hp: 5, atk: 99, def: 0 }), { hp: 10, atk: 50, def: 0 }).take, 0);
  // 伤害下限为 1
  assert.equal(G.hitDamage(1, 99), 1);
});

test('攻击致死会被拦下，不扣血', () => {
  const s = fresh('hard', 5);
  const mob = find(s, 'monster')[0];
  mob.mob.hp = mob.mob.maxHp = 20; // 血厚到一刀砍不死，才会吃到反击
  mob.revealed = true; // 已探明的怪物给普通预演，没有偷袭加成
  s.player.hp = 1;
  G.tapTile(s, mob.i);
  const i = s.pendingCombat;
  assert.ok(i >= 0);
  const before = s.player.hp;
  const evs = G.attack(s, i);
  assert.ok(evs.some((e) => e.type === 'blocked'));
  assert.equal(s.player.hp, before);
  assert.equal(s.status, 'playing');
  assert.ok(s.tiles[i].mob.hp > 0);
});

test('陷阱扣血、插旗格可直接点开、炸弹无伤清除', () => {
  const s = fresh('normal', 9);
  const trap = find(s, 'trap')[0];
  G.toggleFlag(s, trap.i);
  assert.equal(trap.flagged, true);
  assert.equal(s.flags, 1);
  const hp0 = s.player.hp;
  G.tapTile(s, trap.i);
  assert.equal(trap.revealed, true, '插旗格可以直接点开，不必先手动拔旗');
  assert.equal(trap.flagged, false, '点开时自动拔旗');
  assert.equal(s.flags, 0, '自动拔旗要归还旗数预算');
  assert.equal(trap.used, true);
  assert.ok(s.player.hp < hp0);
  const hit = s.log[s.log.length - 1];
  assert.equal(hit.k, 'log.trap.hit', '日志应明确说明踩中了陷阱');
  assert.equal(hit.p.dmg, hp0 - s.player.hp, '日志伤害应与实际扣血一致');

  const s2 = fresh('normal', 9);
  const trap2 = find(s2, 'trap')[0];
  G.tapTile(s2, trap2.i);
  const hp1 = s2.player.hp;
  const bombsBefore = s2.player.bombs;
  const mob = find(s2, 'monster').find((t) => !t.revealed);
  mob.revealed = true; // 已探明才走普通预演，炸弹测试不受偷袭伤害干扰
  G.tapTile(s2, mob.i);
  G.closePending(s2);
  G.setMode(s2, 'bomb');
  assert.equal(s2.mode, 'bomb');
  G.tapTile(s2, mob.i);
  assert.equal(s2.player.bombs, bombsBefore - 1);
  assert.equal(s2.player.hp, hp1, '炸弹不应造成伤害');
  assert.equal(s2.tiles[mob.i].mob.hp, 0);
  assert.equal(s2.mode, 'explore');
});

test('卷轴安全探明 3×3：地形与陷阱照常，怪物只被标红记号', () => {
  const s = G.createRun('normal', 33);
  G.ensureBoard(s, 0);
  const trap = find(s, 'trap')[0];
  const hp0 = s.player.hp;
  const area = new Set([trap.i, ...G.neighbors(trap.i)]);
  const preRev = new Set(s.tiles.filter((t) => t.revealed).map((t) => t.i));
  const mobs = [...area].map((j) => s.tiles[j]).filter((t) => ['monster', 'elite', 'boss'].includes(t.kind) && !t.revealed);
  G.setMode(s, 'scroll');
  const evs = G.tapTile(s, trap.i);
  assert.equal(evs.filter((e) => e.type === 'scroll').length, 1);
  assert.equal(s.player.hp, hp0);
  assert.equal(s.tiles[trap.i].used, true);
  for (const j of area) {
    const t = s.tiles[j];
    if (['monster', 'elite', 'boss'].includes(t.kind) && !preRev.has(j)) {
      assert.equal(t.revealed, false, '卷轴不揭怪');
      assert.equal(t.autoFlag, true, '怪物位置改成自动标记');
    } else {
      assert.equal(t.revealed, true);
    }
  }
  if (mobs.length) {
    assert.equal(s.flags, 0, '自动标记不占旗子预算');
    assert.equal(evs.filter((e) => e.type === 'scout').length, 1);
  }
  for (const t of s.tiles) if (!area.has(t.i) && !preRev.has(t.i)) assert.equal(t.revealed, false, '卷轴不应连锁展开');
  assert.equal(s.pendingCombat, -1, '卷轴不应弹出战斗');
  assert.equal(s.mode, 'explore');
});

test('卷轴：3×3 里没有暗格时拒绝并保留卷轴，有暗格才消耗', () => {
  const s = G.createRun('normal', 33);
  G.ensureBoard(s, 0);
  // 手工把中央 3×3 全部标为已探明
  const center = 31;
  const area = [center, ...G.neighbors(center)];
  for (const j of area) s.tiles[j].revealed = true;
  s.player.scrolls = 1;
  G.setMode(s, 'scroll');
  const evs = G.tapTile(s, center);
  assert.equal(evs.filter((e) => e.type === 'scroll').length, 0, '不应结算卷轴');
  assert.equal(s.player.scrolls, 1, '无效点击不该吃掉卷轴');
  assert.equal(s.mode, 'scroll', '模式保持不变，玩家可以重新选目标');
  assert.equal(s.log[s.log.length - 1].k, 'log.scroll.empty');

  // 旁边留一个暗格，同一张卷轴就恢复正常
  s.tiles[area[1]].revealed = false;
  const evs2 = G.tapTile(s, center);
  assert.equal(evs2.filter((e) => e.type === 'scroll').length, 1);
  assert.equal(s.player.scrolls, 0);
  assert.equal(s.mode, 'explore');
});

test('快速展开：旗数吻合才生效', () => {
  const s = G.createRun('normal', 1);
  G.tapTile(s, 30);
  const num = s.tiles.find((t) => t.revealed && t.kind === 'empty' && t.n > 0);
  assert.ok(num, '应存在数字格');
  const nb = G.neighbors(num.i);
  const hidden = nb.filter((j) => !s.tiles[j].revealed);
  const threats = hidden.filter((j) => ['monster', 'elite', 'trap', 'boss'].includes(s.tiles[j].kind));
  for (const j of threats) G.toggleFlag(s, j);
  const before = s.tiles.filter((t) => t.revealed).length;
  const evs = G.chord(s, num.i);
  assert.ok(evs.some((e) => e.type === 'chord'));
  assert.ok(s.tiles.filter((t) => t.revealed).length > before);
  for (const j of hidden) if (!threats.includes(j)) assert.equal(s.tiles[j].revealed, true);

  const s2 = G.createRun('normal', 77);
  G.tapTile(s2, 30);
  const n2 = s2.tiles.find((t) => t.revealed && t.kind === 'empty' && t.n > 0);
  const evs2 = G.chord(s2, n2.i);
  assert.ok(evs2.some((e) => e.type === 'chordHint'), '旗数不符应只提示');
});

test('钥匙门禁与下一层', () => {
  const s = G.createRun('normal', 12);
  G.ensureBoard(s, 30);
  const st = find(s, 'stairs')[0];
  G.tapTile(s, st.i);
  assert.equal(s.stairsFound, true);
  assert.equal(G.canDescend(s), true, '第 1 层无需钥匙');
  G.tryDescend(s);
  assert.equal(s.floor, 2);
  assert.equal(s.generated, false);
  assert.equal(s.hasKey, false);
  assert.equal(G.canDescend(s), false);
  G.ensureBoard(s, 30);
  const st2 = find(s, 'stairs')[0];
  G.tapTile(s, st2.i);
  assert.equal(s.stairsFound, true);
  assert.equal(G.canDescend(s), false, '第 2 层需要钥匙');
  const evs = G.tryDescend(s);
  assert.ok(evs.some((e) => e.type === 'locked'));
  assert.equal(s.floor, 2);
  const elite = find(s, 'elite')[0];
  G.tapTile(s, elite.i);
  s.player.hp = s.player.maxHp; s.player.atk = 999;
  G.attack(s, elite.i);
  assert.equal(s.hasKey, true);
  assert.equal(G.canDescend(s), true);
  G.tryDescend(s);
  assert.equal(s.floor, 3);
});

test('怪物属性只由深度决定，不随玩家面板变化', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let f = 2; f <= 20; f += 3) {
      const weak = G.createRun(diff, 777);
      const strong = G.createRun(diff, 777);
      weak.floor = f; strong.floor = f;
      Object.assign(weak.player, { atk: 5, def: 1, maxHp: 32 });
      Object.assign(strong.player, { atk: 500, def: 200, maxHp: 2000 });
      G.buildFloor(weak); G.buildFloor(strong);
      G.ensureBoard(weak, 30); G.ensureBoard(strong, 30);
      for (const kind of ['monster', 'elite', 'boss']) {
        const sig = (s) => find(s, kind).map((t) => `${t.i}:${t.mob.hp}/${t.mob.atk}/${t.mob.def}`).sort();
        assert.equal(find(strong, kind).length, find(weak, kind).length, `${diff} 第${f}层 ${kind} 数量`);
        assert.deepEqual(sig(strong), sig(weak), `${diff} 第${f}层 ${kind} 不应随玩家面板变化`);
      }
    }
  }
});

test('商店定价：价格随深度上浮，同一层内不变，第 11 层起回到基准价', () => {
  // 深度系数：第 1 层是基准价的四成，每层 +6%，第 11 层起为基准价
  assert.equal(G.shopDepthMult(1), 0.4);
  assert.equal(G.shopDepthMult(11), 1);
  assert.ok(Math.abs(G.shopDepthMult(30) - 2.14) < 0.01, 'depth keeps raising price');
  for (let f = 1; f < 11; f++) assert.ok(G.shopDepthMult(f) <= G.shopDepthMult(f + 1), `第 ${f} 层系数不应下降`);

  const s = G.createRun('normal', 3);
  s.floor = 1;
  assert.equal(G.shopPrice(s, 'potion'), 5, '第 1 层消耗品 5（取整到 5）');
  assert.equal(G.shopPrice(s, 'whet'), 10, '第 1 层永久属性 10');
  assert.equal(G.relicPrice(s, 'common'), 20);
  assert.equal(G.relicPrice(s, 'epic'), 40);

  s.floor = 11;
  assert.equal(G.shopPrice(s, 'potion'), 15, '第 11 层按基准价取整');
  assert.equal(G.shopPrice(s, 'whet'), 20);
  assert.equal(G.relicPrice(s, 'rare'), 70);

  // 同一层买多少件都不涨价：价格只由层数与遗物倍率决定
  const t = fresh('normal', 5);
  t.floor = 4;
  const before = G.shopPrice(t, 'bomb');
  t.player.gold = 100000;
  G.buy(t, 'bomb');
  G.buy(t, 'bomb');
  assert.equal(G.shopPrice(t, 'bomb'), before, '同层固定价');
});

test('开局经济：第一层固定消耗品商店，三档难度都买得起至少一件', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let seed = 1; seed <= 12; seed++) {
      const s = G.createRun(diff, seed);
      const first = s.eventSchedule.find((e) => e.floor === 1);
      assert.equal(first && first.kind, 'shopSupply', `${diff}/${seed}：第 1 层应是消耗品商店`);

      G.tapTile(s, 30); // 生成棋盘；零区连锁可能提前翻开商店，但绝不能自动弹窗
      const shop = find(s, 'shopSupply')[0];
      assert.ok(shop, `${diff}/${seed}：第一层应有消耗品商店`);
      assert.equal(s.pendingEvent, -1, `${diff}/${seed}：探索过程中不能自动打开商店`);
      if (!shop.revealed) {
        G.tapTile(s, shop.i);
        assert.equal(shop.revealed, true, `${diff}/${seed}：第一次点击应只翻开商店`);
        assert.equal(s.pendingEvent, -1, `${diff}/${seed}：翻开时不能自动打开商店`);
      }
      const id = G.EVENT_ITEMS.shopSupply.find((x) => s.player.gold >= G.shopPrice(s, x));
      assert.ok(id, `${diff}/${seed}：开局金币 ${s.player.gold} 买不起任何一件消耗品`);
      // 真的能买下来，不是只比数字
      assert.ok(G.eventBuy(s, shop.i, id).some((e) => e.type === 'buy'), `${diff}/${seed}：首店购买应成功`);
    }
  }
});

test('第 1 层以外的事件类型仍按权重随机，且不含非法值', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const s = G.createRun('normal', seed);
    for (const e of s.eventSchedule) {
      assert.ok(G.EVENT_KINDS.includes(e.kind), `第 ${e.floor} 层出现非法事件 ${e.kind}`);
      if (e.floor > 1) kinds.add(e.kind);
    }
  }
  assert.equal(kinds.size, G.EVENT_KINDS.length, `第 2 层起应出现全部事件类型：${[...kinds].join(',')}`);
});

test('金币不足时不扣款、不发货', () => {
  const s = G.createRun('normal', 4);
  s.player.gold = 0;
  const atk = s.player.atk;
  assert.ok(G.buy(s, 'whet').some((e) => e.type === 'deny'));
  assert.equal(s.player.gold, 0);
  assert.equal(s.player.atk, atk);
  assert.equal(s.bought.whet, undefined);
});

test('祭坛：揭开和交互分开，只能结算一次', () => {
  const s2 = fresh('normal', 4);
  s2.floor = 3; G.buildFloor(s2); G.ensureBoard(s2, 30);
  const altar = find(s2, 'altar')[0];
  G.tapTile(s2, altar.i);
  assert.equal(altar.revealed, true);
  assert.equal(s2.pendingAltar, -1, '翻开祭坛只揭示，不直接弹出献祭');
  G.tapTile(s2, altar.i);
  assert.equal(s2.pendingAltar, altar.i);
  const atkBefore = s2.player.atk;
  s2.player.hp = s2.player.maxHp;
  G.altarChoose(s2, altar.i, 'blood');
  assert.equal(s2.player.atk, atkBefore + G.BAL.bloodAtk);
  assert.equal(altar.used, true);
  assert.equal(s2.pendingAltar, -1);
  const again = G.altarChoose(s2, altar.i, 'pray');
  assert.equal(again.length, 0, '祭坛只能用一次');
});

test('自动升级增加生命，并在指定等级提高攻防', () => {
  const s = fresh('normal', 200);
  const p = s.player;
  assert.equal(p.maxHp, 10, '深渊开局 10 颗心');
  assert.equal(p.atk, 2, '开局攻击 2');
  assert.equal(p.def, 0, '开局防御 0');
  p.xp = p.xpNext - 1;
  const mob = find(s, 'monster')[0];
  G.tapTile(s, mob.i);
  p.atk = 9999;
  G.attack(s, mob.i);
  assert.equal(p.lv, 2);
  assert.equal(p.maxHp, 11, '每级 +1 生命上限');
  assert.equal(s.levelChoices, null, '不再弹三选一');
  assert.equal(s.levelOffers, 0, '不再排队升级奖励');

  // 用经验恰好跨过攻击与防御里程碑，避免顺带连升。
  const a = arena();
  a.player.lv = 5; a.player.xp = 0; a.player.xpNext = 1;
  a.player.atk = 9999;
  putMob(a, 0, { hp: 1, atk: 0, xp: 1 }).revealed = true;
  G.strike(a, 0);
  assert.equal(a.player.lv, 6);
  assert.equal(a.player.atk, 10000, '第 6 级是攻击里程碑');
  assert.equal(a.player.def, 0, '第 6 级还没有防御加成');
  a.player.lv = 7; a.player.xp = 0; a.player.xpNext = 1;
  putMob(a, 1, { hp: 1, atk: 0, xp: 1 }).revealed = true;
  G.strike(a, 1);
  assert.equal(a.player.lv, 8);
  assert.equal(a.player.def, 1, '第 8 级是防御里程碑');
});

test('每层金币/回复/经验加成在下行时结算', () => {
  const s = fresh('normal', 202);
  atFloor(s, 2);
  const p = s.player;
  p.maxHp = 30;
  p.hp = 4;
  s.levelTaken = { gold: 8, heal: 8, xpFloor: 12 };
  const gold0 = p.gold, lv0 = p.lv, xp0 = p.xp;
  s.stairsFound = true; s.hasKey = true;
  const evs = G.tryDescend(s);
  assert.ok(evs.filter((e) => e.type === 'gold').some((e) => e.amount >= 8), '应额外结算每层金币');
  const healed = evs.filter((e) => e.type === 'heal').reduce((a, e) => a + e.amount, 0);
  assert.equal(healed, 8 + Math.ceil(p.maxHp * 0.05), '每层回复应叠加下行的 5% 回复');
  assert.ok(p.gold > gold0 && (p.xp > xp0 || p.lv > lv0), '经验加成应到账');
  assert.equal(s.floor, 3);
});

test('击杀经验加成：每次击杀额外计入经验', () => {
  const s = arena();
  putMob(s, 0, { hp: 1, atk: 0, xp: 10 });
  s.tiles[0].revealed = true;
  s.levelTaken = { xpKill: 6 };
  const evs = G.attack(s, 0);
  const kill = evs.find((e) => e.type === 'kill');
  assert.equal(kill.xp, 16);
});

test('升级奖励：每层攻击/防御在下行结算，每击杀金币/回血在击杀时结算', () => {
  const d = fresh('normal', 301);
  atFloor(d, 3);
  d.levelTaken = { atkFloor: 2, defFloor: 1 };
  const atk0 = d.player.atk, def0 = d.player.def;
  d.stairsFound = true; d.hasKey = true;
  G.tryDescend(d);
  assert.equal(d.player.atk, atk0 + 2, '每层攻击在下行时到账');
  assert.equal(d.player.def, def0 + 1, '每层防御在下行时到账');

  const k = arena(7);
  k.levelTaken = { goldKill: 3, healKill: 2 };
  k.player.maxHp = 10;
  k.player.hp = 6;
  putMob(k, 0, { hp: 1, atk: 0, xp: 0, gold: 0 });
  k.tiles[0].revealed = true;
  const gold0 = k.player.gold;
  G.attack(k, 0);
  assert.equal(k.player.gold, gold0 + 3, '每击杀金币立刻到账');
  assert.equal(k.player.hp, 8, '每击杀回血立刻到账');
});

test('每层成长与每击杀经验都从史诗/稀有起步，普通档不会出现', () => {
  assert.equal(G.levelStat('atkFloor').minRarity, 'epic');
  assert.equal(G.levelStat('defFloor').minRarity, 'epic');
  assert.equal(G.levelStat('xpKill').minRarity, 'rare');
  const s = G.createRun('normal', 78);
  let seen = 0;
  for (let i = 0; i < 300; i++) {
    for (const id of G.rollLevelChoices(s)) {
      const stat = G.levelChoiceStat(id), rarity = G.levelChoiceRarity(id);
      if (stat === 'xpKill') { seen++; assert.notEqual(rarity, 'common', '每击杀经验不该出现普通档'); }
      if (stat === 'atkFloor' || stat === 'defFloor') assert.equal(rarity, 'epic', '每层成长只出史诗档');
    }
  }
  assert.ok(seen > 10, `样本太少：${seen}`);
});

test('每击杀经验从稀有起步，不会出现在普通档', () => {
  const s = G.createRun('normal', 77);
  let seen = 0;
  for (let i = 0; i < 300; i++) {
    for (const id of G.rollLevelChoices(s)) {
      if (G.levelChoiceStat(id) !== 'xpKill') continue;
      seen++;
      assert.notEqual(G.levelChoiceRarity(id), 'common', '每击杀经验不该出现在普通档');
    }
  }
  assert.ok(seen > 20, `样本太少：${seen}`);
});

test('宝箱只出遗物，且不再按层刷（只由精英/Boss/铃/探险家产生）', () => {
  let planChests = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const s = G.createRun('normal', seed);
    s.floor = 3; G.buildFloor(s); G.ensureBoard(s, 30);
    planChests += find(s, 'chest').length;
    assert.equal(find(s, 'chest').length, 0, '没有寻宝铃时，普通层不该凭空刷宝箱');
    assert.ok(find(s, 'potion').length + find(s, 'bomb').length + find(s, 'scroll').length >= 2, '地板上应有消耗品');
  }
  assert.equal(planChests, 0);

  const s = G.createRun('normal', 7);
  s.floor = 2; G.buildFloor(s); G.ensureBoard(s, 30);
  const chest = putChest(s, s.tiles.find((t) => !t.revealed && t.kind === 'empty').i);
  const relics0 = s.relics.length;
  G.tapTile(s, chest.i);
  G.tapTile(s, chest.i);
  assert.equal(s.stats.chests, 1);
  assert.ok(Array.isArray(s.relicChoices) && s.relicChoices.length === G.RELIC_DRAW_COUNT, '开箱进遗物三选一');
  G.chooseRelic(s, s.relicChoices[0]);
  assert.equal(s.relics.length, relics0 + 1, '选完多一件遗物');
});

test('小 BOSS：每 5 层一只、生成即亮、击杀掉宝箱', () => {
  for (const f of [5, 15, 25]) {
    const s = G.createRun('normal', 500 + f);
    s.floor = f; G.buildFloor(s); G.ensureBoard(s, 30);
    const mini = find(s, 'mini');
    assert.equal(mini.length, 1, `第 ${f} 层应有一只小 BOSS`);
    assert.equal(mini[0].revealed, true, '小 BOSS 生成即亮');
    assert.equal(mini[0].mob.mini, true);
    assert.ok(mini[0].mob.hp > 0);
  }
  for (const f of [4, 10, 11, 20]) {
    const s = G.createRun('normal', 600 + f);
    s.floor = f; G.buildFloor(s); G.ensureBoard(s, 30);
    assert.equal(find(s, 'mini').length, 0, `第 ${f} 层不该有小 BOSS`);
  }
  const s = G.createRun('normal', 5);
  s.floor = 5; G.buildFloor(s); G.ensureBoard(s, 30);
  const mini = find(s, 'mini')[0];
  // 已现身的小 BOSS 必须能点开战斗（曾经因为只认 monster/elite/boss 点不动）
  G.tapTile(s, mini.i);
  assert.equal(s.pendingCombat, mini.i, '点小 BOSS 应进入战斗');
  s.player.atk = 99999; s.player.hp = s.player.maxHp = 99999;
  G.attack(s, mini.i);
  assert.equal(mini.kind, 'chest', '小 BOSS 死后原位掉宝箱');
  assert.equal(mini.chest.type, 'relic');
});

test('宝箱来源：关底 Boss 原位掉箱，钥匙守卫只掉钥匙', () => {
  const s = G.createRun('normal', 5);
  s.floor = 3; G.buildFloor(s); G.ensureBoard(s, 30);
  const elite = find(s, 'elite')[0];
  s.player.atk = 99999;
  G.tapTile(s, elite.i);
  G.attack(s, elite.i);
  assert.equal(elite.kind, 'elite', '钥匙守卫死后不变宝箱');
  assert.equal(!!elite.chest, false, '钥匙守卫不掉宝箱');
  assert.equal(s.hasKey, true, '钥匙守卫仍然掉钥匙');

  const b = G.createRun('normal', 6);
  b.floor = 10; G.buildFloor(b); G.ensureBoard(b, 30);
  const boss = find(b, 'boss')[0];
  b.player.atk = 99999;
  G.tapTile(b, boss.i);
  G.attack(b, boss.i);
  assert.equal(boss.kind, 'chest', '关底 Boss 死后原位变成宝箱');

});

test('升级字段可存档往返，旧存档缺字段时补默认值', () => {
  const s = fresh('normal', 203);
  const p = s.player;
  p.xp = p.xpNext - 1;
  const mob = find(s, 'monster')[0];
  G.tapTile(s, mob.i);
  p.atk = 9999;
  G.attack(s, mob.i);
  assert.equal(s.levelChoices, null, '升级不再产生三选一');
  const back = G.deserialize(G.serialize(s));
  assert.ok(back);
  assert.equal(back.player.lv, s.player.lv);
  assert.equal(back.player.maxHp, s.player.maxHp);
  assert.equal(back.levelChoices, null);
  const raw = JSON.parse(G.serialize(s));
  delete raw.levelChoices; delete raw.levelOffers; delete raw.levelTaken; delete raw.logFound;
  const old = G.deserialize(JSON.stringify(raw));
  assert.ok(old, '旧存档应能读回');
  assert.equal(old.levelChoices, null);
  assert.equal(old.levelOffers, 0);
  assert.deepEqual(old.levelTaken, {});
  assert.deepEqual(old.logFound, []);
});

test('存档清洗：脏遗物 id 被丢弃，缺失的 bought/relicState/log 不炸后续操作', () => {
  const s = fresh('normal', 401);
  s.relics = ['fuse', 'noSuchRelic', 'fuse'];
  s.player.gold = 5000;
  const raw = JSON.parse(G.serialize(s));
  raw.relics = ['fuse', 'noSuchRelic', 'fuse'];
  delete raw.bought;
  delete raw.relicState;
  delete raw.log;
  delete raw.logId;
  const back = G.deserialize(JSON.stringify(raw));
  assert.ok(back, '脏存档仍应可读');
  assert.deepEqual(back.relics, ['fuse'], '未知遗物要去掉，重复项要去重');
  assert.deepEqual(back.bought, {});
  assert.equal(back.relicState.trapWard, 0);
  assert.deepEqual(back.log, [], '日志缺失就当空历史，不能留下非数组');

  // 这些操作以前会在缺字段时抛异常（整个界面卡死）
  assert.doesNotThrow(() => G.buy(back, 'potion'));
  assert.equal(back.bought.potion, 1);
  assert.doesNotThrow(() => G.tapTile(back, back.tiles.findIndex((t) => !t.revealed)));
  assert.doesNotThrow(() => G.serialize(back));
});

test('存档清洗：面板数值被夹回合法区间', () => {
  const s = fresh('normal', 402);
  const raw = JSON.parse(G.serialize(s));
  raw.player.hp = -5;
  raw.player.maxHp = 0;
  raw.player.gold = -100;
  raw.player.atk = 'x';
  raw.flags = -3;
  raw.flagBonus = 99;
  raw.logId = 'x';
  const back = G.deserialize(JSON.stringify(raw));
  assert.ok(back);
  assert.ok(back.player.maxHp >= 1);
  assert.equal(back.player.hp, 0);
  assert.equal(back.player.gold, 0);
  assert.ok(back.player.atk >= 1);
  assert.equal(back.flags, 0);
  assert.equal(back.flagBonus, G.FLAG_BONUS_CAP, '旗子上限加成要夹到封顶值');
  assert.equal(typeof back.logId, 'number');
});

test('存档清洗：事件表丢失时补齐 30 层，且不吃掉这一局的随机流', () => {
  const s = fresh('normal', 403);
  const raw = JSON.parse(G.serialize(s));
  raw.eventSchedule = [];
  const rngBefore = raw.rng;
  const back = G.deserialize(JSON.stringify(raw));
  assert.ok(back);
  assert.equal(back.eventSchedule.length, G.MAX_FLOOR, '每层都要有事件格');
  assert.equal(new Set(back.eventSchedule.map((e) => e.floor)).size, G.MAX_FLOOR);
  assert.equal(back.eventSchedule.find((e) => e.floor === 1).kind, 'shopSupply');
  for (const e of back.eventSchedule) assert.ok(G.EVENT_KINDS.includes(e.kind));
  assert.equal(back.rng, rngBefore, '补表不能推进随机流');

  // 只缺中间几层时，已有楼层保持原样
  const raw2 = JSON.parse(G.serialize(s));
  const keep = raw2.eventSchedule[4];
  raw2.eventSchedule = raw2.eventSchedule.filter((e) => e.floor !== 3 && e.floor !== 17);
  const back2 = G.deserialize(JSON.stringify(raw2));
  assert.equal(back2.eventSchedule.length, G.MAX_FLOOR);
  assert.equal(back2.eventSchedule.find((e) => e.floor === 5).kind, keep.kind);
});

test('存档清洗：plan 丢失时重算，棋盘仍能生成', () => {
  const s = G.createRun('normal', 404);   // 尚未生成棋盘
  const raw = JSON.parse(G.serialize(s));
  delete raw.plan;
  const back = G.deserialize(JSON.stringify(raw));
  assert.ok(back);
  assert.ok(back.plan && typeof back.plan === 'object', 'plan 应被重算');
  assert.doesNotThrow(() => G.ensureBoard(back, 30));
  assert.equal(back.generated, true);
});

test('药水：满血不浪费、空包不生效', () => {
  const s = fresh('normal', 8);
  const n = s.player.potions;
  G.usePotion(s);
  assert.equal(s.player.potions, n, '满血不应消耗药水');
  s.player.hp = 1;
  G.usePotion(s);
  assert.equal(s.player.potions, n - 1);
  assert.ok(s.player.hp > 1);
  s.player.potions = 0;
  const hp = s.player.hp;
  G.usePotion(s);
  assert.equal(s.player.hp, hp);
});

test('死亡与通关状态', () => {
  const s = fresh('hard', 15);
  const trap = find(s, 'trap')[0];
  s.player.hp = 1;
  G.tapTile(s, trap.i);
  assert.equal(s.status, 'dead');
  assert.equal(s.player.hp, 0);
  assert.equal(G.tapTile(s, 0).length, 0, '死亡后不再响应');

  const w = G.createRun('normal', 15);
  w.floor = G.MAX_FLOOR; G.buildFloor(w); G.ensureBoard(w, 30);
  const boss = find(w, 'boss')[0];
  G.tapTile(w, boss.i);
  w.player.atk = 9999; w.player.maxHp = 9999; w.player.hp = 9999;
  let evs = [];
  for (let k = 0; k < 5; k++) evs = evs.concat(G.attack(w, boss.i));
  assert.ok(evs.some((e) => e.type === 'win'));
  assert.equal(w.status, 'won');
});

test('大地心脏：第 30 层第一场是满血外壳，高防、零攻、100% 反伤', () => {
  const s = G.createRun('normal', 909);
  s.floor = G.MAX_FLOOR; G.buildFloor(s); G.ensureBoard(s, 30);
  const t = find(s, 'boss')[0], m = t.mob;
  assert.equal(m.id, 'heart');
  assert.equal(m.finalBoss, true);
  assert.equal(m.phaseId, 'shell');
  assert.equal(m.heartStage, 1);
  assert.equal(m.maxHp, G.HEART.shell.hp);
  assert.equal(m.hp, G.HEART.shell.hp);
  // 去掉本层死亡图腾光环，单独验证心脏本体
  m.aura = null; m.atk = G.HEART.shell.atk; m.def = G.HEART.shell.def;
  const p = s.player;
  Object.assign(p, { hp: 100, maxHp: 100, atk: 10, def: 0, shield: 0, sanity: 100, thorns: 0, freeKill: false });
  const f = G.forecastOnce(p, m, 10);
  assert.equal(f.deal, 1, '高防把 10 攻压成 1');
  assert.equal(f.reflect, 1, '外壳 100% 反伤');
  assert.equal(f.take, 1);
  assert.equal(f.counters, 0, '外壳不还手');
  m.hp = 1;
  const g = G.forecastOnce(p, m, 999);
  assert.equal(g.deal, 1);
  assert.equal(g.kill, true, '这一击会杀死外壳这一场首领');
  assert.equal(g.take, 1, '反伤按实际打掉的生命算');
});

test('大地心脏：击败外壳后触手满血接上，是第二场首领战', () => {
  const s = G.createRun('normal', 910);
  s.floor = G.MAX_FLOOR; G.buildFloor(s); G.ensureBoard(s, 30);
  const t = find(s, 'boss')[0], m = t.mob, p = s.player;
  m.aura = null; m.atk = G.HEART.shell.atk; m.def = G.HEART.shell.def;
  m.hp = 1; m.phaseId = 'shell'; m.heartStage = 1; m.doomCharge = 0;
  Object.assign(p, { hp: 100, maxHp: 100, atk: 10, def: 0, shield: 0, sanity: 100, thorns: 0, freeKill: false, burn: null, poison: null, defBreak: null, focus: 0 });
  const evs = G.strike(s, t.i);
  assert.equal(m.hp, 0, '第一场首领已倒下');
  assert.notEqual(t.mob, m, '第二场首领是新的一场，而不是同一管血');
  assert.equal(t.mob.phaseId, 'tentacle');
  assert.equal(t.mob.heartStage, 2);
  assert.equal(t.mob.hp, G.HEART.tentacle.hp, '第二场满血');
  assert.equal(t.mob.maxHp, G.HEART.tentacle.hp);
  assert.equal(t.mob.atk, G.HEART.tentacle.atk);
  assert.equal(t.mob.def, G.HEART.tentacle.def);
  assert.equal(p.hp, 99, '只吃 1 点外壳反伤');
  assert.equal(p.sanity, 100, '换场当回合不触发触手');
  assert.equal(p.burn, null);
  assert.equal(p.poison, null);
  assert.equal(s.pendingCombat, t.i, '第二场首领继续挡在面前');
  assert.ok(evs.some((e) => e.type === 'bossNext' && e.phase === 'tentacle'));
});

test('大地心脏：触手阶段每回合扣 8 理智并施加 8 毒 / 8 火', () => {
  const s = G.createRun('normal', 911);
  s.floor = G.MAX_FLOOR; G.buildFloor(s); G.ensureBoard(s, 30);
  const t = find(s, 'boss')[0], m = t.mob, p = s.player;
  m.aura = null; m.hp = G.HEART.tentacle.hp; m.phaseId = 'tentacle'; m.heartStage = 2; m.atk = G.HEART.tentacle.atk; m.def = G.HEART.tentacle.def;
  Object.assign(p, { hp: 100, maxHp: 100, atk: 10, def: 0, shield: 0, sanity: 100, thorns: 0, freeKill: false, burn: null, poison: null, defBreak: null, focus: 0 });
  G.strike(s, t.i);
  assert.equal(p.sanity, 100 - G.HEART.tentacle.sanity);
  assert.equal(p.burn && p.burn.dmg, G.HEART.tentacle.burn);
  assert.equal(p.poison && p.poison.dmg, G.HEART.tentacle.poison);
  assert.equal(p.hp, 100 - 16, '触手按 16 攻还手（防御 0）');
});

test('大地心脏：核心阶段蓄势、回血，并在第五回合发动终焉抹杀', () => {
  const s = G.createRun('normal', 912);
  s.floor = G.MAX_FLOOR; G.buildFloor(s); G.ensureBoard(s, 30);
  const t = find(s, 'boss')[0], m = t.mob, p = s.player;
  m.aura = null; m.maxHp = m.hp = G.HEART.core.hp; m.phaseId = 'core'; m.heartStage = 3; m.atk = G.HEART.core.atk; m.def = G.HEART.core.def; m.doomCharge = 0;
  Object.assign(p, { hp: 100, maxHp: 100, atk: 1, def: 999, shield: 0, sanity: 100, thorns: 0, freeKill: false, burn: null, poison: null, defBreak: null, focus: 0 });
  G.strike(s, t.i);
  assert.equal(m.atk, G.HEART.core.atk + G.HEART.core.grow);
  assert.equal(m.doomCharge, 1);
  assert.equal(m.hp, G.HEART.core.hp, '回血不会超过这一场首领的生命上限');
  assert.equal(p.sanity, 100 - G.HEART.core.sanity);
  for (let k = 0; k < 3; k++) G.strike(s, t.i);
  assert.equal(m.doomCharge, 4);
  const f = G.forecastOnce(p, m, G.atkOf(s));
  assert.equal(f.doomLethal, true, '第五回合的预演必须直接标红');
  G.strike(s, t.i);
  assert.equal(s.status, 'dead');
  assert.equal(p.hp, 0, '终焉直接抹杀');
});

test('核心在第三次蓄力开启第二次过载，续档保留首轮已处理的信息', () => {
  let s=arenaBossTest(50).s;
  const i=find(s,'boss')[0].i;
  Object.assign(s.tiles[i].mob,{phaseId:'core',heartStage:3,phaseOpened:true,doomCharge:1});
  s.forcedCombat=s.pendingCombat=i;
  s.player.scrolls=2;
  assert.ok(G.dampenCorePulse(s).some(e=>e.type==='bossPulseDamped'));
  assert.equal(G.corePulseReady(s.tiles[i].mob),false);
  s=G.deserialize(G.serialize(s));
  assert.equal(G.corePulseReady(s.tiles[i].mob),false);
  s.tiles[i].mob.doomCharge=3;
  assert.ok(G.dampenCorePulse(s).some(e=>e.type==='bossPulseDamped'));
  assert.equal(s.player.scrolls,0);
  assert.equal(s.tiles[i].mob.doomCharge,3);
  assert.equal(G.corePulseReady(s.tiles[i].mob),false);
});

test('大地心脏：炸弹击杀外壳后，反伤按实际伤害返还，触手满血接上', () => {
  const s = G.createRun('normal', 913);
  s.floor = G.MAX_FLOOR; G.buildFloor(s); G.ensureBoard(s, 30);
  const t = find(s, 'boss')[0], m = t.mob, p = s.player;
  m.aura = null; m.hp = G.HEART.shell.hp; m.phaseId = 'shell'; m.heartStage = 1; m.atk = G.HEART.shell.atk; m.def = G.HEART.shell.def;
  Object.assign(p, { hp: 100, maxHp: 100, atk: 10, def: 0, shield: 0, sanity: 100, bombs: 1, thorns: 0, freeKill: false });
  grant(s, 'powderKeg'); grant(s, 'blastCharge'); grant(s, 'siegeBlast'); grant(s,'forge');
  s.relicState.bombForge=G.RELIC_FORGE_CAP;
  G.setMode(s, 'bomb');
  G.tapTile(s, t.i);
  assert.equal(p.bombs, 0);
  assert.notEqual(t.mob, m);
  assert.equal(t.mob.phaseId, 'tentacle');
  assert.equal(t.mob.hp, G.HEART.tentacle.hp, '炸弹只结算当前这一场首领');
  assert.equal(p.hp, 100 - G.HEART.shell.hp, '外壳按实际打掉的生命反伤');
});

test('大地心脏：连续击败外壳、触手、核心三场首领才通关', () => {
  const s = G.createRun('normal', 914);
  s.floor = G.MAX_FLOOR; G.buildFloor(s); G.ensureBoard(s, 30);
  const t = find(s, 'boss')[0], p = s.player;
  Object.assign(p, { hp: 9999, maxHp: 9999, atk: 9999, def: 999, shield: 0, sanity: 100, thorns: 0, freeKill: false, burn: null, poison: null });
  t.mob.hp = 1;
  G.strike(s, t.i);
  assert.equal(t.mob.phaseId, 'tentacle');
  assert.equal(t.mob.hp, G.HEART.tentacle.hp);
  assert.equal(G.previewStrike(s, t.i).kill, false, '触手开场不会被极高普攻击杀');
  assert.ok(G.strike(s, t.i).some(e=>e.type==='status' && e.id==='heartTentacle'));
  assert.equal(t.mob.phaseId, 'tentacle');
  G.strike(s, t.i);
  assert.equal(t.mob.phaseId, 'core');
  assert.equal(t.mob.hp, G.HEART.core.hp);
  assert.ok(G.strike(s, t.i).some(e=>e.type==='bossCharge'));
  assert.equal(s.status, 'playing');
  G.strike(s, t.i);
  assert.equal(s.status, 'won');
});

test('终局：超量炸弹也要看到触手与核心的招式，开场状态可续档', () => {
  let s = G.createRun('normal', 17);
  s.floor = G.MAX_FLOOR;
  G.buildFloor(s); G.ensureBoard(s, 30);
  const i = find(s,'boss')[0].i;
  Object.assign(s.player, { hp: 400, maxHp: 400, bombs: 9, sanity: 100 });
  for(const id of ['powderKeg','blastCharge','siegeBlast','forge']) grant(s,id);
  s.relicState.bombForge=G.RELIC_FORGE_CAP;
  const bomb = () => { G.setMode(s,'bomb'); return G.tapTile(s,i); };
  assert.ok(bomb().some(e=>e.type==='bossNext' && e.phase==='tentacle'));
  assert.ok(bomb().some(e=>e.type==='status' && e.id==='heartTentacle'));
  assert.equal(s.tiles[i].mob.hp, Math.ceil(G.HEART.tentacle.hp * .4));
  s = G.deserialize(G.serialize(s));
  assert.ok(s?.tiles[i].mob.phaseOpened);
  const next = bomb();
  assert.ok(next.some(e=>e.type==='damage' && e.source==='poison'));
  assert.ok(next.some(e=>e.type==='bossNext' && e.phase==='core'));
  assert.ok(bomb().some(e=>e.type==='bossCharge'));
  assert.ok(bomb().some(e=>e.type==='win'));
});

test('龙王生成即现身：亮在棋盘、不计入邻格数字、没有倒计时', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const s = G.createRun('normal', seed);
    s.floor = G.MAX_FLOOR;
    G.buildFloor(s);
    assert.equal(s.generated, false, '生成前棋盘仍是暗的');
    G.tapTile(s, 30);
    const boss = find(s, 'boss')[0];
    assert.ok(boss, `seed${seed} 第 30 层应有龙王`);
    assert.equal(boss.revealed, true, '龙王不藏在砖下');
    assert.equal('awake' in boss.mob, false, '龙王不再有惊扰状态');
    assert.equal('cd' in boss.mob, false, '龙王不再有攻击倒计时');
    assert.ok(![30, ...G.neighbors(30)].includes(boss.i), '现身也不侵占首点安全区');
    // 数字只数未探明的威胁：龙王已经亮着，邻格数字不该再把它算进去
    const count = (i) => G.neighbors(i).filter((j) => {
      const x = s.tiles[j];
      return !x.revealed && ['monster', 'elite', 'trap', 'boss'].includes(x.kind);
    }).length;
    for (let i = 0; i < G.SIZE; i++) assert.equal(s.tiles[i].n, count(i), `seed${seed} 第 ${i} 格数字`);
    // 把龙王也当成暗雷来数，它的邻格应当正好少 1：现身的龙王不再贡献数字
    const raw = (i) => G.neighbors(i).filter((k) => ['monster', 'elite', 'trap', 'boss'].includes(s.tiles[k].kind)).length;
    for (const j of G.neighbors(boss.i)) assert.equal(s.tiles[j].n, raw(j) - 1, '龙王格不贡献邻格数字');
  }
});

test('龙王不偷袭：点开只进普通预演，可以再想想，也不扣偷袭伤害', () => {
  const s = G.createRun('normal', 9);
  s.floor = G.MAX_FLOOR; G.buildFloor(s); G.ensureBoard(s, 30);
  const boss = find(s, 'boss')[0];
  const atk = boss.mob.atk;
  const hp = s.player.hp;
  const out = G.tapTile(s, boss.i);
  assert.equal(s.pendingCombat, boss.i);
  assert.equal(s.forcedCombat, -1, '龙王现身不算偷袭');
  assert.equal(boss.mob.atk, atk, '没有偷袭加成');
  assert.equal(s.player.hp, hp, '龙王不会先咬一口');
  assert.ok(out.some((e) => e.type === 'encounter'));
  G.closePending(s);
  assert.equal(s.pendingCombat, -1, '普通预演可以退出');

  const back = G.deserialize(G.serialize(s));
  assert.ok(back);
  assert.deepEqual(back.tiles[boss.i].mob, boss.mob, '龙王状态可存档往返');
});

test('完全识破掀开的怪物不加攻击、不强制开战', () => {
  const s = arena();
  putMob(s, 0, { boss: true, hp: 80, atk: 40 });
  for (let i = 1; i < G.SIZE; i++) s.tiles[i].revealed = true;
  G.recalc(s);
  const atk = s.tiles[0].mob.atk;
  G.tapTile(s, 1);
  assert.equal(s.solved, true);
  assert.equal(s.tiles[0].revealed, true);
  assert.equal(s.tiles[0].mob.atk, atk, '自动揭示不是偷袭');
  assert.equal(s.pendingCombat, -1, '识破不强行拉进战斗');
  assert.equal(s.forcedCombat, -1);
});

test('第 10 层龙王倒下后继续探索：阶梯解封、不用钥匙、不结算', () => {
  const s = G.createRun('normal', 77);
  s.floor = 10; G.buildFloor(s); G.ensureBoard(s, 30);
  const stairs = find(s, 'stairs')[0];
  G.tapTile(s, stairs.i);
  assert.equal(s.stairsFound, true);
  assert.equal(G.canDescend(s), false, '龙王未倒，阶梯不能走');
  const locked = G.tryDescend(s);
  assert.ok(locked.some((e) => e.type === 'locked' && e.boss), 'Boss 层的封锁提示应指明龙王');
  assert.equal(s.floor, 10);
  const boss = find(s, 'boss')[0];
  assert.equal(boss.mob.boss, true, '第 10 层由龙王镇守');
  assert.equal(find(s, 'elite').length, 0, '龙王层不再另设守卫');
  s.tiles[boss.i].revealed = true;
  Object.assign(s.player, { atk: 99999, hp: 99999, maxHp: 99999 });
  G.attack(s, boss.i);
  assert.equal(s.status, 'playing', '不是最后一层，击杀龙王不该结束本局');
  assert.equal(s.bossDown, true);
  assert.equal(G.canDescend(s), true, '龙王倒下即解封，不需要钥匙');
  assert.equal(s.hasKey, false, 'Boss 层全程不消耗钥匙');
  assert.equal(s.relicChoices, null, '宝箱先留在地上，不直接弹三选一');
  assert.equal(s.tiles[boss.i].kind, 'chest', '龙王层应留下宝箱');
  G.tapTile(s, boss.i);
  assert.ok(s.relicChoices, '开箱才打开三选一');
  G.chooseRelic(s, s.relicChoices[0]);
  assert.deepEqual(s.themeChoices, ['inferno', 'totem'], '打完第 10 层要从两个主题里选一个');
  assert.equal(s.pendingTheme, 2);
  const blocked = G.tryDescend(s);
  assert.equal(blocked.some((e) => e.type === 'descend'), false, '没选主题不能进第 11 层');
  assert.ok(blocked.some((e) => e.type === 'themeRequired' && e.act === 2));
  assert.equal(s.floor, 10);
  assert.ok(G.chooseTheme(s, 'inferno').some((e) => e.type === 'themePick'));
  assert.equal(s.themeChoices, null);
  assert.equal(s.actThemes[2], 'inferno');
  assert.ok(G.tryDescend(s).some((e) => e.type === 'descend'));
  assert.equal(s.floor, 11);
  assert.equal(s.bossDown, false, '新一层重置封印状态');
  assert.equal(find(s, 'boss').length, 0, '第 11 层不再有龙王');
});

test('Boss 层的阶梯在龙王未倒时带锁，倒下后立即无锁', () => {
  const s = G.createRun('normal', 31);
  s.floor = 20; G.buildFloor(s); G.ensureBoard(s, 30);
  const stairs = find(s, 'stairs')[0];
  G.tapTile(s, stairs.i);
  assert.equal(G.canDescend(s), false);
  s.bossDown = true; G.recalc(s);
  assert.equal(G.canDescend(s), true, '封印只认龙王，不认钥匙');
});

test('分区：50 层五章，前三章选主题，后两章不叠新主题', () => {
  const s = G.createRun('normal', 5);
  assert.equal(G.ACTS, 5);
  assert.equal(G.THEMED_ACTS, 3);
  assert.deepEqual(G.themePairFor(s, 1), [], '首章固定常规，没有主题可选');
  assert.deepEqual(G.themePairFor(s, 2), ['inferno', 'totem']);
  s.actThemes[2] = 'inferno';
  assert.deepEqual(G.themePairFor(s, 3), ['totem', 'grave'], '第三章不会重复第二章选过的主题');
  assert.deepEqual(G.themePairFor(s, 4), [], '第四章不选新主题');
  assert.deepEqual(G.themePairFor(s, 5), [], '第五章不选新主题');
  s.actThemes[2] = 'totem';
  assert.deepEqual(G.themePairFor(s, 3), ['inferno', 'grave']);
  assert.equal(G.actOf(10), 1);
  assert.equal(G.actOf(11), 2);
  assert.equal(G.actOf(20), 2);
  assert.equal(G.actOf(21), 3);
  assert.equal(G.actOf(30), 3);
  assert.equal(G.actOf(31), 4);
  assert.equal(G.actOf(40), 4);
  assert.equal(G.actOf(41), 5);
  assert.equal(G.actOf(50), 5);
  assert.equal(G.zoneDepth(11), 1);
  assert.equal(G.zoneDepth(20), 10);
  assert.equal(G.zoneDepth(21), 1);
  assert.equal(G.zoneDepth(31), 1);
});

test('选择主题：只能从当前两个选项里选，选完清空并写入对应区', () => {
  const s = G.createRun('normal', 6);
  s.pendingTheme = 2;
  s.themeChoices = ['inferno', 'totem'];
  assert.deepEqual(G.chooseTheme(s, 'grave'), [], '不在候选里的主题无效');
  assert.equal(s.actThemes[2], null);
  assert.deepEqual(s.themeChoices, ['inferno', 'totem'], '无效选择不清空候选');
  const out = G.chooseTheme(s, 'totem');
  assert.ok(out.some((e) => e.type === 'themePick' && e.id === 'totem' && e.act === 2));
  assert.equal(s.actThemes[2], 'totem');
  assert.equal(s.themeChoices, null);
  assert.equal(s.pendingTheme, 0);
  assert.deepEqual(G.chooseTheme(s, 'inferno'), [], '没有待选时不再触发');
});

test('第 20 层龙王倒下后：第三区主题含未选项与墓园，选完才进第 21 层', () => {
  const s = G.createRun('normal', 88);
  s.actThemes[2] = 'inferno';
  s.floor = 20; G.buildFloor(s); G.ensureBoard(s, 30);
  s.stairsFound = true;
  s.bossDown = true;
  const blocked = G.tryDescend(s);
  assert.ok(blocked.some((e) => e.type === 'themeRequired' && e.act === 3));
  assert.deepEqual(s.themeChoices, ['totem', 'grave']);
  assert.equal(s.floor, 20, '没选主题不推进');
  G.chooseTheme(s, 'grave');
  assert.ok(G.tryDescend(s).some((e) => e.type === 'descend'));
  assert.equal(s.floor, 21);
  G.ensureBoard(s, 30);
  const mobs = s.tiles.filter((t) => t.mob);
  assert.ok(mobs.length > 0);
  for (const t of mobs) {
    assert.equal(t.mob.reviveHp, Math.ceil(t.mob.maxHp * G.GRAVE_REVIVE_PCT), '进入墓园即带半血复活');
  }
});

test('主题状态可存档往返：已选区、待选区与候选都按白名单重建', () => {
  const s = G.createRun('normal', 9);
  s.floor = 11; G.buildFloor(s); G.ensureBoard(s, 30);
  s.actThemes[2] = 'totem';
  s.pendingTheme = 3;
  s.themeChoices = ['inferno', 'grave'];
  const back = G.deserialize(G.serialize(s));
  assert.ok(back);
  assert.equal(back.actThemes[2], 'totem');
  assert.equal(back.actThemes[1], null, '首区永远常规');
  assert.equal(back.pendingTheme, 3);
  assert.deepEqual(back.themeChoices, ['inferno', 'grave']);

  const raw = JSON.parse(G.serialize(s));
  raw.actThemes = ['grave', 'inferno', 'grave', 'inferno'];
  delete raw.pendingTheme; delete raw.themeChoices;
  const dirty = G.deserialize(JSON.stringify(raw));
  assert.ok(dirty);
  assert.equal(dirty.actThemes[1], null, '首区的脏主题被清掉');
  assert.equal(dirty.actThemes[2], 'grave');
  assert.equal(dirty.actThemes[3], 'inferno');
  assert.equal(dirty.pendingTheme, 0);
  assert.equal(dirty.themeChoices, null);
});

test('区域怪物：每个区域的杂兵、精英与首领都来自本区', () => {
  const R = {
    base: { boss: 'dragon', elite: 'guardian', ids: ['bat', 'slime', 'skeleton', 'spider', 'orc', 'golem', 'wraith'] },
    inferno: { boss: 'infernoLord', elite: 'emberWarden', ids: ['emberBat', 'magmaSlime', 'cinderBone', 'ashSpider', 'emberImp', 'obsidianGolem', 'emberWraith'] },
    totem: { boss: 'totemColossus', elite: 'totemWarden', ids: ['altarBat', 'mudPuppet', 'runeBone', 'totemSpider', 'totemOrc', 'stoneWarden', 'oathWraith'] },
    grave: { boss: 'graveLord', elite: 'graveKeeper', ids: ['cryptBat', 'corpseWax', 'risenBone', 'cryptSpider', 'ghoul', 'tombGolem', 'wailWraith'] },
  };
  for (const [region, bossFloor] of [['base', 10], ['inferno', 20], ['totem', 20], ['grave', 30]]) {
    const s = G.createRun('normal', 12);
    s.actThemes[G.actOf(bossFloor)] = region === 'base' ? null : region;
    s.floor = bossFloor; G.buildFloor(s); G.ensureBoard(s, 30);
    const boss = find(s, 'boss')[0];
    const wantBoss = bossFloor === 30 ? 'abyssSovereign' : bossFloor === 40 ? 'gatekeeper' : bossFloor === G.MAX_FLOOR ? 'heart' : R[region].boss;
    assert.equal(boss.mob.id, wantBoss, `${region} 的首领用错了`);
    assert.ok(G.RACES.includes(boss.mob.race), '首领必须有有效种族');
    for (const t of find(s, 'monster')) {
      assert.ok(R[region].ids.includes(t.mob.id), `${region} 出现外区杂兵 ${t.mob.id}`);
      assert.ok(G.RACES.includes(t.mob.race), `${t.mob.id} 缺有效种族`);
    }
  }
  for (const [region, floor] of [['base', 11], ['inferno', 11], ['totem', 21], ['grave', 21]]) {
    const s = G.createRun('normal', 13);
    s.actThemes[G.actOf(floor)] = region === 'base' ? null : region;
    s.floor = floor; G.buildFloor(s); G.ensureBoard(s, 30);
    assert.equal(find(s, 'elite')[0].mob.id, R[region].elite, `${region} 的精英用错了`);
  }
});

test('遗物掉落有节奏：守卫每 2 层一次，走完全程也拿不满池子', () => {
  const all = Array.from({ length: G.MAX_FLOOR }, (_, k) => k + 1);
  const guardDrops = all.filter((f) => G.isRelicFloor(f));
  const bossDrops = all.filter((f) => G.isBossFloor(f) && !G.isFinalFloor(f));
  assert.deepEqual(guardDrops, [2, 4, 6, 8, 12, 14, 16, 18, 22, 24, 26, 28, 32, 34, 36, 38, 42, 44, 46, 48]);
  assert.deepEqual(bossDrops, [10, 20, 30, 40]);
  const draws = guardDrops.length + bossDrops.length;
  assert.equal(G.RELIC_MAX_DRAWS, draws, '对外公布的次数上限应与实际掉落节奏一致');
  assert.ok(draws < G.RELICS.length, '全程抽取次数必须少于遗物池');
  assert.ok(draws <= G.RELICS.length * 0.5, '全程最多带走一半遗物，构筑才有取舍');
  assert.equal(new Set([...guardDrops, ...bossDrops]).size, draws, '每次掉落只触发一次');
});

test('守卫只在遗物层掉落：非遗物层给钥匙但不给抽取', () => {
  const s = fresh('normal', 94);
  for (const f of [3, 5, 7]) {
    atFloor(s, f);
    const elite = find(s, 'elite')[0];
    s.player.atk = 9999; s.player.hp = s.player.maxHp;
    G.tapTile(s, elite.i);
    const evs = G.attack(s, s.pendingCombat);
    assert.equal(evs.some((e) => e.type === 'relicDrop'), false, `第${f}层不该掉遗物`);
    assert.equal(elite.relicDrop, false);
    assert.equal(s.hasKey, true, `第${f}层仍然要掉钥匙`);
    assert.equal(s.relicChoices, null);
  }
  assert.equal(s.relics.length, 0);
});

test('存档序列化往返一致', () => {
  const s = fresh('normal', 55);
  G.toggleFlag(s, firstHidden(s));
  s.player.gold = 123;
  const back = G.deserialize(G.serialize(s));
  assert.ok(back);
  assert.deepEqual(back.player, s.player);
  assert.equal(back.tiles.length, G.SIZE);
  assert.equal(back.floor, s.floor);
  assert.equal(back.rng, s.rng);
  assert.equal(G.deserialize('{}'), null);
  assert.equal(G.deserialize('not json'), null);
  assert.equal(G.deserialize(JSON.stringify({ ...s, v: 1 })), null);
  // 读档后可继续操作（标记不消耗回合；插旗格也能直接点开）
  G.toggleFlag(back, firstHidden(back));
  G.tapTile(back, firstHidden(back));
  assert.ok(back.stats.turns > s.stats.turns);
});

test('随机性可复现：同种子同局面', () => {
  const a = G.createRun('normal', 2024);
  const b = G.createRun('normal', 2024);
  G.tapTile(a, 30); G.tapTile(b, 30);
  assert.deepEqual(a.tiles.map((t) => t.kind), b.tiles.map((t) => t.kind));
  const c = G.createRun('normal', 2025);
  G.tapTile(c, 30);
  assert.notDeepEqual(a.tiles.map((t) => t.kind), c.tiles.map((t) => t.kind));
});

test('模式切换与道具耗尽保护', () => {
  const s = fresh('normal', 3);
  G.setMode(s, 'flag'); assert.equal(s.mode, 'flag');
  G.setMode(s, 'flag'); assert.equal(s.mode, 'explore', '再次点击应取消');
  s.player.bombs = 0;
  G.setMode(s, 'bomb'); assert.equal(s.mode, 'explore');
  s.player.scrolls = 0;
  G.setMode(s, 'scroll'); assert.equal(s.mode, 'explore');
  s.player.bombs = 1;
  G.setMode(s, 'bomb'); assert.equal(s.mode, 'bomb');
  G.setMode(s, 'explore'); assert.equal(s.mode, 'explore');
});

test('击杀统计随进程增长', () => {
  const s = fresh('normal', 66);
  const gold0 = s.stats.goldEarned;
  s.player.atk = 9999;
  for (const t of find(s, 'monster').slice(0, 3)) {
    G.tapTile(s, t.i);
    if (s.pendingCombat >= 0) { s.player.hp = s.player.maxHp; G.attack(s, s.pendingCombat); }
  }
  assert.equal(s.stats.kills, 3);
  assert.ok(s.stats.goldEarned > gold0);
});

/* ─────────── 遗物 ─────────── */
function grant(s, id) {
  s.relicChoices = [id];
  const evs = G.chooseRelic(s, id);
  assert.ok(evs.some((e) => e.type === 'relicGain'), `遗物 ${id} 应可获得`);
}
const hiddenThreats = (s) => s.tiles.filter((t) => !t.revealed && ['monster', 'elite', 'trap', 'boss'].includes(t.kind));
function atFloor(s, f) { s.floor = f; G.buildFloor(s); G.tapTile(s, 30); G.closePending(s); return s; }

test('遗物表完整：84 件、id 唯一、分类与稀有度合法', () => {
  assert.equal(G.RELICS.length, 84);
  assert.equal(new Set(G.RELICS.map((r) => r.id)).size, 84);
  const byRarity = {};
  for (const r of G.RELICS) byRarity[r.rarity] = (byRarity[r.rarity] || 0) + 1;
  assert.deepEqual(byRarity, { common: 39, rare: 28, epic: 15, legendary: 2 }, '稀有度应呈普通多、史诗少的金字塔');
  for (const r of G.RELICS) {
    assert.ok(G.RELIC_CATS.includes(r.cat), `${r.id} 分类非法`);
    assert.ok(G.RELIC_RARITY[r.rarity], `${r.id} 稀有度非法`);
    assert.ok(G.relicName(r) && r.icon && G.relicDesc(r) && G.relicFlavor(r), `${r.id} 文案缺失`);
    assert.equal(G.relicById(r.id), r);
  }
  for (const cat of G.RELIC_CATS) assert.ok(G.RELICS.some((r) => r.cat === cat), `${cat} 类为空`);
});

test('稀有度随深度漂移：越深越容易抽到高品质遗物', () => {
  const w1 = G.relicRarityWeights(1);
  assert.deepEqual(w1, { common: 60, rare: 30, epic: 10 });
  const w30 = G.relicRarityWeights(G.MAX_FLOOR);
  assert.deepEqual(w30, { common: 30, rare: 45, epic: 30 });
  const mid = G.relicRarityWeights(16);
  assert.ok(mid.common < 60 && mid.common > 30, '普通权重应随深度递减');
  assert.ok(mid.epic > 10 && mid.epic < 30, '史诗权重应随深度递增');
  assert.deepEqual(G.relicRarityWeights(0), w1, '浅于第 1 层按第 1 层算');
  assert.deepEqual(G.relicRarityWeights(99), w30, '深于封顶层按第 30 层算');

  const epicShare = (floor) => {
    let epic = 0, all = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const s = G.createRun('normal', seed);
      s.floor = floor;
      G.offerRelics(s, []);
      for (const id of s.relicChoices) { all++; if (G.relicById(id).rarity === 'epic') epic++; }
    }
    return epic / all;
  };
  const shallow = epicShare(1), deep = epicShare(G.MAX_FLOOR);
  assert.ok(deep > shallow * 1.6, `深层史诗比例应显著更高（${deep.toFixed(3)} vs ${shallow.toFixed(3)}）`);
});

test('稀有度按档位权重抽取：实际比例贴合 60/30/10，而不是被各档件数带偏', () => {
  const shareAt = (floor) => {
    const bag = { common: 0, rare: 0, epic: 0 };
    let all = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = G.createRun('normal', seed);
      s.floor = floor;
      G.offerRelics(s, []);
      for (const id of s.relicChoices) { bag[G.relicById(id).rarity]++; all++; }
    }
    return { common: bag.common / all, rare: bag.rare / all, epic: bag.epic / all };
  };
  // 普通有 20 件、稀有 15 件：若按件数加权，普通占比会被抬到 70% 左右
  const s1 = shareAt(1);
  assert.ok(Math.abs(s1.common - 0.6) < 0.05, `浅层普通占比应接近 60%（实际 ${(s1.common * 100).toFixed(1)}%）`);
  assert.ok(Math.abs(s1.rare - 0.3) < 0.05, `浅层稀有占比应接近 30%（实际 ${(s1.rare * 100).toFixed(1)}%）`);
  const s30 = shareAt(G.MAX_FLOOR);
  assert.ok(Math.abs(s30.epic - 0.3) < 0.06, `深层史诗占比应接近 30%（实际 ${(s30.epic * 100).toFixed(1)}%）`);
});

test('结绳：识破时每面插对的旗额外换经验', () => {
  const full = solveWith('all', ['tally']);
  assert.equal(full.sv.xp, G.SOLVE_PERFECT_XP + full.threats.length * G.RELIC_TALLY_XP);
  const partial = solveWith(2, ['tally']);
  assert.equal(partial.sv.xp, 2 * G.RELIC_TALLY_XP, '非完美识破也按旗数给经验');
  const none = solveWith(0, ['tally']);
  assert.equal(none.sv.xp, 0, '一面旗都没插对时不发经验');
});

test('编年史：完美识破回复生命上限的 15%，非完美不触发', () => {
  for (const [flags, expected] of [['all', true], [1, false]]) {
    const { s, last } = nearlySolved('normal', 21, 4);
    grant(s, 'chronicle');
    const threats = s.tiles.filter((t) => THREATS.includes(t.kind) && !t.revealed);
    const n = flags === 'all' ? threats.length : flags;
    plantFlags(s, threats.slice(0, n));
    s.player.hp = s.player.maxHp - 20;
    const out = G.tapTile(s, last.i);
    const healed = out.filter((e) => e.type === 'heal').reduce((a, e) => a + e.amount, 0);
    if (expected) assert.equal(healed, Math.ceil(s.player.maxHp * G.RELIC_CHRONICLE_HEAL));
    else assert.equal(healed, 0);
  }
});

test('噬心：击杀累积生命上限，封顶后不再增长', () => {
  const s = fresh('normal', 105);
  grant(s, 'heartEater');
  s.player.atk = 9999;
  s.player.xpNext = 1e9; // 排除升级带来的生命上限增长
  const max0 = s.player.maxHp;
  let kills = 0;
  for (const f of [2, 3, 4, 5, 6, 7]) {
    atFloor(s, f);
    for (const t of find(s, 'monster')) {
      if (kills > G.RELIC_HEART_CAP) break;
      s.player.hp = s.player.maxHp;
      G.tapTile(s, t.i);
      if (s.pendingCombat >= 0) { G.attack(s, s.pendingCombat); kills++; }
    }
    if (kills > G.RELIC_HEART_CAP) break;
  }
  assert.ok(kills > G.RELIC_HEART_CAP, '需要多杀一只来验证封顶');
  assert.equal(s.relicState.heart, G.RELIC_HEART_CAP);
  assert.equal(s.player.maxHp, max0 + G.RELIC_HEART_GAIN * G.RELIC_HEART_CAP);
});

test('战纹：攻击 +2，生命上限 −4', () => {
  const s = fresh('normal', 107);
  const atk0 = s.player.atk, max0 = s.player.maxHp;
  grant(s, 'warPaint');
  assert.equal(s.player.atk, atk0 + G.RELIC_PAINT_ATK);
  assert.equal(s.player.maxHp, Math.max(8, max0 - G.RELIC_PAINT_HP), '战纹扣上限有 8 的下限');
  assert.ok(s.player.hp <= s.player.maxHp, '当前生命不能超过新上限');
});

test('普通平地件：磨刀石 +1 攻、护心骨 +1 防、血囊 +6 生命上限', () => {
  const s = fresh('normal', 109);
  const atk0 = s.player.atk, def0 = s.player.def;
  s.player.hp = s.player.maxHp - 10;
  const max0 = s.player.maxHp, cur0 = s.player.hp;
  grant(s, 'whetstone');
  grant(s, 'ribguard');
  grant(s, 'bloodSac');
  assert.equal(s.player.atk, atk0 + G.RELIC_WHETSTONE_ATK);
  assert.equal(s.player.def, def0 + G.RELIC_RIB_DEF);
  assert.equal(s.player.maxHp, max0 + G.RELIC_BLOOD_SAC_HP);
  assert.equal(s.player.hp, cur0 + G.RELIC_BLOOD_SAC_HP, '血囊同时回满新增的上限');
});

test('荆棘甲：反伤 1 点，与反震甲线性叠加；甲衬提供 1 点固定减伤', () => {
  const s = fresh('normal', 110);
  grant(s, 'thornMail');
  assert.equal(s.player.thorns, G.RELIC_THORN_MAIL);
  grant(s, 'recoilMail');
  assert.equal(s.player.thorns, G.RELIC_RECOIL + G.RELIC_THORN_MAIL);
  const s2 = fresh('normal', 110);
  grant(s2, 'spikedMail');
  assert.equal(s2.player.takeFlat, G.RELIC_PADDED_REDUCE);
  assert.equal(s2.player.thorns, 0);
});

test('理智：偷袭大量扣、受伤少量扣，低理智会降攻防', () => {
  const s = arena(160);
  assert.equal(s.player.sanity, G.SANITY_START);
  const t = putMob(s, 22, { hp: 99, atk: 3, def: 0 });
  s.player.def = 0;
  G.tapTile(s, 22);
  assert.equal(s.player.sanity, G.SANITY_START - 2, '偷袭扣 2 点理智');
  s.player.sanity = 61;
  G.loseSanity(s, 2, []);
  assert.equal(G.sanityState(s), 'panic');
  const base = s.player.atk;
  assert.equal(G.atkOf(s), Math.max(1, base - 1), '恐慌攻击 −1');
  s.player.def = 4;
  G.loseSanity(s, 40, []);
  assert.equal(s.player.sanity, 19);
  assert.equal(G.sanityState(s), 'despair');
  assert.equal(G.atkOf(s), Math.max(1, base - 2), '绝望攻击再 −1');
  assert.equal(G.defOf(s), Math.max(0, s.player.def - 1), '绝望防御 −1');
});

test('理智归零：进入崩溃但不死亡，攻防惩罚可叠加破防并随理智恢复', () => {
  const s = arena();
  const p = s.player;
  Object.assign(p, { atk: 10, def: 8, hp: 30, maxHp: 30, sanity: 1 });
  G.applyDefBreak(s);
  const out = [];
  G.loseSanity(s, 10, out);
  assert.equal(p.sanity, 0);
  assert.equal(s.status, 'playing');
  assert.equal(s.ending, null);
  assert.equal(p.maxHp, 30, '永久上限不变');
  assert.equal(G.maxHpOf(p), 21, '崩溃有效上限降低 30%');
  assert.equal(p.hp, 21);
  assert.deepEqual(out.map(e => e.type), ['sanity']);
  assert.equal(G.sanityState(s), 'breakdown');
  assert.equal(G.atkOf(s), 6);
  assert.equal(G.defOf(s), 4, '崩溃防御 −3，与破防 −1 叠加');
  G.loseSanity(s, 10, out);
  assert.equal(out.length, 1, '持续在 0 不重复触发状态，也不产生伤害');

  const loaded = G.deserialize(G.serialize(s));
  assert.ok(loaded);
  assert.equal(G.sanityState(loaded), 'breakdown');
  assert.equal(G.defOf(loaded), 4, '继续游戏时重建惩罚');
  G.gainSanity(loaded, 1, []);
  assert.equal(G.sanityState(loaded), 'despair');
  assert.equal(G.atkOf(loaded), 8);
  assert.equal(G.defOf(loaded), 6);
  assert.equal(G.maxHpOf(loaded.player), 26);
  assert.equal(loaded.player.hp, 21, '脱离崩溃只恢复上限，不回填生命');
  G.gainSanity(loaded, 19, []);
  assert.equal(G.sanityState(loaded), 'panic');
  assert.equal(G.defOf(loaded), 7, '离开绝望后只保留原有破防');
  assert.equal(G.maxHpOf(loaded.player), 30);
  assert.equal(loaded.player.hp, 21);
});

test('崩溃时仍能出手并下楼，降攻防进入实战预演，生命归零仍结算失败', () => {
  const s = arena();
  const t = putMob(s, 0, { hp: 25, atk: 7 });
  t.revealed = true;
  Object.assign(s.player, { atk: 10, def: 8, hp: 30, maxHp: 30, sanity: 1 });
  G.loseSanity(s, 1, []);
  const f = G.previewStrike(s, 0);
  assert.equal(f.deal, 6);
  assert.equal(f.take, 2);
  G.strike(s, 0);
  assert.equal(t.mob.hp, 19);
  assert.equal(s.player.hp, G.maxHpOf(s.player) - f.take);
  s.stairsFound = true;
  assert.ok(G.tryDescend(s).some(e => e.type === 'descend'));
  assert.equal(s.floor, 2);
  assert.equal(s.player.sanity, 0);

  s.player.hp = 1;
  G.applyPoison(s, 1);
  const events = [];
  G.tickStatuses(s, events);
  assert.equal(s.ending, 'failure');
  assert.equal(s.deathCause, 'poison');
  assert.ok(events.some(e => e.type === 'death'));
});

test('状态：燃烧可被护盾吸收，中毒无视护盾，解毒药剂清除', () => {
  const s = fresh('normal', 161);
  s.player.hp = s.player.maxHp = 20;
  s.player.shield = 2;
  s.player.burn = { turns: 2, dmg: 2 };
  G.tickStatuses(s, []);
  assert.equal(s.player.shield, 0, '燃烧第一口被护盾吃掉');
  assert.equal(s.player.hp, 20);
  G.tickStatuses(s, []);
  assert.equal(s.player.hp, 19, '燃烧第二口落到生命');
  s.player.poison = { turns: 10, dmg: 2 };
  s.player.shield = 5;
  G.tickStatuses(s, []);
  assert.equal(s.player.hp, 17, '中毒无视护盾并按技能值扣血');
  s.player.gold = 100;
  G.buy(s, 'antidote');
  assert.equal(s.player.poison, null);
  grant(s, 'wormwood');
  G.applyPoison(s, 3);
  assert.equal(s.player.poison.dmg, 2, '苦艾囊降低中毒伤害');
  assert.equal(s.player.poison.turns, 10);
});

test('状态来源：偷袭的蜘蛛施毒、小 BOSS 还手破防；专注与英勇加攻', () => {
  const s = arena(162);
  s.player.maxHp = s.player.hp = 30;
  const t = putMob(s, 22, { hp: 99, maxHp: 99, atk: 1, def: 0, icon: 'spider', mini: true, poison: 2 });
  s.player.def = 0;
  G.tapTile(s, 22);
  assert.ok(s.player.poison, '偷袭的蜘蛛会施毒');
  assert.ok(s.player.defBreak, '小 BOSS 还手时破防');
  assert.ok(G.defOf(s) < s.player.def || s.player.def === 0);
  s.player.sanity = 80;
  s.player.focus = G.FOCUS_TURNS;
  assert.equal(G.atkOf(s), s.player.atk + 1, '专注攻击 +1');
  s.player.sanity = 81;
  assert.equal(G.atkOf(s), s.player.atk + 2, '英勇再 +1');
});

test('护盾：先于生命承伤，每层重置，守夜灯每层补 2', () => {
  const s = fresh('normal', 130);
  grant(s, 'wardLantern');
  s.floor = 2; G.buildFloor(s);
  assert.equal(s.player.shield, G.RELIC_SHIELD_LANTERN);
  s.player.def = 0;
  const t = putMob(s, 22, { hp: 99, maxHp: 99, atk: 3, def: 0 });
  s.player.shield = 2;
  const f = G.forecastOnce(s.player, t.mob);
  assert.equal(f.absorb, 2, '护盾先吃这一口');
  assert.equal(f.take, f.perHit - 2);
  G.strike(s, 22);
  assert.equal(s.player.shield, 0, '护盾被打空');
  s.floor = 3; G.buildFloor(s);
  assert.equal(s.player.shield, G.RELIC_SHIELD_LANTERN, '新层重新发盾');
});

test('护盾药剂：购买立刻加盾，盾芯额外 +2，城垛在盾大于 0 时攻击 +1', () => {
  const s = fresh('normal', 131);
  s.player.gold = 100;
  const base = G.atkOf(s);
  G.buy(s, 'shield');
  assert.equal(s.player.shield, G.SHIELD_POTION_GAIN);
  grant(s, 'shieldCore');
  s.player.shield = 0;
  G.buy(s, 'shield');
  assert.equal(s.player.shield, G.SHIELD_POTION_GAIN + G.RELIC_SHIELD_CORE_BONUS);
  grant(s, 'bastion');
  assert.equal(G.atkOf(s), base + 1);
  s.player.shield = 0;
  assert.equal(G.atkOf(s), base, '盾空了城垛不再加攻');
});


test('隐藏事件位置：转盘、流血匣子与地底小屋同局不同层，且都不在 Boss 层', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const w = G.wheelFloorFor(seed), s = G.sacrificeFloorFor(seed), h = G.hutFloorFor(seed);
    assert.ok(w >= 6 && w <= 24 && !G.isBossFloor(w));
    assert.ok(s >= 4 && s <= 26 && !G.isBossFloor(s));
    assert.ok(h >= 4 && h <= 24 && !G.isBossFloor(h));
    assert.notEqual(w, s);
    assert.notEqual(h, w);
    assert.notEqual(h, s);
  }
});

test('地底小屋：本局一次，随机给三样奖励并额外给一页日记', () => {
  const seed = 150;
  const f = G.hutFloorFor(seed);
  const s = fresh('normal', seed);
  s.floor = f; G.buildFloor(s); G.ensureBoard(s, 30);
  const hut = find(s, 'hut')[0];
  assert.ok(hut && !hut.revealed, '小屋应藏在砖下，翻开后才出现');
  assert.equal(s.pendingHut, -1);
  s.player.maxHp = 40; s.player.hp = 10;
  s.player.sanity = 40;
  s.player.potions = 0; s.player.magicPotions = 0; s.player.gold = 0;
  s.logFound = [];
  const evs = G.hutEnter(s, hut.i);
  const res = evs.find((e) => e.type === 'hut');
  assert.ok(res, '应返回小屋结算');
  assert.equal(res.picks.length, 3, '随机三样');
  assert.equal(new Set(res.picks).size, 3, '三样不重复');
  for (const p of res.picks) assert.ok(['heal', 'sanity', 'potion', 'magic', 'gold'].includes(p));
  assert.equal(s.player.hp, res.picks.includes('heal') ? 30 : 10, '只有抽到治疗才回血');
  assert.equal(s.player.sanity, res.picks.includes('sanity') ? 60 : 40, '只有抽到理智才恢复');
  assert.equal(s.player.potions, res.picks.includes('potion') ? 1 : 0);
  assert.equal(s.player.magicPotions, res.picks.includes('magic') ? 1 : 0);
  if (res.picks.includes('gold')) assert.ok(s.player.gold >= 1 && s.player.gold <= 20);
  else assert.equal(s.player.gold, 0);
  assert.equal(s.logFound.length, 1, '日记始终额外给一页');
  assert.equal(s.hutUsed, true);
  assert.equal(hut.used, true);
  assert.ok(evs.some((e) => e.type === 'logPage'));
  // 再点一次不能重复领奖
  const gold = s.player.gold, potions = s.player.potions, magic = s.player.magicPotions;
  const again = G.hutEnter(s, hut.i);
  assert.equal(again.length, 0);
  assert.equal(s.player.gold, gold);
  assert.equal(s.player.potions, potions);
  const restored = G.deserialize(G.serialize(s));
  assert.equal(restored.hutUsed, true);
  assert.equal(restored.player.magicPotions, magic, '魔法药剂要能随存档保留');
});

test('解毒药剂：手动服用只清中毒，不中毒时不浪费', () => {
  const s = fresh('normal', 151);
  s.player.antidotes = 1;
  s.player.poison = { turns: 5, dmg: 4 };
  G.useAntidote(s);
  assert.equal(s.player.antidotes, 0);
  assert.equal(s.player.poison, null);
  s.player.antidotes = 1;
  G.useAntidote(s);
  assert.equal(s.player.antidotes, 1, '没有中毒时不该消耗');
  s.player.antidotes = 0;
  assert.ok(G.useAntidote(s).some((e) => e.type === 'deny'));
});

test('隐藏事件藏在砖下：第一次翻开只发现，第二次点击才进入', () => {
  const s = fresh('normal', 150);
  G.ensureBoard(s, 30);
  for (const [kind, field] of [['wheel', 'pendingWheel'], ['sacrifice', 'pendingSacrifice']]) {
    const i = 5;
    const t = s.tiles[i];
    t.kind = kind; t.revealed = false; t.used = false; t.fire = false; t.flagged = false;
    s.pendingWheel = -1; s.pendingSacrifice = -1;
    const first = G.tapTile(s, i);
    assert.equal(t.revealed, true, '第一次点击应只翻开');
    assert.equal(s[field], -1, '翻开时不能自动弹窗');
    assert.ok(first.some((e) => e.type === 'discover'), '应给出发现反馈');
    const second = G.tapTile(s, i);
    assert.equal(s[field], i, '第二次点击才进入');
    assert.ok(second.some((e) => e.type === kind));
    G.closePending(s);
  }
});

test('转盘：结果落在权重表内，厄运人偶会降面板并标记本局诅咒', () => {
  let doll = null;
  for (let seed = 1; seed <= 300 && !doll; seed++) {
    const s = fresh('normal', seed);
    const t = s.tiles[0];
    t.kind = 'wheel'; t.revealed = true; t.used = false;
    const evs = G.spinWheel(s, 0);
    assert.ok(evs.some((e) => e.type === 'wheelResult'));
    assert.equal(t.used, true);
    assert.equal(s.wheelUsed, true);
    assert.equal(G.WHEEL_OUTCOMES[t.wheelIndex].id, t.wheelOutcome);
    if (t.wheelOutcome === 'doll') doll = s;
  }
  assert.ok(doll, '300 个种子里应至少有一次厄运人偶');
  assert.equal(doll.doll, true);
  assert.ok(doll.player.maxHp >= 1);
});

test('流血的匣子：分段伸手扣血递增，可随时收手，攻击不足砸不开', () => {
  const s = fresh('normal', 140);
  const t = s.tiles[0];
  t.kind = 'sacrifice'; t.revealed = true; t.used = false;
  s.player.maxHp = 60; s.player.hp = 60;
  G.boxChoose(s, 0, 'reach');
  assert.equal(s.player.hp, 55, '第一段扣 5');
  assert.equal(s.box.stage, 1);
  assert.equal(G.relicById(s.relics.at(-1)).rarity, 'common');
  G.boxChoose(s, 0, 'reach');
  assert.equal(s.player.hp, 45, '第二段扣 10');
  assert.equal(s.box.stage, 2);
  assert.equal(G.relicById(s.relics.at(-1)).rarity, 'rare');
  G.boxChoose(s, 0, 'stop');
  assert.equal(s.pendingSacrifice, -1);
  assert.equal(t.kind, 'empty', '收手后匣子消失');
  assert.equal(t.used, true);
  assert.equal(s.box.done, true);
  const s3 = fresh('normal', 143);
  const t3 = s3.tiles[0]; t3.kind = 'sacrifice'; t3.revealed = true;
  s3.player.maxHp = 60; s3.player.hp = 60;
  s3.player.atk = G.BOX_BREAK_ATK - 1;
  G.boxChoose(s3, 0, 'attack');
  assert.equal(t3.kind, 'sacrifice', '攻击不够时匣子毫发无损');
  s3.player.atk = G.BOX_BREAK_ATK;
  G.boxChoose(s3, 0, 'attack');
  assert.equal(t3.kind, 'monster');
  assert.equal(t3.boxBroken, true);
  assert.equal(s3.forcedCombat, 0, '砸开必战');
  const s2 = fresh('normal', 142);
  const t2 = s2.tiles[0]; t2.kind = 'sacrifice'; t2.revealed = true;
  s2.player.hp = 5;
  const evs2 = G.boxChoose(s2, 0, 'reach');
  assert.ok(!evs2.some((e) => e.type === 'boxReach'), '血不够时拒绝伸手');
  assert.equal(s2.player.hp, 5);
});

test('抢劫：连点 10 次买不起的遗物开启，战胜店主拿走剩余货，本局封店', () => {
  const s = fresh('normal', 141);
  const t = s.tiles[0];
  t.kind = 'shopRelic'; t.revealed = true; t.used = false;
  t.relicOffer = ['whetstone', 'ribguard', 'bloodSac'];
  t.stock = { relic: 3 };
  s.player.gold = 0;
  for (let k = 0; k < 10; k++) G.eventBuy(s, 0, 'relic', 'whetstone');
  assert.equal(t.robbery, true);
  const evs = G.robShop(s, 0);
  assert.ok(evs.some((e) => e.type === 'robbery'));
  assert.equal(t.kind, 'monster');
  assert.equal(s.shopRobbed, true);
  assert.equal(s.forcedCombat, 0);
  t.mob.hp = 1;
  G.strike(s, 0);
  assert.deepEqual(s.relics.sort(), ['bloodSac', 'ribguard', 'whetstone'].sort());
  assert.equal(t.robLoot, null);
});

test('号旗：旗子上限 +1，可与旗手纹章叠加', () => {
  const s = fresh('normal', 111);
  const base = G.flagCap(s);
  grant(s, 'pennant');
  assert.equal(G.flagCap(s), base + G.RELIC_PENNANT_FLAGS);
  grant(s, 'bannerBearer');
  assert.equal(G.flagCap(s), base + G.RELIC_PENNANT_FLAGS + G.RELIC_FLAG_BONUS);
});

test('战利品袋：每次击杀额外获得固定金币', () => {
  const s = fresh('normal', 112);
  grant(s, 'lootSack');
  s.player.atk = 9999;
  atFloor(s, 3);
  const t = find(s, 'monster')[0];
  s.player.hp = s.player.maxHp;
  G.tapTile(s, t.i);
  const gold0 = s.player.gold;
  const evs = G.attack(s, s.pendingCombat);
  const gained = evs.filter((e) => e.type === 'gold').reduce((a, e) => a + e.amount, 0);
  assert.equal(gained, t.mob.gold + G.RELIC_LOOT_SACK_GOLD);
  assert.equal(s.player.gold, gold0 + gained);
});

test('赏金令：每次击杀额外 5 金币，与战利品袋叠加', () => {
  const s = fresh('normal', 112);
  grant(s, 'bounty'); grant(s, 'lootSack');
  s.player.atk = 9999;
  atFloor(s, 3);
  const t = find(s, 'monster')[0];
  s.player.hp = s.player.maxHp;
  G.tapTile(s, t.i);
  const gold0 = s.player.gold;
  const evs = G.attack(s, s.pendingCombat);
  const gained = evs.filter((e) => e.type === 'gold').reduce((a, e) => a + e.amount, 0);
  assert.equal(gained, t.mob.gold + G.RELIC_BOUNTY_GOLD + G.RELIC_LOOT_SACK_GOLD);
  assert.equal(s.player.gold, gold0 + gained);
});

test('点金手：攻防随持有金币升降，花掉即收回且不重复叠加', () => {
  const s = fresh('normal', 114);
  s.player.gold = 95;
  grant(s, 'midas');
  assert.equal(s.player.goldBonus, 3);
  assert.equal(s.player.atk, 2 + 3);
  assert.equal(s.player.def, 0 + 3);

  atFloor(s, 3);
  assert.equal(s.player.atk, 2 + 3, '反复同步不应越叠越多');
  assert.equal(s.player.def, 0 + 3);

  const ch = putChest(s, s.tiles.find((t) => !t.revealed && t.kind === 'empty').i);
  ch.revealed = true;
  s.player.gold = 155;
  G.syncRelicMods(s);
  assert.equal(s.player.goldBonus, 3, '点金手封顶 3 点');
  assert.equal(s.player.atk, 2 + 3);
  assert.equal(s.player.def, 0 + 3);

  s.player.gold = G.shopPrice(s, 'scroll') + 10;
  G.buy(s, 'scroll');
  assert.equal(s.player.goldBonus, 0, '花到 12 以下，加成收回');
  assert.equal(s.player.atk, 2);
  assert.equal(s.player.def, 0);

  const back = G.deserialize(G.serialize(s));
  assert.equal(back.player.goldBonus, 0, '存档往返保留派生值');
  G.buildFloor(back);
  assert.equal(back.player.atk, 2, '读档后重算不重复计入');
});

test('矿脉契与高利贷：下行固定金币与封顶的利息', () => {
  const s = fresh('normal', 115);
  grant(s, 'deed'); grant(s, 'usury');
  s.player.gold = 245;
  s.stairsFound = true;
  const g0 = s.player.gold;
  G.tryDescend(s);
  const base = G.floorGold(1);
  assert.equal(s.player.gold - g0, Math.min(G.RELIC_INTEREST_CAP, Math.floor(245 * G.RELIC_INTEREST_RATE)) + base + G.RELIC_DEED_GOLD);
  assert.ok(s.log.some((l) => l.k === 'log.usury' && l.p.n === G.RELIC_INTEREST_CAP), '高本金触发利息上限');

  const b = fresh('normal', 116);
  grant(b, 'deed'); grant(b, 'prospector');
  b.stairsFound = true;
  const gb = b.player.gold;
  G.tryDescend(b);
  assert.equal(b.player.gold - gb, G.floorGold(1) * 2 + G.RELIC_DEED_GOLD, '探矿罗盘只翻倍通关奖励');

  const c = fresh('normal', 117);
  grant(c, 'usury');
  c.player.gold = 0;
  c.stairsFound = true;
  G.tryDescend(c);
  assert.ok(!c.log.some((l) => l.k === 'log.usury'), '没有金币就不刷利息日志');
});

test('骨甲：按生命上限派生固定减伤，封顶后不再增长', () => {
  const s = fresh('normal', 106);
  grant(s, 'bonePlate');
  s.player.gold = 9999;
  s.player.maxHp = 74; s.player.hp = 74;
  s.bought.elixir = 0;
  G.buy(s, 'elixir');
  assert.equal(s.player.maxHp, 74 + G.SHOP_ELIXIR_HP);
  assert.equal(s.player.takeFlat, Math.min(G.RELIC_PLATE_CAP, Math.floor(s.player.maxHp / G.RELIC_PLATE_STEP)));
  s.player.maxHp = 300; s.player.hp = 300;
  G.buy(s, 'elixir');
  assert.equal(s.player.takeFlat, G.RELIC_PLATE_CAP);
  const mob = find(s, 'monster')[0];
  const bare = { ...s.player, takeFlat: 0 };
  const base = G.forecast(bare, mob.mob).take;
  const expect = base > 0 ? Math.max(1, base - G.RELIC_PLATE_CAP) : 0;
  assert.equal(G.forecast(s.player, mob.mob).take, expect, '预演读到的就是这份减伤，且不会压成 0');
});

test('干粮：下行时额外回复生命上限的 7%', () => {
  const s = fresh('normal', 108);
  grant(s, 'rations');
  s.floor = 2; G.buildFloor(s);
  s.stairsFound = true; s.hasKey = true;
  s.player.hp = 1;
  const maxHp = s.player.maxHp;
  const out = G.tryDescend(s);
  const healed = out.filter((e) => e.type === 'heal').reduce((a, e) => a + e.amount, 0);
  assert.equal(healed, Math.ceil(maxHp * G.BAL.descendPct) + Math.ceil(maxHp * G.RELIC_RATION_HEAL));
  assert.ok(s.log.some((l) => l.k === 'log.rations'));
});

test('火把：炸弹清除目标额外获得金币，炸弹售价减半', () => {
  const s = fresh('normal', 109);
  const price0 = G.shopPrice(s, 'bomb');
  grant(s, 'torch');
  assert.equal(G.shopPrice(s, 'bomb'), Math.max(5, Math.round(price0 * G.RELIC_TORCH_SHOP / 5) * 5));
  const t = find(s, 'monster')[0];
  s.tiles[t.i].revealed = true;
  s.player.bombs = 1;
  G.setMode(s, 'bomb');
  const gold0 = s.player.gold;
  const loot = t.mob.gold;
  G.tapTile(s, t.i);
  assert.equal(s.player.gold, gold0 + loot + G.RELIC_TORCH_GOLD, '火把额外金币之外，击杀金币照常结算');
});

test('静默誓约：生命上限 +30、防御 +3、攻击 −2，不再惩罚治疗', () => {
  const s = fresh('normal', 110);
  const max0 = s.player.maxHp, def0 = s.player.def, atk0 = s.player.atk;
  grant(s, 'vow');
  assert.equal(s.player.maxHp, max0 + G.RELIC_VOW_HP);
  assert.equal(s.player.def, def0 + G.RELIC_VOW_DEF);
  assert.equal(s.player.atk, Math.max(1, atk0 - G.RELIC_VOW_ATK));
  s.player.hp = 1;
  s.player.potions = 1;
  const healed = G.usePotion(s).filter((e) => e.type === 'heal').reduce((a, e) => a + e.amount, 0);
  assert.equal(healed, Math.ceil(s.player.maxHp * G.BAL.potionPct), '药水应恢复全额');
  s.player.hp = 1;
  const altar = s.tiles.find((t) => t.kind === 'empty' && !t.revealed);
  altar.kind = 'altar'; altar.used = false;
  const pray = G.altarChoose(s, altar.i, 'pray').filter((e) => e.type === 'heal').reduce((a, e) => a + e.amount, 0);
  assert.equal(pray, Math.ceil(s.player.maxHp * G.BAL.prayPct), '祈祷应恢复全额');
});

test('击杀钥匙守卫只掉钥匙；宝箱开箱才进三选一', () => {
  const s = fresh('normal', 91);
  atFloor(s, 2);
  const elite = find(s, 'elite')[0];
  s.player.atk = 9999; s.player.hp = s.player.maxHp;
  G.tapTile(s, elite.i);
  const evs = G.attack(s, s.pendingCombat);
  assert.ok(evs.some((e) => e.type === 'key'), '守卫掉钥匙');
  assert.equal(s.hasKey, true);
  assert.equal(s.relicChoices, null, '守卫不掉遗物');
  assert.equal(elite.kind, 'elite', '守卫不会变成宝箱');

  // 宝箱本身（关底 Boss / 寻宝铃 / 探险家发现）开箱进三选一
  const c = fresh('normal', 91);
  const chest = putChest(c, c.tiles.find((t) => !t.revealed && t.kind === 'empty').i);
  const pickupEvs = G.tapTile(c, chest.i);
  assert.ok(pickupEvs.some((e) => e.type === 'discover'));
  assert.equal(c.relicChoices, null, '翻开只是看见');
  G.tapTile(c, chest.i);
  assert.equal(chest.used, true, '开箱后变空箱');
  assert.equal(c.relicChoices.length, G.RELIC_DRAW_COUNT);
  assert.equal(new Set(c.relicChoices).size, 3, '三个选项互不相同');
  const invalid = G.RELICS.find((r) => !c.relicChoices.includes(r.id)).id;
  assert.deepEqual(G.chooseRelic(c, invalid), [], '不在选项中的遗物不能被选');
  assert.ok(c.relicChoices, '非法选择后抽取仍应挂起');
  const pick = c.relicChoices[1];
  G.chooseRelic(c, pick);
  assert.deepEqual(c.relics, [pick]);
  assert.equal(c.relicChoices, null);
  assert.deepEqual(G.chooseRelic(c, pick), [], '不能重复领取同一次抽取');
});

test('炸弹炸死钥匙守卫同样只掉钥匙；遗物抽取不会重复给已拥有的', () => {
  const s = fresh('normal', 92);
  s.player.bombs = 9;
  for (const f of [2, 3, 6]) {
    atFloor(s, f);
    const elite = find(s, 'elite')[0];
    if (!elite) continue;
    elite.mob.hp = elite.mob.maxHp = 1;
    s.tiles[elite.i].revealed = true;
    G.setMode(s, 'bomb');
    const evs = G.tapTile(s, elite.i);
    assert.ok(evs.some((e) => e.type === 'key'), `第${f}层守卫应掉钥匙`);
    assert.equal(s.hasKey, true);
    assert.equal(s.relicChoices, null, '炸弹击杀也不掉遗物');
  }

  const c = fresh('normal', 93);
  for (let k = 0; k < 3; k++) {
    const chest = putChest(c, c.tiles.find((t) => !t.revealed && t.kind === 'empty').i);
    G.tapTile(c, chest.i); G.tapTile(c, chest.i);
    for (const id of c.relicChoices) assert.ok(!c.relics.includes(id), `抽到了已拥有的 ${id}`);
    G.chooseRelic(c, c.relicChoices[0]);
  }
  assert.equal(new Set(c.relics).size, c.relics.length);
});

test('遗物重置：每批 25 金币起、每次 +20，典当票减 5 且不会为负', () => {
  const s = fresh('normal', 95);
  s.player.gold = 40;
  G.offerRelics(s, []);
  const first = s.relicChoices.slice();
  assert.equal(G.relicRerollCost(s), 5);
  const evs = G.rerollRelics(s);
  assert.ok(evs.some((e) => e.type === 'reroll' && e.cost === 5));
  assert.equal(s.player.gold, 35);
  assert.equal(s.relicReroll, 1);
  assert.equal(s.relicChoices.length, G.RELIC_DRAW_COUNT);
  for (const id of s.relicChoices) {
    assert.ok(!s.relics.includes(id), '重置不会给到已拥有的遗物');
    assert.ok(!first.includes(id), '重置应换一批新选项');
  }
  assert.equal(G.relicRerollCost(s), 9);

  s.player.gold = 2;
  const before = s.relicChoices.slice();
  assert.ok(G.rerollRelics(s).some((e) => e.type === 'deny'), '金币不够时拒绝重置');
  assert.deepEqual(s.relicChoices, before);
  assert.equal(s.player.gold, 2, '拒绝时不能扣钱');

  grant(s, 'pawnTicket');
  G.offerRelics(s, []);
  assert.equal(G.relicRerollCost(s), 0, '典当票让每批首次重置免费');
  s.player.gold = 20;
  G.rerollRelics(s);
  assert.equal(s.player.gold, 20);
  assert.equal(G.relicRerollCost(s), 4);

  assert.deepEqual(G.rerollRelics(G.createRun('normal', 1)), [], '没有挂起的抽取时不能重置');
});

test('遗物抽取可复现：同种子同选项', () => {
  const run = (seed) => {
    const s = fresh('normal', seed);
    atFloor(s, 2);
    const chest = putChest(s, s.tiles.find((t) => !t.revealed && t.kind === 'empty').i);
    G.tapTile(s, chest.i); G.tapTile(s, chest.i);
    return s.relicChoices.join(',');
  };
  assert.equal(run(4242), run(4242));
});

test('甲衬：固定减伤 1 点；减免有底线，预演等于实际结算', () => {
  const s = fresh('normal', 93);
  s.player.def = 0;
  s.player.atk = 2;
  grant(s, 'spikedMail');
  assert.equal(s.player.takeFlat, G.RELIC_PADDED_REDUCE);
  const t = putMob(s, 22, { hp: 99, maxHp: 99, atk: 1, def: 0 });
  t.revealed = true;
  const f = G.forecastOnce(s.player, t.mob);
  assert.equal(f.take, 1, '减伤不能把这一口压成 0');
  const before = s.player.hp;
  const evs = G.strike(s, 22);
  const dmg = evs.filter((e) => e.type === 'damage').reduce((a, e) => a + e.amount, 0);
  assert.equal(dmg, f.take, '实际扣血等于预演');
  assert.equal(before - s.player.hp, f.take);
});

test('破守者：对精英与龙王造成的伤害 +100，普通怪物不变', () => {
  const s = fresh('normal', 94);
  atFloor(s, 6);
  const elite = find(s, 'elite')[0];
  const small = find(s, 'monster')[0];
  const e0 = G.forecast(s.player, elite.mob);
  const m0 = G.forecast(s.player, small.mob);
  grant(s, 'guardianBane');
  assert.equal(G.forecast(s.player, elite.mob).deal, e0.deal + G.RELIC_ELITE_DMG, '精英每击 +100');
  assert.ok(G.forecast(s.player, elite.mob).rounds < e0.rounds || e0.rounds === 1, '精英应更快被打死');
  assert.equal(G.forecast(s.player, small.mob).deal, m0.deal, '小怪伤害不应变化');
  assert.equal(G.forecast(s.player, small.mob).take, m0.take, '小怪承伤不应变化');
});

test('势如破竹：每层首杀免伤、之后恢复、下行重置', () => {
  const s = fresh('normal', 95);
  atFloor(s, 5);
  grant(s, 'momentum');
  assert.equal(s.player.freeKill, true);
  const mob = find(s, 'monster').find((t) => G.forecast({ ...s.player, freeKill: false }, t.mob).take > 0);
  assert.equal(G.forecast(s.player, mob.mob).take, 0, '首杀预演应为 0');
  s.player.hp = s.player.maxHp;
  G.tapTile(s, mob.i); G.attack(s, s.pendingCombat);
  assert.equal(s.player.freeKill, false);
  assert.equal(s.relicState.firstKill, true);
  const next = find(s, 'monster').find((t) => t.mob.hp > 0 && G.forecast(s.player, t.mob).take > 0);
  assert.ok(next, '第二次击杀应正常承伤');
  s.stairsFound = true; s.hasKey = true;
  G.tryDescend(s);
  assert.equal(s.player.freeKill, true, '下行后首杀额度应重置');
  assert.equal(s.relicState.firstKill, false);
});

test('陷阱遗物：钉底靴伤害减半、猫步 3 次充能免伤、拾荒爪按陷阱旗给金币', () => {
  const base = fresh('normal', 96);
  atFloor(base, 3);
  base.player.hp = base.player.maxHp;
  const raw = G.tapTile(base, find(base, 'trap')[0].i).find((e) => e.type === 'damage').amount;

  const soles = fresh('normal', 96);
  atFloor(soles, 3);
  grant(soles, 'spikeSoles');
  soles.player.hp = soles.player.maxHp;
  assert.equal(G.tapTile(soles, find(soles, 'trap')[0].i).find((e) => e.type === 'damage').amount, Math.max(1, Math.round(raw * G.RELIC_TRAP_MUL)));

  const cat = fresh('normal', 96);
  atFloor(cat, 6);
  grant(cat, 'carefulStep');
  assert.equal(cat.relicState.trapWard, G.RELIC_WARD_CHARGES);
  cat.player.hp = cat.player.maxHp;
  const traps = find(cat, 'trap');
  assert.ok(traps.length >= 3, '第 6 层应有三处陷阱');
  for (let k = 0; k < 3; k++) {
    const evs = G.tapTile(cat, traps[k].i);
    assert.ok(!evs.some((e) => e.type === 'damage'), `第 ${k + 1} 次踩陷阱应免伤`);
    assert.ok(evs.some((e) => e.type === 'disarm'));
    assert.equal(cat.relicState.trapWard, 2 - k);
  }
  assert.equal(cat.player.hp, cat.player.maxHp);
  cat.stairsFound = true; cat.hasKey = true;
  G.tryDescend(cat);
  assert.equal(cat.relicState.trapWard, 0, '充能按整局计算，下行不重置');
  G.tapTile(cat, 30); G.closePending(cat);
  const next = find(cat, 'trap').find((t) => !t.revealed);
  assert.ok(G.tapTile(cat, next.i).some((e) => e.type === 'damage'), '充能耗尽后应正常受伤');

  const scav = solveWith('all', ['trapSalvage'], 'normal', 96, 3);
  const trapFlags = scav.threats.filter((t) => t.kind === 'trap').length;
  assert.ok(trapFlags > 0, '第 3 层应至少有一面陷阱旗');
  assert.equal(scav.sv.gold, scav.threats.length * G.SOLVE_FLAG_GOLD + trapFlags * G.RELIC_TRAP_FLAG_GOLD);
  assert.equal(scav.s.player.gold - scav.before.gold, scav.sv.gold, '奖励应真正入账');
});

test('冲击波：炸弹连带摧毁周围陷阱并刷新数字', () => {
  const s = fresh('normal', 97);
  const mob = find(s, 'monster')[0];
  s.tiles[mob.i].revealed = true;
  const around = G.neighbors(mob.i).slice(0, 2).map((j) => s.tiles[j]);
  for (const t of around) { t.kind = 'trap'; t.revealed = false; t.used = false; t.mob = null; t.chest = null; }
  G.recalc(s);
  grant(s, 'blastWave');
  s.player.bombs = 1;
  G.setMode(s, 'bomb');
  const evs = G.tapTile(s, mob.i);
  assert.ok(evs.some((e) => e.type === 'bomb'));
  for (const t of around) assert.ok(t.used && t.revealed, '周围陷阱应被掀掉');
  assert.equal(s.player.hp, s.player.maxHp, '被摧毁的陷阱不应造成伤害');
  for (const t of s.tiles) {
    const live = G.neighbors(t.i).filter((j) => { const x = s.tiles[j]; return !x.revealed && ['monster', 'elite', 'trap', 'boss'].includes(x.kind); }).length;
    assert.equal(t.n, live, '数字应随之刷新');
  }
});

test('补给遗物：铁胃 / 铸币印 / 深口袋 / 神恩', () => {
  const a = fresh('normal', 98);
  a.player.hp = 4; G.usePotion(a);
  assert.equal(a.player.hp, 4 + Math.ceil(a.player.maxHp * G.BAL.potionPct));
  const b = fresh('normal', 98);
  grant(b, 'ironStomach');
  b.player.hp = 4; G.usePotion(b);
  assert.equal(b.player.hp, 4 + Math.ceil(b.player.maxHp * 0.38));

  const c = arena(98);
  grant(c, 'mint');
  putMob(c, 0, { hp: 1, atk: 0, xp: 0, gold: 20 });
  c.tiles[0].revealed = true;
  const g0 = c.player.gold;
  G.attack(c, 0);
  assert.equal(c.player.gold - g0, 30, '铸币印让所有金币收入 ×1.5');

  const d = fresh('normal', 98);
  const whet = G.SHOP.find((item) => item.id === 'whet');
  const discounted = r5(whet.base * G.shopDepthMult(d.floor) * 0.75);
  grant(d, 'deepPockets');
  assert.equal(G.shopPrice(d, 'whet'), discounted);
  d.player.gold = 999;
  G.buy(d, 'whet');
  assert.ok(G.shopPrice(d, 'whet') > discounted, 'buying raises price');

  const e = fresh('normal', 98);
  atFloor(e, 3);
  grant(e, 'altarGrace');
  const altar = find(e, 'altar')[0];
  e.player.hp = 5; e.player.maxHp = 40;
  G.altarChoose(e, altar.i, 'pray');
  assert.equal(e.player.hp, 5 + Math.ceil(e.player.maxHp * 0.75));
});

test('下行遗物：探矿罗盘翻倍、炼金壶在首次抵达指定层给药、旗帜领主按正确旗数回血', () => {
  const s = fresh('normal', 99);
  grant(s, 'prospector'); grant(s, 'alchemist');
  const p0 = s.player.potions, g0 = s.player.gold;
  s.stairsFound = true;
  G.tryDescend(s);
  assert.equal(s.player.potions, p0, '第 1 层（奇数）下行不应给药');
  assert.equal(s.player.gold - g0, G.floorGold(1) * 2);
  const p1 = s.player.potions;
  atFloor(s,5);
  s.stairsFound = true; s.hasKey = true;
  G.tryDescend(s);
  assert.equal(s.player.potions, p1 + 1, '首次进入第 6 层发药');
  atFloor(s,5);s.stairsFound = true; s.hasKey = true;
  G.tryDescend(s);
  assert.equal(s.player.potions, p1 + 1, '回退不重发药');

  const b = arena(99);
  grant(b, 'bannerLord');
  b.flagBonus = 1; // 除三面正确旗外，必须能实际插下第四面错旗
  for (const i of [0, 1, 2]) putMob(b, i);
  for (const i of [0, 1, 2, 3]) G.toggleFlag(b, i);
  assert.equal(b.flags, 4);
  b.player.maxHp = 40; b.player.hp = 10; b.stairsFound = true;
  G.tryDescend(b);
  assert.equal(b.player.hp, 10 + Math.ceil(40 * G.BAL.descendPct) + 6, '只有插对的 3 面旗计入');

  const c = arena(99);
  grant(c, 'bannerLord');
  const flagCount = Math.floor(G.RELIC_BANNER_CAP / 2) + 1;
  c.flagBonus = flagCount;
  for (let i = 0; i < flagCount; i++) { putMob(c, i); G.toggleFlag(c, i); }
  assert.equal(c.flags, flagCount);
  c.player.maxHp = 40; c.player.hp = 1; c.stairsFound = true;
  G.tryDescend(c);
  assert.equal(c.player.hp, 1 + Math.ceil(40 * G.BAL.descendPct) + G.RELIC_BANNER_CAP, '回血应达到但不超过上限');
});

test('贪婪之心：击杀金币 +50%，商店价格提高', () => {
  const price0 = G.shopPrice(fresh('normal', 100), 'potion');
  const s = arena(100);
  grant(s, 'greedyHeart');
  assert.equal(G.shopPrice(s, 'potion'), r5(price0 * G.GREEDY_HEART_SHOP));
  putMob(s, 0, { hp: 1, atk: 0, xp: 0, gold: 20 });
  s.tiles[0].revealed = true;
  const g0 = s.player.gold;
  G.attack(s, 0);
  assert.equal(s.player.gold - g0, 30, '击杀金币按 1.5 倍结算');
});

test('磨刀之魂：击杀叠攻击，封顶 6 次', () => {
  const s = fresh('normal', 101);
  atFloor(s, 15);
  grant(s, 'whetSoul');
  s.player.atk = 9999;
  s.player.xpNext = 1e9; // 排除升级带来的攻击增长，只观察遗物叠加
  const base = s.player.atk;
  const mobs = find(s, 'monster').slice(0, 6);
  assert.ok(mobs.length >= 6);
  for (const t of mobs) {
    s.player.hp = s.player.maxHp;
    G.tapTile(s, t.i);
    if (s.pendingCombat >= 0) G.attack(s, s.pendingCombat);
  }
  assert.equal(s.relicState.whet, G.RELIC_WHET_CAP);
  assert.equal(s.player.atk, base + G.RELIC_WHET_CAP);
});

test('血之契：攻击 +4、上限 −8、当前生命被夹住', () => {
  const s = fresh('normal', 102);
  const hp0 = s.player.hp, max0 = s.player.maxHp, atk0 = s.player.atk;
  grant(s, 'bloodPact');
  assert.equal(s.player.atk, atk0 + 4);
  assert.equal(s.player.maxHp, Math.max(8, max0 - 8));
  assert.equal(s.player.hp, Math.min(hp0, Math.max(8, max0 - 8)));
  assert.ok(s.player.hp > 0);
});

test('无遗物时战斗数学与旧版一致，遗物状态可存档往返', () => {
  const s = fresh('normal', 103);
  const mob = find(s, 'monster')[0];
  const p = s.player;
  const legacy = (Math.ceil(mob.mob.hp / Math.max(1, p.atk - mob.mob.def)) - 1) * Math.max(1, mob.mob.atk - p.def);
  assert.equal(G.forecast(p, mob.mob).take, legacy);
  assert.equal(p.takeMul, 1); assert.equal(p.takeFlat, 0); assert.equal(p.eliteAtkBonus, 0); assert.equal(p.wardBonus, 0); assert.equal(p.freeKill, false);

  atFloor(s, 2);
  const chest = putChest(s, s.tiles.find((t) => !t.revealed && t.kind === 'empty').i);
  G.tapTile(s, chest.i); G.tapTile(s, chest.i);
  G.chooseRelic(s, s.relicChoices[0]);
  const back = G.deserialize(G.serialize(s));
  assert.ok(back);
  assert.deepEqual(back.relics, s.relics);
  assert.deepEqual(back.relicState, s.relicState);
  assert.equal(back.player.takeMul, p.takeMul);
});
// ---------- 偷袭 ----------
function arena(seed = 7) {
  const s = G.createRun('normal', seed);
  G.tapTile(s, 30);
  for (const t of s.tiles) {
    t.kind = 'empty'; t.mob = null; t.chest = null;
    t.used = false; t.revealed = false; t.flagged = false;
  }
  G.recalc(s);
  return s;
}
function putMob(s, i, over = {}) {
  const t = s.tiles[i];
  t.kind = 'monster';
  t.mob = { id: 'bat', name: '测试蝠', icon: 'bat', flavor: '', hp: 20, maxHp: 20, atk: 10, def: 0, xp: 1, gold: 1, elite: false, boss: false, ...over };
  G.recalc(s);
  return t;
}

test('偷袭：手动翻到怪物即先挨一次攻击 − 防御、强制进入战斗', () => {  const s = arena();
  s.player.hp = s.player.maxHp = 80;
  s.player.def = 3;
  const m = putMob(s, 0, { atk: 10, hp: 20 });
  const out = G.tapTile(s, 0);
  assert.equal(m.revealed, true);
  assert.equal(m.mob.atk, 10, '偷袭不再改变怪物攻击');
  assert.equal(s.player.hp, 80 - (10 - 3), '偷袭＝一次普通攻击（攻击 − 防御）');
  assert.equal(s.pendingCombat, 0);
  assert.equal(s.forcedCombat, 0, '战斗无法回避');
  assert.ok(out.some((e) => e.type === 'ambush' && e.i === 0 && e.dmg === 7));
  assert.ok(out.some((e) => e.type === 'damage' && e.source === 'mob' && e.amount === 7));
  assert.ok(out.some((e) => e.type === 'encounter' && e.i === 0));
  assert.equal(s.log.at(-1).k, 'log.ambush');
});

test('偷袭伤害：至少 1 点，减伤遗物同样生效，但减免有底线', () => {
  const s = arena();
  s.player.hp = s.player.maxHp = 80;
  s.player.def = 20;
  putMob(s, 0, { atk: 10 });
  G.tapTile(s, 0);
  assert.equal(s.player.hp, 79, '攻击低于防御时仍扣 1 点');

  const s2 = arena();
  s2.player.hp = s2.player.maxHp = 80;
  s2.player.def = 0;
  s2.relicChoices = ['dragonWard'];
  G.chooseRelic(s2, 'dragonWard');
  putMob(s2, 0, { atk: 12 });
  G.tapTile(s2, 0);
  assert.equal(s2.player.hp, 80 - (12 - G.RELIC_WARD_DEF), '防御加成对偷袭同样生效');

  const s3 = arena();
  s3.player.hp = s3.player.maxHp = 80;
  s3.player.def = 0;
  s3.relicChoices = ['spikedMail'];
  G.chooseRelic(s3, 'spikedMail');
  putMob(s3, 0, { atk: 2 });
  const out = G.tapTile(s3, 0);
  assert.equal(s3.player.hp, 79, '固定减伤不能把偷袭压成 0');
  assert.equal(s3.log.at(-1).k, 'log.ambush');
  assert.equal(s3.forcedCombat, 0, '仍要开战');
  assert.ok(out.some((e) => e.type === 'ambush' && e.dmg === 1));
});

test('定神符：偷袭伤害减半，与防御加成叠加', () => {
  const s = arena();
  s.player.hp = s.player.maxHp = 80;
  s.player.def = 0;
  grant(s, 'steadyNerve');
  putMob(s, 0, { atk: 12 });
  G.tapTile(s, 0);
  assert.equal(s.player.hp, 80 - Math.round(12 * G.RELIC_AMBUSH_HALF), '偷袭伤害减半');

  const s2 = arena();
  s2.player.hp = s2.player.maxHp = 80;
  s2.player.def = 0;
  grant(s2, 'dragonWard'); grant(s2, 'steadyNerve');
  putMob(s2, 0, { atk: 12 });
  G.tapTile(s2, 0);
  assert.equal(s2.player.hp, 80 - Math.round((12 - G.RELIC_WARD_DEF) * G.RELIC_AMBUSH_HALF), '先扣防御再减半');
});

test('偷袭：那一口可以直接致死，不会进入战斗', () => {
  const s = arena();
  s.player.hp = 10;
  s.player.def = 0;
  putMob(s, 0, { atk: 10 });
  const out = G.tapTile(s, 0);
  assert.equal(s.status, 'dead');
  assert.ok(out.some((e) => e.type === 'death'));
  assert.equal(s.pendingCombat, -1);
  assert.equal(s.forcedCombat, -1);
});

test('偷袭：卷轴探明与识破掀开都不扣血、不强制战斗', () => {
  const s = arena();
  s.player.hp = s.player.maxHp = 80;
  const m = putMob(s, 0, { atk: 10 });
  G.setMode(s, 'scroll');
  s.player.scrolls = 1;
  G.tapTile(s, 0);
  assert.equal(m.revealed, false, '卷轴不揭怪');
  assert.equal(m.autoFlag, true, '怪物位置改成红色记号');
  assert.equal(m.mob.atk, 10, '卷轴不会改变怪物');
  assert.equal(s.player.hp, 80, '卷轴完全安全');
  assert.equal(s.pendingCombat, -1);
  assert.equal(s.forcedCombat, -1);

  const s2 = arena();
  s2.player.hp = s2.player.maxHp = 80;
  const b = putMob(s2, 0, { atk: 10 });
  for (let i = 1; i < G.SIZE; i++) s2.tiles[i].revealed = true;
  G.recalc(s2);
  G.tapTile(s2, 1);
  assert.equal(s2.solved, true);
  assert.equal(b.revealed, true);
  assert.equal(b.mob.atk, 10, '识破自动掀开不改变怪物');
  assert.equal(s2.player.hp, 80, '识破不扣血');
  assert.equal(s2.forcedCombat, -1, '识破不把玩家拉进战斗');
});

test('普通遭遇：完美识破掀开的怪物再点是预演，可以退出，也不会再扣血', () => {
  const s = arena();
  const m = putMob(s, 0, { atk: 10 });
  for (let i = 1; i < G.SIZE; i++) s.tiles[i].revealed = true;
  G.recalc(s);
  G.tapTile(s, 1);
  assert.equal(s.solved, true);
  assert.equal(m.revealed, true, '识破后怪物现身');
  const atk = m.mob.atk;
  const hp = s.player.hp;
  const out = G.tapTile(s, 0);
  assert.equal(s.pendingCombat, 0);
  assert.equal(s.forcedCombat, -1);
  assert.equal(m.mob.atk, atk);
  assert.equal(s.player.hp, hp, '预演不再吃偷袭伤害');
  assert.ok(out.some((e) => e.type === 'encounter'));
  G.closePending(s);
  assert.equal(s.pendingCombat, -1, '普通遭遇可以再想想');
});

test('强制战：必死的一击照常结算死亡；普通遭遇的必死一击仍被拦下', () => {
  const s = arena();
  const m = putMob(s, 0, { atk: 5, hp: 999 });
  s.player.maxHp = 40; s.player.hp = 40; s.player.def = 0;
  G.tapTile(s, 0); // 先吃一次偷袭，剩 35
  s.player.hp = 5;
  assert.equal(s.forcedCombat, 0);
  const out = G.attack(s, 0);
  assert.equal(s.status, 'dead');
  assert.ok(out.some((e) => e.type === 'death'));
  assert.ok(m.mob.hp > 0, '玩家先倒下，战斗没有结算');

  const s2 = arena();
  putMob(s2, 0, { atk: 100, hp: 999 });
  s2.player.maxHp = 40; s2.player.hp = 5; s2.player.def = 0;
  G.setMode(s2, 'scroll');
  s2.player.scrolls = 1;
  G.tapTile(s2, 0);
  G.closePending(s2);
  const out2 = G.attack(s2, 0);
  assert.equal(s2.status, 'playing');
  assert.ok(out2.some((e) => e.type === 'blocked'));
});

test('强制战：炸弹没炸死仍被面板挡住，炸死才解除', () => {
  const s = arena();
  const hp = G.BOMB_DAMAGE + 1;
  const m = putMob(s, 0, { hp, maxHp: hp, atk: 10 });
  s.player.hp = s.player.maxHp = 40;
  s.player.bombs = 2;
  G.tapTile(s, 0);
  G.setMode(s, 'bomb');
  G.tapTile(s, 0);
  assert.equal(m.mob.hp, 1);
  assert.equal(s.pendingCombat, 0, '没炸死，战斗继续');
  assert.equal(s.forcedCombat, 0);
  G.setMode(s, 'bomb');
  G.tapTile(s, 0);
  assert.equal(m.mob.hp, 0);
  assert.equal(s.forcedCombat, -1, '击杀后解除强制');
  assert.equal(s.pendingCombat, -1);
});

test('偷袭：强制状态可存档往返', () => {
  const s = arena();
  s.player.hp = s.player.maxHp = 40;
  putMob(s, 0, { atk: 10 });
  G.tapTile(s, 0);
  const back = G.deserialize(G.serialize(s));
  assert.ok(back);
  assert.equal(back.pendingCombat, 0);
  assert.equal(back.forcedCombat, 0);
  assert.equal(back.tiles[0].mob.atk, s.tiles[0].mob.atk);
});

test('钥匙守卫：非龙王层必定各有一名，独占一格且计入邻雷数', () => {
  for (let seed = 1; seed <= 60; seed++) {
    for (let f = 1; f <= G.MAX_FLOOR; f++) {
      const s = G.createRun('normal', seed);
      s.floor = f;
      G.buildFloor(s);
      G.ensureBoard(s, 30);
      const guards = find(s, 'elite');
      assert.equal(guards.length, f >= 2 && !G.isBossFloor(f) ? 1 : 0, `seed${seed} 第${f}层守卫数量`);
      for (const t of s.tiles) {
        assert.ok(!(t.chest && t.mob), '宝箱与怪物不可能同格');
        if (t.kind === 'elite') assert.ok(t.mob && t.mob.hp > 0, '守卫格必须带存活怪物');
      }
      if (!guards.length) continue;
      // 守卫就是一格「雷」：玩家把剩余暗格全标成雷时，它正在其中
      assert.ok(G.neighbors(guards[0].i).every((j) => s.tiles[j].n >= 1), '守卫计入周围数字');
    }
  }
});

test('钥匙守卫：攻击与炸弹两条路径都必定掉钥匙，不存在上锁死局', () => {
  for (let seed = 1; seed <= 60; seed++) {
    for (let f = 2; f < G.MAX_FLOOR; f++) {
      if (G.isBossFloor(f)) continue;
      const mk = () => {
        const s = G.createRun('normal', seed);
        s.floor = f;
        G.buildFloor(s);
        G.ensureBoard(s, 30);
        return s;
      };
      const a = mk();
      const gi = find(a, 'elite')[0].i;
      Object.assign(a.player, { atk: 9999, hp: 99999, maxHp: 99999 });
      a.tiles[gi].revealed = true;
      G.attack(a, gi);
      assert.equal(a.hasKey, true, `seed${seed} 第${f}层攻击夺钥`);

      const b = mk();
      b.player.bombs = 20;
      b.relics.push('powderKeg', 'blastCharge', 'siegeBlast');
      b.player.hp = b.player.maxHp = 99999;
      b.tiles[gi].revealed = true;
      // 炸弹是固定伤害，深层守卫要连炸几发；这里验证的是「有炸弹就不会被钥匙锁死」
      for (let k = 0; k < 20 && !b.hasKey; k++) { G.setMode(b, 'bomb'); G.tapTile(b, gi); }
      assert.equal(b.hasKey, true, `seed${seed} 第${f}层炸弹夺钥`);
      assert.equal(G.remainingThreats(a), G.remainingThreats(b), '两条路径清掉的威胁数一致');
    }
  }
});

test('炸弹对龙王造成固定伤害：炸不死只削血，炸得死就正常击杀', () => {
  const s = atFloor(G.createRun('normal', 303), 10);
  const boss = find(s, 'boss')[0];
  boss.mob.hp = boss.mob.maxHp = G.BOMB_DAMAGE * 3;
  s.player.hp = s.player.maxHp = 99999;
  s.player.bombs = 9;
  G.setMode(s, 'bomb');

  const bom0 = s.player.bombs;
  G.tapTile(s, boss.i);
  assert.equal(boss.mob.hp, G.BOMB_DAMAGE * 2, '固定伤害，不随生命上限浮动');
  assert.equal(s.player.bombs, bom0 - 1);
  assert.equal(boss.used, false, '没炸死时龙王仍在');
  assert.equal(s.mode, 'explore');

  for (let k = 0; k < 4 && boss.mob.hp > 0; k++) { G.setMode(s, 'bomb'); G.tapTile(s, boss.i); }
  assert.equal(boss.mob.hp, 0, '固定伤害可以累计炸死龙王');
  assert.equal(boss.kind, 'chest', '炸死龙王后原位变成宝箱');
  assert.equal(s.bossDown, true, '炸死龙王同样解封阶梯');
});

test('炸药和雷管可同时出现并持有；加成相加，不连乘', () => {
  const s = G.createRun('normal', 303);
  const mob = { hp: 500, maxHp: 500, elite: false, boss: false };
  const elite = { ...mob, elite: true };
  const boss = { ...mob, boss: true };
  assert.equal(G.bombDamage(s, mob), G.BOMB_DAMAGE);
  s.relics.push('powderKeg');
  assert.equal(G.bombDamage(s, mob), G.BOMB_DAMAGE + G.RELIC_POWDER_DMG, '火药桶增加基础伤害');
  s.relics.push('blastCharge');
  assert.equal(G.bombDamage(s, mob), (G.BOMB_DAMAGE + G.RELIC_POWDER_DMG) * G.RELIC_BLAST_MUL, '烈性炸药翻倍');
  assert.equal(G.bombDamage(s, elite), (G.BOMB_DAMAGE + G.RELIC_POWDER_DMG) * G.RELIC_BLAST_MUL, '未持破城雷管时精英不翻倍');
  assert.ok(G.relicPool(s).some(r=>r.id==='siegeBlast'), '火药桶和烈性炸药不排除雷管');
  grant(s,'siegeBlast');
  assert.equal(G.bombDamage(s, elite), (G.BOMB_DAMAGE + G.RELIC_POWDER_DMG) * 2);
  assert.equal(G.bombDamage(s, boss), (G.BOMB_DAMAGE + G.RELIC_POWDER_DMG) * 2);
  assert.equal(G.bombDamage(s, mob), (G.BOMB_DAMAGE + G.RELIC_POWDER_DMG) * G.RELIC_BLAST_MUL, '破城雷管不影响普通怪');
});

test('炸弹对普通怪也只造成固定伤害', () => {
  const s = atFloor(G.createRun('normal', 808), 19);
  s.player.hp = s.player.maxHp = 99999;
  s.player.bombs = 3;

  const mob = find(s, 'monster')[0];
  mob.mob.hp = mob.mob.maxHp = 999;
  mob.revealed = true;
  G.setMode(s, 'bomb');
  G.tapTile(s, mob.i);
  assert.equal(mob.used, false, '血厚的普通怪一发炸不死');
  assert.equal(mob.mob.hp, 999 - G.bombDamage(s, mob.mob), '普通怪同样只吃固定伤害');

  mob.mob.hp = G.BOMB_DAMAGE;
  G.setMode(s, 'bomb');
  G.tapTile(s, mob.i);
  assert.equal(mob.used, true, '血量不高于伤害时照常一发带走');
});

test('锻膛：炸弹击杀永久提高基础伤害，普攻击杀不涨', () => {
  const s = atFloor(G.createRun('normal', 919), 5);
  grant(s, 'forge');
  const mob = find(s, 'monster')[0];
  mob.revealed = true;
  s.player.hp = s.player.maxHp = 99999;
  s.player.bombs = 3;
  const base0 = G.bombDamage(s, mob.mob);
  G.setMode(s, 'bomb');
  G.tapTile(s, mob.i);
  assert.equal(mob.used, true);
  assert.equal(G.bombDamage(s, mob.mob), base0 + G.RELIC_FORGE_GROW, '炸弹击杀后基础伤害 +5');

  const next = s.tiles.find((t) => t.kind === 'monster' && t.mob && t.mob.hp > 0);
  next.mob.hp = 1;
  s.player.atk = 9999;
  G.attack(s, next.i);
  assert.equal(G.bombDamage(s, next.mob), base0 + G.RELIC_FORGE_GROW, '普攻击杀不涨');
});

test('炸弹击杀照常结算经验与金币，引信再加五成经验', () => {
  const mk = () => {
    const s = arena(404);
    const m = putMob(s, 0, { hp: G.BOMB_DAMAGE, maxHp: G.BOMB_DAMAGE, gold: 7, xp: 4 });
    m.revealed = true;
    s.player.bombs = 1;
    G.setMode(s, 'bomb');
    return { s, m };
  };
  const plain = mk();
  const kills0 = plain.s.stats.kills, lv0 = plain.s.player.lv, xp0 = plain.s.player.xp, gold0 = plain.s.player.gold;
  const evs = G.tapTile(plain.s, plain.m.i);
  const k = evs.find((e) => e.type === 'kill');
  assert.ok(k, '炸弹击杀应发出 kill 事件');
  assert.equal(k.xp, plain.m.mob.xp);
  assert.equal(plain.s.stats.kills, kills0 + 1, '炸弹击杀计入击杀数');
  assert.equal(plain.s.player.gold - gold0, plain.m.mob.gold, '炸弹击杀照常给金币');
  assert.ok(plain.s.player.xp > xp0 || plain.s.player.lv > lv0);
  assert.equal(plain.m.used, true);

  const fused = mk();
  grant(fused.s, 'fuse');
  const ev2 = G.tapTile(fused.s, fused.m.i);
  const k2 = ev2.find((e) => e.type === 'kill');
  assert.equal(k2.xp, Math.round(fused.m.mob.xp * (1 + G.RELIC_FUSE_XP)), '引信提高炸弹击杀经验');
});

test('弹药袋：首次到达偶数层补给，奇数层不发', () => {
  const s = atFloor(G.createRun('normal', 505), 3);
  grant(s, 'bombBag');
  for (let f = 4; f <= 6; f++) {
    s.stairsFound = true; s.hasKey = true;
    const b0 = s.player.bombs;
    G.tryDescend(s);
    assert.equal(s.floor, f);
    assert.equal(s.player.bombs,b0+Number(f%2===0));
  }
});

test('军械箱：获得时立刻补充六枚炸弹', () => {
  const s = fresh('normal', 707);
  s.player.bombs = 1;
  s.relicChoices = ['bombCache'];
  G.chooseRelic(s, 'bombCache');
  assert.ok(s.relics.includes('bombCache'));
  assert.equal(s.player.bombs, 1 + G.RELIC_BOMB_CACHE);
});

test('遗物商店：三件按品级计价，同一摊只能成交一次', () => {
  const s = fresh('normal', 606);
  s.player.gold = 1000;
  const setup = () => {
    G.buildFloor(s); G.ensureBoard(s, 30);
    const t = s.tiles.find((x) => x.kind === 'empty');
    t.kind = 'shopRelic'; t.revealed = true;
    const pool = G.relicPool(s);
    t.relicOffer = pool.slice(0, 3).map((r) => r.id);
    t.stock = { relic: t.relicOffer.length };
    return t;
  };
  const t0 = setup();
  assert.equal(t0.relicOffer.length, 3, '应摆出三件');
  const first = t0.relicOffer[0];
  const r0 = G.relicById(first);
  const price0 = G.relicPrice(s, r0.rarity);
  // 价格 = 品级基准价 × 当前层深度系数（第 1 层是基准价四成），仍按 5 取整
  assert.equal(price0, r5(G.RELIC_PRICE[r0.rarity] * G.shopDepthMult(s.floor)), '按品级基准价 × 深度系数定价');
  const g0 = s.player.gold;
  const evs = G.eventBuy(s, t0.i, 'relic', first);
  assert.ok(evs.some((e) => e.type === 'relicGain'), '购买后直接获得那件遗物');
  assert.ok(!evs.some((e) => e.type === 'relicOffer'), '不弹出三选一');
  assert.equal(s.player.gold, g0 - price0);
  assert.ok(G.hasRelic(s, first));
  assert.equal(t0.relicOffer.length, 2, '买走一件剩两件');
  assert.equal(t0.used, true, '成交后合上柜台');
  const after = s.player.gold;
  assert.ok(G.eventBuy(s, t0.i, 'relic', t0.relicOffer[0]).some(e => e.type === 'deny'));
  assert.equal(s.player.gold, after);
  assert.equal(s.bought.relic, 1);

  s.player.gold = 1000;
  const t4 = setup();
  const more = t4.relicOffer[0];
  const evs4 = G.eventBuy(s, t4.i, 'relic', more);
  assert.ok(evs4.some((e) => e.type === 'relicGain'), '不同货摊仍可再次购买');
  assert.equal(s.bought.relic, 2);
  assert.ok(G.hasRelic(s, more));

  s.relics = G.RELICS.map((r) => r.id);
  s.bought.relic = 0;
  const t5 = setup();
  assert.equal(t5.relicOffer.length, 0, '集齐后无货可卖');
  assert.ok(G.eventBuy(s, t5.i, 'relic', 'whatever').some((e) => e.type === 'deny'), '集齐后拒绝');
});

test('旗数预算：上限＝初始旗数，超限拒绝，拔旗后归还', () => {
  const s = fresh('normal', 21);
  const cap = G.flagCap(s);
  assert.equal(cap, G.START_FLAGS, '开局上限就是初始旗数');
  const hidden = s.tiles.filter((t) => !t.revealed);
  assert.ok(hidden.length > cap, '暗格应多于旗数，预算才有约束力');
  for (const t of hidden.slice(0, cap)) G.toggleFlag(s, t.i);
  assert.equal(s.flags, cap);

  const extra = hidden[cap];
  const out = G.toggleFlag(s, extra.i);
  assert.equal(extra.flagged, false, '超预算不能再插旗');
  assert.equal(s.flags, cap);
  const limit = out.find((e) => e.type === 'flagLimit');
  assert.ok(limit, '应给出旗数用尽事件');
  assert.equal(limit.cap, cap, '事件带上当前上限，UI 才能提示');

  G.toggleFlag(s, hidden[0].i);
  assert.equal(s.flags, cap - 1);
  G.toggleFlag(s, extra.i);
  assert.equal(extra.flagged, true, '拔掉一面就能再插');
  assert.equal(s.flags, cap);

  s.floor = 2; G.buildFloor(s);
  assert.equal(s.flags, 0, '下行收回全部旗子');
  assert.equal(G.flagCap(s), cap, '下行不改变上限');
});

test('旗子上限与难度无关：三档都是同样的初始旗数', () => {
  const bases = {};
  for (const diff of ['easy', 'normal', 'hard']) {
    bases[diff] = G.START_FLAGS;
    for (let seed = 1; seed <= 12; seed++) {
      const s = fresh(diff, seed);
      assert.equal(G.flagCap(s), bases[diff], `${diff} seed${seed} 上限恒定`);
      assert.ok(G.remainingThreats(s) >= G.flagCap(s), `${diff} seed${seed} 威胁应多于旗子，插旗才需要取舍`);
    }
  }
  assert.equal(bases.hard, G.START_FLAGS, '炼狱不再单独扣旗');
  assert.equal(bases.easy, bases.hard, '三档初始旗数一致');
});

test('商店旗囊：+1 上限，固定价，可反复购买', () => {
  const s = fresh('normal', 21);
  const base = G.flagCap(s);
  s.player.gold = 9999;
  const price0 = G.shopPrice(s, 'pouch');
  for (let k = 0; k < 3; k++) {
    assert.equal(G.shopPrice(s, 'pouch'), price0, '旗囊固定价不涨');
    G.buy(s, 'pouch');
    assert.equal(G.flagCap(s), base + k + 1, `第 ${k + 1} 次购买后上限`);
  }
  assert.equal(s.flags, 0, '买上限不会凭空插旗');

  for (let k = 0; k < G.FLAG_BONUS_CAP; k++) G.buy(s, 'pouch');
  assert.equal(G.flagCap(s), base + G.FLAG_BONUS_CAP, '成长加成封顶');
  const gold = s.player.gold;
  const capped = G.buy(s, 'pouch');
  assert.ok(capped.some((e) => e.type === 'deny'), '封顶后拒绝');
  assert.equal(s.player.gold, gold, '封顶拒绝时不扣钱');
  assert.equal(s.log[s.log.length - 1].k, 'log.flag.cap', '提示上限已封顶');

  const poor = fresh('normal', 21);
  poor.player.gold = 0;
  assert.ok(G.buy(poor, 'pouch').some((e) => e.type === 'deny'), '没钱买不到');
  assert.equal(G.flagCap(poor), base, '被拒绝时上限不变');
});

test('祭坛旗帜祝福：+2 上限，且不附带贪婪的副作用', () => {
  const s = fresh('normal', 21);
  s.floor = 3; G.buildFloor(s); G.ensureBoard(s, 30);
  const altar = find(s, 'altar')[0];
  assert.ok(altar, '第 3 层应有祭坛');
  const base = G.flagCap(s);
  const def = s.player.def, gold = s.player.gold, hp = s.player.hp;
  G.altarChoose(s, altar.i, 'banner');
  assert.equal(G.flagCap(s), base + G.ALTAR_FLAG_BONUS);
  assert.equal(s.player.def, def, '不该扣防御');
  assert.equal(s.player.gold, gold, '不该给金币');
  assert.equal(s.player.hp, hp, '不该扣血');
  assert.deepEqual(G.altarChoose(s, altar.i, 'banner'), [], '同一座祭坛不能重复献祭');
  assert.equal(G.flagCap(s), base + G.ALTAR_FLAG_BONUS);
});

test('遗物旗手纹章：+3 上限，且出现在图鉴与抽取池中', () => {
  const r = G.RELICS.find((x) => x.id === 'bannerBearer');
  assert.ok(r, '遗物应已注册');
  assert.equal(r.cat, 'explore');
  const s = fresh('normal', 21);
  const base = G.flagCap(s);
  s.relicChoices = ['bannerBearer'];
  G.chooseRelic(s, 'bannerBearer');
  assert.equal(G.flagCap(s), base + G.RELIC_FLAG_BONUS);
  assert.ok(s.relics.includes('bannerBearer'));
});

test('三条渠道可叠加，加成跨层保留而旗子每层收回', () => {
  const s = fresh('normal', 21);
  s.floor = 3; G.buildFloor(s); G.ensureBoard(s, 30);
  const base = G.START_FLAGS;
  s.player.gold = 999;
  for (let k = 0; k < 4; k++) G.buy(s, 'pouch');
  const altar = find(s, 'altar')[0];
  G.altarChoose(s, altar.i, 'banner');
  s.relicChoices = ['bannerBearer'];
  G.chooseRelic(s, 'bannerBearer');
  const cap = base + 4 + G.ALTAR_FLAG_BONUS + G.RELIC_FLAG_BONUS;
  assert.equal(cap, base + G.FLAG_BONUS_CAP, '三条渠道恰好把加成加满');
  assert.equal(G.flagCap(s), cap, '三条渠道线性叠加');

  // 石墙不能插旗，排除掉才是在测旗数预算本身
  const hidden = s.tiles.filter((t) => !t.revealed && t.kind !== 'wall');
  for (const t of hidden.slice(0, cap)) G.toggleFlag(s, t.i);
  assert.equal(s.flags, cap, '投资后真的能插满');

  const back = G.deserialize(G.serialize(s));
  assert.equal(G.flagCap(back), cap, '存档往返保住加成');
  assert.equal(back.flags, cap);

  s.floor = 3; G.buildFloor(s);
  assert.equal(s.flags, 0, '旗子收回');
  assert.equal(s.tiles.some((t) => t.flagged), false, '棋盘上没有残留旗帜');
  assert.equal(G.flagCap(s), cap, '加成是整局永久的');
});

test('旗子加成封顶：祭坛加不满不消耗，放不下的旗子遗物退出池子', () => {
  const s = fresh('normal', 21);
  s.floor = 3; G.buildFloor(s); G.ensureBoard(s, 30);
  s.flagBonus = G.FLAG_BONUS_CAP - 1; // 还差 1 点，+2 的旗帜祝福放不下
  const altar = find(s, 'altar')[0];
  const cap = G.flagCap(s);
  assert.equal(G.flagBonusLeft(s), 1);
  assert.deepEqual(G.altarChoose(s, altar.i, 'banner'), [], '加不满时拒绝');
  assert.equal(altar.used, false, '祭坛不该被白白消耗');
  assert.equal(G.flagCap(s), cap, '上限不变');
  assert.ok(G.altarChoose(s, altar.i, 'pray').some((e) => e.type === 'altarUsed'), '换个选项仍能献祭');

  s.flagBonus = 60; // 旧存档或异常值也只按上限算
  assert.equal(G.flagBonusLeft(s), 0);
  assert.equal(G.flagCap(s), G.START_FLAGS + G.FLAG_BONUS_CAP, '加成封顶');
  const pool = G.relicPool(s).map((r) => r.id);
  assert.ok(!pool.includes('pennant') && !pool.includes('bannerBearer'), '放不下的旗子遗物不进池');
  assert.ok(pool.includes('whetstone'), '其他遗物不受影响');

  s.relicChoices = ['bannerBearer'];
  assert.deepEqual(G.chooseRelic(s, 'bannerBearer'), [], '直接选也拒绝');
  assert.deepEqual(s.relicChoices, ['bannerBearer'], '选项保留，玩家还能改选');
});

// ---------- 完全识破 ----------
const THREATS = ['monster', 'elite', 'trap', 'boss'];
// 结算类用例只验证识破结果，不走旗数预算：直接布旗
function plantFlags(s, tiles) {
  for (const t of tiles) { if (!t.flagged) { t.flagged = true; s.flags++; } }
}
// 把一层做到「只剩最后一个安全格」，翻开它就等价于扫雷解出整层
function nearlySolved(diff = 'normal', seed = 21, floor = 1) {
  const s = fresh(diff, seed);
  if (floor > 1) atFloor(s, floor);
  const safe = s.tiles.filter((t) => !THREATS.includes(t.kind) && !t.revealed);
  const last = safe.find((t) => t.kind === 'empty');
  assert.ok(last, `${diff} seed${seed} 应留有未翻开的空地`);
  for (const t of safe) if (t !== last) t.revealed = true;
  G.recalc(s);
  return { s, last };
}

test('完全识破：安全格全翻开即自动揭示，零伤害、收回旗帜', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (let seed = 1; seed <= 6; seed++) {
      const { s, last } = nearlySolved(diff, seed);
      const threats = s.tiles.filter((t) => THREATS.includes(t.kind) && !t.revealed);
      for (const t of threats.slice(0, 2)) G.toggleFlag(s, t.i);
      const hp = s.player.hp;
      const out = G.tapTile(s, last.i);
      const tag = `${diff} seed${seed}`;
      assert.equal(s.solved, true, `${tag} 应判定为已识破`);
      assert.equal(s.player.hp, hp, `${tag} 完成推理的那一次操作不该掉血`);
      assert.ok(!out.some((e) => e.type === 'damage'), `${tag} 不该有任何伤害事件`);
      assert.equal(s.tiles.filter((t) => !t.revealed).length, 0, `${tag} 剩余威胁全部揭示`);
      assert.equal(s.flags, 0, `${tag} 旗帜收回`);
      assert.equal(s.tiles.some((t) => t.flagged), false, `${tag} 棋盘无残留旗帜`);
      assert.equal(s.forcedCombat, -1, `${tag} 不强行拉进战斗`);
      assert.equal(out.filter((e) => e.type === 'solved').length, 1, `${tag} 恰好一次识破事件`);
    }
  }
});

test('完全识破：事件带掀砖名单与收旗名单，供 UI 逐格回放', () => {
  const { s, last } = nearlySolved();
  const threats = s.tiles.filter((t) => THREATS.includes(t.kind) && !t.revealed);
  const marked = threats.slice(0, 3).map((t) => t.i);
  for (const i of marked) G.toggleFlag(s, i);
  const out = G.tapTile(s, last.i);
  const sv = out.find((e) => e.type === 'solved');
  assert.deepEqual(sv.tiles, threats.map((t) => t.i), '掀砖名单＝本次自动揭示的全部威胁，按格子顺序');
  assert.deepEqual(sv.flagged, marked, '收旗名单＝识破前插着的那几面旗');
  assert.equal(sv.count, sv.tiles.length);
  assert.ok(sv.flagged.every((i) => sv.tiles.includes(i)), '插旗格必然也在掀砖名单里');
  // 状态已经一次翻完，UI 只能靠这份名单回放动画
  assert.ok(sv.tiles.every((i) => s.tiles[i].revealed && !s.tiles[i].flagged));
});

test('完全识破：陷阱安全拆除，怪物仍可自愿开战', () => {
  const { s, last } = nearlySolved();
  G.tapTile(s, last.i);
  const traps = find(s, 'trap');
  assert.ok(traps.length, '本层应有陷阱');
  assert.ok(traps.every((t) => t.used && t.revealed), '陷阱被拆除而非触发');
  const hp = s.player.hp;
  const out = G.tapTile(s, traps[0].i);
  assert.equal(s.player.hp, hp, '识破后点陷阱不扣血');
  assert.deepEqual(out, [], '已拆除的陷阱点了没反应');

  const mob = find(s, 'monster').find((t) => t.mob.hp > 0);
  const atk = mob.mob.atk;
  const co = G.tapTile(s, mob.i);
  assert.equal(s.pendingCombat, mob.i, '识破后仍能主动点开怪物赚经验');
  assert.ok(co.some((e) => e.type === 'encounter'));
  assert.equal(s.forcedCombat, -1, '主动开战不是偷袭');
  assert.equal(mob.mob.atk, atk, '自动揭示的怪物不再吃偷袭加成');
});

test('未识破时规则不变：插旗陷阱照扣血', () => {
  const s = fresh('normal', 21);
  const trap = find(s, 'trap').find((t) => !t.revealed);
  G.toggleFlag(s, trap.i);
  const hp = s.player.hp;
  G.tapTile(s, trap.i);
  assert.ok(s.player.hp < hp, '推理未完成时，点开插旗陷阱仍是玩家自己的冒进');
  assert.equal(s.solved, false);
  assert.equal(G.boardSolved(s), false, '还有安全格没翻开就不算解出');
});

test('完全识破只触发一次，下行重置', () => {
  const { s, last } = nearlySolved();
  G.tapTile(s, last.i);
  const mob = find(s, 'monster').find((t) => t.mob.hp > 0);
  const out = G.tapTile(s, mob.i);
  assert.ok(!out.some((e) => e.type === 'solved'), '不重复播报');
  s.floor = 2; G.buildFloor(s);
  assert.equal(s.solved, false, '下行重置识破状态');
  assert.equal(s.solvedFlags, 0, '下行重置旗数记账');
});

test('旗帜领主：识破收回旗帜后，仍按插对的旗数回血', () => {
  const { s, last } = nearlySolved();
  const threats = s.tiles.filter((t) => THREATS.includes(t.kind) && !t.revealed);
  for (const t of threats.slice(0, 3)) G.toggleFlag(s, t.i);
  G.tapTile(s, last.i);
  assert.equal(s.solvedFlags, 3, '暗格全是威胁，所以插着的旗必然插对');
  assert.equal(s.flags, 0);
  s.relics.push('bannerLord');
  s.player.hp = 5;
  s.stairsFound = true; s.hasKey = true;
  G.tryDescend(s);
  assert.ok(s.log.some((l) => l.k === 'log.bannerlord' && l.p.n === 3), '完美推理不该让旗帜领主少回血');
});

test('boardSolved 把宝箱/药水/祭坛/阶梯都算安全格', () => {
  const s = fresh('normal', 21);
  const chest = putChest(s, s.tiles.find((t) => !t.revealed && t.kind === 'empty').i);
  chest.revealed = false; // 首点泛洪可能已经顺带露出它，这里要一个确定未翻开的安全格
  for (const t of s.tiles) if (!THREATS.includes(t.kind) && t !== chest) t.revealed = true;
  G.recalc(s);
  assert.equal(G.boardSolved(s), false, '还有未翻开的宝箱就不算解出');
  chest.revealed = true;
  assert.equal(G.boardSolved(s), true);
});

test('识破状态可存档往返，旧版本存档被拒绝', () => {
  const { s, last } = nearlySolved();
  for (const t of s.tiles.filter((x) => THREATS.includes(x.kind) && !x.revealed).slice(0, 2)) G.toggleFlag(s, t.i);
  G.tapTile(s, last.i);
  const back = G.deserialize(G.serialize(s));
  assert.equal(back.solved, true);
  assert.equal(back.solvedFlags, s.solvedFlags);
  assert.equal(back.tiles.filter((t) => !t.revealed).length, 0);
  assert.equal(G.deserialize(JSON.stringify({ ...s, v: G.SAVE_VERSION - 1 })), null, '不兼容的前一版存档应被拒绝');
});

test('插旗不免疫偷袭：被标记的怪物翻到时照样先扣血并强制开战', () => {
  const s = fresh('normal', 33);
  const mob = find(s, 'monster').find((t) => !t.revealed);
  G.toggleFlag(s, mob.i);
  const atk = mob.mob.atk;
  const hp = s.player.hp;
  const dmg = G.ambushDamage(s.player, mob.mob);
  G.tapTile(s, mob.i);
  assert.equal(mob.revealed, true);
  assert.equal(mob.flagged, false, '点开自动拔旗');
  assert.equal(mob.mob.atk, atk, '插旗不会改变偷袭方式');
  assert.equal(s.player.hp, hp - dmg, '偷袭那一口照扣');
  assert.equal(s.forcedCombat, mob.i);
});

test('插错旗后双击连锁翻出怪物：照样偷袭并强制开战；卷轴则是安静的', () => {
  const s = arena(41);
  const mob = putMob(s, 22, { hp: 30, atk: 12, xp: 1, gold: 1 });
  s.tiles[30].revealed = true;
  G.recalc(s);
  assert.equal(s.tiles[30].n, 1, '中心格应读到 1 个威胁');
  // 把旗插到 23（其实是空地）：flagged 计数对上了，双击就会把 22 的怪连出来
  G.toggleFlag(s, 23);
  s.player.hp = s.player.maxHp = 40;
  const hp = s.player.hp;
  const dmg = G.ambushDamage(s.player, mob.mob);
  const evs = G.chord(s, 30);
  assert.ok(evs.some((e) => e.type === 'ambush'), '插错旗导致的翻怪要算偷袭');
  assert.equal(s.player.hp, hp - dmg, '偷袭伤害照扣');
  assert.equal(s.forcedCombat, 22, '强迫进入战斗');

  // 卷轴探明：不偷袭、不强制战斗，也不把怪物掀出来（只打记号）
  const t = arena(42);
  const m2 = putMob(t, 22, { hp: 30, atk: 12, xp: 1, gold: 1 });
  t.player.scrolls = 1;
  G.setMode(t, 'scroll');
  const hp2 = t.player.hp;
  const out2 = G.tapTile(t, 22);
  assert.equal(m2.revealed, false, '卷轴不揭怪');
  assert.equal(m2.autoFlag, true, '只留下红色记号');
  assert.ok(!out2.some((e) => e.type === 'ambush'), '卷轴不触发偷袭');
  assert.equal(t.player.hp, hp2, '卷轴不扣血');
  assert.equal(t.forcedCombat, -1, '卷轴不会强制开战');
});

test('插旗的怪物可以直接点开，但翻到它就是偷袭', () => {
  const s = fresh('normal', 41);
  const mob = find(s, 'monster').find((t) => !t.revealed);
  G.toggleFlag(s, mob.i);
  assert.equal(s.flags, 1);
  const atk = mob.mob.atk;
  const hp = s.player.hp;
  const dmg = G.ambushDamage(s.player, mob.mob);
  const out = G.tapTile(s, mob.i);
  assert.equal(mob.revealed, true);
  assert.equal(mob.flagged, false, '点开时自动拔旗');
  assert.equal(s.flags, 0, '自动拔旗归还预算');
  assert.equal(mob.mob.atk, atk);
  assert.equal(s.player.hp, hp - dmg);
  assert.equal(s.pendingCombat, mob.i, '直接进入战斗');
  assert.equal(s.forcedCombat, mob.i, '没有退路');
  assert.ok(out.some((e) => e.type === 'encounter' && e.i === mob.i));
});

test('卷轴与冲击波掀开插旗格时，旗数预算同步归还', () => {
  const s = fresh('normal', 52);
  s.player.scrolls = 3;
  const trap = find(s, 'trap').find((t) => !t.revealed);
  G.toggleFlag(s, trap.i);
  assert.equal(s.flags, 1);
  G.setMode(s, 'scroll');
  G.tapTile(s, trap.i);
  assert.equal(trap.revealed, true);
  assert.equal(trap.flagged, false);
  assert.equal(s.flags, 0, '卷轴掀开插旗格后计数不漂移');

  let s2 = null, tr = null, an = null;
  const kinds = ['monster', 'elite', 'trap', 'boss'];
  for (let seed = 60; seed < 120 && !tr; seed++) {
    s2 = fresh('normal', seed);
    for (const t of find(s2, 'trap')) {
      if (t.revealed) continue;
      const a = G.neighbors(t.i).map((j) => s2.tiles[j]).find((x) => kinds.includes(x.kind) && !x.used);
      if (a) { tr = t; an = a; break; }
    }
  }
  assert.ok(tr, '应能找到与威胁相邻的陷阱');
  s2.relics.push('blastWave');
  s2.player.bombs = 3;
  G.toggleFlag(s2, tr.i);
  assert.equal(s2.flags, 1);
  an.revealed = true;
  G.setMode(s2, 'bomb');
  G.tapTile(s2, an.i);
  assert.equal(tr.revealed, true, '冲击波连带掀开它');
  assert.equal(tr.flagged, false);
  assert.equal(s2.flags, 0, '冲击波清旗后预算不漂移');
});

test('完整推理后快速展开不会踩中陷阱', () => {
  const kinds = ['monster', 'elite', 'trap', 'boss'];
  let s = null, target = null;
  for (let seed = 1; seed <= 60 && !target; seed++) {
    const c = fresh('normal', seed);
    for (const t of c.tiles) {
      if (!t.revealed || t.kind !== 'empty' || t.n === 0) continue;
      const hid = G.neighbors(t.i).filter((j) => !c.tiles[j].revealed && !c.tiles[j].flagged);
      const threats = hid.filter((j) => kinds.includes(c.tiles[j].kind));
      if (threats.length !== t.n || threats.length === hid.length) continue;
      s = c; target = { t, hid, threats }; break;
    }
  }
  assert.ok(target, '应能找到旗位可唯一确定的数字格');
  for (const j of target.threats) G.toggleFlag(s, j);
  assert.equal(s.flags, target.t.n);
  const hp = s.player.hp;
  const evs = G.tapTile(s, target.t.i);
  assert.ok(!evs.some((e) => e.type === 'damage'), '旗位完全正确时快速展开不应受伤');
  assert.equal(s.player.hp, hp);
  const safe = target.hid.filter((j) => !target.threats.includes(j));
  for (const j of safe) assert.equal(s.tiles[j].revealed, true, '安全暗格应被展开');
});

test('快速展开仍然跳过插旗格', () => {
  const s = fresh('normal', 17);
  const num = s.tiles.find((t) => t.revealed && t.n > 0 && G.neighbors(t.i).some((j) => !s.tiles[j].revealed));
  assert.ok(num, '应存在带暗格邻居的数字格');
  const nb = G.neighbors(num.i).filter((j) => !s.tiles[j].revealed);
  const flagged = nb.slice(0, num.n);
  for (const j of flagged) G.toggleFlag(s, j);
  assert.equal(s.flags, num.n);
  G.tapTile(s, num.i);
  for (const j of flagged) assert.equal(s.tiles[j].revealed, false, '插旗格不被快速展开掀开');
});

// ---------- 识破收益与两条构筑轴 ----------
const grantAll = (s, ...ids) => ids.forEach((id) => grant(s, id));

function solveWith(flags, relics = [], diff = 'normal', seed = 21, floor = 1) {
  const { s, last } = nearlySolved(diff, seed, floor);
  grantAll(s, ...relics);
  const threats = s.tiles.filter((t) => THREATS.includes(t.kind) && !t.revealed);
  const pre = threats.map((t) => (t.mob ? { def: t.mob.def, atk: t.mob.atk, hp: t.mob.hp } : null));
  const n = flags === 'all' ? threats.length : flags;
  plantFlags(s, threats.slice(0, n)); // 结算类用例不走旗数预算
  const before = { gold: s.player.gold, lv: s.player.lv };
  const out = G.tapTile(s, last.i);
  return { s, out, sv: out.find((e) => e.type === 'solved'), threats, pre, before, last };
}

test('识破收益：零旗也有基础削弱，防御不会削成负数', () => {
  let cut = 0;
  // 第一层的怪防御本来就是 0，削不出记录；深层才有防御可削，两种情况都要覆盖
  for (const [floor, seed] of [[1, 21], [5, 21], [5, 5], [6, 9]]) {
    const { sv, threats, pre } = solveWith(0, [], 'normal', seed, floor);
    assert.equal(sv.perfect, false);
    assert.equal(sv.cutDef, G.SOLVE_DEF_CUT);
    assert.equal(sv.cutAtk, 0);
    assert.equal(sv.gold, 0);
    assert.equal(sv.xp, 0);
    threats.forEach((t, k) => {
      if (!pre[k]) { assert.equal(t.mob, null, '陷阱没有属性可削'); return; }
      assert.equal(t.mob.def, Math.max(0, pre[k].def - G.SOLVE_DEF_CUT));
      assert.equal(t.mob.atk, pre[k].atk, '基础收益只削防御');
      if (t.mob.cut) { cut++; assert.equal(t.mob.cut.atk, 0); }
      else assert.equal(pre[k].def, 0, '没留下削减记录只可能是因为防御本来就是 0');
    });
  }
  assert.ok(cut > 0, '有防御的怪应留下削减记录供 UI 说明');
});

test('识破收益：每面插对的旗换金币，铸币印放大它', () => {
  const a = solveWith(3);
  assert.equal(a.sv.gold, 3 * G.SOLVE_FLAG_GOLD);
  assert.equal(a.s.player.gold - a.before.gold, 3 * G.SOLVE_FLAG_GOLD);
  const b = solveWith(3, ['mint']);
  assert.equal(b.sv.gold, Math.round(3 * G.SOLVE_FLAG_GOLD * 1.5));
});

test('完美识破：剩余威胁全部插旗才给额外经验，漏一面就不算', () => {
  const full = solveWith('all');
  assert.equal(full.sv.perfect, true);
  assert.equal(full.sv.xp, G.SOLVE_PERFECT_XP);
  assert.equal(full.sv.flagged.length, full.threats.length);
  assert.ok(full.s.log.some((l) => l.k === 'log.solve.reward.perfect'), '结算要在日志里说清楚');
  const part = solveWith(full.threats.length - 1);
  assert.equal(part.sv.perfect, false);
  assert.equal(part.sv.xp, 0);
});

test('破阵与夺气：插对的旗按上限削全体怪物防御与攻击', () => {
  const { sv, threats, pre } = solveWith(6, ['siegeBreak', 'moraleBreak']);
  assert.equal(sv.cutDef, G.SOLVE_DEF_CUT + G.RELIC_SIEGE_CAP);
  assert.equal(sv.cutAtk, G.RELIC_MORALE_CAP);
  threats.forEach((t, k) => {
    if (!pre[k]) return;
    assert.equal(t.mob.def, Math.max(0, pre[k].def - sv.cutDef));
    assert.equal(t.mob.atk, Math.max(0, pre[k].atk - sv.cutAtk));
    assert.deepEqual(t.mob.cut, { def: Math.min(pre[k].def, sv.cutDef), atk: Math.min(pre[k].atk, sv.cutAtk) });
  });
  const few = solveWith(2, ['siegeBreak', 'moraleBreak']);
  assert.equal(few.sv.cutDef, G.SOLVE_DEF_CUT + 2, '未达上限时按旗数线性结算');
  assert.equal(few.sv.cutAtk, 2);
});

test('全识：完美识破再削防御并给大额经验，非完美时不触发', () => {
  const full = solveWith('all', ['perfectMind']);
  assert.equal(full.sv.xp, G.SOLVE_PERFECT_XP + G.RELIC_MIND_XP);
  assert.equal(full.sv.cutDef, G.SOLVE_DEF_CUT + G.RELIC_MIND_DEF);
  const part = solveWith(1, ['perfectMind']);
  assert.equal(part.sv.xp, 0);
  assert.equal(part.sv.cutDef, G.SOLVE_DEF_CUT);
});

test('识破削弱只作用本层，下行后新怪物不带削减记录', () => {
  const { s } = solveWith('all', ['siegeBreak', 'moraleBreak']);
  s.stairsFound = true; s.hasKey = true;
  G.tryDescend(s);
  G.tapTile(s, 30);
  assert.ok(s.tiles.some((t) => t.mob), '新一层应已生成怪物');
  assert.ok(s.tiles.every((t) => !t.mob || !t.mob.cut), '新怪物重新生成，不继承上一层的削弱');
});

test('识破收益只在解出时结算：插旗本身不发金币', () => {
  const { s, last } = nearlySolved();
  const threats = s.tiles.filter((t) => THREATS.includes(t.kind) && !t.revealed);
  const gold0 = s.player.gold;
  plantFlags(s, threats);
  assert.equal(s.player.gold, gold0, '插旗不消耗回合也不发钱');
  assert.equal(s.solved, false);
  G.tapTile(s, last.i);
  assert.ok(s.player.gold > gold0);
});

test('识破削弱后，预演与结算读的是同一份被削过的属性', () => {
  const { s, threats } = solveWith('all', ['siegeBreak', 'moraleBreak']);
  const t = threats.find((x) => x.mob && x.mob.hp > 0);
  const f = G.forecast(s.player, t.mob, G.atkOf(s));
  s.player.hp = s.player.maxHp = 9999;
  const c = G.attack(s, t.i).find((e) => e.type === 'combat');
  assert.equal(c.take, f.take);
  assert.equal(c.rounds, f.rounds);
});

test('反震甲：预演回合与承伤等于逐回合模拟，含「死于反震」的那一口', () => {
  for (const T of [0, 1, 3, 7]) {
    const p = hero({ atk: 7, def: 2, hp: 500, maxHp: 500, thorns: T });
    for (const hp of [1, 4, 10, 20, 21, 37, 100]) {
      for (const def of [0, 3, 9]) {
        const mob = { hp, def, atk: 9, elite: false, boss: false };
        const f = G.forecast(p, mob);
        let left = hp, rounds = 0, counters = 0;
        while (left > 0) {
          left -= G.hitDamage(p.atk, def); rounds++;
          if (left <= 0) break;
          counters++; left -= T;
        }
        const tag = `T${T} hp${hp} def${def}`;
        assert.equal(f.rounds, rounds, `${tag} 回合数`);
        assert.equal(f.counters, counters, `${tag} 被反击次数`);
        assert.equal(f.take, counters * G.hitDamage(mob.atk, p.def), `${tag} 承伤`);
      }
    }
  }
});

test('反震甲：它省的是回合数，不是每击伤害', () => {
  const mob = { hp: 60, def: 2, atk: 12, elite: false, boss: false };
  const a = G.forecast(hero({ atk: 8, def: 3, hp: 500, maxHp: 500, thorns: 0 }), mob);
  const b = G.forecast(hero({ atk: 8, def: 3, hp: 500, maxHp: 500, thorns: G.RELIC_RECOIL }), mob);
  assert.equal(a.deal, b.deal, '反震不改变每击伤害');
  assert.ok(b.rounds < a.rounds, '反震缩短回合');
  assert.ok(b.take < a.take, '反震减少承伤');
});

test('事件调度：每层一个，商店压到少数，遗骸事件填补剩余格子', () => {
  for (const seed of [1, 7, 19, 42]) {
    const s = G.createRun('normal', seed);
    const sch = s.eventSchedule;
    assert.equal(sch.length, G.MAX_FLOOR, '每层一个事件');
    sch.forEach((e, i) => { assert.equal(e.floor, i + 1); assert.ok(G.EVENT_KINDS.includes(e.kind)); });
  }
  const counts = {};
  const runs = 40;
  for (let seed = 1; seed <= runs; seed++) {
    G.createRun('normal', seed).eventSchedule.forEach((e) => { counts[e.kind] = (counts[e.kind] || 0) + 1; });
  }
  for (const k of G.EVENT_KINDS) assert.ok(counts[k] > 0, `事件类型 ${k} 应能出现`);
  const total = runs * G.MAX_FLOOR;
  const shops = (counts.shopSupply || 0) + (counts.shopRelic || 0);
  assert.ok(shops < total * 0.3, `商店占比应低于三成，实际 ${(shops / total * 100).toFixed(1)}%`);
  assert.ok((counts.shopRelic || 0) < (counts.shopSupply || 0), '遗物商店应更少');
  assert.ok((counts.corpse || 0) + (counts.bones || 0) + (counts.tomb || 0) > shops, '遗骸事件应多于商店');
});

test('遗骸事件：尸体 / 骸骨 / 墓碑一局一格，只能搜刮一次并产出资源或遗物', () => {
  for (const kind of G.REMAINS_KINDS) {
    let relic = false;
    for (let seed = 1; seed <= 240 && !relic; seed++) {
      const s = fresh('normal', seed);
      const t = s.tiles[0];
      t.kind = kind; t.revealed = true; t.used = false; t.mob = null;
      delete t.remainsLoot;
      s.pendingEvent = 0;
      const before = {
        gold: s.player.gold, potions: s.player.potions, bombs: s.player.bombs,
        scrolls: s.player.scrolls, antidotes: s.player.antidotes,
        shield: s.player.shield, relics: s.relics.length,
      };
      const evs = G.remainsSearch(s, 0);
      assert.ok(evs.some((e) => e.type === 'remains'), `${kind} 应产生结算事件`);
      assert.equal(t.used, true);
      assert.equal(s.pendingEvent, -1);
      assert.ok(t.remainsLoot && ['gold', 'item', 'shield', 'relic'].includes(t.remainsLoot.type), `${kind} 的产出类型无效`);
      const loot = t.remainsLoot;
      if (loot.type === 'relic') {
        relic = true;
        assert.ok(G.hasRelic(s, loot.relic), '遗物应真的进入背包');
      } else if (loot.type === 'item') {
        const key = { potion: 'potions', bomb: 'bombs', scroll: 'scrolls', antidote: 'antidotes' }[loot.id];
        assert.equal(s.player[key], before[key] + loot.n, `${kind} 给的 ${loot.id} 没有真正进背包`);
      } else if (loot.type === 'shield') {
        assert.ok(s.player.shield > before.shield, '护盾应真正到账');
      } else {
        assert.ok(s.player.gold > before.gold, '金币应真正到账');
      }
      const gold = s.player.gold;
      const potions = s.player.potions;
      const again = G.remainsSearch(s, 0);
      assert.equal(again.length, 0, '同一处遗骸不能重复搜刮');
      assert.equal(s.player.gold, gold);
      assert.equal(s.player.potions, potions);
    }
    assert.ok(relic, `${kind} 在 240 个种子里应至少出一次遗物`);
  }
});

test('事件格：藏在砖下、非威胁，第一次翻开不弹窗，第二次点击才设置 pendingEvent', () => {
  const s = G.createRun('normal', 7);
  s.floor = s.eventSchedule[0].floor; G.buildFloor(s); G.ensureBoard(s, 30);
  const t = s.tiles.find((x) => G.EVENT_KINDS.includes(x.kind));
  assert.ok(t, '应落一个事件格');
  assert.equal(t.revealed, false);
  assert.equal(t.kind, s.plan.event);
  const want = G.neighbors(t.i).filter((j) => { const u = s.tiles[j]; return !u.revealed && ['monster', 'elite', 'trap', 'boss'].includes(u.kind); }).length;
  assert.equal(t.n, want, '事件格自身仍按隐藏威胁数读邻格');
  const first = G.tapTile(s, t.i);
  assert.equal(t.revealed, true, '第一次点击应只翻开');
  assert.equal(s.pendingEvent, -1, '翻开时不能自动打开面板');
  assert.ok(first.some((e) => e.type === 'discover'));
  G.tapTile(s, t.i);
  assert.equal(s.pendingEvent, t.i, '第二次点击才打开');
  G.closePending(s);
  assert.equal(s.pendingEvent, -1);
});

test('事件购买：类别 gating、价格一致、库存扣减与售罄', () => {
  const s = G.createRun('normal', 7);
  s.floor = 1; G.buildFloor(s); G.ensureBoard(s, 30);
  const t = s.tiles.find((x) => G.EVENT_KINDS.includes(x.kind));
  s.player.gold = 5000;
  const allowed = G.EVENT_ITEMS[t.kind][0];
  const price = G.shopPrice(s, allowed);
  assert.ok(G.eventBuy(s, t.i, allowed).some((e) => e.type === 'buy'));
  assert.equal(s.player.gold, 5000 - price);
  const other = G.SHOP.find((it) => !G.EVENT_ITEMS[t.kind].includes(it.id)).id;
  assert.ok(G.eventBuy(s, t.i, other).some((e) => e.type === 'deny'), '跨类别商品被拒');
  const cap = G.EVENT_STOCK[t.kind][allowed];
  for (let k = 1; k < cap; k++) G.eventBuy(s, t.i, allowed);
  assert.equal(t.stock[allowed], 0);
  assert.ok(G.eventBuy(s, t.i, allowed).some((e) => e.type === 'deny'), '卖空后再买被拒，同格不刷新');
  for (const x of G.EVENT_ITEMS[t.kind]) while ((t.stock[x] || 0) > 0) G.eventBuy(s, t.i, x);
  assert.equal(t.used, true, '整格买空标记 used');
});

test('事件格自带邻格威胁数，不拆也不挡推理', () => {
  const s = G.createRun('normal', 7);
  s.floor = 1; G.buildFloor(s); G.ensureBoard(s, 30);
  const t = s.tiles.find((x) => G.EVENT_KINDS.includes(x.kind));
  const want = G.neighbors(t.i).filter((j) => {
    const u = s.tiles[j];
    return !u.revealed && ['monster', 'elite', 'trap', 'boss'].includes(u.kind);
  }).length;
  assert.equal(t.n, want, '事件格照常读出邻格威胁数');
  assert.equal(t.revealed, false, '事件格藏在砖下');
});

test('地板消耗品：炸弹/卷轴翻开后再点一次直接进包', () => {
  const s = G.createRun('normal', 14);
  s.floor = 2; G.buildFloor(s); G.ensureBoard(s, 30);
  const bombs = s.tiles.filter((t) => t.kind === 'bomb');
  const scrolls = s.tiles.filter((t) => t.kind === 'scroll');
  assert.ok(bombs.length + scrolls.length > 0, '应至少刷出一件消耗品');
  const t = bombs[0] || scrolls[0];
  const before = t.kind === 'bomb' ? s.player.bombs : s.player.scrolls;
  G.tapTile(s, t.i);
  assert.equal(t.used, false, '翻开只是看见');
  G.tapTile(s, t.i);
  assert.equal(t.used, true, '第二次点击才收走');
  assert.equal(t.kind === 'bomb' ? s.player.bombs : s.player.scrolls, before + 1);
});

test('逐击：strike 只走一刀一还手，预演与结算同值', () => {
  const s = fresh('normal', 7);
  const t = s.tiles.find((x) => x.mob && x.mob.hp > 0);
  const p = s.player;
  p.hp = p.maxHp = 500;
  Object.assign(t.mob, { hp: 30, maxHp: 30, atk: 5, def: 1, reviveHp: 0 });
  const f = G.forecastOnce(p, t.mob, G.atkOf(s));
  assert.equal(f.kill, false);
  const me = p.hp;
  const evs = G.strike(s, t.i);
  assert.equal(t.mob.hp, 30 - f.deal, '只掉这一刀的伤害');
  assert.equal(p.hp, me - f.take, '只挨这一口反击');
  assert.equal(evs.filter((e) => e.type === 'combat').length, 1);
});

test('逐击：击杀不挨反击，且只结算一次', () => {
  const s = fresh('normal', 7);
  const t = s.tiles.find((x) => x.mob && x.mob.hp > 0);
  const p = s.player;
  p.hp = p.maxHp = 500;
  Object.assign(t.mob, { hp: 1, maxHp: 30, atk: 30, def: 0, reviveHp: 0 });
  const me = p.hp, xp = t.mob.xp;
  G.strike(s, t.i);
  assert.equal(t.mob.hp, 0);
  assert.equal(p.hp, me, '击杀回合不还手');
  assert.ok(t.used);
  assert.equal(s.stats.kills, 1);
  assert.equal(s.tiles.filter((x) => x.i === t.i && x.mob.hp > 0).length, 0);
  assert.ok(xp >= 0);
});

test('逐击：非强制遭遇会被必死的一击拦下，偷袭战才硬吃', () => {
  const s = fresh('normal', 7);
  const t = s.tiles.find((x) => x.mob && x.mob.hp > 0);
  const p = s.player;
  p.hp = 1;
  Object.assign(t.mob, { hp: 30, maxHp: 30, atk: 9, def: 0, reviveHp: 0 });
  const f = G.forecastOnce(p, t.mob, G.atkOf(s));
  assert.equal(f.lethal, true);
  const evs = G.strike(s, t.i);
  assert.ok(evs.some((e) => e.type === 'blocked'));
  assert.equal(t.mob.hp, 30);

  s.forcedCombat = t.i;
  const hp0 = t.mob.hp;
  G.strike(s, t.i);
  assert.ok(t.mob.hp < hp0 || s.status === 'dead', '偷袭战不退让');
});

test('逐击：必死攻击被拒绝时，剧毒、护盾、回合和怪物均未改变', () => {
  const s = arena();
  const t = putMob(s, 0, { hp: 100, atk: 100 });
  t.revealed = true;
  Object.assign(s.player, { hp: 10, shield: 2, burn: { dmg: 1, turns: 2 }, poison: { dmg: 1, turns: 2 } });
  const before = JSON.parse(G.serialize(s));
  const f = G.previewStrike(s, t.i);
  assert.equal(f.blocked, true);
  assert.equal(f.statusDamage, 1);
  assert.equal(f.statusAbsorb, 1);
  assert.deepEqual(JSON.parse(G.serialize(s)), before, '预演必须是只读的');
  const events = G.strike(s, t.i);
  assert.deepEqual(events.map((e) => e.type), ['blocked']);
  const { log, logId, ...after } = JSON.parse(G.serialize(s));
  const { log: _log, logId: _logId, ...original } = before;
  assert.deepEqual(after, original, '拒绝只能写反馈日志，不能推进本局');

  s.forcedCombat = t.i;
  assert.equal(G.previewStrike(s, t.i).blocked, false);
  G.strike(s, t.i);
  assert.equal(s.status, 'dead');
  assert.equal(s.stats.turns, original.stats.turns + 1);
});

test('逐击：预演和实际都先结算灼烧、剧毒和到期的破甲', () => {
  const s = arena();
  const t = putMob(s, 0, { hp: 100, atk: 5 });
  t.revealed = true;
  const p = s.player;
  Object.assign(p, { hp: 30, maxHp: 30, def: 4, shield: 3, burn: { dmg: 2, turns: 2 }, poison: { dmg: 1, turns: 2 }, defBreak: { turns: 1, amount: 2 } });
  G.syncStatus(s);
  const f = G.previewStrike(s, t.i);
  assert.equal(f.blocked, false);
  assert.equal(f.statusDamage, 1);
  assert.equal(f.absorb, 1, '破甲已到期，下一口只消耗一点护盾');
  const out = G.strike(s, t.i);
  assert.equal(p.hp, 30 - f.statusDamage - f.take);
  assert.equal(p.shield, 3 - f.statusAbsorb - f.absorb);
  assert.equal(p.defBreak, null);
  assert.equal(out.find((e) => e.type === 'combat').deal, f.deal);
});

test('流血匣子：理智归零仍完成交易并交付这一层的残钥柄', () => {
  const s = arena();
  const t = s.tiles[0];
  t.kind = 'sacrifice'; t.revealed = true;
  s.keyHandleFloor = s.floor; s.keyHandleKind = 'sacrifice';
  Object.assign(s.player, { hp: 40, maxHp: 40, sanity: 3 });
  const out = G.boxChoose(s, 0, 'reach');
  assert.equal(s.status, 'playing');
  assert.equal(G.sanityState(s), 'breakdown');
  assert.ok(!out.some(e => e.type === 'death'));
  for (const type of ['boxReach', 'relicGain', 'keyPart']) assert.ok(out.some(e => e.type === type));
  assert.equal(s.box.stage, 1);
  assert.equal(s.keyHandle, true);
});

test('逐击：墓园的复活在逐击里也是先站起来再还手', () => {
  const s = fresh('normal', 7);
  const t = s.tiles.find((x) => x.mob && x.mob.hp > 0);
  const p = s.player;
  p.hp = p.maxHp = 500;
  p.atk = 5; p.sanity = 75;
  Object.assign(t.mob, { hp: 5, maxHp: 40, atk: 6, def: 0, reviveHp: 8, revived: false });
  const f = G.forecastOnce(p, t.mob, G.atkOf(s));
  assert.equal(f.revive, true);
  assert.equal(f.kill, false);
  assert.equal(f.mobAfter, 8);
  const me = p.hp;
  G.strike(s, t.i);
  assert.equal(t.mob.hp, 8, '第一管血打空后按复活量站起');
  assert.equal(t.mob.revived, true);
  assert.equal(p.hp, me - f.take, '站起来后照常还手');
  t.mob.hp = 1;
  p.hp = 500;
  G.strike(s, t.i);
  assert.ok(t.used, '第二条命打空才算击杀');
});

test('逐击：反震在它还手之后补刀，补刀击杀也先挨这一口', () => {
  const s = fresh('normal', 7);
  const t = s.tiles.find((x) => x.mob && x.mob.hp > 0);
  const p = s.player;
  p.hp = p.maxHp = 500;
  p.atk = 5; p.sanity = 75; p.def = 1;
  p.thorns = 3;
  Object.assign(t.mob, { hp: 20, maxHp: 20, atk: 5, def: 1, reviveHp: 0 });
  const me = p.hp;
  G.strike(s, t.i);
  assert.equal(t.mob.hp, 13, '这一刀 4 点，反震 3 点');
  assert.equal(p.hp, me - 4);

  const s2 = fresh('normal', 7);
  const t2 = s2.tiles.find((x) => x.mob && x.mob.hp > 0);
  const p2 = s2.player;
  p2.hp = p2.maxHp = 500;
  p2.atk = 5; p2.sanity = 75; p2.def = 1;
  p2.thorns = 3;
  Object.assign(t2.mob, { hp: 6, maxHp: 20, atk: 5, def: 1, reviveHp: 0 });
  const f2 = G.forecastOnce(p2, t2.mob, G.atkOf(s2));
  assert.equal(f2.thornsKill, true);
  const me2 = p2.hp;
  G.strike(s2, t2.i);
  assert.ok(t2.used, '反震补刀算击杀');
  assert.equal(p2.hp, me2 - 4, '补刀之前仍然先吃反击');
});

test('血气方刚：攻击按生命上限派生，重复同步不叠加', () => {
  const s = fresh('normal', 5);
  const atk0 = s.player.atk;
  grant(s, 'vigor');
  const want = Math.floor(s.player.maxHp / G.RELIC_VIGOR_STEP);
  assert.equal(s.player.atk, atk0 + want);
  assert.equal(s.player.atkBonus, want);
  for (let k = 0; k < 5; k++) { s.floor = 2; G.buildFloor(s); }
  assert.equal(s.player.atk, atk0 + want, '反复下楼不该把派生攻击越叠越多');
  assert.equal(s.player.atkBonus, want);
});

test('血气方刚：生命精粹涨血上限会跟着涨攻击，血之契扣血上限会跟着扣', () => {
  const s = fresh('normal', 5);
  grant(s, 'vigor');
  s.player.gold = 9999;
  const atk0 = s.player.atk, hp0 = s.player.maxHp;
  G.buy(s, 'elixir'); G.buy(s, 'elixir');
  assert.equal(s.player.maxHp, hp0 + 2 * G.SHOP_ELIXIR_HP);
  assert.equal(s.player.atk, atk0 + Math.min(3, Math.floor((hp0 + 2 * G.SHOP_ELIXIR_HP) / G.RELIC_VIGOR_STEP)) - Math.min(3, Math.floor(hp0 / G.RELIC_VIGOR_STEP)), '血气方刚封顶 3 点');
  const atk1 = s.player.atk, hp1 = s.player.maxHp;
  grant(s, 'bloodPact');
  assert.equal(s.player.maxHp, hp1 - 8);
  assert.equal(s.player.atk, atk1 + 4 - (Math.min(3, Math.floor(hp1 / G.RELIC_VIGOR_STEP)) - Math.min(3, Math.floor((hp1 - 8) / G.RELIC_VIGOR_STEP))));
});

test('生命精粹：提高生命上限并立即恢复等量生命', () => {
  const s = fresh('normal', 3);
  s.player.gold = 999; s.player.hp = 5;
  const hp0 = s.player.maxHp, p1 = G.shopPrice(s, 'elixir');
  G.buy(s, 'elixir');
  assert.equal(s.player.maxHp, hp0 + G.SHOP_ELIXIR_HP);
  assert.equal(s.player.hp, 5 + G.SHOP_ELIXIR_HP);
  assert.equal(s.bought.elixir, 1);
  assert.equal(G.shopPrice(s, 'elixir'), p1, '固定价不涨');
});

test('测绘师：卷轴探明的新威胁换永久攻击，封顶后不再涨且跨层保留', () => {
  const s = fresh('normal', 21);
  grant(s, 'cartographer');
  s.player.scrolls = 20;
  const atk0 = s.player.atk;
  const densest = () => {
    let at = -1, most = -1;
    for (const t of s.tiles) {
      if (t.revealed) continue;
      const n = [t.i, ...G.neighbors(t.i)].filter((j) => !s.tiles[j].revealed && !s.tiles[j].flagged).length;
      if (n > most) { most = n; at = t.i; }
    }
    return at;
  };
  for (let k = 0; k < 12 && s.relicState.survey < G.RELIC_SURVEY_CAP; k++) {
    const at = densest(); if (at < 0) break;
    G.setMode(s, 'scroll'); G.tapTile(s, at);
  }
  assert.equal(s.relicState.survey, G.RELIC_SURVEY_CAP, '应能攒满');
  assert.equal(s.player.atk, atk0 + G.RELIC_SURVEY_CAP);
  const at = densest();
  if (at >= 0) { G.setMode(s, 'scroll'); G.tapTile(s, at); }
  assert.equal(s.player.atk, atk0 + G.RELIC_SURVEY_CAP, '封顶后不再涨');
  s.stairsFound = true; s.hasKey = true;
  G.tryDescend(s);
  assert.equal(s.relicState.survey, G.RELIC_SURVEY_CAP, '下楼不清零');
  assert.equal(s.player.atk, atk0 + G.RELIC_SURVEY_CAP);
});

test('测绘师：只数这次新探明的威胁，已探明的不算', () => {
  const s = arena();
  grant(s, 'cartographer');
  putMob(s, 0); putMob(s, 1);
  s.tiles[0].revealed = true; G.recalc(s);
  s.player.scrolls = 3;
  const atk0 = s.player.atk;
  G.setMode(s, 'scroll'); G.tapTile(s, 1);
  assert.equal(s.relicState.survey, 1);
  assert.equal(s.player.atk, atk0 + 1);
});

test('层岩誓约：仅按新深度累计，每四层奖励一次，跨过上限不再长', () => {
  const s = fresh('normal', 9);
  grant(s, 'strataOath');
  const def0 = s.player.def, hp0 = s.player.maxHp;
  const descend=()=>{s.stairsFound=true;s.hasKey=true;G.tryDescend(s);};
  for (let f = 1; f <= G.STRATA_STEP; f++) {
    descend();
    const ranks = Math.floor(f/G.STRATA_STEP);
    assert.equal(s.player.def, def0 + ranks * G.STRATA_DEF);
    assert.equal(s.player.maxHp, hp0 + ranks * G.STRATA_HP);
  }
  s.floor--;G.buildFloor(s);descend();
  assert.equal(s.growth.strataSteps,G.STRATA_STEP);
  s.growth.strataSteps=G.STRATA_STEP*G.STRATA_CAP;
  descend();
  assert.equal(s.player.def,def0+G.STRATA_DEF);
});

test('深层普通怪与钥匙守卫维持在关底以下的生命量级', () => {
  for (const difficulty of ['easy','normal','hard']) for (const floor of [25,38,49]) {
    const s = atFloor(G.createRun(difficulty,912),floor);
    assert.ok(find(s,'monster').every(t=>t.mob.maxHp<=105));
    assert.ok(find(s,'elite').every(t=>t.mob.maxHp<=120));
  }
});

test('血祭永久份额同层不能重刷，额外血祭只在当前主线层生效', () => {
  const s=atFloor(G.createRun('normal',9),2);
  s.player.hp=s.player.maxHp=80;
  const base=s.player.atk;
  G.altarChoose(s,find(s,'altar')[0].i,'blood');
  assert.equal(s.player.atk,base+1);
  assert.deepEqual(s.growth.bloodFloors,[2]);
  atFloor(s,2);
  const effective=G.atkOf(s);
  G.altarChoose(s,find(s,'altar')[0].i,'blood');
  assert.equal(G.atkOf(s),effective+1);
  assert.equal(s.player.atk,base+1);
  G.buildFloor(s);
  assert.equal(G.atkOf(s),effective);
});

test('永久购买与遗物重掷封顶，拒绝时不扣钱', () => {
  const s=fresh('normal',9);
  s.player.gold=9999;
  s.bought.elixir=G.GROWTH_LIMITS.elixir;
  assert.ok(G.buy(s,'elixir').some(e=>e.type==='deny'));
  assert.equal(s.player.gold,9999);
  s.relicChoices=['strataOath','bombBag','focusBlade'];
  s.growth.rerolls=G.RELIC_RUN_REROLLS;
  assert.ok(G.rerollRelics(s).some(e=>e.type==='deny'));
  assert.deepEqual(s.relicChoices,['strataOath','bombBag','focusBlade']);
  assert.equal(s.player.gold,9999);
});

test('新遗物按操作和资源触发，不借机增加永久面板或移除其他遗物', () => {
  const s=fresh('normal',9);
  s.player.hp=8;s.player.maxHp=26;s.player.poison={turns:6,dmg:2};s.player.antidotes=1;
  grant(s,'dregsTonic');grant(s,'lastFlask');grant(s,'dryBlade');grant(s,'focusBlade');
  G.useAntidote(s);
  assert.equal(s.player.hp,11);
  const base=G.atkOf(s);
  s.player.bombs=s.player.scrolls=0;s.player.focus=2;
  assert.equal(G.atkOf(s),base+5,'空囊 +2、专注 +1、凝神刃 +2，可同时触发');
  s.player.potions=1;
  G.usePotion(s);
  assert.equal(s.player.shield,2);
  assert.equal(s.player.maxHp,26);
  assert.ok(G.relicPool(s).some(r=>r.id==='strataOath'));
});

test('贪婪低语：只借本层 1 点防御，下行归还', () => {
  const s = fresh('normal', 13);
  atFloor(s, 2);
  const altar = find(s, 'altar')[0];
  assert.ok(altar, '第 2 层应有祭坛');
  s.player.def = 1;
  const def0 = s.player.def, gold0 = s.player.gold;
  G.altarChoose(s, altar.i, 'greed');
  assert.equal(s.player.def, def0 - 1);
  assert.equal(s.defDebt, 1);
  assert.equal(s.player.gold - gold0, 45);
  assert.equal(altar.used, true);
  s.stairsFound = true; s.hasKey = true;
  G.tryDescend(s);
  assert.equal(s.player.def, def0, '下行归还借走的防御');
  assert.equal(s.defDebt, 0);
});

test('贪婪低语：防御为 0 时拒绝，不白送金币也不消耗祭坛', () => {
  const s = fresh('normal', 13);
  atFloor(s, 2);
  const altar = find(s, 'altar')[0];
  s.player.def = 0;
  const gold0 = s.player.gold;
  assert.deepEqual(G.altarChoose(s, altar.i, 'greed'), []);
  assert.equal(s.player.gold, gold0);
  assert.equal(altar.used, false);
  assert.equal(s.defDebt, 0);
});

test('贪婪低语：连借两层也不会变成永久防御损失', () => {
  const s = fresh('normal', 13);
  s.player.def = 1;
  const def0 = s.player.def;
  for (const f of [2, 3]) {
    atFloor(s, f);
    G.altarChoose(s, find(s, 'altar')[0].i, 'greed');
    assert.equal(s.player.def, def0 - 1);
    assert.equal(s.defDebt, 1);
    s.stairsFound = true; s.hasKey = true;
    G.tryDescend(s);
    assert.equal(s.player.def, def0);
    assert.equal(s.defDebt, 0);
  }
});

test('构筑字段可存档往返', () => {
  const s = fresh('normal', 21);
  grantAll(s, 'vigor', 'recoilMail', 'cartographer', 'strataOath', 'bonePlate', 'vow', 'heartEater');
  s.player.gold = 999; G.buy(s, 'elixir');
  s.defDebt = 1; s.player.def -= 1;
  const back = G.deserialize(G.serialize(s));
  assert.equal(back.player.thorns, G.RELIC_RECOIL);
  assert.equal(back.player.atkBonus, s.player.atkBonus);
  assert.equal(back.player.atk, s.player.atk);
  assert.equal(back.player.takeFlat, s.player.takeFlat);
  assert.equal(back.relicState.survey, s.relicState.survey);
  assert.equal(back.relicState.heart, s.relicState.heart);
  assert.equal(back.defDebt, 1);
});

/* ─────────── 天赋（职业） ─────────── */
test('天赋：开局必须选一次，选定后锁定且不可重复', () => {
  const s = G.createRun('normal', 3);
  assert.equal(s.talent, null);
  assert.equal(s.talentPending, true);
  assert.deepEqual(G.chooseTalent(s, 'nope'), []);
  assert.equal(s.talentPending, true, '非法 id 不应清除待选状态');
  const evs = G.chooseTalent(s, 'gladiator');
  assert.equal(s.talent, 'gladiator');
  assert.equal(s.talentPending, false);
  assert.ok(evs.some((e) => e.type === 'talentPick' && e.id === 'gladiator'));
  assert.deepEqual(G.chooseTalent(s, 'brawler'), []);
  assert.equal(s.talent, 'gladiator', '选定后不能换天赋');
});

test('角斗士：场上仅 1 只存活怪物时攻击翻倍，预演与实际结算一致', () => {
  const s = fresh('normal', 11);
  G.chooseTalent(s, 'gladiator');
  s.player.sanity = 80;
  s.player.atk = 10; s.player.hp = 999; s.player.maxHp = 999;
  const put = (i) => { s.tiles[i].revealed = true; s.tiles[i].mob = { id: 'bat', hp: 999, atk: 0, def: 2, xp: 0, gold: 0 }; };
  assert.equal(G.visibleMobs(s), 0);
  assert.equal(G.atkOf(s), 10);
  put(5);
  assert.equal(G.visibleMobs(s), 1);
  assert.equal(G.atkOf(s), 12, '仅 1 只时 +2');
  const evs = G.attack(s, 5);
  const combat = evs.find((e) => e.type === 'combat');
  assert.equal(combat.deal, G.hitDamage(12, 2), '战斗按加成后的攻击结算');
  put(6); put(8);
  assert.equal(G.visibleMobs(s), 2);
  assert.equal(G.atkOf(s), 10, '两只以上不再翻倍');
});

test('角斗士：加攻不再有额外 +1，单怪时才是 +2', () => {
  const s = fresh('normal', 17);
  G.chooseTalent(s, 'gladiator');
  const p = s.player;
  const atk0 = p.atk;
  grant(s, 'whetstone');
  assert.equal(p.atk, atk0 + G.RELIC_WHETSTONE_ATK, '遗物加攻只按面板数值');
});

test('下楼清单：统计没拿的物品、没逛完的商店、没清的敌人', () => {
  const s = arena(7);
  assert.deepEqual(G.floorLeftovers(s), { items: 0, mobs: 0, total: 0 }, '空场没有遗留');

  const pot = s.tiles[3]; pot.kind = 'potion'; pot.revealed = true; pot.used = false;
  const chest = s.tiles[4]; chest.kind = 'chest'; chest.chest = { type: 'relic' }; chest.revealed = true; chest.used = false;
  const shop = s.tiles[5]; shop.kind = 'shopSupply'; shop.revealed = true; shop.used = false; shop.stock = { potion: 2, scroll: 0, bomb: 0 };
  putMob(s, 6, { hp: 10, atk: 1 });
  let left = G.floorLeftovers(s);
  assert.equal(left.items, 2, '药水 + 宝箱');
  assert.equal(left.mobs, 1);
  assert.equal(left.total, 3, '商店不再计入下楼提醒');

  pot.used = true;
  chest.used = true;
  shop.stock = { potion: 0, scroll: 0, bomb: 0 };
  shop.used = true;
  s.tiles[6].mob.hp = 0;
  left = G.floorLeftovers(s);
  assert.deepEqual(left, { items: 0, mobs: 0, total: 0 }, '处理干净后清单归零');

  // 没翻开的暗格不算「没拿的东西」，不提前泄密
  const t = s.tiles[8]; t.kind = 'potion'; t.revealed = false; t.used = false;
  assert.equal(G.floorLeftovers(s).items, 0);
});

test('格斗家成长是四项随机，且累计值写进 stats.brawler', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 80; seed++) {
    const s = G.createRun('normal', seed);
    G.chooseTalent(s, 'brawler');
    G.tapTile(s, 30);
    s.player.atk = 99999; s.player.hp = s.player.maxHp = 9999;
    s.stats.kills = G.BRAWLER_EVERY - 1;
    const t = s.tiles.find((x) => !x.mob && x.kind === 'empty');
    if (!t) continue;
    t.kind = 'monster';
    t.mob = { id: 'bat', icon: 'bat', hp: 1, maxHp: 1, atk: 0, def: 0, xp: 0, gold: 0 };
    t.revealed = true;
    const evs = G.attack(s, t.i);
    const g = evs.find((e) => e.type === 'brawlerGrow');
    if (!g) continue;
    seen.add(g.stat);
    assert.equal(s.stats.brawler[g.stat], g.n, '累计值与本次成长一致');
  }
  assert.deepEqual([...seen].sort(), ['atk', 'def', 'heal', 'hp'], '四项都应出现过');
});

test('事件排布：每个区至少一家遗物商店，且同一类不连发三次', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const sch = G.createRun('normal', seed).eventSchedule;
    for (let act = 0; act < 3; act++) {
      const slice = sch.filter((e) => e.floor > act * 10 && e.floor <= Math.min(G.MAX_FLOOR, act * 10 + 10));
      assert.ok(slice.some((e) => e.kind === 'shopRelic'), `seed${seed} 第 ${act + 1} 区应有遗物商店`);
    }
    for (let i = 2; i < sch.length; i++) {
      assert.ok(!(sch[i].kind === sch[i - 1].kind && sch[i].kind === sch[i - 2].kind),
        `seed${seed} 第 ${sch[i].floor} 层出现三连 ${sch[i].kind}`);
    }
  }
});

test('格斗家：每 5 杀随机成长一项，击杀回复按次回血', () => {
  const s = fresh('normal', 23);
  G.chooseTalent(s, 'brawler');
  const p = s.player;
  p.hp = 50; p.maxHp = 100;
  s.stats.kills = G.BRAWLER_EVERY - 1;
  const before = { hp: p.maxHp, def: p.def, atk: p.atk, heal: p.killHeal };
  const put = (i) => { s.tiles[i].revealed = true; s.tiles[i].mob = { id: 'bat', hp: 1, atk: 0, def: 0, xp: 0, gold: 0 }; };
  put(5);
  const evs = G.attack(s, 5);
  const grow = evs.find((e) => e.type === 'brawlerGrow');
  assert.ok(grow, `第 ${G.BRAWLER_EVERY} 杀应触发成长`);
  assert.ok(G.BRAWLER_TYPES.includes(grow.stat));
  const delta = { hp: p.maxHp - before.hp, def: p.def - before.def, atk: p.atk - before.atk, heal: p.killHeal - before.heal };
  assert.equal(Object.values(delta).filter((n) => n !== 0).length, 1, '每次只成长一项');
  assert.equal(delta[grow.stat], grow.n, '事件数值与实际成长一致');

  p.killHeal = 3; p.hp = 10;
  put(7);
  G.attack(s, 7);
  assert.equal(p.hp, 13, '击杀回复每次击杀都生效');
});

test('探险家：翻地板有小概率额外发现宝箱，每层最多一只', () => {
  const s = G.createRun('normal', 5);
  G.chooseTalent(s, 'treasureHunter');
  let found = 0;
  for (let f = 1; f <= 30; f++) {
    s.floor = f; G.buildFloor(s); G.ensureBoard(s, 30);
    const before = find(s, 'chest').length;
    // 把本层所有空地翻开，触发「发现宝箱」判定
    for (const t of s.tiles.filter((x) => !x.revealed && x.kind === 'empty')) G.tapTile(s, t.i);
    found += find(s, 'chest').length - before;
    assert.ok(find(s, 'chest').length - before <= 1, `第 ${f} 层最多发现一只`);
  }
  assert.ok(found > 0, '30 层里应至少发现一只宝箱');
});

test('寻宝铃按种子和深度低概率生成，重访及续档不刷新，累计最多四箱', () => {
  let nonMultiple = 0, missingMultiple = 0, full = 0;
  for(let seed=1;seed<=32;seed++){
    const s=G.createRun('normal',seed);
    grant(s,'treasureBell');
    for(let f=1;f<=G.MAX_FLOOR;f++){
      s.floor=f;
      G.buildFloor(s); G.ensureBoard(s,30);
      const found=find(s,'chest').length;
      assert.ok(found<=G.RELIC_BELL_CHEST);
      if(found&&f%3!==0)nonMultiple++;
      if(!found&&f%3===0&&G.relicBellRemaining(s)>0)missingMultiple++;
      if(found) {
        const copy=G.deserialize(G.serialize(s));
        assert.equal(G.relicBellRemaining(copy),G.relicBellRemaining(s));
        G.buildFloor(copy); G.ensureBoard(copy,30);
        assert.equal(find(copy,'chest').length,0);
      }
      if(f===G.MAX_FLOOR)assert.equal(found,0);
      assert.ok(s.growth.bellFloors.length<=4);
    }
    if(s.growth.bellFloors.length===4)full++;
    assert.equal(G.relicBellRemaining(s),4-s.growth.bellFloors.length);
  }
  assert.ok(nonMultiple>0 && missingMultiple>0 && full>0);
});

test('寻宝铃的出箱率按深度而非难度或重进次数变化', () => {
  let hits=0;
  for(let seed=1;seed<=1000;seed++){
    const s=G.createRun('normal',seed);
    s.floor=11;
    grant(s,'treasureBell');
    G.buildFloor(s);
    hits+=s.plan.chests;
  }
  assert.ok(hits>=85&&hits<=155, String(hits));
  assert.equal(G.RELIC_BELL_CHANCE,.12);
});

test('传说有独立低概率，不可用两件史诗升档且空普通池不会保送', () => {
  const rates=[1,50].map(floor=>{
    let count=0;
    for(let seed=1;seed<=1200;seed++){
      const s=G.createRun('normal',seed);
      s.floor=floor;
      G.offerRelics(s,[]);
      count+=s.relicChoices.filter(id=>G.relicById(id).rarity==='legendary').length;
    }
    return count/3600;
  });
  assert.ok(rates.every(r=>r>=.005&&r<=.017),rates.join(','));
  assert.equal(G.relicById('treasureBell').rarity,'legendary');
  assert.equal(G.relicById('strataOath').rarity,'legendary');
  const s=G.createRun('normal',3);
  grant(s,'bastion'); grant(s,'momentum'); grant(s,'treasureBell');
  assert.equal(G.exchangeTier(s,['bastion','momentum']),null);
  assert.equal(G.exchangeTier(s,['treasureBell']),'legendary');
  assert.ok(G.canExchangeRelics(s,['treasureBell']));
  s.relics=G.RELICS.filter(r=>r.rarity!=='legendary').map(r=>r.id);
  G.offerRelics(s,[]);
  assert.equal(s.relicChoices,null);
});

test('新增基础遗物在地板拾取、空库存和进包时生效，不叠永久面板', () => {
  const s=fresh('normal',21);
  Object.assign(s.player,{hp:10,maxHp:30,potions:0,bombs:0});
  grant(s,'patchWrap'); grant(s,'spareFuse');
  const [a,b]=s.tiles.filter(t=>t.kind==='empty');
  a.revealed=true;a.kind='potion';
  b.revealed=true;b.kind='bomb';
  G.tapTile(s,a.i);
  G.tapTile(s,b.i);
  assert.equal(s.player.hp,12);
  assert.equal(s.player.potions,1);
  assert.equal(s.player.bombs,2);
  const n=s.player.scrolls,m=s.player.antidotes;
  grant(s,'fieldKit');
  assert.equal(s.player.scrolls,n+1);
  assert.equal(s.player.antidotes,m+1);
  assert.equal(s.player.maxHp,30);
});


test('猎人用完本章两个遗物发现名额后，仍能发现卷轴箱', () => {
  let found = false;
  for(let seed=1; seed<=250 && !found; seed++) {
    const s=G.createRun('normal',seed);
    G.chooseTalent(s,'treasureHunter');
    s.growth.hunterChests[G.actOf(1)]=G.HUNTER_RELICS_PER_ACT;
    const events=G.tapTile(s,30);
    const e=events.find(e=>e.type==='chestFound');
    if(!e)continue;
    const n=s.player.scrolls;
    assert.equal(s.tiles[e.i].chest.type,'hunterSupplies');
    G.tapTile(s,e.i);
    assert.equal(s.player.scrolls,n+1);
    assert.equal(s.relicChoices,null);
    found=true;
  }
  assert.ok(found);
});

test('没有宝藏猎人与寻宝铃时，普通层不刷宝箱', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    for (const f of [2, 9, 31]) {
      const s = G.createRun(diff, 300 + f);
      s.floor = Math.min(f, G.MAX_FLOOR); G.buildFloor(s); G.ensureBoard(s, 30);
      assert.equal(find(s, 'chest').length, 0, '宝箱只来自精英/Boss/铃/探险家');
    }
  }
});

test('医者：开局及首次到达 4 的倍数主线层发药', () => {
  const s = fresh('normal', 41);
  const potions0 = s.player.potions;
  const evs = G.chooseTalent(s, 'healer');
  assert.equal(s.player.potions, potions0 + 1, '选定天赋时补发首层药水');
  assert.ok(evs.some((e) => e.type === 'item' && e.item === 'potion'));

  s.stairsFound = true; s.hasKey = true;
  const before = s.player.potions;
  G.tryDescend(s);
  assert.equal(s.floor, 2);
  assert.equal(s.player.potions, before, '常规下楼不发药');
  atFloor(s,3);s.stairsFound=true;s.hasKey=true;
  G.tryDescend(s);
  assert.equal(s.player.potions,before+1);

  const plain = fresh('normal', 42);
  const base = plain.player.potions;
  G.chooseTalent(plain, 'gladiator');
  plain.stairsFound = true; plain.hasKey = true;
  G.tryDescend(plain);
  assert.equal(plain.player.potions, base, '其他天赋不会额外发药');
});

test('医者：服药额外回复 10 点并永久 +10 生命上限', () => {
  const s = fresh('normal', 43);
  G.chooseTalent(s, 'healer');
  s.player.hp = 1;
  const potions0 = s.player.potions, max0 = s.player.maxHp;
  const evs = G.usePotion(s);
  assert.equal(s.player.potions, potions0 - 1);
  assert.equal(s.player.maxHp, max0 + G.HEALER_POTION_MAXHP);
  const healed = evs.find((e) => e.type === 'heal').amount;
  assert.equal(healed, Math.ceil((max0 + G.HEALER_POTION_MAXHP) * G.BAL.potionPct) + G.HEALER_POTION_HEAL, '药水基础回复 + 医者额外 10 点');
  assert.equal(s.player.hp, 1 + healed);

  const plain = fresh('normal', 43);
  plain.player.hp = 1;
  const plainMax = plain.player.maxHp;
  const plainHeal = G.usePotion(plain).find((e) => e.type === 'heal').amount;
  assert.equal(plain.player.maxHp, plainMax, '无天赋者生命上限不变');
  assert.equal(plainHeal, Math.ceil(plainMax * G.BAL.potionPct));
});

test('猎手水囊：击杀按概率掉药水，同种子回放一致', () => {
  const run = (seed, withRelic) => {
    const s = G.createRun('normal', seed);
    if (withRelic) grant(s, 'hunterFlask');
    s.floor = 3; G.buildFloor(s); G.ensureBoard(s, 30);
    Object.assign(s.player, { atk: 9999, def: 999, maxHp: 9999, hp: 9999 });
    const p0 = s.player.potions;
    let kills = 0;
    for (const t of s.tiles.filter((x) => x.kind === 'monster')) { G.attack(s, t.i); kills++; }
    return { drops: s.player.potions - p0, kills };
  };
  const a = run(11, true), b = run(11, true);
  assert.deepEqual(a, b, '同种子回放一致');
  assert.equal(run(11, false).drops, 0, '没有遗物就不掉');
  let drops = 0, kills = 0;
  for (let seed = 1; seed <= 300; seed++) { const r = run(seed, true); drops += r.drops; kills += r.kills; }
  assert.ok(drops > 0, '带遗物应能掉出药水');
  const rate = drops / kills;
  assert.ok(rate > 0.025 && rate < 0.075, `长期掉率应接近 ${Math.round(G.RELIC_KILL_POTION_CHANCE * 100)}%（实际 ${(rate * 100).toFixed(1)}%）`);
});

test('浓炼药液：每瓶药水额外回复 30 点，与医者、铁胃叠加', () => {
  const plain = fresh('normal', 98);
  plain.player.maxHp = 500; plain.player.hp = 10;
  const base = G.usePotion(plain).find((e) => e.type === 'heal').amount;

  const brew = fresh('normal', 98);
  grant(brew, 'richBrew');
  brew.player.maxHp = 500; brew.player.hp = 10;
  assert.equal(G.usePotion(brew).find((e) => e.type === 'heal').amount, base + G.RELIC_POTION_FLAT);

  const doc = fresh('normal', 98);
  G.chooseTalent(doc, 'healer');
  grant(doc, 'richBrew'); grant(doc, 'ironStomach');
  doc.player.maxHp = 500; doc.player.hp = 10;
  const healed = G.usePotion(doc).find((e) => e.type === 'heal').amount;
  assert.equal(healed, Math.ceil(doc.player.maxHp * 0.38) + G.HEALER_POTION_HEAL + G.RELIC_POTION_FLAT);
});

test('天赋勋章：首通点亮、重复通关返回 false、非法 id 不计', () => {
  const meta = { wins: 0, runs: 0 };
  assert.equal(G.awardTalentMedal(meta, 'gladiator'), true, '首次通关应点亮');
  assert.equal(meta.medals.gladiator, true);
  assert.equal(G.awardTalentMedal(meta, 'gladiator'), false, '同一天赋重复通关不再点亮');
  assert.equal(G.awardTalentMedal(meta, 'nope'), false, '未知天赋不写勋章');
  assert.equal(G.awardTalentMedal(meta, null), false);
  assert.deepEqual(Object.keys(meta.medals), ['gladiator']);

  assert.equal(G.awardTalentMedal(meta, 'brawler'), true, '另一天赋应点亮第二枚');
  assert.equal(G.talentMedalCount(meta), 2);
});

test('天赋勋章：读取存档时清理非法 id，计数只认现有天赋', () => {
  assert.deepEqual(G.sanitizeMedals({ gladiator: true, ghost: true }), { gladiator: true });
  assert.deepEqual(G.sanitizeMedals(null), {});
  assert.deepEqual(G.sanitizeMedals('x'), {});
  assert.equal(G.talentMedalCount({ medals: { gladiator: true, ghost: true } }), 1);
  assert.equal(G.talentMedalCount({}), 0);
  assert.equal(G.talentMedalCount(null), 0);

  const meta = { medals: { ghost: true } };
  assert.equal(G.awardTalentMedal(meta, 'treasureHunter'), true);
  assert.deepEqual(meta.medals, { treasureHunter: true }, '写入前先清掉脏数据');
});

test('天赋与击杀回复可存档往返；老存档补默认值且不强制选天赋', () => {
  const s = fresh('normal', 29);
  G.chooseTalent(s, 'brawler');
  s.player.killHeal = 4;
  s.stats.chests = 3; s.stats.chestRelics = 1;
  const back = G.deserialize(G.serialize(s));
  assert.equal(back.talent, 'brawler');
  assert.equal(back.talentPending, false);
  assert.equal(back.player.killHeal, 4);
  assert.equal(back.stats.chests, 3);
  assert.equal(back.stats.chestRelics, 1);

  const raw = JSON.parse(G.serialize(s));
  delete raw.talent; delete raw.talentPending; delete raw.player.killHeal;
  delete raw.stats.chests; delete raw.stats.chestRelics;
  const old = G.deserialize(JSON.stringify(raw));
  assert.equal(old.talent, null);
  assert.equal(old.talentPending, false, '老存档已开局，不强行插入选天赋');
  assert.equal(old.player.killHeal, 0);
  assert.equal(old.stats.chests, 0);
  assert.equal(old.stats.chestRelics, 0);
});

test('叙事：三幕边界与纪事解锁', () => {
  assert.deepEqual([1, 5, 10].map(G.actOf), [1, 1, 1], '1–10 层属第一幕');
  assert.deepEqual([11, 15, 20].map(G.actOf), [2, 2, 2], '11–20 层属第二幕');
  assert.deepEqual([21, 25, 30].map(G.actOf), [3, 3, 3], '21–30 层属第三幕');
  assert.equal(G.loreUnlocked(0), 0, '没下过潜时没有章节');
  assert.equal(G.loreUnlocked(1), 1);
  assert.equal(G.loreUnlocked(10), 3);
  assert.equal(G.loreUnlocked(29), 6);
  assert.equal(G.loreUnlocked(30), 7, '抵达渊心后解锁前七章');
  assert.equal(G.loreUnlocked(G.MAX_FLOOR), G.LORE_CHAPTERS.length, '抵达心壁尽头后全部解锁');
  for (const c of G.LORE_CHAPTERS) {
    assert.ok(Number.isInteger(c.at) && c.at >= 1 && c.at <= G.MAX_FLOOR, `章节 ${c.id} 的解锁层应在 1–50`);
  }
});

test('日志残页：第 10 层之前没有，之后按区带掉落且本局不重复', () => {
  const s = fresh('normal', 7);
  s.floor = 10;
  s.logFound = [];
  for (let k = 0; k < 20; k++) assert.equal(G.rollLogPage(s), null, '第 10 层不掉日志');
  s.floor = 11;
  let got = null;
  for (let k = 0; k < 400 && !got; k++) got = G.rollLogPage(s);
  assert.ok(got, '第 11 层有概率出');
  assert.equal(G.LOG_PAGES.find((p) => p.id === got).zone, 'seal', '第 11 层只出封印层那几页');
  s.logFound = G.logPagesOf('seal').map((p) => p.id);
  for (let k = 0; k < 20; k++) assert.equal(G.rollLogPage(s), null, '本局集齐后不再给重复页');
  s.floor = 30;
  s.logFound = [];
  assert.equal(G.rollLogPage(s), 'eye19', '渊心必出最后一页');
  assert.equal(G.logZoneOf(13), 'seal');
  assert.equal(G.logZoneOf(14), 'salt');
  assert.equal(G.logZoneOf(27), 'time');
  assert.equal(G.logZoneOf(30), 'eye');
});

test('50 层结构：深层首领只生成在各自关底', () => {
  assert.equal(G.MAX_FLOOR, 50);
  assert.equal(G.ACTS, 5);
  assert.equal(G.actOf(31), 4);
  assert.equal(G.actOf(41), 5);
  assert.ok(G.floorName(31).includes('渊底回廊'));
  assert.ok(G.floorName(41).includes('大地心脏'));
  for (const [f, id] of [[30, 'abyssSovereign'], [40, 'gatekeeper'], [50, 'heart']]) {
    const s = G.createRun('normal', 700 + f);
    s.floor = f; G.buildFloor(s); G.ensureBoard(s, 30);
    const boss = find(s, 'boss')[0];
    assert.equal(boss.mob.id, id, `第 ${f} 层首领错误`);
    assert.equal(boss.mob.boss, true);
  }
});

test('30/40 层阶梯：自动玩家无条件时返程、有条件时深入', () => {
  const s = G.createRun('normal', 710);
  s.floor = 30; G.buildFloor(s); G.ensureBoard(s, 30);
  s.bossDown = true; s.stairsFound = true;
  const offer = G.tryDescend(s);
  assert.ok(offer.some((e) => e.type === 'endingOffer'));
  assert.equal(s.floor, 30);
  assert.equal(s.endingFloor, 30);
  const leave = resolveEndingOffer(s);
  assert.ok(leave.some((e) => e.type === 'win'));
  assert.equal(s.status, 'won');
  assert.equal(s.ending, 'normal');

  const c = G.createRun('normal', 711);
  c.floor = 30; G.buildFloor(c); G.ensureBoard(c, 30);
  c.bossDown = true; c.stairsFound = true;
  c.keyTooth = true; c.keyHandle = true;
  G.tryDescend(c);
  resolveEndingOffer(c);
  assert.equal(c.floor, 31);
  assert.equal(c.status, 'playing');
  assert.equal(c.keyTooth, false);
  assert.equal(c.keyHandle, false);
  assert.equal(c.keyGateOpened, true);

  const d = G.createRun('normal', 712);
  d.floor = 40; G.buildFloor(d); G.ensureBoard(d, 30);
  d.bossDown = true; d.stairsFound = true;
  G.tryDescend(d);
  resolveEndingOffer(d);
  assert.equal(d.status, 'won');
  assert.equal(d.ending, 'deep');

  const e = G.createRun('normal', 713);
  e.floor = 40; G.buildFloor(e); G.ensureBoard(e, 30);
  e.bossDown = true; e.stairsFound = true; e.crackAccepted = true;
  G.tryDescend(e);
  resolveEndingOffer(e);
  assert.equal(e.floor, 41);
  assert.equal(e.status, 'playing');
});

function arenaBossTest(floor, theme = null) {
  const s = G.createRun('normal', 170001);
  s.actThemes[G.actOf(floor)] = theme;
  atFloor(s, floor);
  Object.assign(s.player, { hp: 80, maxHp: 100, atk: 200, def: 25, bombs: 4, sanity: 0 });
  G.syncStatus(s);
  return { s, boss: find(s, 'boss')[0] };
}

test('反击压过理智阈值时，单击预演同时计入上限截断', () => {
  const s = arena();
  const t = putMob(s, 0, { hp: 30, atk: 1, def: 1 });
  t.revealed = true;
  Object.assign(s.player, { hp: 30, maxHp: 30, sanity: 20, def: 0 });
  G.syncStatus(s);
  const f = G.previewStrike(s, t.i);
  assert.equal(f.take, 1);
  assert.equal(f.capLoss, 3);
  G.strike(s, t.i);
  assert.equal(s.player.sanity, 19);
  assert.equal(s.player.hp, 30 - f.take - f.capLoss);
});

test('低理智的有效上限约束使用药水与永久成长；恢复理智不会额外回血', () => {
  const s = G.createRun('normal', 7);
  Object.assign(s.player, { hp: 99, maxHp: 100, sanity: 20, gold: 999 });
  G.loseSanity(s, 1, []);
  assert.equal(G.maxHpOf(s.player), 85);
  assert.equal(s.player.hp, 85);
  const potions = s.player.potions;
  assert.deepEqual(G.usePotion(s), []);
  assert.equal(s.player.potions, potions, '当前有效上限已满，不浪费药水');
  G.buy(s, 'elixir');
  const permanent = 100 + G.SHOP_ELIXIR_HP;
  assert.equal(s.player.maxHp, permanent);
  assert.equal(s.player.hp, G.maxHpOf(s.player), '精粹只恢复到有效上限');
  G.gainSanity(s, 1, []);
  assert.equal(G.maxHpOf(s.player), permanent);
  assert.equal(s.player.hp, permanent - Math.floor(permanent * 0.15));
  assert.equal(G.maxHpOf({ maxHp: 1, sanity: 0 }), 1);
});

test('40 层：零理智也能解锁两道可见锁楔；普攻、炸弹和整场接口均不能越过封锁', () => {
  const { s, boss } = arenaBossTest(40);
  const outer = s.tiles.find(t => t.bossNode === 'outerSeal');
  const inner = s.tiles.find(t => t.bossNode === 'innerSeal');
  assert.ok(outer.revealed && inner.revealed);
  assert.equal(G.bossNodeReady(s, outer), true);
  assert.equal(G.bossNodeReady(s, inner), false);
  assert.equal(G.previewStrike(s, boss.i).warded, true);
  const before = s.stats.turns;
  assert.ok(G.attack(s, boss.i).some(e => e.type === 'bossWard'));
  G.setMode(s, 'bomb');
  assert.ok(G.tapTile(s, boss.i).some(e => e.type === 'bossWard'));
  assert.equal(s.player.bombs, 4);
  assert.equal(s.stats.turns, before);
  G.setMode(s, 'explore');
  G.tapTile(s, outer.i);
  assert.ok(s.player.defBreak, '徒手拆锁会破防');
  const half = Math.ceil(boss.mob.maxHp / 2);
  assert.equal(G.previewStrike(s, boss.i).deal, boss.mob.hp - half);
  assert.equal(G.previewStrike(s, boss.i).kill, false);
  G.strike(s, boss.i);
  assert.equal(boss.mob.hp, half, '过量伤害不穿过内锁');
  assert.equal(G.bossNodeReady(s, inner), true);
  assert.equal(G.previewStrike(s, boss.i).warded, true);
  const restored = G.deserialize(G.serialize(s));
  assert.ok(restored && G.previewStrike(restored, boss.i).warded, '续局保留半血锁楔与零理智');
  G.setMode(s, 'bomb');
  const hp = s.player.hp, def = boss.mob.def;
  s.player.shield = 3;
  const blast = G.tapTile(s, inner.i);
  assert.ok(blast.some(e=>e.type==='shieldAbsorb' && e.amount===3));
  assert.equal(s.player.hp, hp-4);
  assert.equal(boss.mob.def, def-4);
  assert.equal(s.player.bombs, 3);
  assert.equal(G.previewStrike(s, boss.i).warded, false);
  assert.ok(G.strike(s, boss.i).some(e => e.type === 'bossDown'));
  assert.equal(s.bossDown, true);
});

test('前两次关底按难度调整，非致命炸弹回击与预估相同而击杀时不回击', () => {
  for(const floor of [10,20]) {
    const bosses = ['easy','normal','hard'].map(d=>{
      const s = G.createRun(d,170001);
      atFloor(s,floor);
      return find(s,'boss')[0].mob;
    });
    assert.ok(bosses[0].maxHp < bosses[1].maxHp && bosses[1].maxHp < bosses[2].maxHp);
  }
  const {s,boss} = arenaBossTest(10);
  s.player.def = 0;
  s.player.shield = 1;
  const hp = s.player.hp;
  const loss = G.bossBombRecoil(s,boss.mob);
  assert.ok(loss>0);
  G.setMode(s,'bomb'); G.tapTile(s,boss.i);
  assert.equal(s.player.hp,hp-loss);
  boss.mob.hp = 1;
  G.setMode(s,'bomb');
  assert.ok(!G.tapTile(s,boss.i).some(e=>e.type==='damage'));
  assert.ok(s.bossDown);
});

test('深层 Boss 决斗内喝药占回合、承受回击；决斗外喝药不变', () => {
  const {s,boss}=arenaBossTest(40);
  Object.assign(s.player,{hp:50,maxHp:100,potions:4,shield:0,def:0});
  let turns=s.stats.turns;
  assert.ok(G.usePotion(s).some(e=>e.type==='heal'));
  assert.equal(s.stats.turns,turns);
  G.tapTile(s,s.tiles.find(t=>t.bossNode==='outerSeal').i);
  G.strike(s,boss.i);
  assert.equal(G.potionTurnCost(s),'counter');
  turns=s.stats.turns;
  s.player.shield=3;
  const events=G.usePotion(s);
  assert.equal(s.stats.turns,turns+1);
  assert.ok(events.some(e=>e.type==='potionTurn'&&e.cost==='counter'));
  assert.ok(events.some(e=>e.type==='shieldAbsorb'&&e.amount===3));
  assert.ok(events.findIndex(e=>e.type==='heal')<events.findIndex(e=>e.type==='damage'));
});

test('核心过载公开选择：硬打先吃冲击，卷轴可消掉且不推进蓄力', () => {
  const {s,boss}=arenaBossTest(50);
  Object.assign(s.player,{hp:220,maxHp:250,atk:500,def:60,scrolls:2});
  for(let i=0;i<4;i++) G.strike(s,boss.i);
  assert.equal(boss.mob.phaseId,'core');
  assert.ok(G.corePulseReady(boss.mob));
  s.player.burn=s.player.poison=null;
  s.player.shield=0;
  const projected=G.previewStrike(s,boss.i);
  assert.equal(projected.statusDamage,G.corePulsePower(s));
  assert.ok(G.corePulseReady(boss.mob),'查询预演不消耗过载');
  const saved=G.deserialize(G.serialize(s));
  assert.ok(G.strike(saved,boss.i).some(e=>e.type==='bossPulse'),'斩杀也要先结算过载');
  const events=G.dampenCorePulse(s);
  assert.ok(events.some(e=>e.type==='bossPulseDamped'));
  assert.equal(s.player.scrolls,1);
  assert.equal(boss.mob.doomCharge,1);
  assert.ok(!G.corePulseReady(boss.mob));
  assert.ok(G.strike(s,boss.i).some(e=>e.type==='win'));
});

test('终局核心蓄力之后喝药推进终焉，不能靠嗑药冻结倒计时', () => {
  const {s,boss}=arenaBossTest(50);
  Object.assign(s.player,{hp:200,maxHp:250,potions:4,atk:500,def:60});
  for(let i=0;i<4;i++) G.strike(s,boss.i);
  assert.equal(boss.mob.phaseId,'core');
  assert.equal(boss.mob.doomCharge,1);
  boss.mob.doomCharge=G.HEART.core.doom-1;
  assert.equal(G.potionTurnCost(s),'charge');
  const events=G.usePotion(s);
  assert.ok(events.some(e=>e.type==='heal'));
  assert.ok(events.some(e=>e.type==='bossCharge'&&e.left===0));
  assert.equal(s.deathCause,'doom');
});

test('30 层：同一个半血破绽按主题产生不同的徒手代价', () => {
  for (const [theme, key] of [['inferno', 'riftHeat'], ['totem', 'riftTotem'], ['grave', 'riftGrave']]) {
    const { s, boss } = arenaBossTest(30, theme);
    const node = s.tiles.find(t => t.bossNode === key);
    assert.ok(node?.revealed);
    assert.equal(boss.mob.poison, 0, '主线首领不抢在沼泽之前教学剧毒');
    assert.equal(G.bossNodeReady(s, node), false);
    assert.ok(G.strike(s, boss.i).some(e => e.type === 'bossNodeLit'));
    assert.equal(boss.mob.hp, Math.ceil(boss.mob.maxHp / 2));
    assert.equal(G.previewStrike(s, boss.i).warded, true);
    G.tapTile(s, node.i);
    assert.equal(G.previewStrike(s, boss.i).warded, false);
    if (theme === 'inferno') assert.equal(s.player.burn.dmg, 4);
    if (theme === 'totem') assert.ok(s.player.defBreak);
    if (theme === 'grave') { assert.equal(s.player.scrolls, 0); assert.equal(boss.mob.reviveHp, 0); }
  }
});

test('30 层墓园：炸掉墓锚仍有复活；反震清空第一管血也必须复活', () => {
  const { s, boss } = arenaBossTest(30, 'grave');
  const anchor = s.tiles.find(t => t.bossNode === 'riftGrave');
  G.strike(s, boss.i);
  G.setMode(s, 'bomb');
  G.tapTile(s, anchor.i);
  const revive = Math.ceil(boss.mob.maxHp * G.GRAVE_REVIVE_PCT);
  assert.equal(boss.mob.reviveHp, revive);
  s.player.atk = boss.mob.hp + boss.mob.def + G.SANITY_BREAKDOWN_ATK_PENALTY - 1;
  s.player.thorns = 1;
  const f = G.previewStrike(s, boss.i);
  assert.equal(f.deal, boss.mob.hp - 1);
  assert.equal(f.thornsKill, false, '反震只能打掉第一管');
  const events = G.strike(s, boss.i);
  assert.ok(events.some(e => e.type === 'revive'));
  assert.ok(!events.some(e => e.type === 'bossDown'));
  assert.equal(boss.mob.hp, revive);
  assert.equal(boss.mob.revived, true);
});

test('10 层：龙息提前预告，伏低推进状态且只吃少量伤害', () => {
  const {s,boss}=arenaBossTest(10);
  Object.assign(s.player,{atk:10,maxHp:100,hp:100,shield:0});
  G.strike(s,boss.i);
  const intent=G.bossPressure(s,boss.mob);
  assert.equal(intent?.kind,'breath');
  s.player.burn=s.player.poison=null;
  assert.equal(G.previewStrike(s,boss.i).statusDamage,intent.raw);
  const before=s.player.hp, turns=s.stats.turns;
  const next=G.answerBossPressure(s,boss.i);
  assert.ok(next.some(e=>e.type==='bossPressure'&&e.answer==='brace'));
  assert.equal(s.player.hp,before-2);
  assert.equal(s.stats.turns,turns+1);
  assert.equal(G.bossPressure(s,boss.mob),null);
});

test('20 层：炉子影响共鸣，消耗一张卷轴后不再触发', () => {
  const {s,boss}=arenaBossTest(20,'inferno');
  const furnace=s.tiles.find(t=>t.bossNode==='furnace');
  Object.assign(s.player,{atk:40,hp:80,maxHp:100,scrolls:1});
  G.strike(s,boss.i);
  assert.equal(G.bossPressure(s,boss.mob)?.kind,'surge');
  const raw=G.bossPressure(s,boss.mob).raw;
  G.tapTile(s,furnace.i);
  assert.ok(G.bossPressure(s,boss.mob).raw<raw);
  assert.ok(G.answerBossPressure(s,boss.i).some(e=>e.answer==='scroll'));
  assert.equal(s.player.scrolls,0);
  assert.equal(G.bossPressure(s,boss.mob),null);
});

test('30 层：拆机关后回卷，炸弹能在伤害结算前打断', () => {
  const {s,boss}=arenaBossTest(30,'totem');
  G.strike(s,boss.i);
  const node=s.tiles.find(t=>t.bossNode==='riftTotem');
  s.mode='explore';G.tapTile(s,node.i);
  assert.equal(G.bossPressure(s,boss.mob)?.kind,'rupture');
  G.setMode(s,'bomb');
  const result=G.tapTile(s,boss.i);
  assert.ok(result.some(e=>e.type==='bossPressure'&&e.answer==='bomb'));
  assert.equal(G.bossPressure(s,boss.mob),null);
});

test('40 层：审判可舍弃一瓶药水引开，不获得治疗', () => {
  const {s,boss}=arenaBossTest(40);
  s.mode='explore';G.tapTile(s,s.tiles.find(t=>t.bossNode==='outerSeal').i);
  G.strike(s,boss.i);
  G.tapTile(s,s.tiles.find(t=>t.bossNode==='innerSeal').i);
  assert.equal(G.bossPressure(s,boss.mob)?.kind,'verdict');
  s.player.shield=0;s.player.potions=1;
  assert.deepEqual(G.answerBossPressure(s,boss.i),[]);
  s.player.burn=s.player.poison=null;
  const hp=s.player.hp;
  const out=G.answerBossPressure(s,boss.i,'potion');
  assert.ok(out.some(e=>e.type==='bossPressure'&&e.answer==='potion'));
  assert.equal(s.player.hp,hp);
  assert.equal(s.player.potions,0);
  assert.equal(G.bossPressure(s,boss.mob),null);
});

test('终局外壳轻击预演一致，低生命上限不再只能靠炸弹破壳', () => {
  const {s,boss}=arenaBossTest(50);
  Object.assign(s.player,{hp:29,maxHp:29,atk:200,def:0,sanity:100});
  assert.ok(G.previewStrike(s,boss.i).lethal);
  assert.equal(G.previewStrike(s,boss.i,true).reflect,G.SHELL_CHIP_DAMAGE);
  assert.ok(G.chipHeartShell(s,boss.i).some(e=>e.type==='damage'&&e.source==='reflect'&&e.amount===G.SHELL_CHIP_DAMAGE));
  assert.equal(s.player.hp,29-G.SHELL_CHIP_DAMAGE);
});

test('主线每层最多一瓶地面药，困难开局库存按难度配置', () => {
  let barren=0;
  for(let f=1;f<=G.MAX_FLOOR;f++){
    const s=G.createRun('hard',170001+f*7919);
    assert.equal(s.player.potions,G.DIFFICULTIES.hard.potions);
    atFloor(s,f);
    const medicine=find(s,'potion').length;
    assert.ok(medicine<=1);
    if(f===1 || f<50 && G.isBossFloor(f))assert.equal(medicine,1);
    if(!medicine)barren++;
  }
  assert.ok(barren>=10);
});

test('20 层：图腾巨像保留三座图腾；熔炉路线可避开热浪，也能带着灼烧抢攻', () => {
  const totem = arenaBossTest(20, 'totem');
  assert.equal(totem.s.tiles.filter(t => t.kind.startsWith('totem')).length, 3);
  const rush = arenaBossTest(20, 'inferno');
  assert.equal(rush.s.tiles.filter(t => t.fire).length >= 2, true);
  assert.ok(G.strike(rush.s, rush.boss.i).some(e => e.type === 'bossDown'));
  assert.equal(rush.s.player.burn.dmg, 3, '即使一击击败，存活熔炉也会喷出热浪');
  const prepared = arenaBossTest(20, 'inferno');
  G.tapTile(prepared.s, prepared.s.tiles.find(t => t.bossNode === 'furnace').i);
  assert.ok(!prepared.s.tiles.some(t => t.fire));
  G.strike(prepared.s, prepared.boss.i);
  assert.equal(prepared.s.player.burn, null);
});

test('结局：第 50 层击败大地心脏进入完美结局', () => {
  const s = G.createRun('normal', 714);
  s.floor = 50; G.buildFloor(s); G.ensureBoard(s, 30);
  const boss = find(s, 'boss')[0];
  Object.assign(s.player, { hp: 9999, maxHp: 9999, atk: 9999, def: 999, sanity: 100, thorns: 0, freeKill: false });
  boss.mob.hp = 1;
  for(let i=0;i<5;i++) G.strike(s, boss.i);
  assert.equal(s.status, 'won');
  assert.equal(s.ending, 'perfect');

});


test('残钥·柄：种子固定一处来源，搜刮对应事件时获得', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const s = G.createRun('normal', seed);
    assert.ok(s.keyHandleFloor >= 11 && s.keyHandleFloor <= 30, `seed${seed} 柄的层数越界`);
    assert.ok(['corpse', 'bones', 'tomb', 'hut', 'sacrifice'].includes(s.keyHandleKind));
  }
  // 分别验证遗骸、匣子、小屋三种来源都能真正发钥
  for (const [kind, run] of [
    ['corpse', (s) => { const t = s.tiles[0]; t.kind = 'corpse'; t.revealed = true; t.used = false; s.floor = s.keyHandleFloor; s.keyHandleKind = 'corpse'; G.remainsSearch(s, 0); }],
    ['hut', (s) => { const t = s.tiles[0]; t.kind = 'hut'; t.revealed = true; t.used = false; s.floor = s.keyHandleFloor; s.keyHandleKind = 'hut'; G.hutEnter(s, 0); }],
    ['sacrifice', (s) => { const t = s.tiles[0]; t.kind = 'sacrifice'; t.revealed = true; t.used = false; s.floor = s.keyHandleFloor; s.keyHandleKind = 'sacrifice'; s.box = { stage: 0, done: false }; s.player.hp = s.player.maxHp = 999; G.boxChoose(s, 0, 'reach'); }],
  ]) {
    const s = G.createRun('normal', 808);
    s.keyHandleFloor = 11; s.keyHandleKind = kind;
    run(s);
    assert.equal(s.keyHandle, true, `${kind} 应给出残钥·柄`);
  }
});

test('残钥·齿：第 20 层首领必掉；第 30 层锁孔必须两半齐全', () => {
  const s = G.createRun('normal', 809);
  s.floor = 20; G.buildFloor(s); G.ensureBoard(s, 30);
  const boss = find(s, 'boss')[0];
  Object.assign(s.player, { atk: 999, hp: 999, maxHp: 999 });
  boss.mob.hp = 1;
  G.attack(s, boss.i);
  assert.equal(s.keyTooth, true);

  const no = G.createRun('normal', 810);
  no.floor = 30; G.buildFloor(no); G.ensureBoard(no, 30);
  no.bossDown = true; no.stairsFound = true;
  G.tryDescend(no);
  G.chooseEnding(no, 'continue');
  assert.equal(no.floor, 30, '缺钥匙不能继续');

  const half = G.createRun('normal', 811);
  half.floor = 30; G.buildFloor(half); G.ensureBoard(half, 30);
  half.bossDown = true; half.stairsFound = true; half.keyTooth = true;
  G.tryDescend(half);
  G.chooseEnding(half, 'continue');
  assert.equal(half.floor, 30, '只有一半不能继续');

  const both = G.createRun('normal', 812);
  both.floor = 30; G.buildFloor(both); G.ensureBoard(both, 30);
  both.bossDown = true; both.stairsFound = true; both.keyTooth = true; both.keyHandle = true;
  G.tryDescend(both);
  G.chooseEnding(both, 'continue');
  assert.equal(both.floor, 31);
  assert.equal(both.keyGateOpened, true);
});

test('旧图书馆：所有种子都给读完后的裂缝留出候选楼层', () => {
  for (let seed = 1; seed <= 512; seed++) {
    const floor = G.libraryFloorFor(seed);
    assert.ok(floor >= 31 && floor < 39, `seed=${seed} 没有后一层可生成裂缝`);
  }
});

test('旧图书馆：阅读禁书残章，理智上限 −20、生命上限 −2', () => {
  const s = G.createRun('normal', 820);
  const f = G.libraryFloorFor(s.seed);
  assert.ok(f >= 31 && f <= 38);
  s.floor = f; G.buildFloor(s); G.ensureBoard(s, 30);
  const lib = find(s, 'library')[0];
  assert.ok(lib && !lib.revealed);
  s.player.sanity = 90; s.player.maxHp = 30; s.player.hp = 30;
  const evs = G.libraryChoose(s, lib.i, 'read');
  assert.equal(s.bookChapter, true);
  assert.equal(s.sanityMax, 80);
  assert.equal(s.player.sanity, 80);
  assert.equal(s.player.maxHp, 28);
  assert.equal(s.libraryUsed, true);
  assert.equal(lib.kind, 'empty');
  assert.ok(evs.some((e) => e.type === 'library' && e.action === 'read'));
  // 持有残章时每下一层额外掉 2 理智
  const d = G.createRun('normal', 821);
  d.floor = 31; G.buildFloor(d); G.ensureBoard(d, 30);
  d.bookChapter = true; d.player.sanity = 100; d.stairsFound = true; d.hasKey = true;
  G.tryDescend(d);
  assert.equal(d.floor, 32);
  assert.equal(d.player.sanity, 97, '正常下行 −1，残章再 −2');
});

test('旧图书馆：拒绝阅读则本局不再有残章', () => {
  const s = G.createRun('normal', 822);
  const f = G.libraryFloorFor(s.seed);
  s.floor = f; G.buildFloor(s); G.ensureBoard(s, 30);
  const lib = find(s, 'library')[0];
  G.libraryChoose(s, lib.i, 'leave');
  assert.equal(s.bookChapter, false);
  assert.equal(s.libraryUsed, true);
  assert.equal(s.sanityMax, G.SANITY_MAX);
});

test('低语裂缝：交出残章后才承认 40 层洞穴；拒绝则永久关闭', () => {
  const s = G.createRun('normal', 823);
  const t = s.tiles[0];
  t.kind = 'crack'; t.revealed = true; t.used = false;
  s.bookChapter = true;
  G.crackChoose(s, 0, 'give');
  assert.equal(s.crackAccepted, true);
  assert.equal(s.bookChapter, false);
  assert.equal(s.crackUsed, true);
  assert.equal(t.kind, 'empty');

  const r = G.createRun('normal', 824);
  const t2 = r.tiles[0];
  t2.kind = 'crack'; t2.revealed = true; t2.used = false;
  r.bookChapter = true;
  G.crackChoose(r, 0, 'refuse');
  assert.equal(r.crackAccepted, false);
  assert.equal(r.crackUsed, true);

  const no = G.createRun('normal', 825);
  no.floor = 40; G.buildFloor(no); G.ensureBoard(no, 30);
  no.bossDown = true; no.stairsFound = true;
  G.tryDescend(no);
  G.chooseEnding(no, 'continue');
  assert.equal(no.floor, 40, '没有洞穴不能进入 41 层');
});
