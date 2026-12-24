// A review is a deterministic reading of observed actions, not a human enjoyment rating.
const denied = new Set(['deny', 'locked', 'bossWard', 'wallLock', 'flagLimit']);
const reward = new Set(['loot', 'relicOffer', 'relicGain', 'heal', 'gold']);
const round = n => Math.round(n * 10) / 10;
const share = (part, total) => total ? part / total : 0;
// 报告按真实尝试过的打法匹配组合，不把类别做成玩家选项。
const buildPatterns = [
  ['bombDamage', 'combatBombs', ['powderKeg', 'forge', 'blastCharge', 'siegeBlast']],
  ['scrollScout', 'scouting', ['cartographer', 'surveyLens', 'shelfTag']],
  ['puzzlePayoff', 'solves', ['trapSalvage', 'tally', 'chronicle', 'perfectMind', 'bannerLord', 'trapChalk', 'chalkCase']],
  ['melee', 'meleeKills', ['vampiricEdge', 'whetSoul', 'recoilMail', 'thornMail', 'dryBlade', 'wardenSeal']],
  ['recovery', 'potions', ['ironStomach', 'richBrew', 'hunterFlask', 'lastFlask', 'alchemist', 'wardLantern']],
];
const bump = (counts, key, amount = 1) => { counts[key] = (counts[key] ?? 0) + amount; };

export function createPlaytestJournal(game) {
  const portals = new Set();
  const rooms = [], builds = [];
  const systems = {}, decisionCosts = {}, surprises = {}, tactics = {}, floorDecisions = {};
  let current, roomActions = 0, noEffect = 0;

  return {
    before(s, fn, args) {
      const { floor, rift, stats, player } = s;
      const turns = stats.turns, chests = stats.chests;
      const options = fn === game.chooseRelic ? s.relicChoices?.slice()
        : fn === game.chooseLevel ? s.levelChoices?.slice() : undefined;
      const note = key => {
        bump(decisionCosts, key);
        if (!room) bump(floorDecisions[floor] ??= {}, key);
      };
      const target = fn === game.tapTile ? s.tiles[args[0]] : undefined;
      const chest = target?.revealed && target.kind === 'chest' && !target.used && s.mode === 'explore';
      const room = rift?.room;
      const hp = player.hp, gold = player.gold, antidotes = player.antidotes;
      return (events, risk) => {
        const types = new Set(events.map(e => e.type));
        const has = (...ids) => ids.some(id => types.has(id));
        const mimic = chest && room === 'treasure' && target.kind === 'monster' && target.mob?.id === 'mimic';
        const openedChest = chest && (s.stats.chests > chests || mimic);
        const meaningful = events.some(e => !denied.has(e.type)) || s.stats.turns > turns || openedChest || player.antidotes !== antidotes;
        if (!meaningful) noEffect++;
        if (!s.rift && s.tiles.some(t => t.kind === 'rift' && t.revealed && !t.used)) portals.add(s.floor);

        if (room && current) {
          if (meaningful) { roomActions++; current.actions++; bump(current.byRoom, room); }
          current.turns += s.stats.turns - turns;
          current.fights += Number(has('combat', 'mobHurt'));
          for (const e of events) if (e.type === 'damage') bump(current.damage, e.source, e.amount);
          if (openedChest) {
            current.chests++;
            if (room === 'vault') current.vaultPick = target.chest.type;
            if (mimic) current.mimics++;
          }
          const worthRecording = openedChest || events.some(e => reward.has(e.type) || e.type === 'kill' || e.type === 'mobHurt');
          if (has('riftCinderCold')) current.ranOut = true;
          if (has('riftOffering')) current.offering = events.find(e => e.type === 'riftOffering').offering;
          if (worthRecording) current.actionsAfterReward = 0;
          else if (meaningful && !has('riftTravel')) current.actionsAfterReward++;
        }
        const travel = events.find(e => e.type === 'riftTravel');
        if (travel?.room === null && current) {
          current.returned = true;
          current = undefined;
        } else if (travel?.room && travel.room !== 'vault') {
          portals.add(floor);
          current = { floor, room: travel.room, returned: false, actions: 0, turns: 0, fights: 0,
            byRoom: {}, damage: {}, chests: 0, mimics: 0, actionsAfterReward: 0 };
          rooms.push(current);
        }

        if (risk === 'proof' || has('solved')) bump(systems, 'deduction');
        if (has('solved')) bump(tactics, 'solves');
        if (has('combat')) { bump(systems, 'combat'); bump(tactics, 'strikes'); }
        if (has('bomb')) { bump(systems, 'bomb'); if (has('mobHurt')) bump(tactics, 'combatBombs'); note('bomb'); }
        if (has('scroll')) { bump(systems, 'scroll'); note('scroll'); }
        if (has('scout')) bump(tactics, 'scouting');
        if (has('combat') && has('kill')) bump(tactics, 'meleeKills');
        if (fn === game.usePotion && has('heal')) bump(tactics, 'potions');
        if ((fn === game.usePotion && has('heal')) || (fn === game.useAntidote && player.antidotes < antidotes)) bump(systems, 'recovery');
        if (has('levelChoose', 'relicGain')) bump(systems, 'growth');
        if (has('buy')) { bump(systems, 'shop'); if (player.gold < gold) note('gold'); }
        if (fn === game.exchangeRelics && has('relicGain')) { bump(systems, 'exchange'); note('exchange'); }
        if (has('wheelResult', 'boxReach', 'altarUsed', 'remains')) bump(systems, 'events');
        if (travel?.room === null) bump(systems, 'rift');
        if (options?.length > 1 && has('relicGain', 'levelChoose')) {
          const kind = fn === game.chooseRelic ? 'relicChoice' : 'levelChoice';
          note(kind);
          builds.push({ floor, kind, options, picked: args[0] });
        }
        if (has('altarUsed')) note('altar');
        if (has('boxReach') && player.hp < hp) note('blood');
        if (has('riftOffering')) note('offering');
        if (has('bossNodeClear', 'bossPressure', 'bossPulseDamped')) note('bossMechanics');
        if (travel?.room && travel.room !== 'vault') note('detour');
        if (openedChest && room === 'treasure') bump(surprises, mimic ? 'mimic' : 'treasure');
        if (has('relicOffer')) bump(surprises, 'relicOffer');
        if (has('wheelResult')) bump(surprises, 'wheel');
        if (has('remains')) bump(surprises, 'remains');
        if (has('ambush')) bump(surprises, 'ambush');
        if (has('themePick')) bump(surprises, 'theme');
      };
    },
    finish() {
      return { portals: [...portals].sort((a, b) => a - b), rooms, builds, systems, decisionCosts, floorDecisions, surprises, tactics, roomActions, noEffect };
    },
  };
}

