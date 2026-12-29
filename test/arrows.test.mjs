// node test/arrows.test.mjs: the direction arrows on circuits and in cities, over two laps and across the finish line.
import { readFileSync } from 'node:fs';
import { Track } from '../src/track.js'; import { CoDriver } from '../src/notes.js';
let bad = 0; const dir = new URL('../data/', import.meta.url), read = (id) => JSON.parse(readFileSync(new URL(`${id}.json`, dir)));
for (const { id } of read('index').filter((c) => !c.open && !['track06', 'track22'].includes(c.id))) {      // the ovals have no bend worth an arrow
  const t = new Track(read(id)), co = new CoDriver(t), n = t.n, own = co.own, seen = [new Set(), new Set(), new Set()], calls = [0, 0, 0]; let wrong = 0, line = 0;
  // a bend is judged as a whole: a double one may be straight in the middle
  for (let s = -5; s < n * 2; s++) { const i = (s + n) % n, lap = s < 0 ? 0 : s < n ? 1 : 2; if (co.update(i, 50)) calls[lap]++; const c = co.now; if (!c) continue; seen[lap].add(c.i % n); if (co.dist > 260 || co.dist < 0) wrong++; let k = 0; for (let q = c.i; q <= c.end; q++) k += t.kap[q % n] / (c.end - c.i + 1); if (c.i >= n) line++; if (!c.jump && Math.abs(k) > 1 / 200 && (k > 0) !== (c.dir === 'right')) wrong++; }
  const first = co.notes[0].i * t.ds < 200, ok = own > 0 && !wrong && seen[1].size >= own - 1 && seen[2].size >= own - 1 && Math.abs(calls[1] - calls[2]) <= 1 && (!first || line > 0); if (!ok) bad++;
  console.log(`${ok ? ' ok ' : 'BAD '} ${id.padEnd(14)} ${own} bends, shown ${seen[1].size} and ${seen[2].size}, spoken ${calls[1]} and ${calls[2]}`);
}
if (bad) { console.error(bad, 'problem(s)'); process.exit(1); }
