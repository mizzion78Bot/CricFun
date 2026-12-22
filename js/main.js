// main.js - Main game loop, renderer, integration

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js';
import { CFG, Ball, stepBall, isSix, isFour, simulateBallFlight } from './physics.js';
import { State, Phases } from './state.js';
import { Bowler, BowlerState, DeliveryType } from './bowler.js';
import { Batter, ShotType, BatterState } from './batter.js';
import { CameraSystem, CameraMode } from './camera.js';
import { InputManager } from './input.js';
import { audio } from './audio.js';

// ===== RENDERER SETUP =====
const canvas = document.getElementById('c');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// Context lost / restored handling
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  renderer.domElement.style.display = 'none';
  showMessage('Graphics lost — tap to reload', 0);
}, false);
canvas.addEventListener('webglcontextrestored', () => {
  renderer.domElement.style.display = '';
  startMatch();
}, false);

const scene = new THREE.Scene();

// Sky gradient
(function createSky() {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#08110d');
  grd.addColorStop(0.45, '#10331f');
  grd.addColorStop(0.72, '#1d5733');
  grd.addColorStop(1, '#2a6b40');
  g.fillStyle = grd; g.fillRect(0, 0, 8, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  scene.background = t;
})();
scene.fog = new THREE.Fog('#2a6b40', 120, 330);

// Camera
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
const cameraSystem = new CameraSystem(camera);
cameraSystem.createHelmetOverlay(document.body);

// Lights
scene.add(new THREE.HemisphereLight('#d8f2ff', '#2c5a38', 1.45));
const sun = new THREE.DirectionalLight('#fff6e0', 2.4);
sun.position.set(-18, 34, 14);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
sun.shadow.camera.far = 120;
sun.shadow.bias = -0.0008;
scene.add(sun);

// ===== GROUND / PITCH =====
function stripeTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 512; i += 64) {
    g.fillStyle = i % 128 === 0 ? 'rgba(255,255,255,0)' : 'rgba(0,0,0,.13)';
    g.fillRect(i, 0, 64, 512);
  }
  g.fillStyle = 'rgba(0,0,0,.06)';
  for (let i = 0; i < 220; i++) {
    g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2 + Math.random() * 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 10);
  t.anisotropy = 8;
  return t;
}

const field = new THREE.Mesh(
  new THREE.CircleGeometry(CFG.boundaryR + 16, 96),
  new THREE.MeshStandardMaterial({ map: stripeTexture(), color: '#3fae63', roughness: 0.96, metalness: 0 })
);
field.rotation.x = -Math.PI / 2;
field.receiveShadow = true;
scene.add(field);

// Pitch
const pitchGeo = new THREE.PlaneGeometry(3.05, CFG.pitchLen);
const pitchMat = new THREE.MeshStandardMaterial({ 
  color: '#d4b896', 
  roughness: 0.9, 
  metalness: 0 
});
const pitch = new THREE.Mesh(pitchGeo, pitchMat);
pitch.rotation.x = -Math.PI / 2;
pitch.position.y = 0.01;
pitch.position.z = -CFG.pitchLen / 2;
pitch.receiveShadow = true;
scene.add(pitch);

// Creases
function createCrease(z) {
  const geo = new THREE.PlaneGeometry(2.64, 0.02);
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  mesh.position.z = z;
  return mesh;
}
scene.add(createCrease(1.22)); // batting crease
scene.add(createCrease(-CFG.pitchLen + 1.22)); // bowling crease

// Stumps
function createStumps(z) {
  const group = new THREE.Group();
  const stumpGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.711, 8);
  const stumpMat = new THREE.MeshStandardMaterial({ color: '#e8dcc8', roughness: 0.8 });
  const bailGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.108, 6);
  const bailMat = new THREE.MeshStandardMaterial({ color: '#e8dcc8', roughness: 0.8 });
  
  for (let i = -1; i <= 1; i++) {
    const stump = new THREE.Mesh(stumpGeo, stumpMat);
    stump.position.set(i * 0.114, 0.355, z);
    stump.castShadow = true;
    group.add(stump);
  }
  // Bails
  for (let i = 0; i < 2; i++) {
    const bail = new THREE.Mesh(bailGeo, bailMat);
    bail.rotation.z = Math.PI / 2;
    bail.position.set(i === 0 ? -0.114 : 0.114, 0.711, z);
    bail.castShadow = true;
    group.add(bail);
  }
  return group;
}

