// Keep fighting pressure separate from damage taken while exploring a Boss floor.
export function createBossJournal(game) {
  const rows = new Map();
  return {
    before(s, fn, args) {
      if (s.rift || !game.isBossFloor(s.floor)) return;
      const { floor, player } = s;
      let row = rows.get(floor);
      if (!row) {
        row = { floor, boss: null, won: false, hits: 0, strikes: 0, bombs: 0, nodes: 0, nodeBombs: 0,
          hpLoss: 0, floorHpLoss: 0, floorBombs: 0, potions: 0, recoveryTurns: 0, recoveryDamage: 0, charges: 0, tentacleCounters: 0, corePulses: 0, coreDampened: 0, phases: {}, pressure: {} };
        rows.set(floor, row);
      }
      if (row.won) return;
      const tile = (fn === game.strike || fn === game.chipHeartShell || fn === game.tapTile) && s.tiles[args[0]];
      const boss = tile?.kind === 'boss' && tile.mob?.hp > 0 ? tile.mob : null;
      const phase = boss?.phaseId;
      const snapshot = boss && !row.hits ? { boss: boss.id, entryHp: player.hp, entryMaxHp: game.maxHpOf(player),
        entryAtk: game.atkOf(s), entryDef: game.defOf(s), bossHp: boss.hp, bossAtk: boss.atk,
        entryBombs: player.bombs, bombDamage: game.bombDamage(s, boss) } : null;
      const potions = player.potions;
      return events => {
        const strike = !!boss && events.some(e => e.type === 'combat');
        const bomb = events.some(e => e.type === 'bomb');
        const hit = strike || (!!boss && bomb);
        if (hit && snapshot) Object.assign(row, snapshot);
        if (hit) {
          row.hits++;
          row.strikes += Number(strike);
          row.bombs += Number(bomb);
          if (phase) row.phases[phase] = (row.phases[phase] ?? 0) + 1;
        }
        if (bomb) row.floorBombs++;
        if (events.some(e => e.type === 'bossNodeClear')) { row.nodes++; row.nodeBombs += Number(bomb); }
        if (row.hits && fn === game.usePotion && player.potions < potions) row.potions++;
        if (events.some(e => e.type === 'potionTurn')) {
          row.recoveryTurns++;
          row.recoveryDamage += events.filter(e=>e.type==='damage').reduce((n,e)=>n+e.amount,0);
        }
        for (const e of events) {
          if (e.type === 'damage') {
            row.floorHpLoss += e.amount;
            if (row.hits) row.hpLoss += e.amount;
          }
          if (e.type === 'bossCharge') row.charges++;
          if (e.type === 'bossPulse') row.corePulses++;
          if (e.type === 'bossPulseDamped') row.coreDampened++;
          if (e.type === 'bossPressure') row.pressure[e.answer] = (row.pressure[e.answer] ?? 0) + 1;
          if (e.type === 'status' && e.id === 'heartTentacle') row.tentacleCounters++;
          if ((e.type === 'bossDown' && !e.side) || (e.type === 'win' && floor === 50)) row.won = true;
        }
      };
    },
    finish() { return [...rows.values()]; },
  };
}

const median = ns => {
  const a = ns.toSorted((x,y)=>x-y);
  return a.length ? (a[Math.floor((a.length-1)/2)] + a[Math.floor(a.length/2)]) / 2 : null;
};
export function summarizeBosses(journals) {
  const all = journals.flat();
  return [10,20,30,40,50].map(floor => {
    const rows = all.filter(row => row.floor === floor);
    const fights = rows.filter(r => r.hits > 0), wins = fights.filter(r => r.won);
    const med = key => median(wins.map(r => r[key]));
    return { floor, reached: rows.length, engaged: fights.length, won: wins.length,
      hitsMedian: med('hits'), bombsMedian: med('bombs'), nodesMedian: med('nodes'), hpLossMedian: med('hpLoss'),
      floorLossMedian: med('floorHpLoss'), recoveryTurns: fights.reduce((n,r)=>n+r.recoveryTurns,0),
      recoveryDamage: fights.reduce((n,r)=>n+r.recoveryDamage,0), bombUse: wins.filter(r=>r.bombs>0).length,
      noDamage: wins.filter(r=>r.hpLoss===0).length, potions: wins.filter(r=>r.potions>0).length,
      minimumHits: wins.filter(r=>r.hits <= (floor===50?3:floor===30||floor===40?2:1)).length,
      corePulses: fights.reduce((n,r)=>n+r.corePulses,0), coreDampened: fights.reduce((n,r)=>n+r.coreDampened,0),
      chargeSeen: fights.filter(r=>r.charges>0).length, tentacleCounterSeen: fights.filter(r=>r.tentacleCounters>0).length,
      pressure:fights.reduce((a,r)=>{for(const [k,n] of Object.entries(r.pressure??{})) a[k]=(a[k]??0)+n; return a;},{}),
      bombDamageMedian: med('bombDamage') };
  });
}

// Fast kills and a skipped phase are separate from the four general experience scores.
export function bossFindings(rows) {
  const results = [];
  for (const r of rows) {
    if (!r.won) continue;
    if (r.floor <= 20 && r.hits === 1) results.push({ floor: r.floor, code: 'one-hit',
      why: `1 次有效攻击结束，交手期间失去 ${r.hpLoss} 生命；全层失去 ${r.floorHpLoss} 生命。`,
      try: r.floor === 10 ? '给首个关底一个可观察、可响应的招式。' : '把主题机关和首领交手绑定，而不是只在扫图时消耗玩家。' });
    if ((r.floor === 30 || r.floor === 40) && r.hits <= 2 && r.hpLoss <= 2) results.push({ floor: r.floor, code: 'scripted-clear',
      why: `拆 ${r.nodes} 处机关、有效攻击 ${r.hits} 次，只失去 ${r.hpLoss} 生命。`,
      try: '把拆机关做成资源或时机的取舍，保留用强构筑缩短交手的空间。' });
    if (r.floor === 50 && !r.charges && !r.tentacleCounters) results.push({ floor: 50, code: 'phases-skipped',
      why: `交手失去 ${r.hpLoss} 生命，触手反制和核心蓄力均未触发。`,
      try: '让两种招式由阶段进程触发，不依赖目标扛过一次普攻。' });
  }
  return results;
}
