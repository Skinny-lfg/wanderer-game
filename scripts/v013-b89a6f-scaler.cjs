'use strict';
// Research only. Select an encounter-specific curve before scaling.
const assert=require('node:assert/strict');
const P=require('./v013-b89a6-difficulty-scaler.cjs');
const E=require('./v013-b89a6e-scaler.cjs');
const spec=(hp,atk,power=2)=>({hp,atk,power});
const arm=(id,small,medium,large,elite=spec(50,32))=>({id,small,medium,large,elite,boss:spec(60,50)});
const ARMS=[
 arm('low',spec(25,15),spec(25,15),spec(25,15),spec(40,25)),
 arm('combined-mid',spec(40,40),spec(57.5,22.5),spec(57.5,22.5)),
 arm('split-base',spec(40,40),spec(57.5,22.5),spec(50,18)),
 arm('split-target',spec(40,40),spec(57.5,25),spec(50,18)),
 arm('split-medium-high',spec(40,40),spec(65,25),spec(50,18))
];
const CONTROL=[...ARMS];
const DIAGNOSTIC=[...E.DIAGNOSTIC,...E.ARMS.filter(a=>['combined-atk','combined-high'].includes(a.id))].map(a=>({...a,medium:a.large}));
function normalSpec(a,n){return n<=4?a.small:n<=12?a.medium:a.large;}
function select(a,kind,n){assert(['normal','elite','boss'].includes(kind));assert(Number.isInteger(n)&&n>0);const p=kind==='normal'?normalSpec(a,n):a[kind];return {id:a.id,power:p.power,normal:p,elite:p,boss:p};}
function createScaler(level,a){let inner=null;const metrics={};return {metrics,apply(run){if(!inner){const leader=run.encounterLeader||run.enemy;assert(leader);const kind=leader.boss?'boss':leader.miniboss?'elite':'normal';const n=[...new Set([...(run.enemies||[]),...(run.groupReserve||[]),run.enemy,run.encounterLeader].filter(Boolean))].filter(e=>e.hp>0&&e.maxhp>0).length;inner=P.createScaler(level,select(a,kind,n));}inner.apply(run);Object.assign(metrics,inner.metrics);}};}
function verify(m,level,a,kind){P.verify(m,level,select(a,kind,m.initialActors),kind);}
function selfTest(){
 E.selfTest();const low=P.ARMS.find(a=>a.id==='low');
 for(const a of ARMS)for(const kind of ['normal','elite','boss'])for(const n of [1,4,5,12,13,16,22])for(const e of [1,2,3,5,8,10]){
 const mk=()=>({hp:50,maxhp:100,atk:20,baseAtk:20,def:10});
 const leader={...mk(),...(kind==='boss'?{boss:true}:kind==='elite'?{miniboss:true}:{})},r={enemy:leader,encounterLeader:leader,enemies:[leader],groupReserve:Array.from({length:n-1},mk)};
 const s=createScaler(e,a);s.apply(r);verify(s.metrics,e,a,kind);const p=kind==='normal'?normalSpec(a,n):a[kind],t=((e-1)/9)**p.power;
 assert.equal(leader.maxhp,Math.round(100*(1+p.hp*t/100)));assert.equal(leader.atk,Math.round(20*(1+p.atk*t/100)));assert.equal(leader.def,10);assert.equal(s.metrics.initialActors,n);const h=leader.hp;leader.hp--;r.enemy=r.groupReserve[0]||leader;const late=mk();r.enemies.push(late);s.apply(r);verify(s.metrics,e,a,kind);assert.equal(leader.hp,h-1);assert.equal(late.maxhp,Math.round(100*(1+p.hp*t/100)));assert.equal(late.atk,Math.round(20*(1+p.atk*t/100)));
 if(a.id==='low'||kind==='boss')assert.deepEqual(P.factors(e,select(a,kind,n),kind),P.factors(e,low,kind));
 }
 for(const e of [1,5,10])for(const n of [1,4,5,12])assert.deepEqual(P.factors(e,select(ARMS[1],'normal',n),'normal'),P.factors(e,select(ARMS[2],'normal',n),'normal'));
 for(const n of [13,16,22])for(const a of ARMS.slice(2))assert.deepEqual(a.large,ARMS[2].large);
 for(const a of ARMS.slice(2))assert.deepEqual(a.elite,ARMS[1].elite);
 for(const a of ARMS)for(const k of ['normal','elite','boss'])assert.deepEqual(P.factors(1,select(a,k,1),k),{hpFactor:1,attackFactor:1});
}
module.exports={ARMS,CONTROL,DIAGNOSTIC,createScaler,verify,selfTest};
