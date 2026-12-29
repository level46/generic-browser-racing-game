// The replay. Tape writes down, twenty times a second, what every car does; Show plays it back at any speed, forwards and
// from any moment, on copies of the cars, so that the race itself stays as it was. No three.js: node can test it.
import { wrapAngle } from './track.js';
import { KINDS } from './traffic.js';
export const STEP = .05, CHUNK = 200;
const SMOOTH = ['x', 'z', 'th', 'u', 'v', 'r', 'ax', 'ay', 'steer', 'throttle', 'brake', 'rpm', 'skid', 'scrape', 'h', 'bank', 'arc', 'slipF', 'slipR', 'spin', 'lockup', 'rise', 'heel', 'loft', 'sway'], FIXED = ['hit', 'landed', 'air', 'down', 'side', 'gear', 'surf', 'surfL', 'surfR', 'flags', 'pos'];
// in full physics every wheel turns by itself (rig.js): how fast each of them does, in m/s at the tread, so that they also lock and spin in the replay
const WHEELS = 4;
const DMG = ['front', 'rear', 'left', 'right', 'engine', 'cool', 'fl', 'fr', 'rl', 'rr'], MAN = ['x', 'z', 'th', 'h', 'k', 't', 'lay', 'side', 'turns'], HEAD = ['T', 'time', 'rain', 'wet', 'lights', 'go', 'cut'];
// the other people on a public road, twice a second, those one can see: number, kind, look, x, y, z, direction, speed, slope, what it does
const CROWD = .5, NEAR = 320, W = 15, KIND = Object.keys(KINDS);
const at = (L) => Object.fromEntries(L.map((k, i) => [k, i])), A = at([...SMOOTH, ...FIXED]), H = at(HEAD), BASE = SMOOTH.length + FIXED.length, SOFT = SMOOTH.length;

