'use strict';
// Wanderer v0.13 combat simulation, driven by the real HTML runtime.
// No Firebase, player saves, altered combat constants or fake enemy levels.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const create=require('../tests/v012-economy-harness.cjs');
require('../combat/v012-buildcraft.js');
require('../combat/v012-runes.js'); // Register the dependency before fingerprinting, not on the first Rune fixture.
require('../combat/talent-catalog.js');
require('../combat/talent-graph-next.js');
require('../combat/talent-graph-bridge.js');
require('../combat/talent-graph-runtime.js');
require('../combat/expedition-progression.js');
require('../combat/v013-expedition-foundation.js');
require('../economy/v013-crafting.js');
require('../online/v012-consumables.js');
require('../online/v013-expedition-contracts.js');
require('../online/v013-expedition-conditions.js');
require('../online/v013-boss-modifiers.js');
require('../online/v013-boss-preparation.js');
require('../online/v013-boss-infrastructure.js');
require('../online/v013-boss-abilities.js');
require('../online/v013-enemy-abilities.js');
require('../online/v013-elite-abilities.js');
const F=globalThis.WandererV013ExpeditionFoundation;
const K=globalThis.WandererV013ExpeditionContracts;
const A=globalThis.WandererV013BossAbilities;
const M=globalThis.WandererV013BossModifiers;
const AFFINITIES=Object.freeze(Object.keys(A.PROFILES));
const GROUP_SIZES=Object.freeze([3,12,20]);
const ROLE_EFFECTS=Object.freeze(['baseline','trait','condition','both']);
const RISKS=Object.freeze([0,1,2]);
const T=globalThis.WandererAutomaticTalents;
const AGENT=require('./v013-agent-strategy.cjs');
const P=globalThis.WandererExpeditionProgression;
const byNode=new Map(T.NODES.map(n=>[n.id,n]));
const BUILDS=Object.freeze([
 {id:'blood-fury',name:'Blood/Fury',weapon:'Daggers',families:['blood','fury'],skills:['bleeding_edge','deep_cuts','quick_hands','double_strike','crimson_onslaught']},
 {id:'aegis-radiance',name:'Aegis/Radiance',weapon:'Mace',families:['aegis','radiance'],skills:['guarded_block','barrier_pulse','strong_heart','renewal','sanctuary']},
 {id:'arcane-decay',name:'Arcane/Decay',weapon:'Wand',families:['arcane','decay'],skills:['arcane_focus','mana_spring','corrupting_touch','virulent_rot','hex_bolt'],element:'fire'},
 {id:'blood-decay',name:'Blood/Decay',weapon:'Two-Handed',families:['blood','decay'],skills:['bleeding_edge','deep_cuts','corrupting_touch','virulent_rot','plague_spread']},
  {id:'aegis-sword',name:'Aegis/Radiance Sword & Shield',weapon:'Sword',families:['aegis','radiance'],skills:['guarded_block','barrier_pulse','strong_heart','renewal','sanctuary']},
  {id:'fury-bow',name:'Blood/Fury Archer',weapon:'Bow',families:['blood','fury'],skills:['bleeding_edge','deep_cuts','quick_hands','double_strike','crimson_onslaught']},
  {id:'arcane-storm',name:'Arcane/Decay Lightning Staff',weapon:'Staff',families:['arcane','decay'],skills:['arcane_focus','mana_spring','corrupting_touch','virulent_rot','hex_bolt'],element:'lightning'},
  {id:'arcane-frost',name:'Arcane Frost Staff',weapon:'Staff',families:['arcane'],skills:['arcane_focus','mana_spring','deep_winter'],element:'frost'}
]);
const DEFAULTS=Object.freeze({mode:'encounter',levels:[1,5,15,35,70,100,250,1000],seeds:[9101,9102,9103],builds:BUILDS.map(b=>b.id),points:24,rarity:'Rare',gear:'current',runes:false,tickLimit:4500,
 affinities:[...AFFINITIES],risks:[1],groupSizes:[...GROUP_SIZES],roleEffects:[...ROLE_EFFECTS],boons:'none',contracts:'none',targetPolicy:'focus',output:'reports/v013-simulation-results.json'});
