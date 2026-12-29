// node test/brakes.test.mjs: the brake pedal means the same in every car. Fully pressed, each one uses all the grip its tyres have, at any speed; half pressed, about nine tenths of it.
// How short a car stops is then a matter of its tyres and downforce alone. No arguments; every car, equal and with real performance, simulation and arcade.
import { Car, DT } from '../src/physics.js'; import { MODELS, easy } from '../src/cars.js'; import { real } from '../src/real.js';
const z = new Proxy({}, { get: () => 0 }), G = 9.81, STRONG = { aeroF: 0, latF: 1, latR: 1, longF: 1, longR: 1, biteF: 1, biteR: 1, kerb: 0, travel: 1.9, bias: .58, brake: 6, diff: 0, low: 1 };
const road = { made: { grips: [1, .97, .5, .4], bite: 1, roll: 0 }, n: 10, ds: 1, length: 1e9, open: false, hw: 5, w: 5, data: {}, x: z, z, th: z, nx: z, nz: z, slope: z, crest: z, wl: z, wr: z, y: z, lkap: z, line: z, start: 0, locate: () => ({ i: 0, s: 5e8, off: 0, along: 0 }), surface: () => 0, lerp: () => 1e9, heading: () => 0, at: () => 0, road: () => 0 };
// g, over a fifth of a second, a tenth after the pedal went down
const slows = (s, v, brake) => { const c = new Car(road, s, {}); c.place(0, 0, v); c.aids = 1; let from = 0; for (let i = 0; i < 72; i++) { if (i === 24) from = c.u; c.step(DT, { steer: 0, throttle: 0, brake }); } return (from - c.u) / (48 * DT) / G; };
let bad = 0, n = 0; const half = [], full = [];
for (const m of Object.values(MODELS)) for (const [how, s] of [['equal', m], ['real', real(m)], ['arcade', easy(m)]]) for (const v of [25, 45, .85 * m.vmax]) {
  if (v > .86 * m.vmax) continue; const most = slows({ ...s, tu: { ...STRONG, aeroF: s.b / (s.a + s.b) } }, v, 1), f = slows(s, v, 1) / most, h = slows(s, v, .5) / most; n++; full.push(f); half.push(h);
  if (f < .985 || h < .86 || h > 1.03) { bad++; console.log(` BAD  ${m.id} ${how} at ${(v * 3.6).toFixed(0)} km/h: ${(f * 100).toFixed(0)} % of its grip with the pedal down, ${(h * 100).toFixed(0)} % with half of it`); }
}
const span = (a) => `${(Math.min(...a) * 100).toFixed(0)} to ${(Math.max(...a) * 100).toFixed(0)} %`;
console.log(`${bad ? ' BAD ' : '  ok '} ${n} cases: pedal down ${span(full)} of the grip, half of it ${span(half)}`); if (bad) process.exit(1);
