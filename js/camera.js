// camera.js - Camera system: first-person, classic, chase

import { State } from './state.js';

export const CameraMode = {
  FIRST: 'first',
  CLASSIC: 'classic',
  CHASE: 'chase',
};

export class CameraSystem {
  constructor(threeCamera) {
    this.camera = threeCamera;
    this.mode = CameraMode.FIRST;
    
    // First-person (helmet view)
    this.fp = {
      eye: { x: -0.28, y: 1.62, z: -1.0 }, // batter eye from plan
      look: { x: 0, y: 1.55, z: -19.0 }, // bowler's hand at release
      bobAmount: 0.02, // 2cm crouch bob
      bobPhase: 0,
      trackingStiffness: 12, // critically damped k = 1 - exp(-dt*12)
      maxPitch: Math.PI / 3, // 60 deg up/down
      maxYaw: Math.PI / 2.5, // ~72 deg left/right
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
      blendDuration: 0.35, // 350ms blend from follow-through
    };
    
    // Current targets (smoothed)
    this.eyeTarget = { ...this.fp.eye };
    this.lookTarget = { ...this.fp.look };
    
    // Helmet overlay (DOM)
    this.helmetElement = null;
    this.helmetOn = true;
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === CameraMode.CHASE) {
      this.chase.blendProgress = 0;
    }
    // Sync helmet visibility
    this.setHelmetVisible(mode === CameraMode.FIRST);
  }

  update(dt, gameState, batter, bowler, ball) {
    switch (this.mode) {
      case CameraMode.FIRST:
        this.updateFirstPerson(dt, gameState, batter, bowler, ball);
        break;
      case CameraMode.CLASSIC:
        this.updateClassic(dt, gameState, batter, bowler, ball);
        break;
      case CameraMode.CHASE:
        this.updateChase(dt, gameState, ball);
        break;
    }
    
    // Smooth camera to targets
    this.smoothCamera(dt);
    this.applyToThreeCamera();
  }

  updateFirstPerson(dt, gameState, batter, bowler, ball) {
    const fp = this.fp;
    
    // Crouch bob (2cm)
    fp.bobPhase += dt * 2;
    const bobY = Math.sin(fp.bobPhase) * fp.bobAmount;
    
    // Base eye position at batter's eye
    const baseEye = {
      x: -0.28,
      y: 1.62 + bobY,
      z: -1.0,
    };
    
    // Look target depends on phase
    switch (gameState.phase) {
      case 'guard':
      case 'runup':
        // Look at bowler's hand/run-up
        const handPos = bowler.getHandPosition ? bowler.getHandPosition() : { x: 0, y: 2.2, z: -19.0 };
        fp.look.x = this.lerp(fp.look.x, handPos.x, 0.05);
        fp.look.y = this.lerp(fp.look.y, handPos.y, 0.05);
        fp.look.z = this.lerp(fp.look.z, handPos.z, 0.05);
        break;
        
      case 'flight':
        // Track ball with critically damped spring
        if (ball) {
          const k = 1 - Math.exp(-dt * fp.trackingStiffness);
          fp.look.x = this.lerp(fp.look.x, ball.pos.x, k);
          fp.look.y = this.lerp(fp.look.y, ball.pos.y, k);
          fp.look.z = this.lerp(fp.look.z, ball.pos.z, k);
          
          // Clamp pitch/yaw so pitch never leaves frame before contact
          this.clampLookDirection(fp.look, baseEye);
        }
        break;
        
      case 'contact':
      case 'chase':
        // Continue tracking ball
        if (ball) {
          const k = 1 - Math.exp(-dt * fp.trackingStiffness);
          fp.look.x = this.lerp(fp.look.x, ball.pos.x, k);
          fp.look.y = this.lerp(fp.look.y, ball.pos.y, k);
          fp.look.z = this.lerp(fp.look.z, ball.pos.z, k);
        }
        break;
        
      case 'followthrough':
        // Head turns with ball
        if (ball) {
          const k = 1 - Math.exp(-dt * 8); // slightly slower
          fp.look.x = this.lerp(fp.look.x, ball.pos.x, k);
          fp.look.y = this.lerp(fp.look.y, ball.pos.y, k);
          fp.look.z = this.lerp(fp.look.z, ball.pos.z, k);
        }
        break;
    }
    
    this.eyeTarget = baseEye;
    this.lookTarget = { ...fp.look };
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

  updateChase(dt, gameState, ball) {
    if (!ball) return;
    
    // Blend from follow-through position to chase position
    this.chase.blendProgress = Math.min(this.chase.blendProgress + dt / this.chase.blendDuration, 1);
    const blend = this.easeOutCubic(this.chase.blendProgress);
    
    // Chase camera: 6m behind and 4m above ball, never below 1.5m
    const targetHeight = Math.max(1.5, this.chase.height);
    const behindX = -ball.vel.x * 0.1; // slight lead
    const behindZ = -ball.vel.z * 0.1;
    
    const chaseEye = {
      x: ball.pos.x + behindX,
      y: targetHeight,
      z: ball.pos.z + behindZ - this.chase.distance,
    };
    
    const chaseLook = {
      x: ball.pos.x,
      y: Math.max(0.5, ball.pos.y),
      z: ball.pos.z,
    };
    
    // Near rope: drop to low side view
    const distToRope = Math.hypot(ball.pos.x, ball.pos.z);
    if (distToRope > 55) {
      chaseEye.y = Math.max(1.5, ball.pos.y + 1);
      chaseEye.z = ball.pos.z - 8;
      chaseLook.y = 0.5;
    }
    
    // Blend from first-person position
    const fpEye = { x: -0.28, y: 1.62, z: -1.0 };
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
  }

  clampLookDirection(look, eye) {
    // Calculate direction vector
    const dx = look.x - eye.x;
    const dy = look.y - eye.y;
    const dz = look.z - eye.z;
    const horizDist = Math.hypot(dx, dz);
    
    // Clamp pitch (vertical)
    const maxDyUp = Math.tan(this.fp.maxPitch) * horizDist;
    const maxDyDown = Math.tan(this.fp.maxPitch) * horizDist;
    look.y = Math.max(eye.y - maxDyDown, Math.min(eye.y + maxDyUp, look.y));
    
    // Clamp yaw (horizontal) - don't let ball go off screen
    if (horizDist > 0.001) {
      const angle = Math.atan2(dx, dz);
      const maxAngle = this.fp.maxYaw;
      const clampedAngle = Math.max(-maxAngle, Math.min(maxAngle, angle));
      if (angle !== clampedAngle) {
        const newDx = Math.sin(clampedAngle) * horizDist;
        const newDz = Math.cos(clampedAngle) * horizDist;
        look.x = eye.x + newDx;
        look.z = eye.z + newDz;
      }
    }
  }

  // Helmet grille overlay (DOM/SVG)
  createHelmetOverlay(container) {
    if (this.helmetElement) return;
    
    this.helmetElement = document.createElement('div');
    this.helmetElement.id = 'helmet-overlay';
    this.helmetElement.style.cssText = `
      position: fixed; inset: 0; pointer-events: none; z-index: 15;
      background: 
        /* Peak at top */
        linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, transparent 8%),
        /* Grille bars in lower third only */
        repeating-linear-gradient(
          to bottom,
          transparent 0%,
          transparent 28%,
          rgba(0,0,0,0.45) 28%,
          rgba(0,0,0,0.45) 30%,
          transparent 30%,
          transparent 33%,
          rgba(0,0,0,0.45) 33%,
          rgba(0,0,0,0.45) 35%
        );
    `;
    container.appendChild(this.helmetElement);
  }

  setHelmetVisible(on) {
    this.helmetOn = on;
    if (this.helmetElement) {
      this.helmetElement.style.display = on ? 'block' : 'none';
    }
  }

  lerp(a, b, t) { return a + (b - a) * t; }
  easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
}