export class Tape {
  // mb: how much memory it may fill; then the oldest minutes go
  constructor(race, mb = 96) {
    this.race = race; this.hurt = race.damage !== 'off'; this.man = race.entries.some((e) => e.car.spec.bike); this.dmgAt = BASE; this.manAt = BASE + (this.hurt ? DMG.length : 0); this.wheelAt = this.manAt + (this.man ? MAN.length : 0); this.width = this.wheelAt + (race.entries.some((e) => e.car.full) ? WHEELS : 0); this.row = HEAD.length + race.entries.length * this.width;
    this.most = Math.max(4, Math.floor(mb * 1e6 / (this.row * CHUNK * 4))); this.chunks = []; this.first = 0; this.n = 0; this.T = 0; this.last = -1; this.peak = race.entries.map(() => [0, 0]); this.dents = []; this.marks = []; this.crowd = race.traffic ? [] : null;
  }
  get start() { return this.n > this.first ? this.get(this.first)[0] : 0; } get end() { return this.n > this.first ? this.get(this.n - 1)[0] : 0; } get long() { return this.end - this.start; }
  get(k) { const c = this.chunks[Math.floor((k - this.first) / CHUNK)], o = (k - this.first) % CHUNK * this.row; return c.subarray(o, o + this.row); }
  take() {
    const r = this.race; r.entries.forEach(({ car: c }, i) => { const p = this.peak[i]; p[0] = Math.max(p[0], c.hit || 0); p[1] = Math.max(p[1], c.landed || 0); }); const dt = r.clock - this.last; if (this.last >= 0 && dt < STEP - 1e-6) return;
    const cut = this.last < 0 || dt > .5; this.T += this.last < 0 ? 0 : cut ? STEP : dt; this.last = r.clock;
    if ((this.n - this.first) % CHUNK === 0) { if (this.chunks.length >= this.most) { const c = this.chunks.shift(); this.first += CHUNK; this.chunks.push(c); } else this.chunks.push(new Float32Array(this.row * CHUNK)); }
    const R = this.get(this.n++); R[H.T] = this.T; R[H.time] = r.time; R[H.rain] = r.sky.rain; R[H.wet] = r.sky.wet; R[H.lights] = r.lights; R[H.go] = r.phase === 'grid' ? 0 : 1; R[H.cut] = cut ? 1 : 0;
    if (this.crowd && (cut || !this.crowd.length || this.T - this.crowd.at(-1).T >= CROWD - 1e-6)) { const p = r.player.car, L = r.traffic.list.filter((v) => Math.abs(v.x - p.x) + Math.abs(v.z - p.z) < NEAR * 1.3), A = new Float32Array(L.length * W); L.forEach((v, j) => A.set([v.no, KIND.indexOf(v.kind), v.look, v.x, v.y, v.z, v.th, v.u, v.slope ?? 0, (v.brake ? 1 : 0) + (v.loose ? 2 : 0) + (v.wreck ? 4 : 0) + (v.lies ? 8 : 0) + (v.side > 0 && v.lies ? 16 : 0) + (v.man && v.man.turns % 2 ? 32 : 0), ...(v.man ? [v.man.x, v.man.y + v.man.h, v.man.z, v.man.th, v.man.k * v.man.turns] : [0, 0, 0, 0, 0])], j * W)); this.crowd.push({ T: this.T, A, cut }); while (this.crowd[0].T < this.start - 2) this.crowd.shift(); }
    r.entries.forEach((e, i) => { const c = e.car, o = HEAD.length + i * this.width, p = this.peak[i]; SMOOTH.forEach((k, j) => { R[o + j] = c[k] || 0; }); FIXED.forEach((k, j) => { R[o + SOFT + j] = c[k] || 0; }); R[o + A.hit] = p[0]; R[o + A.landed] = p[1]; p[0] = p[1] = 0; R[o + A.pos] = e.pos;
      const m = c.man; R[o + A.flags] = (c.reverse ? 1 : 0) + (c.out ? 2 : 0) + (e.gone ? 4 : 0) + (e.hold > 0 ? 8 : 0) + (m ? 16 : 0) + (c.shift > 0 ? 32 : 0) + (c.nitro ? 64 : 0) + (c.rig && this.width > this.wheelAt ? 128 : 0); if (c.rig && this.width > this.wheelAt) for (let k = 0; k < WHEELS; k++) R[o + this.wheelAt + k] = c.rig.w[k]; if (this.hurt) DMG.forEach((k, j) => { R[o + this.dmgAt + j] = c.dmg[k]; }); if (this.man) MAN.forEach((k, j) => { R[o + this.manAt + j] = m ? m[k] || 0 : 0; }); });
  }
  dent(i, d) { this.dents.push([this.T, i, d]); }         // d: [front, side, strength], or null: repaired
  mark(kind, i = -1) { const l = this.marks.at(-1); if (l && this.T - l.T < 3 && l.i === i) return; this.marks.push({ T: this.T, kind, i }); }
  // the last frame at or before the moment T
  find(T) { let a = this.first, b = this.n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (this.get(m)[0] <= T) a = m; else b = m - 1; } return a; }
}

