// node test/rider.test.mjs [track ...]: a motorcycle ridden by a person: reacts a third of a second late, moves the hand at a
// limited speed and not quite exactly. With driving help the lap has to work out, from a right-hander into a left-hander too.
import { readFileSync } from 'node:fs';
import { Track, wrapAngle } from '../src/track.js'; import { MODELS } from '../src/cars.js'; import { Race } from '../src/race.js';
let bad = 0; const ok = (v, t) => { console.log(v ? '  ok ' : '  BAD', t); if (!v) bad++; }, load = (id) => new Track(JSON.parse(readFileSync(new URL(`../data/${id}.json`, import.meta.url))));
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : ['track10', 'track12']) for (const aids of [2, 1]) for (const late of [.3, .4]) {
  const t = load(id), r = new Race(t, MODELS[aids === 2 ? 'bike01' : 'bike02'], { mode: 'trial', aids, rng: () => .5 }), e = r.player, c = e.car, seen = []; let q = 7919, hand = 0, aim = 0, f = 0, mis = 0, off = 0, falls = 0; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  while (e.laps.length < 1 && r.time < Math.max(400, t.length / 25)) {
    if (f++ % 6 === 0) { mis += (rnd() - .5) * .12 - mis * .15; const look = 7 + c.u * .62, j = t.at(c.i + Math.round(look / t.ds)), dx = t.lx[j] - c.x, dz = t.lz[j] - c.z; seen.push(c.leanFor(2 * Math.sin(wrapAngle(Math.atan2(dz, dx) - c.th)) / Math.hypot(dx, dz) * 1.1, Math.max(5, c.u)) * (1 + mis) + mis * .4); }
    aim = seen[Math.max(0, seen.length - 1 - Math.round(late * 10))]; hand += Math.max(-.075, Math.min(.075, (aim - hand) * .25)); r.input.steer = Math.max(-1, Math.min(1, hand));
    const v = r.guide.v[t.at(c.i + Math.round((4 + c.u * (.1 + late)) / t.ds))] * (aids === 2 ? .92 : .9); r.input.throttle = aids === 2 || c.u < v ? 1 : 0; r.input.brake = aids < 2 && c.u > v + 2 ? Math.min(1, (c.u - v) * .15) : 0; r.update(1 / 60); if (Math.abs(c.off) > t.hw + .6) off++; if (c.fell) { falls++; c.fell = false; }
  }
  ok(e.laps.length && off < 96 * Math.max(1, t.length / 7000) && falls <= (aids === 2 ? 0 : Math.max(1, t.length / 7000)), `${id}, help ${aids}, ${late} s late: ${e.laps[0]?.toFixed(1)} off ${(off / 60).toFixed(1)} s falls ${falls}`);
}
// the help does not hold the bike on its line: whoever steers to the side gets there
{ const t = load('track12'); for (const aids of [2, 1]) { const go = (st) => { const r = new Race(t, MODELS.bike01, { mode: 'trial', aids, rng: () => .5 }), c = r.player.car; while (r.time < .5) r.step(); c.place(1300, 0, 50); Object.assign(r.input, { steer: st, throttle: .4 }); for (let i = 0; i < 360; i++) r.step(); return c.off; }, a = go(0), b = go(.6); ok(Math.abs(b - a) > 2, `help ${aids}: steering to the side for 1.5 s goes ${Math.abs(b - a).toFixed(1)} m over`); } }
// keys: a person who simply holds the key down for as long as the road bends, a quarter of a second late, in a car or on a motorcycle
for (const [k, fn] of [['addEventListener', () => {}]]) globalThis[k] ??= fn; Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true }); const { Input } = await import('../src/input.js');
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : ['track10', 'track12']) for (const [car, aids] of [['bike01', 2], ['bike02', 1], ['gt01', 2], ['gt01', 1], ['formula01', 1], ['touring03', 1]]) {
  const t = load(id), r = new Race(t, MODELS[car], { mode: 'trial', aids, rng: () => .5 }), e = r.player, c = e.car, inp = new Input({}), seen = []; inp.enabled = true; let off = 0, taps = 0, was = 0; const key = (n, d) => (d ? inp.keys.add(n) : inp.keys.delete(n));
  while (e.laps.length < 1 && r.time < Math.max(400, t.length / 20)) {
    const j = t.at(c.i + Math.round((6 + c.u * .55) / t.ds)), dx = t.lx[j] - c.x, dz = t.lz[j] - c.z, kap = 2.2 * Math.sin(wrapAngle(Math.atan2(dz, dx) - Math.atan2(c.u * Math.sin(c.th) + c.v * Math.cos(c.th), c.u * Math.cos(c.th) - c.v * Math.sin(c.th) + 1e-6))) / Math.hypot(dx, dz); seen.push(c.spec.bike ? c.leanFor(kap, Math.max(5, c.u)) : c.L * kap * 1.1 / c.lockAt(c.u));
    const x = seen[Math.max(0, seen.length - 16)], q = Math.abs(x) > .2 ? Math.sign(x) : 0; if (q && q !== was) taps++; was = q; key('ArrowRight', q > 0); key('ArrowLeft', q < 0); const v = r.guide.v[t.at(c.i + Math.round((4 + c.u * .35) / t.ds))] * .92; key('ArrowUp', aids === 2 || c.u < v); key('ArrowDown', aids < 2 && c.u > v + 2);
    inp.poll(1 / 60, r.input, c.u, !!c.spec.bike); r.update(1 / 60); if (Math.abs(c.off) > t.hw + .6) off++;
  }
  ok(e.laps.length && off < 60 * Math.max(1, t.length / 7000), `${id}, keys, ${car}, help ${aids}: ${e.laps[0]?.toFixed(1)} off ${(off / 60).toFixed(1)} s, ${(taps / r.time).toFixed(1)} presses a second`);
}
{ const t = load('track12'); for (const car of ['bike01', 'gt01']) for (const aids of [2, 1]) { const go = (st) => { const r = new Race(t, MODELS[car], { mode: 'trial', aids, rng: () => .5 }), c = r.player.car, inp = new Input({}); while (r.time < .5) r.step(); c.place(1300, 0, 50); inp.keys.add('ArrowUp'); if (st) inp.keys.add('ArrowRight'); for (let i = 0; i < 72; i++) { inp.poll(1 / 60, r.input, c.u, !!c.spec.bike); r.input.throttle = .4; r.update(1 / 60); } return c.off; }, a = go(0), b = go(1); ok(Math.abs(b - a) > 1.8, `keys, ${car}, help ${aids}: holding a key for 1.2 s goes ${Math.abs(b - a).toFixed(1)} m over`); } }
if (bad) { console.error(bad, 'problem(s)'); process.exit(1); }
