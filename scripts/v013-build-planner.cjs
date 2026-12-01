'use strict';
// Stage 6.8: game-catalog-aware, independent agent build planning.
// Pure analysis using the live TalentGraph v15 API; never creates account XP,
// items, unlocks, or changes gameplay. Execution uses real Camp actions.
const ALL_FAMILIES=Object.freeze(['blood','fury','radiance','aegis','arcane','decay']);
const DECAY_WEAPONS={twohand:['Two-Handed','Plate'],staff:['Staff','Cloth'],daggers:['Daggers','Leather'],wand:['Wand','Cloth']};
const BUILDS=Object.freeze({
 ...Object.fromEntries(Object.entries(DECAY_WEAPONS).flatMap(([id,[weapon,armor]])=>
 ['cycle','overflow','hybrid'].map(role=>['decay-'+role+'-'+id,{primary:'decay',model:'pure',weapons:[weapon],armor,focus:'rot',decayRole:role,
 milestones:['blightburst',...(role==='overflow'?['corruption_nova','contagious_touch']:role==='cycle'?['corruption_cycle','contagious_touch']:['corruption_cycle','corruption_nova','contagious_touch'])],orderedMilestones:true}]))),
 'decay-outbreak':{primary:'decay',model:'pure',weapons:['Wand','Staff'],armor:'Cloth',focus:'rot',decayRole:'outbreak',milestones:['blightburst','contagious_touch','outbreak','soul_drain'],orderedMilestones:true},
 'blood-pure':{primary:'blood',model:'pure',weapons:['Sword','Two-Handed'],armor:'Leather',milestones:['blood_harvest','third_cut','heart_of_carnage'],focus:'bleed'},
 'blood-fury':{primary:'blood',secondary:'fury',secondAt:12,model:'two',mix:true,weapons:['Sword','Two-Handed'],armor:'Leather',milestones:['blood_harvest','crimson_onslaught','reapers_cadence'],focus:'bleed'},
 'blood-fury-radiance':{primary:'blood',secondary:'fury',third:'radiance',secondAt:12,thirdAt:28,model:'adaptive',mix:true,weapons:['Sword','Two-Handed'],armor:'Leather',milestones:['blood_harvest','crimson_onslaught','fervent_life','reapers_cadence'],focus:'bleed'},
 'blood-fury-radiance-no-mixed':{primary:'blood',secondary:'fury',third:'radiance',secondAt:12,thirdAt:28,model:'three',mix:false,weapons:['Sword','Two-Handed'],armor:'Leather',milestones:['blood_harvest','third_cut','battle_tempo','living_recovery','heart_of_carnage'],focus:'bleed'},
 'fury-blood-aegis':{primary:'fury',secondary:'blood',third:'aegis',secondAt:12,thirdAt:30,model:'adaptive',mix:true,weapons:['Daggers','Bow'],armor:'Leather',milestones:['battle_tempo','crimson_onslaught','sundering_assault'],focus:'speed'},
 'fury-pure':{primary:'fury',model:'pure',weapons:['Daggers','Bow'],armor:'Leather',milestones:['battle_tempo','sundering_assault','unchained_fury'],focus:'speed'},
 'arcane-arcane-pure':{primary:'arcane',model:'pure',element:'arcane',weapons:['Wand','Staff'],armor:'Cloth',milestones:['arcane_resonance','arcane_surge','arcane_mastery'],focus:'spell'},
 'arcane-fire-pure':{primary:'arcane',model:'pure',element:'fire',weapons:['Wand','Staff'],armor:'Cloth',milestones:['kindling','fire_spread','combustion'],focus:'spell',orderedMilestones:true},
 'arcane-fire-aegis':{primary:'arcane',secondary:'aegis',secondAt:14,model:'two',mix:true,element:'fire',weapons:['Wand','Staff'],armor:'Cloth',milestones:['kindling','runic_shield','fire_spread','arcane_bastion'],focus:'spell'},
 'arcane-frost-radiance':{primary:'arcane',secondary:'radiance',secondAt:14,model:'two',mix:false,element:'frost',weapons:['Staff','Wand'],armor:'Cloth',milestones:['deep_winter','frost_spread','living_recovery'],focus:'spell'},
 'arcane-lightning-pure':{primary:'arcane',model:'pure',element:'lightning',weapons:['Staff','Wand'],armor:'Cloth',milestones:['overcharge','forked_lightning','chain_discharge'],focus:'spell',orderedMilestones:true},
 'decay-arcane-aegis':{primary:'decay',secondary:'arcane',third:'aegis',secondAt:13,thirdAt:29,model:'three',mix:true,element:'arcane',weapons:['Wand','Sword'],armor:'Leather',milestones:['lingering_rot','hex_bolt','elemental_blight','grave_bloom'],focus:'rot'},
 'aegis-radiance':{primary:'aegis',secondary:'radiance',secondAt:13,model:'two',mix:true,weapons:['Mace','Sword'],armor:'Plate',milestones:['steadfast_guard','sanctuary','guardians_oath','last_bastion'],focus:'defense'},
 'radiance-pure':{primary:'radiance',model:'pure',weapons:['Mace','Sword'],armor:'Plate',milestones:['living_recovery','overflowing_life','heart_of_the_wild'],focus:'defense'},
 // Controlled weapon and potion-preparation preferences. All share the
 // SAME legal talent plans; no loadout is granted, dropped or forced.
 'blood-sword':{primary:'blood',model:'pure',weapons:['Sword'],armor:'Leather',milestones:['blood_harvest','third_cut','heart_of_carnage'],focus:'bleed'},
 'blood-two-handed':{primary:'blood',model:'pure',weapons:['Two-Handed'],armor:'Leather',milestones:['cleave_mastery','blood_harvest','third_cut','heart_of_carnage'],orderedMilestones:true,focus:'bleed'},
 'fury-daggers':{primary:'fury',model:'pure',weapons:['Daggers'],armor:'Leather',milestones:['battle_tempo','sundering_assault','unchained_fury'],focus:'speed'},
 'fury-bow':{primary:'fury',model:'pure',weapons:['Bow'],armor:'Leather',milestones:['bow_pierce','battle_tempo','sundering_assault'],focus:'speed',orderedMilestones:true},
 'arcane-wand':{primary:'arcane',model:'pure',element:'arcane',weapons:['Wand'],armor:'Cloth',milestones:['arcane_resonance','arcane_surge','arcane_mastery'],focus:'spell'},
 'arcane-staff':{primary:'arcane',model:'pure',element:'arcane',weapons:['Staff'],armor:'Cloth',milestones:['arcane_resonance','arcane_surge','arcane_mastery'],focus:'spell'},
 'arcane-wand-offense':{primary:'arcane',model:'pure',element:'arcane',weapons:['Wand'],armor:'Cloth',milestones:['arcane_resonance','arcane_surge','arcane_mastery'],focus:'spell',potionPolicy:'offense'},
 'arcane-wand-defense':{primary:'arcane',model:'pure',element:'arcane',weapons:['Wand'],armor:'Cloth',milestones:['arcane_resonance','arcane_surge','arcane_mastery'],focus:'spell',potionPolicy:'defense'}
});
const OPENING_SKILLS=Object.freeze({blood:'bleeding_edge',fury:'quick_hands',
 radiance:'strong_heart',aegis:'guarded_block',arcane:'arcane_focus',decay:'corrupting_touch'});
