// v0.12 persistence runtime. Canonical state transitions; UI effects are injected.
(function(root){'use strict';
function create(ports){
const PREVIEW_SAVE_KEY='wanderer_v013_c2_clean_sheet_local_preview';
let previewObserved=null;
function gameRandom(){
 if(!ports.PHASE1_PREVIEW||ports.phase4Seed===null)return Math.random();
 ports.phase4Seed=(Math.imul(ports.phase4Seed,1664525)+1013904223)>>>0;return ports.phase4Seed/4294967296;
}

function phase4Session(entry=false){
 const continuity=ports.phase1Continuity?ports.phase4Clone(ports.phase1Continuity):null;
 if(continuity?.legendaryState)delete continuity.legendaryState.enemy;
 return ports.phase4Clone({version:1,entry,controller:ports.phase1Controller.state,build:ports.phase1Build,vitals:ports.phase1Vitals,
  integration:ports.phase6Run,clock:ports.phase1Clock,supplies:{health:0,mana:0},lootIds:[...ports.phase3LootIds],home:ports.phase4Home,
  seed:ports.phase4Seed,prefix:ports.phase4Prefix,stamp:ports.phase4Stamp,idCounter:ports.uid,continuity,results:ports.phase5Results,
  clearedRun:ports.state.run?.status==='cleared'?ports.phase4Clone(ports.state.run):null});
}

function phase4CommitRealm({awardXp=false}={}){
 // Award permanent XP only when a Realm is committed, alongside the existing
 // reward ledger. Partial waves are rolled back by the entry checkpoint.
 if(awardXp&&root.WandererAutomaticTalents){
  const progress=ports.state.automaticTalents||root.WandererAutomaticTalents.create();
  const run=ports.state.run,enemy=run?.enemy,T=root.WandererAutomaticTalents,g=ports.phase1Controller.state;
  const expedition=Math.max(1,g.expedition),frontier=run?run.xpFrontier:Math.max(expedition,g.unlocked),wisdom=!!ports.phase6Run?.effects.wisdom;
  const roster=run?.xpRoster||null,amount=T.creatureEncounterXP({expedition,frontier,roster,event:!run,wisdom});
  if(run)run.xpReceipt={base:T.creatureBaseXP(roster),expedition,frontier,wisdom,factor:T.olderExpeditionXPFactor(expedition,frontier),amount};
  ports.state.automaticTalents=root.WandererAutomaticTalents.award(progress,amount);
  if(run){
  const g=ports.phase1Controller.state,selected=g.selected||g.rewardPending||g.history.at(-1);const family=selected?.family||run?.planeFamily||'arcane';
  const prior=ports.state.crafting||root.WandererV013Crafting.create();
  ports.state.crafting=root.WandererV013Crafting.award(ports.state.crafting||root.WandererV013Crafting.create(),{family,boss:!!enemy?.boss,elite:!!enemy?.miniboss,event:!run,reagent:ports.gameRandom()<Math.min(1,(enemy?.miniboss ? .65 : .22)*(ports.phase6Run?.effects.prospector?1.25:1))});
  if(enemy?.boss&&g.dungeon&&g.expedition===5){const crafting=ports.state.crafting;crafting.mythicFamilies=[...new Set([...(crafting.mythicFamilies||[]),family])];}
  if(!enemy?.boss&&ports.state.crafting.cores[family]>prior.cores[family])ports.addLog('Found '+family+' reagent.','good');
  if(run?.phase6Bounty)ports.state.crafting.essence=Math.min(1000000000,ports.state.crafting.essence+2);
  ports.addLog('Secured '+(ports.state.crafting.essence-prior.essence)+' Essence'+(enemy?.boss?' and a '+family+' reagent':'')+'.','good');
  }
 }
 if(ports.PHASE1_PREVIEW)ports.phase5Snapshot.expedition.awardKeys=[...new Set([...ports.phase5Snapshot.expedition.awardKeys,...ports.phase4WaveKeys])];
 ports.phase4WaveKeys=[];ports.phase4Entry=null;ports.phase4Resume=false;
}

function phase4LoseLoot(){
 if(ports.state.anchorCollection)ports.state.anchorCollection=root.WandererV013AnchorCampaign.settleCollection(ports.state.anchorCollection,'defeat');
 // Only physical Bag contents are lost. Currently equipped items are always protected.
 const lost=new Set(ports.phase3BagItems().map(item=>item.id));
 if(ports.phase1Controller.state.dungeon){for(const item of Object.values(ports.phase4Home||{}))if(item)lost.add(item.id);for(const item of ports.phase5Results.earned)lost.add(item.id);ports.state.equip=ports.phase4Clone(ports.phase4Home);}
 ports.state.stash=ports.state.stash.filter(item=>!lost.has(item.id));
 ports.state.expeditionOverflow=ports.state.expeditionOverflow.filter(item=>!lost.has(item.id));
 ports.state.valuables=(ports.state.valuables||[]).filter(item=>!lost.has(item.id));
 ports.phase3LootIds=new Set();ports.phase4Home=null;
}

function settleContract(outcome){
 const g=ports.phase1Controller.state,d=g.dungeon,card=d&&ports.phase1Controller.realmMap();
 if(!card)return;
 // Stage 4.5 Marked Elite settlement is independent from Stage 7's optional contract.
 // Never duplicate the existing reagent/Essence award when Bounty Writ is selected.
 if(['extracted','victory'].includes(outcome)&&card.objective!==undefined&&!d.contractPaid&&d.cleared.includes(card.objective)){
  d.contractPaid=true;const c=ports.state.crafting;c.cores[card.family]=Math.min(1000000000,c.cores[card.family]+1);c.essence=Math.min(1000000000,c.essence+2+card.risk*2);
 }
 const paid=root.WandererV013ExpeditionContracts?.settle(g,ports.state,ports.phase5Results,outcome);
 if(paid)ports.bannerMessage(paid.name+' completed · '+root.WandererV013ExpeditionContracts.label(paid)+'.');
 return paid||null;
}
function phase4Extract(){
 if(ports.PHASE5_VALIDATION&&(!ports.phase5Ready||ports.saveBlocked)||!ports.phase3IsBetweenPlanes()||ports.phase4Resume)return false;
 // A Bag at its exact capacity is safe to extract. Only unplaced loot outside
 // the Bag (the overflow slots) requires a decision before extraction.
 const outside=ports.phase3BagOverflow();
 if(outside>0){ports.bannerMessage('Cannot extract: resolve '+outside+' item'+(outside===1?'':'s')+' outside the Expedition Bag first.');return false;}
 if(ports.state.anchorCollection)ports.state.anchorCollection=root.WandererV013AnchorCampaign.settleCollection(ports.state.anchorCollection,'extracted');
 ports.phase6ReturnPotions('extracted');
 settleContract('extracted');ports.phase5MakeSummary('extracted');ports.phase5Results.review='summary';
 ports.phase1Controller.abandon();if(ports.phase1Build)WandererV012Buildcraft.clear(ports.phase1Build);
 ports.phase1Build=null;ports.phase1Vitals=null;ports.phase1Continuity=null;ports.state.run=null;ports.phase5Results.eventExitPending=false;ports.phase3LootIds=new Set();ports.phase4Home=null;ports.phase4Seed=null;ports.phase4Prefix=null;ports.phase4Entry=null;ports.phase4WaveKeys=[];
 if(ports.PHASE1_PREVIEW)ports.phase5Snapshot.expedition.lastOutcome='extracted';
 ports.view='phase1';if(!ports.phase5Persist())return false;ports.render();
 ports.bannerMessage(ports.state.expeditionOverflow.length?'Extracted. Free Stash space to claim '+ports.state.expeditionOverflow.length+' secured items.':'Extraction complete. Loot secured.');return true;
}

function phase4Restore(session){
 ports.phase1Controller.restore(session.controller);
 if(session.build)WandererV012Buildcraft.validate(session.build);
 ports.phase6Run=session.integration||null;
 ports.phase1Build=session.build;if(ports.phase1Build){WandererV012Buildcraft.syncPermanent(ports.phase1Build,ports.state.automaticTalents,true);if(ports.phase6Run?.effects.echo)ports.phase1Build.runtime.echo=ports.phase6Run.effects.echo;}ports.phase1Vitals=session.vitals;ports.phase1Clock=session.clock;
 ports.phase3Supplies={health:0,mana:0};
 ports.phase3LootIds=new Set(session.lootIds);const pendingShard=ports.state.anchorCollection?.expedition?.pending;if(pendingShard)ports.phase3LootIds.add(pendingShard);ports.phase4Home=session.home;ports.phase4Seed=session.seed;ports.phase4Prefix=session.prefix;ports.phase4Stamp=session.stamp;ports.uid=session.idCounter;ports.phase1Continuity=session.continuity;
 if(session.results)ports.phase5Results=ports.phase4Clone(session.results);
 ports.state.run=session.clearedRun||null;if(ports.state.run?.valuables)if(ports.state.run?.enemy)WandererV012Buildcraft.migrateEnemyDots(ports.state.run.enemy);ports.phase4WaveKeys=[];ports.phase4Resume=session.entry&&!session.clearedRun;
 ports.phase4Entry=session.entry?{profile:ports.phase4Clone({...ports.state,run:null}),session:ports.phase4Clone(session),ledger:[...(ports.phase5Snapshot?.expedition.awardKeys||[])]}:null;
 ports.view=session.clearedRun?'combat':'phase1';
}

function phase4ResumeRealm(){
 if(!ports.phase4Resume||!ports.phase4Entry||ports.state.run||ports.PHASE5_VALIDATION&&(!ports.phase5Ready||ports.saveBlocked))return false;
 ports.phase4Resume=false;ports.phase2Launch(ports.phase1Controller.state.selected);return true;
}

function phase5Capture(){
 const g=ports.phase1Controller.state,active=['choice','combat'].includes(g.stage),entry=ports.phase4Entry;
 const session=entry?entry.session:active||ports.phase3NeedsBagResolution()?ports.phase4Session():null;
 return {...ports.phase5Snapshot,idCounter:entry?entry.session.idCounter:ports.uid,profile:entry?entry.profile:{...ports.state,run:null},expedition:{...ports.phase5Snapshot.expedition,
  awardKeys:entry?entry.ledger:ports.phase5Snapshot.expedition.awardKeys,session,presentation:entry?.session.results||ports.phase5Results,
  unlocked:g.unlocked,active:active?{attempt:ports.phase5Snapshot.expedition.attempts,level:g.expedition,plane:g.planeIndex,wave:g.wave,stage:g.stage}:null}};
}

function attachCloudSave(coordinator){ports.cloudSave=coordinator;}
function restoreCloudSave(save){
 const recovered=WandererV012Save.recover(save,save.binding);ports.phase5Snapshot=recovered.save;
 ports.state=JSON.parse(JSON.stringify(recovered.save.profile));ports.uid=Math.max(ports.uid,recovered.save.idCounter);
 ports.phase1Controller.state.unlocked=recovered.save.expedition.unlocked;ports.phase5PersonalBest=recovered.save.expedition.completed;
 ports.phase5Ready=true;ports.saveBlocked=false;ports.phase1Vitals=null;ports.phase1Build=null;
 if(recovered.save.expedition.presentation)ports.phase5Results=ports.phase4Clone(recovered.save.expedition.presentation);
 if(recovered.save.expedition.session)ports.phase4Restore(recovered.save.expedition.session);
 else {const g=ports.phase1Controller.state;Object.assign(g,{stage:'camp',expedition:recovered.save.expedition.unlocked,unlocked:recovered.save.expedition.unlocked,planeIndex:0,families:[],lastFamily:null,rooms:[],offers:[],selected:null,wave:0,history:[],initialFamily:null,rewardPending:null});ports.phase5Results={version:1,complete:false,review:null,realm:null,summary:null,earned:[],gold:0,fragments:0};ports.state.run=null;ports.phase4Entry=null;ports.phase4Resume=false;ports.phase4Home=null;ports.phase4Seed=null;ports.phase4Prefix=null;ports.phase4WaveKeys=[];ports.view='phase1';}
 ports.render();
}

function phase5Persist(){
 if(ports.cloudSave){
  if(!ports.phase5Ready||!ports.phase5Snapshot)return false;
  try{const pending=WandererV012Save.validate(phase5Capture(),ports.phase5Snapshot.binding);ports.phase5Snapshot=pending;ports.cloudSave.persist(pending).catch(ports.phase5Fail);return true;}
  catch(error){ports.phase5Fail(error);return false;}
 }
 if(!ports.PHASE5_VALIDATION){
  if(globalThis.__WANDERER_CLOUD_ONLY__)return false;
  if(!ports.PHASE1_PREVIEW||!ports.phase5Ready||!ports.phase5Snapshot)return true;
  try{
   const pending=WandererV012Save.validate(phase5Capture(),ports.phase5Snapshot.binding);
   const storage=globalThis.localStorage;
   if(storage.getItem(PREVIEW_SAVE_KEY)!==previewObserved)throw Error('Local playtest save changed in another tab');
   const raw=JSON.stringify(pending);storage.setItem(PREVIEW_SAVE_KEY,raw);previewObserved=raw;
   ports.phase5Snapshot=pending;return true;
  }catch(error){ports.phase5Fail(error);return false;}
 }
 if(!ports.phase5Ready||ports.saveBlocked)return false;
 try{ports.phase5Pending=WandererV012Save.validate(ports.phase5Capture(),ports.phase5Snapshot.binding);ports.phase5Snapshot=ports.phase5Store.commit(ports.phase5Pending);ports.phase5Pending=null;return true;}
 catch(error){ports.phase5Fail(error);return false;}
}

function phase5Init(){
 if(!ports.PHASE5_VALIDATION){
  if(!ports.PHASE1_PREVIEW||globalThis.__WANDERER_CLOUD_ONLY__)return;
  try{
   if(!globalThis.WandererV012Save)throw Error('Local playtest save module is unavailable');
   const binding='local-playtest';
   previewObserved=globalThis.localStorage.getItem(PREVIEW_SAVE_KEY);
   const raw=previewObserved??globalThis.sessionStorage.getItem(PREVIEW_SAVE_KEY);
   if(raw){
    const recovered=WandererV012Save.recover(raw,binding);ports.phase5Snapshot=recovered.save;
    ports.state=JSON.parse(JSON.stringify(recovered.save.profile));ports.uid=Math.max(ports.uid,recovered.save.idCounter);
    for(const item of [...ports.state.stash,...Object.values(ports.state.equip).filter(Boolean),...ports.state.expeditionOverflow,...ports.state.runes,...ports.state.sigils,...(ports.state.merchant?.stock||[])]){
     const match=String(item.id).match(/^[a-z0-9]+-([a-z0-9]+)$/),number=match?parseInt(match[1],36):0;
     if(Number.isSafeInteger(number))ports.uid=Math.max(ports.uid,number);
    }
    ports.phase1Controller.state.unlocked=recovered.save.expedition.unlocked;ports.phase5PersonalBest=recovered.save.expedition.completed;
    ports.phase1Vitals=null;ports.phase1Build=null;
    if(recovered.save.expedition.presentation)ports.phase5Results=ports.phase4Clone(recovered.save.expedition.presentation);
    if(recovered.save.expedition.session)ports.phase4Restore(recovered.save.expedition.session);
   }else ports.phase5Snapshot=WandererV012Save.create({...ports.state,run:null},{binding});
   ports.phase5Ready=true;ports.saveBlocked=false;
   if(phase5Persist())globalThis.sessionStorage.removeItem(PREVIEW_SAVE_KEY);
   globalThis.addEventListener('storage',event=>{if(event.key===PREVIEW_SAVE_KEY&&ports.phase5Ready&&event.newValue!==previewObserved)ports.phase5Fail(Error('Local playtest save changed in another tab'));});
  }catch(error){ports.phase5Fail(error);}
  return;
 }
 ports.saveBlocked=true;
 try{
  if(!globalThis.WandererV012Save||!globalThis.navigator?.locks)throw Error('Save validation requires the save module and a browser with Web Locks');
  const binding=new URLSearchParams(globalThis.location.search).get('validationSlot')||'local';
  const key=WandererV012Save.key(binding);
  navigator.locks.request(key,{ifAvailable:true},async lock=>{
   if(!lock){ports.phase5Fail(Error('This validation slot is already open in another tab'));return;}
   try{
    ports.phase5Store=WandererV012Save.createStore(localStorage,binding);ports.phase5Raw=localStorage.getItem(key);
    const stored=ports.phase5Store.load();
    if(stored){
     const recovered=WandererV012Save.recover(stored,binding);ports.phase5Snapshot=recovered.save;
     ports.state=JSON.parse(JSON.stringify(recovered.save.profile));ports.uid=Math.max(ports.uid,recovered.save.idCounter);
     // Also avoid collisions with IDs from an older classic session imported as a copy.
     for(const item of [...ports.state.stash,...Object.values(ports.state.equip).filter(Boolean),...ports.state.expeditionOverflow,...ports.state.runes,...ports.state.sigils,...(ports.state.merchant?.stock||[])]){
      const match=String(item.id).match(/^[a-z0-9]+-([a-z0-9]+)$/);const number=match?parseInt(match[1],36):0;
      if(Number.isSafeInteger(number))ports.uid=Math.max(ports.uid,number);
     }
     ports.phase1Controller.state.unlocked=ports.phase5Snapshot.expedition.unlocked;ports.phase5PersonalBest=ports.phase5Snapshot.expedition.completed;
     ports.phase1Vitals=null;ports.phase1Build=null;
     if(ports.phase5Snapshot.expedition.presentation)ports.phase5Results=ports.phase4Clone(ports.phase5Snapshot.expedition.presentation);
     if(ports.phase5Snapshot.expedition.session)ports.phase4Restore(ports.phase5Snapshot.expedition.session);
    }else ports.phase5Snapshot=WandererV012Save.create({...ports.state,run:null},{binding});
    ports.phase5Ready=true;ports.saveBlocked=false;
    if(ports.phase5Persist())ports.render();
   }catch(error){ports.phase5Fail(error);}
   await new Promise(resolve=>globalThis.addEventListener('pagehide',()=>{
    if(ports.phase5Ready)ports.phase5Persist();ports.phase5Ready=false;resolve();
   },{once:true}));
  }).catch(ports.phase5Fail);
  globalThis.addEventListener('storage',event=>{if(event.key===key&&ports.phase5Ready)ports.phase5Fail(Error('Validation slot changed in another tab'));});
  globalThis.addEventListener('pageshow',event=>{if(event.persisted)globalThis.location.reload();});
 }catch(error){ports.phase5Fail(error);}
}

function phase5Fail(error){
 ports.saveBlocked=true;ports.phase5Ready=false;clearInterval(ports.clock);ports.view='phase1';
 ports.closeDialogs();
 ports.phase5Message='Validation save blocked: '+String(error?.message||error)+'. Existing saves are retained. Export before closing if a write failed.';
 ports.phase5RenderBlocked();
}
return {settleContract,gameRandom,phase4Session,phase4CommitRealm,phase4LoseLoot,phase4Extract,phase4Restore,phase4ResumeRealm,phase5Capture,attachCloudSave,restoreCloudSave,phase5Persist,phase5Init,phase5Fail};
}
root.WandererV012PersistenceRuntime=Object.freeze({create});
})(globalThis);
