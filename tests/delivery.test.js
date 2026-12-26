import {it} from 'node:test';import assert from 'node:assert/strict';
import {Bowler,DeliveryType,RELEASE_POINT} from '../js/bowler.js';import {predictDelivery,movementFor} from '../js/delivery.js';
import {Ball,stepBall} from '../js/physics.js';
for(const type of Object.values(DeliveryType))it(`${type} leaves above head and reaches the batter or is called wide`,()=>{
 const b=new Bowler();b.setDelivery({type,pace:26});const r=b.getReleaseData();const p=predictDelivery(r.position,r.velocity,type);
 assert.ok(r.position.y>=2);assert.deepEqual(r.position,RELEASE_POINT);
 assert.ok(p.wide || (Math.abs(p.at.x)<=.85&&p.at.y<=1.85));assert.ok(p.time<3);
});
it('swing curves before bounce; spin turns only after it',()=>{
 const b=new Ball();b.reset(0,2,-10,0,0,25);b.bowled=true;Object.assign(b,movementFor('outswing'));
 stepBall(b,.1);assert.ok(b.vel.x>0);
 const s=new Ball();s.reset(0,.05,-5,0,-2,25);s.bowled=true;Object.assign(s,movementFor('leg_spin'));stepBall(s,1/120);assert.ok(s.vel.x>0);
});
