'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),S=require('../scripts/v013-b86b2-adaptive-respec.cjs'),X=require('../scripts/v013-b86a-xp-curves.cjs'),R=require('../scripts/v013-b82-natural-readiness.cjs'),P=require('../scripts/v013-build-planner.cjs'),create=require('./v012-economy-harness.cjs');
const plain=x=>JSON.parse(JSON.stringify(x));
test('Adaptive matrix preserves C hashes, fresh seeds and controls',()=>{const m=S.manifest();assert.equal(m.expected,576);assert.equal(m.xpCurve,'B8.6A-C');assert.equal(m.profiles.filter(p=>p.unchangedControl).length,4);assert.notEqual(m.plannerHashes.A,m.plannerHashes.R);assert.equal(m.respecPolicy.maxPerAccount,1);assert.strictEqual(P.propose,S.originalPropose);});
test('Adaptive purchases use genuine budgets; selective respec retains primary, affinities and attunement',()=>{
 const T=create(138630151,undefined,X.overrides('C'),{skipPersistence:true}).talents;
 let signatureAcquisitions=0,different=0;
 for(const id of S.IDS){const p=R.profile(id);if(!p.plan)continue;const plan=P.getPlan(p.plan);let v=T.create(),resets=0;
  for(let n=0;n<=40;n++){
   v=T.award(v,T.xpForPoints(n)-v.xp);const before=plain(v),a=P.propose(T,v,p.plan,[],resets),r=S.candidate.propose(T,v,p.plan,[],resets);assert.deepEqual(plain(v),before);
   if(JSON.stringify(a.expectedNodes)!==JSON.stringify(r.expectedNodes))different++;
   if(r.resetReason){assert.equal(resets,0);assert(n>=12);assert(r.resetReason.startsWith('adaptive_signature_'));assert(!before.nodes.includes(S.SIGNATURES[id]));v=T.reset(v);resets++;}
   for(const step of r.purchases){v=T.allocate(v,step);assert(v,id+' '+step);if(step==='element_choice'&&plan.element&&plan.element!=='arcane'){v=T.selectElement(v,plan.element);assert(v);}}
   assert(T.valid(v));assert.equal(v.xp,T.xpForPoints(n));assert.equal(T.earned(v),n);assert(v.nodes.length<=n);assert.deepEqual(plain(v.nodes),plain(r.expectedNodes));assert.equal(v.element||'arcane',r.expectedElement);
   if(!before.nodes.includes(S.SIGNATURES[id])&&v.nodes.includes(S.SIGNATURES[id]))signatureAcquisitions++;
   if(r.resetReason){assert(v.nodes.includes(S.SIGNATURES[id]));for(const node of [...before.nodes.filter(x=>x.startsWith('affinity_')),...[P.OPENING_SKILLS[plan.primary],'element_choice'].filter(x=>before.nodes.includes(x))])assert(v.nodes.includes(node),id+' lost '+node);assert((plan.milestones||[]).filter(g=>before.nodes.includes(g)&&!v.nodes.includes(g)).length<=1);}
  }
  assert(resets<=1);
 }
 assert(different>0);assert(signatureAcquisitions>0);
});
test('Native smoke and exact serialized non-strategic control replay',()=>{
 for(const id of ['smart-decay-outbreak','smart-arcane-fire-aegis','hybrid-fury-radiance']){
  const rows=S.ARMS.map(arm=>S.account(id,arm,0,{...S.CONFIG,maxLevel:1,maxAttempts:3,maxTotalAttempts:3}));
  for(const a of rows){assert(a.attempts.length>=1);assert(!a.attempts.some(t=>t.error),JSON.stringify(a.attempts.find(t=>t.error)));assert.deepEqual(a.issues,[]);assert.equal(a.startXp,0);assert.equal(a.attempts[0].before.earned,0);assert.equal(a.attempts[0].before.spent,0);assert(a.attempts.every(t=>t.earnedProbe?.talentAudit?.priorLegal));assert.strictEqual(P.propose,S.originalPropose);}
  if(!R.profile(id).plan){const norm=a=>{const {arm,...rest}=a;return plain(rest);};assert.deepEqual(norm(rows[0]),norm(rows[1]));}
 }
});