function getPlan(id){if(!Object.hasOwn(BUILDS,id))throw Error('Unknown strategic agent build '+id);return BUILDS[id];}
function pressure(history=[]){
 const recent=history.slice(-3),fights=recent.flatMap(t=>t.rooms||[]).filter(f=>f?.hpMax>0);
 const deaths=recent.filter(t=>t.status==='defeat').length;
 const hardFights=fights.filter(f=>f.died||f.minHpPct<35||f.damageTaken>f.hpMax*.60).length;
 const hurt=fights.filter(f=>f.hpStart>f.hpEnd&&((f.hpStart-f.hpEnd)/f.hpMax)>.40).length;
 return {deaths,fights:fights.length,hardFights,hurt,
  needsSurvival:deaths>=1||hardFights>=2||fights.length>=3&&hurt/fights.length>=.45};
}
function activeFamilies(plan,earned,history=[],progress=null){
 const wanted=[plan.primary],p=pressure(history);
 if(plan.secondary&&earned>=(plan.secondAt||12))wanted.push(plan.secondary);
 // Once a genuinely earned third Affinity is unlocked, keep that investment
 // eligible even when a later Expedition went better. Only an explicit,
 // validated strategic reset may deliberately unlearn it.
 const thirdAlreadyOwned=!!(plan.third&&progress?.nodes?.includes('affinity_'+plan.third));
 if(plan.third&&earned>=(plan.thirdAt||28)&&
  (plan.model==='three'||plan.model==='adaptive'&&(p.needsSurvival||thirdAlreadyOwned)))wanted.push(plan.third);
 return {families:wanted,pressure:p};
}
const bases=nodes=>new Map(nodes.map(n=>[n.id,n]));
const nodeId=id=>id?.replace(/_rank\d+$/,'');
function ownedSet(progress){return new Set((progress.nodes||[]).map(nodeId));}
function excludes(node,owned,graph){
 if(!node)return true;
 if(node.excludes?.some(id=>owned.has(id)))return true;
 for(const id of owned){if(graph.get(id)?.excludes?.includes(node.id))return true;}
 return false;
}
function usable(n,active,mode,plan){return !!n&&!n.pending&&
 !(plan.decayRole&&((n.id==='corruption_cycle'&&!['cycle','hybrid'].includes(plan.decayRole))||(n.id==='corruption_nova'&&!['overflow','hybrid'].includes(plan.decayRole))||(n.id==='outbreak'&&plan.decayRole!=='outbreak')))&&(!n.family||active.includes(n.family))&&
 (!n.element||n.element===mode)&&(!n.pair||(!!plan.mix&&n.pair.every(f=>active.includes(f))))&&
 (n.kind!=='mixed'||!!plan.mix&&n.pair?.every(f=>active.includes(f)));}
