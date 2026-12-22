import { pathToFileURL } from 'node:url';
// Observational audit only: does not change RNG, player choices or balance.
// npm run build && node tools/study-growth.mjs [seeds per talent/difficulty] [starting seed] [--review] [--blade]
import * as G from '../public/src/game.js';
import { masterRun } from './simulate-master.mjs';

const keys = ['atk', 'def', 'maxHp'];
const stats = p => keys.map(k => p[k]);
const diff = (a,b) => a.map((n,i) => n-b[i]);
const sumGrants = s => Object.values(s.relicGrants ?? {}).reduce(
  ([a,d,h],r) => [a+r.atk,d+r.def,h+r.hp], [0,0,0]);
const totalXp = p => p.xp + (p.lv-1)*G.BAL.lvXp + G.BAL.lvXpF*(p.lv-1)*(p.lv-2)/2;

export function growthRun(difficulty, seed, talent, options={}) {
  const ledger = {}, bosses = {}, extra = { xpKill: 0, levelChoices: 0, altarBlood: 0, boughtWhets: 0, potionsDrunk: 0 };
  const unexpected = [];
  const result = masterRun(difficulty,seed,talent,{ exploreRifts:true, ...options, observeAction(s,fn,args){
    const p = s.player;
    const before = stats(p), l = s.logId, floor = s.floor;
    ledger.initial ??= before;
    const t = typeof args[0]==='number' ? s.tiles[args[0]] : undefined;
    const capture = !s.rift && G.isBossFloor(floor) && !bosses[floor] && t?.kind==='boss' && t.mob?.hp>0 && (fn===G.strike || fn===G.tapTile && s.mode==='bomb');
    const entry = capture && {
      floor, raw:before, atk:G.atkOf(s), def:G.defOf(s), maxHp:G.maxHpOf(p), hp:p.hp, level:p.lv, sanity:p.sanity,
      xp:totalXp(p), gold:p.gold, kills:s.stats.kills, relics:s.relics.slice(),
      bombDamage:G.bombDamage(s,t.mob), bombs:p.bombs, powder:G.masteryRank(s,'powder'),
      potions:p.potions, scrolls:p.scrolls, antidotes:p.antidotes,
      forge:s.relicState.bombForge, extraHit:p.eliteAtkBonus, takeFlat:p.takeFlat,
      shield:p.shield, bossHp:t.mob.hp, bossAtk:t.mob.atk, bossDef:t.mob.def,
      ledger:structuredClone(ledger), extra:{...extra},
    };
    const relic = s.relicState;
    const old = { potions:p.potions, healerHp:s.growth.healerHp, vigor:p.atkBonus, midas:p.goldBonus, ward:p.wardBonus, debt:s.defDebt,
      whet:relic.whet, survey:relic.survey, heart:relic.heart, grants:sumGrants(s) };
    return events=>{
      if (entry && events.some(e=>e.type==='bomb' || e.type==='combat')) bosses[floor]=entry;
      const attributed=[0,0,0];
      const add=(name,a,d,h)=>{
        if(!a&&!d&&!h)return;
        const vals=[a,d,h];
        ledger[name]??=[0,0,0];
        vals.forEach((v,i)=>{ledger[name][i]+=v;attributed[i]+=v;});
      };
      add('goldMidas',p.goldBonus-old.midas,p.goldBonus-old.midas,0);
      add('vigor',p.atkBonus-old.vigor,0,0);
      add('dragonWard',0,p.wardBonus-old.ward,0);
      add('relicGrants',...diff(sumGrants(s),old.grants));
      add('whetSoul',relic.whet-old.whet,0,0);
      add('cartographer',relic.survey-old.survey,0,0);
      add('heartEater',0,0,(relic.heart-old.heart)*G.RELIC_HEART_GAIN);
      if (fn===G.usePotion && p.potions<old.potions) {
        extra.potionsDrunk+=old.potions-p.potions;
        if(talent==='healer')add('healer',0,0,s.growth.healerHp-old.healerHp);
      }
      for(const e of events){
        if(e.type==='kill')extra.xpKill+=e.xp;
        if(e.type==='levelup' && e.lv<=G.GROWTH_LIMITS.level)add('levelBase',e.lv%G.BAL.lvAtkEvery===0 ? G.BAL.lvAtk : 0,Number(e.lv%G.BAL.lvDefEvery===0),G.BAL.lvHp);
        if(e.type==='levelChoose') {
          extra.levelChoices++;
          add('levelChoices',e.stat==='atk'?e.n:0,e.stat==='def'?e.n:0,e.stat==='maxHp'?e.n:0);
        }
        if(e.type==='masteryChosen')add('mastery',Number(e.id==='edge'),0,Number(e.id==='stamina'));
        if(e.type==='brawlerGrow')add('brawler',e.stat==='atk'?e.n:0,e.stat==='def'?e.n:0,e.stat==='hp'?e.n:0);
        if(e.type==='altarUsed' && e.choice==='blood' && e.permanent!==false){extra.altarBlood++;add('altarBlood',G.BAL.bloodAtk,0,0);}
        if(e.type==='buy') {
          if(e.id==='whet')extra.boughtWhets++;
          add('shop',e.id==='whet'?G.BAL.shopWhet:0,Number(e.id==='plate'),e.id==='elixir'?G.SHOP_ELIXIR_HP:0);
        }
      }
      add('altarDebt',0,old.debt-s.defDebt,0);
      for(const m of s.log.filter(m=>m.id>l)){
        if(m.k==='log.strata')add('strataOath',0,m.p.def,m.p.hp);
        if(m.k==='log.level.atk')add('levelFloor',m.p.n,0,0);
        if(m.k==='log.level.def')add('levelFloor',0,m.p.n,0);
        if(m.k==='log.library.read')add('libraryCost',0,0,-2);
      }
      const remainder=diff(diff(stats(p),before),attributed);
      if(remainder.some(Boolean)){
        if(events.some(e=>e.type==='wheelResult'&&e.id==='doll'))add('wheelDoll',...remainder);
        else { add('other',...remainder); unexpected.push({ floor, action:fn.name, args, remainder }); }
      }
    };
  }});
  return { difficulty, seed, talent, ending:result.ending, status:result.status, stop:result.stop,
    maxFloor:result.maxFloor, bosses, unexpected,
    finish:{hp:result.hp,maxHp:result.maxHp,sanity:result.sanity,bombs:result.lastBombs,gold:result.gold,relics:result.relics.length},
    ...(result.review ? {review:result.review} : {}) };
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const args=process.argv.slice(2);
  const [count='8', first='170001']=args.filter(a=>a!=='--review'&&a!=='--blade');
  const n=Number(count), start=Number(first);
  const options={collectReview:args.includes('--review'),useHeartBombs:!args.includes('--blade')};
  if(!Number.isSafeInteger(n)||n<1||!Number.isSafeInteger(start)) throw Error('Expected a positive seed count and an integer seed');
  for(const d of ['easy','normal','hard'])for(const {id} of G.TALENTS)for(let i=0;i<n;i++) {
    console.log(JSON.stringify(growthRun(d,start+i*7919,id,options)));
  }
}
