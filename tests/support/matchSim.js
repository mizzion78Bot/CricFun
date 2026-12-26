// Plays whole innings with the game's own bowling, batting, field and running rules.
import {Bowler,styleFor} from '../../js/bowler.js';
import {Batter} from '../../js/batter.js';
import {predictDelivery} from '../../js/delivery.js';
import {readDelivery} from '../../js/shotChoice.js';
import {shapeContact} from '../../js/shotResult.js';
import {gaussian} from '../../js/contest.js';
import {randomStreams} from '../../js/random.js';
import {Ball,stepBall,exitVelocity,hitsStumps,CFG} from '../../js/physics.js';
import {movementFor} from '../../js/delivery.js';
import {atPads,hitsPads,stumpsPath,legBefore,edgeCatch} from '../../js/dismissals.js';
import {FIELD} from '../../js/fielding.js';
import {fieldForHand,sideSign,roundTheWicket} from '../../js/sides.js';
import {playOut} from '../../js/fieldPlay.js';
import {planRuns,resolveRuns} from '../../js/running.js';
import {timingHelp} from '../../js/difficulty.js';
import {BowlingPlan} from '../../js/bowlingPlan.js';

export function plannedShot(d,rng) { // an experienced player: length first, then line
  if(d.yorker)return {side:0,power:.45};
  if(d.length==='short')return d.line>.15?{side:1,power:.5}:{side:-1,power:rng()<.35?.9:.5};
  if(d.line>.2)return d.length==='good'&&d.line>.38?null:{side:.5,power:.5};
  if(d.line<-.06)return {side:-.8,power:.5};
  return d.length==='full'?{side:rng()<.5?0:-.3,power:d.spin||rng()<.55?.95:.5}:{side:rng()<.5?.6:0,power:.45};
}
export const PLANS={
  length:plannedShot,
  flick:(d,rng)=>({side:[-1,0,1][Math.floor(rng()*3)],power:1}),
  leave:()=>null,block:()=>({side:0,power:.2}),
};
export function playBall({bowler,hand,guard=0,shot,errorMs,rng,resultRng,help=0,fixedError=null,caller=null,running='sensible',needed=Infinity}) {
  const release=bowler.getReleaseData(),p=predictDelivery(release.position,release.velocity,bowler.deliveryType,hand);
  if(p.wide)return {wide:true,runs:1};
  const d=readDelivery({type:bowler.deliveryType,pitch:p.pitch?.z??1,at:p.at,hand,guard});
  const pick=shot(d,rng);
  const ball=new Ball();ball.reset(release.position.x,release.position.y,release.position.z,release.velocity.x,release.velocity.y,release.velocity.z);
  ball.bowled=true;Object.assign(ball,movementFor(bowler.deliveryType));while(ball.pos.z<CFG.contactZ)stepBall(ball,1/120);
  if(pick) {
    const m=sideSign(hand),x=pick.side*m,y=pick.power<.3?.2:Math.sqrt(Math.max(0,1-x*x));
    const b=new Batter(hand);b.guard=guard;b.timingAssist=help;b.startBacklift(0);b.face(d);
    b.commitSwing(pick.direct||{x,y},pick.power,(fixedError??gaussian(rng)*errorMs)/1000-.12);b.updateContact(ball.pos,0);const face=b.takeContact();
    if(face.quality!=='miss') {
      const shaped=shapeContact(face,bowler.deliveryType,resultRng()),v=exitVelocity(shaped,ball.vel);
      const hit=new Ball();hit.reset(ball.pos.x,ball.pos.y,ball.pos.z,v.x,v.y,v.z);
      const homes=fieldForHand(FIELD,hand);const caught=shaped.edge&&edgeCatch(hit,homes.filter(f=>['keeper','slip'].includes(f.name)));
      if(caught)return {runs:0,wicket:true,how:'caught behind',choice:face.choice};
      const out=playOut(hit,homes);
      if(out.kind==='caught')return {runs:0,wicket:true,how:'caught',choice:face.choice};
      if(out.kind==='six'||out.kind==='four')return {runs:out.kind==='six'?6:4,choice:face.choice};
      const plan=planRuns(out);const go=caller?caller(plan):running==='never'?Math.min(1,plan.safe):running==='always'?3:plan.sign==='yes'?plan.choice:plan.safe;
      const r=resolveRuns(out,go,needed);return {runs:r.runs,wicket:r.runOut,how:r.runOut?'run out':null,choice:face.choice};
    }
  }
  let pads=null;while(!pads){const before={...ball.pos};stepBall(ball,1/120);pads=atPads(before,ball.pos);}
  Object.assign(ball.pos,pads);const path=stumpsPath(ball);
  if(hitsPads(ball.pos,hand,guard))return {runs:0,wicket:legBefore({pitchX:p.pitch?.x??null,impactX:ball.pos.x,hitting:path.hits,shotOffered:!!pick,hand}).out,how:'lbw',missed:!!pick};
  return {runs:0,wicket:path.hits,how:'bowled',missed:!!pick,left:!pick};
}
export function simulateInnings({seed,hand='right',guard=0,plan='length',errorMs=50,running='sensible',target=Infinity,balls=12,wickets=3,opening=true}) {
  const s=randomStreams(seed),rng=s.variation;const bowler=new Bowler(),brain=new BowlingPlan();let runs=0,wkts=0,n=0,guardWides=0,misses=0;const log=[];
  while(n<balls&&wkts<wickets&&runs<target&&guardWides<40) {
    bowler.facing(hand,{style:styleFor(seed,Math.floor(n/6)),round:roundTheWicket(seed,n+1,hand)});
    bowler.selectDelivery(opening?n+1:n+7,s.delivery,0,brain.next());
    const r=playBall({bowler,hand,guard,shot:PLANS[plan],errorMs,rng,resultRng:s.result,running,help:timingHelp(misses),needed:target-runs});
    runs+=r.runs;if(r.wide){guardWides++;continue;}n++;if(r.wicket)wkts++;misses=r.missed?misses+1:0;brain.saw({length:bowler.length,choice:r.choice});log.push(r);
  }
  return {runs,wkts,balls:n,won:runs>=target,log};
}
export function simulateMatches({matches=500,seed=1,...options}={}) {
  let wins=0,runs=0,wickets=0;const how={};
  for(let i=0;i<matches;i++){const r=simulateInnings({...options,seed:(seed+i*7919)>>>0});runs+=r.runs;wickets+=r.wkts;if(r.won)wins++;for(const b of r.log)if(b.wicket)how[b.how]=(how[b.how]||0)+1;}
  return {matches,winRate:wins/matches,average:runs/matches,wickets:wickets/matches,how};
}

