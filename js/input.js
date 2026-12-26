// input.js - Swipe/tap/keyboard input handling

import { State } from './state.js';

export class InputManager {
  constructor(canvas, onSwingCommit, onViewToggle) {
    this.canvas = canvas;
    this.onSwingCommit = onSwingCommit;
    this.onViewToggle = onViewToggle;
    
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
    
    // Commit threshold (40px per plan)
    this.commitThreshold = 40;
    this.directionSampleDuration = 60; // ms
    this.directionSamples = [];
    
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
    if (State.phase !== 'flight') return; // Only accept input during flight
    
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
    };
    this.directionSamples = [];
  }

  onPointerMove(e) {
    if (!this.pointer.down || this.pointer.pointerId !== e.pointerId) return;
    if (State.phase !== 'flight') return;
    
    this.pointer.currentX = e.clientX;
    this.pointer.currentY = e.clientY;
    this.pointer.hasMoved = true;
    
    const dx = this.pointer.currentX - this.pointer.startX;
    const dy = this.pointer.currentY - this.pointer.startY;
    const dist = Math.hypot(dx, dy);
    
    // Check commit threshold (40px)
    if (!this.pointer.committed && dist >= this.commitThreshold) {
      this.commitSwing(e.timeStamp, dx, dy);
    }
    
    // Sample direction for 60ms after commit
    if (this.pointer.committed) {
      const timeSinceCommit = e.timeStamp - this.pointer.commitTime;
      if (timeSinceCommit <= this.directionSampleDuration) {
        this.directionSamples.push({ dx, dy, t: timeSinceCommit });
      }
    }
  }

  onPointerUp(e) {
    if (!this.pointer.down || this.pointer.pointerId !== e.pointerId) return;
    
    this.canvas.releasePointerCapture(e.pointerId);
    
    // Tap (no drag) = deterministic block
    if (!this.pointer.hasMoved && !this.pointer.committed) {
      this.onSwingCommit({
        direction: { x: 0, y: 0.2 }, // straight back towards the bowler
        power: 0.2,
        commitTime: e.timeStamp,
        isTap: true,
      });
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
    
    // Normalize direction. Screen y grows downwards; shot y grows upwards.
    const dist = Math.hypot(dx, dy);
    const dir = dist > 0 ? { x: dx / dist, y: -dy / dist } : { x: 0, y: 0 };
    this.pointer.commitDir = dir;
    
    // Power from drag distance (capped)
    const maxDrag = 200;
    const power = Math.min(dist / maxDrag, 1.5); // allow over-swing
    
    this.onSwingCommit({
      direction: dir,
      power: Math.max(0.1, power), // minimum power
      commitTime: commitTime,
      isTap: false,
    });
  }

  onKeyDown(e) {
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
    this.directionSamples = [];
    this.keyboardSwingPending = false;
  }
}