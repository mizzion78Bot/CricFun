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

// Sight screen — sized to frame the bowler, not blot out the whole horizon
const sightScreen = new THREE.Mesh(
  new THREE.PlaneGeometry(16, 7),
  new THREE.MeshStandardMaterial({ color: '#223326', side: THREE.DoubleSide })
);
sightScreen.position.set(0, 3.5, -CFG.pitchLen - 5);
scene.add(sightScreen);

// ===== STADIUM: stands, crowd, ad boards, floodlights =====
let umpire = null, umpireArmL = null, umpireArmR = null;
(function createStadium() {
  // Ad boards just inside the rope
  const boardCols = ['#123a63', '#8c1f2b', '#c9a227', '#0f5c3a', '#222b3a', '#5a2a82'];
  const boardGeo = new THREE.BoxGeometry(11, 1.1, 0.25);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const m = new THREE.Mesh(boardGeo, new THREE.MeshStandardMaterial({ color: boardCols[i % boardCols.length], roughness: 0.8 }));
    m.position.set(Math.cos(a) * (CFG.boundaryR + 1.4), 0.55, Math.sin(a) * (CFG.boundaryR + 1.4));
    m.rotation.y = -a + Math.PI / 2;
    scene.add(m);
  }

  // Two-tier stands — lighter, lower profile so they read as structure, not a dark wall
  const standMat = new THREE.MeshStandardMaterial({ color: '#5a6a78', roughness: 0.85 });
  for (let tier = 0; tier < 2; tier++) {
    const r = CFG.boundaryR + 9 + tier * 9;
    const y = 1.1 + tier * 2.0;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      // leave the sight-screen arc clear behind the bowler
      if (Math.abs(Math.cos(a)) < 0.28 && Math.sin(a) < 0) continue;
      const m = new THREE.Mesh(new THREE.BoxGeometry(14.5, 2.4, 7.5), standMat);
      m.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      m.rotation.y = -a + Math.PI / 2;
      scene.add(m);
    }
  }

  // Crowd: one instanced mesh, random colours
  const N = 900;
  const crowdGeo = new THREE.BoxGeometry(0.55, 0.75, 0.5);
  const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, N);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const palette = ['#e64c3c', '#3d7dd8', '#f2c94c', '#ffffff', '#2e8b57', '#e07a2e', '#9b59b6', '#2d2d2d'];
  for (let i = 0; i < N; i++) {
    const tier = i % 2;
    const r = CFG.boundaryR + 6.5 + tier * 9 + Math.random() * 4.5;
    let a = Math.random() * Math.PI * 2;
    // Nudge out of the sight-screen arc instead of skipping (avoids leaving
    // unset instance matrices at the origin, which would place stray crowd
    // boxes on the pitch).
    if (Math.abs(Math.cos(a)) < 0.28 && Math.sin(a) < 0) {
      a = Math.sin(a) < -0.5 ? a + 0.6 : a - 0.6;
    }
    dummy.position.set(Math.cos(a) * r, 2.0 + tier * 2.0 + Math.random() * 1.2, Math.sin(a) * r);
    dummy.rotation.y = -a;
    dummy.updateMatrix();
    crowd.setMatrixAt(i, dummy.matrix);
    crowd.setColorAt(i, col.set(palette[Math.floor(Math.random() * palette.length)]));
  }
  crowd.instanceMatrix.needsUpdate = true;
  if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
  scene.add(crowd);

  // Floodlights
  const poleMat = new THREE.MeshStandardMaterial({ color: '#5a6672', roughness: 0.7 });
  const lampMat = new THREE.MeshBasicMaterial({ color: '#fff8d6' });
  [[-52, -52], [52, -52], [-52, 52], [52, 52]].forEach(([x, z]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 26, 6), poleMat);
    pole.position.set(x, 13, z);
    scene.add(pole);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(6, 2.2, 0.5), lampMat);
    lamp.position.set(x, 27, z);
    lamp.lookAt(0, 0, 0);
    scene.add(lamp);
  });

  // Umpire at the bowler's end
  const umpMat = new THREE.MeshStandardMaterial({ color: '#f1ece0', roughness: 0.8 });
  umpire = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.85, 4, 8), umpMat);
  body.position.y = 1.05; body.castShadow = true; umpire.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), umpMat);
  head.position.y = 1.68; umpire.add(head);
  const armGeo = new THREE.CapsuleGeometry(0.05, 0.5, 4, 6);
  const armL = new THREE.Mesh(armGeo, umpMat); armL.position.set(-0.3, 1.28, 0); armL.rotation.z = 0.25; umpire.add(armL);
  const armR = new THREE.Mesh(armGeo, umpMat); armR.position.set(0.3, 1.28, 0); armR.rotation.z = -0.25; umpire.add(armR);
  umpire.position.set(-2.6, 0, -18.6);
  umpire.rotation.y = 0.3;
  scene.add(umpire);
})();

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

