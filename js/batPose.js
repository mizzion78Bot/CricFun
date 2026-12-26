// batPose.js - Where the bat is drawn in each part of the swing (pure logic)
// Poses are { hands, dir }: hand position, and the direction from the hands to the
// toe of the bat. Written for a right-hander; x is mirrored for a left-hander.
import { BatterState } from './batter.js';

const STANCE = { hands: [0.06, 0.95, -0.8], dir: [0.05, -1, -0.2] };
const BACKLIFT = { hands: [0.06, 1.0, -0.6], dir: [0.2, 0.9, 0.1] };
const FOLLOW = { hands: [-0.2, 1.65, -1.0], dir: [-0.5, 0.8, 0.1] };
const SWEET_SPOT = 0.5; // metres from the hands to the middle of the blade

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// The bat meets the ball: upright for straight shots, across for square ones.
function contactPose(batter, ball, contactZ, m) {
  const side = batter.swingDirection.x * m;
  const dir = Math.abs(side) > 0.7 ? [Math.sign(side) * 0.95, -0.3, 0] : [0.1, -1, 0];
  const target = [ball.x * m, clamp(ball.y, 0.25, 1.7), clamp(ball.z, contactZ - 0.2, contactZ + 0.7)];
  return { hands: target.map((v, i) => v - dir[i] * SWEET_SPOT), dir };
}

export function batPose(batter, ball, contactZ) {
  const m = batter.handedness === 'left' ? -1 : 1;
  const t = batter.t;
  let from = STANCE, to = STANCE, p = 0, arc = 0;

  switch (batter.state) {
    case BatterState.BACKLIFT:
      to = BACKLIFT; p = t / 0.4; break;
    case BatterState.DOWNSWING:
      from = BACKLIFT; to = contactPose(batter, ball, contactZ, m); p = t / 0.12; arc = 0.7; break;
    case BatterState.CONTACT:
      from = to = contactPose(batter, ball, contactZ, m); break;
    case BatterState.FOLLOWTHROUGH:
      from = contactPose(batter, batter.contactPoint, contactZ, m); to = FOLLOW; p = t / 0.4; arc = -0.7; break;
    case BatterState.RESET:
      from = FOLLOW; p = t / 0.5; break;
  }
  p = clamp(p, 0, 1);

  const hands = mix(from.hands, to.hands, p);
  const dir = mix(from.dir, to.dir, p);
  dir[2] += arc * Math.sin(Math.PI * p); // swing round, not through the hands
  const len = Math.hypot(...dir) || 1;
  return {
    hands: { x: hands[0] * m, y: hands[1], z: hands[2] },
    dir: { x: dir[0] / len * m, y: dir[1] / len, z: dir[2] / len },
  };
}
