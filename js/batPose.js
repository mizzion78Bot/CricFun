// Whole visible batter, sampled from pure animation state. Metres, +z behind wicket.
import { BatterState } from './batter.js';
const clamp = v => Math.max(0,Math.min(1,v));
const ease = v => {const t=clamp(v);return t*t*(3-2*t);};
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const unit=a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n);};
const point=a=>({x:a[0],y:a[1],z:a[2]});
const STANCE={hands:[-0.02,1.23,-0.66],dir:[0.10,-0.97,-0.22]};
const BACK={hands:[0.31,1.21,-0.3],dir:[0.34,0.91,0.24]};
export const SHOT_POSES={
 block:{hands:[0.04,0.91,-0.85],dir:[0.02,-1,-0.08],head:[0.025,-0.04,-0.06],stride:0.12,weight:0.62,turn:0.03,through:[0,-0.025,-0.04]},
 drive:{hands:[-0.21,1.77,-0.45],dir:[-0.42,0.9,0.1],head:[0.035,-0.09,-0.16],stride:0.48,weight:0.84,turn:-0.28,through:[-0.03,-0.04,-0.2]},
 cut:{hands:[0.5,1.26,-0.34],dir:[0.95,0.08,0.3],head:[0.045,-0.025,0.18],stride:-0.18,weight:0.31,turn:0.55,through:[0.18,-0.015,-0.04]},
 pull:{hands:[-0.45,1.44,-0.28],dir:[-0.82,0.48,0.3],head:[-0.06,-0.035,0.19],stride:-0.2,weight:0.3,turn:-0.75,through:[-0.17,0.045,-0.04]},
 sweep:{hands:[-0.4,0.58,-0.52],dir:[-0.94,0.04,0.34],head:[0.03,-0.29,-0.12],stride:0.4,weight:0.78,turn:-0.6,through:[-0.18,-0.02,0.02]},
 loft:{hands:[-0.12,1.94,-0.32],dir:[-0.22,0.97,0.12],head:[-0.03,-0.04,-0.08],stride:0.32,weight:0.8,turn:-0.4,through:[-0.02,0.06,-0.17]},
};
// The same six swings, adjusted to the length of the ball.
export const VARIANTS={
 flick:{hands:[-0.38,1.32,-0.5],dir:[-0.62,0.52,-0.4],head:[-0.045,-0.05,-0.1],stride:0.18,weight:0.66,turn:-0.42,through:[-0.12,0.03,-0.1]},
 latecut:{hands:[0.44,0.98,-0.1],dir:[0.86,-0.2,0.46],head:[0.05,-0.05,0.13],stride:-0.14,weight:0.36,turn:0.42,through:[0.12,-0.04,0.08]},
 backfoot:{hands:[0.02,1.42,-0.72],dir:[-0.05,0.5,-0.5],head:[0.02,0.02,0.12],stride:-0.22,weight:0.34,turn:0.06,through:[0,0.04,-0.08]},
};
const LEAVE={hands:[0.46,1.3,-0.62],dir:[0.5,0.82,-0.28]};
// How far a batter gets out of the way of a ball at the head. No helmet means further.
export const EVADE={helmet:{x:-0.13,y:-0.42,z:0.08},cap:{x:-0.17,y:-0.58,z:0.12}};
// Hands lead the blade at contact. Pointing the bat away from the eye instead hides it behind the arms.
const UPRIGHT=[0.12,-0.98,0.1];
const CONTACT_DIR={loft:[0.12,-0.98,-0.06],cut:[0.96,-0.12,-0.18],latecut:[0.93,-0.3,0.05],pull:[-0.92,-0.15,-0.32],sweep:[-0.85,-0.1,-0.5],flick:[-0.3,-0.84,-0.44],backfoot:[0.04,-0.93,-0.34]};
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const bezier=(a,b,c,d,t)=>a.map((v,i)=>(1-t)**3*v+3*(1-t)**2*t*b[i]+3*(1-t)*t*t*c[i]+t**3*d[i]);
function slerp(a,b,t) {
 a=unit(a);b=unit(b);const dot=Math.max(-0.9999,Math.min(0.9999,a.reduce((n,v,i)=>n+v*b[i],0)));
 const angle=Math.acos(dot),den=Math.sin(angle);
 return unit(a.map((v,i)=>(v*Math.sin((1-t)*angle)+b[i]*Math.sin(t*angle))/den));
}

