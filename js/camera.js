// camera.js - Camera system: first-person, classic, chase

import { State } from './state.js';
import { batPose } from './batPose.js';

export const CameraMode = {
  FIRST: 'first',
  CLASSIC: 'classic',
  CHASE: 'chase',
  BOWL: 'bowl',
  RUN: 'run',     // looking up the pitch while running
  SIDE: 'side',   // side-on at the crease for a close call
  WALK: 'walk',   // walking out to bat
};

export class CameraSystem {
  constructor(threeCamera) {
    this.camera = threeCamera;
    this.mode = CameraMode.FIRST;
    
    // First-person (helmet view)
    this.fp = {
      // Just behind the crease, so the ball is still in front of the eye when it
      // meets the bat (z = -1). x is mirrored for left-handers.
      eye: { x: -0.28, y: 1.8, z: 0.35 },
      yaw: 0, // radians, + = right
      pitch: 0,
      bobAmount: 0.005, // 5mm settled breath
      bobPhase: 0,
      trackingStiffness: 18, // k = 1 - exp(-dt*18)
    };
    
    // Classic third-person
    this.classic = {
      eye: { x: 0, y: 2.85, z: 8.0 },
      look: { x: 0, y: 0.55, z: -16 },
      distance: 8.0,
      height: 2.85,
    };
    
    // Chase camera
    this.chase = {
      eye: { x: 0, y: 4, z: 0 },
      look: { x: 0, y: 1, z: 0 },
      distance: 6,
      height: 4,
      blendProgress: 0,
      blendDuration: 0.55, // gentle blend from follow-through
    };
    
    // Current targets (smoothed)
    this.eyeTarget = { ...this.fp.eye };
    this.lookTarget = { x: 0, y: 1.5, z: -19 };
    
    this.helmetOn = true;
    this.headgear = null; // what the scene should draw in front of the eyes
  }

  setMode(mode) {
    if (mode === CameraMode.CHASE && this.mode !== mode) {
      this.chase.blendProgress = 0;
      this.chase.from = { ...this.eyeTarget };
    }
    if (mode === CameraMode.BOWL && this.mode !== mode) this.bowl = null; // cut, don't glide
    if (mode === CameraMode.RUN && this.mode !== mode) this.runYaw = null;
    this.mode = mode;
  }

  update(dt, gameState, batter, bowler, ball) {
    switch (this.mode) {
      case CameraMode.FIRST:
        this.updateFirstPerson(dt, gameState, batter, bowler, ball);
        break;
      case CameraMode.CLASSIC:
        this.updateClassic(dt, gameState, batter, bowler, ball);
        break;
      case CameraMode.BOWL:
        this.updateBowl(dt, gameState, ball);
        break;
      case CameraMode.CHASE:
        this.updateChase(dt, gameState, ball);
        break;
      case CameraMode.RUN:
        this.updateRun(dt, gameState, ball);
        break;
      case CameraMode.SIDE: {
        const z = gameState.closeEnd ?? -1.22;
        this.eyeTarget = { x: 6.5, y: 1.25, z: z - 0.6 };
        this.lookTarget = { x: 0, y: 0.75, z };
        break;
      }
      case CameraMode.WALK: {
        const p = gameState.walkProgress ?? 1, z = 0.35 + 54 * (1 - p) ** 1.25;
        const bob = State.reduceMotion ? 0 : Math.abs(Math.sin(p * 34)) * 0.035 * (1 - p);
        this.eyeTarget = { x: this.batterEye().x + 7 * (1 - p) ** 2, y: 1.8 + bob, z };
        this.lookTarget = { x: 0, y: 1.3, z: Math.min(-19, z - 25) };
        break;
      }
    }
    const inEyes = [CameraMode.FIRST, CameraMode.RUN, CameraMode.WALK].includes(this.mode);
    this.headgear = !inEyes || State.phase === 'replay' ? null : State.helmetOn ? 'helmet' : 'cap';
    
    // Smooth camera to targets
    this.smoothCamera(dt);
    this.applyToThreeCamera();
  }

  batterEye() {
    const e = this.fp.eye;
    return { x: (State.handedness === 'left' ? -e.x : e.x) + (State.guardX || 0), y: e.y, z: e.z };
  }

