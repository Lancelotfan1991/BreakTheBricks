// 自动玩家：用于平衡性与稳定性验证
// node tests/simulate.mjs [runs] [difficulty] [build] [talent]   build ∈ reason(推理流) / body(体魄流)，缺省为混合抓取；talent ∈ gladiator / brawler / treasureHunter / healer
import {
  createRun, tapTile, strike, previewStrike, usePotion, eventBuy, altarChoose, tryDescend, closePending, useDoor,
  forecast, maxHpOf, neighbors, canDescend, SIZE, MAX_FLOOR, shopPrice, bossNodeReady, bossFightIndex, chooseMastery, setMode, chooseRelic, chooseLevel,
  levelChoiceStat, levelChoiceAmount, chooseTalent, atkOf, wallOpen, chooseTheme,
  spinWheel, boxChoose, BOX_STAGES, chooseEnding, libraryChoose, crackChoose, hutEnter, remainsSearch, REMAINS_KINDS,
  toggleFlag, flagCap, flagBonusLeft, ALTAR_FLAG_BONUS, RELIC_SURVEY_CAP, EVENT_ITEMS,
  relicById, relicPrice,
} from '../public/src/game.js';

const isMob = (t) => t.mob && t.mob.hp > 0;
// 石墙不参与雷数推理：它永远不会是威胁，但未解锁时点了也是白点
const wallBlocks = (s, t) => t.kind === 'wall' && !t.revealed && !wallOpen(s, t.i);

// 演绎的另一半：暗格数正好等于「数字 − 已插旗」→ 这些暗格全是威胁，插旗规避。
// 插旗不消耗回合，所以这是纯收益；也是测量识破收益与推理流的前提。
function flagPass(s) {
  const cap = flagCap(s);
  if (s.flags >= cap) return false;
  for (const t of s.tiles) {
    if (!t.revealed || t.kind !== 'empty' || t.n === 0) continue;
    const nb = neighbors(t.i);
    const flags = nb.filter((j) => s.tiles[j].flagged).length;
    const hidden = nb.filter((j) => !s.tiles[j].revealed && !s.tiles[j].flagged && s.tiles[j].kind !== 'wall');
    if (!hidden.length || hidden.length !== t.n - flags) continue;
    let did = false;
    for (const j of hidden) {
      if (s.flags >= cap) break;
      toggleFlag(s, j); did = true;
    }
    if (did) return true;
  }
  return false;
}

function bestSafeTile(s) {
  // 演绎：数字格标记数 == 数字 → 其余暗格安全
  for (const t of s.tiles) {
    if (!t.revealed || t.kind !== 'empty' || t.n === 0) continue;
    const nb = neighbors(t.i);
    const flags = nb.filter((j) => s.tiles[j].flagged).length;
    if (flags !== t.n) continue;
    const hidden = nb.filter((j) => !s.tiles[j].revealed && !s.tiles[j].flagged && s.tiles[j].kind !== 'wall');
    if (hidden.length) return (hidden.find((j) => !s.tiles[j].fire) ?? hidden[0]);
  }
  // 数字格已无暗邻居威胁 → 无
  let best = -1, bestRisk = 99;
  for (const t of s.tiles) {
    if (t.revealed || t.flagged) continue;
    if (wallBlocks(s, t)) continue; // 未解锁的墙点了也是白点
    const nb = neighbors(t.i).filter((j) => s.tiles[j].revealed && s.tiles[j].kind === 'empty');
    if (!nb.length) continue;
    let risk = 0;
    for (const j of nb) {
      const jn = neighbors(j);
      const flags = jn.filter((k) => s.tiles[k].flagged).length;
      const hid = jn.filter((k) => !s.tiles[k].revealed && !s.tiles[k].flagged).length;
      const left = s.tiles[j].n - flags;
      risk = Math.max(risk, hid ? left / hid : 0);
    }
    if (risk < bestRisk) { bestRisk = risk; best = t.i; }
  }
  if (best >= 0 && bestRisk <= 0.34) return best;
  // 全暗：优先非火格与角落（邻居少）；未解锁的墙留到最后，点了也不消耗但毫无收益
  const hidden = s.tiles.filter((t) => !t.revealed && !t.flagged && !wallBlocks(s, t));
  if (!hidden.length) return -1;
  if (bestRisk <= 0.5) return best;
  hidden.sort((a, b) => Number(a.fire) - Number(b.fire) || neighbors(a.i).length - neighbors(b.i).length);
  return hidden[0].i;
}

