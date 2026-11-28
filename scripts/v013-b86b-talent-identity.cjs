'use strict';
// B8.6B: XP candidate C fixed; compare the old planner with a disposable
// incremental milestone policy. Never patch native gameplay or the live planner.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto'),assert=require('node:assert/strict'),Module=require('node:module');
const R=require('./v013-b82-natural-readiness.cjs'),D=require('./v013-b12d-clean-natural-rebaseline.cjs'),A=require('./v013-b12c1-advanced-agent-audit.cjs'),N=require('./v013-natural-progression.cjs'),B=require('./v013-b86-build-development.cjs'),X=require('./v013-b86a-xp-curves.cjs'),P=require('./v013-build-planner.cjs');
const BASE='9f6c01d33757d5e378aa3a2e519879dce5259232',OUT='reports/b86b',ARMS=['A','B'],CONFIG={...R.CONFIG};
const IDS=[...X.IDS,'smart-blood-fury','smart-arcane-fire-aegis','hexblade-hybrid','hybrid-decay-blood'];
const SEEDS=Array.from({length:16},(_,i)=>138620131+199*i);
const SIGNATURES={'smart-blood-sword':'heart_of_carnage','smart-fury-daggers':'unchained_fury','smart-fury-bow':'bow_pierce','smart-radiance-pure':'heart_of_the_wild','pure-aegis':'barrier_pulse','smart-decay-cycle-daggers':'corruption_cycle','smart-decay-outbreak':'outbreak','smart-decay-overflow-wand':'corruption_nova','smart-arcane-arcane-pure':'arcane_mastery','smart-arcane-fire-pure':'combustion','smart-arcane-lightning-pure':'chain_discharge','smart-aegis-radiance':'sanctuary','smart-decay-arcane-aegis':'grave_bloom','hybrid-fury-radiance':'defiant_surge','smart-blood-fury':'reapers_cadence','smart-arcane-fire-aegis':'arcane_bastion','hexblade-hybrid':'grave_bloom','hybrid-decay-blood':'septic_wound'};
const GRAPH=new Map(globalThis.WandererAutomaticTalents.NODES.map(n=>[n.id,n]));
const file=require.resolve('./v013-build-planner.cjs'),original=fs.readFileSync(file,'utf8'),originalPropose=P.propose;
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),plain=x=>JSON.parse(JSON.stringify(x));
const sum=(a,f)=>a.reduce((n,x)=>n+f(x),0),mean=(a,f)=>{const v=a.map(f).filter(Number.isFinite);return v.length?+(sum(v,x=>x)/v.length).toFixed(2):null;},pct=(n,d)=>d?+(100*n/d).toFixed(2):null;
const base=id=>id.replace(/_rank\d+$/,''),owned=v=>new Set((v.nodes||[]).map(base)),skill=id=>{const n=GRAPH.get(id);return !!n&&!n.pending&&!['stat','affinity','choice'].includes(n.kind);};
function replace(s,a,b){assert.equal(s.split(a).length,2,'Planner source contract: '+a.slice(0,100));return s.replace(a,b);}
function candidateSource(){
 let s=original;const start=s.indexOf('function candidateMilestone('),end=s.indexOf('function bestAvailable(',start);assert(start>=0&&end>start);
 s=s.slice(0,start)+`function candidateMilestone(T,progress,plan,active,earned){
 // Prefer a new declared goal that can be reached from the existing tree
 // with genuinely unspent points, rather than a deep empty-tree estimate.
 const goals=(plan.milestones||[]).filter(id=>!ownedSet(progress).has(id)&&usable(T.NODES.find(x=>x.id===id),active,plan.element||'arcane',plan));
 const free=earned-progress.nodes.length;
 const choices=goals.map((id,index)=>({id,index,cost:routeTo(T,progress,id,plan,active)?.length??Infinity}));
 const target=plan.orderedMilestones?choices[0]:choices.find(g=>g.cost<=free);
 return target&&target.cost<=free?target:null;
}
`+s.slice(end);
 s=replace(s,`  const nextGoal=plan.orderedMilestones?
   (aspirational[0]&&!ownedSet(p).has(aspirational[0].id)&&
    (routeTo(T,p,aspirational[0].id,plan,active)?.length||Infinity)<=remaining?aspirational[0]:null):
   aspirational.find(x=>!ownedSet(p).has(x.id)&&
    (routeTo(T,p,x.id,plan,active)?.length||Infinity)<=remaining);`,`  const pending=aspirational.filter(x=>!ownedSet(p).has(x.id));
  const nextGoal=plan.orderedMilestones?
   (pending[0]&&(routeTo(T,p,pending[0].id,plan,active)?.length||Infinity)<=remaining?pending[0]:null):
   pending.find(x=>(routeTo(T,p,x.id,plan,active)?.length||Infinity)<=remaining);`);
 s=replace(s,`  const chosen=onRoute&&T.allocate(p,onRoute)&&
   (route.length<=Math.max(3,remaining+3))?onRoute:direct;`,`  // Commit one legal point along the next declared route even when the
  // complete goal is not affordable this Camp; fallback stays stat-aware.
  const chosen=onRoute&&T.allocate(p,onRoute)?onRoute:direct;`);
 s=replace(s,`  if(ownedSet(alternative.progress).has(milestone.id)&&
   !ownedSet(original.progress).has(milestone.id)){`,`  const retained=[...(plan.milestones||[]),OPENING_SKILLS[plan.primary],'element_choice',...stage.families.map(f=>'affinity_'+f)].filter(id=>ownedSet(progress).has(id));
  if(ownedSet(alternative.progress).has(milestone.id)&&
   !ownedSet(original.progress).has(milestone.id)&&retained.every(id=>ownedSet(alternative.progress).has(id))){`);
 return s;
}
const source=candidateSource(),isolated=new Module(file,module);isolated.filename=file;isolated.paths=module.paths;isolated._compile(source,file);
const candidate=isolated.exports;
function goals(p){return [...new Set([...(p.targets||[]),...(p.preparedTargets||[]),...(B.planFor(p).milestones||[])])].filter(skill);}
function manifest(){
 const m=X.manifest();assert.equal(m.native,'37f7a986a538580d1c28552c07e36b4f82e3e6758acee6dce20d04460adaa027');
 assert.deepEqual(m.sourceHashes.C,{'combat/talent-graph-runtime.js':'f296f31b3197685aeeab523b51058dca680090539e17174d909537499fdc3160','online/v012-persistence-runtime.js':'0629e64bae2bbc2d7950aa5baf10aeb6c42816ee26e26dd1aa1ffd1e4cbb178f'});
 assert.equal(IDS.length,18);assert.equal(new Set(IDS).size,18);assert.equal(new Set(SEEDS).size,16);
 for(const old of ['./v013-b83-natural-pilot.cjs','./v013-b85-early-recovery.cjs','./v013-b85b-selective-opening.cjs','./v013-b86-build-development.cjs','./v013-b86a-xp-curves.cjs'])assert(SEEDS.every(seed=>!require(old).SEEDS.includes(seed)));
 const profiles=IDS.map(id=>{const p=R.profile(id),signature=SIGNATURES[id];assert(goals(p).includes(signature),id+' invalid signature '+signature);return {id,plan:p.plan||null,signature,goals:goals(p),unchangedControl:!p.plan};});
 return {base:BASE,commit:process.env.GITHUB_SHA||null,native:m.native,xpCurve:'B8.6A-C',xpHashes:m.sourceHashes.C,policy:m.policy,plannerHashes:{A:sha(original),B:sha(source)},profiles,seeds:SEEDS,arms:ARMS,config:CONFIG,expected:IDS.length*SEEDS.length*ARMS.length};
}
// Witness a legal route with a detached, candidate-C 100-point budget. No
// injected XP or mutation of the actual account. Cost is a feasible witness,
// not a proven global minimum; report disallowed/invalid separately.
function witness(T,v,id,plan,allowed){
 if(owned(v).has(id))return {cost:0,reason:null};
 const route=P.routeTo(T,v,id,plan,allowed);if(!route)return {cost:null,reason:'no_planner_route'};
 let copy={...v,xp:T.xpForPoints(T.MAX_POINTS),nodes:[...v.nodes]};
 if(!T.valid(copy))return {cost:null,reason:'invalid_detached_state'};
 for(const step of route){
  const next=T.allocate(copy,step);if(!next)return {cost:null,reason:'native_rejected:'+step};copy=next;
  if(step==='element_choice'&&plan.element&&plan.element!=='arcane'){const next=T.selectElement(copy,plan.element);if(!next)return {cost:null,reason:'attunement_rejected'};copy=next;}
 }
 return owned(copy).has(id)?{cost:route.length,reason:null}:{cost:null,reason:'goal_not_retained'};
}
function account(id,arm,index,config=CONFIG){
 const seed=SEEDS[index],p=R.profile(id),plan=B.planFor(p),targets=goals(p),patch=X.overrides('C'),issues=[];let loaded=false,planCalls=0;
 assert(IDS.includes(id)&&ARMS.includes(arm)&&Number.isSafeInteger(seed));assert.strictEqual(P.propose,originalPropose);
 const proposed=arm==='B'?candidate.propose:originalPropose;
 // N retains this same module object; synchronous calls only. Always restore,
 // including on failure. Explicit non-strategic profiles remain exact controls.
 P.propose=(...args)=>{planCalls++;return proposed(...args);};
 try{
  const a=N.simulateAccount(seed,id,{...N.DEFAULTS,...config},{researchProfiles:{[id]:p},decisionModel:'adaptive',equipEarnedRunes:true,moduleOverrides:patch,recordModules:entries=>{
   assert.deepEqual(entries.filter(x=>x.overridden&&x.file!=='index.html').map(x=>x.file).sort(),Object.keys(patch).sort());
   for(const f of Object.keys(patch)){const e=entries.find(x=>x.file===f);assert(e&&e.overridden);assert.equal(e.sha256,sha(patch[f]));}loaded=true;
  },onCamp:({a,camp,previousAttempts})=>{
   const T=a.talents,v=a.state().automaticTalents,n=X.earned('C',v.xp),last=previousAttempts.at(-1)?.after;
   assert.equal(T.earned(v),Math.min(100,n));assert.equal(T.attributeBudget(v),Math.max(0,n-100));assert.equal(T.levelInfo(v).earned,n);
   const prior={...T.create(),xp:v.xp,nodes:[...(last?.talentNodes||[])],attributes:{...(last?.attributes||{})},prepared:last?.prepared||null};
   if(last?.element)prior.element=last.element;
   const legal=T.valid(v),priorLegal=T.valid(prior),allowed=camp.plan?.allowed||p.families,remaining=T.earned(v)-v.nodes.length;
   assert(priorLegal);const before=owned(prior),after=owned(v),free=T.earned(prior)-prior.nodes.length;
   const routes=targets.map(id=>{const node=GRAPH.get(id),eligible=(!node.family||allowed.includes(node.family))&&(!node.pair||node.pair.every(f=>allowed.includes(f))),current=witness(T,v,id,plan,allowed),previous=witness(T,prior,id,plan,allowed);
    return {id,owned:after.has(id),cost:current.cost,reason:current.reason,priorCost:previous.cost,priorReason:previous.reason,priorOwned:before.has(id),priorFree:free,remaining,allowed:eligible};});
   return {legal,stats:a.baseStats(),talentAudit:{priorLegal,allowed,routes,lostGoals:targets.filter(id=>before.has(id)&&!after.has(id)),lostSkills:[...before].filter(id=>skill(id)&&!after.has(id))}};
  }});
  assert(loaded);assert.equal(a.startXp,0);assert(a.initialGear.items.every(x=>x.startingGear));assert(a.attempts.length<=60);if(!p.plan)assert.equal(planCalls,0);
  const audit=A.audit(id,[a]);issues.push(...audit.issues);
  for(const t of a.attempts){for(const message of D.compatibilityIssues(t,p))issues.push({level:t.level,attempt:t.attempt,message});for(const s of [t.before,t.after].filter(Boolean)){const n=X.earned('C',s.xp);assert.equal(s.earned,Math.min(100,n));assert.equal(s.attributeEarned,Math.max(0,n-100));}}
  return {...a,id,arm,index,seed,issues,planCalls};
 }catch(e){return {id,arm,index,seed,endLevel:null,attempts:[{status:'error',error:e.message,diagnostic:String(e.stack).slice(0,6000)}],issues,planCalls};}
 finally{P.propose=originalPropose;}
}
const ts=a=>a.attempts.filter(t=>t.before&&t.after),nodes=t=>new Set((t?.before?.talentNodes||[]).map(base)),entry=(a,e)=>ts(a).find(t=>t.level===e),has=(t,id)=>nodes(t).has(id);
const observed=a=>ts(a).flatMap(t=>t.rooms||[]);
function identity(a){
 const id=SIGNATURES[a.id],rows=ts(a),first=rows.find(t=>has(t,id)),e2=entry(a,2),e5=entry(a,5),e10=entry(a,10),last=rows.at(-1),rs=observed(a).filter(r=>(r.actualTalentNodes||[]).map(base).includes(id));
 const lost=rows.flatMap(t=>t.earnedProbe?.talentAudit?.lostGoals||[]),opportunities=rows.flatMap(t=>(t.earnedProbe?.talentAudit?.routes||[]).filter(r=>r.allowed&&!r.priorOwned&&r.priorCost!==null&&r.priorCost<=r.priorFree));
 return {id:a.id,seed:a.seed,signature:id,endLevel:a.endLevel,clearedE1:a.endLevel>1,clearedE10:a.endLevel>10,ever:!!first,firstE:first?.level??null,firstPoints:first?.before.spent??null,entryE2:!!e2,skillE2:!!e2&&[...nodes(e2)].some(skill),entryE5:!!e5,signatureE5:has(e5,id),entryE10:!!e10,signatureE10:has(e10,id),lastOwned:has(last,id),lostGoals:lost.length,lostSignature:lost.filter(x=>x===id).length,resets:sum(rows,t=>(t.camp?.resets||[]).length),affordableOpportunities:opportunities.length,affordableDeferred:opportunities.filter(r=>!r.owned).length,ownedFights:rs.length,recordedActivatedFights:rs.filter(r=>(r.passiveActivations?.[id]||0)>0||r.preparedId===id&&r.preparedActivations>0).length,passiveActivations:sum(rs,r=>r.passiveActivations?.[id]||0),preparedFights:rs.filter(r=>r.preparedId===id).length,preparedActivations:sum(rs.filter(r=>r.preparedId===id),r=>r.preparedActivations||0),weaponMatchedFights:rs.filter(r=>R.profile(a.id).weapons.includes(r.actualWeapon)).length,planCalls:a.planCalls};
}
function e2Gear(as){
 const rows=as.map(a=>({a,t:entry(a,2)})).filter(x=>x.t);
 const summarize=rows=>({accounts:rows.length,clearedE2:rows.filter(({a})=>a.endLevel>2).length,meanEarned:mean(rows,({t})=>t.before.earned),meanE1Attempts:mean(rows,({a})=>ts(a).filter(t=>t.level===1).length),meanStarter:mean(rows,({t})=>t.before.gear.starter),meanNonStarter:mean(rows,({t})=>t.before.gear.items.filter(i=>!i.startingGear).length),meanLootEquipped:mean(rows,({t})=>t.before.gear.items.filter(i=>!i.startingGear&&i.source==='loot').length),anyLoot:rows.filter(({t})=>t.before.gear.items.some(i=>!i.startingGear&&i.source==='loot')).length,lootWeapon:rows.filter(({t})=>t.before.gear.items.some(i=>i.slot==='weapon'&&!i.startingGear&&i.source==='loot')).length,uncommonPlus:rows.filter(({t})=>t.before.gear.items.some(i=>['Uncommon','Rare','Epic','Legendary'].includes(i.rarity))).length,meanWeaponAtk:mean(rows,({t})=>t.before.gear.items.find(i=>i.slot==='weapon')?.stats.atk),meanAttack:mean(rows,({t})=>t.earnedProbe?.stats?.attack),meanSpell:mean(rows,({t})=>t.earnedProbe?.stats?.spellPower),meanDefense:mean(rows,({t})=>t.earnedProbe?.stats?.defense),meanHP:mean(rows,({t})=>t.earnedProbe?.stats?.maxhp)});
 return {withSkill:summarize(rows.filter(({t})=>[...nodes(t)].some(skill))),withoutSkill:summarize(rows.filter(({t})=>![...nodes(t)].some(skill)))};
}
function summarize(as){
 const rows=as.map(identity),m=X.summary(as),fields=['clearedE1','clearedE10','ever','entryE2','skillE2','entryE5','signatureE5','entryE10','signatureE10','lastOwned'],counts=Object.fromEntries(fields.map(k=>[k,rows.filter(r=>r[k]).length]));
 return {...m,identity:{...counts,meanFirstE:mean(rows.filter(r=>r.ever),r=>r.firstE),meanFirstPoints:mean(rows.filter(r=>r.ever),r=>r.firstPoints),...Object.fromEntries(['lostGoals','lostSignature','resets','affordableOpportunities','affordableDeferred','ownedFights','recordedActivatedFights','passiveActivations','preparedFights','preparedActivations','weaponMatchedFights','planCalls'].map(k=>[k,sum(rows,r=>r[k])]))},e2Gear:e2Gear(as)};
}
function save(name,x){fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,name),zlib.gzipSync(JSON.stringify(x)));}
function shard(i,j){const id=IDS[i],arm=ARMS[j];assert(id&&arm);const accounts=SEEDS.map((_,k)=>account(id,arm,k));save('shard-'+i+'-'+j+'.json.gz',{manifest:manifest(),i,j,id,arm,accounts});console.log('B86B_SHARD='+JSON.stringify({id,arm,...summarize(accounts)}));}
function paired(as,bs){
 const lookup=new Map(bs.map(a=>[a.id+'/'+a.seed,a])),pairs=as.map(a=>[identity(a),identity(lookup.get(a.id+'/'+a.seed))]);assert.equal(pairs.length,bs.length);
 // Cluster bootstrap on whole shared seed blocks; exploratory intervals.
 const fields=['clearedE1','clearedE10','skillE2','ever','signatureE5','signatureE10','lastOwned'];
 let rng=138620131;const random=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296;};
 return Object.fromEntries(fields.map(k=>{
  const blocks=SEEDS.map(seed=>pairs.filter(([a])=>a.seed===seed).map(([a,b])=>Number(b[k])-Number(a[k]))).filter(b=>b.length),ds=pairs.map(([a,b])=>Number(b[k])-Number(a[k])),draws=[];
  for(let i=0;i<2000;i++){let total=0,n=0;for(let j=0;j<blocks.length;j++){const b=blocks[Math.floor(random()*blocks.length)];total+=sum(b,x=>x);n+=b.length;}if(n)draws.push(100*total/n);}
  draws.sort((a,b)=>a-b);
  return [k,{pairs:ds.length,improved:ds.filter(d=>d>0).length,worsened:ds.filter(d=>d<0).length,unchanged:ds.filter(d=>d===0).length,deltaPP:ds.length?+(100*sum(ds,x=>x)/ds.length).toFixed(2):null,clusterCI95:draws.length?[+draws[Math.floor(.025*draws.length)].toFixed(2),+draws[Math.floor(.975*draws.length)].toFixed(2)]:null}];
 }));
}
function aggregate(){
 const m=manifest(),all=[],missing=[],invalid=[];
 for(const [i,id] of IDS.entries())for(const [j,arm] of ARMS.entries())try{const x=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(OUT,'shard-'+i+'-'+j+'.json.gz'))));assert.deepEqual(x.manifest,m);assert.equal(x.id,id);assert.equal(x.arm,arm);assert.equal(x.accounts.length,SEEDS.length);x.accounts.forEach((a,k)=>{assert.equal(a.seed,SEEDS[k]);assert.equal(a.id,id);assert.equal(a.arm,arm);assert.equal(a.index,k);});all.push(...x.accounts);}catch(e){(e.code==='ENOENT'?missing:invalid).push({i,j,error:e.message});}
 const left=all.filter(a=>a.arm==='A'),right=all.filter(a=>a.arm==='B'),rightMap=new Map(right.map(a=>[a.id+'/'+a.seed,a])),controls=m.profiles.filter(p=>p.unchangedControl).map(p=>p.id),controlFailures=[];
 let controlPairs=0;for(const a of left.filter(a=>controls.includes(a.id))){const b=rightMap.get(a.id+'/'+a.seed);if(!b)continue;controlPairs++;const norm=x=>{const {arm,...rest}=x;return rest;};try{assert.deepEqual(norm(a),norm(b));}catch(e){controlFailures.push({id:a.id,seed:a.seed,error:e.message.slice(0,1500)});}}
 const integrity={accounts:all.length,expected:m.expected,missing,invalid,errors:sum(all,a=>a.attempts.filter(t=>t.error||t.status==='error').length),issues:sum(all,a=>a.issues.length),timeouts:sum(all,a=>observed(a).filter(r=>r.timedOut).length),controlPairs,expectedControlPairs:controls.length*SEEDS.length,controlFailures};
 const clean=integrity.accounts===m.expected&&!missing.length&&!invalid.length&&!integrity.errors&&!integrity.issues&&!integrity.timeouts&&controlPairs===integrity.expectedControlPairs&&!controlFailures.length;
 const reports=Object.fromEntries(ARMS.map(arm=>{const rows=all.filter(a=>a.arm===arm);return [arm,{...summarize(rows),strategic:summarize(rows.filter(a=>!controls.includes(a.id))),profiles:IDS.map(id=>{const a=rows.filter(x=>x.id===id);return {id,signature:SIGNATURES[id],...summarize(a),development:B.summarize(a,R.profile(id))};})}];}));
 const comparison=clean?{all:paired(left,right),strategic:paired(left.filter(a=>!controls.includes(a.id)),right.filter(a=>!controls.includes(a.id)))}:null;
 const result={manifest:m,integrity,clean,reports,comparison,notes:['C XP source hashes identical to successful B8.6A. A existing agent; B incremental path and ordered-goal retention; no changes to native XP, graph, gear, combat or active-family thresholds.','No requirement to own an ability at E2. E2 gear comparisons conditional on reaching E2, observational and confounded by route, XP, gear and profile.','Signature chosen for diagnostic coverage, not a mandatory player build. First acquisition, retention and recorded activation distinguished. Missing telemetry is not proof of no effect.','Affordability is a feasible legal route from previous Camp state with current budget; not a global shortest-path proof or necessarily incorrect choice.','16 shared fresh seed blocks; exploratory only. Paired all-starting-account differences count non-reach as absence; later conditional entry rates separate. Paths may diverge. No human playtest or E11+ result.']};
 fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,'summary.json'),JSON.stringify(result,null,2));
 for(const [arm,r] of Object.entries(reports)){const {profiles,...s}=r;console.log('B86B_RESULT='+JSON.stringify({arm,...s}));for(const p of profiles)console.log('B86B_PROFILE='+JSON.stringify({arm,id:p.id,signature:p.signature,clearedE10:p.clearedE10,identity:p.identity,e2Gear:p.e2Gear,levels:p.levels.filter(l=>[2,5,10].includes(l.level)),goals:p.development.goals}));}
 console.log('B86B_OVERVIEW='+JSON.stringify({integrity,clean,comparison,controls}));if(!clean)process.exitCode=1;
}
module.exports={IDS,ARMS,SEEDS,CONFIG,SIGNATURES,manifest,account,summarize,identity,witness,candidate,originalPropose};
if(require.main===module){const [cmd,i,j]=process.argv.slice(2);if(cmd==='plan')console.log('B86B_PLAN='+JSON.stringify(manifest()));else if(cmd==='shard')shard(Number(i),Number(j));else if(cmd==='aggregate')aggregate();else throw Error('Unknown command');}
