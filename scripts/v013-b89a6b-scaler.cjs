'use strict';
const assert=require('node:assert/strict');
const P=require('./v013-b89a6-difficulty-scaler.cjs');
const low=P.ARMS.find(a=>a.id==='low');
const arm=(id,bucket,axis)=>({...low,id,bucket,axis});
const ARMS=[arm('low',null,null),arm('small-hp','small','hp'),arm('small-atk','small','atk'),arm('large-hp','large','hp'),arm('large-atk','large','atk')];
const CONTROL=ARMS;
function bucket(n){assert(Number.isInteger(n)&&n>0);return n<=4?'small':'large';}
function selected(a,kind,n){
 if(kind!=='normal'||a.bucket!==bucket(n))return a;
 return {...a,normal:{...a.normal,[a.axis]:a.axis==='hp'?40:25}};
}
function createScaler(level,a){
 let inner=null;
 const metrics={};
 return {metrics,apply(run){
  if(!inner){
   const leader=run.encounterLeader||run.enemy;assert(leader);
   const kind=leader.boss?'boss':leader.miniboss?'elite':'normal';
   const n=[...new Set([...(run.enemies||[]),...(run.groupReserve||[]),run.enemy,run.encounterLeader].filter(Boolean))].filter(e=>e.hp>0&&e.maxhp>0).length;
   inner=P.createScaler(level,selected(a,kind,n));
  }
  inner.apply(run);Object.assign(metrics,inner.metrics);
 }};
}
function verify(m,level,a,kind){P.verify(m,level,selected(a,kind,m.initialActors),kind);}
function selfTest(){
 for(const a of ARMS)for(const kind of ['normal','elite','boss'])for(const n of [1,4,5,12,22])for(const e of [1,5,10]){
  const mk=()=>({hp:50,maxhp:100,atk:20,baseAtk:20,def:10});
  const leader={...mk(),...(kind==='boss'?{boss:true}:kind==='elite'?{miniboss:true}:{})};
  const r={enemy:leader,encounterLeader:leader,enemies:[leader],groupReserve:Array.from({length:n-1},mk)};
  const s=createScaler(e,a);s.apply(r);verify(s.metrics,e,a,kind);
  const target=kind==='normal'&&a.bucket===bucket(n);
  const ref=kind==='normal'?{hp:target&&a.axis==='hp'?40:25,atk:target&&a.axis==='atk'?25:15}:low[kind];
  const t=((e-1)/9)**2;
  assert.equal(leader.maxhp,Math.round(100*(1+ref.hp*t/100)));assert.equal(leader.atk,Math.round(20*(1+ref.atk*t/100)));
  assert.equal(leader.def,10);assert.equal(s.metrics.initialActors,n);
  const h=leader.hp;leader.hp--;r.enemy=r.groupReserve[0]||leader;r.enemies.push(mk());s.apply(r);verify(s.metrics,e,a,kind);assert.equal(leader.hp,h-1);
 }
}
module.exports={ARMS,CONTROL,createScaler,verify,selfTest,bucket};
