// The roads that belong to the picture of a long drive but are not driven on (d.ribbons, tools/drive.py): the motorway before and beyond the
// junctions, the roads that go on where the route turns off, the roads over it and under it. And the bridges, the route's own ones too (d.bridges).
import * as THREE from 'three';
import { Builder } from './world.js';
import { squareAt } from './strip.js';
const TWIN = 5, STONE = new THREE.Color('#b3b1aa'), EDGE = new THREE.Color('#c9c7bf'), DARK = new THREE.Color('#8f8d87'), STEEL = new THREE.Color('#7f898c');

// Every point of a ribbon with its direction to the left, found again by its place.
export function sides(d) {
  const at = new Map(), all = []; if (!d.ribbons) return { at, all };
  d.ribbons.forEach((r) => { const n = r.x.length, on = new Uint8Array(n); for (const [a, b] of r.spans) on.fill(1, a, b + 1);
    r.pts = r.x.map((x, i) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = r.x[b] - r.x[a], dz = r.z[b] - r.z[a], l = Math.hypot(dx, dz) || 1, p = { r, x, y: r.y[i], z: r.z[i], nx: dz / l, nz: -dx / l, th: Math.atan2(dz, dx), hw: r.hw, on: on[i], lim: r.hw + (r.k === 'main' || r.k === 'other' ? 8 : 2.5) }; const k = `${Math.floor(x / 40)},${Math.floor(p.z / 40)}`; (at.get(k) ?? at.set(k, []).get(k)).push(p); all.push(p); return p; }); r.pts.forEach((p, i) => { p.next = r.pts[i + 1]; }); });
  return { at, all };
}
export const beside = (S, x, z, r = 1) => { const o = []; if (S.all.length) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const l = S.at.get(`${Math.floor(x / 40) + i},${Math.floor(z / 40) + j}`); if (l) o.push(...l); } return o; };
// on one of these roads (r metres more), at about the height y
export const onSide = (S, x, z, r, y) => beside(S, x, z).some((p) => { const dx = x - p.x, dz = z - p.z; return Math.abs(p.y - y) < 3 && Math.abs(dx * p.nx + dz * p.nz) < p.hw + r && Math.abs(dx * p.nz - dz * p.nx) < 5; });

// Where the route leaves a road that goes on (or comes back to it): the samples from the junction until there is ground between the two. Up to
// there it is one surface, without a line or a verge between them.
export function gores(w) {
  if (w.gore) return w.gore; const t = w.track, S = w.sides; return w.gore = [...w.d.ends ?? [], ...w.d.forks ?? []].map((e) => { const step = Math.sign(e.a - e.r), L = w.d.ribbons[e.way]; if (!L?.pts) return null; let i = e.r - step * 20, first = null, last = null; for (; i !== e.a; i += step) { const x = t.x[i] + t.nx[i] * t.hw, z = t.z[i] + t.nz[i] * t.hw; let m = 1e9; for (const p of beside(S, x, z)) if (p.r === L && Math.abs((x - p.x) * p.nz - (z - p.z) * p.nx) < 4) m = Math.min(m, Math.abs((x - p.x) * p.nx + (z - p.z) * p.nz) - p.hw); if (first === null) { if (m < -.35) first = last = i; } else if (m < .3) last = i; else break; } return last === null ? null : Object.assign([Math.min(first, last), Math.max(first, last)], { last, step, L, e }); }).filter(Boolean);
}

