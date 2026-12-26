// bowler.js - Bowler run-up, gather, release animation (pure logic, no three.js)
import { Ball, stepBall } from './physics.js';
import { predictDelivery } from './delivery.js';
import { worldLine, movementHint } from './sides.js';

// Top of the bowling arm, just behind the bowling crease
export const RELEASE_POINT = { x: -0.23, y: 2.1, z: -18.9 };

// Where each delivery pitches: metres in front of the stumps (z = 0), so a bigger
// negative number is a shorter ball. A full toss would only land behind the batter.
const LENGTHS = {
  full_toss: 1, half_volley: -3, stock: -6.5, inswing: -5.5, outswing: -5.5,
  off_spin: -4.5, leg_spin: -4.5, yorker: -1.7, bouncer: -10, slower: -5.5,
};
// Where the bowler wants each ball to reach the batter: metres from middle stump,
// + towards the off side of whoever is batting. How the ball moves is a separate thing:
// swing and spin belong to the bowler's arm and never mirror.
const STRAIGHT_LINES = {
  full_toss: [0, 0.1, 0.22], half_volley: [0, 0.12, 0.28], stock: [0.02, 0.12, 0.3, 0.42, -0.2],
  yorker: [0, 0.06, -0.06], bouncer: [0.05, 0.16, -0.08], slower: [0, 0.14, 0.3],
};
const MOVING_LINES = { in: [0.02, 0.1, 0.26, -0.18], away: [0.1, 0.24, 0.4, 0.5] };
export function intendedLines(type, hand = 'right') {
  if (STRAIGHT_LINES[type]) return STRAIGHT_LINES[type];
  return movementHint(type, hand) === 'Coming in' ? MOVING_LINES.in : MOVING_LINES.away;
}
// Bowling styles: what they like to bowl, how quickly and from how high.
export const STYLES = {
  tall: { name: 'Tall and quick', types: ['stock', 'stock', 'bouncer', 'yorker', 'slower'], pace: 1.5, height: 0.2, size: 1.09 },
  swing: { name: 'Swing bowler', types: ['inswing', 'outswing', 'outswing', 'yorker', 'half_volley'], pace: -1, height: 0, size: 1 },
  skiddy: { name: 'Quick and skiddy', types: ['stock', 'yorker', 'bouncer', 'inswing', 'slower'], pace: 0.8, height: -0.1, size: 0.95 },
  offie: { name: 'Off spinner', types: ['off_spin', 'off_spin', 'slower', 'half_volley', 'off_spin'], pace: 0, height: 0, size: 1 },
  leggie: { name: 'Leg spinner', types: ['leg_spin', 'leg_spin', 'off_spin', 'full_toss', 'leg_spin'], pace: 0, height: -0.05, size: 0.97 },
};
const ATTACK = [['tall', 'offie'], ['swing', 'leggie'], ['skiddy', 'offie'], ['tall', 'leggie'], ['swing', 'skiddy']];
export function styleFor(seed, over) { const pair = ATTACK[(seed >>> 0) % ATTACK.length]; return pair[over % 2]; }
export const ROUND_THE_WICKET_X = -0.85; // how far the whole run-up moves across

function landingZ(pace, angle, slope, p) {
  const ball = new Ball();
  const flat = pace * Math.cos(angle) / Math.hypot(1, slope);
  ball.reset(p.x, p.y, p.z, flat * slope, pace * Math.sin(angle), flat);
  for (let t = 0; t < 4 && !ball.bouncedSinceHit; t += 1 / 120) stepBall(ball, 1 / 120);
  return ball.pos.z;
}

// Velocity that sends the ball from the hand to a chosen spot.
// line = x where it passes the stumps, length = z where it first lands.
// Neither drag nor the bounce changes its direction over the ground, so the line is
// exact; the length is found by trying steeper and flatter angles.
export function aimDelivery({ pace, line, length, from = RELEASE_POINT }) {
  const slope = (line - from.x) / -from.z;
  let steep = -0.8, flat = 0.4;
  for (let i = 0; i < 18; i++) {
    const mid = (steep + flat) / 2;
    if (landingZ(pace, mid, slope, from) < length) steep = mid; else flat = mid;
  }
  const angle = (steep + flat) / 2;
  const along = pace * Math.cos(angle) / Math.hypot(1, slope);
  return { x: along * slope, y: pace * Math.sin(angle), z: along };
}

