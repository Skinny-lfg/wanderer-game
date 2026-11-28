'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),S=require('../scripts/v013-b86b-talent-identity.cjs'),X=require('../scripts/v013-b86a-xp-curves.cjs'),R=require('../scripts/v013-b82-natural-readiness.cjs'),P=require('../scripts/v013-build-planner.cjs'),create=require('./v012-economy-harness.cjs');
test('Freeze C XP, current baseline, fresh paired seeds and explicit non-planner controls',()=>{const m=S.manifest();assert.equal(m.expected,576);assert.equal(m.xpCurve,'B8.6A-C');assert.equal(m.profiles.length,18);assert(m.profiles.some(p=>p.unchangedControl));assert.notEqual(m.plannerHashes.A,m.plannerHashes.B);assert.strictEqual(P.propose,S.originalPropose);});
test('Incremental candidate uses genuine earned points, legal routes and preserves earlier goals',()=>{
 const T=create(138620131,undefined,X.overrides('C'),{skipPersistence:true}).talents;
 let different=0;
 for(const id of S.IDS){const p=R.profile(id);if(!p.plan)continue;const plan=P.getPlan(p.plan);let v=T.create(),resets=0;
  for(let n=0;n<=36;n++){
   v=T.award(v,T.xpForPoints(n)-v.xp);const before=JSON.stringify(v),a=P.propose(T,v,p.plan,[],resets),b=S.candidate.propose(T,v,p.plan,[],resets);assert.equal(JSON.stringify(v),before);
   if(JSON.stringify(a.expectedNodes)!==JSON.stringify(b.expectedNodes))different++;
   if(b.resetReason){v=T.reset(v);resets++;}
   for(const step of b.purchases){v=T.allocate(v,step);assert(v,id+' '+step);if(step==='element_choice'&&plan.element&&plan.element!=='arcane'){v=T.selectElement(v,plan.element);assert(v);}}
   assert(T.valid(v));assert.equal(v.xp,T.xpForPoints(n));assert.equal(T.earned(v),n);assert(v.nodes.length<=n);assert.equal(JSON.stringify(v.nodes),JSON.stringify(b.expectedNodes));assert.equal(v.element||'arcane',b.expectedElement);
   const old=JSON.parse(before);if(b.resetReason)for(const goal of plan.milestones||[])if(old.nodes.includes(goal))assert(v.nodes.includes(goal),id+' reset lost '+goal);
  }
 }
 assert(different>0,'candidate must exercise a different legal choice');
});
test('Native smoke: identical XP, no granted talents, planner restored and unchanged explicit-profile control',()=>{
 for(const id of ['smart-decay-outbreak','hybrid-fury-radiance']){
  const rows=S.ARMS.map(arm=>S.account(id,arm,0,{...S.CONFIG,maxLevel:1,maxAttempts:3,maxTotalAttempts:3}));
  for(const a of rows){assert(a.attempts.length>=1);assert(!a.attempts.some(t=>t.error),JSON.stringify(a.attempts.find(t=>t.error)));assert.deepEqual(a.issues,[]);assert.equal(a.startXp,0);assert.equal(a.attempts[0].before.earned,0);assert.equal(a.attempts[0].before.spent,0);assert(a.attempts.every(t=>t.earnedProbe?.talentAudit?.priorLegal));assert.strictEqual(P.propose,S.originalPropose);}
  if(!R.profile(id).plan){const norm=a=>{const {arm,...rest}=a;return JSON.parse(JSON.stringify(rest));};assert.deepEqual(norm(rows[0]),norm(rows[1]));}
 }
});
