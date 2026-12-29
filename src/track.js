// One circuit as the simulation sees it: samples every ~3 m along the lap, where the road, the verge and the
// barriers are, how fast a given car can take it. No three.js in here, so node can test it.
//
// Axes: x east, z south, y up (three.js). A heading θ points along (cos θ, sin θ) in (x, z) and grows to the
// right. "off" is the distance from the centre line, positive to the driver's left.
import { roadside } from './roadside.js'; import { unpack } from './strip.js';
export const G = 9.81;
export const wrapAngle = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

// What a road is made of: grip on it, on its edge, off it, in gravel; how early the tyres peak (bite); rolling drag.
export const SURFACES = { asphalt: { grips: [1, .96, .5, .4], bite: 1, roll: 0 }, gravel: { grips: [.7, .68, .46, .4], bite: .62, roll: .012 }, snow: { grips: [.52, .5, .3, .3], bite: .66, roll: .015 } };

function smoothLoop(a, r, times = 2, open = false) {
  const n = a.length, mod = open ? (q, m) => (q < 0 ? 0 : q >= m ? m - 1 : q) : (q, m) => ((q % m) + m) % m; let s = Float64Array.from(a);
  for (let t = 0; t < times; t++) {
    const o = new Float64Array(n); let sum = 0;
    for (let k = -r; k <= r; k++) sum += s[mod(k, n)];
    for (let i = 0; i < n; i++) { o[i] = sum / (2 * r + 1); sum += s[mod(i + r + 1, n)] - s[mod(i - r, n)]; }
    s = o;
  }
  return s;
}

