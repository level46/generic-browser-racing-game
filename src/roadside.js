// Public roads (rally stages, hill climbs, the towns) have no crash barriers: you can leave the road, and what stops
// you is what stands there. Works out how far that goes on each side of every sample (wl, wr), where it ends at the wall of a
// house (hard) and where only the land gets too rough (soft), and which trees stand in it. No three.js: node can test it.
const ROOM = 9, WILD = 6.5, TOWN = 4.5, CELL = 16;
const hash = (k) => { const s = Math.sin(k * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
// where tree k of the map really stands: the map keeps whole metres
export const treeAt = (T, k) => [T[k] + hash(k) - .5, T[k + 1] + hash(k + 1) - .5];
export function roadside(t) {
  const d = t.data, n = t.n, town = t.street && !t.rural, reach = ROOM + 14, H = new Map(), key = (x, z) => Math.floor(x / CELL) * 100003 + Math.floor(z / CELL), R = Math.ceil(reach / CELL);
  for (let i = 0; i < n; i++) { const k = key(t.x[i], t.z[i]); (H.get(k) ?? H.set(k, []).get(k)).push(i); }
  const near = (x, z, f) => { const a = Math.floor(x / CELL), b = Math.floor(z / CELL); for (let u = -R; u <= R; u++) for (let v = -R; v <= R; v++) { const l = H.get((a + u) * 100003 + b + v); if (l) for (const i of l) f(i); } };
  const g = d.grid, raw = d.raw ?? ((x, z) => { const u = Math.min(g.nx - 1.001, Math.max(0, (x - g.x0) / g.g)), v = Math.min(g.nz - 1.001, Math.max(0, (z - g.z0) / g.g)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * g.nx + i, Y = g.y; return ((Y[k] * (1 - a) + Y[k + 1] * a) * (1 - b) + (Y[k + g.nx] * (1 - a) + Y[k + g.nx + 1] * a) * b) / 10; });
  const wall = [new Float64Array(n).fill(99), new Float64Array(n).fill(99)], base = [t.wl, t.wr], away = (i, j) => { const k = Math.abs(i - j); return t.open ? k : Math.min(k, n - k); };
  // houses: every metre of their walls, against the samples it stands beside
  for (const b of d.buildings ?? []) for (let k = 2; k < b.length; k += 2) { const x0 = b[k], z0 = b[k + 1], m = k + 2 < b.length ? k + 2 : 2, x1 = b[m], z1 = b[m + 1], c = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0))); for (let q = 0; q < c; q++) { const x = x0 + (x1 - x0) * q / c, z = z0 + (z1 - z0) * q / c;
    near(x, z, (i) => { const dx = x - t.x[i], dz = z - t.z[i]; if (Math.abs(dx * Math.cos(t.th[i]) + dz * Math.sin(t.th[i])) > t.ds * .75) return; const o = dx * t.nx[i] + dz * t.nz[i], s = o > 0 ? 0 : 1; wall[s][i] = Math.min(wall[s][i], Math.abs(o)); }); } }

  const shut = new Uint8Array(n); for (const [a, b] of d.tunnels ?? []) for (let i = a - 3; i <= b + 3; i++) shut[t.at(i)] = 1; if (d.cross) for (const c of d.cross.slice(0, 2)) for (let q = -30; q <= 30; q++) shut[t.at(c + q)] = 1;
  t.trunks = new Map(); t.hard = [new Uint8Array(n), new Uint8Array(n)];
  for (const s of [0, 1]) {
    const sd = s ? -1 : 1, B = base[s], lim = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const least = B[i], most = Math.max(least, t.hw + (town ? TOWN : t.open ? WILD : ROOM)); lim[i] = least; if (shut[i]) continue;
      for (let o = least; o <= most; o++) { const x = t.x[i] + t.nx[i] * o * sd, z = t.z[i] + t.nz[i] * o * sd; let free = true, h = raw(x, z);
        if (Math.abs(h - t.y[i]) > 2.6 + .6 * (o - t.hw) || d.water != null && h < d.water + .8) free = false;      // a cliff, a slope, the sea
        else near(x, z, (j) => { if (free && away(i, j) > 1 && (x - t.x[j]) ** 2 + (z - t.z[j]) ** 2 < (away(i, j) > 12 ? o + 1.5 : o - .4) ** 2) free = false; });      // the inside of a bend, another part of the road
        if (!free) break; lim[i] = o; }
      lim[i] = Math.max(t.hw + .5, Math.min(lim[i], wall[s][i] - .15));
    }
    // no steps along the road: the narrowest of the neighbours, then rounded off
    const lo = lim.map((_, i) => { let m = 99; for (let q = -3; q <= 3; q++) m = Math.min(m, lim[t.at(i + q)]); return m; });
    for (let i = 0; i < n; i++) { let sum = 0; for (let q = -3; q <= 3; q++) sum += lo[t.at(i + q)]; B[i] = sum / 7; }
    for (let i = 0; i < n; i++) { let w = 99; for (let q = -1; q <= 1; q++) w = Math.min(w, wall[s][t.at(i + q)]); const f = (B[i] + 7) * sd, rock = t.open && raw(t.x[i] + t.nx[i] * f, t.z[i] + t.nz[i] * f) - t.y[i] > 1.6; t.hard[s][i] = shut[i] || rock || w < B[i] + 1.6 ? 1 : 0; }
  }
  const T = d.trees ?? []; for (let k = 0; k < T.length; k += 2) { const [x, z] = treeAt(T, k), l = H.get(key(x, z)); let hit = -1, best = 1e9; near(x, z, (i) => { const q = (t.x[i] - x) ** 2 + (t.z[i] - z) ** 2; if (q < best) { best = q; hit = i; } }); if (hit < 0) continue;
    const o = (x - t.x[hit]) * t.nx[hit] + (z - t.z[hit]) * t.nz[hit]; if (Math.abs(o) > (o > 0 ? t.wl : t.wr)[hit] + 1) continue; for (let q = -1; q <= 1; q++) { const j = t.at(hit + q); (t.trunks.get(j) ?? t.trunks.set(j, []).get(j)).push([x, z]); } }
}
