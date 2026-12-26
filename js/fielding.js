// A conventional attacking field, with cover and leg-side gaps to aim through.
export const FIELD = [
  {name:'point',x:27,z:-5},{name:'cover',x:30,z:-28},{name:'mid off',x:10,z:-42},
  {name:'mid on',x:-15,z:-39},{name:'midwicket',x:-30,z:-12},{name:'square leg',x:-27,z:13},
  {name:'fine leg',x:-12,z:44},{name:'third',x:25,z:42},{name:'slip',x:5,z:7},
  {name:'keeper',x:0,z:3.4},
];
export function moveTowards(from,to,speed,dt) {
  const dx=to.x-from.x,dz=to.z-from.z,d=Math.hypot(dx,dz)||1,step=Math.min(d,speed*dt);
  return {x:from.x+dx/d*step,z:from.z+dz/d*step};
}
export function nearestFielders(fielders,target,count=2) {
  return fielders.map((f,i)=>({i,d:Math.hypot(f.x-target.x,f.z-target.z)})).sort((a,b)=>a.d-b.d).slice(0,count).map(f=>f.i);
}
export function playableCatch(fielder,ball) {
  return !ball.bouncedSinceHit && ball.vel.y<0 && ball.pos.y>0.2 && ball.pos.y<2.4 && Math.hypot(fielder.x-ball.pos.x,fielder.z-ball.pos.z)<1.2;
}
export function runningScore(distance,seconds=7) { return distance<12 || seconds<1.8 ? 0 : Math.max(1,Math.min(3,Math.floor(Math.min(distance/20,seconds/2)))); }