export const BowlerState = {
  MARK: 'mark',
  RUNUP: 'runup',
  GATHER: 'gather',
  RELEASE: 'release',
  FOLLOWTHROUGH: 'followthrough',
};

export const DeliveryType = {
  FULL_TOSS: 'full_toss',
  HALF_VOLLEY: 'half_volley',
  STOCK: 'stock',
  INSWING: 'inswing',
  OUTSWING: 'outswing',
  OFF_SPIN: 'off_spin',
  LEG_SPIN: 'leg_spin',
  YORKER: 'yorker',
  BOUNCER: 'bouncer',
  SLOWER: 'slower',
};

export class Bowler {
  constructor() {
    this.state = BowlerState.MARK;
    this.t = 0; // time in current state
    this.runupTime = null; // set to override the usual run-up length
    this.holdBall = false; // true = wait at the top of the action until released
    this.deliveryType = DeliveryType.STOCK;
    this.pace = 30; // m/s
    this.line = 0;    // x where the ball passes the stumps
    this.length = LENGTHS.stock; // z where it pitches
    this.isRightArm = true;
    this.hand = 'right';      // of the batter facing
    this.round = false;       // round the wicket
    this.style = null;
    this.lastWasBouncer = false;

    // Seam rotation for readable cues (swing/spin visibility)
    this.seamRotation = 0; // radians per second
    this.seamTilt = 0; // current tilt angle for swing

    // Joint angles for keyframe animation (radians)
    this.joints = {
      // hips
      hipL: { x: 0, y: 0, z: 0 },
      hipR: { x: 0, y: 0, z: 0 },
      // knees
      kneeL: { x: 0, y: 0, z: 0 },
      kneeR: { x: 0, y: 0, z: 0 },
      // torso
      spine: { x: 0, y: 0, z: 0 },
      // shoulders
      shoulderL: { x: 0, y: 0, z: 0 },
      shoulderR: { x: 0, y: 0, z: 0 },
      // elbows
      elbowL: { x: 0, y: 0, z: 0 },
      elbowR: { x: 0, y: 0, z: 0 },
      // wrists
      wristL: { x: 0, y: 0, z: 0 },
      wristR: { x: 0, y: 0, z: 0 },
    };
  }

  facing(hand, { round = false, style = null } = {}) { this.hand = hand; this.round = round; this.style = style; }

  releasePoint() {
    return { x: RELEASE_POINT.x + (this.round ? ROUND_THE_WICKET_X : 0), y: RELEASE_POINT.y + (STYLES[this.style]?.height || 0), z: RELEASE_POINT.z };
  }

  // Allow for the swing or spin, so the ball ends up where the bowler wants it.
  lineAllowingForMovement(target) {
    let aim = target;
    for (let i = 0; i < 3; i++) {
      const from = this.releasePoint();
      const seen = predictDelivery(from, aimDelivery({ pace: this.pace, line: aim, length: this.length, from }), this.deliveryType);
      aim += target - seen.at.x;
    }
    return aim;
  }

  // Bowl exactly this ball: the player's own bowling, and practice deliveries.
  // line is a place on the pitch; intent is relative to the batter's off side.
  setDelivery({ type = DeliveryType.STOCK, pace = this.pace, line = null, intent = intendedLines(type, this.hand)[0], length = LENGTHS[type] }) {
    this.deliveryType = type;
    this.pace = pace;
    this.length = length;
    this.intent = line === null ? intent : null;
    this.line = line ?? this.lineAllowingForMovement(worldLine(intent, this.hand));
  }