function shopPass(s, build) {
  const p = s.player;
  // 购买只能发生在当前层的事件格上：找到卖这件商品的那类格子再下单
  const tileFor = (id) => {
    const kind = Object.keys(EVENT_ITEMS).find((k) => EVENT_ITEMS[k].includes(id));
    return s.tiles.find((t) => t.kind === kind && t.revealed && !t.used);
  };
  const tryBuy = (id) => {
    const t = tileFor(id);
    if (!t) return false;
    if (id === 'relic') {
      const offers = (t.relicOffer || []).filter((rid) => !s.relics.includes(rid));
      if (!offers.length) return false;
      const saved = s.relicChoices;
      s.relicChoices = offers;
      const rid = pickRelic(s, build);
      s.relicChoices = saved;
      const r = relicById(rid);
      if (r && p.gold >= relicPrice(s, r.rarity)) return eventBuy(s, t.i, 'relic', rid).some((e) => e.type === 'buy');
      return false;
    }
    if ((t.stock[id] || 0) > 0 && p.gold >= shopPrice(s, id)) {
      return eventBuy(s, t.i, id).some((e) => e.type === 'buy');
    }
    return false;
  };
  let guard = 0;
  while (guard++ < 12) {
    if (p.poison && tryBuy('antidote')) continue;
    if (p.hp < maxHpOf(p) * 0.5 && p.potions === 0 && tryBuy('potion')) continue;
    if (build === 'reason' && flagBonusLeft(s) > 0 && p.gold >= shopPrice(s, 'pouch') + 20 && tryBuy('pouch')) continue;
    if (build === 'body' && p.gold >= shopPrice(s, 'elixir') + 20 && tryBuy('elixir')) continue;
    if (p.gold >= shopPrice(s, 'whet') + 20 && tryBuy('whet')) continue;
    if (build === 'reason' && p.scrolls < 2 && p.gold >= shopPrice(s, 'scroll') + 20 && tryBuy('scroll')) continue;
    if (p.potions < 2 && tryBuy('potion')) continue;
    if (tryBuy('relic')) return;
    break;
  }
}

const RELIC_PREF = ['momentum', 'strataOath', 'vow', 'dragonWard', 'ironStomach', 'vampiricEdge', 'heartEater',
  'guardianBane', 'thornMail', 'recoilMail', 'spikedMail', 'alchemist', 'whetSoul', 'vigor', 'midas', 'bloodSac',
  'ribguard', 'bannerLord', 'bannerBearer', 'pennant', 'siegeBreak', 'moraleBreak', 'spikeSoles', 'carefulStep',
  'mint', 'lootSack', 'bounty', 'deed', 'usury', 'deepPockets', 'greedyHeart', 'altarGrace', 'warPaint', 'whetstone',
  'prospector', 'richBrew', 'hunterFlask', 'steadyNerve', 'treasureBell',
  'torch', 'perfectMind', 'trapSalvage', 'tally', 'blastWave', 'cartographer', 'bloodPact', 'glassCannon',
  'chronicle', 'bonePlate', 'rations', 'bombBag', 'powderKeg', 'fuse', 'forge', 'blastCharge', 'siegeBlast', 'bombCache',
  'pawnTicket'];

