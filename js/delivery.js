import {Ball,stepBall,CFG} from './physics.js';
import {isWideAt} from './sides.js';
export function movementFor(type) {
  return {swing:type==='inswing'?-0.6:type==='outswing'?0.6:0,turn:type==='off_spin'?-1.6:type==='leg_spin'?1.6:0};
}
export function predictDelivery(position,velocity,type,hand='right') {
  const b=new Ball();b.reset(position.x,position.y,position.z,velocity.x,velocity.y,velocity.z);b.bowled=true;Object.assign(b,movementFor(type));
  let before={...b.pos},time=0,pitch=null;
  for(;time<4 && b.pos.z<CFG.contactZ;time+=1/120){before={...b.pos};const bounced=b.bouncedSinceHit;stepBall(b,1/120);if(!bounced&&b.bouncedSinceHit)pitch={x:b.pos.x,z:b.pos.z};}
  const t=(CFG.contactZ-before.z)/(b.pos.z-before.z||1);
  const at={x:before.x+(b.pos.x-before.x)*t,y:before.y+(b.pos.y-before.y)*t,z:CFG.contactZ};
  return {at,time,pitch,wide:isWideAt(at,hand)};
}