// The physical ball is only a few CSS pixels wide at the bowler's end.
// Track its exact projected center with a high-contrast, screen-space cue.
const deliveryCue = document.createElement('div');
deliveryCue.id = 'deliveryCue';
deliveryCue.hidden = true;
deliveryCue.setAttribute('aria-hidden', 'true');
deliveryCue.style.cssText = 'position:fixed;z-index:16;pointer-events:none;width:14px;height:14px;border-radius:50%;background:#ffde57;border:2px solid #19130c;box-shadow:0 0 0 1px white;transform:translate(-50%,-50%)';
document.body.append(deliveryCue);
const deliveryProjection = new THREE.Vector3();
function updateDeliveryCue() {
  deliveryCue.hidden = true;
  if (State.phase !== Phases.FLIGHT || !ballMesh.visible) return;
  camera.updateMatrixWorld();
  const p = deliveryProjection.copy(ballMesh.position).project(camera);
  if (!(Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 && p.z >= -1 && p.z <= 1)) return;
  const rect = renderer.domElement.getBoundingClientRect();
  deliveryCue.style.left = `${rect.left + (p.x + 1) * rect.width / 2}px`;
  deliveryCue.style.top = `${rect.top + (1 - p.y) * rect.height / 2}px`;
  deliveryCue.hidden = false;
}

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
    const r = 38 + (i % 3) * 8;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(Math.cos(angle) * r, 0.8, Math.sin(angle) * r);
    mesh.castShadow = true;
    fielderMeshes.push({ mesh, home: { x: Math.cos(angle) * r, z: Math.sin(angle) * r }, targetPos: null });
    scene.add(mesh);
  }
  // Wicket-keeper
  const kGeo = new THREE.CapsuleGeometry(0.13, 1.5, 4, 8);
  const kMesh = new THREE.Mesh(kGeo, new THREE.MeshStandardMaterial({ color: '#e0b84a', roughness: 0.7 }));
  kMesh.position.set(0, 0.85, 3.4);
  kMesh.castShadow = true;
  fielderMeshes.push({ mesh: kMesh, home: { x: 0, z: 3.4 }, targetPos: null });
  scene.add(kMesh);
}
createFielders();

// ===== GAME OBJECTS =====
const bowler = new Bowler();
const batter = new Batter(State.handedness || 'right');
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
const reqRateEl = document.getElementById('reqRate');
const timingFill = document.getElementById('timingFill');
const timingPerfect = document.getElementById('timingPerfect');
const viewToggleBtn = document.getElementById('viewToggle') || createViewToggleBtn();
const replayBtn = document.getElementById('replayBtn');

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

// ===== GAME-CLOCK TIMERS (no gameplay setTimeout) =====
let gameTimers = [];
function after(sec, fn) { gameTimers.push({ at: (performance.now() / 1000) + sec, fn }); }
function clearTimers() { gameTimers = []; }
function runTimers() {
  const now = performance.now() / 1000;
  for (let i = gameTimers.length - 1; i >= 0; i--) {
    if (now >= gameTimers[i].at) {
      const tmr = gameTimers.splice(i, 1)[0];
      try { tmr.fn(); } catch (err) { console.error(err); }
    }
  }
}
function vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }

function startMatch() {
  State.resetMatch();
  rngSeed = State.seed || 1;
  lastStakesTier = 0;
  State.phase = Phases.GUARD;
  showMessage('Guard', 1000);
  nextBall();
  animate(0);
}

