// node test/memory.test.mjs: a game that has been left must not stay in memory because the autopilot practised in it (its track leads to
// the whole landscape), and what was learned must still be there in the next game, finished or not.
import { readFileSync } from 'node:fs'; import { setFlagsFromString } from 'node:v8'; import { runInNewContext } from 'node:vm';
const D = new URL('../', import.meta.url).href, { Track } = await import(D + 'src/track.js'), { MODELS } = await import(D + 'src/cars.js'), { Race } = await import(D + 'src/race.js');
setFlagsFromString('--expose_gc'); const gc = runInNewContext('gc'), data = JSON.parse(readFileSync(new URL('data/track12.json', D))); let bad = 0;
const ok = (good, what) => { console.log(good ? ' ok' : 'BAD', what); if (!good) bad++; };
const race = (car, weather = 'dry') => { const r = new Race(new Track(data), MODELS[car], { mode: 'trial', aids: 0, auto: false, arcade: false, weather, rng: () => .5 }); r.autopilot(true); return r; };
// Each game in a function of its own, so that nothing here holds on to it
const play = (car, laps, weather) => { const r = race(car, weather), k = r.player.coach; while (!k.done && k.lap < laps) k.work(500); for (let i = 0; i < 60; i++) r.update(1 / 60); return { track: new WeakRef(r.track), lap: k.lap, done: k.done, best: k.best && { ...k.best, f: [...k.best.f] }, f: [...k.f], stop: [...(k.stop ?? [])], raise: k.raise }; };
const next = (car) => { const k = race(car).player.coach; return { lap: k.lap, done: k.done, best: k.best && { ...k.best, f: [...k.best.f] }, f: [...k.f], stop: [...(k.stop ?? [])], raise: k.raise }; };
const settle = async () => { for (let i = 0; i < 4; i++) { await new Promise((q) => setTimeout(q, 20)); gc(); } }, same = (a, b) => { const { track, ...x } = a; return JSON.stringify(x) === JSON.stringify(b); };
const runs = [['saloon01', 99, 'dry', 'practice finished'], ['touring01', 3, 'dry', 'left in the middle of practice'], ['gt01', 0, 'dry', 'left before the first lap'], ['bike01', 2, 'change', 'changing weather']].map(([car, laps, weather, name]) => ({ car, name, weather, was: play(car, laps, weather) }));
await settle(); for (const q of runs) ok(!q.was.track.deref(), `${q.name} (${q.car}): the game is gone from memory`);
for (const q of runs.slice(0, 2)) ok(q.was.best && same(q.was, next(q.car)), `${q.name} (${q.car}): the next game goes on from lap ${q.was.lap}`);
{ const r = race('saloon01'); r.autopilot(false); const k = r.player.coach; r.autopilot(true); ok(k === r.player.coach, 'off and on again keeps the same practice'); }
if (bad) { console.error(bad, 'problem(s)'); process.exit(1); }
