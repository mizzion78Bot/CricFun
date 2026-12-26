import {it} from 'node:test';
import assert from 'node:assert/strict';
import {Batter,ShotType} from '../js/batter.js';
import {batPose,solveElbow} from '../js/batPose.js';
for(const hand of ['right','left']) for(const shot of Object.values(ShotType)) {
  it(`${hand} ${shot}: blade middle meets the ball and head moves smoothly`,()=>{
    const b=new Batter(hand);b.shotType=shot;b.state='contact';b.contactQuality='sweet';
    const ball={x:0.23,y:0.7,z:-1};let p=batPose(b,ball,-1);
    assert.ok(Math.hypot(p.bladeMiddle.x-ball.x,p.bladeMiddle.y-ball.y,p.bladeMiddle.z-ball.z)<0.03);
    b.strokeAge=0;
    for(let t=0;t<1.2;t+=1/120){b.strokeAge=t;const next=batPose(b,ball,-1);
      assert.ok(Math.hypot(next.head.x-p.head.x,next.head.y-p.head.y,next.head.z-p.head.z)<0.03);p=next;}
    const reduced=batPose({...b,strokeAge:0.4},ball,-1,{reduceMotion:true});
    const full=batPose({...b,strokeAge:0.4},ball,-1);
    assert.ok(Math.abs(reduced.head.y-full.head.y/4)<1e-9);
  });
}
it('six shots have distinct finishing poses, mirrored for both hands',()=>{
  const finishes=Object.values(ShotType).map(shot=>{
    const r=new Batter('right');r.shotType=shot;r.state='followthrough';r.t=0.4;r.contactPoint={x:0,y:0.7,z:-1};
    const a=batPose(r,r.contactPoint,-1),b=batPose({...r,handedness:'left'},r.contactPoint,-1);
    assert.equal(a.hands.x,-b.hands.x);assert.equal(a.hands.y,b.hands.y);return JSON.stringify(a.hands);
  });assert.equal(new Set(finishes).size,6);
});
it('two-bone solver preserves upper and lower arm lengths on reachable targets',()=>{
  const a={x:0,y:1.4,z:0},b={x:0.1,y:0.9,z:-0.4};const e=solveElbow(a,b,{x:1,y:-1,z:0});
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  assert.ok(Math.abs(dist(a,e)-0.44)<1e-8);assert.ok(Math.abs(dist(e,b)-0.44)<1e-8);
});
