import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';

// Physics constants matching CFG
const CFG = {
  g: 9.81,
  DRAG_K: 0.006,
  REST: 0.45,
  FRICTION: 0.72,
  boundaryR: 62,
  pitchLen: 20.12,
};

// Ball state
class Ball {
  constructor() {
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.bouncedSinceHit = false;
  }

  reset(x, y, z, vx, vy, vz) {
    this.pos.x = x; this.pos.y = y; this.pos.z = z;
    this.vel.x = vx; this.vel.y = vy; this.vel.z = vz;
    this.bouncedSinceHit = false;
  }
}

function stepBall(ball, dt) {
  // Gravity
  ball.vel.y -= CFG.g * dt;
  
  // Drag
  const speed = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z);
  if (speed > 0) {
    const drag = CFG.DRAG_K * speed * dt;
    ball.vel.x -= ball.vel.x * drag;
    ball.vel.y -= ball.vel.y * drag;
    ball.vel.z -= ball.vel.z * drag;
  }
  
  // Position update
  ball.pos.x += ball.vel.x * dt;
  ball.pos.y += ball.vel.y * dt;
  ball.pos.z += ball.vel.z * dt;
  
  // Bounce
  if (ball.pos.y <= 0 && ball.vel.y < 0) {
    ball.pos.y = 0;
    ball.vel.y = -ball.vel.y * CFG.REST;
    ball.vel.x *= CFG.FRICTION;
    ball.vel.z *= CFG.FRICTION;
    ball.bouncedSinceHit = true;
  }
}

function isSix(ball) {
  const dist = Math.hypot(ball.pos.x, ball.pos.z);
  return dist >= CFG.boundaryR && !ball.bouncedSinceHit;
}

function isFour(ball) {
  const dist = Math.hypot(ball.pos.x, ball.pos.z);
  return dist >= CFG.boundaryR && ball.bouncedSinceHit;
}

// Tests
describe('physics', () => {
  let ball;
  
  beforeEach(() => {
    ball = new Ball();
  });
  
  it('gravity pulls ball down', () => {
    ball.pos.y = 10;
    ball.vel.y = 0;
    stepBall(ball, 1);
    assert(ball.vel.y < 0);
    assert(ball.pos.y < 10);
  });
  
  it('ball bounces with restitution', () => {
    ball.pos.y = 0.1;
    ball.vel.y = -10;
    stepBall(ball, 0.1);
    assert(ball.pos.y >= 0);
    assert(ball.vel.y > 0);
    assert(ball.vel.y < 10 * CFG.REST * 1.1); // approximate
  });
  
  it('tracks bouncedSinceHit after bounce', () => {
    ball.pos.y = 0.1;
    ball.vel.y = -10;
    stepBall(ball, 0.1);
    assert.strictEqual(ball.bouncedSinceHit, true);
  });
  
  it('SIX: lands beyond rope without bouncing', () => {
    ball.pos.x = 63;
    ball.pos.z = 0;
    ball.bouncedSinceHit = false;
    assert.strictEqual(isSix(ball), true);
    assert.strictEqual(isFour(ball), false);
  });
  
  it('FOUR: bounces then crosses rope', () => {
    ball.pos.x = 63;
    ball.pos.z = 0;
    ball.bouncedSinceHit = true;
    assert.strictEqual(isFour(ball), true);
    assert.strictEqual(isSix(ball), false);
  });
  
  it('not a boundary if inside rope', () => {
    ball.pos.x = 30;
    ball.pos.z = 0;
    ball.bouncedSinceHit = false;
    assert.strictEqual(isSix(ball), false);
    ball.bouncedSinceHit = true;
    assert.strictEqual(isFour(ball), false);
  });
  
  it('drag reduces speed over time', () => {
    ball.vel.x = 30;
    ball.vel.y = 0;
    ball.vel.z = 0;
    const speedBefore = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z);
    stepBall(ball, 1);
    const speedAfter = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z);
    assert(speedAfter < speedBefore);
  });

  it('SIX is false when ball bounced before crossing rope', () => {
    ball.pos.x = 63;
    ball.pos.z = 0;
    ball.bouncedSinceHit = true;
    assert.strictEqual(isSix(ball), false);
  });

  it('FOUR is false when ball has not bounced', () => {
    ball.pos.x = 63;
    ball.pos.z = 0;
    ball.bouncedSinceHit = false;
    assert.strictEqual(isFour(ball), false);
  });

  it('reset clears bouncedSinceHit', () => {
    ball.bouncedSinceHit = true;
    ball.reset(0, 0, 0, 0, 0, 0);
    assert.strictEqual(ball.bouncedSinceHit, false);
  });
});

it('swept stump check catches a ball that crosses the entire wicket in one step', async () => {
  const {hitsStumps}=await import('../js/physics.js');
  assert.equal(hitsStumps({x:0,y:0.4,z:-0.2},{x:0,y:0.4,z:0.2},0.036),true);
  assert.equal(hitsStumps({x:0.5,y:0.4,z:-0.2},{x:0.5,y:0.4,z:0.2},0.036),false);
  assert.equal(hitsStumps({x:0,y:1,z:-0.2},{x:0,y:1,z:0.2},0.036),false);
});
