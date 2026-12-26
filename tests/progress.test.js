import {it} from 'node:test';import assert from 'node:assert/strict';
import {CHASES,freshProgress,loadProgress,finishProgress,dailySeed,dailyChase,starsFor,shareDaily} from '../js/progress.js';
it('20 escalating chases unlock only on wins and retain best stars',()=>{
 const p=freshProgress(),c={...CHASES[0],kind:'campaign'};
 finishProgress(p,{won:false,runs:2,wickets:3,ballsUsed:6,maxBalls:6},c);assert.equal(p.unlocked,0);
 const r={won:true,runs:9,wickets:0,ballsUsed:4,maxBalls:6};assert.equal(finishProgress(p,r,c),3);assert.equal(p.unlocked,1);
 finishProgress(p,{...r,wickets:2,ballsUsed:6},c);assert.equal(p.stars[0],3);assert.equal(CHASES.length,20);assert.ok(CHASES[19].target>CHASES[0].target);
});
it('daily seed is identical for a UTC date and differs across dates',()=>{
 assert.equal(dailyChase('2026-12-26').seed,dailySeed('2026-12-26'));assert.notEqual(dailySeed('2026-12-26'),dailySeed('2026-12-27'));
 assert.match(shareDaily(dailyChase('2026-12-26'),{runs:24,wickets:1,ballsUsed:10,maxBalls:12},2),/2026-12-26.*24\/1/);
});
it('damaged and unavailable saves fall back safely, preserving valid old best scores',()=>{
 for(const value of [null,'{oops','[]','null','{"wins":-2,"stars":[99,"oops"],"longestHit":"no","unlocked":100}']){
  const p=loadProgress({getItem:k=>k==='cricfun3d_best'?'44':value});assert.equal(p.bestTotal,44);assert.ok(p.wins>=0);assert.equal(p.stars.length,20);assert.ok(p.unlocked<=19);
 }
 assert.deepEqual(loadProgress({getItem(){throw Error('blocked');}}),freshProgress());
});
it('stars and streaks reflect completed results and best total has no chase cap',()=>{
 const p=freshProgress();finishProgress(p,{won:true,runs:58,wickets:0,ballsUsed:12,maxBalls:12});assert.equal(p.bestTotal,58);assert.equal(p.streak,1);
 finishProgress(p,{won:false,tied:true,runs:20,wickets:1,ballsUsed:12,maxBalls:12});assert.equal(p.streak,0);assert.equal(p.losses,0);
 assert.equal(starsFor({won:false}),0);
});
