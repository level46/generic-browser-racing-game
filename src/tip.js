// A car that tips over, for "full physics plus": first onto the two wheels of one side, where it can still be caught by steering towards that side, then over onto its roof. No three.js.
// On a flat road tyres slide before that happens. It takes something to trip over: gravel or grass the tyres dig into, a kerb hit sideways, a landing at an angle.
import { G } from './track.js'; import { track } from './wheels.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// dig: how hard tyres that are pushed sideways dig into road, kerb, grass, gravel (g), from: at which sideways speed that starts, over how much it grows (m/s); kerb, land: share of the sideways, and of the falling speed, that turns into tipping; grate: how hard a car on its roof is braked (g)
export const TIP = { dig: [0, 0, .7, 1.4], from: 6, over: 7, kerb: .11, land: .12, grate: .62, lie: 1.3 };
// m/s² sideways, against the slide
export const digs = (c) => { const w = Math.abs(c.v) - TIP.from, k = (TIP.dig[c.surfL] + TIP.dig[c.surfR]) / 2; return w > 0 && k && c.made.bite >= 1 ? -Math.sign(c.v) * k * G * Math.min(1, w / TIP.over) : 0; };
// c.heel: how far over (rad), positive to the right; N: load of the wheels fl, fr, rl, rr, surf: what they roll on
export function tip(c, dt, N, surf) {
  const s = c.spec, m = s.mass, h = s.h, hw = track(s) / 2, I = .25 + hw * hw + h * h, ay = c.pushed ?? 0, all = N[0] + N[1] + N[2] + N[3]; let p = Math.abs(c.heel), sd = p ? Math.sign(c.heel) : -Math.sign(ay || 1), w = c.heelV;
  // something catches the wheels: the side it slides to
  const to = Math.sign(c.v), lead = to > 0 ? surf[1] === 1 || surf[3] === 1 : surf[0] === 1 || surf[2] === 1; if (lead && !c.caught && Math.abs(c.v) > 3) { if (!p) sd = to; if (sd === to) w += TIP.kerb * Math.abs(c.v) * h / I; } c.caught = lead;
  if (c.landed && c.landed !== c.fallen) { if (Math.abs(c.v) > 2.5) { if (!p) sd = to; if (sd === to) w += TIP.land * c.landed * Math.min(1, Math.abs(c.v) / 8); } } c.fallen = c.landed;
  const over = -ay * sd * (h * Math.cos(p) + hw * Math.sin(p)) - all / m * (hw * Math.cos(p) - h * Math.sin(p)); if (!p && w <= 0 && over <= 0) { c.heelV = 0; return; }
  w += over / I * dt; p += w * dt; if (p <= 0) { c.heel = c.heelV = 0; return; } c.heel = sd * p; c.heelV = w;
  const up = Math.min(1, p / .04); for (const a of [0, 2]) { const o = sd > 0 ? a + 1 : a, i = sd > 0 ? a : a + 1, q = N[i] * up; N[i] -= q; N[o] += q; }      // two wheels carry it all
  if (p > Math.atan(hw / h) && w > 0) rollOver(c, sd);
}
// Past the point of no return: it rolls on, the faster the further, slides on what is down and lies there for a moment.
export function rollOver(c, sd) {
  if (c.down > 0) return; const v = Math.hypot(c.u, c.v), n = clamp(Math.round(Math.abs(c.v) / 5 + v / 16), 2, 9), last = .55 + .3 * n; c.side = sd; c.roller = { from: c.heel, to: sd * n * Math.PI / 2, t: 0, last }; c.down = last + TIP.lie; c.rolled = true; c.r = clamp(c.r, -2.5, 2.5); c.harm(0, sd * c.spec.half[1], Math.min(10, 3 + v * .2)); c.hit = Math.max(c.hit, .6);
}
export function rolling(c, dt) {
  const q = c.roller; q.t += dt; const k = Math.min(1, q.t / q.last); c.heel = q.from + (q.to - q.from) * (1 - (1 - k) ** 1.7); const v = Math.hypot(c.u, c.v), f = v > 0 ? Math.max(0, 1 - TIP.grate * G * dt / v) : 0; c.u *= f; c.v *= f; c.r *= 1 - 1.2 * dt;
}
// How high the middle of a car lying over stands above the ground (m), for the picture: a box with a narrower roof turns on its edges.
export function raised(s, a) { const w = s.half[1] * .92, t = w * .72, H = s.h * 2.9, S = Math.sin(a), C = Math.cos(a); return -Math.min(0, w * -S, w * S, H * C - t * S, H * C + t * S); }
