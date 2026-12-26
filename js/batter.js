// batter.js - Batter backlift, shot animations, follow-through (pure logic)
import { gradeTiming } from './timingGauge.js';
import { chooseShot } from './shotChoice.js';

// How high each shot sends the ball (radians above the ground)
const SHOT_ELEVATION = { block: 0, drive: 0.06, cut: 0.1, pull: 0.1, sweep: 0.08, loft: 0.45 };
const MAX_SHOT_YAW = Math.PI * 0.75; // finest angle behind the wicket

export const ShotType = {
  BLOCK: 'block',
  DRIVE: 'drive',
  CUT: 'cut',
  PULL: 'pull',
  SWEEP: 'sweep',
  LOFT: 'loft',
};

export const BatterState = {
  STANCE: 'stance',
  BACKLIFT: 'backlift',
  DOWNSWING: 'downswing',
  CONTACT: 'contact',
  FOLLOWTHROUGH: 'followthrough',
  RESET: 'reset',
};

export class Batter {
  constructor(handedness = 'right') {
    this.handedness = handedness; // 'right' | 'left'
    this.state = BatterState.STANCE;
    this.t = 0;
    this.shotType = ShotType.BLOCK;
    this.swingDirection = { x: 0, y: 0 }; // normalized (screen swipe)
    this.swingPower = 1.0; // 0-1
    this.timingError = 0; // ms, negative = early, positive = late
    this.contactQuality = 'miss'; // 'sweet' | 'good' | 'ok' | 'poor' | 'miss'
    this.edge = false;
    this.delivery = null; // what the batter has read of this ball, if anything
    this.choice = null;   // the cricket shot that swipe meant against it
    this.guard = 0;       // where they stand, metres across from middle
    this.left = false;    // letting the ball go
    this.evade = false;   // getting the head out of the way
    this.leaveAmount = 0; this.evadeAmount = 0; // 0..1, for the drawing only

    // Bat geometry
    this.batLength = 0.965;
    this.batWidth = 0.108;

    // Joint angles
    this.joints = {
      hipL: { x: 0, y: 0, z: 0 },
      hipR: { x: 0, y: 0, z: 0 },
      spine: { x: 0, y: 0, z: 0 },
      shoulderL: { x: 0, y: 0, z: 0 },
      shoulderR: { x: 0, y: 0, z: 0 },
      elbowL: { x: 0, y: 0, z: 0 },
      elbowR: { x: 0, y: 0, z: 0 },
      wristL: { x: 0, y: 0, z: 0 },
      wristR: { x: 0, y: 0, z: 0 },
    };

    // Bat transform (updated each frame)
    this.batTransform = {
      position: { x: -0.28, y: 1.62, z: -1.0 }, // batter eye pos from plan
      rotation: { x: 0, y: 0, z: 0 }, // euler angles
    };

    // Contact point (where ball meets bat)
    this.contactPoint = { x: 0, y: 0, z: 0 };
    this.batFaceAtContact = { x: 0, y: 0, z: -1 }; // where the ball goes; the bowler is at -z
    this.contactPending = false; // a graded swing is waiting for takeContact()

    this.strokeAge = -1;
    this.releaseAge = -1;
    this.releaseTime = 0;
    this.commitTime = 0;
  }

  setHandedness(handedness) {
    this.handedness = handedness;
  }

  startBacklift(releaseTime) {
    // Called when bowler releases ball
    this.state = BatterState.BACKLIFT;
    this.t = 0;
    this.releaseAge = 0;
    this.strokeAge = -1;
    this.releaseTime = releaseTime;
    this.swingDirection = { x: 0, y: 0 };
    this.swingPower = 1.0;
    this.contactQuality = 'miss';
    this.edge = false;
    this.timingError = 0;
    this.contactPending = false;
  }

  commitSwing(direction, power, commitTime) {
    // Called when player commits (40px drag threshold)
    this.swingDirection = this.normalize(direction);
    this.swingPower = Math.max(0, Math.min(1.5, power));
    this.strokeAge = 0;
    this.commitTime = commitTime;
    this.state = BatterState.DOWNSWING;
    this.t = 0;

    // Determine shot type from direction
    this.shotType = this.determineShotType(this.swingDirection, this.swingPower);
    this.left = false; this.evade = false;
    this.readShot();
  }

  // The bowler has let go: from here a swipe is judged against this ball.
  face(delivery) { this.delivery = delivery; this.choice = null; }

  readShot(late = false) {
    if (!this.delivery) return;
    this.choice = chooseShot({ direction: this.swingDirection, power: this.swingPower, hand: this.handedness, delivery: this.delivery, late });
    this.shotType = this.choice.shotType;
  }

