// main.js - Main game loop, renderer, integration

import * as THREE from '../vendor/three.module.min.js';
import { CFG, stepBall, Ball, exitVelocity, timeToBat, hitsStumps } from './physics.js';
import { State, Phases } from './state.js';
import { Bowler, BowlerState, DeliveryType, STYLES, styleFor, ROUND_THE_WICKET_X } from './bowler.js';
import { Batter, BatterState } from './batter.js';
import { CameraMode } from './camera.js';
import { batPose } from './batPose.js';
import {isPracticeSuccess} from './practice.js';
import { InputManager } from './input.js';
import {crowdReaction,contactCaption} from './feedback.js';
import {stumpDebris} from './effects.js';
import {ProfileSelection,profileSummary} from './profile.js';
import {profilePreview} from './profileScreen.js';
import {poseFigure} from './figure.js';
import {createScene} from './scene.js';
import {createScreens} from './screens.js';
import {createLoop} from './loop.js';
import { audio } from './audio.js';
import {CHASES,loadProgress,saveProgress,dailyChase,finishProgress,shareDaily,getSaved,saveValue} from './progress.js';
import { recordTiming } from './guidance.js';
import { FIELD, moveTowards } from './fielding.js';
import {fieldForHand, guardOffset, sideSign, relativeLine, roundTheWicket, COMPUTER_HANDS} from './sides.js';
import {readDelivery} from './shotChoice.js';
import {atPads, hitsPads, stumpsPath, legBefore, edgeCatch, leaveVerdict} from './dismissals.js';
import {playOut, fielderTarget, FIELDER_SPEED, REACTION} from './fieldPlay.js';
import {RUN, ENDS, RunningCall, computerRuns, planRuns, runnerAt, throwArrival} from './running.js';
import {BowlingPlan} from './bowlingPlan.js';
import {InningsLog} from './runMap.js';
import {showBallPath, hideBallPath, showOverCard, hideOverCard, drawRunMap} from './cards.js';
import {movementFor,predictDelivery} from './delivery.js';
import {randomStreams} from './random.js';
import {timingHelp,deliveryTier} from './difficulty.js';
import { shapeContact } from './shotResult.js';
import {BowlerControl, RUNUP_TIME, MIN_HOLD_MS, targetOnPitch, planDelivery, PACES} from './bowlerControl.js';
import {decideSwing} from './aiBatter.js';
import {Match, aiDifficultyFromRuns, AI_PAR_TOTAL, advanceInnings} from './match.js';
import { GameClock } from './clock.js';
const clock = new GameClock();
const progress=loadProgress(localStorage);
let lastResult=null,lastStars=0;
State.challenge=null;

const profiles=new ProfileSelection(localStorage);
State.profile=profiles.active;State.handedness=profiles.active.hand;State.helmetOn=profiles.active.headgear==='helmet';
const { batterGroup, batterCap, canvas, renderer, scene, camera, cameraSystem, stumpsGroup, umpireArmL, umpireArmR, ballMesh, bowlerGroup, bowlerParts, BOWLER_START_Z, BOWLER_CREASE_Z, batMesh, limbs, frontPad, backPad, frontShoe, backShoe, legs, torso, batterHead, batterHelmet, observerBody, sleeveMat, placeLimb, fielderMeshes, teaching, updateDeliveryCue, trailLine, trailPositions, ballShadow, bounceDust, crowdMesh, crowdRest, sightScreen, umpire, headgear, runners, fieldMarks, fielderKit } = createScene({showMessage,startMatch});
let trailIndex=0,bounceTime=-10;

// ===== GAME OBJECTS =====
const bowler = new Bowler();
const batter = new Batter(State.handedness || 'right');
const ball = new Ball();
let match = new Match();
const bowlingControl = new BowlerControl();
let bowlingPace = 'medium';
let bowlingPointer = null;
let previousDelivery = null;
let repeatCount = 0;
State.ball = ball;
let bowlingPlan = new BowlingPlan(), inningsLog = new InningsLog();
let ballStart = {runs: 0, wkts: 0};
let play = null, call = null, throwing = null; // the ball in the field, the runs, the throw
State.guard = ['leg','middle','off'].includes(getSaved(localStorage,'cricfun3d_guard')) ? getSaved(localStorage,'cricfun3d_guard') : 'middle';
State.realPace = false;
const reducedClock = () => call?.asking ? 0.3 : cameraSystem.mode === CameraMode.SIDE && State.phase === Phases.FIELDING ? 0.45 : 1;

// RNG for deterministic deliveries
let streams=randomStreams(1);
function rng() {return streams.delivery();}
function resultRandom() {return streams.result();}

// ===== INPUT =====
function onSwingCommit(data) {
  if (State.phase !== 'flight') return;
  if (!batter.canCommit()) return;
  
  batter.commitSwing(data.direction, data.power, clock.now);
  audio.playWhoosh();
}

function onSwingRefine(direction, power) {
  if (State.phase === 'flight') batter.refineSwing(direction, power);
}

// The view the player chose. The chase camera takes over during a hit, and the
// next ball goes back to this one.
let playerView = profiles.active.view;
function showPlayerView() {
  if(State.isBowling()){cameraSystem.setMode(CameraMode.BOWL);return;}
  cameraSystem.setMode(playerView);
}

function onViewToggle() {
  changeProfile({view:profiles.selected.view===CameraMode.FIRST?CameraMode.CLASSIC:CameraMode.FIRST});
}

const seam=new THREE.Mesh(new THREE.TorusGeometry(0.0365,0.0018,4,28),new THREE.MeshStandardMaterial({color:'#cc3d30'}));ballMesh.add(seam);
const input = new InputManager(canvas, onSwingCommit, onViewToggle, onSwingRefine);

const { startScreen, startBtn, endScreen, endTitle, endStats, againBtn, msgEl, scoreEl, oversEl, ballNumEl, bestEl, wktsEl, reqRateEl, viewToggleBtn, replayBtn, feedbackEl, updateViewButton } = createScreens();

// ===== GAME LOGIC =====

// ===== GAME-CLOCK TIMERS (no gameplay setTimeout) =====
function after(sec, fn) { return clock.after(sec, fn); }
function clearTimers() { clock.clear(); }
function vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch {} }

function startMatch() {
  applyProfile();
  State.resetMatch();
  State.maxBalls=State.challenge?.balls||12;State.maxWickets=3;
  if(State.challenge)State.target=State.challenge.target;
  match = new Match();previousDelivery=null;repeatCount=0;
  bowlingPlan=new BowlingPlan();inningsLog=new InningsLog();play=null;call=null;throwing=null;
  hideOverCard();State.fieldView=false;
  if(State.gameMode==='match') State.target=Infinity;
  bowlingControl.cancel();bowlingPointer=null;
  document.getElementById('inningsOverlay').classList.add('hidden');
  document.getElementById('pauseOverlay').classList.add('hidden');
  const querySeed = new URLSearchParams(location.search).get('seed');
  State.seed = querySeed !== null ? Number(querySeed) >>> 0 : State.challenge?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0];
  streams=randomStreams(State.seed);
  bowler.lastWasBouncer=false;
  clock.clear(); clock.freeze = 0; clock.accumulator = 0;
  loop.resetTime();
  camera.fov = innerHeight > innerWidth ? 62 : 50;
  camera.updateProjectionMatrix();
  cameraSystem.fp.yaw = 0; cameraSystem.fp.pitch = 0;
  startScreen.classList.add('hidden'); endScreen.classList.add('hidden');
  audio.init();
  State.practice.active = State.gameMode === 'practice';
  State.practice.ballsCompleted = 0; State.practice.decisionLog = [];
  State.phase = Phases.GUARD;
  settleSignals();
  if (State.practice.active) startPracticeBall();
  else if (State.gameMode==='match' && !State.reduceMotion) startWalkIn();
  else nextBall();
  cameraSystem.update(0, State, batter, bowler, ball); // the first frame is already at the crease
  loop.start();
}

// Who is facing, and what the field and bowler do about it.
function setTheField() {
  const hand = State.isBowling() ? COMPUTER_HANDS[Math.min(State.wkts, COMPUTER_HANDS.length - 1)] : State.handedness || 'right';
  const newcomer = batter.handedness !== hand;
  batter.setHandedness(hand);
  State.guardX = State.isBowling() ? 0 : guardOffset(State.guard, hand);
  batter.guard = State.guardX;
  fieldForHand(FIELD, hand).forEach((home, i) => { fielderMeshes[i].home = home; fielderMeshes[i].mesh.position.set(home.x, 0, home.z); fielderMeshes[i].mesh.rotation.y = Math.atan2(-home.x, -home.z); });
  const chosen = !State.isBowling() && !State.practice.active;
  bowler.facing(hand, {
    style: chosen ? styleFor(State.seed, Math.floor(State.balls / 6)) : null,
    round: chosen && roundTheWicket(State.seed, State.balls + 1, hand),
  });
  State.bowlerX = bowler.round ? ROUND_THE_WICKET_X : 0;
  umpire.position.x = bowler.round ? 2.6 : -2.6;
  bowlerGroup.position.x = State.bowlerX;
  bowlerGroup.scale.setScalar(STYLES[bowler.style]?.size || 1);
  fielderKit.color.set(State.isBowling() ? '#367e65' : '#c96d49');
  play = null; call = null; throwing = null;
  State.celebrate = false; State.outAt = null; State.how = null; State.closeEnd = null; State.runner = null;
  ballStart = {runs: State.runs, wkts: State.wkts};
  hideBallPath(); runCallEl.classList.add('hidden');
  return newcomer;
}

const WALK_SECONDS = 5;
let walkStart = 0;
function startWalkIn() {
  applyProfile(); clearTimers(); setTheField(); restoreStumps(); batter.reset();
  State.phase = Phases.WALKIN; walkStart = clock.now; State.walkProgress = 0;
  input.enabled = false; ballMesh.visible = false; sightScreen.visible = true;
  document.body.classList.remove('bowling'); document.getElementById('bowlingControls').classList.add('hidden');
  sleeveMat.color.set('#367e65'); bowlerParts.kit.color.set('#c96d49');
  bowler.reset(); updateBowlerVisual();
  cameraSystem.setMode(CameraMode.WALK);
  showMessage('Your innings. Tap to skip the walk.', 2200);
  audio.playCrowd('roar', 0.35);
  after(3.3, () => { showMessage(`Umpire: “${State.guard[0].toUpperCase() + State.guard.slice(1)} stump. Right arm over.”`, 1600); audio.play('clap', {gain: 0.2}); });
  after(3.6, () => audio.play('clap', {gain: 0.2}));
  after(WALK_SECONDS, nextBall);
}

