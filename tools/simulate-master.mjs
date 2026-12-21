// 目标：用玩家看得到的棋盘信息与现有交互，完成第 50 层。
// npm run build && node tools/simulate-master.mjs [每组合局数] [起始种子] [standard|all] [职业ID|all] [策略]
// 单局回放：node tools/simulate-master.mjs trace normal 1000 healer
import { pathToFileURL } from 'node:url';
import * as G from '../public/src/game.js';
import { playRun, levelValue } from '../tests/simulate.mjs';

const by = (items, score) => items.reduce((best, a) => best === undefined || score(a) > score(best) ? a : best, undefined);
const flagged = (t) => t.flagged;
const dark = (t) => !t.revealed && t.kind !== 'wall'; // 石墙轮廓本来就可见
const mob = (t) => t.revealed && t.mob && t.mob.hp > 0;
const mandatory = (t) => t.kind === 'boss' || (t.kind === 'elite' && !t.summoned);
const noReading = new Set(['chest', 'potion', 'bomb', 'scroll']);
const isReading = (t) => t.revealed && !mob(t) && !t.relicDrop && (t.used || !noReading.has(t.kind));
const clamp = (n) => Math.max(0, Math.min(1, n));

// 约束传播 + 子集差分；暗格只读可见的旗、火、墙，不读内容和随机表。
export function survey(s) {
  const safe = new Set(), threat = new Set(), risk = new Map();
  if (!s.generated || s.player.sanity < G.SANITY_DESPAIR) return { safe, threat, risk };
  const cs = [];
  for (const t of s.tiles.filter(isReading)) {
    const adjacent = G.neighbors(t.i).map(j => s.tiles[j]);
    const ids = adjacent.filter(u => dark(u) && !flagged(u)).map(u => u.i);
    const n = t.n - adjacent.filter(u => dark(u) && flagged(u)).length;
    if (ids.length && n >= 0 && n <= ids.length) cs.push({ ids, n });
  }
  const mark = (ids, n) => {
    if (n === 0) for (const i of ids) safe.add(i);
    else if (n === ids.length) for (const i of ids) threat.add(i);
  };
  // 每轮都从原约束剔除新确定格；先扫简单推理，再比对包含关系。
  let reduced = [];
  for (let round = 0; round <= G.SIZE; round++) {
    const prev = safe.size + threat.size;
    reduced = cs.map(c => ({ ids: c.ids.filter(i => !safe.has(i) && !threat.has(i)), n: c.n - c.ids.filter(i => threat.has(i)).length }))
      .filter(c => c.ids.length && c.n >= 0 && c.n <= c.ids.length);
    for (const a of reduced) mark(a.ids, a.n);
    for (const a of reduced) for (const b of reduced) {
      if (a.ids.length < b.ids.length && a.ids.every(i => b.ids.includes(i))) mark(b.ids.filter(i => !a.ids.includes(i)), b.n - a.n);
    }
    if (safe.size + threat.size === prev) break;
  }
  for (const c of reduced) for (const i of c.ids) risk.set(i, Math.max(risk.get(i) ?? 0, c.n / c.ids.length));
  return { safe, threat, risk };
}

