'use strict';
// Research-only XP utility; a lower score is preferred. No native state writes.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const bin=n=>n<=1?0:n<=4?1:n<=12?2:3;
function evaluate(mode,{type,range,capabilities,hpRatio,slack,recentFights=[],carriedBagItems=0}){
 const no=reason=>({bonus:0,reason,eligible:false,matched:0});
 if(mode==='off')return no('off');
 if(type!=='combat')return no('not-normal');
 const lower=Number(range?.[0]),upper=Number(range?.[1]);
 if(!Number.isFinite(lower)||!Number.isFinite(upper)||lower<1||upper<lower)return no('unknown-size');
 if(!capabilities?.areaReady)return no('no-earned-aoe');
 if(hpRatio<.85||slack<2)return no('hp-or-route');
 const countBonus=Math.min(12,3*Math.log2(lower));
 if(mode==='count')return {bonus:countBonus,reason:'visible-count',eligible:true,matched:0,lower,upper};
 if(mode!=='observed')throw Error('Unknown XP policy '+mode);
 // Use only completed observations from this attempt and the actual weapon.
 // Do not infer the upcoming roster or inspect encounter-generation RNG.
 const fights=recentFights.slice(-8).filter(f=>f.roomType==='combat'&&f.actualWeapon===capabilities.weapon&&Number.isFinite(f.initialEnemies)&&Number.isFinite(f.seconds)&&f.seconds>0&&Number.isFinite(f.researchXP)&&f.researchXP>=0&&Number.isFinite(f.hpMax)&&f.hpMax>0&&Number.isFinite(f.hpStart)&&Number.isFinite(f.hpEnd)&&Number.isFinite(f.minHpPct));
 const loss=f=>Math.max(0,(f.hpStart-f.hpEnd)/f.hpMax),dip=f=>Math.max(0,1-f.minHpPct/100);
 const recent=fights.slice(-3);
 if(recent.some(f=>!f.won||loss(f)>.35||dip(f)>.65))return no('recent-danger');
 const match=fights.filter(f=>bin(f.initialEnemies)===bin(upper));
 if(match.some(f=>!f.won||loss(f)>.3||dip(f)>.6))return no('similar-danger');
 const cap=carriedBagItems>0?6:9;
 if(match.length<2||fights.length<3){
  // Limited exploration only: do not claim a precise rate without observations.
  return {bonus:Math.min(cap,countBonus*.4),reason:'limited-history',eligible:true,matched:match.length,lower,upper};
 }
 const rate=xs=>60*xs.reduce((s,f)=>s+f.researchXP,0)/xs.reduce((s,f)=>s+f.seconds,0);
 const estimate=rate(match),reference=rate(fights);
 const ratio=reference>0?estimate/reference:1;
 const danger=mean(match.map(f=>Math.max(loss(f),dip(f)*.45)));
 const riskWeight=clamp(1-danger/.45,0,1);
 // No extra reward for a poorly observed group merely because it is large.
 // The existing native route, contracts, retreat and potion decisions remain.
 const bonus=clamp(countBonus*.4+6*Math.log2(clamp(ratio,.25,4)),0,cap)*riskWeight;
 return {bonus,reason:'observed-rate',eligible:true,matched:match.length,lower,upper,estimate,reference,danger};
}
module.exports={evaluate};
