import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { scrollCoverage } from '../tools/simulate-master.mjs';
import { reviewRun, summarizeReviews } from '../tools/playtest-review.mjs';

const run = { seed: 1, difficulty: 'normal', talent: 'healer', maxFloor: 40, status: 'won',
  actions: 250, relics: ['powderKeg','forge','vampiricEdge','whetSoul'] };
const room = (floor, id, actionsAfterReward = 1) => ({ floor, room: id, actionsAfterReward });
const record = {
  portals: [11, 25], rooms: [room(11, 'plaza')], roomActions: 12, noEffect: 0,
  builds: ['ab', 'ac', 'ad', 'ae', 'af', 'ag'].map(offer => ({ options: [...offer] })),
  systems: { deduction: 2, growth: 2, shop: 2, scroll: 2, bomb: 2, combat: 2 },
  decisionCosts: { relicChoice: 2, gold: 2, blood: 2, detour: 1, bossMechanics: 1 },
  surprises: { relicOffer: 2, remains: 2, wheel: 2, ambush: 2, theme: 1 },
  tactics: { strikes: 4, combatBombs: 2, meleeKills: 2 },
};

function checkFindings(review) {
  assert.deepEqual([...new Set(review.findings.map(f => f.dimension))].sort(),
    Object.keys(review.rating).filter(k => review.rating[k] < 6).sort());
  for (const f of review.findings) {
    assert.ok(f.code);
    assert.match(f.why, /\d/);
    assert.ok(f.try.length > 0);
  }
}

test('体验评分不靠刷入口：玩家跳过一次仍可高分，重复房型给出低分证据', () => {
  const light = reviewRun(run, record, [11, 25, 27]);
  assert.deepEqual(light.journal.skipped, [25]);
  assert.deepEqual(light.activated, ['bombDamage','melee']);
  assert.deepEqual(light.journal.undiscovered, [27]);
  assert.ok(light.rating.fun >= 6 && light.rating.variation >= 6);
  const dense = reviewRun(run, { ...record, roomActions: 85,
    rooms: [room(6, 'plaza'), room(12, 'swamp'), room(23, 'plaza'), room(34, 'plaza', 18)] }, []);
  assert.ok(dense.rating.fun < 6 && dense.rating.variation < 6);
  assert.ok(dense.findings.some(f => f.code === 'room-tail'));
  assert.equal(dense.journal.repeats, 2);
  checkFindings(dense);
  const summary = summarizeReviews([dense, light]);
  assert.equal(summary.below6.fun, 1);
  assert.equal(summary.findings['detour-density'], 1);
});

test('早期停滞和无效操作可拉低体验，每一项低分都有单独的原因和建议', () => {
  const review = reviewRun({ ...run, actions: 20, maxFloor: 4, status: 'playing', stop: 'no-progress', relics: [] },
    { portals: [], rooms: [], builds: [], systems: {}, decisionCosts: {}, surprises: {}, tactics: {}, roomActions: 0, noEffect: 12 }, []);
  assert.equal(Object.values(review.rating).filter(n => n < 6).length, 4);
  assert.ok(review.findings.some(f => f.code === 'progress-friction' && f.why.includes('12/20')));
  checkFindings(review);
});

test('卷轴覆盖按广场宽盘计算到右下角', () => {
  const s = { rift: { room: 'plaza' }, tiles: Array.from({length: 99},()=>({kind:'empty', revealed:false, flagged:false})) };
  s.tiles[89].flagged = true;
  assert.equal(scrollCoverage(s,98),3);
});

test('模拟默认逐局输出复盘并区分主线 Boss 与副本', () => {
  const rows = execFileSync(process.execPath, ['tools/simulate-master.mjs', '4', '170001', 'easy', 'treasureHunter', 'rifts'],
    { encoding: 'utf8' }).trim().split(/\r?\n/).map(line => JSON.parse(line));
  const reviews = rows.flatMap(r => r.review ? [r.review] : []);
  assert.equal(reviews.length, 4);
  assert.ok(reviews.some(r => r.journal.rooms.some(room => room.returned)));
  for (const review of reviews) {
    checkFindings(review);
    assert.ok(review.journal.builds.every(b => b.kind === 'relicChoice' || b.kind === 'levelChoice'));
    assert.ok(Object.keys(review.journal.floorDecisions).length > 0);
    assert.ok(review.bosses.some(b=>b.floor===10 && b.won && b.hits>0));
    assert.ok(review.bosses.every(b=>b.floor%10===0 && b.floorHpLoss>=b.hpLoss));
    assert.equal(review.bossFindings.some(b=>b.floor===10 && b.code==='one-hit'), review.bosses.some(b=>b.floor===10 && b.won && b.hits===1));
    for (const room of review.journal.rooms) {
      assert.equal(Object.values(room.byRoom).reduce((total, n) => total+n, 0), room.actions);
      assert.ok(room.mimics <= room.chests);
    }
  }
  assert.equal(rows.find(r => r.reviewSummary).reviewSummary.n, reviews.length);
});
