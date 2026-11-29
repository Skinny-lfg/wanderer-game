'use strict';
// B8.6C first pass: real earned Camp snapshots; controlled detached routes.
// No XP reward, combat, loot or agent policy override.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const R=require('./v013-b82-natural-readiness.cjs'),D=require('./v013-b12d-clean-natural-rebaseline.cjs'),A=require('./v013-b12c1-advanced-agent-audit.cjs'),N=require('./v013-natural-progression.cjs'),S=require('./simulate-progression.cjs'),P=require('./v013-build-planner.cjs');
const T=globalThis.WandererAutomaticTalents,OUT='reports/b86c',BASE='d948f753417b4f1e05bdf9cbcd50aa47696a0aef';
const IDS=['smart-blood-sword','smart-fury-daggers','smart-fury-bow','smart-decay-outbreak','smart-arcane-fire-pure','smart-aegis-radiance','smart-decay-arcane-aegis','pure-aegis'];
const SEEDS=Array.from({length:12},(_,i)=>138640151+223*i),FRONTIERS=[5,10],RISKS=[0,1],OVERHEAD=[0,15,30],CONFIG={...R.CONFIG};
const targets=e=>e===5?[1,3,5]:[1,5,8,10];
const plain=x=>JSON.parse(JSON.stringify(x)),hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex'),sum=(a,f)=>a.reduce((n,x)=>n+f(x),0),mean=(a,f)=>{const v=a.map(f).filter(Number.isFinite);return v.length?+(sum(v,x=>x)/v.length).toFixed(2):null;},pct=(n,d)=>d?+(100*n/d).toFixed(2):null;
function manifest(){
 const m=R.manifest();assert.equal(T.XP_CURVE,'b86a-c');assert.equal(T.pointCost(0),60);assert.equal(T.MAX_POINTS,100);assert(IDS.every(id=>R.IDS.includes(id)));assert.equal(new Set(SEEDS).size,12);
 const prior=[[138300091,173,5],[138500093,179,20],[138510097,181,50],[138600137,193,10],[138610091,197,12],[138620131,199,16],[138630151,211,16]];
 for(const [base,step,n] of prior)assert(SEEDS.every(seed=>!Array.from({length:n},(_,i)=>base+i*step).includes(seed)));
 return {base:BASE,commit:process.env.GITHUB_SHA||null,native:m.native,xpCurve:T.XP_CURVE,plannerHash:crypto.createHash('sha256').update(fs.readFileSync(require.resolve('./v013-build-planner.cjs'))).digest('hex'),profiles:IDS,seeds:SEEDS,frontiers:FRONTIERS,risks:RISKS,overheadSecondsPerRoute:OVERHEAD,config:CONFIG,expectedAccounts:IDS.length*SEEDS.length,maxReplayRoutes:IDS.length*SEEDS.length*RISKS.length*(targets(5).length+targets(10).length),method:'earned snapshot / detached native shortest route, no potions/boons/contracts, no live rewards or gear changes'};
}
function capture({a,level}){
 const s=a.state();assert.equal(a.controller().state.unlocked,level);assert(a.talents.valid(s.automaticTalents));
 return plain({level,unlocked:level,equip:s.equip,automaticTalents:s.automaticTalents,runes:s.runes,runeSlots:s.runeSlots});
}
function runReplay(cp,id,seed,level,risk){
 const p=R.profile(id),before=hash(cp),build={id,weapon:cp.equip.weapon.subtype,families:p.families};
 assert(cp.level>=level&&cp.unlocked>=cp.level&&T.valid(cp.automaticTalents));
 const r=S.dungeon(level,build,seed,{...S.DEFAULTS,mode:'dungeon',points:T.earned(cp.automaticTalents),earnedCheckpoint:cp,stageB86cReplay:true,lockScenarioStreams:true,boons:'none',contracts:'none',runes:false,tickLimit:CONFIG.tickLimit,targetPolicy:'mechanics'},risk);
 assert.equal(hash(cp),before,'Replay changed captured account');
 assert.equal(r.sourceFrontier,cp.level);assert.equal(r.sourceXp,cp.automaticTalents.xp);assert.equal(r.pointsBudget,T.earned(cp.automaticTalents));assert.equal(r.pointsSpent,cp.automaticTalents.nodes.length);
 assert(Number.isSafeInteger(r.talentXpNet)&&r.talentXpNet>=0);assert.equal(sum(r.xpLedger,x=>x.xp),r.talentXpNet,'native room award ledger');
 return {...r,frontier:cp.level,checkpointHash:before,accountSeed:seed,id};
}
function account(id,index,config=CONFIG,frontiers=FRONTIERS){
 const seed=SEEDS[index],p=R.profile(id),snapshots={},replays=[],issues=[];
 try{
  const a=N.simulateAccount(seed,id,{...N.DEFAULTS,...config},{researchProfiles:{[id]:p},decisionModel:'adaptive',equipEarnedRunes:true,onCamp:({a,level,attempt})=>{
   if(frontiers.includes(level)&&attempt===1)snapshots[level]=capture({a,level});
   return {legal:a.talents.valid(a.state().automaticTalents),stats:a.baseStats()};
  }});
  assert.equal(a.startXp,0);assert(a.initialGear.items.every(x=>x.startingGear));
  issues.push(...A.audit(id,[a]).issues);
  for(const t of a.attempts)for(const message of D.compatibilityIssues(t,p))issues.push({level:t.level,attempt:t.attempt,message});
  for(const cp of Object.values(snapshots)){
   const levels=cp.level===5||cp.level===10?targets(cp.level):[1,cp.level];
   let fingerprint=null;
   for(const risk of RISKS)for(const level of levels){
    try{const r=runReplay(cp,id,seed,level,risk);if(fingerprint===null)fingerprint=r.gearFingerprint;assert.equal(r.gearFingerprint,fingerprint,'replay changed earned equipment');replays.push(r);}
    catch(e){replays.push({id,accountSeed:seed,frontier:cp.level,level,risk,error:e.message,diagnostic:String(e.stack).slice(0,3000)});}
   }
  }
  return {id,index,seed,endLevel:a.endLevel,stopReason:a.stopReason,natural:{attempts:a.attempts.length,errors:a.attempts.filter(t=>t.error||t.status==='error').map(t=>({level:t.level,error:t.error||t.status,diagnostic:t.diagnostic})),timeouts:a.attempts.flatMap(t=>t.rooms||[]).filter(r=>r.timedOut).length},snapshots,replays,issues};
 }catch(e){return {id,index,seed,endLevel:null,natural:{attempts:0,errors:[{error:e.message,diagnostic:String(e.stack).slice(0,6000)}],timeouts:0},snapshots,replays,issues};}
}
const usable=r=>!r.error&&!r.timedOut&&Number.isFinite(r.seconds)&&r.seconds>0;
function rate(rs,extra=0){const seconds=sum(rs,r=>r.seconds+extra);return seconds?+(60*sum(rs,r=>r.talentXpNet)/seconds).toFixed(2):null;}
function rewardSummary(rows){
 const ledger=rows.flatMap(r=>(r.xpLedger||[]).map(x=>({...x,level:r.level,frontier:r.frontier,risk:r.risk,id:r.id,seed:r.accountSeed})));
 const category=x=>x.kind==='combat'?'normal-'+(x.totalMobCount===1?'1':x.totalMobCount<=4?'2–4':x.totalMobCount<=9?'5–9':x.totalMobCount<=17?'10–17':'18–22'):x.kind;
 return Object.fromEntries([...new Set(ledger.map(category))].sort().map(k=>{const rs=ledger.filter(x=>category(x)===k),secs=sum(rs,r=>r.seconds),xp=sum(rs,r=>r.xp);return [k,{attempts:rs.length,won:rs.filter(r=>r.won).length,paid:rs.filter(r=>r.xp>0).length,xp,seconds:+secs.toFixed(2),meanXpPaid:mean(rs.filter(r=>r.xp>0),r=>r.xp),xpPerCombatMinute:secs?+(60*xp/secs).toFixed(2):null}];}));
}
function summarize(as){
 const all=as.flatMap(a=>a.replays),good=all.filter(usable),cells=[],pairs=[];
 for(const frontier of FRONTIERS)for(const risk of RISKS){
  for(const level of targets(frontier)){
   const rs=good.filter(r=>r.frontier===frontier&&r.risk===risk&&r.level===level);
   cells.push({frontier,level,risk,routes:rs.length,clears:rs.filter(r=>r.won).length,clearPct:pct(rs.filter(r=>r.won).length,rs.length),meanXp:mean(rs,r=>r.talentXpNet),meanCombatSeconds:mean(rs,r=>r.seconds),rates:Object.fromEntries(OVERHEAD.map(n=>[n,rate(rs,n)])),encounters:rewardSummary(rs)});
  }
  const lookup=new Map(good.filter(r=>r.frontier===frontier&&r.risk===risk&&r.level===frontier).map(r=>[r.id+'/'+r.accountSeed,r]));
  for(const level of targets(frontier).filter(e=>e<frontier)){
   const matched=good.filter(r=>r.frontier===frontier&&r.risk===risk&&r.level===level&&lookup.has(r.id+'/'+r.accountSeed)).map(r=>[r,lookup.get(r.id+'/'+r.accountSeed)]);
   pairs.push({frontier,risk,level,pairs:matched.length,byOverhead:Object.fromEntries(OVERHEAD.map(n=>{const v=r=>60*r.talentXpNet/(r.seconds+n),farm=matched.map(([a,b])=>v(a)>v(b)),low=matched.map(x=>x[0]),high=matched.map(x=>x[1]);return [n,{lowerMoreEfficient:farm.filter(Boolean).length,lowerMoreEfficientPct:pct(farm.filter(Boolean).length,matched.length),lowerRate:rate(low,n),frontierRate:rate(high,n),meanPairedDelta:mean(matched,([a,b])=>v(a)-v(b))}];}))});
  }
 }
 return {accounts:as.length,captured:Object.fromEntries(FRONTIERS.map(e=>[e,as.filter(a=>a.snapshots[e]).length])),routes:all.length,errors:all.filter(r=>r.error).length,timeouts:all.filter(r=>r.timedOut).length,zeroTime:all.filter(r=>!r.error&&!r.timedOut&&!(r.seconds>0)).length,cells,pairs};
}
function shard(i){const id=IDS[i];assert(id);const accounts=SEEDS.map((_,k)=>account(id,k));fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,'profile-'+i+'.json.gz'),zlib.gzipSync(JSON.stringify({manifest:manifest(),id,i,accounts})));console.log('B86C_PROFILE='+JSON.stringify({id,...summarize(accounts)}));}
function aggregate(){
 const m=manifest(),all=[],missing=[],invalid=[];
 for(const [i,id] of IDS.entries())try{const x=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(OUT,'profile-'+i+'.json.gz'))));assert.deepEqual(x.manifest,m);assert.equal(x.id,id);assert.equal(x.accounts.length,SEEDS.length);x.accounts.forEach((a,k)=>{assert.equal(a.seed,SEEDS[k]);assert.equal(a.id,id);assert.equal(a.index,k);for(const cp of Object.values(a.snapshots)){assert.equal(a.replays.filter(r=>r.frontier===cp.level).length,RISKS.length*targets(cp.level).length);}});all.push(...x.accounts);}catch(e){(e.code==='ENOENT'?missing:invalid).push({i,error:e.message});}
 const result=summarize(all),integrity={accounts:all.length,expected:m.expectedAccounts,missing,invalid,naturalErrors:sum(all,a=>a.natural.errors.length),naturalTimeouts:sum(all,a=>a.natural.timeouts),issues:sum(all,a=>a.issues.length),routeErrors:result.errors,routeTimeouts:result.timeouts,zeroTime:result.zeroTime,expectedCapturedRoutes:sum(all,a=>sum(Object.values(a.snapshots),cp=>RISKS.length*targets(cp.level).length)),routes:result.routes};
 const clean=integrity.accounts===m.expectedAccounts&&!missing.length&&!invalid.length&&!integrity.naturalErrors&&!integrity.naturalTimeouts&&!integrity.issues&&!integrity.routeErrors&&!integrity.routeTimeouts&&!integrity.zeroTime&&integrity.routes===integrity.expectedCapturedRoutes;
 const report={manifest:m,integrity,clean,...result,profiles:IDS.map(id=>({id,...summarize(all.filter(a=>a.id===id))})),notes:['Matched gear, talents and runes captured at naturally reached Camp E5/E10. Lower-E trials are detached controlled routes, not another earned campaign or changes to native accounts.','Same starting XP/equipment/runes, fresh native map at target level, risk 0/1, shortest route, no potions/optional boons/contracts. No claim of identical enemies across difficulty levels.','XP retained on actual native commitments including events and any later failed route. Combat-time denominator excludes noncombat; 15/30s per route are sensitivity assumptions, not measured player overhead.','Encounter category rates mix actual encounters and survivor/route selection. Report missing checkpoints and errors; not proof of optimal human farming, no high-E results.','No reward coefficient candidate selected before observing baseline.']};
 fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,'summary.json'),JSON.stringify(report,null,2));console.log('B86C_OVERVIEW='+JSON.stringify({integrity,clean,captured:result.captured,routes:result.routes,pairs:result.pairs,cells:result.cells}));if(!clean)process.exitCode=1;
}
module.exports={IDS,SEEDS,CONFIG,manifest,capture,runReplay,account,summarize};
if(require.main===module){const [cmd,i]=process.argv.slice(2);if(cmd==='plan')console.log('B86C_PLAN='+JSON.stringify(manifest()));else if(cmd==='shard')shard(Number(i));else if(cmd==='aggregate')aggregate();else throw Error('Unknown command');}
