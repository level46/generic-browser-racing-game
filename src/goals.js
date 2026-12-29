// Reasons to come back: medals for a time on each track, one challenge a day, cars to unlock; and the levels and the quick race
// of the first screen. Rules only, no screen and no three.js (test/goals.test.mjs).
import { CLASSES, MODELS, modelsOf } from './cars.js';
import { groupOf } from './tracks.js'; import { modelOf, rideOf } from './laws.js';

// ---- how hard it is: one choice in place of six settings
// tip: what the menu says about it
export const LEVELS = {
  easy: { name: 'Easy', tip: 'For getting started: the car helps with steering and braking, nothing breaks, rivals are slower.', set: { handling: 'arcade', aids: 2, line: true, damage: 'off', level: 'club', turf: 'off' } },
  medium: { name: 'Medium', tip: 'Some help, light damage, faster rivals. The ideal line is shown.', set: { handling: 'arcade', aids: 1, line: true, damage: 'light', level: 'pro', turf: 'mid' } },
  hard: { name: 'Hard', tip: 'Simulation without the ideal line, full damage, the fastest rivals. Grass costs a lot of time.', set: { handling: 'sim', aids: 1, line: false, damage: 'full', level: 'ace', turf: 'hard' } },
};
// likeLevel: the one the settings come closest to, and whether something was changed by hand (own).
// levelOf: the one they are exactly, or none
export const likeLevel = (S) => {
  const w = { handling: 3, aids: 2, level: 2 }, off = (k) => Object.entries(LEVELS[k].set).reduce((n, [q, v]) => n + (S[q] === v ? 0 : w[q] ?? 1), 0), all = Object.keys(LEVELS).map((k) => [off(k), k]).sort((a, b) => a[0] - b[0])[0];
  return { k: all[1], own: all[0] > 0 };
};
export const levelOf = (S) => Object.keys(LEVELS).find((k) => Object.entries(LEVELS[k].set).every(([q, v]) => S[q] === v)) ?? null;

// ---- how the cars drive: forgiving or realistic. The model that computes them is a choice of its own (KINDS), which changing the handling leaves alone.
const REAL = 'Real grip: brake earlier and be gentle with the throttle. Damage and driving help change with it, unless you have set them yourself.';
export const FEELS = [{ handling: 'arcade', tip: 'Forgiving: more grip, and the car catches itself.' }, { handling: 'sim', tip: REAL }];
export const RIDES = [{ handling: 'arcade', tip: 'Forgiving: more grip, and easier to hold.' }, { handling: 'sim', tip: REAL }];
export const feelOf = (S) => FEELS.findIndex((f) => f.handling === S.handling);
// ---- the physics model: how exactly a car is computed. Arcade does not have the last two:
// who has chosen one of them drives arcade with four wheels, and finds it again in the simulation.
export const KINDS = [
  { model: 'axles', name: 'Two axles', tip: 'The two wheels of an axle are computed together. Simple and good-natured.' },
  { model: 'four', name: 'Four wheels', tip: 'Every wheel grips by itself: the body leans in bends, and two wheels on the grass pull the car to the side.' },
  { model: 'full', name: 'Full physics', tip: 'Very realistic: wheels, engine, clutch and springs are computed one by one as well. Without driving help wheels can lock, spin or lift, as in a real car.' },
  { model: 'plus', name: 'Full physics plus', tip: 'Full physics with all that is around it: tyres and brakes get warm, the temperature counts, air behind other cars presses less, hybrids have a battery, bumps shake the wheels, and a car can roll over.' },
];
// The same for a motorcycle, which has a choice of its own.
export const BIKES = [
  { model: 'axles', name: 'Simple', tip: 'Good-natured: both wheels stay on the ground, and only a crash or soft ground brings you down.' },
  { model: 'full', name: 'Full physics', tip: 'Wheels spin, lock and lift, the fork dives, and leaning over takes effort at speed. Driving help holds all of it in check. Without it, too much throttle or brake in a bend throws you off.' },
  { model: 'plus', name: 'Full physics plus', tip: 'Full physics with tyres and brakes that get warm, the temperature of air and road, and bumps that shake the wheels.' },
];
export const kindsFor = (handling, bike = false) => (bike ? (handling === 'arcade' ? BIKES.slice(0, 1) : BIKES) : handling === 'arcade' ? KINDS.slice(0, 2) : KINDS);
export const kindAt = (S, bike = false) => (bike ? BIKES.findIndex((k) => k.model === rideOf(S.handling, S.ride)) : KINDS.findIndex((k) => k.model === modelOf(S.handling, S.model)));