function nextBall() {
  applyProfile();
  clearTimers();
  const newcomer=setTheField();
  State.missAnnounced = false;
  restoreStumps();
  State.resetBall();
  State.wide=false;
  State.trajectory = [];
  State.replaySamples = null;
  replayBtn.classList.add('hidden');
  State.phase = Phases.GUARD;
  input.enabled=!State.isBowling();
  document.body.classList.toggle('bowling',State.isBowling());
  sightScreen.visible=!State.isBowling();
  document.getElementById('bowlingControls').classList.toggle('hidden',!State.isBowling());
  sleeveMat.color.set(State.isBowling()?'#c96d49':'#367e65');
  bowlerParts.kit.color.set(State.isBowling()?'#367e65':'#c96d49');
  showPlayerView();
  ballMesh.visible = false;
  trailLine.geometry.setDrawRange(0, 0);
  trailIndex = 0;

  // Select delivery
  bowler.selectDelivery(State.balls + 1, rng, deliveryTier({challenge:State.challenge,ballNumber:State.balls+1,adaptiveTier:State.gameMode==='chase'?State.stakesTier():0,progress}), State.challenge?null:bowlingPlan.next());
  batter.timingAssist=timingHelp(teaching.misses);

  State.clonked=false;
  // Reset bowler/batter
  bowler.reset();
  batter.reset();

  // Position ball at bowler's hand
  const handPos = bowler.getHandPosition();
  ball.reset(handPos.x, handPos.y, handPos.z, 0, 0, 0);
  ballMesh.position.set(handPos.x, handPos.y, handPos.z);
  ballMesh.visible = true;

  if(State.isBowling()) {prepareBowlingBall();if(newcomer)showMessage(batter.handedness==='left'?'Left-hander facing. Off side is on your right.':'Right-hander facing',1700);return;}
  const bowlerName = STYLES[bowler.style]?.name + (bowler.round ? ' · round the wicket' : '');
  if (State.balls === 0) {
    showMessage(`${bowlerName}. Watch the hand, swipe into the gap.`, 1900);
  } else if (State.balls === 1) {
    showMessage('A smooth swipe stays down. A quick flick goes up.', 1700);
  } else if (State.balls === 2) {
    showMessage('Not sure? Tap to defend, or leave a wide one.', 1700);
  } else if (State.balls === 6 || bowler.round) {
    showMessage(bowlerName, 1400);
  } else {
    msgEl.classList.remove('show');
  }

  after(0.12, () => audio.play('batThick', {gain:0.15}));
  after(0.4, () => audio.play('batThick', {gain:0.15}));
  // Start bowler run-up after guard (game clock)
  after(0.6, () => {
    if (State.phase === Phases.GUARD) {
      State.phase = Phases.RUNUP;
      State.ballStartTime = clock.now;
      bowler.state=BowlerState.RUNUP;bowler.t=0;
    }
  });
}

// Keep the drawn release hand offset available while the ball enters its simulated path.
const releaseOffset = new THREE.Vector3();
function placeBallMesh() {
  ballMesh.position.copy(ball.pos);
  if (State.phase === Phases.FLIGHT) {
    const left = 1 - (clock.now - State.releaseTime) / 0.25;
    if (left > 0) ballMesh.position.addScaledVector(releaseOffset, left);
  }
}

function releaseBall() {
  // Use synchronized release data: position from hand bone + velocity
  const release = bowler.getReleaseData();
  const handPos = release.position;
  const vel = release.velocity;

  ball.reset(handPos.x, handPos.y, handPos.z, vel.x, vel.y, vel.z);
  ball.bowled = true;
  Object.assign(ball,movementFor(bowler.deliveryType));
  const prediction=predictDelivery(handPos,vel,bowler.deliveryType,batter.handedness);
  State.deliveryWide=prediction.wide;State.pitchX=prediction.pitch?.x??null;
  // From here on a swipe means a cricket shot against this particular ball.
  batter.face(readDelivery({type:bowler.deliveryType,pitch:prediction.pitch?.z??1,at:prediction.at,hand:batter.handedness,guard:batter.guard}));
  ballMesh.position.set(handPos.x, handPos.y, handPos.z);
  ballMesh.visible = true;

  State.phase = Phases.FLIGHT;
  State.releaseTime = clock.now;
  State.ballStartTime = State.releaseTime;
  State.trajectory = [{ x: ball.pos.x, y: ball.pos.y, z: ball.pos.z }];
  bowlerParts.hand.getWorldPosition(releaseOffset).sub(ball.pos);
  if(batter.state!==BatterState.BACKLIFT)batter.startBacklift(State.releaseTime);
  else {batter.releaseTime=State.releaseTime;batter.releaseAge=0;}
  if(State.isBowling()) {
    batter.timingAssist=0;
    const paceChanged=previousDelivery && Math.abs(previousDelivery.pace-bowler.pace)>4;
    repeatCount=previousDelivery?.type===bowler.deliveryType?repeatCount+1:0;
    const choice=decideSwing({deliveryType:bowler.deliveryType,line:relativeLine(prediction.at.x,batter.handedness),onStumps:Math.abs(prediction.at.x)<0.15,repeats:repeatCount,paceChanged,speed:bowler.pace},aiDifficultyFromRuns(match.playerBatRuns,AI_PAR_TOTAL),resultRandom,Math.min(1,(State.target-State.runs)/(State.maxBalls-State.balls)/6));
    previousDelivery={type:bowler.deliveryType,pace:bowler.pace};
    if(choice.swing && !prediction.wide) after(Math.max(0,prediction.time-0.12+choice.timingErrorMs/1000),()=>{
      if(State.phase===Phases.FLIGHT)batter.commitSwing({x:choice.direction.x*sideSign(batter.handedness),y:choice.direction.y},choice.power,clock.now);
    });
  }

  // Highlight ball at release
  ballMesh.material.emissive.setHex(0xffff00);
  ballMesh.material.emissiveIntensity = 1;
  after(0.08, () => { ballMesh.material.emissiveIntensity = 0; });
}

function updateBall(dt) {
  const before = { ...ball.pos };
  const wasBounced=ball.bouncedSinceHit;
  stepBall(ball, dt);
  if(!wasBounced && ball.bouncedSinceHit) {
    audio.playBounce(ball.pos);bounceTime=clock.now;
    bounceDust.position.set(ball.pos.x,0.025,ball.pos.z);
  }
  if (State.hitInfo?.quality === 'sweet') addTrailPoint(ball.pos);
  placeBallMesh();

  // Record trajectory for replay
  if (State.trajectory && State.trajectory.length < 600) {
    State.trajectory.push({ x: ball.pos.x, y: ball.pos.y, z: ball.pos.z });
  }

  // Bounce sound
  if (ball.pos.y <= ball.radius + 0.01 && ball.vel.y > -0.5 && ball.vel.y < 0.5 && !ball.bouncedSinceHit) {
    audio.playBounce({ x: ball.pos.x, y: ball.pos.y, z: ball.pos.z });
  }

  if (State.phase === Phases.FLIGHT) {
    // A late swing is still coming down as the ball arrives. Its timing is already
    // known, so grade it now, before the ball is called bowled or past the bat.
    if (ball.pos.z >= -0.1 && batter.isSwinging()) {
      batter.updateContact(ball.pos, idealContactTime());
      resolveContact();
      if (State.phase !== Phases.FLIGHT) return;
    }
    if(State.deliveryWide && ball.pos.z>0.1) {onWide();return;}
    readyToLeave();
    // The pads are just in front of the stumps
    const pads = State.deliveryWide ? null : atPads(before, ball.pos);
    if (pads && hitsPads(pads, batter.handedness, batter.guard)) { Object.assign(ball.pos, pads); onPads(); return; }
    // Stumps hit (bowled)
    if (hitsStumps(before, ball.pos, ball.radius)) {
      onBowled();
      return;
    }
    // Past the bat without contact -> keeper takes it
    if (ball.pos.z > 0.3) {
      // Swung and missed (committed to a shot) vs. left it alone
      if (batter.isSwinging() || batter.state === BatterState.FOLLOWTHROUGH) {
        onBeaten();
      } else {
        onDotBall(batter.evade ? 'Good eyes' : leaveVerdict(ball.pos, stumpsPath(ball), batter.handedness));
      }
    }
  }
}

// No swipe is a decision too: lift the bat away, or get the head out of the way.
function readyToLeave() {
  if (batter.state !== BatterState.BACKLIFT || !batter.delivery) return;
  const left = timeToBat(ball), d = batter.delivery;
  if (d.headHigh && Math.abs(d.line) < 0.55) {
    if (!batter.evade && left < (State.helmetOn ? 0.24 : 0.34)) {
      batter.evade = true;
      if (!State.isBowling()) after(0.3, () => audio.playInside('breath', State.helmetOn ? 0.35 : 0.55, State.reduceMotion ? 1 : 1.5));
    }
    if (left < 0 && batter.evade && !State.clonked && State.helmetOn && Math.abs(d.line) < 0.12) { State.clonked = true; audio.play('clonk', {gain: 0.5}); }
  } else if (left < 0.05) batter.left = true;
}

// Follows a hit ball to its end, which was worked out the moment it left the bat.
function updatePlay() {
  if (!play || ![Phases.CONTACT, Phases.CHASE, Phases.FIELDING].includes(State.phase)) return;
  const t = clock.now - State.contactAt;
  if (play.kind !== 'fielded') {
    if (t < play.time) return;
    if (play.kind === 'edge') { fielderMeshes[play.by].mesh.position.set(ball.pos.x, 0, fielderMeshes[play.by].mesh.position.z); onCaught(play.name === 'keeper' ? 'Caught behind' : 'Caught at slip'); }
    else if (play.kind === 'caught') onCaught();
    else onBoundary(play.kind === 'six' ? 6 : 4);
    return;
  }
  call.update(t);
  if (State.phase !== Phases.FIELDING && t >= play.time) {
    State.phase = Phases.FIELDING;
    ball.vel = {x: 0, y: 0, z: 0};
    const run = Math.max(1, call.attempted);
    throwing = {from: {x: play.spot.x, y: 1.4, z: play.spot.z}, to: {x: 0, y: 0.7, z: run % 2 ? ENDS.bowler : ENDS.striker}, start: State.contactAt + play.time + RUN.gather, end: State.contactAt + throwArrival(play.time, play.spot, run), fielder: fielderMeshes[play.by]};
  }
  showRunCall();
  if (!call.settled() || State.phase !== Phases.FIELDING) return;
  const result = call.result(State.target - State.runs);
  // A close finish is watched from side-on.
  if (result.close && !State.isBowling() && t > result.time - 0.55 && cameraSystem.mode !== CameraMode.SIDE) {
    State.closeEnd = call.attempted % 2 ? ENDS.bowler : ENDS.striker;
    cameraSystem.setMode(CameraMode.SIDE);
  }
  if (t < result.time) return;
  if (result.runOut) onRunOut(result.runs); else onRuns(result.runs);
}

