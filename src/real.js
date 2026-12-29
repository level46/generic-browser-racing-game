// Free performance: what each car could do, instead of the equal cars of a class. The figures are made up like the cars, but plausible for their
// kind and year (weight with the driver and some fuel).
// The classes that are not here (rally, sports cars of 1970, the 1930s and 1950s, everyday cars, two-strokes) have such figures anyway.
// kg, PS, grip, downforce and drag area m², top gear m/s, gears, seconds for a gear change, share of the power at the rear where it is not the class's
const R = {
  formula01: [650, 890, 1.78, 3.6, 1.15, 98, 7, .05], formula02: [635, 700, 1.53, 3.3, 1.12, 90, 6, .18], formula03: [785, 1010, 1.75, 4.7, 1.08, 98, 8, .04],
  proto01: [1010, 710, 1.39, 3.05, .82, 100, 5, .2], proto02: [1000, 600, 1.6, 3.3, .8, 96, 6, .08], proto03: [1140, 680, 1.8, 3.9, 1.0, 95, 7, .05],
  gt01: [1325, 560, 1.58, 2.2, 1.06, 82, 6, .06], gt02: [1360, 550, 1.57, 2.15, 1.1, 82, 6, .06], gt03: [1350, 590, 1.58, 2.25, 1.06, 82, 6, .06],
  v801: [1075, 465, 1.58, 2.2, .99, 78, 6, .08], v802: [1130, 500, 1.66, 3.0, 1.02, 79, 6, .05],
  saloon01: [1055, 380, 1.5, .9, .91, 80, 6, .14], saloon02: [1120, 430, 1.55, 1.4, .94, 82, 6, .08],
  touring01: [1035, 330, 1.44, .35, .86, 73, 6, .12], touring02: [1050, 295, 1.45, .2, .86, 70, 6, .08], touring03: [1265, 345, 1.5, .6, .92, 72, 6, .05],
  club01: [980, 320, 1.5, .55, .8, 71, 6, .07], club02: [1040, 320, 1.5, .55, .8, 71, 6, .07],
  bike01: [283, 215, 1.38, .05, .34, 88, 6, .04], bike02: [278, 214, 1.39, .05, .34, 88, 6, .04], bike03: [277, 112, 1.25, .01, .33, 72.5, 6, .12],
  super01: [1540, 520, 1.6, 1.8, .88, 82, 7, .05, 1], super02: [1750, 1000, 1.375, 1.2, .74, 94, 8, .05, .72], super03: [1450, 1000, 1.45, 2.4, .9, 99, 7, .07, 1],
  dream01: [1345, 480, 1.2, .8, .66, 90, 5, .22, 1], dream02: [1300, 600, 1.2, .6, .6, 105, 6, .2, 1],
  hill01: [1100, 680, 1.55, 4.0, 1.3, 76, 1, 0], hill02: [950, 800, 1.5, 3.2, 1.35, 74, 6, .12],
  gp01: [212, 185, 1.4, .02, .3, 88, 6, .06], gp02: [240, 255, 1.48, .13, .33, 97, 6, .02],
};
// how hard some of the strongest rear-wheel-drive cars pull away, in g: just under what the rear tyres hold, grip × (share of the weight at the rear + what moves there while it pulls)
const PULL = { formula01: 1.6, super03: 1.03 };
// how thick the air is, of what it is at sea level: high up wings press less, the car is held back less, and an engine that draws its air in itself gets less of it
const AIR = { track17: .72 };
export function thin(s, track) { const a = AIR[track]; if (!a || !s.real) return s; const e = s.eng ?? {}; return { ...s, clA: s.clA * a, cdA: s.cdA * a, power: s.power * (e.volt ? 1 : e.turbo ? 1 - (1 - a) * .25 : a) }; }
export const isReal = (id) => !!R[id];
// take-off belongs to the tyres: it changes with the grip (as the brakes do, see STOP in physics.js)
export function real(s) { const r = R[s.id]; if (!r) return s; const [mass, ps, mu, clA, cdA, vmax, gears, swap, drive = s.drive] = r, k = mu / s.mu; return { ...s, mass, power: ps * 735.5, mu, clA, cdA, vmax, gears, swap, drive, launch: PULL[s.id] ?? s.launch * k, real: true }; }
export const figures = (s) => { const q = real(s), n = Math.round(q.power / 735.5); return `${s.line.match(/\d{4}/)[0]}, ${n} PS, ${q.mass} kg`; };
