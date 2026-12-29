// The way through the pits as one smooth path: off the racing road, along the circuit's real pit lane (`pit` in its data, from the map: tools/pitlanes.py)
// and back onto the road. Where the map has no lane, one is made beside the start and finish straight. No three.js.
// Places on it are metres p along the path; s is the same place on the lap, counted from the line: negative before it. off: from the middle of the road, positive to the left.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const STEP = 2, BEFORE = 460, AFTER = 130;            // metres from one point to the next; of ordinary road before the lane begins and after it ends
export const HALF = 2.5, IN = 3.5;                    // half the width of the lane; how far beside it the cars stand
const blur = (A, r, times = 2) => { const n = A.length; let a = Float64Array.from(A); for (let t = 0; t < times; t++) { const o = new Float64Array(n); let sum = 0; const at = (k) => (k < 0 ? 2 * a[0] - a[Math.min(n - 1, -k)] : k >= n ? 2 * a[n - 1] - a[Math.max(0, 2 * n - 2 - k)] : a[k]); for (let k = -r; k <= r; k++) sum += at(k); for (let i = 0; i < n; i++) { o[i] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); } a = o; } return a; };

export class Lane {
  constructor(t, bike = false, count = 12) {
    this.track = t; this.limit = (bike ? 60 : 80) / 3.6; this.count = count; const raw = t.data.pit, P = []; this.real = !!raw?.length; this.aside = this.real ? IN : 2; this.out = this.aside + (this.real ? 2.1 : 1.7); if (this.real) for (let k = 0; k < raw.length; k += 2) P.push([raw[k], raw[k + 1]]); else this.make(P);
    const L = t.length, ends = [P[0], P.at(-1)].map(([x, z]) => t.locate(x, z)), rel = (s) => (s > L / 2 ? s - L : s), a = rel(ends[0].s), b = rel(ends[1].s), A = (this.sideIn = ends[0].off < 0 ? -1 : 1), B = (this.sideOut = ends[1].off < 0 ? -1 : 1), edge = t.hw - 1.6;
    const spot = (s, off) => { const f = ((s / t.ds) % t.n + t.n) % t.n, i = Math.floor(f), j = (i + 1) % t.n, k = f - i, m = (V) => V[i] * (1 - k) + V[j] * k; return [m(t.x) + m(t.nx) * off, m(t.z) + m(t.nz) * off]; }, pre = [], post = [], oa = clamp(ends[0].off, -edge, edge), ob = clamp(ends[1].off, -edge, edge);
    for (let d = BEFORE; d > 9; d -= 3) pre.push(spot(a - d, oa)); for (let d = 10; d <= AFTER; d += 3) post.push(spot(b + d, ob + (B * edge - ob) * ease(d / 50)));
    // the same distance from point to point, corners rounded off
    let Q = this.even([...pre, ...P, ...post]); Q = this.even([blur(Q.map((q) => q[0]), 3), blur(Q.map((q) => q[1]), 3)].reduce((X, Z) => Array.from(X, (x, k) => [x, Z[k]])));
    const n = (this.n = Q.length); this.x = Float64Array.from(Q, (q) => q[0]); this.z = Float64Array.from(Q, (q) => q[1]); this.end = (n - 1) * this.step; const mod = (k) => clamp(k, 0, n - 1);
    this.th = new Float64Array(n); for (let k = 0; k < n; k++) this.th[k] = Math.atan2(this.z[mod(k + 1)] - this.z[mod(k - 1)], this.x[mod(k + 1)] - this.x[mod(k - 1)]); for (let k = 1; k < n; k++) this.th[k] = this.th[k - 1] + wrap(this.th[k] - this.th[k - 1]);
    this.kap = blur(this.th.map((_, k) => (this.th[mod(k + 2)] - this.th[mod(k - 2)]) / ((mod(k + 2) - mod(k - 2)) * this.step)), 1);
    this.project(a - BEFORE, b + AFTER); const nearest = ([x, z]) => { let m = 1e9, at = 0; for (let k = 0; k < n; k++) { const d = Math.hypot(this.x[k] - x, this.z[k] - z); if (d < m) { m = d; at = k; } } return at * this.step; };
    this.from = nearest(P[0]); this.to = nearest(P.at(-1)); this.leave = Math.min(this.end - 6, this.to + 75); this.heights(); this.stands(); this.speeds();
  }
  even(P) { const S = [0]; for (let k = 1; k < P.length; k++) S.push(S[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])); const n = Math.round(S.at(-1) / STEP) + 1, o = []; this.step = S.at(-1) / (n - 1); let k = 1; for (let q = 0; q < n; q++) { const d = q * this.step; while (k < P.length - 1 && S[k] < d) k++; const f = clamp((d - S[k - 1]) / (S[k] - S[k - 1] || 1), 0, 1); o.push([P[k - 1][0] + (P[k][0] - P[k - 1][0]) * f, P[k - 1][1] + (P[k][1] - P[k - 1][1]) * f]); } return o; }
  // No lane on the map: along the straight on the side with more room, and there as far out as the barrier lets it.
  make(P) {
    const t = this.track, q0 = -Math.round(215 / t.ds), q1 = Math.round(70 / t.ds), least = (W) => { let m = 1e9; for (let q = q0; q < q1; q++) m = Math.min(m, W[t.at(q)]); return m; }, sd = least(t.wl) >= least(t.wr) ? 1 : -1, W = sd > 0 ? t.wl : t.wr, raw = [], r = Math.round(14 / t.ds), at = (k) => raw[clamp(k, 0, raw.length - 1)];
    for (let q = q0; q <= q1; q++) { let m = 1e9; for (let k = -4; k <= 4; k++) m = Math.min(m, W[t.at(q + k)]); raw.push((t.free || t.tilt[t.at(q)] ? t.hw - 1.3 : clamp(m - 2, t.hw - 1.3, t.hw + 3)) - 1.8); }
    raw.forEach((_, k) => { let m = 1e9; for (let q = -r; q <= r; q++) m = Math.min(m, at(k + q)); const i = t.at(q0 + k), o = (t.hw - 1.6 + (m - t.hw + 1.6) * Math.min(ease(k * t.ds / 40), ease((raw.length - 1 - k) * t.ds / 40))) * sd; P.push([t.x[i] + t.nx[i] * o, t.z[i] + t.nz[i] * o]); });
  }
  // Which place on the lap belongs to which on the path: the nearest, but never backwards, also where the lane cuts a bend. The best way through the table of all distances.
  project(s0, s1) {
    const t = this.track, n = this.n, k0 = Math.floor(s0 / t.ds) - 6, m = Math.ceil(s1 / t.ds) + 6 - k0, from = Array.from({ length: n }, () => new Uint16Array(m)); let cost = new Float64Array(m), I = Array.from({ length: m }, (_, k) => t.at(k0 + k));
    for (let p = 0; p < n; p++) { const next = new Float64Array(m); let low = 1e18, at = 0; for (let k = 0; k < m; k++) { if (p && cost[k] <= low) { low = cost[k]; at = k; } const i = I[k]; next[k] = (p ? low : 0) + (t.x[i] - this.x[p]) ** 2 + (t.z[i] - this.z[p]) ** 2; from[p][k] = at; } cost = next; }
    let k = 0; for (let q = 1; q < m; q++) if (cost[q] < cost[k]) k = q; const s = new Float64Array(n); for (let p = n - 1; p >= 0; p--) { const i = I[k], d = (this.x[p] - t.x[i]) * Math.cos(t.th[i]) + (this.z[p] - t.z[i]) * Math.sin(t.th[i]); s[p] = (k0 + k) * t.ds + clamp(d, -t.ds, t.ds); k = from[p][k]; }
    this.s = blur(s, 12); for (let p = 1; p < n; p++) this.s[p] = Math.max(this.s[p], this.s[p - 1] + 1e-3);
    this.off = this.s.map((v, p) => { const i = t.at(Math.round(v / t.ds)); return (this.x[p] - t.x[i]) * t.nx[i] + (this.z[p] - t.z[i]) * t.nz[i]; });
  }
  // How high it lies: beside the road as high as that, further away as the land does.
  heights() {
    const t = this.track, g = t.data.grid, Y = g?.y, raw = (x, z) => { const u = clamp((x - g.x0) / g.g, 0, g.nx - 1.001), v = clamp((z - g.z0) / g.g, 0, g.nz - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * g.nx + i; return ((Y[k] * (1 - a) + Y[k + 1] * a) * (1 - b) + (Y[k + g.nx] * (1 - a) + Y[k + g.nx + 1] * a) * b) / 10; };
    const own = (p) => { const i = t.at(Math.round(this.s[p] / t.ds)); return t.lerp(t.y, i, this.s[p] - Math.round(this.s[p] / t.ds) * t.ds) + t.up(i, this.off[p]); };
    const rise = Array.from({ length: this.n }, (_, p) => { const o = Math.abs(this.off[p]), far = o - t.hw - 5; if (far <= 0 || !Y) return 0; const i = t.at(Math.round(this.s[p] / t.ds)), room = Math.min(3, far * .1); return clamp(raw(this.x[p], this.z[p]) - raw(t.x[i], t.z[i]), -room, room); }), smooth = blur(rise, 8);
    this.y = blur(rise.map((_, p) => own(p) + smooth[p] * clamp((Math.abs(this.off[p]) - t.hw) / 4, 0, 1)), 3); this.rise = this.y.map((y, p) => y - own(p)); for (let p = 0; p < this.n; p++) if (Math.abs(this.off[p]) < t.hw) { this.rise[p] = 0; this.y[p] = own(p); }
  }
  // Where the cars stand: on a straight piece clear of the road, as near the line as there is one. And from where to where the speed limit holds.
  stands() {
    const t = this.track, st = this.step, sd = (p) => (this.off[p] < 0 ? -1 : 1), a = this.from + 60, b = this.to - 45; let best = null;
    search: for (const gap of [9, 8, 7, 6.2]) for (const bend of [1 / 400, 1 / 180, 1 / 90, 1 / 40]) { const long = (this.count - 1) * gap; for (let p = a; p + long < b; p += 6) { let worst = 0, near = 1e9; for (let q = p - 10; q <= p + long + 10; q += 4) { const k = clamp(Math.round(q / st), 0, this.n - 1); worst = Math.max(worst, Math.abs(this.kap[k])); near = Math.min(near, Math.abs(this.off[k])); } if (worst > bend || near < t.hw + (this.real ? 1.5 : -9)) continue; const score = Math.abs(this.at(this.s, p + long / 2) + 45); if (!best || score < best.score) best = { score, p, gap, long }; } if (best) break search; }
    if (!best) { const long = Math.max(20, Math.min((this.count - 1) * 6.2, b - a - 10)); best = { p: Math.max(a, (a + b - long) / 2), gap: long / (this.count - 1), long }; }
    this.gap = best.gap; this.first = best.p; this.last = best.p + best.long; this.side = sd(Math.round((this.first + best.long / 2) / st)); this.beside = Math.abs(this.at(this.off, this.first)) > t.hw + 1.2 && this.real;
    let p = this.from; while (p < this.first - 45 && Math.abs(this.at(this.off, p)) < t.hw + 2.5) p += 2; this.slow = Math.max(Math.min(p + 15, this.first - 40), this.first - 150); this.free = Math.min(this.last + 60, Math.max(this.last + 25, this.to - 15));
  }
  box(k) { return this.last - (k % this.count) * this.gap; }      // the first in the list stands at the far end, so that the others need not pass
  // The fastest it goes at every point: the bends, the limit, and braking in time for both.
  speeds() {
    const n = this.n, st = this.step, v = (this.cap = new Float64Array(n)); for (let k = 0; k < n; k++) { const p = k * st; v[k] = Math.min(105, Math.sqrt(8.5 / Math.max(1e-5, Math.abs(this.kap[k])))); if (p >= this.slow - 2 * st && p <= this.free + 2 * st) v[k] = Math.min(v[k], this.limit); }
    for (let k = n - 2; k >= 0; k--) v[k] = Math.min(v[k], Math.sqrt(v[k + 1] ** 2 + 2 * 10.5 * st));
  }
  // seconds from the beginning of the lane to its end without standing still, and what the road takes in the same place
  time() { let v = this.at(this.cap, this.from), T = 0; for (let p = this.from; p < this.to; p += this.step) { v = Math.min(this.at(this.cap, p), Math.sqrt(v * v + 2 * 5.5 * this.step)); T += this.step / v; } return T; }
  at(A, p) { const f = clamp(p / this.step, 0, this.n - 1), k = Math.min(this.n - 2, Math.floor(f)), t = f - k; return A[k] * (1 - t) + A[k + 1] * t; }
  // the place on the path that belongs to a place on the lap (metres from the line, from s[0] on)
  find(s) { const S = this.s; if (s <= S[0]) return 0; let a = 0, b = this.n - 1; if (s >= S[b]) return this.end; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; } return (a + (s - S[a]) / (S[b] - S[a])) * this.step; }
  // and the other way round for any place on the lap: metres before the line are negative as soon as the path has begun
  rel(s) { const L = this.track.length; return s >= this.s[0] + L ? s - L : s; }
  // How close a place comes to the lane or to the cars standing beside it, in metres; anything beyond `far` is far.
  // how far to the side of the lane's middle a place is; far away where it is not beside the lane at all
  within(x, z) { if (this.distance(x, z) > 4) return 99; const k = this.hit, h = this.th[k]; return Math.abs((x - this.x[k]) * Math.sin(h) - (z - this.z[k]) * Math.cos(h)); }
  distance(x, z, far = 30) { this.box0 ??= [Math.min(...this.x), Math.max(...this.x), Math.min(...this.z), Math.max(...this.z)]; const B = this.box0; if (x < B[0] - far || x > B[1] + far || z < B[2] - far || z > B[3] + far) return 1e9; let m = 1e18; const a = Math.floor(this.from / this.step), b = Math.ceil(this.to / this.step); for (let k = a; k <= b; k += 2) { const d = (this.x[k] - x) ** 2 + (this.z[k] - z) ** 2; if (d < m) { m = d; this.hit = k; } } return Math.sqrt(m); }
  // The barrier opens where the lane leaves the road and where it comes back, and stands between the two everywhere else. gaps: where none is drawn.
  // Only a real lane needs it, and only a circuit with barriers.
  open() {
    const t = this.track; this.gaps = [new Uint8Array(t.n), new Uint8Array(t.n)]; if (!this.real || t.free) return; const lo = new Map(), hi = new Map(), sides = new Map();
    for (let k = Math.floor(this.from / this.step); k <= Math.ceil(this.to / this.step); k++) { const i = Math.round(this.s[k] / t.ds), o = Math.abs(this.off[k]), p = k * this.step; lo.set(i, Math.min(lo.get(i) ?? 99, o)); hi.set(i, Math.max(hi.get(i) ?? 0, o + (p > this.first - 14 && p < this.last + 14 ? IN + 1.6 : 0))); sides.set(i, this.off[k] < 0 ? -1 : 1); }
    const K = [...lo.keys()].sort((a, b) => a - b), a = K[0], b = K.at(-1), W0 = [t.wl.slice(), t.wr.slice()]; let last = [lo.get(a), hi.get(a), sides.get(a)], shut = []; for (let i = a; i <= b; i++) { if (lo.has(i)) last = [lo.get(i), hi.get(i), sides.get(i)]; const [l, h, sd] = last, q = t.at(i), W = sd > 0 ? t.wl : t.wr, G = this.gaps[sd > 0 ? 0 : 1], between = l - HALF - .4; if (between >= t.hw + .5) { W[q] = Math.min(W[q], between); shut.push(i); } else { G[q] = 1; W[q] = Math.max(W[q], h + HALF + .6); } }
    // never a step where a car beside the road would run into the end of it: the barrier comes in towards it over some 30 m
    const r = Math.round(30 / t.ds); for (const [s, W] of [[0, t.wl], [1, t.wr]]) for (let i = b; i >= a - r; i--) { const q = t.at(i), n = t.at(i + 1); if (W[q] > W[n] + t.ds * .35) { W[q] = Math.max(W[n] + t.ds * .35, Math.min(W[q], W0[s][q], W[n] + t.ds * .35)); } }
    for (const s of [0, 1]) for (let i = a - r; i <= b + 1; i++) { const q = t.at(i), W = s ? t.wr : t.wl; if (Math.abs(W[q] - W0[s][q]) < .01) continue; const o = last[2] && this.near(i); if (o !== null && Math.abs(o - (s ? -W[q] : W[q])) < HALF + .3) this.gaps[s][q] = 1; }
    // and no piece of it may lie across the lane, however it runs from one point to the next
    for (const [s, W] of [[0, t.wl], [1, t.wr]]) for (let i = 0, m = s ? -1 : 1; i < t.n; i++) { if (this.gaps[s][i]) continue; const j = t.at(i + 1), x = t.x[i] + t.nx[i] * W[i] * m, z = t.z[i] + t.nz[i] * W[i] * m, dx = t.x[j] + t.nx[j] * W[j] * m - x, dz = t.z[j] + t.nz[j] * W[j] * m - z, c = Math.max(2, Math.ceil(Math.hypot(dx, dz))); if (this.distance(x, z) > c + 4) continue; for (let k = 0; k <= c; k++) if (this.distance(x + dx * k / c, z + dz * k / c) < HALF + .1) { this.gaps[s][i] = 1; break; } }
  }
  near(i) { const s = i * this.track.ds; if (s < this.s[0] || s > this.s.at(-1)) return null; return this.at(this.off, this.find(s)); }
  // the map without the houses and trees that would stand in the lane
  tidy(d) {
    if (!this.real) return d; const room = (x, z) => { const m = this.distance(x, z), p = this.hit * this.step; return m - (p > this.first - 12 && p < this.last + 12 ? IN + 1.4 : HALF + .4); }, keep = d.buildings.map((b) => { for (let k = 2; k < b.length; k += 2) { const m = k + 2 < b.length ? k + 2 : 2, c = Math.max(1, Math.ceil(Math.hypot(b[m] - b[k], b[m + 1] - b[k + 1]) / 3)); if (this.distance(b[k], b[k + 1], 200) > 150) break; for (let q = 0; q < c; q++) if (room(b[k] + (b[m] - b[k]) * q / c, b[k + 1] + (b[m + 1] - b[k + 1]) * q / c) < 0) return false; } return true; }), trees = []; for (let k = 0; k < d.trees.length; k += 2) if (this.distance(d.trees[k], d.trees[k + 1]) > (this.hit * this.step > this.first - 14 && this.hit * this.step < this.last + 14 ? IN + 1.4 : HALF) + 3.5) trees.push(d.trees[k], d.trees[k + 1]);
    return { ...d, trees, buildings: d.buildings.filter((_, k) => keep[k]), built: d.built?.filter((_, k) => keep[k]) };
  }
}
