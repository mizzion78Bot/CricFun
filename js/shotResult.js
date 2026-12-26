// Timing and shot selection work together, like choosing the right club in golf.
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
  const fit=shotFit(face.shotType,delivery);
  const big=face.power>=0.6;
  const mistimed=face.quality==='ok';
  const edge = face.edge || (fit<0.4 && Math.abs(face.timingError)>65 && roll<0.55);
  let normal={...face.normal},power=face.power*(0.28+0.72*fit);
  if(face.shotType==='loft') {
    power*=0.29+0.32*roll;
    const elevation=0.38+0.22*roll;
    const flat=Math.hypot(normal.x,normal.z)||1;
    normal={x:normal.x/flat*Math.cos(elevation),y:Math.sin(elevation),z:normal.z/flat*Math.cos(elevation)};
  }
  if(face.shotType!=='loft' && face.quality==='sweet') power*=1.05;
  if(face.shotType==='block') power=Math.min(power,0.22);
  if(face.quality==='good')power*=0.82;
  if(mistimed && big && face.shotType!=='block') {power*=0.55;normal.y=Math.max(normal.y,0.8);if(roll<0.65){normal.z=0.8;normal.x*=0.25;}}
  if(edge) {normal={x:(face.timingError<0?-1:1)*0.65,y:0.25,z:0.72};power*=0.45;}
  const normalLength=Math.hypot(normal.x,normal.y,normal.z)||1;
  for(const axis of ['x','y','z']) normal[axis]/=normalLength;
  const reason=edge?'Off the edge':fit<0.4?(delivery==='bouncer'?'Too short for this shot':`Too full to ${face.shotType}`):
    face.quality==='sweet'?'Perfect':`A bit ${face.timingError<0?'early':'late'}`;
  return {...face,normal,power,edge,fit,reason};
}
