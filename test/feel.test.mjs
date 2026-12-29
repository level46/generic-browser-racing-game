// node test/feel.test.mjs [cars|roads] [k/n]: does everything still drive alike? Every car on a circuit and on a mountain road, every track with a prototype and an old one, all with help "some",
// driven by the person of stick.test.mjs. The lists come from the game's own data: whatever is added is checked too, without anyone thinking of it. k/n: only that part of it.
// The yardstick are the fastest prototypes and formula cars: half a metre to 0.8 m from the line on average, never off the road. On the wide banked ovals more is fine.
import { readFileSync } from 'node:fs'; import { execFile } from 'node:child_process';
import { MODELS } from '../src/cars.js';
const [what = 'all', cutTo = '1/1'] = process.argv.slice(2), [k, n] = cutTo.split('/').map(Number), at = (p) => new URL(p, import.meta.url), tracks = JSON.parse(readFileSync(at('../data/index.json'))).filter((c) => !c.far).map((c) => { const d = JSON.parse(readFileSync(at(`../data/${c.id}.json`))); return { ...c, d }; });
const { Track } = await import('../src/track.js'), jobs = [];
if (what !== 'roads') for (const m of Object.values(MODELS)) if (!m.bike) for (const t of ['track10', 'track18']) jobs.push({ t, car: m.id, line: .97, off: .012 });
if (what !== 'cars') for (const c of tracks) { const t = new Track(c.d), loose = t.made.bite < 1; for (const car of loose ? ['rally01', 'classic01'] : ['proto02', 'legend01']) jobs.push({ t: c.id, car, ...(loose ? { line: 2, off: .045 } : { line: t.banked ? 2.8 : .95, off: .012 }) }); }      // on gravel a car is meant to slide
let bad = 0, count = 0; const lines = [];
for (const j of jobs.filter((_, i) => i % n === k - 1)) {
  const out = await new Promise((ok) => execFile(process.execPath, [at('./stick.test.mjs').pathname, j.t, j.car, '1'], (_, o) => ok(o))), m = /aids 1\s+(\S+) ideal (\d+) off ([\d.]+) hit ([\d.]+) resets (\d+) line ([\d.]+)/.exec(out), [time, ideal, off, hit, resets, line] = m ? m.slice(1).map(Number) : []; count++; lines.push(line);
  if (!(time < ideal * 1.3 && off <= Math.max(1, j.off * time) && hit <= 1 && !resets && line <= j.line)) { bad++; console.log(` BAD  ${j.car} on ${j.t}: ${m ? `${time} s (ideal ${ideal}), ${off} s off the road, ${hit} s against something, ${resets} times put back, ${line} m from the line` : 'no result'}`); }
}
console.log(`${bad ? ' BAD ' : '  ok '} ${count} drives, ${Math.min(...lines)} to ${Math.max(...lines)} m from the line`); if (bad) process.exit(1);