  updateFirstPerson(dt, gameState, batter, bowler, ball) {
    const fp = this.fp;
    const eye = this.batterEye();
    const pose = batPose(batter, ball.pos, -1, {reduceMotion:State.reduceMotion,seed:State.seed,phase:State.phase,length:bowler.length,headgear:State.helmetOn?'helmet':'cap'});
    if(!State.reduceMotion && batter.contactQuality==='sweet' && batter.strokeAge>0.12 && batter.strokeAge<0.26) {
      eye.y+=Math.sin((batter.strokeAge-0.12)/0.14*Math.PI*2)*0.012;
    }
    this.headRoll=pose.tilt.z;
    eye.x += pose.head.x; eye.y += pose.head.y; eye.z += pose.head.z;
    if (!State.reduceMotion) {
      fp.bobPhase += dt * 2;
      eye.y += Math.sin(fp.bobPhase) * fp.bobAmount * (gameState.phase==='guard'?1:0.25);
    }

    // Watch the bowler, then the ball. The head turns only so far while the ball
    // comes in, which keeps the pitch in the picture; after a hit it turns freely.
    let target = null, maxYaw = 0.9, maxUp = 0.3;
    if (gameState.phase === 'guard' || gameState.phase === 'runup') {
      target = { x: gameState.bowlerX || 0, y: 1.3, z: -19 };
    } else if (gameState.phase === 'flight') {
      target = ball.pos;
    } else if (gameState.phase === 'contact') {
      target = batter.strokeAge<0.27 ? batter.contactPoint : ball.pos; maxYaw = 2.2; maxUp = 0.7;
    }
    // A wicket: the head drops for a quiet second.
    if (gameState.phase === 'result' && gameState.outAt != null && !State.reduceMotion) target = { x: eye.x, y: 0.1, z: eye.z - 2.2 };
    if (target) {
      const dx = target.x - eye.x, dz = eye.z - target.z; // the bowler is at -z
      const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      const yaw = clamp(Math.atan2(dx, dz), -maxYaw, maxYaw);
      const pitch = clamp(Math.atan2(target.y - eye.y, Math.hypot(dx, dz)), -0.7, maxUp);
      const k = 1 - Math.exp(-dt * fp.trackingStiffness);
      fp.yaw = this.lerp(fp.yaw, yaw, k);
      fp.pitch = this.lerp(fp.pitch, pitch, k);
    }

    this.eyeTarget = eye;
    this.lookTarget = {
      x: eye.x + Math.sin(fp.yaw) * Math.cos(fp.pitch-pose.tilt.x) * 10,
      y: eye.y + Math.sin(fp.pitch-pose.tilt.x) * 10,
      z: eye.z - Math.cos(fp.yaw) * Math.cos(fp.pitch-pose.tilt.x) * 10,
    };
  }

  updateClassic(dt, gameState, batter, bowler, ball) {
    // Classic third-person behind batter
    this.eyeTarget = { ...this.classic.eye };
    this.lookTarget = { ...this.classic.look };
    
    // Slight follow of ball during flight
    if (gameState.phase === 'flight' && ball) {
      this.lookTarget.x = this.lerp(this.lookTarget.x, ball.pos.x * 0.3, 0.02);
      this.lookTarget.z = this.lerp(this.lookTarget.z, ball.pos.z * 0.3, 0.02);
    }
  }

  // The bowler's view: high enough behind the bowler to see the pitch over their head.
  // Runs in with them, then follows the ball down to the batter.
  updateBowl(dt, gameState, ball) {
    const phase = gameState.phase;
    let eye, look = { x: 0, y: 0.1, z: -4 };
    if (phase === 'guard' || phase === 'runup') {
      eye = { x: 0, y: 3.6, z: (gameState.bowlerZ ?? -25) - 6 };
    } else {
      eye = { x: 0.5, y: 2.9, z: -14 };
      look = { x: 0, y: 0.7, z: 0 };
      if (phase === 'contact') look = { x: ball.pos.x, y: Math.max(0.7, ball.pos.y), z: Math.max(-6, ball.pos.z) };
    }
    if (!this.bowl) this.bowl = { eye: { ...eye }, look: { ...look } };
    const k = 1 - Math.exp(-dt * (phase === 'runup' ? 9 : 4));
    for (const axis of ['x', 'y', 'z']) {
      this.bowl.eye[axis] = this.lerp(this.bowl.eye[axis], eye[axis], k);
      this.bowl.look[axis] = this.lerp(this.bowl.look[axis], look[axis], k);
    }
    this.eyeTarget = { ...this.bowl.eye };
    this.lookTarget = { ...this.bowl.look };
  }

