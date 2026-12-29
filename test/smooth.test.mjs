// node test/smooth.test.mjs [track ...]: does the road carry a car evenly beside the centre line too? Along both edges of every track, in steps of 10 cm:
// the height the picture uses and the metres on the lap must never jump where one cross-line hands over to the next.
import { readFileSync, readdirSync } from 'node:fs';
import { Track } from '../src/track.js';
let bad = 0, worst = 0; const check = (ok, text) => { if (!ok) bad++; console.log(ok ? '  ok  ' : 'WRONG ', text); };
const load = (id) => { try { const d = JSON.parse(readFileSync(new URL(`../data/${id}.json`, import.meta.url))); return new Track(d); } catch { return null; } };
const ids = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(new URL('../data/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
let seen = 0; for (const id of ids) { const t = load(id); if (!t?.n || !t.x) continue; seen++; let jump = 0, back = 0, before = 0, where = 0;
  for (const off of [-t.hw + .8, t.hw - .8]) { let hint = 0, y = null, s = null, w = null;
    for (let i = 1; i < t.n - 2; i++) { const r = 1 / Math.max(1e-6, Math.abs(t.kap[i])); if (r < Math.abs(off) + 6) { y = null; hint = i; continue; }      // a hairpin tighter than the road is wide has no inside to drive on
      for (let q = 0; q < 30; q++) { const f = q / 30, at = (a, b) => a[i] * (1 - f) + a[i + 1] * f + off * (b[i] * (1 - f) + b[i + 1] * f), x = at(t.x, t.nx), z = at(t.z, t.nz), l = t.locate(x, z, hint), h = t.bed(l.i, l.along), dx = x - t.x[l.i], dz = z - t.z[l.i], old = t.lerp(t.y, l.i, dx * Math.cos(t.th[l.i]) + dz * Math.sin(t.th[l.i])); hint = l.i;
        if (y !== null) { const d = Math.abs(h - y - (t.y[i + 1] - t.y[i]) / 30); if (d > jump) { jump = d; where = l.s; } before = Math.max(before, Math.abs(old - w - (t.y[i + 1] - t.y[i]) / 30)); back = Math.max(back, Math.abs(l.s - s - t.ds / 30)); } y = h; s = l.s; w = old; } } }
  worst = Math.max(worst, jump); check(jump < .02 && back < .25, `${id}: height within ${(jump * 1000).toFixed(1)} mm per step at ${where.toFixed(0)} m (with plain metres ${(before * 1000).toFixed(0)}), metres within ${(back * 100).toFixed(0)} cm`); }
check(seen > 0, `${seen} tracks`); console.log(bad ? `${bad} wrong` : 'All right'); process.exit(bad ? 1 : 0);
