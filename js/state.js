// state.js - Central game state (single source of truth)
import {loadBest,saveValue} from './progress.js';

export const State = {
  // Match state
  runs: 0,
  wkts: 0,
  balls: 0,
  best: loadBest(globalThis.localStorage),
  target: 24,
  maxBalls: 12,
  maxWickets: 3,
  
  // Phase: menu | guard | runup | flight | contact | chase | result | over | paused
  phase: 'menu',
  
  // Ball state
  ball: null,
  hitInfo: null,
  
  // Timing
  t0: 0,
  diff: 0,
  ballStartTime: 0,
  
  // Input
  drag: { 
    active: false, 
    sx: 0, sy: 0, 
    dx: 0, dy: 0, 
    mag: 0, 
    released: false,
    commitTime: 0,
    commitDir: { x: 0, y: 0 },
  },
  swingT: -1,
  backliftT: -1,
  
  // Camera
  viewMode: 'first', // 'first' | 'classic'
  
  // Settings
  helmetOn: true,
  reduceMotion: false,
  muted: false,
  handedness: 'right', // 'right' | 'left'

  // Game mode: 'match' (bat, then bowl) | 'chase' (bat only, chase a target) | 'practice'
  gameMode: 'match',
  // Who has the bat: 'bat' = the player, 'bowl' = the AI. The score above is theirs.
  innings: 'bat',

  // Practice mode state
  practice: {
    active: false,
    ballsCompleted: 0,
    maxPracticeBalls: 10,
    decisionLog: [], // {ball, delivery, chosenShot, timingError, quality, outcome, correct}
    currentDelivery: null,
    awaitingDecision: false,
    shotOptions: ['block', 'drive', 'cut', 'pull', 'sweep', 'loft'],
  },

  // Delivery
  currentDelivery: null,
  deliveryIndex: 0,
  
  // Debug
  debug: false,
  seed: 1,
  
  isBowling() {
    return this.innings === 'bowl';
  },

  // The AI's reply: a fresh score, and the total it has to reach
  startBowlingInnings(target) {
    this.innings = 'bowl';
    this.target = target;
    this.runs = 0;
    this.wkts = 0;
    this.balls = 0;
    this.deliveryIndex = 0;
  },

  resetMatch() {
    this.innings = 'bat';
    this.target = 24;
    this.runs = 0;
    this.wkts = 0;
    this.balls = 0;
    this.phase = 'menu';
    this.deliveryIndex = 0;
  },
  
  resetBall() {
    this.ball = null;
    this.hitInfo = null;
    this.drag = { 
      active: false, sx: 0, sy: 0, dx: 0, dy: 0, mag: 0, released: false,
      commitTime: 0, commitDir: { x: 0, y: 0 }
    };
    this.swingT = -1;
    this.backliftT = -1;
  },
  
  nextBall() {
    this.balls++;
    this.deliveryIndex++;
    this.resetBall();
  },
  
  addRuns(r) {
    this.runs += r;
    if (!this.isBowling() && this.runs > this.best) {
      this.best = this.runs;
      saveValue(globalThis.localStorage,'cricfun3d_best', this.best);
    }
  },
  
  addWicket() {
    this.wkts++;
  },
  
  isOver() {
    return this.wkts >= this.maxWickets || this.balls >= this.maxBalls;
  },
  
  isWin() {
    return this.runs >= this.target;
  },

  // Required run rate per over remaining (balls counted in 6s), null if match over
  requiredRate() {
    const ballsLeft = this.maxBalls - this.balls;
    if (ballsLeft <= 0) return null;
    const runsNeeded = Math.max(0, this.target - this.runs);
    return (runsNeeded / ballsLeft) * 6;
  },

  // Stakes tier used to ramp difficulty/tension as the required rate climbs.
  // 0 = cruising, 1 = under pressure, 2 = must-attack, 3 = last-ball tension
  stakesTier() {
    const rr = this.requiredRate();
    if (rr === null) return 0;
    const ballsLeft = this.maxBalls - this.balls;
    if (ballsLeft <= 2) return 3;
    if (rr >= 12) return 2;
    if (rr >= 9) return 1;
    return 0;
  },
};

export const Phases = {
  MENU: 'menu',
  GUARD: 'guard',
  RUNUP: 'runup',
  FLIGHT: 'flight',
  CONTACT: 'contact',
  CHASE: 'chase',
  FIELDING: 'fielding', // the ball is in a fielder's hands
  APPEAL: 'appeal',     // waiting for the umpire
  WALKIN: 'walkin',
  OVERCARD: 'overcard',
  RESULT: 'result',
  OVER: 'over',
  PAUSED: 'paused',
  REPLAY: 'replay',
};