// Paired simulations on compiled copies. Never edits src/, public/src/ or the running game.
// node tools/experiment-balance.mjs [profiles,comma-separated] [seeds per job/difficulty] [first seed] [blast|blade] [all|easy|normal|hard] [fixed|triage]
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const toolPaths = ['tools/study-growth.mjs', 'tools/simulate-master.mjs', 'tools/boss-review.mjs',
  'tools/playtest-review.mjs', 'tests/simulate.mjs'];
const definitions = {
  base: [], altar: ['altar'], strata: ['strata'], blast: ['blast'], bell: ['bell'],
  supply: ['blast','bell'], combined: ['altar','strata','blast'], retuned: ['altar','strata','blast','retune'],
  package: ['altar','strata','blast','retune','bell'],
  recovery: ['altar','strata','blast','retune','bell','recovery'],
};

function patchOnce(text, from, to) {
  const at = text.indexOf(from);
  if (at < 0 || text.indexOf(from, at + from.length) >= 0) throw Error(`Expected exactly one compiled anchor: ${from}`);
  return text.slice(0, at) + to + text.slice(at + from.length);
}

function configureAltar(edit) {
  edit('    let atk = p.atk;\n    const mind =', '    let atk = p.atk + Number(!!s.expBloodFocus && !s.rift);\n    const mind =');
  edit('export function buildFloor(s) {', 'export function buildFloor(s) {\n    s.expBloodFocus = false;');
  edit(`    t.used = true;
    s.pendingAltar = -1;
    if (choice === 'blood') {`, `    const permanent = choice === 'blood' && (s.floor <= 8 || s.floor % 4 === 0)
        && !(s.expBloodFloors ?? []).includes(s.floor);
    t.used = true;
    s.pendingAltar = -1;
    if (choice === 'blood') {`);
  edit(`        const gain = addAtk(s, BAL.bloodAtk);
        say(s, 'log.altar.blood', { n: gain }, 'magic');`, `        if (permanent) {
            (s.expBloodFloors ??= []).push(s.floor);
            const gain = addAtk(s, BAL.bloodAtk);
            say(s, 'log.altar.blood', { n: gain }, 'magic');
        } else {
            s.expBloodFocus = true;
        }`);
  edit("    ev(out, 'altarUsed', { i, choice });", "    ev(out, 'altarUsed', { i, choice, permanent });");
}

function configureStrata(edit) {
  edit(`    if (hasRelic(s, 'strataOath')) {
        s.player.def += STRATA_DEF;`, `    const deeper = s.floor + 1 > (s.expFrontier ?? 1);
    s.expFrontier = Math.max(s.expFrontier ?? 1, s.floor + 1);
    const strataReward = deeper && hasRelic(s, 'strataOath') && (s.expStrataFloors ?? 0) < 32
        && (++s.expStrataFloors % 4 === 0);
    if (strataReward) {
        s.player.def += STRATA_DEF;`);
  // The field needs an initial value before ++, including saves without the experimental field.
  edit('    const strataReward = deeper', '    s.expStrataFloors ??= 0;\n    const strataReward = deeper');
}

function configureBlast(edit) {
  edit('export const RELIC_FORGE_CAP = 24;', 'export const RELIC_FORGE_CAP = 12;');
  edit(`    if (hasRelic(s, 'blastCharge'))
        dmg *= RELIC_BLAST_MUL;
    if ((mob.elite || mob.boss) && hasRelic(s, 'siegeBlast'))
        dmg *= RELIC_SIEGE_MUL;
    return dmg;`, `    let factor = 1;
    if (hasRelic(s, 'blastCharge')) factor += .5;
    if ((mob.elite || mob.boss) && hasRelic(s, 'siegeBlast')) factor += .5;
    return Math.round(dmg * factor);`);
}

function configureBell(edit) {
  // A free extra relic chest on every third floor, not every floor. Other award sources stay intact.
  edit("    const extraChests = hasRelic(s, 'treasureBell') ? RELIC_BELL_CHEST : 0;",
    "    const extraChests = hasRelic(s, 'treasureBell') && f % 3 === 0 ? RELIC_BELL_CHEST : 0;");
}

function configureRetune(edit, branch) {
  edit('armorPierce: f === 40 ? .35 : .25,', 'armorPierce: f === 40 ? .25 : .20,');
  const file=join(branch,'public','src','game','content','monsters.js');
  let text=readFileSync(file,'utf8');
  text=patchOnce(text,'hp: 126, atk: 24, def: 5','hp: 118, atk: 22, def: 5');
  text=patchOnce(text,'hp: 172, atk: 30, def: 7','hp: 150, atk: 25, def: 7');
  writeFileSync(file,text);
}

function configureRecovery(edit) {
  // Only retaliation on drinking potions; blast recoil and core charge are unchanged.
  edit("                    takeBossImpact(s, bossBombImpact(s, t.mob), t, out);",
    "                    takeBossImpact(s, Math.ceil(bossBombImpact(s, t.mob) / 2), t, out);");
}