const runCallEl = document.getElementById('runCall');
function showRunCall() {
  const run = call?.asking;
  runCallEl.classList.toggle('hidden', !run);
  if (!run) return;
  document.getElementById('runGo').textContent = `Run ${run}`;
  document.getElementById('partnerSign').textContent = {yes: 'Partner: “Yes!”', wait: 'Partner: “Wait…”', no: 'Partner: “No!”'}[call.sign(run)];
}
for (const [id, go] of [['runGo', true], ['runStay', false]]) document.getElementById(id).addEventListener('pointerdown', e => {
  e.preventDefault(); e.stopPropagation();
  if (State.phase === Phases.PAUSED || !call?.asking) return;
  call.answer(go); showRunCall();
});

// Draws the pair while they run, and tells the camera where the player is.
let lastStride = 0;
const RUN_LANE = 1.15;
function updateRunners() {
  const live = play && [Phases.CONTACT, Phases.CHASE, Phases.FIELDING, Phases.RESULT].includes(State.phase);
  const attempted = !live || play.kind === 'edge' || play.kind === 'caught' ? 0 : call ? call.attempted : 1;
  const t = live ? Math.min(clock.now - State.contactAt, play.endAt ?? Infinity) : 0;
  const now = runnerAt(t, attempted), odd = now.run % 2 === 1, m = sideSign(batter.handedness);
  const along = attempted ? (odd ? now.progress : 1 - now.progress) : 0;
  const me = ENDS.striker + (ENDS.bowler - ENDS.striker) * along, partner = ENDS.striker + ENDS.bowler - me;
  const moving = attempted > 0 && t > RUN.start && now.progress < 1;
  const observing = ![CameraMode.FIRST, CameraMode.CLASSIC, CameraMode.WALK].includes(cameraSystem.mode);
  const striking = attempted > 0 && t > RUN.start;
  const place = (r, z, x, towards) => {
    r.mesh.position.set(x, 0, z); r.mesh.rotation.y = towards > 0 ? 0 : Math.PI;
    const swing = moving ? Math.sin(clock.now * 13) * 0.8 : 0;
    for (const l of r.limbs) { l.leg.rotation.x = swing * l.side; l.arm.rotation.x = -swing * l.side; }
  };
  const lane = bowler.round ? 1 : -1;
  place(runners[0], me, RUN_LANE * m, odd ? -1 : 1);
  place(runners[1], partner - (attempted ? 0 : State.phase === Phases.FLIGHT ? -0.7 : 0), attempted ? -RUN_LANE * m : -1.35 * lane, odd || !attempted ? 1 : -1);
  runners[0].mesh.visible = striking && observing && cameraSystem.mode !== CameraMode.RUN;
  runners[1].mesh.visible = State.phase !== Phases.WALKIN;
  batterGroup.visible = !striking || !observing;
  State.runner = {x: RUN_LANE * m, z: me, to: odd ? ENDS.bowler : ENDS.striker, moving, steps: clock.now * 3.6};
  if (moving && !State.isBowling()) { const step = Math.floor(clock.now * 3.6); if (step !== lastStride) { lastStride = step; audio.playFootsteps(1.1); if (step % 5 === 0) audio.playInside('breath', State.helmetOn ? 0.4 : 0.25, 1.6); } }
}

// When the ball reaches the bat, worked out from where it is now.
function idealContactTime() {
  return clock.now + timeToBat(ball);
}

function checkContact(dt) {
  batter.update(dt, ball.pos, idealContactTime());
  resolveContact();
}

function resolveContact() {
  const batFace = batter.takeContact();
  if (batFace) {
    // Swing but way off the ball -> miss (ball carries on to the keeper)
    if (batFace.quality === 'miss' || State.deliveryWide) {
      if (!State.missAnnounced) {
        State.missAnnounced = true;
        showTimingFeedback(batFace.timingError, 'miss');
        if(!State.isBowling() && bowler.deliveryType==='slower' && batFace.timingError<0)feedbackEl.textContent='EARLY ON THE SLOWER BALL';
        if(State.deliveryWide)feedbackEl.textContent='Out of reach';
      }
      return;
    }
    State.missAnnounced = false;

    // Contact occurred!
    State.phase = Phases.CONTACT;
    const shaped = shapeContact(batFace,bowler.deliveryType,resultRandom());
    State.hitInfo = shaped;
    State.lastReason = shaped.reason;

    // Calculate ball exit velocity
    ball.vel = exitVelocity(shaped, ball.vel);
    ball.bowled = false;
    ball.bouncedSinceHit = false;

    // Work out the whole of this ball now, then show it happening.
    State.contactAt = clock.now;
    const homes = fielderMeshes.map(f => ({name: f.home.name, x: f.mesh.position.x, z: f.mesh.position.z}));
    const nick = shaped.edge && edgeCatch(ball, homes.filter(f => f.name === 'keeper' || f.name === 'slip'));
    play = nick ? {kind: 'edge', time: nick.time, name: nick.by, by: homes.findIndex(f => f.name === nick.by), chasing: [], landing: {x: 0, z: 3}} : playOut(ball, homes);
    call = null;
    if (play.kind === 'fielded') {
      const pressure = Math.min(1, (State.target - State.runs) / Math.max(1, State.maxBalls - State.balls) / 6) || 0;
      call = State.isBowling() ? new RunningCall(play, {mode: 'auto', runs: computerRuns(planRuns(play), resultRandom, pressure)})
        : new RunningCall(play, {mode: profiles.active.running});
    }
    if(!State.isBowling() && State.gameMode!=='practice') {
      progress.longestHit=Math.max(progress.longestHit,Math.hypot(play.landing.x,play.landing.z));saveProgress(localStorage,progress);
    }

    // Play sound
    audio.playBatHit(shaped.edge ? 'edge' : batFace.quality, ball.pos);

    // Hit stop
    if (batFace.quality === 'sweet') {
      clock.freeze = 0.06;
      // Add trail
      addTrailPoint(ball.pos);
    }

    // Show timing feedback
    showTimingFeedback(batFace.timingError, batFace.quality);
    feedbackEl.textContent = !State.isBowling() && shaped.choice && batFace.quality === 'sweet' && !shaped.edge ? `${shaped.choice.name} · ${shaped.reason}` : contactCaption(shaped,State.isBowling());

    // Haptics
    if (!State.isBowling() && batFace.quality === 'sweet') vibrate(25);
    else if (!State.isBowling() && batFace.quality === 'good') vibrate(12);

    // Camera to chase after follow-through (game clock)
    after(0.7, () => {
      if (State.phase !== Phases.CONTACT) return;
      cameraSystem.setMode(CameraMode.CHASE);
      State.phase = Phases.CHASE;
      State.chaseStart = clock.now;
    });
    // Once the runners are away, look up the pitch with them.
    if (call && !State.isBowling()) after(1.25, () => {
      if (State.phase === Phases.CHASE && !State.reduceMotion && (call.attempted || call.candidate())) cameraSystem.setMode(CameraMode.RUN);
    });
  }
}

// Practice mode: determine if shot choice was correct for the delivery
function logPracticeDecision(outcome) {
  if (!State.practice.active || !State.practice.currentDelivery || !batter) return;
  const delivery = State.practice.currentDelivery.type;
  const shot = batter.shotType;
  const quality = batter.contactQuality;
  const correct = batter.choice ? quality !== 'miss' && batter.choice.fit >= 0.6 : isPracticeSuccess(shot, delivery, quality);
  State.practice.decisionLog.push({
    ball: State.practice.ballsCompleted,
    delivery,
    shot: batter.choice?.name || 'left alone',
    timingError: batter.timingError,
    quality,
    outcome,
    correct,
  });
}

// ===== UMPIRE SIGNALS =====
let umpireTimer = null;
function umpireSignal(type) {
  if (!umpireArmL || !umpireArmR) return;
  const armL = umpireArmL, armR = umpireArmR;
  armL.position.set(-0.24, 1.14, 0); armL.rotation.set(0, 0, -0.12);
  armR.position.set(0.24, 1.14, 0);  armR.rotation.set(0, 0, 0.12);
  if (type === 'six') {
    armL.position.y = 2.0; armR.position.y = 2.0;
    armL.rotation.z = 0; armR.rotation.z = 0;
  } else if (type === 'four') {
    armR.rotation.z = -1.55; armR.position.set(0.45, 1.45, 0);
  } else if (type === 'out') {
    armR.position.y = 2.0; armR.rotation.z = -0.05;
  } else if (type === 'dot') {
    armL.position.set(-0.42, 1.45, 0); armL.rotation.z = 1.25;
  }
  if (umpireTimer) clock.cancel(umpireTimer);
  umpireTimer = after(1.7, () => {
    armL.position.set(-0.24, 1.14, 0); armL.rotation.set(0, 0, -0.12);
    armR.position.set(0.24, 1.14, 0);  armR.rotation.set(0, 0, 0.12);
  });
}