// Circle intersection in the shoulder/hand plane, with a pole choosing elbow bend.
export function solveElbow(shoulder,hand,pole,upper=0.44,fore=0.44) {
  const a=[shoulder.x,shoulder.y,shoulder.z],b=[hand.x,hand.y,hand.z];
  const delta=b.map((v,i)=>v-a[i]), distance=Math.hypot(...delta)||1e-8;
  const d=Math.min(upper+fore-1e-6,distance),axis=unit(delta);
  let bend=[pole.x,pole.y,pole.z];const dot=bend.reduce((n,v,i)=>n+v*axis[i],0);
  bend=unit(bend.map((v,i)=>v-dot*axis[i]));
  const along=(upper*upper-fore*fore+d*d)/(2*d),height=Math.sqrt(Math.max(0,upper*upper-along*along));
  return point(a.map((v,i)=>v+axis[i]*along+bend[i]*height));
}

export function batPose(batter,ball,_contactZ=-1,options={}) {
 const m=batter.handedness==='left'?-1:1,t=batter.t;
 const motion=batter.choice?.motion||batter.shotType;
 const shot=VARIANTS[motion]||SHOT_POSES[motion]||SHOT_POSES.block;
 const stroke=batter.strokeAge ?? -1;
 const recovering=1-ease((stroke-0.65)/0.52);
 const move=stroke<0?0:ease(stroke/0.26)*recovering;
 const feet=stroke<0?0:ease(stroke/0.16)*recovering;
 const age=batter.releaseAge ?? -1;
 const read=age<0?0:ease((age-0.09)/0.36)*(1-ease((age-1.05)/0.8));
 const full=(options.length ?? -5)>-7.5;
 const reduce=options.reduceMotion?0.25:1;
 const idle=stroke<0?Math.sin(t*2+(options.seed||0)*0.37)*0.004:0;
 const head={x:shot.head[0]*move*m*reduce,y:(shot.head[1]*move-0.014*read+idle)*reduce,z:(shot.head[2]*move+(full?-0.05:0.035)*read)*reduce};
 const duck=ease(batter.evadeAmount||0),away=EVADE[options.headgear]||EVADE.helmet;
 head.x+=away.x*duck*m*reduce;head.y+=away.y*duck*reduce;head.z+=away.z*duck*reduce;
 const bodyYaw=m*shot.turn*move;
 const tilt={x:0.045*move*reduce,z:-shot.head[0]*move*m*reduce*0.3};
 let finish=shot;
 if(motion==='drive' && batter.swingPower<0.6)finish={...shot,hands:[0.01,1.3,-0.66],dir:[-0.12,0.7,-0.42]};
 const targetBall=['followthrough','reset'].includes(batter.state)?batter.contactPoint:ball;
 const dir=unit(CONTACT_DIR[motion]||UPRIGHT);
 const quality=batter.contactQuality;
 const spot=quality==='ok'?0.69:quality==='good'?0.56:0.5;
 const target=[(targetBall.x-(batter.guard||0))*m,targetBall.y,targetBall.z];
 if(quality==='miss' && batter.state!=='downswing')target[0]+=0.22;
 const contact={hands:target.map((v,i)=>v-dir[i]*spot),dir};
 let handsA=[...STANCE.hands],dirA=[...STANCE.dir];
 switch(batter.state) {
  case BatterState.BACKLIFT:{const p=ease(t/0.42);handsA=lerp(STANCE.hands,BACK.hands,p);dirA=slerp(STANCE.dir,BACK.dir,p);
   const gone=ease(Math.max(batter.leaveAmount||0,batter.evadeAmount||0));if(gone){handsA=lerp(handsA,duck?[0.18,1.05,-0.35]:LEAVE.hands,gone);dirA=slerp(dirA,LEAVE.dir,gone);}break;}
  case BatterState.DOWNSWING:{
   const p=clamp(t/0.12);const side=['pull','sweep'].includes(batter.shotType)?-1:1;
   const lead=add(BACK.hands,[-0.08,-0.025,-0.10]);
   const approach=add(contact.hands,[0.08*side,0.22,0.2]);
   handsA=bezier(BACK.hands,lead,approach,contact.hands,Math.pow(p,1.12));
   dirA=slerp(BACK.dir,contact.dir,p*p);break;
  }
  case BatterState.CONTACT:handsA=contact.hands;dirA=contact.dir;break;
  case BatterState.FOLLOWTHROUGH:{
   const p=1-(1-clamp(t/0.4))**2;
   handsA=bezier(contact.hands,add(contact.hands,shot.through),lerp(contact.hands,finish.hands,0.85),finish.hands,p);
   dirA=slerp(contact.dir,finish.dir,1-(1-clamp(t/0.4))**3);break;
  }
  case BatterState.RESET:{const p=ease(t/0.65);handsA=lerp(finish.hands,STANCE.hands,p);dirA=slerp(finish.dir,STANCE.dir,p);break;}
  default:{
   const tapping=(options.phase??'guard')==='guard';
   const tap=tapping?Math.max(0,Math.sin(Math.PI*4*clamp(t/0.6))):0;
   handsA[1]+=tap*0.025+idle;
  }
 }
 const direction=point(unit(dirA).map((v,i)=>v*(i===0?m:1)));
 const hands=point(handsA.map((v,i)=>v*(i===0?m:1)));
 const handL={x:hands.x-direction.x*0.055,y:hands.y-direction.y*0.055,z:hands.z-direction.z*0.055};
 const handR={x:hands.x+direction.x*0.055,y:hands.y+direction.y*0.055,z:hands.z+direction.z*0.055};
 // Shoulders sit below the eye, so sleeves enter from the frame edge, not as capped pipes.
 const reach=['cut','pull','sweep'].includes(batter.shotType)?0.22*move:0;
 const shoulderL={x:-0.29*m+head.x,y:1.43+head.y,z:0.15+head.z-reach+Math.sin(bodyYaw)*0.17};
 const shoulderR={x:0.12*m+head.x,y:1.43+head.y,z:0.15+head.z-reach-Math.sin(bodyYaw)*0.17};
 // Lean in rather than stretch the arms when the hands are far out in front.
 for(const [shoulder,hand] of [[shoulderL,handL],[shoulderR,handR]]) {
  const gap=['x','y','z'].map(k=>hand[k]-shoulder[k]),far=Math.hypot(...gap),over=Math.max(0,1-0.86/far);
  ['x','y','z'].forEach((k,i)=>{shoulder[k]+=gap[i]*over;});
 }
 const frontFoot={x:(-0.22+(batter.shotType==='loft'?-0.13*feet:0))*m,y:0.06,z:-0.05-shot.stride*feet-(full?0.1*read:0),yaw:bodyYaw*0.35};
 const backFoot={x:0.23*m,y:0.06,z:0.25+(shot.stride<0?-shot.stride*feet:0)+(full?0:0.09*read),yaw:bodyYaw*0.2};
 return {hands,dir:direction,head,tilt,bodyYaw,handL,handR,shoulderL,shoulderR,
  elbowL:solveElbow(shoulderL,handL,{x:-m,y:-1,z:0.2}),elbowR:solveElbow(shoulderR,handR,{x:m,y:-1,z:0.2}),
  frontFoot,backFoot,weight:0.5+(shot.weight-0.5)*move,faceAngle:(batter.timingError||0)*0.002,
  bladeMiddle:{x:hands.x+direction.x*0.5,y:hands.y+direction.y*0.5,z:hands.z+direction.z*0.5}};
}