function scoreNode(n,plan,active,context={}){
 const p=plan.primary,s=plan.secondary,mode=plan.element||'arcane',focus=plan.focus;
 let score=n.family===p?4:n.family===s?2.8:1.6;
 if(n.kind==='affinity')return score+20;
 if(n.kind==='choice')return n.id==='element_choice'&&active.includes('arcane')?19:-200;
 if(n.kind==='focused')score+=11+(n.tier||1)*1.1;
 else if(n.kind==='mixed')score+=plan.mix?13+(n.tier||1)*1.3:-12;
 else if(n.kind==='element')score+=9+(n.tier||1);
 else if(n.kind==='basic')score+=9.5+(n.tier||1);
 else if(n.kind==='stat')score+=2.2+(n.tier||1)*.55;
 // Relative stat-node value: percentage points on a normalized reference,
 // not legacy flat units. HP uses a 250-point reference to retain its role weight.
 const ability=n.description||'',stats=plan.statContext;
 if(stats&&n.kind==='stat'){
  const cap=(v,max)=>Math.max(0,Math.min(1,(max-(Number(v)||0))/(max*.15)));
  if(n.critChance)score+=n.critChance*(cap(stats.crit,100)-.5)*2;
  if(n.guardChance)score+=n.guardChance*(cap(stats.blockChance,65)-.5)*3;
  if(n.pctSpeed)score+=n.pctSpeed*(cap(stats.attacksPerSec,4.2)-.5)*100;
  if(n.manaCostReduction)score+=n.manaCostReduction*(cap(stats.manaCostReduction,.25)-.5)*140;
  if(!stats.mana&&(n.pctMana||n.pctRegen||n.manaCostReduction)&&!active.some(f=>f==='arcane'||f==='decay'))score-=5;
  if(stats.spellPower>0&&n.pctSpell)score+=Math.min(3,stats.spellPower*n.pctSpell*.12);
 }
 if(focus==='spell'||focus==='rot'){
  score+=(n.pctSpell||0)*100*1.9+((n.pctRegen||0)*5+(n.flatRegen||0))*13+((n.pctMana||0)*100+(n.flatMana||0))*.65+(n.critChance||0)*.8+(n.manaCostReduction||0)*200+(n.spell||0)*30;
  if(/Mana|Spell|Arcane|Rot|cast|Intellect/i.test(ability))score+=2.5;
  if(focus==='rot'&&stats){const physical=!(plan.weapons||[]).every(w=>['Staff','Wand'].includes(w));score+=(n.pctAttack||0)*(physical?170:35)+(n.rotBonus||0)*180+(n.pctSpeed||0)*(physical?80:25);if(physical&&/Attack Power/i.test(ability))score+=2.5;}
  else if(/Attack Power|Strength|Endurance/i.test(ability))score-=1;
  if(n.attribute==='int')score+=3.1;
 }
 if(focus==='bleed'||focus==='speed'){
  score+=(n.pctAttack||0)*100*1.8+(n.pctSpeed||0)*1.3*65+(n.critChance||0)*1.6+(n.healingPower||0)*100+(n.attack||0)*30;
  if(/Bleed|Sunder|attack speed|Attack Power|Strength|Agility|critical/i.test(ability))score+=2.6;
  if(n.attribute==='str'||n.attribute==='agi')score+=3;
 }
 if(focus==='defense'||active.includes('aegis')||active.includes('radiance')){
  score+=(n.pctLife||0)*250*.35+(n.pctArmor||0)*100*1.2+(n.guardChance||0)*2+(n.barrierPower||0)*150+(n.healingPower||0)*180+(n.pctSpell||0)*80+
   (n.healthRegen||0)*1200;
  if(/Barrier|Armor|Defense|Regenerat|Health|Endurance|block/i.test(ability))score+=2.4;
  if(n.attribute==='end')score+=3;
 }
 // Strategically important eventual skills, not a random walk down graph order.
 const rank=(plan.milestones||[]).indexOf(n.id);
 if(rank>=0)score+=8-Math.min(5,rank);
 if(n.gateFor&&plan.milestones?.includes(n.gateFor))score+=1.5;
 if(focus==='rot'&&['corrupting_touch','blightburst','virulent_rot','contagious_touch','corruption_cycle','corruption_nova','soul_drain','wasting_curse','wither'].includes(n.id))score+=3;
 if(n.kind==='stat'&&n.id.startsWith('outer_')&&!plan.mix)score-=3;
 if(n.gateFor&&!plan.milestones?.includes(n.gateFor))score-=1.5;
 if(n.kind==='stat'&&n.id.startsWith('root_'))score+=3;
 if(n.kind==='stat'&&n.id.startsWith('minor_'))score-=6;
 if(n.kind==='stat'&&n.family&&n.family!==p&&n.family!==s&&!context.needsSurvival)
  score-=1;
 if(mode!=='arcane'&&n.element==='arcane')score=-500;
 return score;
}
// Minimum legal prerequisite route, choosing alternative prerequisites by
// actual incremental point cost, not whichever 'anyRequires' happens to be first.
function routeTo(T,progress,target,plan,active){
 const graph=bases(T.NODES),existing=ownedSet(progress);
 const mode=plan.element||'arcane';
 function build(id,owned,visiting){
  if(owned.has(id))return [];
  const node=graph.get(id);
  if(!usable(node,active,mode,plan)||excludes(node,owned,graph)||visiting.has(id))return null;
  const local=new Set(owned),next=new Set(visiting);next.add(id);
  let route=[];
  const addRoute=r=>{if(!r)return false;for(const step of r)if(!local.has(step)){local.add(step);route.push(step);}return true;};
  const required=[...(node.requires?[node.requires]:[]),...(node.prerequisites||[])];
  for(const dep of required)if(!addRoute(build(dep,local,next)))return null;
  if(node.anyRequires?.length&&!node.anyRequires.some(key=>local.has(key))){
   const candidates=node.anyRequires.map(key=>build(key,local,next)).filter(x=>x!==null)
    .sort((a,b)=>a.length-b.length||
      b.reduce((sum,x)=>sum+scoreNode(graph.get(x),plan,active),0)-
      a.reduce((sum,x)=>sum+scoreNode(graph.get(x),plan,active),0));
   if(!candidates.length||!addRoute(candidates[0]))return null;
  }
  if(!local.has(id)){local.add(id);route.push(id);}
  return route;
 }
 return build(target,existing,new Set());
}
function allocateRoute(T,progress,target,plan,active){
 const route=routeTo(T,progress,target,plan,active);
 if(!route)return {progress,purchased:[],feasible:false};
 let p=progress;const purchased=[];
 for(const id of route){
  const before=T.allocate(p,id);
  if(!before)return {progress:p,purchased,feasible:false};
  p=before;purchased.push(id);
  if(id==='element_choice'&&plan.element&&plan.element!=='arcane'){
   const changed=T.selectElement(p,plan.element);
   if(!changed)throw Error('Native element selection failed in pure planning');
   p=changed;
  }
 }
 return {progress:p,purchased,feasible:true};
}
function canOwnMilestone(T,progress,plan,active,id){
 if(!bases(T.NODES).has(id))return Infinity;
 const hypothetical={...progress,xp:typeof T.xpForPoints==='function'?T.xpForPoints(T.MAX_POINTS):T.POINT_XP*T.MAX_POINTS,nodes:[],prepared:null};
 const result=allocateRoute(T,hypothetical,id,plan,active);
 return result.feasible?result.progress.nodes.length:Infinity;
}
function candidateMilestone(T,progress,plan,active,earned){
 // Most advanced affordable goal, resolving its actual prerequisites.
 const goals=(plan.milestones||[]).filter(id=>{
  const n=T.NODES.find(x=>x.id===id);return usable(n,active,plan.element||'arcane',plan);
 });
 if(plan.orderedMilestones){
  const next=goals.find(id=>!ownedSet(progress).has(id));
  if(!next)return null;
  const cost=canOwnMilestone(T,progress,plan,active,next);
  return cost<=earned?{id:next,index:goals.indexOf(next),cost}:null;
 }
 return goals.map((id,index)=>({id,index,cost:canOwnMilestone(T,progress,plan,active,id)}))
  .filter(x=>x.cost<=earned)
  .sort((a,b)=>b.cost-a.cost||a.index-b.index)[0]||null;
}
function bestAvailable(T,progress,plan,active){
 const owned=ownedSet(progress),graph=bases(T.NODES),mode=plan.element||'arcane';
 const choices=T.NODES.filter(n=>usable(n,active,mode,plan)&&!excludes(n,owned,graph)&&
  !owned.has(n.id)&&(!n.requires||owned.has(n.requires))&&
  (!n.prerequisites||n.prerequisites.every(x=>owned.has(x)))&&
  (!n.anyRequires||n.anyRequires.some(x=>owned.has(x))))
 .map(n=>({id:n.id,score:scoreNode(n,plan,active)}))
 .sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
 for(const choice of choices.slice(0,16))if(T.allocate(progress,choice.id))return choice.id;
 return null;
}
function fill(T,progress,plan,active,earned,milestone){
 let p=progress,purchases=[],goals=[];
 const add=(target,partial=false)=>{
  const r=routeTo(T,p,target,plan,active);
  if(!r)return false;
  for(const id of r){
   if(p.nodes.length>=earned)return false;
   const next=T.allocate(p,id);
   if(!next)return false;
   p=next;purchases.push(id);
   if(id==='element_choice'&&plan.element&&plan.element!=='arcane'){
    const chosen=T.selectElement(p,plan.element);
    if(!chosen)throw Error('Unavailable native elemental attunement '+plan.element);
    p=chosen;
   }
  }
  goals.push(target);
  return true;
 };
 for(const family of active){
  if(!ownedSet(p).has('affinity_'+family)){
   // Allow partial route when only one point remains; no points are minted.
   const route=routeTo(T,p,'affinity_'+family,plan,active);
   if(route)for(const id of route){
    if(p.nodes.length>=earned)break;
    const next=T.allocate(p,id);if(!next)break;
    p=next;purchases.push(id);
   }
  }
  // First build a real functioning basic ability, not a detour of harmless
  // +1 attributes toward an expensive late-game milestone. This also applies
  // when a secondary/tertiary Affinity becomes affordable.
  if(ownedSet(p).has('affinity_'+family)&&!ownedSet(p).has(OPENING_SKILLS[family])){
   const route=routeTo(T,p,OPENING_SKILLS[family],plan,active);
   if(route)for(const id of route){
    if(p.nodes.length>=earned)break;
    const next=T.allocate(p,id);if(!next)break;
    p=next;purchases.push(id);
   }
  }
 }
 if(active.includes('arcane')&&!ownedSet(p).has('element_choice'))add('element_choice');
 if(active.includes('arcane')&&plan.element&&plan.element!=='arcane'&&
  ownedSet(p).has('element_choice')&&p.element!==plan.element){
  const changed=T.selectElement(p,plan.element);if(changed)p=changed;
 }
 if(milestone&&!ownedSet(p).has(milestone.id))add(milestone.id);
 // An explicit next skill path is preferred to blind stat accumulation.
 const aspirational=(plan.milestones||[]).filter(id=>{
  const n=T.NODES.find(x=>x.id===id);
  return usable(n,active,plan.element||'arcane',plan)&&!ownedSet(p).has(id);
 }).map((id,i)=>({id,i,cost:routeTo(T,p,id,plan,active)?.length??Infinity}))
 .filter(x=>Number.isFinite(x.cost))
 .sort((a,b)=>a.i-b.i||a.cost-b.cost);
 for(let loops=0;loops<100&&p.nodes.length<earned;loops++){
  const remaining=earned-p.nodes.length;
  const nextGoal=plan.orderedMilestones?
   (aspirational[0]&&!ownedSet(p).has(aspirational[0].id)&&
    (routeTo(T,p,aspirational[0].id,plan,active)?.length||Infinity)<=remaining?aspirational[0]:null):
   aspirational.find(x=>!ownedSet(p).has(x.id)&&
    (routeTo(T,p,x.id,plan,active)?.length||Infinity)<=remaining);
  if(nextGoal){if(add(nextGoal.id))continue;}
  // Progress toward a known skill if close; prefer a legal best available
  // node when the goal is still too remote.
  const upcoming=aspirational.find(x=>!ownedSet(p).has(x.id));
  const route=upcoming&&routeTo(T,p,upcoming.id,plan,active);
  const onRoute=route?.[0];
  const direct=bestAvailable(T,p,plan,active);
  const chosen=onRoute&&T.allocate(p,onRoute)&&
   (route.length<=Math.max(3,remaining+3))?onRoute:direct;
  if(!chosen)break;
  const next=T.allocate(p,chosen);if(!next)break;
  p=next;purchases.push(chosen);
  if(chosen==='element_choice'&&plan.element&&plan.element!=='arcane'){
   const attuned=T.selectElement(p,plan.element);if(!attuned)throw Error('Attunement rejected');
   p=attuned;
  }
 }
 return {progress:p,purchases,goals};
}
function originalPropose(T,progress,preset,history=[],resets=0,statContext=null){
 if(!T.valid(progress))throw Error('Agent received invalid genuine Talent state');
 const rawPlan=typeof preset==='string'?getPlan(preset):preset,plan=statContext?{...rawPlan,statContext}:rawPlan;
 const earned=T.earned(progress),stage=activeFamilies(plan,earned,history,progress);
 const milestone=candidateMilestone(T,progress,plan,stage.families,earned);
 let original=fill(T,progress,plan,stage.families,earned,milestone);
 let resetReason=null;
 // A deep skill can justify resetting previously invested less-useful nodes,
 // but ONLY when all its native prerequisites are affordable from real XP.
 if(milestone&&!ownedSet(original.progress).has(milestone.id)&&
  !ownedSet(progress).has(milestone.id)&&resets<2){
  const fresh=T.reset(progress);
  const alternative=fill(T,fresh,plan,stage.families,earned,milestone);
  if(ownedSet(alternative.progress).has(milestone.id)&&
   !ownedSet(original.progress).has(milestone.id)){
   resetReason='affordable_milestone_'+milestone.id;
   original=alternative;
  }
 }
 if(!T.valid(original.progress)||original.progress.xp!==progress.xp)
  throw Error('Talent proposal must preserve real XP and tree validity');
 return {plan:plan.primary,model:plan.model,focus:plan.focus,allowed:stage.families,
  pressure:stage.pressure,milestone:milestone?.id||null,
  resetReason,purchases:original.purchases,
  expectedNodes:[...original.progress.nodes],expectedElement:original.progress.element||'arcane',
  earned,spent:original.progress.nodes.length};
}
// B8.6B.2 R: validated strategic plans only. All other plans keep
// the existing policy until independent population-wide validation.
const signatureByPlan=new Map(Object.entries({"blood-sword":"heart_of_carnage","blood-two-handed":"cleave_mastery","fury-daggers":"unchained_fury","fury-bow":"bow_pierce","radiance-pure":"heart_of_the_wild","decay-cycle-daggers":"corruption_cycle","decay-outbreak":"outbreak","decay-overflow-wand":"corruption_nova","arcane-arcane-pure":"arcane_mastery","arcane-fire-pure":"combustion","arcane-lightning-pure":"chain_discharge","aegis-radiance":"sanctuary","decay-arcane-aegis":"grave_bloom","blood-fury":"reapers_cadence","arcane-fire-aegis":"arcane_bastion"}));
function incrementalMilestone(T,progress,plan,active,earned){
 const goals=(plan.milestones||[]).filter(id=>!ownedSet(progress).has(id)&&usable(T.NODES.find(x=>x.id===id),active,plan.element||'arcane',plan));
 const free=earned-progress.nodes.length;
 const choices=goals.map((id,index)=>({id,index,cost:routeTo(T,progress,id,plan,active)?.length??Infinity}));
 const target=plan.orderedMilestones?choices[0]:choices.find(g=>g.cost<=free);
 return target&&target.cost<=free?target:null;
}
function incrementalFill(T,progress,plan,active,earned,milestone){
 let p=progress,purchases=[],goals=[];
 const add=(target,partial=false)=>{
  const r=routeTo(T,p,target,plan,active);
  if(!r)return false;
  for(const id of r){
   if(p.nodes.length>=earned)return false;
   const next=T.allocate(p,id);
   if(!next)return false;
   p=next;purchases.push(id);
   if(id==='element_choice'&&plan.element&&plan.element!=='arcane'){
    const chosen=T.selectElement(p,plan.element);
    if(!chosen)throw Error('Unavailable native elemental attunement '+plan.element);
    p=chosen;
   }
  }
  goals.push(target);
  return true;
 };
 for(const family of active){
  if(!ownedSet(p).has('affinity_'+family)){
   // Allow partial route when only one point remains; no points are minted.
   const route=routeTo(T,p,'affinity_'+family,plan,active);
   if(route)for(const id of route){
    if(p.nodes.length>=earned)break;
    const next=T.allocate(p,id);if(!next)break;
    p=next;purchases.push(id);
   }
  }
  // First build a real functioning basic ability, not a detour of harmless
  // +1 attributes toward an expensive late-game milestone. This also applies
  // when a secondary/tertiary Affinity becomes affordable.
  if(ownedSet(p).has('affinity_'+family)&&!ownedSet(p).has(OPENING_SKILLS[family])){
   const route=routeTo(T,p,OPENING_SKILLS[family],plan,active);
   if(route)for(const id of route){
    if(p.nodes.length>=earned)break;
    const next=T.allocate(p,id);if(!next)break;
    p=next;purchases.push(id);
   }
  }
 }
 if(active.includes('arcane')&&!ownedSet(p).has('element_choice'))add('element_choice');
 if(active.includes('arcane')&&plan.element&&plan.element!=='arcane'&&
  ownedSet(p).has('element_choice')&&p.element!==plan.element){
  const changed=T.selectElement(p,plan.element);if(changed)p=changed;
 }
 if(milestone&&!ownedSet(p).has(milestone.id))add(milestone.id);
 // An explicit next skill path is preferred to blind stat accumulation.
 const aspirational=(plan.milestones||[]).filter(id=>{
  const n=T.NODES.find(x=>x.id===id);
  return usable(n,active,plan.element||'arcane',plan)&&!ownedSet(p).has(id);
 }).map((id,i)=>({id,i,cost:routeTo(T,p,id,plan,active)?.length??Infinity}))
 .filter(x=>Number.isFinite(x.cost))
 .sort((a,b)=>a.i-b.i||a.cost-b.cost);
 for(let loops=0;loops<100&&p.nodes.length<earned;loops++){
  const remaining=earned-p.nodes.length;
  const pending=aspirational.filter(x=>!ownedSet(p).has(x.id));
  const nextGoal=plan.orderedMilestones?
   (pending[0]&&(routeTo(T,p,pending[0].id,plan,active)?.length||Infinity)<=remaining?pending[0]:null):
   pending.find(x=>(routeTo(T,p,x.id,plan,active)?.length||Infinity)<=remaining);
  if(nextGoal){if(add(nextGoal.id))continue;}
  // Progress toward a known skill if close; prefer a legal best available
  // node when the goal is still too remote.
  const upcoming=aspirational.find(x=>!ownedSet(p).has(x.id));
  const route=upcoming&&routeTo(T,p,upcoming.id,plan,active);
  const onRoute=route?.[0];
  const direct=bestAvailable(T,p,plan,active);
  const chosen=onRoute&&T.allocate(p,onRoute)?onRoute:direct;
  if(!chosen)break;
  const next=T.allocate(p,chosen);if(!next)break;
  p=next;purchases.push(chosen);
  if(chosen==='element_choice'&&plan.element&&plan.element!=='arcane'){
   const attuned=T.selectElement(p,plan.element);if(!attuned)throw Error('Attunement rejected');
   p=attuned;
  }
 }
 return {progress:p,purchases,goals};
}

