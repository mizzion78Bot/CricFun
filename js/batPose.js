// Whole visible batter, sampled from pure animation state. Metres, +z behind wicket.
import { BatterState } from './batter.js';
const clamp = v => Math.max(0,Math.min(1,v));
const ease = v => {const t=clamp(v);return t*t*(3-2*t);};
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const unit=a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n);};
const point=a=>({x:a[0],y:a[1],z:a[2]});
const STANCE={hands:[0.22,0.83,-0.45],dir:[0.1,-1,-0.15]};
const BACK={hands:[0.38,1.05,-0.35],dir:[0.35,0.9,0.15]};
export const SHOT_POSES={
  block:{hands:[0.03,0.73,-0.95],dir:[0,-1,-0.06],head:[0.03,-0.035,-0.06],stride:0.12,weight:0.62},
  drive:{hands:[-0.36,1.78,-0.65],dir:[-0.4,0.9,0.08],head:[0.04,-0.11,-0.32],stride:0.55,weight:0.85},
  cut:{hands:[0.58,1.25,-0.48],dir:[0.95,0.05,0.28],head:[0.05,-0.025,0.2],stride:-0.2,weight:0.3},
  pull:{hands:[-0.52,1.42,-0.38],dir:[-0.9,0.28,0.3],head:[-0.07,-0.04,0.19],stride:-0.22,weight:0.28},
  sweep:{hands:[-0.43,0.48,-0.72],dir:[-0.94,0.03,0.35],head:[0.03,-0.3,-0.13],stride:0.42,weight:0.78},
  loft:{hands:[-0.16,1.99,-0.42],dir:[-0.2,0.97,0.12],head:[-0.035,-0.04,-0.15],stride:0.38,weight:0.8},
};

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
  const shot=SHOT_POSES[batter.shotType]||SHOT_POSES.block;
  const stroke=batter.strokeAge ?? (batter.state==='downswing'?t:batter.state==='contact'?0.12:batter.state==='followthrough'?0.12+t:batter.state==='reset'?0.52+t:-1);
  const move=stroke<0?0:ease(stroke/0.26)*(1-ease((stroke-0.65)/0.5));
  const reduce=options.reduceMotion?0.25:1;
  const head=point(shot.head.map((v,i)=>v*move*reduce*(i===0?m:1)));
  const idle = stroke<0 ? Math.sin(t*2+(options.seed||0)*0.37)*0.006 : 0;
  head.y+=idle*reduce;
  const tilt={x:0.07*move,z:-shot.head[0]*move*m};
  let finish=shot;
  if(batter.shotType==='drive' && batter.swingPower<0.6) finish={...shot,hands:lerp([0.03,0.85,-0.9],shot.hands,0.5),dir:[-0.15,0.98,-0.06]};
  let from=STANCE,to=STANCE,p=0,arc=0;
  const targetBall=batter.state==='followthrough'||batter.state==='reset'?batter.contactPoint:ball;
  let contactDir=unit(['cut','pull','sweep'].includes(batter.shotType)?[batter.shotType==='cut'?1:-1,-0.22,0]:[0.06,-1,0]);
  const quality=batter.contactQuality;
  const spot=quality==='ok'?0.69:quality==='good'?0.56:0.5;
  const target=[targetBall.x*m,targetBall.y,targetBall.z];
  if(quality==='miss' && batter.state!=='downswing') target[0]+=0.22;
  const contact={hands:target.map((v,i)=>v-contactDir[i]*spot),dir:contactDir};
  switch(batter.state) {
    case BatterState.BACKLIFT:to=BACK;p=ease(t/0.4);break;
    case BatterState.DOWNSWING:from=BACK;to=contact;p=ease(t/0.12);arc=0.45;break;
    case BatterState.CONTACT:from=to=contact;break;
    case BatterState.FOLLOWTHROUGH:from=contact;to=finish;p=ease(t/0.4);arc=-0.35;break;
    case BatterState.RESET:from=finish;p=ease(t/0.5);break;
    default:{const tap=Math.sin(Math.PI*4*clamp(t/0.8));p=0;from={...STANCE,hands:[...STANCE.hands]};from.hands[1]+=Math.max(0,tap)*0.04;}
  }
  const handsA=lerp(from.hands,to.hands,p),dirA=lerp(from.dir,to.dir,p);dirA[2]+=arc*Math.sin(Math.PI*p);
  const dir=point(unit(dirA).map((v,i)=>v*(i===0?m:1))),hands=point(handsA.map((v,i)=>v*(i===0?m:1)));
  const handL={x:hands.x-dir.x*0.055,y:hands.y-dir.y*0.055,z:hands.z-dir.z*0.055};
  const handR={x:hands.x+dir.x*0.055,y:hands.y+dir.y*0.055,z:hands.z+dir.z*0.055};
  const shoulderL={x:-0.28*m+head.x,y:1.43+head.y,z:-0.28+head.z};
  const shoulderR={x:0.12*m+head.x,y:1.43+head.y,z:-0.22+head.z};
  const frontFoot={x:(-0.22+(batter.shotType==='loft'?-0.17*move:0))*m,y:0.06,z:-0.05-shot.stride*move};
  const backFoot={x:0.23*m,y:0.06,z:0.25+(shot.stride<0?-shot.stride*move:0)};
  return {hands,dir,head,tilt,handL,handR,shoulderL,shoulderR,
    elbowL:solveElbow(shoulderL,handL,{x:-m,y:-0.65,z:0.2}),
    elbowR:solveElbow(shoulderR,handR,{x:m,y:-0.65,z:0.2}),
    frontFoot,backFoot,weight:0.5+(shot.weight-0.5)*move,
    faceAngle:(batter.timingError||0)*0.002,bladeMiddle:{x:hands.x+dir.x*0.5,y:hands.y+dir.y*0.5,z:hands.z+dir.z*0.5}};
}
