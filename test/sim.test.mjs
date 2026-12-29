// node test/sim.test.mjs [track ...] [arcade]: every car drives every circuit alone, then a full grid races. Checks the laps
// stay on the road and prints the times next to roughly real ones (race pace).
import { readFileSync } from 'node:fs';
import { Track, wrapAngle } from '../src/track.js'; import { MODELS, modelsOf } from '../src/cars.js'; import { Race } from '../src/race.js';
const REAL = { track02: { formula: 82, gt: 107 }, track12: { formula: 107, proto: 122, gt: 138 }, track05: { formula: 90, proto: 103, gt: 118 }, track01: { formula: 74 }, track03: { formula: 92, gt: 120 }, track03: { formula: 72, proto: 85, gt: 95 }, track08: { formula: 73, gt: 96 }, track04: { proto: 208, gt: 236 }, track10: { gt: 85, touring: 91 }, track11: { gt: 88, touring: 97 }, track13: { gt: 94, touring: 101 }, track07: { gt: 74, touring: 77 }, track11: { gt: 78, touring: 84 }, track04: { gt: 415, proto: 371, touring: 520 }, track02: { formula: 89, gt: 115, proto: 100 }, track08: { formula: 102 }, track09: { gt: 51 }, track07: { gt: 84 } };
const dir = new URL('../data/', import.meta.url), args = process.argv.slice(2).filter((a) => a !== 'arcade'), arcade = process.argv.includes('arcade'), ids = args.length ? args : JSON.parse(readFileSync(new URL('index.json', dir))).filter((c) => !c.far && !c.open).map((c) => c.id);   // stages: stage.test.mjs
const f = (t) => (t === undefined || !isFinite(t) ? '   –  ' : `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`); let bad = 0;
for (const id of ids) {
  const t = new Track(JSON.parse(readFileSync(new URL(id + '.json', dir)))); let kink = 0; for (let i = 0; i < t.n; i++) kink = Math.max(kink, Math.abs(wrapAngle(t.th[(i + 1) % t.n] - t.th[i]))); if (kink > .5) { bad++; console.log(id, 'has a kink of', Math.round(kink * 57), 'degrees'); } let row = id; const laps = {};
  for (const spec of Object.values(MODELS)) {
    const r = new Race(t, spec, { mode: 'trial', demo: true, arcade, level: 'ace', rng: () => .5 }), e = r.player; let off = 0, wall = 0;
    while (e.laps.length < 1 && r.time < Math.max(760, r.profile.time * 1.25)) { r.step(); if (Math.abs(e.car.off) > t.hw + .9) off++; if (e.car.hit > .05) wall++; }
    if (off > 240 * Math.max(1, t.length / 14000) || wall > 30 || !e.laps.length) bad++; (laps[spec.cls] ??= []).push(e.laps[0]); row += `\n   ${spec.id.padEnd(6)} ${f(e.laps[0])} (${f(REAL[id]?.[spec.cls])}) ideal ${f(r.profile.time)} off ${(off / 240).toFixed(1)}s hit ${(wall / 240).toFixed(1)}`;
  }
  row += '\n   spread ' + Object.entries(laps).map(([c, l]) => { const d = (Math.max(...l) / Math.min(...l) - 1) * 100; return `${c} ${d.toFixed(1)}%`; }).join('  '); console.log(row);
}
const id = ids[0], t = new Track(JSON.parse(readFileSync(new URL(id + '.json', dir))));
const r = new Race(t, modelsOf('gt'), { demo: true, arcade, laps: t.length > 9000 ? 1 : 2, rng: () => .5 }); const t0 = Date.now(); while (r.table.some((e) => !e.done) && r.time < Math.max(900, r.profile.time * 1.4)) r.step();
console.log(`race ${id}: ${r.table.map((e) => `${e.pos}. #${e.team}${e.me ? '*' : ''} ${e.done ? f(e.done) : 'DNF'}`).join('  ')}  (${((Date.now() - t0) / r.time / 10).toFixed(1)} % of real time)`);
if (r.table.some((e) => !e.done)) bad++;
if (bad) { console.error(`${bad} problem(s)`); process.exit(1); }
