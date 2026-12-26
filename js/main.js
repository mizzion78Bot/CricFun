// main.js - Main game loop, renderer, integration

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js';
import { CFG, Ball, stepBall, isSix, isFour, exitVelocity, timeToBat, hitsStumps } from './physics.js';
import { State, Phases } from './state.js';
import { Bowler, BowlerState, DeliveryType } from './bowler.js';
import { Batter, ShotType, BatterState } from './batter.js';
import { CameraSystem, CameraMode } from './camera.js';
import { batPose } from './batPose.js';
import { InputManager } from './input.js';
import { audio } from './audio.js';
import {CHASES,loadProgress,saveProgress,dailyChase,finishProgress,shareDaily,getSaved,saveValue} from './progress.js';
import { ringOpacity,recordTiming } from './guidance.js';
import { FIELD, nearestFielders, playableCatch, runningScore } from './fielding.js';
import {movementFor,predictDelivery} from './delivery.js';
import {timingHelp,difficultyFor} from './difficulty.js';
import { shapeContact } from './shotResult.js';
import {BowlerControl, RUNUP_TIME, MIN_HOLD_MS, targetOnPitch, planDelivery, PACES} from './bowlerControl.js';
import {decideSwing} from './aiBatter.js';
import {Match, aiDifficultyFromRuns, AI_PAR_TOTAL} from './match.js';
import { GameClock } from './clock.js';
const clock = new GameClock();
const progress=loadProgress(localStorage);
let lastResult=null,lastStars=0;
State.challenge=null;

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
  grd.addColorStop(0, '#75bfe6');
  grd.addColorStop(0.45, '#a1d9ee');
  grd.addColorStop(0.72, '#c3e4ea');
  grd.addColorStop(1, '#dfeddf');
  g.fillStyle = grd; g.fillRect(0, 0, 8, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  scene.background = t;
})();
scene.fog = new THREE.Fog('#dfeddf', 120, 330);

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
scene.add(createCrease(-1.22)); // batting crease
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
scene.add(createStumps(-CFG.pitchLen));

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
  new THREE.PlaneGeometry(9, 4.5),
  new THREE.MeshStandardMaterial({ color: '#1d3543', side: THREE.DoubleSide })
);
sightScreen.position.set(0, 2.25, -CFG.pitchLen - 9);
scene.add(sightScreen);

// ===== STADIUM: stands, crowd, ad boards, floodlights =====
let crowdMesh=null;const crowdRest=[];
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
  crowdMesh=crowd;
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
    crowdRest.push({x:dummy.position.x,y:dummy.position.y,z:dummy.position.z,rotation:dummy.rotation.y});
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
  for(const side of [-1,1]) {
    const leg=new THREE.Mesh(new THREE.CapsuleGeometry(0.065,0.65,3,6),new THREE.MeshStandardMaterial({color:'#34414b'}));
    leg.position.set(side*0.12,0.4,0);umpire.add(leg);
  }
  const armGeo = new THREE.CapsuleGeometry(0.05, 0.5, 4, 6);
  const armL = new THREE.Mesh(armGeo, umpMat); armL.position.set(-0.3, 1.28, 0); armL.rotation.z = 0.25; umpire.add(armL);
  const armR = new THREE.Mesh(armGeo, umpMat); armR.position.set(0.3, 1.28, 0); armR.rotation.z = -0.25; umpire.add(armR);
  umpire.position.set(-2.6, 0, -18.6);
  umpire.rotation.y = 0.3;
  umpireArmL = armL; umpireArmR = armR;
  scene.add(umpire);
})();

// ===== BALL MESH =====
const ballMesh = new THREE.Mesh(
  new THREE.SphereGeometry(0.036, 16, 16),
  new THREE.MeshStandardMaterial({ 
    color: '#fff5db', 
    roughness: 0.3, 
    metalness: 0.1 
  })
);
ballMesh.castShadow = true;
ballMesh.visible = false;
scene.add(ballMesh);

// The physical ball is only a few CSS pixels wide at the bowler's end.
// Track its exact projected center with a high-contrast, screen-space cue, and
// close a ring around it: the moment the ring meets the ball is the moment to swipe.
const deliveryCue = document.createElement('div');
deliveryCue.id = 'deliveryCue';
deliveryCue.hidden = true;
deliveryCue.setAttribute('aria-hidden', 'true');
deliveryCue.style.cssText = 'position:fixed;z-index:9;pointer-events:none;width:14px;height:14px;border-radius:50%;background:#ffde57;border:2px solid #19130c;box-shadow:0 0 0 1px white;transform:translate(-50%,-50%)';
const timingRing = document.createElement('div');
timingRing.id = 'timing-ring';
timingRing.hidden = true;
timingRing.setAttribute('aria-hidden', 'true');
timingRing.style.cssText = 'position:fixed;z-index:9;pointer-events:none;border-radius:50%;border:4px solid white;transform:translate(-50%,-50%)';
document.body.append(deliveryCue, timingRing);

let teaching={faced:0,confident:0,misses:0};
try { const saved=JSON.parse(getSaved(localStorage,'cricfun3d_teaching'));if(saved && ['faced','confident','misses'].every(k=>Number.isFinite(saved[k])&&saved[k]>=0))teaching=saved; } catch {}
State.timingAid=getSaved(localStorage,'cricfun3d_timingAid')||'auto';
const SWING_TIME = 0.12;   // s from swipe to bat on ball
const SWIPE_TRAVEL = 0.03; // s for a finger to cover the 40px that starts the swing
const deliveryProjection = new THREE.Vector3();
function updateDeliveryCue() {
  deliveryCue.hidden = true;
  timingRing.hidden = true;
  const live = [Phases.FLIGHT, Phases.CONTACT, Phases.CHASE].includes(State.phase);
  if (!live || !ballMesh.visible) return;
  camera.updateMatrixWorld();
  const dist = camera.position.distanceTo(ballMesh.position);
  const p = deliveryProjection.copy(ballMesh.position).project(camera);
  if (!(Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 && p.z >= -1 && p.z <= 1)) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const left = `${rect.left + (p.x + 1) * rect.width / 2}px`;
  const top = `${rect.top + (1 - p.y) * rect.height / 2}px`;
  const ballPx = ball.radius * 2 / dist * (rect.height / 2) / Math.tan(camera.fov * Math.PI / 360);
  if (ballPx < 14) {
    deliveryCue.style.left = left;
    deliveryCue.style.top = top;
    deliveryCue.hidden = false;
  }

  // Ring: only until the player swings
  if (State.isBowling() || State.phase !== Phases.FLIGHT || batter.state !== BatterState.BACKLIFT) return;
  const opacity=ringOpacity(State.timingAid,teaching);
  if(opacity===0)return;
  timingRing.style.opacity=opacity;
  const toSwipe = timeToBat(ball) - SWING_TIME - SWIPE_TRAVEL;
  const size = Math.max(ballPx, 18) + 12 + 170 * Math.max(0, Math.min(1, toSwipe / 0.75));
  timingRing.style.left = left;
  timingRing.style.top = top;
  timingRing.style.width = timingRing.style.height = `${size}px`;
  const now = toSwipe <= 0.09; // a swipe from here on is well timed
  timingRing.style.borderColor = now ? '#ffd700' : 'rgba(255,255,255,.85)';
  timingRing.style.boxShadow = now ? '0 0 22px 6px rgba(255,215,0,.85)' : '0 0 0 1px rgba(0,0,0,.4)';
  timingRing.hidden = false;
}

