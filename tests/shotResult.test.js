import {it} from 'node:test';
import assert from 'node:assert/strict';
import {shapeContact,shotFit} from '../js/shotResult.js';
import {Ball,stepBall,exitVelocity,isSix,isFour} from '../js/physics.js';
const shots=['block','drive','cut','pull','sweep','loft'];
const types=['full_toss','half_volley','yorker','bouncer','stock','off_spin'];
it('no shot suits every delivery best',()=>{
  for(const shot of shots) assert.ok(types.some(type=>shots.some(other=>shotFit(other,type)>shotFit(shot,type))));
  assert.ok(shotFit('drive','half_volley')>shotFit('pull','half_volley'));
  assert.ok(shotFit('pull','bouncer')>shotFit('drive','bouncer'));
});
it('late mismatched shots can edge behind for the keeper',()=>{
  const face=shapeContact({normal:{x:0,y:0,z:-1},shotType:'pull',quality:'ok',power:1,timingError:150},'yorker',0.1);
  assert.ok(face.edge);assert.ok(face.normal.z>0);assert.match(face.reason,/edge/);
});
it('seeded shot report: 200 deliveries per shot, timing and power',()=>{
  const report=[];
  for(const shot of shots) for(const [quality,error] of [['sweet',0],['good',85],['ok',150]]) for(const power of [0.45,1]) {
    let seed=99;const rng=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);
    const counts={shot,quality,power,balls:200,fours:0,sixes:0,short:0};
    for(let i=0;i<200;i++) {
      const delivery=types[i%types.length];const elevation=shot==='loft'?0.45:0.06;
      const face=shapeContact({normal:{x:0,y:Math.sin(elevation),z:-Math.cos(elevation)},shotType:shot,quality,power,timingError:error},delivery,rng());
      const v=exitVelocity(face,{x:0,y:-2,z:24});const b=new Ball();b.reset(0,0.6,-1,v.x,v.y,v.z);
      for(let step=0;step<1200;step++){stepBall(b,1/120);if(isSix(b)||isFour(b))break;}
      if(isSix(b))counts.sixes++;else if(isFour(b))counts.fours++;else counts.short++;
    }report.push(counts);
  }
  console.table(report);assert.equal(report.reduce((n,r)=>n+r.balls,0),7200);
});
