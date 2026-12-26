// input.js - Swipe/tap/keyboard input handling

import { State } from './state.js';

export class InputManager {
  constructor(canvas, onSwingCommit, onViewToggle, onSwingRefine = () => {}) {
    this.canvas = canvas;
    this.onSwingCommit = onSwingCommit;
    this.onViewToggle = onViewToggle;
    this.onSwingRefine = onSwingRefine;
    
    // Pointer state
    this.pointer = {
      down: false,
      startX: 0,
      startY: 0,
      currentX: 0,
      currentY: 0,
      startTime: 0,
      committed: false,
      commitTime: 0,
      commitDir: { x: 0, y: 0 },
      hasMoved: false,
    };
    
    this.enabled = true; // off while the player is bowling

    // Commit threshold (40px per plan)
    this.commitThreshold = 40;
    this.directionSampleDuration = 60; // ms
    this.tapRadius = 12; // px a thumb may wobble and still be a tap
    this.samples = []; // recent finger positions, for swipe speed
    
    // Keyboard
    this.keys = {
      ArrowLeft: false,
      ArrowRight: false,
      ArrowUp: false,
      ArrowDown: false,
      Space: false,
    };
    this.keyboardDirection = { x: 0, y: 0 };
    this.keyboardSwingPending = false;
    
    this.bindEvents();
  }

