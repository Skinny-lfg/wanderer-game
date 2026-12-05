'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('combat/expedition-progression.js','utf8');
const R=require('../scripts/v013-b89a6-difficulty-scaler.cjs'),low=R.ARMS.find(a=>a.id==='low');
const plain=x=>JSON.parse(JSON.stringify(x));
function policy(statOnly=false){const c={};vm.runInNewContext(statOnly?source.replace('const CALIBRATION_STAT_ONLY=false;','const CALIBRATION_STAT_ONLY=true;'):source,c);return c.WandererExpeditionProgression;}
const actor=(extra={})=>({hp:53,maxhp:107,atk:23,baseAtk:19,def:12,baseDef:12,barrier:9,attackEvery:1.72,...extra});
test('Low exact research factors E1–E200, E10 endpoint held, native growth continues',()=>{const p=policy();for(const kind of ['normal','elite','boss'])for(let e=1;e<=200;e++)assert.deepEqual(plain(p.encounterDifficultyFactors(e,kind)),R.factors(e,low,kind));assert(p.enemyReference(20)>p.enemyReference(10));});
test('Exact reference actor parity, initial reserves, late partial HP and zero ATK, stable leader category',()=>{const p=policy();for(const kind of ['normal','elite','boss'])for(const level of [1,2,5,8,10,20,60]){
 const a=actor(kind==='boss'?{boss:true}:kind==='elite'?{miniboss:true}:{}),b=actor(),r={phase1:true,tier:level,enemy:a,encounterLeader:a,enemies:[a],groupReserve:[b]},s=structuredClone(r),ref=R.createScaler(level,low);
 p.beginEncounterDifficulty(r);ref.apply(s);assert.deepEqual(r,s);
 for(const x of [r,s]){x.encounterLeader.hp--;x.enemy=x.groupReserve.shift();x.enemies.push(x.enemy,actor({hp:11,maxhp:27,atk:0,baseAtk:0}),actor({hp:0}));}
 p.applyEncounterDifficulty(r);ref.apply(s);assert.deepEqual(r,s);p.applyEncounterDifficulty(r);assert.deepEqual(r,s);
 // Same run object reused for a genuinely new wave.
 for(const x of [r,s]){x.enemy=actor();x.encounterLeader=null;x.enemies=[x.enemy];x.groupReserve=[];}
 p.beginEncounterDifficulty(r);R.createScaler(level,low).apply(s);assert.deepEqual(r,s);
 }});
test('Non-phase1 and stat-only diagnostics unchanged; no serialized pressure state',()=>{for(const [phase1,statOnly] of [[false,false],[true,true]]){const p=policy(statOnly),r={phase1,tier:10,enemy:actor()},before=structuredClone(r);p.beginEncounterDifficulty(r);p.applyEncounterDifficulty(r);assert.deepEqual(r,before);}const p=policy(),r={phase1:true,tier:10,enemy:actor()};p.beginEncounterDifficulty(r);assert.deepEqual(Object.keys(r),['phase1','tier','enemy']);});
test('Browser entry hooks and mirror parity',()=>{for(const path of ['combat/expedition-progression.js','combat/v012-combat-runtime.js','online/v012-expedition-runtime.js','index.html'])assert.equal(fs.readFileSync(path,'utf8'),fs.readFileSync('docs/'+path,'utf8'));const w=fs.readFileSync('online/v012-expedition-runtime.js','utf8'),c=fs.readFileSync('combat/v012-combat-runtime.js','utf8');assert(w.indexOf('beginEncounterDifficulty(r)')>w.indexOf('WandererV013BossAbilities?.attach(r)'));assert(c.includes('const result=updateFightTick();'));assert(c.includes('applyEncounterDifficulty?.(run)'));});
