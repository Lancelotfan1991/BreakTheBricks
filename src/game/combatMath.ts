import { HEART } from './content/monsters.js';
import type { CombatPlayer, CombatMob, MobAttack, HeartPhaseId, ForecastResult } from './types.js';

export const hitDamage = (atk: number, def: number): number => Math.max(1, atk - def);
// 角斗士看的是「场上已显示的存活怪物」：探明即亮相，击杀后离场。
export function visibleMobs(s: { tiles: { revealed: boolean; mob?: { hp: number } | null }[] }): number {
  return s.tiles.filter((t) => t.revealed && t.mob && t.mob.hp > 0).length;
}
export const MINI_PIERCE = 0.7;
export const mobPierce = (m?: Pick<MobAttack, 'mini' | 'armorPierce'> | null): number => m?.armorPierce ?? (m?.mini ? MINI_PIERCE : 0);
export const incoming = (p: CombatPlayer, m: MobAttack): number => hitDamage(m.atk, Math.floor(Math.max(0, (p.def || 0) - (p.defPenalty || 0)) * (1 - mobPierce(m))));

export function ambushDamage(p: CombatPlayer, mob: CombatMob): number {
  const perHit = incoming(p, mob);
  const mul = p.takeMul * (p.ambushMul ?? 1);
  // 减免有底线：小数值下把这一口压到 0 就等于无敌
  return perHit > 0 ? Math.max(1, Math.round(perHit * mul) - p.takeFlat) : 0;
}
// 生成下一场心脏首领战：每一场都是满血、独立血条，只继承死亡图腾光环与奖励面值。
export function heartStageMob(base: CombatMob, phase: HeartPhaseId): CombatMob {
  const cfg = HEART[phase];
  const aAtk = (base.aura && base.aura.atk) || 0;
  const aDef = (base.aura && base.aura.def) || 0;
  return {
    id: 'heart', icon: 'heart', race: 'elemental',
    hp: cfg.hp, maxHp: cfg.hp, atk: cfg.atk + aAtk, def: cfg.def + aDef,
    xp: base.xp, gold: base.gold, burn: 0, poison: 0,
    elite: false, boss: true, mini: false, finalBoss: true,
    phaseId: phase, heartStage: HEART.order.indexOf(phase) + 1, doomCharge: 0, phaseOpened: false,
    aura: base.aura,
  };
}

// 击败外壳/触手后，下一场首领在同一格满血接上；只有核心倒下才算真正通关。
export function heartOpeningCap(m: CombatMob): number {
  const opening = m.phaseId === 'tentacle' || m.phaseId === 'core';
  const floor = Math.ceil(m.maxHp * .4);
  return opening && !m.phaseOpened && m.hp > floor ? m.hp - floor : Infinity;
}

export function heartForecastOnce(p: CombatPlayer, m: CombatMob, atk: number, damageCap = Infinity): ForecastResult {
  const stage = m.phaseId || 'shell';
  const rawDeal = hitDamage(atk, m.def) + (p.eliteAtkBonus || 0);
  const cap = Math.min(damageCap, heartOpeningCap(m));
  const applied = Math.min(rawDeal, m.hp, cap);
  const kill = applied >= m.hp;
  const reflect = stage === 'shell' ? applied : 0;
  const perHit = stage === 'shell' || kill ? 0 : incoming(p, m);
  let rawCounter = perHit > 0 ? Math.max(1, Math.round(perHit * p.takeMul) - p.takeFlat) : 0;
  if (p.freeKill) rawCounter = 0;
  let absorb = Math.min(Math.max(0, p.shield || 0), rawCounter);
  let counterHp = rawCounter - absorb;
  let take = reflect;
  let lethal = false;
  let doomLethal = false;
  let doomAfter = m.doomCharge || 0;
  let heal = 0;
  let grow = 0;
  if (reflect >= p.hp) {
    counterHp = 0;
    absorb = 0;
    lethal = true;
  } else {
    take += counterHp;
    if (take >= p.hp) lethal = true;
    if (!lethal && !kill && stage === 'core') {
      grow = HEART.core.grow;
      heal = Math.min(HEART.core.heal, Math.max(0, m.maxHp - (m.hp - applied)));
      doomAfter = (m.doomCharge || 0) + 1;
      if (doomAfter >= HEART.core.doom) { doomLethal = true; lethal = true; take = p.hp; }
    }
  }
  return {
    heart: true, deal: applied, rawDeal, rounds: 1, counters: perHit > 0 ? 1 : 0,
    take, absorb, perHit, reflect, counterHp, kill, revive: false, lethal, doomLethal, doomAfter,
    heal, grow, reviveHp: 0, phase: stage,
    thorns: perHit > 0 && !lethal ? Math.min(p.thorns || 0, cap - applied) : 0, thornsKill: false, mobAfter: 0,
  };
}

