// batter.js - Batter backlift, shot animations, follow-through (pure logic)
import { CFG } from './physics.js';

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
    this.batFaceAtContact = { x: 0, y: 0, z: 1 }; // normal vector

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
    this.releaseTime = releaseTime;
    this.swingDirection = { x: 0, y: 0 };
    this.swingPower = 1.0;
    this.contactQuality = 'miss';
    this.edge = false;
    this.timingError = 0;
  }

  commitSwing(direction, power, commitTime) {
    // Called when player commits (40px drag threshold)
    this.swingDirection = this.normalize(direction);
    this.swingPower = Math.max(0, Math.min(1.5, power));
    this.commitTime = commitTime;
    this.state = BatterState.DOWNSWING;
    this.t = 0;

    // Determine shot type from direction
    this.shotType = this.determineShotType(this.swingDirection, this.swingPower);
  }

  determineShotType(dir, power) {
    // dir: x = off/leg (+x = off for right-hander), y = loft/ground (+y = loft)
    const mirror = this.handedness === 'left' ? -1 : 1;
    const absX = Math.abs(dir.x);
    const absY = Math.abs(dir.y);

    if (power < 0.3) return ShotType.BLOCK;
    if (absY > 0.7) return ShotType.LOFT; // lofted attack
    if (absX > 0.7) {
      return dir.x * mirror > 0 ? ShotType.CUT : ShotType.PULL; // off/leg (mirrored for lefty)
    }
    if (dir.y < -0.3) return ShotType.SWEEP; // along ground cross-bat
    return ShotType.DRIVE; // straight
  }

  update(dt, ballPos, idealContactTime) {
    this.t += dt;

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
        if (!this.contactResolved) this.updateContact(ballPos, idealContactTime);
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
    const swingArc = Math.PI * 0.6 * this.swingPower;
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
      this.contactResolved = false;
      this.t = 0;
    }
  }

  updateContact(ballPos, idealContactTime) {
    this.contactResolved = true;
    // Calculate timing error
    const actualContactTime = this.commitTime + 0.12;
    this.timingError = (actualContactTime - idealContactTime) * 1000; // ms

    // Determine contact quality
    const absError = Math.abs(this.timingError);
    if (absError <= 55) this.contactQuality = 'sweet';
    else if (absError <= 110) this.contactQuality = 'good';
    else if (absError <= 180) this.contactQuality = 'ok';
    else this.contactQuality = 'miss';

    // Bat face at contact - should face the ball
    // Adjust based on timing: early pulls leg, late pushes off
    const timingAdjust = this.timingError / 1000 * 0.5; // radians per ms
    this.joints.spine.z += timingAdjust;

    // Contact point
    this.contactPoint = { ...ballPos };

    // Bat face normal (where ball will go)
    const m = this.handedness === 'left' ? -1 : 1;
    const faceYaw = this.joints.spine.z + this.swingDirection.x * 0.5 * m;
    const facePitch = this.swingDirection.y * 0.4;
    this.batFaceAtContact = {
      x: Math.sin(faceYaw),
      y: Math.sin(facePitch),
      z: Math.cos(faceYaw) * Math.cos(facePitch),
    };

    // Edge chance: bad match between shot and line/height
    // Cross-bat to yorker raises edge chance
    const isCrossBat = this.shotType === ShotType.CUT || this.shotType === ShotType.PULL || this.shotType === ShotType.SWEEP;
    const isYorkerish = ballPos && ballPos.y < 0.5;
    if (isCrossBat && isYorkerish && Math.random() < 0.30) {
      this.edge = true;
    }

    // Brief freeze frame on sweet hit
    const freezeTime = this.contactQuality === 'sweet' ? 0.06 : 0;
    if (this.t >= freezeTime) {
      this.state = BatterState.FOLLOWTHROUGH;
      this.t = 0;
    }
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
    // Return to stance over 0.5s
    const progress = Math.min(this.t / 0.5, 1);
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
    const wr = side === 'L' ? this.joints.wristL : this.joints.wristR;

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
    this.state = BatterState.STANCE;
    this.t = 0;
    this.swingDirection = { x: 0, y: 0 };
    this.swingPower = 1.0;
    this.contactQuality = 'miss';
    this.edge = false;
  }
}
