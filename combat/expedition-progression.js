// Wanderer v0.13 — single authoritative Expedition progression/balance policy.
// Gear tiers, native enemy reference and individual enemy class coefficients.
// Stat roll, encounter count/risk, abilities and acquired player Talents remain
// owned by their native modules and must NOT be applied again here.
(function(root){'use strict';
const tiers=Object.freeze([
 Object.freeze({id:'adventurer',name:'Adventurer',minimum:1,multiplier:1}),
 Object.freeze({id:'veteran',name:'Veteran',minimum:5,multiplier:1.15}),
 Object.freeze({id:'ascendant',name:'Ascendant',minimum:15,multiplier:1.30}),
 Object.freeze({id:'ancient',name:'Ancient',minimum:35,multiplier:1.45}),
 Object.freeze({id:'exalted',name:'Exalted',minimum:70,multiplier:1.60})
]);
function checked(level){if(!Number.isSafeInteger(level)||level<1)throw Error('Invalid Expedition Level');return level;}
function gearTier(level){checked(level);for(let i=tiers.length-1;i>=0;i--)if(level>=tiers[i].minimum)return tiers[i];}
// Stage 6.38 — a SINGLE C-infinity shared enemy growth function with two
// smooth transitions: rapid early growth, a medium gear-acquisition phase,
// then one steady exponential tail. These are calibration CANDIDATE rates.
// The centers E4/E9 are not abrupt gear-tier triggers; the soft transition
// width makes every real-valued Expedition derivative continuous.
// Stage 6.35's 500 real accounts show fast gear growth through E7/E8,
// settling around E9–E12. Do not equate UI Power with actual combat DPS.
// No E-by-E buffs, nerfs, identity-specific curves, hard caps or gear edits.
const ENEMY_EXPONENTIAL_GROWTH=Object.freeze({
 initialReference:.775,
 earlyLogGrowth:.34,      // log slope when a fresh character lacks gear
 middleLogGrowth:.09,     // continuing acquisition of the first gear set
 lateLogGrowth:.0125,     // steady E10+ log slope; still provisional
 earlyTransitionExpedition:4,
 lateTransitionExpedition:9,
 earlyTransitionWidth:1.0,
 lateTransitionWidth:1.4
});
function stableSoftplus(value){
 return value>30?value:value < -30?Math.exp(value):Math.log1p(Math.exp(value));
}
// Integral from 0 to x of 1/(1+exp((t-center)/width)) dt.
// Positive, smooth, naturally saturates; no special E4/E9 branches.
function softElapsed(x,center,width){
 return width*(stableSoftplus(center/width)-stableSoftplus((center-x)/width));
}
function enemyReference(level){
 checked(level);
 const c=ENEMY_EXPONENTIAL_GROWTH,x=level-1;
 const logGrowth=c.lateLogGrowth*x+
  (c.middleLogGrowth-c.lateLogGrowth)*softElapsed(x,c.lateTransitionExpedition-1,c.lateTransitionWidth)+
  (c.earlyLogGrowth-c.middleLogGrowth)*softElapsed(x,c.earlyTransitionExpedition-1,c.earlyTransitionWidth);
 const reference=c.initialReference*Math.exp(logGrowth);
 if(!Number.isFinite(reference))throw Error('Expedition enemy reference exceeds finite range at E'+level);
 return reference;
}
// Stage 6.33 — identity budgets are FIXED for every Expedition.
// Base role coefficients remain independent of encounter pressure below.
// enemyReference(E) is the shared base attribute reference.
const UNITY=Object.freeze({hp:1,atk:1,def:1});
const NORMAL_BASE=Object.freeze({
 minion:Object.freeze({hp:.68,atk:.70,def:.55,interval:1.90}),
 tank:Object.freeze({hp:1.32,atk:.90,def:1.35,interval:1.72}),
 skirmisher:Object.freeze({hp:.96,atk:1.10,def:1,interval:1.42}),
 caster:Object.freeze({hp:.90,atk:1.08,def:1,interval:1.72})
});
// The eight Elite identity bases remain in index.html's ELITE_ARCHETYPES.
// Six Boss identity bases replace the former E1 protection + 2x generic
// boss multiplier. Their raw coefficients no longer depend on Expedition E.
const BOSS_BASE=Object.freeze({
 leech:Object.freeze({hp:1.70,atk:1.90,def:2,interval:1.57}),
 matriarch:Object.freeze({hp:2.40,atk:2.40,def:2,interval:1.56}),
 guardian:Object.freeze({hp:2.22,atk:2.25,def:2,interval:1.60}),
 conductor:Object.freeze({hp:1.89,atk:2.05,def:2,interval:1.58}),
 berserker:Object.freeze({hp:1.88,atk:2.12,def:2,interval:1.57}),
 devourer:Object.freeze({hp:2.05,atk:2.05,def:2,interval:1.62})
});
// Stage 6.42: two absolute leader budgets, not a buff layered on top
// of E1/E10 values. One smooth interpolation bridges the opening's
// limited gear and talents to mature E10 builds; E11+ stays fixed.
// Retires the abrupt E1-only overrides responsible for E1→E2 jumps.
const OPENING_ELITE_BASE=Object.freeze({
 tank:{hp:1.78,atk:.75,def:1.19,interval:1.85},
 berserker:{hp:.89,atk:1.01,def:.90,interval:1.65},
 vampire:{hp:1.19,atk:.84,def:1.04,interval:1.56},
 caster:{hp:1.07,atk:1.07,def:.92,interval:1.64},
 gravecaller:{hp:1.04,atk:.76,def:.86,interval:1.80},
 the_shepherd:{hp:1.18,atk:.87,def:1.18,interval:1.95},
 the_gilded:{hp:1.53,atk:.97,def:1.04,interval:1.93},
 the_headsman:{hp:1.16,atk:1.00,def:.93,interval:2.27}
});
const OPENING_BOSS_BASE=Object.freeze({
 leech:{hp:1.77,atk:1.62,def:2,interval:1.43},
 matriarch:{hp:1.66,atk:1.78,def:2,interval:1.62},
 guardian:{hp:1.68,atk:1.75,def:2,interval:1.56},
 conductor:{hp:1.55,atk:1.76,def:2,interval:1.62},
 berserker:{hp:1.43,atk:1.60,def:2,interval:1.61},
 devourer:{hp:1.85,atk:1.91,def:2,interval:1.62}
});
function leaderIdentityBudget(mature,expedition,style,eliteId){
 checked(expedition);
 const opening=style?OPENING_BOSS_BASE[style]:OPENING_ELITE_BASE[eliteId];
 if(!opening||expedition>=10)return mature;
 const t=(expedition-1)/9,weight=t*t*(3-2*t),out={...mature};
 for(const stat of ['hp','atk','def','interval'])
  out[stat]=opening[stat]*(1-weight)+mature[stat]*weight;
 return out;
}
const ELITE_IDENTITIES=Object.freeze([
 'tank','berserker','vampire','caster','gravecaller','the_shepherd',
 'the_gilded','the_headsman'
]);
// Stage 6.33: production keeps actual enemy mechanics and ordinary game
// integration tests. A separate disposable simulator VM changes this one
// constant to true ONLY for stat-only base calibration. No special abilities,
// encounter Traits/Conditions or Boss modifiers in that isolated VM.
// Risk tiers and encounter counts remain choices in both modes.
const CALIBRATION_STAT_ONLY=false;
function enemyScaling(level,kind,identity=null){
 checked(level);
 if(kind==='normal'&&(identity===null||Object.hasOwn(NORMAL_BASE,identity)))return UNITY;
 if(kind==='elite'&&ELITE_IDENTITIES.includes(identity))return UNITY;
 if(kind==='boss'&&Object.hasOwn(BOSS_BASE,identity))return UNITY;
 throw Error('Invalid native enemy class/identity '+kind+'/'+identity);
}
// B8.9A.7B — approved Low encounter pressure. Separate from native role,
// risk, traits, modifiers and the continuing shared enemyReference(E).
// E10 factors are held above E10 pending the next progression calibration.
const ENCOUNTER_DIFFICULTY=Object.freeze({
 normal:Object.freeze({hp:25,atk:15}),
 elite:Object.freeze({hp:40,atk:25}),
 boss:Object.freeze({hp:60,atk:50})
});
function encounterDifficultyFactors(level,kind){
 checked(level);const p=ENCOUNTER_DIFFICULTY[kind];
 if(!Object.hasOwn(ENCOUNTER_DIFFICULTY,kind))throw Error('Invalid encounter category '+kind);
 const t=Math.max(0,Math.min(1,(level-1)/9))**2;
 return {hpFactor:1+p.hp*t/100,attackFactor:1+p.atk*t/100};
}
// Encounter-local identity, not current target. Weak state never enters saves.
// Start after all native initial budgets and effects; later summons receive
// pressure at the same end-of-tick boundary as the validated Low experiment.
const encounterPressure=new WeakMap();
function beginEncounterDifficulty(run){
 if(!run?.phase1||CALIBRATION_STAT_ONLY)return;
 const leader=run.encounterLeader||run.enemy;
 if(!leader)throw Error('Missing native encounter leader');
 const kind=leader.boss?'boss':leader.miniboss?'elite':'normal';
 encounterPressure.set(run,{...encounterDifficultyFactors(run.tier,kind),seen:new WeakSet()});
 applyEncounterDifficulty(run);
}
function applyEncounterDifficulty(run){
 const state=encounterPressure.get(run);
 if(!state||state.hpFactor===1&&state.attackFactor===1)return;
 const {seen,hpFactor:hf,attackFactor:af}=state;
 const roster=new Set([...(run.enemies||[]),...(run.groupReserve||[]),run.enemy,run.encounterLeader].filter(Boolean));
 for(const e of roster){
  if(seen.has(e)||!(e.hp>0)||!(e.maxhp>0))continue;
  seen.add(e);
  const ratio=Math.min(1,e.hp/e.maxhp);
  if(hf!==1){e.maxhp=Math.max(1,Math.round(e.maxhp*hf));e.hp=Math.max(1,Math.round(e.maxhp*ratio));}
  if(af!==1){
   if(Number.isFinite(e.atk))e.atk=e.atk===0?0:Math.max(1,Math.round(e.atk*af));
   if(Number.isFinite(e.baseAtk))e.baseAtk=e.baseAtk===0?0:Math.max(1,Math.round(e.baseAtk*af));
  }
 }
}
root.WandererExpeditionProgression=Object.freeze({
 tiers,gearTier,enemyReference,ENEMY_EXPONENTIAL_GROWTH,
 NORMAL_BASE,BOSS_BASE,ELITE_IDENTITIES,CALIBRATION_STAT_ONLY,enemyScaling,
 OPENING_ELITE_BASE,OPENING_BOSS_BASE,leaderIdentityBudget,
 ENCOUNTER_DIFFICULTY,encounterDifficultyFactors,beginEncounterDifficulty,applyEncounterDifficulty
});
})(globalThis);
