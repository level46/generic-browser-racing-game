// The physics as the player sets it (Physics in the menu): every value a number of clicks from -5 to 5, 0 is how the game was made. Each combination of
// arcade or simulation and two axles, four wheels or full physics has clicks of its own. They hold for every car of a race, rivals and autopilot included; not for motorcycles. No three.js.
const STEP = 5, times = (x, most) => (x < 0 ? 1 + x / STEP : 1 + x / STEP * (most - 1)), pct = (v) => `${Math.round(v * 100)} %`;
// id, group, name, only with four wheels, how the clicks read, what fewer and more clicks do
export const KNOBS = [
  ['grip', 'Tyres', 'Grip', false, (x) => pct(1 + .05 * x), 'Slippery, longer braking', 'Sticks to the road'],
  ['rear', 'Tyres', 'Grip at the rear', false, (x) => pct(1 + .02 * x), 'The tail comes round', 'Pushes over the front wheels'],
  ['stiff', 'Tyres', 'Tyre stiffness', false, (x) => pct(1 + .08 * x), 'Soft, slides early and gently', 'Direct, lets go suddenly'],
  ['relax', 'Tyres', 'Way until a tyre holds', false, (x) => `${(45 * 1.2 ** x).toFixed(0)} cm`, 'Answers at once', 'Answers late'],
  ['sens', 'Tyres', 'Loss on the loaded wheel', true, (x) => pct(times(x, 2)), 'Weight costs no grip', 'The inner wheels are missed more'],
  ['hold', 'Hidden help', 'Stabilising forces', false, (x) => pct(times(x, 2)), 'Only the tyres count', 'The car straightens itself'],
  ['nose', 'Hidden help', 'Help into the bend', false, (x) => pct(times(x, 2)), 'The nose follows late', 'The nose follows at once'],
  ['quick', 'Hidden help', 'Speed of the steering', false, (x) => pct(1 + .1 * x), 'Calm', 'Quick'],
  ['shift', 'Weight', 'Load shift, braking and throttle', false, (x) => pct(1 + .2 * x), 'Balance stays the same', 'Braking makes the tail light'],
  ['over', 'Weight', 'Load shift in bends', true, (x) => pct(1 + .1 * x), 'All four wheels carry', 'The inner wheels lift'],
  ['front', 'Weight', 'Roll held by the front', true, (x) => `${x > 0 ? '+' : ''}${3 * x} %`, 'The tail comes round', 'Pushes over the front wheels'],
  ['rate', 'Weight', 'Springs of the body', true, (x) => pct(1.12 ** x), 'Leans slowly, swings', 'Leans at once'],
  ['down', 'Air', 'Downforce', false, (x) => pct(1 + .1 * x), 'Less hold in fast bends', 'More hold in fast bends'],
  ['drag', 'Air', 'Air resistance', false, (x) => pct(1 + .08 * x), 'Faster on the straights', 'Slower on the straights'],
  ['lock', 'Drive and brakes', 'Differential lock', true, (x) => `${x > 0 ? '+' : ''}${9 * x} %`, 'The inner wheel spins', 'Both wheels pull'],
  ['pull', 'Drive and brakes', 'Pull of uneven brakes', true, (x, arcade) => pct(arcade ? .15 * times(x, 1 / .15) : times(x, 2)), 'Brakes straight', 'Braking in a bend pushes wide'],
];
const clicks = (v) => Math.max(-STEP, Math.min(STEP, Math.round(v)));
export const lawful = (o) => Object.fromEntries(KNOBS.map(([k]) => [k, Number.isFinite(o?.[k]) ? clicks(o[k]) : 0]));
export const LAWS = { Standard: {}, 'Bare tyres': { hold: -5, nose: -5 }, Planted: { grip: 2, hold: 3, rear: 1 }, 'Tail happy': { rear: -2, hold: -2, quick: 2 }, Slippery: { grip: -4, stiff: -2 } };
// which combination the clicks belong to
export const modelOf = (handling, model) => ((model === 'full' || model === 'plus') && handling === 'arcade' ? 'four' : ['four', 'full', 'plus'].includes(model) ? model : 'axles');      // full physics is for the simulation; arcade then has four wheels, and the choice is there again afterwards
// what a race is told about it (race.js)
export const partsOf = (model) => ({ four: model !== 'axles', full: model === 'full' || model === 'plus', plus: model === 'plus' });
// A motorcycle has a choice of its own (S.ride): the simple model it always had, or full physics with or without plus (moto.js), these two in the simulation only.
export const rideOf = (handling, ride) => (handling !== 'arcade' && (ride === 'full' || ride === 'plus') ? ride : 'axles');
export const combo = (handling, model) => `${handling === 'arcade' ? 'arcade' : 'sim'}.${modelOf(handling, model)}`;
const live = (o, four) => { const c = lawful(o); if (!four) for (const [k, , , only] of KNOBS) if (only) c[k] = 0; return c; };
// A short name for these clicks, a letter for each; empty for the standard. Times driven with them are kept under it.
export const lawCode = (o, four) => { const c = live(o, four), v = KNOBS.map(([k]) => c[k]); return v.some(Boolean) ? v.map((x) => String.fromCharCode(102 + x)).join('') : ''; };
export const PLAIN = { stiff: 1, relax: 1, sens: 1, hold: 1, nose: 1, quick: 1, shift: 1, over: 1, front: 0, rate: 1, lock: 0, pull: 1 };
// The clicks as the numbers physics.js and wheels.js work with; nothing if all is standard.
export function lawOf(o, four, arcade) {
  const code = lawCode(o, four); if (!code) return null; const c = live(o, four);
  // in arcade only 15 % of the pull is left: there the clicks go up to all of it
  return { code, grip: 1 + .05 * c.grip, rear: 1 + .02 * c.rear, stiff: 1 + .08 * c.stiff, relax: 1.2 ** c.relax, sens: times(c.sens, 2), hold: times(c.hold, 2), nose: times(c.nose, 2), quick: 1 + .1 * c.quick, shift: 1 + .2 * c.shift, over: 1 + .1 * c.over, front: .03 * c.front, rate: 1.12 ** c.rate, down: 1 + .1 * c.down, drag: 1 + .08 * c.drag, lock: .09 * c.lock, pull: times(c.pull, arcade ? 1 / .15 : 2) };
}
// The car under these laws: what the ideal speed has to know too is changed in the car itself.
export function under(spec, law) {
  if (!law || spec.bike) return spec; const tu = spec.tu ?? { aeroF: spec.b / (spec.a + spec.b), latF: 1, latR: 1, longF: 1, longR: 1, biteF: 1, biteR: 1, kerb: 0, travel: 1.9, bias: .58, brake: 1, diff: 0, low: 1 }, latR = tu.latR * law.rear;
  return { ...spec, mu: spec.mu * law.grip, clA: spec.clA * law.down, cdA: spec.cdA * law.drag, tu: { ...tu, latR, low: Math.min(tu.latF, latR) } };
}
