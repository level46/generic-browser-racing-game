// node test/pilot.test.mjs [track,..] [car,..] [arcade|sim] [weather]: the autopilot's laps against the calculated ideal
// one; it has to stay on the road (the superbike in arcade may run wide in one bend), and its laps may not become anyone's best.
import { readFileSync } from 'node:fs';
const D = new URL('../', import.meta.url).href, { Track } = await import(D + 'src/track.js'), { MODELS } = await import(D + 'src/cars.js'), { Race } = await import(D + 'src/race.js');
const [,, ids = 'track12,track01,track03', cars = 'formula01,gt01,touring03,bike01', how = 'both', weather = 'dry'] = process.argv; let bad = 0;
for (const id of ids.split(',')) { const t = new Track(JSON.parse(readFileSync(new URL(`data/${id}.json`, D))));
  for (const car of cars.split(',')) for (const arcade of how === 'both' ? [true, false] : [how !== 'sim']){
    const r = new Race(t, MODELS[car], { mode: 'trial', aids: 0, auto: false, arcade, weather, rng: () => .5 }), e = r.player, c = e.car; r.autopilot(true); while (!e.coach.done) e.coach.work(5000); r.autopilot(false); r.autopilot(true); const where = {}; let off = 0, falls = 0, hits = 0, was = false, u0 = 0;
    const N = t.open ? 1 : 2; while (e.laps.length < N && r.time < 1500) { r.update(1 / 60); if (Math.abs(c.off) > t.hw + .3) { off++; const k = t.corner(c.i); where[k] = (where[k] ?? 0) + 1; } const d = c.down > 0; if (d && !was) falls++; was = d; if (c.hit > .25) hits++; }
    const lap = e.laps.at(-1), over = lap / e.pace.time - 1, no = !lap || falls || hits > 6 || off > (t.open || car === "bike01" && arcade ? 90 : 8) || over > (t.open ? .14 : .09) || e.best < Infinity && !t.open || e.bestLap; if (no) bad++;
    r.autopilot(false); const back = e.done ? !!e.pilot : c.aids === 0 && c.auto === false && !e.pilot;      // past the finish of a stage it keeps the wheel if (!back) bad++;
    console.log(no || !back ? 'BAD' : ' ok', id.padEnd(12), car.padEnd(9), arcade ? 'arcade' : 'sim   ', (lap?.toFixed(1) ?? 'DNF').padStart(6), 'ideal', e.pace.time.toFixed(1), `${(over * 100).toFixed(1)}%`, 'off', (off / 60).toFixed(1), 'hits', hits, 'falls', falls, 'in practice', e.coach.best.time.toFixed(1), 'lost', e.coach.best.lost.toFixed(1), Object.entries(where).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, n]) => `${k}:${n}`).join(' '));
  } }
if (bad) { console.error(bad, 'problem(s)'); process.exit(1); }