const ballShadow=new THREE.Mesh(new THREE.CircleGeometry(0.13,16),new THREE.MeshBasicMaterial({color:'#102414',transparent:true,opacity:0.32,depthWrite:false}));
ballShadow.rotation.x=-Math.PI/2;scene.add(ballShadow);
const bounceDust=new THREE.Mesh(new THREE.RingGeometry(0.08,0.18,16),new THREE.MeshBasicMaterial({color:'#ddbc85',transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false}));
bounceDust.rotation.x=-Math.PI/2;scene.add(bounceDust);let bounceTime=-10;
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

// Bat: the group's origin is the hands, and the blade hangs along -y
const batMesh = new THREE.Group();
const blade = new THREE.Mesh(
  new THREE.BoxGeometry(0.108, 0.56, 0.045),
  new THREE.MeshStandardMaterial({ color: '#d9b877', roughness: 0.6 })
);
blade.position.y = -0.5;
const handle = new THREE.Mesh(
  new THREE.CylinderGeometry(0.018, 0.018, 0.32, 8),
  new THREE.MeshStandardMaterial({ color: '#22313f', roughness: 0.8 })
);
batMesh.add(blade, handle);
const gloveMat = new THREE.MeshStandardMaterial({color:'#f8f8ef',roughness:0.8});
[0.055,-0.055].forEach(y => {
  const glove = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.082,0.075,0.063),gloveMat);
  glove.add(palm);
  for(let i=0;i<4;i++) {
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.011,0.04,3,5),gloveMat);
    finger.position.set(-0.032+i*0.021,-0.018,-0.035);glove.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.016,0.034,3,5),gloveMat);
  thumb.rotation.z=0.9;thumb.position.set(0.046,-0.005,0.005);glove.add(thumb);
  glove.position.y=y;batMesh.add(glove);
});
const sticker=new THREE.Mesh(new THREE.PlaneGeometry(0.082,0.21),new THREE.MeshStandardMaterial({color:'#15a96d',side:THREE.DoubleSide}));
sticker.position.set(0,-0.35,0.024);batMesh.add(sticker);
const spine=new THREE.Mesh(new THREE.BoxGeometry(0.035,0.52,0.018),blade.material);
spine.position.set(0,-0.5,-0.026);batMesh.add(spine);
const armMat=new THREE.MeshStandardMaterial({color:'#bb8764',roughness:0.85});
const sleeveMat=new THREE.MeshStandardMaterial({color:'#19a779',roughness:0.8});
function limb(mat,radius) {
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,1,8),mat);
  mesh.castShadow=true;batterGroup.add(mesh);return mesh;
}
const limbs={upperL:limb(sleeveMat,0.061),upperR:limb(sleeveMat,0.061),foreL:limb(armMat,0.043),foreR:limb(armMat,0.043)};
const frontPad=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.56,0.12),gloveMat);
const frontShoe=new THREE.Mesh(new THREE.BoxGeometry(0.17,0.1,0.3),sleeveMat);
const backShoe=frontShoe.clone();batterGroup.add(frontPad,frontShoe,backShoe);
const observerBody=new THREE.Group();batterGroup.add(observerBody);
const torso=new THREE.Mesh(new THREE.CapsuleGeometry(0.18,0.47,5,10),sleeveMat);observerBody.add(torso);
const batterHead=new THREE.Mesh(new THREE.SphereGeometry(0.13,12,10),armMat);observerBody.add(batterHead);
const batterHelmet=new THREE.Mesh(new THREE.SphereGeometry(0.15,12,8,0,Math.PI*2,0,Math.PI*0.6),new THREE.MeshStandardMaterial({color:'#17364e'}));observerBody.add(batterHelmet);
const backPad=frontPad.clone();batterGroup.add(backPad);
const legs={front:limb(sleeveMat,0.085),back:limb(sleeveMat,0.085)};
const limbAxis=new THREE.Vector3(0,1,0),limbDelta=new THREE.Vector3();
function placeLimb(mesh,a,b) {
  mesh.position.set((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);
  limbDelta.set(b.x-a.x,b.y-a.y,b.z-a.z);
  mesh.scale.y=limbDelta.length();mesh.quaternion.setFromUnitVectors(limbAxis,limbDelta.normalize());
}
batMesh.traverse(o => { o.castShadow = true; });
batterGroup.add(batMesh);

scene.add(batterGroup);

// ===== BOWLER MESH =====
// A jointed figure facing the batter. Each limb is a group that turns at its joint.
const BOWLER_START_Z = -25, BOWLER_CREASE_Z = -19.2;
const bowlerGroup = new THREE.Group();
function createBowler() {
  const kit = new THREE.MeshStandardMaterial({ color: '#ed8439', roughness: 0.7 });
  const skin = new THREE.MeshStandardMaterial({ color: '#b9825a', roughness: 0.8 });
  const segment = (parent, x, y, len, radius, mat) => {
    const joint = new THREE.Group();
    joint.position.set(x, y, 0);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, len - radius, 4, 8), mat);
    mesh.position.y = -len / 2;
    mesh.castShadow = true;
    joint.add(mesh);
    parent.add(joint);
    return joint;
  };

  const torso = new THREE.Group();
  torso.position.y = 0.92;
  bowlerGroup.add(torso);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.32, 4, 10), kit);
  chest.position.y = 0.3;
  chest.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 12), skin);
  head.position.y = 0.77;
  head.castShadow = true;
  torso.add(chest, head);

  const parts = { torso };
  // Facing the batter, the bowler's right is at -x
  for (const [side, x] of [['R', -1], ['L', 1]]) {
    parts[`arm${side}`] = segment(torso, x * 0.23, 0.55, 0.32, 0.055, kit);
    parts[`fore${side}`] = segment(parts[`arm${side}`], 0, -0.32, 0.34, 0.045, skin);
    parts[`leg${side}`] = segment(bowlerGroup, x * 0.1, 0.92, 0.46, 0.08, kit);
    parts[`shin${side}`] = segment(parts[`leg${side}`], 0, -0.46, 0.46, 0.065, kit);
  }
  parts.hand = new THREE.Object3D();
  parts.hand.position.y = -0.36;
  parts.foreR.add(parts.hand);
  bowlerGroup.position.set(0, 0, BOWLER_START_Z);
  scene.add(bowlerGroup);
  parts.kit=kit;
  return parts;
}
const bowlerParts = createBowler();

// ===== FIELDERS (simple) =====
const fielderMeshes = [];
function createFielders() {
  const kit=new THREE.MeshStandardMaterial({color:'#ed8439',roughness:0.8});
  const skin=new THREE.MeshStandardMaterial({color:'#ba8966',roughness:0.8});
  const dark=new THREE.MeshStandardMaterial({color:'#233c50',roughness:0.8});
  for(const home of FIELD) {
    const mesh=new THREE.Group();const body=new THREE.Mesh(new THREE.CapsuleGeometry(0.17,0.5,4,8),kit);body.position.y=1.15;mesh.add(body);
    const head=new THREE.Mesh(new THREE.SphereGeometry(.13,8,8),skin);head.position.y=1.72;mesh.add(head);
    const limbs=[];
    for(const side of [-1,1]) {
      const arm=new THREE.Group();arm.position.set(side*.24,1.4,0);
      const a=new THREE.Mesh(new THREE.CapsuleGeometry(.055,.48,3,6),kit);a.position.y=-.25;arm.add(a);mesh.add(arm);
      const leg=new THREE.Group();leg.position.set(side*.11,.86,0);
      const l=new THREE.Mesh(new THREE.CapsuleGeometry(.075,.7,3,6),dark);l.position.y=-.35;leg.add(l);mesh.add(leg);limbs.push({arm,leg,side});
    }
    mesh.position.set(home.x,0,home.z);mesh.traverse(o=>{if(o.isMesh)o.castShadow=true;});scene.add(mesh);
    fielderMeshes.push({mesh,home:{...home},targetPos:null,limbs});
  }
}
createFielders();

