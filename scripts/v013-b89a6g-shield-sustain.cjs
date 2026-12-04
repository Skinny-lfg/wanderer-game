'use strict';
// Research-only VM module overrides. Native source files and gameplay remain unchanged.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const S=require('./simulate-progression.cjs'),G=require('./v013-global-e10.cjs'),P=require('./v013-b89a6f-scaler.cjs'),{T}=require('../tests/v013-current-talent-helper.cjs'),{observer}=require('./v013-b23b-stalemate.cjs');
const ROOT=path.resolve(__dirname,'..'),BASE='8353daf958984426148463eff6afc1f8508e6d6e',OUT=path.resolve(process.env.B89A6G_OUT||'reports/b89a6g');
const WARD='online/v013-enemy-abilities.js',BUILD='combat/v012-buildcraft.js',RUNTIME='combat/v012-combat-runtime.js';
const read=f=>fs.readFileSync(path.join(ROOT,f),'utf8'),sha=s=>crypto.createHash('sha256').update(s).digest('hex'),hash=x=>sha(JSON.stringify(x));
function replace(s,a,b){assert.equal(s.split(a).length,2,'Anchor drift '+a);return s.replace(a,()=>b);}
const nativeWard=read(WARD),nativeBuild=read(BUILD),runtimeHash=sha(read(RUNTIME));
const arms=[
 {id:'native',solo:1,all:1,renewal:1},
 {id:'solo-75',solo:.75,all:1,renewal:1},
 {id:'solo-50',solo:.5,all:1,renewal:1},
 {id:'solo-off-diagnostic',solo:0,all:1,renewal:1},
 {id:'renewal-50',solo:1,all:1,renewal:.5},
 {id:'solo-renewal-50',solo:.5,all:1,renewal:.5},
 {id:'all-ward-50',solo:1,all:.5,renewal:1}
];
function overrides(v){
 const o={};
 if(v.solo!==1||v.all!==1)o[WARD]=replace(nativeWard,'const cap=Math.max(1,Math.round(target.maxhp*definition.power));','const researchSolo=target===enemy&&actors.length===1&&!(run.groupReserve||[]).some(e=>e&&e.hp>0);const researchLeader=run.encounterLeader||run.enemy;const researchFactor=researchLeader?.boss||researchLeader?.miniboss?1:'+v.all+'*(researchSolo?'+v.solo+':1);const cap=researchFactor===0?0:Math.max(1,Math.round(target.maxhp*definition.power*researchFactor));');
 if(v.renewal!==1)o[BUILD]=replace(nativeBuild,"heal(b,c,c.player.maxhp*values('renewal',rank(b,'renewal')).heal);","heal(b,c,c.player.maxhp*values('renewal',rank(b,'renewal')).heal*"+v.renewal+");");
 return o;
}
function makeQ(arm){
 const file=require.resolve('./simulate-progression.cjs');let s=fs.readFileSync(file,'utf8');
 s=replace(s,' let surrenderDecision=null;', " const researchScaler=require('./v013-b89a6f-scaler.cjs').createScaler(startedTier,"+JSON.stringify(arm)+");researchScaler.apply(r);\n let surrenderDecision=null;");
 s=replace(s,'  a.tick();ticks++;','  a.tick();ticks++;\n  researchScaler.apply(r);');
 s=replace(s,' row.pierced=Math.round(metrics.pierced||0);',' row.researchScale={...researchScaler.metrics};\n row.pierced=Math.round(metrics.pierced||0);');
 const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m._compile(s,file);return m.exports;
}
const split=P.ARMS.find(a=>a.id==='split-target'),low=P.ARMS.find(a=>a.id==='low'),Q=makeQ(split),L=makeQ(low);
function frozen(){
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(),process.env.GITHUB_SHA);
 assert.deepEqual(execFileSync('git',['diff','--name-only',BASE,'HEAD'],{cwd:ROOT,encoding:'utf8'}).trim().split('\n').sort(),['research/B8.9A.6G-shield-sustain.md','scripts/v013-b89a6g-shield-sustain.cjs']);
}
function verifyModules(modules,o){
 assert(Array.isArray(modules));assert.equal(modules.find(e=>e.file===RUNTIME).sha256,runtimeHash);
 assert.deepEqual(modules.filter(e=>e.overridden&&e.file!=='index.html').map(e=>e.file).sort(),Object.keys(o).sort());
 for(const e of modules.filter(e=>e.file!=='index.html'))assert.equal(e.sha256,sha(o[e.file]??read(e.file)),'Module drift '+e.file);
}
const cases=[
 {id:'old-blood-stall',cohort:'historical',profile:'radiance-sword',family:'blood',seed:196500113,kind:'normal',size:1},
 {id:'new-aegis-stall',cohort:'historical',profile:'radiance-sword',family:'aegis',seed:197101304,kind:'normal',size:1}
];
const profiles=['radiance-sword','radiance-mace','aegis-mace','blood-sword','fury-bow','arcane-arcane-staff'];
for(const profile of profiles)for(const family of ['blood','aegis','fury'])for(const [i,seed] of [197400113,197400510].entries())cases.push({id:'solo-'+profile+'-'+family+'-'+i,cohort:'fresh-solo',profile,family,seed,kind:'normal',size:1});
for(const profile of ['radiance-sword','aegis-mace','fury-bow'])for(const family of ['blood','aegis'])for(const size of [4,8])cases.push({id:'group-'+profile+'-'+family+'-'+size,cohort:'fresh-group',profile,family,seed:197401113,kind:'normal',size});
for(const profile of ['radiance-sword','aegis-mace','blood-sword'])for(const kind of ['elite','boss'])cases.push({id:kind+'-'+profile,cohort:'non-normal-control',profile,family:'blood',seed:197402113,kind,...(kind==='elite'?{elite:'tank'}:{})});
assert.equal(cases.length,56);
function run(c,v,curve=split){
 const p=G.profile(c.profile);assert(T.valid(p.t));assert.equal(T.earned(p.t),30);
 const o=overrides(v),build={id:p.id,weapon:p.weapon,families:p.families,skills:[],...(p.element?{element:p.element}:{})};
 let modules=null;const obs=c.kind==='normal'&&c.size===1?observer(false):null;
 const opts={mode:'encounter',points:30,gear:'current',rarity:'Rare',runes:false,contracts:'none',boons:'none',targetPolicy:'mechanics',measure:true,tickLimit:13000,lockScenarioStreams:true,controlledTalents:p.t,armorType:p.armorType,offhandType:p.offhandType,stageB31ALoadout:p.weapon,stageB31EquipmentAudit:true,recordModules:es=>{modules=es;},...(Object.keys(o).length?{stageB86c1RewardSources:o}:{}),...(obs?{stalemateAudit:obs}:{}),...(c.elite?{stage619EliteType:c.elite}:{})};
 const x=(curve===low?L:Q).encounter(10,build,c.seed,c.kind,opts,undefined,undefined,c.family,1,c.size);
 verifyModules(modules,o);P.verify(x.researchScale,10,curve,c.kind);
 assert.equal(x.weaponType,p.weapon);assert.equal(x.armorType,p.armorType);assert.equal(x.offhandType,p.offhandType);assert.deepEqual(x.controlledTalentNodes,p.t.nodes);assert.equal(x.pointsSpent,30);assert.equal(x.affinity,c.family);if(c.size)assert.equal(x.requestedGroupSize,c.size);if(c.elite)assert.equal(x.eliteType,c.elite);if(c.kind==='boss')assert.equal(x.bossAffinity,c.family);
 assert.equal(Number(x.won)+Number(x.died)+Number(x.timedOut),1);assert.equal(x.affinityMetrics.defensiveAudit.parries||0,0);
 const gear=hash(Object.keys(x.equipmentAudit).sort().map(k=>{const a=x.equipmentAudit[k];if(!a)return [k,a];const {id,...rest}=a;return [k,rest];}));
 const scenario=hash([x.resolvedSeed,x.affinity,x.risk,x.roster,x.initialRoles,x.traitId,x.conditionId,x.conditionMarked,x.bossModifierIds,x.eliteType,x.bossId]);
 return {case:c.id,cohort:c.cohort,profile:c.profile,family:c.family,kind:c.kind,size:c.size??null,seed:c.seed,variant:v.id,curve:curve.id,gear,scenario,nodes:x.controlledTalentNodes,stats:x.heroBaseStats,roster:x.roster,won:x.won,died:x.died,timeout:x.timedOut,seconds:x.seconds,damage:x.damageDealt,taken:x.damageTaken,hp:x.hpEnd,maxHp:x.hpMax,minHpPct:x.minHpPct,healing:x.affinityMetrics.healingActual,barrier:x.affinityMetrics.barrierGenerated,absorbed:x.affinityMetrics.barrierAbsorbed,attackCalls:x.affinityMetrics.attackCalls,passiveActivations:x.affinityMetrics.passiveActivations,scale:x.researchScale,modules:modules.filter(e=>e.overridden&&e.file!=='index.html'),trace:obs?obs.report():null};
}
function match(a,b){for(const k of ['case','gear','scenario','nodes','stats'])assert.deepEqual(a[k],b[k],'Fixture drift '+k);for(const k of ['mode','level','kind','active','hpFactor','attackFactor','initialActors'])assert.deepEqual(a.scale[k],b.scale[k],'Scale fixture drift '+k);}
function outcomes(a,b){for(const k of ['won','died','timeout','seconds','damage','taken','hp','maxHp','minHpPct','healing','barrier','absorbed','attackCalls','passiveActivations'])assert.deepEqual(a[k],b[k],'Non-target parity '+k);}
function brief(r){const {trace,modules,...rest}=r;return {...rest,enemyWardNetGain:trace?.totals.enemyWardGainObserved??null,enemyWardNetLoss:trace?.totals.enemyWardLossObserved??null,enemyHpLoss:trace?.totals.enemyHpLossObserved??null,enemyHpGain:trace?.totals.enemyHpGainObserved??null,wardCycles:trace?.cycles.length??null,final:trace?.final??null};}
function historic(c,r){assert(r.timeout,'Historical timeout not reproduced '+c.id);assert.equal(r.seconds,1430);if(c.id==='old-blood-stall'){assert.equal(r.damage,947);assert.equal(r.roster[0].name,'Veinbound Colossus');assert.equal(r.roster[0].ability,'Sanguine Guard');}else assert.equal(r.damage,1319);}
function summarize(rows){
 const native=new Map(rows.filter(r=>r.variant==='native').map(r=>[r.case,r]));
 const mean=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null;
 return arms.map(v=>{const rr=rows.filter(r=>r.variant===v.id),wins=rr.filter(r=>r.won);return {variant:v.id,n:rr.length,wins:wins.length,deaths:rr.filter(r=>r.died).length,timeouts:rr.filter(r=>r.timeout).length,winPct:rr.length?100*wins.length/rr.length:null,meanSecondsAll:mean(rr.map(r=>r.seconds)),meanSecondsWins:mean(wins.map(r=>r.seconds)),meanHealing:mean(rr.map(r=>r.healing)),resolvedHistoricalTimeouts:rr.filter(r=>r.cohort==='historical'&&native.get(r.case).timeout&&!r.timeout).length,timeoutToWin:rr.filter(r=>native.get(r.case).timeout&&r.won).length,timeoutToDefeat:rr.filter(r=>native.get(r.case).timeout&&r.died).length,nativeWinLost:rr.filter(r=>native.get(r.case).won&&!r.won).length,nativeDefeatWon:rr.filter(r=>native.get(r.case).died&&r.won).length,newTimeouts:rr.filter(r=>!native.get(r.case).timeout&&r.timeout).length};});
}
function main(){
 frozen();P.selfTest();fs.mkdirSync(OUT,{recursive:true,mode:0o700});
 const ref=run(cases[0],arms[0],low);assert(ref.won);assert.equal(ref.seconds,817.52);assert.equal(ref.damage,1484);
 console.log('B89A6G_LOW_REFERENCE='+JSON.stringify(brief(ref)));
 const rows=[];let parity=0;
 for(const c of cases){
  const b=run(c,arms[0]);if(c.cohort==='historical')historic(c,b);rows.push(b);
  for(const v of arms.slice(1)){
   const r=run(c,v);match(b,r);
   // Normal Fury enemies have no ward ability; normal-only ward code cannot affect bosses/Elites.
   if(v.renewal===1&&(c.family==='fury'||c.kind!=='normal')){outcomes(b,r);parity++;}
   rows.push(r);
  }
  console.log('B89A6G_CASE='+JSON.stringify({case:c.id,cohort:c.cohort,profile:c.profile,family:c.family,kind:c.kind,size:c.size??null,rows:rows.slice(-arms.length).map(brief)}));
 }
 assert.equal(rows.length,cases.length*arms.length);
 const fresh=rows.filter(r=>r.cohort!=='historical'),summary={gameSha:process.env.GITHUB_SHA,priorRun:47162559106,priorHistoricalRun:46986195683,curve:split,arms,cases:cases.length,fights:rows.length+1,matchedNonTargetParity:parity,all:summarize(rows),fresh:summarize(fresh),historical:summarize(rows.filter(r=>r.cohort==='historical')),byCohort:Object.fromEntries([...new Set(rows.map(r=>r.cohort))].map(k=>[k,summarize(rows.filter(r=>r.cohort===k))])),freshByProfile:Object.fromEntries(profiles.map(k=>[k,summarize(fresh.filter(r=>r.profile===k))])),scope:'Research-only module overrides. Fixed Rare E10 fixtures, not natural win-rate calibration. Timeout remains unresolved, no surrender. Solo ward change applies only if no living ally or reserve remains, all-ward change is contrast, Renewal applies to its heal only. Historical cohort separate. Net ward trace is not exact gross. No automatic adoption.'};
 fs.writeFileSync(path.join(OUT,'summary.json'),JSON.stringify(summary,null,2));fs.writeFileSync(path.join(OUT,'cases.json'),JSON.stringify({reference:ref,rows},null,2));
 console.log('B89A6G_OVERVIEW='+JSON.stringify(summary));
}
main();