  bindEvents() {
    // Pointer events (touch + mouse)
    this.canvas.addEventListener('pointerdown', this.onPointerDown.bind(this));
    this.canvas.addEventListener('pointermove', this.onPointerMove.bind(this));
    this.canvas.addEventListener('pointerup', this.onPointerUp.bind(this));
    this.canvas.addEventListener('pointercancel', this.onPointerCancel.bind(this));
    this.canvas.addEventListener('pointerleave', this.onPointerCancel.bind(this));
    
    // Keyboard
    window.addEventListener('keydown', this.onKeyDown.bind(this));
    window.addEventListener('keyup', this.onKeyUp.bind(this));
    
    // View toggle button
    const viewBtn = document.getElementById('viewToggle');
    if (viewBtn) {
      viewBtn.addEventListener('click', () => this.onViewToggle());
    }
    
    // Prevent context menu
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());
  }

  onPointerDown(e) {
    // A thumb may rest on the screen before the ball is bowled
    if (!this.enabled) return;
    if (!['guard', 'runup', 'flight'].includes(State.phase)) return;
    
    e.preventDefault();
    this.canvas.setPointerCapture(e.pointerId);
    
    this.pointer = {
      down: true,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
      startTime: e.timeStamp,
      committed: false,
      commitTime: 0,
      commitDir: { x: 0, y: 0 },
      hasMoved: false,
      pointerId: e.pointerId,
      downInFlight: State.phase === 'flight',
    };
    this.samples = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }];
  }

  onPointerMove(e) {
    if (!this.pointer.down || this.pointer.pointerId !== e.pointerId) return;
    
    this.pointer.currentX = e.clientX;
    this.pointer.currentY = e.clientY;
    this.samples.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    this.samples = this.samples.filter(s => e.timeStamp - s.t <= 80);
    
    if (State.phase !== 'flight') {
      // Not bowled yet: the swipe will start from wherever the thumb is
      this.pointer.startX = e.clientX;
      this.pointer.startY = e.clientY;
      return;
    }
    this.pointer.hasMoved = true;
    
    const dx = this.pointer.currentX - this.pointer.startX;
    const dy = this.pointer.currentY - this.pointer.startY;
    const dist = Math.hypot(dx, dy);
    
    // Check commit threshold (40px)
    if (!this.pointer.committed && dist >= this.commitThreshold) {
      this.commitSwing(e.timeStamp, dx, dy);
    }
    
    // The swing has started, but keep reading direction and power for 60ms
    if (this.pointer.committed && e.timeStamp - this.pointer.commitTime <= this.directionSampleDuration) {
      this.onSwingRefine(this.shotDirection(dx, dy), this.swipePower(dist));
    }
  }

  onPointerUp(e) {
    if (!this.pointer.down || this.pointer.pointerId !== e.pointerId) return;
    
    this.canvas.releasePointerCapture(e.pointerId);
    
    if (!this.pointer.committed && State.phase === 'flight') {
      const dx = this.pointer.currentX - this.pointer.startX;
      const dy = this.pointer.currentY - this.pointer.startY;
      if (Math.hypot(dx, dy) > this.tapRadius) {
        this.commitSwing(e.timeStamp, dx, dy); // short swipe
      } else if (this.pointer.downInFlight) {
        // Tap = deterministic block
        this.onSwingCommit({
          direction: { x: 0, y: 0.2 }, // straight back towards the bowler
          power: 0.2,
          commitTime: e.timeStamp,
          isTap: true,
        });
      }
    }
    
    this.pointer.down = false;
  }

  onPointerCancel(e) {
    if (!this.pointer.down || this.pointer.pointerId !== e.pointerId) return;
    
    this.canvas.releasePointerCapture(e.pointerId);
    // Interrupted swipe cancels without swinging
    this.pointer.down = false;
  }

  commitSwing(commitTime, dx, dy) {
    this.pointer.committed = true;
    this.pointer.commitTime = commitTime;
    this.pointer.commitDir = this.shotDirection(dx, dy);
    
    this.onSwingCommit({
      direction: this.pointer.commitDir,
      power: this.swipePower(Math.hypot(dx, dy)),
      commitTime: commitTime,
      isTap: false,
    });
  }

  // Screen y grows downwards; shot y grows upwards.
  shotDirection(dx, dy) {
    const dist = Math.hypot(dx, dy);
    return dist > 0 ? { x: dx / dist, y: -dy / dist } : { x: 0, y: 0 };
  }

  // Power comes from how fast the finger moves, or how far. The swing starts after
  // only 40px, so distance alone made every normal swipe a soft block.
  // Gentle swipe = 0.35 (along the ground), quick flick = 1.
  swipePower(dist) {
    const a = this.samples[0], b = this.samples[this.samples.length - 1];
    const speed = Math.hypot(b.x - a.x, b.y - a.y) / Math.max(8, b.t - a.t); // px per ms
    const effort = Math.max((speed - 0.3) / 1.2, (dist - 40) / 180);
    return 0.35 + 0.65 * Math.max(0, Math.min(1, effort));
  }

  onKeyDown(e) {
    if (!this.enabled) return;
    if (e.code in this.keys) {
      this.keys[e.code] = true;
      this.updateKeyboardDirection();
      
      if (e.code === 'Space' && State.phase === 'flight' && !this.keyboardSwingPending) {
        this.keyboardSwingPending = true;
        // Space = swing with current keyboard direction
        this.onSwingCommit({
          direction: { ...this.keyboardDirection },
          power: 0.8,
          commitTime: performance.now(),
          isTap: false,
        });
      }
      
      if (e.code === 'KeyV') {
        this.onViewToggle();
      }
    }
  }

  onKeyUp(e) {
    if (!this.enabled) return;
    if (e.code in this.keys) {
      this.keys[e.code] = false;
      this.updateKeyboardDirection();
      
      if (e.code === 'Space') {
        this.keyboardSwingPending = false;
      }
    }
  }

  updateKeyboardDirection() {
    let x = 0, y = 0;
    if (this.keys.ArrowLeft) x -= 1;
    if (this.keys.ArrowRight) x += 1;
    if (this.keys.ArrowUp) y += 1;
    if (this.keys.ArrowDown) y -= 1;
    
    const len = Math.hypot(x, y);
    this.keyboardDirection = len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
  }

  // Get current drag visual state for timing ring
  getDragVisual() {
    if (!this.pointer.down) return null;
    
    const dx = this.pointer.currentX - this.pointer.startX;
    const dy = this.pointer.currentY - this.pointer.startY;
    const dist = Math.hypot(dx, dy);
    
    return {
      active: true,
      x: dx,
      y: dy,
      dist: dist,
      committed: this.pointer.committed,
      commitProgress: this.pointer.committed 
        ? Math.min((performance.now() - this.pointer.commitTime) / this.directionSampleDuration, 1)
        : Math.min(dist / this.commitThreshold, 1),
    };
  }

  reset() {
    this.pointer = {
      down: false,
      startX: 0, startY: 0,
      currentX: 0, currentY: 0,
      startTime: 0,
      committed: false,
      commitTime: 0,
      commitDir: { x: 0, y: 0 },
      hasMoved: false,
    };
    this.samples = [];
    this.keyboardSwingPending = false;
  }
}