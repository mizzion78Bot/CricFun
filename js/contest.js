// Headless version of field play, using the same flight and fielder rules as the scene.
import {Ball,stepBall,exitVelocity,isSix,isFour} from './physics.js';
import {FIELD,moveTowards,nearestFielders,playableCatch,runningScore} from './fielding.js';
import {shapeContact} from './shotResult.js';
import {gradeTiming} from './timingGauge.js';
export function seededRandom(seed) {return ()=>((seed=(seed*1664525+1013904223)>>>0)/2**32);}
export function gaussian(rng) {return Math.sqrt(-2*Math.log(Math.max(1e-9,rng())))*Math.cos(2*Math.PI*rng());}
export function fieldResult(ball,maxSeconds=7) {
  const b=new Ball();Object.assign(b,{pos:{...ball.pos},vel:{...ball.vel},bouncedSinceHit:false});
  const field=FIELD.map(p=>({...p}));
  const predicted=new Ball();Object.assign(predicted,{pos:{...b.pos},vel:{...b.vel}});
  for(let i=0;i<1200;i++){stepBall(predicted,1/120);if(predicted.bouncedSinceHit)break;}
  const target={...predicted.pos};const chase=nearestFielders(field,target);
  for(let i=0;i<maxSeconds*120;i++) {
    stepBall(b,1/120);
    if(i>72) for(const index of chase) Object.assign(field[index],moveTowards(field[index],target,7,1/120));
    if(field.some(f=>playableCatch(f,b)))return {runs:0,wicket:true,kind:'caught'};
    if(isSix(b))return {runs:6,wicket:false,kind:'six'};
    if(isFour(b))return {runs:4,wicket:false,kind:'four'};
    if(b.bouncedSinceHit && b.pos.y<0.2 && field.some(f=>Math.hypot(f.x-b.pos.x,f.z-b.pos.z)<1)) {
      return {runs:runningScore(Math.hypot(b.pos.x,b.pos.z),i/120),wicket:false,kind:'fielded'};
    }
  }
  return {runs:runningScore(Math.hypot(b.pos.x,b.pos.z)),wicket:false,kind:'runs'};
}
export function simulatePlayer({seed=1,matches=500,errorMs=110,loftChance=0.4}={}) {
  const rng=seededRandom(seed);let wins=0;let total=0;
  const types=['full_toss','half_volley','stock','yorker','bouncer','off_spin'];
  for(let match=0;match<matches;match++){
    let runs=0,wickets=0;
    for(let n=0;n<12 && wickets<3 && runs<24;n++) {
      const type=types[Math.floor(rng()*types.length)];
      const error=gaussian(rng)*errorMs;
      const quality=gradeTiming(error);
      if(quality==='miss'){if(rng()<0.6)wickets++;continue;}
      const loft=rng()<loftChance;
      const shot=loft?'loft':type==='bouncer'?'pull':type==='off_spin'?'sweep':'drive';
      const yaw=(rng()-.5)*Math.PI*1.6,elevation=loft?.45:.06;
      const face=shapeContact({normal:{x:Math.sin(yaw)*Math.cos(elevation),y:Math.sin(elevation),z:-Math.cos(yaw)*Math.cos(elevation)},shotType:shot,quality,power:loft?1:0.48+rng()*.16,timingError:error},type,rng());
      const v=exitVelocity(face,{x:0,y:-2,z:26});const b=new Ball();b.reset(0,.65,-1,v.x,v.y,v.z);
      const result=fieldResult(b);runs+=result.runs;if(result.wicket)wickets++;
    }
    total+=runs;if(runs>=24)wins++;
  }
  return {matches,errorMs,wins,winRate:wins/matches,averageRuns:total/matches};
}
