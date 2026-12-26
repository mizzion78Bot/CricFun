import {Ball,stepBall,CFG} from './physics.js';
export function movementFor(type) {
  return {swing:type==='inswing'?-0.6:type==='outswing'?0.6:0,turn:type==='off_spin'?-1.6:type==='leg_spin'?1.6:0};
}
export function predictDelivery(position,velocity,type) {
  const b=new Ball();b.reset(position.x,position.y,position.z,velocity.x,velocity.y,velocity.z);b.bowled=true;Object.assign(b,movementFor(type));
  let before={...b.pos},time=0;
  for(;time<4 && b.pos.z<CFG.contactZ;time+=1/120){before={...b.pos};stepBall(b,1/120);}
  const t=(CFG.contactZ-before.z)/(b.pos.z-before.z||1);
  const at={x:before.x+(b.pos.x-before.x)*t,y:before.y+(b.pos.y-before.y)*t,z:CFG.contactZ};
  return {at,time,wide:Math.abs(at.x)>0.85||at.y>1.85};
}