const stumpsGroup = createStumps(0);
scene.add(stumpsGroup);

// Boundary rope
const rope = new THREE.Mesh(
  new THREE.TorusGeometry(CFG.boundaryR, 0.16, 8, 128),
  new THREE.MeshStandardMaterial({ color: '#f2f5f7', roughness: 0.7 })
);
rope.rotation.x = -Math.PI / 2;
rope.position.y = 0.03;
scene.add(rope);

// Sight screen
const sightScreen = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 12),
  new THREE.MeshStandardMaterial({ color: '#1a1a1a', side: THREE.DoubleSide })
);
sightScreen.position.set(0, 6, -CFG.pitchLen - 5);
scene.add(sightScreen);

// ===== BALL MESH =====
const ballMesh = new THREE.Mesh(
  new THREE.SphereGeometry(0.036, 16, 16),
  new THREE.MeshStandardMaterial({ 
    color: '#e84d2a', 
    roughness: 0.3, 
    metalness: 0.1 
  })
);
ballMesh.castShadow = true;
ballMesh.visible = false;
scene.add(ballMesh);

// Ball trail (for sweet hits)
const trailGeometry = new THREE.BufferGeometry();
const trailPositions = new Float32Array(50 * 3);
trailGeometry.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
trailGeometry.setDrawRange(0, 0);
const trailMaterial = new THREE.LineBasicMaterial({ color: '#ff6b00', transparent: true, opacity: 0.6 });
const trailLine = new THREE.Line(trailGeometry, trailMaterial);
scene.add(trailLine);
let trailIndex = 0;

// ===== BATTER MESH (first-person: gloves, bat, pads) =====
const batterGroup = new THREE.Group();

// Bat
const batGeo = new THREE.BoxGeometry(0.108, 0.022, 0.965);
const batMat = new THREE.MeshStandardMaterial({ color: '#c9a86c', roughness: 0.6 });
const batMesh = new THREE.Mesh(batGeo, batMat);
batMesh.castShadow = true;
batterGroup.add(batMesh);

// Gloves
function createGlove(side) {
  const geo = new THREE.SphereGeometry(0.06, 8, 8);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}
const gloveL = createGlove('L');
const gloveR = createGlove('R');
batterGroup.add(gloveL);
batterGroup.add(gloveR);

// Pads (visible when looking down)
const padGeo = new THREE.BoxGeometry(0.25, 0.4, 0.06);
const padMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 });
const padL = new THREE.Mesh(padGeo, padMat);
const padR = new THREE.Mesh(padGeo, padMat);
padL.castShadow = true;
padR.castShadow = true;
batterGroup.add(padL);
batterGroup.add(padR);

scene.add(batterGroup);

// ===== BOWLER MESH =====
const bowlerGroup = new THREE.Group();
function createBowler() {
  const limbGeo = new THREE.CapsuleGeometry(0.08, 0.35, 4, 8);
  const limbMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });
  const torsoGeo = new THREE.CapsuleGeometry(0.15, 0.4, 4, 8);
  const headGeo = new THREE.SphereGeometry(0.12, 12, 12);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffe8d0', roughness: 0.8 });
  
  // Simplified: just show key parts
  const parts = {};
  
  // Torso
  parts.torso = new THREE.Mesh(torsoGeo, mat);
  parts.torso.castShadow = true;
  bowlerGroup.add(parts.torso);
  
  // Head
  parts.head = new THREE.Mesh(headGeo, mat);
  parts.head.position.y = 0.55;
  parts.head.castShadow = true;
  bowlerGroup.add(parts.head);
  
  // Arms (upper + lower)
  ['L', 'R'].forEach(side => {
    const sign = side === 'L' ? -1 : 1;
    const upper = new THREE.Mesh(limbGeo, mat);
    upper.position.set(sign * 0.2, 1.4, 0);
    upper.castShadow = true;
    parts[`upperArm${side}`] = upper;
    bowlerGroup.add(upper);
    
    const lower = new THREE.Mesh(limbGeo, mat);
    lower.position.set(sign * 0.2, 0.9, 0);
    lower.castShadow = true;
    parts[`lowerArm${side}`] = lower;
    bowlerGroup.add(lower);
    
    // Hand
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), mat);
    hand.position.set(sign * 0.2, 0.6, 0);
    hand.castShadow = true;
    parts[`hand${side}`] = hand;
    bowlerGroup.add(hand);
  });
  
  // Legs
  ['L', 'R'].forEach(side => {
    const sign = side === 'L' ? -1 : 1;
    const upper = new THREE.Mesh(limbGeo, mat);
    upper.position.set(sign * 0.1, 0.6, 0);
    upper.castShadow = true;
    parts[`upperLeg${side}`] = upper;
    bowlerGroup.add(upper);
    
    const lower = new THREE.Mesh(limbGeo, mat);
    lower.position.set(sign * 0.1, 0.1, 0);
    lower.castShadow = true;
    parts[`lowerLeg${side}`] = lower;
    bowlerGroup.add(lower);
  });
  
  bowlerGroup.position.set(0, 0, -19.0);
  return parts;
}
const bowlerParts = createBowler();