// ---- chance that comes out the same everywhere for the same words
export function seeded(text) {
  let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const one = (list, rng) => list[Math.floor(rng() * list.length) % list.length];

// ---- what goes well together: the classes that belong on each kind of track
const SUITS = {
  gp: ['formula', 'gt', 'proto', 'super', 'v8'], long: ['proto', 'gt', 'legend', 'super'], sprint: ['v8', 'saloon', 'gt', 'touring'], club: ['club', 'touring', 'gt', 'legend'],
  bike: ['bike', 'gp'], rally: ['rally', 'classic'], hill: ['hill', 'rally', 'classic'], town: ['road', 'rally', 'classic', 'touring'], special: ['fifties', 'legend', 'prewar', 'dream', 'road'],
  real: ['formula', 'gt', 'proto', 'legend', 'v8', 'super'],
};
const pair = (tracks, may, rng) => { const t = one(tracks, rng), fit = SUITS[groupOf(t) === 'real' && t.open ? (t.surface === 'asphalt' ? 'hill' : 'rally') : groupOf(t)].filter((c) => CLASSES[c] && modelsOf(c).some(may)), cls = fit.length ? one(fit, rng) : null, cars = cls ? modelsOf(cls).filter(may) : Object.values(MODELS).filter(may); return { track: t.id, car: one(cars, rng).id }; };
const byId = (l) => [...l].sort((a, b) => (a.id < b.id ? -1 : 1));

// A race without a single setting: a short circuit, a car that belongs there, three laps in good weather.
export function quick(circuits, { rng = Math.random, last = '', may = () => true } = {}) {
  const l = circuits.filter((c) => !c.open && c.length < 6500 && c.id !== last && ['gp', 'sprint', 'club', 'long', 'real'].includes(groupOf(c)));
  return { ...pair(l, may, rng), mode: 'race', laps: 3, weekend: 'off', pits: 'off', light: 'day', weather: 'dry', players: 1 };
}

// ---- the challenge of the day: the same track, car and weather for everybody, against the clock
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dayKey = (date) => `day.${date}`;
export function daily(date, circuits) {
  const rng = seeded(`race ${date}`); for (let k = 0; k < 4; k++) rng(); const l = byId(circuits.filter((c) => c.length < 11000));
  const p = pair(l, () => true, rng), w = rng(), m = rng(); return { date, key: dayKey(date), ...p, weather: w < .72 ? 'dry' : w < .9 ? 'light' : 'heavy', light: m < .62 ? 'day' : m < .86 ? 'evening' : 'night' };
}
const before = (date) => { const [y, m, d] = date.split('-').map(Number); return today(new Date(y, m - 1, d - 1, 12)); };
// days in a row, up to today; today itself may still be open
export function streak(days, date = today()) { let n = 0, d = days[date] ? date : before(date); while (days[d]) { n++; d = before(d); } return n; }

// ---- medals: a time against the calculated ideal lap of this very car, so that a slow car can win gold as well
export const MEDALS = [null, { id: 'bronze', name: 'Bronze', c: '#c98a4b', k: 1.22 }, { id: 'silver', name: 'Silver', c: '#cfd3d8', k: 1.13 }, { id: 'gold', name: 'Gold', c: '#ffd23a', k: 1.07 }];
export const medalOf = (t, ideal) => (!(t > 0) || !(ideal > 0) ? 0 : t <= ideal * MEDALS[3].k ? 3 : t <= ideal * MEDALS[2].k ? 2 : t <= ideal * MEDALS[1].k ? 1 : 0);
export const targets = (ideal) => [1, 2, 3].map((m) => ideal * MEDALS[m].k);
// the next medal and the time it needs, or null when the best one is won
export const nextMedal = (t, ideal) => { const m = medalOf(t, ideal); return m === 3 || !(ideal > 0) ? null : { m: m + 1, t: ideal * MEDALS[m + 1].k }; };
export const tally = (medals) => Object.values(medals).reduce((a, q) => { if (q.m) a[q.m]++; return a; }, [0, 0, 0, 0]);

// ---- the car collection, for those who want to earn their cars: two in each class are there from the start, every other one costs a star.
// Stars: one for bronze, two for silver, three for gold on each track, and one for each daily challenge.
export const stars = (medals, days) => Object.values(medals).reduce((a, q) => a + (q.m || 0), 0) + Object.keys(days).length;
const FIRST = 2, STARTERS = new Set(Object.keys(CLASSES).flatMap((c) => modelsOf(c).slice(0, FIRST).map((m) => m.id)));
export const isStarter = (id) => STARTERS.has(id);
export const locked = (garage, id) => !!garage.on && !STARTERS.has(id) && !garage.open.includes(id);
export const spare = (garage, medals, days) => Math.max(0, stars(medals, days) - garage.open.length);
export const owned = (garage) => STARTERS.size + garage.open.filter((id) => MODELS[id] && !STARTERS.has(id)).length;
// USUAL: damage and driving help that go with arcade and simulation. follow: changes the handling, and with it only what is still as usual; what somebody has set stays.
// S.kept (S.kept2 for the second player, who belongs to the device) notes what was found set by hand, and is saved with the settings. "No damage" chosen in the simulation is the usual thing in arcade, and has to be there again on the way back. A level sets everything anew (settle).
const USUAL = { arcade: { aids: 2, aids2: 2, damage: 'off' }, sim: { aids: 1, aids2: 1, damage: 'light' } }, note = (k) => (k === 'aids2' ? 'kept2' : 'kept');
export const settle = (S) => { S.kept = {}; S.kept2 = {}; };
export const follow = (S, handling) => {
  const was = USUAL[S.handling] ?? USUAL.sim, now = USUAL[handling]; if (S.handling === handling) return;
  for (const k in now) { const n = note(k), { [k]: own, ...rest } = S[n] ?? {}; if (S[k] !== was[k] || own === S[k]) S[n] = { ...rest, [k]: S[k] }; else { S[k] = now[k]; S[n] = rest; } }
  S.handling = handling;
};
