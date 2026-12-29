// The vehicles of the traffic (traffic.js) in the picture: the road cars of the game in quiet colours, a van, lorries and a coach made
// of a few surfaces. Each kind is built once; every vehicle on the road is a copy that shares its shapes and paint.
import * as THREE from 'three';
import { buildCar, spun } from './models.js';
import { poseBike } from './bikes.js';
import { TEAMS, WORKS, worksColours } from './cars.js';
import { addFar, setFar, cluster, mean } from './far.js';
import { Builder, canvasTex } from './world.js';
// [car, colours (number of the team), how often]
const CARS = [['road01', 8, 3], ['road01', 6, 2], ['road01', 4, 2], ['road01', 1, 1], ['road02', 12, 3], ['road02', 2, 3], ['road02', 0, 2], ['road02', 3, 1], ['road03', 5, 1], ['road03', 9, 1], ['classic03', 9, 1]];
const NEAR = 75, E = new THREE.Euler();

function copy(t) {
  const all = [], to = [], kept = []; t.traverse((o) => { all.push(o); kept.push(o.userData); o.userData = {}; }); const g = t.clone(true); all.forEach((o, i) => { o.userData = kept[i]; }); g.traverse((o) => to.push(o)); const m = new Map(all.map((o, i) => [o, to[i]])), u = t.userData;
  g.userData = { body: m.get(u.body), under: m.get(u.under), brake: u.brake, tail: u.tail, fine: u.fine.map((o) => m.get(o)), wheels: u.wheels.map((w) => ({ ...w, hub: m.get(w.hub), spin: m.get(w.spin) })), far: m.get(u.far), roots: u.roots.map((o) => m.get(o)), isFar: true }; g.traverse((o) => { o.frustumCulled = true; }); setFar(g, false); return g;
}
const C = (h) => new THREE.Color(h), DARK = C('#15171a'), GLASS = C('#10171d'), RUBBER = C('#1b1c1e'), LAMP = C('#f3eed8'), TAIL = C('#a3140f'), GREY = C('#7d8387'), CHROME = C('#b9bfc3'), RIM = C('#9aa0a4'), AMBER = C('#e07a12'), PLATE = C('#eceae0');
// wheels: a tyre with a round shoulder, a rim set back in it, a hub and its nuts
function wheels(B, at, w, r, { n = 14, wide = .3, twin = [] } = {}) {
  for (const x of at) for (const sd of [1, -1]) for (const out of twin.includes(x) ? [0, .36] : [0]) {
    const z1 = sd * (w - out), z0 = sd * (w - out - wide), ring = [[1, z0, RUBBER], [1, z1 - sd * .04, RUBBER], [.95, z1, RUBBER], [.6, z1, RUBBER], [.57, z1 - sd * .015, RIM], [.5, z1 - sd * .07, RIM], [.24, z1 - sd * .07, RIM], [.2, z1 - sd * .01, GREY], [.01, z1 - sd * .01, GREY]];
    for (let k = 0; k < n; k++) { const a = k / n * 2 * Math.PI, b = (k + 1) / n * 2 * Math.PI, P = (q, [f, z, c]) => B.v(x + Math.cos(q) * r * f, r + Math.sin(q) * r * f, z, c); for (let i = 0; i + 1 < ring.length; i++) if (!out || i < 3) B.quad(P(a, ring[i]), P(b, ring[i]), P(b, [ring[i + 1][0], ring[i + 1][1], ring[i][2]]), P(a, [ring[i + 1][0], ring[i + 1][1], ring[i][2]])); }
    if (!out && r > .4) for (let k = 0; k < 8; k++) { const q = k / 8 * 2 * Math.PI; B.box(x + Math.cos(q) * r * .36, r + Math.sin(q) * r * .36, z1 - sd * .06, .04, .04, .03, DARK); }
  }
}
// a block whose outline is drawn from the side, [x, y] all the way round, as wide as w (a number, or a width for every point)
function block(B, pts, w, col) { const W = pts.map((_, i) => (Array.isArray(w) ? w[i] : w) / 2), n = pts.length, X = pts.reduce((s, p) => s + p[0], 0) / n, Y = pts.reduce((s, p) => s + p[1], 0) / n, V = Math.min(...W); for (let i = 0; i < n; i++) { const j = (i + 1) % n, [a, b] = [pts[i], pts[j]]; B.quad(B.v(...a, W[i], col), B.v(...a, -W[i], col), B.v(...b, -W[j], col), B.v(...b, W[j], col)); for (const s of [1, -1]) { const m = B.v(X, Y, s * V, col), p = B.v(...a, s * W[i], col), q = B.v(...b, s * W[j], col); B.ix.push(...(s > 0 ? [m, p, q] : [m, q, p])); } } }
// a tube along the vehicle, from x0 to x1, with round ends
function tank(B, x0, x1, y, rz, ry, col, n = 18, cap = .3) { const R = [[x0 - cap, .55], [x0 - cap * .55, .86], [x0, 1], [x1, 1], [x1 + cap * .55, .86], [x1 + cap, .55]], P = (k, [x, f]) => { const q = k / n * 2 * Math.PI; return B.v(x, y + Math.sin(q) * ry * f, Math.cos(q) * rz * f, col); }; for (let k = 0; k < n; k++) { for (let i = 0; i + 1 < R.length; i++) B.quad(P(k, R[i]), P(k + 1, R[i]), P(k + 1, R[i + 1]), P(k, R[i + 1])); for (const [e, x] of [[R[0], x0 - cap], [R.at(-1), x1 + cap]]) { const m = B.v(x, y, 0, col); B.ix.push(m, P(k, e), P(k + 1, e)); } } }
const arch = (B, x, r, w, wide = .34, col = DARK) => { for (const sd of [1, -1]) for (let k = 0; k < 8; k++) { const a = Math.PI * (.06 + .88 * k / 8), b = Math.PI * (.06 + .88 * (k + 1) / 8), P = (q, z) => B.v(x + Math.cos(q) * r * 1.17, r + Math.sin(q) * r * 1.17, sd * z, col); B.quad(P(a, w), P(b, w), P(b, w - wide), P(a, w - wide)); } };
function van(paint) { const B = new Builder(), c = C(paint); B.box(-.55, 1.45, 0, 4.7, 2.1, 1.96, c); B.box(2.35, .82, 0, 1.15, .82, 1.92, c); const P = (x, y, z, q) => B.v(x, y, z, q); for (const sd of [1, -1]) { B.quad(P(1.8, 1.2, sd * .97, c), P(2.75, 1.2, sd * .95, c), P(2.2, 2.05, sd * .92, GLASS), P(1.8, 2.45, sd * .95, c)); } B.quad(P(2.78, 1.22, .93, GLASS), P(2.78, 1.22, -.93, GLASS), P(1.8, 2.47, -.9, GLASS), P(1.8, 2.47, .9, GLASS)); B.box(-.4, .36, 0, 5.2, .22, 1.86, DARK); for (const sd of [1, -1]) { B.box(2.9, .95, sd * .72, .08, .2, .34, LAMP); B.box(-2.91, 1.05, sd * .86, .05, .6, .16, TAIL); B.box(1.9, 1.6, sd * 1.12, .1, .3, .2, DARK); B.box(-.5, 1.02, sd * .985, 4.5, .07, .02, DARK); B.box(1.25, 1.72, sd * .985, .95, .6, .02, GLASS); B.box(-.35, 1.5, sd * .983, .02, 1.7, .01, DARK); } B.box(2.93, .62, 0, .06, .3, 1.8, DARK); B.box(2.94, .92, 0, .04, .16, .95, DARK); B.box(-2.91, 1.75, 0, .05, .55, 1.5, GLASS); B.box(-2.92, 1.3, 0, .02, 1.7, .02, DARK); B.box(-2.93, .55, 0, .06, .2, 1.8, DARK); B.box(-2.925, .85, 0, .03, .12, .52, PLATE); wheels(B, [1.95, -1.75], .97, .35, { wide: .24 }); return B.geo(true); }
// An articulated lorry. load: a curtain, a cooled box with its unit in front, a tank, a container; band: the second colour on it
function lorry(paint, sheet, load = 'curtain', band = null) {
  const B = new Builder(), c = C(paint), s = C(sheet), b = band && C(band);
  // the cab: raked screen, sun visor over it, spoiler on the roof, grille of five bars, bumper with lamps and steps
  block(B, [[8.02, 1.02], [8.05, 1.85], [7.62, 3.02], [7.3, 3.2], [5.9, 3.2], [5.9, 1.02]], [2.4, 2.44, 2.3, 2.26, 2.4, 2.44], c); block(B, [[7.5, 3.18], [6.95, 3.62], [6.1, 3.92], [5.95, 3.92], [5.95, 3.18]], [1.9, 2.06, 2.2, 2.2, 2.2], c); const P = (x, y, z, q) => B.v(x, y, z, q); B.quad(P(8.066, 1.92, 1.1, GLASS), P(8.066, 1.92, -1.1, GLASS), P(7.7, 2.9, -1.05, GLASS), P(7.7, 2.9, 1.05, GLASS)); B.box(7.82, 3.0, 0, .34, .05, 2.2, DARK, 0);
  B.box(8.05, .72, 0, .16, .6, 2.46, c); B.box(8.07, 1.36, 0, .05, .62, 1.7, DARK); for (let k = 0; k < 5; k++) B.box(8.1, 1.12 + k * .12, 0, .03, .035, 1.62, CHROME); B.box(8.145, .5, 0, .02, .12, .52, PLATE); B.box(8.14, .82, 0, .02, .1, 1.1, DARK);
  for (const sd of [1, -1]) {
    B.box(7.78, .74, sd * 1.05, .42, .62, .36, c); B.box(6.12, .74, sd * 1.05, .42, .62, .36, c);      // the skirt before and behind the front wheel
    B.box(8.13, .76, sd * .95, .05, .22, .42, LAMP); B.box(8.13, .56, sd * .98, .05, .1, .3, AMBER); B.quad(P(7.92, 1.95, sd * 1.226, GLASS), P(7.6, 2.82, sd * 1.165, GLASS), P(6.95, 2.86, sd * 1.165, GLASS), P(6.95, 1.95, sd * 1.226, GLASS)); B.box(6.86, 2.0, sd * 1.215, .02, 1.6, .015, DARK); B.box(7.0, 1.8, sd * 1.235, .16, .04, .03, DARK); B.box(6.3, 2.3, sd * 1.2, .5, .42, .02, GLASS);
    B.box(7.82, 2.72, sd * 1.3, .05, .05, .32, DARK); B.box(7.8, 2.35, sd * 1.42, .1, .72, .2, DARK); B.box(7.74, 2.35, sd * 1.42, .02, .62, .16, CHROME); for (const y of [.62, .92]) B.box(7.42, y, sd * 1.2, .42, .05, .12, CHROME); B.box(6.05, 2.4, sd * 1.24, .5, 2.6, .03, c);      // mirrors on their arms, steps, the side panel towards the trailer
    B.box(6.4 - .02, 3.95, sd * .8, .05, .05, .1, AMBER); B.box(7.1, 3.62, sd * .62, .06, .07, .1, AMBER);
    tank(B, 4.35, 5.45, .72, .3, .3, sd > 0 ? CHROME : GREY, 14, .03); for (let q = B.p.length - 1, m = 14 * (5 * 4 + 6) * 3; m > 0; m -= 3, q -= 3) B.p[q] += sd * .9; }
  B.box(3.9, .98, 0, 4.2, .22, .86, DARK); B.box(3.3, 1.18, 0, 1, .1, 1.1, GREY); B.box(5.72, 2.4, .9, .16, 2.6, .16, CHROME); arch(B, 6.95, .5, 1.24, .34, c); arch(B, 3.3, .5, 1.25, .64); for (const x of [-3.4, -4.75, -6.1]) arch(B, x, .5, 1.25, .36);
  // under the trailer: two beams, legs, side guards, a box for pallets, mudflaps, the bar at the back with its lamps
  for (const sd of [1, -1]) { B.box(-1.6, 1.06, sd * .48, 12.6, .3, .14, DARK); B.box(1.9, .62, sd * .85, .16, .95, .16, GREY); B.box(1.9, .16, sd * .85, .34, .06, .3, GREY); for (const y of [.55, .85]) B.box(-.55, y, sd * 1.2, 3.9, .1, .05, GREY); for (const x of [-2.3, -.5, 1.2]) B.box(x, .8, sd * 1.18, .07, .62, .05, GREY); B.box(-6.78, .55, sd * .98, .03, .62, .5, DARK); B.box(-8.02, .92, sd * .92, .07, .2, .56, TAIL); B.box(-8.03, .92, sd * .74, .07, .16, .14, AMBER); B.box(-8.03, .92, sd * .6, .07, .16, .1, LAMP); for (let k = 0; k < 5; k++) B.box(4.6 - k * 2.7, 1.22, sd * 1.265, .12, .05, .02, AMBER); }
  B.box(-3.9, .78, 0, .5, .42, 1.6, DARK); B.box(-7.95, .58, 0, .1, .14, 2.36, GREY); B.box(-8.03, .78, 0, .03, .13, .52, PLATE); for (const z of [-1, 1]) B.box(-8.05, .58, z * .8, .02, .1, .7, z > 0 ? AMBER : TAIL); B.box(-1.22, 1.24, 0, 13.6, .14, 2.5, DARK);
  if (load === 'tank') {
    tank(B, -7.45, 5.1, 2.32, 1.18, 1.02, s, 22, .34); for (const x of [-6.6, -4.2, -1.8, .6, 3, 4.7]) tank(B, x, x + .06, 2.32, 1.2, 1.04, GREY, 22, .001); if (b) for (const sd of [1, -1]) B.box(-1.2, 2.32, sd * 1.19, 9.6, .34, .03, b); B.box(-1.2, 3.38, 0, 11.4, .05, .5, GREY); for (const x of [-5.4, -3, -.6, 1.8, 4]) B.box(x, 3.46, 0, .5, .18, .5, CHROME); for (const z of [.2, -.2]) B.box(-7.9, 2.3, z, .04, 2.2, .04, CHROME); for (let k = 0; k < 7; k++) B.box(-7.9, 1.4 + k * .3, 0, .04, .03, .4, CHROME); for (const sd of [1, -1]) B.box(-7.78, 2.9, sd * .7, .03, .3, .3, AMBER);
  } else {
    const box = load === 'box'; B.box(-1.22, 2.62, 0, 13.5, 2.62, 2.48, s);
    for (const sd of [1, -1]) {
      const z = sd * 1.25; if (b) { B.box(-1.22, box ? 1.75 : 3.45, z + sd * .012, 13.3, box ? .5 : .55, .02, b); if (box) block2(B, z + sd * .025, sd, b); }
      if (load === 'curtain') { for (let k = 0; k <= 22; k++) B.box(-7.8 + k * .6, 2.6, z + sd * .012, .05, 2.36, .025, shade(s, .9)); for (let k = 0; k < 12; k++) B.box(-7.4 + k * 1.15, 1.4, z + sd * .03, .05, .26, .02, DARK); B.box(-1.22, 3.88, z, 13.6, .1, .06, GREY); B.box(-1.22, 1.33, z, 13.6, .08, .06, GREY); }
      if (load === 'container') for (let k = 0; k < 44; k++) B.box(-7.75 + k * .305, 2.62, z + sd * .02, .15, 2.4, .05, shade(s, k % 2 ? .93 : 1.04)); if (load === 'container') for (const x of [-7.9, 5.45]) for (const y of [1.4, 3.86]) B.box(x, y, z, .2, .16, .1, DARK); if (box) for (const x of [-7.92, 5.48]) B.box(x, 2.62, z, .1, 2.62, .05, CHROME);
    }
    // the doors at the back: a gap in the middle, four bars with handles, hinges
    B.box(-7.98, 2.6, 0, .02, 2.5, .025, DARK); for (const z of [-.95, -.35, .35, .95]) { B.box(-8, 2.6, z, .04, 2.5, .04, CHROME); B.box(-8.02, 1.95, z + .12, .03, .05, .26, CHROME); } for (const z of [1.2, -1.2]) for (let k = 0; k < 4; k++) B.box(-7.99, 1.6 + k * .7, z, .04, .1, .1, GREY); for (const z of [1, -1]) B.box(-8, 3.82, z, .03, .06, .14, TAIL);
    if (box) { B.box(5.72, 3.1, 0, .42, 1.3, 1.9, C('#e6e8e8')); B.box(5.94, 3.1, 0, .02, .9, 1.5, DARK); }
  }
  wheels(B, [6.95, 3.3, -3.4, -4.75, -6.1], 1.24, .5, { n: 18, wide: .32, twin: [3.3] }); return B.geo(true);
}
const shade = (c, f) => c.clone().multiplyScalar(f);
// slanted stripes on the side of a cooled box
function block2(B, z, sd, col) { for (let k = 0; k < 3; k++) { const x = 2.2 + k * .75, P = (u, y) => B.v(u, y, z, col); B.quad(P(x, 2), P(x + .4, 2), P(x + 1.5, 3.7), P(x + 1.1, 3.7)); } }
function coach(paint) { const B = new Builder(), c = C(paint); B.box(0, 1.85, 0, 12, 2.75, 2.5, c); for (const sd of [1, -1]) { B.box(-.2, 2.35, sd * 1.255, 11, 1.05, .02, GLASS); for (let k = 0; k < 7; k++) B.box(-5 + k * 1.62, 2.35, sd * 1.268, .07, 1.05, .01, DARK); B.box(0, 1.1, sd * 1.257, 11.6, .04, .02, DARK); for (const x of [-1.6, 0, 1.6]) B.box(x, .85, sd * 1.257, 1.45, .5, .015, shade(c, .9)); B.box(6.02, .85, sd * .95, .06, .22, .4, LAMP); B.box(-6.02, 1.1, sd * 1.05, .05, .5, .22, TAIL); B.box(6.15, 2.5, sd * 1.32, .1, .5, .2, DARK); arch(B, 3.6, .5, 1.26); arch(B, -3, .5, 1.26); } B.box(6.02, 2.15, 0, .05, 1.6, 2.3, GLASS); B.box(6.04, .6, 0, .08, .3, 2.44, DARK); B.box(6.03, 3.05, 0, .06, .22, 1.7, DARK); B.box(6.07, 3.05, 0, .02, .14, 1.4, AMBER); B.box(-6.02, 2.4, 0, .05, .9, 2, GLASS); B.box(-6.03, .75, 0, .04, .4, 1.6, DARK); B.box(-1.5, 3.32, 0, 3.4, .2, 1.8, shade(c, .92)); wheels(B, [3.6, -3], 1.24, .5, { n: 18, twin: [-3] }); return B.geo(true); }

