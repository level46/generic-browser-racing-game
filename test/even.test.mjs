// node test/even.test.mjs [k/n] [src folder]: does a car marked neutral (cars.js) slide over all four wheels at the limit, instead of straight on over the front ones? On an endless flat place the wheel is turned in fully:
// at a steady speed, on the gas, on the brake, with every help, arcade and simulation. Then the setup: "Stable" has to push more than "Agile". And a lap taken too fast: the car must not run wide more than it did before (up to 10 s off the road).
import { readFileSync } from 'node:fs';
const [k, n] = (process.argv[2] ?? '1/1').split('/').map(Number), D = new URL('../', import.meta.url).href, SRC = process.argv[3] ? `file://${process.argv[3]}/` : D + 'src/';
const { Track, wrapAngle } = await import(SRC + 'track.js'), { MODELS } = await import(SRC + 'cars.js'), { Race } = await import(SRC + 'race.js'), { PRESETS } = await import(SRC + 'setup.js');
const raw = JSON.parse(readFileSync(new URL('data/track07.json', D))), deg = 57.3; let bad = 0; const check = (ok, text) => { console.log(ok ? '  ok ' : ' BAD ', text); if (!ok) bad++; };
const MODEL = { axles: {}, four: { four: true }, full: { full: true }, plus: { plus: true } }, pad = (id, arcade, aids, way, kmh, setup = null, model = 'axles') => {
  const t = new Track(raw), r = new Race(t, MODELS[id], { mode: 'free', aids, arcade, setup, ...MODEL[model], rng: () => .5 }), c = r.player.car, u0 = kmh / 3.6; for (let i = 0; i < 930; i++) r.update(1 / 60);
  t.surface = () => 0; t.slope.fill(0); t.crest.fill(0); t.lkap.fill(0); c.walls = c.verge = () => {}; c.place(500, 0, u0); let front = 0, rear = 0, n = 0, most = 0;
  for (let k = 0; k < 240 * (way ? 2.3 : 4); k++) {
    const keep = Math.max(0, Math.min(1, (u0 - c.u) * .5 + .25)), late = k > 240; c.step(1 / 240, { steer: Math.min(1, k / 190), throttle: late && way ? +(way > 0) : keep, brake: late && way < 0 ? .35 : 0, handbrake: 0, gear: 0 });
    if (k > 300) { front += Math.abs(c.slipF); rear += Math.abs(c.slipR); n++; most = Math.max(most, Math.abs(c.slipR)); }
  }
  return { push: (front - rear) / n * deg, rear: rear / n * deg, most: most * deg };
};
const cars = Object.values(MODELS).filter((m) => m.neutral && !m.bike).map((m) => m.id).filter((_, i) => i % n === k - 1), ways = [[0, 90], [0, 180], [1, 90], [-1, 150]];
for (const arcade of [true, false]) for (const aids of [0, 1, 2]) {
  const all = cars.flatMap((id) => ways.map(([w, v]) => ({ id, w, ...pad(id, arcade, aids, w, v) }))), push = all.map((x) => x.push), most = all.map((x) => x.most), wrong = all.filter((x) => Math.abs(x.push) > (aids ? 2.7 : 4.5) || x.most > (aids ? 11 : 24));
  check(!wrong.length, `${arcade ? 'arcade' : 'simulation'}, help ${aids}: front slides ${Math.min(...push).toFixed(1)}° to ${Math.max(...push).toFixed(1)}° more than the rear, rear never beyond ${Math.max(...most).toFixed(1)}°${wrong.map((x) => ` ${x.id}/${x.w}`).join('')}`);
}
// the other models, in the simulation: neutral with some help and with none at all, where only tyres and differential hold the car (EVEN4 in wheels.js)
const slid = (id, model) => { const t = new Track(raw), c = new Race(t, MODELS[id], { mode: 'free', aids: 0, arcade: false, ...MODEL[model], rng: () => .5 }).player.car; c.neutral = c.spec.neutral; t.surface = () => 0; t.slope.fill(0); t.crest.fill(0); t.lkap.fill(0); c.walls = c.verge = () => {}; c.place(500, 0, 19.4); const seen = []; let top = 0; for (let k = 0; k < 960; k++) { const b = -Math.atan2(c.v, Math.max(1, c.u)); seen.push(b); const was = seen.length > 48 ? seen.shift() : 0; c.step(1 / 240, { steer: Math.max(-1, Math.min(1, .7 - Math.max(0, was - .06) * 4)), throttle: was > .35 ? .3 : k > 192 ? 1 : .4, brake: 0, handbrake: 0, gear: 0 }); top = Math.max(top, Math.abs(b)); } return top * deg; };
for (const model of ['four', 'full', 'plus']) for (const aids of [0, 1]) {
  const few = cars.filter((_, i) => i % 2 === 0), all = few.flatMap((id) => ways.map(([w, v]) => ({ id, w, ...pad(id, false, aids, w, v, null, model) }))), push = all.map((x) => x.push).sort((a, b) => a - b), wrong = all.filter((x) => Math.abs(x.push) > 5.5 || x.most > 60), mid = push[push.length >> 1], tops = aids ? [0] : few.map((id) => slid(id, model));
  check(!wrong.length && Math.abs(mid) < 2 && Math.max(...tops) < 50, `${model}, simulation, help ${aids}: front slides ${push[0].toFixed(1)}° to ${push.at(-1).toFixed(1)}° more than the rear, ${mid.toFixed(1)}° in the middle${aids ? '' : `; full throttle in a bend, caught 0.2 s late: up to ${Math.max(...tops).toFixed(0)}°`}${wrong.map((x) => ` ${x.id}/${x.w}:${x.push.toFixed(1)}/${x.most.toFixed(0)}`).join('')}`);
}
for (const id of ['super02', 'dream01']) { const [st, no, ag] = ['Stable', 'Standard', 'Agile'].map((p) => pad(id, true, 1, 0, 120, PRESETS[p]).push); check(st > no + .3 && no >= ag - .01, `${id}: front slides more by ${st.toFixed(1)}° "Stable", ${no.toFixed(1)}° "Standard", ${ag.toFixed(1)}° "Agile"`); }
// a lap taken faster than the bends allow, by somebody who watches where the car goes, not where its nose points
for (const arcade of [true, false]) for (const id of ['super02', 'dream01', 'dream02', 'gt02', 'saloon01', 'legend01', 'road01', 'fifties02'].filter((_, i) => i % n === k - 1)) {
  const t = new Track(raw), r = new Race(t, MODELS[id], { mode: 'trial', aids: 1, arcade, rng: () => .5 }), e = r.player, c = e.car; let x = 0, off = 0, push = 0, n = 0, turns = 0, was = 0, dir = 0;
  while (!e.laps.length && r.time < r.profile.time * 1.7) {
    const j = t.at(c.i + Math.round((8 + c.u * .45) / t.ds)), dx = t.lx[j] - c.x, dz = t.lz[j] - c.z, v = r.guide.v[t.at(c.i + Math.round((4 + c.u * .15) / t.ds))] * 1.05, w = Math.max(-1, Math.min(1, Math.atan(c.L * 2.2 * Math.sin(wrapAngle(Math.atan2(dz, dx) - c.th - Math.atan2(c.v, Math.max(4, c.u)))) / Math.hypot(dx, dz)) / c.lockAt(c.u)));
    x += Math.max(-.09, Math.min(.09, w - x)); Object.assign(r.input, { steer: x, throttle: c.u < v ? 1 : 0, brake: c.u > v + 1 ? .8 : 0 }); r.update(1 / 60);
    if (Math.abs(t.lkap[c.i]) > .006 && Math.abs(c.slipF) > c.peak * .8) { push += (Math.abs(c.slipF) - Math.abs(c.slipR)) * deg; n++; } const go = c.steer - was; was = c.steer; if (Math.abs(go) > .006 && Math.sign(go) !== dir) { turns++; dir = Math.sign(go); } if (Math.abs(c.off) > t.hw + 1) off++;
  }
  check(e.laps[0] && off < 600, `${id}, ${arcade ? 'arcade' : 'simulation'}, a lap too fast: front slides ${(push / Math.max(1, n)).toFixed(1)}° more at the limit (${(n / 60).toFixed(0)} s), ${(off / 60).toFixed(1)} s off the road, wheel turned back ${turns} times, lap ${e.laps[0]?.toFixed(1)}`);
}
if (bad) process.exit(1);
