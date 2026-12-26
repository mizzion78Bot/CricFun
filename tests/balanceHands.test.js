import {it} from 'node:test';import assert from 'node:assert/strict';import {simulateMatches} from './support/matchSim.js';
it('500 chases of 24 per hand: beginners and good players do equally well either way',{timeout:240000},()=>{
 const rate=(hand,errorMs)=>simulateMatches({matches:500,hand,errorMs,target:24}).winRate;
 const table=[110,50].map(errorMs=>({errorMs,right:rate('right',errorMs),left:rate('left',errorMs)}));console.table(table);
 for(const r of table)assert.ok(Math.abs(r.right-r.left)<=0.05,JSON.stringify(r));
 assert.ok(table[0].right>0.2&&table[0].right<0.45);assert.ok(table[1].right>0.65&&table[1].right<0.92);
});