// The player bowling (errorMs = how far off the release is) at the computer's pair.
import {planDelivery} from '../../js/bowlerControl.js';
import {gradeTiming,accuracyFromGrade} from '../../js/timingGauge.js';
import {decideSwing} from '../../js/aiBatter.js';
import {aiDifficultyFromRuns,AI_PAR_TOTAL} from '../../js/match.js';
import {computerRuns} from '../../js/running.js';
import {COMPUTER_HANDS,relativeLine} from '../../js/sides.js';
export function simulateDefending({matches=200,total=20,errorMs=80,seed=5}={}) {
  let won=0,runsAll=0,wk=0;const how={};
  for(let i=0;i<matches;i++) {
    const s=randomStreams(seed+i*7919),rng=s.variation;let runs=0,wkts=0,balls=0,previous=null,repeats=0,guard=0;
    while(balls<12&&wkts<3&&runs<=total&&guard++<60) {
      const hand=COMPUTER_HANDS[wkts],error=gaussian(rng)*errorMs,m=sideSign(hand);
      const plan=planDelivery({line:(rng()-.5)*.8,length:.3+rng()*.6,timingErrorMs:error,accuracy:accuracyFromGrade(gradeTiming(error))},balls%3===0?'fast':'medium',rng);
      const bowler=new Bowler();bowler.facing(hand);bowler.setDelivery(plan);
      repeats=previous?.type===plan.type?repeats+1:0;const paceChanged=previous&&previous.pace!==plan.pace;previous=plan;
      const need=total+1-runs,pressure=Math.min(1,need/(12-balls)/6);let choice;
      const p=predictDelivery(bowler.getReleaseData().position,bowler.getReleaseVelocity(),plan.type,hand);
      if(p.wide){runs++;continue;}
      choice=decideSwing({deliveryType:plan.type,line:relativeLine(p.at.x,hand),onStumps:Math.abs(p.at.x)<.15,repeats,paceChanged,speed:plan.pace},aiDifficultyFromRuns(total,AI_PAR_TOTAL),s.result,pressure);
      const r=playBall({bowler,hand,shot:()=>choice.swing?{direct:{x:choice.direction.x*m,y:choice.direction.y},power:choice.power}:null,fixedError:choice.timingErrorMs,rng,resultRng:s.result,caller:plan2=>computerRuns(plan2,s.result,pressure),needed:need});
      balls++;runs+=r.runs;if(r.wicket){wkts++;how[r.how]=(how[r.how]||0)+1;}
    }
    runsAll+=runs;wk+=wkts;if(runs<total)won++;
  }
  return {total,errorMs,defended:won/matches,average:runsAll/matches,wickets:wk/matches,how};
}
