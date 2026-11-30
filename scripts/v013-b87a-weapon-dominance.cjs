'use strict';
// B8.7A: adapted proven B3.2D.8 read-only matched hand audit for integrated progression; actual owned alternatives and separate native
// same-tier/rarity reference hands. Read-only natural account; detached fights.
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const S=require('./simulate-progression.cjs'),N=require('./v013-natural-progression.cjs'),D=require('./v013-b12d-clean-natural-rebaseline.cjs'),A=require('./v013-b12c1-advanced-agent-audit.cjs'),AI=require('./v013-b32c-equipment-policy.cjs'),create=require('../tests/v012-economy-harness.cjs');
const BASE='994567df5a00aab7f741607db245251047e55141',OUT='reports/b87a',SEED=138680197,COUNT=12,STEP=233,LEVELS=[3,10],TWO=new Set(['Bow','Two-Handed','Staff']);
const IDS=['smart-blood-sword','smart-blood-two-handed','smart-fury-daggers','smart-fury-bow','pure-aegis','smart-radiance-pure','smart-decay-cycle-daggers','smart-decay-cycle-wand','smart-decay-overflow-wand','smart-decay-hybrid-staff','smart-decay-outbreak','smart-arcane-arcane-pure','smart-arcane-fire-pure','smart-arcane-lightning-pure','hexblade-hybrid','smart-arcane-fire-aegis'];
const HANDS=[['Sword/Shield','Sword','Shield'],['Sword/Dagger','Sword','Daggers'],['Sword/None','Sword',null],['Mace/Shield','Mace','Shield'],['Daggers/Dagger','Daggers','Daggers'],['Two-Handed','Two-Handed',null],['Bow','Bow',null],['Wand/Tome','Wand','Tome'],['Wand/Orb','Wand','Orb'],['Wand/Charm','Wand','Charm'],['Staff','Staff',null]];
const SC=[{id:'solo',kind:'normal',size:1},{id:'small',kind:'normal',size:4},{id:'large',kind:'normal',size:12},{id:'huge',kind:'normal',size:22},{id:'elite-tank',kind:'elite',elite:'tank'},{id:'boss',kind:'boss'}];
const FAMILIES=['blood','decay','radiance','aegis','fury','arcane'];
const clone=x=>JSON.parse(JSON.stringify(x)),hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex'),sum=(a,f)=>a.reduce((s,x)=>s+f(x),0),mean=(a,f)=>a.length?sum(a,f)/a.length:null,n=x=>Number(x)||0;
const offType=x=>x?.subtype==='Off-Hand Dagger'?'Daggers':x?.subtype||null;
const pkg=eq=>TWO.has(eq.weapon.subtype)?eq.weapon.subtype:eq.weapon.subtype+'/'+(offType(eq.offhand)==='Daggers'?'Dagger':offType(eq.offhand)||'None');
const itemKey=eq=>[eq.weapon?.id,eq.offhand?.id||null].join('|');
const strip=x=>{if(!x)return null;const {id,...rest}=x;return rest;};
const R=require('./v013-b82-natural-readiness.cjs'),zlib=require('node:zlib');
function profile(id){return R.profile(id);}
function legal(eq){const items=Object.values(eq).filter(Boolean);return !!eq.weapon&&eq.weapon.slot==='weapon'&&(!eq.offhand||eq.offhand.slot==='offhand')&&!(TWO.has(eq.weapon.subtype)&&eq.offhand)&&new Set(items.map(x=>x.id)).size===items.length&&items.filter(x=>x.rarity==='Legendary').length<=2;}
function score(a,p,eq,level){const value=AI.utility(a,p,eq,level);assert(Number.isFinite(value));return value;}
function ownedPackages(a,p,level){
 const current=a.state().equip,stash=a.state().stash,all=[...Object.values(current).filter(x=>x&&['weapon','offhand'].includes(x.slot)),...stash.filter(x=>x&&['weapon','offhand'].includes(x.slot))];
 const main=all.filter(x=>AI.targets(x).includes('weapon')&&x.subtype!=='Off-Hand Dagger'),off=all.filter(x=>AI.targets(x).includes('offhand'));
 const out=new Map(),capacity=a.storage.capacity(),occupied=a.storage.occupied();
 function add(eq){
  if(!legal(eq))return;
  const old=[current.weapon,current.offhand].filter(Boolean),next=[eq.weapon,eq.offhand].filter(Boolean);
  // Conservative final capacity condition; no claim that a particular
  // sequential equip order was executed or that an unavailable item is owned.
  const finalOccupied=occupied+old.filter(x=>!next.some(y=>y.id===x.id)).length-next.filter(x=>!old.some(y=>y.id===x.id)).length;
  if(finalOccupied>capacity||finalOccupied<0)return;
  const key=pkg(eq),value=score(a,p,eq,level),prev=out.get(key);
  if(!prev||value>prev.utility||value===prev.utility&&itemKey(eq)<itemKey(prev.eq))out.set(key,{eq,utility:value});
 }
 add(current);
 for(const weapon of main){
  const first=AI.projectGear(current,weapon,'weapon');if(!first)continue;
  if(TWO.has(weapon.subtype)){add(first);continue;}
  add({...first,offhand:null});
  for(const item of off){if(item.id===weapon.id)continue;const next=AI.projectGear(first,item,'offhand');if(next)add(next);}
 }
 return [...out.values()].map(({eq,utility})=>({origin:'owned',package:pkg(eq),weapon:clone(eq.weapon),offhand:eq.offhand?clone(eq.offhand):null,utility}));
}
function referencePackages(a,p,level,seed){
 // All rolls are in a completely separate native harness. Never grant them
 // to the earned account or modify its RNG. Reuse same rolled main/off item
 // across packages, so Sword/Shield, Sword/Dagger, Sword/None isolate offhand.
 const lab=create(seed,undefined,{}, {skipPersistence:true,now:1720000000000+seed});
 const rarity=level===3?'Uncommon':'Rare',expectedTier=globalThis.WandererV013Crafting.tierBand(level),current=a.state().equip,main=new Map(),off=new Map();
 for(const [,w,o] of HANDS){
  if(!main.has(w)){const item=lab.makeItem(level,'weapon',null,'loot',w,rarity);assert.equal(item.subtype,w);assert.equal(item.tier,expectedTier);assert.equal(item.rarity,rarity);main.set(w,item);}
  if(o&&!off.has(o)){const item=lab.makeItem(level,'offhand',null,'loot',o==='Daggers'?'Off-Hand Dagger':o,rarity);assert.equal(offType(item),o);assert.equal(item.tier,expectedTier);assert.equal(item.rarity,rarity);off.set(o,item);}
 }
 return HANDS.flatMap(([label,w,o])=>{
  const weapon=main.get(w),secondary=o?off.get(o):null,eq={...current,weapon,offhand:secondary};
  if(!legal(eq))return [];
  assert.equal(pkg(eq),label);
  return [{origin:'reference',package:label,weapon:clone(weapon),offhand:secondary?clone(secondary):null,utility:score(a,p,eq,level)}];
 });
}
function capture({a,level,attempt,seed,profile:p},id){
 if(!LEVELS.includes(level)||attempt!==1)return null;
 const s=a.state(),g=a.controller().state;
 assert.equal(g.unlocked,level);assert(a.talents.valid(s.automaticTalents));assert(legal(s.equip));
 const state=clone({level,unlocked:g.unlocked,equip:s.equip,automaticTalents:s.automaticTalents,runes:s.runes||[],runeSlots:s.runeSlots||[],ownedStash:s.stash});
 const before=hash(state),current={origin:'current',package:pkg(s.equip),weapon:clone(s.equip.weapon),offhand:s.equip.offhand?clone(s.equip.offhand):null,utility:score(a,p,s.equip,level)};
 const owned=ownedPackages(a,p,level),reference=referencePackages(a,p,level,seed+level*1009+830000);
 const after=hash({level,unlocked:g.unlocked,equip:s.equip,automaticTalents:s.automaticTalents,runes:s.runes||[],runeSlots:s.runeSlots||[],ownedStash:s.stash});
 assert.equal(after,before,'Capture changed account');
 assert(owned.some(x=>x.package===current.package&&x.utility>=current.utility-1e-8));assert.equal(reference.length,HANDS.length,'Reference coverage');
 return {id,seed,level,preferred:[...p.weapons],points:a.talents.earned(s.automaticTalents),spent:s.automaticTalents.nodes.length,state,before,current,owned,reference};
}
function collect(id,i,config=R.CONFIG){
 const seed=SEED+i*STEP,trace=[],p={...profile(id),equipmentTrace:e=>trace.push(clone(e))},snapshots=[];let recorded=false;
 const acc=N.simulateAccount(seed,id,{...N.DEFAULTS,...config},{researchProfiles:{[id]:p},decisionModel:'adaptive',equipEarnedRunes:true,recordModules:es=>{assert(!es.some(x=>x.overridden&&x.file!=='index.html'));recorded=true;},onCamp:probe=>{
  const cp=capture(probe,id);if(cp)snapshots.push(cp);return {legal:probe.a.talents.valid(probe.a.state().automaticTalents),stats:probe.a.baseStats()};
 }});
 assert(recorded);assert.equal(acc.startXp,0);assert(acc.initialGear.items.every(x=>x.startingGear));
 const audit=A.audit(id,[acc]),issues=[...audit.issues];for(const t of acc.attempts)issues.push(...D.compatibilityIssues(t,p));
 assert.deepEqual(acc.attempts.filter(x=>x.error).map(x=>({level:x.level,attempt:x.attempt,error:x.error,diagnostic:x.diagnostic})),[]);assert.deepEqual(audit.errors,[]);assert.deepEqual(issues,[]);
 for(const cp of snapshots){const first=acc.attempts.find(t=>t.level===cp.level&&t.attempt===1);assert(first?.before);assert.equal(first.before.xp,cp.state.automaticTalents.xp);assert.equal(first.before.earned,cp.points);assert.deepEqual(first.before.talentNodes,cp.state.automaticTalents.nodes);}
 assert.equal(new Set(snapshots.map(x=>x.level)).size,snapshots.length);
 return {id,seed,endLevel:acc.endLevel,clearedE10:acc.endLevel>=11,snapshots,trace:traceSummary(trace,acc),timeouts:sum(acc.attempts,t=>(t.rooms||[]).filter(r=>r.timedOut).length)};
}
function cell(cp,h,sc,si,limit=13000,audit=null){
 const st=cp.state,t=st.automaticTalents,families=t.nodes.filter(x=>x.startsWith('affinity_')).map(x=>x.slice(9));
 const build={id:cp.id,weapon:st.equip.weapon.subtype,families:families.length?families:['blood'],skills:[]};
 const seed=cp.seed+cp.level*100003+si*1009+1900000,family=FAMILIES[(Math.floor((cp.seed-SEED)/STEP)+si)%FAMILIES.length];
 const opts={mode:'encounter',points:cp.points,gear:'current',rarity:cp.level===3?'Uncommon':'Rare',runes:false,contracts:'none',targetPolicy:'mechanics',measure:true,tickLimit:limit,...(audit?{stalemateAudit:audit}:{}),lockScenarioStreams:true,controlledTalents:t,earnedCheckpoint:st,stageB31EquipmentAudit:true,...(sc.elite?{stage619EliteType:sc.elite}:{}),...(h.origin==='current'?{}:{stageB32D8Hands:{origin:h.origin,weapon:h.weapon,offhand:h.offhand}})};
 const x=S.encounter(cp.level,build,seed,sc.kind,opts,undefined,undefined,family,1,sc.size);
 assert.equal(x.level,cp.level);assert.equal(x.pointsSpent,cp.spent);assert.equal(x.talentXp,t.xp);assert.deepEqual(x.controlledTalentNodes,t.nodes);assert.equal(x.weaponType,h.weapon.subtype);assert.equal(offType({subtype:x.offhandType}),offType(h.offhand));
 assert.equal(x.affinity,family);if(sc.size)assert.equal(x.requestedGroupSize,sc.size);if(sc.elite)assert.equal(x.eliteType,sc.elite);if(sc.kind==='boss')assert.equal(x.bossAffinity,family);
 assert.equal(Number(x.won)+Number(x.died)+Number(x.timedOut),1);
 const eq=x.equipmentAudit,m=x.affinityMetrics||{};
 const nonhands=hash(Object.keys(eq).sort().filter(k=>!['weapon','offhand'].includes(k)).map(k=>[k,strip(eq[k])]));
 const expected=hash(Object.keys(st.equip).sort().filter(k=>!['weapon','offhand'].includes(k)).map(k=>[k,strip(st.equip[k])]));
 assert.equal(nonhands,expected);assert.deepEqual(strip(eq.weapon),strip(h.weapon));assert.deepEqual(strip(eq.offhand),strip(h.offhand));
 const scenarioHash=hash([x.resolvedSeed,x.affinity,x.risk,x.roster,x.initialRoles,x.traitId,x.conditionId,x.conditionMarked,x.bossModifierIds,x.eliteType,x.bossId]);
 return {origin:h.origin,package:h.package,utility:h.utility,weaponId:h.weapon.id,offhandId:h.offhand?.id||null,weaponRarity:h.weapon.rarity,weaponTier:h.weapon.tier,offhandRarity:h.offhand?.rarity||null,offhandTier:h.offhand?.tier||null,weaponBudget:h.weapon.v013Budget,offhandBudget:h.offhand?.v013Budget||0,scenario:sc.id,kind:sc.kind,seed,scenarioHash,nonhands,won:x.won,died:x.died,timeout:x.timedOut,seconds:x.seconds,damage:x.damageDealt,secondary:x.secondaryTargetDamage,dot:m.dotDamageActual,taken:x.damageTaken,healed:m.healingActual,absorbed:x.absorbed,hpEnd:x.hpEnd,hpMax:x.hpMax,mpEnd:x.mpEnd,mpMax:x.mpMax,funded:x.fundedCasts,unfunded:x.unfundedCasterAttacks,starved:m.manaStarvedSeconds,infusion:x.infusionDamage,stats:x.heroBaseStats,activations:m.passiveActivations,defense:m.defensiveAudit,offhandProcs:m.offhandProcs,weaponStatus:x.weaponStatusMetrics,decay:x.decayTalentMetrics,magic:x.magicAdaptiveMetrics};
}
function studyAccount(id,i,config=R.CONFIG){
 const acc=collect(id,i,config),results=[];
 for(const cp of acc.snapshots){
  const rows=[];
  for(const [si,sc] of SC.entries()){
   const rs=[cp.current,...cp.owned,...cp.reference].map(h=>cell(cp,h,sc,si));
   assert.equal(new Set(rs.map(r=>r.nonhands)).size,1);assert.equal(new Set(rs.map(r=>r.scenarioHash)).size,1,'Encounter mismatch');
   rows.push(...rs);
  }
  results.push({...cp,rows});
 }
 return {...acc,snapshots:results};
}
function stats(rows){
 const wins=rows.filter(r=>r.won),mana=rows.filter(r=>r.mpMax>0),funded=sum(rows,r=>n(r.funded)),unfunded=sum(rows,r=>n(r.unfunded));
 return {n:rows.length,wins:wins.length,winPct:rows.length?100*wins.length/rows.length:null,timeouts:rows.filter(r=>r.timeout).length,utility:mean(rows,r=>r.utility),winSeconds:mean(wins,r=>r.seconds),dps:mean(rows,r=>r.seconds?r.damage/r.seconds:0),aoeDps:mean(rows,r=>r.seconds?n(r.secondary)/r.seconds:0),dotDps:mean(rows,r=>r.seconds?n(r.dot)/r.seconds:0),hpEndPct:mean(rows,r=>100*r.hpEnd/Math.max(1,r.hpMax)),manaEndPct:mean(mana,r=>100*r.mpEnd/r.mpMax),funded,unfunded,paidFraction:funded+unfunded?funded/(funded+unfunded):null,parries:sum(rows,r=>n(r.defense?.parries)),shieldDamagePrevented:sum(rows,r=>n(r.defense?.shield)),healed:mean(rows,r=>n(r.healed)),absorbed:mean(rows,r=>n(r.absorbed))};
}
function pairs(a,b){const key=r=>r.cpKey+'/'+r.scenario,map=new Map(b.map(r=>[key(r),r])),matched=a.flatMap(x=>map.has(key(x))?[[x,map.get(key(x))]]:[]);let aOnly=0,bOnly=0,unresolved=0,correct=0,incorrect=0;for(const [x,y] of matched){if(x.timeout||y.timeout){unresolved++;continue;}if(x.won===y.won)continue;if(x.won)aOnly++;else bOnly++;if(x.utility===y.utility)continue;if((x.utility>y.utility)===x.won)correct++;else incorrect++;}return {n:matched.length,aOnly,bOnly,unresolved,correct,incorrect,bothWinTimeDelta:mean(matched.filter(([x,y])=>x.won&&y.won),([x,y])=>x.seconds-y.seconds)};}
function summarize(cps){
 const rows=cps.flatMap(c=>c.rows.map(r=>({...r,cpKey:c.id+'/'+c.seed+'/'+c.level,preferred:c.preferred})));
 const current=rows.filter(r=>r.origin==='current'),owned=rows.filter(r=>r.origin==='owned'),reference=rows.filter(r=>r.origin==='reference');
 const preferred=(r)=>r.preferred.includes(r.package.split('/')[0]);
 const group=(a)=>Object.fromEntries([...new Set(a.map(r=>r.package))].sort().map(k=>[k,stats(a.filter(r=>r.package===k))]));
 const selected=[],avail=[];
 for(const cp of cps){
  const best=[...cp.owned].sort((a,b)=>b.utility-a.utility||a.package.localeCompare(b.package))[0],ref=[...cp.reference].sort((a,b)=>b.utility-a.utility||a.package.localeCompare(b.package))[0];
  const id=cp.id+'/'+cp.seed+'/'+cp.level,rs=rows.filter(r=>r.cpKey===id);
  selected.push(...rs.filter(r=>r.origin==='owned'&&r.package===best.package),...rs.filter(r=>r.origin==='reference'&&r.package===ref.package));
  avail.push({id:cp.id,seed:cp.seed,level:cp.level,current:cp.current.package,ownedBest:best.package,referenceBest:ref.package,preferred:cp.preferred,preferredOwned:cp.owned.some(h=>cp.preferred.includes(h.weapon.subtype)),ownedPackages:cp.owned.map(h=>h.package)});
 }
 const chosenOwned=selected.filter(r=>r.origin==='owned'),chosenRef=selected.filter(r=>r.origin==='reference');
 const referencePairs=[];for(let i=0;i<HANDS.length;i++)for(let j=i+1;j<HANDS.length;j++){const a=HANDS[i][0],b=HANDS[j][0];referencePairs.push({a,b,...pairs(reference.filter(r=>r.package===a),reference.filter(r=>r.package===b))});}
 return {checkpoints:cps.length,fights:rows.length,timeouts:rows.filter(r=>r.timeout).length,preferredOwned:avail.filter(x=>x.preferredOwned).length,currentPreferred:cps.filter(c=>c.preferred.includes(c.current.weapon.subtype)).length,ownedSelectedPreferred:chosenOwned.filter(preferred).length/SC.length,referenceSelectedPreferred:chosenRef.filter(preferred).length/SC.length,current:stats(current),ownedSelected:stats(chosenOwned),referenceSelected:stats(chosenRef),currentVsOwned:pairs(current,chosenOwned),ownedPackages:group(owned),referencePackages:group(reference),referenceByScenario:Object.fromEntries(SC.map(sc=>[sc.id,group(reference.filter(r=>r.scenario===sc.id))])),referencePairs,referenceSelection:group(chosenRef),ownedSelection:group(chosenOwned),availability:avail};
}

