import {it} from 'node:test';import assert from 'node:assert/strict';import {stumpDebris} from '../js/effects.js';
it('stumps and bails leave the rest pose continuously, fly and settle',()=>{
 for(let i=0;i<5;i++){
  const p=stumpDebris(i,0);assert.ok(Object.values(p).every(v=>v===0));
  for(let t=0;t<3;t+=1/120)assert.ok(Object.values(stumpDebris(i,t)).every(Number.isFinite));
 }
 assert.ok(stumpDebris(3,.15).y>.2);assert.ok(stumpDebris(3,2).y>=-.69);
 assert.ok(stumpDebris(0,.3).rx>0);
});
