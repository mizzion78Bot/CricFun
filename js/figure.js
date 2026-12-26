import {solveElbow} from './batPose.js';
// Your own shoulders are behind and below your eyes, so in first person the sleeves
// must come in from the edge of the frame instead of starting in the middle of it.
function ownArm(eye,side,hand) {
 const shoulder=eye.position.clone().set(side*0.24,-0.4,0.14).applyQuaternion(eye.quaternion).add(eye.position);
 const reach=Math.hypot(hand.x-shoulder.x,hand.y-shoulder.y,hand.z-shoulder.z),arm=Math.max(0.88,reach*1.05); // stretched only where the lens hides it
 const out=shoulder.clone().set(side,-0.9,0.15).applyQuaternion(eye.quaternion);
 return {shoulder,elbow:solveElbow(shoulder,hand,out,arm*0.62,arm*0.38)};
}
// Shared drawing adapter for the player, computer and profile preview.
export function poseFigure(parts,pose,{firstPerson=false,eye=null,headgear='helmet',shot='block'}={}) {
 const {batMesh,limbs,frontPad,backPad,frontShoe,backShoe,legs,torso,batterHead,batterHelmet,batterCap,observerBody,placeLimb}=parts;
 batMesh.position.copy(pose.hands);
 const down=batMesh.position.clone().set(0,-1,0),direction=down.clone().copy(pose.dir);
 batMesh.quaternion.setFromUnitVectors(down,direction);batMesh.rotateY(pose.faceAngle);
 for(const side of ['L','R']) {
  const hand=pose['hand'+side];let shoulder=pose['shoulder'+side],elbow=pose['elbow'+side];
  if(firstPerson&&eye) {
   const across=pose.shoulderL.x<pose.shoulderR.x?1:-1; // mirrored for a left-hander
   ({shoulder,elbow}=ownArm(eye,(side==='L'?-1:1)*across,hand));
  }
  for(const [part,from,to] of [['upper',shoulder,elbow],['fore',elbow,hand]]) {
   const mesh=limbs[part+side];placeLimb(mesh,from,to);mesh.scale.x=mesh.scale.z=firstPerson?0.8:1;
  }
 }
 frontShoe.position.copy(pose.frontFoot);backShoe.position.copy(pose.backFoot);
 frontShoe.rotation.y=pose.frontFoot.yaw;backShoe.rotation.y=pose.backFoot.yaw;
 frontPad.position.set(pose.frontFoot.x,pose.frontFoot.y+0.34,pose.frontFoot.z-0.04);frontPad.rotation.x=shot==='sweep'?-0.7*pose.weight:-0.12*pose.weight;
 backPad.position.set(pose.backFoot.x,0.38,pose.backFoot.z-0.04);
 const hip={x:pose.head.x,y:0.89+pose.head.y*0.5,z:0.18+pose.head.z*0.6};
 placeLimb(legs.front,hip,{...pose.frontFoot,y:0.42});placeLimb(legs.back,hip,{...pose.backFoot,y:0.42});
 torso.position.set(pose.head.x,1.22+pose.head.y,0.12+pose.head.z);torso.rotation.x=-pose.head.z*0.8;torso.rotation.y=pose.bodyYaw;
 batterHead.position.set(-0.1+pose.head.x,1.72+pose.head.y,0.16+pose.head.z);
 batterHelmet.position.copy(batterHead.position);batterHelmet.position.y+=0.045;batterHelmet.visible=headgear==='helmet';
 if(batterCap){batterCap.position.copy(batterHead.position);batterCap.position.y+=0.055;batterCap.visible=headgear==='cap';}
 observerBody.visible=!firstPerson;
 for(const part of [frontPad,backPad,frontShoe,backShoe,...Object.values(legs)])part.visible=!firstPerson||pose.weight>0.58;
}