const WEAPONS=['Sword','Two-Handed','Daggers','Bow','Staff','Wand','Mace'],round=x=>Number.isFinite(x)?+x.toFixed(2):null;
function traceSummary(trace,acc){
 let level=1;const cells={};
 const cell=(e,w)=>cells[e+'/'+w]??=( {level:e,weapon:w,drops:0,merchantOffers:0,merchantAffordable:0,merchantPositive:0,merchantBuys:0,forgeOffers:0,forgePositive:0,forgeCrafts:0,visiblePlans:0,aboveThreshold:0,equips:0});
 for(const t of trace){
  if(t.phase==='camp'&&t.kind==='beforeCamp')level=t.level;
  if(t.kind==='opportunities')for(const c of t.candidates||[]){const w=(c.subtypes||[c.subtype]).find(x=>WEAPONS.includes(x));if(!w)continue;const x=cell(level,w);x.visiblePlans++;if(Number.isFinite(c.gain)&&c.gain>=(c.minimum??5))x.aboveThreshold++;}
  if(!WEAPONS.includes(t.subtype)||t.slot!=='weapon')continue;
  const x=cell(level,t.subtype);
  if(t.phase==='merchant'&&t.kind==='offer'){x.merchantOffers++;if(t.affordable){x.merchantAffordable++;if(Number.isFinite(t.gain)&&t.gain>0)x.merchantPositive++;}}
  if(t.phase==='merchant'&&t.kind==='buy')x.merchantBuys++;
  if(t.phase==='forge'&&t.kind==='offer'){x.forgeOffers++;if(Number.isFinite(t.gain)&&t.gain>0)x.forgePositive++;}
  if(t.phase==='forge'&&t.kind==='craft')x.forgeCrafts++;
  if(t.kind==='equip'&&t.accepted)x.equips++;
 }
 for(const t of acc.attempts)for(const r of t.rooms||[])for(const item of r.loot||[])if(item.slot==='weapon'&&WEAPONS.includes(item.subtype))cell(t.level,item.subtype).drops++;
 return Object.values(cells);
}
function manifest(){
 const m=R.manifest();assert(IDS.every(id=>R.IDS.includes(id)));assert.equal(new Set(IDS).size,16);
 const seeds=Array.from({length:COUNT},(_,i)=>SEED+i*STEP);const previous=[[138300091,173,5],[138500093,179,20],[138510097,181,50],[138600137,193,10],[138610091,197,12],[138620131,199,16],[138630151,211,16],[138640151,223,12],[138650171,227,12],[138670193,229,50]];
 for(const [b,s,n] of previous)assert(seeds.every(x=>!Array.from({length:n},(_,i)=>b+i*s).includes(x)));
 return {baseline:BASE,commit:process.env.GITHUB_SHA||null,native:m.native,studyHash:crypto.createHash('sha256').update(fs.readFileSync(__filename)).digest('hex'),policyHash:crypto.createHash('sha256').update(fs.readFileSync(require.resolve('./v013-b32c-equipment-policy.cjs'))).digest('hex'),plannerHash:crypto.createHash('sha256').update(fs.readFileSync(require.resolve('./v013-build-planner.cjs'))).digest('hex'),config:R.CONFIG,ids:IDS,seeds,levels:LEVELS,hands:HANDS,scenarios:SC,accounts:IDS.length*COUNT};
}
function diagnosis(cps){
 const mismatches=cps.filter(c=>!c.preferred.includes(c.current.weapon.subtype)),detail=mismatches.map(c=>{
  const best=c.owned.filter(h=>c.preferred.includes(h.weapon.subtype)).sort((a,b)=>b.utility-a.utility)[0],r=c.reference.filter(h=>c.preferred.includes(h.weapon.subtype)).sort((a,b)=>b.utility-a.utility)[0];
  const row={id:c.id,seed:c.seed,level:c.level,current:c.current.package,preferred:c.preferred,bestOwned:best?.package||null,bestReference:r?.package||null,ownedGain:best?round(best.utility-c.current.utility):null,threshold:5};
  row.reason=!best?'no-visible-owned-package':best.utility<=c.current.utility?'lower-evaluated-utility':best.utility-c.current.utility<5?'below-switch-threshold':'above-switch-threshold';
  if(best){const a=c.rows.filter(x=>x.origin==='current'),b=c.rows.filter(x=>x.origin==='owned'&&x.package===best.package),p=pairs(a.map(x=>({...x,cpKey:'cp'})),b.map(x=>({...x,cpKey:'cp'})));row.paired=p;}
  return row;
 });
 const byReason=Object.fromEntries(['no-visible-owned-package','lower-evaluated-utility','below-switch-threshold','above-switch-threshold'].map(k=>[k,detail.filter(x=>x.reason===k).length]));
 const paired=detail.map(x=>x.paired).filter(Boolean);
 return {mismatches:mismatches.length,byReason,ownedPreferredPaired:Object.fromEntries(['n','aOnly','bOnly','unresolved','correct','incorrect'].map(k=>[k,sum(paired,x=>x[k])])),meanBothWinTimeDelta:round(mean(paired.filter(x=>Number.isFinite(x.bothWinTimeDelta)),x=>x.bothWinTimeDelta)),detail};
}
function compact(cps){
 const s=summarize(cps),d=diagnosis(cps);
 return {...s,diagnosis:d};
}
function shard(i,j){
 const id=IDS[i];assert(id&&Number.isInteger(j)&&j>=0&&j<3);
 const accounts=Array.from({length:4},(_,k)=>{const index=j*4+k;try{return {...studyAccount(id,index),index};}catch(e){return {id,index,seed:SEED+index*STEP,endLevel:null,snapshots:[],trace:[],timeouts:0,error:e.message,diagnostic:String(e.stack).slice(0,6000)};}});
 fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(OUT+'/shard-'+i+'-'+j+'.json.gz',zlib.gzipSync(JSON.stringify({manifest:manifest(),id,i,j,accounts})));
 console.log('B87A_SHARD='+JSON.stringify({id,j,accounts:accounts.length,checkpoints:sum(accounts,a=>a.snapshots.length),fights:sum(accounts,a=>sum(a.snapshots,c=>c.rows.length)),errors:accounts.filter(a=>a.error).map(a=>({seed:a.seed,error:a.error,diagnostic:a.diagnostic}))}));
}
function aggregate(recover=false){
 const m=manifest(),all=[],missing=[],invalid=[],originalManifest=recover?{...m,commit:'5e6ca3b9c42950ea81b255b893f44bfee6405d57',studyHash:crypto.createHash('sha256').update(execFileSync('git',['show','5e6ca3b9c42950ea81b255b893f44bfee6405d57:scripts/v013-b87a-weapon-dominance.cjs'])).digest('hex')}:m;
 const sourceDir=recover?'reports/b87a-original':OUT;
 for(const [i,id] of IDS.entries())for(let j=0;j<3;j++)try{
  const x=JSON.parse(zlib.gunzipSync(fs.readFileSync(sourceDir+'/shard-'+i+'-'+j+'.json.gz')));assert.deepEqual(x.manifest,originalManifest);assert.equal(x.id,id);assert.equal(x.i,i);assert.equal(x.j,j);assert.equal(x.accounts.length,4);for(const [k,a] of x.accounts.entries()){assert.equal(a.id,id);assert.equal(a.index,j*4+k);assert.equal(a.seed,m.seeds[a.index]);}all.push(...x.accounts);
 }catch(e){(e.code==='ENOENT'?missing:invalid).push({i,j,error:e.message});}
 const cps=all.flatMap(a=>a.snapshots),recovery=recover?recoverTimeouts(cps):null,rows=cps.flatMap(c=>c.rows),integrity={accounts:all.length,expected:m.accounts,missing,invalid,errors:all.filter(a=>a.error).length,naturalTimeouts:sum(all,a=>a.timeouts),controlledTimeouts:rows.filter(r=>r.timeout).length,checkpoints:cps.length,fights:rows.length};
 const clean=integrity.accounts===m.accounts&&!missing.length&&!invalid.length&&!integrity.errors&&!integrity.naturalTimeouts&&!integrity.controlledTimeouts;
 const trace=all.flatMap(a=>a.trace),flow=Object.fromEntries(Array.from({length:10},(_,i)=>[i+1,Object.fromEntries(WEAPONS.map(w=>{const rs=trace.filter(x=>x.level===i+1&&x.weapon===w);return [w,Object.fromEntries(['drops','merchantOffers','merchantAffordable','merchantPositive','merchantBuys','forgeOffers','forgePositive','forgeCrafts','visiblePlans','aboveThreshold','equips'].map(k=>[k,sum(rs,x=>x[k])]))];}))]));
 const levels=LEVELS.map(level=>({level,...compact(cps.filter(c=>c.level===level))})),profiles=IDS.flatMap(id=>LEVELS.map(level=>({id,level,...compact(cps.filter(c=>c.id===id&&c.level===level))})));
 const report={manifest:m,originalManifest:recover?originalManifest:undefined,recovery,integrity,clean,levels,profiles,flow,limitations:['Read-only natural checkpoints after Camp, not a census of all discarded gear. Visible owned packages use conservative final capacity, not a proven executable transaction order. Trace events are opportunities, not unique items; candidate traces may already be filtered by existing policy.','Native reference rolls same tier and rarity, one independent roll per checkpoint, not equal realized affixes or exact total hand budget. Sword/None is diagnostic, not equivalent to a two-hand package. Owned items compare real opportunity cost but may differ in rarity and tier.','Same talents, nonhand equipment, runes and encounter roster per checkpoint/scenario. Detached fights with fresh resources, no potions/contracts, no natural preparation. Outcomes conditional on reaching checkpoint. Utility estimates are not universal combat power.','Win rates may saturate under current easy difficulty; paired both-win time delta, survival, resource and secondary damage are diagnostic, not causal player choice. No policy or gameplay changes. No gems or economy mechanics.']};
 fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(OUT+'/summary.json',JSON.stringify(report,null,2));
 for(const p of profiles)console.log('B87A_PROFILE='+JSON.stringify({id:p.id,level:p.level,checkpoints:p.checkpoints,fights:p.fights,preferredOwned:p.preferredOwned,currentPreferred:p.currentPreferred,ownedSelectedPreferred:p.ownedSelectedPreferred,referenceSelectedPreferred:p.referenceSelectedPreferred,diagnosis:{...p.diagnosis,detail:undefined},current:p.current,ownedSelected:p.ownedSelected,referencePackages:p.referencePackages,referenceSelection:p.referenceSelection}));
 console.log('B87A_OVERVIEW='+JSON.stringify({integrity,clean,recovery:recovery?{...recovery,groups:recovery.groups.map(({attempts,...g})=>g)}:null,flow,levels:levels.map(({referencePairs,availability,diagnosis,...l})=>({...l,diagnosis:{...diagnosis,detail:undefined}}))}));if(!clean&&(!recover||integrity.accounts!==m.accounts||missing.length||invalid.length||integrity.errors||integrity.naturalTimeouts||recovery.errors.length))process.exitCode=1;
 if(recover&&!clean)console.log('::warning::Controlled encounters remain unresolved; balance acceptance is blocked, but the diagnostic completed.');
}
// Reuse immutable source artifacts. Extend only whole matched scenario groups
// with an original timeout; all other rows remain byte-for-byte unchanged.
function recoverTimeouts(cps){
 const originalTimeouts=sum(cps,c=>c.rows.filter(r=>r.timeout).length),groups=[],errors=[];
 for(const cp of cps){
  const affected=[...new Set(cp.rows.filter(r=>r.timeout).map(r=>r.scenario))];
  for(const name of affected){
   try{
    const si=SC.findIndex(x=>x.id===name),sc=SC[si];assert(sc);
    const old=cp.rows.filter(r=>r.scenario===name),hands=[cp.current,...cp.owned,...cp.reference];
    assert.equal(old.length,hands.length);
    let next=old,limit=13000,attempts=[];
    for(const cap of [26000,52000]){
     const observations=[];
     next=hands.map((h,i)=>{
      const trace=[];
      const audit={observe(r,tick,stage){
       if(tick!==0&&tick%1000!==0)return null;
       const actors=[...(r.enemies?.length?r.enemies:[r.enemy]),...(r.groupReserve||[])].filter(x=>x&&x.hp>0);
       trace.push({tick,stage,seconds:r.combatSeconds,heroHp:r.hp,heroMaxHp:r.maxhp,heroMp:r.mp,barrier:r.barrier,actors:actors.map(x=>({role:x.role,boss:!!x.boss,elite:!!x.miniboss,hp:x.hp,maxhp:x.maxhp,barrier:x.barrier||0})),damage:r.metrics?.damageDealt||0,damageTaken:r.metrics?.damageTaken||0,bossHealing:r.metrics?.bossHealing||0});
       return null;
      }};
      const r=cell(cp,h,sc,si,cap,audit);assert.equal(r.scenarioHash,old[i].scenarioHash);assert.equal(r.nonhands,old[i].nonhands);assert.equal(r.origin,old[i].origin);assert.equal(r.package,old[i].package);assert.equal(r.weaponId,old[i].weaponId);assert.equal(r.offhandId,old[i].offhandId);
      if(!old[i].timeout)assert.deepEqual(JSON.parse(JSON.stringify(r)),old[i],'Previously resolved row changed');
      if(old[i].timeout)observations.push({origin:h.origin,package:h.package,timeout:r.timeout,won:r.won,died:r.died,seconds:r.seconds,trace});
      return r;
     });
     limit=cap;attempts.push({cap,remaining:next.filter(r=>r.timeout).length,observations});
     if(!next.some(r=>r.timeout))break;
    }
    const key=r=>r.origin+'/'+r.package+'/'+r.weaponId+'/'+r.offhandId;
    const map=new Map(next.map(r=>[key(r),r]));assert.equal(map.size,next.length);
    cp.rows=cp.rows.map(r=>r.scenario===name?map.get(key(r)):r);assert(cp.rows.every(Boolean));
    const g={id:cp.id,seed:cp.seed,level:cp.level,scenario:name,originalTimeouts:old.filter(r=>r.timeout).length,remaining:next.filter(r=>r.timeout).length,limit,pairedRows:old.length,attempts};groups.push(g);
    console.log('B87A_RECOVERY_GROUP='+JSON.stringify({...g,attempts:attempts.map(a=>({cap:a.cap,remaining:a.remaining,observations:a.observations.map(({trace,...x})=>({...x,last:trace.at(-1),first:trace[0]}))}))}));
   }catch(e){errors.push({id:cp.id,seed:cp.seed,level:cp.level,scenario:name,error:e.message,stack:String(e.stack).slice(0,2500)});}
  }
 }
 const remaining=sum(cps,c=>c.rows.filter(r=>r.timeout).length);
 return {sourceRun:46399190784,sourceCommit:'5e6ca3b9c42950ea81b255b893f44bfee6405d57',originalTimeouts,remaining,recovered:originalTimeouts-remaining,groups,errors};
}
module.exports={IDS,HANDS,SC,LEVELS,COUNT,manifest,collect,cell,studyAccount,diagnosis,traceSummary,recoverTimeouts};
if(require.main===module){const [cmd,i,j]=process.argv.slice(2);if(cmd==='plan')console.log('B87A_PLAN='+JSON.stringify(manifest()));else if(cmd==='shard')shard(Number(i),Number(j));else if(cmd==='aggregate')aggregate();else if(cmd==='recover')aggregate(true);else throw Error('Unknown command');}
