import {it} from 'node:test';import assert from 'node:assert/strict';
import {ringOpacity,recordTiming} from '../js/guidance.js';
it('first six lifetime balls have help, then successes fade it; two misses restore it',()=>{
 const p={faced:0,confident:0,misses:0};
 for(let i=0;i<6;i++){assert.equal(ringOpacity('auto',p),1);recordTiming(p,'sweet');}
 assert.equal(ringOpacity('auto',p),0);recordTiming(p,'miss');recordTiming(p,'miss');assert.equal(ringOpacity('auto',p),1);
 assert.equal(ringOpacity('always',p),1);assert.equal(ringOpacity('off',p),0);
});
