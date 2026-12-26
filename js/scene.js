// scene.js - Procedural stadium, figures, equipment and delivery sight cues.
import * as THREE from '../vendor/three.module.min.js';
import {CFG,timeToBat} from './physics.js';
import {State,Phases} from './state.js';
import {BatterState} from './batter.js';
import {CameraSystem} from './camera.js';
import {FIELD} from './fielding.js';
import {createHeadgear} from './headgear.js';
import {ringOpacity} from './guidance.js';
import {getSaved} from './progress.js';
export function createScene({showMessage,startMatch}) {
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
scene.add(camera);
const headgear = createHeadgear(THREE, camera);

// Lights
scene.add(new THREE.HemisphereLight('#d8f2ff', '#2c5a38', 1.45));
const sun = new THREE.DirectionalLight('#fff6e0', 1.85);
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
  new THREE.MeshStandardMaterial({ map: stripeTexture(), color: '#4d8757', roughness: 0.96, metalness: 0 })
);
field.rotation.x = -Math.PI / 2;
field.receiveShadow = true;
scene.add(field);

// Pitch
const pitchGeo = new THREE.PlaneGeometry(3.05, CFG.pitchLen);
const pitchMat = new THREE.MeshStandardMaterial({
  color: '#cdb68e',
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
  const armL = new THREE.Mesh(armGeo, umpMat); armL.position.set(-0.24, 1.14, 0); armL.rotation.z = -0.12; umpire.add(armL);
  const armR = new THREE.Mesh(armGeo, umpMat); armR.position.set(0.24, 1.14, 0); armR.rotation.z = 0.12; umpire.add(armR);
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
timingRing.style.cssText = 'position:fixed;z-index:9;pointer-events:none;border-radius:50%;border:2px solid white;transform:translate(-50%,-50%)';
document.body.append(deliveryCue, timingRing);

let teaching={faced:0,confident:0,misses:0};
try { const saved=JSON.parse(getSaved(localStorage,'cricfun3d_teaching'));if(saved && ['faced','confident','misses'].every(k=>Number.isFinite(saved[k])&&saved[k]>=0))teaching=saved; } catch {}
State.timingAid=getSaved(localStorage,'cricfun3d_timingAid')||'auto';
const SWING_TIME = 0.12;   // s from swipe to bat on ball
const SWIPE_TRAVEL = 0.03; // s for a finger to cover the 40px that starts the swing
const deliveryProjection = new THREE.Vector3();
function updateDeliveryCue(ball,batter) {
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
  const size = Math.max(ballPx, 18) + 12 + 74 * Math.max(0, Math.min(1, toSwipe / 0.75));
  timingRing.style.left = left;
  timingRing.style.top = top;
  timingRing.style.width = timingRing.style.height = `${size}px`;
  const now = toSwipe <= 0.09; // a swipe from here on is well timed
  timingRing.style.borderColor = now ? '#ffd700' : 'rgba(255,255,255,.85)';
  timingRing.style.boxShadow = now ? '0 0 9px 2px rgba(255,215,0,.6)' : '0 0 0 1px rgba(0,0,0,.4)';
  timingRing.hidden = false;
}

const ballShadow=new THREE.Mesh(new THREE.CircleGeometry(0.13,16),new THREE.MeshBasicMaterial({color:'#102414',transparent:true,opacity:0.32,depthWrite:false}));
ballShadow.rotation.x=-Math.PI/2;scene.add(ballShadow);
const bounceDust=new THREE.Mesh(new THREE.RingGeometry(0.08,0.18,16),new THREE.MeshBasicMaterial({color:'#ddbc85',transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false}));
bounceDust.rotation.x=-Math.PI/2;scene.add(bounceDust);
// Ball trail (for sweet hits)
const trailGeometry = new THREE.BufferGeometry();
const trailPositions = new Float32Array(50 * 3);
trailGeometry.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
trailGeometry.setDrawRange(0, 0);
const trailMaterial = new THREE.LineBasicMaterial({ color: '#ff6b00', transparent: true, opacity: 0.6 });
const trailLine = new THREE.Line(trailGeometry, trailMaterial);
scene.add(trailLine);


// ===== BATTER MESH (first-person: gloves, bat, pads) =====
const batterGroup = new THREE.Group();

// Bat: the group's origin is the hands, and the blade hangs along -y
const batMesh = new THREE.Group();
const bladeShape=new THREE.Shape();
bladeShape.moveTo(-0.034,-0.19);bladeShape.lineTo(-0.052,-0.27);bladeShape.lineTo(-0.052,-0.75);
bladeShape.quadraticCurveTo(-0.05,-0.80,-0.028,-0.81);bladeShape.lineTo(0.028,-0.81);
bladeShape.quadraticCurveTo(0.05,-0.80,0.052,-0.75);bladeShape.lineTo(0.052,-0.27);bladeShape.lineTo(0.034,-0.19);bladeShape.closePath();
const bladeGeometry=new THREE.ExtrudeGeometry(bladeShape,{depth:0.034,bevelEnabled:true,bevelThickness:0.005,bevelSize:0.005,bevelSegments:2,steps:1});bladeGeometry.translate(0,0,-0.017);
const blade = new THREE.Mesh(bladeGeometry,new THREE.MeshStandardMaterial({color:'#dec18b',roughness:0.7}));
const handle = new THREE.Mesh(
  new THREE.CylinderGeometry(0.018, 0.018, 0.40, 10),
  new THREE.MeshStandardMaterial({ color: '#22313f', roughness: 0.8 })
);
batMesh.add(blade, handle);
for(let y=-0.17;y<0.18;y+=0.022){const rib=new THREE.Mesh(new THREE.TorusGeometry(0.019,0.002,3,10),handle.material);rib.rotation.x=Math.PI/2;rib.position.y=y;batMesh.add(rib);}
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
  const mesh=new THREE.Mesh(new THREE.CapsuleGeometry(radius,1-2*radius,5,10),mat);
  mesh.castShadow=true;batterGroup.add(mesh);return mesh;
}
const limbs={upperL:limb(sleeveMat,0.061),upperR:limb(sleeveMat,0.061),foreL:limb(armMat,0.043),foreR:limb(armMat,0.043)};
const frontPad=new THREE.Mesh(new THREE.CapsuleGeometry(0.085,0.4,4,8),gloveMat);
const frontShoe=new THREE.Mesh(new THREE.BoxGeometry(0.17,0.1,0.3),sleeveMat);
const backShoe=frontShoe.clone();batterGroup.add(frontPad,frontShoe,backShoe);
const observerBody=new THREE.Group();batterGroup.add(observerBody);
const torso=new THREE.Mesh(new THREE.CapsuleGeometry(0.18,0.47,5,10),sleeveMat);observerBody.add(torso);
const batterHead=new THREE.Mesh(new THREE.SphereGeometry(0.13,12,10),armMat);observerBody.add(batterHead);
const batterHelmet=new THREE.Mesh(new THREE.SphereGeometry(0.15,12,8,0,Math.PI*2,0,Math.PI*0.6),new THREE.MeshStandardMaterial({color:'#17364e'}));observerBody.add(batterHelmet);
const batterCap=new THREE.Group();
const capMaterial=new THREE.MeshStandardMaterial({color:'#194735',roughness:0.9});
const capTop=new THREE.Mesh(new THREE.SphereGeometry(0.14,12,8,0,Math.PI*2,0,Math.PI*0.5),capMaterial);
const capBrim=new THREE.Mesh(new THREE.BoxGeometry(0.23,0.016,0.16),capMaterial);capBrim.position.set(0,0.015,-0.12);batterCap.add(capTop,capBrim);observerBody.add(batterCap);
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
const fielderKit=new THREE.MeshStandardMaterial({color:'#ed8439',roughness:0.8});
const runners=[];const fieldMarks=new THREE.Group();
function createFielders() {
  const kit=fielderKit;
  const skin=new THREE.MeshStandardMaterial({color:'#ba8966',roughness:0.8});
  const dark=new THREE.MeshStandardMaterial({color:'#233c50',roughness:0.8});
  const person=kit=>{
    const mesh=new THREE.Group();const body=new THREE.Mesh(new THREE.CapsuleGeometry(0.17,0.5,4,8),kit);body.position.y=1.15;mesh.add(body);
    const head=new THREE.Mesh(new THREE.SphereGeometry(.13,8,8),skin);head.position.y=1.72;mesh.add(head);
    const limbs=[];
    for(const side of [-1,1]) {
      const arm=new THREE.Group();arm.position.set(side*.24,1.4,0);
      const a=new THREE.Mesh(new THREE.CapsuleGeometry(.055,.48,3,6),kit);a.position.y=-.25;arm.add(a);mesh.add(arm);
      const leg=new THREE.Group();leg.position.set(side*.11,.86,0);
      const l=new THREE.Mesh(new THREE.CapsuleGeometry(.075,.7,3,6),dark);l.position.y=-.35;leg.add(l);mesh.add(leg);limbs.push({arm,leg,side});
    }
    mesh.traverse(o=>{if(o.isMesh)o.castShadow=true;});scene.add(mesh);return {mesh,limbs};
  };
  const markMaterial=new THREE.MeshBasicMaterial({color:'#ffd166',depthTest:false,transparent:true,opacity:0.9});
  for(const home of FIELD) {
    const {mesh,limbs}=person(kit);mesh.position.set(home.x,0,home.z);
    fielderMeshes.push({mesh,home:{...home},limbs});
    const mark=new THREE.Mesh(new THREE.CircleGeometry(1.7,20),markMaterial);mark.rotation.x=-Math.PI/2;mark.renderOrder=800;fieldMarks.add(mark);
  }
  fieldMarks.visible=false;scene.add(fieldMarks);
  // The batting pair as seen running: the striker and their partner.
  const helmetMat=new THREE.MeshStandardMaterial({color:'#17364e',roughness:0.6}),wood=new THREE.MeshStandardMaterial({color:'#dec18b',roughness:0.7}),pads=new THREE.MeshStandardMaterial({color:'#f8f8ef',roughness:0.8});
  for(let i=0;i<2;i++) {
    const p=person(sleeveMat);
    const helmet=new THREE.Mesh(new THREE.SphereGeometry(0.15,12,8,0,Math.PI*2,0,Math.PI*0.6),helmetMat);helmet.position.y=1.76;p.mesh.add(helmet);
    const bat=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.8,0.045),wood);bat.position.set(0,-0.85,0.05);p.limbs[1].arm.add(bat);
    for(const l of p.limbs){const pad=new THREE.Mesh(new THREE.BoxGeometry(0.15,0.42,0.1),pads);pad.position.set(0,-0.5,0.07);l.leg.add(pad);}
    p.mesh.visible=false;runners.push(p);
  }
}
createFielders();


return { batterGroup, batterCap, canvas, renderer, scene, camera, cameraSystem, stumpsGroup, umpireArmL, umpireArmR, ballMesh, bowlerGroup, bowlerParts, BOWLER_START_Z, BOWLER_CREASE_Z, batMesh, limbs, frontPad, backPad, frontShoe, backShoe, legs, torso, batterHead, batterHelmet, observerBody, sleeveMat, placeLimb, fielderMeshes, timingRing, teaching, updateDeliveryCue, trailLine, trailPositions, ballShadow, bounceDust, crowdMesh, crowdRest, sightScreen, umpire, headgear, runners, fieldMarks, fielderKit };
}
