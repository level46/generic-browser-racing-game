// node test/stage.test.mjs [stage ...]: every rally car drives every stage alone; checks that it stays on the road,
// flies at the jumps and lands, that the pace notes make sense, and compares with the rivals' times.
import { readFileSync } from 'node:fs';
import { Track } from '../src/track.js'; import { MODELS, isRally, modelsOf } from '../src/cars.js'; import { Race } from '../src/race.js'; import { paceNotes, CoDriver } from '../src/notes.js';
const cls = process.argv.find((a) => a.startsWith('cls='))?.slice(4); if (cls) process.argv.splice(process.argv.indexOf(`cls=${cls}`), 1);      // on the hill climb: another class of cars
const dir = new URL('../data/', import.meta.url), read = (id) => JSON.parse(readFileSync(new URL(id + '.json', dir))), ids = process.argv.slice(2).length ? process.argv.slice(2) : JSON.parse(readFileSync(new URL('index.json', dir))).filter((c) => !c.far && c.open).map((c) => c.id); let bad = 0; const f = (t) => (t ? `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}` : 'DNF');
for (const id of ids) {
  const t = new Track(read(id)), N = paceNotes(t); let row = `${id} ${(t.length / 1000).toFixed(1)} km, ${N.length} notes, grades ${[1, 2, 3, 4, 5, 6].map((g) => N.filter((c) => c.grade === g).length).join('/')}, hairpins ${N.filter((c) => c.hairpin).length}`;
  for (const spec of Object.values(MODELS).filter((m) => (cls ? m.cls === cls : isRally(m.id)))) {
    const r = new Race(t, [spec, ...modelsOf(spec.cls).filter((m) => m !== spec)], { demo: true, level: 'ace', rng: () => .5 }), e = r.player, c = e.car, co = new CoDriver(t); let off = 0, wall = 0, fly = 0, high = 0, calls = 0, top = 0, n = 0;
    while (!e.done && r.time < Math.max(1100, r.profile.time * 1.5)) { r.step(); if (n++ % 24 === 0 && co.update(c.i, c.u)) calls++; if (Math.abs(c.off) > t.hw + .4) off++; if (c.hit > .05) wall++; if (c.h > .1) fly++; high = Math.max(high, c.h); top = Math.max(top, c.u); }
    const after = r.time; while (r.time < after + 12) r.step(); const rest = Math.abs(c.u) < 1;
    const no = !e.done || off / 240 > e.done * .03 || wall / 240 > e.done * .008 || high > 3 || !rest || calls < N.length / 6; if (no) bad++;
    row += `\n  ${no ? 'BAD' : ' ok'} ${spec.id.padEnd(8)} ${f(e.done)} P${e.pos} ideal ${f(r.profile.time)} best rival ${f(Math.min(...r.field.map((q) => q.times[3])))} last ${f(Math.max(...r.field.map((q) => q.times[3])))} top ${(top * 3.6).toFixed(0)} off ${(off / 240).toFixed(1)} wall ${(wall / 240).toFixed(1)} air ${(fly / 240).toFixed(1)}s ${high.toFixed(2)}m calls ${calls}`;
  } console.log(row);
}
if (bad) { console.error(`${bad} problem(s)`); process.exit(1); }