// 到第 40 层前先不拿自动恢复理智的念珠。爆破套优先级按剩余楼层、库存和已持有组件调整。
function relicScore(s, id, style) {
  const p = s.player;
  const has = i => s.relics.includes(i);
  const explosive = ['powderKeg','bombBag','forge','blastCharge','siegeBlast'].filter(has).length;
  const exp = style === 'blast' ? 10 : 0;
  const base = {
    strataOath: 110, midas: 90, treasureBell: 88, hunterFlask: 68, vampiricEdge: 78, heartEater: 78,
    bonePlate: 75, steadyNerve: 66, alchemist: 57, richBrew: 69, dragonWard: 62, vigor: 72,
    recoilMail: 61, spikedMail: 62, warPaint: 54, whetSoul: 59, cartographer: 72, bloodSac: 61,
    ironStomach: 51, wardLantern: 66, bannerLord: 55, bannerBearer: 51, pennant: 39, wetFelt: 53,
    bombBag: 91 + exp, forge: 61 + exp + explosive*12, powderKeg: 78 + exp + explosive*8,
    blastCharge: 77 + exp + explosive*8, siegeBlast: 72 + exp + explosive*9, bombCache: 52 + exp + explosive*4,
    usury: s.floor < 22 ? 70 : 45, deepPockets: 42, lootSack: 32, bounty: 42, chronicle: 41,
    bloodPact: s.floor > 15 ? 43 : 10, glassCannon: p.def >= 16 ? 43 : -50,
    rosary: s.floor < 41 ? -120 : 45, mindBell: s.floor < 40 ? 12 : 32,
  }[id] ?? 29;
  const early = id === 'strataOath' || id === 'treasureBell' ? Math.max(0,s.floor-25)*2 : 0;
  const emergency = p.hp < G.maxHpOf(p) * 0.55 && ['richBrew','vampiricEdge','wardLantern','bannerLord'].includes(id) ? 12 : 0;
  return base - early + emergency;
}

function scoreLevel(s,id,style){
  const stat=G.levelChoiceStat(id), n=G.levelChoiceAmount(id);
  // 前期急需止损；积累型奖励仅在能真正兑现且尚有足够剩余楼层时优先。
  const v={atk: s.player.atk<9?11:6, def: s.player.def<12?14:7, maxHp:G.maxHpOf(s.player)<25?4:1.6,
    atkFloor: 30, defFloor: 35, healKill: 9, xpKill: 12, goldKill:3, heal:4, xpFloor:6, gold:2}[stat];
  return v===undefined?levelValue(s,id):v*n+(stat==='atk'&&style==='melee'?3:0);
}

const shopOrder = (s) => {
  const p=s.player;
  return [
    [p.poison || p.antidotes < (s.floor>=10?2:1),'antidote'],
    [p.hp < G.maxHpOf(p) * 0.6 && p.potions<2,'potion'],
    [p.scrolls < (s.player.sanity < 25 || s.floor>=25 ? 5 : 3),'scroll'],
    [p.bombs < (s.floor >= 20 ? 16 : 4),'bomb'],
    [p.potions < 3,'potion'],
    [p.shield < 2 && G.shopPrice(s,'shield') <= (p.hp < G.maxHpOf(p) * 0.65 ? 50 : s.floor+8),'shield'],
    [p.atk < 15 || G.shopPrice(s,'whet') < p.gold*0.25,'whet'],
    [G.maxHpOf(p) < 45 || G.shopPrice(s,'elixir') < p.gold*0.25,'elixir'],
    [s.floor<27 && G.flagBonusLeft(s)>0 && p.gold>32,'pouch'],
  ];
};