function nextBall() {
  clearTimers();
  State.missAnnounced = false;
  State.missAnnounced = false;
  State.resetBall();
  State.trajectory = [];
  State.replaySamples = null;
  replayBtn.classList.add('hidden');
  State.phase = Phases.GUARD;
  ballMesh.visible = false;
  trailLine.geometry.setDrawRange(0, 0);
  trailIndex = 0;

  // Select delivery
  bowler.selectDelivery(State.balls + 1, rng, State.gameMode === 'chase' ? State.stakesTier() : 0);

  // Reset bowler/batter
  bowler.reset();
  batter.reset();
  batter.setHandedness(State.handedness || 'right');

  // Position ball at bowler's hand
  const handPos = bowler.getHandPosition();
  ball.reset(handPos.x, handPos.y, handPos.z, 0, 0, 0);
  ballMesh.position.set(handPos.x, handPos.y, handPos.z);
  ballMesh.visible = true;

  fielderMeshes.forEach(f => { f.targetPos = null; });
  if (State.balls === 0) {
    showMessage('Swipe where you want to hit it', 2200);
  } else if (State.balls === 1) {
    showMessage('Watch the ring — swing when it glows gold', 2000);
  } else {
    showMessage(`Ball ${State.balls + 1}`, 800);
  }

  // Start bowler run-up after guard (game clock)
  after(0.8, () => {
    if (State.phase === Phases.GUARD) {
      State.phase = Phases.RUNUP;
      State.ballStartTime = performance.now() / 1000;
      audio.playFootsteps();
    }
  });
}

function releaseBall() {
  // Use synchronized release data: position from hand bone + velocity
  const release = bowler.getReleaseData();
  const handPos = release.position;
  const vel = release.velocity;

  ball.reset(handPos.x, handPos.y, handPos.z, vel.x, vel.y, vel.z);
  ballMesh.position.set(handPos.x, handPos.y, handPos.z);
  ballMesh.visible = true;

  State.phase = Phases.FLIGHT;
  State.releaseTime = performance.now() / 1000;
  State.ballStartTime = State.releaseTime;
  State.trajectory = [{ x: ball.pos.x, y: ball.pos.y, z: ball.pos.z }];
  batter.startBacklift(State.releaseTime);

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

  // Record trajectory for replay
  if (State.trajectory && State.trajectory.length < 600) {
    State.trajectory.push({ x: ball.pos.x, y: ball.pos.y, z: ball.pos.z });
  }

  // Bounce sound
  if (ball.pos.y <= ball.radius + 0.01 && ball.vel.y > -0.5 && ball.vel.y < 0.5 && !ball.bouncedSinceHit) {
    audio.playBounce({ x: ball.pos.x, y: ball.pos.y, z: ball.pos.z });
  }

  if (State.phase === Phases.FLIGHT) {
    // Stumps hit (bowled)
    if (ball.pos.z >= -0.1 && ball.pos.z <= 0.1 &&
        Math.abs(ball.pos.x) <= 0.114 && ball.pos.y <= 0.711) {
      onBowled();
      return;
    }
    // Past the bat without contact -> keeper takes it
    if (ball.pos.z > 0.3) {
      // Swung and missed (committed to a shot) vs. left it alone
      if (batter.isSwinging() || batter.state === BatterState.FOLLOWTHROUGH) {
        onBeaten();
      } else {
        onDotBall('Left alone');
      }
      return;
    }
    return;
  }

  // ===== CHASE =====

  // Catch: in the air, dropping, a fielder underneath it
  if (!ball.bouncedSinceHit && ball.vel.y < 0 && ball.pos.y < 2.4 && ball.pos.y > 0.2) {
    for (const f of fielderMeshes) {
      const d = Math.hypot(f.mesh.position.x - ball.pos.x, f.mesh.position.z - ball.pos.z);
      if (d < 1.2) { onCaught(); return; }
    }
  }

  // Boundary
  if (isSix(ball)) { onBoundary(6); return; }
  if (isFour(ball)) { onBoundary(4); return; }

  // Ball dies in the field -> running between wickets
  const speed = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z);
  const grounded = ball.pos.y <= ball.radius + 0.08;
  if ((grounded && speed < 1.1) || performance.now() / 1000 - State.chaseStart > 7) {
    const dist = Math.hypot(ball.pos.x, ball.pos.z);
    onRuns(dist < 26 ? 1 : dist < 46 ? 2 : 3);
  }
}

