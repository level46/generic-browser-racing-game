// The other people on a public road (d.traffic, tools/drive.py): cars, vans and lorries that keep to their lane, to the speed limit and
// to their distance, in both directions. Only what is near the player exists; the rest comes and goes out of sight. No three.js in here.
import { collide, glide, scrape, hold, thrown, tumble, stay } from './contact.js';
import { Driver } from './driver.js';
import { G, wrapAngle, shutsOf } from './track.js';
const TIDY = 6, SHY = .94;      // m/s² sideways in tight bends; how much of the bend speed where others come towards it: not to be carried over the middle
const WHOLE = .97;
export const LEVELS = { none: 0, light: .5, normal: 1, heavy: 1.9 };
const AHEAD = 950, BEHIND = 420, GAP = { road: 330, dual: 150, town: 190 };      // metres that are watched; metres between two vehicles in one direction
// kind: length and width by halves, kilograms, top speed (km/h), pulling away (m/s²), share of all
// bike: two wheels, and somebody on it who can come off
export const KINDS = { car: { half: [2.1, .88], mass: 1350, top: 170, a: 1.7, share: .72 }, moto: { half: [1.05, .36], mass: 240, top: 150, a: 2.2, share: .04, bike: true }, moped: { half: [.92, .34], mass: 160, top: 60, a: 1.1, share: .02, bike: true }, van: { half: [2.95, 1], mass: 2300, top: 135, a: 1.2, share: .1 }, lorry: { half: [8.1, 1.25], mass: 26000, top: 85, a: .55, share: .1 }, bus: { half: [6, 1.25], mass: 13000, top: 90, a: .7, share: .02 } };
// who drives there: cars and lorries, motorcycles among them, or nobody but light blue mopeds. What riders do who were knocked off: get up again or stay down
export const MIXES = ['cars', 'mixed', 'moped'], RIDERS = ['up', 'stay'];
export const LANE = 1.9; const WIDTH = 3.8, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Whoever comes the other way does not use my ramps. They cut the route into parts (home), each a road or a motorway of its own, and where I leave a
// part they go on along the ribbons of the map (d.ribbons), out of sight. Each way out: where it begins, its points and lengths, and by how much its
// middle lies to the left of mine there.
class Ways {
  constructor(t) {
    this.t = t; const E = t.data.ends, R = t.data.ribbons, D = t.w + 5, n = t.n, line = (i, o, r, turn) => { const x0 = t.x[i] + t.nx[i] * o, z0 = t.z[i] + t.nz[i] * o, L = [[x0, t.y[i], z0]]; if (r) { let P = r.x.map((x, k) => [x, r.y[k], r.z[k]]); if (turn) P.reverse(); let k = 0; for (let q = 0; q < Math.min(12, P.length); q++) if (Math.hypot(P[q][0] - x0, P[q][2] - z0) < Math.hypot(P[k][0] - x0, P[k][2] - z0)) k = q; while (k < P.length && Math.hypot(P[k][0] - x0, P[k][2] - z0) < 5) k++; L.push(...P.slice(k)); } const s = [0]; for (let q = 1; q < L.length; q++) s.push(s[q - 1] + Math.hypot(L[q][0] - L[q - 1][0], L[q][2] - L[q - 1][2])); return { P: L, s, long: s.at(-1), o }; };
    // each part: the samples from lo to hi, and the line beyond it towards the start (down) or the finish (up); big: a motorway
    this.home = [{ lo: 0, hi: n - 1, big: false }]; for (const e of E) { const last = this.home.at(-1), ring = e.ring; if (e.r < e.a) { if (!ring) { last.hi = e.r; last.up = line(e.r, 0, R[e.way]); } this.home.push({ lo: e.a, hi: n - 1, big: true, down: line(e.a, D, R[e.stub], true) }); } else { last.hi = e.a - 1; last.big = true; last.up = line(e.a - 1, D, R[e.stub]); if (!ring) this.home.push({ lo: e.r, hi: n - 1, big: false, down: line(e.r, 0, R[e.way]) }); } }
  }
  part(i) { const H = this.home; let a = 0, b = H.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (H[m].lo <= i) a = m; else b = m - 1; } return a; }
  // which part s belongs to, seen from someone at c: null where nobody comes the other way. On a ramp one sees the motorway
  at(s, c) { const d = this.t.ds, H = this.home; let me = this.part(c / d); if (c >= H[me].hi * d && H[me + 1] && (H[me + 1].big || !H[me].big)) me++; for (const h of [me, me - 1, me + 1]) { const q = H[h]; if (q && s >= q.lo * d - (h === me && q.down ? q.down.long - 5 : 0) && s <= q.hi * d + (h === me && q.up ? q.up.long - 5 : 0)) return h; } return null; }
  ramp(i) { return i > this.home[this.part(i)].hi; }
  over(v) { const q = this.home[v.home], d = this.t.ds; return v.s < q.lo * d && q.down ? [q.down, q.lo * d - v.s] : v.s > q.hi * d && q.up ? [q.up, v.s - q.hi * d] : null; }
}

// A lap through a town (tracks.js: inTown) has no signs in its data: 50 where houses stand along it, 80 out between the villages.
export function townLimit(t) {
  const n = t.n, C = new Map(), key = (x, z) => `${Math.floor(x / 50)},${Math.floor(z / 50)}`, hits = new Float64Array(n), R = Math.round(120 / t.ds); for (const b of t.data.buildings ?? []) { const k = key(b[2], b[3]); C.set(k, (C.get(k) ?? 0) + 1); }
  for (let i = 0; i < n; i++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) hits[i] += C.get(key(t.x[i] + a * 50, t.z[i] + b * 50)) ?? 0;
  let sum = 0; for (let q = -R; q <= R; q++) sum += hits[t.at(q)]; const v = new Float32Array(n); for (let i = 0; i < n; i++) { v[i] = sum / (2 * R + 1) < 1.5 ? 80 : 50; sum += hits[t.at(i + R + 1)] - hits[t.at(i - R)]; } return v;
}