export class Show {
  constructor(tape) {
    const r = (this.real = tape.race); this.tape = tape; this.T = tape.start; this.k = -1; this.jumped = true;
    // copies: what they do not have themselves (the kind of car, the road) they still look up in the real one. So whatever moves needs its own here, or it stands still as it was left: wheels, springs, the jack
    const entries = r.entries.map((e) => Object.assign(Object.create(e), { stop: undefined, gone: false, hold: 0, pos: e.pos, car: Object.assign(Object.create(e.car), { dmg: { ...e.car.dmg }, dents: [], man: null, tip: 0, lift: 0, lean: undefined, squat: 0, pitch: 0, roll: 0, wheel: 0, landed: 0, kept: null, hit: 0, rig: null, turned: [0, 0, 0, 0], ride: null, jack: 0 }) }));
    this.traffic = { list: [] }; this.seen = new Map(); this.race = Object.assign(Object.create(r), { entries, players: r.players.map((e) => entries[r.entries.indexOf(e)]), player: entries[r.entries.indexOf(r.player)], events: [], acc: 0, sky: Object.create(r.sky) });
  }
  get done() { return this.T >= this.tape.end; }
  seek(T) { this.T = Math.max(this.tape.start, Math.min(this.tape.end, T)); this.jumped = true; this.pose(0); }
  move(dt) { const to = Math.min(this.tape.end, this.T + dt), d = to - this.T; this.T = to; this.pose(d); return d; }
  // where a car is at another moment of the drive: [x, z, direction]; null before the start, after the end and where it is put somewhere else
  where(i, T) {
    const p = this.tape; if (T < p.start || T > p.end || p.n - p.first < 2) return null; const k = Math.min(p.find(T), p.n - 2), X = p.get(k), Y = p.get(k + 1), o = HEAD.length + i * p.width, gap = Y[0] - X[0], dx = Y[o + A.x] - X[o + A.x], dz = Y[o + A.z] - X[o + A.z]; if (Y[H.cut] > 0 || gap <= 0 || Math.hypot(dx, dz) > 3 + Math.hypot(X[o + A.u], X[o + A.v]) * gap * 2.5) return null;
    const f = Math.min(1, (T - X[0]) / gap); return [X[o + A.x] + dx * f, X[o + A.z] + dz * f, X[o + A.th] + wrapAngle(Y[o + A.th] - X[o + A.th]) * f];
  }
  // which dents every car has by now
  dentsOf(i) { let L = []; for (const [T, k, d] of this.tape.dents) if (k === i && T <= this.T) d ? L.push(d) : (L = []); return L; }
  pose(dt) {
    const p = this.tape, k = p.find(this.T), X = p.get(k), Y = k + 1 < p.n ? p.get(k + 1) : X, gap = Y[0] - X[0], cut = gap <= 0 || Y[H.cut] > 0, s = cut ? 0 : Math.max(0, Math.min(1, (this.T - X[0]) / gap)), fresh = k !== this.k || this.jumped, r = this.race; this.k = k;
    r.time = X[H.time] + (Y[H.time] - X[H.time]) * s; r.phase = X[H.go] ? 'race' : 'grid'; r.lights = X[H.lights]; r.sky.rain = X[H.rain] + (Y[H.rain] - X[H.rain]) * s; r.sky.wet = X[H.wet] + (Y[H.wet] - X[H.wet]) * s;
    const s2 = s * s, s3 = s2 * s, h1 = s3 - 2 * s2 + s, h2 = s3 - s2, e2 = 3 * s2 - 2 * s3;
    r.entries.forEach((e, i) => {
      const c = e.car, o = HEAD.length + i * p.width, a = (n) => X[o + n], b = (n) => Y[o + n], sp = Math.hypot(a(A.u), a(A.v)), far = Math.hypot(b(A.x) - a(A.x), b(A.z) - a(A.z)) > 3 + sp * gap * 2.5, f = far ? 0 : s;      // put somewhere else: no gliding there
      SMOOTH.forEach((n, j) => { if (j > 2) c[n] = a(j) + (b(j) - a(j)) * f; });
      if (far || !s) { c.x = a(A.x); c.z = a(A.z); c.th = a(A.th); } else {
        const go = (q) => { const co = Math.cos(q(A.th)), si = Math.sin(q(A.th)); return [q(A.u) * co - q(A.v) * si, q(A.u) * si + q(A.v) * co]; }, [vx, vz] = go(a), [wx, wz] = go(b); c.x = a(A.x) + (b(A.x) - a(A.x)) * e2 + (vx * h1 + wx * h2) * gap; c.z = a(A.z) + (b(A.z) - a(A.z)) * e2 + (vz * h1 + wz * h2) * gap; c.th = a(A.th) + wrapAngle(b(A.th) - a(A.th)) * e2 + (a(A.r) * h1 + b(A.r) * h2) * gap; }
      for (const n of FIXED) if (n !== 'flags' && n !== 'pos' && n !== 'landed') c[n] = a(A[n]); if (fresh && dt > 0 && a(A.landed)) c.landed = a(A.landed);
      const F = a(A.flags); c.reverse = !!(F & 1); c.out = !!(F & 2); e.gone = !!(F & 4); e.hold = F & 8 ? 1 : 0; c.shift = F & 32 ? .1 : 0; c.nitro = !!(F & 64); e.pos = a(A.pos); c.wheel += c.u * dt / c.spec.wheel[0];
      if (F & 128) { const g = Y[o + A.flags] & 128 ? f : 0; for (let n = 0; n < WHEELS; n++) { const w = a(p.wheelAt + n); c.turned[n] += (w + (b(p.wheelAt + n) - w) * g) * dt / c.spec.wheel[n >> 1]; } c.rig = (c.own ??= { ang: c.turned, hop: { x: [0, 0, 0, 0] } }); } else c.rig = null;
      if (p.hurt) DMG.forEach((n, j) => { c.dmg[n] = a(p.dmgAt + j); });
      if (this.jumped || far) c.i = -1; this.place(c, c); if (this.jumped) { c.lean = undefined; c.squat = 0; }
      if (F & 16) { const m = (c.man ??= { i: -1 }), g = Y[o + A.flags] & 16 ? f : 0; MAN.forEach((n, j) => { m[n] = a(p.manAt + j) + (n === 'side' || n === 'turns' ? 0 : (b(p.manAt + j) - a(p.manAt + j)) * g); }); if (this.jumped) m.i = -1; this.place(m, m); } else c.man = null;
    });
    if (p.crowd) this.others(dt); this.jumped = false;
  }
  // the traffic at this moment, as passing.js wants it: the same vehicle stays the same one
  others(dt) {
    const C = this.tape.crowd, T = this.T; let a = 0, b = C.length - 1; if (b < 0) return; while (a < b) { const m = (a + b + 1) >> 1; if (C[m].T <= T) a = m; else b = m - 1; } const X = C[a], Y = C[a + 1] && !C[a + 1].cut ? C[a + 1] : null, d = Math.max(0, T - X.T), at = new Map(); if (Y) for (let j = 0; j < Y.A.length; j += W) at.set(Y.A[j], j); const list = [];
    for (let j = 0; j < X.A.length; j += W) {
      const A = X.A, no = A[j], kind = KIND[A[j + 1]], K = KINDS[kind]; let v = this.seen.get(no); if (!v || v.kind !== kind || v.look !== A[j + 2]) this.seen.set(no, v = { no, kind, look: A[j + 2], K, wheel: 0 }); const k = at.get(no), u = A[j + 7], co = Math.cos(A[j + 6]), si = Math.sin(A[j + 6]); v.slope = A[j + 8]; v.u = u; v.brake = !!(A[j + 9] & 1); v.loose = !!(A[j + 9] & 2); v.wreck = !!(A[j + 9] & 4);
      if (k === undefined) { v.x = A[j + 3] + co * u * d; v.y = A[j + 4]; v.z = A[j + 5] + si * u * d; v.th = A[j + 6]; } else {
        const B = Y.A, g = Y.T - X.T, s = Math.min(1, d / g), s2 = s * s, s3 = s2 * s, h1 = (s3 - 2 * s2 + s) * g, h2 = (s3 - s2) * g, e = 3 * s2 - 2 * s3; v.x = A[j + 3] + (B[k + 3] - A[j + 3]) * e + co * u * h1 + Math.cos(B[k + 6]) * B[k + 7] * h2; v.z = A[j + 5] + (B[k + 5] - A[j + 5]) * e + si * u * h1 + Math.sin(B[k + 6]) * B[k + 7] * h2; v.y = A[j + 4] + (B[k + 4] - A[j + 4]) * s; v.th = A[j + 6] + wrapAngle(B[k + 6] - A[j + 6]) * s; }
      const f = A[j + 9]; v.lies = !!(f & 8); v.side = f & 16 ? 1 : -1; if (v.lies) { const s = k === undefined || !(Y.A[k + 9] & 8) ? 0 : Math.min(1, d / (Y.T - X.T)), at = (q) => A[j + 10 + q] + (s ? (Y.A[k + 10 + q] - A[j + 10 + q]) * s : 0), turns = f & 32 ? 1 : 2; v.man = { x: at(0), y: at(1), h: 0, z: at(2), th: A[j + 13], side: v.side, k: at(4) / turns, turns }; } else v.man = null;
      v.wheel += u * dt; list.push(v);
    }
    this.traffic.list = list; if (this.seen.size > 400) this.seen = new Map(list.map((v) => [v.no, v]));
  }
  place(q, to) { const t = this.real.track; let l = t.locate(q.x, q.z, to.i); if (to.i >= 0 && Math.abs(l.off) > 40) l = t.locate(q.x, q.z, -1); to.i = l.i; to.s = l.s; to.off = l.off; to.along = l.along; }
}