// ===== GAME OBJECTS =====
const bowler = new Bowler();
const batter = new Batter(State.handedness || 'right');
const ball = new Ball();
let match = new Match();
const bowlingControl = new BowlerControl();
let bowlingPace = 'medium';
let bowlingPointer = null;
let previousDelivery = null;
let repeatCount = 0;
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
  
  batter.commitSwing(data.direction, data.power, clock.now);
  audio.playWhoosh();
}

function onSwingRefine(direction, power) {
  if (State.phase === 'flight') batter.refineSwing(direction, power);
}

// The view the player chose. The chase camera takes over during a hit, and the
// next ball goes back to this one.
let playerView = CameraMode.FIRST;
function showPlayerView() {
  if(State.isBowling()){cameraSystem.setMode(CameraMode.BOWL);return;}
  cameraSystem.setMode(playerView);
  cameraSystem.setHelmetVisible(State.helmetOn && playerView === CameraMode.FIRST);
}

function onViewToggle() {
  playerView = playerView === CameraMode.FIRST ? CameraMode.CLASSIC : CameraMode.FIRST;
  if (cameraSystem.mode !== CameraMode.CHASE) showPlayerView();
  updateViewButton();
}

const seam=new THREE.Mesh(new THREE.TorusGeometry(0.0365,0.0018,4,28),new THREE.MeshStandardMaterial({color:'#cc3d30'}));ballMesh.add(seam);
const input = new InputManager(canvas, onSwingCommit, onViewToggle, onSwingRefine);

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
  btn.style.cssText = 'position:fixed;top:92px;bottom:auto;left:auto;right:14px;z-index:12;padding:8px 12px;font-size:11px';
  btn.textContent = 'CLASSIC VIEW';
  document.body.appendChild(btn);
  return btn;
}

function updateViewButton() {
  viewToggleBtn.textContent = playerView === CameraMode.FIRST ? 'CLASSIC VIEW' : 'HELMET VIEW';
}

// ===== TIMING FEEDBACK (PERFECT / EARLY / LATE) =====
const feedbackEl = document.createElement('div');
feedbackEl.id = 'timingFeedback';
document.body.appendChild(feedbackEl);

// ===== GAME LOGIC =====
let lastTime = 0;
let loopRunning = false;

// ===== GAME-CLOCK TIMERS (no gameplay setTimeout) =====
function after(sec, fn) { return clock.after(sec, fn); }
function clearTimers() { clock.clear(); }
function vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }

function startMatch() {
  State.resetMatch();
  State.maxBalls=State.challenge?.balls||12;State.maxWickets=3;
  if(State.challenge)State.target=State.challenge.target;
  match = new Match();previousDelivery=null;repeatCount=0;
  if(State.gameMode==='match') State.target=Infinity;
  bowlingControl.cancel();bowlingPointer=null;
  document.getElementById('inningsOverlay').classList.add('hidden');
  document.getElementById('pauseOverlay').classList.add('hidden');
  const querySeed = new URLSearchParams(location.search).get('seed');
  State.seed = querySeed !== null ? Number(querySeed) >>> 0 : State.challenge?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0];
  rngSeed = State.seed;
  clock.clear(); clock.freeze = 0; clock.accumulator = 0;
  lastTime = performance.now();
  camera.fov = innerHeight > innerWidth ? 62 : 50;
  camera.updateProjectionMatrix();
  cameraSystem.fp.yaw = 0; cameraSystem.fp.pitch = 0;
  startScreen.classList.add('hidden'); endScreen.classList.add('hidden');
  audio.init();
  State.practice.active = State.gameMode === 'practice';
  State.practice.ballsCompleted = 0; State.practice.decisionLog = [];
  lastStakesTier = 0;
  State.phase = Phases.GUARD;
  if (State.practice.active) startPracticeBall(); else nextBall();
  if (!loopRunning) {
    loopRunning = true;
    requestAnimationFrame(animate);
  }
}

function nextBall() {
  clearTimers();
  State.missAnnounced = false;
  restoreStumps();
  State.resetBall();
  State.wide=false;
  State.trajectory = [];
  State.replaySamples = null;
  replayBtn.classList.add('hidden');
  State.phase = Phases.GUARD;
  input.enabled=!State.isBowling();
  document.body.classList.toggle('bowling',State.isBowling());
  sightScreen.visible=!State.isBowling();
  document.getElementById('bowlingControls').classList.toggle('hidden',!State.isBowling());
  sleeveMat.color.set(State.isBowling()?'#ed8439':'#19a779');
  bowlerParts.kit.color.set(State.isBowling()?'#19a779':'#ed8439');
  showPlayerView();
  ballMesh.visible = false;
  trailLine.geometry.setDrawRange(0, 0);
  trailIndex = 0;

  // Select delivery
  bowler.selectDelivery(State.balls + 1, rng, Math.max(State.gameMode === 'chase' ? State.stakesTier() : 0,Math.floor(difficultyFor(progress,State.balls)*3)));
  batter.timingAssist=timingHelp(teaching.misses);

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
  if(State.isBowling()) {prepareBowlingBall();return;}
  if (State.balls === 0) {
    showMessage('Swipe when the ring closes on the ball', 2600);
  } else if (State.balls === 1) {
    showMessage('Swipe towards where you want to hit it', 2600);
  } else {
    showMessage(`Ball ${State.balls + 1}`, 800);
  }

  after(0.16, () => audio.play('batThick', {gain:0.15}));
  after(0.5, () => audio.play('batThick', {gain:0.15}));
  // Start bowler run-up after guard (game clock)
  after(0.8, () => {
    if (State.phase === Phases.GUARD) {
      State.phase = Phases.RUNUP;
      State.ballStartTime = clock.now;
      audio.playFootsteps();
    }
  });
}

// The physics releases the ball lower than the drawn hand. Blend the drawn ball
// from the hand onto its real path over the first quarter second.
const releaseOffset = new THREE.Vector3();
function placeBallMesh() {
  ballMesh.position.copy(ball.pos);
  if (State.phase === Phases.FLIGHT) {
    const left = 1 - (clock.now - State.releaseTime) / 0.25;
    if (left > 0) ballMesh.position.addScaledVector(releaseOffset, left);
  }
}

function releaseBall() {
  // Use synchronized release data: position from hand bone + velocity
  const release = bowler.getReleaseData();
  const handPos = release.position;
  const vel = release.velocity;

  ball.reset(handPos.x, handPos.y, handPos.z, vel.x, vel.y, vel.z);
  ball.bowled = true;
  Object.assign(ball,movementFor(bowler.deliveryType));
  State.deliveryWide=predictDelivery(handPos,vel,bowler.deliveryType).wide;
  ballMesh.position.set(handPos.x, handPos.y, handPos.z);
  ballMesh.visible = true;

  State.phase = Phases.FLIGHT;
  State.releaseTime = clock.now;
  State.ballStartTime = State.releaseTime;
  State.trajectory = [{ x: ball.pos.x, y: ball.pos.y, z: ball.pos.z }];
  bowlerParts.hand.getWorldPosition(releaseOffset).sub(ball.pos);
  batter.startBacklift(State.releaseTime);
  if(State.isBowling()) {
    batter.timingAssist=0;
    const prediction=predictDelivery(handPos,vel,bowler.deliveryType);
    const paceChanged=previousDelivery && Math.abs(previousDelivery.pace-bowler.pace)>4;
    repeatCount=previousDelivery?.type===bowler.deliveryType?repeatCount+1:0;
    const choice=decideSwing({deliveryType:bowler.deliveryType,line:prediction.at.x,onStumps:Math.abs(prediction.at.x)<0.15,repeats:repeatCount,paceChanged,speed:bowler.pace},aiDifficultyFromRuns(match.playerBatRuns,AI_PAR_TOTAL),rng,Math.min(1,(State.target-State.runs)/(State.maxBalls-State.balls)/6));
    previousDelivery={type:bowler.deliveryType,pace:bowler.pace};
    if(choice.swing && !prediction.wide) after(Math.max(0,prediction.time-0.12+choice.timingErrorMs/1000),()=>{
      if(State.phase===Phases.FLIGHT)batter.commitSwing(choice.direction,choice.power,clock.now);
    });
  }

  // Highlight ball at release
  ballMesh.material.emissive.setHex(0xffff00);
  ballMesh.material.emissiveIntensity = 1;
  after(0.08, () => { ballMesh.material.emissiveIntensity = 0; });
}

