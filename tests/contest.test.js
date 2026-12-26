import {it} from 'node:test';import assert from 'node:assert/strict';
import {simulatePlayer} from '../js/contest.js';
import {FIELD,moveTowards,nearestFielders} from '../js/fielding.js';
import {timingHelp,difficultyFor} from '../js/difficulty.js';
it('field has a keeper and visible gaps, and nearest fielders move towards the ball',()=>{
 assert.equal(FIELD.length,10);assert.equal(FIELD.find(f=>f.name==='keeper').z,3.4);
 const nearest=nearestFielders(FIELD,{x:0,z:3});assert.equal(FIELD[nearest[0]].name,'keeper');
 assert.deepEqual(moveTowards({x:0,z:0},{x:3,z:4},5,1),{x:3,z:4});
});
it('assistance and difficulty are bounded and rise gently',()=>{
 assert.ok(timingHelp(8)<=0.2);assert.equal(timingHelp(0),0);
 assert.ok(difficultyFor({wins:4},10)>difficultyFor({wins:0},1));
});
it('500 seeded matches per player print real win rates',()=>{
 const beginner=simulatePlayer({matches:500,errorMs:110});const good=simulatePlayer({matches:500,errorMs:50});
 console.table([beginner,good]);assert.equal(beginner.matches,500);assert.equal(good.matches,500);assert.ok(good.wins>beginner.wins);
});