// how far one sees from a to b past a vehicle: a box, long and wide as its halves say, h high, standing at x, y, z and turned by th
export function past(a, b, { x, y, z, th }, [l, w], h) {
  const c = Math.cos(th), s = Math.sin(th), P = (p) => [(p.x - x) * c + (p.z - z) * s, p.y - y, (p.z - z) * c - (p.x - x) * s], p = P(a), q = P(b), lo = [-l, 0, -w], hi = [l, h, w]; let t0 = 0, t1 = 1;
  for (let k = 0; k < 3; k++) { const d = q[k] - p[k]; if (Math.abs(d) < 1e-9) { if (p[k] < lo[k] || p[k] > hi[k]) return 1; continue; } const u = (lo[k] - p[k]) / d, v = (hi[k] - p[k]) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } return t0 < t1 ? t0 : 1;
}
// ---- the helicopter behind the car: how far behind and how high, from the usual place to nearly straight above, where trees and houses stand close
export const HELI = [[30, 21], [24, 30], [14, 38], [6, 45], [16, 11]];
export function heli(c, yaw, k, ground) { const [back, up] = HELI[k], x = c.x - Math.cos(yaw) * back, z = c.z - Math.sin(yaw) * back; return { x, y: Math.max(c.y + up, ground(x, z) + 9), z }; }

