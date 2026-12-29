// What stands in a camera's way, taken from the picture itself: every triangle that is drawn, looked up in squares of 40 m. So a grandstand, a treetop, a bridge
// or a bank of earth counts as much as a house. Only for the cameras of the replay and the films; driving has no use for it.
import * as THREE from 'three';
const CELL = 40, KEEP = 500, key = (a, b) => a * 100003 + b;
// squares a mesh has something in: number of the square -> which triangles (and which copy of an instanced mesh)
function bins(m, M) {
  const g = m.geometry, P = g.attributes.position, ix = g.index?.array, n = ix ? ix.length : P.count, to = g.drawRange.count === Infinity ? n : Math.min(n, g.drawRange.start + g.drawRange.count), out = new Map(), N = m.isInstancedMesh ? m.count : 1, v = [0, 1, 2].map(() => new THREE.Vector3()), L = new THREE.Matrix4();
  for (let c = 0; c < N; c++) {
    if (m.isInstancedMesh) { m.getMatrixAt(c, L); if (Math.abs(L.determinant()) < 1e-6) continue; L.premultiply(M); } else L.copy(M);
    for (let i = g.drawRange.start; i + 2 < to; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, ix ? ix[i + k] : i + k).applyMatrix4(L); const [a, b, d] = v, x0 = Math.floor(Math.min(a.x, b.x, d.x) / CELL), x1 = Math.floor(Math.max(a.x, b.x, d.x) / CELL), z0 = Math.floor(Math.min(a.z, b.z, d.z) / CELL), z1 = Math.floor(Math.max(a.z, b.z, d.z) / CELL); if ((x1 - x0) * (z1 - z0) > 400) continue;
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const q = key(x, z); let l = out.get(q); if (!l) out.set(q, l = []); l.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z); }
    }
  }
  for (const [q, l] of out) out.set(q, Float32Array.from(l)); return out;
}
export class Solid {
  constructor(group) { this.group = group; this.sig = 0; this.done = new WeakMap(); this.cells = new Map(); this.list = []; }
  // what there is at the moment: long drives add and drop pieces of land as one goes
  look() {
    let sig = 0; for (const c of this.group.children) sig += c.id; if (sig === this.sig) return; this.sig = sig; this.cells.clear(); this.list = []; const twins = new Map(), S = new THREE.Sphere();
    const walk = (o, M) => {
      if (o.matrixAutoUpdate) o.updateMatrix(); const W = o === this.group ? M : new THREE.Matrix4().multiplyMatrices(M, o.matrix), g = o.geometry, mat = [o.material].flat()[0];
      const wire = !!mat?.userData.net; if (o.isMesh && g?.attributes?.position && mat && (wire || !mat.transparent && mat.depthWrite !== false) && !(o.userData.ghost)) {
        if (o.isInstancedMesh) { const t = twins.get(o.instanceMatrix); if (t && t.o.geometry.attributes.position.count >= g.attributes.position.count) return; if (t) this.list.splice(this.list.indexOf(t), 1); if (!o.boundingSphere) o.computeBoundingSphere(); S.copy(o.boundingSphere); } else { if (!g.boundingSphere) g.computeBoundingSphere(); S.copy(g.boundingSphere); }
        S.applyMatrix4(W); const e = { o, W, x: S.center.x, z: S.center.z, r: S.radius, net: mat.alphaTest > 0, wire }; this.list.push(e); if (o.isInstancedMesh) twins.set(o.instanceMatrix, e);
      }
      for (const c of o.children) walk(c, W);
    }; walk(this.group, new THREE.Matrix4());
  }
  // the triangles of a square: [solid ones, leaves one can see through, the wire of fences]
  cell(a, b) {
    const k = key(a, b); let c = this.cells.get(k); if (c) return c; if (this.cells.size > KEEP) this.cells.clear(); const x = (a + .5) * CELL, z = (b + .5) * CELL, hard = [], soft = [], wire = [];
    for (const e of this.list) { if (Math.hypot(e.x - x, e.z - z) > e.r + CELL * .71) continue; let B = this.done.get(e.o); if (!B) this.done.set(e.o, B = bins(e.o, e.W)); const l = B.get(k); if (l) (e.wire ? wire : e.net ? soft : hard).push(l); }
    this.cells.set(k, c = [hard, soft, wire]); return c;
  }
  // how far one sees from a to b: 1 all the way, .5 something stands half way. kind 2: only the wire of fences, which one sees through, but not well
  see(ax, ay, az, bx, by, bz, kind = 0) {
    this.look(); const dx = bx - ax, dy = by - ay, dz = bz - az, n = Math.ceil(Math.hypot(dx, dz) / 12) + 1, seen = new Set(); let far = 1;
    for (let q = 0; q <= n; q++) { const f = q / n, a = Math.floor((ax + dx * f) / CELL), b = Math.floor((az + dz * f) / CELL), k = key(a, b); if (seen.has(k)) continue; seen.add(k);
      for (const T of this.cell(a, b)[kind]) for (let i = 0; i < T.length; i += 9) {
        const x = T[i], y = T[i + 1], z = T[i + 2], ex = T[i + 3] - x, ey = T[i + 4] - y, ez = T[i + 5] - z, fx = T[i + 6] - x, fy = T[i + 7] - y, fz = T[i + 8] - z, px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx, det = ex * px + ey * py + ez * pz; if (Math.abs(det) < 1e-9) continue;
        const tx = ax - x, ty = ay - y, tz = az - z, u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue; const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, v = (dx * qx + dy * qy + dz * qz) / det; if (v < 0 || u + v > 1) continue; const t = (fx * qx + fy * qy + fz * qz) / det; if (t > 1e-4 && t < far) far = t; } }
    return far;
  }
  // how much room there is round a place, at most r metres
  room(x, y, z, r) {
    this.look(); const p = new THREE.Vector3(x, y, z), T3 = new THREE.Triangle(), c = new THREE.Vector3(); let best = r;
    for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) for (const kind of this.cell(a, b).slice(0, 2)) for (const T of kind) for (let i = 0; i < T.length; i += 9) {
      if (Math.min(T[i], T[i + 3], T[i + 6]) > x + best || Math.max(T[i], T[i + 3], T[i + 6]) < x - best || Math.min(T[i + 2], T[i + 5], T[i + 8]) > z + best || Math.max(T[i + 2], T[i + 5], T[i + 8]) < z - best || Math.min(T[i + 1], T[i + 4], T[i + 7]) > y + best || Math.max(T[i + 1], T[i + 4], T[i + 7]) < y - best) continue;
      T3.a.set(T[i], T[i + 1], T[i + 2]); T3.b.set(T[i + 3], T[i + 4], T[i + 5]); T3.c.set(T[i + 6], T[i + 7], T[i + 8]); T3.closestPointToPoint(p, c); best = Math.min(best, c.distanceTo(p)); }
    return best;
  }
}