function updateBall(dt) {
  const before = { ...ball.pos };
  const wasBounced=ball.bouncedSinceHit;
  stepBall(ball, dt);
  if(!wasBounced && ball.bouncedSinceHit) {
    audio.playBounce(ball.pos);bounceTime=clock.now;
    bounceDust.position.set(ball.pos.x,0.025,ball.pos.z);
  }
  if (State.hitInfo?.quality === 'sweet') addTrailPoint(ball.pos);
  placeBallMesh();

  // Record trajectory for replay
  if (State.trajectory && State.trajectory.length < 600) {
    State.trajectory.push({ x: ball.pos.x, y: ball.pos.y, z: ball.pos.z });
  }

  // Bounce sound
  if (ball.pos.y <= ball.radius + 0.01 && ball.vel.y > -0.5 && ball.vel.y < 0.5 && !ball.bouncedSinceHit) {
    audio.playBounce({ x: ball.pos.x, y: ball.pos.y, z: ball.pos.z });
  }

  if (State.phase === Phases.FLIGHT) {
    // A late swing is still coming down as the ball arrives. Its timing is already
    // known, so grade it now, before the ball is called bowled or past the bat.
    if (ball.pos.z >= -0.1 && batter.isSwinging()) {
      batter.updateContact(ball.pos, idealContactTime());
      resolveContact();
      if (State.phase !== Phases.FLIGHT) return;
    }
    if(State.deliveryWide && ball.pos.z>0.1) {onWide();return;}
    // Stumps hit (bowled)
    if (hitsStumps(before, ball.pos, ball.radius)) {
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

  if (State.phase !== Phases.CHASE) return; // just hit: still in the batter's view

  // ===== CHASE =====

  // Catch: in the air, dropping, a fielder underneath it
  if (!ball.bouncedSinceHit && ball.vel.y < 0 && ball.pos.y < 2.4 && ball.pos.y > 0.2) {
    for (const f of fielderMeshes) {
      const d = Math.hypot(f.mesh.position.x - ball.pos.x, f.mesh.position.z - ball.pos.z);
      if (playableCatch(f.mesh.position,ball)) { onCaught(); return; }
    }
  }

  if(ball.bouncedSinceHit && ball.pos.y<0.2) {
    const f=fielderMeshes.find(f=>Math.hypot(f.mesh.position.x-ball.pos.x,f.mesh.position.z-ball.pos.z)<1);
    if(f){startThrow(f);return;}
  }
  // Boundary
  if (isSix(ball)) { onBoundary(6); return; }
  if (isFour(ball)) { onBoundary(4); return; }

  // Ball dies in the field -> running between wickets
  const speed = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z);
  const grounded = ball.pos.y <= ball.radius + 0.08;
  if ((grounded && speed < 1.1) || clock.now - State.chaseStart > 7) {
    const dist = Math.hypot(ball.pos.x, ball.pos.z);
    onRuns(runningScore(dist,clock.now-State.chaseStart));
  }
}

// When the ball reaches the bat, worked out from where it is now.
function idealContactTime() {
  return clock.now + timeToBat(ball);
}

function checkContact(dt) {
  batter.update(dt, ball.pos, idealContactTime());
  resolveContact();
}

function resolveContact() {
  const batFace = batter.takeContact();
  if (batFace) {
    // Swing but way off the ball -> miss (ball carries on to the keeper)
    if (batFace.quality === 'miss') {
      if (!State.missAnnounced) {
        State.missAnnounced = true;
        showTimingFeedback(batFace.timingError, 'miss');
      }
      return;
    }
    State.missAnnounced = false;

    // Contact occurred!
    State.phase = Phases.CONTACT;
    const shaped = shapeContact(batFace,bowler.deliveryType,rng());
    State.hitInfo = shaped;
    State.lastReason = shaped.reason;
    if(!State.isBowling() && State.gameMode!=='practice') {
      const predicted=new Ball();Object.assign(predicted,{pos:{...ball.pos},vel:exitVelocity(shaped,ball.vel)});
      for(let i=0;i<1800&&!predicted.bouncedSinceHit;i++)stepBall(predicted,1/120);
      progress.longestHit=Math.max(progress.longestHit,Math.hypot(predicted.pos.x,predicted.pos.z));saveProgress(localStorage,progress);
    }

    // Calculate ball exit velocity
    const exitVel = exitVelocity(shaped, ball.vel);
    ball.vel = exitVel;
    ball.bowled = false;
    ball.bouncedSinceHit = false;

    // Play sound
    audio.playBatHit(shaped.edge ? 'edge' : batFace.quality, ball.pos);

    // Hit stop
    if (batFace.quality === 'sweet') {
      clock.freeze = 0.06;
      // Add trail
      addTrailPoint(ball.pos);
    }

    // Show timing feedback
    showTimingFeedback(batFace.timingError, batFace.quality);
    feedbackEl.textContent = shaped.reason;

    // Haptics
    if (batFace.quality === 'sweet') vibrate(25);
    else if (batFace.quality === 'good') vibrate(12);

    // Camera to chase after follow-through (game clock)
    after(0.6, () => {
      if (State.phase !== Phases.CONTACT) return;
      cameraSystem.setMode(CameraMode.CHASE);
      State.phase = Phases.CHASE;
      State.chaseStart = clock.now;
      fieldersTargetBall();
    });
  }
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
  if (umpireTimer) clock.cancel(umpireTimer);
  umpireTimer = after(1.7, () => {
    armL.position.set(-0.3, 1.28, 0); armL.rotation.set(0, 0, 0.25);
    armR.position.set(0.3, 1.28, 0);  armR.rotation.set(0, 0, -0.25);
  });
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
  const i = Math.min(s.length - 1, Math.floor(replayT * 120));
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
  if(!State.isBowling() && State.gameMode!=='practice') {
    if(runs===4)progress.fours++;if(runs===6)progress.sixes++;
    saveProgress(localStorage,progress);
  }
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
  afterOutcome(2);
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
  afterOutcome(2);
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
  afterOutcome(2);
}

function onRuns(runs) {
  State.phase = Phases.RESULT;
  clearTimers();
  State.addRuns(runs);
  logPracticeDecision(runs + ' run' + (runs > 1 ? 's' : ''));
  showMessage(runs === 0 ? 'DOT BALL' : runs === 1 ? '1 RUN' : runs + ' RUNS', 1200);
  audio.playCrowd('roar', 0.25);
  afterOutcome(2);
}

function onDotBall(text) {
  if (State.phase === Phases.RESULT) return;
  State.phase = Phases.RESULT;
  clearTimers();
  logPracticeDecision('dot');
  showMessage(text || 'DOT BALL', 1100);
  if (text) umpireSignal('dot');
  afterOutcome(2);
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
  afterOutcome(2);
}

function onWide() {
  State.phase=Phases.RESULT;clearTimers();State.wide=true;State.addRuns(1);showMessage('WIDE · bowl again',1400);afterOutcome(2);
}
let fieldThrow=null;
function startThrow(fielder) {
  const distance=Math.hypot(ball.pos.x,ball.pos.z);
  const runs=runningScore(distance,clock.now-State.chaseStart);
  State.phase='fielding';fieldThrow={start:clock.now,from:{...ball.pos},fielder};
  fielder.mesh.rotation.x=0.35;
  after(0.8,()=>{fielder.mesh.rotation.x=0;fieldThrow=null;onRuns(runs);});
}
function checkOver() {
  if(!State.isBowling()) recordTiming(teaching,State.hitInfo?.quality);
  saveValue(localStorage,'cricfun3d_teaching',JSON.stringify(teaching));
  if (State.gameMode === 'practice') { startPracticeBall(); return; }
  if(!State.wide) {State.balls++;State.deliveryIndex++;}
  if (State.isWin() || State.isOver()) {
    State.phase = Phases.OVER;
    if(State.gameMode==='match') {
      if(!State.isBowling()) {
        match.endBattingInnings(State.runs,State.wkts);
        State.phase='innings';
        document.getElementById('inningsStats').textContent=`You made ${State.runs}/${State.wkts}. Defend ${match.target-1}; the computer needs ${match.target} off 12.`;
        document.getElementById('inningsOverlay').classList.remove('hidden');
        return;
      }
      match.endBowlingInnings(State.runs,State.wkts,State.maxBalls-State.balls);
      const summary=match.resultSummary();
      endTitle.textContent=summary.tied?'MATCH TIED':summary.won?'YOU WIN!':'YOU LOSE';
      endStats.innerHTML=`<div>You: ${summary.playerBatRuns}/${summary.playerBatWkts}</div><div>Computer: ${summary.aiBatRuns}/${summary.aiBatWkts}</div><div>${summary.margin}</div>`;
      document.getElementById('bowlingControls').classList.add('hidden');bowlingMarker.visible=false;
      recordCompleted({won:summary.won,tied:summary.tied,runs:match.playerBatRuns,wickets:match.playerBatWkts,ballsUsed:12,maxBalls:12});
      endScreen.classList.remove('hidden');audio.playCrowd(summary.won?'roar':'groan',1);return;
    }
    const won = State.isWin();
    endTitle.textContent = won ? 'YOU WIN!' : 'INNINGS OVER';
    endStats.innerHTML = `
      <div>Runs: ${State.runs} / ${State.target}</div>
      <div>Balls: ${State.balls} / ${State.maxBalls}</div>
      <div>Wickets: ${State.wkts} / ${State.maxWickets}</div>
      <div>Best: ${State.best}</div>
    `;
    recordCompleted({won,runs:State.runs,wickets:State.wkts,ballsUsed:State.balls,maxBalls:State.maxBalls});
    endScreen.classList.remove('hidden');
    audio.playCrowd(won ? 'roar' : 'groan', 1);
  } else {
    nextBall();
  }
}

function resetStumps() {
  stumpsGroup.children.forEach((part, i) => {
    part.rotation.z += (i % 2 ? -1 : 1) * (i < 3 ? 0.35 : 1.8);
    part.position.y += i < 3 ? 0 : 0.3;
    part.position.z += i < 3 ? 0.12 : 0.5;
  });
}

const stumpRest = stumpsGroup.children.map(p => ({position:p.position.clone(), rotation:p.rotation.clone()}));
function restoreStumps() { stumpsGroup.children.forEach((p,i) => {p.position.copy(stumpRest[i].position);p.rotation.copy(stumpRest[i].rotation);}); }
let messageTimer = null;
function showMessage(text, duration) {
  msgEl.textContent = text;
  msgEl.classList.add('show');
  clock.cancel(messageTimer);
  if (duration) messageTimer = after(duration / 1000, () => msgEl.classList.remove('show'));
}

let feedbackTimer = null;
function showTimingFeedback(errorMs, quality) {
  const colors = { sweet: '#ffd700', good: '#2aff8b', ok: '#ffb703', miss: '#ff7a7a' };
  const side = errorMs < 0 ? 'EARLY' : 'LATE';
  feedbackEl.textContent = { sweet: 'PERFECT', good: `GOOD · a bit ${side.toLowerCase()}`, ok: side, miss: `TOO ${side}` }[quality];
  feedbackEl.style.color = colors[quality];
  feedbackEl.classList.add('show');
  clock.cancel(feedbackTimer);
  feedbackTimer = after(1.1, () => feedbackEl.classList.remove('show'));
}

let lastStakesTier = 0;
function updateRequiredRate() {
  if(State.gameMode==='match' && !State.isBowling()){reqRateEl.textContent='SET YOUR TOTAL · 12 BALLS';return;}
  if(State.isBowling()){reqRateEl.textContent=`DEFEND ${match.playerBatRuns} · THEY NEED ${Math.max(0,State.target-State.runs)} OFF ${Math.max(0,State.maxBalls-State.balls)}`;return;}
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
    if (tier === 3 && !State.reduceMotion) {
      camera.fov = Math.max(48, camera.fov - 6); // slightly tighter FOV for tension
      camera.updateProjectionMatrix();
    }
  }
  lastStakesTier = tier;
}