// where two carriageways come together into one road: a drive may have several such places
export const shutsOf = (d) => d.shuts ?? (d.shut ? [d.shut] : []);
export const LANE = 3.8;      // the width of a lane of a motorway
export const PRESS = 1.4;      // a banked bend presses a car onto the road with at most this many times its weight
export class Track {
  constructor(d) {
    unpack(d);
    Object.assign(this, { id: d.id, name: d.name, data: d, n: d.x.length, ds: d.ds, w: d.w, hw: d.w / 2, street: d.street });
    const n = this.n, open = (this.open = !!d.open), mod = (this.mod = open ? (q, m) => (q < 0 ? 0 : q >= m ? m - 1 : q) : (q, m) => ((q % m) + m) % m); this.length = n * d.ds; this.at = (i) => mod(i, n); this.a = 0; this.b = n;      // a, b: what is drawn of it (src/convoy.js draws a long drive in parts)
    this.made = SURFACES[d.surface] ?? SURFACES.asphalt; this.start = (d.start ?? 0) * d.ds; this.finish = (d.finish ?? n) * d.ds;
    for (const k of ['x', 'z', 'y', 'wl', 'wr', 'line']) this[k] = Float64Array.from(d[k]);
    this.th = new Float64Array(n); this.nx = new Float64Array(n); this.nz = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = mod(i - 1, n), b = mod(i + 1, n), dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz);
      this.th[i] = Math.atan2(dz, dx); this.nx[i] = dz / l; this.nz[i] = -dx / l;
    }
    this.kap = this.curvature(this.x, this.z, 2);
    this.slope = smoothLoop(this.y.map((_, i) => (this.y[mod(i + 1, n)] - this.y[mod(i - 1, n)]) / (2 * this.ds)), open ? 1 : 2, 2, open);
    this.crest = smoothLoop(this.slope.map((_, i) => (this.slope[mod(i + 1, n)] - this.slope[mod(i - 1, n)]) / (2 * this.ds)), open ? 2 : 6, 2, open);
    this.lx = this.x.map((x, i) => x + this.nx[i] * this.line[i]); this.lz = this.z.map((z, i) => z + this.nz[i] * this.line[i]);
    this.lkap = this.curvature(this.lx, this.lz, 2);
    this.lds = this.lx.map((x, i) => Math.hypot(this.lx[mod(i + 1, n)] - x, this.lz[mod(i + 1, n)] - this.lz[i]) || this.ds);
    this.banks(d.banks ?? []);
    this.rural = !!d.rural;      // public roads out in the country: fields beside them, not pavements
    this.free = open || !!d.street; if (d.room) Object.assign(this, d.room); else if (this.free) roadside(this);      // public roads have no barriers
    this.features(); this.ways(d);
  }
  // Public roads with traffic: the speed limit at every sample (km/h), and where the two directions have a carriageway each, how far to the left the middle
  // of the other one lies (twin, 0: there is one road for both). In between stands a rail, also beside the lane for joining (hard). span: the road is on a bridge.
  // shut: [from, to], over which the two come together into one road (either way round); there the rail ends.
  ways(d) {
    const n = this.n; this.twin = new Float32Array(n); this.rx = this.widen(d.lanes); this.tx = this.widen(d.twins); this.wide = Math.max(0, ...(d.lanes ?? []).map((q) => q[1] - 2), ...(d.twins ?? []).map((q) => q[1] - 2)) * LANE; this.limit = new Float32Array(n).fill(100); this.fast = new Uint8Array(n); if (!d.traffic) return; const D = this.w + 5, L = d.limits; for (let k = 0; k < L.length; k++) { const to = L[k + 1]?.[0] ?? n; this.limit.fill(L[k][1] || 130, L[k][0], to); if (!L[k][1]) this.fast.fill(1, L[k][0], to); }      // 0: a motorway without a limit (fast), where people drive about 130
   
    for (const [a, b] of d.dual) for (let i = a; i < b; i++) { this.twin[i] = D; this.wl[i] = this.hw + 2.3; this.hard[0][i] = 1; }
    if (this.wide) for (let i = 0; i < n; i++) if (this.rx[i]) this.wr[i] = Math.max(this.wr[i], this.hw + this.rx[i] + 2.3);
    for (const [a, b] of shutsOf(d)) { const st = Math.sign(b - a), rail = this.w + 3.4; let k = 0; this.twin[b] = 0; this.hard[0][b] = 0; this.wl[b] = this.wl[b + st]; for (let i = a; i !== b; i += st) { const f = 1 - (i - a) / (b - a), c = this.twin[i] = D * f * f * (3 - 2 * f); if (c > rail) continue; const q = Math.min(1, k++ * this.ds / 40); this.wl[i] = (this.hw + 2.3) * (1 - q) + (c + this.hw + .8) * q; this.hard[0][i] = 0; } }
    for (const [a, b] of d.hard ?? []) this.hard[0].fill(1, a, b); this.span = new Uint8Array(n); for (const [a, b] of d.bridges ?? []) this.span.fill(1, a, b + 1);
  }
  // More than two lanes one way (d.lanes for mine, d.twins for the others: [from, lanes], tools/lanes.py): metres the road is wider there, on its outer side,
  // which is the right one for whoever drives there. It gets wider and narrower over 150 m, all of it inside the wider stretch.
  widen(list) {
    const n = this.n, e = new Float32Array(n), T = Math.round(150 / this.ds), L = list ?? []; L.forEach(([a, k], q) => e.fill((k - 2) * LANE, a, L[q + 1]?.[0] ?? n));
    for (let q = 1; q < L.length; q++) { const a = L[q][0], from = (L[q - 1][1] - 2) * LANE, to = (L[q][1] - 2) * LANE, up = to > from; for (let k = 0; k < T; k++) { const i = up ? a + k : a - T + k; if (i < 0 || i >= n) continue; const f = (k + .5) / T, v = from + (to - from) * f * f * (3 - 2 * f); e[i] = Math.min(e[i], v); } } return e;
  }
  // metres beyond the edge of the road (below 0: on it); and the place across the road as if it had its usual two lanes
  out(i, off) { return Math.abs(off) - this.hw - (off < 0 ? this.rx[i] : 0); }
  mid(i, off) { return off < 0 ? Math.min(0, off + this.rx[i]) : off; }
  // a place across the road, at least m metres inside its edges
  keep(i, off, m) { const r = Math.max(0, this.hw - m); return Math.max(-r - this.rx[i], Math.min(r, off)); }
  curvature(x, z, r) {
    const n = this.n, k = new Float64Array(n), mod = this.mod;
    for (let i = 0; i < n; i++) {
      const a = mod(i - 2, n), b = mod(i + 2, n); if (a === i || b === i) continue; const h1 = Math.atan2(z[i] - z[a], x[i] - x[a]), h2 = Math.atan2(z[b] - z[i], x[b] - x[i]);
      k[i] = wrapAngle(h2 - h1) / ((Math.hypot(x[i] - x[a], z[i] - z[a]) + Math.hypot(x[b] - x[i], z[b] - z[i])) / 2);
    }
    return smoothLoop(k, r, 2, this.open);
  }
  // Banked bends, [from, to (share of the lap), degrees]: the outside of the road is lifted, the inside stays where it is.
  // tilt: how steep it is across, positive where the left is higher.
  banks(list) {
    const n = this.n, T = new Float64Array(n), ramp = Math.round(55 / this.ds);
    for (const [a, b, deg] of list) { const i0 = Math.round(a * n), i1 = Math.round(b * n); let k = 0; for (let i = i0; i < i1; i++) k += this.kap[this.mod(i, n)]; for (let i = i0; i < i1; i++) T[this.mod(i, n)] = Math.sign(k) * Math.tan(deg * Math.PI / 180); }
    this.banked = list.length > 0; this.tilt = this.banked ? smoothLoop(T, ramp, 2, this.open) : T;
    for (let i = 0; i < n; i++) { const k = Math.min(1, Math.abs(this.tilt[i]) / .3); if (!k) continue; const W = this.tilt[i] > 0 ? this.wl : this.wr; W[i] += (Math.min(W[i], this.hw + 1.4) - W[i]) * k; }      // the wall stands at the top of the banking
  }
  // metres the road is lifted at a place beside the centre line
  up(i, off, along = 0) { if (!this.banked) return 0; const h = (j) => { const t = this.tilt[j], s = t < 0 ? -1 : 1; return t * s * (Math.min(this.hw + 1.5, Math.max(-this.hw, off * s)) + this.hw); }; if (!along) return h(i); const f = Math.min(1, Math.abs(along) / this.ds); return h(i) * (1 - f) + h(this.at(i + Math.sign(along))) * f; }
  across(i, off, along = 0) { return this.banked && off * Math.sign(this.tilt[i]) < this.hw + 1.5 && off * Math.sign(this.tilt[i]) > -this.hw ? this.lerp(this.tilt, i, along) : 0; }
  // kerbs where the racing line touches the edge of the road, gravel on the outside of the slower bends
  features() {
    if (this.open) { for (const k of ['kerbL', 'kerbR', 'gravL', 'gravR']) this[k] = new Uint8Array(this.n); return; }
    const n = this.n, mod = this.mod, reach = (r) => Math.round(r / this.ds);
    const mark = (hit, before, after) => { const o = new Uint8Array(n); hit.forEach((h, i) => { if (h) for (let k = -reach(before); k <= reach(after); k++) o[mod(i + k, n)] = 1; }); return o; };
    const k = smoothLoop(this.lkap, 3), edge = this.hw - 2.1, idx = [...Array(n).keys()];
    this.kerbL = mark(idx.map((i) => this.line[i] > edge && k[i] < -1 / 420 || this.line[i] > edge && Math.abs(k[mod(i - reach(30), n)]) > 1 / 260), 6, 6);
    this.kerbR = mark(idx.map((i) => this.line[i] < -edge && k[i] > 1 / 420 || this.line[i] < -edge && Math.abs(k[mod(i - reach(30), n)]) > 1 / 260), 6, 6);
    const c = smoothLoop(this.kap, 5);
    this.gravL = mark(idx.map((i) => c[i] > 1 / 190 && this.wl[i] > this.hw + 11), 30, 34); this.gravR = mark(idx.map((i) => c[i] < -1 / 190 && this.wr[i] > this.hw + 11), 30, 34);
  }
  // Nearest place on the lap to a point, starting from where the car was a moment ago.
  locate(x, z, hint = -1) {
    const n = this.n, mod = this.mod; let best = hint, bd = Infinity;
    const at = (i) => (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
    if (hint < 0) { for (let i = 0; i < n; i++) { const d = at(i); if (d < bd) { bd = d; best = i; } } }
    else for (let k = -8; k <= 8; k++) { const i = mod(hint + k, n), d = at(i); if (d < bd) { bd = d; best = i; } }
    const i = best, along = this.past(i, x, z), off = (x - this.x[i]) * this.nx[i] + (z - this.z[i]) * this.nz[i];
    return { i, s: i * this.ds + along, off, along };
  }
  // Metres past sample i, measured on the centre line: the share of the way to the next cross-line. In a bend these lines lie
  // closer together on the inside and further apart on the outside; plain metres would make the height jump at every sample.
  past(i, x, z) {
    const to = (j) => (x - this.x[j]) * Math.cos(this.th[j]) + (z - this.z[j]) * Math.sin(this.th[j]), a = to(i), d = a >= 0 ? 1 : -1, j = this.at(i + d); if (j === i) return a;
    const p = Math.abs(a), q = -d * to(j); return p + q > .05 ? d * this.ds * Math.min(1, p / (p + q)) : a;
  }
  // height of a stage's road, smooth between the samples, so that a car leaves it only at a real crest
  road(i, along) { const j = this.at(i + (along >= 0 ? 1 : -1)); if (j === i) return this.y[i]; const h = this.ds * (along >= 0 ? 1 : -1), t = Math.min(1, along / h), t2 = t * t, t3 = t2 * t; return this.y[i] * (2 * t3 - 3 * t2 + 1) + this.slope[i] * h * (t3 - 2 * t2 + t) + this.y[j] * (3 * t2 - 2 * t3) + this.slope[j] * h * (t3 - t2); }
  // the same for the picture, on circuits too: a curve without a kink every few metres, within millimetres of the road
  bed(i, along) {
    if (this.open) return this.road(i, along); const y = this.y, b = along >= 0 ? i : this.at(i - 1), f = Math.min(1, along >= 0 ? along / this.ds : 1 + along / this.ds), g = 1 - f;
    return (g * g * g * y[this.at(b - 1)] + (3 * f * f * f - 6 * f * f + 4) * y[b] + (3 * g * g * g - 6 * g * g + 4) * y[this.at(b + 1)] + f * f * f * y[this.at(b + 2)]) / 6;
  }
  lerp(a, i, along) { const j = this.at(i + (along >= 0 ? 1 : -1)), f = Math.min(1, Math.abs(along) / this.ds); return a[i] * (1 - f) + a[j] * f; }
  heading(i, along) { const j = this.at(i + (along >= 0 ? 1 : -1)); return this.th[i] + wrapAngle(this.th[j] - this.th[i]) * Math.min(1, Math.abs(along) / this.ds); }
  // what is under a wheel: 0 road, 1 kerb, 2 grass, 3 gravel
  surface(i, off) {
    const a = Math.abs(off) - (off < 0 ? this.rx[i] : 0); if (a <= this.hw) return 0;
    if (a <= this.hw + 1.35 && (off > 0 ? this.kerbL[i] : this.kerbR[i])) return 1;
    if (this.free && a <= this.hw + (this.open ? 1.3 : 2)) return this.street && !this.rural ? 0 : 1;      // the shoulder
    if (this.open) return 2; if (this.free) return this.rural ? (this.ground?.(this.x[i] + this.nx[i] * off, this.z[i] + this.nz[i] * off) === 6 ? 0 : 2) : 1; if (this.street || this.ground?.(this.x[i] + this.nx[i] * off, this.z[i] + this.nz[i] * off) === 6) return 0;   // pit lanes and side roads on the map
    return a > this.hw + 4 && (off > 0 ? this.gravL[i] : this.gravR[i]) ? 3 : 2;
  }
  // The fastest speed at every sample on the racing line, for one car: grip in the bends, then braking backwards
  // and accelerating forwards inside the same friction circle.
  profile(spec, grip = 1) {
    const n = this.n, open = this.open, crest = open ? this.crest.map((c, i) => { let b = 0; for (let q = -6; q <= 6; q++) b = Math.max(b, Math.abs(this.lkap[this.at(i + q)])); return Math.max(-.014, c * (.3 + .9 * Math.min(1, b * 160))); }) : this.crest, mu = spec.mu * grip * this.made.grips[0] * (spec.tu?.low ?? 1), m = spec.mass, dfk = .5 * 1.2 * spec.clA / m, drk = .5 * 1.2 * spec.cdA / m, v = new Float64Array(n), k = smoothLoop(this.lkap, 1, 1, open), from = open && !this.data.net ? this.at(this.data.start - 3) : -1;
    const lean = this.tilt.map((t, i) => (t * k[i] > 0 ? Math.sin(Math.atan(Math.abs(t))) : 0));      // a banked bend: its own weight helps the car round, and it is pressed onto the road
    for (let i = 0; i < n; i++) { const den = Math.abs(k[i]) * (1 - mu * lean[i]) - mu * (dfk + crest[i]); const cap = Math.abs(k[i]) - mu * (dfk + crest[i]); v[i] = Math.min(spec.vmax, den > 1e-5 ? Math.sqrt((mu + lean[i]) * G / den) : 1e9, lean[i] && cap > 1e-5 ? Math.sqrt((mu * (1 + PRESS) + lean[i]) * G / cap) : 1e9); }
    const room = (i) => { const N = Math.max(2, G + (dfk + crest[i]) * v[i] ** 2 + Math.min(PRESS * G, Math.abs(k[i]) * lean[i] * v[i] ** 2)), lat = Math.max(0, Math.abs(k[i]) * v[i] ** 2 - G * lean[i]) / (mu * N); return mu * N * Math.sqrt(Math.max(.02, 1 - Math.min(1, lat) ** 2)); };
    if (spec.moto) this.sways(v, k, spec);
    if (open) for (let i = 0; i <= from; i++) v[i] = 4;
    for (let t = 0; t < 2; t++) {
      for (let q = 2 * n - 1; q >= 0; q--) { const i = q % n, j = (i + 1) % n; if (open && !j) continue; if (v[j] < v[i]) { const a = (spec.halt ? Math.min(room(j) * .8, spec.halt) : room(j) * .8) + drk * v[j] ** 2 + G * this.slope[i]; v[i] = Math.min(v[i], Math.sqrt(v[j] ** 2 + 2 * Math.max(1, a) * this.lds[i])); } }
      for (let q = 0; q < 2 * n; q++) { const i = q % n, j = (i + 1) % n; if (open && !j) continue; const a = Math.min(room(i) * spec.traction, spec.halt ? spec.halt * spec.b / spec.a : 1e9, spec.power * .93 / m / Math.max(8, v[i])) - drk * v[i] ** 2 - .15 - G * this.slope[i]; v[j] = Math.min(v[j], Math.sqrt(Math.max(16, v[i] ** 2 + 2 * a * this.lds[i]))); }
    }
    let time = 0; const cum = new Float64Array(n), a = open ? this.data.start : 0, b = open ? this.data.finish : n; for (let i = 0; i < n; i++) { cum[i] = time; if (i >= a && i < b) time += this.lds[i] / v[i]; }
    return { v, time, cum };
  }
  // A motorcycle that needs effort to lean (moto.js) changes sides only so fast: where the line asks for more, it is ridden slower.
  sways(v, k, spec) {
    const n = this.n, m = Math.max(1, Math.round(6 / this.ds)); for (let t = 0; t < 4; t++) { const to = v.slice(); for (let i = this.open ? m : 0; i < (this.open ? n - m : n); i++) { const a = (i - m + n) % n, b = (i + m) % n, u = Math.min(v[a], v[i], v[b]), lean = (j) => Math.atan(k[j] * u * u / G), rate = Math.abs(lean(b) - lean(a)) * u / (2 * m * this.ds), most = .9 * spec.lean(u); if (rate > most) for (let q = -m; q <= m; q++) { const j = (i + q + n) % n; to[j] = Math.min(to[j], u * (most / rate) ** .33); } } v.set(to); }
  }
  corner(i) { let name = ''; if (this.open && i < this.data.corners[0]?.[0] - 25) return ''; for (const [k, nm] of this.data.corners) if (i >= k - 25) name = nm; return name || this.data.corners.at(-1)?.[1] || ''; }
}
