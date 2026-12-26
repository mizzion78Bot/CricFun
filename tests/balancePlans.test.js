import {it} from 'node:test';import assert from 'node:assert/strict';import {simulateMatches} from './support/matchSim.js';
const run=o=>simulateMatches({matches:500,errorMs:60,...o});
it('500 innings per plan: choosing by length beats always flicking; leaving or blocking never wins',{timeout:240000},()=>{
 const length=run({plan:'length'}).average,flick=run({plan:'flick'}).average;console.table({length,flick});
 assert.ok(length>=flick*1.25);for(const plan of ['leave','block'])assert.equal(run({plan,target:24}).winRate,0);
});
