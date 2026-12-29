// "Full physics" of a motorcycle (simulation only; "plus" adds warm tyres and brakes, heat.js, and bumps): wheels that spin and lock, a front or rear wheel that leaves the ground, a fork that dives, falls from too much throttle or brake,
// and leaning that takes effort at speed. physics.js says what weight, wind and pedals ask for; the lean itself stays what the rider asks for: the counter-steering is done for them. No three.js.
import { G } from './track.js'; import { heat } from './heat.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), B = 11, C = 1.45, PEAK = Math.tan(Math.PI / 2 / C) / B;
// high: how much higher the weight sits than in the simple model (rider included), launch: what the clutch puts down (g), halt: share of the braking at which the rear wheel lifts that a careful rider uses
// roll: leaning (rad/s), and the speed (m/s) at which half of it is left; start: how fast it gets going (1/s); up: what is left of it on one wheel
// fork: how the load swings between the wheels (1/s, damping), and the share that goes over at once; lever: a pulled lever against the braking that lifts the rear wheel
// limit: what the electronics leave, by help (none, some, full): share of the drive and brake that lifts a wheel; float: how far a wheel may come up with some help (rad); over: where it goes over backwards, and over the bars (rad)
// wash: how fast a front wheel that slides takes the bike down (1/s); slide: rear slip angle (rad) at which it is lost; snap: sideways speed (m/s) of a rear wheel at which it throws the rider off when it bites again
export const MOTO = { parts: 4, high: 1.12, launch: 1.45, halt: .9, roll: 3.4, slow: 62, start: 45, up: .35, hold: 5, trail: .1, short: .12, fork: [15, .7, .4], lever: 1.22, limit: [0, 1.05, .95], float: .1, over: [.92, .8], wash: 1.7, slide: .52, snap: 3.4, wheel: [6, 9], engine: .018, long: 1.5, relax: .12, grip: .15 };
// hold: how firmly a sliding rear wheel comes back by itself without help (1/s²), trail: what the front tyre is pushed sideways at most: it turns into a slide by itself
// short: how much of the sideways force it needs the front tyre may lack before the bike starts to go down
// drums: how hard old brakes stop, by the same measure as lever
const DRUMS = .8;
// how willingly each one changes its mind, against what its weight says
const NIMBLE = { bike03: .96, gp01: 1.1, gp02: 1.06 };
// The motorcycle as this model needs it: what it takes to know its speed round a track is in here too (Track.profile).
export function ridden(s) { const h = s.h * MOTO.high, nimble = (250 / s.mass) ** .4 * (NIMBLE[s.id] ?? 1); return { ...s, moto: true, lever: s.cls === 'stroke' ? DRUMS : MOTO.lever, h, launch: s.launch > .9 ? MOTO.launch : s.launch, halt: G * s.a / h * Math.min(MOTO.halt, s.cls === 'stroke' ? DRUMS * .95 : 9), nimble, lean: (u) => MOTO.roll * nimble / (1 + (u / MOTO.slow) ** 2) }; }
export const still = () => ({ up: 0, rate: 0, swing: 0, sv: 0, w: null, k: [0, 0], wash: 0, wild: 0, x: [0, 0], v: [0, 0], road: [0, 0] });
// how fast (rad/s) it leans over, and how soon that starts (1/s)
export const agile = (c, u) => { const s = c.spec, q = 1 / (1 + (u / MOTO.slow) ** 2); return [MOTO.roll * s.nimble * q * (Math.abs(c.loft) > .02 ? MOTO.up : 1), MOTO.start * (.35 + .65 * q)]; };
// ground: how uneven (m): road, kerb, grass, gravel
const ROUGH = [.0011, .005, .008, .009];
// The load of both wheels (N). all: what presses on the ground in all, Nf0: the front wheel's part of it without any braking or throttle
export function loads(c, dt, all, Nf0) {
  const s = c.spec, g = (c.ride ??= still()), h = s.h * Math.cos(c.bank), to = s.mass * (c.pulled ?? 0) * h / c.L, [w, d, now] = MOTO.fork; g.sv += (w * w * (to - g.swing) - 2 * d * w * g.sv) * dt; g.swing += g.sv * dt;
  let f = Nf0 - to * now - g.swing * (1 - now), r = all - f; if (c.loft > 0) { f = 0; r = all; } else if (c.loft < 0) { f = all; r = 0; } f = clamp(f, 0, all); r = all - f;
  if (c.sphere) { const u = Math.abs(c.u), on = Math.min(3, c.surf), N = [f, r]; for (const a of [0, 1]) { const p = (c.s + (a ? -s.b : s.a)) * 6.283, to = ROUGH[on] * (Math.sin(p / 2.7) + .6 * Math.sin(p / 1.3)) * Math.min(1, u / 8), was = g.road[a]; g.road[a] += (to - was) * Math.min(1, dt * 160); const m = MOTO.wheel[a] * 1.8, K = 12e4, acc = Math.max((K * (g.road[a] - g.x[a]) + 220 * ((g.road[a] - was) / dt - g.v[a]) - 16e3 * g.x[a] - 900 * g.v[a]) / m, -N[a] / m - G); g.v[a] += acc * dt; g.x[a] = clamp(g.x[a] + g.v[a] * dt, -.08, .08); if (N[a] > 1) N[a] = Math.max(0, N[a] + m * acc); } [f, r] = N; }
  return [Math.max(1, f), Math.max(1, r)];
}
// One step of both wheels: what rider and electronics ask for, what the tyres make of it, and whether a wheel comes up. q as for tyres(), with the pedals.
export function rides(c, dt, q) {
  const s = c.spec, h = c.heat, L = lifts(c, q.all), lim = c.aids > 1 ? MOTO.limit[2] : Math.abs(c.loft) > MOTO.float ? .8 : MOTO.limit[1], on = q.flying ? 0 : 1; let drive = q.drive, stop = q.brake * s.lever * s.mass * G * s.a / s.h * c.tu.brake;
  if (c.holds) { drive = Math.min(drive, L.drive * lim); stop = Math.min(stop, L.brake * lim); if (c.loft > MOTO.float) drive = Math.min(drive, L.drive * .8); }
  const front = clamp(q.N[0] / q.all + .03 + (c.tu.bias - .58) * 1.6, .4, c.loft < 0 ? 1 : .97), brake = [stop * front * (h ? h.stop[0] : 1), stop * (1 - front) * (h ? h.stop[2] : 1) + (q.hand ? q.F[1] * 1.3 : 0)], g = h ? [h.g[0] / c.warm, h.g[2] / c.warm] : [1, 1];
  const t = { ...q, brake, drive, F: [Math.max(1, q.F[0] * g[0]), Math.max(1, q.F[1] * g[1])], S: [Math.max(1, q.S[0] * g[0]), Math.max(1, q.S[1] * g[1])], X: [-brake[0], drive - q.drag - brake[1]] }, w = tyres(c, dt, t);
  c.ride.tot = t.total; c.ride.short = t.short; if (on) balance(c, dt, w.X[0] + w.X[1], q.all, t.total, t.short); else c.ride.rate = 0; c.pulled = on * (w.X[0] + w.X[1]) / s.mass; return w;
}
// what lifts a wheel: { drive, brake } (N)
export function lifts(c, all) { const s = c.spec, h = Math.max(.2, s.h * Math.cos(c.bank)), a = Math.abs(c.loft), S = Math.sin(a), K = Math.cos(a), up = c.loft > 0, down = c.loft < 0; return { drive: all * Math.max(0, up ? s.b * K - h * S : s.b) / (up ? h * K + s.b * S : h), brake: all * Math.max(0, down ? s.a * K - h * S : s.a) / (down ? h * K + s.a * S : h) }; }
// q: all (N), X: [front, rear] what brakes and engine ask for, Y: [front, rear] what the lean asks for sideways, F, S: the most both tyres hold lengthways and sideways, drive (N) and ratio of the gear
// Answers with { X, Y } by wheel, what the tyres make of it.
export function tyres(c, dt, q) {
  const g = c.ride, u = c.u, v = Math.max(0, u), t = dt / MOTO.parts, help = c.holds, X = [0, 0], Y = [0, 0], hot = c.heat, me = [MOTO.wheel[0], MOTO.wheel[1] + MOTO.engine * (c.spec.max * Math.PI / 30) ** 2 * Math.min(1, c.spec.power / 12e4) / q.ratio ** 2], slip = [0, 0], al = [0, 0], spun = [0, 0]; g.w ??= [u, u]; if (help || v < 3 && !(q.drive > 0) || q.still) g.w = [u, u];
  for (const a of [0, 1]) { const y = q.Y[a] / q.S[a], n = Math.min(1, Math.abs(y)); al[a] = Math.sign(y) * (Math.tan(Math.asin(n) / C) / B + Math.max(0, Math.abs(y) - 1) * .35); }
  if (help || q.still) for (const a of [0, 1]) {      // the electronics: never more than the tyre has left over beside the lean
    const y = clamp(q.Y[a], -q.S[a], q.S[a]), most = q.F[a] * Math.sqrt(Math.max(.02, 1 - (y / q.S[a]) ** 2 * .97)) * .98; X[a] = clamp(q.X[a], -most, most); Y[a] = y; slip[a] = Math.sign(X[a]) * Math.tan(Math.asin(Math.min(1, Math.abs(X[a]) / q.F[a])) / C) / B / MOTO.long; g.k[a] = slip[a]; spun[a] = Math.abs(slip[a]) * v;
  } else {
    for (let i = 0; i < MOTO.parts; i++) for (const a of [0, 1]) {
      const h = t / MOTO.relax, den = 1 + h * v, k = clamp((g.k[a] + h * (g.w[a] - u)) / den, -1.4, 4), x = k * MOTO.long, r = Math.hypot(x, al[a]), D = r > 1e-6 ? Math.sin(C * Math.atan(B * r)) / r : B * C, fx = q.F[a] * D * x; g.k[a] = k; X[a] += fx / MOTO.parts; Y[a] += q.S[a] * D * al[a] / MOTO.parts; slip[a] = k; spun[a] += Math.abs(g.w[a] - u) / MOTO.parts;
      const gain = r < PEAK ? q.F[a] * D * MOTO.long * h / den : 0, push = a ? q.drive - q.drag : 0, hold = q.brake[a], M = me[a] + gain * t; let w = g.w[a] + t * (push - fx) / M; const st = hold * t / M; w = Math.abs(w) <= st ? 0 : w - Math.sign(w) * st; g.w[a] = w;
    }
  }
  const total = [0, 1].map((a) => Math.hypot(slip[a] * MOTO.long, al[a]) / PEAK); c.spin = clamp((slip[1] * MOTO.long / PEAK - 1.2) / 3, 0, 1); c.lockup = clamp((-Math.min(slip[0], slip[1]) * MOTO.long / PEAK - 1.2) / 3, 0, 1); q.total = total; q.short = q.Y[0] ? 1 - Math.abs(Y[0] / q.Y[0]) : 0;
  if (hot) { const Q = [0, 1].map((a) => (Math.abs(X[a]) * spun[a] + Math.abs(Y[a] * Math.min(.4, Math.abs(al[a])) * v)) / 2), D = [0, 1].map((a) => (help ? Math.max(0, -Math.min(X[a], 0)) * v : q.brake[a] * Math.abs(g.w[a])) / 2), N = [q.N[0] / 2, q.N[1] / 2]; heat(c, dt, [Q[0], Q[0], Q[1], Q[1]], [N[0], N[0], N[1], N[1]], [D[0], D[0], D[1], D[1]]); }
  return { X, Y };
}
// what the player reads after a fall (c.why)
export const WHY = { back: 'Too much throttle: over backwards', bars: 'Braked too hard: over the bars', front: 'The front wheel slid away', rear: 'The rear wheel slid away', high: 'Throttle shut in a slide: thrown off' };
// The front wheel comes up under power, the rear one under braking; X (N) is what the tyres do. Too far, or a tyre that slides too long: down it goes.
export function balance(c, dt, X, all, total, short) {
  const g = c.ride, s = c.spec, m = s.mass, h = Math.max(.2, s.h * Math.cos(c.bank)), v = Math.abs(c.u); if (c.down > 0) { c.loft = g.rate = 0; return; } let p = c.loft;
  const sd = p ? Math.sign(p) : Math.sign(X), a = Math.abs(p), L = sd > 0 ? s.b : s.a, I = .15 + L * L + h * h, over = (sd * X * (h * Math.cos(a) + L * Math.sin(a)) - all * (L * Math.cos(a) - h * Math.sin(a))) / m;
  if (p || over > 0 && (v > 3 || sd > 0)) { g.rate += over / I * dt; if (g.rate > 0 && sd > 0 && s.b) g.rate *= 1 - .6 * dt; const to = a + g.rate * dt; if (to <= 0) { if (a > .06) c.landed = Math.min(4, -g.rate * L * 1.5); p = g.rate = 0; } else p = sd * to; } else g.rate = 0; c.loft = p;
  if (p > MOTO.over[0] || p < -MOTO.over[1]) { c.why = p > 0 ? 'back' : 'bars'; c.fall(c.bank || 1); if (p < 0 && c.man) { c.man.vh = 2.5; } return; }
  if (c.aids || v < 4) { g.wash = g.wild = 0; return; }
  const tilt = Math.sin(Math.min(1.2, Math.abs(c.bank))), lost = p > 0 ? 0 : Math.min(2, Math.max(total[0] - 1.25, (short - MOTO.short) * 5)); g.wash = Math.max(0, g.wash + dt * (lost > 0 ? MOTO.wash * lost * (.25 + 1.5 * tilt) : -4)); if (g.wash >= 1) c.why = 'front'; if (g.wash >= 1) return c.fall(c.bank || 1);
  const side = Math.abs(c.v - s.b * c.r), angle = Math.atan2(side, Math.max(4, v)); if (angle > MOTO.slide && tilt > .25) { c.why = 'rear'; return c.fall(c.bank); }
  const turns = Math.abs(g.k[1]) * MOTO.long / PEAK; if (turns > 1.3) g.wild = Math.max(g.wild, turns); else if (g.wild && turns < .5) { const hard = side > MOTO.snap && tilt > .3; g.wild = 0; if (hard) { c.why = 'high'; c.fall(-c.bank); if (c.man) { c.man.vh = 2.6 + Math.min(2, side * .2); c.man.h = .9; } } }      // a highsider
}