// the height of the drawn surface of another road at a spot of the route and how much it counts: fully on it, less and less up to 3 m beside it.
// There the route is drawn at that height, so that no step shows (the ink of the drawn looks would make a line of it)
export function level(w, x, z, y) {
  let best = null, D = 1e9; for (const p of beside(w.sides, x, z)) { if (Math.abs(p.y - y) > .15 + 12 * .08 || p.r.k === 'over' || p.r.k === 'under') continue; const q = p.next; if (!q) continue; const dx = q.x - p.x, dz = q.z - p.z, l = dx * dx + dz * dz, f = ((x - p.x) * dx + (z - p.z) * dz) / l; if (f < -.02 || f > 1.02) continue; const d = Math.abs((x - p.x) * dz - (z - p.z) * dx) / Math.sqrt(l); const h = p.y + (q.y - p.y) * f; if (d - p.hw < Math.min(3, D) && Math.abs(h - y) < .25) { D = d - p.hw; best = [h + LOW(p.r), Math.min(1, Math.max(0, 1 - (D - .1) / 2.9))]; } } return best;
}
const LOW = (r) => (r.k === 'branch' ? .012 : r.k === 'main' || r.k === 'other' ? .022 : .03);
// The triangle of grass where a ramp and the road it leaves part: ground from edge to edge, until there is room for a verge on both sides.
// Leaves in w.grass the samples whose own verge on the left is not needed there.
export function wedges(w, verge) {
  const t = w.track, d = w.d, skip = w.grass = new Uint8Array(t.n), U = [0, .2, .5, .8, 1];
  for (const g of gores(w)) {
    if (g.e.cross) continue; const pts = g.L.pts, rows = []; let from = null;
    for (let i = g.last - g.step; i > 1 && i < t.n - 1 && rows.length < 60; i += g.step) {
      const A = [t.x[i] + t.nx[i] * (t.hw - .15), t.y[i] - .02, t.z[i] + t.nz[i] * (t.hw - .15)]; let b = null, D = 1e9;
      for (let k = 0; k + 1 < pts.length; k++) { const p = pts[k], q = pts[k + 1], dx = q.x - p.x, dz = q.z - p.z, l = dx * dx + dz * dz, f = Math.max(0, Math.min(1, ((A[0] - p.x) * dx + (A[2] - p.z) * dz) / l)), x = p.x + dx * f, z = p.z + dz * f, m = Math.hypot(A[0] - x, A[2] - z); if (m < D) { D = m; const L = Math.sqrt(l), sd = Math.sign((A[0] - x) * dz - (A[2] - z) * dx) || 1; b = [x + dz / L * sd * (p.hw - .15), p.y + (q.y - p.y) * f - .02, z - dx / L * sd * (p.hw - .15), k + f, sd, dx / L, dz / L]; } }
      const along = (b[5] * Math.cos(t.th[i]) + b[6] * Math.sin(t.th[i])) * g.step; if (from === null) from = b[4] * Math.sign(along); if (Math.abs(along) < .35 || Math.abs(A[1] - b[1]) > 2.5) break; const gap = Math.hypot(A[0] - b[0], A[2] - b[2]); if (D < g.L.hw - .1 && rows.length > 3) break;
      const deep = Math.min(1, Math.max(0, (gap - 6) / 8)); rows.push({ i, R: U.map((u) => { const x = A[0] + (b[0] - A[0]) * u, z = A[2] + (b[2] - A[2]) * u, y = A[1] + (b[1] - A[1]) * u, s = Math.min(1, 6 * u * (1 - u)); return [x, y - s * Math.min(.12, gap * .02) - s * deep * Math.max(0, y - w.height(x, z) + .3), z, s > .1 ? 0 : .7]; }) }); if (gap > 14) break;
    }
    if (rows.length < 4) continue; g.L.clear = true; for (const r of rows) skip[r.i] = 1; for (let i = Math.min(g.last, g.last - 2 * g.step); i <= Math.max(g.last, g.last - 2 * g.step); i++) skip[i] = 1; if (g.e.k < t.a || g.e.k >= t.b) continue;      // drawn with another part of the drive
    for (let k = 0; k + 1 < rows.length; k++) { const P = rows[k], Q = rows[k + 1], sq = w.sheet ? squareAt(d.grid, t.x[P.i], t.z[P.i]) : -1, V = (r) => r.R.map(([x, y, z, soil]) => verge.v(x, y, z, null, ...(sq < 0 ? [0, 0] : w.sheet(sq, x, z)), { aG: [soil, r.i * t.ds] })), a = V(P), b = V(Q); for (let u = 0; u + 1 < U.length; u++) g.step > 0 ? verge.quad(a[u], b[u], b[u + 1], a[u + 1]) : verge.quad(b[u], a[u], a[u + 1], b[u + 1]); }
    g.L.clear = true;
  }
}

