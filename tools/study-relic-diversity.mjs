// Observational audit; the comparison lowers only the simulated player's preference for strataOath.
// npm run build && node tools/study-relic-diversity.mjs [seeds per class/difficulty] [first seed]
import { pathToFileURL } from 'node:url';
import * as G from '../public/src/game.js';
import { masterRun } from './simulate-master.mjs';

const target = 'strataOath';
const blastKit = ['powderKeg','blastCharge','siegeBlast'];
const count = xs => xs.reduce((m,x)=>(m[x]=(m[x]??0)+1,m),{});
const median = xs => {
  const a=xs.toSorted((x,y)=>x-y);
  return a.length ? (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2 : null;
};
const span = xs => ({min:xs.length?Math.min(...xs):null,median:median(xs),max:xs.length?Math.max(...xs):null});

export function relicRun(difficulty, seed, talent, policy='default') {
  const acquired=[], offers=[], rejected=[];
  const chestOrigin=new WeakMap(), seenStore=new WeakSet();
  let pending='otherOffer', entry;
  const run=masterRun(difficulty,seed,talent,{
    exploreRifts:true, style:['melee','survey'].includes(policy)?policy:'blast', relicBias: policy==='ordinary' ? {[target]:-45} : {},
    observeAction(s,fn,args) {
      const {floor,generated}=s, room=s.rift?.room;
      const t=fn===G.tapTile ? s.tiles[args[0]] : undefined;
      const oldChoice=s.relicChoices;
      if(!entry && floor===50 && !room)entry={held:s.relics.slice(), acquired:acquired.length};
      return events=>{
        const evt=type=>events.find(e=>e.type===type);
        if(!room && !generated && s.generated) {
          const lucky=evt('chestFound')?.i;
          for(const tile of s.tiles) if(tile.kind==='chest')chestOrigin.set(tile,tile.i===lucky?'talentChest':'bellChest');
        }
        if(!room && evt('chestFound'))chestOrigin.set(s.tiles[evt('chestFound').i],'talentChest');
        if(evt('chestDrop')) chestOrigin.set(s.tiles[evt('chestDrop').i],evt('bossDown')?'bossChest':'miniChest');
        if(evt('relicOffer')){
          pending=room ? `rift:${room}` : chestOrigin.get(t)??'otherOffer';
          offers.push({floor,source:pending,ids:[...(s.relicChoices??[])]});
        }
        if(fn===G.rerollRelics && evt('reroll'))offers.push({floor,source:'reroll',ids:[...(s.relicChoices??[])]});
        if(fn===G.chooseRelic && oldChoice?.includes(target) && args[0]!==target)rejected.push({floor,source:pending,picked:args[0]});
        if(!s.rift && s.generated)for(const tile of s.tiles) {
          if(!tile.revealed||tile.kind!=='shopRelic'||seenStore.has(tile))continue;
          seenStore.add(tile);
          offers.push({floor:s.floor,source:'shop',ids:[...(tile.relicOffer??[])]});
        }
        for(const e of events) if(e.type==='relicGain') {
          const source=fn===G.chooseRelic ? pending : fn===G.eventBuy ? 'shop' : fn===G.exchangeRelics ? 'exchange'
            : fn===G.spinWheel ? 'wheel' : fn===G.boxChoose ? 'sacrifice'
            : fn===G.remainsSearch ? 'remains' : evt('kill') ? 'combat' : 'other';
          acquired.push({floor,source,id:e.id});
        }
      };
    },
  });
  return {policy,difficulty,seed,talent,end:run.ending||run.status,depth:run.maxFloor,stop:run.stop,
    held:run.relics,entry,acquired,offers,rejected};
}

function summary(rows) {
  const finalists=rows.filter(r=>r.depth>=50), wins=finalists.filter(r=>r.end==='perfect');
  const has=(r,id)=>r.held.includes(id);
  const picked=finalists.filter(r=>has(r,target));
  const ever=finalists.flatMap(r=>r.acquired.filter(a=>a.id===target));
  const appeared=finalists.filter(r=>r.offers.some(o=>o.ids.includes(target)));
  const combos=finalists.filter(r=>blastKit.every(id=>has(r,id)));
  const exact=count(finalists.map(r=>r.held.toSorted().join(',')));
  const similarities=[];
  for(let i=0;i<finalists.length;i++)for(let j=0;j<i;j++){
    const a=finalists[i].held,b=finalists[j].held;
    const shared=a.filter(id=>b.includes(id)).length;
    similarities.push(shared/(a.length+b.length-shared));
  }
  return {runs:rows.length,finalists:finalists.length,wins:wins.length,outcomes:count(rows.map(r=>r.end)),
    held:span(finalists.map(r=>r.held.length)), collected:span(finalists.map(r=>r.acquired.length)),
    acquiredAt50Entry:span(finalists.filter(r=>r.entry).map(r=>r.entry.acquired)),
    held50OrMore:finalists.filter(r=>r.held.length>=50).length,
    displayedBatches:span(finalists.map(r=>r.offers.length)),
    sources:count(finalists.flatMap(r=>r.acquired.map(a=>a.source))),
    strata: {held:picked.length,ever:ever.length,appeared:appeared.length,byFloor:span(ever.map(a=>a.floor)),
      firstOffer:span(appeared.map(r=>r.offers.find(o=>o.ids.includes(target)).floor)),
      source:count(ever.map(a=>a.source)), skippedChoice:finalists.filter(r=>r.rejected.length>0).length},
    bombs:combos.length,strataAndBombs:combos.filter(r=>has(r,target)).length,
    distinctFullSets:Object.keys(exact).length, medianJaccard:median(similarities),
    commonPieces:Object.entries(count(finalists.flatMap(r=>r.held))).sort((a,b)=>b[1]-a[1]).slice(0,12),
    accountingMismatches:rows.filter(r=>new Set(r.acquired.map(a=>a.id)).size!==r.acquired.length || r.held.some(id=>!r.acquired.some(a=>a.id===id))).length};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const n=Number(process.argv[2]??8), first=Number(process.argv[3]??170001);
  if(!Number.isSafeInteger(n)||n<1||!Number.isSafeInteger(first))throw Error('Expected a positive count and integer seed');
  const policies=(process.argv[4]??'default,ordinary').split(',');
  if(!policies.every(p=>['default','ordinary','melee','survey'].includes(p)))throw Error('Unknown policy');
  for(const policy of policies){
    const rows=[];
    for(const d of ['easy','normal','hard'])for(const {id} of G.TALENTS)for(let i=0;i<n;i++){
      const row=relicRun(d,first+i*7919,id,policy);
      rows.push(row);
      console.log(JSON.stringify({run:row}));
    }
    console.log(JSON.stringify({policy,relicSummary:summary(rows)}));
  }
}