// ===== FIELDERS (simple) =====
const fielderMeshes = [];
function createFielders() {
  const geo = new THREE.CapsuleGeometry(0.12, 1.6, 4, 8);
  const mat = new THREE.MeshStandardMaterial({ color: '#4a90d9', roughness: 0.7 });
  
  // 9 fielders in a rough circle
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    const r = 45 + Math.random() * 15;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(Math.cos(angle) * r, 0.8, Math.sin(angle) * r);
    mesh.castShadow = true;
    fielderMeshes.push({ mesh, homeAngle: angle, homeR: r, targetPos: null });
    scene.add(mesh);
  }
}
createFielders();

// ===== GAME OBJECTS =====
const bowler = new Bowler();
const batter = new Batter();
const ball = new Ball();
State.ball = ball;

// RNG for deterministic deliveries
let rngSeed = 1;
function rng() {
  rngSeed = (rngSeed * 1664525 + 1013904223) >>> 0;
  return rngSeed / 0x100000000;
}

// ===== INPUT =====
function onSwingCommit(data) {
  if (State.phase !== 'flight') return;
  if (!batter.canCommit()) return;
  
  batter.commitSwing(data.direction, data.power, data.commitTime / 1000);
  audio.playWhoosh();
}

function onViewToggle() {
  const modes = [CameraMode.FIRST, CameraMode.CLASSIC];
  const current = modes.indexOf(cameraSystem.mode);
  cameraSystem.setMode(modes[(current + 1) % modes.length]);
  updateViewButton();
}

const input = new InputManager(canvas, onSwingCommit, onViewToggle);

// ===== UI ELEMENTS =====
const startScreen = document.getElementById('startScreen');
const startBtn = document.getElementById('startBtn');
const endScreen = document.getElementById('endScreen');
const endTitle = document.getElementById('endTitle');
const endStats = document.getElementById('endStats');
const againBtn = document.getElementById('againBtn');
const msgEl = document.getElementById('msg');
const scoreEl = document.getElementById('score');
const oversEl = document.getElementById('overs');
const ballNumEl = document.getElementById('ballNum');
const bestEl = document.getElementById('best');
const wktsEl = document.getElementById('wkts');
const timingFill = document.getElementById('timingFill');
const timingPerfect = document.getElementById('timingPerfect');
const viewToggleBtn = document.getElementById('viewToggle') || createViewToggleBtn();

function createViewToggleBtn() {
  const btn = document.createElement('button');
  btn.id = 'viewToggle';
  btn.className = 'btn';
  btn.style.cssText = 'position:fixed;bottom:80px;right:14px;z-index:20;padding:10px 16px;font-size:12px';
  btn.textContent = 'CLASSIC VIEW';
  document.body.appendChild(btn);
  return btn;
}

function updateViewButton() {
  viewToggleBtn.textContent = cameraSystem.mode === CameraMode.FIRST ? 'CLASSIC VIEW' : 'HELMET VIEW';
}

// ===== TIMING RING (teaching aid) =====
const timingRing = document.createElement('div');
timingRing.id = 'timing-ring';
timingRing.style.cssText = `
  position: fixed; pointer-events: none; z-index: 8;
  width: 80px; height: 80px; border-radius: 50%;
  border: 3px solid #ffd700; box-shadow: 0 0 20px rgba(255,215,0,0.6);
  transform: translate(-50%, -50%); display: none;
  transition: width 0.05s, height 0.05s, border-color 0.1s;
`;
document.body.appendChild(timingRing);

// ===== GAME LOGIC =====
let lastTime = 0;
let hitStopTimer = 0;
let hitStopDuration = 0;