function checkContact() {
  // Ideal contact time: when ball reaches contactZ
  const idealContactTime = State.ballStartTime + (CFG.contactZ - CFG.deliverZ) / Math.max(0.1, Math.abs(ball.vel.z));

  // Batter updates and checks for contact
  const batFace = batter.update(1/60, ball.pos, idealContactTime);

  if (batter.state === BatterState.CONTACT && batter.contactResolved) {
    batter.contactResolved = false;
    // Swing but way off the ball -> miss (ball carries on to the keeper)
    if (batFace.quality === 'miss') {
      if (!State.missAnnounced) {
        State.missAnnounced = true;
        showTimingFeedback(batFace.timingError, 'miss');
        showMessage('MISS', 700);
      }
      return;
    }
    State.missAnnounced = false;

    // Contact occurred!
    State.phase = Phases.CONTACT;
    State.hitInfo = batFace;

    // Assertion: bat face must be at the ball on contact frame (sweet hit < 8cm)
    const batPos = batter.getBatPosition();
    const contactDist = Math.hypot(
      batPos.x - ball.pos.x,
      batPos.y - ball.pos.y,
      batPos.z - ball.pos.z
    );
    if (batFace.quality === 'sweet' && contactDist > 0.08) {
      console.warn(`Contact distance ${(contactDist*100).toFixed(1)}cm exceeds 8cm threshold`);
    }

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

    // Haptics
    if (batFace.quality === 'sweet') vibrate(25);
    else if (batFace.quality === 'good') vibrate(12);

    // Camera to chase after follow-through (game clock)
    after(0.4, () => {
      if (State.phase !== Phases.CONTACT) return;
      cameraSystem.setMode(CameraMode.CHASE);
      State.phase = Phases.CHASE;
      State.chaseStart = performance.now() / 1000;
      fieldersTargetBall();
    });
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

// Practice mode: determine if shot choice was correct for the delivery
function isShotCorrectForDelivery(shotType, deliveryType) {
  const goodMatches = {
    'yorker': ['block', 'drive'],
    'full_toss': ['drive', 'loft'],
    'half_volley': ['drive', 'loft'],
    'bouncer': ['block', 'pull'],
    'stock': ['drive', 'block', 'cut', 'pull'],
    'inswing': ['drive', 'block'],
    'outswing': ['drive', 'block'],
    'off_spin': ['drive', 'cut', 'sweep'],
    'leg_spin': ['drive', 'pull', 'sweep'],
    'slower': ['block', 'drive'],
  };
  const good = goodMatches[deliveryType] || ['drive', 'block'];
  return good.includes(shotType);
}

function logPracticeDecision(outcome) {
  if (!State.practice.active || !State.practice.currentDelivery || !batter) return;
  const delivery = State.practice.currentDelivery.type;
  const shot = batter.shotType;
  const quality = batter.contactQuality;
  const correct = isShotCorrectForDelivery(shot, delivery);
  State.practice.decisionLog.push({
    ball: State.practice.ballsCompleted,
    delivery,
    shot,
    timingError: batter.timingError,
    quality,
    outcome,
    correct,
  });
}

// ===== UMPIRE SIGNALS =====
let umpireTimer = null;
function umpireSignal(type) {
  if (!umpireArmL || !umpireArmR) return;
  const armL = umpireArmL, armR = umpireArmR;
  armL.position.set(-0.3, 1.28, 0); armL.rotation.set(0, 0, 0.25);
  armR.position.set(0.3, 1.28, 0);  armR.rotation.set(0, 0, -0.25);
  if (type === 'six') {
    armL.position.y = 2.0; armR.position.y = 2.0;
    armL.rotation.z = 0; armR.rotation.z = 0;
  } else if (type === 'four') {
    armR.rotation.z = -1.55; armR.position.set(0.45, 1.45, 0);
  } else if (type === 'out') {
    armR.position.y = 2.0; armR.rotation.z = -0.05;
  } else if (type === 'dot') {
    armL.position.set(-0.42, 1.45, 0); armL.rotation.z = 1.25;
  }
  if (umpireTimer) clearTimeout(umpireTimer);
  umpireTimer = setTimeout(() => {
    armL.position.set(-0.3, 1.28, 0); armL.rotation.set(0, 0, 0.25);
    armR.position.set(0.3, 1.28, 0);  armR.rotation.set(0, 0, -0.25);
  }, 1700);
}

// ===== REPLAY =====
let replayIdx = 0, replayT = 0, replayPrevMode = null;
function offerReplay() {
  if (State.trajectory && State.trajectory.length > 6) {
    State.replaySamples = State.trajectory.slice();
    replayBtn.classList.remove('hidden');
  } else {
    State.replaySamples = null;
    replayBtn.classList.add('hidden');
  }
}
function startReplay() {
  if (!State.replaySamples || State.replaySamples.length < 4) return;
  clearTimers();
  replayT = 0; replayIdx = 0;
  replayPrevMode = cameraSystem.mode;
  ballMesh.visible = true;
  ballMesh.material.emissiveIntensity = 0;
  replayBtn.classList.add('hidden');
  State.phase = 'replay';
}
function updateReplay(dt) {
  replayT += dt;
  const s = State.replaySamples;
  const i = Math.min(s.length - 1, Math.floor(replayT * 60));
  const p0 = s[i];
  ballMesh.position.set(p0.x, p0.y, p0.z);
  const p1 = s[Math.min(s.length - 1, i + 10)];
  let dx = p1.x - p0.x, dz = p1.z - p0.z;
  const dl = Math.hypot(dx, dz) || 1;
  dx /= dl; dz /= dl;
  // side-on, slightly ahead of the ball
  camera.position.set(p0.x - dz * 8 + dx * 2, Math.max(1.6, p0.y + 2.0), p0.z + dx * 8 + dz * 2);
  camera.lookAt(p0.x, Math.max(0.4, p0.y), p0.z);
  if (i >= s.length - 1 || replayT > 3.2) endReplay();
}
function endReplay() {
  ballMesh.visible = false;
  State.phase = Phases.RESULT;
  cameraSystem.setMode(replayPrevMode || CameraMode.FIRST);
  cameraSystem.setHelmetVisible(State.helmetOn && cameraSystem.mode === CameraMode.FIRST);
  after(0.7, checkOver);
}

// ===== OUTCOMES =====
function afterOutcome(sec) {
  after(sec, () => { replayBtn.classList.add('hidden'); checkOver(); });
}

function onBoundary(runs) {
  State.phase = Phases.RESULT;
  clearTimers();
  State.addRuns(runs);
  logPracticeDecision(runs >= 4 ? 'boundary' : 'dot');
  if (runs === 6) {
    showMessage('SIX!', 1600);
    audio.playCrowd('roar', 1);
    umpireSignal('six');
    vibrate(35);
  } else {
    showMessage('FOUR!', 1600);
    audio.playCrowd('roar', 0.65);
    umpireSignal('four');
    vibrate(25);
  }
  offerReplay();
  afterOutcome(2.4);
}

function onBowled() {
  State.phase = Phases.RESULT;
  clearTimers();
  State.addWicket();
  logPracticeDecision('bowled');
  showMessage('BOWLED!', 1600);
  audio.playStumps(ball.pos);
  audio.playCrowd('groan', 0.8);
  umpireSignal('out');
  vibrate(30);
  resetStumps();
  offerReplay();
  afterOutcome(2.4);
}

function onCaught() {
  State.phase = Phases.RESULT;
  clearTimers();
  State.addWicket();
  logPracticeDecision('caught');
  showMessage('CAUGHT!', 1600);
  audio.playCrowd('groan', 0.8);
  umpireSignal('out');
  vibrate(30);
  offerReplay();
  afterOutcome(2.4);
}

function onRuns(runs) {
  State.phase = Phases.RESULT;
  clearTimers();
  State.addRuns(runs);
  logPracticeDecision(runs + ' run' + (runs > 1 ? 's' : ''));
  showMessage(runs === 1 ? '1 RUN' : runs + ' RUNS', 1200);
  audio.playCrowd('roar', 0.25);
  afterOutcome(1.5);
}

function onDotBall(text) {
  if (State.phase === Phases.RESULT) return;
  State.phase = Phases.RESULT;
  clearTimers();
  logPracticeDecision('dot');
  showMessage(text || 'DOT BALL', 1100);
  if (text) umpireSignal('dot');
  afterOutcome(1.4);
}

function onBeaten() {
  if (State.phase === Phases.RESULT) return;
  State.phase = Phases.RESULT;
  clearTimers();
  logPracticeDecision('beaten');
  showMessage('BEATEN!', 1100);
  audio.play('batEdge', { gain: 0.25 }); // sharp tick-like "swish past" cue, quieter than an edge
  audio.playCrowd('groan', 0.3);
  vibrate(8);
  afterOutcome(1.4);
}

function checkOver() {
  State.balls++;
  State.deliveryIndex++;
  if (State.isWin() || State.isOver()) {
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

let lastStakesTier = 0;
function updateRequiredRate() {
  if (State.gameMode !== 'chase') { reqRateEl.textContent = ''; return; }
  const rr = State.requiredRate();
  const tier = State.stakesTier();
  const ballsLeft = State.maxBalls - State.balls;

  if (rr === null) {
    reqRateEl.textContent = '';
  } else if (ballsLeft <= 2 && ballsLeft > 0) {
    const runsNeeded = Math.max(0, State.target - State.runs);
    reqRateEl.textContent = `NEED ${runsNeeded} OFF ${ballsLeft}`;
    reqRateEl.style.color = '#ff4d4d';
    reqRateEl.style.fontSize = '13px';
  } else {
    reqRateEl.textContent = `RRR ${rr.toFixed(1)}`;
    reqRateEl.style.color = tier >= 2 ? '#ff4d4d' : tier === 1 ? '#ffd166' : '#8fd0a8';
    reqRateEl.style.fontSize = '11px';
  }

  // Pulse + camera tighten when crossing into a higher stakes tier
  if (tier > lastStakesTier) {
    reqRateEl.style.transition = 'none';
    reqRateEl.style.transform = 'scale(1.5)';
    requestAnimationFrame(() => {
      reqRateEl.style.transition = 'transform .3s ease';
      reqRateEl.style.transform = 'scale(1)';
    });
    if (tier === 3) {
      camera.fov = Math.max(48, camera.fov - 6); // slightly tighter FOV for tension
      camera.updateProjectionMatrix();
    }
  }
  lastStakesTier = tier;
}

function updateUI() {
  scoreEl.innerHTML = `${State.runs}<span style="font-size:13px;color:#8fd0a8">/${State.target}</span>`;
  oversEl.textContent = `OVERS ${Math.floor(State.balls / 6)}.${State.balls % 6}`;
  ballNumEl.textContent = State.balls + 1;
  updateRequiredRate();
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
    const idealContactTime = State.ballStartTime + (CFG.contactZ - CFG.deliverZ) / Math.max(0.1, Math.abs(ball.vel.z));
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

function fieldersTargetBall() {
  // Predict where the ball will next be playable, then send the nearest two fielders
  const sim = { pos: { ...ball.pos }, vel: { ...ball.vel }, bouncedSinceHit: ball.bouncedSinceHit };
  let landing = { x: ball.pos.x, z: ball.pos.z };
  for (let step = 0; step < 360; step++) {
    stepBall(sim, 1 / 60);
    landing = { x: sim.pos.x, z: sim.pos.z };
    if (sim.pos.y <= 0.25 && sim.vel.y <= 0) break;
  }
  const sorted = fielderMeshes.slice().sort((a, b) =>
    Math.hypot(a.mesh.position.x - landing.x, a.mesh.position.z - landing.z) -
    Math.hypot(b.mesh.position.x - landing.x, b.mesh.position.z - landing.z));
  sorted[0].targetPos = { x: landing.x, z: landing.z };
  if (sorted[1]) sorted[1].targetPos = { x: landing.x, z: landing.z };
}

function updateFielders(dt) {
  const speed = 7.5;
  for (const f of fielderMeshes) {
    const goal = (f.targetPos && State.phase === Phases.CHASE) ? f.targetPos : f.home;
    const dx = goal.x - f.mesh.position.x;
    const dz = goal.z - f.mesh.position.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.3) {
      const s = Math.min(d, speed * dt);
      f.mesh.position.x += (dx / d) * s;
      f.mesh.position.z += (dz / d) * s;
      f.mesh.rotation.y = Math.atan2(dx, dz);
    }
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
  
  if (State.phase === 'replay') {
    updateReplay(dt);
    updateUI();
    renderer.render(scene, camera);
    return;
  }

  // Update game logic
  if (State.phase !== Phases.MENU && State.phase !== Phases.OVER && State.phase !== Phases.PAUSED) {
    runTimers();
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
    updateBowlerVisual();

    // Fielders
    updateFielders(dt);
    
    // Camera
    cameraSystem.update(dt, State, batter, bowler, ball);
  }
  
  // Update UI
  updateUI();
  
  // Render
  updateDeliveryCue();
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
replayBtn.addEventListener('click', (e) => { e.stopPropagation(); startReplay(); });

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

const savedHandedness = localStorage.getItem('cricfun3d_handedness');
if (savedHandedness) State.handedness = savedHandedness;

// ===== SETTINGS UI =====
const settingsBtn = document.getElementById('settingsBtn');
const settingsOverlay = document.getElementById('settingsOverlay');
const closeSettingsBtn = document.getElementById('closeSettingsBtn');
const handednessToggle = document.getElementById('handednessToggle');
const helmetToggle = document.getElementById('helmetToggle');
const reduceMotionToggle = document.getElementById('reduceMotionToggle');
const muteToggle = document.getElementById('muteToggle');
const modeChaseBtn = document.getElementById('modeChase');
const modePracticeBtn = document.getElementById('modePractice');
const practiceBtn = document.getElementById('practiceBtn');

function toggleSettingsEl(el, on) {
  if (on) {
    el.classList.add('on');
    el.querySelector('.knob').style.transform = 'translateX(20px)';
  } else {
    el.classList.remove('on');
    el.querySelector('.knob').style.transform = '';
  }
}

settingsBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  settingsOverlay.classList.remove('hidden');
  // Sync toggles with state
  toggleSettingsEl(handednessToggle, State.handedness === 'left');
  toggleSettingsEl(helmetToggle, State.helmetOn);
  toggleSettingsEl(reduceMotionToggle, State.reduceMotion);
  toggleSettingsEl(muteToggle, audio.muted);
  modeChaseBtn.classList.toggle('active', State.gameMode === 'chase');
  modePracticeBtn.classList.toggle('active', State.gameMode === 'practice');
});

closeSettingsBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  settingsOverlay.classList.add('hidden');
  // Save settings
  localStorage.setItem('cricfun3d_handedness', State.handedness);
  localStorage.setItem('cricfun3d_view', cameraSystem.mode);
  localStorage.setItem('cricfun3d_muted', audio.muted);
  // Apply helmet
  cameraSystem.setHelmetVisible(State.helmetOn && cameraSystem.mode === CameraMode.FIRST);
  // Apply batter handedness
  batter.setHandedness(State.handedness);
});

function makeToggleHandler(el, key, setter) {
  return (e) => {
    e.stopPropagation();
    const on = !el.classList.contains('on');
    toggleSettingsEl(el, on);
    setter(on);
    localStorage.setItem(key, on ? 'true' : 'false');
  };
}

handednessToggle.addEventListener('click', (e) => {
  e.stopPropagation();
  const on = !handednessToggle.classList.contains('on');
  toggleSettingsEl(handednessToggle, on);
  State.handedness = on ? 'left' : 'right';
  batter.setHandedness(State.handedness);
  localStorage.setItem('cricfun3d_handedness', State.handedness);
});

helmetToggle.addEventListener('click', makeToggleHandler(helmetToggle, 'cricfun3d_helmet', (on) => {
  State.helmetOn = on;
  cameraSystem.setHelmetVisible(on && cameraSystem.mode === CameraMode.FIRST);
}));

reduceMotionToggle.addEventListener('click', makeToggleHandler(reduceMotionToggle, 'cricfun3d_reduceMotion', (on) => {
  State.reduceMotion = on;
}));

muteToggle.addEventListener('click', makeToggleHandler(muteToggle, 'cricfun3d_muted', (on) => {
  audio.setMuted(on);
}));

modeChaseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  modeChaseBtn.classList.add('active');
  modePracticeBtn.classList.remove('active');
  State.gameMode = 'chase';
});

modePracticeBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  modePracticeBtn.classList.add('active');
  modeChaseBtn.classList.remove('active');
  State.gameMode = 'practice';
});

// ===== PRACTICE MODE =====
practiceBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  settingsOverlay.classList.add('hidden');
  startPracticeMode();
});

function startPracticeMode() {
  State.gameMode = 'practice';
  State.practice.active = true;
  State.practice.ballsCompleted = 0;
  State.practice.decisionLog = [];
  startMatch();
  showMessage('PRACTICE · Watch → Decide → Commit → Hit', 2000);
}

function startPracticeBall() {
  if (State.practice.ballsCompleted >= State.practice.maxPracticeBalls) {
    endPracticeMode();
    return;
  }
  State.practice.ballsCompleted++;
  State.practice.currentDelivery = null;
  State.practice.awaitingDecision = false;
  
  // Select a random delivery for practice
  const types = Object.values(DeliveryType);
  const deliveryType = types[Math.floor(Math.random() * types.length)];
  const pace = 20 + Math.random() * 15;
  
  State.practice.currentDelivery = { type: deliveryType, pace };
  
  State.resetBall();
  State.phase = Phases.GUARD;
  ballMesh.visible = false;
  trailLine.geometry.setDrawRange(0, 0);
  trailIndex = 0;
  
  bowler.selectDelivery(State.practice.ballsCompleted, rng);
  bowler.deliveryType = deliveryType;
  bowler.pace = pace;
  bowler.reset();
  batter.reset();
  batter.setHandedness(State.handedness || 'right');
  
  const handPos = bowler.getHandPosition();
  ball.reset(handPos.x, handPos.y, handPos.z, 0, 0, 0);
  ballMesh.position.set(handPos.x, handPos.y, handPos.z);
  ballMesh.visible = true;
  
  showMessage(`Practice ${State.practice.ballsCompleted}/${State.practice.maxPracticeBalls}`, 800);
  
  after(0.6, () => {
    if (State.phase === Phases.GUARD) {
      State.phase = Phases.RUNUP;
      State.ballStartTime = performance.now() / 1000;
      audio.playFootsteps();
    }
  });
}

