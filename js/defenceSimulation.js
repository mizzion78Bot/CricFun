import {Batter} from './batter.js';
import {Bowler,RELEASE_POINT} from './bowler.js';
import {planDelivery} from './bowlerControl.js';
import {decideSwing} from './aiBatter.js';
import {aiDifficultyFromRuns,AI_PAR_TOTAL} from './match.js';
import {seededRandom,gaussian,fieldResult} from './contest.js';
import {predictDelivery} from './delivery.js';
import {shapeContact} from './shotResult.js';
import {gradeTiming,accuracyFromGrade} from './timingGauge.js';
import {Ball,exitVelocity} from './physics.js';
export function simulateDefence({matches=500,playerTotal=20,errorMs=80,seed=19,parTotal=AI_PAR_TOTAL}={}) {
 const rng=seededRandom(seed);let defended=0,ties=0,aiTotal=0;
 for(let m=0;m<matches;m++){
  let runs=0,wickets=0,balls=0,attempts=0;let previous=null,repeats=0;
  while(balls<12 && wickets<3 && runs<=playerTotal && attempts++<60){
   const error=gaussian(rng)*errorMs;
   const accuracy=accuracyFromGrade(gradeTiming(error));
   const aim={line:(rng()-.5)*.8,length:.3+rng()*.6,timingErrorMs:error,accuracy};
   const delivery=planDelivery(aim,balls%3===0?'fast':'medium',rng);const bowler=new Bowler();bowler.setDelivery(delivery);
   const p=predictDelivery(RELEASE_POINT,bowler.getReleaseVelocity(),delivery.type);
   if(p.wide){runs++;continue;}balls++;
   repeats=previous?.type===delivery.type?repeats+1:0;
   const onStumps=Math.abs(p.at.x)<.17&&p.at.y<.75;
   const choice=decideSwing({deliveryType:delivery.type,line:p.at.x,onStumps,repeats,paceChanged:previous&&previous.pace!==delivery.pace,speed:delivery.pace},aiDifficultyFromRuns(playerTotal,parTotal),rng,Math.min(1,(playerTotal+1-runs)/(13-balls)/6));previous=delivery;
   if(!choice.swing){if(onStumps)wickets++;continue;}
   const b=new Batter();b.startBacklift(0);b.commitSwing(choice.direction,choice.power,choice.timingErrorMs/1000-.12);b.updateContact(p.at,0);
   const face=b.takeContact();if(face.quality==='miss'){if(onStumps)wickets++;continue;}
   const shaped=shapeContact(face,delivery.type,rng());const v=exitVelocity(shaped,{x:0,y:-2,z:delivery.pace});const ball=new Ball();ball.reset(p.at.x,p.at.y,-1,v.x,v.y,v.z);
   const outcome=fieldResult(ball);runs+=outcome.runs;if(outcome.wicket)wickets++;
  }
  aiTotal+=runs;if(runs<playerTotal)defended++;if(runs===playerTotal)ties++;
 }
 return {matches,playerTotal,errorMs,defended,ties,defenceRate:defended/matches,averageAI:aiTotal/matches};
}