  // The finger keeps moving for a moment after the swing starts; follow it.
  refineSwing(direction, power) {
    if (this.state !== BatterState.DOWNSWING) return;
    this.swingDirection = this.normalize(direction);
    this.swingPower = Math.max(this.swingPower, Math.min(1.5, power));
    this.shotType = this.determineShotType(this.swingDirection, this.swingPower);
    this.readShot();
  }

  determineShotType(dir, power) {
    // dir: x = off/leg (+x = off for right-hander), y = loft/ground (+y = loft)
    const mirror = this.handedness === 'left' ? -1 : 1;
    const absX = Math.abs(dir.x);

    if (power < 0.3) return ShotType.BLOCK;
    if (dir.y > 0.7) return power >= 0.6 ? ShotType.LOFT : ShotType.DRIVE; // long = lofted, short = grounded
    if (absX > 0.7) {
      return dir.x * mirror > 0 ? ShotType.CUT : ShotType.PULL; // off/leg (mirrored for lefty)
    }
    if (dir.y < -0.3) return ShotType.SWEEP; // along ground cross-bat
    return ShotType.DRIVE; // straight
  }

  update(dt, ballPos, idealContactTime) {
    this.t += dt;
    if (this.strokeAge >= 0) this.strokeAge += dt;
    if (this.releaseAge >= 0) this.releaseAge += dt;
    const towards = (v, on, seconds) => Math.max(0, Math.min(1, v + (on ? dt : -dt) / seconds));
    this.leaveAmount = towards(this.leaveAmount, this.left, 0.14);
    this.evadeAmount = towards(this.evadeAmount, this.evade, 0.22);

    switch (this.state) {
      case BatterState.STANCE:
        this.setStancePose();
        break;

      case BatterState.BACKLIFT:
        this.updateBacklift();
        break;

      case BatterState.DOWNSWING:
        this.updateDownswing();
        break;

      case BatterState.CONTACT:
        this.updateContact(ballPos, idealContactTime);
        break;

      case BatterState.FOLLOWTHROUGH:
        this.updateFollowThrough();
        break;

      case BatterState.RESET:
        this.updateReset();
        break;
    }

    this.updateBatTransform();
    return this.getBatFace();
  }

  setStancePose() {
    // Side-on stance, bat grounded behind
    const m = this.handedness === 'left' ? -1 : 1;
    this.joints.hipL = { x: 0, y: 0, z: 0 };
    this.joints.hipR = { x: 0, y: 0, z: 0 };
    this.joints.spine = { x: 0.1, y: 0, z: -0.2 * m }; // slight crouch, turned
    this.joints.shoulderL = { x: -0.2 * m, y: -0.3, z: 0 };
    this.joints.shoulderR = { x: -0.2 * m, y: 0.3, z: 0 };
    this.joints.elbowL = { x: -1.0, y: 0, z: 0 };
    this.joints.elbowR = { x: -1.2, y: 0, z: 0 };
    this.joints.wristL = { x: -0.3, y: 0, z: 0 };
    this.joints.wristR = { x: -0.5, y: 0, z: 0 };
  }

  updateBacklift() {
    // Bat lifts up behind, peaks at ~45 degrees
    const progress = Math.min(this.t / 0.4, 1);
    const eased = this.easeOutCubic(progress);
    const m = this.handedness === 'left' ? -1 : 1;

    this.joints.spine.x = 0.1;
    this.joints.spine.z = -0.2 * m;

    // Both arms lift bat
    this.joints.shoulderL.x = -0.5 * eased;
    this.joints.shoulderL.y = -0.4 * eased * m;
    this.joints.shoulderR.x = -0.5 * eased;
    this.joints.shoulderR.y = 0.4 * eased * m;
    this.joints.elbowL.x = -1.5 * eased;
    this.joints.elbowR.x = -1.8 * eased;
    this.joints.wristL.x = -0.5 * eased;
    this.joints.wristR.x = -0.8 * eased;
  }