// ===== REPLAY =====
let replayT = 0, replayPrevMode = null;
function offerReplay() {
  if (State.trajectory && State.trajectory.length > 6) {
    State.replaySamples = State.trajectory.slice();
    replayBtn.classList.remove('hidden');
  } else {
    State.replaySamples = null;
    replayBtn.classList.add('hidden');
  }
}
function startReplay() {
  if (!State.replaySamples || State.replaySamples.length < 4) return;
  clearTimers();
  replayT = 0;
  replayPrevMode = cameraSystem.mode;
  ballMesh.visible = true;
  ballMesh.material.emissiveIntensity = 0;
  replayBtn.classList.add('hidden');
  State.phase = 'replay';
}
function updateReplay(dt) {
  replayT += dt;
  const s = State.replaySamples;
  const i = Math.min(s.length - 1, Math.floor(replayT * 120));
  const p0 = s[i];
  ballMesh.position.set(p0.x, p0.y, p0.z);
  const p1 = s[Math.min(s.length - 1, i + 10)];
  let dx = p1.x - p0.x, dz = p1.z - p0.z;
  const dl = Math.hypot(dx, dz) || 1;
  dx /= dl; dz /= dl;
  // side-on, slightly ahead of the ball
  camera.position.set(p0.x - dz * 8 + dx * 2, Math.max(1.6, p0.y + 2.0), p0.z + dx * 8 + dz * 2);
  camera.lookAt(p0.x, Math.max(0.4, p0.y), p0.z);
  if (i >= s.length - 1 || replayT > 3.2) endReplay();
}
function endReplay() {
  ballMesh.visible = false;
  State.phase = Phases.RESULT;
  cameraSystem.setMode(replayPrevMode || CameraMode.FIRST);
  after(0.7, checkOver);
}

// ===== OUTCOMES =====
function afterOutcome(sec) {
  runCallEl.classList.add('hidden');
  if (play && play.endAt === undefined) play.endAt = clock.now - State.contactAt;
  const wicket = State.wkts > ballStart.wkts;
  State.celebrate = wicket; if (wicket) { State.outAt = clock.now; sec += 0.5; }
  after(sec, () => { replayBtn.classList.add('hidden'); checkOver(); });
}

function onBoundary(runs) {
  State.phase = Phases.RESULT;
  clearTimers();
  State.addRuns(runs);
  if(!State.isBowling() && State.gameMode!=='practice') {
    if(runs===4)progress.fours++;if(runs===6)progress.sixes++;
    saveProgress(localStorage,progress);
  }
  logPracticeDecision(runs >= 4 ? 'boundary' : 'dot');
  if (runs === 6) {
    showMessage('SIX!', 1600);
    audio.playCrowd(crowdReaction(State.isBowling(),{runs:6}), 1);
    umpireSignal('six');
    vibrate(35);
  } else {
    showMessage('FOUR!', 1600);
    audio.playCrowd(crowdReaction(State.isBowling(),{runs:4}), 0.65);
    umpireSignal('four');
    vibrate(25);
  }
  offerReplay();
  afterOutcome(1.4);
}

function onBowled() {
  State.phase = Phases.RESULT;
  clearTimers();
  State.addWicket();
  State.how='bowled';
  logPracticeDecision('bowled');
  showMessage('BOWLED!', 1600);
  audio.playStumps(ball.pos);
  after(0.35,()=>audio.playCrowd(crowdReaction(State.isBowling(),{wicket:true}), 0.8));
  umpireSignal('out');
  vibrate(30);
  resetStumps();
  offerReplay();
  afterOutcome(1.4);
}

function onCaught(how) {
  State.phase = Phases.RESULT;
  clearTimers();
  State.addWicket();
  State.how='caught';
  logPracticeDecision('caught');
  showMessage(typeof how==='string'?how.toUpperCase()+'!':'CAUGHT!', 1600);
  after(0.35,()=>audio.playCrowd(crowdReaction(State.isBowling(),{wicket:true}), 0.8));
  umpireSignal('out');
  vibrate(30);
  offerReplay();
  afterOutcome(1.4);
}

function onRuns(runs) {
  State.phase = Phases.RESULT;
  clearTimers();
  State.addRuns(runs);
  logPracticeDecision(runs + ' run' + (runs > 1 ? 's' : ''));
  showMessage(runs === 0 ? 'DOT BALL' : runs === 1 ? '1 RUN' : runs + ' RUNS', 1200);
  audio.playCrowd(crowdReaction(State.isBowling(),{runs}), 0.25);
  afterOutcome(1.4);
}

function onDotBall(text) {
  if (State.phase === Phases.RESULT) return;
  State.phase = Phases.RESULT;
  clearTimers();
  logPracticeDecision('dot');
  showMessage(text || 'DOT BALL', 1100);
  if (/^Well|^Good/.test(text || '')) audio.play('clap', {gain: 0.18});
  afterOutcome(1.4);
}

function onBeaten() {
  if (State.phase === Phases.RESULT) return;
  State.phase = Phases.RESULT;
  clearTimers();
  logPracticeDecision('beaten');
  showMessage('BEATEN!', 1100);
  audio.play('batEdge', { gain: 0.25 }); // sharp tick-like "swish past" cue, quieter than an edge
  audio.playCrowd('groan', 0.3);
  vibrate(8);
  afterOutcome(1.4);
}

function onWide() {
  State.phase=Phases.RESULT;clearTimers();State.wide=true;State.addRuns(1);showMessage('WIDE · bowl again',1400);afterOutcome(2);
}

function onRunOut(completed) {
  State.phase = Phases.RESULT;
  clearTimers();
  State.addRuns(completed);
  State.addWicket();
  State.how='run out';
  logPracticeDecision('run out');
  showMessage(completed ? `RUN OUT! ${completed} completed` : 'RUN OUT!', 1700);
  audio.playStumps({x:0,y:0,z:State.closeEnd ?? 0});
  after(0.35,()=>audio.playCrowd(crowdReaction(State.isBowling(),{wicket:true}), 0.8));
  umpireSignal('out');
  vibrate(30);
  if (call.attempted % 2 === 0) resetStumps();
  afterOutcome(1.6);
}

// Hit on the pads. The fielders ask, then the umpire decides.
function onPads() {
  clearTimers();
  const offered = batter.commitTime > State.releaseTime - 1e-6 && batter.strokeAge >= 0;
  const path = stumpsPath(ball), impact = {x: ball.pos.x, y: ball.pos.y};
  const verdict = legBefore({pitchX: State.pitchX, impactX: impact.x, hitting: path.hits, over: Math.abs(path.x) < 0.17, shotOffered: offered, hand: batter.handedness});
  State.phase = Phases.APPEAL;
  audio.play('batThick', {gain: 0.5});
  ball.vel = {x: ball.vel.x * 0.1, y: 0, z: 0};
  // Nobody shouts for a ball that is clearly missing.
  const close = path.hits || Math.abs(path.x) < 0.32;
  if (close) { State.celebrate = true; showMessage('HOWZAT?', 1000); audio.playCrowd('roar', 0.5); }
  after(close ? 1 : 0.2, () => {
    State.phase = Phases.RESULT;
    if (close) showBallPath({impact, path, out: verdict.out, reason: verdict.reason});
    if (verdict.out) {
      State.addWicket(); State.how='lbw';
      logPracticeDecision('leg before');
      showMessage('OUT! LEG BEFORE', 1700);
      after(0.3,()=>audio.playCrowd(crowdReaction(State.isBowling(),{wicket:true}), 0.8));
      umpireSignal('out'); vibrate(30);
      offerReplay();
    } else {
      logPracticeDecision('hit the pads');
      showMessage(close ? 'NOT OUT' : 'Off the pads', 1300);
      umpireSignal('dot');
    }
    afterOutcome(1.7);
  });
}

// Keeps the story of your innings for the over card and the end screen.
function logBall() {
  if (State.isBowling() || State.gameMode === 'practice') return;
  const face = State.hitInfo, choice = face?.choice ?? batter.choice;
  inningsLog.add({runs: State.runs - ballStart.runs, wicket: State.wkts > ballStart.wkts, how: State.how, wide: State.wide, hand: batter.handedness,
    shot: face ? choice?.name || 'Shot' : null, x: play?.spot?.x ?? play?.landing?.x ?? 0, z: play?.spot?.z ?? play?.landing?.z ?? 0,
    quality: face?.quality ?? (batter.strokeAge >= 0 ? 'miss' : null), timingError: batter.timingError, tooFull: choice?.tooFull, awkward: choice?.awkward});
  if (!State.wide) bowlingPlan.saw({length: bowler.length, choice});
}
// Timed clean-up is cancelled when a ball ends, so tidy the label and signal here.
function settleSignals() {
  feedbackEl.classList.remove('show');hideBallPath();
  umpireArmL.position.set(-0.24, 1.14, 0); umpireArmL.rotation.set(0, 0, -0.12);
  umpireArmR.position.set(0.24, 1.14, 0);  umpireArmR.rotation.set(0, 0, 0.12);
}
function checkOver() {
  settleSignals();logBall();
  if(!State.isBowling()) recordTiming(teaching,State.hitInfo?.quality);
  saveValue(localStorage,'cricfun3d_teaching',JSON.stringify(teaching));
  if (State.gameMode === 'practice') { startPracticeBall(); return; }
  const transition=advanceInnings(State,match);State.balls=transition.balls;
  if(!State.wide) State.deliveryIndex++;
  if(transition.kind!=='next'&&!(State.gameMode==='match'&&!State.isBowling()))drawRunMap(inningsLog);
  if (transition.kind!=='next') {
    State.phase = Phases.OVER;
    if(State.gameMode==='match') {
      if(!State.isBowling()) {
        State.phase='innings';
        document.getElementById('inningsStats').textContent=`You made ${State.runs}/${State.wkts}. Defend ${match.target-1}; the computer needs ${match.target} off 12.`;
        document.getElementById('inningsOverlay').classList.remove('hidden');
        return;
      }
      const summary=transition.summary;
      endTitle.textContent=summary.tied?'MATCH TIED':summary.won?'YOU WIN!':'YOU LOSE';
      endStats.classList.add('result-grid');
      endStats.innerHTML=`<div class="innings-card"><span>YOU</span><strong>${summary.playerBatRuns}/${summary.playerBatWkts}</strong></div><div class="innings-card"><span>COMPUTER</span><strong>${summary.aiBatRuns}/${summary.aiBatWkts}</strong></div><p class="result-margin">${summary.margin}</p>`;
      document.getElementById('bowlingControls').classList.add('hidden');bowlingMarker.visible=false;
      recordCompleted({won:summary.won,tied:summary.tied,runs:match.playerBatRuns,wickets:match.playerBatWkts,ballsUsed:12,maxBalls:12});
      endScreen.classList.remove('hidden');audio.playCrowd(summary.won?'roar':'groan',1);return;
    }
    const won = transition.won;
    endTitle.textContent = won ? 'YOU WIN!' : 'INNINGS OVER';
    endStats.classList.remove('result-grid');
    endStats.innerHTML = `
      <div>Runs: ${State.runs} / ${State.target}</div>
      <div>Balls: ${State.balls} / ${State.maxBalls}</div>
      <div>Wickets: ${State.wkts} / ${State.maxWickets}</div>
      <div>Best: ${State.best}</div>
    `;
    recordCompleted({won,runs:State.runs,wickets:State.wkts,ballsUsed:State.balls,maxBalls:State.maxBalls});
    endScreen.classList.remove('hidden');
    audio.playCrowd(won ? 'roar' : 'groan', 1);
  } else if (State.balls === 6 && !State.wide && !State.isBowling()) {
    State.phase = Phases.OVERCARD;
    showOverCard({runs: State.runs, wickets: State.wkts, partnership: inningsLog.partnership(), fact: inningsLog.fact(State.handedness)});
    after(2.6, endOverCard);
  } else {
    nextBall();
  }
}
function endOverCard() { hideOverCard(); clearTimers(); nextBall(); }

