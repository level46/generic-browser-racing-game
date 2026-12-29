// The car setup. Every setting is a number of clicks from -5 to 5; 0 everywhere is the standard car. tune() turns the
// clicks into a changed copy of the car for physics.js and for the speed profile. No three.js.
const BASE = { formula: { ride: 30, spring: 200, camber: 3.2, bar: 1.6 }, proto: { ride: 45, spring: 180, camber: 2.8, bar: 1.75 }, gt: { ride: 60, spring: 160, camber: 3.4, bar: 1.85 }, v8: { ride: 50, spring: 170, camber: 3.2, bar: 1.8 }, saloon: { ride: 60, spring: 140, camber: 3.0, bar: 1.85 }, touring: { ride: 75, spring: 110, camber: 3.0, bar: 1.9 }, classic: { ride: 140, spring: 45, camber: 1.8, bar: 1.8 }, rally: { ride: 160, spring: 55, camber: 2.2, bar: 1.8 }, club: { ride: 65, spring: 150, camber: 3.6, bar: 1.85 }, bike: { ride: 130, spring: 100, camber: 0, bar: 2.2 }, legend: { ride: 90, spring: 80, camber: 1.6, bar: 1.9 }, prewar: { ride: 150, spring: 40, camber: .4, bar: 2.6 }, super: { ride: 105, spring: 75, camber: 2, bar: 2.1 }, dream: { ride: 115, spring: 55, camber: 1.4, bar: 2.3 }, hill: { ride: 70, spring: 130, camber: 2.8, bar: 1.75 }, fifties: { ride: 140, spring: 38, camber: .8, bar: 2.8 }, gp: { ride: 130, spring: 105, camber: 0, bar: 1.9 }, stroke: { ride: 150, spring: 25, camber: 0, bar: 1.9 }, road: { ride: 140, spring: 28, camber: 1.2, bar: 2.4 } };
const eleven = (x) => `${6 + x} of 11`;
// id, group, name, how the clicks read on this car, what fewer and more clicks do
export const PARAMS = [
  ['wingF', 'Aerodynamics', (s) => (s.cls === 'formula' ? 'Front wing' : 'Front splitter'), eleven, 'Less drag, front pushes wide', 'Front bites, rear gets lighter'],
  ['wingR', 'Aerodynamics', () => 'Rear wing', eleven, 'Faster on the straights', 'Stable in fast corners, slower on straights'],
  ['ride', 'Aerodynamics', () => 'Ride height', (x, s) => `${(BASE[s.cls].ride * (1 + x * .05)).toFixed(0)} mm`, 'More downforce, may hit the ground', 'Safe over kerbs and bumps'],
  ['springF', 'Suspension', () => 'Front springs', (x, s) => `${(BASE[s.cls].spring * (1 + x * .08)).toFixed(0)} N/mm`, 'Grip on bumps', 'Precise, nervous on bumps'],
  ['springR', 'Suspension', () => 'Rear springs', (x, s) => `${(BASE[s.cls].spring * .9 * (1 + x * .08)).toFixed(0)} N/mm`, 'Rear holds better', 'Rear turns more'],
  ['barF', 'Suspension', () => 'Front anti-roll bar', eleven, 'Turns in more', 'Calmer, pushes wide'],
  ['barR', 'Suspension', () => 'Rear anti-roll bar', eleven, 'Rear holds better', 'Rear turns more'],
  ['camberF', 'Tyres', () => 'Front camber', (x, s) => `-${(BASE[s.cls].camber + x * .2).toFixed(1)}°`, 'Better braking', 'More grip in corners'],
  ['camberR', 'Tyres', () => 'Rear camber', (x, s) => `-${(BASE[s.cls].camber * .7 + x * .2).toFixed(1)}°`, 'Better traction', 'More grip in corners'],
  ['pressF', 'Tyres', () => 'Front pressure', (x, s) => `${(BASE[s.cls].bar + x * .04).toFixed(2)} bar`, 'Grip, slower response', 'Quick response, less grip'],
  ['pressR', 'Tyres', () => 'Rear pressure', (x, s) => `${(BASE[s.cls].bar + x * .04).toFixed(2)} bar`, 'Grip, slower response', 'Quick response, less grip'],
  ['bias', 'Brakes and drive', () => 'Brake balance', (x) => `${(58 + x * 1.2).toFixed(1)} % front`, 'Rear may lock first', 'Front may lock first'],
  ['brake', 'Brakes and drive', () => 'Brake force', (x) => `${100 + x * 4} %`, 'Hard to lock', 'Shorter braking, locks sooner'],
  ['diff', 'Brakes and drive', () => 'Differential lock', (x) => `${50 + x * 8} %`, 'Turns in freely', 'Better traction, resists turning'],
  ['final', 'Brakes and drive', () => 'Gearing, top speed', (x, s) => `${Math.round(s.vmax * 1.03 * (1 + x * .025) * 3.6)} km/h`, 'Quicker acceleration', 'Higher top speed'],
];
export const standard = () => Object.fromEntries(PARAMS.map(([id]) => [id, 0]));
export const clean = (o) => { const s = standard(); for (const k in s) if (Number.isFinite(o?.[k])) s[k] = Math.max(-5, Math.min(5, Math.round(o[k]))); return s; };
export const PRESETS = {
  Standard: {}, 'Low drag': { wingF: -4, wingR: -4, ride: -1, final: 3 }, 'High downforce': { wingF: 4, wingR: 4, springF: 1, springR: 1, final: -2 },
  Agile: { wingF: 2, barF: -2, barR: 2, diff: -2, bias: -1 }, Stable: { wingR: 2, barF: 2, barR: -2, diff: 1, bias: 1 }, Bumpy: { ride: 3, springF: -3, springR: -3, pressF: -1, pressR: -1 }
};
const BUMPS = { track01: .8, track09: .7, track04: 1, track11: .5, track10: .6, track06: .3, track22: .2, track14: 1, track15: .7, track16: .6, track17: .6, track18: .5, track19: .7, track20: .5, track21: .5, track21back: .5 };
// the pressure a class drives with, in bar, on warm tyres
export const barOf = (spec) => BASE[spec.cls]?.bar ?? 2.2;

