import {it} from 'node:test';import assert from 'node:assert/strict';
import {simulateDefence} from '../js/defenceSimulation.js';
it('500 average bowling innings report how often an average total is defended',()=>{
 const r=simulateDefence();console.table([r]);assert.equal(r.matches,500);assert.ok(r.defended>0&&r.defended<500);
});
