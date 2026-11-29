'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),create=require('./v012-economy-harness.cjs'),S=require('../scripts/simulate-progression.cjs'),C=require('../scripts/v013-b86c-encounter-rewards.cjs'),R=require('../scripts/v013-b82-natural-readiness.cjs'),N=require('../scripts/v013-natural-progression.cjs');
const plain=x=>JSON.parse(JSON.stringify(x));
const T=create(138660181,undefined,{}, {skipPersistence:true}).talents;
test('Native M2: original principals, minions, escorts; C and Wisdom unchanged; single rounding',()=>{
 assert.deepEqual(plain(T.CREATURE_XP),{principal:20,minion:2,elite:30,boss:45});
 for(let n=1;n<=22;n++){const principal=n===1||n===2?1:2,actors=[...Array.from({length:principal},(_,i)=>({role:i?'tank':'caster'})),...Array.from({length:n-principal},()=>({role:'minion'}))];const r=T.creatureRoster(actors);assert.equal(T.creatureBaseXP(r),20*principal+2*(n-principal));for(const e of [1,5,10,80,120,200])for(const wisdom of [false,true])assert.equal(T.creatureEncounterXP({expedition:e,frontier:e,roster:r,wisdom}),Math.round((20*principal+2*(n-principal))*Math.pow(1+(e-1)/4,.85)*(wisdom?1.25:1)));}
 const boss=T.creatureRoster([{boss:true},{role:'skirmisher'},{role:'minion'}]);assert.equal(T.creatureBaseXP(boss),67);
 assert.equal(T.creatureBaseXP(T.creatureRoster([{miniboss:true},{role:'caster'}])),50);
 assert.equal(T.creatureBaseXP(T.creatureRoster([{role:'tank'},{role:'caster'},{role:'skirmisher'},...Array.from({length:12},()=>({role:'minion'}))])),84);
 assert.equal(T.creatureEncounterXP({event:true}),15);
 assert.throws(()=>T.creatureEncounterXP({}));assert.throws(()=>T.creatureBaseXP({principal:1,minion:-1,elite:0,boss:0}));
});
test('Strong penalty: continuous relative distance, 20% floor, no penalty at >=80% frontier',()=>{
 for(const f of [1,2,5,10,50,80,100,120,200]){let prev=0;for(let e=1;e<=f;e++){const factor=T.olderExpeditionXPFactor(e,f);assert(factor>=.2&&factor<=1&&factor>=prev);assert.equal(factor,Math.max(.2,Math.pow(Math.min(1,e/(.8*f)),1.5)));if(e>=.8*f)assert.equal(factor,1);prev=factor;}}
 assert.equal(T.olderExpeditionXPFactor(1,10),.2);assert.equal(T.olderExpeditionXPFactor(8,10),1);assert.equal(T.creatureEncounterXP({expedition:1,frontier:10,roster:{principal:2,minion:20,elite:0,boss:0}}),16);
 assert.throws(()=>T.olderExpeditionXPFactor(10,9));
});
function stage(count,frontier=10,level=10){
 for(let seed=138660181;seed<138660189;seed++){
  const a=create(seed,undefined,{}, {skipPersistence:true});a.setUnlocked(frontier);a.start(level,true);const c=a.controller();assert.equal(c.state.unlocked,frontier);
  const card=c.state.dungeon.cards[0];c.chooseRealm(card.id);const node=card.edges.filter(([x])=>x===0).map(([,y])=>y).find(n=>card.nodes[n]?.kind==='combat');if(node===undefined)continue;assert(c.visitRoom(node));c.state.selected.traitId=null;if(!a.enter())continue;
  const r=a.encounter({count});if(r.totalMobCount!==count)continue;return {a,c,r};
 }
 throw Error('No matching controlled normal room '+count);
}
test('Native 18–22 actors: all original reserve actors counted, no partial reward, exactly once',()=>{
 for(let count=18;count<=22;count++){
  const {a,r}=stage(count);const roster=plain(r.xpRoster),start=a.state().automaticTalents.xp;assert.deepEqual(roster,{principal:2,minion:count-2,elite:0,boss:0});assert.equal(r.groupReserve.length,count-4);assert.equal(r.xpFrontier,10);
  r.enemy.hp=0;a.win();assert.equal(a.state().automaticTalents.xp,start);assert.deepEqual(plain(r.xpRoster),roster);
  // Controlled fixture adds a late actor after the native snapshot.
  const summoned={...r.enemy,hp:1,maxhp:1,role:'minion',boss:false,miniboss:false,groupDefeated:false,groupSlot:4,dots:{},v012Rot:[]};r.groupReserve.push(summoned);
  let kills=1;while(r.status==='fight'&&kills<40){r.enemy.hp=0;a.win();kills++;}
  assert.equal(r.status,'cleared');assert.equal(kills,count+1);assert.equal(a.state().automaticTalents.xp-start,T.creatureEncounterXP({expedition:10,frontier:10,roster}));assert.equal(r.xpReceipt.base,40+2*(count-2));assert.equal(r.xpReceipt.factor,1);assert.equal(r.xpReceipt.amount,a.state().automaticTalents.xp-start);
  const end=a.state().automaticTalents.xp;a.win();assert.equal(a.state().automaticTalents.xp,end);
 }
});
test('Native partial death never awards XP; frontier fixed before completion',()=>{
 const {a,r}=stage(22,10,1),start=a.state().automaticTalents.xp;
 r.enemy.hp=0;a.win();assert.equal(a.state().automaticTalents.xp,start);a.death();assert.equal(a.state().automaticTalents.xp,start);
 const v=stage(18,10,10);assert.equal(v.r.xpFrontier,10);v.c.state.unlocked=11;
 let n=0;while(v.r.status==='fight'&&n++<40){v.r.enemy.hp=0;v.a.win();}
 assert.equal(v.r.status,'cleared');assert.equal(v.r.xpReceipt.frontier,10);assert.equal(v.r.xpReceipt.factor,1);
});
test('Native anti-farming replay: identical fight, gear and economy, XP alone reduced',()=>{
 let cp=null;const id='smart-blood-sword',p=R.profile(id),seed=138660181;
 for(let s=seed;s<seed+4&&!cp;s++){const a=N.simulateAccount(s,id,{...N.DEFAULTS,...R.CONFIG,maxLevel:2},{researchProfiles:{[id]:p},decisionModel:'adaptive',equipEarnedRunes:true,stopAtCampLevel:2,onCamp:({a,level,attempt})=>{if(level===2&&attempt===1)cp=C.capture({a,level});return {legal:a.talents.valid(a.state().automaticTalents),stats:a.baseStats()};}});assert(!a.attempts.some(t=>t.error),JSON.stringify(a.attempts.find(t=>t.error)));}
 assert(cp,'No earned E2 checkpoint');
 const build={id,weapon:cp.equip.weapon.subtype,families:p.families};
 function replay(unlocked){const fixture={...cp,level:unlocked,unlocked};return S.dungeon(1,build,seed,{...S.DEFAULTS,mode:'dungeon',points:T.earned(cp.automaticTalents),earnedCheckpoint:fixture,stageB86cReplay:true,lockScenarioStreams:true,boons:'none',contracts:'none',runes:false,tickLimit:R.CONFIG.tickLimit,targetPolicy:'mechanics'},0);}
 const full=replay(2),reduced=replay(10);for(const r of [full,reduced]){assert(!r.error,r.error);assert(!r.timedOut);assert.equal(r.xpLedger.reduce((s,x)=>s+x.xp,0),r.talentXpNet);for(const row of r.xpLedger.filter(x=>x.receipt)){assert.equal(row.xp,row.receipt.amount);assert.equal(row.xp,T.creatureEncounterXP({expedition:1,frontier:r.sourceFrontier,roster:row.roster,wisdom:row.receipt.wisdom}));}}
 assert(full.talentXpNet>0);assert(reduced.talentXpNet<full.talentXpNet);for(const k of ['goldNet','fragmentsNet','essenceNet','gearFingerprint','seconds','won'])assert.equal(reduced[k],full[k],k);assert.deepEqual(plain(reduced.coresNet),plain(full.coresNet));assert.deepEqual(plain(reduced.rewardAudit),plain(full.rewardAudit));
});
test('Browser and Pages native sources identical',()=>{for(const p of ['combat/talent-graph-runtime.js','online/v012-expedition-runtime.js','online/v012-persistence-runtime.js'])assert.equal(fs.readFileSync(p,'utf8'),fs.readFileSync('docs/'+p,'utf8'),p);});
