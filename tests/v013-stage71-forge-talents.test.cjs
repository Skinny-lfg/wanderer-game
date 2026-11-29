'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const create=require('./v012-economy-harness.cjs');
require('../economy/v013-crafting.js');
const C=globalThis.WandererV013Crafting;

test('Stage 7.1 level one starts with no free talent points',()=>{
 const a=create(7101),T=a.talents,p=T.create(),real=a.state().automaticTalents;
 assert(T.valid(p));assert.equal(T.earned(p),0);assert.equal(T.allocate(p,'root_blood'),null);
 assert(T.valid(real),'real Camp startup talent progress must validate');
 assert.equal(T.earned(real),0,'real Camp startup must award zero talent points');
 assert.equal(typeof T.attributePoints,'undefined','manual attribute-point allocation must not exist');
 assert.equal(real.starterPoints,undefined,'real Camp startup must not inject legacy starter bonus');
 const one=T.award(p,T.pointCost(0));assert.equal(T.earned(one),1);assert(T.allocate(one,'root_blood'));
 assert(!Object.prototype.hasOwnProperty.call(p,'starterPoints'),'new characters must not have a starter bonus');
});
test('Stage 7.1 Blueprints unlock only once and never just by clearing a Realm',()=>{
 let p=C.create();assert(C.valid(p));assert(C.unlocked(p,'green_sword'));assert(!C.unlocked(p,'blue_sword'));
 p=C.award(p,{family:'blood',boss:true});assert(!C.unlocked(p,'blue_sword'));
 const next=C.discover(p,'blue_sword');assert(next);assert(C.unlocked(next,'blue_sword'));assert(!C.unlocked(p,'blue_sword'));
 assert.equal(C.discover(next,'blue_sword'),null);
 assert.equal(C.discover(next,'green_sword'),null);
 assert(!C.valid({...next,learnedRecipes:['blue_sword','blue_sword']}));
});
test('Stage 7.1 v013 Blacksmith exposes one randomized Forge without retired upgrade modes',()=>{
 const source=fs.readFileSync('index.html','utf8');
 assert(source.includes("if(phase3CityTab==='blacksmith'){renderForge();"));
 assert(!source.includes('renderV013TierUpgrade'));
 assert(!source.includes('renderForgeEconomyExtras'));
 assert(!source.includes('v013CraftFocus'));
 assert(!source.includes('Legendary Reinforcement'));
 assert(!source.includes('Upgrade Gear'));
 assert(source.includes('Known Blueprints:'));
 assert(!fs.readFileSync('online/v012-expedition-runtime.js','utf8').includes('targetRecipe'),'old tracked route targeting removed');
 assert(source.includes('Undiscovered Blueprints'));
 assert(!source.includes('id="v013TrackRecipe"'));
 assert(!source.includes('starterPoints:2'));
 assert(source.includes("Example stat roll · '+esc(WandererExpeditionProgression.gearTier(price.tier).name)+'"));
});

test('Camp counts both unspent Talent and post-cap Attribute points without granting them early',()=>{
 const source=fs.readFileSync('index.html','utf8');
 assert(source.includes('data-phase3-expedition-step="-1"'));
 assert(source.includes('data-phase3-expedition-step="1"'));
 assert(!source.includes('data-phase3-expedition-level'));
 assert(source.includes('const talentUnspent=Math.max(0,WandererAutomaticTalents.earned(talent)-talent.nodes.length);'));
 assert(!source.includes('v013ProjectPanel(true)'),'Camp must not show Blueprint Collection');
 assert(!source.includes('state.crafting?.targetRecipe'),'retired recipe tracking must not be wired to Camp');
 const T=create(7102).talents;
 const gained=T.award(T.create(),T.pointCost(0));
 assert.equal(T.earned(gained),1);
 assert.equal(T.attributeBudget(gained),0,'attributes cannot be assigned before 100 Talent points');
 assert.equal(T.attributeBudget(T.award(gained,T.xpForPoints(101)-gained.xp)),1,'post-100 XP grants one permanent stat');
 assert.equal(T.earned(gained)-gained.nodes.length,1,'Talent tab notification gains exactly one per level');
});
