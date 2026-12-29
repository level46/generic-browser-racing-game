// Where the grandstands go. No three.js, so node can test it.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// How far a stand, roof and all, reaches over the barrier of the nearest piece of road (m); below 0: that much room.
export function reach(t, s) {
  let m = -99; const rx = -s.fz, rz = s.fx; for (let u = -s.len / 2 - .5; u < s.len / 2 + 1.5; u += 2) for (let v = -s.dep / 2 - .3; v < s.dep / 2 + 3; v += 2) {
    const a = Math.min(u, s.len / 2 + .5), b = Math.min(v, s.dep / 2 + 1.5), x = s.x + rx * a + s.fx * b, z = s.z + rz * a + s.fz * b, l = t.locate(x, z); m = Math.max(m, (l.off > 0 ? t.wl : t.wr)[l.i] - Math.abs(l.off)); } return m;
}
// The same stand clear of the barrier: moved straight back if need be, by at most `back` metres; null if that is not enough
function clear(t, s, back) { for (let k = 0; k <= back; k++) { const q = { ...s, x: s.x - s.fx * k, z: s.z - s.fz * k }; if (reach(t, q) < -.3) return q; } return null; }
// Grandstands: those on the map, and a few more at the start and in the bends. No three.js. drawn: the map's stands that are in the list
export function placeStands(t, d, ground = () => 0) {
  const S = [], drawn = new Set(), distance = (x, z) => { let q = 1e9; for (let i = 0; i < t.n; i += 3) q = Math.min(q, Math.hypot(x - t.x[i], z - t.z[i]) - t.w / 2); return q; };
    const free = (i, sd, len, dep) => { for (let a = -len / 2; a <= len / 2; a += 8) for (const e of [5, dep]) { const q = (i + Math.round(a / t.ds) + t.n) % t.n, o = ((sd > 0 ? t.wl[q] : t.wr[q]) + e) * sd, x = t.x[q] + t.nx[q] * o, z = t.z[q] + t.nz[q] * o; if (distance(x, z) < e - 2 + (sd > 0 ? t.wl[q] : t.wr[q]) - t.hw - 3 || ground(x, z) === 2) return false; if (d.buildings.some((b) => Math.hypot(b[2] - x, b[3] - z) < 12)) return false; } return true; };
    const bent = [];
    for (const b of d.buildings) { if (!b[1] || b.length > 30) continue; const P = []; for (let k = 2; k < b.length; k += 2) P.push([b[k], b[k + 1]]); let e = 0, L = 0; P.forEach((p, k) => { const q = P[(k + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > L) { L = l; e = k; } });
      const p = P[e], q = P[(e + 1) % P.length], ux = (q[0] - p[0]) / L, uz = (q[1] - p[1]) / L; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const c of P) { const u = (c[0] - p[0]) * ux + (c[1] - p[1]) * uz, v = -(c[0] - p[0]) * uz + (c[1] - p[1]) * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, x = p[0] + ux * um - uz * vm, z = p[1] + uz * um + ux * vm, l = t.locate(x, z), fx = t.x[l.i] - x, fz = t.z[l.i] - z, s = -uz * fx + ux * fz > 0 ? 1 : -1; const one = clear(t, { x, z, len: u1 - u0, dep: v1 - v0, fx: -uz * s, fz: ux * s, h: clamp(b[0], 5, 16), bare: t.street && u1 - u0 > 200 }, 3); if (one) { S.push(one); drawn.add(b); } else bent.push(b); }
    // a long stand that follows a bend, or an angled one whose box would reach over the road: one straight piece for every long side that looks at the road
    for (const b of [...d.buildings.filter((b) => b[1] && b.length > 30), ...bent]) { const P = []; for (let k = 2; k < b.length; k += 2) P.push([b[k], b[k + 1]]); const turn = Math.sign(P.reduce((a, p, k) => { const q = P[(k + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) || 1;
      P.forEach((p, k) => { const q = P[(k + 1) % P.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 14) return; const fx = (q[1] - p[1]) / L * turn, fz = -(q[0] - p[0]) / L * turn, mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, l = t.locate(mx, mz), dx = t.x[l.i] - mx, dz = t.z[l.i] - mz, d = Math.hypot(dx, dz); if (d > 90 || d < t.hw + 5 || (dx * fx + dz * fz) / d < .75) return; const dep = 12; const s = clear(t, { x: mx - fx * dep / 2, z: mz - fz * dep / 2, len: L, dep, fx, fz, h: clamp(b[0], 7, 14) }, 3); if (s) { S.push(s); drawn.add(b); } }); }
    if (t.street || t.open) return { list: S, drawn }; const want = [t.n - Math.round(60 / t.ds), Math.round(80 / t.ds)]; t.data.corners.forEach(([i], k) => { if (k % 2 === 0) want.push(i); });
    // on the inside of a bend a straight stand would reach over the road: then it is moved back, shorter, or on the other side
    for (const i of want) { if (S.length > 40) break; for (const sd of [t.kap[i] > 0 ? 1 : -1, t.kap[i] > 0 ? -1 : 1]) { const w = sd > 0 ? t.wl[i] : t.wr[i], len = i < 60 || i > t.n - 60 ? 96 : 54; if (!free(i, sd, len, 18)) continue; const o = (w + 11) * sd, at = (long) => clear(t, { x: t.x[i] + t.nx[i] * o, z: t.z[i] + t.nz[i] * o, len: long, dep: 13, fx: -t.nx[i] * sd, fz: -t.nz[i] * sd, h: 7.5 }, 4), s = at(len) ?? at(36) ?? at(24); if (!s) continue; S.push(s); break; } }
  return { list: S, drawn };
}