function resetStumps() {State.stumpHitAt=clock.now;}

const stumpRest = stumpsGroup.children.map(p => ({position:p.position.clone(), rotation:p.rotation.clone()}));
function restoreStumps() { State.stumpHitAt=null;stumpsGroup.children.forEach((p,i) => {p.position.copy(stumpRest[i].position);p.rotation.copy(stumpRest[i].rotation);}); }
let messageTimer = null;
function showMessage(text, duration) {
  msgEl.textContent = text;
  msgEl.dataset.celebrate=String(/^(SIX|FOUR|BOWLED|CAUGHT|RUN OUT|OUT|HOWZAT)/.test(text));
  msgEl.classList.add('show');
  clock.cancel(messageTimer);
  if (duration) messageTimer = after(duration / 1000, () => msgEl.classList.remove('show'));
}

let feedbackTimer = null;
function showTimingFeedback(errorMs, quality) {
  const colors = { sweet: '#ffd700', good: '#2aff8b', ok: '#ffb703', miss: '#ff7a7a' };
  const side = errorMs < 0 ? 'EARLY' : 'LATE';
  feedbackEl.textContent = { sweet: 'PERFECT', good: `GOOD · a bit ${side.toLowerCase()}`, ok: side, miss: `TOO ${side}` }[quality];
  feedbackEl.style.color = colors[quality];
  feedbackEl.classList.add('show');
  clock.cancel(feedbackTimer);
  feedbackTimer = after(1.1, () => feedbackEl.classList.remove('show'));
}

function updateRequiredRate() {
  if(State.gameMode==='match' && !State.isBowling()){reqRateEl.textContent='SET A TOTAL · 12 BALLS';return;}
  if(State.isBowling()){reqRateEl.textContent=`THEY NEED ${Math.max(0,State.target-State.runs)} FROM ${Math.max(0,State.maxBalls-State.balls)}`;return;}
  if (State.gameMode !== 'chase') { reqRateEl.textContent = ''; return; }
  const rr = State.requiredRate();
  const ballsLeft = State.maxBalls - State.balls;

  if (rr === null) {
    reqRateEl.textContent = '';
  } else if (ballsLeft <= 2 && ballsLeft > 0) {
    const runsNeeded = Math.max(0, State.target - State.runs);
    reqRateEl.textContent = `NEED ${runsNeeded} OFF ${ballsLeft}`;
    reqRateEl.style.color = '#edb391';
    reqRateEl.style.fontSize = '13px';
  } else {
    reqRateEl.textContent = `${Math.max(0,State.target-State.runs)} TO WIN · ${ballsLeft} BALLS`;
    reqRateEl.style.color = '#e8c98e';
    reqRateEl.style.fontSize = '11px';
  }


}

function updateUI() {
  scoreEl.textContent = `${State.runs}/${State.wkts}`;
  oversEl.textContent = `OVERS ${Math.floor(State.balls / 6)}.${State.balls % 6}`;
  ballNumEl.textContent = Math.max(0,State.maxBalls-State.balls);
  updateRequiredRate();
  bestEl.textContent = `BEST ${State.best}`;
  wktsEl.textContent = `${Math.max(0,State.maxWickets-State.wkts)} WICKETS`;
  if(State.gameMode==='practice') {
    scoreEl.textContent=`${State.practice.ballsCompleted}/10`;oversEl.textContent='SHOT PRACTICE';
    ballNumEl.textContent=Math.max(0,11-State.practice.ballsCompleted);wktsEl.textContent='NO PRESSURE';
    reqRateEl.textContent='WATCH · CHOOSE · PLAY';
  }

}

const figureParts={batterGroup,batMesh,limbs,frontPad,backPad,frontShoe,backShoe,legs,torso,batterHead,batterHelmet,batterCap,observerBody,placeLimb};
const ownEye=new THREE.Object3D();
function figureHeadgear() {return State.isBowling()?'helmet':profiles.active.headgear;}
function updateBatterVisual() {
 const pose=batPose(batter,ball.pos,CFG.contactZ,{reduceMotion:State.reduceMotion,seed:State.seed,phase:State.phase,length:bowler.length,headgear:figureHeadgear()});State.pose=pose;
 batterGroup.position.x=batter.guard||0;ownEye.position.copy(camera.position);ownEye.position.x-=batterGroup.position.x;ownEye.quaternion.copy(camera.quaternion);
 poseFigure(figureParts,pose,{firstPerson:cameraSystem.mode===CameraMode.FIRST,eye:ownEye,headgear:figureHeadgear(),shot:batter.shotType});
}

let lastFootstep=-1;
function updateBowlerVisual() {
  const p = bowlerParts;
  const t = bowler.t;
  let run = 1, stride = 0, amount = 0, arm = 0, lean = 0;
  const waiting = State.phase === Phases.GUARD || State.phase === Phases.RUNUP;
  switch (bowler.state) {
    case BowlerState.MARK:
      run = waiting ? 0 : 1;
      break;
    case BowlerState.RUNUP:
      run = Math.min(1, t / bowler.getRunupDuration());
      stride = run * Math.PI * (bowler.getRunupDuration()<1.5?4:7);
      amount = 0.75;
      lean = 0.15;
      break;
    case BowlerState.GATHER: // front foot out, bowling arm coming up from behind
      stride = Math.PI / 2; amount = 0.6;
      arm = 0.8 * Math.PI * Math.min(1,t / 0.25);
      break;
    case BowlerState.RELEASE: // over the top
      stride = Math.PI / 2; amount = 0.6;
      arm = Math.PI * (0.8 + 0.5 * (t / 0.15));
      lean = 0.2;
      break;
    case BowlerState.FOLLOWTHROUGH:
      amount = 0.6 * (1 - t / 0.8); stride = Math.PI / 2;
      arm = Math.PI * (1.3 + 0.7 * Math.min(1, t / 0.4));
      lean = 0.5 * (1 - t / 0.8);
      break;
  }
  bowlerGroup.position.z = BOWLER_START_Z + (BOWLER_CREASE_Z - BOWLER_START_Z) * run;
  State.bowlerZ=bowlerGroup.position.z;
  const swing = Math.sin(stride) * amount;
  p.torso.rotation.x = lean;
  p.legL.rotation.x = -swing;
  p.legR.rotation.x = swing;
  p.shinL.rotation.x = Math.max(0, swing) * 0.4 + Math.max(0, -swing) * 1.2;
  p.shinR.rotation.x = Math.max(0, -swing) * 0.4 + Math.max(0, swing) * 1.2;
  const running = bowler.state === BowlerState.RUNUP;
  if(running){const foot=Math.floor(run*(bowler.getRunupDuration()<1.5?4:7));if(foot!==lastFootstep){lastFootstep=foot;audio.playFootsteps(0.9+run*0.2);}}
  else lastFootstep=-1;
  p.armR.rotation.x = running ? -swing : arm;
  p.armL.rotation.x = running ? swing : -Math.sin(Math.min(arm, Math.PI)) * 1.5;
  // The honest clue to a slower ball: the wrist and forearm drag behind.
  p.foreR.rotation.x = running ? -1.2 : bowler.deliveryType === 'slower' && bowler.state === BowlerState.RELEASE ? -0.45 : 0;
  p.foreL.rotation.x = running ? -1.2 : -0.2;

  // The ball sits in the bowling hand until it is released
  if (waiting) {
    bowlerGroup.updateMatrixWorld(true);
    p.hand.getWorldPosition(ballMesh.position);
  }
}

function updateFielders(dt) {
  const t = clock.now - State.contactAt;
  const live = play && [Phases.CONTACT, Phases.CHASE].includes(State.phase);
  fielderMeshes.forEach((f, i) => {
    const at = f.mesh.position, chasing = live && play.chasing.includes(i) && t > REACTION;
    const goal = chasing ? fielderTarget(ball, play.landing) : at;
    const before = {x: at.x, z: at.z};
    if (chasing) { const next = moveTowards(before, goal, FIELDER_SPEED, dt); at.x = next.x; at.z = next.z; }
    const moved = Math.hypot(at.x - before.x, at.z - before.z) > 0.01;
    if (moved) f.mesh.rotation.y = Math.atan2(at.x - before.x, at.z - before.z);
    const gathering = State.phase === Phases.FIELDING && throwing?.fielder === f;
    const throwT = gathering ? Math.max(0, Math.min(1, (clock.now - throwing.start + 0.2) / 0.3)) : 0;
    for (const limb of f.limbs) {
      const swing = moved ? Math.sin(clock.now * 12) * 0.65 * limb.side : 0;
      limb.leg.rotation.x = swing;
      limb.arm.rotation.x = State.celebrate ? -2.9 : gathering && limb.side === 1 ? -Math.PI * throwT : -swing;
    }
    f.mesh.rotation.x = gathering && !throwT ? 0.5 : 0;
  });
}

function addTrailPoint(pos) {
  if (trailIndex >= 50) { trailPositions.copyWithin(0, 3); trailIndex = 49; }
  trailPositions[trailIndex * 3] = pos.x;
  trailPositions[trailIndex * 3 + 1] = pos.y;
  trailPositions[trailIndex * 3 + 2] = pos.z;
  trailIndex++;
  trailLine.geometry.setDrawRange(0, trailIndex);
  trailLine.geometry.attributes.position.needsUpdate = true;
}

