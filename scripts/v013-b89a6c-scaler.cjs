'use strict';
// Research only. Freeze encounter category and initial roster bucket.
// All living actors (including reserves and late summons) scale once.
const assert=require('node:assert/strict');
const P=require('./v013-b89a6-difficulty-scaler.cjs');
const B=require('./v013-b89a6b-scaler.cjs');
const low=P.ARMS.find(a=>a.id==='low');
const arm=(id,power,small,large,elite)=>({id,power,small:{hp:small[0],atk:small[1]},large:{hp:large[0],atk:large[1]},elite:{hp:elite[0],atk:elite[1]},boss:{...low.boss}});
const ARMS=[
 arm('low',2,[25,15],[25,15],[40,25]),
 arm('low-linear',1,[25,15],[25,15],[40,25]),
 arm('combined-quadratic',2,[25,25],[40,15],[40,25]),
 arm('combined-linear',1,[25,25],[40,15],[40,25]),
 arm('strong-linear',1,[35,35],[50,20],[60,40])
];
const CONTROL=ARMS.filter(a=>['low','combined-linear','strong-linear'].includes(a.id));
function selected(a,n){return {...a,normal:a[B.bucket(n)]};}
function createScaler(level,a){
 let inner=null;
 const metrics={};
 return {metrics,apply(run){
  if(!inner){
   const n=[...new Set([...(run.enemies||[]),...(run.groupReserve||[]),run.enemy,run.encounterLeader].filter(Boolean))].filter(e=>e.hp>0&&e.maxhp>0).length;
   inner=P.createScaler(level,selected(a,n));
  }
  inner.apply(run);Object.assign(metrics,inner.metrics);
 }};
}
function verify(m,level,a,kind){P.verify(m,level,selected(a,m.initialActors),kind);}
function selfTest(){
 B.selfTest();
 for(const a of ARMS)for(const kind of ['normal','elite','boss'])for(const n of [1,4,5,12,22])for(const e of [1,3,5,8,10]){
  const mk=()=>({hp:50,maxhp:100,atk:20,baseAtk:20,def:10});
  const leader={...mk(),...(kind==='boss'?{boss:true}:kind==='elite'?{miniboss:true}:{})};
  const r={enemy:leader,encounterLeader:leader,enemies:[leader],groupReserve:Array.from({length:n-1},mk)};
  const s=createScaler(e,a);s.apply(r);verify(s.metrics,e,a,kind);
  const ref=kind==='normal'?a[n<=4?'small':'large']:a[kind],t=((e-1)/9)**a.power;
  assert.equal(leader.maxhp,Math.round(100*(1+ref.hp*t/100)));assert.equal(leader.atk,Math.round(20*(1+ref.atk*t/100)));
  assert.equal(leader.def,10);assert.equal(s.metrics.initialActors,n);
  const h=leader.hp;leader.hp--;r.enemy=r.groupReserve[0]||leader;const late=mk();r.enemies.push(late);s.apply(r);verify(s.metrics,e,a,kind);assert.equal(leader.hp,h-1);assert.equal(late.maxhp,Math.round(100*(1+ref.hp*t/100)));assert.equal(late.atk,Math.round(20*(1+ref.atk*t/100)));
  if(a.id==='low'){const prior=B.ARMS.find(x=>x.id==='low');assert.deepEqual(P.factors(e,selected(a,n),kind),P.factors(e,prior,kind));}
 }
 for(const [a,b] of [[ARMS[0],ARMS[1]],[ARMS[2],ARMS[3]]])for(const k of ['normal','elite','boss'])for(const n of [1,12]){
  assert.deepEqual(P.factors(1,selected(a,n),k),P.factors(1,selected(b,n),k));assert.deepEqual(P.factors(10,selected(a,n),k),P.factors(10,selected(b,n),k));assert(P.factors(5,selected(a,n),k).hpFactor<P.factors(5,selected(b,n),k).hpFactor);
 }
}
module.exports={ARMS,CONTROL,createScaler,verify,selfTest};
