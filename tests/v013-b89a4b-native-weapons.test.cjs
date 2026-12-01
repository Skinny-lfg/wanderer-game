'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('combat/v012-combat-runtime.js','utf8');
const P=require('../scripts/v013-build-planner.cjs'),A=require('../scripts/v013-agent-strategy.cjs'),{T}=require('./v013-current-talent-helper.cjs');
function checkAttack(weapon,nodes,others,roll){
 const line=source.split('\n').find(l=>l.trim().startsWith("if(!offhandStrike&&kind==='"+weapon+"')"));
 assert(line,'Missing live attack branch '+weapon);
 const r={enemy:{hp:100},enemies:[],groupReserve:[{hp:100}]};r.enemies=[r.enemy,...Array.from({length:others},()=>({hp:100}))];
 const metrics={},calls=[],random={n:0},ports={state:{automaticTalents:{nodes}},gameRandom(){random.n++;return roll;},phase6Metric(r,k,v){metrics[k]=(metrics[k]||0)+v;}};
 const context={ports,r,offhandStrike:false,kind:weapon,base:100,groupSecondaryDamage(r,base,factors,label,physical,bounce){calls.push({factors:[...factors],label,physical,bounce});return Math.min(others,factors.length);}};
 vm.runInNewContext(line,context);return {calls,metrics,rolls:random.n};
}
test('native Whirlwind strict thresholds, active target gating, mastery and no secondary recursion',()=>{
 for(const [nodes,threshold,factor] of [[[],.15,.4],[['cleave_mastery'],.35,.6]]){
  for(const [n,roll,expected,draws] of [[0,0,[factor],0],[1,0,[factor],0],[2,threshold,[factor],1],[2,threshold-.001,[factor,factor,factor,factor],1],[4,0,[factor,factor,factor,factor],1]]){
   const x=checkAttack('Two-Handed',nodes,n,roll);assert.equal(x.calls.length,1);assert.deepEqual(x.calls[0].factors,expected);assert.equal(x.rolls,draws);assert.equal(x.metrics.b32d9aWhirlProcs||0,expected.length===4?1:0);
  }
 }
});
test('native Bow preserves regular piercing and adds a distinct half-status Ricochet only with talent',()=>{
 const a=checkAttack('Bow',[],4,0),b=checkAttack('Bow',['bow_pierce'],4,0),c=checkAttack('Bow',['bow_pierce'],1,0);
 assert.deepEqual(a.calls[0].factors,[.66]);assert.deepEqual(b.calls[0].factors,[1,.5]);assert.equal(b.calls[0].bounce,true);assert.equal(b.metrics.b32d9aBowRicochetHits,1);assert.equal(c.metrics.b32d9aBowRicochetHits||0,0);assert.equal(a.rolls,0);assert.equal(b.rolls,0);
 assert(source.includes("ricochet&&i===1?.5:undefined"));assert(source.includes("const scale=scaleOverride??(r.stats.main?.subtype==='Bow'?1:.5)"));
});
test('native Mace strict 35% threshold, immunity and boss duration; old Sword Parry is absent',()=>{
 const start=source.indexOf("if(kind==='Mace'&&now>="),end=source.indexOf(" if(s.bonus.sunderExpose",start);assert(start>=0&&end>start);
 for(const [roll,boss,immune,success,duration] of [[.349,false,0,true,1],[.35,false,0,false,0],[.349,true,0,true,.4],[0,false,11,false,0]]){
  const e={boss,stunImmuneUntil:immune},metrics={},ports={gameRandom:()=>roll,phase6Metric(r,k,v){metrics[k]=(metrics[k]||0)+v;},floatText(){},addLog(){}};
  vm.runInNewContext(source.slice(start,end),{kind:'Mace',now:10,e,r:{},ports});assert.equal(metrics.maceStuns||0,success?1:0);if(success){assert.equal(e.stunnedUntil,10+duration);assert.equal(e.stunImmuneUntil,14);}
 }
 assert(!source.includes("ports.floatText('PARRY'"));
});
test('approved specialist planner acquires existing talent with legal earned points, and mirrored UI is current',()=>{
 assert.equal(P.getPlan('blood-two-handed').milestones[0],'cleave_mastery');let p=T.create();for(let n=1;n<=12;n++){p={...p,xp:T.xpForPoints(n)};const r=P.propose(T,p,'blood-two-handed',[],0);if(r.resetReason)p=T.reset(p);for(const id of r.purchases){p=T.allocate(p,id);assert(p,id);}assert(T.valid(p));assert.deepEqual(p.nodes,r.expectedNodes);}assert(p.nodes.includes('cleave_mastery'));
 const f=(w,nodes)=>A.classify({equipment:{weapon:{subtype:w}},talents:{nodes},stats:{}});assert(f('Two-Handed',['cleave_mastery']).area>f('Two-Handed',[]).area);assert(f('Bow',['bow_pierce']).area>f('Bow',[]).area);assert(f('Mace',[]).defense>f('Sword',[]).defense);
 for(const p of ['index.html','combat/v012-combat-runtime.js','combat/talent-catalog.js'])assert.deepEqual(fs.readFileSync(p),fs.readFileSync('docs/'+p),p);
 assert(!fs.readFileSync('index.html','utf8').includes('Parry · 12%'));
});
