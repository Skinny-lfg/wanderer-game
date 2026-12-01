'use strict';
// Research only. Encounter category, not actor role, selects pressure.
// All members of the encounter, including later summons, use that category.
const assert=require('node:assert/strict');
const K=['normal','elite','boss'];
const config=(id,power,normal,elite,boss)=>({id,power,normal:{hp:normal[0],atk:normal[1]},elite:{hp:elite[0],atk:elite[1]},boss:{hp:boss[0],atk:boss[1]}});
const ARMS=[
 config('native',1,[0,0],[0,0],[0,0]),
 config('uniform25',1,[25,25],[25,25],[25,25]),
 config('low',2,[25,15],[40,25],[60,50]),
 config('mid',2,[40,25],[60,40],[90,75]),
 config('high',2,[50,35],[75,50],[125,100]),
 config('mid-linear',1,[40,25],[60,40],[90,75])
];
const mid=ARMS.find(a=>a.id==='mid');
const axis=(id,key)=>({...mid,id,...Object.fromEntries(K.map(k=>[k,{hp:key==='hp'?mid[k].hp:0,atk:key==='atk'?mid[k].atk:0}]))});
const CONTROL=[...ARMS.filter(a=>a.id!=='mid-linear'),axis('mid-hp-only','hp'),axis('mid-atk-only','atk')];
function factors(level,arm,kind){assert(Number.isInteger(level)&&level>=1);assert(K.includes(kind));const p=arm[kind];assert(p&&Number.isFinite(p.hp)&&p.hp>=0&&Number.isFinite(p.atk)&&p.atk>=0&&[1,2].includes(arm.power));const t=Math.max(0,Math.min(1,(level-1)/9))**arm.power;return {hpFactor:1+p.hp*t/100,attackFactor:1+p.atk*t/100};}
function createScaler(level,arm){
 const seen=new WeakSet();let calls=0;
 const metrics={mode:'b89a6',level,kind:null,active:false,hpFactor:1,attackFactor:1,scaledActors:0,lateActors:0,changedHp:0,changedAttack:0,initialActors:0};
 return {metrics,apply(run){calls++;if(metrics.kind===null){const leader=run.encounterLeader||run.enemy;assert(leader,'missing native encounter leader');metrics.kind=leader.boss?'boss':leader.miniboss?'elite':'normal';Object.assign(metrics,factors(level,arm,metrics.kind));metrics.active=metrics.hpFactor!==1||metrics.attackFactor!==1;}
 const roster=new Set([...(run.enemies||[]),...(run.groupReserve||[]),run.enemy,run.encounterLeader].filter(Boolean));if(calls===1)metrics.initialActors=[...roster].filter(e=>e.hp>0&&e.maxhp>0).length;
 if(!metrics.active)return;
 const hf=metrics.hpFactor,af=metrics.attackFactor;
 for(const e of roster){if(seen.has(e)||!(e.hp>0)||!(e.maxhp>0))continue;seen.add(e);const max=e.maxhp,hp=e.hp,atk=e.atk,base=e.baseAtk,def=e.def,ratio=Math.min(1,hp/max);
 if(hf!==1){e.maxhp=Math.max(1,Math.round(max*hf));e.hp=Math.max(1,Math.round(e.maxhp*ratio));}
 if(af!==1){if(Number.isFinite(atk))e.atk=atk===0?0:Math.max(1,Math.round(atk*af));if(Number.isFinite(base))e.baseAtk=base===0?0:Math.max(1,Math.round(base*af));}
 assert.equal(e.maxhp,hf===1?max:Math.max(1,Math.round(max*hf)));assert.equal(e.hp,hf===1?hp:Math.max(1,Math.round(e.maxhp*ratio)));if(Number.isFinite(atk))assert.equal(e.atk,af===1||atk===0?atk:Math.max(1,Math.round(atk*af)));if(Number.isFinite(base))assert.equal(e.baseAtk,af===1||base===0?base:Math.max(1,Math.round(base*af)));assert.equal(e.def,def);
 metrics.scaledActors++;if(calls>1)metrics.lateActors++;if(e.maxhp!==max)metrics.changedHp++;if(e.atk!==atk)metrics.changedAttack++;
 }
 }};
}
function verify(m,level,arm,kind){assert.equal(m.kind,kind,'Encounter category mismatch');assert.equal(m.level,level);assert.deepEqual({hpFactor:m.hpFactor,attackFactor:m.attackFactor},factors(level,arm,kind));const active=m.hpFactor!==1||m.attackFactor!==1;assert.equal(m.active,active);assert(Number.isInteger(m.initialActors)&&m.initialActors>0);for(const k of ['scaledActors','lateActors','changedHp','changedAttack'])assert(Number.isInteger(m[k])&&m[k]>=0);if(active){assert.equal(m.scaledActors,m.initialActors+m.lateActors);assert(m.changedHp<=m.scaledActors&&m.changedAttack<=m.scaledActors);if(m.hpFactor===1)assert.equal(m.changedHp,0);if(m.attackFactor===1)assert.equal(m.changedAttack,0);}else assert.equal(m.scaledActors+m.lateActors+m.changedHp+m.changedAttack,0);}
module.exports={ARMS,CONTROL,factors,createScaler,verify};