// ---- motorcycles: the ones of the game, everything that keeps its place in one piece: the machine, whoever rides it, and whoever lies on the road
const RIDES = { moto: [['stroke01', 1], ['stroke02', WORKS], ['bike01', WORKS], ['stroke01', 5], ['bike02', 4], ['bike03', WORKS]], moped: [['stroke02', WORKS], ['stroke02', 4], ['stroke02', 9]] };
function piece(root, inv, cell) {
  const pos = [], nor = [], col = [], tri = [], M = new THREE.Matrix4(), R = new THREE.Matrix3(), V = new THREE.Vector3(), N = new THREE.Vector3(); root.updateWorldMatrix(true, true);
  root.traverseVisible((o) => { if (!o.isMesh || o.name === 'under') return; const G = o.geometry, m = [o.material].flat()[0], g = G.attributes, n = g.position.count, P = new Float32Array(n * 3); M.multiplyMatrices(inv, o.matrixWorld); R.getNormalMatrix(M); for (let i = 0; i < n; i++) V.fromBufferAttribute(g.position, i).applyMatrix4(M).toArray(P, i * 3); const { keep, tri: T } = cluster(P, G.index?.array, n, cell), base = pos.length / 3, c = m.color.clone(); if (m.map) c.multiply(mean(m.map)); if (m.metalness > .7) c.multiplyScalar(.8); for (const i of keep) { pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); N.fromBufferAttribute(g.normal, i).applyMatrix3(R).normalize(); nor.push(N.x, N.y, N.z); col.push(c.r, c.g, c.b); } for (const t of T) tri.push(base + t); });
  const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(tri); return g;
}
const FLAT = { lerp: () => 0, heading: () => 0, out: () => 0, bed: () => 0, up: () => 0 };
function ride(id, team, night) {
  const had = { ...TEAMS[WORKS] }; if (team === WORKS) worksColours(id); const g = buildCar(id, team, { night, size: 256 }); Object.assign(TEAMS[WORKS], had); g.updateMatrixWorld(true); const u = g.userData, r = u.bike.rider; u.under.visible = false; const I = new THREE.Matrix4(), o = {}; r.visible = false; o.machine = [.012, .05].map((c) => piece(g, I, c)); r.visible = true; o.rider = [.012, .06].map((c) => piece(r, I, c)); o.lying = [];
  for (const side of [1, -1]) for (const turns of [1, 2]) { poseBike(u, { man: { x: 0, y: 0, z: 0, h: 0, k: 1, t: 9, lay: 0, th: -side * 1.15, side, turns, i: 0, off: 0, along: 0 }, down: 1, side, bank: 0, ax: 0, surf: 0, steer: 0 }, .016, 0, g, FLAT); u.body.position.set(0, 0, 0); g.updateMatrixWorld(true); o.lying.push(piece(r, I, .02)); } u.dispose(); return o;
}

