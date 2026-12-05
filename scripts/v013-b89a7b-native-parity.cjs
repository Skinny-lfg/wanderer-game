'use strict';
// Separate processes for the exact frozen research and new native game.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const [mode,rootArg,out]=process.argv.slice(2),root=path.resolve(rootArg),req=Module.createRequire(path.join(root,'package.json'));
assert(['reference','native'].includes(mode));process.chdir(root);
const G=req('./scripts/v013-global-e10.cjs'),S=req('./scripts/simulate-progression.cjs');
let Q=S;
if(mode==='reference'){
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),'f92e71180f7eef58c5ee748974e093cc05a10c15');
 const file=req.resolve('./scripts/simulate-progression.cjs');let s=fs.readFileSync(file,'utf8');
 const rep=(a,b)=>{assert.equal(s.split(a).length,2);s=s.replace(a,()=>b);};
 rep(' let surrenderDecision=null;', " const researchScaler=require('./v013-b89a7-scaler.cjs').createScaler(startedTier,require('./v013-b89a7-scaler.cjs').ARMS[0]);researchScaler.apply(r);\n let surrenderDecision=null;");
 rep('  a.tick();ticks++;','  a.tick();ticks++;\n  researchScaler.apply(r);');
 const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m._compile(s,file);Q=m.exports;
}
const profiles=['blood-sword','fury-bow','decay-cycle-staff','arcane-arcane-wand','aegis-mace','radiance-sword'];
const scenarios=[...[1,4,8,22].map(size=>({id:'normal-'+size,kind:'normal',size})),...['tank','gravecaller','caster'].map(elite=>({id:'elite-'+elite,kind:'elite',elite})),...['blood','decay','radiance','aegis','fury','arcane'].map(family=>({id:'boss-'+family,kind:'boss',family}))];
const families=['blood','decay','radiance','aegis','fury','arcane'],rows=[];
for(const level of [1,5,10,20])for(const [i,id] of profiles.entries())for(const [j,sc] of scenarios.entries()){
 const p=G.profile(id),family=sc.family||families[(i+j)%6],seed=197800113+397*((i+j)%4);
 const build={id:p.id,weapon:p.weapon,families:p.families,skills:[],...(p.element?{element:p.element}:{})};
 // 30 legal points fixed synthetic fixture, not an earned account.
 const opts={mode:'encounter',points:30,gear:'current',rarity:'Rare',runes:false,contracts:'none',boons:'none',targetPolicy:'mechanics',measure:true,tickLimit:13000,lockScenarioStreams:true,controlledTalents:p.t,armorType:p.armorType,offhandType:p.offhandType,stageB31ALoadout:p.weapon,stageB31EquipmentAudit:true,...(sc.elite?{stage619EliteType:sc.elite}:{})};
 const x=Q.encounter(level,build,seed,sc.kind,opts,undefined,undefined,family,1,sc.size);
 assert.equal(x.level,level);assert.equal(x.affinity,family);assert.equal(x.pointsSpent,30);assert.equal(Number(x.won)+Number(x.died)+Number(x.timedOut),1);
 const keys=['resolvedSeed','gearFingerprint','controlledTalentNodes','heroBaseStats','won','died','timedOut','seconds','damageTaken','damageDealt','hpEnd','hpMax','minHpPct','targetSwitches','bossSummons','eliteSummons','bossHealing','bossWards','enemyAbilityCasts','reinforcementsSpawned','initialRoles','traitId','conditionId','conditionMarked','bossModifierIds','eliteType','bossId','affinityMetrics'];
 const roster=x.roster.map(e=>{if(mode==='native')return e;const f=req('./scripts/v013-b89a7-scaler.cjs').ARMS[0],p=sc.kind==='normal'?f.small:f[sc.kind],t=Math.min(1,(level-1)/9)**2;return {...e,maxHp:Math.max(1,Math.round(e.maxHp*(1+p.hp*t/100))),attack:e.attack===0?0:Math.max(1,Math.round(e.attack*(1+p.atk*t/100)))};});
 rows.push({level,id,scenario:sc.id,seed,family,roster,...Object.fromEntries(keys.map(k=>[k,x[k]]))});
}
assert.equal(rows.length,312);fs.writeFileSync(out,JSON.stringify(rows));console.log('B89A7B_PARITY_CASES='+JSON.stringify({mode,cases:rows.length,timeouts:rows.filter(r=>r.timedOut).length,summonCases:rows.filter(r=>r.bossSummons||r.eliteSummons).length}));