  // plan: { avoid: 'off'|'leg'|null, setUp } - how the bowler answers this batter.
  selectDelivery(ballNumber, rng, stakesTier = 0, plan = null) {
    // Plan §7: balls 1-3 slow full tosses/half volleys, 4-6 stock pace, then mix
    if (ballNumber <= 3) {
      this.deliveryType = rng() < 0.5 ? DeliveryType.FULL_TOSS : DeliveryType.HALF_VOLLEY;
      this.pace = 18 + rng() * 4;
    } else if (ballNumber <= 6) {
      this.deliveryType = DeliveryType.STOCK;
      this.pace = 30 + rng() * 3;
    } else {
      let types = [
        DeliveryType.STOCK, DeliveryType.INSWING, DeliveryType.OUTSWING,
        DeliveryType.OFF_SPIN, DeliveryType.LEG_SPIN,
        DeliveryType.YORKER, DeliveryType.BOUNCER, DeliveryType.SLOWER,
      ];
      if (this.style) types = [...STYLES[this.style].types];
      // Two full balls to draw the batter forward, then the short one.
      if (plan?.setUp && types.includes(DeliveryType.BOUNCER)) types.push(DeliveryType.BOUNCER, DeliveryType.BOUNCER);
      // Never two bouncers in a row
      if (this.lastWasBouncer) {
        types = types.filter(t => t !== DeliveryType.BOUNCER);
      }
      // Phase B stakes ramp: as required run rate climbs, weight toward
      // riskier deliveries (faster pace, fuller/shorter length) so the
      // bowler visibly "attacks" when the chase is under pressure.
      const riskyTypes = [DeliveryType.YORKER, DeliveryType.BOUNCER, DeliveryType.OUTSWING, DeliveryType.INSWING];
      if (stakesTier >= 2) {
        // Must-attack / last-ball tension: double the odds of a risky delivery
        types = types.concat(riskyTypes.filter(t => types.includes(t)));
      } else if (stakesTier === 1) {
        types = types.concat(riskyTypes.filter(t => types.includes(t)).slice(0, 1));
      }
      this.deliveryType = types[Math.floor(rng() * types.length)];
      this.lastWasBouncer = this.deliveryType === DeliveryType.BOUNCER;

      switch (this.deliveryType) {
        case DeliveryType.YORKER: this.pace = 32 + rng() * 3; break;
        case DeliveryType.BOUNCER: this.pace = 34 + rng() * 2; break;
        case DeliveryType.SLOWER: this.pace = 22 + rng() * 3; break;
        case DeliveryType.OFF_SPIN:
        case DeliveryType.LEG_SPIN: this.pace = 20 + rng() * 3; break;
        default: this.pace = 30 + rng() * 4;
      }
      // Stakes tier 2+ adds a touch more pace across the board (bowler attacking)
      if (stakesTier >= 2) this.pace += 1.5;
      if (this.style) this.pace += STYLES[this.style].pace;
    }

    const lines = intendedLines(this.deliveryType, this.hand);
    let intent = lines[Math.floor(rng() * lines.length)] + (rng() - 0.5) * 0.08;
    if (plan?.avoid === 'leg') intent = Math.max(intent, 0.26 + intent * 0.3); // bowl wider of a leg-side hitter
    if (plan?.avoid === 'off') intent = Math.min(intent, 0.04);                // and straighter to an off-side one
    this.setDelivery({ type: this.deliveryType, intent });

    // Set seam rotation for readable cues
    switch (this.deliveryType) {
      case DeliveryType.INSWING:
      case DeliveryType.OUTSWING:
        this.seamRotation = 12 + rng() * 4; // visible seam wobble
        break;
      case DeliveryType.OFF_SPIN:
      case DeliveryType.LEG_SPIN:
        this.seamRotation = 8 + rng() * 3; // slower, spin cue
        break;
      case DeliveryType.BOUNCER:
      case DeliveryType.YORKER:
        this.seamRotation = 10 + rng() * 3;
        break;
      case DeliveryType.SLOWER:
        this.seamRotation = 4 + rng() * 2; // visibly slower seam
        break;
      default:
        this.seamRotation = 10 + rng() * 4;
    }
  }