// which of these places keeps the car in view on the next 4 s of road, and how much of that it misses (0 to 1)
export function clearAir(solid, track, c, ground) {
  let best = 0, least = 9; const P = Array.from({ length: 8 }, (_, q) => { const i = q ? track.at(c.i + Math.round(Math.sign(c.u || 1) * Math.abs(c.u) * q * .55 / track.ds)) : c.i; return q ? { x: track.x[i], y: track.y[i] + track.up(i, 0) + .55, z: track.z[i], th: track.th[i] } : { x: c.x, y: c.y + .55, z: c.z, th: c.th }; });
  for (let k = 0; k < HELI.length && least; k++) { let n = 0; for (const p of P) { const a = heli(p, p.th, k, ground); if (solid.room(a.x, a.y, a.z, 1.5) < 1.5 || solid.see(p.x, p.y + .4, p.z, a.x, a.y, a.z) < 1) n++; } if (n < least) { least = n; best = k; } } return { k: best, blind: least / 8 };
}

// Which camera films a scene from its first to its last picture: the one that was planned, if it sees the car on nearly all of the way there (P: nine places, the first and the last
// included), or else another one; never the kind that has just been on. In a film no camera gives up half way, or the picture would jump every few seconds.
export function filmCam(want, was, P, solid, spots, ground, dark = false) {
  const kind = (k) => (typeof k === 'number' ? 'car' : k), rest = ['tv', 'heli', 'front', 0, 'side', 3].filter((k) => k !== want);
  for (const cam of dark ? [0, 3] : [want, ...rest]) {
    if (cam === was || kind(cam) !== 'car' && kind(cam) === kind(was)) continue; if (typeof cam === 'number' || cam === 'front' || cam === 'side') return { cam };
    if (cam === 'tv') { const fixed = spots.over(P); if (fixed && fixed.blind < .3) return { cam, fixed }; continue; }
    let air = 0, least = 9; for (let k = 0; k < HELI.length && least; k++) { let n = 0; for (const p of P) { const a = heli(p, p.th, k, ground); if (solid.room(a.x, a.y, a.z, 1.5) < 1.5 || solid.see(p.x, p.y + .9, p.z, a.x, a.y, a.z) < 1) n++; } if (n < least) { least = n; air = k; } } if (least < 3) return { cam, air };
  }
  return { cam: 0 };
}

