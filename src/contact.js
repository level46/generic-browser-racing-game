// What touches what: two vehicles as boxes with rounded corners, a vehicle against a rail, how someone who was knocked out of their lane slides
// to a stop on their tyres, and a rider who came off. Every body has x, z, th, its speed forwards (u) and to the right (v), the turning (r),
// Iz and spec { half: [length, width] by halves, mass }. No three.js: node can test it.
import { G } from './track.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TURN = 6;
const round = (b) => Math.min(.3, b.spec.half[1] * .6);

// Where two boxes touch: the normal from a to b, how deep, and one or two points. Null: they do not.
export function touching(a, b) {
  const ra = round(a), rb = round(b), R = ra + rb, box = (q, r) => { const c = Math.cos(q.th), s = Math.sin(q.th); return { x: q.x, z: q.z, ax: [[c, s], [-s, c]], h: [q.spec.half[0] - r, q.spec.half[1] - r] }; }, A = box(a, ra), B = box(b, rb), dx = b.x - a.x, dz = b.z - a.z; let best = -1e9, ref = null, sign = 1;
  for (const [P, O, first] of [[A, B, true], [B, A, false]]) for (const k of [0, 1]) { const [x, z] = P.ax[k], d = dx * x + dz * z, o = O.h[0] * Math.abs(O.ax[0][0] * x + O.ax[0][1] * z) + O.h[1] * Math.abs(O.ax[1][0] * x + O.ax[1][1] * z), sep = Math.abs(d) - P.h[k] - o; if (sep >= R) return null; if (sep > best + 1e-6) { best = sep; ref = [P, O, k, first]; sign = d < 0 ? -1 : 1; } }
  // out of the face of one of them (n), against the edge of the other that looks at it most
  const [P, O, k, first] = ref, f = first ? sign : -sign, n = [P.ax[k][0] * f, P.ax[k][1] * f], t = P.ax[1 - k], e = P.h[1 - k]; let m = 0, look = 1e9; for (const q of [0, 1]) for (const s of [1, -1]) { const d = (O.ax[q][0] * n[0] + O.ax[q][1] * n[1]) * s; if (d < look) { look = d; m = [q, s]; } }
  const [q, s] = m, u = O.ax[1 - q], w = O.h[1 - q], cx = O.x + O.ax[q][0] * s * O.h[q] - P.x, cz = O.z + O.ax[q][1] * s * O.h[q] - P.z, end = (g) => { const x = cx + u[0] * g, z = cz + u[1] * g; return [x * t[0] + z * t[1], x * n[0] + z * n[1] - P.h[k]]; }; let [p0, p1] = [end(-w), end(w)]; if (p0[0] > p1[0]) [p0, p1] = [p1, p0]; let points = [], N = n;
  if (p1[0] < -e || p0[0] > e) { const side = p1[0] < -e ? -1 : 1, p = side < 0 ? p1 : p0, g = p[0] - side * e, d = Math.hypot(g, p[1]); if (d >= R || d < 1e-6) return null; N = [(t[0] * g + n[0] * p[1]) / d, (t[1] * g + n[1] * p[1]) / d]; points = [[p[0], p[1], d]]; }      // corner against corner
  else for (const g of [Math.max(-e, p0[0]), Math.min(e, p1[0])]) { const y = p1[0] - p0[0] < 1e-6 ? p0[1] : p0[1] + (p1[1] - p0[1]) * (g - p0[0]) / (p1[0] - p0[0]); if (y < R) points.push([g, y, y]); }
  if (!points.length) return null; const out = first ? 1 : -1; return { nx: N[0] * out, nz: N[1] * out, deep: Math.max(...points.map((p) => R - p[2])), at: points.map(([g, y]) => { const h = P.h[k] + y / 2; return [P.x + t[0] * g + n[0] * h, P.z + t[1] * g + n[1] * h]; }) };
}
const speed = (b, x, z) => { const c = Math.cos(b.th), s = Math.sin(b.th); return [b.u * c - b.v * s - b.r * z, b.u * s + b.v * c + b.r * x]; };
const shove = (b, Jx, Jz, x, z, I) => { const c = Math.cos(b.th), s = Math.sin(b.th), m = b.spec.mass; b.u += (Jx * c + Jz * s) / m; b.v += (-Jx * s + Jz * c) / m; b.r += (x * Jz - z * Jx) / I; };
// driving aids hold a car straighter after a knock: it takes more to turn it
const steady = (b) => b.Iz / (b.arcade ? .55 : b.aids > 1 ? .75 : 1);
// Sheet metal gives way: a gentle knock springs back a little, a hard one hardly at all. Rubbing sides hold on to each other a little.
const springs = (v) => .06 + .2 * Math.exp(-v / 4), RUB = .28;