function updateUI() {
  scoreEl.innerHTML = `${State.runs}<span style="font-size:13px;color:#8fd0a8">${Number.isFinite(State.target)?'/'+State.target:''}</span>`;
  oversEl.textContent = `OVERS ${Math.floor(State.balls / 6)}.${State.balls % 6}`;
  ballNumEl.textContent = Math.min(State.maxBalls,State.balls + 1);
  updateRequiredRate();
  bestEl.textContent = `BEST ${State.best}`;
  wktsEl.textContent = `${State.wkts}/${State.maxWickets} WKTS`;

}

const BAT_DOWN = new THREE.Vector3(0, -1, 0);
const batDir = new THREE.Vector3();
function updateBatterVisual() {
  const pose = batPose(batter, ball.pos, CFG.contactZ, {reduceMotion:State.reduceMotion,seed:State.seed});
  State.pose = pose;
  batMesh.position.copy(pose.hands);
  batMesh.quaternion.setFromUnitVectors(BAT_DOWN, batDir.copy(pose.dir));
  batMesh.rotateY(pose.faceAngle);
  placeLimb(limbs.upperL,pose.shoulderL,pose.elbowL);placeLimb(limbs.foreL,pose.elbowL,pose.handL);
  placeLimb(limbs.upperR,pose.shoulderR,pose.elbowR);placeLimb(limbs.foreR,pose.elbowR,pose.handR);
  frontShoe.position.copy(pose.frontFoot);backShoe.position.copy(pose.backFoot);
  frontPad.position.set(pose.frontFoot.x,pose.frontFoot.y+0.34,pose.frontFoot.z-0.04);
  frontPad.rotation.x=batter.shotType==='sweep'?-0.7*pose.weight:-0.12*pose.weight;
  backPad.position.set(pose.backFoot.x,0.38,pose.backFoot.z-0.04);
  const hip={x:pose.head.x,y:0.89+pose.head.y*0.5,z:0.18+pose.head.z*0.6};
  placeLimb(legs.front,hip,{...pose.frontFoot,y:0.42});placeLimb(legs.back,hip,{...pose.backFoot,y:0.42});
  torso.position.set(pose.head.x,1.22+pose.head.y,0.12+pose.head.z);
  torso.rotation.x=-pose.head.z*0.8;
  batterHead.position.set(-0.1+pose.head.x,1.72+pose.head.y,0.16+pose.head.z);
  batterHelmet.position.copy(batterHead.position);batterHelmet.position.y+=0.045;
  observerBody.visible=cameraSystem.mode!==CameraMode.FIRST;
  for(const part of [frontPad,backPad,frontShoe,backShoe,...Object.values(legs)])part.visible=cameraSystem.mode!==CameraMode.FIRST || pose.weight>0.58;
}