export function masterRun(difficulty, seed, talent, {style='blast', keepTrace=false, seekBreakdown=true, useHeartBombs=true, themeRoute, observeAction}={}) {
  const s=G.createRun(difficulty,seed); G.chooseTalent(s,talent);
  const p=s.player;
  const tally={maxFloor:1,ambushes:0,guesses:0,proofs:0,bombs:0,scrolls:0,heal:0,buys:0,rerolls:0,solves:0,crackEligibleFloors:[],bookAt:null,crackAt:null,handleAt:null,heart:[],heartActions:{shell:{strike:0,bomb:0},tentacle:{strike:0,bomb:0},core:{strike:0,bomb:0}},actions:0};
  const trace=[];
  let stop='', entered=s.floor, knewBook=false, heartEntry=null;
  let invalid=new Set(), lastAction='', trainedAmbushes=0;
  const act=(fn,...args)=>{
    const from=s.floor, before=p.sanity;
    const heart=s.floor===50 && typeof args[0]==='number' && s.tiles[args[0]]?.revealed ? s.tiles[args[0]].mob : null;
    const phase=heart?.finalBoss ? heart.phaseId : null;
    const finishObservation=observeAction?.(s,fn,args);
    const events=fn(s,...args);
    finishObservation?.(events);
    if(phase){
      if(events.some(e=>e.type==='bomb'))tally.heartActions[phase].bomb++;
      if(events.some(e=>e.type==='combat'))tally.heartActions[phase].strike++;
    }
    tally.actions++;lastAction=fn.name+':'+args.join(',');
    for(const e of events){
      if(e.type==='ambush')tally.ambushes++;
      if(e.type==='bomb')tally.bombs++;
      if(e.type==='scroll')tally.scrolls++;
      if(e.type==='heal')tally.heal+=e.amount;
      if(e.type==='buy')tally.buys++;
      if(e.type==='reroll')tally.rerolls++;
      if(e.type==='solved')tally.solves++;
      if(e.type==='keyPart'&&e.part==='handle')tally.handleAt=from;
      if(e.type==='library'&&e.action==='read')tally.bookAt=from;
      if(e.type==='crack'&&e.action==='give')tally.crackAt=from;
      if(e.type==='bossNext')tally.heart.push(e.phase);
    }
    if(s.floor!==entered){
      entered=s.floor; invalid=new Set();trainedAmbushes=0;
      if(knewBook && s.floor>=31 && s.floor<=39 && p.sanity<20 && !s.crackAccepted)tally.crackEligibleFloors.push({floor:s.floor,sanity:p.sanity});
    }
    knewBook=s.bookChapter;
    tally.maxFloor=Math.max(tally.maxFloor,s.floor);
    if(s.floor===50 && !heartEntry) heartEntry={hp:p.hp,maxHp:G.maxHpOf(p),atk:G.atkOf(s),def:G.defOf(s),bombs:p.bombs,bombDmg:G.bombDamage(s,{boss:true}),sanity:p.sanity};
    if(keepTrace && (s.floor===50 || (from>=30 && before!==p.sanity) || events.some(e=>['death','descend','win','keyPart','bossNext','relicGain','library','crack'].includes(e.type)))){
      trace.push({floor:from,action:fn.name,args,hp:p.hp,max:G.maxHpOf(p),sanity:p.sanity,atk:G.atkOf(s),def:G.defOf(s),bombs:p.bombs, gold:p.gold,events:events.map(e=>e.type==='relicGain'?'relic:'+e.id:e.type)});
    }
    return events;
  };
  const bomb=i=>{G.setMode(s,'bomb');return act(G.tapTile,i);};
  const scroll=i=>{G.setMode(s,'scroll');return act(G.tapTile,i);};
  const hpCostOfStep = () => Math.max(0,(p.burn?.dmg??0)-p.shield)+(p.poison?.dmg??0);
  const poison = () => p.poison && p.antidotes>0;
  const sanityTarget = () => s.floor < 30 ? 9 + (30-s.floor)*5 : 8;
  const losingReadings = () => seekBreakdown && s.floor>=20 && s.floor<39 && !s.crackAccepted && p.sanity > sanityTarget();
  const preferBomb = () => style==='blast' || p.bombs>=8;
  const bagWorth = t => (t.kind==='mini' || mandatory(t)) ? 25 : 0;
  const tryShop = () => {
    for(const t of s.tiles){
      if(!t.revealed||t.used||!G.SHOP_KINDS.includes(t.kind))continue;
      if(t.kind==='shopRelic'){
        const offers=(t.relicOffer??[]).filter(id=>G.relicPool(s).some(r=>r.id===id) && relicScore(s,id,style)>28 && G.relicPrice(s,G.relicById(id).rarity)<=p.gold);
        const id=by(offers,id=>relicScore(s,id,style));
        if(id&&act(G.eventBuy,t.i,'relic',id).some(e=>e.type==='buy'))return true;
      }else for(const [want,id] of shopOrder(s)){
        if(want&&G.EVENT_ITEMS[t.kind].includes(id)&&t.stock[id]>0&&p.gold>=G.shopPrice(s,id)&&act(G.eventBuy,t.i,id).some(e=>e.type==='buy'))return true;
      }
    }
    return false;
  };
  // 强制战先续命；未强制时，不主动进入打不赢也炸不死的支线战斗。
  function fight(t){
    const f=G.previewStrike(s,t.i);
    const forced=s.forcedCombat===t.i, heart=t.mob.finalBoss;
    const damage=G.bombDamage(s,t.mob);
    const bombsForKill=Math.ceil(t.mob.hp/damage)+(t.mob.reviveHp&&!t.mob.revived?Math.ceil(t.mob.reviveHp/damage):0);
    const canBomb=p.bombs>=bombsForKill;
    const healThreshold=heart ? (t.mob.phaseId==='shell'?t.mob.hp+3:G.maxHpOf(p)*0.72) : Math.max(G.maxHpOf(p)*0.57, f.take+f.statusDamage+2);
    if(poison()) {act(G.useAntidote);return true;}
    if(p.potions>0 && p.hp<G.maxHpOf(p) && p.hp<=healThreshold){act(G.usePotion);return true;}
    if(heart){
      if(t.mob.phaseId==='shell'){
        // 总反伤等于打掉的壳血；一次一小段能在中途用药，不用为壳浪费火药。
        if(f.blocked)return false;
        act(G.strike,t.i);return true;
      }
      if(useHeartBombs && p.bombs>0 && (canBomb || f.lethal || f.take>0 || f.statusDamage>0 || (!f.kill && t.mob.phaseId==='core'))){bomb(t.i);return true;}
      if(f.blocked||f.doomLethal)return false;
      act(G.strike,t.i);return true;
    }
    if(!f.lethal && f.kill && f.take===0 && !(preferBomb()&&s.relics.includes('forge')&&p.bombs>=5&&damage>=t.mob.hp) && !(f.statusDamage>=4&&canBomb)){
      act(G.strike,t.i);return true;
    }
    if(p.bombs>0 && ((canBomb && !losingReadings() && (preferBomb()||f.lethal||t.mob.poison||t.mob.burn)) || (f.lethal && (canBomb || forced || mandatory(t))) || (damage>=t.mob.hp && !losingReadings() && p.bombs>=3))){bomb(t.i);return true;}
    if(!f.blocked){act(G.strike,t.i);return true;}
    if(p.bombs>0 && (forced || mandatory(t))){bomb(t.i);return true;}
    return false;
  }

  for(let guard=0;guard<16000&&s.status==='playing';guard++){
    if(s.relicChoices){
      const id=by(s.relicChoices,id=>relicScore(s,id,style));
      const cost=G.relicRerollCost(s);
      if(id&&s.relicReroll<(s.floor<14?2:3)&&relicScore(s,id,style)<(s.floor<21?59:46)&&p.gold>=cost+11){act(G.rerollRelics);continue;}
      act(G.chooseRelic,id);continue;
    }
    if(s.levelChoices){act(G.chooseLevel,by(s.levelChoices,id=>scoreLevel(s,id,style)));continue;}
    if(s.themeChoices){
      // 火场让解出的安全格也掉血；优先可提前拔掉的图腾，次区走不同机制作对照。
      const preferred=themeRoute?.[s.pendingTheme-2];
      const theme=s.themeChoices.includes(preferred)?preferred:s.themeChoices.includes('totem')?'totem':s.themeChoices.includes('inferno')?'inferno':s.themeChoices[0];
      act(G.chooseTheme,theme);continue;
    }
    if(s.endingFloor){
      const go=s.endingFloor===30?s.keyTooth&&s.keyHandle:s.crackAccepted;
      if(!go)stop=s.endingFloor===30?'key-missed':!s.libraryUsed?'book-missed':tally.crackEligibleFloors.length?'crack-not-taken':'no-eligible-crack-floor';
      act(G.chooseEnding,go?'continue':'leave');continue;
    }
    if(s.forcedCombat<0){
      const node=s.tiles.find(t=>G.bossNodeReady(s,t));
      if(node){
        if(p.bombs>0 && (node.bossNode==='riftHeat'||node.bossNode==='riftTotem'||node.bossNode==='furnace'||(node.bossNode?.endsWith('Seal')&&p.bombs>=2)))bomb(node.i);
        else act(G.tapTile,node.i);
        continue;
      }
    }
    if(s.forcedCombat>=0 || s.pendingCombat>=0){
      const i=s.forcedCombat>=0?s.forcedCombat:s.pendingCombat;
      const t=s.tiles[i];
      if(mob(t)&&fight(t))continue;
      invalid.add(i);G.closePending(s);continue;
    }
    if(!s.generated){act(G.tapTile,G.idx(Math.floor(G.COLS/2),Math.floor(G.ROWS/2)));continue;}
    if(poison()){act(G.useAntidote);continue;}
    if(p.potions>0 && p.hp<G.maxHpOf(p) && p.hp<=Math.max(G.maxHpOf(p)*0.69,hpCostOfStep()+3)){act(G.usePotion);continue;}
    if(tryShop())continue;
    const ready=G.canDescend(s);
    const danger=s.tiles.find(t=>t.revealed&&!t.used&&((t.kind==='totemDeath'||t.kind==='totemSummon')&&(p.bombs>=2||!ready&&p.bombs>0)));
    if(danger){bomb(danger.i);continue;}
    if(s.pendingDoor>=0){act(G.useDoor,s.pendingDoor);continue;}
    if(s.pendingLibrary>=0){act(G.libraryChoose,s.pendingLibrary,'read');continue;}
    if(s.pendingCrack>=0){act(G.crackChoose,s.pendingCrack,'give');continue;}
    if(s.pendingHut>=0){act(G.hutEnter,s.pendingHut);continue;}
    if(s.pendingWheel>=0){act(G.spinWheel,s.pendingWheel);continue;}
    if(s.pendingSacrifice>=0){
      const st=G.BOX_STAGES[s.box.stage];
      if(st && p.potions>0 && p.hp<G.maxHpOf(p) && p.hp<=st.cost+4){act(G.usePotion);continue;}
      if(st&&p.hp>st.cost+2){
        const i=s.pendingSacrifice;
        act(G.boxChoose,i,'reach');
        if(s.tiles[i].used)G.closePending(s);
        continue;
      }
      if(s.box.stage<=0)invalid.add(s.pendingSacrifice);
      act(G.boxChoose,s.pendingSacrifice,'stop');continue;
    }
    if(s.pendingAltar>=0){
      const banner=G.flagBonusLeft(s)>=G.ALTAR_FLAG_BONUS && G.flagCap(s)<8 && p.sanity>=20;
      const pray=(!losingReadings() && p.sanity<60 && p.sanity>15) || p.hp<G.maxHpOf(p)*0.57;
      const pick=pray?'pray':banner?'banner':p.hp>G.BAL.bloodCost+4?'blood':'pray';
      act(G.altarChoose,s.pendingAltar,pick);continue;
    }
    const event=s.tiles.find(t=>t.revealed&&!t.used&&!invalid.has(t.i)&&G.REMAINS_KINDS.includes(t.kind));
    if(event){act(G.remainsSearch,event.i);continue;}
    const item=s.tiles.find(t=>t.revealed&&!t.used&&!invalid.has(t.i)&&(t.relicDrop||['chest','potion','bomb','scroll','altar','door','wheel','sacrifice','hut','library','crack'].includes(t.kind)));
    if(item){act(G.tapTile,item.i);continue;}
    const threats=s.tiles.filter(mob).filter(t=>!invalid.has(t.i));
    const mandatoryBoss=threats.find(t=>t.mob.finalBoss);
    if(mandatoryBoss){act(G.tapTile,mandatoryBoss.i);continue;}
    const mustSearch=s.floor>=11&&s.floor<=30&&!s.keyHandle || s.floor>=31&&s.floor<=39&&!s.crackAccepted;
    const info=survey(s);
    // 在进内圈前主动承担可承受的已知风险，避免等到读完书才发现理智还太高。
    const bait=by(s.tiles.filter(t=>dark(t)&&!t.fire&&(t.autoFlag||info.threat.has(t.i)&&!info.safe.has(t.i))),t=>Number(t.autoFlag));
    if(losingReadings()&&bait&&p.hp>=Math.max(11,G.maxHpOf(p)*0.63)&&trainedAmbushes<5){
      trainedAmbushes++;act(G.tapTile,bait.i);continue;
    }
    const flag=[...info.threat].find(i=>!s.tiles[i].flagged&&!info.safe.has(i));
    if(!losingReadings() && flag!==undefined && s.flags<G.flagCap(s)){act(G.toggleFlag,flag);continue;}
    const gapScore=i=>G.neighbors(i).filter(j=>dark(s.tiles[j])&&!s.tiles[j].flagged).length;
    const safe=by([...info.safe].filter(i=>!info.threat.has(i)&&!s.tiles[i].fire),gapScore);
    const desirable=by(threats.filter(t=>{
      const f=G.previewStrike(s,t.i), d=G.bombDamage(s,t.mob);
      const canBurst=p.bombs>0 && d>=t.mob.hp && (!t.mob.reviveHp || t.mob.revived || p.bombs>=2 && d>=t.mob.reviveHp);
      if(f.kill&&!f.lethal&&f.take===0&&f.statusDamage<=2)return true;
      if(mandatory(t)&&!ready&&(s.solved||safe===undefined))return !f.blocked || p.bombs>0;
      if(t.kind==='mini'&&(s.solved||safe===undefined))return canBurst || (!f.blocked && G.forecast(p,t.mob,G.atkOf(s)).take< p.hp*0.55);
      return canBurst&&p.bombs>=5&&(s.relics.includes('forge')||s.relics.includes('bombBag'))&&!losingReadings();
    }),t=>bagWorth(t)-G.previewStrike(s,t.i).take);
    if(desirable){act(G.tapTile,desirable.i);continue;}
    if(safe!==undefined && (!ready||mustSearch||p.sanity>=20||tally.maxFloor<12)) {tally.proofs++;act(G.tapTile,safe);continue;}
    // 找深层事件时接受可控的探索代价；已经拿到通行物且信息不足时不强制扫全层。
    if(ready && !mustSearch){act(G.tryDescend);continue;}
    const target=by(s.tiles,t=>[t.i,...G.neighbors(t.i)].reduce((a,i)=>a+(dark(s.tiles[i])&&!s.tiles[i].flagged?(info.threat.has(i)?0.5:1):0),0));
    const coverage=target?[target.i,...G.neighbors(target.i)].filter(i=>dark(s.tiles[i])&&!s.tiles[i].flagged).length:0;
    if(p.scrolls>0 && target && coverage>=1 && (coverage>=3||safe===undefined)){scroll(target.i);continue;}
    const fireCost=G.fireDamage(s);
    const candidates=s.tiles.filter(t=>dark(t)&&!flagged(t)&&!invalid.has(t.i)&&(!t.fire||p.hp>fireCost+2));
    const known=by(candidates.filter(t=>info.safe.has(t.i)&&!info.threat.has(t.i)),t=>gapScore(t.i));
    if(known){tally.proofs++;act(G.tapTile,known.i);continue;}
    const guess=by(candidates.filter(t=>!info.threat.has(t.i)),t=>-clamp(info.risk.get(t.i)??0.27)-Number(t.fire)*0.7+gapScore(t.i)*0.015);
    if(guess){tally.guesses++;act(G.tapTile,guess.i);continue;}
    if(ready){act(G.tryDescend);continue;}
    const gatekeeper=threats.find(mandatory);
    if(gatekeeper){act(G.tapTile,gatekeeper.i);continue;}
    const wall=s.tiles.find(t=>!t.revealed&&t.kind==='wall'&&!invalid.has(t.i));
    if(wall&&G.wallOpen(s,wall.i)){act(G.tapTile,wall.i);continue;}
    if(wall&&p.bombs>0){bomb(wall.i);continue;}
    // 标出的怪也可能是钥匙守卫；无路时直接翻开一面旗，承受正常的偷袭风险。
    const unflag=by(s.tiles.filter(t=>dark(t)&&t.flagged&&!invalid.has(t.i)),t=>Number(t.autoFlag));
    if(unflag&&p.hp>3){act(G.tapTile,unflag.i);continue;}
    stop=s.floor===50?'heart-no-safe-strike':'no-safe-progress';break;
  }
  if(!stop && s.status==='playing')stop=tally.actions>=16000?'limit:'+lastAction:'no-progress';
  return {difficulty,seed,talent,style,status:s.status,ending:s.ending,stop:s.deathCause||stop,floor:s.floor,hp:p.hp,maxHp:G.maxHpOf(p),sanity:p.sanity,atk:G.atkOf(s),def:G.defOf(s),lastBombs:p.bombs, bombDmg:G.bombDamage(s,{boss:true}),gold:p.gold,heartEntry,relics:s.relics.slice(),...tally,...(keepTrace?{trace}:{})};
}

