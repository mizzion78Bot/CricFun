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

    // Clamp pitch (vertical) — keep ball in frame release→contact
    const maxDyUp = Math.tan(this.fp.maxPitch) * horizDist;
    const maxDyDown = Math.tan(this.fp.maxPitch) * horizDist;
    look.y = Math.max(eye.y - maxDyDown, Math.min(eye.y + maxDyUp, look.y));

    // Clamp yaw (horizontal) - don't let ball go off screen
    if (horizDist > 0.001) {
      // The pitch is along negative Z from the batter, not positive Z.
      const angle = Math.atan2(dx, -dz);
      const maxAngle = this.fp.maxYaw;
      const clampedAngle = Math.max(-maxAngle, Math.min(maxAngle, angle));
      if (angle !== clampedAngle) {
        const newDx = Math.sin(clampedAngle) * horizDist;
        const newDz = -Math.cos(clampedAngle) * horizDist;
        look.x = eye.x + newDx;
        look.z = eye.z + newDz;
      }
    }
  }

  // Project a 3D point to screen coordinates (for grille path checking)
  projectToScreen(point, width, height) {
    const vector = new THREE.Vector3(point.x, point.y, point.z);
    vector.project(this.camera);
    return {
      x: (vector.x * 0.5 + 0.5) * width,
      y: (-vector.y * 0.5 + 0.5) * height,
    };
  }

  // Check if ball's projected screen position crosses the helmet grille bars
  // Grille bars are in the lower third of the screen; ball must not pass through them
  ballCrossesGrille(ballPos, width, height) {
    if (!this.helmetOn || !ballPos) return false;
    const screen = this.projectToScreen(ballPos, width, height);
    // Grille occupies lower third (from 66% to 100% height)
    // Bars at approximately 28-30% and 33-35% from top (lower third area)
    const grilleTop = height * 0.60;
    if (screen.y < grilleTop) return false; // Ball above grille area
    // Ball is in grille zone — check if it's within the horizontal centre where bars are
    return screen.x > width * 0.30 && screen.x < width * 0.70;
  }

  // Helmet grille overlay (DOM/SVG)
  createHelmetOverlay(container) {
    if (this.helmetElement) return;
    
    this.helmetElement = document.createElement('div');
    this.helmetElement.id = 'helmet-overlay';
    // NOTE: percentage stops inside repeating-linear-gradient repeat the whole
    // 62%->70% span across the ENTIRE element (that painted full-screen bars and
    // hid the pitch). Use a px-period bar tile clipped to the lower 34% via
    // background-size/position instead.
    this.helmetElement.style.cssText = `
      position: fixed; inset: 0; pointer-events: none; z-index: 8;
      background-image:
        /* Peak at top — dark brim */
        linear-gradient(to bottom, rgba(0,0,0,0.55) 0%, transparent 100%),
        /* Grille bars: thin dark tile, only bottom third */
        repeating-linear-gradient(
          to bottom,
          transparent 0px,
          transparent 16px,
          rgba(0,0,0,0.28) 16px,
          rgba(0,0,0,0.28) 18px
        );
      background-size: 100% 6%, 100% 24%;
      background-position: 0 0, 0 100%;
      background-repeat: no-repeat, no-repeat;
      /* Slight vignette around edges for helmet feel */
      mask-image: radial-gradient(circle at 50% 50%, rgba(0,0,0,1) 65%, rgba(0,0,0,0) 100%);
      -webkit-mask-image: radial-gradient(circle at 50% 50%, rgba(0,0,0,1) 65%, rgba(0,0,0,0) 100%);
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