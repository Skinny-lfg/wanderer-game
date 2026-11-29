'use strict';
// B8.6C.1: only test-only native VM reward overrides; A remains exact C.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const R=require('./v013-b82-natural-readiness.cjs'),D=require('./v013-b12d-clean-natural-rebaseline.cjs'),A=require('./v013-b12c1-advanced-agent-audit.cjs'),N=require('./v013-natural-progression.cjs'),S=require('./simulate-progression.cjs'),C=require('./v013-b86c-encounter-rewards.cjs');
const T=globalThis.WandererAutomaticTalents,OUT='reports/b86c1',BASE='daf45586d69ea2cb5c06a2e5736bebf8617910d9',IDS=[...C.IDS],ARMS=['A','M1','M2','M3'],SEEDS=Array.from({length:12},(_,i)=>138650171+227*i),CONFIG={...R.CONFIG},FRONTIERS=[5,10],RISKS=[0,1],PENALTIES=['none','soft','strong'];
const E='online/v012-expedition-runtime.js',P='online/v012-persistence-runtime.js',targets=e=>e===5?[1,3,5]:[1,5,8,10];
const plain=x=>JSON.parse(JSON.stringify(x)),sha=s=>crypto.createHash('sha256').update(s).digest('hex'),hash=x=>sha(JSON.stringify(x)),sum=(a,f)=>a.reduce((n,x)=>n+f(x),0),mean=(a,f)=>{const v=a.map(f).filter(Number.isFinite);return v.length?+(sum(v,x=>x)/v.length).toFixed(2):null;},pct=(n,d)=>d?+(100*n/d).toFixed(2):null;
function replace(s,a,b){assert.equal(s.split(a).length,2,'Source contract '+a.slice(0,120));return s.replace(a,b);}
function baseXP(arm,roster,{boss=false,elite=false,event=false,totalMobCount=1}={}){
 assert(ARMS.includes(arm));
 if(event)return 15;
 if(arm==='A')return boss?45:elite?30:20*(totalMobCount>=18?1.3:totalMobCount>=10?1.2:totalMobCount>1?1.1:1);
 assert(roster&&['principal','minion','elite','boss'].every(k=>Number.isSafeInteger(roster[k])&&roster[k]>=0),'Missing/invalid original roster');
 return 20*roster.principal+Number(arm.slice(1))*roster.minion+30*roster.elite+45*roster.boss;
}
function penalty(mode,e,frontier){
 assert(PENALTIES.includes(mode));assert(Number.isSafeInteger(e)&&e>=1&&Number.isSafeInteger(frontier)&&frontier>=e);
 if(mode==='none')return 1;
 const ratio=Math.min(1,e/(.8*frontier));
 return mode==='soft'?Math.max(.25,ratio):Math.max(.2,Math.pow(ratio,1.5));
}
function xp(base,expedition,wisdom=false,factor=1){return Math.round(base*T.expeditionMultiplier(expedition)*(wisdom?1.25:1)*factor);}
function overrides(arm){
 assert(ARMS.includes(arm));
 let e=fs.readFileSync(E,'utf8'),p=fs.readFileSync(P,'utf8');
 // Record pre-summon roster after all native planned escorts, before any
 // replacement/despawn. Source snapshot, not count of currently visible actors.
 e=replace(e,' r.initialMobCount=group.length;r.totalMobCount=group.length;',` // B86C1_RESEARCH: original native actors, including reserves and escorts.
 r.b86c1Roster={principal:0,minion:0,elite:0,boss:0};delete r.b86c1Receipt;
 for(const actor of group){const key=actor.boss?'boss':actor.miniboss?'elite':actor.role==='minion'?'minion':'principal';r.b86c1Roster[key]++;}
 r.initialMobCount=group.length;r.totalMobCount=group.length;`);
 const line=p.split('\n').find(l=>l.includes('amount=root.WandererAutomaticTalents.encounterXP('));assert(line);
 // A uses the original exact API; candidates only change award amount.
 p=replace(p,line,`  // B86C1_RESEARCH: no partial award, no resource changes.
  const run=ports.state.run,enemy=run?.enemy,expedition=Math.max(1,ports.phase1Controller.state.expedition),wisdom=!!ports.phase6Run?.effects.wisdom,roster=run?.b86c1Roster;
  const originalCount=run?.totalMobCount||1;
  const kind={boss:!!enemy?.boss,elite:!!enemy?.miniboss,event:!run,totalMobCount:originalCount};
  const base=(${baseXP.toString().replace(" assert(ARMS.includes(arm));","").replace(" assert(roster&&['principal','minion','elite','boss'].every(k=>Number.isSafeInteger(roster[k])&&roster[k]>=0),'Missing/invalid original roster');"," if(!roster||!['principal','minion','elite','boss'].every(k=>Number.isSafeInteger(roster[k])&&roster[k]>=0))throw Error('Missing/invalid original roster');")})(${JSON.stringify(arm)},roster,kind);
  const amount=${arm==='A'?"root.WandererAutomaticTalents.encounterXP({expedition,...kind,wisdom})":"Math.round(base*root.WandererAutomaticTalents.expeditionMultiplier(expedition)*(wisdom?1.25:1))"};
  if(run)run.b86c1Receipt={base,expedition,wisdom,amount};
 `);
 return {[E]:e,[P]:p};
}
function manifest(){
 const m=R.manifest();assert.equal(T.XP_CURVE,'b86a-c');assert.equal(IDS.length,8);assert.equal(new Set(SEEDS).size,12);
 const prior=[[138300091,173,5],[138500093,179,20],[138510097,181,50],[138600137,193,10],[138610091,197,12],[138620131,199,16],[138630151,211,16],[138640151,223,12]];
 for(const [b,s,n] of prior)assert(SEEDS.every(seed=>!Array.from({length:n},(_,i)=>b+i*s).includes(seed)));
 return {base:BASE,commit:process.env.GITHUB_SHA||null,native:m.native,xpCurve:T.XP_CURVE,plannerHash:sha(fs.readFileSync(require.resolve('./v013-build-planner.cjs'),'utf8')),profiles:IDS,seeds:SEEDS,arms:ARMS,frontiers:FRONTIERS,risks:RISKS,penalties:PENALTIES,config:CONFIG,expectedAccounts:IDS.length*SEEDS.length*ARMS.length,maxReplayRoutes:IDS.length*SEEDS.length*ARMS.length*RISKS.length*(targets(5).length+targets(10).length),patchHashes:Object.fromEntries(ARMS.map(arm=>[arm,Object.fromEntries(Object.entries(overrides(arm)).map(([p,s])=>[p,sha(s)]))]))};
}
function moduleCheck(patch,entries){
 assert.deepEqual(entries.filter(x=>x.overridden&&x.file!=='index.html').map(x=>x.file).sort(),Object.keys(patch).sort());for(const [f,s] of Object.entries(patch)){const x=entries.find(x=>x.file===f);assert(x&&x.overridden);assert.equal(x.sha256,sha(s));}
}
function verifyLedger(r,arm){
 assert.equal(sum(r.xpLedger,x=>x.xp),r.talentXpNet);
 for(const x of r.xpLedger){
  assert(Number.isSafeInteger(x.xp)&&x.xp>=0);
  if(!['combat','elite','boss'].includes(x.kind)){assert(!x.xp||x.kind==='event');continue;}
  assert(x.roster,'No original roster in replay');
  const n=sum(Object.values(x.roster),v=>v);assert.equal(n,x.totalMobCount);
  if(!x.won){assert.equal(x.xp,0);continue;}
  assert(x.receipt,'No committed reward receipt');
  assert.equal(x.receipt.expedition,r.level);assert.equal(x.receipt.amount,x.xp);
  const b=baseXP(arm,x.roster,{boss:x.kind==='boss',elite:x.kind==='elite',totalMobCount:n});
  assert.equal(x.receipt.base,b);assert.equal(x.xp,xp(b,r.level,x.receipt.wisdom));
 }
}
function replay(cp,id,seed,level,risk,arm,patch=overrides(arm)){
 const p=R.profile(id),before=hash(cp),build={id,weapon:cp.equip.weapon.subtype,families:p.families};assert(cp.level>=level&&cp.unlocked>=cp.level&&T.valid(cp.automaticTalents));
 let recorded=false;
 const r=S.dungeon(level,build,seed,{...S.DEFAULTS,mode:'dungeon',points:T.earned(cp.automaticTalents),earnedCheckpoint:cp,stageB86cReplay:true,stageB86c1RewardSources:patch,lockScenarioStreams:true,boons:'none',contracts:'none',runes:false,tickLimit:CONFIG.tickLimit,targetPolicy:'mechanics',recordModules:es=>{moduleCheck(patch,es);recorded=true;}},risk);
 assert(recorded);assert.equal(hash(cp),before);assert.equal(r.sourceFrontier,cp.level);assert.equal(r.sourceXp,cp.automaticTalents.xp);assert.equal(r.pointsBudget,T.earned(cp.automaticTalents));assert.equal(r.pointsSpent,cp.automaticTalents.nodes.length);
 verifyLedger(r,arm);
 return {...r,frontier:cp.level,checkpointHash:before,accountSeed:seed,id,arm};
}
function account(id,arm,index,config=CONFIG,frontiers=FRONTIERS,doReplay=true){
 const seed=SEEDS[index],p=R.profile(id),patch=overrides(arm),snapshots={},replays=[],issues=[];let recorded=false;
 try{
  const a=N.simulateAccount(seed,id,{...N.DEFAULTS,...config},{researchProfiles:{[id]:p},decisionModel:'adaptive',equipEarnedRunes:true,moduleOverrides:patch,recordModules:es=>{moduleCheck(patch,es);recorded=true;},onCamp:({a,level,attempt})=>{
   if(frontiers.includes(level)&&attempt===1)snapshots[level]=C.capture({a,level});
   return {legal:a.talents.valid(a.state().automaticTalents),stats:a.baseStats()};
  }});
  assert(recorded);assert.equal(a.startXp,0);assert(a.initialGear.items.every(x=>x.startingGear));issues.push(...A.audit(id,[a]).issues);
  for(const t of a.attempts)for(const message of D.compatibilityIssues(t,p))issues.push({level:t.level,attempt:t.attempt,message});
  if(doReplay)for(const cp of Object.values(snapshots)){
   const levels=cp.level===5||cp.level===10?targets(cp.level):[1,cp.level];let fingerprint=null;
   for(const risk of RISKS)for(const level of levels)try{const r=replay(cp,id,seed,level,risk,arm,patch);if(fingerprint===null)fingerprint=r.gearFingerprint;assert.equal(r.gearFingerprint,fingerprint);replays.push(r);}catch(e){replays.push({id,arm,accountSeed:seed,frontier:cp.level,level,risk,error:e.message,diagnostic:String(e.stack).slice(0,3000)});}
  }
  const natural={attempts:a.attempts,errors:a.attempts.filter(t=>t.error||t.status==='error').map(t=>({level:t.level,error:t.error||t.status,diagnostic:t.diagnostic})),timeouts:a.attempts.flatMap(t=>t.rooms||[]).filter(r=>r.timedOut).length};
  return {id,arm,index,seed,endLevel:a.endLevel,stopReason:a.stopReason,natural,snapshots,replays,issues};
 }catch(e){return {id,arm,index,seed,endLevel:null,natural:{attempts:[],errors:[{error:e.message,diagnostic:String(e.stack).slice(0,6000)}],timeouts:0},snapshots,replays,issues};}
}
function adjusted(r,mode){
 if(r.error||!r.xpLedger)return r;
 const factor=penalty(mode,r.level,r.frontier),ledger=r.xpLedger.map(x=>{
  if(x.xp===0)return x;
  if(x.receipt)return {...x,xp:xp(x.receipt.base,r.level,x.receipt.wisdom,factor)};
  assert.equal(x.kind,'event');const plainXp=xp(15,r.level),wise=xp(15,r.level,true);assert(x.xp===plainXp||x.xp===wise,'Unknown event award');
  return {...x,xp:xp(15,r.level,x.xp===wise&&wise!==plainXp,factor)};
 });
 const total=sum(ledger,x=>x.xp);if(mode==='none')assert.equal(total,r.talentXpNet);
 return {...r,xpLedger:ledger,talentXpNet:total};
}
const usable=t=>t.before&&t.after&&!t.error&&t.status!=='error';
function naturalSummary(as){
 const levels=[];
 for(let e=1;e<=10;e++){
  const rows=as.flatMap(a=>a.natural.attempts.filter(t=>t.level===e&&usable(t))),entered=as.map(a=>a.natural.attempts.find(t=>t.level===e&&usable(t))).filter(Boolean),fights=rows.flatMap(t=>t.rooms||[]);
  const categories=Object.fromEntries(['combat','elite','boss'].map(k=>{const f=fights.filter(r=>r.kind===k||r.roomType===k);return [k,{attempts:f.length,won:f.filter(r=>r.won).length,winPct:pct(f.filter(r=>r.won).length,f.length)}];}));
  levels.push({level:e,entered:entered.length,cleared:as.filter(a=>a.endLevel>e).length,entryXP:mean(entered,t=>t.before.xp),entryPoints:mean(entered,t=>t.before.earned),entrySpent:mean(entered,t=>t.before.spent),meanAttemptXP:mean(rows,t=>t.after.xp-t.before.xp),attempts:rows.length,categories});
 }
 return {accounts:as.length,clearedE10:as.filter(a=>a.endLevel>10).length,levels};
}
function summary(as){
 const raw=C.summarize(as),anti=Object.fromEntries(PENALTIES.map(mode=>{const x=C.summarize(as.map(a=>({...a,replays:a.replays.map(r=>adjusted(r,mode))})));return [mode,{cells:x.cells,pairs:x.pairs}];}));
 return {natural:naturalSummary(as),replays:{captured:raw.captured,routes:raw.routes,errors:raw.errors,timeouts:raw.timeouts,zeroTime:raw.zeroTime},anti};
}
function shard(i,j){const id=IDS[i],arm=ARMS[j];assert(id&&arm);const accounts=SEEDS.map((_,k)=>account(id,arm,k));fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,'shard-'+i+'-'+j+'.json.gz'),zlib.gzipSync(JSON.stringify({manifest:manifest(),id,arm,i,j,accounts})));console.log('B86C1_SHARD='+JSON.stringify({id,arm,natural:naturalSummary(accounts),routes:sum(accounts,a=>a.replays.length),errors:accounts.flatMap(a=>a.natural.errors.concat(a.replays.filter(r=>r.error))).map(r=>({error:r.error,diagnostic:r.diagnostic})).slice(0,5)}));}
function paired(as,bs){
 const lookup=new Map(bs.map(a=>[a.id+'/'+a.seed,a]));
 const rows=as.map(a=>[a,lookup.get(a.id+'/'+a.seed)]);assert(rows.every(r=>r[1]));let rng=138650171;const rnd=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296;};
 return Object.fromEntries([1,5,10].map(e=>{const blocks=SEEDS.map(seed=>rows.filter(([a])=>a.seed===seed).map(([a,b])=>Number(b.endLevel>e)-Number(a.endLevel>e))),ds=blocks.flat(),draws=[];for(let i=0;i<2000;i++){const vals=Array.from({length:blocks.length},()=>blocks[Math.floor(rnd()*blocks.length)]).flat();draws.push(100*sum(vals,x=>x)/vals.length);}draws.sort((a,b)=>a-b);return [e,{pairs:ds.length,deltaPP:+(100*sum(ds,x=>x)/ds.length).toFixed(2),clusterCI95:[+draws[50].toFixed(2),+draws[1950].toFixed(2)]}];}));
}
function aggregate(){
 const m=manifest(),all=[],missing=[],invalid=[];
 for(const [i,id] of IDS.entries())for(const [j,arm] of ARMS.entries())try{const x=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(OUT,'shard-'+i+'-'+j+'.json.gz'))));assert.deepEqual(x.manifest,m);assert.equal(x.id,id);assert.equal(x.arm,arm);assert.equal(x.accounts.length,SEEDS.length);x.accounts.forEach((a,k)=>{assert.equal(a.id,id);assert.equal(a.arm,arm);assert.equal(a.seed,SEEDS[k]);assert.equal(a.index,k);for(const cp of Object.values(a.snapshots))assert.equal(a.replays.filter(r=>r.frontier===cp.level).length,RISKS.length*targets(cp.level).length);});all.push(...x.accounts);}catch(e){(e.code==='ENOENT'?missing:invalid).push({i,j,error:e.message});}
 const integrity={accounts:all.length,expected:m.expectedAccounts,missing,invalid,naturalErrors:sum(all,a=>a.natural.errors.length),naturalTimeouts:sum(all,a=>a.natural.timeouts),issues:sum(all,a=>a.issues.length),routeErrors:sum(all,a=>a.replays.filter(r=>r.error).length),routeTimeouts:sum(all,a=>a.replays.filter(r=>r.timedOut).length),zeroTime:sum(all,a=>a.replays.filter(r=>!r.error&&!r.timedOut&&!(r.seconds>0)).length),routes:sum(all,a=>a.replays.length),expectedRoutes:sum(all,a=>sum(Object.values(a.snapshots),cp=>RISKS.length*targets(cp.level).length))};
 const clean=integrity.accounts===m.expectedAccounts&&!missing.length&&!invalid.length&&!integrity.naturalErrors&&!integrity.naturalTimeouts&&!integrity.issues&&!integrity.routeErrors&&!integrity.routeTimeouts&&!integrity.zeroTime&&integrity.routes===integrity.expectedRoutes;
 const reports=Object.fromEntries(ARMS.map(arm=>{const as=all.filter(a=>a.arm===arm);return [arm,{...summary(as),profiles:IDS.map(id=>({id,...summary(as.filter(a=>a.id===id))}))}];}));
 const comparison=clean?Object.fromEntries(ARMS.slice(1).map(arm=>[arm,paired(all.filter(a=>a.arm==='A'),all.filter(a=>a.arm===arm))])):null;
 const result={manifest:m,integrity,clean,reports,comparison,notes:['Native candidate XP awards only, with initial roster snapshot; original escorts and reserves paid, later summons excluded, XP committed only on room clear.','A instrumented but unchanged formula; per-arm natural paths may diverge due to earned talents. Penalties are post-hoc exact room-ledger counterfactuals within the SAME replay, not native penalty integration or natural behavioral reruns.','No economy or combat coefficient changes. Same earned hero within each frontier replay; gear, talents and runes frozen. Shortest routes, no optional boons/contracts/potions. 0/15/30s per-route overhead sensitivity.','No anti-farming penalty at frontier or within 20% relative gap. Soft floor .25, strong .20; base rewards and Wisdom multiplied before one rounding. No high-E behavioral validation.','Exploratory 12 shared seed blocks; progression and anti-farming guardrails evaluated before selecting candidates.']};
 fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,'summary.json'),JSON.stringify(result,null,2));for(const [arm,r] of Object.entries(reports)){console.log('B86C1_RESULT='+JSON.stringify({arm,natural:r.natural,replays:r.replays,anti:Object.fromEntries(Object.entries(r.anti).map(([mode,v])=>[mode,{pairs:v.pairs,cells:v.cells.map(c=>({frontier:c.frontier,level:c.level,risk:c.risk,routes:c.routes,clearPct:c.clearPct,meanXp:c.meanXp,rates:c.rates,...(mode==='none'&&c.level===c.frontier?{encounters:c.encounters}:{})}))}]))}));for(const p of r.profiles)console.log('B86C1_PROFILE='+JSON.stringify({arm,id:p.id,natural:p.natural,replays:p.replays,anti:Object.fromEntries(Object.entries(p.anti).map(([mode,v])=>[mode,v.pairs]))}));}
 console.log('B86C1_OVERVIEW='+JSON.stringify({integrity,clean,comparison}));if(!clean)process.exitCode=1;
}
module.exports={IDS,ARMS,SEEDS,CONFIG,baseXP,penalty,xp,overrides,manifest,account,replay,verifyLedger,adjusted};
if(require.main===module){const [cmd,i,j]=process.argv.slice(2);if(cmd==='plan')console.log('B86C1_PLAN='+JSON.stringify(manifest()));else if(cmd==='shard')shard(Number(i),Number(j));else if(cmd==='aggregate')aggregate();else throw Error('Unknown command');}
