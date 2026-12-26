// Runs the rest of the ball ahead of time, using the same steps the game draws.
import {Ball, stepBall, isSix, isFour} from './physics.js';
import {moveTowards, nearestFielders, playableCatch} from './fielding.js';
export const FIELDER_SPEED = 7.2;
export const REACTION = 0.45; // s before anyone moves
const STEP = 1 / 120;

export function landingSpot(ball) {
  const b = copy(ball);
  for (let i = 0; i < 1200 && !b.bouncedSinceHit; i++) stepBall(b, STEP);
  return {x: b.pos.x, z: b.pos.z};
}
function copy(ball) {
  const b = new Ball();
  Object.assign(b, {pos: {...ball.pos}, vel: {...ball.vel}, bouncedSinceHit: ball.bouncedSinceHit, bowled: false});
  return b;
}
// Once it has bounced, chase the ball itself: aim a little ahead of it.
export function fielderTarget(ball, landing) {
  if (!ball.bouncedSinceHit) return landing;
  return {x: ball.pos.x + ball.vel.x * 0.35, z: ball.pos.z + ball.vel.z * 0.35};
}
export function pickedUp(fielder, ball) {
  return ball.bouncedSinceHit && ball.pos.y < 0.45 && Math.hypot(fielder.x - ball.pos.x, fielder.z - ball.pos.z) < 1.1;
}
// homes: [{name,x,z}]. Returns how the ball ends if nobody runs.
export function playOut(ball, homes, maxSeconds = 14) {
  const b = copy(ball), field = homes.map(f => ({...f}));
  const landing = landingSpot(b), chasing = nearestFielders(field, landing, 3);
  for (let i = 1; i <= maxSeconds / STEP; i++) {
    stepBall(b, STEP);
    const time = i * STEP;
    if (time > REACTION) for (const n of chasing) Object.assign(field[n], moveTowards(field[n], fielderTarget(b, landing), FIELDER_SPEED, STEP));
    const catcher = time > 0.3 ? field.findIndex(f => playableCatch(f, b)) : -1;
    if (catcher >= 0) return {kind: 'caught', time, by: catcher, spot: {x: b.pos.x, z: b.pos.z}, landing, chasing};
    if (isSix(b)) return {kind: 'six', time, spot: {x: b.pos.x, z: b.pos.z}, landing, chasing};
    if (isFour(b)) return {kind: 'four', time, spot: {x: b.pos.x, z: b.pos.z}, landing, chasing};
    const by = time > 0.3 ? field.findIndex(f => pickedUp(f, b)) : -1;
    if (by >= 0) return {kind: 'fielded', time, by, spot: {x: b.pos.x, z: b.pos.z}, landing, chasing};
  }
  return {kind: 'fielded', time: maxSeconds, by: chasing[0], spot: {x: b.pos.x, z: b.pos.z}, landing, chasing};
}