  update(dt, gameTime) {
    this.t += dt;

    switch (this.state) {
      case BowlerState.MARK:
        if (gameTime > 0.5) { // wait at mark
          this.state = BowlerState.RUNUP;
          this.t = 0;
        }
        this.setMarkPose();
        break;

      case BowlerState.RUNUP:
        this.updateRunup();
        if (this.t > this.getRunupDuration()) {
          this.state = BowlerState.GATHER;
          this.t = 0;
        }
        break;

      case BowlerState.GATHER:
        this.updateGather();
        if (this.t > 0.25 && !this.holdBall) {
          this.state = BowlerState.RELEASE;
          this.t = 0;
        }
        break;

      case BowlerState.RELEASE:
        this.updateRelease();
        if (this.t > 0.15) {
          this.state = BowlerState.FOLLOWTHROUGH;
          this.t = 0;
        }
        break;

      case BowlerState.FOLLOWTHROUGH:
        this.updateFollowThrough();
        if (this.t > 0.8) {
          this.state = BowlerState.MARK; // reset for next ball
          this.t = 0;
        }
        break;
    }

    return this.getHandPosition();
  }

  setMarkPose() {
    // Standing at mark, ball in hand
    this.joints.hipL = { x: 0, y: 0, z: 0 };
    this.joints.hipR = { x: 0, y: 0, z: 0 };
    this.joints.kneeL = { x: 0, y: 0, z: 0 };
    this.joints.kneeR = { x: 0, y: 0, z: 0 };
    this.joints.spine = { x: 0, y: 0, z: 0 };
    this.joints.shoulderL = { x: 0, y: -0.3, z: 0 };
    this.joints.shoulderR = { x: 0, y: 0.3, z: 0 };
    this.joints.elbowL = { x: 0, y: 0, z: 0 };
    this.joints.elbowR = { x: -1.2, y: 0, z: 0 }; // bowling arm cocked
    this.joints.wristL = { x: 0, y: 0, z: 0 };
    this.joints.wristR = { x: -0.5, y: 0, z: 0 };
  }

  getRunupDuration() {
    if (this.runupTime) return this.runupTime;
    // Spinners get shorter walk-in
    if (this.deliveryType === DeliveryType.OFF_SPIN ||
        this.deliveryType === DeliveryType.LEG_SPIN) {
      return 1.2;
    }
    return 1.8; // standard run-up
  }

  updateRunup() {
    const progress = Math.min(this.t / this.getRunupDuration(), 1);
    const eased = this.easeInOutCubic(progress);

    // Body leans forward during run-up
    this.joints.spine.x = -0.2 * eased;
    this.joints.spine.y = Math.sin(progress * Math.PI * 4) * 0.05; // slight sway

    // Leg drive
    const legPhase = progress * Math.PI * 6;
    this.joints.hipL.x = Math.sin(legPhase) * 0.6 * eased;
    this.joints.hipR.x = -Math.sin(legPhase) * 0.6 * eased;
    this.joints.kneeL.x = Math.max(0, Math.sin(legPhase + 0.5)) * 0.8 * eased;
    this.joints.kneeR.x = Math.max(0, -Math.sin(legPhase + 0.5)) * 0.8 * eased;

    // Arm pump
    this.joints.shoulderL.x = -Math.sin(legPhase) * 0.5 * eased;
    this.joints.shoulderR.x = Math.sin(legPhase) * 0.5 * eased;
    this.joints.elbowL.x = -1.0 + Math.sin(legPhase) * 0.3;
    this.joints.elbowR.x = -1.2 + Math.sin(legPhase) * 0.3;
  }

  updateGather() {
    // Jump into gather position - front foot plants, back foot drags
    const progress = Math.min(this.t / 0.25, 1);
    const eased = this.easeOutCubic(progress);

    this.joints.spine.x = -0.15;
    this.joints.spine.z = 0.1; // slight twist

    // Front leg braces
    this.joints.hipL.x = -0.3 * eased;
    this.joints.kneeL.x = 0.6 * eased;
    this.joints.hipR.x = 0.4 * eased;
    this.joints.kneeR.x = 0.2 * eased;

    // Bowling arm loads up behind
    this.joints.shoulderR.x = -0.5 * eased;
    this.joints.shoulderR.z = 0.8 * eased;
    this.joints.elbowR.x = -1.5 * eased;
    this.joints.wristR.x = -0.8 * eased;
  }

