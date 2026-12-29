// What a rally stage looks like: the road and ground colours, what stands beside the road (parapets, rock faces,
// earth and snow banks), spectators and tape. world.js calls this for open roads; circuits never come here.
import { merge } from './carparts.js'; import * as THREE from 'three';

// Gravel is kept dark enough to be looked at for a quarter of an hour: pale dust in full sun dazzles on a screen.
// road: its shader colour, two wheel tracks polished into loose ground; land: what the season does to the map colours; edge: the shoulder
export const LOOK = {
  asphalt: { edge: [.2, .17, .13], land: '', road: (hw) => `vec3 c = vec3(.15,.15,.155) * (.8 + .4 * fbm(vec2(s * .04, o * .4))); c = mix(c, vec3(.085), smoothstep(.6, .68, vn(vec2(s * .035, o * .22 + 9.))) * .5); c *= 1. + (vn(vW.xz * 26.) - .5) * .5 * near; c = mix(c, vec3(.2,.17,.13), smoothstep(${hw} - .7, ${hw}, abs(o) + (vn(vW.xz * 1.6) - .5) * .7) * .7);` },
  gravel: { edge: [.17, .13, .088], land: '', road: (hw) => `vec3 c = mix(vec3(.155,.116,.079), vec3(.188,.145,.1), fbm(vec2(s * .06, o * .5))); float tr = exp(-pow((abs(o - vR.z * .35) - .85) / .42, 2.)); c = mix(c, vec3(.112,.084,.057), tr * .55); c *= 1. + (vn(vW.xz * 23.) - .5) * .5 * near + (vn(vW.xz * 4.) - .5) * .22 * exp(-dist / 120.); c *= 1. + .12 * smoothstep(${hw} - 1.3, ${hw} - .4, abs(o));` },
  snow: { edge: [.86, .89, .94], land: 'float cover = smoothstep(.16, .4, vn(vW.xz * .16) + .35 * vn(vW.xz * 1.1)); diffuseColor.rgb = mix(diffuseColor.rgb * .8, vec3(.8, .85, .92) * (.86 + .26 * a), .55 + .43 * cover);', road: () => `vec3 c = vec3(.72,.77,.85) * (.88 + .22 * fbm(vec2(s * .05, o * .5))); float tr = exp(-pow((abs(o - vR.z * .35) - .85) / .45, 2.)); c = mix(c, vec3(.5,.57,.67), tr * (.45 + .4 * vn(vec2(s * .12, o)))); c *= 1. + (vn(vW.xz * 14.) - .5) * .16 * near;` }
};
export const DRY = 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3, .238, .136) * (.7 + .6 * a), .72);';
// above the timberline: bare rock with a little thin grass
export const ALPINE = (lo, hi, grey) => `{ float up = smoothstep(${lo.toFixed(1)}, ${hi.toFixed(1)}, vW.y + 60. * (vn(vW.xz * .02) - .5)); vec3 rock = mix(${grey ? 'vec3(.31, .31, .29), vec3(.3, .29, .13)' : 'vec3(.4, .285, .225), vec3(.3, .28, .16)'}, smoothstep(.4, .75, fbm(vW.xz * .02 + 7.)) * .8) * (.62 + .5 * vn(vW.xz * .5) + .35 * b * c); diffuseColor.rgb = mix(diffuseColor.rgb, rock, up); }`;
export const TREES = { track14: .85, track15: .85, track16: .15, track17: .9, track18: .2, track21: .2, track21back: .2 };      // share of conifers
const hash = (i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

// The cross-section of the wall on one side: [distance from the wall line outwards, height, colour] from the road to its back.
const C = (h) => new THREE.Color(h), ROCK = [C('#a49d90'), C('#8d867a'), C('#b3aa99')], EARTH = [C('#6b5a3d'), C('#5f7038'), C('#6c7c40')], SNOW = [C('#dfe6ee'), C('#f1f4f8'), C('#e6ecf3')];
export function walls(w, B) {
  const t = w.track, n = t.n, kind = t.data.wall, block = 14, rows = [new Int32Array(n).fill(-1), new Int32Array(n).fill(-1)];
  for (const sd of [1, -1]) {
    const W = sd > 0 ? t.wl : t.wr, rise = []; for (let i = 0; i < n; i += block) { const o = (W[i] + 9) * sd; rise.push(w.raw(t.x[i] + t.nx[i] * o, t.z[i] + t.nz[i] * o) - t.y[i]); }
    const face = (i) => { const f = i / block, a = Math.floor(f), k = f - a, p = rise[Math.min(a, rise.length - 1)], q = rise[Math.min(a + 1, rise.length - 1)]; const jump = Math.min(99, ...t.data.jumps.map(([j]) => Math.abs(i - j - 4))); return Math.max(0, Math.min(1, ((p * (1 - k) + q * k) - .6) / 2.2)) * Math.max(0, Math.min(1, (jump - 20) / 9)); };   // open banks at the jumps, for the spectators
    let prev = null;
    for (let i = 0; i < n; i++) {
      const r = hash(i + (sd > 0 ? 0 : 5000)), r2 = hash(i * 1.7 + 77 + sd), up = face(i), pal = (P, k) => P[Math.floor(hash(i * 3 + k + sd * 9) * P.length)]; let S;
      // where the hill rises beside the road its face is seen; elsewhere the land simply goes on
      if (up <= .04) { prev = null; continue; } const soft = kind !== 'rock' && kind !== 'stone', h = soft ? .3 + up * (1 + r * .4) : .5 + up * (2.2 + r * 1.3), c = kind === 'snow' ? [SNOW[0], SNOW[1], SNOW[1], SNOW[2], SNOW[0]] : kind === 'bank' ? [EARTH[0], EARTH[0], EARTH[1], EARTH[2], EARTH[1]] : [pal(ROCK, 1), pal(ROCK, 2), pal(ROCK, 3), EARTH[1], EARTH[2]];
      S = soft ? [[0, -.15, c[0]], [.9, h * .5, c[1]], [2.1 + r2 * .4, h, c[2]], [4, h + .3 * up, c[3]], [7.5, -1.3 + up * 1.5, c[4]]] : [[0, -.15, r > .45 ? c[3] : c[0]], [.35 + r * .5, h * .4, r2 > .6 ? c[3] : c[1]], [1.1 + r2 * .8, h * .85, r > .7 ? c[4] : c[2]], [2.9, h + .3 * up, c[4]], [7.5, -1.3 + up * 1.5, c[4]]];
      rows[sd > 0 ? 0 : 1][i] = B.p.length / 3; const most = w.reach(i, sd, W[i] + 7.5), row = S.map(([o, y, c]) => { const q = Math.min(W[i] + o, most) * sd; return B.v(t.x[i] + t.nx[i] * q, t.y[i] + y, t.z[i] + t.nz[i] * q, c); });
      if (prev) for (let k = 0; k < 4; k++) sd > 0 ? B.quad(prev[k], prev[k + 1], row[k + 1], row[k]) : B.quad(prev[k + 1], prev[k], row[k], row[k + 1]); prev = row;
    }
  }
  w.strips.push({ p: Float32Array.from(B.p), wide: 5, row: rows });
}
// Loose stones here and there where the drivable land ends in rocky country
export function boulders(w) {
  const t = w.track; if (t.data.wall !== 'rock') return; const L = []; for (let i = 6; i < t.n; i += 3) for (const sd of [1, -1]) if (hash(i * 5 + sd) < .1) L.push([i, sd]);
  const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ flatShading: true, userData: { film: { tile: 'rock', size: 1.3, grain: .95 } } }), L.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  L.forEach(([i, sd], k) => { const s = .3 + hash(k) * .6, o = ((sd > 0 ? t.wl[i] : t.wr[i]) + .5 + s * .6 + hash(k + 9) * 1.6) * sd, x = t.x[i] + t.nx[i] * o, z = t.z[i] + t.nz[i] * o; M.compose(new THREE.Vector3(x, w.stand(x, z) + s * .3, z), Q.setFromEuler(E.set(k, k * 2.1, k * .7)), new THREE.Vector3(s * 1.2, s * .8, s)); m.setMatrixAt(k, M); m.setColorAt(k, ROCK[k % 3]); });
  m.castShadow = true; m.computeBoundingSphere(); m.frustumCulled = false; w.group.add(m);
}
// People where there is something to see: at the jumps, the tight bends, the start and the finish
export function crowd(w) {
  const t = w.track, d = t.data, spots = [[d.start + 6, 1], [d.start + 6, -1], [d.finish - 4, 1], [d.finish - 4, -1]]; for (const [j] of d.jumps) for (const k of [-6, 4, 12]) spots.push([j + k, 1], [j + k, -1]);
  let last = -99; for (let i = 60; i < t.n - 80; i++) { if (Math.abs(t.kap[i]) < 1 / 24 || i - last < 45) continue; last = i; spots.push([i, t.kap[i] > 0 ? 1 : -1]); if (spots.length > 60) break; }
  const P = []; let seed = 1; const r = () => hash(seed++);
  for (const [c, sd] of spots) { const W = sd > 0 ? t.wl : t.wr, a = t.at(c - 4), b = t.at(c + 4);
    for (let q = 0; q < (d.jumps.some(([j]) => Math.abs(j - c) < 14) ? 34 : 16); q++) { const i = a + Math.floor(r() * (b - a)), o = (W[i] + 2.6 + r() * (q > 15 ? 8 : 3.4)) * sd, x = t.x[i] + t.nx[i] * o + r() - .5, z = t.z[i] + t.nz[i] * o + r() - .5; const y = w.stand(x, z), e = w.stand(x + t.nx[i] * .5, z + t.nz[i] * .5) - y; if (w.distance(x, z) < W[i] - t.hw + 1.6 || y < t.y[i] - 2.5 || y > t.y[i] + 4 || Math.abs(e) > .75) continue; P.push([x, y - Math.abs(e) * .3, z,      // nobody on a cliff or far below the road
      t.th[i] + (sd > 0 ? 1 : -1) * Math.PI / 2]); } }
  const N = P.length, body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.23, .85, 2, 6).translate(0, .9, 0), new THREE.MeshLambertMaterial(), N), legs = new THREE.InstancedMesh(new THREE.CylinderGeometry(.15, .13, .8, 6).translate(0, .4, 0), new THREE.MeshLambertMaterial({ color: 0x23262c }), N), head = new THREE.InstancedMesh(new THREE.SphereGeometry(.14, 8, 6).translate(0, 1.68, 0), new THREE.MeshLambertMaterial(), N), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), S = new THREE.Vector3();
  P.forEach(([x, y, z, th], k) => { const s = .92 + hash(k) * .18; M.compose(V.set(x, y, z), Q.setFromAxisAngle(U, -th), S.set(s, s, s)); for (const m of [body, legs, head]) m.setMatrixAt(k, M); body.setColorAt(k, COAT[Math.floor(hash(k + 40) * COAT.length)]); head.setColorAt(k, SKIN[Math.floor(hash(k + 90) * SKIN.length)]); });
  for (const m of [body, legs, head]) { m.frustumCulled = false; m.material.userData.film = { bare: true }; w.group.add(m); } body.castShadow = true; w.people = [body, legs, head];
}
// In the realistic look the people close by have shoulders, arms, two legs, shoes and a cap (made once, for all stages); the others stay as simple as they are, and those far off are left out
let shapes = null; const CLOSE = 60, SEEN = 420, most = 160, at = new THREE.Matrix4(), hue = new THREE.Color(); export function people(w, on, eye) {
  if (!w.people) return; if (w.dressed !== on) { w.dressed = on; for (const m of w.people) m.visible = !on; for (const m of w.guests ?? []) m.visible = on; w.stood = null; } if (!on || w.stood && Math.hypot(eye.x - w.stood[0], eye.z - w.stood[1]) < 8) return; w.stood = [eye.x, eye.z];
  const tube = (r, l, x, y, z, a = 0, b = 0) => new THREE.CapsuleGeometry(r, l, 1, 5).rotateZ(a).rotateX(b).translate(x, y, z), one = (l) => merge(l, ['position', 'normal']);
  shapes ??= [one([new THREE.CapsuleGeometry(.17, .36, 2, 8).scale(1.12, 1, .74).translate(0, 1.16, 0), tube(.075, .3, 0, 1.4, 0, Math.PI / 2), tube(.06, .24, .24, 1.25, .01, .16), tube(.06, .24, -.24, 1.25, .01, -.16), tube(.05, .2, .23, 1.06, .11, -.2, -1.1), tube(.05, .2, -.23, 1.06, .11, .2, -1.1)]), one([tube(.078, .62, .09, .46, 0, .05), tube(.078, .62, -.09, .46, 0, -.05), new THREE.BoxGeometry(.1, .08, .26).translate(.11, .04, .04), new THREE.BoxGeometry(.1, .08, .26).translate(-.11, .04, .04), new THREE.SphereGeometry(.118, 8, 4, 0, 7, 0, 1.45).translate(0, 1.7, -.01)]), one([new THREE.SphereGeometry(.105, 8, 7).scale(.92, 1.16, 1).translate(0, 1.67, 0), tube(.045, .08, 0, 1.52, 0)])];
  w.guests ??= [shapes, w.people.map((m) => m.geometry)].flatMap((G, far) => w.people.map((o, i) => { const m = new THREE.InstancedMesh(G[i], o.material, far ? o.count : Math.min(most, o.count)); if (o.instanceColor) m.setColorAt(0, hue); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = i < 2; m.userData.ghost = true; w.group.add(m); return m; }));
  const N = w.people[0].count, E = w.people[0].instanceMatrix.array; let a = 0, b = 0; for (let k = 0; k < N; k++) { const d = Math.hypot(E[k * 16 + 12] - eye.x, E[k * 16 + 14] - eye.z); if (d > SEEN) continue; const near = d < CLOSE && a < most, to = near ? a++ : b++; for (let i = 0; i < 3; i++) { const m = w.guests[i + (near ? 0 : 3)], o = w.people[i]; o.getMatrixAt(k, at); m.setMatrixAt(to, at); if (o.instanceColor) { o.getColorAt(k, hue); m.setColorAt(to, hue); } } }
  w.guests.forEach((m, i) => { m.count = i < 3 ? a : b; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
}
export const GUEST = (o) => !!shapes?.includes(o);
const COAT = ['#d9402a', '#f1f2ef', '#2459b8', '#f2c530', '#23262c', '#6fb4d6', '#1c6a4d', '#e8782a', '#7a4a8c'].map(C), SKIN = ['#d9a982', '#e8bd98', '#6b4630', '#a87450'].map(C);
