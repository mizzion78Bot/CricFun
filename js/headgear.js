// What a helmet or cap puts in front of your eyes. Sizes are in screen units:
// x and y run from -1 to 1, so 0.18 of y is 9% of the height. Looks only, never rules.
export const HEADGEAR = {
  helmet: {peak: {centre: 0.835, side: 0.8}, bars: [-0.82, -0.9, -0.97], barHalf: 0.011, colour: '#17364e'},
  cap: {peak: {centre: 0.972, side: 0.962}, bars: [], barHalf: 0, colour: '#194735'},
};
export const MAX_LAG = 0.5 * Math.PI / 180;
export function peakEdge(kind, x) { const p = HEADGEAR[kind].peak; return p.centre - (p.centre - p.side) * Math.min(1, x * x); }
export function barAt(base, x) { return base + 0.03 * x * x; }
// Would a ball drawn at {x,y} with this radius (all in screen units) be hidden?
export function coversBall(kind, {x, y}, radius = 0.01) {
  if (!HEADGEAR[kind]) return false;
  if (y + radius > peakEdge(kind, x)) return true;
  return HEADGEAR[kind].bars.some(base => Math.abs(y - barAt(base, x)) < HEADGEAR[kind].barHalf * 2 + radius);
}

export function createHeadgear(THREE, camera) {
  const root = new THREE.Group(); camera.add(root);
  const depth = 0.3, sets = {};
  const ribbon = (top, bottom, material) => { // a strip across the view between two curves
    const points = [], index = [], n = 24;
    for (let i = 0; i <= n; i++) { const x = -1.1 + 2.2 * i / n; points.push(x, top(x), 0, x, bottom(x), 0); }
    for (let i = 0; i < n; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.setIndex(index); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material); mesh.renderOrder = 900; mesh.frustumCulled = false; return mesh;
  };
  for (const [kind, gear] of Object.entries(HEADGEAR)) {
    const set = new THREE.Group(); sets[kind] = set; root.add(set);
    const lit = opacity => new THREE.MeshStandardMaterial({color: gear.colour, roughness: 0.9, side: THREE.DoubleSide, transparent: true, opacity, depthTest: false, depthWrite: false, fog: false});
    set.add(ribbon(() => 1.2, x => peakEdge(kind, x) + 0.012, lit(1)));
    set.add(ribbon(x => peakEdge(kind, x) + 0.012, x => peakEdge(kind, x), lit(0.5))); // soft edge
    for (const base of gear.bars) for (const [spread, opacity] of [[2, 0.16], [1.3, 0.2], [0.7, 0.28]]) {
      set.add(ribbon(x => barAt(base, x) + gear.barHalf * spread, x => barAt(base, x) - gear.barHalf * spread, lit(opacity)));
    }
  }
  let yaw = null, pitch = 0;
  return {
    root, sets,
    update(dt, kind, look, still = false) {
      for (const [name, set] of Object.entries(sets)) set.visible = name === kind;
      const h = Math.tan(camera.fov * Math.PI / 360) * depth;
      root.scale.set(h * camera.aspect, h, 1); root.position.z = -depth;
      if (yaw === null || still) { yaw = look.yaw; pitch = look.pitch; }
      const k = 1 - Math.exp(-dt * 12); yaw += (look.yaw - yaw) * k; pitch += (look.pitch - pitch) * k;
      const limit = v => Math.max(-MAX_LAG, Math.min(MAX_LAG, v));
      root.position.x = Math.tan(limit(yaw - look.yaw)) * depth; root.position.y = Math.tan(limit(pitch - look.pitch)) * depth;
    },
  };
}
