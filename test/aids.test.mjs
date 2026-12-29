// node test/aids.test.mjs: the driving help "Only ABS and traction" (aids 3) in every model: wheels lock and spin no more than with some help, and the steering that
// reaches the car is the player's own, as without help. The autopilot takes over and gives it back.
import { readFileSync } from 'node:fs';
const D = new URL('../', import.meta.url).href, { Track } = await import(D + 'src/track.js'), { MODELS } = await import(D + 'src/cars.js'), { Race } = await import(D + 'src/race.js');
const load = (id) => new Track(JSON.parse(readFileSync(new URL(`data/${id}.json`, D)))), T = { track12: load('track12'), track18: load('track18') }; let bad = 0;
const ok = (good, what) => { console.log(good ? ' ok ' : 'FAIL', what); if (!good) bad++; };
const KINDS = { arcade: { arcade: true }, axles: {}, four: { four: true }, full: { full: true }, plus: { full: true, plus: true } }, BIKE = { axles: {}, full: { ride: 'full' }, plus: { ride: 'plus' } };
const race = (car, o, aids, id = 'track12') => new Race(T[id], MODELS[car], { mode: 'free', aids, auto: true, rng: () => .5, ...o });
// Pulls away with everything, then brakes with everything, straight on. The most wheelspin and locking, and the greatest difference between the steering asked for and what the car got
const drive = (car, o, aids, keyed, id) => { const r = race(car, o, aids, id), c = r.player.car, step = c.step; let spin = 0, lock = 0, bent = 0, ask = 0; c.step = function (dt, inp, ...x) { if (!inp.hold && c.down <= 0) bent = Math.max(bent, Math.abs(inp.steer - ask)); return step.call(this, dt, inp, ...x); };
  for (let k = 0; k < 60 * 9; k++) { const go = k < 300; ask = keyed ? 0 : k % 50 < 25 ? .06 : -.06; Object.assign(r.player.input, { steer: ask, throttle: go ? 1 : 0, brake: go ? 0 : 1, keyed, pad: !keyed }); r.update(1 / 60); r.events.length = 0; if (Math.abs(c.u) > 4) spin = Math.max(spin, c.spin); if (c.u > 4) lock = Math.max(lock, c.lockup); } return { spin, lock, bent }; };
let slid = 0;
for (const [car, kinds] of [['touring01', KINDS], ['formula01', KINDS], ['bike01', BIKE]]) for (const [name, o] of Object.entries(kinds)) for (const keyed of [false, true]) {
  const a = drive(car, o, 3, keyed), n = drive(car, o, 0, keyed), m = drive(car, o, 1, keyed); slid += n.spin > .05 || n.lock > .05; ok(a.spin < m.spin + .05 && a.spin < .5 && a.lock < m.lock + .02 && a.bent < 1e-9, `${car} ${name}, ${keyed ? 'keys' : 'stick'}: wheelspin ${a.spin.toFixed(2)} (some help ${m.spin.toFixed(2)}, none ${n.spin.toFixed(2)}), locking ${a.lock.toFixed(2)} (none ${n.lock.toFixed(2)}), steering changed by ${a.bent.toFixed(3)}`);
}
ok(slid > 8, `without help wheels spin or lock in ${slid} of 26 runs`); ok(drive('bike01', {}, 1, true).bent > .001, 'with some help the steering is changed');
{ const a = drive('touring01', {}, 3, false, 'track18'), n = drive('touring01', {}, 0, false, 'track18'); ok(Math.abs(a.bent - n.bent) < .02, `on a stage the steering is as without help (${a.bent.toFixed(3)}, ${n.bent.toFixed(3)})`); }
{ const r = race('touring01', {}, 3), c = r.player.car; ok(c.holds && c.aids === 0 && r.player.aids === 0, 'the car holds its wheels and has no other help'); r.autopilot(true); ok(c.aids === 2, 'the autopilot drives with full help'); r.autopilot(false); ok(c.aids === 0 && c.holds, 'and gives the setting back'); }
{ const r = race('touring01', {}, 3, 'track12'), s = new Race(T.track12, MODELS.touring01, { mode: 'race', aids: 3, rivals: 3, rng: () => .5, second: { spec: MODELS.touring02, team: 3, aids: 0 } }); ok(s.players[0].car.holds && !s.players[1].car.holds && s.entries.every((e) => e.me || !e.car.abs), 'two players each have their own, the rivals theirs'); }
if (bad) { console.error(bad, 'problem(s)'); process.exit(1); }