function startMatch() {
  State.resetMatch();
  rngSeed = State.seed || 1;
  State.phase = Phases.GUARD;
  showMessage('Guard', 1000);
  nextBall();
  animate(0);
}

function nextBall() {
  State.resetBall();
  State.phase = Phases.GUARD;
  ballMesh.visible = false;
  trailLine.geometry.setDrawRange(0, 0);
  trailIndex = 0;
  
  // Select delivery
  bowler.selectDelivery(State.balls + 1, rng);
  
  // Reset bowler/batter
  bowler.reset();
  batter.reset();
  
  // Position ball at bowler's hand
  const handPos = bowler.getHandPosition();
  ball.reset(handPos.x, handPos.y, handPos.z, 0, 0, 0);
  ballMesh.position.set(handPos.x, handPos.y, handPos.z);
  ballMesh.visible = true;
  
  showMessage(`Ball ${State.balls + 1}`, 800);
  
  // Start bowler run-up after guard
  setTimeout(() => {
    if (State.phase === Phases.GUARD) {
      State.phase = Phases.RUNUP;
      State.ballStartTime = performance.now() / 1000;
      audio.playFootsteps();
    }
  }, 800);
}

function releaseBall() {
  const handPos = bowler.getHandPosition();
  const vel = bowler.getReleaseVelocity();
  
  ball.reset(handPos.x, handPos.y, handPos.z, vel.x, vel.y, vel.z);
  ballMesh.position.set(handPos.x, handPos.y, handPos.z);
  ballMesh.visible = true;
  
  State.phase = Phases.FLIGHT;
  batter.startBacklift(State.ballStartTime);
  
  // Highlight ball at release
  ballMesh.material.emissive.setHex(0xffff00);
  ballMesh.material.emissiveIntensity = 1;
  setTimeout(() => {
    ballMesh.material.emissiveIntensity = 0;
  }, 80);
}

function updateBall(dt) {
  if (State.phase !== Phases.FLIGHT && State.phase !== Phases.CHASE) return;
  
  stepBall(ball, dt);
  ballMesh.position.set(ball.pos.x, ball.pos.y, ball.pos.z);
  
  // Check for bounce
  if (ball.pos.y <= ball.radius + 0.01 && ball.vel.y > -0.5 && ball.vel.y < 0.5 && !ball.bouncedSinceHit) {
    // Just bounced
    audio.playBounce({ x: ball.pos.x, y: ball.pos.y, z: ball.pos.z });
  }
  
  // Check for stumps hit (bowled)
  if (State.phase === Phases.FLIGHT) {
    if (ball.pos.z >= -0.1 && ball.pos.z <= 0.1 && 
        Math.abs(ball.pos.x) <= 0.114 && ball.pos.y <= 0.711) {
      onBowled();
      return;
    }
  }
  
  // Check boundary
  if (isSix(ball)) {
    onBoundary(6);
    return;
  }
  if (isFour(ball)) {
    onBoundary(4);
    return;
  }
  
  // Ball stopped or far away
  if (ball.vel.x === 0 && ball.vel.y === 0 && ball.vel.z === 0) {
    // Ball dead
  }
}

function checkContact() {
  // Ideal contact time: when ball reaches contactZ
  const idealContactTime = State.ballStartTime + (CFG.deliverZ - CFG.contactZ) / Math.abs(ball.vel.z);
  
  // Batter updates and checks for contact
  const batFace = batter.update(1/60, ball.pos, idealContactTime);
  
  if (batter.state === BatterState.CONTACT) {
    // Contact occurred!
    State.phase = Phases.CONTACT;
    State.hitInfo = batFace;
    
    // Calculate ball exit velocity
    const exitVel = calculateExitVelocity(batFace, ball.vel);
    ball.vel = exitVel;
    ball.bouncedSinceHit = false;
    
    // Play sound
    audio.playBatHit(batFace.quality, ball.pos);
    
    // Hit stop
    if (batFace.quality === 'sweet') {
      hitStopDuration = 0.06;
      hitStopTimer = hitStopDuration;
      // Add trail
      addTrailPoint(ball.pos);
    }
    
    // Show timing feedback
    showTimingFeedback(batFace.timingError, batFace.quality);
    
    // Camera to chase after follow-through
    setTimeout(() => {
      cameraSystem.setMode(CameraMode.CHASE);
      State.phase = Phases.CHASE;
    }, 400);
  }
}

