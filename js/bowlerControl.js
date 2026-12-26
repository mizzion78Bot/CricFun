// bowlerControl.js - Player-controlled bowling (pure logic, no DOM/three)
// One gesture: press and hold to run in, drag to move the target on the pitch, let go
// as the ring closes. Letting go on time puts the ball on the target. Early lets it go
// too full, late drags it down short, and both spray it sideways.
import { gradeTiming, accuracyFromGrade } from './timingGauge.js';

export const RUNUP_TIME = 1.2;   // s
const GATHER_TIME = 0.25;        // s, the jump before release (see bowler.js)
export const MIN_HOLD_MS = 300;  // a shorter touch was not meant as a ball

const START_LENGTH = 0.45;       // where the target starts: a good length
const SHORTEST = -11, FULLEST = -1.6; // z of the target at length 0 and 1
const MAX_LINE = 0.7;            // m either side of middle stump at line -1 and 1
export const WIDE_LINE = 0.85;   // m from middle stump

// Speed in m/s. Quicker is harder to hit and harder to control.
export const PACES = {
  slow: { speed: 22, wildness: 0.8 },
  medium: { speed: 28, wildness: 1 },
  fast: { speed: 34, wildness: 1.25 },
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Names a ball by where it pitches (z) and its speed.
export function describeDelivery(z, speed) {
  if (z > -0.9) return { type: 'full_toss', label: 'FULL TOSS' };
  if (z > -2.4) return { type: 'yorker', label: 'YORKER' };
  if (z > -4.3) return { type: 'half_volley', label: 'FULL' };
  if (z < -8.8) {
    return speed >= PACES.medium.speed ? { type: 'bouncer', label: 'BOUNCER' } : { type: 'long_hop', label: 'SHORT' };
  }
  return { type: speed < PACES.medium.speed ? 'slower' : 'stock', label: 'GOOD LENGTH' };
}

export class BowlerControl {
  constructor() {
    this.active = false;
    this.startX = 0;
    this.startY = 0;
    this.releaseWindowMs = (RUNUP_TIME + GATHER_TIME) * 1000; // ideal time from press to release
    this.dragStartTime = 0;
  }

  startAim(x, y, timeMs) {
    this.active = true;
    this.startX = x;
    this.startY = y;
    this.dragStartTime = timeMs;
  }

  // Target from the drag so far. line: -1 (screen left) .. 1 (screen right).
  // length: 0 (short) .. 1 (yorker); dragging up the screen is fuller.
  aim(dx, dy) {
    return {
      line: clamp(dx / 120, -1, 1),
      length: clamp(START_LENGTH - dy / 220, 0, 1),
    };
  }

  // Called on release (pointerup). dx/dy = total drag distance, releaseTimeMs
  // = timestamp of release. Returns intended line/length plus accuracy.
  release(dx, dy, releaseTimeMs) {
    this.active = false;
    const timingErrorMs = (releaseTimeMs - this.dragStartTime) - this.releaseWindowMs;
    const quality = gradeTiming(timingErrorMs);
    return { ...this.aim(dx, dy), timingErrorMs, quality, accuracy: accuracyFromGrade(quality) };
  }

  cancel() {
    this.active = false;
  }
}

// Aim (-1..1, 0..1) to places on the ground. The bowler looks down +z, so the right of
// the screen is -x.
export function targetOnPitch({ line, length }) {
  return { line: -line * MAX_LINE, length: SHORTEST + (FULLEST - SHORTEST) * length };
}

// The ball that really comes out: the target, plus the error from letting go off time.
export function planDelivery(release, paceName, rng) {
  const { speed, wildness } = PACES[paceName];
  const target = targetOnPitch(release);
  const wild = (1 - release.accuracy) * wildness;
  const side = rng() < 0.5 ? -1 : 1;
  const length = clamp(target.length - Math.sign(release.timingErrorMs) * wild * 5, -13, 3);
  const line = target.line + side * wild * (0.3 + 0.4 * rng());
  return { ...describeDelivery(length, speed), pace: speed, line, length };
}