export function* bridges(w, road, verge) {
  const t = w.track, d = w.d, hw = t.hw, S = w.sides, deck = new Builder(), under = new Builder(), rail = new Builder(), steel = new THREE.Color('#aeb4b7'), post = new THREE.Color('#7d8387');
  // how far from (x, z) to the edge of the nearest road that lies lower than y
  const clear = (x, z, y) => { let m = 1e9; for (const i of w.near(x, z, 1)) if (t.y[i] < y - 2) { const q = (x - t.x[i]) * t.nx[i] + (z - t.z[i]) * t.nz[i], T = t.twin[i]; for (const [a, b] of T ? [[-t.rx[i], 0], [T, T + t.tx[i]]] : [[0, 0]]) { const c = Math.max(a, Math.min(b, q)); m = Math.min(m, Math.hypot(x - t.x[i] - t.nx[i] * c, z - t.z[i] - t.nz[i] * c) - hw); } } for (const p of beside(S, x, z)) if (p.y < y - 2) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx * p.nz - dz * p.nx) < 5) m = Math.min(m, Math.abs(dx * p.nx + dz * p.nz) - p.hw); } return m; };
  // one bridge: rows of { x, y, z, nx, nz, th, l, r } with the edges of the slab to the left and right
  const build = (R, mid) => {
    if (R.length < 2) return; const H = 1.05, P = (q, o, h) => [q.x + q.nx * o, q.y + h, q.z + q.nz * o]; let prev = null, last = 0; const len = [0]; for (let i = 1; i < R.length; i++) len.push(len[i - 1] + Math.hypot(R[i].x - R[i - 1].x, R[i].z - R[i - 1].z));
    R.forEach((q, i) => {
      const v = [[q.l - .75, -.01, EDGE], [q.l - .75, .16, EDGE], [q.l, .16, EDGE], [q.l, -.45, EDGE], [q.r, -.45, EDGE], [q.r, .16, EDGE], [q.r + .75, .16, EDGE], [q.r + .75, -.01, EDGE], [q.l - .75, -.01, STONE]].map(([o, h, c]) => deck.v(...P(q, o, h), c)), u = [[q.l - .02, -.45, STONE], [q.l - .5, -.5, STONE], [q.l - .9, -H, DARK], [q.r + .9, -H, DARK], [q.r + .5, -.5, STONE], [q.r + .02, -.45, STONE]].map(([o, h, c]) => under.v(...P(q, o, h), c));
      const bars = [q.l - .3, q.r + .3].map((o) => [.5, .56, .98, 1.06].map((h) => rail.v(...P(q, o, h), STEEL))); if (prev) { for (let k = 0; k + 1 < u.length; k++) under.quad(prev.u[k], prev.u[k + 1], u[k + 1], u[k]); for (let k = 0; k + 1 < v.length; k++) if (k !== 3) deck.quad(prev.v[k], prev.v[k + 1], v[k + 1], v[k]); for (const s of [0, 1]) for (const k of [0, 2]) rail.quad(prev.bars[s][k], bars[s][k], bars[s][k + 1], prev.bars[s][k + 1]); } prev = { v, u, bars };
    });
    for (let s = 0, i = 0; s <= len.at(-1); s += 2.5) { while (i + 2 < R.length && len[i + 1] < s) i++; const f = Math.min(1, (s - len[i]) / (len[i + 1] - len[i])), a = R[i], b = R[i + 1], q = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, nx: a.nx, nz: a.nz, th: a.th, l: a.l + (b.l - a.l) * f, r: a.r + (b.r - a.r) * f };
      for (const o of [q.l - .3, q.r + .3]) rail.box(...P(q, o, .6), .06, .95, .06, STEEL, q.th);
      // columns where there is no road below
      if (s > 9 && len.at(-1) - s > 9 && s - last > 8) { const W = q.l - q.r, cols = W < 9 ? [0] : W < 16 ? [-.28, .28] : [-.38, -.13, .13, .38], spot = cols.map((c) => P(q, (q.l + q.r) / 2 + c * W, 0)); const free = Math.min(...spot.map(([x, , z]) => clear(x, z, q.y))); const up = (() => { const g = Math.min(1, (s + 2.5 - len[i]) / Math.max(.1, len[i + 1] - len[i])), n = [a.x + (b.x - a.x) * g, a.z + (b.z - a.z) * g], c = (q.l + q.r) / 2; return Math.min(...cols.map((k) => clear(n[0] + a.nx * (c + k * W), n[1] + a.nz * (c + k * W), q.y))); })(); if (free > .9 && free >= up && (free < 12 || s - last > 20)) { for (const [x, y, z] of spot) under.box(x, y - H - 5, z, .9, 10, .9, STONE, q.th); last = s; } } }
    // where the slab rests on the land
    for (const [q, s] of [[R[0], 1], [R.at(-1), -1]]) { const c = (q.l + q.r) / 2, co = Math.cos(q.th) * s, si = Math.sin(q.th) * s; under.box(q.x + q.nx * c + co * .4, q.y - .5 - 4.6, q.z + q.nz * c + si * .4, .8, 9, q.l - q.r - .3, STONE, q.th); for (const o of [q.l - .3, q.r + .3]) under.box(q.x + q.nx * o - co * 2, q.y - 2.6, q.z + q.nz * o - si * 2, 4.4, 5, .35, STONE, q.th); }
  };
  for (const [a, b, before, after] of d.bridges) { if (a < t.a || a >= t.b) continue; yield; const R = [...before ?? []]; for (let i = a; i <= b; i++) R.push({ x: t.x[i], y: t.y[i], z: t.z[i], nx: t.nx[i], nz: t.nz[i], th: t.th[i], l: (t.twin[i] ? t.twin[i] + t.tx[i] : 0) + hw + 1.35, r: -hw - t.rx[i] - 1.35 }); R.push(...after ?? []); build(R); }      // before, after: it goes on over a junction (net-world.js)
  for (const r of d.ribbons) {
    if (r.elsewhere) continue; yield;
    for (const [a, b] of r.spans) build(r.pts.slice(a, b + 1).map((p) => ({ ...p, l: r.hw + 1.1, r: -r.hw - 1.1 })));
    let s = 0; const far = r.k === 'main', low = LOW(r), L = r.pts; let bar = null;
    for (let i = 0; i + 1 < L.length; i++) {
      if (i % 40 === 39) yield;
      const p = L[i], q = L[i + 1], len = Math.hypot(q.x - p.x, q.z - p.z), sq = w.sheet ? squareAt(d.grid, (p.x + q.x) / 2, (p.z + q.z) / 2) : -1, mineToo = (e) => w.near(e.x, e.z, 1).some((k) => { const x = e.x - e.nx * r.hw, z = e.z - e.nz * r.hw; for (let j = k; j < k + 3 && j < t.n; j++) if (Math.abs(t.y[j] - e.y) < 2 && Math.hypot(x - t.x[j], z - t.z[j]) < hw + .15) return true; return false; }), V = (e, o, u) => road.v(e.x + e.nx * o, e.y + low, e.z + e.nz * o, null, 0, 0, { aR: [o, u, r.look, (e.both ??= mineToo(e)) ? 98 : 99], aV: 99 }), cut = (k) => (r.cut ? r.cut[k] : -r.hw), ca = cut(i), cb = cut(i + 1);
      const lap = (c) => Math.max(-r.hw, c - .5);      // a little below the route, so that no gap shows between the two
      if (ca < r.hw - .02 || cb < r.hw - .02) road.quad(V(p, r.hw, s), V(p, lap(ca), s), V(q, lap(cb), s + len), V(q, r.hw, s + len));
      s += len; const F = (e, o, h) => { const x = e.x + e.nx * o, z = e.z + e.nz * o; return verge.v(x, h === null ? Math.min(e.y - .3, w.height(x, z) - .8) : e.y + h, z, null, ...(sq < 0 ? [0, 0] : w.sheet(sq, x, z)), { aG: [h === null || h < -.03 ? 0 : .7, s] }); };
      if (!(p.on && q.on)) for (const sd of [1, -1]) {
        if (sd < 0 && (ca > -r.hw + .05 || cb > -r.hw + .05) || r.k === 'other' && sd < 0) continue; const mid = far && sd > 0, at = w.near(p.x, p.z, 1).some((e) => Math.abs(t.y[e] - p.y) < 2 && Math.hypot(p.x + p.nx * (r.hw + 1.5) * sd - t.x[e], p.z + p.nz * (r.hw + 1.5) * sd - t.z[e]) < hw + (mid ? 0 : r.clear && sd < 0 ? 12.5 : 7)); if (at) continue; const O = mid ? [[r.hw - .15, -.02], [r.hw + 2.5, -.06], [t.w + TWIN - r.hw + .15, -.02]] : r.hw > 3 ? [[r.hw - .15, -.02], [r.hw + 1.8, -.07], [r.hw + 5, null]] : [[r.hw - .12, -.02], [r.hw + .8, -.05], [r.hw + 2.6, null]], x = O.map(([o, h]) => F(p, o * sd, h)), y = O.map(([o, h]) => F(q, o * sd, h));
        for (const k of [0, 1]) sd > 0 ? verge.quad(x[k], y[k], y[k + 1], x[k + 1]) : verge.quad(y[k], x[k], x[k + 1], y[k + 1]);
      }
      if (r.rail) { const o = r.hw + 2.5, x = p.x + p.nx * o, z = p.z + p.nz * o, mine = w.near(x, z, 1).some((e) => Math.abs(t.y[e] - p.y) < 2.5 && Math.hypot(x - t.x[e], z - t.z[e]) < hw + 2.2) || onSide(S, x, z, 1, p.y) ; const v = mine ? null : [rail.v(x, p.y + .42, z, steel), rail.v(x, p.y + .78, z, steel)]; if (v && bar) rail.quad(bar[0], v[0], v[1], bar[1]); if (v) rail.box(x, p.y + .35, z, .07, .75, .07, post, p.th); bar = v; }
    }
  }
  // only the lower part casts the shadow: the thin edges on top would throw stripes onto themselves
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); if (deck.ix.length) { w.add(deck.geo(true), mat); w.add(under.geo(true), mat, { cast: true }); }
  if (rail.ix.length) w.add(rail.geo(true), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}