// 两条构筑轴各自的取舍顺序：用来验证「专投一条」是否真的能通关，而不是只测混合抓取
const BUILD_PREF = {
  reason: ['bannerBearer', 'pennant', 'siegeBreak', 'moraleBreak', 'perfectMind', 'bannerLord', 'cartographer',
    'tally', 'trapSalvage', 'chronicle', 'momentum', 'dragonWard', 'guardianBane', 'recoilMail', 'thornMail',
    'spikedMail', 'whetSoul', 'whetstone', 'vigor', 'ironStomach', 'vampiricEdge', 'bonePlate', 'rations',
    'lootSack', 'bounty', 'deed', 'usury', 'midas', 'alchemist', 'mint', 'deepPockets', 'greedyHeart', 'altarGrace', 'warPaint', 'prospector',
    'treasureBell', 'steadyNerve', 'richBrew', 'hunterFlask',
    'spikeSoles', 'carefulStep', 'blastWave', 'torch', 'bloodSac', 'ribguard', 'strataOath', 'bloodPact',
    'glassCannon', 'heartEater', 'vow', 'bombBag', 'powderKeg', 'fuse', 'forge', 'blastCharge', 'siegeBlast', 'bombCache',
    'pawnTicket'],
  body: ['strataOath', 'recoilMail', 'vigor', 'vow', 'ironStomach', 'richBrew', 'hunterFlask', 'vampiricEdge', 'heartEater', 'dragonWard',
    'steadyNerve', 'thornMail', 'guardianBane', 'momentum', 'midas', 'alchemist', 'whetSoul', 'altarGrace', 'warPaint', 'bloodPact',
    'glassCannon', 'bloodSac', 'ribguard', 'spikedMail', 'whetstone', 'lootSack', 'bannerLord', 'bannerBearer',
    'treasureBell',
    'siegeBreak', 'moraleBreak', 'spikeSoles', 'carefulStep', 'mint', 'deepPockets', 'greedyHeart', 'prospector',
    'perfectMind', 'blastWave', 'cartographer', 'trapSalvage', 'bonePlate', 'rations', 'tally', 'chronicle',
    'torch', 'pennant', 'bounty', 'deed', 'usury', 'bombBag', 'powderKeg', 'fuse', 'forge', 'blastCharge', 'siegeBlast', 'bombCache',
    'pawnTicket'],
};

// 升级三选一：按「此刻的实际缺口」估值；每层/每击杀类按剩余层数与击杀数折算
export function levelValue(s, id) {
  const p = s.player;
  const stat = levelChoiceStat(id), n = levelChoiceAmount(id);
  const missing = Math.max(0, maxHpOf(p) - p.hp);
  const left = Math.max(1, MAX_FLOOR - s.floor);   // 还剩几层
  const kills = 12;                                 // 每层大约击杀数
  if (stat === 'atk') return n * 6;
  if (stat === 'def') return n * 10;
  if (stat === 'maxHp') return n * 1.4 + Math.min(n, missing) * 0.6;
  if (stat === 'heal') return Math.min(n * left, missing * 3) * 0.15;
  if (stat === 'gold') return Math.min(n * left, Math.max(0, 160 - p.gold)) * 0.06;
  if (stat === 'xpKill') return n * kills * left * 0.22;
  if (stat === 'xpFloor') return n * left * 0.9;
  if (stat === 'atkFloor') return n * left * 6;
  if (stat === 'defFloor') return n * left * 10;
  if (stat === 'goldKill') return n * kills * left * 0.12;
  if (stat === 'healKill') return n * kills * left * 0.2;
  return 0;
}

function pickLevel(s) {
  return s.levelChoices.slice().sort((a, b) => levelValue(s, b) - levelValue(s, a))[0];
}

// 主题按种子固定挑选，保证两种区域都会被跑到；第三区同样由种子决定拿哪个
function pickTheme(s) {
  const choices = s.themeChoices;
  return choices[(s.seed >>> 1) % choices.length];
}