// ===== MAIN LOOP =====
const previousBall = { ...ball.pos };
function simulate(dt) {
  Object.assign(previousBall, ball.pos);
  if (State.phase === 'replay') { updateReplay(dt); return; }
  if (State.phase === Phases.WALKIN) {
    State.walkProgress = Math.min(1, (clock.now - walkStart) / WALK_SECONDS);
    const step = Math.floor(State.walkProgress * 11); if (step !== lastStride) { lastStride = step; audio.playFootsteps(0.75); }
    batter.update(dt); updateBatterVisual(); updateRunners(); cameraSystem.update(dt, State, batter, bowler, ball);
    return;
  }
    // Bowler
    // Bowls once, then waits at the crease until the next ball
    if (State.phase!==Phases.GUARD && (bowler.state !== BowlerState.MARK || State.phase === Phases.RUNUP)) {
      bowler.update(dt, clock.now - State.ballStartTime);
    }
    
    if(State.phase===Phases.RUNUP && bowler.state===BowlerState.GATHER && batter.state===BatterState.STANCE)batter.startBacklift(clock.now);
    // Release ball, once per delivery. The bowler's animation loops, so without the
    // phase check a second ball came out while a long hit was still being chased.
    if (State.phase === Phases.RUNUP && bowler.state === BowlerState.RELEASE && bowler.t > 0) {
      releaseBall();
    }
    
    // Ball physics
    if (State.phase === Phases.FLIGHT || State.phase === Phases.CONTACT || State.phase === Phases.CHASE) {
      updateBall(dt);
    }
    updatePlay();
    if (throwing && clock.now <= throwing.end + 0.1) {
      const p = Math.max(0, Math.min(1, (clock.now - throwing.start) / Math.max(0.1, throwing.end - throwing.start)));
      ballMesh.position.set(throwing.from.x + (throwing.to.x - throwing.from.x) * p, throwing.from.y + (throwing.to.y - throwing.from.y) * p + Math.sin(Math.PI * p) * 1.6, throwing.from.z + (throwing.to.z - throwing.from.z) * p);
    }
    
    // Contact check
    if (State.phase === Phases.FLIGHT) {
      checkContact(dt);
    } else {
      batter.update(dt); // follow-through, recovery and settling share the clock
    }
    
    // Batter visual
    updateBatterVisual();
    
    // Bowler visual
    updateBowlerVisual();

    // Fielders and runners
    updateFielders(dt);
    updateRunners();
    updatePressure();
    
    // Camera
    cameraSystem.update(dt, State, batter, bowler, ball);
}
// Heartbeat and crowd rise with what is at stake.
let lastBeat = 0;
function pressureNow() {
  if (State.isBowling() || State.gameMode !== 'chase') return State.isBowling() && State.maxBalls - State.balls <= 3 ? 0.8 : 0;
  const need = State.target - State.runs, left = State.maxBalls - State.balls;
  return left > 0 && left <= 4 && need > 0 && need <= left * 6 ? 1 - (left - 1) * 0.15 : 0;
}
function updatePressure() {
  const pressure = pressureNow();
  if (!pressure || ![Phases.GUARD, Phases.RUNUP].includes(State.phase) || clock.now - lastBeat < 0.85 && clock.now >= lastBeat) return;
  lastBeat = clock.now; audio.playInside('heart', 0.5 * pressure);
}

const crowdDummy=new THREE.Object3D();let lastCrowdFrame=-1;
let lastGearTime = 0;
// The whole field from above, wide enough for the screen. The game waits meanwhile.
function placeFieldCamera() {
  const half = Math.tan(camera.fov * Math.PI / 360), height = Math.max(62 / half, 38 / (half * camera.aspect)) * 0.93;
  camera.position.set(0, height, 12); camera.lookAt(0, 0, -2);
  fieldMarks.children.forEach((mark, i) => mark.position.set(fielderMeshes[i].home.x, 0.1, fielderMeshes[i].home.z));
}
function setFieldView(on) {
  if (on && ![Phases.GUARD, Phases.RUNUP, Phases.RESULT].includes(State.phase)) return;
  State.fieldView = on; fieldMarks.visible = on; scene.fog.far = on ? 900 : 330;
  loop.resetTime(); clock.accumulator = 0;
  if (!on) cameraSystem.applyToThreeCamera();
}
const fieldBtn = document.getElementById('fieldBtn'), guardBtn = document.getElementById('guardBtn');
fieldBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); try { fieldBtn.setPointerCapture(e.pointerId); } catch {} setFieldView(true); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) fieldBtn.addEventListener(type, () => { if (State.fieldView) setFieldView(false); });
function showGuard() { guardBtn.textContent = `Guard: ${State.guard}`; }
guardBtn.addEventListener('click', e => {
  e.stopPropagation();
  const order = ['leg', 'middle', 'off'];
  State.guard = order[(order.indexOf(State.guard) + 1) % 3]; saveValue(localStorage, 'cricfun3d_guard', State.guard); showGuard();
  if (State.phase === Phases.GUARD) { State.guardX = guardOffset(State.guard, batter.handedness); batter.guard = State.guardX; }
});
showGuard();
function drawFrame() {
  if(State.stumpHitAt!=null)stumpsGroup.children.forEach((part,i)=>{
    const p=stumpDebris(i,clock.now-State.stumpHitAt),rest=stumpRest[i];
    part.position.set(rest.position.x+p.x,rest.position.y+p.y,rest.position.z+p.z);part.rotation.set(rest.rotation.x+p.rx,rest.rotation.y,rest.rotation.z+p.rz);
  });
  if ([Phases.FLIGHT, Phases.CONTACT, Phases.CHASE].includes(State.phase)) {
    ballMesh.position.set(
      previousBall.x + (ball.pos.x - previousBall.x) * clock.alpha,
      previousBall.y + (ball.pos.y - previousBall.y) * clock.alpha,
      previousBall.z + (ball.pos.z - previousBall.z) * clock.alpha);
  }
  if(State.isBowling())updateBowlingUI();
  if(audio.ambienceGain && audio.ctx)audio.ambienceGain.gain.setTargetAtTime(State.phase===Phases.CHASE?0.18+Math.min(0.3,ball.pos.y*0.02):0.15+pressureNow()*0.12,audio.ctx.currentTime,0.2);
  if(State.phase===Phases.FLIGHT){ballMesh.rotation.x=clock.now*bowler.seamRotation;ballMesh.rotation.z=bowler.deliveryType==='inswing'?-0.5:bowler.deliveryType==='outswing'?0.5:0;}
  if(crowdMesh && Math.floor(clock.now*15)!==lastCrowdFrame) {
    lastCrowdFrame=Math.floor(clock.now*15);
    const excitement=State.phase===Phases.CONTACT || State.phase===Phases.CHASE ? 0.11 : State.phase===Phases.RESULT ? 0.19 : 0.015;
    crowdRest.forEach((p,i)=>{crowdDummy.position.set(p.x,p.y+Math.max(0,Math.sin(clock.now*7+i))*excitement,p.z);crowdDummy.rotation.y=p.rotation;crowdDummy.updateMatrix();crowdMesh.setMatrixAt(i,crowdDummy.matrix);});crowdMesh.instanceMatrix.needsUpdate=true;
  }
  ballShadow.visible=ballMesh.visible;
  ballShadow.position.set(ball.pos.x,0.025,ball.pos.z);
  const dustAge=(clock.now-bounceTime)/0.45;
  bounceDust.material.opacity=Math.max(0,1-dustAge)*0.45;bounceDust.scale.setScalar(1+Math.max(0,dustAge)*2);
  document.getElementById('creaseControls').classList.toggle('hidden', State.isBowling() || !(State.fieldView || [Phases.GUARD, Phases.RUNUP, Phases.RESULT].includes(State.phase)));
  if (State.fieldView) placeFieldCamera();
  const drawnGear = State.fieldView ? null : cameraSystem.headgear;
  headgear.update(clock.now - lastGearTime, drawnGear, {yaw: cameraSystem.mode === CameraMode.FIRST ? cameraSystem.fp.yaw : 0, pitch: cameraSystem.mode === CameraMode.FIRST ? cameraSystem.fp.pitch : 0}, State.reduceMotion);
  lastGearTime = clock.now;
  if (audio.headgear !== drawnGear) audio.setHeadgear(drawnGear);
  updateUI();
  batMesh.visible=true;Object.values(limbs).forEach(part=>{part.visible=true;});
  updateDeliveryCue(ball,batter);
  renderer.render(scene, camera);
}

const loop=createLoop({clock,step:simulate,draw:drawFrame,
  speed:reducedClock,
  isStopped:()=>State.fieldView||[Phases.MENU,Phases.OVER,Phases.PAUSED,'innings'].includes(State.phase),
  onSlow:level=>{renderer.setPixelRatio(level===1?1.2:1);if(level===2)renderer.shadowMap.enabled=false;}
});