function incrementalPropose(T,progress,preset,history=[],resets=0,statContext=null){
 if(!T.valid(progress))throw Error('Agent received invalid genuine Talent state');
 const rawPlan=typeof preset==='string'?getPlan(preset):preset,plan=statContext?{...rawPlan,statContext}:rawPlan;
 const earned=T.earned(progress),stage=activeFamilies(plan,earned,history,progress);
 const milestone=incrementalMilestone(T,progress,plan,stage.families,earned);
 let original=incrementalFill(T,progress,plan,stage.families,earned,milestone);
 let resetReason=null;
 if(!T.valid(original.progress)||original.progress.xp!==progress.xp)
  throw Error('Talent proposal must preserve real XP and tree validity');
 return {plan:plan.primary,model:plan.model,focus:plan.focus,allowed:stage.families,
  pressure:stage.pressure,milestone:milestone?.id||null,
  resetReason,purchases:original.purchases,
  expectedNodes:[...original.progress.nodes],expectedElement:original.progress.element||'arcane',
  earned,spent:original.progress.nodes.length};
}

function adaptivePropose(T,progress,preset,history=[],resets=0,statContext=null){
 const raw=typeof preset==='string'?getPlan(preset):preset,plan=statContext?{...raw,statContext}:raw;
 const target=typeof preset==='string'?signatureByPlan.get(preset):null;
 const initial=ownedSet(progress),earned=T.earned(progress);
 // Reuse the incremental B8.6B planner, disallow its own respec path.
 const inc=incrementalPropose(T,progress,preset,history,2,statContext);
 if(inc.resetReason)throw Error('Unexpected incremental reset');const allowed=inc.allowed;
 if(!target||initial.has(target)||inc.expectedNodes.some(id=>nodeId(id)===target)||!plan.milestones.includes(target))return inc;
 const node=T.NODES.find(n=>n.id===target);
 if(!node||node.pending||node.family&&!allowed.includes(node.family)||node.pair&&!node.pair.every(f=>allowed.includes(f))||node.element&&node.element!==(plan.element||'arcane'))return inc;
 // Respect ordered milestones: only prioritize a terminal goal after
 // preceding ordered goals are owned, or can be retained in the same build.
 const previousGoals=plan.milestones.filter(id=>initial.has(id)),requiredEarlier=plan.orderedMilestones?plan.milestones.slice(0,plan.milestones.indexOf(target)):[];
 const protectedCore=[OPENING_SKILLS[plan.primary],...progress.nodes.filter(id=>id.startsWith('affinity_')),'element_choice'].filter(id=>initial.has(id));
 function build(reset,order){
  let v=reset?T.reset(progress):progress;const purchases=[];
  if(!v)return null;
  const buy=id=>{
   if(ownedSet(v).has(id))return true;
   const route=routeTo(T,v,id,plan,allowed);
   if(!route||route.length>earned-v.nodes.length)return false;
   // A route may be partly legal before an exclusion; discard the entire
   // hypothetical alternative if any requested step is rejected.
   for(const step of route){
    const next=T.allocate(v,step);if(!next)return false;v=next;purchases.push(step);
    if(step==='element_choice'&&plan.element&&plan.element!=='arcane'){const next=T.selectElement(v,plan.element);if(!next)return false;v=next;}
   }
   return ownedSet(v).has(id);
  };
  for(const id of order)if(!buy(id))return null;
  const extra=incrementalPropose(T,v,preset,history,2,statContext);
  if(extra.resetReason)return null;
  const final=new Set(extra.expectedNodes.map(nodeId)),lost=previousGoals.filter(id=>!final.has(id));
  if(!final.has(target)||!protectedCore.every(id=>final.has(id))||!requiredEarlier.every(id=>final.has(id)))return null;
  if(lost.length>(reset?1:0))return null;
  if((progress.element||'arcane')!=='arcane'&&initial.has('element_choice')&&extra.expectedElement!==progress.element)return null;
  return {...extra,purchases:[...purchases,...extra.purchases],resetReason:reset?'adaptive_signature_'+target:null,milestone:target,retained:previousGoals.length-lost.length};
 }
 // Prefer direct acquisition using the existing tree whenever it fits.
 const direct=build(false,[...requiredEarlier,target]);
 if(direct){const {retained,...result}=direct;return result;}
 // Exactly one strategic respec per account, after opening development.
 // A newly acquired signature must outweigh at most one displaced goal;
 // never sacrifice the primary basic, owned affinities or attunement.
 if(resets>=1||earned<12||!initial.has(OPENING_SKILLS[plan.primary]))return inc;
 const core=[...new Set(['affinity_'+plan.primary,OPENING_SKILLS[plan.primary],...protectedCore])];
 const orders=[[...core,...requiredEarlier,target],[target,...core,...requiredEarlier]];
 const alternatives=orders.map(order=>build(true,[...new Set(order)])).filter(Boolean).sort((a,b)=>b.retained-a.retained||b.spent-a.spent||a.purchases.length-b.purchases.length);
 if(!alternatives.length)return inc;
 const {retained,...result}=alternatives[0];return result;
}

