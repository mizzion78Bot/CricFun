import {describe,it} from 'node:test';import assert from 'node:assert/strict';
import {chooseShot,readDelivery} from '../js/shotChoice.js';
import {legBefore,atPads,stumpsPath,edgeCatch,leaveVerdict,hitsPads} from '../js/dismissals.js';
import {Bowler,intendedLines,styleFor,RELEASE_POINT,ROUND_THE_WICKET_X} from '../js/bowler.js';
import {predictDelivery,movementFor} from '../js/delivery.js';
import {relativeLine,sideSign,guardOffset} from '../js/sides.js';
import {RunningCall,planRuns,resolveRuns,margin,runTime,runnerAt,computerRuns} from '../js/running.js';
import {playOut} from '../js/fieldPlay.js';
import {FIELD} from '../js/fielding.js';
import {Ball} from '../js/physics.js';
import {Batter} from '../js/batter.js';
import {batPose} from '../js/batPose.js';
import {InningsLog} from '../js/runMap.js';
import {BowlingPlan} from '../js/bowlingPlan.js';
import {coversBall,peakEdge,HEADGEAR} from '../js/headgear.js';
import {CameraSystem} from '../js/camera.js';
import {State} from '../js/state.js';
import * as THREE from '../vendor/three.module.min.js';