// On a closed lap (lap: its length, 0 on a road with two ends) the places of all vehicles are counted on past the line, so that they always lie around the
// first player's (me): whoever is 50 m ahead of them has a place 50 m further on, whether the line is in between or not.
export class Traffic {
  constructor(track, level = 'normal', rng = Math.random, { mix = 'mixed', riders = 'up' } = {}) {
    Object.assign(this, { t: track, rng, mix, riders, much: LEVELS[level] ?? 1, list: [], tick: 0, no: 0, lap: track.open ? 0 : track.length, me: 0 }); const t = track, n = t.n; this.span = t.span ?? new Uint8Array(n); if (this.lap) this.signs = townLimit(t); const lim = this.limit;
    this.ways = t.data.ends?.length ? new Ways(t) : null;
    // how fast people drive at every place, each way: the limit, slower in bends, braking in time
    const base = Float64Array.from({ length: n }, (_, i) => { let k = 0; for (let q = -2; q <= 2; q++) k = Math.max(k, Math.abs(t.kap[t.at(i + q)])); return Math.min(lim[i] / 3.6, Math.sqrt(2.3 / Math.max(1e-5, k))); });
    this.flow = [base.slice(), base.slice()]; const [f, b] = this.flow; for (let i = n - 2; i >= 0; i--) f[i] = Math.min(f[i], Math.sqrt(f[i + 1] ** 2 + 2.4 * t.ds)); for (let i = 1; i < n; i++) b[i] = Math.min(b[i], Math.sqrt(b[i - 1] ** 2 + 2.4 * t.ds));
    if (this.lap) { for (let i = 2 * n; i-- > 0;) f[i % n] = Math.min(f[i % n], Math.sqrt(f[(i + 1) % n] ** 2 + 2.4 * t.ds)); for (let i = 1; i < 2 * n; i++) b[i % n] = Math.min(b[i % n], Math.sqrt(b[(i - 1) % n] ** 2 + 2.4 * t.ds)); }
  }
  get limit() { return this.signs ?? this.t.limit; }
  // the line of whoever keeps to the right-hand lane, all along the road
  mine(i) { const t = this.t; return t.twin[i] > t.w + 2 ? t.line[i] : this.lane(i, 1); }
  // a place on the lap as the one closest to the first player's
  nearby(s) { return this.lap ? s - this.lap * Math.round((s - this.me) / this.lap) : s; }
  // How fast the autopilot goes at every place: all the car can do (pace: Track.profile), where nothing holds it back more than that, so that the
  // throttle stays open; in tight bends no faster than it keeps to its own lane. rules: 'free' no limits; 'fast' the limits, and flat out on
  // motorways without one; 'law' 130 there. Braking in time for all of it.
  // whole: the ideal line over the whole road (ideal.js), which takes tight bends faster, as it cuts them
  course(pace, rules, whole = false) {
    const t = this.t, n = t.n, p = pace.v, top = p.reduce((a, b) => Math.max(a, b), 0), v = Float64Array.from({ length: n }, (_, i) => { let k = 0; for (let q = -2; q <= 2; q++) k = Math.max(k, Math.abs(t.kap[t.at(i + q)])); const open = p[i] > top * .97 || p[Math.min(n - 1, i + 3)] > p[i] + .01; return Math.min(p[i] * (open ? 1.12 : t.twin[i] > t.w + 2 ? 1 : whole ? WHOLE : SHY), k > (whole ? 1 / 90 : 1 / 900) ? Math.sqrt((whole ? 9 : TIDY) / k) : 400, rules === 'free' || rules === 'fast' && t.fast[i] ? 400 : this.limit[i] / 3.6); });
    for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.max(p[i], v[i + 1]), Math.sqrt(v[i + 1] ** 2 + 12 * t.ds)); if (this.lap) for (let i = 2 * n; i-- > 0;) v[i % n] = Math.min(v[i % n], Math.sqrt(v[(i + 1) % n] ** 2 + 12 * t.ds)); return { v, top };
  }
  // how many lanes there are one way; the lane a vehicle belongs in: 0 the right one, the last one for overtaking (only where the carriageways are separate).
  // Lanes come and go on the right: whoever drives there keeps its place (think: v.n) and moves over when there is room.
  lanes(i, dir) { const t = this.t; return t.twin[i] <= t.w + 2 ? 1 : 2 + Math.floor(((dir > 0 ? t.rx : t.tx)[i] + .3) / WIDTH); }
  lane(i, dir, k = 0) { const w = this.t.twin[i]; if (!w) { const o = LANE + this.edge[this.t.at(i)]; return dir > 0 ? (k ? LANE : -o) : o; } const L = this.lanes(i, dir), o = L > 1 ? Math.max(0, L - 1 - k) * WIDTH - LANE : LANE; return dir > 0 ? -o : w + o; }      // o: how far to the outside of the middle
  // in tight bends everybody keeps further to the edge
  get edge() { if (this.far) return this.far; const t = this.t, n = t.n, e = this.far = new Float32Array(n), w = Math.round(12 / t.ds); for (let i = 0; i < n; i++) if (Math.abs(t.kap[i]) > 1 / 45) for (let q = -2 * w; q <= 2 * w; q++) { const j = t.at(i + q); e[j] = Math.max(e[j], .5 * Math.min(1, 2 - Math.abs(q) / w)); } return e; }
  // what comes next; big: a motorway, too fast for a moped among others
  sort(big) { const r = this.rng(); if (this.mix === 'moped') return 'moped'; let kind = 'car', sum = 0; for (const k in KINDS) { sum += KINDS[k].share; if (r < sum) { kind = k; break; } } if (this.lap && kind === 'lorry') kind = 'van';      // the corners of old towns are too tight for them
    return !KINDS[kind].bike ? kind : this.mix === 'cars' ? 'car' : big ? 'moto' : kind; }
  add(s, dir, over = {}) {
    const t = this.t, kind = over.kind ?? this.sort(t.twin[t.at(Math.floor(s / t.ds))] > t.w + 2), K = KINDS[kind], home = dir < 0 && this.ways ? over.home ?? this.ways.at(s, s) ?? undefined : undefined, i = this.spot({ home }, Math.floor(s / t.ds)), off = this.lane(i, dir);
    const v = { no: this.no++, kind, look: Math.floor(this.rng() * 1e6), dir, s, k: 0, off, want: off, u: 0, v: 0, r: 0, a: 0, x: 0, y: 0, z: 0, th: 0, own: clamp(1 + (this.rng() - .45) * .22, .86, 1.16), spec: { half: K.half, mass: K.mass }, Iz: K.mass * K.half[0] ** 2 * .45, K, hit: 0, down: 0, wheel: 0, still: 0, loose: false, brake: false, harm() {}, ...over, home };
    if (kind === 'car' && this.lanes(i, dir) > 2 && this.rng() < .4) { v.k = 1; v.off = v.want = this.lane(i, dir, 1); } v.u = this.speed(v) * .97; this.list.push(v); this.place(v); return v;
  }
  // the sample it belongs to: whoever is out on one of the ways beyond a junction counts as standing at the junction
  spot(v, i) { i = this.t.at(i); const h = v.home === undefined || !this.ways ? null : this.ways.home[v.home]; return h ? clamp(i, h.lo, h.hi) : i; }
  // pace: the autopilot
  speed(v) { const i = this.spot(v, Math.round(v.s / this.t.ds)); if (v.pace) return v.pace[i]; return Math.min(this.flow[v.dir > 0 ? 0 : 1][i] * v.own, v.K.top / 3.6); }
  place(v) {
    const e = v.home === undefined || !this.ways ? null : this.ways.over(v); v.out = !!e; if (e) { const [L, d] = e, up = L === this.ways.home[v.home].up, side = v.off - L.o; let k = 0; while (k + 2 < L.s.length && L.s[k + 1] < d) k++; const a = L.P[k], b = L.P[k + 1] ?? a, f = clamp((d - L.s[k]) / Math.max(.01, (L.s[k + 1] ?? 1) - L.s[k]), 0, 1), th = Math.atan2(b[2] - a[2], b[0] - a[0]) + (up ? 0 : Math.PI); v.i = this.spot(v, Math.floor(v.s / this.t.ds)); v.x = a[0] + (b[0] - a[0]) * f + Math.sin(th) * side; v.z = a[2] + (b[2] - a[2]) * f - Math.cos(th) * side; v.y = a[1] + (b[1] - a[1]) * f; const to = th + Math.PI; v.th = v.placed ? v.th + wrapAngle(to - v.th) * .12 : to; v.placed = true; v.slope = 0; return; }
    v.placed = true; const t = this.t, f = v.s / t.ds, i = t.at(Math.floor(f)), j = t.at(i + 1), a = clamp(f - (this.lap ? Math.floor(f) : i), 0, 1), nx = t.nx[i] * (1 - a) + t.nx[j] * a, nz = t.nz[i] * (1 - a) + t.nz[j] * a; v.i = i; v.x = t.x[i] * (1 - a) + t.x[j] * a + nx * v.off; v.z = t.z[i] * (1 - a) + t.z[j] * a + nz * v.off; v.y = t.y[i] * (1 - a) + t.y[j] * a; v.th = t.th[i] + wrapAngle(t.th[j] - t.th[i]) * a + (v.dir > 0 ? 0 : Math.PI) + (v.lean ?? 0); v.slope = t.slope[i] * v.dir;
  }
  // new ones where nobody sees them come, so many that the road is as busy as it should be
  fill(c, first = false) {
    const t = this.t, lap = this.lap, s0 = lap ? c.s - BEHIND : Math.max(20, c.s - BEHIND), s1 = lap ? c.s + AHEAD : Math.min(t.length - 20, c.s + AHEAD), dual = t.twin[c.i] > 0, gap = (dual ? GAP.dual / Math.min(1.5, Math.max(1, this.lanes(c.i, 1) / 2)) : lap ? GAP.town : GAP.road) / this.much; if (s1 - s0 < 200) return;
    for (const dir of [1, -1]) {
      const own = this.list.filter((v) => v.dir === dir), want = Math.round((s1 - s0) / gap); if (own.length >= want) continue; const home = (s) => (dir < 0 && this.ways ? this.ways.at(s, c.s) : undefined), free = (s) => home(s) !== null && (lap || s > 25 && s < t.length - 25) && !own.some((v) => Math.abs(v.s - s) < 34 + v.K.half[0] * 2);
      if (first) { for (let k = own.length; k < want; k++) { const s = s0 + this.rng() * (s1 - s0); if (free(s) && (Math.abs(s - c.s) > 45)) own.push(this.add(s, dir, { home: home(s) })); } continue; }
      if (this.rng() > .35) continue;      // not one like the other
      const flow = this.flow[dir > 0 ? 0 : 1][c.i], front = dir < 0 || c.u > flow * .97 || !lap && s0 < 60, s = front ? s1 - this.rng() * 30 : s0 + this.rng() * 30; if (free(s) && Math.abs(s - c.s) > BEHIND * .6) this.add(s, dir, { home: home(s) });
    }
  }
  step(dt, players) {
    const c = players[0], t = this.t, tick = this.tick++; this.me = c.s; let near = players; if (this.lap) { for (const v of this.list) { v.s = this.nearby(v.s); if (v.man) v.man.s = this.nearby(v.man.s); } near = players.map((p) => { const s = this.nearby(p.s); return s === p.s ? p : Object.assign(Object.create(p), { s }); }); } if (!tick) this.fill(c, true); if (tick % 60 === 0) { this.list = this.list.filter((v) => { const d = v.s - c.s; return d > -BEHIND - 60 && d < AHEAD + 60 && (this.lap || v.s > 15 && v.s < t.length - 15) && !(v.wreck && Math.abs(d) > 260) && !this.gone(v); }); this.fill(c); }
    if (tick % 8 === 0) for (const v of this.list) if (!v.loose) this.think(v, dt * 8, near);
    for (const v of this.list) {
      if (v.loose) { this.slide(v, dt); continue; } v.u = Math.max(0, v.u + v.a * dt); v.s += v.u * v.dir * dt; v.wheel += v.u * dt; const w = v.dodge === undefined ? Math.min(.9, .12 + v.u * .06) * dt : Math.min(1.2, Math.max(.19, .28 * v.u)) * dt, d = v.want - v.off; v.off += clamp(d, -w * 1.6, w * 1.6); v.lean = (v.lean ?? 0) * Math.exp(-dt * 1.2); this.place(v);
    }
    return this.contacts(players, dt);
  }
  // Everybody who touches somebody: the players all others, and whoever was knocked out of their lane the rest of the traffic too. Answers with the hardest knock for a player.
  contacts(players, dt) {
    const L = this.list, t = this.t; let most = 0; for (const p of players) for (const v of L) {
      const y = p.y; p.y = p.Y ?? t.y[p.i]; if (v.man) this.nudge(p, v.man, dt); const h = this.meet(p, v); p.y = y; if (h > .8) p.bumped = Math.max(p.bumped || 0, h); most = Math.max(most, h); }
    for (let a = 0; a < L.length; a++) { const v = L[a]; if (!v.loose || v.out) continue; for (let b = 0; b < L.length; b++) { const w = L[b]; if (w === v || w.out || w.loose && b < a || Math.abs(w.x - v.x) + Math.abs(w.z - v.z) > 26) continue; this.meet(w, v); } }
    for (const p of players) if (p.aimed && !--p.aimed) p.aim = undefined; return most;
  }
  // p, a player or another vehicle, and v. Whoever drives by rule stays in their lane when it was only a touch
  meet(p, v) {
    const was = [p, v].map((q) => [q.x, q.z, q.u, q.v, q.r]), h = collide(p, v); if (!h && p.x === was[0][0] && p.z === was[0][1]) return 0; const free = [p, v].map((q) => !q.K || q.loose);
    if (h > .8) { [p, v].forEach((q, k) => { if (q.K) this.hit(q, h, was[k]); }); return h; }
    [[p, v], [v, p]].forEach(([q, o], k) => { if (free[k]) return; const dx = q.x - was[k][0], dz = q.z - was[k][1]; [q.x, q.z, q.u, q.v, q.r] = was[k]; if (free[1 - k]) { o.x -= dx; o.z -= dz; } }); return h;
  }
  hit(v, h, was) {
    v.loose = true; v.still = 0; v.dodge = undefined; if (!v.K.bike || v.lies || h < 1.2) return; const c = Math.cos(v.th), s = Math.sin(v.th), X = v.u * c - v.v * s, Z = v.u * s + v.v * c; v.lies = true; v.side = Math.abs(v.v) > .3 ? Math.sign(v.v) : v.no % 2 ? 1 : -1; v.r = clamp(v.r + v.side * .8, -4, 4);
    // the rider gets a part of the blow only, and flies on where the machine is held back
    v.man = thrown(v, [X * .6 + (was[2] * c - was[3] * s) * .4, Z * .6 + (was[2] * s + was[3] * c) * .4]); Object.assign(v.man, { i: v.i, s: v.s, off: v.off });
  }
  // nobody is run over: whoever lies there rolls aside
  nudge(p, m, dt) { if (Math.abs(p.y - m.y) > 2.5) return; const c = Math.cos(p.th), s = Math.sin(p.th), dx = m.x - p.x, dz = m.z - p.z, f = dx * c + dz * s, w = -dx * s + dz * c, [hl, hw] = p.spec.half; if (Math.abs(f) > hl + .9 || Math.abs(w) > hw + .6) return; const to = (w < 0 ? -1 : 1) * Math.min(hw + .6 - Math.abs(w), 9 * dt); m.x -= s * to; m.z += c * to; }
  gone(v) { const e = v.out && this.ways.over(v); return e && e[1] > e[0].long - 2; }
  // where nobody overtakes over the oncoming lane: in towns and villages, at junctions, in bends one cannot see round
  get keep() { if (this.kept) return this.kept; const t = this.t, d = t.data, n = t.n, k = this.kept = new Uint8Array(n).fill(this.lap ? 1 : 0), m = (x) => Math.round(x / t.ds), fill = (a, b) => k.fill(1, Math.max(0, a), Math.max(0, b)); for (const [a, b] of d.towns ?? []) fill(a - m(60), b); for (const e of [...d.ends ?? [], ...d.forks ?? []]) fill(Math.min(e.r, e.a) - m(150), Math.max(e.r, e.a) + m(150)); for (const q of shutsOf(d)) fill(Math.min(...q) - m(100), Math.max(...q) + m(150)); for (let i = 0; i < n; i++) if (Math.abs(t.kap[i]) > 1 / 180) fill(i - m(80), i + m(15)); return k; }
  // how close it drives up before it moves over: the faster it comes, the sooner
  pull(v, slow, road) { const dv = Math.max(0, v.u - slow); return road ? 6 + v.u * .3 + dv * 1.8 : 6 + v.u * .5 + dv * 2.2; }
  // Where the route turns left off a road that goes on: whoever comes the other way goes first. Metres to the place to wait at, or null for a free way.
  get turns() { return this.left ??= (this.t.data.ends ?? []).filter((e) => !e.ring && e.r < e.a).map((e) => e.r).filter((r) => { const t = this.t; return r > 40 && wrapAngle(t.th[t.at(r + 12)] - t.th[r - 12]) < -.9; }); }
  yields(v) {
    if (v.dir < 0) return null; for (const r of this.turns) { const g = r * this.t.ds - 19, d = g - v.s - v.K.half[0]; if (d < -1.5 || d > 70) continue; const far = d + 30 + v.K.half[0] * 2, mine = (Math.sqrt(v.u ** 2 + 4 * far) - v.u) / 2 + 1.5; if (this.list.some((o) => o.dir < 0 && !o.loose && !o.wreck && o.s > g - 4 - o.K.half[0] && (o.s - g - 24 - o.K.half[0]) / Math.max(6, o.u) < mine)) return Math.max(.1, d + 2.6); } return null;
  }
  // knocked off the road and on the way back to it: at a walking pace, and not along the outside of the rail of a bridge
  back(v) { const t = this.t, i = v.i, T = t.twin[i], over = v.dir > 0 ? -v.off - t.hw - t.rx[i] : T ? v.off - T - t.hw - t.tx[i] : v.off - t.hw; if (over < -v.K.half[1]) { v.back = false; return 1e9; } for (let k = 0; k < 12; k++) if (this.span[t.at(i + k * v.dir)]) return .3; return 3; }
  // Round someone who lies there: the way over is as steep as a car can steer; whoever stands too close for that creeps
  // Over there somebody comes (d metres away) while I want past on their side: who waits? Not whoever is past half of it already, and of two that stand the one who came later
  lets(v, o, d, near) { if (v.dodge !== undefined && near < 5 && d > 6) return false; return !(Math.abs(o.u) < .5 && d > near + 9 && (!o.K || !(o.patience > 0) || o.no > v.no)); }
  creep(near, side) { const d = Math.abs(side); return d < .35 || near > d / .45 ? 1e9 : Math.max(.2, .3 * near / d); }
  think(v, dt, players) {
    const t = this.t, i = v.i, dual = t.twin[i] > t.w + 2, mine = v.dir, list = this.list; let lead = 1e9, slow = 0, near = 1e9, ahead = null; v.pass = 1e9; const k0 = v.k, L = dual ? this.lanes(i, mine) : 1; if (dual) v.k = clamp(v.k + L - (v.n ?? L), 0, L - 1); v.n = Math.max(2, L); const lane = this.lane(i, mine, v.k);
    const look = (s, off, half, u, player, wide = 0) => { const d = (s - v.s) * mine - half - v.K.half[0]; if (d < -3 || d > (v.pace ? 480 : 160)) return; if (v.k && !player && Math.abs(off - lane) > 1.7) {      // out already, or on the way: no reason to brake
        if (!v.pace) { if (d > 3 + Math.max(0, v.u - u) * 1.5) return; } else if (d > 1.2) { const side = 2.4 - Math.abs(off - v.off); if (side > 0) v.pass = Math.min(v.pass, u + (d - 1.2) * 1.8 / side); return; } }      // the autopilot: only no faster than to be past its side when it gets there
      if (Math.abs(off - v.off) > (player ? 2 : Math.max(2.2, wide)) && Math.abs(off - (v.pace && v.dodge === undefined ? lane : v.want)) > Math.max(1.7, wide)) return; if (d < lead) { lead = Math.max(.1, d); slow = u; } };
    const goes = (p) => p.lets && !dual && mine < 0 && Math.abs(p.s - v.s) > 2.2 * (Math.abs(p.u) + v.u);      // the autopilot on the ideal line: it will be back in its lane in time
    const lying = this.round(v, lane, dual, players, dt); v.dodge = lying && lying[1] !== null ? lying[1] : undefined; for (const o of list) if (o !== v && !o.lies && (o.dir === mine || o.loose || o.wreck)) { const was = lead; look(o.s, L > 1 && !o.loose && !o.wreck && Math.abs(o.want - v.want) < 1.7 ? o.want : o.off, o.K.half[0], o.loose ? 0 : o.dir === mine ? o.u : 0, false, o.loose || o.wreck ? Math.abs(Math.sin(o.th - v.th)) * o.K.half[0] + v.K.half[1] + .3 : 0); if (lead < was) ahead = o; } if (lying && lying[1] === null && lying[0] > -1 && lying[0] - 13 < lead) { lead = Math.max(.1, lying[0] - 13); slow = 0; } for (const p of players) { const u = p.u * Math.cos(p.th - t.th[p.i]) * mine; if (!goes(p)) look(p.s, p.off, p.spec.half[0], u, true); near = Math.min(near, u < -3 && !goes(p) ? Math.abs(p.s - v.s) : 1e9); }
    const wait = this.turns.length ? this.yields(v) : null; if (wait !== null && wait < lead) { lead = wait; slow = 0; }
    const shut = L > 2 && v.k < L - Math.max(2, this.lanes(t.at(i + mine * Math.round((60 + v.u * 9) / t.ds)), mine)), over = shut && this.free(v, v.k + 1, players, 5); if (shut && !over) { const m = this.beside(v, players); if (m && m[0] < lead) [lead, slow] = m; }      // my lane ends: to the left, or in behind whoever is beside me
    const last = dual && v.k > 0 && this.ends(v, 9); if (last && !this.free(v, v.k - 1, players, 5)) { const m = this.file(v); if (m && m[0] < lead) [lead, slow] = m; }      // the carriageways come together: file in on the right, behind whoever is there
    const V = Math.max(v.back ? .3 : v.dodge !== undefined ? .2 : 3, Math.min(v.back ? this.back(v) : 1e9, v.dodge === undefined ? 1e9 : this.creep(lying[0], v.dodge - v.off), this.speed(v), v.pace && v.k && !dual ? v.most ?? 1e9 : 1e9, v.dodge === undefined ? 1e9 : Math.sqrt(30 + 5 * Math.max(0, lying[0] - 8)))), K = v.K, T = v.pace ? dual ? .9 : .65 : 1.35, dv = v.u - slow, gap = 2.6 + Math.max(0, v.u * T + v.u * dv / (2 * Math.sqrt(K.a * (v.pace ? 4.5 : 2.4)))); let a = K.a * (1 - (v.u / V) ** 4);
    // somebody slower, and room to pass: drive up to it as if it were not there, and move over only when close
    const pull = this.pull(v, slow, !dual), there = L < 3 || Math.abs(v.off - lane) < 1, pass = dual && v.k < L - 1 && there && slow < V * .93 && K.top > 100 && lead < 1e8 && !this.ends(v, 20) && this.free(v, v.k + 1, players); if (!dual) v.k = v.pace ? this.past(v) : 0; const calm = lead > pull && (pass || !dual && v.plan && !v.k);
    v.clear = lead >= 1e8 || calm; if (lead < 1e8 && !calm) a -= K.a * (gap / lead) ** 2;
    // the autopilot in the left lane, somebody slower far ahead in it: brake as much as the distance asks for (half as much again), and let the distance grow bit by bit
    if (v.pace && dual && v.k && ahead?.dir === mine && !ahead.brake && slow === ahead.u && lead > 6 + v.u * .4) a = Math.max(a, -.25 - .75 * Math.max(0, dv) ** 2 / (lead - 5)); v.a = clamp(a, -7.5, K.a); v.brake = v.a < -.7 || v.u < .3;
    // two lanes or more one way: past whoever is slower, and back to the right again
    if (dual) v.goal = null; if (dual) { if (over && there || pass && lead <= pull * 1.05) v.k++; else if (v.k && there && !this.shuts(v, v.k - 1) && this.free(v, v.k - 1, players, last ? 5 : 14 + v.u * .7) && (this.ends(v, 14) || !this.slower(v, V))) v.k--; }
    let to = this.lane(i, mine, v.k); if (!dual && near < 200) { const p = players.find((q) => Math.abs(q.off - lane) < 1.7 && (q.s - v.s) * mine > 0 && (q.s - v.s) * mine < 200); if (p) to += (mine > 0 ? -1 : 1) * 1.35; }      // someone comes towards me on my side: brake, and as far over as there is room
    v.want = v.dodge !== undefined && lying[0] < 12 + v.u * 2.5 ? v.dodge : to; if (v.pace && v.k > k0 && !v.drop && v.a < 0 && ahead && slow === ahead.u && lead > 4 && Math.abs(ahead.off - this.lane(i, mine, v.k)) > 1.7) { v.a = Math.max(v.a, K.a * (1 - (v.u / V) ** 4)); v.clear = true; v.brake = false; }      // the moment it pulls out: the one it is about to pass no longer counts
    if (!dual && v.k && v.drop) { v.a = -7; v.brake = true; }
  }
  // On a country road past whoever is slower, over the oncoming lane: only if I am back before anyone comes, those included who are not there yet.
  // drop: something came up after all, so brake and go back behind.
  past(v) {
    const list = this.list, W = this.ways, d = this.t.ds, home = W?.at(v.s, v.s); v.drop = v.plan = false; v.most = 1e9; if (home === null) return 0; if (v.k && !v.goal) return this.free(v, 0, [], 7) ? 0 : 1; const by = v.k ? v.s - v.goal.s - v.goal.K.half[0] - v.K.half[0] : 0;
    const tight = v.k && list.some((o) => o.dir < 0 && !o.out && o.s > v.s && o.s - v.s < 5 * (v.u + o.u)); if (v.k && (by > (tight ? 2.2 : 5) || !list.includes(v.goal)) && !list.some((o) => { const q = o.s - v.s, H = o.K.half[0] + v.K.half[0]; return o.dir > 0 && !o.out && o.off < 0 && q > -H - 4 && q < H + 6; })) { v.goal = null; return 0; }
    const front = list.filter((o) => o.dir > 0 && o.s - v.s > -o.K.half[0] - v.K.half[0] - 9).sort((a, b) => a.s - b.s); if (!front.length) return 0; const first = front[0], gap = first.s - v.s - first.K.half[0] - v.K.half[0]; if (!v.k && (gap > 25 + v.u * 2.5 || gap < 4 || first.loose || first.wreck)) return 0;
    let last = v.k ? v.goal : first; for (const o of v.k ? [] : front.slice(1)) { if (o.s - last.s - o.K.half[0] - last.K.half[0] > 26 + last.u * 1.3 + v.K.half[0] * 2) break; last = o; }
    // the next one beyond them: no faster than to be able to go back in behind it
    const next = front.find((o) => o.s > last.s), calm = (q) => next ? Math.sqrt(next.u ** 2 + 10 * Math.max(0, next.s - q - next.K.half[0] - v.K.half[0] - 12)) : 1e9; if (v.k) v.most = calm(v.s);
    let u = v.u, x = 0, T = v.k ? 0 : 1.2, V = calm(last.s + 14); for (let q = 0; q <= 360; q += 15) V = Math.min(V, this.speed({ ...v, s: v.s + q })); // whoever has just come out of a bend or a village will soon be faster than now
    const soon = (o) => Math.max(o.u, this.speed({ ...o, s: o.s + 160 })); if (!v.k && V < soon(first) * 1.25 + 2) return 0; const lu = soon(last); x = u * T; const need = last.s - v.s + last.K.half[0] + v.K.half[0] + 9;
    while (x - lu * T < need && T < 16) { u = Math.min(V, u + v.K.grow * .25 * Math.max(.25, 1 - u * 3.6 / v.K.top)); x += u * .25; T += .25; }
    const clear = v.k ? 35 : 75, sees = x + 33 * T + clear; let ok = T < (v.k ? 16 : 13) && sees < AHEAD - 40; if (!v.k) for (let i = v.i, e = this.lap ? v.i + 5 + Math.round(x / d) : Math.min(this.t.n - 1, v.i + Math.round(x / d)); i < e && ok; i += 4) if (this.keep[this.t.at(i)]) ok = false; for (const o of list) if (o !== first && !o.out && (o.dir < 0 || o.loose || o.wreck) && o.s > v.s - 5 && o.s - v.s < x + o.u * T + clear) ok = false;
    if (W && (W.at(v.s + x + 60, v.s) !== home || W.ramp(v.i))) ok = false; if (ok) { if (!v.k && gap > this.pull(v, first.u, true)) { v.plan = true; return 0; } v.goal = last; v.most = calm(v.s); return 1; } if (v.k && by < (tight ? 0 : -4)) { v.drop = true; if (this.free(v, 0, [], 5)) { v.goal = null; return 0; } } return v.k;
  }
  // is lane k gone a little further on
  shuts(v, k) { const L = this.lanes(v.i, v.dir); return L > 2 && k < L - Math.max(2, this.lanes(this.t.at(v.i + v.dir * Math.round((90 + v.u * 13) / this.t.ds)), v.dir)); }
  // do the separate carriageways end within so many seconds
  ends(v, sec) { const t = this.t, i = v.i + v.dir * Math.round((80 + v.u * sec) / t.ds); return i < 0 || i >= t.n || this.lanes(i, v.dir) < 2; }
  // whoever is beside me or just ahead in the next lane to the left: [metres to keep behind, speed]
  beside(v, players) { const off = this.lane(v.i, v.dir, v.k + 1); let best = null; for (const o of [...this.list, ...players]) { if (o === v || o.out || Math.abs(o.off - off) > 1.7) continue; const half = o.spec.half[0] + v.K.half[0], d = (o.s - v.s) * v.dir, u = o.K ? (o.dir === v.dir ? o.u : -o.u) : o.u * Math.cos(o.th - this.t.th[o.i]) * v.dir; if (d < 0 || d > half + 14 + v.u * .5) continue; const g = Math.max(4, d - half); if (!best || g < best[0]) best = [g, Math.max(0, u)]; } return best; }
  // the one to file in behind in the next lane to the right: [metres to it, speed]
  file(v) { const off = this.lane(v.i, v.dir, v.k - 1); let best = null; for (const o of this.list) { if (o === v || o.out || o.dir !== v.dir || Math.abs(o.off - off) > 1.7) continue; const half = o.K.half[0] + v.K.half[0], d = (o.s - v.s) * v.dir; if (d < -half * .5 || d > 60 + v.u * 6) continue; const g = Math.max(4, d - half); if (!best || g < best[0]) best = [g, o.u]; } return best; }
  // someone slower still to be passed in the next lane to the right: then it is not worth going back in between
  slower(v, V) { const off = this.lane(v.i, v.dir, v.k - 1); return this.list.some((o) => { if (o === v || o.dir !== v.dir && !o.wreck && !o.loose || Math.abs(o.off - off) > 1.7 || o.k >= v.k) return false; const d = (o.s - v.s) * v.dir; return d > 0 && d < 12 + v.u * .8 + Math.max(0, V - o.u) * 5 && o.u < V * .93; }); }
  // is there room in that lane beside me, for me and for whoever comes up from behind (or moves into it from the other side: aim, where the autopilot is going)
  free(v, k, players, front = 16) { const off = this.lane(v.i, v.dir, k), many = this.lanes(v.i, v.dir) > 2; for (const o of [...this.list, ...players]) { if (o === v || o.out || Math.abs(o.off - off) > 1.7 && !(many && Math.abs((o.K ? o.want : o.aim ?? o.off) - off) < 1.7)) continue; const player = !o.K, d = (o.s - v.s) * v.dir, half = o.spec.half[0] + v.K.half[0], u = player ? o.u * Math.cos(o.th - this.t.th[o.i]) * v.dir : o.dir === v.dir ? o.u : -o.u; if (d > 0 ? d - half < front + Math.max(0, v.u - u) * 3 : -d - half < 9 + Math.max(0, u - v.u) * 3.5) return false; } return true; }
  // knocked out of its lane: it slides to a stop, waits, and drives on if it still stands near the road the right way round
  // whoever cannot go on rolls to the edge of the road, out of the way of the others
  aside(v, dt) {
    if (v.out || v.lies) return; const t = this.t, w = t.twin[v.i], to = v.dir > 0 ? -(t.hw + t.rx[v.i] + 1.7) : (w ? w + t.tx[v.i] : 0) + t.hw + 1.7, d = to - v.off, turn = wrapAngle(v.th - t.th[v.i] - (v.dir > 0 ? 0 : Math.PI)); if (Math.abs(d) < .1 || v.parked) return; v.off += clamp(d, -.9 * dt, .9 * dt); v.lean = turn * Math.exp(-dt * .5); v.s += v.dir * .5 * dt;
    const E = this.edges(v.i, v.off), room = Math.abs(Math.sin(v.lean)) * v.K.half[0] + Math.cos(v.lean) * v.K.half[1] + .1, off = clamp(v.off, E.hr ? -E.r + room : -1e9, E.hl ? E.l - room : 1e9); if (off !== v.off && Math.abs(v.lean) < .03) v.parked = true; v.off = off; this.place(v);
  }
  // how much room there is at a place on the road, seen from its middle, and whether a rail ends it (contact.js: hold): the one between the carriageways, those on bridges, walls
  edges(i, off) {
    const t = this.t, T = t.twin[i], rail = T > t.w + 3.4, hw = t.hw, E = { nx: t.nx[i], nz: t.nz[i], off, l: hw + 5, r: hw + 5 + t.rx[i], hl: false, hr: false }, span = this.span[i];
    if (T && off > T / 2) { E.r = rail ? -(hw + 2.7) : hw + 5; E.hr = rail; E.l = T + hw + t.tx[i] + (span ? .95 : 3); E.hl = !!span; return E; }
    if (span) { E.r = hw + t.rx[i] + .95; E.hr = true; } else if (t.hard?.[1][i]) { E.r = t.wr[i]; E.hr = true; }
    if (rail) { E.l = hw + 2.3; E.hl = true; } else if (T) E.l = T + hw + t.tx[i] + 3; else if (span) { E.l = hw + .95; E.hl = true; } else if (t.hard?.[0][i]) { E.l = t.wl[i]; E.hl = true; } return E;
  }
  // where it is now, once it no longer follows its lane
  where(q) { const t = this.t, l = t.locate(q.x, q.z, q.i); q.i = l.i; q.s = this.nearby(l.s); q.off = l.off; q.y = t.y[l.i]; return this.edges(l.i, l.off); }
  slide(v, dt) {
    if (v.man) { const m = v.man; if (m.t < m.last + .5 || m.vx || m.vz) { tumble(m, dt); if (!v.out) stay(m, this.where(m)); } else m.t += dt; } if (v.wreck && !(Math.hypot(v.u, v.v) > .25)) return this.aside(v, dt);
    v.parked = false; v.brake = true; if (v.lies) scrape(v, dt); else glide(v, dt, this.grip ?? .8); const fast = Math.hypot(v.u, v.v) > .25;
    if (!v.out) hold(v, this.where(v)); if (fast) { v.still = 0; return; } v.u = v.v = v.r = 0; if (v.out) { v.wreck = true; return; } if ((v.still += dt) < 3.5) return; this.onward(v);
  }
  // it stands: on it goes, or it stays where it is
  onward(v) {
    if (v.lies) { if (this.riders === 'stay' || v.man.t < v.man.last + 3) return; v.lies = false; v.man = null; } const t = this.t, turn = wrapAngle(v.th - t.th[v.i] - (v.dir > 0 ? 0 : Math.PI)), rail = t.twin[v.i], far = rail && (v.off > rail / 2) !== (v.dir < 0);
    if (!v.K.bike && Math.abs(turn) > .9 || far || Math.abs(v.off) > t.hw + 4 && !rail) { v.wreck = true; return; } v.lean = turn; v.loose = false; v.hit = 0; v.want = v.off; v.back = true;
  }
  // Someone lies on the road: past them at a walking pace, where there is room and nobody comes the other way; whoever has waited for a while (patience) uses the verge too. Answers with [metres to them, the place across the road or null: wait].
  round(v, lane, dual, players, dt) {
    let near = 1e9, a = 1e9, b = -1e9; const half = v.K.half, back = -half[0] * 2 - 2; for (const o of this.list) if (o.lies && !o.out) for (const q of o.man ? [o, o.man] : [o]) { const d = (q.s - v.s) * v.dir - half[0] - 1; if (d < back || d > 60 || Math.abs(q.off - lane) > half[1] + 1.1 && Math.abs(q.off - v.off) > half[1] + 1.1) continue; near = Math.min(near, d); a = Math.min(a, q.off); b = Math.max(b, q.off); } if (near > 1e8) return null;
    const t = this.t, i = v.i, T = dual && v.dir < 0 ? t.twin[i] : 0, soft = v.patience > 4 && !this.span[i] ? 2 : .6, hi = dual ? (v.dir > 0 ? t.hw : T + t.hw + t.tx[i] + soft) : t.hw + soft, lo = v.dir > 0 || !dual ? -t.hw - t.rx[i] - soft : T - t.hw, by = half[1] + 1.15; let best = null;
    for (const off of [b + by, a - by]) { if (off + half[1] > hi || off - half[1] < lo || best !== null && Math.abs(off - lane) > Math.abs(best - lane)) continue; const over = !dual && off * v.dir > -half[1] - .2; if ([...this.list, ...players].some((o) => { if (o === v || o.lies || o.out) return false; const d = (o.s - v.s) * v.dir; return Math.abs(o.off - off) < o.spec.half[1] + half[1] + .3 && d > (over ? -8 : -16) - half[0] && d < (over ? 110 : 9 + half[0]) && (!over || this.lets(v, o, d - half[0] - o.spec.half[0], near)); })) continue; best = off; } v.patience = best === null && v.u < 1 ? (v.patience ?? 0) + dt : best === null ? 0 : v.patience; return [near, best];
  }
}

