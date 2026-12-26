// Pads, leg before, keeper catches and good leaves. Pure rules, no drawing.
import {hitsStumps, stepBall, CFG} from './physics.js';
import {relativeLine} from './sides.js';

const HALF_WICKET = 0.133 + 0.036; // the ball only has to brush the outside stump
// Pads sit slightly to leg of the guard. Playing no shot moves them across a little less.
export const PADS = {low: -0.34, high: 0.05, height: 0.62};

export function hitsPads(at, hand = 'right', guard = 0) {
  const x = relativeLine(at.x, hand, guard);
  return at.y < PADS.height && x > PADS.low && x < PADS.high;
}

// A quick ball covers 25 cm in one step, enough to jump the stumps. Judge it exactly
// where it meets the pads, or a straight ball can be called missing.
export const PAD_Z = -0.1;
export function atPads(before, after) {
  if (before.z >= PAD_Z || after.z < PAD_Z) return null;
  const t = (PAD_Z - before.z) / (after.z - before.z);
  return {x: before.x + (after.x - before.x) * t, y: before.y + (after.y - before.y) * t, z: PAD_Z};
}

// Follows the ball on from the pads to see where it would have gone.
export function stumpsPath(ball) {
  const b = {...ball, pos: {...ball.pos}, vel: {...ball.vel}};
  for (let i = 0; i < 120; i++) {
    const before = {...b.pos};
    stepBall(b, 1 / 240);
    if (b.pos.z >= 0) return {hits: hitsStumps(before, b.pos, b.radius), x: b.pos.x, y: b.pos.y};
  }
  return {hits: false, x: b.pos.x, y: b.pos.y};
}

// The law: never out if it pitched outside leg stump. Outside off stump, only out if
// the batter offered no shot. It must be going on to hit the wicket.
export function legBefore({pitchX = null, impactX, hitting, over = false, shotOffered, hand = 'right'}) {
  if (pitchX !== null && relativeLine(pitchX, hand) < -HALF_WICKET) return {out: false, reason: 'Pitched outside leg'};
  const impact = relativeLine(impactX, hand);
  if (impact > HALF_WICKET && shotOffered) return {out: false, reason: 'Hit outside off'};
  if (!hitting) return {out: false, reason: over ? 'Going over the top' : 'Missing the stumps'};
  return {out: true, reason: shotOffered ? 'Leg before' : 'Leg before, no shot played'};
}

// An edge goes to the keeper too quickly to wait for the fielders' chase.
export function edgeCatch(ball, fielders) {
  const b = {...ball, pos: {...ball.pos}, vel: {...ball.vel}};
  if (b.vel.z <= 0) return null;
  for (let i = 0; i < 240 && !b.bouncedSinceHit; i++) {
    stepBall(b, 1 / 240);
    for (const f of fielders) {
      if (Math.abs(b.pos.z - f.z) > 0.25) continue;
      const reach = f.name === 'keeper' ? 1.15 : 1.0;
      if (Math.abs(b.pos.x - f.x) < reach && b.pos.y > 0.1 && b.pos.y < 2.2) return {by: f.name, time: (i + 1) / 240};
    }
  }
  return null;
}

export function leaveVerdict(at, path, hand = 'right') {
  const line = relativeLine(at.x, hand);
  if (!path.hits && line > 0.16 && line < 0.85) return 'Well left';
  if (!path.hits && at.y > 0.8 && Math.abs(line) < 0.3) return 'Well judged on length';
  return 'Left alone';
}
export const CONTACT_Z = CFG.contactZ;
