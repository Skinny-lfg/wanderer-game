// Runtime adapter for the rebuilt talent graph. Progress uses the existing XP/node envelope.
(function(root){'use strict';
const catalog=root.WandererTalentCatalog,G=root.WandererTalentGraph,B=root.WandererTalentGraphBridge,graph=G.createGraph(root.WandererV012Buildcraft.CATALOG,catalog.NODES),byId=new Map(graph.map(n=>[n.id,n]));
const MAX_POINTS=100,POINT_XP=100,ATTRIBUTES=catalog.ATTRIBUTES;
// B8.6A-C. POINT_XP is only the historical flat-XP unit.
const XP_CURVE='b86a-c',thresholds=[0];
function pointCost(n){if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid point count');return Math.round(60+2*n+.006*n*n*n);}
function extend(){const n=thresholds.length-1;thresholds.push(thresholds[n]+pointCost(n));}
function xpForPoints(n){if(!Number.isSafeInteger(n)||n<0||n>50000)throw Error('Invalid point count');while(thresholds.length<=n)extend();const xp=thresholds[n];if(!Number.isSafeInteger(xp))throw Error('Experience threshold exceeds safe integer range');return xp;}
function earnedLevels(xp){if(!Number.isSafeInteger(xp)||xp<0)throw Error('Invalid experience');while(thresholds.at(-1)<=xp)extend();let lo=0,hi=thresholds.length-1;while(lo+1<hi){const mid=Math.floor((lo+hi)/2);if(thresholds[mid]<=xp)lo=mid;else hi=mid;}return lo;}
function levelInfo(v){const earned=earnedLevels(v.xp);return {earned,level:earned+1,current:v.xp-xpForPoints(earned),required:pointCost(earned)};}
function expeditionMultiplier(e){if(!Number.isSafeInteger(e)||e<1)throw Error('Invalid Expedition');return Math.pow(1+(e-1)/4,.85);}
// Historical room award retained for study reproducibility; not used by live persistence.
function encounterXP({expedition=1,boss=false,elite=false,event=false,totalMobCount=1,wisdom=false}={}){
 const base=boss?45:elite?30:event?15:20,group=boss||elite||event?1:totalMobCount>=18?1.3:totalMobCount>=10?1.2:totalMobCount>1?1.1:1;
 return Math.round(base*group*expeditionMultiplier(expedition)*(wisdom?1.25:1));
}
// B8.6C.3: M2 + strong XP-only anti-farming.
const CREATURE_XP=Object.freeze({principal:20,minion:2,elite:30,boss:45});
function creatureRoster(actors){
 if(!Array.isArray(actors)||!actors.length)throw Error('Missing original XP roster');
 const roster={principal:0,minion:0,elite:0,boss:0};
 for(const actor of actors){
  if(!actor||typeof actor!=='object')throw Error('Invalid original XP actor');
  const role=actor.boss?'boss':actor.miniboss?'elite':actor.role==='minion'?'minion':'principal';roster[role]++;
 }
 return roster;
}
function creatureBaseXP(roster){
 if(!roster||!Object.keys(CREATURE_XP).every(k=>Number.isSafeInteger(roster[k])&&roster[k]>=0))throw Error('Invalid original XP roster');
 const total=Object.keys(CREATURE_XP).reduce((n,k)=>n+roster[k],0);
 if(!Number.isSafeInteger(total)||total<1)throw Error('Empty original XP roster');
 const base=Object.keys(CREATURE_XP).reduce((n,k)=>n+CREATURE_XP[k]*roster[k],0);
 if(!Number.isSafeInteger(base))throw Error('Invalid creature XP budget');return base;
}
function olderExpeditionXPFactor(expedition,frontier){
 if(!Number.isSafeInteger(expedition)||expedition<1||!Number.isSafeInteger(frontier)||frontier<expedition)throw Error('Invalid XP frontier');
 return Math.max(.2,Math.pow(Math.min(1,expedition/(.8*frontier)),1.5));
}
function creatureEncounterXP({expedition=1,frontier=expedition,roster=null,event=false,wisdom=false}={}){
 const base=event?15:creatureBaseXP(roster);
 return Math.round(base*expeditionMultiplier(expedition)*(wisdom?1.25:1)*olderExpeditionXPFactor(expedition,frontier));
}
const attributeBudget=xp=>Math.max(0,earnedLevels(xp)-MAX_POINTS);
function upgradeLegacyXp(v){
 if(!v||v.xpCurve!==undefined)return v;
 if(v.treeVersion!==15||!Number.isSafeInteger(v.xp)||v.xp<0)throw Error('Invalid legacy experience');
 const n=Math.floor(v.xp/POINT_XP),next={...v,xpCurve:XP_CURVE,xp:xpForPoints(n)+Math.floor((v.xp%POINT_XP)*pointCost(n)/POINT_XP)};
 if(!valid(next))throw Error('Invalid legacy talent progress');
 return next;
}
function attributes(v){const saved=v?.attributes||{};return Object.fromEntries(ATTRIBUTES.map(key=>[key,saved[key]||0]));}
function spentAttributes(v){return Object.values(attributes(v)).reduce((sum,n)=>sum+n,0);}
function availableAttributes(v){if(!valid(v))throw Error('Invalid Talent/attribute progress');return attributeBudget(v.xp)-spentAttributes(v);}
function ranks(v){const out={};for(const id of v.nodes){const m=id.match(/^(.*)_rank(\d+)$/),base=m?m[1]:id,n=m?+m[2]:1;if(n!==(out[base]||0)+1)return null;out[base]=n;}return out;}
function points(v){return Math.min(MAX_POINTS,earnedLevels(v.xp));}
function valid(v){
 if(!v||v.treeVersion!==15||v.xpCurve!==undefined&&v.xpCurve!==XP_CURVE||!Number.isSafeInteger(v.xp)||v.xp<0||
  !Array.isArray(v.nodes)||v.starterPoints!==undefined||
  v.element!==undefined&&!['fire','frost','lightning'].includes(v.element))return false;
 const a=v.attributes;
 if(a!==undefined){
  if(!a||typeof a!=='object'||Array.isArray(a)||
   Object.keys(a).some(key=>!ATTRIBUTES.includes(key)||
     !Number.isSafeInteger(a[key])||a[key]<0))return false;
  let remaining=attributeBudget(v.xp);
  for(const key of ATTRIBUTES){const value=a[key]||0;if(value>remaining)return false;remaining-=value;}
 }
 const rs=ranks(v),mode=v.element||'arcane';
 return !!rs&&G.valid(graph,{points:points(v),ranks:rs})&&
  Object.keys(rs).every(id=>!byId.get(id)?.pending&&(!byId.get(id)?.element||byId.get(id).element===mode))&&
  (!v.prepared||!!rs[v.prepared]&&!!byId.get(v.prepared)?.advanced);
}
function create(){return {xp:0,nodes:[],treeVersion:15,xpCurve:XP_CURVE,attributes:{}};}

function earned(v){if(!valid(v))throw Error('Invalid talent progress');return points(v);}
function allocate(v,id){if(!valid(v))return null;const m=id.match(/^(.*)_rank\d+$/),base=m?m[1]:id,node=byId.get(base);if(node?.pending||node?.element&&node.element!==(v.element||'arcane'))return null;if(base==='outbreak'&&v.nodes.some(x=>x.startsWith('affinity_')&&x!=='affinity_decay'))return null;const rs=ranks(v),p=G.allocate(graph,{points:points(v),ranks:rs},base);if(!p)return null;const rank=p.ranks[base],next={...v,nodes:[...v.nodes,rank===1?base:base+'_rank'+rank]};if(base.startsWith('affinity_')&&base!=='affinity_decay'&&next.nodes.includes('outbreak')){next.nodes=next.nodes.filter(x=>x!=='outbreak');let changed=true;while(changed){const owned=ranks(next),filtered=next.nodes.filter(x=>G.requirements(byId.get(x.replace(/_rank\d+$/,'')),owned));changed=filtered.length!==next.nodes.length;next.nodes=filtered;}if(next.prepared&&!next.nodes.includes(next.prepared))next.prepared=null;}return valid(next)?next:null;}
function selectElement(v,mode){if(!valid(v)||!v.nodes.includes('element_choice')||!['arcane','fire','frost','lightning'].includes(mode))return null;if(mode===(v.element||'arcane'))return v;const next={...v,nodes:v.nodes.filter(id=>{const base=id.replace(/_rank\d+$/,'');return !byId.get(base)?.element;})};if(mode==='arcane')delete next.element;else next.element=mode;
 // Refund dependent nodes only when their remaining routes are no longer legal.
 let changed=true;while(changed){const rs=ranks(next);const filtered=next.nodes.filter(id=>G.requirements(byId.get(id.replace(/_rank\d+$/,'')),rs));changed=filtered.length!==next.nodes.length;next.nodes=filtered;}
 if(next.prepared&&!next.nodes.includes(next.prepared))next.prepared=null;return valid(next)?next:null;}
function award(v,amount){
 if(!valid(v)||!Number.isSafeInteger(amount)||amount<0)throw Error('Invalid experience award');
 return {...v,xp:Math.min(Number.MAX_SAFE_INTEGER,v.xp+amount)};
}
function allocateAttribute(v,key){
 if(!valid(v)||!ATTRIBUTES.includes(key)||availableAttributes(v)<1)return null;
 const a=attributes(v);
 return {...v,attributes:{...a,[key]:a[key]+1}};
}
function reset(v){if(!valid(v))throw Error('Invalid talent progress');return {...v,nodes:[],prepared:null};}
function graphProgress(v){return {points:points(v),ranks:ranks(v)};}
function passiveIds(v){if(!valid(v))throw Error('Invalid talent progress');return B.project(graph,graphProgress(v),v.element||'arcane',v.prepared||null).permanentTalents;}
function apply(stats,v){if(!valid(v))throw Error('Invalid talent progress');Object.assign(stats,B.apply(stats,graph,graphProgress(v)));return stats;}
function bonuses(v){if(!valid(v))throw Error('Invalid talent progress');return B.bonuses(graph,graphProgress(v));}
function attributeBonuses(v){
 if(!v)return {};
 const all=bonuses(v),permanent=attributes(v),out={};
 for(const key of ATTRIBUTES){
  const total=(all[key]||0)+permanent[key];
  if(total)out[key]=total;
 }
 return out;
}
root.WandererAutomaticTalents=Object.freeze({NODES:graph,MAX_POINTS,POINT_XP,XP_CURVE,ATTRIBUTES,pointCost,xpForPoints,levelInfo,expeditionMultiplier,encounterXP,CREATURE_XP,creatureRoster,creatureBaseXP,olderExpeditionXPFactor,creatureEncounterXP,upgradeLegacyXp,create,valid,earned,allocate,selectElement,award,reset,passiveIds,apply,bonuses,attributeBonuses,attributeBudget:v=>{if(!valid(v))throw Error('Invalid Talent/attribute progress');return attributeBudget(v.xp);},attributes,spentAttributes,availableAttributes,allocateAttribute,cap:()=>MAX_POINTS,graphProgress});
})(globalThis);

