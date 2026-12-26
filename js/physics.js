// physics.js - Pure physics simulation (no DOM, no three.js)
// Unit tested with `node --test tests/physics.test.js`

export const CFG = {
  g: 9.81,
  DRAG_K: 0.006,
  REST: 0.45,
  FRICTION: 0.72,
  PITCH_REST: 0.55,     // a bowled ball comes off the hard pitch higher and
  PITCH_FRICTION: 0.82, // faster than a hit ball comes off the grass
  MAX_EXIT: 52,      // m/s off the bat at full power
  boundaryR: 62,
  pitchLen: 20.12,
  deliverZ: -17.5,   // release point (wicket to wicket, projected)
  contactZ: -1.0,    // popping crease / bat contact plane
};

export class Ball {
  constructor() {
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.bouncedSinceHit = false;
    this.bowled = false; // true from the bowler's hand until the bat hits it
    this.radius = 0.036; // cricket ball radius in meters
  }

  reset(x, y, z, vx, vy, vz) {
    this.pos.x = x; this.pos.y = y; this.pos.z = z;
    this.vel.x = vx; this.vel.y = vy; this.vel.z = vz;
    this.bouncedSinceHit = false;
    this.bowled = false;
    this.swing = 0; this.turn = 0; this.turned = false;
  }
}

export function stepBall(ball, dt) {
  if (ball.bowled && !ball.bouncedSinceHit) ball.vel.x += (ball.swing || 0) * dt;
  // Gravity
  ball.vel.y -= CFG.g * dt;
  
  // Quadratic drag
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
  
  // Bounce on pitch (y = 0)
  if (ball.pos.y <= ball.radius && ball.vel.y < 0) {
    ball.pos.y = ball.radius;
    const rolling = !ball.bowled && Math.abs(ball.vel.y)<0.8;
    if (rolling) {
      ball.vel.y=0;
      const resistance=Math.exp(-0.35*dt);
      ball.vel.x*=resistance;ball.vel.z*=resistance;
      ball.bouncedSinceHit=true;return;
    }
    const friction = ball.bowled ? CFG.PITCH_FRICTION : CFG.FRICTION;
    ball.vel.y = -ball.vel.y * (ball.bowled ? CFG.PITCH_REST : CFG.REST);
    ball.vel.x *= friction;
    ball.vel.z *= friction;
    if (ball.bowled && !ball.turned) {ball.vel.x+=(ball.turn||0);ball.turned=true;}
    ball.bouncedSinceHit = true;
  }
}

// Seconds until the ball reaches the bat, allowing for drag and the bounce.
// Negative once it has gone past.
export function timeToBat(ball) {
  if (ball.pos.z >= CFG.contactZ) return (CFG.contactZ - ball.pos.z) / Math.max(0.1, ball.vel.z);
  const sim = { pos: { ...ball.pos }, vel: { ...ball.vel }, radius: ball.radius, bowled: ball.bowled, swing:ball.swing,turn:ball.turn,turned:ball.turned };
  const dt = 1 / 60;
  for (let t = 0; t < 3; t += dt) {
    const z = sim.pos.z;
    stepBall(sim, dt);
    if (sim.pos.z >= CFG.contactZ) return t + dt * (CFG.contactZ - z) / (sim.pos.z - z);
  }
  return 3;
}

// Ball velocity off the bat. batFace.normal is the unit direction of the shot.
export function exitVelocity(batFace, incomingVel) {
  const qualityMult = { sweet: 1.0, good: 0.85, ok: 0.65, poor: 0.4 }[batFace.quality] || 0;
  const rebound = (batFace.soft ? 0.09 : 0.3) * Math.hypot(incomingVel.x, incomingVel.y, incomingVel.z);
  const speed = CFG.MAX_EXIT * batFace.power * qualityMult + rebound;
  const n = batFace.normal;
  return {
    x: n.x * speed,
    y: Math.max(2, n.y * speed - incomingVel.y * 0.2),
    z: n.z * speed,
  };
}

// Did the ball go through the stumps (z = 0) between two positions? Checked along the
// path, because a quick ball moves further in one frame than the stumps are deep.
export function hitsStumps(before, after, radius) {
  if (before.z >= 0 || after.z < 0) return false;
  const t = -before.z / (after.z - before.z);
  const x = before.x + (after.x - before.x) * t;
  const y = before.y + (after.y - before.y) * t;
  return Math.abs(x) <= 0.133 + radius && y <= 0.711 + radius;
}

export function isSix(ball) {
  const dist = Math.hypot(ball.pos.x, ball.pos.z);
  return dist >= CFG.boundaryR && !ball.bouncedSinceHit;
}

export function isFour(ball) {
  const dist = Math.hypot(ball.pos.x, ball.pos.z);
  return dist >= CFG.boundaryR && ball.bouncedSinceHit;
}

export function simulateBallFlight(ball, maxTime = 10, dt = 1/120) {
  // Returns trajectory points for prediction/animation
  const trajectory = [];
  const simBall = {
    pos: { ...ball.pos },
    vel: { ...ball.vel },
    bouncedSinceHit: ball.bouncedSinceHit,
  };
  
  for (let t = 0; t < maxTime; t += dt) {
    trajectory.push({ x: simBall.pos.x, y: simBall.pos.y, z: simBall.pos.z, t });
    stepBall(simBall, dt);
    
    // Stop if ball crosses boundary or hits ground far away
    if (isSix(simBall) || isFour(simBall)) break;
    if (simBall.pos.y <= 0 && simBall.vel.y <= 0 && Math.hypot(simBall.pos.x, simBall.pos.z) > CFG.boundaryR) break;
  }
  return trajectory;
}