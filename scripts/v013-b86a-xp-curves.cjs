'use strict';
// B8.6A: disposable native VM XP candidates, never modifies production modules.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const R=require('./v013-b82-natural-readiness.cjs'),D=require('./v013-b12d-clean-natural-rebaseline.cjs'),A=require('./v013-b12c1-advanced-agent-audit.cjs'),N=require('./v013-natural-progression.cjs'),B=require('./v013-b86-build-development.cjs'),P=require('./v013-build-planner.cjs');
const ROOT=path.resolve(__dirname,'..'),OUT='reports/b86a',BASE='020f186f12aca14150506beecdc498e0e9f7082a';
const T='combat/talent-graph-runtime.js',X='online/v012-persistence-runtime.js',I='index.html',sources=Object.fromEntries([T,X,I].map(f=>[f,fs.readFileSync(path.join(ROOT,f),'utf8')]));
const ARMS={A:{base:100,linear:0,cubic:0,scale:6,power:0},B:{base:65,linear:2,cubic:.006,scale:6,power:.9},C:{base:60,linear:2,cubic:.006,scale:4,power:.85}};
const IDS=['smart-blood-sword','smart-fury-daggers','smart-fury-bow','smart-radiance-pure','pure-aegis','smart-decay-cycle-daggers','smart-decay-outbreak','smart-decay-overflow-wand','smart-arcane-arcane-pure','smart-arcane-fire-pure','smart-arcane-lightning-pure','smart-aegis-radiance','smart-decay-arcane-aegis','hybrid-fury-radiance'];
const SEEDS=Array.from({length:12},(_,i)=>138610091+197*i),CONFIG={...R.CONFIG};
const GRAPH=new Map(globalThis.WandererAutomaticTalents.NODES.map(n=>[n.id,n]));
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),sum=(a,f)=>a.reduce((n,x)=>n+f(x),0),mean=(a,f)=>{const v=a.map(f).filter(Number.isFinite);return v.length?+(sum(v,x=>x)/v.length).toFixed(2):null;},pct=(n,d)=>d?+(100*n/d).toFixed(2):null;
function replace(s,a,b){assert.equal(s.split(a).length,2,'Source contract '+a);return s.replace(a,b);}
function cost(arm,n){const c=ARMS[arm];assert(c&&Number.isSafeInteger(n)&&n>=0);return Math.round(c.base+c.linear*n+c.cubic*n*n*n);}
function multiplier(arm,e){const c=ARMS[arm];assert(c&&Number.isSafeInteger(e)&&e>=1);return Math.pow(1+(e-1)/c.scale,c.power);}
function earned(arm,xp){let n=0,rest=xp;while(rest>=cost(arm,n))rest-=cost(arm,n++);return n;}
function overrides(arm){
 assert(ARMS[arm]);if(arm==='A')return {};
 const c=ARMS[arm];
 const engine=`// B8.6A test-only variable XP thresholds; same 100 talent cap.
const thresholds=[0];
function pointCost(n){return Math.round(${c.base}+${c.linear}*n+${c.cubic}*n*n*n);}
function extend(){const n=thresholds.length-1;thresholds.push(thresholds[n]+pointCost(n));}
function xpForPoints(n){if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid point count');while(thresholds.length<=n)extend();return thresholds[n];}
function earnedLevels(xp){while(thresholds.at(-1)<=xp)extend();let lo=0,hi=thresholds.length-1;while(lo+1<hi){const mid=Math.floor((lo+hi)/2);if(thresholds[mid]<=xp)lo=mid;else hi=mid;}return lo;}
function levelInfo(v){const earned=earnedLevels(v.xp);return {earned,level:earned+1,current:v.xp-xpForPoints(earned),required:pointCost(earned)};}
const attributeBudget=xp=>Math.max(0,earnedLevels(xp)-MAX_POINTS);`;
 let t=replace(sources[T],'const attributeBudget=xp=>Math.max(0,Math.floor(xp/POINT_XP)-MAX_POINTS);',engine);
 t=replace(t,'Math.min(MAX_POINTS,Math.floor(v.xp/POINT_XP))','Math.min(MAX_POINTS,earnedLevels(v.xp))');
 t=replace(t,'MAX_POINTS,POINT_XP,ATTRIBUTES,create','MAX_POINTS,POINT_XP,ATTRIBUTES,pointCost,xpForPoints,levelInfo,create');
 const x=replace(sources[X],'amount=Math.round(base*groupReward*(ports.phase6Run?.effects.wisdom?1.25:1))',`amount=Math.round(base*groupReward*Math.pow(1+(Math.max(1,ports.phase1Controller.state.expedition)-1)/${c.scale},${c.power})*(ports.phase6Run?.effects.wisdom?1.25:1))`);
 let i=replace(sources[I],'earned=Math.floor(progress.xp/system.POINT_XP),current=progress.xp%system.POINT_XP;','info=system.levelInfo(progress),earned=info.earned,current=info.current;');
 // The XP bar and character level use the same test-only runtime thresholds.
 const start=i.indexOf('  return \'<span class="automaticXp">'),end=i.indexOf('\n',start);assert(start>=0&&end>start);
 const line=i.slice(start,end);assert(line.includes('system.POINT_XP'));i=i.slice(0,start)+line.replaceAll('system.POINT_XP','info.required')+i.slice(end);
 i=replace(i,'level:Math.floor(p.xp/system.POINT_XP)+1','level:system.levelInfo(p).level');
 return {[T]:t,[X]:x,[I]:i};
}
// Synthetic exposure only: B8.6 survivor-conditioned mean XP increments
// through E9, then constant unscaled XP exposure per cleared E thereafter.
const EARLY=[382.64,183.30,177.30,194.70,184.93,195.31,218.84,204.32,223.71];
function projection(arm,lateExposure=200){
 let xp=0;const rows=[];
 for(let e=1;e<=200;e++){
  const n=earned(arm,Math.round(xp));if([1,2,3,5,10,20,30,40,60,80,100,120,150,200].includes(e))rows.push({level:e,xp:Math.round(xp),points:Math.min(100,n),attributes:Math.max(0,n-100),characterLevel:n+1,rewardMultiplier:+multiplier(arm,e).toFixed(3)});
  xp+=(EARLY[e-1]??lateExposure)*multiplier(arm,e);
 }
 return rows;
}
function manifest(){
 const m=R.manifest();assert(IDS.every(id=>R.IDS.includes(id)));assert.equal(new Set(IDS).size,14);assert.equal(new Set(SEEDS).size,12);
 for(const old of ['./v013-b83-natural-pilot.cjs','./v013-b85-early-recovery.cjs','./v013-b85b-selective-opening.cjs','./v013-b86-build-development.cjs'])assert(SEEDS.every(seed=>!require(old).SEEDS.includes(seed)));
 return {base:BASE,commit:process.env.GITHUB_SHA||null,native:m.native,policy:m.policy,plannerCompatibility:'only hypothetical XP for 100-point route witness; baseline fallback unchanged',config:CONFIG,profiles:IDS,seeds:SEEDS,arms:ARMS,expected:IDS.length*SEEDS.length*Object.keys(ARMS).length,sourceHashes:Object.fromEntries(Object.keys(ARMS).map(arm=>{const p=overrides(arm);return [arm,Object.fromEntries([T,X,I].map(f=>[f,sha(p[f]||sources[f])]))];})),projections:Object.fromEntries(Object.keys(ARMS).map(arm=>[arm,Object.fromEntries([100,200,300].map(n=>[n,projection(arm,n)]))]))};
}
function account(id,arm,index,config=CONFIG){
 const seed=SEEDS[index],p=R.profile(id),patch=overrides(arm),issues=[];let loaded=false;
 try{
  const a=N.simulateAccount(seed,id,{...N.DEFAULTS,...config},{researchProfiles:{[id]:p},decisionModel:'adaptive',equipEarnedRunes:true,moduleOverrides:patch,recordModules:entries=>{
   for(const f of [T,X,I]){const e=entries.find(x=>x.file===f);assert(e,'missing '+f);assert.equal(e.sha256,sha(patch[f]||sources[f]));if(f!==I)assert.equal(e.overridden,Object.hasOwn(patch,f));}
   assert.deepEqual(entries.filter(x=>x.overridden&&x.file!==I).map(x=>x.file).sort(),Object.keys(patch).filter(f=>f!==I).sort());loaded=true;
  },onCamp:({a})=>{
   const v=a.state().automaticTalents,t=a.talents,n=earned(arm,v.xp);
   assert.equal(t.earned(v),Math.min(100,n));assert.equal(t.attributeBudget(v),Math.max(0,n-100));
   if(arm!=='A'){assert.equal(t.levelInfo(v).earned,n);assert(t.xpForPoints(n)<=v.xp);assert(t.xpForPoints(n+1)>v.xp);}
   return {legal:t.valid(v),stats:a.baseStats()};
  }});
  assert(loaded);assert.equal(a.startXp,0);assert(a.initialGear.items.every(x=>x.startingGear));assert(a.attempts.length<=60);
  const audit=A.audit(id,[a]);issues.push(...audit.issues);
  for(const t of a.attempts){for(const message of D.compatibilityIssues(t,p))issues.push({level:t.level,attempt:t.attempt,message});for(const s of [t.before,t.after].filter(Boolean)){const n=earned(arm,s.xp);assert.equal(s.earned,Math.min(100,n));assert.equal(s.attributeEarned,Math.max(0,n-100));}}
  return {...a,id,arm,index,seed,issues};
 }catch(e){return {id,arm,index,seed,endLevel:null,attempts:[{status:'error',error:e.message,diagnostic:String(e.stack).slice(0,6000)}],issues};}
}
const ts=a=>a.attempts.filter(t=>t.before&&t.after),nodes=t=>new Set((t.before.talentNodes||[]).map(x=>x.replace(/_rank\d+$/,''))),skill=id=>{const n=GRAPH.get(id);return n&&!n.pending&&!['stat','affinity','choice'].includes(n.kind);};
function summary(as){
 const all=as.flatMap(ts),fights=all.flatMap(t=>t.rooms||[]);
 const goalsFor=id=>{const p=R.profile(id);return [...new Set([...(p.targets||[]),...(p.preparedTargets||[]),...(B.planFor(p).milestones||[])])].filter(skill);};
 const levels=Array.from({length:10},(_,i)=>{
  const level=i+1,entries=as.map(a=>({a,t:ts(a).find(t=>t.level===level)})).filter(x=>x.t),attempts=all.filter(t=>t.level===level),rs=attempts.flatMap(t=>t.rooms||[]);
  const xp=sum(attempts,t=>t.after.xp-t.before.xp),seconds=sum(rs,r=>r.seconds||0);
  return {level,entered:entries.length,cleared:as.filter(a=>a.endLevel>level).length,attempts:attempts.length,entryXP:mean(entries,x=>x.t.before.xp),entryEarned:mean(entries,x=>x.t.before.earned),entrySpent:mean(entries,x=>x.t.before.spent),entryUnspent:mean(entries,x=>x.t.before.earned-x.t.before.spent),entrySkill:entries.filter(({t})=>[...nodes(t)].some(skill)).length,entryGoal:entries.filter(({a,t})=>goalsFor(a.id).some(id=>nodes(t).has(id))).length,entryFocused:entries.filter(({t})=>[...nodes(t)].some(id=>GRAPH.get(id)?.kind==='focused')).length,entryMixed:entries.filter(({t})=>[...nodes(t)].some(id=>GRAPH.get(id)?.kind==='mixed')).length,xpPerAttempt:mean(attempts,t=>t.after.xp-t.before.xp),xpPerCombatMinute:seconds?+(60*xp/seconds).toFixed(2):null,byKind:Object.fromEntries(['combat','elite','boss'].map(k=>[k,D.outcomes(D.counts(rs.filter(r=>r.roomType===k)))]))};
 });
 return {accounts:as.length,clearedE10:as.filter(a=>a.endLevel>=11).length,levels,attempts:all.length,fights:fights.length,errors:sum(as,a=>a.attempts.filter(t=>t.error||t.status==='error').length),issues:sum(as,a=>a.issues.length),timeouts:fights.filter(r=>r.timedOut).length};
}
function save(name,x){fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,name),zlib.gzipSync(JSON.stringify(x)));}
function shard(i,j){const id=IDS[i],arm=Object.keys(ARMS)[j];assert(id&&arm);const accounts=SEEDS.map((_,k)=>account(id,arm,k));save('shard-'+i+'-'+j+'.json.gz',{manifest:manifest(),i,j,id,arm,accounts});console.log('B86A_SHARD='+JSON.stringify({id,arm,...summary(accounts)}));}
function aggregate(){
 const m=manifest(),all=[],missing=[],invalid=[];
 for(const [i,id] of IDS.entries())for(const [j,arm] of Object.keys(ARMS).entries())try{const x=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(OUT,'shard-'+i+'-'+j+'.json.gz'))));assert.deepEqual(x.manifest,m);assert.equal(x.id,id);assert.equal(x.arm,arm);assert.equal(x.accounts.length,SEEDS.length);x.accounts.forEach((a,k)=>{assert.equal(a.seed,SEEDS[k]);assert.equal(a.id,id);assert.equal(a.arm,arm);assert.equal(a.index,k);});all.push(...x.accounts);}catch(e){(e.code==='ENOENT'?missing:invalid).push({i,j,error:e.message});}
 const integrity={accounts:all.length,expected:m.expected,missing,invalid,errors:sum(all,a=>a.attempts.filter(t=>t.error||t.status==='error').length),issues:sum(all,a=>a.issues.length),timeouts:sum(all,a=>ts(a).flatMap(t=>t.rooms||[]).filter(r=>r.timedOut).length)};
 const clean=integrity.accounts===m.expected&&!missing.length&&!invalid.length&&!integrity.errors&&!integrity.issues&&!integrity.timeouts;
 const reports=Object.fromEntries(Object.keys(ARMS).map(arm=>{const rows=all.filter(a=>a.arm===arm);return [arm,{...summary(rows),bySeed:Object.fromEntries(SEEDS.map(seed=>[seed,summary(rows.filter(a=>a.seed===seed))])),profiles:IDS.map(id=>{const a=rows.filter(x=>x.id===id);return {id,...summary(a),development:B.summarize(a,R.profile(id))};})}];}));
 const result={manifest:m,integrity,clean,reports,notes:['12 fresh shared seed blocks, 14 selected profiles, 504 accounts. Screening only; not final acceptance.','XP per combat minute includes all XP earned in attempts including event XP; excludes Camp, UI and travel; not total playtime or anti-farming proof.','Point cost and reward scaling are joint packages, not isolated causal factors. Paths diverge with native RNG.','Long-term projections use observed E1–E9 mean entry XP increments and 100/200/300 hypothetical raw XP per later cleared E. No E11+ combat simulated, no anchor or seventh-realm reward assumed.','UI patch is test-only; save migration/production integration remains pending.']};
 fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,'summary.json'),JSON.stringify(result,null,2));
 for(const [arm,r] of Object.entries(reports)){const {bySeed,profiles,...s}=r;console.log('B86A_RESULT='+JSON.stringify({arm,...s}));for(const p of profiles)console.log('B86A_PROFILE='+JSON.stringify({arm,id:p.id,clearedE10:p.clearedE10,levels:p.levels.filter(l=>[2,5,10].includes(l.level)),goals:p.development.goals}));}
 console.log('B86A_OVERVIEW='+JSON.stringify({integrity,clean,projections:m.projections}));if(!clean)process.exitCode=1;
}
module.exports={ARMS,IDS,SEEDS,CONFIG,cost,multiplier,earned,overrides,projection,manifest,account,summary};
if(require.main===module){const [cmd,i,j]=process.argv.slice(2);if(cmd==='plan')console.log('B86A_PLAN='+JSON.stringify(manifest()));else if(cmd==='shard')shard(Number(i),Number(j));else if(cmd==='aggregate')aggregate();else throw Error('Unknown command');}