export function reviewRun(run, journal, scheduledFloors) {
  const { portals, rooms, builds, systems, decisionCosts, surprises, tactics, roomActions, noEffect } = journal;
  const roomShare = share(roomActions, run.actions - noEffect);
  const repeats = rooms.length - new Set(rooms.map(r => r.room)).size;
  const close = rooms.filter((r, i) => i > 0 && Math.abs(r.floor - rooms[i-1].floor) < 8).length;
  const extra = Math.max(0, rooms.length - 3);
  const tail = Math.max(0, ...rooms.map(r => r.actionsAfterReward));
  const optionSets = new Set(builds.map(b => [...b.options].sort().join('+'))).size;
  const variety = Object.keys(systems).length;
  const costTypes = Object.keys(decisionCosts).length;
  const held = new Set(run.relics ?? []);
  const recipe = buildPatterns.map(([id, , relics]) => [id, relics.filter(r => held.has(r)).length])
    .filter(([, n]) => n >= 2);
  const activated = recipe.filter(([id]) => {
    const [, action] = buildPatterns.find(p => p[0] === id);
    return (tactics[action] ?? 0) >= 2;
  });
  const stuck = run.status === 'playing';
  const shallow = run.maxFloor < 10;
  const failed = share(noEffect, run.actions);
  const variation = 3 + Math.min(2.5, optionSets * .45) + Math.min(3, Object.keys(surprises).length * .65) - repeats * 1.8;
  const richness = 2 + Math.min(7, variety * .8) + Math.min(1, costTypes * .2);
  const identity = 3 + Math.min(3.2, activated.length * 1.6) +
    Math.min(2, activated.reduce((sum, [, rank]) => sum + rank - 1, 0) * .35);
  const fun = 4 + Math.min(3, costTypes * .6) + (run.maxFloor >= 10 ? 1 : 0)
    - 1.6 * extra - 1.2 * close - 1.4 * repeats - Math.max(0, roomShare - .12) * 16
    - Math.min(2.8, Math.max(0, tail - 8) * .22) - Math.min(2.5, failed * 18) - (stuck ? 2.5 : 0);

  const rating = Object.fromEntries(Object.entries({ variation, variety: richness, identity, fun })
    .map(([key, n]) => [key, round(Math.max(0, Math.min(n, 10)))]));
  const findings = [];
  const add = (dimension, code, why, suggestion) => {
    if (rating[dimension] < 6) findings.push({ dimension, code, why, try: suggestion });
  };
  if (repeats) add('variation', 'repeat-rooms', `进入 ${rooms.length} 次乱流，${repeats} 次是本局已经体验过的房型。`, '先限制单局入口数量，让已体验的房型不再回锅。');
  else add('variation', 'narrow-draws', `到 ${run.maxFloor} 层，仅记录到 ${optionSets} 组不同的遗物或升级候选、${Object.keys(surprises).length} 类随机揭晓。`, shallow ? '先复盘前十层是否来得及接触选择，再看全局抽池。' : '检查抽取或策略是否集中在同类牌组，而不是增加乱流刷率。');
  add('variety', 'few-systems', `到 ${run.maxFloor} 层实际使用 ${variety} 类系统、${costTypes} 类代价选择。`, '在最早掉队的楼层检查是没看见、资源不够还是策略主动跳过，再加强相关机会。');
  add('identity', 'unrealized-build', `持有 ${recipe.length} 组可能协同的遗物，其中 ${activated.length} 组观察到至少 2 次对应行动。`, shallow ? '检查初期有没有能配合当前打法的遗物，而不只是提供重复资源。' : '对照遗物候选和实际打法，检查组合是不是来得太晚或效果没机会发挥。');
  if (extra || close || repeats || roomShare > .16) add('fun', 'detour-density', `进乱流 ${rooms.length} 次，${close} 次与上次相隔不足 8 层，重复 ${repeats} 次；占本局 ${round(roomShare * 100)}% 有效操作。`, '减少入口总数、拉开间隔；不靠重复副本增加内容量。');
  if (tail > 8) add('fun', 'room-tail', `单个乱流最后一次战斗或奖励以后还有 ${tail} 次有效操作。`, '让边际收益耗尽后能直接撤离，别让策略或玩家为退场继续清图。');
  if (stuck || failed > .05) add('fun', 'progress-friction', `${run.stop || run.status}；${noEffect}/${run.actions} 次操作没有观察到进展。`, '按种子回放停在的楼层，先区分策略误判和交互阻断。');
  if (!findings.some(f => f.dimension === 'fun')) add('fun', 'few-tradeoffs', `到 ${run.maxFloor} 层只兑现 ${costTypes} 类取舍。`, '在过早停止的楼层增加能影响本局打法的取舍，并用不同策略对照。');

  return { seed: run.seed, difficulty: run.difficulty, talent: run.talent, depth: run.maxFloor,
    end: run.ending || run.status, stop: run.stop, scoring: 'loot-and-actions-v2', rating, findings, recipe, activated: activated.map(([id]) => id),
    journal: { ...journal, scheduledReached: scheduledFloors, undiscovered: scheduledFloors.filter(f => !portals.includes(f)),
      skipped: portals.filter(f => !rooms.some(r => r.floor === f)), actions: run.actions, riftActionPct: round(roomShare * 100), repeats, close, optionSets } };
}