function pickRelic(s, prefer) {
  const table = BUILD_PREF[prefer] || RELIC_PREF;
  if (prefer && !BUILD_PREF[prefer]) {
    if (s.relicChoices.includes(prefer)) return prefer;
    const idle = table.slice().reverse().find((id) => s.relicChoices.includes(id));
    return idle || s.relicChoices[0];
  }
  const hurt = s.player.hp < maxHpOf(s.player) * 0.6;
  const val = (id) => {
    const idx = table.indexOf(id);
    // 表外遗物给低分而不是 indexOf(-1) 反推出的最高分，否则新增遗物会被机器人当成首选
    let v = idx < 0 ? -5 : table.length - idx;
    if (hurt && ['ironStomach', 'vampiricEdge', 'alchemist', 'dragonWard', 'altarGrace', 'chronicle', 'rations', 'vow', 'heartEater'].includes(id)) v += 12;
    if (!hurt && ['whetSoul', 'whetstone', 'bloodPact', 'glassCannon', 'momentum', 'warPaint', 'heartEater', 'tally', 'trapSalvage', 'torch', 'lootSack'].includes(id)) v += 8;
    if (['bannerLord', 'bannerBearer', 'siegeBreak', 'moraleBreak'].includes(id)) v += 4; // 机器人会插旗，这几条不再是白板
    return v;
  };
  return s.relicChoices.slice().sort((a, b) => val(b) - val(a))[0];
}

export function resolveEndingOffer(s) {
  const canContinue = s.endingFloor === 30 ? s.keyTooth && s.keyHandle : s.crackAccepted;
  return chooseEnding(s, canContinue ? 'continue' : 'leave');
}

// 整场预演仅用于策略估价；出手和面板使用同一份单击预演。
function cheapFight(s, t, hpRatio) {
  if (!t.revealed || !isMob(t)) return false;
  const one = previewStrike(s, t.i);
  if (one.blocked || one.lethal) return false;
  const estimate = forecast(s.player, t.mob, atkOf(s));
  return !estimate.lethal && estimate.take + one.statusDamage <= s.player.hp * hpRatio;
}

