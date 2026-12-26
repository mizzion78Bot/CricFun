// Timing and shot selection work together, like choosing the right club in golf.
import {choiceReason} from './shotChoice.js';
import {sideSign} from './sides.js';
const FIT = {
  block: {yorker:1,stock:0.8,full_toss:0.55,bouncer:0.6},
  drive: {yorker:0.65,half_volley:1,full_toss:1,stock:0.7,bouncer:0.22},
  cut: {bouncer:1,long_hop:1,stock:0.8,yorker:0.18,half_volley:0.35,full_toss:0.4},
  pull: {bouncer:1,long_hop:1,stock:0.75,yorker:0.18,half_volley:0.35,full_toss:0.65},
  sweep: {off_spin:1,leg_spin:1,slower:0.85,stock:0.6,yorker:0.25,bouncer:0.2},
  loft: {half_volley:1,full_toss:1,stock:0.65,yorker:0.12,bouncer:0.3},
};
export function shotFit(shot,delivery) {return FIT[shot]?.[delivery] ?? 0.65;}

export function shapeContact(face,delivery,roll) {
  const fit=face.choice?.fit ?? shotFit(face.shotType,delivery);
  const off=sideSign(face.hand);
  const big=face.power>=0.6;
  const mistimed=face.quality==='ok';
  const lofted=face.choice ? big && face.shotType!=='block' : face.shotType==='loft';
  let edge = face.edge || (fit<0.4 && Math.abs(face.timingError)>65 && roll<0.55);
  // A good-length ball played late, or reached for, is the classic nick.
  if(face.choice && !edge && face.shotType!=='block')
    edge=(mistimed && face.timingError>0 && roll<0.45) || (face.choice.awkward==='reaching' && face.quality!=='sweet' && roll<0.4);
  let normal={...face.normal},power=face.power*(face.choice&&lofted ? 0.12+0.88*fit : 0.28+0.72*fit);
  if(lofted) {
    // Against a read ball, timing decides how far it carries; otherwise it is luck.
    power*=face.choice ? (face.quality==='sweet'?0.48+0.2*roll:0.39+0.24*roll) : 0.29+0.32*roll;
    const elevation=0.38+0.22*roll;
    const flat=Math.hypot(normal.x,normal.z)||1;
    normal={x:normal.x/flat*Math.cos(elevation),y:Math.sin(elevation),z:normal.z/flat*Math.cos(elevation)};
  }
  if(!lofted && face.quality==='sweet') power*=face.choice?1.3:1.05;
  else if(!lofted && face.choice && face.quality==='good') power*=1.14;
  if(face.shotType==='block') power=Math.min(power,face.choice?0.07:0.22);
  if(face.quality==='good')power*=0.82;
  if(mistimed && big && face.shotType!=='block') {power*=0.55;normal.y=Math.max(normal.y,0.8);if(roll<0.65){normal.z=0.8;normal.x*=0.25;}}
  if(edge) {
    // Late slides off the outside edge, early comes off the leading or inside one.
    const thin=face.choice ? 0.02+roll*1.15 : 0.65;
    normal={x:(face.timingError<0?-off:off)*thin,y:face.choice?0.1+roll*0.2:0.25,z:0.72};power*=0.45;
  }
  const normalLength=Math.hypot(normal.x,normal.y,normal.z)||1;
  for(const axis of ['x','y','z']) normal[axis]/=normalLength;
  const poor=fit<0.4 && (delivery==='bouncer'?'Too short for this shot':`Too full to ${face.shotType}`);
  const side=face.timingError<0?'early':'late';
  const timing=face.quality==='sweet'?'Perfect':`A bit ${side}${delivery==='slower'&&side==='early'?' on the slower ball':''}`;
  const reason=edge?'Off the edge':(face.choice?choiceReason(face.choice):poor)||timing;
  const soft=!!face.choice && face.shotType==='block' && !edge; // soft hands drop it at your feet
  return {...face,normal,power,edge,fit,lofted,soft,reason};
}