function calculateExitVelocity(batFace, incomingVel) {
  const power = batFace.power;
  const quality = batFace.quality;
  const normal = batFace.normal;
  
  // Base exit speed
  let speed = CFG.MAX_EXIT * power;
  
  // Quality multiplier
  const qualityMult = { sweet: 1.0, good: 0.85, ok: 0.65, poor: 0.4, edge: 0.3, miss: 0 }[quality] || 0;
  speed *= qualityMult;
  
  // Direction: reflect incoming + bat normal
  const incomingSpeed = Math.hypot(incomingVel.x, incomingVel.y, incomingVel.z);
  const reflected = {
    x: -incomingVel.x * 0.3 + normal.x * speed,
    y: Math.max(2, -incomingVel.y * 0.2 + normal.y * speed),
    z: -incomingVel.z * 0.3 + normal.z * speed,
  };
  
  // Edge goes behind
  if (quality === 'edge') {
    reflected.x *= -0.5;
    reflected.z *= 0.3;
  }
  
  // Early/late adjustment
  const timingRad = batFace.timingError / 1000 * 0.8;
  const cosT = Math.cos(timingRad);
  const sinT = Math.sin(timingRad);
  const rx = reflected.x * cosT - reflected.z * sinT;
  const rz = reflected.x * sinT + reflected.z * cosT;
  reflected.x = rx;
  reflected.z = rz;
  
  return reflected;
}

function onBoundary(runs) {
  State.phase = Phases.RESULT;
  State.addRuns(runs);
  
  if (runs === 6) {
    showMessage('SIX!', 1500);
    audio.playCrowd('roar', 1);
  } else {
    showMessage('FOUR!', 1500);
    audio.playCrowd('roar', 0.6);
  }
  
  setTimeout(() => {
    checkOver();
  }, 1500);
}

function onBowled() {
  State.phase = Phases.RESULT;
  State.addWicket();
  showMessage('BOWLED!', 1500);
  audio.playStumps(ball.pos);
  audio.playCrowd('groan', 0.8);
  
  // Reset stumps visually
  setTimeout(resetStumps, 1000);
  
  setTimeout(() => {
    checkOver();
  }, 1500);
}

function onCaught() {
  State.phase = Phases.RESULT;
  State.addWicket();
  showMessage('CAUGHT!', 1500);
  audio.playCrowd('groan', 0.8);
  
  setTimeout(() => {
    checkOver();
  }, 1500);
}

function checkOver() {
  if (State.isOver()) {
    State.phase = Phases.OVER;
    const won = State.isWin();
    endTitle.textContent = won ? 'YOU WIN!' : 'INNINGS OVER';
    endStats.innerHTML = `
      <div>Runs: ${State.runs} / ${State.target}</div>
      <div>Balls: ${State.balls} / ${State.maxBalls}</div>
      <div>Wickets: ${State.wkts} / ${State.maxWickets}</div>
      <div>Best: ${State.best}</div>
    `;
    endScreen.classList.remove('hidden');
    audio.playCrowd(won ? 'roar' : 'groan', 1);
  } else {
    nextBall();
  }
}

function resetStumps() {
  // Stumps are static mesh - just ensure they're upright
  stumpsGroup.rotation.set(0, 0, 0);
}

function showMessage(text, duration) {
  msgEl.textContent = text;
  msgEl.classList.add('show');
  setTimeout(() => msgEl.classList.remove('show'), duration);
}

function showTimingFeedback(errorMs, quality) {
  const colors = { sweet: '#ffd700', good: '#2aff8b', ok: '#ffb703', poor: '#ff4444', edge: '#ff8800', miss: '#888' };
  timingRing.style.borderColor = colors[quality] || colors.miss;
  timingRing.style.display = 'block';
  setTimeout(() => { timingRing.style.display = 'none'; }, 1000);
}