export function playRun(difficulty, seed, verbose = false, prefer = null, build = null, talent = 'gladiator') {
  const s = createRun(difficulty, seed);
  chooseTalent(s, talent);
  const trace = [];
  const floors = [];
  let guard = 0, dmg = 0, healed = 0, potionsUsed = 0, blocked = 0, ambushes = 0;
  let solves = 0, solveFlags = 0, perfect = 0;
  let retry = -1, retrySig = '';
  let mark = { floor: 1, dmg: 0, healed: 0 };
  const snap = () => {
    floors.push({ floor: mark.floor, hp: s.player.hp, maxHp: maxHpOf(s.player), lv: s.player.lv, atk: s.player.atk, def: s.player.def, gold: s.player.gold, potions: s.player.potions, dmg: dmg - mark.dmg, healed: healed - mark.healed });
    mark = { floor: s.floor, dmg, healed };
  };
  const run = (fn, ...a) => {
    const evs = fn(s, ...a);
    for (const e of evs) {
      if (e.type === 'damage') dmg += e.amount;
      if (e.type === 'ambush') ambushes++;
      if (e.type === 'heal') healed += e.amount;
      if (e.type === 'solved') { solves++; solveFlags += e.flagged.length; if (e.flagged.length === e.count) perfect++; }
      if (e.type === 'descend' || e.type === 'win') snap();
    }
    return evs;
  };
  while (s.status === 'playing' && guard++ < 12000) {
    if (s.floorBuildChoices) {
      const weights = { fieldNotes: s.player.scrolls < 2 ? 9 : 3, stipend: 4, deduction: 4, foresight: 5, edge: 7, stamina: 3, freshGuard: 4, aftercare: 8, charges: s.player.bombs < 2 ? 8 : 3, fieldChemist: s.player.antidotes < 1 ? 8 : 2, powder: 6, salvage: 9 };
      run(chooseMastery, s.floorBuildChoices.slice().sort((a, b) => weights[b] - weights[a])[0]); continue;
    }
    if (s.levelChoices) { run(chooseLevel, pickLevel(s)); continue; }
    if (s.relicChoices) { run(chooseRelic, pickRelic(s, build || prefer)); continue; }
    if (s.themeChoices) { run(chooseTheme, pickTheme(s)); continue; }
    if (s.endingFloor) { run(resolveEndingOffer); continue; }
    if (s.pendingHut >= 0) { run(hutEnter, s.pendingHut); continue; }
    if (s.pendingLibrary >= 0) { run(libraryChoose, s.pendingLibrary, 'read'); continue; }
    if (s.pendingCrack >= 0) { run(crackChoose, s.pendingCrack, 'give'); continue; }
    if (s.pendingWheel >= 0) { run(spinWheel, s.pendingWheel); continue; }
    if (s.pendingSacrifice >= 0) {
      const st = BOX_STAGES[s.box.stage];
      if (st && s.player.hp > st.cost) run(boxChoose, s.pendingSacrifice, 'reach');
      else run(boxChoose, s.pendingSacrifice, 'stop');
      continue;
    }
    if (s.pendingAltar >= 0) {
      const p = s.player;
      // 加满上限后旗帜祝福会被拒绝且不消耗祭坛，必须换一个选项，否则 pendingAltar 永远关不掉
      const choice = p.hp < maxHpOf(p) * 0.6 ? 'pray'
        : build === 'reason' && flagBonusLeft(s) >= ALTAR_FLAG_BONUS ? 'banner'
          : p.hp > 20 ? 'blood' : p.def > 0 ? 'greed' : 'pray';
      run(altarChoose, s.pendingAltar, choice);
      continue;
    }
    // 大地之门整局只有一次：退回 5 层补资源，是正收益但会拖慢推进
    if (s.pendingDoor >= 0) { run(useDoor, s.pendingDoor); continue; }
    const doorTile = s.tiles.find((t) => t.revealed && t.kind === 'door' && !t.used);
    if (doorTile) { run(tapTile, doorTile.i); continue; }
    // 死亡/召唤图腾都可炸：血线尚可时用炸弹拔掉，别让增幅与增援滚起来
    const dangerTotem = s.tiles.find((t) => t.revealed && !t.used && (t.kind === 'totemDeath' || t.kind === 'totemSummon'));
    if (dangerTotem && s.player.bombs >= 2 && s.player.hp > maxHpOf(s.player) * 0.5) {
      setMode(s, 'bomb');
      run(tapTile, dangerTotem.i);
      continue;
    }
    if (s.forcedCombat < 0 || bossFightIndex(s) >= 0) {
      const node = s.tiles.find((t) => bossNodeReady(s, t));
      if (node) { setMode(s, 'explore'); run(tapTile, node.i); continue; }
    }
    if (s.pendingCombat >= 0) {
      const t = s.tiles[s.pendingCombat];
      const f = previewStrike(s, t.i);
      const mayStrike = !f.blocked && !f.lethal;
      if (s.forcedCombat === s.pendingCombat) {
        // 偷袭战无路可退：药水把血补到能扛，炸弹削到能打，最后只能硬拼
        if (f.lethal && s.player.potions > 0 && s.player.hp < maxHpOf(s.player)) { run(usePotion); potionsUsed++; continue; }
        if (f.lethal && s.player.bombs > 0) { setMode(s, 'bomb'); run(tapTile, t.i); continue; }
        run(strike, s.pendingCombat);
        continue;
      }
      const must = t.kind === 'elite' || t.kind === 'boss';
      if (mayStrike && (must || cheapFight(s, t, 0.42))) {
        run(strike, s.pendingCombat);
      } else if (must && f.lethal && s.player.hp < maxHpOf(s.player) && s.player.potions > 0) {
        // 先回血再考虑炸弹：炸弹现在是固定伤害，补不掉的血只能靠药水补
        run(usePotion);
      } else if (must && s.player.bombs > 0) {
        closePending(s); setMode(s, 'bomb'); run(tapTile, t.i);
      } else if (must && f.lethal) {
        shopPass(s, build);
        if (s.player.hp < maxHpOf(s.player) && s.player.potions > 0) { run(usePotion); continue; }
        const f2 = previewStrike(s, t.i);
        if (!f2.lethal) { run(strike, s.pendingCombat); continue; }
        closePending(s); blocked++;
      } else {
        closePending(s);
      }
      continue;
    }
    // 精英/龙王留下的遗物要自己踩上去拾取，拾取是免费的
    const drop = s.tiles.find((t) => t.relicDrop);
    if (drop) { run(tapTile, drop.i); continue; }
    const special = s.tiles.find((t) => t.revealed && !t.used && ['hut', 'library', 'crack'].includes(t.kind));
    if (special) { run(tapTile, special.i); continue; }
    const remains = s.tiles.find((t) => t.revealed && !t.used && REMAINS_KINDS.includes(t.kind));
    if (remains) { run(remainsSearch, remains.i); continue; }
    const p = s.player;
    if (flagPass(s)) continue;
    const loot = s.tiles.find((t) => t.revealed && !t.used
      && (t.kind === 'chest' || t.kind === 'potion' || t.kind === 'bomb' || t.kind === 'scroll'));
    if (loot) { run(tapTile, loot.i); continue; }
    // 祭坛／宝箱／药水翻开后都留在原地，必须再点一次才交互
    const altar = s.tiles.find((t) => t.revealed && !t.used && t.kind === 'altar');
    if (altar) { run(tapTile, altar.i); continue; }
    if (p.hp < maxHpOf(p) * 0.45 && p.potions > 0) { run(usePotion); potionsUsed++; continue; }
    shopPass(s, build);

    // 推理流用卷轴喂测绘师：挑暗格最密处展开，一次探明的威胁最多
    if (build === 'reason' && s.relics.includes('cartographer') && p.scrolls > 0 && s.relicState.survey < RELIC_SURVEY_CAP) {
      const hidden = s.tiles.filter((t) => !t.revealed && !t.flagged);
      if (hidden.length > 12) {
        let at = -1, most = -1;
        for (const t of hidden) {
          const n = [t.i, ...neighbors(t.i)].filter((j) => !s.tiles[j].revealed && !s.tiles[j].flagged).length;
          if (n > most) { most = n; at = t.i; }
        }
        if (at >= 0) { setMode(s, 'scroll'); run(tapTile, at); continue; }
      }
    }

    const cheap = s.tiles.find((t) => cheapFight(s, t, 0.3));
    if (cheap) { run(strike, cheap.i); continue; }

    if (canDescend(s)) {
      const left = s.tiles.find((t) => cheapFight(s, t, 0.22));
      if (!left || p.hp < maxHpOf(p) * 0.4) { run(tryDescend); trace.push(`F${s.floor}`); continue; }
      run(strike, left.i); continue;
    }
    const i = bestSafeTile(s);
    if (i < 0) {
      if (canDescend(s)) { run(tryDescend); continue; }
      // 棋盘被完全识破后，守卫/龙王就摆在明面上且不会自动进预演：
      // 必须主动去夺钥或通关，而不是把「没有暗格」当成无路可走。
      // 守卫也可能仍藏在旗子下面——它是唯一必须清掉的威胁，点了才会掉钥匙。
      const must = s.tiles.find((t) => (t.kind === 'elite' || t.kind === 'boss') && isMob(t) && (t.revealed || t.flagged));
      const sig = `${p.hp}|${p.atk}|${p.def}|${p.bombs}|${p.potions}`;
      if (must && (retry !== must.i || retrySig !== sig)) {
        retry = must.i; retrySig = sig;
        run(tapTile, must.i);
        continue;
      }
      // 石墙可能围出了唯一通往阶梯的口子：没有安全格可走时用炸弹开路
      const wall = s.tiles.find((t) => t.kind === 'wall' && !t.revealed);
      if (wall && p.bombs > 0) { setMode(s, 'bomb'); run(tapTile, wall.i); continue; }
      break;
    }
    run(tapTile, i);
  }
  const res = {
    seed, difficulty, status: s.status, ending: s.ending, floor: s.floor, lv: s.player.lv, hp: s.player.hp, maxHp: maxHpOf(s.player),
    atk: s.player.atk, def: s.player.def, kills: s.stats.kills, turns: s.stats.turns, guard,
    stuck: guard >= 12000, dmg, healed, potionsUsed, blocked, ambushes, trace: trace.join('>'), floors,
    relics: s.relics.slice(), whet: s.relicState.whet, solves, solveFlags, perfect,
    thorns: s.player.thorns, survey: s.relicState.survey, atkBonus: s.player.atkBonus, flagBonus: s.flagBonus,
    chests: s.stats.chests, chestRelics: s.stats.chestRelics,
    themes: s.actThemes.slice(),
  };
  if (verbose) { console.log(res); for (const f of floors) console.log(JSON.stringify(f)); }
  return res;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('simulate.mjs')) {
  const runs = Number(process.argv[2] || 120);
  const diff = process.argv[3];
  const build = process.argv[4] || null;
  const talent = process.argv[5] || 'gladiator';
  if (diff === 'trace') { playRun(process.argv[4] || 'normal', Number(process.argv[5] || 12345), true, null, null, process.argv[6] || 'gladiator'); }
  else {
    const diffs = diff ? [diff] : ['easy', 'normal', 'hard'];
    for (const d of diffs) {
      const out = [];
      for (let k = 0; k < runs; k++) out.push(playRun(d, 1000 + k * 7919, false, null, build, talent));
      const wins = out.filter((r) => r.status === 'won').length;
      const stuck = out.filter((r) => r.stuck).length;
      const avgFloor = out.reduce((a, r) => a + r.floor, 0) / out.length;
      const avgLv = out.reduce((a, r) => a + r.lv, 0) / out.length;
      const avgTurns = out.reduce((a, r) => a + r.turns, 0) / out.length;
      const avgDmg = out.reduce((a, r) => a + r.dmg, 0) / out.length;
      const avgHeal = out.reduce((a, r) => a + r.healed, 0) / out.length;
      const hist = {};
      for (const r of out) hist[r.floor] = (hist[r.floor] || 0) + 1;
      const avgRelics = out.reduce((a, r) => a + r.relics.length, 0) / out.length;
      const avgAmbush = out.reduce((a, r) => a + r.ambushes, 0) / out.length;
      const avgSolves = out.reduce((a, r) => a + r.solves, 0) / out.length;
      const avgSolveFlags = out.reduce((a, r) => a + r.solveFlags, 0) / out.length;
      const perfects = out.reduce((a, r) => a + r.perfect, 0);
      const avgMaxHp = out.reduce((a, r) => a + r.maxHp, 0) / out.length;
      const avgAtk = out.reduce((a, r) => a + r.atk, 0) / out.length;
      const avgDef = out.reduce((a, r) => a + r.def, 0) / out.length;
      const avgChestRelics = out.reduce((a, r) => a + r.chestRelics, 0) / out.length;
      const themeCount = {};
      for (const r of out) {
        const k = `${r.themes[2] || '-'}/${r.themes[3] || '-'}`;
        themeCount[k] = (themeCount[k] || 0) + 1;
      }
      console.log(`${((build || 'mixed') + '/' + talent).padEnd(16)} ${d.padEnd(7)} 胜率 ${(wins / runs * 100).toFixed(1)}%  层数 ${avgFloor.toFixed(2)}  等级 ${avgLv.toFixed(1)}  遗物 ${avgRelics.toFixed(1)}  箱中遗物 ${avgChestRelics.toFixed(2)}  血上限 ${avgMaxHp.toFixed(0)}  攻 ${avgAtk.toFixed(1)}  防 ${avgDef.toFixed(1)}  操作 ${avgTurns.toFixed(0)}  受伤 ${avgDmg.toFixed(0)}  偷袭 ${avgAmbush.toFixed(1)}次  治疗 ${avgHeal.toFixed(0)}  识破 ${avgSolves.toFixed(2)}(旗${avgSolveFlags.toFixed(1)},完美${perfects})  主题 ${JSON.stringify(themeCount)}  卡死 ${stuck}  分布 ${JSON.stringify(hist)}`);
    }
  }
}