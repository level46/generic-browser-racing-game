// The third model of a car, "full physics" (and the fourth, with heat.js on top): wheels that turn by themselves, engine and clutch, springs with an end to their travel, and slip from the way each wheel really moves. No three.js.
// physics.js says what weight, wind and road press on the axles and what the pedals ask for; this answers with the forces of the four tyres on the car. Wheels: 0 fl, 1 fr, 2 rl, 3 rr.
// Speeds of wheels and engine are those of the tread in m/s, masses what has to be moved there: a wheel of 1 kgm² and 0.33 m counts as 9 kg.
import { G } from './track.js'; import { track, kind, evened, balance, EVEN4 } from './wheels.js'; import { heat } from './heat.js'; import { tip } from './tip.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), B = 11, C = 1.45;
// parts: how often the wheels are computed in a step. long: how much stiffer a tyre is lengthways than sideways. roll: the way (m) until it holds, sideways and lengthways. moments: what is left of the added yaw moments of physics.js by help (stability control; none without).
// geo, anti: share of the roll and of the dive that goes through the linkages, at once. damp: of the springs (1: no swing). toe: front, rear (rad, positive: inwards). turn: how much of the difference in angle a pure rolling bend needs the front wheels have (Ackermann).
// front, back: as in wheels.js. side: the grip figures hold for a whole car, with what it loses by leaning. trail: a tyre holds a little behind its middle (m) and turns itself straight, until it slides.
// camber: how much sideways grip a tyre loses that leans by a tenth of a radian more than it is set up for. abs: at which share of its best slip a wheel is held by the electronics. lock: of the differential, as a share of the pull, and as much without any (N per kg); mid: the same between the axles.
export const RIG = { parts: 4, long: 1.5, roll: [.45, .16], moments: [0, .3, .6], geo: .28, anti: .25, damp: .7, toe: [-.0015, .003], turn: .6, camber: .5, abs: .85, keep: .97, least: .03, lock: [.22, .18, .25], mid: .3, stop: 9, clutch: 1.7, engine: .09, sens: .13, front: [.57, .54, .58], back: { bite: [1.12, 1.15, 1.3], grip: [1.03, 1.03, 1.07] }, side: [1.05, 1.09], trail: .05 };
// Full physics plus: each wheel has a weight of its own between tyre and spring (hop). kg: of a wheel with all that moves with it, and per kg of car; tyre: how stiff a tyre is (N/m), and per N/m of its spring; damp: its share of the critical damping;
// rough: how uneven the ground is (m): road, kerb, grass, gravel, a loose rally road, a public road; wave: how far apart the bumps are (m)
const HOP = { kg: [6, .026], tyre: [12e4, 2.5], damp: .06, rough: [.0011, .006, .008, .009, .007, .0025], wave: [2.7, 1.3] };
const bumps = (c, on, x, n) => { const p = x * 6.283, a = HOP.rough[on ? on : c.made.bite < 1 ? 4 : c.track.data.traffic ? 5 : 0]; return a * (Math.sin(p / HOP.wave[0] + n % 2 * 1.9) + .6 * Math.sin(p / HOP.wave[1] + n % 2 * 4.1)); };
// What is worked out once for a car: springs by its weight and downforce, bars by how far it may lean.
function build(c) {
  const s = c.spec, m = s.mass, L = c.L, tw = track(s), air = .6 * s.clA * s.vmax ** 2, soft = s.cls === 'road', w = 2 * Math.PI * (soft ? 1.6 : s.rally ? 2.1 : 2.9), K = Math.max(m * w * w, air / .045), lean = soft ? .09 : s.rally ? .055 : clamp(.03 - .012 * s.clA / 3, .01, .03);      // lean: rad at 1 g
  const k = [K * s.b / L, K * s.a / L], sp = k.map((q) => q * tw * tw / 4), all = Math.max((sp[0] + sp[1]) * 1.15, m * G * s.h / lean), fs = clamp(RIG.front[kind(s)] + .06 * (c.tu.roll ?? 0) + c.law.front, .2, .85), M = [m * s.b / L, m * s.a / L], bars = [Math.max(0, all * fs - sp[0]), Math.max(0, all * (1 - fs) - sp[1])];
  return { tw, k, bars, M, cd: M.map((q, a) => 2 * RIG.damp * Math.sqrt(q * k[a]) * c.law.rate), I: m * (.12 + s.h * s.h * .35), free: soft ? .075 : s.rally ? .13 : Math.max(.03, air / K + .018), mw: 7 + m * .006, rev: RIG.engine * (s.power / 4e5) ** .5 * (8000 / s.max) ** 2 * (s.max * Math.PI / 30) ** 2, z: [0, 0], vz: [0, 0], lean: 0, vl: 0, road: [0, 0, 0, 0], N: [0, 0, 0, 0], w: [c.u, c.u, c.u, c.u], a: [0, 0, 0, 0], k_: [0, 0, 0, 0], e: Math.max(s.idle / s.max, Math.min(1, c.u / c.ratio[c.gear - 1])), ang: [0, 0, 0, 0], hop: c.sphere ? { x: [0, 0, 0, 0], v: [0, 0, 0, 0], m: HOP.kg[0] + HOP.kg[1] * m, F: [0, 0, 0, 0] } : null, first: true };
}
export const still = (c) => { c.rig = null; };
// The load on each wheel. q.N0: what presses on front and rear axle without any swing (N), q.surf: ground under each wheel.
function springs(c, dt, q, g) {
  const s = c.spec, law = c.law, m = s.mass, push = clamp(c.pushed ?? 0, -60, 60) * m * s.h * law.over, pull = clamp(c.pulled ?? 0, -70, 40) * m * s.h / c.L * law.shift, hw = g.tw / 2, W = [m * G * s.b / c.L, m * G * s.a / c.L], N = g.N, hop = g.hop, rate = law.rate ** 2; let turn = 0;
  if (g.first) { for (let a = 0; a < 2; a++) g.z[a] = (q.N0[a] - W[a]) / (g.k[a] * rate); g.first = false; }
  const fs = (g.bars[0] + g.k[0] * hw * hw) / (g.bars[0] + g.bars[1] + (g.k[0] + g.k[1]) * hw * hw);
  for (let a = 0; a < 2; a++) {
    const dive = a ? pull : -pull, k = g.k[a] * rate / 2, cd = g.cd[a] / 2, bar = g.bars[a] * rate / (g.tw * g.tw) * 2, d = [], F = [], add = [0, 0]; let sum = 0;
    for (let i = 0; i < 2; i++) {
      const n = a * 2 + i, sg = i ? -1 : 1, on = q.surf[n], fast = Math.min(1, Math.abs(c.u) / 15), up = on === 1 ? (c.track.open ? .004 : .014) * fast : on > 1 ? .012 * fast * Math.sin(c.s * (on === 3 ? 2.9 : 1.7) + n * 1.9) : 0, was = g.road[n]; g.road[n] += ((hop ? up + bumps(c, on, c.s + (a ? -s.b : s.a), n) * Math.min(1, Math.abs(c.u) / 8) : up) - was) * Math.min(1, dt * (hop ? 160 : 40));      // kerbs lift a wheel, grass and gravel shake it
      let lift = g.road[n], fast2 = clamp((g.road[n] - was) / dt, -.3, .3), own = 0;
      if (hop) {      // the wheel follows the ground as well as its weight lets it; its tyre cannot pull it down
        const K = HOP.tyre[0] + HOP.tyre[1] * k, C = 2 * HOP.damp * Math.sqrt(K * hop.m), vr = clamp((g.road[n] - was) / dt, -2.5, 2.5), x = hop.x[n], w = hop.v[n], acc = Math.max((K * (g.road[n] - x) + C * (vr - w) - k * x - cd * w) / hop.m, -hop.F[n] / hop.m - G); hop.v[n] = clamp(w + acc * dt, -4, 4); hop.x[n] = clamp(x + hop.v[n] * dt, -.12, .12); lift = hop.x[n]; fast2 = hop.v[n]; own = hop.m * acc;
      }
      d[i] = g.z[a] + sg * g.lean * hw + lift; const v = g.vz[a] + sg * g.vl * hw + fast2, over = d[i] - g.free; F[i] = W[a] / 2 + k * d[i] + cd * v + (over > 0 ? k * RIG.stop * over : 0); if (hop) { hop.F[n] = Math.max(0, F[i]); add[i] = own; }
    }
    const b = bar * (d[0] - d[1]); F[0] += b; F[1] -= b; const geo = RIG.geo * push * (a ? 1 - fs : fs) / g.tw;
    for (let i = 0; i < 2; i++) { F[i] = Math.max(0, F[i]); sum += F[i]; turn += (i ? -1 : 1) * F[i] * hw; N[a * 2 + i] = Math.max(0, F[i] + RIG.anti * dive / 2 + (i ? -1 : 1) * geo + add[i]); }
    g.vz[a] += (q.N0[a] + (1 - RIG.anti) * dive - sum) / g.M[a] * dt; g.z[a] = clamp(g.z[a] + g.vz[a] * dt, -.35, .35);
  }
  g.vl += ((1 - RIG.geo) * push - turn) / g.I * dt; g.lean = clamp(g.lean + g.vl * dt, -.22, .22); if (Math.abs(g.lean) >= .22) g.vl = 0; c.sway = g.lean * ((g.bars[0] + g.bars[1]) + (g.k[0] + g.k[1]) * hw * hw) / (m * s.h);
}
// q: N0 (N) front and rear; mu: grip lengthways front, rear; side: sideways; stiff: of the tyres; steer (rad), brake: N front, rear; pull: what the engine gives at the tread (N), drag: what it holds back; hand; surf, ground: under each wheel, mean
// Answers { X, Y, turn } on the car, and Xf, Yf, Xr, Yr by axle.
export function rig(c, dt, q) {
  const g = (c.rig ??= build(c)), s = c.spec, law = c.law, k = kind(s), hw = g.tw / 2, help = c.holds, u = c.u, dir = u < 0 ? -1 : 1, bend = Math.abs(q.steer) > 1e-4 ? c.L / Math.tan(q.steer) : 1e6, sens = RIG.sens * law.sens; const jump = u - (g.u ?? u); if (Math.abs(jump) > 2.5) for (let n = 0; n < 4; n++) g.w[n] += jump;      // a knock, or moved by hand (pit lane): the wheels roll along
  springs(c, dt, q, g); const N = g.N; if (c.sphere && c.h < .1) tip(c, dt, N, q.surf);
  const mild = s.mu * c.grip * c.worn * c.warm * q.mean * 2 * s.h / g.tw, full = 1 / (1 - sens * Math.min(.95, mild) ** 2), lean = g.lean, P = [], hot = c.heat, ev = evened(c), T = s.mu * c.grip * q.mean * (q.N0[0] + q.N0[1]) * s.h / g.tw * law.over, fs = ev ? (g.bars[0] + g.k[0] * hw * hw) / (g.bars[0] + g.bars[1] + (g.k[0] + g.k[1]) * hw * hw) : 0, holdR = RIG.back.grip[k] + (ev ? (balance(q.N0[0], q.N0[1], T, fs, sens, 1) - RIG.back.grip[k]) * ev : 0), biteR = RIG.back.bite[k] + (EVEN4.bite - RIG.back.bite[k]) * ev, flat = EVEN4.flat * ev, pre = RIG.lock[2] + (EVEN4.pre - RIG.lock[2]) * ev, top = Math.tan(Math.PI / 2 / C) / B;
  for (let n = 0; n < 4; n++) {
    const a = n >> 1, sg = n & 1 ? -1 : 1, x = a ? -s.b : s.a, half = Math.max(1, q.N0[a] / 2); let del = a ? 0 : q.steer; if (!a) del += (Math.atan(c.L / (bend + sg * hw * dir)) - Math.atan(c.L / bend)) * RIG.turn; del -= sg * RIG.toe[a];
    const co = Math.cos(del), si = Math.sin(del), vx = u + sg * c.r * hw, vy = c.v + x * c.r, vl = vx * co + vy * si, vs = -vx * si + vy * co, ease = 1 - sens * (clamp(N[n] / half, 0, 3) - 1), tilt = Math.min(1, Math.max(0, Math.abs(lean) - .02) * 10 * RIG.camber), gr = q.ground[n] / q.mean * (hot ? hot.g[n] / c.warm : 1);
    const F = Math.max(1, q.mu[a] * N[n] * gr * (1 + (ease - 1) * .5)), side = Math.max(1, q.side[a] * (a ? holdR : 1) * RIG.side[c.made.bite < 1 ? 1 : 0] * N[n] * gr * ease * full * (1 - tilt * .5)), st = q.stiff[a] * (a ? biteR : 1) * (hot ? hot.bite[n] : 1), h = dt / (RIG.roll[0] * law.relax);
    g.a[n] = clamp((g.a[n] - h * vs) / (1 + h * Math.abs(vl)), -2, 2); P[n] = { co, si, vl, F, side, st, x, sg, best: Math.tan(Math.PI / 2 / C) / (B * st * RIG.long), vs, X: 0, Y: 0, Q: 0, D: 0 };
  }
  // ---- wheels, clutch and engine, several times a step
  const t = dt / RIG.parts, ratio = c.ratio[c.gear - 1], d = s.drive, me = g.rev / (ratio * ratio), mw = g.mw, idle = s.eng?.volt ? 0 : s.idle / s.max, give = 1 / (d * d / (2 * mw) + (1 - d) ** 2 / (2 * mw)), lock = clamp(RIG.lock[0] + RIG.lock[1] * c.tu.diff + law.lock, 0, 1), open = c.shift > 0 || c.reverse || q.hand || q.hold, most = RIG.clutch * s.mass * G * Math.max(.6, s.launch ?? 1.25), hh = t / RIG.roll[1], w = g.w, fx = [0, 0, 0, 0]; let spin = 0, stands = 0;
  for (let i = 0; i < RIG.parts; i++) {
    let room = 0; const gain = [0, 0, 0, 0];
    for (let n = 0; n < 4; n++) {
      const p = P[n], v = Math.abs(p.vl), al = g.a[n], den = 1 + hh * v, kn = clamp((g.k_[n] + hh * (w[n] - p.vl)) / den, -1.5, 4), x = kn * RIG.long, r = Math.hypot(x, al), y = Math.sin(C * Math.atan(B * p.st * r)), D = r > 1e-6 ? (flat && r * p.st > top ? y + (1 - y) * flat : y) / r : C * B * p.st; g.k_[n] = kn; fx[n] = p.F * D * x; gain[n] = r * p.st < .15 ? p.F * D * RIG.long * hh / den : 0; p.X += fx[n]; p.Y += p.side * D * al; p.Q += Math.abs(fx[n] * (w[n] - p.vl)) + Math.abs(p.side * D * al * p.vs);
      // what the electronics leave a wheel: slip up to its best, less while it also has to hold the bend
      p.hold = help ? p.best * RIG.abs * Math.sqrt(Math.max(RIG.least, 1 - (Math.min(1, Math.abs(al) / (p.best * RIG.long))) ** 2 * (c.sure ? .5 : RIG.keep))) : 9; const part = n > 1 ? d : 1 - d; if (help && part > 0) { const to = Math.max(0, p.vl) * (1 + p.hold) + .35; room += Math.max(0, fx[n] + (to - w[n]) * mw / .012); }
    }
    // the engine: its own speed (g.e, 1 = the limiter), and a clutch that takes hold as it revs up from idle
    const vd = d * (w[2] + w[3]) / 2 + (1 - d) * (w[0] + w[1]) / 2, cap = open ? 0 : idle ? most * clamp((g.e - idle * 1.02) / .24, 0, 1) ** 2 + (vd > ratio * idle * 1.1 ? most : 0) : most; let pull = (q.pull - q.drag) * (1 + (me + 4 * mw) / s.mass); if (help && pull > room && g.e > Math.max(.5, vd / ratio + .04)) pull = room;      // the performance of a car is known with all that turns in it
    if (q.rev >= 0) pull = 0;
    const ve = g.e * ratio + pull / me * t, sync = (ve - vd) / (t * (1 / me + 1 / give)); let F = clamp(sync, -Math.min(cap, help ? s.mass * 3 : cap), help ? Math.min(cap, room) : cap); if (open && !c.reverse && !q.hand && !q.hold) g.e += (clamp(vd / ratio, idle, 1.02) - g.e) * Math.min(1, t * 45); else g.e = (ve - F / me * t) / ratio;
    if (q.rev >= 0) { F = 0; g.e += (q.rev - g.e) * Math.min(1, t * (q.rev > g.e ? 10 : 5)); } g.e = clamp(g.e, idle, 1.04);
    for (let a = 0; a < 2; a++) {
      const part = a ? d : 1 - d, l = a * 2, r = l + 1, B0 = q.brake[a] / 2 + (a && q.hand ? P[l].F * 1.3 : 0); for (const n of [l, r]) {
        const p = P[n], was = w[n]; let x = was + t * (F * part / 2 - fx[n]) / (mw + gain[n] * t), br = hot && !(a && q.hand) ? B0 * hot.stop[n] : B0; if (help && !(a && q.hand)) { const to = p.vl * (1 - p.hold * .95); if (p.vl > 2) br = Math.min(br, Math.max(0, (was - to) * mw / .006 + fx[n] * -1)); }
        const st = br * t / (mw + gain[n] * t); x = Math.abs(x) <= st ? 0 : x - Math.sign(x) * st; w[n] = x; if (hot) p.D += br * Math.abs(x);
      }
      const dw = w[l] - w[r], can = ((part ? lock * Math.abs(F) * part : 0) + (part ? pre * s.mass : 0)) * t / mw, e = clamp(dw / 2, -can, can); w[l] -= e; w[r] += e;
    }
    if (d > 0 && d < 1) { const df = (w[0] + w[1] - w[2] - w[3]) / 2, e = clamp(df / 2, -1, 1) * Math.min(1, RIG.mid * Math.abs(F) * t / mw / Math.max(.001, Math.abs(df))); w[0] -= e; w[1] -= e; w[2] += e; w[3] += e; }
  }
  // ---- what the car feels
  const out = { X: 0, Y: 0, turn: 0, Xf: 0, Yf: 0, Xr: 0, Yr: 0, spin: 0, lockup: 0 }, load = (c.loads ??= [0, 0, 0, 0]), all = N[0] + N[1] + N[2] + N[3] + 1;
  for (let n = 0; n < 4; n++) {
    const p = P[n], X = p.X / RIG.parts, Y = p.Y / RIG.parts, bx = X * p.co - Y * p.si, by = X * p.si + Y * p.co, over = Math.abs(g.k_[n]) / p.best - 1.4, part = N[n] / all; out.X += bx; out.Y += by; out.turn += p.x * by + p.sg * hw * bx * law.pull - Y * RIG.trail * Math.max(0, 1 - Math.hypot(g.a[n], g.k_[n] * RIG.long) / (p.best * RIG.long)); load[n] = N[n]; if (n > 1) { out.Xr += X; out.Yr += Y; } else { out.Xf += X; out.Yf += Y; }
    if (over > 0 && Math.abs(u) > 1) { if (g.k_[n] > 0) spin += Math.min(1, over / 3) * part * 1.6; else stands += Math.min(1, over / 3) * part * 1.6; } g.ang[n] += w[n] * dt / s.wheel[a4(n)];
  }
  if (c.heat) heat(c, dt, P.map((p) => p.Q / RIG.parts), N, P.map((p) => p.D / RIG.parts * (c.cell ? 1 - c.cell.back : 1)));      // full physics plus
  g.u = u; out.spin = Math.min(1, spin); out.lockup = Math.min(1, stands); return out;
}
const a4 = (n) => (n > 1 ? 1 : 0);
