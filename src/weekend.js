// The race weekend: how long a full race is, and what comes before it: practice, one qualifying or three parts of it.
// No three.js and no page in here; race.js drives a session, main.js and champ.js show it.
export const nameOf = (e) => (e.me ? `p${e.seat}` : `t${e.team}`);      // how a driver is called in the results: the players by their seat, the others by their team

// ---- the length of a race. A number of laps, or a share of the full distance:
export const SHARES = { full: 1, half: .5, quarter: .25 };
// Kilometres a full race of a class goes over.
const KM = { formula: 305, fifties: 500, prewar: 500, legend: 500, proto: 1000, gt: 150, v8: 160, saloon: 100, touring: 60, club: 60, gp: 115, bike: 110 };
const EVENTS = {      // races with a length of their own, km
  formula: { track01: 260 }, fifties: { track01: 310 }, prewar: { track01: 310 }, proto: { track04: 1600, track06: 1200 },
};
export function realLaps(cls, id, length) { return Math.max(1, Math.ceil((EVENTS[cls]?.[id] ?? KM[cls] ?? 100) * 1000 / length - 1e-6)); }
// what the choice in the menu means here; c: { id, length, open }
export function lapsOf(choice, c, cls) { return c.open ? 1 : SHARES[choice] ? Math.max(1, Math.round(realLaps(cls, c.id, c.length) * SHARES[choice])) : Math.max(1, +choice || 3); }

// ---- the sessions
export const PLANS = { off: ['race'], quali: ['q', 'race'], knock: ['q1', 'q2', 'q3', 'race'], full: ['practice', 'q1', 'q2', 'q3', 'race'] };
export const NAMES = { practice: 'Practice', q: 'Qualifying', q1: 'Qualifying 1', q2: 'Qualifying 2', q3: 'Qualifying 3', race: 'Race' };
const REAL = { practice: 3600, q: 900, q1: 1080, q2: 900, q3: 720 };      // seconds
// How long a session is. lap: seconds a lap takes here. With a real distance the real times, but enough for a lap out and two that count on the longest circuits; else
// a few laps' worth.
export function spanOf(part, lap, real) { const few = lap * { practice: 6, q: 3.6, q1: 3.6, q2: 2.6, q3: 2.6 }[part]; return Math.round((real ? Math.max(REAL[part], lap * 2.6) : Math.max(120, few)) / 30) * 30; }
export function begin(plan, all) { return { plan, at: 0, in: [...all], out: [] }; }      // in: still fighting for the first places, out: places already settled, from the front
export const part = (w) => PLANS[w.plan][w.at];
export const counts = (w) => part(w) !== 'practice' && part(w) !== 'race';
// Q1 sends home a third of the field, Q2 half of what is left (twelve, eight and four cars).
export function cut(w) { const n = w.in.length; return part(w) === 'q1' ? Math.max(1, Math.round(n * 2 / 3)) : part(w) === 'q2' ? Math.max(1, Math.round(n / 2)) : n; }
// A session is over: order = the names from the fastest to the slowest.
export function close(w, order) {
  const p = part(w), L = order.filter((n) => w.in.includes(n)); for (const n of w.in) if (!L.includes(n)) L.push(n);
  if (counts(w)) { const k = p === 'q1' || p === 'q2' ? cut(w) : 0; w.out = [...L.slice(k), ...w.out]; w.in = L.slice(0, k); }
  w.at++; return w;
}
export const grid = (w) => (PLANS[w.plan].length > 1 && w.out.length ? [...w.in, ...w.out] : null);
export const through = (w, seats) => Array.from({ length: seats }, (_, k) => `p${k}`).some((n) => w.in.includes(n));      // is a player still in it?
// Kept from an older version or damaged: then the weekend begins anew.
export const whole = (w) => !!(w && PLANS[w.plan] && w.at >= 0 && w.at < PLANS[w.plan].length && Array.isArray(w.in) && Array.isArray(w.out));