// Two vehicles: they part, and share the blow by weight and by where it met them. Answers with how fast they closed in.
export function collide(a, b) {
  if (a.down > 0 || b.down > 0) return 0;   // a fallen motorcycle: the others get past
  const dx = b.x - a.x, dz = b.z - a.z, far = Math.hypot(...a.spec.half) + Math.hypot(...b.spec.half); if (dx * dx + dz * dz > far * far || Math.abs(a.y - b.y) > 2.5) return 0; const hit = touching(a, b); if (!hit) return 0;
  const { nx, nz, deep } = hit, ma = a.spec.mass, mb = b.spec.mass, wa = mb / (ma + mb), Ia = steady(a), Ib = steady(b), ra = a.r, rb = b.r, tx = -nz, tz = nx, rub = a.arcade || b.arcade ? RUB * .5 : RUB;
  const P = hit.at.map(([x, z]) => { const ax = x - a.x, az = z - a.z, bx = x - b.x, bz = z - b.z, va = speed(a, ax, az), vb = speed(b, bx, bz), vn = (vb[0] - va[0]) * nx + (vb[1] - va[1]) * nz, lever = (X, Z) => 1 / ma + 1 / mb + (ax * Z - az * X) ** 2 / Ia + (bx * Z - bz * X) ** 2 / Ib; return { ax, az, bx, bz, vn, kn: lever(nx, nz), kt: lever(tx, tz), to: vn < 0 ? -vn * springs(-vn) : 0, n: 0, t: 0, vt: Math.abs((vb[0] - va[0]) * tx + (vb[1] - va[1]) * tz) }; });
  a.x -= nx * deep * wa; a.z -= nz * deep * wa; b.x += nx * deep * (1 - wa); b.z += nz * deep * (1 - wa); const close = Math.max(0, ...P.map((p) => -p.vn)); if (!close) return 0;
  for (let k = 0; k < (P.length > 1 ? 6 : 2); k++) for (const p of P) {
    const rel = () => { const va = speed(a, p.ax, p.az), vb = speed(b, p.bx, p.bz); return [vb[0] - va[0], vb[1] - va[1]]; }, give = (J, X, Z) => { shove(a, -J * X, -J * Z, p.ax, p.az, Ia); shove(b, J * X, J * Z, p.bx, p.bz, Ib); };
    let v = rel(); const n = Math.max(0, p.n - (v[0] * nx + v[1] * nz - p.to) / p.kn); give(n - p.n, nx, nz); p.n = n; v = rel(); const t = clamp(p.t - (v[0] * tx + v[1] * tz) / p.kt, -rub * p.n, rub * p.n); give(t - p.t, tx, tz); p.t = t;
  }
  a.r = clamp(a.r, -TURN, TURN); b.r = clamp(b.r, -TURN, TURN); const J = P.reduce((s, p) => s + p.n, 0); if (J > 0) for (const [q, X, Z, sign, m, r0] of [[a, 'ax', 'az', 1, ma, ra], [b, 'bx', 'bz', -1, mb, rb]]) {
    const x = P.reduce((s, p) => s + p[X] * p.n, 0) / J, z = P.reduce((s, p) => s + p[Z] * p.n, 0) / J, c = Math.cos(q.th), s = Math.sin(q.th), f = x * c + z * s, w = -x * s + z * c; q.hit = Math.max(q.hit, Math.min(1, close / 14)); q.harm?.(f, w, J / m); q.scratch?.(w, Math.max(...P.map((p) => p.vt)), Math.abs(P.reduce((g, p) => g + p.t, 0)) / m);
    if (q.spec.bike && q.fall && close > (q.arcade ? 8 : q.aids > 1 ? 7 : 4.5)) q.fall(-w || sign); if (q.upsets) q.upsets(Math.abs(q.r - r0));
  }
  return close;
}

