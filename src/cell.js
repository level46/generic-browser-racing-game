// The battery of a hybrid, for "full physics plus": it fills under braking, and an electric motor empties it on the straights. In the other models a hybrid simply has the power it has on average. No three.js.
// By car, invented like the cars themselves: motor (W; what is left of it once the engine has done its share of the charging), store (J, what is used of the battery), take (W it can take in under braking), from: m/s from which the motor may help, fade: where it fades out (m/s) without the boost, hot: W from the exhaust.
// duty: how much the motor gives on average with the foot down and nobody pressing the button (measured with the autopilot). The engine gets what is left of the power of the car, so that lap times stay where they were.
export const CELLS = {
  formula03: { motor: 170e3, store: 4e6, take: 250e3, fade: [80, 96], duty: .15 }, proto03: { motor: 160e3, store: 3.5e6, take: 200e3, from: 53, duty: .2 },
  rally03: { motor: 100e3, store: 3e6, take: 100e3, duty: .35 }, super02: { motor: 162e3, store: 20e6, take: 120e3, duty: .3 },
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), LEAST = .06, KEEP = .85;      // KEEP: of what comes in or goes out, the rest is lost as warmth
export function cellFor(s, charge = .6) { const d = CELLS[s.id]; return d ? { d, base: s.power - d.motor * d.duty, q: charge, on: false, out: 0, back: 0 } : null; }
// the button: all the motor has, until the battery is empty or the driver brakes
export function boost(e) { if (e.on) e.on = false; else if (e.q > LEAST) e.on = true; else return false; return e.on; }
// The power (W) the motor adds now. By itself it shares out what is there: the fuller the battery, the more.
export function gives(e, dt, push, brake, v) {
  const d = e.d; if (e.on && (brake > .4 || e.q <= 0)) e.on = false; let use = push > .05 && e.q > 0 && (v >= (d.from ?? 0) || e.on) ? push * (e.on ? 1 : e.q * e.q) : 0; if (d.fade && !e.on) use *= clamp((d.fade[1] - v) / (d.fade[1] - d.fade[0]), 0, 1);
  e.out = use; e.q = clamp(e.q + dt * ((d.hot ?? 0) * push * KEEP - use * d.motor / KEEP) / d.store, 0, 1); return use * d.motor;
}
// Braking with F (N) at v: what the motor takes in does not have to go through the brake discs. Answers with that share.
export function takes(e, dt, F, v) { if (F < 200 || v < 4 || e.q >= 1) return (e.back = 0); const P = Math.min(e.d.take, F * v * .6); e.q = Math.min(1, e.q + dt * P * KEEP / e.d.store); return (e.back = P / (F * v)); }
// Rivals and the autopilot: they press it in the slipstream of a car, and when one is close behind.
export function duel(c, cars, long) { const e = c.cell; let fight = c.tow > .15 && e.q > (e.on ? .12 : .3); if (!fight && e.q > (e.on ? .3 : .55)) for (const o of cars) { if (o === c) continue; let d = c.s - o.s; if (d < -long / 2) d += long; if (d > 3 && d < 25) { fight = true; break; } } e.on = fight && c.throttle > .9 && c.u > 25; }
