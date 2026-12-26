import {it} from 'node:test';import assert from 'node:assert/strict';
import {Match,advanceInnings} from '../js/match.js';import {isPracticeSuccess} from '../js/practice.js';
const initial={gameMode:'match',innings:'bat',runs:28,wkts:1,balls:11,maxBalls:12,maxWickets:3,target:Infinity,wide:false};
it('batting sets an uncapped target, bowling returns win/loss/tie with three wickets',()=>{
 for(const [runs,kind] of [[20,'won'],[28,'tied'],[29,'lost']]){
  const m=new Match();assert.equal(advanceInnings(initial,m).target,29);
  const result=advanceInnings({...initial,innings:'bowl',runs,target:m.target},m);
  assert.equal(result.kind,'match-result');assert.equal(result.summary.won,kind==='won');assert.equal(result.summary.tied,kind==='tied');
 }
});
it('a wide does not consume a ball; three wickets ends either innings',()=>{
 const m=new Match();assert.equal(advanceInnings({...initial,wide:true},m).balls,11);
 const end=advanceInnings({...initial,balls:3,wkts:3},m);assert.equal(end.kind,'break');assert.equal(end.balls,4);
});
it('practice requires both a suitable shot and a graded contact',()=>{
 assert.equal(isPracticeSuccess('drive','half_volley','miss'),false);
 assert.equal(isPracticeSuccess('drive','half_volley','sweet'),true);
 assert.equal(isPracticeSuccess('sweep','bouncer','sweet'),false);
});