// ---- those who drive by rule (traffic.js), once they were knocked out of their lane
// The four tyres of a vehicle that brakes and slides: each axle holds only so much, sideways and braking together. So it straightens up when it was hit
// gently, spins when it was hit hard at one end, and a lorry takes long to stop.
export function glide(v, dt, grip = .8) {
  const L = v.spec.half[0] * .62, m = v.spec.mass, I = v.Iz, c0 = Math.cos(v.th), s0 = Math.sin(v.th), vx = v.u * c0 - v.v * s0, vz = v.u * s0 + v.v * c0; v.x += vx * dt; v.z += vz * dt; v.th += v.r * dt; const c = Math.cos(v.th), s = Math.sin(v.th); let u = vx * c + vz * s, w = -vx * s + vz * c, r = v.r; const most = grip * G / 2 * dt, brake = Math.min(most * .7, Math.abs(u) / 2) * Math.sign(u);
  for (const x of [L, -L]) { const side = (w + r * x) / (1 + x * x * m / I) * .5, k = Math.min(1, most / Math.max(1e-6, Math.hypot(side, brake))); u -= brake * k; w -= side * k; r -= x * side * k * m / I; } v.u = u; v.v = w; v.r = clamp(r * (1 - .4 * dt), -TURN, TURN); v.wheel += u * dt * .5;
}
// a motorcycle lying on its side: metal on tarmac
export function scrape(v, dt) { const c = Math.cos(v.th), s = Math.sin(v.th), q = Math.hypot(v.u, v.v), g = Math.max(0, 1 - 5.2 * dt / Math.max(.01, q)); v.x += (v.u * c - v.v * s) * dt; v.z += (v.u * s + v.v * c) * dt; const X = (v.u * c - v.v * s) * g, Z = (v.u * s + v.v * c) * g; v.r *= Math.exp(-dt * 1.6); v.th += v.r * dt; const C = Math.cos(v.th), S = Math.sin(v.th); v.u = X * C + Z * S; v.v = -X * S + Z * C; }
// The edges of the road where it is, E: { nx, nz to the left, off, l, r: how far to the left and right there is room, hl, hr: is there a rail }.
// Against a rail counts every corner, so that a long lorry does not go through it either.
export function hold(v, E) {
  const [hl, hw] = v.spec.half, c = Math.cos(v.th), s = Math.sin(v.th); let hit = 0;
  for (const [f, w] of [[hl, hw], [hl, -hw], [-hl, hw], [-hl, -hw]]) {
    const x = f * c - w * s, z = f * s + w * c, o = E.off + x * E.nx + z * E.nz, sd = E.hl && o > E.l ? 1 : E.hr && o < -E.r ? -1 : 0; if (!sd) continue; const d = sd > 0 ? o - E.l : -E.r - o, nx = -E.nx * sd, nz = -E.nz * sd; v.x += nx * d; v.z += nz * d; E.off -= sd * d;
    const q = speed(v, x, z), vn = q[0] * nx + q[1] * nz; if (vn >= 0) continue; const I = v.Iz, m = v.spec.mass, J = -(1 + springs(-vn)) * vn / (1 / m + (x * nz - z * nx) ** 2 / I), tx = -nz, tz = nx, vt = q[0] * tx + q[1] * tz, t = clamp(-vt / (1 / m + (x * tz - z * tx) ** 2 / I), -.25 * J, .25 * J); shove(v, J * nx + t * tx, J * nz + t * tz, x, z, I); v.r = clamp(v.r, -TURN, TURN); hit = Math.max(hit, -vn);
  }
  // no rail: out in the field the ground holds it back
  const over = E.off > 0 ? E.hl ? 0 : E.off - E.l : E.hr ? 0 : -E.off - E.r; if (over > 0) { const sd = Math.sign(E.off); v.x -= E.nx * sd * over; v.z -= E.nz * sd * over; E.off -= sd * over; v.u *= .5; v.v *= .5; }
  return hit;
}

// ---- a rider who comes off (the same figures as in poseMan, bikes.js): a little faster than the machine, tumbles and comes to rest
export function thrown(v, was) { const [vx, vz] = was ?? speed(v, 0, 0), q = Math.hypot(vx, vz), s = Math.sin(v.th), c = Math.cos(v.th), out = v.side * (1.2 + Math.min(1.6, q * .06)); return { x: v.x, z: v.z, y: v.y, vx: vx - s * out, vz: vz + c * out, h: .5, vh: .6 + Math.min(1.4, q * .06), th: q > 1 ? Math.atan2(vz, vx) : v.th, side: v.side, t: 0, k: 0, last: Math.min(2.2, .7 + q * .06), turns: clamp(Math.round(q / 7), 1, 4) }; }
export function tumble(m, dt) {
  m.t += dt; m.k = 1 - (1 - Math.min(1, m.t / m.last)) ** 2; m.vh -= G * dt; m.h += m.vh * dt; if (m.h <= 0) { m.h = 0; m.vh = m.vh < -1.5 ? -m.vh * .3 : 0; } const v = Math.hypot(m.vx, m.vz), f = v > 0 ? Math.max(0, 1 - (m.h > .04 ? 2.5 : 8) * dt / v) : 0; m.vx *= f; m.vz *= f; m.x += m.vx * dt; m.z += m.vz * dt;
}
export function stay(m, E) { const sd = E.hl && E.off > E.l - .5 ? 1 : E.hr && E.off < -E.r + .5 ? -1 : 0; if (!sd) return; const d = sd > 0 ? E.off - E.l + .5 : -E.r + .5 - E.off, nx = E.nx * sd, nz = E.nz * sd, vn = m.vx * nx + m.vz * nz; m.x -= nx * d; m.z -= nz * d; if (vn > 0) { m.vx -= nx * vn * 1.2; m.vz -= nz * vn * 1.2; } }