// 整场预演：只预演当前这一场首领；外壳反伤、触手/核心还手、核心终焉倒计时。
export function heartForecast(p: CombatPlayer, m: CombatMob, atk: number): ForecastResult {
  let stage = m.phaseId || 'shell';
  let hp = m.hp;
  let atkNow = m.atk;
  let def = m.def;
  let charge = m.doomCharge || 0;
  let php = p.hp;
  let shield = Math.max(0, p.shield || 0);
  let take = 0, absorb = 0, rounds = 0, counters = 0, firstDeal = 0, perHit = 0;
  let doomLethal = false;
  while (hp > 0 && php > 0 && rounds < 80) {
    rounds++;
    const deal = hitDamage(atk, def) + (p.eliteAtkBonus || 0);
    const cap = rounds === 1 ? heartOpeningCap(m) : Infinity;
    const applied = Math.min(deal, hp, cap);
    if (!firstDeal) firstDeal = applied;
    hp -= applied;
    if (stage === 'shell') {
      take += applied;
      php -= applied;
      continue;
    }
    if (hp <= 0) break;
    perHit = incoming(p, { atk: atkNow });
    let raw = Math.max(1, Math.round(perHit * p.takeMul) - p.takeFlat);
    if (p.freeKill) raw = 0;
    const ab = Math.min(shield, raw);
    shield -= ab;
    absorb += ab;
    const loss = raw - ab;
    take += loss;
    php -= loss;
    counters++;
    if (php <= 0) break;
    if (stage === 'core') {
      atkNow += HEART.core.grow;
      hp = Math.min(m.maxHp, hp + HEART.core.heal);
      charge++;
      if (charge >= HEART.core.doom) { doomLethal = true; take += php; php = 0; break; }
    }
  }
  return {
    heart: true, deal: firstDeal, rawDeal: firstDeal, rounds, counters, take, absorb, lethal: php <= 0,
    kill: hp <= 0, perHit, reviveHp: 0, doomLethal, reflect: 0, counterHp: 0, revive: false,
    doomAfter: charge, heal: 0, grow: 0, phase: stage, thorns: 0, thornsKill: false, mobAfter: 0,
  };
}

// atk 允许传入“当前有效攻击”（角斗士翻倍）；默认仍读面板，老调用不需要改。
export function forecast(p: CombatPlayer, mob: CombatMob, atk: number = p.atk): ForecastResult {
  if (mob && mob.finalBoss) return heartForecast(p, mob, atk);
  const deal = hitDamage(atk, mob.def) + (mob.elite || mob.boss || mob.mini ? (p.eliteAtkBonus || 0) : 0);
  const T = p.thorns;
  // 墓园的复活是这场战斗的第二管血：预演直接把两段生命一起算进去，
  // 否则玩家看到「三回合击杀」，结算时却多挨一轮反击，数字就撒了谎。
  const reviveHp = mob.reviveHp && !mob.revived ? mob.reviveHp : 0;
  const hp = mob.hp + reviveHp;
  // 反震跟着反击走：第 r 回合玩家打 deal，怪物若没死就反击一次并吃 T 点反震。
  // 于是它可能死在第 r 次挥剑，也可能死在第 r 次反击的反震上——后者玩家仍要挨这一口。
  // 两种死法取先到的那个，回合数因此是 ceil(hp/(deal+T))，而挨打次数要多算一次。
  const rounds = Math.ceil(hp / (deal + T));
  const byThorns = T > 0 && rounds * deal + (rounds - 1) * T < hp;
  const counters = rounds - 1 + (byThorns ? 1 : 0);
  const perHit = incoming(p, mob);
  let raw = counters * perHit;
  // 减免有底线：至少 1 点，避免固定减伤把整个战斗变成免伤
  raw = counters ? Math.max(1, Math.round(raw * p.takeMul) - p.takeFlat) : 0;
  if (p.freeKill) raw = 0;
  // 临时护盾先吃伤害；预演直接给出「扣到血上的部分」，与实际结算一致
  const absorb = Math.min(Math.max(0, p.shield || 0), raw);
  const take = raw - absorb;
  return { heart: false, deal, rawDeal: deal, rounds, counters, take, absorb, lethal: take >= p.hp, perHit, reviveHp,
    reflect: 0, counterHp: 0, kill: false, revive: false, doomLethal: false, doomAfter: 0, heal: 0, grow: 0, phase: 'normal', thorns: T, thornsKill: false, mobAfter: 0 };
}
export function forecastOnce(p: CombatPlayer, mob: CombatMob, atk: number = p.atk, damageCap = Infinity): ForecastResult {
  if (mob && mob.finalBoss) return heartForecastOnce(p, mob, atk, damageCap);
  const rawDeal = hitDamage(atk, mob.def) + (mob.elite || mob.boss || mob.mini ? (p.eliteAtkBonus || 0) : 0);
  const deal = Math.min(rawDeal, damageCap);
  const reviveHp = mob.reviveHp && !mob.revived ? mob.reviveHp : 0;
  const kill = deal >= mob.hp && !reviveHp;
  const revive = deal >= mob.hp && !!reviveHp;
  const perHit = incoming(p, mob);
  let raw = kill ? 0 : Math.max(1, Math.round(perHit * p.takeMul) - p.takeFlat);
  if (p.freeKill) raw = 0;
  const absorb = Math.min(Math.max(0, p.shield || 0), raw);
  const take = raw - absorb;
  const mobAfter = kill ? 0 : revive ? reviveHp : Math.max(1, mob.hp - deal);
  const thorns = kill ? 0 : Math.min(p.thorns, Math.max(0, damageCap - deal));
  const thornsDown = thorns > 0 && thorns >= mobAfter;
  return { heart: false, deal, rawDeal, rounds: 1, counters: kill ? 0 : 1, take, absorb, kill, revive, lethal: take >= p.hp, perHit, thorns, thornsKill: thornsDown && (!reviveHp || revive), mobAfter, reviveHp,
    reflect: 0, counterHp: take, doomLethal: false, doomAfter: 0, heal: 0, grow: 0, phase: 'normal' };
}