function updateUI() {
  scoreEl.innerHTML = `${State.runs}<span style="font-size:13px;color:#8fd0a8">/${State.target}</span>`;
  oversEl.textContent = `OVERS ${Math.floor(State.balls / 6)}.${State.balls % 6}`;
  ballNumEl.textContent = State.balls + 1;
  bestEl.textContent = `BEST ${State.best}`;
  wktsEl.textContent = `${State.wkts}/${State.maxWickets} WKTS`;

  // Timing ring: shrinking teaching aid on the ball during flight (balls 1-6 only)
  const showRing = State.phase === Phases.FLIGHT && State.balls < 6;
  if (showRing && ball) {
    const rect = canvas.getBoundingClientRect();
    const vec = new THREE.Vector3(ball.pos.x, ball.pos.y, ball.pos.z).project(camera);
    const x = (vec.x * 0.5 + 0.5) * rect.width;
    const y = (-vec.y * 0.5 + 0.5) * rect.height;

    // Shrink as ball approaches contact zone
    const idealContactTime = State.ballStartTime + (CFG.deliverZ - CFG.contactZ) / Math.max(0.1, Math.abs(ball.vel.z));
    const now = performance.now() / 1000;
    const timeToContact = Math.max(0, idealContactTime - now);
    const totalFlight = Math.max(0.01, idealContactTime - State.ballStartTime);
    const progress = 1 - timeToContact / totalFlight; // 0 = release, 1 = contact

    // Ring shrinks from 2.9x to 0.34x ball radius as it approaches contact
    const shrink = 2.9 + 2.6 * progress;
    const ballScreenR = Math.max(4, (ball.radius * 0.019) * rect.width * shrink); // approximate screen radius
    const ringSize = ballScreenR * 2;

    timingRing.style.width = ringSize + 'px';
    timingRing.style.height = ringSize + 'px';
    timingRing.style.left = (x - ringSize / 2) + 'px';
    timingRing.style.top = (y - ringSize / 2) + 'px';

    // Gold when in sweet window (last ~15% of flight)
    const inSweet = progress > 0.85;
    timingRing.style.borderColor = inSweet ? '#ffd700' : '#9dffb8';
    timingRing.style.display = 'block';
  } else {
    timingRing.style.display = 'none';
  }
}

function updateBatterVisual() {
  const batPos = batter.getBatPosition();
  const batRot = batter.getBatRotation();
  
  batMesh.position.set(batPos.x, batPos.y, batPos.z);
  batMesh.rotation.set(batRot.x, batRot.y, batRot.z);
  
  // Gloves at hands
  const handL = batter.getHandPosition('L');
  const handR = batter.getHandPosition('R');
  gloveL.position.set(handL.x, handL.y, handL.z);
  gloveR.position.set(handR.x, handR.y, handR.z);
  
  // Pads
  padL.position.set(-0.25, 0.6, -1.1);
  padR.position.set(0.25, 0.6, -1.1);
  padL.visible = cameraSystem.mode === CameraMode.FIRST && batRot.x < -0.2;
  padR.visible = cameraSystem.mode === CameraMode.FIRST && batRot.x < -0.2;
}

function updateBowlerVisual() {
  const joints = bowler.joints;
  
  // Torso
  bowlerParts.torso.rotation.set(joints.spine.x, joints.spine.y, joints.spine.z);
  bowlerParts.torso.position.y = 1.0 + Math.sin(joints.spine.x) * 0.1;
  
  // Head
  bowlerParts.head.position.y = 1.7;
  
  // Arms
  ['L', 'R'].forEach(side => {
    const sign = side === 'L' ? -1 : 1;
    const sh = joints[`shoulder${side}`];
    const el = joints[`elbow${side}`];
    const wr = joints[`wrist${side}`];
    
    // Upper arm
    bowlerParts[`upperArm${side}`].rotation.set(sh.x, sh.y, sh.z);
    bowlerParts[`upperArm${side}`].position.set(sign * 0.2, 1.4, 0);
    
    // Lower arm
    bowlerParts[`lowerArm${side}`].rotation.set(el.x, 0, 0);
    
    // Hand
    const handPos = bowler.getHandPosition();
    if (side === 'R') {
      bowlerParts.handR.position.copy(handPos);
    }
  });
  
  // Legs
  ['L', 'R'].forEach(side => {
    const sign = side === 'L' ? -1 : 1;
    const hip = joints[`hip${side}`];
    const knee = joints[`knee${side}`];
    
    bowlerParts[`upperLeg${side}`].rotation.set(hip.x, 0, 0);
    bowlerParts[`lowerLeg${side}`].rotation.set(knee.x, 0, 0);
  });
}

