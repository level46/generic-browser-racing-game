// Tyres and brakes that get warm: the fourth model of a car, "full physics plus" (rig.js and this). Each tyre has a tread, which follows within seconds what it rubs off, and a core, which takes a lap or more.
// Where they are too cold or too hot they hold less, and the air in them presses more the warmer they are. No three.js.
// A tyre is made for its car: what it takes to keep it at its best is what this car rubs off in an ordinary lap (SHARE), so slow and fast cars both get there. Temperatures in °C.
import { G } from './track.js'; import { barOf } from './setup.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const AIR = 22;
// heat: how strongly rubbing warms the tread, tread, core: seconds they take, road: how much of it road and air take away again, roll: what the core gets from being bent, air: what it loses, rain: how much more a wet road cools, damp: how much cooler a tyre works best on a wet road (°C).
// mix: the tread's part in what counts for the grip. bite, loss, more: what a bar more or less does to the stiffness, to the grip (by its square), to the warmth from being bent. grain, burn: how much faster a tyre wears that is much too cold, or too hot. spare: a pedal asks for more than the tyres hold; drivers slow down for the bends once the brakes have lost more than that
export const HEAT = { heat: .8, tread: 14, core: 80, road: 1, roll: .14, air: .2, rain: 1.4, damp: 30, mix: .5, grain: .25, burn: 1.2, spare: 1.6, bite: .35, loss: .35, more: .8 };
// The tyres by kind: best (°C), what they lose at most when cold and when hot, and how far from the best that takes (°C), how warm they are at the start of a race (share of the way to the best)
const KIND = { slick: [90, .15, .13, 46, 50, .55], race: [85, .12, .12, 46, 50, .5], old: [72, .09, .1, 48, 50, .5], gravel: [62, .06, .08, 48, 55, .5], road: [58, .06, .11, 48, 48, .5] };
// kind of tyre, and what a wheel rubs off in an ordinary lap, as a share of the power with which the tyre holds the car in a bend (measured with the autopilot on a short and a fast circuit)
const SHARE = { formula: ['slick', .0165], proto: ['slick', .0255], gt: ['slick', .0285], v8: ['slick', .0245], saloon: ['race', .029], touring: ['race', .0265], club: ['race', .0265], hill: ['race', .025], legend: ['old', .04], prewar: ['old', .062], fifties: ['old', .045], classic: ['old', .025], rally: ['gravel', .024], super: ['road', .039], dream: ['road', .032], road: ['road', .02], bike: ['race', .035], gp: ['slick', .036], stroke: ['road', .02], stroke02: ['road', .007] };
// The brakes by kind: from how many °C they bite fully, from where they fade and over how many °C, how much they lose when cold and when they have faded, J that warm the brakes of one kg of car by 1 °C, how they cool standing and per m/s (1/s), how warm they are at the start
const DISC = { carbon: [260, 880, 300, .3, .7, 10, .006, .00042, 300], steel: [120, 620, 260, .12, .75, 12, .004, .0003, 180], road: [40, 420, 260, 0, .8, 11, .003, .00028, 60], drum: [40, 380, 220, 0, .8, 12, .003, .0004, 60] };
const BRAKE = { formula: 'carbon', proto: 'carbon', v8: 'carbon', hill: 'carbon', gt: 'steel', saloon: 'steel', touring: 'steel', club: 'steel', legend: 'steel', rally: 'steel', prewar: 'drum', fifties: 'drum', gp: 'carbon', bike: 'steel', stroke: 'drum' };
// what a compound changes: warms up more quickly, and works best cooler
const COMPOUND = { soft: [1.1, -5], hard: [.92, 6] };
function build(c) {
  const s = c.spec, [kind, part] = SHARE[s.id] ?? SHARE[s.cls] ?? SHARE.road, [best, cold, hot, wc, wh, start] = KIND[kind]; let v = 20; for (let k = 0; k < 20; k++) v = Math.sqrt(Math.min(s.vmax ** 2, s.mu * (G + .6 * s.clA * v * v / s.mass) * 80));      // through a bend of 80 m
  const P = part * s.mu * (s.mass * G + .6 * s.clA * v * v) / 4 * v, front = s.bike ? .88 : 2 * (.5 + .85 * (.77 - .31 * s.drive - .5)), down = .6 * s.clA * 3025;      // the driven wheels work harder; the tyres of an axle are chosen for that, but not for all of it
  return { best, cold, hot, wc, wh, begin: start, P: [P * front, P * (2 - front)], v, bar: barOf(s) + 1, power: .5 + .35 * down / (down + s.mass * G), T: [0, 0, 0, 0], K: [0, 0, 0, 0], g: [1, 1, 1, 1], disc: DISC[BRAKE[s.cls] ?? 'road'], B: [0, 0, 0, 0], stop: [1, 1, 1, 1], scrub: 1, bite: [1, 1, 1, 1], p: [0, 0, 0, 0], n: 0 };
}
// tyres of this warmth on the car: from (share of the way to their best; without it as a crew hands them out)
export function warmUp(c, from = null) { const had = c.heat, h = (c.heat = build(c)), t = AIR + (h.best - AIR) * (from ?? h.begin) + (c.sphere?.more ?? 0) * (1 - (from ?? h.begin)); h.T.fill(t); h.K.fill(t); if (had) h.B = had.B; else h.B.fill(h.disc[8]); hold(c, [1, 1, 1, 1]); }      // new tyres, but the same brakes
// What the warmth does. N: load of each wheel, for the mean of the car: c.warm is its grip against tyres at their best, c.eager what a driver makes of that in a bend.
function hold(c, N) {
  const h = c.heat, wet = c.sky?.wet ?? 0, best = h.best + (COMPOUND[c.rubber]?.[1] ?? 0) - HEAT.damp * wet; let sum = 0, all = 0, wear = 0; const [lo, hi, span, weak, most] = h.disc;
  for (let n = 0; n < 4; n++) {
    const d = h.T[n] * HEAT.mix + h.K[n] * (1 - HEAT.mix) - best, off = d < 0 ? h.cold * (1 - Math.exp(-((d / h.wc) ** 2))) : h.hot * (1 - Math.exp(-((d / h.wh) ** 2)));
    const p = (h.p[n] = h.bar * ((h.K[n] + 273) / (best + 273) - 1)), set = c.tu.bar?.[n >> 1] ?? 0; h.g[n] = (1 - off) * (1 - clamp(HEAT.loss * (p * p + 2 * p * set), -.02, .06)); h.bite[n] = 1 + clamp(HEAT.bite * p, -.2, .2); sum += h.g[n] * N[n]; all += N[n];
    const x = clamp((h.B[n] - hi) / span, 0, 1); h.stop[n] = 1 - weak * clamp((lo - h.B[n]) / (lo - AIR), 0, 1) - most * x * x * (3 - 2 * x); wear += N[n] * (d < 0 ? HEAT.grain * Math.min(1, (d / h.wc) ** 2) : HEAT.burn * Math.min(2, (d / h.wh) ** 2));
  }
  if (all > 0) { c.warm = sum / all; h.scrub = 1 + wear / all; } const left = .3 * (h.stop[0] + h.stop[1]) + .2 * (h.stop[2] + h.stop[3]); c.eager = c.warm ** h.power * Math.min(1, left * HEAT.spare) ** .5;
}
// One step: Q (W) is what each wheel rubs off, N its load, D (W) what its brake turns into warmth.
export function heat(c, dt, Q, N, D) {
  const h = c.heat, u = Math.abs(c.u) / h.v, wet = c.sky?.wet ?? 0, gain = HEAT.heat * (COMPOUND[c.rubber]?.[0] ?? 1), up = h.best - AIR, cool = HEAT.road * (.35 + .65 * Math.min(1.6, u)) * (1 + HEAT.rain * wet), lose = HEAT.air * (.4 + .6 * u) * (1 + .5 * wet), A = AIR + (c.sphere?.more ?? 0), R = AIR + (c.sphere ? .35 * c.sphere.more + .65 * c.sphere.ground : 0), own = c.spec.mass * G / 4;
  for (let n = 0; n < 4; n++) {
    const T = h.T[n], K = h.K[n], x = Math.min(14, Q[n] / h.P[n >> 1]);
    h.T[n] = Math.min(230, T + dt / HEAT.tread * (gain * x * up - (T - K) - cool * (T - R))); h.K[n] = K + dt / HEAT.core * (T - K - lose * (K - A) + HEAT.roll * up * u * Math.min(2, N[n] / own) * (1 - clamp(HEAT.more * h.p[n], -.4, .4)));
  }
  const [, , , , , store, still, wind] = h.disc, one = store * c.spec.mass / 4, off = still + wind * Math.abs(c.u) * (1 + .5 * wet); for (let n = 0; n < 4; n++) { const B = h.B[n]; h.B[n] = Math.min(1400, B + dt * (D[n] / (one * (n > 1 ? .8 : 1.2)) - off * (B - A) * (1 + B / 900))); }      // glowing brakes give their warmth away more quickly
  if (h.n++ % 12 === 0) hold(c, N);
}
// for a race that is stopped and gone on with
export const keepHeat = (c) => (c.heat ? [...c.heat.T, ...c.heat.K, ...c.heat.B].map((t) => Math.round(t * 10) / 10) : undefined);
export function backHeat(c, k) { if (!c.heat || !(k?.length >= 8) || !k.every(Number.isFinite)) return; for (let n = 0; n < 4; n++) { c.heat.T[n] = clamp(k[n], 0, 230); c.heat.K[n] = clamp(k[n + 4], 0, 200); if (k.length > 11) c.heat.B[n] = clamp(k[n + 8], 0, 1400); } hold(c, [1, 1, 1, 1]); }
// for the display: what the grip goes by, and whether that is cold (-1), right (0) or hot (1); stop: the same for its brake
export function shown(c) { const h = c.heat, best = h.best + (COMPOUND[c.rubber]?.[1] ?? 0) - HEAT.damp * (c.sky?.wet ?? 0); return h.T.map((T, n) => { const t = T * HEAT.mix + h.K[n] * (1 - HEAT.mix), d = t - best; return { t, bar: h.bar - 1 + (c.tu.bar?.[n >> 1] ?? 0) + h.p[n], tone: clamp(d / (d < 0 ? h.wc : h.wh), -1, 1), brake: h.B[n], stop: h.B[n] < h.disc[0] ? -clamp((h.disc[0] - h.B[n]) / (h.disc[0] - AIR), 0, 1) : clamp((h.B[n] - h.disc[1]) / h.disc[2] + .15, 0, 1) }; }); }