const finitePositive=value=>Number.isSafeInteger(value)&&value>=1;
function parseIntegers(value,label){const values=value.split(',').map(Number);if(!values.length||values.some(n=>!finitePositive(n)))throw Error('Invalid '+label+': '+value);return [...new Set(values)];}
function parseArgs(args){
 const result={...DEFAULTS,levels:[...DEFAULTS.levels],seeds:[...DEFAULTS.seeds],builds:[...DEFAULTS.builds],affinities:[...DEFAULTS.affinities],risks:[...DEFAULTS.risks],groupSizes:[...DEFAULTS.groupSizes],roleEffects:[...DEFAULTS.roleEffects]};
 for(const arg of args){
  const match=/^--([a-z-]+)=(.*)$/.exec(arg);if(!match)throw Error('Expected --option=value: '+arg);
  const [,key,value]=match;
  if(key==='mode'&&['encounter','dungeon','both','traits','bossmods','bossprep','conditions','bosses','enemies','roles','elites'].includes(value))result.mode=value;
  else if(key==='levels')result.levels=parseIntegers(value,'levels');
  else if(key==='seeds')result.seeds=parseIntegers(value,'seeds');
  else if(key==='builds'){
   result.builds=[...new Set(value.split(','))];if(!result.builds.length||result.builds.some(id=>!BUILDS.some(b=>b.id===id)))throw Error('Invalid builds: '+value);
  }
  else if(key==='points'){
   result.points=Number(value);if(!Number.isSafeInteger(result.points)||result.points<0||result.points>100)throw Error('Points must be 0–100 (fixed synthetic account budget): '+value);
  }
  else if(key==='rarity'&&['Common','Uncommon','Rare','Epic'].includes(value))result.rarity=value;
  else if(key==='gear'&&['current','previous'].includes(value))result.gear=value;
  else if(key==='affinities'){result.affinities=[...new Set(value.split(','))];if(!result.affinities.length||result.affinities.some(f=>!AFFINITIES.includes(f)))throw Error('Invalid affinities: '+value);}
  else if(key==='risks'){result.risks=[...new Set(value.split(',').map(Number))];if(!result.risks.length||result.risks.some(r=>!RISKS.includes(r)))throw Error('Invalid risks: '+value);}
  else if(key==='group-sizes'){result.groupSizes=parseIntegers(value,'group-sizes');if(result.groupSizes.some(n=>n<1||n>22))throw Error('Group sizes must be 1–22');}
  else if(key==='role-effects'){result.roleEffects=[...new Set(value.split(','))];if(!result.roleEffects.length||result.roleEffects.some(x=>!ROLE_EFFECTS.includes(x)))throw Error('Invalid role effects: '+value);}
   else if(key==='boons'&&['none','first'].includes(value))result.boons=value;
  else if(key==='contracts'&&['none','first'].includes(value))result.contracts=value;
  else if(key==='target-policy'&&['focus','mechanics','adds','adaptive'].includes(value))result.targetPolicy=value;
  else if(key==='runes'&&['true','false'].includes(value))result.runes=value==='true';
  else if(key==='tick-limit'){result.tickLimit=Number(value);if(!finitePositive(result.tickLimit)||result.tickLimit>100000)throw Error('Invalid tick-limit: '+value);}
  else if(key==='out'&&value)result.output=value;
  else throw Error('Unsupported option: '+arg);
 }
 const base=result.levels.length*result.seeds.length*result.builds.length;
 const factor=result.mode==='bosses'?result.affinities.length*result.risks.length:['enemies','roles'].includes(result.mode)?result.groupSizes.length*(result.mode==='roles'?result.affinities.length*result.roleEffects.length:1):result.mode==='bossmods'?result.affinities.length*result.risks.length*(1+F.CATALOG.bossModifiers.length):result.mode==='traits'?1+F.CATALOG.encounterTraits.length:result.mode==='bossprep'?4:result.mode==='both'?3:result.mode==='encounter'||result.mode==='conditions'?3:1;
 if(base*factor>3000)throw Error('Simulation matrix too large (maximum 3000 native scenarios)');
 return result;
}
function talentPlan(build,points){
 if(!Number.isSafeInteger(points)||points<0||points>100)throw Error('Invalid Talent Tree point budget');
 let progress={...T.create(),xp:T.xpForPoints(points)};
 if(points===0)return progress; // The real first Expedition starts with zero permanent points.
 for(const id of build.skills){
  const saved=progress,visiting=new Set();
  if(!byNode.has(id)||byNode.get(id).pending)throw Error('Retired or unavailable controlled talent: '+id);
  function add(key){
   if(progress.nodes.includes(key))return;
   const n=byNode.get(key);if(!n||n.pending)throw Error('Unknown or unavailable current Talent Tree node: '+key);
   if(visiting.has(key))throw Error('Talent graph dependency cycle: '+key);
   visiting.add(key);
   if(n.requires)add(n.requires);
   for(const dep of n.prerequisites||[])add(dep);
   if(n.anyRequires&&!n.anyRequires.some(dep=>progress.nodes.includes(dep)))add(n.anyRequires[0]);
   if(n.element&&n.element!=='arcane'&&progress.element!==n.element){
    add('element_choice');
    const selected=T.selectElement(progress,n.element);
    if(!selected)throw Error('Talent element selection failed: '+n.element);
    progress=selected;
   }
   const next=T.allocate(progress,key);
   if(!next)throw Error('INSUFFICIENT_POINTS '+key);
   progress=next;visiting.delete(key);
  }
  try{add(id);}catch(error){
   if(!String(error.message).startsWith('INSUFFICIENT_POINTS'))throw error;
   // Insufficient points are not free talents. Preserve valid partial builds instead.
   progress=saved;
  }
 }
 if(build.element&&progress.nodes.includes('element_choice')){
  const selected=T.selectElement(progress,build.element);
  if(!selected)throw Error('Invalid build element '+build.element);
  progress=selected;
 }
 // Finish a comparable fixed-budget test build with currently purchasable nodes
 // from its listed Affinities; never fabricate skills or bypass T.allocate().
 const goal=Math.min(points,24);
 for(let pass=0;pass<goal&&progress.nodes.length<goal;pass++){
  let changed=false;
  for(const node of T.NODES){
   if(progress.nodes.length>=goal)break;
   if(node.pending||node.family&&!build.families.includes(node.family)||node.pair&&!node.pair.every(f=>build.families.includes(f)))continue;
   if(node.element&&node.element!=='arcane'&&node.element!==(progress.element||'arcane'))continue;
   if(progress.nodes.includes(node.id))continue;
   const next=T.allocate(progress,node.id);
   if(next){progress=next;changed=true;}
  }
  if(!changed)break;
 }
 if(!T.valid(progress))throw Error('Invalid v0.13 permanent talent allocation');
 return progress;
}
function gearLevel(level,mode){
 if(mode!=='previous')return level;
 const tiers=P.tiers;const index=tiers.findIndex(t=>t.id===P.gearTier(level).id);
 if(index<=0)return Math.max(1,level-1);
 return tiers[index-1].minimum;
}
// Hash native rolled equipment without exposing player data; protects future balance comparisons.
function equipmentFingerprint(a,{excludeOffhand=false,excludeArmor=false}={}){
 // Item IDs include a Date.now() prefix in normal gameplay; never hash these
 // ephemeral identifiers or identical seeded gear would appear different.
 const gear=a.state().equip;
 const rolls=Object.keys(gear).sort().filter(slot=>(!excludeOffhand||slot!=='offhand')&&(!excludeArmor||!['helm','armor','gloves','boots','belt'].includes(slot))).map(slot=>{
  const item=gear[slot];
  if(!item)return [slot,null];
  const {id,...stats}=item;
  return [slot,stats];
 });
 return crypto.createHash('sha256').update(JSON.stringify(rolls)).digest('hex');
}
function prepare(level,build,seed,opts,desiredRisk=undefined,desiredFamily=undefined){
 if(desiredFamily!==undefined&&!AFFINITIES.includes(desiredFamily))throw Error('Unknown Boss Affinity '+desiredFamily);
 if(desiredRisk!==undefined&&!RISKS.includes(desiredRisk))throw Error('Unknown Realm risk '+desiredRisk);
 const gearE=gearLevel(level,opts.gear);
 // Stage 6.23: isolated earned-account COMBAT fixture. Data must come from
 // a native onCamp checkpoint (E already unlocked); never reroll, synthesize
 // affixes, grant Talents or pretend this is a naturally reached Boss room.
 const earned=opts.earnedCheckpoint||null;
 if(opts.stageB86c1RewardSources!==undefined&&(!opts.stageB86cReplay||!opts.stageB86c1RewardSources||Object.keys(opts.stageB86c1RewardSources).sort().join(',')!=='online/v012-expedition-runtime.js,online/v012-persistence-runtime.js'||Object.values(opts.stageB86c1RewardSources).some(v=>typeof v!=='string'||!v.includes('B86C1_RESEARCH'))))throw Error('Invalid B8.6C.1 isolated reward sources');
 if(opts.stageB86cReplay!==undefined&&(opts.stageB86cReplay!==true||!earned||opts.lockScenarioStreams!==true||opts.boons!=='none'||opts.contracts!=='none'))throw Error('Invalid B8.6C detached replay fixture');
 const handStudy=opts.stageB32D8Hands;
 if(handStudy!==undefined){
  if(!earned||opts.lockScenarioStreams!==true||!['owned','reference'].includes(handStudy.origin)||!handStudy.weapon?.id||handStudy.weapon.slot!=='weapon')throw Error('Invalid B3.2D.8 detached hand study');
  if(['Two-Handed','Bow','Staff'].includes(handStudy.weapon.subtype)&&handStudy.offhand)throw Error('Illegal two-handed B3.2D.8 pair');
  if(handStudy.offhand&&handStudy.offhand.slot!=='offhand')throw Error('Illegal offhand slot');
  const next={...earned.equip,weapon:handStudy.weapon,offhand:handStudy.offhand||null},items=Object.values(next).filter(Boolean);
  if(new Set(items.map(x=>x.id)).size!==items.length||items.filter(x=>x.rarity==='Legendary').length>2)throw Error('Illegal B3.2D.8 equipment');
  if(handStudy.origin==='owned'){
   const owned=[...Object.values(earned.equip).filter(Boolean),...(earned.ownedStash||[])];
   for(const item of [handStudy.weapon,handStudy.offhand].filter(Boolean)){
    const old=owned.find(x=>x.id===item.id);
    if(!old||JSON.stringify({...old,slot:item.slot,subtype:old.subtype==='Off-Hand Dagger'?'Daggers':old.subtype})!==JSON.stringify(item)&&JSON.stringify(old)!==JSON.stringify(item))throw Error('Unowned or modified B3.2D.8 hand item');
   }
  }else if(![handStudy.weapon,handStudy.offhand].filter(Boolean).every(x=>x.rarity===opts.rarity&&x.tier===globalThis.WandererV013Crafting.tierBand(gearE)))throw Error('Reference hand tier or rarity mismatch');
 }
 if(earned){
  const replay=opts.stageB86cReplay===true;
  if((replay?(!Number.isSafeInteger(earned.level)||earned.level<level||earned.unlocked<earned.level):earned.level!==level)||earned.unlocked<level||
     !earned.equip||!earned.equip.weapon||
     !earned.automaticTalents||!T.valid(earned.automaticTalents)||
     T.earned(earned.automaticTalents)!==opts.points||
     !Array.isArray(earned.runes)||!Array.isArray(earned.runeSlots)||
     opts.runes||opts.anchorRuneFixture!==undefined||Object.hasOwn(opts,'armorType')||
     Object.hasOwn(opts,'offhandType')||Object.hasOwn(opts,'offhandEpicTrait')||
     build.weapon!==earned.equip.weapon.subtype)
   throw Error('Invalid earned native Stage 6.23 checkpoint');
 }
 // Stage 6.12 may supply a *native-validated* TalentGraph profile from the
 // independent controlled-build planner. This does NOT represent earned XP.
 const talents=earned?earned.automaticTalents:opts.controlledTalents||talentPlan(build,opts.points);
 if(earned&&opts.controlledTalents&&
    JSON.stringify(opts.controlledTalents)!==JSON.stringify(talents))
  throw Error('Earned Talents cannot be replaced in a matched Stage 6.23 fixture');
 if(opts.stageE10ArmorVariant!==undefined&&(earned||!opts.armorType||!['Cloth','Leather','Plate'].includes(opts.stageE10ArmorVariant)))throw Error('Invalid isolated armor variant');
 if(opts.controlledTalents&&(!T.valid(talents)||
     T.earned(talents)!==opts.points||talents.nodes.length>opts.points))
  throw Error('Controlled talents must be a valid live v15 graph at exactly the requested point budget');
 if(Object.hasOwn(opts,'armorType')&&!['Cloth','Leather','Plate'].includes(opts.armorType))
  throw Error('Invalid controlled armor family');
 // Adjacent seeds can produce correlated realm drafts. Preserve the historical first 48 attempts,
 // then use a deterministic avalanche of the original seed and attempt index.
 const realmSeed=attempt=>{
  if(attempt<48)return (seed+attempt)>>>0||1;
  let x=(seed^Math.imul(attempt+1,0x9e3779b9))>>>0;
  x=Math.imul(x^(x>>>16),0x85ebca6b);x=Math.imul(x^(x>>>13),0xc2b2ae35);
  return (x^(x>>>16))>>>0||1;
 };
 for(let attempt=0;attempt<(desiredFamily?256:1);attempt++){
  const resolvedSeed=realmSeed(attempt);
  // Freeze wall-clock-dependent IDs as well as native RNG for exact replay.
   // Stage 6.17 diagnosis only: substitute the enemy roster module inside the
    // isolated VM, never in gameplay files, to run native combat with one
    // explicitly varied roster rule. All other native modules stay untouched.
    if(opts.stage617RosterSource!==undefined&&(typeof opts.stage617RosterSource!=='string'||
       !opts.stage617RosterSource.includes('WandererV013EnemyRoster')))
      throw Error('Invalid Stage 6.17 test-only enemy roster source');
    if(opts.stage619BaselineRuntime!==undefined&&
      (typeof opts.stage619BaselineRuntime!=='string'||!opts.stage619BaselineRuntime.includes('function enemyFor(')||
       !opts.stage619BaselineRuntime.includes('WandererV012CombatRuntime')))
      throw Error('Invalid Stage 6.19 test-only native combat baseline');
    // Stage 6.24C controlled before/after: only the single native
    // progression policy changes in an isolated VM. Actor identity, player
    // gear, Talents, RNG, map and combat engine remain exactly the same.
    if(opts.stage624cProgressionSource!==undefined&&
       (typeof opts.stage624cProgressionSource!=='string'||
        !opts.stage624cProgressionSource.includes('function enemyScaling(')||
        !opts.stage624cProgressionSource.includes('WandererExpeditionProgression')))
      throw Error('Invalid isolated Stage 6.24C native progression source');
    if(opts.stage648b1ExpeditionSource!==undefined&&(typeof opts.stage648b1ExpeditionSource!=='string'||!opts.stage648b1ExpeditionSource.includes('function phase1WaveWon(')))throw Error('Invalid Stage 6.48B.1 VM-only expedition source');
    if(opts.stage648c1BuildcraftSource!==undefined&&(typeof opts.stage648c1BuildcraftSource!=='string'||!opts.stage648c1BuildcraftSource.includes('WandererV012Buildcraft')))throw Error('Invalid Stage 6.48C.1 diagnostic buildcraft source');
    if(opts.stage648c2cGearStatsSource!==undefined&&(typeof opts.stage648c2cGearStatsSource!=='string'||!opts.stage648c2cGearStatsSource.includes('WandererV012GearStats')))throw Error('Invalid Stage 6.48C.2C isolated stat source');
    if(opts.stage648c2eManaRuntimeSource!==undefined){
      if(opts.stage648ManaAudit!==true||opts.stage619BaselineRuntime!==undefined||typeof opts.stage648c2eManaRuntimeSource!=='string'||!opts.stage648c2eManaRuntimeSource.includes('WandererV012CombatRuntime')||!opts.stage648c2eManaRuntimeSource.includes('stage648ManaRegenActual'))throw Error('Invalid Stage 6.48C.2E observer-only combat runtime source');
    }
    // Explicit VM-only armor/Mana candidate sources, never used by normal gameplay.
    if(opts.stageArmorCoreSource!==undefined&&(typeof opts.stageArmorCoreSource!=='string'||!opts.stageArmorCoreSource.includes('WandererV012CombatCore')))throw Error('Invalid armor diagnostic core');
    if(opts.stageArmorRuntimeSource!==undefined&&(opts.stage619BaselineRuntime!==undefined||opts.stage648c2eManaRuntimeSource!==undefined||typeof opts.stageArmorRuntimeSource!=='string'||!opts.stageArmorRuntimeSource.includes('WandererV012CombatRuntime')))throw Error('Invalid armor diagnostic runtime');
    if(opts.anchorSpreadResearch!==undefined&&(opts.anchorSpreadResearch!==true||opts.mode!=='encounter'||typeof opts.anchorSpreadBoonSource!=='string'||!opts.anchorSpreadBoonSource.includes('WandererV013ExpeditionBoons')||typeof opts.anchorSpreadBoon!=='boolean'))throw Error('Invalid isolated DoT spread study');
    const overrides={
      ...(opts.stageB86c1RewardSources||{}),
      ...(opts.anchorSpreadResearch===true?{'online/v013-expedition-boons.js':opts.anchorSpreadBoonSource}:{}),
      ...(opts.stageArmorCoreSource===undefined?{}:{'combat/v012-combat-core.js':opts.stageArmorCoreSource}),
      ...(opts.stageArmorRuntimeSource===undefined?{}:{'combat/v012-combat-runtime.js':opts.stageArmorRuntimeSource}),
      ...(opts.stage648c2cGearStatsSource===undefined?{}:{'combat/v012-gear-stats.js':opts.stage648c2cGearStatsSource}),
      ...(opts.stage648c1BuildcraftSource===undefined?{}:{'combat/v012-buildcraft.js':opts.stage648c1BuildcraftSource}),
      ...(opts.stage648b1ExpeditionSource===undefined?{}:{'online/v012-expedition-runtime.js':opts.stage648b1ExpeditionSource}),
      ...(opts.stage617RosterSource===undefined?{}:{'online/v013-enemy-roster.js':opts.stage617RosterSource}),
      ...(opts.stage619BaselineRuntime===undefined?{}:{'combat/v012-combat-runtime.js':opts.stage619BaselineRuntime}),
      ...(opts.stage648c2eManaRuntimeSource===undefined?{}:{'combat/v012-combat-runtime.js':opts.stage648c2eManaRuntimeSource}),
      ...(opts.stage624cProgressionSource===undefined?{}:{'combat/expedition-progression.js':opts.stage624cProgressionSource})
    };
    const a=create(resolvedSeed,undefined,overrides, {recordModules:opts.recordModules,skipPersistence:true,measure:opts.measure===true,now:1720000000000+resolvedSeed});
  if(earned){
   // Clone complete items, their original ID/affix/trait and real earned runes.
   // The later arena-style encounter is deliberately staged, never played
   // as a claim of a naturally traversed Expedition.
   a.state().equip=JSON.parse(JSON.stringify(earned.equip));
   if(handStudy!==undefined){a.state().equip.weapon=JSON.parse(JSON.stringify(handStudy.weapon));a.state().equip.offhand=handStudy.offhand?JSON.parse(JSON.stringify(handStudy.offhand)):null;}
   a.state().runes=JSON.parse(JSON.stringify(earned.runes));
   a.state().runeSlots=[...earned.runeSlots];
  }else a.setup(gearE,build.weapon,opts.rarity);
  // Roll real native gear at the same Expedition tier and requested rarity.
  // Never manufacture numeric affixes or copy a ready-made test stat block.
  if(!earned&&opts.armorType){
   for(const slot of ['helm','armor','gloves','boots','belt']){
    const item=a.makeItem(gearE,slot,null,'loot',opts.armorType,opts.rarity);
    if(item.slot!==slot||item.armorType!==opts.armorType)
     throw Error('Native armor class roll rejected: '+slot+'/'+opts.armorType);
    a.state().equip[slot]=item;
   }
  }
  // B3.1A: fixed non-hand native rolls; roll the primary before the secondary.
  if(opts.stageB31ALoadout!==undefined){
   const type=opts.stageB31ALoadout;
   if(earned||opts.stageB31WeaponVariant!==undefined||!Object.hasOwn(opts,'offhandType')||!['Sword','Mace','Daggers','Two-Handed','Bow','Wand','Staff'].includes(type))throw Error('Invalid B3.1A loadout fixture');
   if(['Two-Handed','Bow','Staff'].includes(type)&&opts.offhandType!==null)throw Error('Two-handed B3.1A loadout cannot have an offhand');
   const item=a.makeItem(gearE,'weapon',null,'loot',type,opts.rarity);
   if(item.slot!=='weapon'||item.subtype!==type)throw Error('Native B3.1A primary roll rejected');
   a.state().equip.weapon=item;
  }
  if(!earned&&Object.hasOwn(opts,'offhandType')){
   // Controlled native gear roll, not an item earned in natural progression.
   // Keep all non-Off-Hand equipment unchanged across the paired variants.
   if(['Bow','Staff','Two-Handed'].includes(opts.stageB31ALoadout??build.weapon)&&opts.offhandType!==null)throw Error('Off-Hand not compatible with two-handed weapon');
   if(!['Shield','Orb','Tome','Charm','Off-Hand Dagger',null].includes(opts.offhandType))throw Error('Invalid controlled Off-Hand type');
   a.state().equip.offhand=opts.offhandType?a.makeItem(gearE,'offhand',null,'loot',opts.offhandType,opts.rarity):null;
   if(Object.hasOwn(opts,'offhandEpicTrait')){
    // null is a deliberate trait-free Epic control, not a random Epic roll.
    const allowed={Orb:'ward',Tome:'echoing_recall',Charm:'heartbloom'};
    if(opts.rarity!=='Epic'||!Object.hasOwn(allowed,opts.offhandType)||
      ![null,allowed[opts.offhandType]].includes(opts.offhandEpicTrait))
     throw Error('Invalid controlled Epic trait for '+opts.offhandType);
    a.state().equip.offhand.v013Trait=opts.offhandEpicTrait;
   }
  }else if(!earned&&Object.hasOwn(opts,'offhandEpicTrait'))throw Error('Epic trait requires an explicit Off-Hand type');
  // Diagnostic: roll alternate armor after baseline gear, preserving all other items.
  if(opts.stageE10ArmorVariant&&opts.stageE10ArmorVariant!==opts.armorType){
   for(const slot of ['helm','armor','gloves','boots','belt']){
    const item=a.makeItem(gearE,slot,null,'loot',opts.stageE10ArmorVariant,opts.rarity);
    if(item.slot!==slot||item.armorType!==opts.stageE10ArmorVariant)throw Error('Native alternate armor roll rejected '+slot);
    a.state().equip[slot]=item;
   }
  }
  // B3.1 diagnostic: same native starting gear and empty offhand; reroll only the primary slot.
  if(opts.stageB31WeaponVariant!==undefined){
   if(earned||opts.offhandType!==null||!['Sword','Mace','Daggers','Two-Handed','Bow','Wand','Staff'].includes(opts.stageB31WeaponVariant))throw Error('Invalid B3.1 weapon-only fixture');
   const item=a.makeItem(gearE,'weapon',null,'loot',opts.stageB31WeaponVariant,opts.rarity);
   if(item.slot!=='weapon'||item.subtype!==opts.stageB31WeaponVariant)throw Error('Native B3.1 weapon roll rejected');
   a.state().equip.weapon=item;
  }
  // B3.2D.1: same native roll pool for every alternative, then select five
  // armor pieces. All hands, accessories, talents and scenario streams fixed.
  if(opts.stageB32D1ArmorMix!==undefined){
   const slots=['helm','armor','gloves','boots','belt'],types=['Cloth','Leather','Plate'],mix=opts.stageB32D1ArmorMix;
   if(earned||!Array.isArray(mix)||mix.length!==slots.length||mix.some(x=>!types.includes(x))||opts.stageE10ArmorVariant!==undefined||opts.lockScenarioStreams!==true)throw Error('Invalid B3.2D.1 controlled armor fixture');
   const pool={};
   for(const slot of slots){pool[slot]={};for(const type of types){
    const item=a.makeItem(gearE,slot,null,'loot',type,opts.rarity);
    if(item.slot!==slot||item.armorType!==type||item.rarity!==opts.rarity||!Number.isFinite(item.v013Budget))throw Error('Native armor pool mismatch '+slot+'/'+type);
    pool[slot][type]=item;
   }}
   for(const [i,slot] of slots.entries())a.state().equip[slot]=pool[slot][mix[i]];
  }
  // Stage 9.2 only: hold native route, draft, control and combat RNG streams fixed
  // AFTER gear rolls. Gear rarity must not silently change the test encounter.
  // Harness streams are deterministic test controls, not gameplay overrides.
  if(opts.lockScenarioStreams===true){
   const stream=salt=>((Math.imul((resolvedSeed^salt)>>>0,1664525)+1013904223)>>>0)||1;
   a.streams(stream(0x1afc9081),stream(0x2b6e5d73),stream(0x3c8e193b),stream(0x4d29b145));
  }
  a.state().automaticTalents={...talents,nodes:[...talents.nodes]};
  if(!T.valid(a.state().automaticTalents))
   throw Error('Controlled native TalentGraph changed during fixture setup');
  if(opts.anchorRuneFixture!==undefined){
   const specs=opts.anchorRuneFixture,R=globalThis.WandererV012Runes;
   if(opts.runes||!Array.isArray(specs)||specs.length>3||new Set(specs.map(r=>r.family)).size!==specs.length||specs.some(r=>!R.FAMILIES.some(f=>f.id===r.family)||!R.RARITIES.includes(r.rarity)||!Number.isSafeInteger(r.tier)||r.tier<1||r.tier>level))throw Error('Invalid controlled Anchor Rune fixture');
   const st=a.state();st.runes=specs.map(r=>a.makeRune(r.family,r.tier,r.rarity));st.runeSlots=[null,null,null];
   for(let i=0;i<st.runes.length;i++)if(!a.runes.equip(st.runes[i].id,i))throw Error('Native Shrine rejected controlled Anchor Rune');
  }
  if(opts.runes){const st=a.state(),families=build.families||[];const picks=families.includes('arcane')?['archmage','clarity','efficiency']:families.includes('aegis')?['bastion','bulwark','guard']:families.includes('decay')?['corruption','abyss','bastion']:['execution','haste',families.includes('blood')?'corruption':'devastation'];st.runes=picks.map(k=>a.makeRune(k,gearE,opts.rarity));st.runeSlots=st.runes.map(r=>r.id);}
  a.setUnlocked(opts.stageB86cReplay===true?earned.unlocked:level);a.start(level,true);
  const c=a.controller(),g=c.state;
  if(g.expedition!==level||!g.dungeon?.cards?.length)throw Error('Current native v0.13 Dungeon unavailable at E'+level);
  const cards=g.dungeon.cards;
  const card=desiredRisk!==undefined?(cards[desiredRisk]?.family===desiredFamily||desiredFamily===undefined?cards[desiredRisk]:null):
   desiredFamily?cards.find(x=>x.family===desiredFamily):
   [...cards].sort((x,y)=>Number(x.family!==build.families[0])-Number(y.family!==build.families[0])||x.risk-y.risk)[0];
  if(!card)continue; // Keep the real generated Realm card: never rewrite its Affinity.
  c.chooseRealm(card.id);
  if(opts.contracts==='first'){
   const offer=c.offerContracts(a.state().crafting?.learnedRecipes||[]);
   if(!offer?.ids?.length)throw Error('Native Contract offers unavailable');
   c.chooseContract(offer.ids[0]);
  }
  const boss=A.profileFor(card.family);
  if(!boss||boss.style!==F.BOSS_STYLE_BY_AFFINITY[card.family])throw Error('Boss roster drift for '+card.family);
  return {a,c,g,card,gearE,resolvedSeed,seedShift:attempt,plannedPoints:opts.points,allocatedPoints:talents.nodes.length};
 }
 throw Error('No natural Realm card matches '+desiredFamily+' and risk '+desiredRisk+' within 256 deterministic seeds (base '+seed+')');
}
// Controlled player clicks. Does not change native AI, stats, status effects or RNG.
function selectTarget(run,policy='focus'){
 if(!['focus','mechanics','adds'].includes(policy))throw Error('Unknown target policy');
 const current=run?.enemy;
 if(!run||run.status!=='fight'||!run.enemies?.length||policy==='focus')return current;
 const alive=run.enemies.filter(e=>e&&e.hp>0);if(!alive.length)return current;
 const boss=run.encounterLeader?.boss&&run.encounterLeader.hp>0?run.encounterLeader:null;
 const elite=run.encounterLeader?.miniboss&&run.encounterLeader.hp>0?run.encounterLeader:null;
 const leader=boss||elite,guards=alive.filter(e=>!e.boss&&!e.miniboss);
 if(policy==='adds')return guards[0]||leader||alive[0];
 if(boss){
  if(boss.bossStyle==='leech'){const thrall=alive.find(e=>e.stage84Minion==='blood');if(thrall)return thrall;}
  if(boss.bossStyle==='devourer'){const fragment=alive.find(e=>e.stage84Minion==='radiance');if(fragment)return fragment;}
  if(boss.bossStyle==='conductor'){const node=alive.find(e=>e.stage84Node);if(node)return node;}
  if(boss.bossStyle==='matriarch'){const brood=alive.filter(e=>e.stage84Minion==='decay');if(brood.length>=2)return brood[0];}

  return boss;
 }
 if(elite)return elite;
 return alive.find(e=>e.role==='caster')||(current?.hp>0&&alive.includes(current)?current:alive[0]);
}
// Detached snapshot: no additional RNG calls, stat recalculation or UI actions.
function combatSnapshot(a,c){
 const p=a.state(),r=p.run,g=c.state;
 return JSON.parse(JSON.stringify({
  equipment:p.equip,talents:p.automaticTalents,runes:p.runes,runeSlots:p.runeSlots,
  build:a.build(),room:g.selected,realm:g.dungeon?.realm,foundation:g.dungeon?.foundationState,
  stage:g.stage,run:r,results:a.results()
 }));
}
function fight(a,c,limit,targetPolicy='focus',measure=false,resourceAudit=false,stalemateAudit=null){
 const r=a.state().run;
 if(!r||r.status!=='fight')throw Error('Expected native combat encounter');
 const initialStateSha256=crypto.createHash('sha256').update(JSON.stringify(combatSnapshot(a,c))).digest('hex');
 const vanguardEncounter=c.state.selected?.vanguard===true;
 const startedAt=r.combatSeconds||0;
 const nativeBefore=measure?{...a.measured}:null;
 const activationBefore=measure?Object.fromEntries(Object.entries(a.build()?.runtime?.passiveTelemetry||{}).map(([id,v])=>[id,v.activations||0])):null;
 const startBarrier=measure?Number(r.barrier)||0:null;
 const startHp=r.hp,startMp=r.mp,startedTier=r.tier,leader=r.encounterLeader||r.enemy;
 let audit=null,mpValue=r.mp;if(resourceAudit){audit={gained:0,lost:0,min:mpValue,max:mpValue,atCapSeconds:0,belowOneSeconds:0};Object.defineProperty(r,'mp',{configurable:true,enumerable:true,get(){return mpValue;},set(v){if(!Number.isFinite(v))throw Error('Non-finite Mana');const delta=v-mpValue;if(delta>0)audit.gained+=delta;else audit.lost-=delta;mpValue=v;audit.min=Math.min(audit.min,v);audit.max=Math.max(audit.max,v);}});}
 const profile=A.profileForStyle(leader?.bossStyle),sourceActors=[...(r.enemies||[r.enemy]),...(r.groupReserve||[])].filter(Boolean);
 const initialRoles=Object.fromEntries(['minion','tank','skirmisher','caster','boss','elite'].map(role=>[role,sourceActors.filter(e=>(e.boss?'boss':e.miniboss?'elite':e.role)===role).length]));
 const initialEnemies=r.initialMobCount||r.totalMobCount||sourceActors.length;
 const roster=sourceActors.map(e=>({name:e.name,role:e.boss?'boss':e.miniboss?'elite':e.role,ability:e.stage81?.name||null,affinity:e.stage81?.family||null,attackEvery:e.attackEvery,maxHp:e.maxhp,attack:e.atk,defense:e.def}));
 const unseenReserve=new Set(r.groupReserve||[]);
 const initialVisible=(r.enemies||[r.enemy]).filter(e=>e?.hp>0).length,initialReserve=(r.groupReserve||[]).filter(e=>e?.hp>0).length;
 let peakLiving=sourceActors.filter(e=>e.hp>0).length,peakVisible=(r.enemies||[r.enemy]).filter(e=>e?.hp>0).length;
 let firstKillSeconds=null;let ticks=0,targetSwitches=0,minimumHp=r.maxhp>0?r.hp/r.maxhp:0;
 const principal=e=>e?.hp>0&&['tank','skirmisher','caster'].includes(e.role)&&!e.boss&&!e.miniboss;
 const active=()=>r.enemies||[r.enemy];
 const initialPrincipals=active().filter(principal).length,initialReservePrincipals=(r.groupReserve||[]).filter(principal).length;
 let underfilledSeconds=0,peakPrincipals=initialPrincipals,principalSeconds=0,threePrincipalSeconds=0,minionOnlySeconds=0,firstPrincipalKill=null,firstMinionKill=null;
 const agentCapabilities=targetPolicy==='adaptive'?AGENT.classify({
  equipment:a.state().equip,talents:a.state().automaticTalents,build:a.build(),stats:a.baseStats()}):null;
 let surrenderDecision=null;
 if(stalemateAudit)stalemateAudit.observe(r,0,c.state.stage);
 while(r.status==='fight'&&c.state.stage==='combat'&&r.hp>0&&ticks<limit){
  // For controlled policy comparisons, isolate agent clicks. All scenarios
  // still run the identical native combat engine, enemy AI and damage rules.
  if(targetPolicy==='adaptive'){
   if(ticks%8===0){
    const baseline=selectTarget(r,'mechanics');
    const next=AGENT.selectTarget(r,agentCapabilities,baseline);
    if(next&&a.selectCombatTarget(r,next))targetSwitches++;
   }
  }else{
   const next=selectTarget(r,targetPolicy);
   if(a.selectCombatTarget(r,next))targetSwitches++;
  }
  const beforeTime=r.combatSeconds||0,activeBefore=measure?active().filter(e=>e?.hp>0):[],principalBefore=activeBefore.filter(principal).length;
  a.tick();ticks++;
  if(audit){const dt=Math.max(0,(r.combatSeconds||0)-beforeTime);if(r.mp>=r.maxmp-1e-8)audit.atCapSeconds+=dt;if(r.mp<1)audit.belowOneSeconds+=dt;}
  if(measure){const dt=Math.max(0,(r.combatSeconds||0)-beforeTime);principalSeconds+=principalBefore*dt;if(activeBefore.length<4&&activeBefore.length>0&&r.groupReserve?.length)underfilledSeconds+=dt;if(principalBefore>=3)threePrincipalSeconds+=dt;if(activeBefore.length&&principalBefore===0)minionOnlySeconds+=dt;peakPrincipals=Math.max(peakPrincipals,active().filter(principal).length);if(firstPrincipalKill===null&&sourceActors.some(e=>['tank','skirmisher','caster'].includes(e.role)&&e.hp<=0))firstPrincipalKill=(r.combatSeconds||0)-startedAt;if(firstMinionKill===null&&sourceActors.some(e=>e.role==='minion'&&e.hp<=0))firstMinionKill=(r.combatSeconds||0)-startedAt;}
  if(firstKillSeconds===null&&sourceActors.some(e=>e.hp<=0))firstKillSeconds=(r.combatSeconds||0)-startedAt;for(const mob of r.enemies||[])unseenReserve.delete(mob);minimumHp=Math.min(minimumHp,Math.max(0,r.hp)/(r.maxhp||1));peakLiving=Math.max(peakLiving,(r.enemies||[r.enemy]).filter(e=>e?.hp>0).length+(r.groupReserve||[]).filter(e=>e?.hp>0).length);peakVisible=Math.max(peakVisible,(r.enemies||[r.enemy]).filter(e=>e?.hp>0).length);
  if(stalemateAudit){surrenderDecision=stalemateAudit.observe(r,ticks,c.state.stage);if(surrenderDecision)break;}
 }
 if(audit)Object.defineProperty(r,'mp',{value:mpValue,writable:true,enumerable:true,configurable:true});
 const metrics=r.metrics||{},died=c.state.stage==='failed'||r.hp<=0,timedOut=!died&&r.status==='fight'&&ticks>=limit;
 const row={magicAdaptiveMetrics:Object.fromEntries(Object.entries(metrics).filter(([k])=>/^(arcane_nova|mana_convergence|frost_resonance|glacial_echo|frostStacks|frostFreezes|frostBossDelays|shatterActivations|controlled_burn|cinder_focus|static_focus|storm_conductor)/.test(k))),decayTalentMetrics:Object.fromEntries(Object.entries(metrics).filter(([k])=>/^(decayPrimaryPaid|contagiousTouch|corruptionNova|corruptionOverflow|soulDrain|corruptionCycle|terminalDecay|rotguard)/.test(k))),defensiveTalentMetrics:Object.fromEntries(Object.entries(metrics).filter(([k])=>/^(vital_pulse|living_force|livingForce|grasping_roots|steadfastGuard|storedForce)/.test(k))),graveBloomMetrics:Object.fromEntries(Object.entries(metrics).filter(([k])=>k.startsWith('graveBloom'))),weaponStatusMetrics:Object.fromEntries(Object.entries(metrics).filter(([k])=>/^(carrion|secondary(Bleed|Rot|Sunder|EquipmentStatus))/.test(k))),firstKillSeconds:firstKillSeconds,initialStateSha256,vanguardEncounter,targetPolicy,tier:startedTier,type:leader?.boss?'boss':leader?.miniboss?'elite':'combat',bossId:profile?.id||null,bossAffinity:profile?Object.keys(A.PROFILES).find(f=>A.PROFILES[f]===profile):null,bossName:profile?.name||null,bossStyle:leader?.bossStyle||null,eliteType:leader?.eliteType||null,initialRoles,roster,initialVisible,initialReserve,peakLivingEnemies:peakLiving,peakVisibleEnemies:peakVisible,targetPolicy,targetSwitches,traitId:r.encounterTraitId||null,traitRegrowthHealing:Math.round(metrics.traitRegrowthHealing||0),traitDeathPulse:Math.round(metrics.traitDeathPulse||0),bossModifierIds:[...(r.bossModifierIds||[])],bossPulseTriggers:Math.round(metrics.bossPulseTriggers||0),bossFrenzyTriggers:Math.round(metrics.bossFrenzyTriggers||0),bossPreparation:r.bossPreparation?JSON.parse(JSON.stringify(r.bossPreparation)):null,status:died?'died':timedOut?'timeout':r.status,timedOut,died,won:!died&&r.status==='cleared',seconds:+((r.combatSeconds||0)-startedAt).toFixed(6),updateCalls:ticks,ticks,hpStart:+startHp.toFixed(2),hpEnd:+Math.max(0,r.hp).toFixed(2),hpMax:r.maxhp,mpStart:+startMp.toFixed(2),mpEnd:+Math.max(0,r.mp).toFixed(2),mpMax:r.maxmp,minHpPct:+(minimumHp*100).toFixed(1),conditionId:r.conditionId||null,conditionMarked:!!r.conditionMarked,conditionBarrierGranted:Math.round(r.conditionBarrierGranted||0),conditionRiteTriggers:Math.round(metrics.conditionRiteTriggers||0),damageDealt:Math.round(metrics.damageDealt||0),secondaryTargetDamage:Math.round(metrics.secondaryTargetDamage||0),secondaryDotDamage:Math.round(metrics.secondaryDotDamage||0),secondaryTargetHits:Math.round(metrics.secondaryTargetHits||0),damageTaken:Math.round(metrics.damageTaken||0),absorbed:Math.round(metrics.absorbed||0),manaSpent:Math.round(metrics.manaSpent||0),infusionActivations:Math.round(metrics.infusionActivations||0),infusionHits:Math.round(metrics.infusionHits||0),infusionDamage:Math.round(metrics.infusionDamage||0),fundedCasts:Math.round(metrics.fundedCasts||0),unfundedCasterAttacks:Math.round(metrics.unfundedCasterAttacks||0),initialEnemies,enemies:r.totalMobCount||initialEnemies,reinforcementsSpawned:initialReserve-unseenReserve.size,bossSummons:Math.round(metrics.bossSummons||0),bossHealing:Math.round(metrics.bossHealing||0),bossMinionDeaths:Math.round(metrics.bossMinionDeaths||0),bossWards:Math.round(metrics.bossWards||0),bossArcanePulses:Math.round(metrics.bossArcanePulses||0),bossCastInterruptions:Math.round(metrics.bossCastInterruptions||0),bossNodeDestroyed:Math.round(metrics.bossNodeDestroyed||0),enemyAbilityCasts:Math.round(metrics.enemyAbilityCasts||0),solarRebukeHits:metrics.solarRebukeHits||0,solarRebukeDamage:metrics.solarRebukeDamage||0,eliteSummons:Math.round(metrics.eliteSummons||0),plagueSpreadTransfers:Math.round(metrics.plagueSpreadTransfers||0),bossCastPreparations:Math.round(metrics.bossCastPreparations||0)};
 row.pierced=Math.round(metrics.pierced||0);
 if(audit){const regen=metrics.stage648ManaRegenActual||0,paid=metrics.manaSpent||0,regenPotential=metrics.stage648ManaRegenPotential||0,refundActual=metrics.stage648ManaRefundActual||0,refundPotential=metrics.stage648ManaRefundPotential||0;row.manaAudit={...audit,start:startMp,end:r.mp,pool:r.maxmp,paid,regen,regenPotential,regenWasted:regenPotential-regen,refundActual,refundPotential,refundWasted:refundPotential-refundActual,otherGain:audit.gained-regen-refundActual,otherLoss:audit.lost-paid,residual:startMp+audit.gained-audit.lost-r.mp,metrics:Object.fromEntries(Object.entries(metrics).filter(([k])=>k.startsWith('stage648Mana')))};}
 if(measure){
  row.groupPressure={initialPrincipals,initialReservePrincipals,peakPrincipals,principalSeconds,threePrincipalSeconds,minionOnlySeconds,firstPrincipalKill,firstMinionKill,underfilledSeconds,remainingReserve:(r.groupReserve||[]).filter(e=>e.hp>0).length,remainingActors:sourceActors.filter(e=>e.hp>0).length,principalsEntered:initialPrincipals+sourceActors.filter(e=>e.isReinforcement&&['tank','skirmisher','caster'].includes(e.role)).length};
  const now=a.measured,telemetry=a.build()?.runtime?.passiveTelemetry||{},activations={};
  for(const [id,data]of Object.entries(telemetry)){
   const delta=(data.activations||0)-(activationBefore[id]||0);
   if(delta>0)activations[id]=delta;
  }
  const v=n=>Number((Number(n)||0).toFixed(3));
  row.affinityMetrics={
   barrierAtEntry:v(startBarrier),
   barrierGenerated:v(now.barrier-nativeBefore.barrier),
   healingActual:v(now.healed-nativeBefore.healed),
   dotDamageActual:v(metrics.periodicDamage||0),
   manaSpent:v(metrics.manaSpent||0),
   barrierAbsorbed:v(metrics.absorbed||0),
   offhandOrbBarrier:v(metrics.offhandOrbBarrier||0),
   offhandTomeMana:v(metrics.offhandTomeMana||0),
   offhandCharmHealing:v(metrics.offhandCharmHealing||0),
   offhandProcs:Object.fromEntries(Object.entries(metrics.procs||{}).filter(([name])=>name.startsWith('Off-Hand: '))),
   barrierAtExit:v(r.barrier),
   spellPower:v(r.stats?.spellPower),
   maxHealth:v(r.stats?.maxhp),
   attackPower:v(r.stats?.attack),
   manaRegenPerSecond:v(r.stats?.manaRegen),
   criticalChance:v(r.stats?.crit),guardChance:v(r.stats?.blockChance),guardStrength:v(r.stats?.blockReduction),
   barrierPower:v(r.stats?.barrierPower),healingPower:v(r.stats?.healingPower),manaCostReduction:v(r.stats?.manaCostReduction),
   criticalDisplayEvents:v(now.crit-nativeBefore.crit),guardLogEvents:v(now.blocks-nativeBefore.blocks),attackCalls:v(now.attacks-nativeBefore.attacks),
   manaStarvedSeconds:v(metrics.manaStarvedSeconds||0),spellCriticalHits:v(metrics.spellCriticalHits||0),eligibleSpellCriticalRolls:v(metrics.eligibleSpellCriticalRolls||0),legendaryProcs:Object.fromEntries(Object.entries(metrics.procs||{}).filter(([name])=>name.startsWith('Legendary: '))),
   defensiveAudit:Object.fromEntries(['auditEnemyAttacks','auditPhysicalAttacks','auditNonPhysicalAttacks','auditPreAvoidDamage','auditDodgePrevented','dodges','parries','armor','shield'].map(k=>[k,v(metrics[k]||0)])),
   passiveActivations:activations,
   passiveTelemetryScope:'Buildcraft activated() only, not all passive and stat triggers',
   barrierScope:'setBarrier() after entry; initial Barrier reported separately',
   healingScope:'actual setHeal() increments; excludes wasted overhealing'
  };
  if(Object.values(row.affinityMetrics).some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('Non-finite affinity diagnostic');
 }
 if(surrenderDecision){if(!a.surrender(r)||c.state.stage!=='failed')throw Error('Native surrender settlement failed');row.won=false;row.died=false;row.timedOut=false;row.surrendered=true;row.status='surrendered';row.surrenderDecision=surrenderDecision;row.surrenderSettlement={stage:c.state.stage,outcome:a.results().summary.outcome};}
 return row;
}
function shortestRoute(card){
 const boss=card.nodes.findIndex(x=>x.kind==='boss');
 if(boss<0)throw Error('Dungeon boss missing');
 // Shortcut is intentionally blocked until explored; don't count inaccessible routes.
 const links=card.edges.filter(([a,b])=>!(a===card.shortcut&&b===a+1));
 const queue=[[0]],seen=new Set([0]);
 for(const path of queue){const last=path.at(-1);if(last===boss)return path;
  for(const [a,b]of links){const next=a===last?b:b===last?a:-1;if(next>=0&&!seen.has(next)){seen.add(next);queue.push([...path,next]);}}
 }
 throw Error('No route to boss');
}
function resolveEvent(a){
 if(!a.events.run()?.event)return false;
 const bag=a.bag.items(),item=bag[0],passive=a.build()?.picks?.[0],family=null,target=Object.values(a.state().equip).find(Boolean);
 for(const choice of [2,0,1])if(a.events.choose(choice,item?.id,passive,family,target?.id))return true;
 throw Error('Could not resolve real event');
}
// Controlled diagnostic: real native combat/stats/ability scheduler, but an encounter
// is deliberately staged in a first-ring room. Use dungeon() for actual travel/extraction.
function encounter(level,build,seed,kind,opts,forcedTrait=undefined,forcedBossMod=undefined,forcedFamily=undefined,desiredRisk=undefined,groupSize=undefined,roleEffect=undefined){
 if(!['normal','boss','elite'].includes(kind))throw Error('Unknown controlled encounter '+kind);
 if(opts.stage619EliteType!==undefined&&
   (kind!=='elite'||!['tank','berserker','vampire','caster','gravecaller',
     'the_shepherd','the_gilded','the_headsman'].includes(opts.stage619EliteType)))
  throw Error('Invalid Stage 6.19 test-only native Elite identity');
 if(opts.stage619BaselineRuntime!==undefined&&kind!=='elite')
  throw Error('Stage 6.19 baseline applies only to an Elite encounter');
 if(groupSize!==undefined&&(!Number.isSafeInteger(groupSize)||groupSize<1||groupSize>22||kind!=='normal'))throw Error('Invalid controlled group size');
 if(roleEffect!==undefined&&(!ROLE_EFFECTS.includes(roleEffect)||kind!=='normal'))throw Error('Invalid role effect');
 const {a,c,g,card,gearE,resolvedSeed,seedShift,allocatedPoints}=prepare(level,build,seed,opts,desiredRisk,forcedFamily);
 // Snapshot the CAMP-entering hero before native combat awards additional XP.
 // Native victory can grant 15–45 XP and must not overwrite fixture provenance.
 const entrantTalentProgress=a.state().automaticTalents;
 const combatEntryStats=a.baseStats();
 let weaponUtilityAudit=null;
 if(opts.stageB32D6UtilityAudit===true){
  if(opts.earnedCheckpoint||!opts.controlledTalents||!opts.lockScenarioStreams||opts.stageB31ALoadout===undefined)throw Error('Invalid B3.2D.6 fixture');
  const AI=require('./v013-b32c-equipment-policy.cjs'),eq=a.state().equip,t=a.state().automaticTalents,p={weapons:[build.weapon],equipmentIntelligence:'b32d2-transition'},s=combatEntryStats;
  const before=JSON.stringify(a.state());
  const features=AI.adaptiveFeatures({stats:s,adaptiveStats:{rawAttackSpeed:s.rawAttackSpeed,spdFlat:s.spdFlat,critDamage:s.critDamage||0,dotPower:s.dotPower||0},weapon:eq.weapon.subtype,off:eq.offhand?.subtype||null,nodes:[...t.nodes],equipment:eq},t.element||'arcane',level);
  const score=AI.utility(a,p,eq,level,s),withoutPreference=AI.utility(a,{...p,weapons:[]},eq,level,s);
  if(!Number.isFinite(score)||!Number.isFinite(withoutPreference)||JSON.stringify(a.state())!==before)throw Error('Invalid utility observation');
  weaponUtilityAudit={score,withoutPreference,features,weaponBudget:eq.weapon.v013Budget,offhandBudget:eq.offhand?.v013Budget||0};
  if(opts.stageB32D7Audit===true){const candidate=AI.utility(a,{...p,equipmentIntelligence:'b32d7-combat-aware'},eq,level,s);if(!Number.isFinite(candidate)||JSON.stringify(a.state())!==before)throw Error('Invalid candidate observation');weaponUtilityAudit.candidate=candidate;}
 }
 const equipmentAudit=opts.stageB31EquipmentAudit===true?JSON.parse(JSON.stringify(a.state().equip)):null;
  const gearFingerprint=equipmentFingerprint(a),otherGearFingerprint=equipmentFingerprint(a,{excludeOffhand:true}),nonArmorGearFingerprint=equipmentFingerprint(a,{excludeArmor:true});
 const C=globalThis.WandererV013ExpeditionConditions;
 const conditionPlan=C?.forDungeon(card,g.dungeon)||null;
 // Marked Condition effects are tested in genuine marked rooms from the map.
 // Trait assignment is a controlled fixture using an Affinity-compatible definition.
 const conditionTrial=roleEffect==='condition'||roleEffect==='both';
 const marked=conditionTrial?conditionPlan?.rooms?.find(n=>card.nodes[n]?.kind==='combat'):undefined;
 const candidate=marked??card.edges.filter(([x])=>x===0).map(([,y])=>y).find(n=>card.nodes[n]?.kind==='combat');
 if(candidate===undefined)throw Error('No native combat encounter');
 let trialTraitId=null;
 if(roleEffect!==undefined){
  const eligible=F.CATALOG.encounterTraits.filter(t=>t.families.includes(card.family));
  if(roleEffect==='trait'||roleEffect==='both')trialTraitId=eligible[(resolvedSeed+groupSize)%eligible.length].id;
  card.nodes[candidate].traitId=trialTraitId;
 }
 if(forcedTrait!==undefined){if(kind!=='normal'||forcedTrait!==null&&!F.CATALOG.encounterTraits.some(x=>x.id===forcedTrait))throw Error('Unknown forced encounter trait');card.nodes[candidate].traitId=forcedTrait;}
 if(forcedBossMod!==undefined){
  if(kind!=='boss'||forcedBossMod!==null&&!F.CATALOG.bossModifiers.some(x=>x.id===forcedBossMod))throw Error('Unknown forced Boss property');
  // Stage 8.4: never override g.bossId to the old The Creditor. The selected
  // real Affinity decides the Boss, and only compatible properties are injected.
  const selectedStyle=A.profileFor(card.family).style;
  if(forcedBossMod&&!M.check([forcedBossMod],selectedStyle,'relentless_hunt'))throw Error('Boss property not compatible with '+card.family);
  const plan=g.dungeon.foundationManifest.cards.find(x=>x.realmId===card.id);
  plan.bossModifierIds=forcedBossMod?[forcedBossMod]:[];
  g.dungeon.foundationState.conditionId='relentless_hunt';
 }
 // Marked rooms may be inaccessible from the first unexplored ring.
 // Controlled diagnostics may stage the selected real room directly, without
 // changing its actual Condition plan, Trait implementation or combat engine.
 let controlledRoomAccess=false;
 if(!c.visitRoom(candidate)){
  if(!conditionTrial||marked===undefined)throw Error('Cannot enter controlled native combat encounter');
  // Map routing requires the origin to have been visited, even if it is the target.
  if(!g.dungeon.visited.includes(candidate))g.dungeon.visited.push(candidate);
  g.dungeon.current=candidate;
  controlledRoomAccess=true;
  if(!c.visitRoom(candidate))throw Error('Cannot stage marked native Condition room');
 }
 if(!a.enter())throw Error('Cannot enter controlled native combat encounter');
 // Only in isolated native diagnostics: choose the actual named Elite before
 // the native wave spawns. All abilities and combat formulas remain live.
 if(opts.stage619EliteType!==undefined){
  if(!a.state().run)throw Error('Cannot stage named native Elite without an active run');
  a.state().run.eliteType=opts.stage619EliteType;
 }
 const count=groupSize??(kind==='normal'?3:1);
 const run=a.encounter({count,boss:kind==='boss',elite:kind==='elite'});
 if(opts.anchorSpreadResearch===true){
  if(run.boonIds?.length)throw Error('Unexpected pre-existing Boons in spread fixture');
  // Controlled-only: Rotbound Echo has no entry stat or resource effects. Never used by natural accounts.
  run.boonIds=opts.anchorSpreadBoon?['rotbound_echo']:[];
 }
 if(opts.stage619EliteType!==undefined&&run.encounterLeader?.eliteType!==opts.stage619EliteType)
  throw Error('Native forced Elite spawn differs from requested subtype');
 if(run.tier!==level)throw Error('Incorrect encounter tier '+run.tier+' vs '+level);
 if(kind==='boss'&&run.encounterLeader?.bossStyle!==A.profileFor(card.family).style)throw Error('Native Boss mismatch for '+card.family);
 const result=fight(a,c,opts.tickLimit,opts.targetPolicy,opts.measure===true,opts.stage648ManaAudit===true,opts.stalemateAudit);
 if(opts.anchorSpreadResearch===true)result.anchorSpreadMetrics=Object.fromEntries(Object.entries(run.metrics||{}).filter(([k])=>k.startsWith('anchorSpread')));
 const baseStats=combatEntryStats;
 const mode=forcedBossMod!==undefined?'bossmods':forcedTrait!==undefined?'traits':opts.mode==='bosses'?'bosses':['enemies','roles'].includes(opts.mode)?opts.mode:opts.mode==='elites'?'elites':'encounter';
 const label=forcedBossMod!==undefined?(forcedBossMod||'baseline'):forcedTrait!==undefined?(forcedTrait||'baseline'):mode==='bosses'?card.family:['enemies','roles'].includes(mode)?'swarm-'+count:kind;
 return {mode,kind:label,roleEffect:roleEffect||null,plannedConditionId:conditionPlan?.id||null,conditionNaturallyMarked:!!conditionPlan?.rooms?.includes(candidate),controlledRoomAccess,traitFixtureInjected:!!trialTraitId,level,build:build.id,seed,resolvedSeed,seedShift,gearE,gearFingerprint,gearTier:P.gearTier(gearE).name,
  gearRarity:opts.rarity,runes:opts.runes,pointsBudget:opts.points,pointsSpent:allocatedPoints,
  // Stage 6.28: level/XP no longer stop at the 100-point Talent cap.
  // The native combat actor already receives these exact permanent main stats
  // through automaticTalents and v012-gear-stats; surface them as evidence.
  // An earnedCheckpoint keeps its actual XP, gear, runes and allocations.
  // A controlledTalent fixture may contain synthetic XP; never relabel as earned.
  characterLevel:T.levelInfo(entrantTalentProgress).level,
  talentXp:entrantTalentProgress.xp,
  talentPointsEarned:T.earned(entrantTalentProgress),
  permanentAttributesEarned:T.attributeBudget(entrantTalentProgress),
  permanentAttributesSpent:T.spentAttributes(entrantTalentProgress),
  permanentAttributes:T.attributes(entrantTalentProgress),
  heroBaseStats:Object.fromEntries(['str','agi','int','end','cha','attack','defense','maxhp',
   'spellPower','attacksPerSec','crit','blockChance','blockReduction','evasionRating','mana','manaRegen','wardBonus','barrierPower','healingPower','manaCostReduction','power'].map(key=>[key,baseStats[key]??null])),
  ...(equipmentAudit?{equipmentAudit,weaponType:equipmentAudit.weapon?.subtype,adaptiveStats:Object.fromEntries(['rawAttackSpeed','spdFlat','critDamage','dotPower'].map(k=>[k,baseStats[k]??0]))}:{}),otherGearFingerprint,nonArmorGearFingerprint,offhandType:a.state().equip.offhand?.subtype||null,offhandTrait:a.state().equip.offhand?.v013Trait||null,
  armorType:a.state().equip.armor?.armorType||null,
  ...(weaponUtilityAudit?{weaponUtilityAudit}:{}),
  controlledTalentNodes:opts.controlledTalents?[...opts.controlledTalents.nodes]:null,
  controlledTalentMode:opts.controlledTalents?(opts.controlledTalents.element||'arcane'):null,
  realm:card.name,affinity:card.family,risk:card.risk,nativeEncounter:kind,requestedGroupSize:count,groupSize:result.initialEnemies,unlocked:level,...(opts.stageB86c3Audit===true?{xpRoster:JSON.parse(JSON.stringify(run.xpRoster)),xpReceipt:run.xpReceipt?JSON.parse(JSON.stringify(run.xpReceipt)):null,xpAward:a.state().automaticTalents.xp-entrantTalentProgress.xp}:{}),...result};
}
function bossPreparationEncounter(level,build,seed,opts,strategy,forcedFamily=undefined){
 if(!['baseline','marked_elite','reliquary','both'].includes(strategy))throw Error('Unknown boss preparation strategy');
 // Controlled matched-seed native boss in a first-ring room. The selected Realm Card
 // is Dangerous so the marked Elite removes one guard rather than lowering Attack.
 // Stage 6.20: optionally select the actual native Realm of the registered Boss.
 // Old callers without a forcedFamily continue to use the original behavior.
 const {a,c,g,card,gearE,resolvedSeed,seedShift,allocatedPoints}=prepare(level,build,seed,opts,1,forcedFamily);
 const gearFingerprint=equipmentFingerprint(a),otherGearFingerprint=equipmentFingerprint(a,{excludeOffhand:true});
 const P4=globalThis.WandererV013BossPreparation;
 const state=g.dungeon.foundationState,manifest=g.dungeon.foundationManifest;
 const candidate=card.edges.filter(([x])=>x===0).map(([,y])=>y).find(n=>card.nodes[n]?.kind==='combat');
 if(candidate===undefined)throw Error('No first ring combat to host controlled boss');
 card.nodes[candidate].kind='boss';card.nodes[candidate].event=null;card.nodes[candidate].escorts=card.risk;
 if(strategy==='marked_elite'||strategy==='both')g.dungeon.foundationState=F.applyDecision(g.dungeon.foundationState,{type:'prepare_boss',source:'markedElite'},manifest);
 let sacrifice=0;
 if(strategy==='reliquary'||strategy==='both'){
  const first=state.bossModifierIds[0];g.dungeon.disabledBossModifierId=first;
  g.dungeon.foundationState=F.applyDecision(g.dungeon.foundationState,{type:'prepare_boss',source:'reliquary'},manifest);
  const vitals=a.vitals();sacrifice=Math.ceil(vitals.maxhp*.15);
  if(vitals.hp<=sacrifice)throw Error('Reliquary cannot be paid: insufficient HP');
  a.setVitals({...vitals,hp:vitals.hp-sacrifice});
 }
 if(!c.visitRoom(candidate)||!a.enter())throw Error('Cannot enter prepared native boss');
 const run=a.encounter({count:1,boss:true});
 const result=fight(a,c,opts.tickLimit,opts.targetPolicy,opts.measure===true,opts.stage648ManaAudit===true);
 return {mode:'bossprep',kind:strategy,level,build:build.id,seed,gearE,gearFingerprint,otherGearFingerprint,
  offhandType:a.state().equip.offhand?.subtype||null,offhandTrait:a.state().equip.offhand?.v013Trait||null,gearTier:P.gearTier(gearE).name,
  risk:card.risk,affinity:card.family,resolvedSeed,seedShift,preparationCostHp:sacrifice,pointsBudget:opts.points,pointsSpent:allocatedPoints,
  realm:card.name,unlocked:level,...result};
}
function dungeon(level,build,seed,opts,desiredRisk=undefined){
 const {a,c,g,card,gearE,resolvedSeed,seedShift,allocatedPoints}=prepare(level,build,seed,opts,desiredRisk);
  const gearFingerprint=equipmentFingerprint(a);
 const conditionId=g.dungeon?.foundationState?.conditionId||null;
 const replay=opts.stageB86cReplay===true,xpLedger=[],route=shortestRoute(card),events=[],rooms=[],initial={gold:a.state().gold,fragments:a.state().fragments,essence:a.state().crafting.essence,
  cores:{...a.state().crafting.cores},xp:a.state().automaticTalents.xp};
 let error=null;
 for(const node of route.slice(1)){
  if(g.stage==='failed'||g.stage==='finished')break;
  try{
   const beforeXP=a.state().automaticTalents.xp;
   if(!c.visitRoom(node))throw Error('Room unreachable or insufficient steps: '+node);
   if(g.dungeon?.boonOffer){
    // Shrines are map rooms, never combat. The baseline simulator declines
    // optional powers; this is route coverage, not a Boon-balance experiment.
    const chosen=opts.boons==='first'?g.dungeon.boonOffer.ids[0]:null;
     c.chooseBoon(chosen);events.push(chosen?'boon:'+chosen:'boon_shrine_skipped');if(replay)xpLedger.push({room:node,kind:'boon',xp:a.state().automaticTalents.xp-beforeXP,seconds:0,totalMobCount:0,won:true});continue;
   }
   if(!a.enter())throw Error('Native entry rejected for room '+node);
   if(a.events.run()?.event){events.push(a.events.run().event.id);resolveEvent(a);if(replay)xpLedger.push({room:node,kind:'event',xp:a.state().automaticTalents.xp-beforeXP,seconds:0,totalMobCount:0,won:true});continue;}
   const run=a.state().run,totalMobCount=run?.totalMobCount||1;
   const entry=fight(a,c,opts.tickLimit,opts.targetPolicy,opts.measure===true);rooms.push({room:node,kind:card.nodes[node].kind,...entry});
   if(replay)xpLedger.push({room:node,kind:entry.type,totalMobCount,xp:a.state().automaticTalents.xp-beforeXP,seconds:entry.seconds,won:entry.won,roster:run?.xpRoster||run?.b86c1Roster||null,receipt:run?.xpReceipt||run?.b86c1Receipt||null});
   if(entry.timedOut||g.stage==='failed')break;
   if(a.state().run?.status==='cleared'||a.results().eventExitPending||a.results().review){if(!a.exitResult())throw Error('Failed to exit resolved room '+node);}
  }catch(e){error=e.message;break;}
 }
 const s=a.state(),contractProgress=K.progress(g),
  contractResult=K.inspect(g,g.stage==='finished'?'victory':g.stage==='failed'?'defeat':null);
 const hpLast=rooms.at(-1),survival=rooms.length?hpLast.hpEnd/hpLast.hpMax:null;
 return {mode:desiredRisk===undefined?'dungeon':'conditions',kind:conditionId||'unknown',conditionId,conditionMarkedRooms:rooms.filter(r=>r.conditionMarked).length,conditionPassagesCrossed:g.dungeon?.conditionEdgesUsed?.length||0,level,build:build.id,seed,resolvedSeed,seedShift,gearE,gearFingerprint,gearTier:P.gearTier(gearE).name,gearRarity:opts.rarity,
  pointsBudget:opts.points,pointsSpent:allocatedPoints,affinity:card.family,bossAffinity:card.family,bossName:A.profileFor(card.family).name,
  bossStyle:A.profileFor(card.family).style,boonsTaken:[...(g.dungeon?.foundationState?.boonIds||[])],contractId:g.dungeon?.foundationState?.contractId||null,
  contractReward:g.dungeon?.stage7RewardPaid||null,contractProgress,contractResult,
  contractOutcome:g.stage==='finished'?'victory':g.stage==='failed'?'defeat':'unfinished',
  realm:card.name,risk:card.risk,route,rooms,events,stage:g.stage,won:g.stage==='finished',bossReached:rooms.some(r=>r.kind==='boss'),timedOut:rooms.some(r=>r.timedOut),error,seconds:+rooms.reduce((v,r)=>v+r.seconds,0).toFixed(2),damageDealt:rooms.reduce((v,r)=>v+r.damageDealt,0),damageTaken:rooms.reduce((v,r)=>v+r.damageTaken,0),manaSpent:rooms.reduce((v,r)=>v+r.manaSpent,0),minHpPct:rooms.length?Math.min(...rooms.map(r=>r.minHpPct)):null,lastHpPct:survival===null?null:+(100*survival).toFixed(1),goldNet:s.gold-initial.gold,fragmentsNet:s.fragments-initial.fragments,essenceNet:s.crafting.essence-initial.essence,coresNet:Object.fromEntries(Object.keys(initial.cores).map(k=>[k,(s.crafting.cores[k]||0)-(initial.cores[k]||0)])),
  talentXpNet:s.automaticTalents.xp-initial.xp,...(replay?{sourceFrontier:opts.earnedCheckpoint.level,sourceXp:initial.xp,xpLedger,rewardAudit:JSON.parse(JSON.stringify({loot:s.stash,overflow:s.expeditionOverflow,valuables:s.valuables,crafting:s.crafting,runes:s.runes,earned:a.results().earned}))}:{}),enemyAbilityCasts:rooms.reduce((n,x)=>n+x.enemyAbilityCasts,0),
  bossSummons:rooms.reduce((n,x)=>n+x.bossSummons,0),bossHealing:rooms.reduce((n,x)=>n+x.bossHealing,0),
  eliteSummons:rooms.reduce((n,x)=>n+x.eliteSummons,0),stepsLeft:g.dungeon?.steps};
}
function summarize(rows){
 const keyOf=r=>JSON.stringify([r.level,r.build,r.mode,r.kind||'all',r.bossAffinity||r.affinity||null,r.risk??null,r.pointsBudget??null,r.gearRarity||null,r.targetPolicy||null,r.roleEffect||null,r.traitId||null,r.plannedConditionId||null]);
 const keys=[...new Set(rows.map(keyOf))],groups=[];
 for(const key of keys){
  const selected=rows.filter(r=>keyOf(r)===key),first=selected[0],mean=name=>+(selected.reduce((n,r)=>n+(Number(r[name])||0),0)/selected.length).toFixed(2);
  const wins=selected.filter(r=>r.won).length;
  groups.push({level:first.level,build:first.build,mode:first.mode,kind:first.kind||'all',targetPolicy:first.targetPolicy||'focus',roleEffect:first.roleEffect||null,traitId:first.traitId||null,conditionId:first.plannedConditionId||null,affinity:first.bossAffinity||first.affinity||null,risk:first.risk??null,
   n:selected.length,wins,deaths:selected.filter(r=>r.died||r.stage==='failed').length,winPct:+(100*wins/selected.length).toFixed(1),
   errors:selected.filter(r=>r.error).length,timeouts:selected.filter(r=>r.timedOut).length,meanSeconds:mean('seconds'),meanDamageTaken:mean('damageTaken'),
   meanMinHpPct:mean('minHpPct'),naturallyMarkedFights:selected.filter(r=>r.conditionNaturallyMarked).length,meanTraitRegrowthHealing:mean('traitRegrowthHealing'),meanTraitDeathPulse:mean('traitDeathPulse'),meanBossHealing:mean('bossHealing'),meanBossSummons:mean('bossSummons'),meanEnemyAbilityCasts:mean('enemyAbilityCasts'),
    roleComposition:Object.fromEntries(['minion','tank','skirmisher','caster'].map(role=>[role,selected.reduce((n,r)=>n+(r.initialRoles?.[role]||0),0)])),
    uniqueAbilities:[...new Set(selected.flatMap(r=>(r.roster||[]).map(e=>e.ability).filter(Boolean)))].sort()});
 }
 return groups;
}
function sourceFingerprint(vmModules){
 if(!vmModules){
  create(1,undefined,{}, {skipPersistence:true,now:1720000000001,recordModules:entries=>{vmModules=entries;}});
 }
 const base=path.resolve(__dirname,'..'),seen=new Set(),host=[];
 function visit(mod){
  if(seen.has(mod))return;
  seen.add(mod);
  host.push({file:path.relative(base,mod.filename).split(path.sep).join('/'),sha256:crypto.createHash('sha256').update(fs.readFileSync(mod.filename)).digest('hex')});
  mod.children.forEach(visit);
 }
 visit(module);
 const manifest={host,vm:vmModules,node:process.version};
 return {sha256:crypto.createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),files:[...new Set([...host,...vmModules].map(m=>m.file))],manifest};
}
function simulate(opts){
 let vmModules;
 opts={...opts,recordModules(entries){if(vmModules&&JSON.stringify(entries)!==JSON.stringify(vmModules))throw Error('Scenario module graph changed');vmModules=entries;}};
 const rows=[],start=Date.now(),builds=opts.builds.map(id=>BUILDS.find(b=>b.id===id));
 const add=(mode,kind,level,build,seed,run,affinity=undefined,risk=undefined)=>{
  try{rows.push(run());}
  catch(e){rows.push({level,build:build.id,seed,kind,mode,affinity,risk,won:false,error:e.message});}
 };
 for(const level of opts.levels)for(const build of builds)for(const seed of opts.seeds){
  if(['encounter','both'].includes(opts.mode))for(const kind of ['normal','boss'])
   add('encounter',kind,level,build,seed,()=>encounter(level,build,seed,kind,opts));
  if(opts.mode==='enemies')for(const count of opts.groupSizes)
   add('enemies','swarm-'+count,level,build,seed,()=>encounter(level,build,seed,'normal',opts,undefined,undefined,undefined,undefined,count));
  if(opts.mode==='roles')for(const affinity of opts.affinities)for(const count of opts.groupSizes)for(const effect of opts.roleEffects)
   add('roles','swarm-'+count+'-'+effect,level,build,seed,()=>encounter(level,build,seed,'normal',opts,undefined,undefined,affinity,undefined,count,effect),affinity);
  if(opts.mode==='elites')
   add('elites','elite',level,build,seed,()=>encounter(level,build,seed,'elite',opts));
  if(opts.mode==='bosses')for(const affinity of opts.affinities)for(const risk of opts.risks)
   add('bosses',affinity,level,build,seed,()=>encounter(level,build,seed,'boss',opts,undefined,undefined,affinity,risk),affinity,risk);
  if(opts.mode==='bossprep')for(const strategy of ['baseline','marked_elite','reliquary','both'])
   add('bossprep',strategy,level,build,seed,()=>bossPreparationEncounter(level,build,seed,opts,strategy));
  if(opts.mode==='bossmods')for(const affinity of opts.affinities)for(const risk of opts.risks){
   const bossStyle=A.profileFor(affinity).style;
   for(const modifier of [null,...F.CATALOG.bossModifiers.filter(x=>M.check([x.id],bossStyle,'relentless_hunt')).map(x=>x.id)]){
    add('bossmods',modifier||'baseline',level,build,seed,
     ()=>encounter(level,build,seed,'boss',opts,undefined,modifier,affinity,risk),affinity,risk);
   }
  }
  if(opts.mode==='traits')for(const trial of [null,...F.CATALOG.encounterTraits.map(x=>x.id)])
   add('traits',trial||'baseline',level,build,seed,()=>encounter(level,build,seed,'normal',opts,trial));
  if(['dungeon','both'].includes(opts.mode))
   add('dungeon','route',level,build,seed,()=>dungeon(level,build,seed,opts));
  if(opts.mode==='conditions')for(const risk of RISKS)
   add('conditions','risk-'+risk,level,build,seed,()=>dungeon(level,build,seed,opts,risk),undefined,risk);
 }
 const distinct=field=>[...new Set(rows.map(r=>r[field]).filter(x=>x!==null&&x!==undefined))].sort(),
  sum=field=>rows.reduce((n,r)=>n+(Number(r[field])||0),0);
 const summary={cases:rows.length,wins:rows.filter(r=>r.won).length,deaths:rows.filter(r=>r.died||r.stage==='failed').length,
  errors:rows.filter(r=>r.error).length,timeouts:rows.filter(r=>r.timedOut).length,
  exposures:{bossAffinities:distinct('bossAffinity'),bossStyles:distinct('bossStyle'),eliteTypes:distinct('eliteType'),affinities:distinct('affinity'),
   conditions:distinct('conditionId'),totalBossSummons:sum('bossSummons'),totalBossHealing:sum('bossHealing'),
   totalBossWards:sum('bossWards'),totalBossCastInterruptions:sum('bossCastInterruptions'),
   totalArcanePulses:sum('bossArcanePulses'),totalEnemyAbilityCasts:sum('enemyAbilityCasts'),totalEliteSummons:sum('eliteSummons')},
  groups:summarize(rows)};
 const notes=[];
 if(opts.mode==='bosses'&&opts.affinities.some(x=>!summary.exposures.bossAffinities.includes(x)))notes.push('Not every requested Boss Affinity entered combat. Check errors and scenario seed search.');
 if(opts.points>0)notes.push('Fixed '+opts.points+'-point Talent Tree debug build is synthetic at all E levels, not earned account XP. Compare an explicit --points=0 baseline for E1.');
 if(['bosses','bossmods','enemies','roles','elites','encounter','traits','bossprep'].includes(opts.mode))notes.push('Controlled first-ring encounter injection: uses native combat but not natural room placement, 15-Realm progression or earned equipment.');
 if(['dungeon','conditions','both'].includes(opts.mode))notes.push('Dungeon diagnostic follows the shortest native path toward the Boss. It can select a Contract, but does NOT plan side-objective completion or guaranteed Boon collection. Use the earned-account simulation to study Contract-aware routing, safe extraction and actual payouts.');
 if(opts.mode==='roles'){
   const observed=new Set(rows.filter(r=>!r.error).map(r=>r.affinity+'|'+r.requestedGroupSize+'|'+r.roleEffect));
   for(const affinity of opts.affinities)for(const count of opts.groupSizes)for(const effect of opts.roleEffects)if(!observed.has(affinity+'|'+count+'|'+effect))notes.push('Missing role scenario: '+affinity+' '+count+' enemies / '+effect);
   notes.push('Native roster is seeded, not forced. Validate per-role sampling before balance conclusions.');
   notes.push('Trait trials inject an Affinity-compatible native Trait into a controlled encounter. Condition trials select naturally marked rooms where available. Boss-only and passage-only Conditions have no ordinary-room combat effect. Controlled marked-room access bypasses route traversal when unreachable; natural co-occurrence is not implied.');
  }
  if(rows.length<100)notes.push('Small samples: do not infer final balance from win rates without larger seed cohorts and player tests.');
 const fingerprint=sourceFingerprint(vmModules);
 const {recordModules,output,...scenario}=opts;
 const replay={scenario,fixture:'synthetic account',route:['dungeon','conditions'].includes(opts.mode)?'native generated':'see row mode',
  clock:'fixed Date.now = 1720000000000 + resolvedSeed; manual native updates',
  rng:'seeded Math.random; optional locked route/draft/control/combat streams',
  persistence:'isolated session storage; phase5Persist stubbed after init',input:'target policy evaluated before each update'};
 const replaySha256=crypto.createHash('sha256').update(JSON.stringify([fingerprint.sha256,replay])).digest('hex');
 return {schemaVersion:4,engine:'Wanderer v0.13 native combat/dungeon + Stage 7 economy + Stages 8.0–8.4 actors and abilities',mode:opts.mode,
  assumptions:{levels:opts.levels,seeds:opts.seeds,builds:opts.builds,pointsAvailable:opts.points,rarity:opts.rarity,gear:opts.gear,runes:opts.runes,
   affinities:opts.affinities,risks:opts.risks,groupSizes:opts.groupSizes,roleEffects:opts.roleEffects,boons:opts.boons,contracts:opts.contracts,targetPolicy:opts.targetPolicy,mode:opts.mode,potions:'not automatically selected',
   talents:'Tree v15, synthetic fixed budget; real E1 starts with zero points. XP rewards in natural Dungeon are reported but cannot be spent during this single simulated route.',
   gearProgression:'Current native item tiers and stat rolls; equipment held constant throughout the scenario (no auto-equipping drops).',
   controlled:'Boss, modifier, elite and swarm diagnostics deliberately replace a first-ring encounter; native skills, defender AI, six-Boss lookup, status effects, damage, rewards and summon limits remain unmodified.',
   dungeon:'Native three-card Realm and shortest accessible route; persistent HP/Mana and resource ledger, native Boon and Contract selection optional; not an account-level campaign beyond one generated Dungeon route.',
   bossmods:'Only Boss-compatible properties are tested on each selected real Affinity Boss. Legacy Rift-only forced boss ID removed.',
   traits:'Controlled diagnostic: six native trait definitions are tested in a first-ring normal room; deliberately bypasses affinity and natural placement restrictions for matched comparisons.',
   bossprep:'Controlled Boss preparation: native Marked Elite and Reliquary effects are applied without traversing optional preparation rooms.',
   conditions:'Natural three-card risk choices with real Condition rules, path costs and roster; outcomes are observational rather than randomized.',
   visualVfx:'Present in browser but not simulated (visual-only, cannot change combat RNG or numbers).',
   limits:'No automatic potions, conditional boon optimization, trading/crafting between rooms or adaptive player strategy beyond the specified target policy. Not a complete player-behavior model; cross-Expedition build investments are not modeled.',
   warnings:notes},
  replay,replaySha256,fixtureOrigin:'synthetic loadout and unlocks; native generated realm; controlled encounters may replace room actors',sourceSha256:fingerprint.sha256,sourceModules:fingerprint.files,sourceManifest:fingerprint.manifest,durationMs:Date.now()-start,summary,rows};
}
function main(args=process.argv.slice(2)){
 const opts=parseArgs(args),report=simulate(opts),dest=path.resolve(process.cwd(),opts.output);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({out:dest,cases:report.summary.cases,wins:report.summary.wins,deaths:report.summary.deaths,errors:report.summary.errors,timeouts:report.summary.timeouts,groups:report.summary.groups},null,2));
 if(report.summary.errors||report.summary.timeouts)process.exitCode=1;
 return report;
}
module.exports={combatSnapshot,fight,prepare,BUILDS,DEFAULTS,parseArgs,talentPlan,gearLevel,shortestRoute,selectTarget,encounter,bossPreparationEncounter,dungeon,simulate,sourceFingerprint,main};
if(require.main===module){if(process.argv.includes('--mode=affinities'))require('./v013-affinity-baseline.cjs').main(process.argv.slice(2));else main();}