function updateBowlerVisual() {
  const p = bowlerParts;
  const t = bowler.t;
  let run = 1, stride = 0, amount = 0, arm = 0, lean = 0;
  const waiting = State.phase === Phases.GUARD || State.phase === Phases.RUNUP;
  switch (bowler.state) {
    case BowlerState.MARK:
      run = waiting ? 0 : 1;
      break;
    case BowlerState.RUNUP:
      run = Math.min(1, t / bowler.getRunupDuration());
      stride = run * Math.PI * 7;
      amount = 0.75;
      lean = 0.15;
      break;
    case BowlerState.GATHER: // front foot out, bowling arm coming up from behind
      stride = Math.PI / 2; amount = 0.6;
      arm = 0.8 * Math.PI * Math.min(1,t / 0.25);
      break;
    case BowlerState.RELEASE: // over the top
      stride = Math.PI / 2; amount = 0.6;
      arm = Math.PI * (0.8 + 0.5 * (t / 0.15));
      lean = 0.2;
      break;
    case BowlerState.FOLLOWTHROUGH:
      amount = 0.6 * (1 - t / 0.8); stride = Math.PI / 2;
      arm = Math.PI * (1.3 + 0.7 * Math.min(1, t / 0.4));
      lean = 0.5 * (1 - t / 0.8);
      break;
  }
  bowlerGroup.position.z = BOWLER_START_Z + (BOWLER_CREASE_Z - BOWLER_START_Z) * run;
  State.bowlerZ=bowlerGroup.position.z;
  const swing = Math.sin(stride) * amount;
  p.torso.rotation.x = lean;
  p.legL.rotation.x = -swing;
  p.legR.rotation.x = swing;
  p.shinL.rotation.x = Math.max(0, swing) * 0.4 + Math.max(0, -swing) * 1.2;
  p.shinR.rotation.x = Math.max(0, -swing) * 0.4 + Math.max(0, swing) * 1.2;
  const running = bowler.state === BowlerState.RUNUP;
  p.armR.rotation.x = running ? -swing : arm;
  p.armL.rotation.x = running ? swing : -Math.sin(Math.min(arm, Math.PI)) * 1.5;
  p.foreR.rotation.x = running ? -1.2 : 0;
  p.foreL.rotation.x = running ? -1.2 : -0.2;

  // The ball sits in the bowling hand until it is released
  if (waiting) {
    bowlerGroup.updateMatrixWorld(true);
    p.hand.getWorldPosition(ballMesh.position);
  }
}

function fieldersTargetBall() {
  // Predict where the ball will next be playable, then send the nearest two fielders
  const sim = { pos: { ...ball.pos }, vel: { ...ball.vel }, radius:ball.radius, bouncedSinceHit: ball.bouncedSinceHit };
  let landing = { x: ball.pos.x, z: ball.pos.z };
  for (let step = 0; step < 360; step++) {
    stepBall(sim, 1 / 60);
    landing = { x: sim.pos.x, z: sim.pos.z };
    if (sim.bouncedSinceHit) break;
  }
  const closest=nearestFielders(fielderMeshes.map(f=>f.mesh.position),landing);
  closest.forEach(i=>{fielderMeshes[i].targetPos={...landing};});
}

function updateFielders(dt) {
  const speed = 7.5;
  for (const f of fielderMeshes) {
    const goal = (f.targetPos && State.phase === Phases.CHASE) ? f.targetPos : f.home;
    const dx = goal.x - f.mesh.position.x;
    const dz = goal.z - f.mesh.position.z;
    const d = Math.hypot(dx, dz);
    for(const limb of f.limbs) {
      const swing=d>0.3 ? Math.sin(clock.now*12)*0.65*limb.side : 0;
      limb.leg.rotation.x=swing;limb.arm.rotation.x=-swing;
    }
    if (d > 0.3) {
      const s = Math.min(d, speed * dt);
      f.mesh.position.x += (dx / d) * s;
      f.mesh.position.z += (dz / d) * s;
      f.mesh.rotation.y = Math.atan2(dx, dz);
    }
  }
}

function addTrailPoint(pos) {
  if (trailIndex >= 50) { trailPositions.copyWithin(0, 3); trailIndex = 49; }
  trailPositions[trailIndex * 3] = pos.x;
  trailPositions[trailIndex * 3 + 1] = pos.y;
  trailPositions[trailIndex * 3 + 2] = pos.z;
  trailIndex++;
  trailLine.geometry.setDrawRange(0, trailIndex);
  trailLine.geometry.attributes.position.needsUpdate = true;
}