function tuneHealingPolicy(branch) {
  const file=join(branch,'tools','simulate-master.mjs');
  let text=readFileSync(file,'utf8').replaceAll('\r\n','\n');
  const from="    if(canHeal() && !recoveryDoom && !(recoveryCost&&finishing) && p.hp<G.maxHpOf(p) && p.hp<=healThreshold){act(G.usePotion);return true;}";
  text=patchOnce(text,from,
    "    const emergency=f.lethal || p.hp<=f.take+f.statusDamage+3;\n"
    +"    const nextCounter=Math.max(1,Math.round(G.incoming(p,t.mob)*p.takeMul*.5)-p.takeFlat);\n"
    +"    const shieldAfterBurn=Math.max(0,(p.shield??0)-(p.burn?.dmg??0));\n"
    +"    const recover=Math.ceil(G.maxHpOf(p)*(s.relics.includes('ironStomach') ? .38 : G.BAL.potionPct))\n"
    +"      +(talent==='healer'?G.HEALER_POTION_HEAL:0)+(s.relics.includes('richBrew')?G.RELIC_POTION_FLAT:0);\n"
    +"    const survivesHeal=Math.min(G.maxHpOf(p)-p.hp,recover)>Math.max(0,nextCounter-shieldAfterBurn)+f.statusDamage;\n"
    +"    if(canHeal() && !recoveryDoom && !(recoveryCost&&finishing) && p.hp<G.maxHpOf(p) && p.hp<=healThreshold\n"
    +"      && (recoveryCost!=='counter'||emergency&&survivesHeal)){act(G.usePotion);return true;}");
  writeFileSync(file,text);
}

async function prepare(profile, workspace, policy) {
  const branch = join(workspace,profile);
  mkdirSync(join(branch,'public'),{recursive:true});
  cpSync(join(root,'public','src'),join(branch,'public','src'),{recursive:true});
  for(const name of toolPaths){
    mkdirSync(dirname(join(branch,name)),{recursive:true});
    copyFileSync(join(root,name),join(branch,name));
  }
  if(policy==='triage')tuneHealingPolicy(branch);
  const game = join(branch,'public','src','game.js');
  let text = readFileSync(game,'utf8').replaceAll('\r\n','\n');
  const edit = (a,b) => { text = patchOnce(text,a,b); };
  const modules = { altar:configureAltar, strata:configureStrata, blast:configureBlast, bell:configureBell, retune:configureRetune, recovery:configureRecovery };
  for(const name of definitions[profile]) modules[name](edit,branch);
  writeFileSync(game,text);
  return {
    game: await import(pathToFileURL(game).href),
    growth: await import(pathToFileURL(join(branch,'tools','study-growth.mjs')).href),
    bosses: await import(pathToFileURL(join(branch,'tools','boss-review.mjs')).href),
    experience: await import(pathToFileURL(join(branch,'tools','playtest-review.mjs')).href),
  };
}

const median = a => {
  const b=a.toSorted((x,y)=>x-y);
  return b.length ? (b[Math.floor((b.length-1)/2)]+b[Math.floor(b.length/2)])/2 : null;
};
const tally = values => values.reduce((acc,x)=>(acc[x]=(acc[x]??0)+1,acc),{});

const [selection='base,altar,strata,blast,combined', countArg='8', seedArg='170001', style='blast', difficulty='all', policy='fixed'] = process.argv.slice(2);
const profiles=[...new Set(selection.split(','))], count=Number(countArg), first=Number(seedArg);
if (!profiles.every(v=>Object.hasOwn(definitions,v)) || !Number.isSafeInteger(count) || count<1 || !Number.isSafeInteger(first)
    || !['blast','blade'].includes(style) || !['all','easy','normal','hard'].includes(difficulty) || !['fixed','triage'].includes(policy)) throw Error('Invalid balance experiment arguments');
const logs=join(root,'logs');
mkdirSync(logs,{recursive:true});
const workspace=mkdtempSync(join(logs,'balance-workspace-'));

for(const profile of profiles){
  const {game,growth,bosses,experience} = await prepare(profile,workspace,policy);
  const rows=[];
  const scope=difficulty==='all'?['easy','normal','hard']:[difficulty];
  for(const d of scope)for(const {id} of game.TALENTS)for(let j=0;j<count;j++){
    const row=growth.growthRun(d,first+j*7919,id,{collectReview:true,useHeartBombs:style!=='blade'});
    rows.push(row);
    console.log(JSON.stringify({profile,style,policy,...row}));
  }
  const statFields=['atk','def','maxHp','bombDamage','gold','level'];
  const panels=[10,20,30,40,50].map(f=>{
    const reached=rows.flatMap(r=>r.bosses[f]?[r.bosses[f]]:[]);
    return {floor:f,n:reached.length,...Object.fromEntries(statFields.map(k=>[k,median(reached.map(x=>x[k]))])),
      relics:median(reached.map(x=>x.relics.length)), blood:median(reached.map(x=>x.ledger.altarBlood?.[0]??0)),
      strata:median(reached.map(x=>x.ledger.strataOath?.[1]??0))};
  });
  const reviews=rows.map(r=>r.review);
  const floors=bosses.summarizeBosses(reviews.map(r=>r.bosses));
  const final=reviews.flatMap(r=>r.bosses.filter(b=>b.floor===50&&b.hits>0));
  const report={profile,style,policy,difficulty,first,count,n:rows.length,
    outcomes:tally(rows.map(r=>r.ending||r.status)), stops:tally(rows.filter(r=>r.stop).map(r=>`${r.maxFloor}:${r.stop}`)),
    byDifficulty:Object.fromEntries(scope.map(d=>[d,tally(rows.filter(r=>r.difficulty===d).map(r=>r.ending||r.status))])),
    panels, floors, finalHits:tally(final.map(r=>r.hits)), finalCoreCharges:tally(final.map(r=>r.charges)),
    summary:experience.summarizeReviews(reviews), unmatched:rows.reduce((n,r)=>n+r.unexpected.length,0)};
  console.log(JSON.stringify({experimentSummary:report}));
}