  // Your own eyes as you run: mostly at the far crease, with a glance at the ball.
  updateRun(dt, gameState, ball) {
    const r = gameState.runner || { x: 0, z: -1.22, to: -18.9, moving: false };
    const bob = r.moving && !State.reduceMotion ? Math.abs(Math.sin(r.steps * Math.PI)) * 0.05 : 0;
    const eye = { x: r.x, y: 1.68 + bob, z: r.z };
    const ahead = { x: r.x * 0.5, y: 0.9, z: r.to + Math.sign(r.to - r.z || -1) * 3 };
    const want = Math.atan2(ahead.x - eye.x, eye.z - ahead.z);
    const ballYaw = Math.atan2(ball.pos.x - eye.x, eye.z - ball.pos.z);
    const turn = Math.atan2(Math.sin(ballYaw - want), Math.cos(ballYaw - want));
    const yaw = want + Math.max(-0.45, Math.min(0.45, turn)) * 0.6;
    if (this.runYaw === undefined || this.runYaw === null) this.runYaw = yaw;
    const step = Math.atan2(Math.sin(yaw - this.runYaw), Math.cos(yaw - this.runYaw));
    this.runYaw += step * (1 - Math.exp(-dt * 7));
    this.eyeTarget = eye;
    this.lookTarget = { x: eye.x + Math.sin(this.runYaw) * 10, y: eye.y - 1.0, z: eye.z - Math.cos(this.runYaw) * 10 };
  }

  updateChase(dt, gameState, ball) {
    if (!ball) return;
    
    // Blend from follow-through position to chase position
    this.chase.blendProgress = Math.min(this.chase.blendProgress + dt / this.chase.blendDuration, 1);
    const blend = this.easeOutCubic(this.chase.blendProgress);
    
    // Chase camera: sit BEHIND the ball along its direction of travel
    const sp = Math.hypot(ball.vel.x, ball.vel.z);
    if (sp > 1.5) { this.chase.dirx = ball.vel.x / sp; this.chase.dirz = ball.vel.z / sp; }
    const dirx = this.chase.dirx || 0;
    const dirz = this.chase.dirz || -1;
    const dist = this.chase.distance;

    const chaseEye = {
      x: ball.pos.x - dirx * dist,
      y: Math.max(1.7, ball.pos.y + 2.2),
      z: ball.pos.z - dirz * dist,
    };

    const chaseLook = {
      x: ball.pos.x + dirx * 1.5,
      y: Math.max(0.4, ball.pos.y * 0.7),
      z: ball.pos.z + dirz * 1.5,
    };

    // Near rope: drop to a low, side-on view of the ball crossing the line
    const distToRope = Math.hypot(ball.pos.x, ball.pos.z);
    if (distToRope > 55) {
      chaseEye.x = ball.pos.x - dirx * 9 - dirz * 5;
      chaseEye.y = Math.max(1.4, ball.pos.y + 0.8);
      chaseEye.z = ball.pos.z - dirz * 9 + dirx * 5;
      chaseLook.y = 0.5;
    }
    
    // Blend from wherever the camera was when the ball was hit
    const fpEye = this.chase.from;
    const fpLook = { x: ball.pos.x, y: ball.pos.y, z: ball.pos.z };
    
    this.eyeTarget = {
      x: this.lerp(fpEye.x, chaseEye.x, blend),
      y: this.lerp(fpEye.y, chaseEye.y, blend),
      z: this.lerp(fpEye.z, chaseEye.z, blend),
    };
    
    this.lookTarget = {
      x: this.lerp(fpLook.x, chaseLook.x, blend),
      y: this.lerp(fpLook.y, chaseLook.y, blend),
      z: this.lerp(fpLook.z, chaseLook.z, blend),
    };
  }

  smoothCamera(dt) {
    const k = 1 - Math.exp(-dt * 15); // fast smoothing
    this.camera.position.x = this.lerp(this.camera.position.x, this.eyeTarget.x, k);
    this.camera.position.y = this.lerp(this.camera.position.y, this.eyeTarget.y, k);
    this.camera.position.z = this.lerp(this.camera.position.z, this.eyeTarget.z, k);
  }

  applyToThreeCamera() {
    this.camera.position.set(this.eyeTarget.x, this.eyeTarget.y, this.eyeTarget.z);
    this.camera.lookAt(this.lookTarget.x, this.lookTarget.y, this.lookTarget.z);
    if(this.mode===CameraMode.FIRST)this.camera.rotateZ(this.headRoll||0);
  }

  // Project a 3D point to screen coordinates (for grille path checking)
  projectToScreen(point, width, height) {
    const vector = this.camera.position.clone().set(point.x, point.y, point.z);
    vector.project(this.camera);
    return {
      x: (vector.x * 0.5 + 0.5) * width,
      y: (-vector.y * 0.5 + 0.5) * height,
    };
  }

  setHelmetVisible(on) { this.helmetOn = on; }

  lerp(a, b, t) { return a + (b - a) * t; }
  easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
}