  updateRelease() {
    // Arm comes over - this is the critical moment
    const progress = Math.min(this.t / 0.15, 1);
    const eased = this.easeOutQuad(progress);

    // Torso rotates forward
    this.joints.spine.x = -0.4 * eased;
    this.joints.spine.z = 0.3 * eased;

    // Front leg solid
    this.joints.hipL.x = -0.4;
    this.joints.kneeL.x = 0.7;

    // Bowling arm whips over
    this.joints.shoulderR.x = -1.8 * eased;
    this.joints.shoulderR.z = 1.2 * eased;
    this.joints.elbowR.x = -0.3 * eased; // arm straightens
    this.joints.wristR.x = 0.2 * eased; // wrist snaps

    // Non-bowling arm pulls down
    this.joints.shoulderL.x = 1.0 * eased;
    this.joints.elbowL.x = -0.5 * eased;
  }

  updateFollowThrough() {
    const progress = Math.min(this.t / 0.8, 1);
    const eased = this.easeOutCubic(progress);

    // Body continues forward and down
    this.joints.spine.x = -0.6 * eased;
    this.joints.hipL.x = -0.5 * eased;
    this.joints.kneeL.x = 0.5 * eased;

    // Bowling arm follows through across body
    this.joints.shoulderR.x = -2.0 * eased;
    this.joints.shoulderR.z = 0.5 * eased;
    this.joints.elbowR.x = 0.5 * eased;
  }

  // Where the ball leaves the hand and how fast. The position is where the drawn
  // arm is at the top of its swing.
  getReleaseData() {
    const hand = this.releasePoint();
    return { position: { ...hand }, velocity: this.getReleaseVelocity(), hand };
  }

  getHandPosition() {
    // Calculate right hand (bowling hand) position from joint angles
    // Simplified forward kinematics for release point
    const shoulder = { x: -0.25, y: 1.65, z: -19.0 }; // right shoulder approx
    const upperArmLen = 0.32;
    const foreArmLen = 0.28;
    const handLen = 0.18;

    // Shoulder rotation
    const sx = Math.sin(this.joints.shoulderR.x);
    const cx = Math.cos(this.joints.shoulderR.x);
    const sz = Math.sin(this.joints.shoulderR.z);
    const cz = Math.cos(this.joints.shoulderR.z);

    // Upper arm vector (simplified)
    const ux = -sx * cz;
    const uy = -cx;
    const uz = -sx * sz;

    const elbow = {
      x: shoulder.x + ux * upperArmLen,
      y: shoulder.y + uy * upperArmLen,
      z: shoulder.z + uz * upperArmLen,
    };

    // Forearm extends from elbow
    const elbowAngle = this.joints.elbowR.x;
    const fx = ux * Math.cos(elbowAngle) - uz * Math.sin(elbowAngle);
    const fy = uy;
    const fz = ux * Math.sin(elbowAngle) + uz * Math.cos(elbowAngle);

    const wrist = {
      x: elbow.x + fx * foreArmLen,
      y: elbow.y + fy * foreArmLen,
      z: elbow.z + fz * foreArmLen,
    };

    // Hand extends from wrist
    const hx = fx;
    const hy = fy;
    const hz = fz;

    return {
      x: wrist.x + hx * handLen,
      y: wrist.y + hy * handLen,
      z: wrist.z + hz * handLen,
    };
  }

  getReleaseVelocity() {
    return aimDelivery({ pace: this.pace, line: this.line, length: this.length, from: this.releasePoint() });
  }

  easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  easeOutQuad(t) { return 1 - (1 - t) * (1 - t); }

  reset() {
    this.state = BowlerState.MARK;
    this.holdBall = false;
    this.runupTime = null;
    this.t = 0;
  }
}