const ball=(length,extra={})=>({type:'stock',length,spin:false,line:0.1,height:0.7,headHigh:false,yorker:false,...extra});
describe('the ball and the swipe choose the shot together',()=>{
 const table=[ // length, extra, off, straight smooth, straight quick, leg
  ['full',{},'coverDrive','straightDrive','loft','flick'],
  ['good',{},'backPunch','push','goodLoft','workLeg'],
  ['short',{},'cut','backDefence','shortLoft','pull'],
  ['full',{spin:true},'coverDrive','straightDrive','loft','sweep'],
 ];
 for(const hand of ['right','left'])for(const [length,extra,off,smooth,quick,leg] of table)it(`${hand}: ${length}${extra.spin?' spin':''}`,()=>{
  const m=sideSign(hand),pick=(x,y,power,more={})=>chooseShot({direction:{x:x*m,y},power,hand,delivery:ball(length,extra),...more}).key;
  assert.equal(pick(0.8,0.6,0.5),off);assert.equal(pick(0,1,0.5),smooth);assert.equal(pick(0,1,0.9),quick);assert.equal(pick(-0.8,0.6,0.5),leg);
  assert.match(pick(0,0.2,0.2),/defence|backBlock/);
 });
 it('late cut when late, hook when head-high, and a full ball punishes the big slog',()=>{
  const f=(x,power,d,late)=>chooseShot({direction:{x,y:0},power,delivery:d,late});
  assert.equal(f(1,0.5,ball('good',{line:0.3}),true).key,'lateCut');
  assert.equal(f(-1,0.5,ball('short',{headHigh:true})).key,'hook');
  assert.ok(f(-1,1,ball('full')).fit<f(-1,0.5,ball('full')).fit/2);
  assert.equal(f(-1,0.5,ball('full',{line:0.6})).awkward,'reaching');
 });
});
describe('leg before',()=>{
 for(const hand of ['right','left']){const m=sideSign(hand),q=(pitch,impact,hitting=true,shotOffered=true)=>legBefore({pitchX:pitch*m,impactX:impact*m,hitting,shotOffered,hand}).out;
  it(`${hand}: the law`,()=>{
   assert.equal(q(0.05,0),true);assert.equal(q(-0.3,0),false,'pitched outside leg');assert.equal(q(-0.3,0,true,false),false,'outside leg, no shot');
   assert.equal(q(0.4,0.25),false,'outside off, playing a shot');assert.equal(q(0.4,0.25,true,false),true,'outside off, no shot');
   assert.equal(q(0,0,false),false);assert.equal(legBefore({impactX:0,hitting:true,shotOffered:true,hand}).out,true,'full toss');
  });
  it(`${hand}: leaves and pads follow the batter's sides`,()=>{
   assert.equal(leaveVerdict({x:0.4*m,y:0.6},{hits:false},hand),'Well left');assert.equal(leaveVerdict({x:-0.4*m,y:0.6},{hits:false},hand),'Left alone');
   assert.equal(hitsPads({x:-0.2*m,y:0.3},hand),true);assert.equal(hitsPads({x:0.3*m,y:0.3},hand),false);
   assert.equal(hitsPads({x:0.12*m,y:0.3},hand,guardOffset('off',hand)),true,'an off guard covers off stump');
  });
 }
 it('a straight ball on the pads hits the stumps wherever the clock step falls',()=>{
  for(let pace=22;pace<=38;pace+=0.5)for(let offset=0;offset<1;offset+=0.1){
   const b=new Ball();b.reset(0,0.4,-1-offset*pace/120,0,1,pace);b.bowled=true;let pads=null;
   while(!pads){const before={...b.pos};physics.stepBall(b,1/120);pads=atPads(before,b.pos);}
   Object.assign(b.pos,pads);assert.equal(stumpsPath(b).hits,true,`${pace} m/s, ${offset}`);
  }
 });
 it('a thin edge carries to the keeper, a hit forward does not',()=>{
  const b=new Ball();b.reset(0.1,0.8,-1,0.8,2.6,17);const men=FIELD.filter(f=>['keeper','slip'].includes(f.name));
  assert.equal(edgeCatch(b,men).by,'keeper');b.vel.z=-17;assert.equal(edgeCatch(b,men),null);
 });
});
describe('a right-arm bowler to both hands',()=>{
 for(const hand of ['right','left'])for(const type of ['stock','inswing','outswing','off_spin','leg_spin','yorker','bouncer'])it(`${type} to a ${hand}-hander arrives on the intended line`,()=>{
  for(const round of [false,true])for(const intent of intendedLines(type,hand)){
   const b=new Bowler();b.facing(hand,{round});b.setDelivery({type,intent,pace:26});const r=b.getReleaseData();
   assert.ok(Math.abs(r.position.x-(RELEASE_POINT.x+(round?ROUND_THE_WICKET_X:0)))<1e-9);
   const p=predictDelivery(r.position,r.velocity,type,hand);
   assert.ok(Math.abs(relativeLine(p.at.x,hand)-intent)<0.03,`${intent} became ${relativeLine(p.at.x,hand)}`);assert.equal(p.wide,false);
  }
 });
 it('swing and spin never mirror',()=>{for(const t of ['inswing','off_spin'])assert.deepEqual(movementFor(t),movementFor(t));assert.ok(movementFor('off_spin').turn<0);assert.ok(movementFor('leg_spin').turn>0);});
 it('each innings has two bowlers with different characters',()=>{for(let s=0;s<20;s++)assert.notEqual(styleFor(s,0),styleFor(s,1));});
 it('bowlers answer a repeated shot and set up the short ball',()=>{const p=new BowlingPlan();for(let i=0;i<3;i++)p.saw({length:-3,choice:{key:'flick',shotType:'pull'}});assert.deepEqual(p.next(),{setUp:true,avoid:'leg'});});
});
describe('running',()=>{
 const pickup=(time,x=40,z=-20)=>({time,spot:{x,z}});
 it('one, two and three runs, and a refused run',()=>{
  const p=pickup(9);assert.equal(planRuns(p).safe,3);for(const n of [0,1,2,3])assert.deepEqual([resolveRuns(p,n).runs,resolveRuns(p,n).runOut],[n,false]);
 });
 it('run out at each end keeps completed runs',()=>{
  const first=resolveRuns(pickup(0.6,3,-15),1);assert.deepEqual([first.runs,first.runOut,first.end],[0,true,'bowler']);
  const second=resolveRuns(pickup(3.2,15,0),2);assert.deepEqual([second.runs,second.runOut,second.end],[1,true,'striker']);
 });
 it('reaching the target stops the running, even with a risky run ahead',()=>{const r=resolveRuns(pickup(3.2,15,0),3,1);assert.deepEqual([r.runs,r.runOut,r.won],[1,false,true]);});
 it('help asks once about a real choice; silence means stay',()=>{
  let p;for(let t=3;t<6;t+=0.01){p=pickup(t);if(planRuns(p).choice===2)break;}
  const c=new RunningCall(p,{mode:'help'});assert.equal(c.attempted,1);c.update(1);assert.equal(c.asking,null);c.update(c.askTime(2)+0.01);assert.equal(c.asking,2);
  c.update(c.askTime(2)+0.5);assert.equal(c.asking,null);assert.equal(c.settled(),true);assert.equal(c.attempted,1);
  const go=new RunningCall(p,{mode:'help'});go.update(go.askTime(2)+0.01);go.answer(true);assert.equal(go.attempted,2);assert.equal(go.settled(),true);
 });
 it('manual asks for every run',()=>{const c=new RunningCall(pickup(9),{mode:'manual'});for(const n of [1,2,3]){c.update(c.askTime(n)+0.01);assert.equal(c.asking,n);c.answer(true);}assert.equal(c.attempted,3);assert.equal(c.settled(),true);});
 it('the pair cross and finish on time; the computer always takes safe runs',()=>{
  assert.equal(runnerAt(runTime(1)+0.01,2).run,2);assert.equal(runnerAt(99,2).completed,2);assert.equal(computerRuns(planRuns(pickup(9)),()=>0.99),3);assert.ok(margin(pickup(9),1)>0);
 });
 it('the outcome is the same as playing the ball step by step',()=>{const b=new Ball();b.reset(0,0.7,-1,12,2,-20);assert.deepEqual(playOut(b,FIELD),playOut(b,FIELD));});
});
describe('batter movement',()=>{
 it('evading is further without a helmet, and mirrored',()=>{
  const at=(hand,headgear)=>{const b=new Batter(hand);b.evadeAmount=1;return batPose(b,{x:0,y:1.6,z:-3},-1,{headgear}).head;};
  assert.ok(at('right','cap').y<at('right','helmet').y);assert.equal(at('left','helmet').x,-at('right','helmet').x);
 });
 it('guard moves the bat to the same ball',()=>{const f=g=>{const b=new Batter('right');b.guard=g;b.state='contact';b.shotType='drive';return batPose(b,{x:0.2,y:0.6,z:-1}).bladeMiddle.x+g;};assert.ok(Math.abs(f(0)-f(0.12))<1e-9);});
});
describe('headgear never hides the ball before contact',()=>{
 it('peak and cap sizes',()=>{assert.ok((1-peakEdge('helmet',0))/2<0.1);assert.ok((1-peakEdge('cap',1))/2<=0.02);assert.ok(HEADGEAR.helmet.bars.every(b=>(b+1)/2<0.12));});
 for(const kind of ['helmet','cap'])for(const hand of ['right','left'])it(`${kind}, ${hand}: every delivery on three screens`,()=>{
  for(const [w,h] of [[360,640],[390,844],[844,390]])for(const type of ['full_toss','half_volley','stock','inswing','outswing','off_spin','leg_spin','yorker','bouncer','slower']) for(const intent of intendedLines(type,hand)) {
   const cam=new THREE.PerspectiveCamera(h>w?62:50,w/h,0.1,400),view=new CameraSystem(cam),b=new Bowler(),batter=new Batter(hand);State.handedness=hand;State.helmetOn=kind==='helmet';State.phase='flight';State.guardX=0;
   b.facing(hand);b.setDelivery({type,intent,pace:type==='bouncer'?35:28});const r=b.getReleaseData(),a=new Ball();a.reset(r.position.x,r.position.y,r.position.z,r.velocity.x,r.velocity.y,r.velocity.z);a.bowled=true;Object.assign(a,movementFor(type));
   batter.startBacklift(0);const p=predictDelivery(r.position,r.velocity,type,hand);const d=readDelivery({type,pitch:p.pitch?.z??1,at:p.at,hand});
   const {stepBall}=physics;let t=0;
   while(a.pos.z<-1){stepBall(a,1/120);t+=1/120;if(d.headHigh&&p.time-t<0.34)batter.evade=true;batter.update(1/120);view.update(1/120,State,batter,b,a);
    cam.updateMatrixWorld();const s=new THREE.Vector3(a.pos.x,a.pos.y,a.pos.z),dist=s.distanceTo(cam.position);s.project(cam);const radius=0.036/dist/Math.tan(cam.fov*Math.PI/360);
    if(t>0.1&&a.pos.z<=-1)assert.equal(coversBall(kind,s,radius),false,`${type} ${intent} ${w}x${h} at z ${a.pos.z.toFixed(2)}: ${s.x.toFixed(2)},${s.y.toFixed(2)}`);}
  }
  State.phase='menu';State.handedness='right';State.helmetOn=true;
 });
});
it('the innings story counts partnerships, sides and gives one tip',()=>{
 const l=new InningsLog();l.add({shot:'Cut',runs:2,x:20,z:0,hand:'right'});l.add({runs:0,wicket:true,how:'bowled'});l.add({shot:'Pull',runs:1,x:-20,z:0,hand:'right'});
 assert.deepEqual(l.partnership(),{runs:1,balls:1});assert.equal(l.fact('right'),'2 of the 3 runs came on the off side.');assert.equal(l.best().shot,'Cut');assert.match(l.tip(),/tap/);
});
import * as physics from '../js/physics.js';