export function summarize(rows){
  const counts=(pred)=>rows.filter(pred).length;
  const avg=(key)=>+(rows.reduce((a,r)=>a+r[key],0)/rows.length).toFixed(2);
  const reasons={}, outcomes={};
  for(const r of rows){
    if(r.stop)reasons[r.stop]=(reasons[r.stop]??0)+1;
    const key=r.ending || r.status || 'unfinished';
    outcomes[key]=(outcomes[key]??0)+1;
  }
  return {n:rows.length,mean:avg('maxFloor'),f20:counts(r=>r.maxFloor>=20),f30:counts(r=>r.maxFloor>=30),f40:counts(r=>r.maxFloor>=40),f50:counts(r=>r.maxFloor>=50),perfect:counts(r=>r.ending==='perfect'),best:Math.max(...rows.map(r=>r.maxFloor)),outcomes,reasons};
}

function main(args){
  const talents=['all',...G.TALENTS.map(t=>t.id)];
  const difficulties=['easy','normal','hard'];
  if(args[0]==='trace'){
    const [, difficulty='normal', raw='1000', talent='healer']=args;
    if(!difficulties.includes(difficulty) || !G.talentById(talent) || !Number.isSafeInteger(Number(raw))) return false;
    console.log(JSON.stringify(masterRun(difficulty,Number(raw),talent,{keepTrace:true}),null,2));
    return true;
  }
  const [number='12', initial='170001', scope='standard', job='all', style='blast']=args;
  const count=Number(number), seedStart=Number(initial);
  if (!Number.isSafeInteger(count) || count<1 || !Number.isSafeInteger(seedStart)
    || !['standard','all',...difficulties].includes(scope)
    || !['baseline','blast','melee','no-pressure','blade-heart'].includes(style) || !talents.includes(job)) return false;
  const rows=[];
  for(const difficulty of scope==='all'?difficulties:scope==='standard'?['normal']:[scope]){
    for(const {id:talent} of G.TALENTS.filter(t=>job==='all'||t.id===job)){
      const block=[];
      for(let j=0;j<count;j++){
        const seed=seedStart+j*7919;
        if(style==='baseline'){
          const result=playRun(difficulty,seed,false,null,null,talent);
          block.push({...result,talent,maxFloor:Math.max(result.floor,...result.floors.map(r=>r.floor))});
        }else{
          block.push(masterRun(difficulty,seed,talent,{style,seekBreakdown:style!=='no-pressure',useHeartBombs:style!=='blade-heart'}));
        }
      }
      rows.push(...block);
      console.log(JSON.stringify({difficulty,talent,style,...summarize(block)}));
    }
  }
  const winExamples=rows.filter(r=>r.ending==='perfect').slice(0,8).map(({difficulty,talent,seed,heartEntry,heartActions,hp,sanity})=>({difficulty,talent,seed,heartEntry,heartActions,hp,sanity}));
  console.log(JSON.stringify({style,total:summarize(rows),winExamples}));
  return true;
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href && !main(process.argv.slice(2))){
  console.error('Usage: node tools/simulate-master.mjs [count] [seed] [all|standard|easy|hard] [all|talent id] [blast|baseline|no-pressure|blade-heart]');
  console.error('   or: node tools/simulate-master.mjs trace [difficulty] [seed] [talent id]');
  process.exitCode=1;
}
