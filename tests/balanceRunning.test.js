import {it} from 'node:test';import assert from 'node:assert/strict';import {simulateMatches,simulateDefending} from './support/matchSim.js';
import {chooseShot} from '../js/shotChoice.js';
it('sensible running beats never taking the second, and always running is worse than both',{timeout:240000},()=>{
 const r=Object.fromEntries(['never','sensible','always'].map(running=>[running,simulateMatches({matches:500,errorMs:60,running}).average]));console.table(r);
 assert.ok(r.sensible>r.never);assert.ok(r.always<r.never);
});
it('bowling at the computer is a contest: a big total is safer than a small one',()=>{
 const [small,big]=[10,24].map(total=>simulateDefending({total,matches:150}).defended);console.table({small,big});assert.ok(small>0.1&&small<0.5&&big>0.6&&big<0.97);
});
it('no swipe suits every ball',()=>{
 for(const x of [-1,0,1])for(const power of [0.5,1]){
  const fits=['full','good','short'].flatMap(length=>[-0.2,0.05,0.45].map(line=>chooseShot({direction:{x,y:x?0:1},power,delivery:{length,line,spin:false}}).fit));
  assert.ok(Math.min(...fits)<0.65,`${x},${power}`);
 }
});