function updateFielders() {
  // Simple: fielders run toward ball if it's hit
  if (State.phase === Phases.CHASE && ball) {
    fielderMeshes.forEach(f => {
      if (!f.targetPos && Math.random() < 0.02) {
        // Some fielders react
        const angle = Math.atan2(ball.pos.x, ball.pos.z);
        const dist = Math.hypot(ball.pos.x, ball.pos.z);
        if (dist < 50) {
          f.targetPos = { x: ball.pos.x, z: ball.pos.z };
        }
      }
      if (f.targetPos) {
        const dx = f.targetPos.x - f.mesh.position.x;
        const dz = f.targetPos.z - f.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.5) {
          f.mesh.position.x += dx * 0.02;
          f.mesh.position.z += dz * 0.02;
          // Face ball
          f.mesh.rotation.y = Math.atan2(dx, dz);
        }
      }
    });
  }
}

function addTrailPoint(pos) {
  trailPositions[trailIndex * 3] = pos.x;
  trailPositions[trailIndex * 3 + 1] = pos.y;
  trailPositions[trailIndex * 3 + 2] = pos.z;
  trailIndex = (trailIndex + 1) % 50;
  trailLine.geometry.setDrawRange(0, Math.min(trailIndex + 1, 50));
  trailLine.geometry.attributes.position.needsUpdate = true;
}

// ===== MAIN LOOP =====
function animate(time) {
  requestAnimationFrame(animate);
  
  const dt = hitStopTimer > 0 ? 0 : Math.min((time - lastTime) / 1000, 1/30);
  lastTime = time;
  
  if (hitStopTimer > 0) {
    hitStopTimer -= dt;
    if (hitStopTimer <= 0) hitStopTimer = 0;
  }
  
  // Update game logic
  if (State.phase !== Phases.MENU && State.phase !== Phases.OVER && State.phase !== Phases.PAUSED) {
    // Bowler
    const handPos = bowler.update(dt, performance.now() / 1000 - State.ballStartTime);
    
    // Release ball
    if (bowler.state === BowlerState.RELEASE && bowler.t < dt * 2) {
      releaseBall();
    }
    
    // Ball physics
    if (State.phase === Phases.FLIGHT || State.phase === Phases.CHASE) {
      updateBall(dt);
    }
    
    // Contact check
    if (State.phase === Phases.FLIGHT) {
      checkContact();
    }
    
    // Batter visual
    updateBatterVisual();
    
    // Bowler visual
    if (State.phase === Phases.RUNUP || State.phase === Phases.GATHER || 
        State.phase === Phases.RELEASE || State.phase === Phases.FOLLOWTHROUGH) {
      updateBowlerVisual();
    }
    
    // Fielders
    updateFielders();
    
    // Camera
    cameraSystem.update(dt, State, batter, bowler, ball);
  }
  
  // Update UI
  updateUI();
  
  // Render
  renderer.render(scene, camera);
}

// ===== EVENT HANDLERS =====
startBtn.addEventListener('click', () => {
  startScreen.classList.add('hidden');
  audio.init();
  startMatch();
});

againBtn.addEventListener('click', () => {
  endScreen.classList.add('hidden');
  startMatch();
});

// View toggle
viewToggleBtn.addEventListener('click', onViewToggle);

// Keyboard: V for view toggle
window.addEventListener('keydown', e => {
  if (e.code === 'KeyV') onViewToggle();
  if (e.code === 'Escape' && State.phase !== Phases.MENU && State.phase !== Phases.OVER) {
    State.phase = State.phase === Phases.PAUSED ? Phases.FLIGHT : Phases.PAUSED;
    showMessage(State.phase === Phases.PAUSED ? 'Paused' : 'Resumed', 500);
  }
});

// Resize
function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h); // update CSS style size too (fixes high-DPI overflow)
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  // FOV: 62 portrait, 50 landscape
  camera.fov = h > w ? 62 : 50;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
onResize();

// Visibility change - pause
document.addEventListener('visibilitychange', () => {
  if (document.hidden && State.phase !== Phases.MENU && State.phase !== Phases.OVER) {
    State.phase = Phases.PAUSED;
  }
});

// Settings from localStorage
const savedMuted = localStorage.getItem('cricfun3d_muted');
if (savedMuted === 'true') audio.setMuted(true);

const savedView = localStorage.getItem('cricfun3d_view');
if (savedView) cameraSystem.setMode(savedView);

// Show start screen
startBtn.disabled = false;
startBtn.textContent = 'PLAY';
document.getElementById('loadStatus').textContent = 'Ready to play';

// Expose for debugging
window.__cricfun = { State, ball, batter, bowler, camera: cameraSystem, audio, rng };