export class Passing {
  constructor(scene, traffic, { night = 0, wet = false, sheet = 1 } = {}) {
    Object.assign(this, { scene, traffic, on: new Map(), spare: new Map(), T: 0 }); this.cars = CARS.map(([id, team]) => { const m = buildCar(id, team, { night, size: 256 * sheet }); addFar(m); return m; }); this.pick = CARS.flatMap(([, , n], k) => Array(n).fill(k));
    this.paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .05, side: THREE.DoubleSide }); this.plain = { van: ['#f1f1ec', '#d9a520', '#b7bcc0', '#1f3f74'].map(van), lorry: [['#c8332a', '#e9e9e4', 'curtain', '#c8332a'], ['#f1f1ec', '#2a5d9c', 'curtain'], ['#2c6b46', '#eef0ee', 'box', '#2c6b46'], ['#e8a317', '#cfd3d5', 'tank', '#e8a317'], ['#24478a', '#a8482a', 'container'], ['#e9ecee', '#f2f3f1', 'box', '#2d7fb8'], ['#7b1f2b', '#e6e0cf', 'curtain', '#7b1f2b'], ['#f1f1ec', '#b9c1c6', 'tank']].map((q) => lorry(...q)), bus: ['#f0ede4', '#c8332a'].map(coach) };
    this.bikes = {}; for (const k in RIDES) if (traffic.mix === undefined || traffic.mix === k || traffic.mix === 'mixed') this.bikes[k] = RIDES[k].map(([id, team]) => ride(id, team, night)); this.night = night;
    this.lit = night > .3 || wet; const n = (this.max = 60) * 4, g = (this.glow = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setDrawRange(0, 0);
    const dot = canvasTex(64, 64, (c) => { const r = c.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.18, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); }, { repeat: false }); this.points = new THREE.Points(g, new THREE.PointsMaterial({ map: dot, size: night > .3 ? 2.6 : 1.3, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.points.frustumCulled = false; scene.add(this.points);
    // one of each, near and far, is drawn deep under the ground in the first two pictures: the display then has everything ready before the start
    this.first = [...this.cars, new THREE.Mesh(this.plain.van[0], this.paint)]; this.first.forEach((m, k) => { m.position.y = -400; if (k % 2 && m.userData.far) setFar(m, true); m.traverse((o) => { o.frustumCulled = false; }); scene.add(m); }); this.drawn = 0;
  }
  take(v) {
    if (v.K.bike) return this.mount(v); const list = v.kind === 'car' ? this.pick : null, key = list ? `car${list[v.look % list.length]}` : `${v.kind}${v.look % this.plain[v.kind].length}`; let m = this.spare.get(key)?.pop();
    if (!m) { if (list) m = copy(this.cars[list[v.look % list.length]]); else { m = new THREE.Mesh(this.plain[v.kind][v.look % this.plain[v.kind].length], this.paint); m.castShadow = m.receiveShadow = true; } this.scene.add(m); } m.visible = true; m.name = key; return m;
  }
  // a motorcycle of the traffic: the machine leans or lies, its rider sits on it or lies somewhere on the road
  mount(v) {
    const L = (this.bikes[v.kind] ??= RIDES[v.kind].map(([id, team]) => ride(id, team, this.night))), n = v.look % L.length, key = `${v.kind}${n}`; let g = this.spare.get(key)?.pop(); if (!g) { const own = (q) => { const m = new THREE.Mesh(q, this.paint); m.castShadow = m.receiveShadow = true; return m; }, set = L[n], body = new THREE.Group(), machine = own(set.machine[0]), rider = own(set.rider[0]), man = own(set.lying[0]); body.add(machine, rider); g = new THREE.Group(); g.add(body); g.userData = { set, body, machine, rider, man, tip: 0 }; this.scene.add(g, man); } g.visible = true; g.name = key; g.userData.man.visible = false; g.userData.tip = 0; g.userData.th = undefined; return g;
  }
  lean(v, m, dt, far) {
    const u = m.userData, k = far ? 1 : 0; u.machine.geometry = u.set.machine[k]; u.rider.geometry = u.set.rider[k]; const turn = u.th === undefined || !dt ? 0 : Math.atan2(Math.sin(v.th - u.th), Math.cos(v.th - u.th)) / dt; u.th = v.th; const want = v.lies ? v.side * 1.38 : Math.max(-.6, Math.min(.6, Math.atan(turn * v.u / 9.81))); u.tip += (want - u.tip) * Math.min(1, dt * (v.lies ? 7 : 4)); u.body.rotation.x = u.tip; u.body.position.y = .08 * (1 - Math.cos(u.tip)); u.rider.visible = !v.lies; const q = v.man; u.man.visible = !!q && !!v.lies; if (!u.man.visible) return;
    const roll = q.side * Math.PI * q.turns * (q.k - 1); u.man.geometry = u.set.lying[(q.side > 0 ? 0 : 2) + (q.turns % 2 ? 0 : 1)]; u.man.position.set(q.x, q.y + q.h + .02 + .26 * Math.abs(Math.sin(roll)) + .3 * (Math.cos(roll) < 0 ? 1 - Math.abs(Math.sin(roll)) : 0) * .5, q.z); u.man.rotation.set(roll, -(q.th + q.side * 1.15 * q.k), 0, 'YXZ');
  }
  update(dt, eye) {
    if (this.first && this.drawn++ > 1) { this.first.forEach((m) => { m.visible = false; m.traverse((o) => { o.frustumCulled = true; }); }); this.first = null; }
    this.T += dt; const list = this.traffic.list, seen = new Set(list); for (const [v, m] of this.on) if (!seen.has(v)) { m.visible = false; if (m.userData.man) m.userData.man.visible = false; this.on.delete(v); let l = this.spare.get(m.name); if (!l) this.spare.set(m.name, l = []); l.push(m); }
    const P = this.glow.attributes.position.array, Q = this.glow.attributes.color.array; let n = 0; const spot = (v, x, y, z, r, g, b) => { if (n >= this.max * 4) return; const c = Math.cos(v.th), s = Math.sin(v.th); P[n * 3] = v.x + c * x - s * z; P[n * 3 + 1] = v.y + y; P[n * 3 + 2] = v.z + s * x + c * z; Q[n * 3] = r; Q[n * 3 + 1] = g; Q[n * 3 + 2] = b; n++; }; for (const m of this.cars) m.userData.brake.value = m.userData.tail; const blink = this.T % .8 < .4;
    for (const v of list) {
      let m = this.on.get(v); if (!m) this.on.set(v, m = this.take(v)); const d = Math.hypot(v.x - eye.x, v.z - eye.z), L = v.K.half[0], W = v.K.half[1] * .72; m.position.set(v.x, v.y + .03, v.z); m.quaternion.setFromEuler(E.set(0, -v.th, Math.atan(v.slope ?? 0), 'YZX'));
      if (v.kind === 'car') { const u = m.userData, far = d > NEAR; setFar(m, far); u.under.visible = !far; if (!far) { for (const w of u.wheels) spun(w, v.wheel / w.r * (w.fast ?? 1)); const close = d < 30; if (u.close !== close) { u.close = close; for (const f of u.fine) f.visible = close; } if (v.brake) u.brake.value = 1.9; } }
      if (v.K.bike) { this.lean(v, m, dt, d > 45); if (this.lit && d < 900 && !v.lies) { spot(v, L - .1, .88, 0, .95, .86, .66); const k = v.brake ? 1 : .38; spot(v, -L + .1, .66, 0, k, .03 * k, .02 * k); } continue; }
      if (v.loose || v.wreck) { if (blink) for (const x of [L, -L]) for (const s of [1, -1]) spot(v, x, .7, W * s, 1, .45, 0); } else if (this.lit && d < 900) for (const s of [1, -1]) { spot(v, L + .05, .68, W * s, .95, .86, .66); const k = v.brake ? 1 : .38; spot(v, -L - .05, .8, W * s, k, .03 * k, .02 * k); }
    }
    this.glow.setDrawRange(0, n); this.glow.attributes.position.needsUpdate = this.glow.attributes.color.needsUpdate = true;
  }
  dispose() { for (const m of this.cars) m.userData.dispose(); this.paint.dispose(); this.points.material.map.dispose(); this.points.material.dispose(); }
}
