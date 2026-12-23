// bowlerControl.js - Player-controlled bowling input (pure logic, no DOM/three)
// Simplified v2 scope (see .hermes/plans/2026-12-23_cricfun-v2-full-game-design.md,
// section 8 risk note): a single drag sets line (left/right) and length
// (how far up the drag travels), release is graded by the shared timing
// gauge at the moment of release relative to an ideal release window -
// exactly mirroring the batting swipe-and-time mechanic so skill transfers
// between roles. The original stretch spec (continuous run-up camera +
// separate hold gesture) is deferred; this is the documented fallback.
import { gradeTiming, accuracyFromGrade } from './timingGauge.js';

export class BowlerControl {
  constructor() {
    this.active = false;
    this.startX = 0;
    this.startY = 0;
    this.releaseWindowMs = 650; // ideal release happens this long after drag start
    this.dragStartTime = 0;
  }

  startAim(x, y, timeMs) {
    this.active = true;
    this.startX = x;
    this.startY = y;
    this.dragStartTime = timeMs;
  }

  // Called on release (pointerup). dx/dy = total drag distance, releaseTimeMs
  // = timestamp of release. Returns intended line/length plus accuracy.
  release(dx, dy, releaseTimeMs) {
    this.active = false;

    // Line: horizontal drag maps to -1 (leg side) .. +1 (off side)
    const line = Math.max(-1, Math.min(1, dx / 120));
    // Length: vertical drag maps to 0 (short) .. 1 (full/yorker); more
    // upward drag (negative dy in screen space) = fuller length.
    const length = Math.max(0, Math.min(1, -dy / 160));

    const timingErrorMs = (releaseTimeMs - this.dragStartTime) - this.releaseWindowMs;
    const quality = gradeTiming(timingErrorMs);
    const accuracy = accuracyFromGrade(quality);

    return { line, length, timingErrorMs, quality, accuracy };
  }

  cancel() {
    this.active = false;
  }
}