function propose(T,progress,preset,history=[],resets=0,statContext=null){
 return (typeof preset==='string'&&signatureByPlan.has(preset)?adaptivePropose:originalPropose)(T,progress,preset,history,resets,statContext);
}
function evaluateGear(item,profile,baseScore,target='weapon'){
 if(!profile?.plan)return baseScore;
 const plan=getPlan(profile.plan),weapon=item?.subtype||null,slot=target||item?.slot,
  magic=plan.primary==='arcane'||plan.secondary==='arcane',
  // Research cohorts deliberately compare alternate gear preferences. Keep
  // the production scoring policy unchanged unless this opt-in is present.
  preferredArmor=profile.researchGearPreference===true?profile.armor:plan.armor,
  preferredWeapons=profile.researchGearPreference===true?profile.weapons:plan.weapons,
  tank=preferredArmor==='Plate';
 let value=baseScore;
 if(slot==='weapon'){
  if(preferredWeapons.includes(weapon))value+=28;
  else value-=magic?22:12;
  if(weapon==='Staff'&&magic)value+=4;
  if(weapon==='Wand'&&magic)value+=4;
  if(weapon==='Bow'&&plan.focus==='speed')value+=2;
 }else if(slot==='offhand'){
  if(weapon==='Orb'&&magic)value+=15;
  if(weapon==='Tome'&&(magic||plan.focus==='rot'))value+=10;
  if(plan.focus==='rot'&&preferredWeapons.includes('Daggers')&&['Daggers','Off-Hand Dagger'].includes(weapon))value+=15;
  if(weapon==='Shield'&&tank)value+=14;
  if(weapon==='Charm'&&plan.secondary==='radiance')value+=11;
 }else if(['armor','helm','gloves','boots','belt'].includes(slot)){
  const armor=item?.armorType||item?.subtype;
  if(armor===preferredArmor)value+=11;
  else if(['Plate','Leather','Cloth'].includes(armor))value-=8;
 }
 // Candidate score is never a claim of simulated DPS: legal native items and
 // actual stat affixes still determine whether equipping is possible.
 return Number(value.toFixed(2));
}
function potionPriority(kind,profile,base,context={}){
 if(!profile?.plan)return base;
 const plan=getPlan(profile.plan),magic=plan.primary==='arcane'||plan.secondary==='arcane',dot=plan.focus==='rot'||plan.focus==='bleed',
  manaUser=magic||plan.focus==='rot',threat=context.threat||'boss';
 let score=base;
 if(kind==='health'||kind==='renewal')score+=25;
 if(kind==='mana'&&manaUser)score+=15;
 if(kind==='rejuvenation'&&manaUser)score+=15;
 if(kind==='withering'&&dot)score+=20;
 if(kind==='precision'&&['speed','bleed'].includes(plan.focus))score+=15;
 if(kind==='phantom'&&plan.armor==='Leather')score+=15;
 if(kind==='executioner'&&threat==='boss')score+=12;
 if(kind==='arcane'&&magic)score+=35;
 if(kind==='might'&&!magic)score+=35;
 if(kind==='barrier'||kind==='ironhide')score+=threat==='boss'?24:17;
 if(kind==='haste'&&plan.focus==='speed')score+=27;
 if(kind==='purifying'&&context.condition)score+=24;
 if(kind==='fortune'&&threat==='boss')score-=20;
 if(kind==='trail'&&threat==='boss')score-=18;
 if(plan.potionPolicy==='offense'){
  if(['arcane','might','haste','withering','precision','executioner'].includes(kind))score+=28;
  if(['barrier','ironhide','phantom','renewal'].includes(kind))score-=15;
 }else if(plan.potionPolicy==='defense'){
  if(['barrier','ironhide','phantom','renewal'].includes(kind))score+=40;
  if(['arcane','might','haste','withering','precision','executioner'].includes(kind))score-=16;
 }
 return score;
}
module.exports={BUILDS,OPENING_SKILLS,getPlan,pressure,activeFamilies,routeTo,scoreNode,
 canOwnMilestone,candidateMilestone,propose,evaluateGear,potionPriority};