  updateDownswing() {
    // Bat sweeps down and through - 120ms from commit to contact
    const progress = Math.min(this.t / 0.12, 1);
    const eased = this.easeOutQuad(progress);
    const m = this.handedness === 'left' ? -1 : 1;

    // Torso rotates into shot
    this.joints.spine.z = -0.2 + 0.6 * this.swingDirection.x * eased * m;
    this.joints.spine.x = 0.1 - 0.2 * eased; // slight forward lean

    // Arms swing
    this.joints.shoulderL.x = -0.5 + 1.2 * eased;
    this.joints.shoulderL.y = -0.4 + 0.6 * this.swingDirection.y * eased * m;
    this.joints.shoulderR.x = -0.5 + 1.2 * eased;
    this.joints.shoulderR.y = 0.4 - 0.6 * this.swingDirection.y * eased * m;
    this.joints.elbowL.x = -1.5 + 1.0 * eased;
    this.joints.elbowR.x = -1.8 + 1.2 * eased;
    this.joints.wristL.x = -0.5 + 0.8 * this.swingDirection.y * eased * m;
    this.joints.wristR.x = -0.8 + 0.8 * this.swingDirection.y * eased * m;

    // Transition to contact
    if (progress >= 1) {
      this.state = BatterState.CONTACT;
      this.t = 0;
    }
  }

  updateContact(ballPos, idealContactTime) {
    // Calculate timing error
    const actualContactTime = this.commitTime + 0.12;
    this.timingError = (actualContactTime - idealContactTime) * 1000; // ms
    this.contactQuality = gradeTiming(this.timingError / (1 + (this.timingAssist || 0)));
    this.readShot(this.timingError > 40);

    // Early swings turn the body towards leg, late ones towards off
    this.joints.spine.z += this.timingError / 1000 * 0.5;

    // Contact point
    this.contactPoint = { ...ballPos };
    this.batFaceAtContact = this.shotDirection();

    // Edge chance: bad match between shot and line/height
    // Cross-bat to yorker raises edge chance
    const isCrossBat = this.shotType === ShotType.CUT || this.shotType === ShotType.PULL || this.shotType === ShotType.SWEEP;
    const isYorkerish = ballPos && ballPos.y < 0.5;
    if (isCrossBat && isYorkerish && this.timingError > 80 && !this.choice) {
      this.edge = true;
    }

    this.contactPending = true;
    this.state = BatterState.FOLLOWTHROUGH;
    this.t = 0;
  }

  // Unit vector the ball leaves along. The shot goes where the player swiped on
  // the screen, for both hands: up = past the bowler (-z), right = +x, down = behind.
  shotDirection() {
    const d = this.swingDirection;
    const legSide = this.handedness === 'left' ? 1 : -1;
    let yaw = d.x === 0 && d.y === 0 ? 0 : Math.atan2(d.x, d.y); // 0 = straight, + = right
    if (Math.abs(yaw) > MAX_SHOT_YAW) {
      yaw = MAX_SHOT_YAW * (d.x === 0 ? legSide : Math.sign(d.x));
    }
    // Early (negative error) drags the ball to leg, late slices it to off
    yaw -= this.timingError / 1000 * 1.3 * legSide;

    // A smooth swipe stays down whatever the shot; a quick flick goes up.
    const elevation = this.choice && this.swingPower >= 0.6 && this.shotType !== ShotType.BLOCK ? SHOT_ELEVATION.loft : SHOT_ELEVATION[this.shotType];
    return {
      x: Math.sin(yaw) * Math.cos(elevation),
      y: Math.sin(elevation),
      z: -Math.cos(yaw) * Math.cos(elevation),
    };
  }

  // Hands over a graded swing exactly once, whatever its quality.
  takeContact() {
    if (!this.contactPending) return null;
    this.contactPending = false;
    return this.getBatFace();
  }

  updateFollowThrough() {
    const progress = Math.min(this.t / 0.4, 1);
    const eased = this.easeOutCubic(progress);
    const m = this.handedness === 'left' ? -1 : 1;

    // Follow through based on shot type
    switch (this.shotType) {
      case ShotType.DRIVE:
        // High follow through, bat over shoulder
        this.joints.spine.z = 0.4 + 0.4 * eased;
        this.joints.shoulderL.x = 0.7 + 0.5 * eased;
        this.joints.shoulderR.x = 0.7 + 0.5 * eased;
        this.joints.elbowL.x = -0.5 + 0.5 * eased;
        this.joints.elbowR.x = -0.6 + 0.5 * eased;
        break;

      case ShotType.CUT:
      case ShotType.PULL:
        // Horizontal bat, checked follow through
        this.joints.spine.z = 0.4 * this.swingDirection.x * m;
        this.joints.shoulderL.x = 0.7;
        this.joints.shoulderR.x = 0.7;
        this.joints.elbowL.x = -0.5;
        this.joints.elbowR.x = -0.6;
        break;

      case ShotType.LOFT:
        // Bat finishes high
        this.joints.spine.z = 0.3;
        this.joints.shoulderL.x = 1.0 * eased;
        this.joints.shoulderR.x = 1.0 * eased;
        this.joints.elbowL.x = 0.0;
        this.joints.elbowR.x = 0.0;
        break;

      case ShotType.SWEEP:
        // Low, across body
        this.joints.spine.z = 0.5 * this.swingDirection.x * m;
        this.joints.shoulderL.x = 0.5;
        this.joints.shoulderR.x = 0.5;
        this.joints.elbowL.x = -0.3;
        this.joints.elbowR.x = -0.3;
        break;

      default: // BLOCK
        // Bat stays grounded, minimal follow through
        this.joints.shoulderL.x = 0.2 * eased;
        this.joints.shoulderR.x = 0.2 * eased;
    }

    if (progress >= 1) {
      this.state = BatterState.RESET;
      this.t = 0;
    }
  }