// ===== PROGRESS AND SHORT CHASES =====
function updateNextGoal(text) {
  const next=CHASES[Math.min(19,progress.unlocked)];
  document.getElementById('runMapBox').classList.toggle('hidden',State.gameMode==='practice');
  document.getElementById('nextGoal').textContent=text||`Next goal: ${next.target} off ${next.balls} · Chase ${next.id+1}`;
  document.getElementById('shareBtn').classList.toggle('hidden',State.challenge?.kind!=='daily');
}
function recordCompleted(result) {
  lastResult=result;lastStars=finishProgress(progress,result,State.challenge);saveProgress(localStorage,progress);
  saveValue(localStorage,'cricfun3d_best',Math.max(progress.bestTotal,State.best));
  updateNextGoal(State.challenge?`${'★'.repeat(lastStars)||'No stars yet'} · Next: Chase ${Math.min(20,progress.unlocked+1)}`:null);
}
function launchChallenge(challenge) {
  State.challenge=challenge;State.gameMode='chase';
  document.getElementById('challengesOverlay').classList.add('hidden');startMatch();
}
function showChallenges() {
  const list=document.getElementById('challengeList');list.replaceChildren();
  CHASES.forEach(c=>{
    const button=document.createElement('button');button.className='challenge-card';button.disabled=c.id>progress.unlocked;
    button.textContent=`${c.id+1}. ${c.target} off ${c.balls} ${button.disabled?'· Locked':'· '+('★'.repeat(progress.stars[c.id])||'☆☆☆')}`;
    button.addEventListener('click',()=>launchChallenge({...c,kind:'campaign'}));list.appendChild(button);
  });
  document.getElementById('careerStats').textContent=`${progress.wins} wins · Streak ${progress.streak} · Best streak ${progress.bestStreak} · ${progress.fours} fours · ${progress.sixes} sixes · Longest ${progress.longestHit.toFixed(0)} m · Best total ${progress.bestTotal}`;
  document.getElementById('challengesOverlay').classList.remove('hidden');
}
document.getElementById('challengesBtn').addEventListener('click',showChallenges);
document.getElementById('closeChallenges').addEventListener('click',()=>document.getElementById('challengesOverlay').classList.add('hidden'));
document.getElementById('dailyBtn').addEventListener('click',()=>launchChallenge(dailyChase()));
document.getElementById('nextBtn').addEventListener('click',()=>launchChallenge({...CHASES[progress.unlocked],kind:'campaign'}));
document.getElementById('shareBtn').addEventListener('click',async()=>{
  if(!lastResult||State.challenge?.kind!=='daily')return;
  const text=shareDaily(State.challenge,lastResult,lastStars);
  try{await navigator.clipboard.writeText(text);document.getElementById('shareBtn').textContent='COPIED';}
  catch{document.getElementById('nextGoal').textContent=text;}
});
// ===== PLAYER BOWLING =====
const bowlingMarker=new THREE.Mesh(new THREE.RingGeometry(0.25,0.38,32),new THREE.MeshBasicMaterial({color:'#ffd166',side:THREE.DoubleSide,depthWrite:false}));
bowlingMarker.rotation.x=-Math.PI/2;bowlingMarker.visible=false;scene.add(bowlingMarker);
const bowlRing=document.getElementById('bowlRing');
function prepareBowlingBall() {
  bowlingControl.cancel();bowlingPointer=null;
  bowler.holdBall=true;bowler.runupTime=RUNUP_TIME;
  const target=targetOnPitch(bowlingControl.aim(0,0));
  bowlingMarker.position.set(target.line,0.035,target.length);bowlingMarker.visible=true;
  showMessage('Aim at the pitch marker',1400);
}
canvas.addEventListener('pointerdown',e=>{
  if(!State.isBowling()||![Phases.GUARD,Phases.RUNUP].includes(State.phase))return;
  e.preventDefault();canvas.setPointerCapture(e.pointerId);
  bowlingPointer={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0};
  bowlingControl.startAim(e.clientX,e.clientY,clock.now*1000);
  if(State.phase===Phases.GUARD){bowler.state=BowlerState.RUNUP;bowler.t=0;State.phase=Phases.RUNUP;State.ballStartTime=clock.now;}
  else bowlingControl.dragStartTime=State.ballStartTime*1000;
});
canvas.addEventListener('pointermove',e=>{
  if(!bowlingPointer||bowlingPointer.id!==e.pointerId)return;
  bowlingPointer.dx=e.clientX-bowlingPointer.x;bowlingPointer.dy=e.clientY-bowlingPointer.y;
  const target=targetOnPitch(bowlingControl.aim(bowlingPointer.dx,bowlingPointer.dy));
  bowlingMarker.position.set(target.line,0.035,target.length);
});
canvas.addEventListener('pointerup',e=>{
  if(!bowlingPointer||bowlingPointer.id!==e.pointerId)return;
  if(clock.now*1000-bowlingControl.dragStartTime<MIN_HOLD_MS){bowler.reset();State.phase=Phases.GUARD;prepareBowlingBall();return;}
  const release=bowlingControl.release(bowlingPointer.dx,bowlingPointer.dy,clock.now*1000);
  const delivery=planDelivery(release,bowlingPace,resultRandom);bowler.setDelivery(delivery);bowler.holdBall=false;
  if(release.quality==='sweet')vibrate(12);
  showMessage(`${release.quality==='sweet'?'Perfect release':release.timingErrorMs<0?'Early release':'Late release'} · ${delivery.label}`,1200);
  bowlingPointer=null;
});
canvas.addEventListener('pointercancel',()=>{if(bowlingPointer){bowler.reset();State.phase=Phases.GUARD;prepareBowlingBall();}});
function updateBowlingUI() {
  const active=bowlingControl.active && State.phase===Phases.RUNUP;
  bowlRing.hidden=!active;
  const elapsed=clock.now*1000-bowlingControl.dragStartTime;
  const progress=Math.max(0,Math.min(1,elapsed/bowlingControl.releaseWindowMs));
  const spot=bowlingMarker.position.clone().project(camera);
  bowlRing.style.left=`${(spot.x+1)*innerWidth/2}px`;bowlRing.style.top=`${(1-spot.y)*innerHeight/2}px`;
  bowlRing.style.width=bowlRing.style.height=`${24+64*(1-progress)}px`;
  bowlRing.style.borderColor=Math.abs(elapsed-bowlingControl.releaseWindowMs)<110?'#ffd700':'#ffffff';
  bowlingMarker.visible=[Phases.GUARD,Phases.RUNUP].includes(State.phase);
}
for(const name of Object.keys(PACES))document.getElementById('pace-'+name).addEventListener('click',()=>{
  if(State.phase!==Phases.GUARD)return;bowlingPace=name;
  for(const n of Object.keys(PACES))document.getElementById('pace-'+n).classList.toggle('active',n===name);
});
document.getElementById('bowlBtn').addEventListener('click',()=>{
  document.getElementById('inningsOverlay').classList.add('hidden');State.startBowlingInnings(match.target);nextBall();
});
document.getElementById('quickBtn').addEventListener('click',()=>{State.challenge=null;State.gameMode='chase';startMatch();});
// ===== EVENT HANDLERS =====
canvas.addEventListener('pointerdown',()=>{
  if(State.phase===Phases.RESULT){clearTimers();checkOver();}
  else if(State.phase===Phases.WALKIN){nextBall();}
  else if(State.phase===Phases.OVERCARD)endOverCard();
});
startBtn.addEventListener('click', () => {
  State.challenge=null;
  if(State.gameMode!=='practice' && State.gameMode!=='chase')State.gameMode='match';
  startScreen.classList.add('hidden');
  audio.init();
  startMatch();
});

againBtn.addEventListener('click', () => {
  if(State.tryOneBall){State.tryOneBall=false;State.gameMode='match';State.practice.maxPracticeBalls=10;againBtn.textContent='PLAY AGAIN';}
  endScreen.classList.add('hidden');
  startMatch();
});

// View toggle
viewToggleBtn.addEventListener('click', onViewToggle);
replayBtn.addEventListener('click', (e) => { e.stopPropagation(); startReplay(); });

// Keyboard: V for view toggle
window.addEventListener('keydown', e => {
  if (e.code === 'KeyV' && !State.isBowling()) onViewToggle();
  if (e.code === 'Escape' && State.phase !== Phases.MENU && State.phase !== Phases.OVER) {
    if (State.phase === Phases.PAUSED) resumeGame(); else pauseGame();
  }
});

// Resize
function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h); // update CSS style size too (fixes high-DPI overflow)
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  // FOV: 62 portrait, 50 landscape
  camera.fov = h > w ? 62 : 50;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
onResize();

// Preserve the exact phase and the remaining simulation time on every interruption.
const pauseOverlay = document.getElementById('pauseOverlay');
function pauseGame() {
  if ([Phases.MENU, Phases.OVER, Phases.PAUSED].includes(State.phase)) return;
  if(State.fieldView)setFieldView(false);
  State.pausedPhase = State.phase; State.phase = Phases.PAUSED;
  input.pointer.down = false;
  bowlingControl.cancel();bowlingPointer=null;
  pauseOverlay.classList.remove('hidden');
  audio.ctx?.suspend();
}
function resumeGame() {
  if (State.phase !== Phases.PAUSED || !settingsOverlay.classList.contains('hidden')) return;
  State.phase = State.pausedPhase; State.pausedPhase = null;
  loop.resetTime(); clock.accumulator = 0;
  pauseOverlay.classList.add('hidden'); audio.unlock();
}
document.getElementById('resumeBtn').addEventListener('click', resumeGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

// Settings from localStorage
State.reduceMotion = getSaved(localStorage,'cricfun3d_reduceMotion') === 'true';

const savedMuted = getSaved(localStorage,'cricfun3d_muted');
if (savedMuted === 'true') audio.setMuted(true);

showPlayerView();
updateViewButton(playerView);

// ===== SETTINGS UI =====
const settingsBtn = document.getElementById('settingsBtn');
const settingsOverlay = document.getElementById('settingsOverlay');
const closeSettingsBtn = document.getElementById('closeSettingsBtn');
settingsOverlay.insertBefore(viewToggleBtn,closeSettingsBtn);
viewToggleBtn.removeAttribute('style');
const handednessToggle = document.getElementById('handednessToggle');
const helmetToggle = document.getElementById('helmetToggle');
const reduceMotionToggle = document.getElementById('reduceMotionToggle');
const muteToggle = document.getElementById('muteToggle');
const modeMatchBtn=document.getElementById('modeMatch');
const modeChaseBtn = document.getElementById('modeChase');
const modePracticeBtn = document.getElementById('modePractice');
let selectedMode=State.gameMode;
const practiceBtn = document.getElementById('practiceBtn');
const timingAidSelect=document.getElementById('timingAid');
timingAidSelect.value=State.timingAid;
timingAidSelect.addEventListener('change',()=>{State.timingAid=timingAidSelect.value;saveValue(localStorage,'cricfun3d_timingAid',State.timingAid);});

function toggleSettingsEl(el, on) {
  el.setAttribute('aria-checked',String(on));
  if (on) {
    el.classList.add('on');
    el.querySelector('.knob').style.transform = 'translateX(20px)';
  } else {
    el.classList.remove('on');
    el.querySelector('.knob').style.transform = '';
  }
}

settingsBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  selectedMode=State.gameMode;closeSettingsBtn.textContent=State.phase===Phases.MENU?'DONE':'BACK TO GAME';
  pauseGame();
  settingsOverlay.classList.remove('hidden');
  // Sync toggles with state
  toggleSettingsEl(handednessToggle, profiles.selected.hand === 'left');
  toggleSettingsEl(helmetToggle, profiles.selected.headgear==='helmet');
  toggleSettingsEl(reduceMotionToggle, State.reduceMotion);
  toggleSettingsEl(muteToggle, audio.muted);
  modeMatchBtn.classList.toggle('active',State.gameMode==='match');
  modeChaseBtn.classList.toggle('active', State.gameMode === 'chase');
  modePracticeBtn.classList.toggle('active', State.gameMode === 'practice');
});

closeSettingsBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  settingsOverlay.classList.add('hidden');
  if(selectedMode!==State.gameMode){State.gameMode=selectedMode;State.challenge=null;startMatch();}else resumeGame();
  // Save settings
  saveValue(localStorage,'cricfun3d_muted', audio.muted);

});

function makeToggleHandler(el, key, setter) {
  return (e) => {
    e.stopPropagation();
    const on = !el.classList.contains('on');
    toggleSettingsEl(el, on);
    setter(on);
    saveValue(localStorage,key, on ? 'true' : 'false');
  };
}

handednessToggle.addEventListener('click',e=>{e.stopPropagation();changeProfile({hand:profiles.selected.hand==='left'?'right':'left'});toggleSettingsEl(handednessToggle,profiles.selected.hand==='left');});
helmetToggle.addEventListener('click',e=>{e.stopPropagation();changeProfile({headgear:profiles.selected.headgear==='helmet'?'cap':'helmet'});toggleSettingsEl(helmetToggle,profiles.selected.headgear==='helmet');});

reduceMotionToggle.addEventListener('click', makeToggleHandler(reduceMotionToggle, 'cricfun3d_reduceMotion', (on) => {
  State.reduceMotion = on;
}));

muteToggle.addEventListener('click', makeToggleHandler(muteToggle, 'cricfun3d_muted', (on) => {
  audio.setMuted(on);
}));

modeMatchBtn.addEventListener('click',e=>{e.stopPropagation();selectedMode='match';closeSettingsBtn.textContent='START MATCH';modeMatchBtn.classList.add('active');modeChaseBtn.classList.remove('active');modePracticeBtn.classList.remove('active');});
modeChaseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  modeMatchBtn.classList.remove('active');
  modeChaseBtn.classList.add('active');
  modePracticeBtn.classList.remove('active');
  selectedMode = 'chase';closeSettingsBtn.textContent='START CHASE';
});

modePracticeBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  modeMatchBtn.classList.remove('active');
  modePracticeBtn.classList.add('active');
  modeChaseBtn.classList.remove('active');
  selectedMode = 'practice';closeSettingsBtn.textContent='START PRACTICE';
});

// ===== PRACTICE MODE =====
document.getElementById('realPaceBtn').addEventListener('click', () => { State.realPace = true; startPracticeMode(); });
const helpOverlay = document.getElementById('helpOverlay');
document.getElementById('helpBtn').addEventListener('click', () => helpOverlay.classList.remove('hidden'));
document.getElementById('closeHelp').addEventListener('click', () => helpOverlay.classList.add('hidden'));
practiceBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  State.realPace = false;
  settingsOverlay.classList.add('hidden');
  startPracticeMode();
});

function startPracticeMode() {
  State.challenge=null;
  State.gameMode = 'practice';
  State.practice.active = true;
  State.practice.ballsCompleted = 0;
  State.practice.decisionLog = [];
  pauseOverlay.classList.add('hidden');
  startMatch();
  showMessage(State.realPace ? 'Real pace. This is hard: about half a second to react.' : 'PRACTICE · Watch → Decide → Commit → Hit', 2000);
}

function startPracticeBall() {
  applyProfile();
  input.enabled=true;sightScreen.visible=true;document.body.classList.remove('bowling');
  document.getElementById('bowlingControls').classList.add('hidden');sleeveMat.color.set('#367e65');bowlerParts.kit.color.set('#c96d49');
  if (State.practice.ballsCompleted >= State.practice.maxPracticeBalls) {
    endPracticeMode();
    return;
  }
  State.practice.ballsCompleted++;
  State.practice.currentDelivery = null;
  State.practice.awaitingDecision = false;
  
  clearTimers();
  State.trajectory = []; State.replaySamples = null; replayBtn.classList.add('hidden');
  setTheField(); showPlayerView(); restoreStumps();
  // Select a random delivery for practice
  const types = Object.values(DeliveryType);
  const deliveryType = types[Math.floor(rng() * types.length)];
  const pace = State.realPace ? 37 + rng() * 4 : 20 + rng() * 15;
  
  State.practice.currentDelivery = { type: deliveryType, pace };
  
  State.resetBall();
  State.phase = Phases.GUARD;
  ballMesh.visible = false;
  trailLine.geometry.setDrawRange(0, 0);
  trailIndex = 0;
  
  bowler.selectDelivery(State.practice.ballsCompleted, rng);
  bowler.setDelivery({ type: deliveryType, pace });
  bowler.reset();
  batter.reset();
  
  const handPos = bowler.getHandPosition();
  ball.reset(handPos.x, handPos.y, handPos.z, 0, 0, 0);
  ballMesh.position.set(handPos.x, handPos.y, handPos.z);
  ballMesh.visible = true;
  
  showMessage(`Practice ${State.practice.ballsCompleted}/${State.practice.maxPracticeBalls}`, 800);
  
  after(0.6, () => {
    if (State.phase === Phases.GUARD) {
      State.phase = Phases.RUNUP;
      State.ballStartTime = clock.now;
      bowler.state=BowlerState.RUNUP;bowler.t=0;
    }
  });
}

function endPracticeMode() {
  State.practice.active = false;
  State.phase = Phases.OVER;
  showPracticeResults();
}

function showPracticeResults() {
  endStats.classList.remove('result-grid');
  endTitle.textContent = 'PRACTICE COMPLETE';
  if(State.tryOneBall)againBtn.textContent='PLAY MATCH';
  updateNextGoal('Try the next chase');
  const correct = State.practice.decisionLog.filter(d => d.correct).length;
  const total = State.practice.decisionLog.length;
  const accuracy = total > 0 ? Math.round(correct / total * 100) : 0;
  
  let logHtml = `<div>Decision Accuracy: ${correct}/${total} (${accuracy}%)</div>`;
  State.practice.decisionLog.forEach((d, i) => {
    logHtml += `<div style="font-size:11px;margin:4px 0;opacity:0.8">
      Ball ${i+1}: ${d.delivery} → ${d.shot} → ${d.quality} ${d.correct ? '✓' : '✗'}
    </div>`;
  });
  
  endStats.innerHTML = logHtml;
  endScreen.classList.remove('hidden');
  document.getElementById('top').classList.remove('on');
}

// ===== ONE SAVED BATTER PROFILE =====
const profileOverlay=document.getElementById('profileOverlay');let profileOrigin='first',profileDraft={...profiles.selected},preview=null;
function applyProfile() {
 const p=profiles.nextBall();State.profile=p;State.handedness=p.hand;State.helmetOn=p.headgear==='helmet';State.viewMode=p.view;playerView=p.view;
 document.body.classList.toggle('buttons-left',p.buttonSide==='left');
 document.getElementById('profileSummary').textContent=profileSummary(profiles.selected);updateViewButton(playerView);
}
function changeProfile(patch) {
 const safe=[Phases.MENU,Phases.OVER].includes(State.phase);profiles.change(patch,safe);if(safe)applyProfile();
 document.getElementById('profilePending').textContent=profiles.pending?'Batter changes apply from the next ball.':'';
 updateViewButton(profiles.selected.view);
}
function renderProfile() {
 for(const key of ['hand','headgear'])for(const button of profileOverlay.querySelectorAll(`[data-profile-${key}]`)){
  const value=button.getAttribute(`data-profile-${key}`);button.classList.toggle('active',profileDraft[key]===value);button.setAttribute('aria-pressed',String(profileDraft[key]===value));
 }
 for(const key of ['view','buttonSide','running'])document.getElementById('profile-'+key).value=profileDraft[key];
 document.getElementById('capNotice').hidden=profileDraft.headgear!=='cap';document.getElementById('previewCaption').textContent=profileSummary(profileDraft);
 preview?.draw(profileDraft);
}
function openProfile(origin) {
 profileOrigin=origin;profileDraft={...profiles.selected};profileOverlay.classList.remove('hidden');
 document.getElementById('profileWalk').textContent=origin==='first'?'WALK OUT TO BAT':origin==='menu'?'SAVE BATTER':'SAVE FOR NEXT BALL';
 document.getElementById('profileTrial').classList.toggle('hidden',origin!=='first');
 preview?.dispose();preview=profilePreview(document.getElementById('profilePreview'),figureParts);renderProfile();
}
function saveBatter(trial=false) {
 changeProfile(profileDraft);profileOverlay.classList.add('hidden');preview?.dispose();preview=null;
 if(profileOrigin==='first'){
  State.tryOneBall=trial;State.gameMode=trial?'practice':'match';State.practice.maxPracticeBalls=trial?1:10;startMatch();
 }
}
for(const key of ['hand','headgear'])for(const button of profileOverlay.querySelectorAll(`[data-profile-${key}]`))button.addEventListener('click',()=>{profileDraft[key]=button.getAttribute(`data-profile-${key}`);renderProfile();});
for(const key of ['view','buttonSide','running'])document.getElementById('profile-'+key).addEventListener('change',e=>{profileDraft[key]=e.target.value;renderProfile();});
profileOverlay.querySelector('details').addEventListener('toggle',()=>preview?.draw(profileDraft));
document.getElementById('profileWalk').addEventListener('click',()=>saveBatter(false));document.getElementById('profileTrial').addEventListener('click',()=>saveBatter(true));
document.getElementById('changeBatter').addEventListener('click',()=>openProfile('menu'));
document.getElementById('pauseBatter').addEventListener('click',()=>openProfile('pause'));
document.getElementById('settingsBatter').addEventListener('click',()=>openProfile('settings'));
applyProfile();

// Show start screen
startBtn.disabled = false;
startBtn.textContent = 'PLAY MATCH';
document.getElementById('loadStatus').textContent = 'No downloads. Just cricket.';

// Expose for debugging
window.__cricfun = { State, ball, batter, bowler, camera: cameraSystem, audio, profiles, rng, onBoundary, onCaught, onBowled, onRuns, startReplay, clock, pauseGame, resumeGame, progress, get match(){return match;}, get play(){return play;}, get call(){return call;}, get log(){return inningsLog;}, bowlingControl, planRuns, setFieldView,
  drawPose() {updateBatterVisual();renderer.render(scene,camera);}, renderer };
if(!profiles.configured)openProfile('first');

// Offline support is available on HTTPS and localhost; LAN HTTP still plays normally.
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
