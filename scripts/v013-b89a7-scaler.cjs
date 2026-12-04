'use strict';
// Reuse the exact validated F scaler. No new curve or runtime changes.
const assert=require('node:assert/strict'),P=require('./v013-b89a6f-scaler.cjs');
const ARMS=['low','split-base','split-medium-high'].map(id=>{const a=P.ARMS.find(x=>x.id===id);assert(a);return a;});
const CONTROL=[...ARMS];
function selfTest(){P.selfTest();assert.equal(ARMS.length,3);assert.deepEqual(ARMS.map(a=>a.id),['low','split-base','split-medium-high']);}
module.exports={ARMS,CONTROL,createScaler:P.createScaler,verify:P.verify,selfTest};