export function tune(spec, setup, track = '') {
  const s = clean(setup), n = (k) => s[k] / 5, L = spec.a + spec.b, stiff = (n('springF') + n('springR')) / 2, ride = n('ride');
  const wing = { formula: 2.6, proto: 1.7, v8: 1.4, hill: 1.6 }[spec.cls] ?? 1;                                                     // the more wing a car lives on, the more its drag is wing
  const roll = ((n('barF') - n('barR')) * .6 + (n('springF') - n('springR')) * .4) / 2;                       // which axle carries the roll
  const plat = (1 - .05 * ride) * (1 + .015 * stiff), clF = spec.clA * spec.b / L * (1 + .28 * n('wingF')) * plat, clR = spec.clA * spec.a / L * (1 + .28 * n('wingR')) * plat, clA = clF + clR;
  const cdA = spec.cdA * (1 + wing * (.03 * n('wingF') + .1 * n('wingR')) + .015 * ride), mech = 1 - .024 * stiff * ((BUMPS[track] ?? .25) - .25);
  const press = (p) => (1 - .006 * p - .014 * p * p) * mech, lat = (c) => 1 + .016 * c - .01 * c * c, long = (c) => 1 - .02 * c - .006 * c * c;
  const latF = press(n('pressF')) * lat(n('camberF')) * (1 - .05 * roll), latR = press(n('pressR')) * lat(n('camberR')) * (1 + .05 * roll);
  const vmax = spec.vmax * (1 + .025 * s.final), tu = { aeroF: clA ? clF / clA : spec.b / L, latF, latR, longF: press(n('pressF')) * long(n('camberF')), longR: press(n('pressR')) * long(n('camberR')), biteF: 1 + .1 * n('pressF'), biteR: 1 + .1 * n('pressR'), bar: [s.pressF * .04, s.pressR * .04],
    kerb: -.04 * stiff + .02 * Math.min(0, ride), travel: 1.9 + .8 * ride + .5 * stiff, bias: .58 + .012 * s.bias, brake: 1 + .04 * s.brake, diff: n('diff'), roll, low: Math.min(latF, latR) };
  return { ...spec, clA, cdA, vmax, tu };
}
// What the setup does, in numbers a driver knows.
export function readout(spec) {
  const drag = Math.cbrt(spec.power * .93 / (.6 * spec.cdA)), q = .6 * (200 / 3.6) ** 2; const t = spec.tu, L = spec.a + spec.b;
  // more than 0: the rear lets go first (oversteer); measured at 160 km/h
  const dyn = .6 * 44.4 ** 2 * spec.clA, W = spec.mass * 9.81, f = t.latF * (W * spec.b / L + dyn * t.aeroF) / (spec.b / L), r = t.latR * (W * spec.a / L + dyn * (1 - t.aeroF)) / (spec.a / L);
  return { top: Math.min(drag, spec.vmax * 1.03) * 3.6, down: q * spec.clA / 9.81, front: t.aeroF * 100, balance: (f / r - 1) * 100 };
}