// How far out the free camera of the replay may hang on its arm. It stays at the distance somebody has chosen, also when a tree or a bridge passes between it and the car.
// Only where something would hit the camera itself, or hides the car for most of the time, it comes nearer. The drive is known, so it looks ahead (STEPS over about 1.8 s) and
// glides there in good time; afterwards it takes its time to go back. It never jumps.
const ARMS = [1, .8, .64, .5, .38, .28, .2, .13], STEPS = 18, AHEAD = 1.8;
export class Arm {
  // place(T, arm): where car and camera are at that moment of the drive, [x, y, z, x, y, z], or null if nobody knows
  constructor(solid, place) { this.solid = solid; this.place = place; this.rows = new Map(); this.k = 1; this.v = 0; this.to = 1; this.sig = ''; this.calm = 0; this.wait = 0; }
  // from the moment number m on for one step: [hit by something, the car hidden]
  row(m, a, step) {
    const k = m * 16 + a, old = this.rows.get(k); if (old) return old; if (this.left <= 0) return null; this.left--; const P = this.place(m * step, ARMS[a]), N = this.place((m + 1) * step, ARMS[a]), S = this.solid, r = [0, 0];
    if (P && N) {
      const [cx, cy, cz, x, y, z] = P, [, , , u, v, w] = N, l = Math.hypot(u - x, w - z) || 1, sx = (z - w) / l * .6, sz = (u - x) / l * .6, hit = (dx, dy, dz) => S.see(x + dx, y + dy, z + dz, u + dx, v + dy, w + dz) < 1 || S.see(x + dx, y + dy, z + dz, u + dx, v + dy, w + dz, 1) < 1;
      r[0] = l > .05 && (hit(0, .2, 0) || hit(sx, .5, sz) || hit(-sx, .5, -sz) || hit(0, 1, 0)) ? 1 : 0; r[1] = S.see(cx, cy, cz, x, y, z) < .97 || S.see(cx, cy, cz, x, y, z, 1) < .97 ? 1 : 0;
    }
    if (this.rows.size > 4000) this.rows.clear(); this.rows.set(k, r); return r;
  }
  // T: the moment of the drive, speed: how fast it is shown, sig: changes when somebody moves the camera, cut: it may start anywhere. Gives the part of the full distance
  move(T, dt, speed, sig, cut, near = 1) {
    const step = Math.max(.02, AHEAD * speed / STEPS); sig = `${sig}|${step}`; if (sig !== this.sig) { this.rows.clear(); this.sig = sig; this.calm = cut ? 1 : 0; } else this.calm += dt;
    // while somebody is still turning the camera nothing is worked out; then a little with every picture
    if (this.calm > .2) { this.left = cut ? 60 : 8; const m = Math.floor(T / step); let best = -1, least = 1e9;
      for (let a = 0; a < ARMS.length; a++) { let hits = 0, hid = 0, known = true; for (let q = 0; q < STEPS; q++) { const r = this.row(m + q, a, step); if (!r) { known = false; break; } hits += r[0]; hid += r[1]; } if (!known) break; const bad = hits * 3 + Math.max(0, hid - STEPS * .6); if (bad < least - .01) { least = bad; best = a; } if (!bad) break; }
      if (best >= 0) { const to = ARMS[best]; if (to <= this.to) { this.to = to; this.wait = 0; } else if ((this.wait += dt) > 2.5 || cut) { this.to = to; this.wait = 0; } } }
    const to = Math.min(this.to, near); if (cut) { this.k = to; this.v = 0; return to; } const w = to < this.k ? near < this.to ? 9 : 4.2 : 1, n = Math.ceil(dt * 60), h = dt / Math.max(1, n); for (let q = 0; q < n; q++) { this.v += (w * w * (to - this.k) - 2 * w * this.v) * h; this.k += this.v * h; } return (this.k = Math.max(.1, Math.min(1, this.k)));
  }
}