// ===== MAIN LOOP =====
const previousBall = { ...ball.pos };
function simulate(dt) {
  Object.assign(previousBall, ball.pos);
  if (State.phase === 'replay') { updateReplay(dt); return; }
  if(State.phase==='fielding' && fieldThrow) {
    const t=Math.min(1,(clock.now-fieldThrow.start)/0.8);
    ballMesh.position.set(fieldThrow.from.x*(1-t),fieldThrow.from.y*(1-t)+Math.sin(Math.PI*t)*2,fieldThrow.from.z*(1-t)+3.4*t);
    fieldThrow.fielder.limbs.forEach(l=>{l.arm.rotation.x=-Math.PI*t;});return;
  }
    // Bowler
    // Bowls once, then waits at the crease until the next ball
    if (!(State.isBowling() && State.phase===Phases.GUARD) && (bowler.state !== BowlerState.MARK || State.phase === Phases.GUARD || State.phase === Phases.RUNUP)) {
      bowler.update(dt, clock.now - State.ballStartTime);
    }
    
    // Release ball, once per delivery. The bowler's animation loops, so without the
    // phase check a second ball came out while a long hit was still being chased.
    if (State.phase === Phases.RUNUP && bowler.state === BowlerState.RELEASE && bowler.t > 0) {
      releaseBall();
    }
    
    // Ball physics
    if (State.phase === Phases.FLIGHT || State.phase === Phases.CONTACT || State.phase === Phases.CHASE) {
      updateBall(dt);
    }
    
    // Contact check
    if (State.phase === Phases.FLIGHT) {
      checkContact(dt);
    } else {
      batter.update(dt); // follow-through, recovery and settling share the clock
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
const crowdDummy=new THREE.Object3D();let lastCrowdFrame=-1;
function animate(time) {
  requestAnimationFrame(animate);
  const elapsed = Math.max(0, (time - lastTime) / 1000);
  lastTime = time;
  const stopped = [Phases.MENU, Phases.OVER, Phases.PAUSED,'innings'].includes(State.phase);
  clock.advance(elapsed, simulate, stopped);
  if ([Phases.FLIGHT, Phases.CONTACT, Phases.CHASE].includes(State.phase)) {
    ballMesh.position.set(
      previousBall.x + (ball.pos.x - previousBall.x) * clock.alpha,
      previousBall.y + (ball.pos.y - previousBall.y) * clock.alpha,
      previousBall.z + (ball.pos.z - previousBall.z) * clock.alpha);
  }
  if(State.isBowling())updateBowlingUI();
  if(State.phase===Phases.FLIGHT){ballMesh.rotation.x=clock.now*bowler.seamRotation;ballMesh.rotation.z=bowler.deliveryType==='inswing'?-0.5:bowler.deliveryType==='outswing'?0.5:0;}
  if(crowdMesh && Math.floor(clock.now*15)!==lastCrowdFrame) {
    lastCrowdFrame=Math.floor(clock.now*15);
    const excitement=State.phase===Phases.CONTACT || State.phase===Phases.CHASE ? 0.11 : State.phase===Phases.RESULT ? 0.19 : 0.015;
    crowdRest.forEach((p,i)=>{crowdDummy.position.set(p.x,p.y+Math.max(0,Math.sin(clock.now*7+i))*excitement,p.z);crowdDummy.rotation.y=p.rotation;crowdDummy.updateMatrix();crowdMesh.setMatrixAt(i,crowdDummy.matrix);});crowdMesh.instanceMatrix.needsUpdate=true;
  }
  ballShadow.visible=ballMesh.visible;
  ballShadow.position.set(ball.pos.x,0.025,ball.pos.z);
  const dustAge=(clock.now-bounceTime)/0.45;
  bounceDust.material.opacity=Math.max(0,1-dustAge)*0.45;bounceDust.scale.setScalar(1+Math.max(0,dustAge)*2);
  updateUI();
  const earlyFlight = State.phase === Phases.FLIGHT && timeToBat(ball)>0.15;
  for (const part of [batMesh,...Object.values(limbs)]) {
    part.visible=true;
    if (earlyFlight) {
      const bp=new THREE.Vector3().copy(ballMesh.position).project(camera);
      const pp=part.position.clone().project(camera);
      if(Math.abs(bp.x-pp.x)<0.24 && Math.abs(bp.y-pp.y)<0.32) part.visible=false;
    }
  }
  updateDeliveryCue();
  renderer.render(scene, camera);
}

// ===== PROGRESS AND SHORT CHASES =====
function updateNextGoal(text) {
  const next=CHASES[Math.min(19,progress.unlocked)];
  document.getElementById('nextGoal').textContent=text||`Next goal: ${next.target} off ${next.balls} · Chase ${next.id+1}`;
  document.getElementById('shareBtn').classList.toggle('hidden',State.challenge?.kind!=='daily');
}
function recordCompleted(result) {
  lastResult=result;lastStars=finishProgress(progress,result,State.challenge);saveProgress(localStorage,progress);
  saveValue(localStorage,'cricfun3d_best',Math.max(progress.bestTotal,State.best));
  updateNextGoal(State.challenge?`${'★'.repeat(lastStars)||'No stars yet'} · Next: Chase ${Math.min(20,progress.unlocked+1)}`:null);
}
function launchChallenge(challenge) {
  State.challenge=challenge;State.gameMode='chase';
  document.getElementById('challengesOverlay').classList.add('hidden');startMatch();
}
function showChallenges() {
  const list=document.getElementById('challengeList');list.replaceChildren();
  CHASES.forEach(c=>{
    const button=document.createElement('button');button.className='challenge-card';button.disabled=c.id>progress.unlocked;
    button.textContent=`${c.id+1}. ${c.target} off ${c.balls} ${button.disabled?'· Locked':'· '+('★'.repeat(progress.stars[c.id])||'☆☆☆')}`;
    button.addEventListener('click',()=>launchChallenge({...c,kind:'campaign'}));list.appendChild(button);
  });
  document.getElementById('careerStats').textContent=`${progress.wins} wins · Streak ${progress.streak} · Best streak ${progress.bestStreak} · ${progress.fours} fours · ${progress.sixes} sixes · Longest ${progress.longestHit.toFixed(0)} m · Best total ${progress.bestTotal}`;
  document.getElementById('challengesOverlay').classList.remove('hidden');
}
document.getElementById('challengesBtn').addEventListener('click',showChallenges);
document.getElementById('closeChallenges').addEventListener('click',()=>document.getElementById('challengesOverlay').classList.add('hidden'));
document.getElementById('dailyBtn').addEventListener('click',()=>launchChallenge(dailyChase()));
document.getElementById('nextBtn').addEventListener('click',()=>launchChallenge({...CHASES[progress.unlocked],kind:'campaign'}));
document.getElementById('shareBtn').addEventListener('click',async()=>{
  if(!lastResult||State.challenge?.kind!=='daily')return;
  const text=shareDaily(State.challenge,lastResult,lastStars);
  try{await navigator.clipboard.writeText(text);document.getElementById('shareBtn').textContent='COPIED';}
  catch{document.getElementById('nextGoal').textContent=text;}
});
// ===== PLAYER BOWLING =====
const bowlingMarker=new THREE.Mesh(new THREE.RingGeometry(0.22,0.3,32),new THREE.MeshBasicMaterial({color:'#ffd166',side:THREE.DoubleSide,depthWrite:false}));
bowlingMarker.rotation.x=-Math.PI/2;bowlingMarker.visible=false;scene.add(bowlingMarker);
const bowlRing=document.getElementById('bowlRing');
function prepareBowlingBall() {
  bowlingControl.cancel();bowlingPointer=null;
  bowler.holdBall=true;bowler.runupTime=RUNUP_TIME;
  batter.setHandedness('right');
  const target=targetOnPitch(bowlingControl.aim(0,0));
  bowlingMarker.position.set(target.line,0.035,target.length);bowlingMarker.visible=true;
  showMessage('Aim at the pitch marker',1400);
}
canvas.addEventListener('pointerdown',e=>{
  if(!State.isBowling()||![Phases.GUARD,Phases.RUNUP].includes(State.phase))return;
  e.preventDefault();canvas.setPointerCapture(e.pointerId);
  bowlingPointer={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0};
  bowlingControl.startAim(e.clientX,e.clientY,clock.now*1000);
  if(State.phase===Phases.GUARD){bowler.state=BowlerState.RUNUP;bowler.t=0;State.phase=Phases.RUNUP;State.ballStartTime=clock.now;audio.playFootsteps();}
  else bowlingControl.dragStartTime=State.ballStartTime*1000;
});
canvas.addEventListener('pointermove',e=>{
  if(!bowlingPointer||bowlingPointer.id!==e.pointerId)return;
  bowlingPointer.dx=e.clientX-bowlingPointer.x;bowlingPointer.dy=e.clientY-bowlingPointer.y;
  const target=targetOnPitch(bowlingControl.aim(bowlingPointer.dx,bowlingPointer.dy));
  bowlingMarker.position.set(target.line,0.035,target.length);
});
canvas.addEventListener('pointerup',e=>{
  if(!bowlingPointer||bowlingPointer.id!==e.pointerId)return;
  if(clock.now*1000-bowlingControl.dragStartTime<MIN_HOLD_MS){bowler.reset();State.phase=Phases.GUARD;prepareBowlingBall();return;}
  const release=bowlingControl.release(bowlingPointer.dx,bowlingPointer.dy,clock.now*1000);
  const delivery=planDelivery(release,bowlingPace,rng);bowler.setDelivery(delivery);bowler.holdBall=false;
  showMessage(`${release.quality==='sweet'?'Perfect release':release.timingErrorMs<0?'Early release':'Late release'} · ${delivery.label}`,1200);
  bowlingPointer=null;
});
canvas.addEventListener('pointercancel',()=>{if(bowlingPointer){bowler.reset();State.phase=Phases.GUARD;prepareBowlingBall();}});
function updateBowlingUI() {
  const active=bowlingControl.active && State.phase===Phases.RUNUP;
  bowlRing.hidden=!active;
  const elapsed=clock.now*1000-bowlingControl.dragStartTime;
  const progress=Math.max(0,Math.min(1,elapsed/bowlingControl.releaseWindowMs));
  bowlRing.style.width=bowlRing.style.height=`${44+110*(1-progress)}px`;
  bowlRing.style.borderColor=Math.abs(elapsed-bowlingControl.releaseWindowMs)<110?'#ffd700':'#ffffff';
  bowlingMarker.visible=[Phases.GUARD,Phases.RUNUP].includes(State.phase);
}
for(const name of Object.keys(PACES))document.getElementById('pace-'+name).addEventListener('click',()=>{
  if(State.phase!==Phases.GUARD)return;bowlingPace=name;
  for(const n of Object.keys(PACES))document.getElementById('pace-'+n).classList.toggle('active',n===name);
});
document.getElementById('bowlBtn').addEventListener('click',()=>{
  document.getElementById('inningsOverlay').classList.add('hidden');State.startBowlingInnings(match.target);nextBall();
});
document.getElementById('quickBtn').addEventListener('click',()=>{State.challenge=null;State.gameMode='chase';startMatch();});
// ===== EVENT HANDLERS =====
canvas.addEventListener('pointerdown',()=>{if(State.phase===Phases.RESULT){clearTimers();checkOver();}});
startBtn.addEventListener('click', () => {
  State.challenge=null;
  if(State.gameMode!=='practice' && State.gameMode!=='chase')State.gameMode='match';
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
  if (e.code === 'KeyV' && !State.isBowling()) onViewToggle();
  if (e.code === 'Escape' && State.phase !== Phases.MENU && State.phase !== Phases.OVER) {
    if (State.phase === Phases.PAUSED) resumeGame(); else pauseGame();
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

// Preserve the exact phase and the remaining simulation time on every interruption.
const pauseOverlay = document.getElementById('pauseOverlay');
function pauseGame() {
  if ([Phases.MENU, Phases.OVER, Phases.PAUSED].includes(State.phase)) return;
  State.pausedPhase = State.phase; State.phase = Phases.PAUSED;
  input.pointer.down = false;
  bowlingControl.cancel();bowlingPointer=null;
  pauseOverlay.classList.remove('hidden');
  audio.ctx?.suspend();
}
function resumeGame() {
  if (State.phase !== Phases.PAUSED || !settingsOverlay.classList.contains('hidden')) return;
  State.phase = State.pausedPhase; State.pausedPhase = null;
  lastTime = performance.now(); clock.accumulator = 0;
  pauseOverlay.classList.add('hidden'); audio.unlock();
}
document.getElementById('resumeBtn').addEventListener('click', resumeGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

// Settings from localStorage
State.reduceMotion = getSaved(localStorage,'cricfun3d_reduceMotion') === 'true';
State.helmetOn = getSaved(localStorage,'cricfun3d_helmet') !== 'false';
const savedMuted = getSaved(localStorage,'cricfun3d_muted');
if (savedMuted === 'true') audio.setMuted(true);

const savedView = getSaved(localStorage,'cricfun3d_view');
if (savedView === CameraMode.CLASSIC) playerView = savedView;
showPlayerView();
updateViewButton();

const savedHandedness = getSaved(localStorage,'cricfun3d_handedness');
if (savedHandedness) State.handedness = savedHandedness;

// ===== SETTINGS UI =====
const settingsBtn = document.getElementById('settingsBtn');
const settingsOverlay = document.getElementById('settingsOverlay');
const closeSettingsBtn = document.getElementById('closeSettingsBtn');
settingsOverlay.insertBefore(viewToggleBtn,closeSettingsBtn);
viewToggleBtn.removeAttribute('style');
const handednessToggle = document.getElementById('handednessToggle');
const helmetToggle = document.getElementById('helmetToggle');
const reduceMotionToggle = document.getElementById('reduceMotionToggle');
const muteToggle = document.getElementById('muteToggle');
const modeMatchBtn=document.getElementById('modeMatch');
const modeChaseBtn = document.getElementById('modeChase');
const modePracticeBtn = document.getElementById('modePractice');
const practiceBtn = document.getElementById('practiceBtn');
const timingAidSelect=document.getElementById('timingAid');
timingAidSelect.value=State.timingAid;
timingAidSelect.addEventListener('change',()=>{State.timingAid=timingAidSelect.value;saveValue(localStorage,'cricfun3d_timingAid',State.timingAid);});

function toggleSettingsEl(el, on) {
  el.setAttribute('aria-checked',String(on));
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
  pauseGame();
  settingsOverlay.classList.remove('hidden');
  // Sync toggles with state
  toggleSettingsEl(handednessToggle, State.handedness === 'left');
  toggleSettingsEl(helmetToggle, State.helmetOn);
  toggleSettingsEl(reduceMotionToggle, State.reduceMotion);
  toggleSettingsEl(muteToggle, audio.muted);
  modeMatchBtn.classList.toggle('active',State.gameMode==='match');
  modeChaseBtn.classList.toggle('active', State.gameMode === 'chase');
  modePracticeBtn.classList.toggle('active', State.gameMode === 'practice');
});

closeSettingsBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  settingsOverlay.classList.add('hidden');
  resumeGame();
  // Save settings
  saveValue(localStorage,'cricfun3d_handedness', State.handedness);
  saveValue(localStorage,'cricfun3d_view', playerView);
  saveValue(localStorage,'cricfun3d_muted', audio.muted);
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
    saveValue(localStorage,key, on ? 'true' : 'false');
  };
}

handednessToggle.addEventListener('click', (e) => {
  e.stopPropagation();
  const on = !handednessToggle.classList.contains('on');
  toggleSettingsEl(handednessToggle, on);
  State.handedness = on ? 'left' : 'right';
  batter.setHandedness(State.handedness);
  saveValue(localStorage,'cricfun3d_handedness', State.handedness);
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

modeMatchBtn.addEventListener('click',e=>{e.stopPropagation();State.gameMode='match';modeMatchBtn.classList.add('active');modeChaseBtn.classList.remove('active');modePracticeBtn.classList.remove('active');});
modeChaseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  modeMatchBtn.classList.remove('active');
  modeChaseBtn.classList.add('active');
  modePracticeBtn.classList.remove('active');
  State.gameMode = 'chase';
});

modePracticeBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  modeMatchBtn.classList.remove('active');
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
  State.challenge=null;
  State.gameMode = 'practice';
  State.practice.active = true;
  State.practice.ballsCompleted = 0;
  State.practice.decisionLog = [];
  pauseOverlay.classList.add('hidden');
  startMatch();
  showMessage('PRACTICE · Watch → Decide → Commit → Hit', 2000);
}

function startPracticeBall() {
  input.enabled=true;sightScreen.visible=true;document.body.classList.remove('bowling');
  document.getElementById('bowlingControls').classList.add('hidden');sleeveMat.color.set('#19a779');bowlerParts.kit.color.set('#ed8439');
  if (State.practice.ballsCompleted >= State.practice.maxPracticeBalls) {
    endPracticeMode();
    return;
  }
  State.practice.ballsCompleted++;
  State.practice.currentDelivery = null;
  State.practice.awaitingDecision = false;
  
  clearTimers();
  State.trajectory = []; State.replaySamples = null; replayBtn.classList.add('hidden');
  showPlayerView(); restoreStumps();
  // Select a random delivery for practice
  const types = Object.values(DeliveryType);
  const deliveryType = types[Math.floor(rng() * types.length)];
  const pace = 20 + rng() * 15;
  
  State.practice.currentDelivery = { type: deliveryType, pace };
  
  State.resetBall();
  State.phase = Phases.GUARD;
  ballMesh.visible = false;
  trailLine.geometry.setDrawRange(0, 0);
  trailIndex = 0;
  
  bowler.selectDelivery(State.practice.ballsCompleted, rng);
  bowler.setDelivery({ type: deliveryType, pace });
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
      State.ballStartTime = clock.now;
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
  updateNextGoal('Try the next chase');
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
  document.getElementById('top').classList.remove('on');
}

// Show start screen
startBtn.disabled = false;
startBtn.textContent = 'PLAY FULL MATCH';
document.getElementById('loadStatus').textContent = 'Ready to play';

// Expose for debugging
window.__cricfun = { State, ball, batter, bowler, camera: cameraSystem, audio, rng, onBoundary, onCaught, onBowled, onRuns, startReplay, clock, pauseGame, resumeGame, progress, get match(){return match;}, bowlingControl,
  drawPose() {updateBatterVisual();renderer.render(scene,camera);}, renderer };