function endPracticeMode() {
  State.practice.active = false;
  State.phase = Phases.OVER;
  showPracticeResults();
}

function showPracticeResults() {
  endTitle.textContent = 'PRACTICE COMPLETE';
  const correct = State.practice.decisionLog.filter(d => d.correct).length;
  const total = State.practice.decisionLog.length;
  const accuracy = total > 0 ? Math.round(correct / total * 100) : 0;
  
  let logHtml = `<div>Decision Accuracy: ${correct}/${total} (${accuracy}%)</div>`;
  State.practice.decisionLog.forEach((d, i) => {
    logHtml += `<div style="font-size:11px;margin:4px 0;opacity:0.8">
      Ball ${i+1}: ${d.delivery} → ${d.shot} → ${d.quality} ${d.correct ? '✓' : '✗'}
    </div>`;
  });
  
  endStats.innerHTML = logHtml;
  endScreen.classList.remove('hidden');
  hud.classList.remove('on');
}

// Modify startMatch to support practice mode
const origStartMatch = startMatch;
startMatch = function() {
  if (State.gameMode === 'practice' && !State.practice.active) {
    startPracticeBall();
    return;
  }
  origStartMatch();
};

// Modify checkOver to support practice mode
const origCheckOver = checkOver;
checkOver = function() {
  if (State.gameMode === 'practice') {
    startPracticeBall();
    return;
  }
  origCheckOver();
};

// Show start screen
startBtn.disabled = false;
startBtn.textContent = 'PLAY';
document.getElementById('loadStatus').textContent = 'Ready to play';

// Expose for debugging
window.__cricfun = { State, ball, batter, bowler, camera: cameraSystem, audio, rng, onBoundary, onCaught, onBowled, onRuns, startReplay };