  updateReset() {
    // Return to stance over 0.65s
    const progress = Math.min(this.t / 0.65, 1);
    if (progress >= 1) {
      this.state = BatterState.STANCE;
      this.t = 0;
      this.swingDirection = { x: 0, y: 0 };
      this.swingPower = 1.0;
      this.contactQuality = 'miss';
      this.edge = false;
    }
  }

  updateBatTransform() {
    // Calculate bat position and rotation from joint angles
    const handL = this.getHandPosition('L');
    const handR = this.getHandPosition('R');

    // Bat center between hands
    this.batTransform.position = {
      x: (handL.x + handR.x) / 2,
      y: (handL.y + handR.y) / 2,
      z: (handL.z + handR.z) / 2,
    };

    // Bat rotation from spine + wrists
    this.batTransform.rotation = {
      x: this.joints.wristR.x * 0.5,
      y: this.joints.spine.z,
      z: this.joints.wristR.x * 0.3,
    };
  }

  getHandPosition(side) {
    // Simplified forward kinematics for hand position
    const shoulder = side === 'L'
      ? { x: -0.25, y: 1.55, z: -1.0 }
      : { x: 0.25, y: 1.55, z: -1.0 };
    const upperArmLen = 0.32;
    const foreArmLen = 0.28;

    const sh = side === 'L' ? this.joints.shoulderL : this.joints.shoulderR;
    const el = side === 'L' ? this.joints.elbowL : this.joints.elbowR;

    // Upper arm
    const ux = -Math.sin(sh.x) * Math.cos(sh.z);
    const uy = -Math.cos(sh.x);
    const uz = -Math.sin(sh.x) * Math.sin(sh.z);

    const elbow = {
      x: shoulder.x + ux * upperArmLen,
      y: shoulder.y + uy * upperArmLen,
      z: shoulder.z + uz * upperArmLen,
    };

    // Forearm
    const fx = ux * Math.cos(el.x) - uz * Math.sin(el.x);
    const fy = uy;
    const fz = ux * Math.sin(el.x) + uz * Math.cos(el.x);

    return {
      x: elbow.x + fx * foreArmLen,
      y: elbow.y + fy * foreArmLen,
      z: elbow.z + fz * foreArmLen,
    };
  }

  getBatFace() {
    // Return bat face normal and contact point for physics
    return {
      normal: this.batFaceAtContact,
      contactPoint: this.contactPoint,
      quality: this.contactQuality,
      timingError: this.timingError,
      shotType: this.shotType,
      power: this.swingPower,
      edge: this.edge,
      choice: this.choice,
      hand: this.handedness,
    };
  }

  getBatPosition() {
    return this.batTransform.position;
  }

  getBatRotation() {
    return this.batTransform.rotation;
  }

  isSwinging() {
    return this.state === BatterState.DOWNSWING || this.state === BatterState.CONTACT;
  }

  canCommit() {
    return this.state === BatterState.BACKLIFT || this.state === BatterState.DOWNSWING;
  }

  easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  easeOutQuad(t) { return 1 - (1 - t) * (1 - t); }

  normalize(v) {
    const len = Math.hypot(v.x, v.y);
    return len > 0 ? { x: v.x / len, y: v.y / len } : { x: 0, y: 0 };
  }

  reset() {
    this.strokeAge = -1; this.releaseAge = -1;
    this.state = BatterState.STANCE;
    this.t = 0;
    this.swingDirection = { x: 0, y: 0 };
    this.swingPower = 1.0;
    this.contactQuality = 'miss';
    this.edge = false;
    this.contactPending = false;
    this.delivery = null; this.choice = null; this.left = false; this.evade = false; this.leaveAmount = 0; this.evadeAmount = 0;
  }
}
