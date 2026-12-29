// The ideal line on public roads, for the autopilot (traffic.js: Chauffeur): the straightest way through the bends inside given bounds, that is with the least
// squared curvature per metre, as tools/raceline.py works it out for the circuits. Two of them: one over the whole road, one that stays in the own lane, for as long
// as somebody comes the other way. No three.js: node tests it.
const EDGE = 1.3, MIDDLE = 1.15;      // metres between the middle of the car and the edge of the road, and the middle of it
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// lo, hi: the bounds at every sample; o: where to begin. Improved step by step, every time measured with the line's own lengths; the bounds are kept by ADMM.
export function straighten(t, lo, hi, o, rounds = 6, steps = 60) {
  const wrap = t.open ? 0 : Math.min(t.n >> 1, 150), n = t.n, N = n + 2 * wrap, at = (i) => (t.open ? i : (i - wrap + n * 2) % n), pick = (a) => Float64Array.from({ length: N }, (_, i) => a[at(i)]);      // a lap: a piece of it again before and after
  const x = pick(t.x), z = pick(t.z), nx = pick(t.nx), nz = pick(t.nz), l = pick(lo), h = pick(hi); let q = pick(o); for (let i = 0; i < N; i++) q[i] = clamp(q[i], l[i], h[i]);
  const H0 = new Float64Array(N), H1 = new Float64Array(N), H2 = new Float64Array(N), g = new Float64Array(N), D = new Float64Array(N), L1 = new Float64Array(N), L2 = new Float64Array(N), v = new Float64Array(N), u = new Float64Array(N), y = new Float64Array(N);
  for (let r = 0; r < rounds; r++) {
    H0.fill(0); H1.fill(0); H2.fill(0); g.fill(0);
    for (let i = 1; i < N - 1; i++) {      // what bends the line sideways at i, as a sum over the three places around it
      const X = (k) => x[k] + nx[k] * q[k], Z = (k) => z[k] + nz[k] * q[k], xa = X(i - 1), za = Z(i - 1), xb = X(i), zb = Z(i), xc = X(i + 1), zc = Z(i + 1), a = Math.max(.3, Math.hypot(xc - xb, zc - zb)), b = Math.max(.3, Math.hypot(xb - xa, zb - za)), w = 1 / Math.sqrt((a + b) / 2), T = Math.hypot(xc - xa, zc - za) || 1, mx = -(zc - za) / T, mz = (xc - xa) / T;
      const A = w * (mx * nx[i - 1] + mz * nz[i - 1]) / b, B = -w * (mx * nx[i] + mz * nz[i]) * (1 / a + 1 / b), C = w * (mx * nx[i + 1] + mz * nz[i + 1]) / a, c = -w * (mx * ((x[i + 1] - x[i]) / a - (x[i] - x[i - 1]) / b) + mz * ((z[i + 1] - z[i]) / a - (z[i] - z[i - 1]) / b));
      H0[i - 1] += A * A; H0[i] += B * B; H0[i + 1] += C * C; H1[i - 1] += A * B; H1[i] += B * C; H2[i - 1] += A * C; g[i - 1] += A * c; g[i] += B * c; g[i + 1] += C * c;
    }
    let mean = 0; for (let i = 0; i < N; i++) { if (i) { H0[i] += 4e-6; H0[i - 1] += 4e-6; H1[i - 1] -= 4e-6; } } for (let i = 0; i < N; i++) mean += H0[i] / N; const rho = .03 * mean, tie = 1e-4 * mean;
    for (let i = 0; i < N; i++) { const d1 = i > 0 ? D[i - 1] : 0, d2 = i > 1 ? D[i - 2] : 0, a = i > 0 ? L1[i - 1] : 0, b = i > 1 ? L2[i - 2] : 0; D[i] = H0[i] + rho + tie - a * a * d1 - b * b * d2; L1[i] = (H1[i] - (i > 0 ? a * L2[i - 1] * d1 : 0)) / D[i]; L2[i] = H2[i] / D[i]; }
    v.set(q); u.fill(0); for (let s = 0; s < steps; s++) {
      for (let i = 0; i < N; i++) y[i] = g[i] + rho * (v[i] - u[i]) + tie * q[i] - (i > 0 ? L1[i - 1] * y[i - 1] : 0) - (i > 1 ? L2[i - 2] * y[i - 2] : 0);
      for (let i = N - 1; i >= 0; i--) y[i] = y[i] / D[i] - (i + 1 < N ? L1[i] * y[i + 1] : 0) - (i + 2 < N ? L2[i] * y[i + 2] : 0);
      for (let i = 0; i < N; i++) { const p = y[i] + u[i], c = clamp(p, l[i], h[i]); u[i] = p - c; v[i] = c; }
    }
    for (let i = 0; i < N; i++) q[i] += (v[i] - q[i]) * (r ? .6 : 1);
  }
  return Float64Array.from({ length: n }, (_, i) => clamp((q[Math.max(0, i + wrap - 1)] + 2 * q[i + wrap] + q[Math.min(N - 1, i + wrap + 1)]) / 4, lo[i], hi[i]));
}
// the road as the profile of a car needs it (Track.profile), but along another line
export function along(t, line) {
  const w = Object.create(t); w.line = line; w.lx = t.x.map((x, i) => x + t.nx[i] * line[i]); w.lz = t.z.map((z, i) => z + t.nz[i] * line[i]); w.lkap = t.curvature(w.lx, w.lz, 2); w.lds = w.lx.map((x, i) => Math.hypot(w.lx[t.at(i + 1)] - x, w.lz[t.at(i + 1)] - w.lz[i]) || t.ds); return w;
}
// Both lines of a road with traffic (T: Traffic). Where the two directions have a carriageway each, the first one uses all lanes of mine and the second only
// follows the road: which lane it is, the Chauffeur knows, as lanes come and go. At junctions and where I have to let others go first both stay where everybody drives.
export function lines(T) {
  const t = T.t, n = t.n, a = new Float64Array(n), b = new Float64Array(n), c = new Float64Array(n), d = new Float64Array(n), mid = Float64Array.from({ length: n }, (_, i) => T.lane(i, 1)), r = t.hw - EDGE;
  for (let i = 0; i < n; i++) { const dual = t.twin[i] > t.w + 2; a[i] = -r - t.rx[i]; b[i] = !t.twin[i] || dual ? r : -MIDDLE; const tight = clamp(T.edge[i] * 2, 0, 1), own = t.line[i]; c[i] = dual ? own : -r; d[i] = dual ? own : -MIDDLE + (Math.min(-MIDDLE, mid[i]) + MIDDLE) * tight; }      // in tight bends long vehicles need some of my lane
  const keep = (from, to) => { for (let i = Math.max(0, from); i < Math.min(n, to); i++) a[i] = b[i] = c[i] = d[i] = mid[i]; }; if (t.open) keep(0, 12);
  if (t.row) { for (const q of t.row) if (q.turn) keep(q.i0 - 15, q.i0 + q.turn.n + 15); } else for (const i of T.turns) keep(i - 25, i + 20);
  const work = n > 40000 ? [3, 40] : [6, 60]; return { all: t.open ? along(t, straighten(t, a, b, mid, ...work)) : t, own: along(t, straighten(t, c, d, mid, ...work)) };      // a lap through a town has its line already
}
