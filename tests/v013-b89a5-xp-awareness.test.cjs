'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{evaluate}=require('../scripts/v013-b89a5-xp-policy.cjs');
const good={type:'combat',range:[4,8],capabilities:{areaReady:true,weapon:'Bow'},hpRatio:.95,slack:3,carriedBagItems:0};
const fight=(size,xp,seconds,extra={})=>({roomType:'combat',actualWeapon:'Bow',initialEnemies:size,seconds,researchXP:xp,hpMax:100,hpStart:100,hpEnd:95,minHpPct:95,won:true,...extra});
test('off and noneligible rooms receive no XP routing credit',()=>{assert.equal(evaluate('off',good).bonus,0);for(const p of [{type:'elite'},{type:'boss'},{type:'shrine'},{hpRatio:.849},{slack:1},{range:null},{capabilities:{areaReady:false}}])for(const mode of ['count','observed'])assert.equal(evaluate(mode,{...good,...p}).bonus,0);});
test('count arm reproduces prior candidate and is bounded',()=>{assert.equal(evaluate('count',good).bonus,6);assert.equal(evaluate('count',{...good,range:[22,22]}).bonus,12);});
test('observed rate uses same weapon and visible size, limits credit with loot, rejects observed danger',()=>{
 const history=[fight(1,20,10),fight(6,60,8),fight(8,70,10)],x=evaluate('observed',{...good,recentFights:history});assert.equal(x.reason,'observed-rate');assert.equal(x.matched,2);assert(x.estimate>x.reference&&x.bonus>0&&x.bonus<=9);assert(evaluate('observed',{...good,carriedBagItems:3,recentFights:history}).bonus<=6);
 assert.equal(evaluate('observed',{...good,recentFights:history.map(f=>({...f,actualWeapon:'Sword'}))}).reason,'limited-history');
 assert.equal(evaluate('observed',{...good,recentFights:[...history,fight(8,70,10,{minHpPct:20})]}).bonus,0);
 assert.equal(evaluate('observed',{...good,recentFights:[...history,fight(8,0,10,{won:false})]}).bonus,0);
 const slow=[fight(1,40,5),fight(6,40,45),fight(8,40,55)];assert(evaluate('observed',{...good,recentFights:slow}).bonus<x.bonus);
});