// The autopilot in traffic: all the car can do up to what the rules allow (Traffic.course), in the right-hand lane, at a distance, and past whoever is
// slower, on country roads too if it is back before anyone comes.
export const RULES = ['law', 'fast', 'free'];
export class Chauffeur extends Driver {
  constructor(car, traffic, pace, rules = 'law') { super(car, { v: traffic.flow[0] }, 1); this.traffic = traffic; this.pace = pace; this.calm = 1; this.k = 0; this.me = { dir: 1, k: 0, K: { half: car.spec.half, a: 5, top: 400 }, spec: car.spec, own: 1 }; this.way = this.ours(); this.obey(rules); }
  // In the lane it aims along the lane, not beside the track's own line, which in a town is the racing line and wanders over the whole road. Where the directions have a
  // carriageway each, and in the open country with its turns, that line is the lane already.
  ours() { const T = this.traffic, t = T.t; return t.net ? undefined : (j) => T.mine(j); }
  // Along the ideal line, or (null) in the lane again. lines: { all, own }, each with its line and its pace (Race.lines). It drives over the whole road (all) as long as
  // nobody is about, and in good time before somebody comes it is back in its own lane (own), where it goes on using what room there is.
  lead(lines) {
    this.both = lines; const c = this.car; this.open = 0; this.wide = false; this.quiet = 0; if (!lines) this.way = this.ours(); else { const A = lines.all.line, O = lines.own.line; this.way = (j) => O[j] + this.open * (A[j] - O[j]); } this.lane = this.want = c.off - (this.way ?? ((j) => c.track.line[j]))(c.i); const had = this.rules; this.rules = null; this.obey(had);
  }
  // is somebody about, so that I belong in my lane? far: how much further to look, for whoever wants to leave it
  about(m, cars, far) {
    const T = this.traffic, t = T.t, dual = t.twin[m.i] > t.w + 2, u = m.u, H = m.K.half[0]; if (m.k || m.dodge !== undefined || m.goal || m.plan) return true;
    for (const o of cars) if (o !== this.car && Math.abs(T.nearby(o.s) - m.s) < 60 * far) return true;
    for (const o of T.list) {
      if (o.out || !o.dir && !o.loose && !o.wreck && !o.lies) continue; const d = o.s - m.s, h = H + o.K.half[0]; if (o.loose || o.wreck || o.lies) { if (d > -h - 5 && d < 200 * far) return true; continue; }
      const V = u + o.u; if (o.dir > 0 ? dual && (d > 0 ? d < h + (25 + u * 2.2 + Math.max(0, u - o.u) * 5) * far : -d < h + (8 + Math.max(0, o.u - u) * 5) * far) : !dual && d > -h - 3 && d < Math.max(75, V * 4) * far) {
        // in the middle of a fast bend it stays on its line until it is through, if there is time for that
        if (far === 1 && this.wide && o.dir < 0 && Math.abs(this.car.ay) > 6 && d > V * 3 + 30) continue; return true; }
    } return false;
  }
  obey(rules) { if (this.rules === rules) return; this.rules = rules; if (this.both) { const { all, own } = this.both, T = this.traffic, a = T.course(all.pace, rules, true); this.fast = a.v; this.slow = T.course(own.pace, rules).v; this.v = this.me.pace = this.wide ? this.fast : this.slow; this.me.K.top = a.top * 3.6; this.me.K.grow = clamp((this.car.spec.power ?? 90e3) / this.car.spec.mass / 22, 1.5, 6); return; } const { v, top } = this.traffic.course(this.pace, rules); this.v = this.me.pace = v; this.me.K.top = top * 3.6; this.me.K.grow = clamp((this.car.spec.power ?? 90e3) / this.car.spec.mass / 22, 1.5, 6); }
  // the whole road or my lane: how far the line has opened (open), 0 to 1
  judge(dt, cars) { const near = this.about(this.me, cars, this.wide ? 1 : 1.3); this.quiet = near ? 0 : this.quiet + dt; this.wide = !near && (this.wide || this.quiet > .4); this.open = clamp(this.open + (this.wide ? .45 : -.6) * dt, 0, 1); }
  // somebody else drives: it only looks along, so that the line drawn on the road knows when it may use all of it (Race.drawn)
  watch(dt, cars) { const c = this.car; Object.assign(this.me, { s: this.traffic.nearby(c.s), off: c.off, i: c.i, u: Math.max(0, c.u) }); this.judge(dt, cars); }
  // the same line and rules, but the road holds more or less than before (Race.blend)
  renew(wet) { this.soaked = wet; const had = this.rules; this.rules = null; this.obey(had); }
  think(dt, cars, time) {
    const c = this.car, T = this.traffic, t = c.track, m = Object.assign(this.me, { s: T.nearby(c.s), off: c.off, i: c.i, u: Math.max(0, c.u), want: c.off }); if (this.both) {
      this.judge(dt, cars); this.v = m.pace = this.wide ? this.fast : this.slow; c.lets = true; if (this.open && m.dodge === undefined && !m.k && !t.twin[c.i]) m.off = m.want = T.lane(c.i, 1); } else c.lets = false;      // for whoever is ahead of me I count as driving in my lane, wherever the line goes
    T.think(m, dt, []); const V = Math.max(3, Math.min(T.speed(m), m.k ? Math.max(6, m.pass) : 1e9, m.k && !t.twin[c.i] ? m.most ?? 1e9 : 1e9, m.dodge === undefined ? 1e9 : Math.max(6, c.u + m.a), Math.sqrt(196 + 6 * Math.max(0, T.lap ? 1e6 : t.finish - c.s))));      // into the town at the end no faster than 50
    let ease = m.u + Math.max(-6, m.a) * 1.1; if (m.a > .2 || m.clear) ease = V; this.skill = 1; this.hold = 1; const here = this.way ? this.way(c.i) : t.line[c.i], L = T.lane(c.i, 1, m.k), off = m.dodge !== undefined ? m.want : !this.both || m.k ? L : t.twin[c.i] > t.w + 2 ? L + (here - L) * this.open : here; this.want = off - here; c.aim = off; c.aimed = 4; if (m.k === (this.last ?? 0)) this.want -= (c.off - off) * clamp((14 - c.u) / 5, 0, 1); this.last = m.k; this.near = c.u < 15 ? .7 : 1; const had = c.pit; c.pit = Math.max(.01, Math.min(V, ease)); const inp = super.think(dt, [], time); c.pit = had; if (m.a < -1.2 && !m.clear) { inp.throttle = 0; inp.brake = Math.max(inp.brake, Math.min(1, -m.a / 7)); } if (c.u < .6 && m.a < .1) { this.stuck = 0; inp.throttle = 0; inp.brake = 1; } inp.hold = c.u < 1 && inp.throttle < .1; return inp;      // hold: stands on the brake, does not reverse
  }
}
