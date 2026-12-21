// npm run build && node tools/study-bosses.mjs [每路线×职业的种子数] [起始种子] [难度]
import * as G from '../public/src/game.js';
import { masterRun } from './simulate-master.mjs';

const count=Number(process.argv[2]??16);
const first=Number(process.argv[3]??170001);
const difficulty=process.argv[4]??'normal';
if(!Number.isInteger(count)||count<1||!Number.isSafeInteger(first)||!G.DIFFICULTIES[difficulty]){
  console.error('Usage: node tools/study-bosses.mjs [positive count] [seed] [easy|normal|hard]');
  process.exit(1);
}
const floors=[20,30,40];
const routes=[['totem','inferno'],['inferno','totem'],['totem','grave'],['inferno','grave']];
const med=(xs)=>{const a=xs.slice().sort((a,b)=>a-b);return a.length?(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2:null;};
const range=(xs)=>xs.length?[Math.min(...xs),Math.max(...xs)]:null;
const span=(xs,key)=>({p50:med(xs.map(r=>r[key])), minMax:range(xs.map(r=>r[key]))});

for(const themeRoute of routes){
  const runs=[];
  for(const {id} of G.TALENTS) for(let j=0;j<count;j++){
    const seed=first+j*7919;
    const board=new Map();
    const result=masterRun(difficulty,seed,id,{themeRoute,observeAction(s,fn,args){
      const f=s.floor;
      if(!floors.includes(f))return;
      let row=board.get(f);
      if(!row || s.stats.turns<row.turnAt){
        row={f,bossId:null,beaten:false,turnAt:s.stats.turns,boardDamage:0,boardTotemDamage:0,boardBombs:0,totemsBombed:0,
          hitActions:0, strikes:0, bombs:0, revive:0, directBossDamage:0, damageOnHitActions:0, hpBefore:null, atkBefore:null,defBefore:null,bossAtkBefore:null,bossDefBefore:null,bossHp:null,bossReviveHp:null,sanityBefore:null};
        board.set(f,row);
      }
      if(row.beaten)return;
      const t=typeof args[0]==='number'?s.tiles[args[0]]:null;
      const boss=t?.revealed&&t.mob?.boss?t.mob:null;
      const totem=t?.revealed&&t.kind.startsWith('totem');
      const snapshot=boss?{bossId:boss.id,hpBefore:s.player.hp,atkBefore:G.atkOf(s),defBefore:G.defOf(s),bossAtkBefore:boss.atk,bossDefBefore:boss.def,bossHp:boss.hp,bossReviveHp:boss.revived?0:boss.reviveHp??0,sanityBefore:s.player.sanity}:null;
      return (events)=>{
        for(const e of events){
          if(e.type==='damage'){
            row.boardDamage+=e.amount;
            if(e.source==='totem')row.boardTotemDamage+=e.amount;
          }
          if(e.type==='bomb')row.boardBombs++;
        }
        const bomb=events.some(e=>e.type==='bomb');
        const strike=events.some(e=>e.type==='combat');
        if(totem&&bomb)row.totemsBombed++;
        if(boss&&(bomb||strike)){
          if(!row.hitActions)Object.assign(row,snapshot);
          row.strikes+=Number(strike);row.bombs+=Number(bomb);row.hitActions++;
          row.revive+=Number(events.some(e=>e.type==='revive'&&e.i===t.i));
          for(const e of events.filter(e=>e.type==='damage')){
            row.damageOnHitActions+=e.amount;
            if(e.source==='mob'&&e.at===t.i)row.directBossDamage+=e.amount;
          }
        }
        if(events.some(e=>e.type==='bossDown'))row.beaten=true;
      };
    }});
    runs.push({id,seed,max:result.maxFloor,end:result.ending,rows:[...board.values()]});
  }
  for(const f of floors){
    const xs=runs.flatMap(r=>r.rows).filter(r=>r.f===f);
    const hit=xs.filter(r=>r.hitActions>0);
    console.log(JSON.stringify({route:themeRoute.join('→'),difficulty,f,total:runs.length,arrived:xs.length,engaged:hit.length,beaten:xs.filter(r=>r.beaten).length,
      id:[...new Set(hit.map(r=>r.bossId))], atMost2:hit.filter(r=>r.hitActions<=2&&r.beaten).length,
      oneHit:hit.filter(r=>r.hitActions===1&&r.beaten).length,bombUsed:hit.filter(r=>r.bombs>0).length,
      directDamageCases:hit.filter(r=>r.directBossDamage>0).length, bossHitHPLoss:span(hit,'directBossDamage'),
      exchanges:span(hit,'hitActions'),strikeAtk:span(hit,'atkBefore'),strikeDef:span(hit,'defBefore'),strikeSan:span(hit,'sanityBefore'),
      bossAtk:span(hit,'bossAtkBefore'),boardDamage:span(xs,'boardDamage'),totemDamageCases:xs.filter(r=>r.boardTotemDamage>0).length,
      totemBombs:span(xs,'totemsBombed'),bossReviveCases:hit.filter(r=>r.revive>0).length}));
  }
}
