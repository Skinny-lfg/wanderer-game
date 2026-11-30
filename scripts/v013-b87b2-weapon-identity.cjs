'use strict';
// B8.7B.2: native checkpoint replay, no gameplay or decision policy changes.
const fs=require('node:fs'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const A=require('./v013-b87a-weapon-dominance.cjs');
const BASE='39f5f0a8249af584c7e1102a205633dc0e5ebdd7',OUT='reports/b87b2';
const IDS=['smart-fury-daggers','smart-decay-cycle-daggers','smart-decay-cycle-wand','smart-decay-overflow-wand','smart-decay-hybrid-staff','smart-decay-outbreak','smart-blood-two-handed','smart-arcane-arcane-pure'];
// B8.7A used indices 0..11. Fresh held-out account indices; screening only.
const INDICES=[24,25,26,27,28,29],PACKAGES=['Sword/Dagger','Daggers/Dagger','Two-Handed','Wand/Tome','Wand/Orb','Wand/Charm','Staff'];
const SC=A.SC.filter(s=>['solo','small','large','elite-tank','boss'].includes(s.id));
const PAIRS=[['Daggers/Dagger','Sword/Dagger'],['Daggers/Dagger','Two-Handed'],['Sword/Dagger','Two-Handed'],['Wand/Tome','Staff'],['Wand/Orb','Staff'],['Wand/Charm','Staff'],['Wand/Tome','Two-Handed'],['Wand/Orb','Two-Handed'],['Wand/Charm','Two-Handed'],['Staff','Two-Handed']];
const sum=(xs,f)=>xs.reduce((s,x)=>s+f(x),0),num=x=>Number(x)||0,mean=(xs,f)=>xs.length?sum(xs,f)/xs.length:null;
function write(name,x){fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(OUT+'/'+name+'.json',JSON.stringify(x));}
function validateRows(rows,expected){assert.equal(rows.length,expected);assert.equal(new Set(rows.map(r=>r.package)).size,expected);assert.equal(new Set(rows.map(r=>r.scenarioHash)).size,1,'Encounter drift');assert.equal(new Set(rows.map(r=>r.nonhands)).size,1,'Nonhand drift');for(const r of rows){assert(Number.isFinite(r.utility));assert.equal(Number(r.won)+Number(r.died)+Number(r.timeout),1);}}
function checkpoint(cp,scenarios=SC){
 const hands=PACKAGES.map(k=>cp.reference.find(h=>h.package===k));assert(hands.every(Boolean),'Reference coverage');
 const rows=scenarios.flatMap(sc=>{
  const rs=hands.map(h=>A.cell(cp,h,sc,A.SC.indexOf(sc)));validateRows(rs,PACKAGES.length);return rs;
 });
 // Legal final package enumeration is not proof of a reachable equip transaction.
 const available=Object.fromEntries(PACKAGES.map(k=>{const o=cp.owned.find(h=>h.package===k),r=hands.find(h=>h.package===k);return [k,{owned:!!o,ownedUtility:o?.utility??null,referenceUtility:r.utility,deltaOwned:o?o.utility-cp.current.utility:null,deltaReference:r.utility-cp.current.utility,mainBudget:r.weapon.v013Budget??null,offBudget:r.offhand?.v013Budget??0}];}));
 return {id:cp.id,seed:cp.seed,level:cp.level,points:cp.points,spent:cp.spent,current:cp.current.package,currentUtility:cp.current.utility,preferred:cp.preferred,available,rows};
}
function freeze(){assert.equal(execFileSync('git',['diff','--name-only',BASE,'HEAD','--','combat','economy','online','index.html','docs/combat','docs/economy','docs/online','docs/index.html','scripts',':!scripts/v013-b87b2-weapon-identity.cjs'],{encoding:'utf8'}).trim(),'','Native or existing research policy drift');}
function smoke(){
 freeze();assert(IDS.every(id=>A.IDS.includes(id)));assert(PACKAGES.every(k=>A.HANDS.some(h=>h[0]===k)));assert.equal(SC.length,5);assert.equal(new Set(INDICES).size,INDICES.length);
 const a=A.collect(IDS[0],23);assert(a.snapshots.length,'No earned checkpoint');const cp=a.snapshots[0],r=checkpoint(cp,[SC[0]]);
 const x=cp.reference.find(h=>h.package==='Daggers/Dagger'),y=cp.reference.find(h=>h.package==='Sword/Dagger');assert.equal(x.offhand.id,y.offhand.id,'Offhand not matched');
 assert.deepEqual(A.cell(cp,x,SC[0],A.SC.indexOf(SC[0])),r.rows.find(v=>v.package==='Daggers/Dagger'),'Replay drift');
 console.log('B87B2_SMOKE='+JSON.stringify({rows:r.rows.length,level:cp.level,deterministic:true,nativeFrozen:true}));
}
function shard(pi){assert(IDS[pi]);const accounts=INDICES.map(i=>{const a=A.collect(IDS[pi],i);return {id:a.id,seed:a.seed,endLevel:a.endLevel,clearedE10:a.clearedE10,naturalTimeouts:a.timeouts,checkpoints:a.snapshots.map(c=>checkpoint(c))};});write('study-'+pi,{commit:process.env.GITHUB_SHA,pi,id:IDS[pi],accounts});console.log('B87B2_SHARD='+JSON.stringify({id:IDS[pi],accounts:accounts.length,checkpoints:sum(accounts,a=>a.checkpoints.length),fights:sum(accounts,a=>sum(a.checkpoints,c=>c.rows.length))}));}
function metric(rows){
 const w=rows.filter(r=>r.won),funded=sum(rows,r=>num(r.funded)),unfunded=sum(rows,r=>num(r.unfunded));
 const status={};for(const r of rows)for(const [k,v] of Object.entries(r.weaponStatus||{}))if(Number.isFinite(v))status[k]=(status[k]||0)+v;
 const decay={};for(const r of rows)for(const [k,v] of Object.entries(r.decay||{}))if(Number.isFinite(v))decay[k]=(decay[k]||0)+v;
 return {n:rows.length,wins:w.length,deaths:rows.filter(r=>r.died).length,unresolved:rows.filter(r=>r.timeout).length,winLower:rows.length?w.length/rows.length:null,winUpper:rows.length?(w.length+rows.filter(r=>r.timeout).length)/rows.length:null,utility:mean(rows,r=>r.utility),winSeconds:mean(w,r=>r.seconds),dps:mean(rows,r=>r.seconds?num(r.damage)/r.seconds:0),dotDps:mean(rows,r=>r.seconds?num(r.dot)/r.seconds:0),secondaryDps:mean(rows,r=>r.seconds?num(r.secondary)/r.seconds:0),hpEndPct:mean(rows,r=>100*r.hpEnd/Math.max(1,r.hpMax)),funded,unfunded,fundedFraction:funded+unfunded?funded/(funded+unfunded):null,starved:mean(rows,r=>num(r.starved)),parries:sum(rows,r=>num(r.defense?.parries)),status,decay};
}
function paired(cps,scs,a,b){
 let aOnly=0,bOnly=0,unresolved=0,agrees=0,disagrees=0,ties=0,bothWin=0,fastA=0,fastB=0,fastTie=0;const dt=[],du=[];
 for(const cp of cps)for(const sc of scs){const x=cp.rows.find(r=>r.scenario===sc.id&&r.package===a),y=cp.rows.find(r=>r.scenario===sc.id&&r.package===b);assert(x&&y);const d=x.utility-y.utility;du.push(d);if(x.timeout||y.timeout){unresolved++;continue;}if(x.won&&y.won){bothWin++;dt.push(x.seconds-y.seconds);if(x.seconds<y.seconds)fastA++;else if(y.seconds<x.seconds)fastB++;else fastTie++;}if(x.won===y.won)continue;if(x.won)aOnly++;else bOnly++;if(Math.abs(d)<1e-8)ties++;else if((d>0)===x.won)agrees++;else disagrees++;}
 return {a,b,n:du.length,aOnly,bOnly,unresolved,agrees,disagrees,ties,bothWin,fastA,fastB,fastTie,meanUtilityDelta:mean(du,x=>x),pairedWinTimeDelta:mean(dt,x=>x)};
}
function overview(cps,scs){const rows=cps.flatMap(c=>c.rows.filter(r=>scs.some(s=>s.id===r.scenario)));return {checkpoints:cps.length,fights:rows.length,packages:Object.fromEntries(PACKAGES.map(k=>[k,metric(rows.filter(r=>r.package===k))])),pairs:PAIRS.map(([a,b])=>paired(cps,scs,a,b))};}
function aggregate(){
 const xs=IDS.map((id,pi)=>{const x=JSON.parse(fs.readFileSync(OUT+'/study-'+pi+'.json','utf8'));assert.equal(x.commit,process.env.GITHUB_SHA);assert.equal(x.id,id);assert.equal(x.pi,pi);assert.equal(x.accounts.length,INDICES.length);assert.equal(new Set(x.accounts.map(a=>a.seed)).size,INDICES.length);for(const a of x.accounts)for(const cp of a.checkpoints){assert.equal(cp.rows.length,SC.length*PACKAGES.length);for(const sc of SC)validateRows(cp.rows.filter(r=>r.scenario===sc.id),PACKAGES.length);}return x;});
 const profiles=xs.map(x=>({id:x.id,accounts:x.accounts.length,cleared:x.accounts.filter(a=>a.clearedE10).length,naturalTimeouts:sum(x.accounts,a=>a.naturalTimeouts),levels:[3,10].map(level=>{const cps=x.accounts.flatMap(a=>a.checkpoints.filter(c=>c.level===level));return {level,availability:Object.fromEntries(PACKAGES.map(k=>[k,{owned:cps.filter(c=>c.available[k].owned).length,current:cps.filter(c=>c.current===k).length,ownedPositive:cps.filter(c=>c.available[k].owned&&c.available[k].deltaOwned>0).length,ownedAboveSwitch:cps.filter(c=>c.available[k].owned&&c.available[k].deltaOwned>=(c.current.split('/')[0]===k.split('/')[0]?2.5:5)).length,referenceUtility:mean(cps,c=>c.available[k].referenceUtility),referenceMainBudget:mean(cps,c=>num(c.available[k].mainBudget)),referenceOffBudget:mean(cps,c=>num(c.available[k].offBudget))}])),...overview(cps,SC),scenarios:Object.fromEntries(SC.map(s=>[s.id,overview(cps,[s])]))};})}));
 const report={baseline:BASE,commit:process.env.GITHUB_SHA,indices:INDICES,accounts:sum(profiles,p=>p.accounts),fights:sum(profiles,p=>sum(p.levels,l=>l.fights)),naturalTimeouts:sum(profiles,p=>p.naturalTimeouts),controlledTimeouts:sum(profiles,p=>sum(p.levels,l=>sum(Object.values(l.packages),m=>m.unresolved))),profiles,scope:'Exploratory earned checkpoint replay, native equal tier/rarity reference items, not identical total slot budgets; paired encounter/nonhands verified. Utility is full current policy; score differences are not a proven causal bias. Missing checkpoints reflect reach; natural timeouts and controlled unresolved kept separate. Repeated encounters clustered by account. No policy or gameplay change.'};write('summary',report);
 console.log('B87B2_OVERVIEW='+JSON.stringify({...report,profiles:undefined}));
 for(const p of profiles)for(const l of p.levels)console.log('B87B2_PROFILE='+JSON.stringify({id:p.id,level:l.level,checkpoints:l.checkpoints,availability:l.availability,packages:l.packages,pairs:l.pairs}));
}
const [cmd,pi]=process.argv.slice(2);if(cmd==='smoke')smoke();else if(cmd==='shard')shard(Number(pi));else if(cmd==='aggregate')aggregate();else throw Error('Unknown command');