export function summarizeReviews(reviews) {
  const mean = values => round(share(values.reduce((a, n) => a+n, 0), values.length));
  const dims = Object.keys(reviews[0]?.rating ?? {});
  const findings = {}, recipes = {};
  for (const r of reviews) {
    for (const { code } of r.findings) bump(findings, code);
    bump(recipes, r.recipe.map(([id]) => id).join('+') || '(none)');
  }
  return {
    n: reviews.length,
    mean: Object.fromEntries(dims.map(key => [key, mean(reviews.map(r => r.rating[key]))])),
    below6: Object.fromEntries(dims.map(key => [key, reviews.filter(r => r.rating[key] < 6).length])), findings,
    visits: mean(reviews.map(r => r.journal.rooms.length)),
    riftActionPct: mean(reviews.map(r => r.journal.riftActionPct)),
    recipeCount: Object.keys(recipes).length,
    topRecipe: Object.entries(recipes).sort((a,b)=>b[1]-a[1])[0],
    reached: reviews.reduce((a, r) => a + r.journal.scheduledReached.length, 0),
    discovered: reviews.reduce((a, r) => a + r.journal.portals.length, 0),
    repeatedRuns: reviews.filter(r => r.journal.repeats > 0).length,
    closeRuns: reviews.filter(r => r.journal.close > 0).length,
  };
}