// ---- cameras beside the road, as on television: one for every stretch, where it sees most of it
const CELL = 60;
export class Spots {
  // solid (solid.js): what really stands there, as it is drawn. Without it only houses and trees count, by their ground plans
  constructor(track, stand, raw, solid = null) { this.solid = solid; this.t = track; this.stand = stand; this.raw = raw; this.n = Math.max(3, Math.round(track.length / (track.free ? 150 : 210))); this.len = track.length / this.n; this.list = []; this.cells = null; }
  of(s) { return Math.max(0, Math.min(this.n - 1, Math.floor(s / this.len))); }
  index() {
    this.cells = new Map(); const put = (x, z, v) => { const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`, l = this.cells.get(k) ?? this.cells.set(k, []).get(k); if (!l.includes(v)) l.push(v); }, d = this.t.data;
    for (const b of d.buildings ?? []) for (let k = 2; k < b.length; k += 2) { const m = k + 2 < b.length ? k + 2 : 2, w = [b[k], b[k + 1], b[m], b[m + 1], b[0]], c = Math.ceil(Math.hypot(w[2] - w[0], w[3] - w[1]) / 30) || 1; for (let q = 0; q <= c; q++) put(w[0] + (w[2] - w[0]) * q / c, w[1] + (w[3] - w[1]) * q / c, w); }
    const T = d.trees ?? []; for (let k = 0; k < T.length; k += 2) put(T[k], T[k + 1], [T[k], T[k + 1]]);
  }
  // how much stands between the camera and a point on the road: 0 nothing, 1 hidden
  hidden(x, y, z, i) {
    const t = this.t, X = t.x[i], Y = t.y[i] + .8, Z = t.z[i], dx = X - x, dz = Z - z, l2 = dx * dx + dz * dz, seen = new Set(); let bad = 0; const c = Math.ceil(Math.sqrt(l2) / 25) + 1;
    for (let q = 0; q <= c; q++) { const f = q / c, px = x + dx * f, pz = z + dz * f; if (q && q < c && this.raw(px, pz) > y + (Y - y) * f + 1.5) return 1; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const k = `${Math.floor(px / CELL) + u},${Math.floor(pz / CELL) + v}`; if (seen.has(k)) continue; seen.add(k);
      for (const w of this.cells.get(k) ?? []) { if (w.length === 2) { const g = ((w[0] - x) * dx + (w[1] - z) * dz) / l2; if (g > .02 && g < .97 && Math.hypot(x + dx * g - w[0], z + dz * g - w[1]) < 1.8) bad += .35; continue; }
        const ex = w[2] - w[0], ez = w[3] - w[1], D = dx * ez - dz * ex; if (Math.abs(D) < 1e-9) continue; const g = ((w[0] - x) * ez - (w[1] - z) * ex) / D, h = ((w[0] - x) * dz - (w[1] - z) * dx) / D; if (g > 0 && g < 1 && h > 0 && h < 1) return 1; } if (bad >= 1) return 1; } }
    return bad;
  }
  // beside, above and further off, until one place sees all of its stretch: { x, y, z, i, blind: the share of the stretch it does not see }
  look(k) {
    const t = this.t, a = k * this.len, see = Array.from({ length: 9 }, (_, q) => t.at(Math.round((a + this.len * q / 8) / t.ds))), best = this.find(see.map((q) => [t.x[q], t.y[q] + t.up(q, 0) + .9, t.z[q]]), [.62, .42, .82, .5, .3].map((f) => t.at(Math.round((a + this.len * f) / t.ds))));
    if (best) return best; const i = see[4]; return { x: t.x[i], y: t.y[i] + 4, z: t.z[i], i, blind: 1 };
  }
  // one camera for all of a scene: P, the places the car comes past. Better not behind a net: from far off the camera zooms in, and its wires lie across the picture as broad bands
  over(P) { return this.find(P.map((p) => [p.x, p.y + .9, p.z]), [5, 3, 6, 4, 2].map((q) => P[q].i), true); }
  // the best place beside one of these points of the road, to see all of those places from
  find(see, along, open = false) {
    const t = this.t, tun = (i) => (t.data.tunnels ?? []).some(([p, q]) => i >= p - 2 && i <= q + 2); let best = null, score = 1e9;
    for (const [up, out] of [[2.2, 0], [5.5, 0], [4, 5], [9, 2], [13, 6], [7, -99]]) for (const i of along) for (const sd of [1, -1]) {
      const in_ = tun(i), wall = sd > 0 ? t.wl[i] : t.wr[i]; if (in_ && up > 3 || out < 0 && sd < 0) continue; const o = out < 0 ? 0 : sd * ((t.free ? Math.min(wall - .1, t.hw + (sd < 0 ? t.rx[i] : 0) + 5) : wall + (in_ ? -.7 : 1.6)) + out);
      const x = t.x[i] + t.nx[i] * o, z = t.z[i] + t.nz[i] * o, y = Math.max(t.y[i] + t.up(i, o), in_ ? -1e9 : this.stand(x, z)) + up; const room = this.solid.room(x, y, z, 3); if (room < .8) continue;
      let gone = 0; for (const q of see) if (this.solid.see(x, y, z, ...q) < 1) gone++; if (gone >= score) continue; let net = 0; if (open) for (const q of see) if (this.solid.see(x, y, z, ...q, 2) < 1) net++; const sum = gone + net * .25 + (up > 3 ? (3 - room) * .6 : Math.max(0, 1.5 - room)) + (Math.sign(t.kap[i]) === sd ? .3 : 0) + (up > 3 ? .4 : 0) + (out ? .5 : 0); if (sum < score) { score = sum; best = { x, y, z, i, blind: gone / 9 }; } if (score < 1) return best;
    }
    return best;
  }
  // fresh: the picture cuts to it now. On a long drive the land comes and goes, so a place chosen before is looked at again
  at(k, fresh = false) {
    if (this.solid) { const p = this.list[k]; if (p && !(fresh && p.sig !== this.solid.sig)) return p; this.solid.look(); return (this.list[k] = { ...this.look(k), sig: this.solid.sig }); } if (this.list[k]) return this.list[k]; if (!this.cells) this.index(); const t = this.t, a = k * this.len, tun = (i) => (t.data.tunnels ?? []).some(([p, q]) => i >= p - 2 && i <= q + 2), see = Array.from({ length: 9 }, (_, q) => t.at(Math.round((a + this.len * q / 8) / t.ds))); let best = null, score = 1e9;
    for (const f of [.62, .42, .82]) for (const sd of [1, -1]) for (const up of [2.2, 5.5]) { const i = t.at(Math.round((a + this.len * f) / t.ds)), in_ = tun(i), wall = sd > 0 ? t.wl[i] : t.wr[i], o = sd * (t.free ? Math.min(wall - .1, t.hw + (sd < 0 ? t.rx[i] : 0) + 5) : wall + (in_ ? -.7 : 1.6)); if (in_ && up > 3) continue;
      const x = t.x[i] + t.nx[i] * o, z = t.z[i] + t.nz[i] * o, y = Math.max(t.y[i] + t.up(i, o), in_ ? -1e9 : this.stand(x, z)) + up; let sum = up > 3 ? .5 : 0; for (const q of see) sum += this.hidden(x, y, z, q); sum += Math.sign(t.kap[i]) === sd ? .3 : 0; if (sum < score) { score = sum; best = { x, y, z, i }; } }
    return (this.list[k] = best);
  }
}
