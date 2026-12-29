// The four wheels of a car one by one (the model "four wheels", physics.js): each with its own load, ground, slip and limit. No three.js.
// physics.js says what the axles carry and what brakes and engine want of them; this says what the four tyres make of it.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// sens: how much of its grip (share) a tyre loses when it carries twice its part. body: how the body leans over: at once through the linkages (geo), the rest as a weight on springs that swings (rate 1/s, damp).
// front: share of the roll the front axle holds up, with rear, all and front wheels driven. back: how much more firmly and strongly the rear tyres hold than the front ones (stiffness, grip): what keeps a real car straight.
// moments: share of the added yaw moments of physics.js, by help. easy: arcade, moments: the same there, sens, back: share of the two above, pull: of the turning that comes from braking harder on one side (all of it pushes a car wide that brakes in a bend).
// lock: how much of the pull a wheel in the air cannot use the differential hands to the other one, without a setup and per unit of it.
export const FOUR = { sens: .13, geo: .3, rate: 16, damp: .7, front: [.6, .54, .5], back: { bite: [1.12, 1.15, 1.25], grip: [1.03, 1.03, 1.04] }, lock: [.45, .35], track: .85, moments: [.25, .45, .7], easy: { moments: [.8, 1, 1], sens: .7, back: .3, pull: .15 } };
// A car set up neutral (cars.js), driven without help: nothing holds it but its tyres, so they are chosen to fit it. The rear ones get the size at which both axles reach their limit together in a steady bend, but for a margin (hold: with four wheels, with full physics, where the front wheels that are turned in and the differential hold the nose back as well); pre: what the differential locks without any pull;
// bite: how much stiffer they are than the front ones; flat: how much of what a tyre loses beyond its best slip it keeps, so that a slide comes slowly and can be caught; moments: share of the damping of the yaw that the model with two axles has without help (four wheels, full physics).
export const EVEN4 = { hold: [.05, -.11], pre: .1, bite: 1.1, flat: .9, moments: [.7, 1] };
export const evened = (c) => (c.aids || c.arcade || !c.neutral ? 0 : Math.min(1, c.evenly()));
// Nf, Nr: what the axles carry in a steady bend at this speed; T: what goes across (N); fs: share of it in front
export function balance(Nf, Nr, T, fs, sens, own = 0) { const cap = (N, d) => { d = Math.min(Math.abs(d), N * .49); const x = d / (N / 2); return 1 - sens * x * x; }; let f = T * fs, r = T - f; if (f > Nf * .49) { r += f - Nf * .49; f = Nf * .49; } if (r > Nr * .49) r = Nr * .49; return clamp(cap(Nf, f) / cap(Nr, r), .8, 1.2) * (1 + EVEN4.hold[own]); }
export const kind = (s) => (s.drive >= .75 ? 0 : s.drive >= .3 ? 1 : 2);
export const track = (s) => 2 * s.half[1] * FOUR.track;
// The sideways push the body feels (m/s²) as it leans over: it follows the tyres with a little swing.
export function lean(c, dt, push) { const w = FOUR.rate * c.law.rate, x = c.sway ?? 0, v = c.swayV ?? 0; c.swayV = v + (w * w * (push - x) - 2 * FOUR.damp * w * v) * dt; c.sway = x + c.swayV * dt; c.pushed = push; }
// q: Nf, Nr loads; Ff, Fr limits lengthways; Sf, Sr sideways; af, ar slip (rad) as the tyres feel it; kf, kr stiffness; brakeF, brakeR, driveF, driveR (N, forwards); hand: handbrake; ground: grip of the ground under fl, fr, rl, rr, mean: what the limits were worked out with
// Answers { Xf, Yf, Xr, Yr, turn }: turn is the moment (Nm) of left against right.
export function wheels(c, q, tyre) {
  const s = c.spec, k = kind(s), tw = track(s), h = s.h, out = { Xf: 0, Yf: 0, Xr: 0, Yr: 0, turn: 0, spin: 0, lockup: 0 }, law = c.law, over = s.mass * h / tw * law.over * (FOUR.geo * (c.pushed ?? 0) + (1 - FOUR.geo) * (c.sway ?? 0)), sens = FOUR.sens * (c.arcade ? FOUR.easy.sens : 1) * law.sens, back = c.arcade ? FOUR.easy.back : 1, firm0 = 1 + (FOUR.back.bite[k] - 1) * back, fs = FOUR.front[k] + .06 * (c.tu.roll ?? 0) + law.front, ev = evened(c), hold0 = 1 + (FOUR.back.grip[k] - 1) * back, hold = ev ? hold0 + (balance(q.N0[0], q.N0[1], s.mu * c.grip * q.mean * (q.N0[0] + q.N0[1]) * h / tw * law.over, fs, sens) - hold0) * ev : hold0;
  const firm = firm0 + (EVEN4.bite - firm0) * ev, curve = ev ? (a, k) => { const y = tyre(a, k); return Math.abs(a) * k * 11 > 1.885 ? y + (Math.sign(y) - y) * EVEN4.flat * ev : y; } : tyre;
  // the load that goes across, by axle; what an axle cannot hold once its inner wheel is in the air goes to the other one
  let df = over * fs, dr = over - df; const mf = q.Nf * .49, mr = q.Nr * .49; if (Math.abs(df) > mf) { dr += df - Math.sign(df) * mf; df = Math.sign(df) * mf; } if (Math.abs(dr) > mr) { df = clamp(df + dr - Math.sign(dr) * mr, -mf, mf); dr = Math.sign(dr) * mr; }
  const load = (c.loads ??= [0, 0, 0, 0]), mild = s.mu * c.grip * c.worn * q.mean * 2 * h / tw, ue = Math.max(Math.abs(c.u), 4), help = c.holds; load[0] = q.Nf / 2 + df; load[1] = q.Nf / 2 - df; load[2] = q.Nr / 2 + dr; load[3] = q.Nr / 2 - dr;
  for (let a = 0; a < 2; a++) {
    const N = a ? q.Nr : q.Nf, half = N / 2, limit = a ? q.Fr : q.Ff, side = (a ? q.Sr * hold : q.Sf) / (1 - sens * Math.min(.95, mild) ** 2), slip = a ? q.ar : q.af, stiff = a ? q.kr * firm : q.kf, brake = (a ? q.brakeR : q.brakeF) / 2, drive = a ? q.driveR : q.driveF, X = [0, 0], room = [0, 0];
    for (let w = 0; w < 2; w++) room[w] = Math.max(1, limit * load[a * 2 + w] / N * q.ground[a * 2 + w] / q.mean * (1 - sens * .5 * (load[a * 2 + w] / half - 1)));
    // the engine drives both wheels alike; what one of them cannot put down goes in part to the other
    let dl = drive / 2, d2 = drive / 2; if (drive > 0) { const lock = clamp(FOUR.lock[0] + FOUR.lock[1] * c.tu.diff + law.lock, 0, 1), el = Math.max(0, dl - room[0]) * lock, er = Math.max(0, d2 - room[1]) * lock; dl += er - el; d2 += el - er; }
    for (let w = 0; w < 2; w++) {
      const n = a * 2 + w, sg = w ? -1 : 1, F = room[w], S = Math.max(1, side * load[n] / N * q.ground[n] / q.mean * (1 - sens * (load[n] / half - 1))), al = slip * ue / Math.max(4, Math.abs(c.u) + sg * c.r * tw / 2); let y = S * curve(al, stiff) * (a && q.hand ? .45 : 1), x = brake + (w ? d2 : dl) - (a && q.hand ? F * .6 : 0);
      const lim = F * (help ? Math.sqrt(Math.max(.06, 1 - (y / S) ** 2 * .96)) : 1);
      if (x < 0 && !a && c.sure && lim < F * .62) { x = Math.max(x, -F * .62); y *= Math.sqrt(1 - (x / F) ** 2); }      // full help, far too fast: stopping comes first
      else if (Math.abs(x) <= lim) { if (!help) y *= Math.sqrt(Math.max(.05, 1 - (x / F) ** 2)); }
      else if (help) x = Math.sign(x) * lim * .98;
      else { const m = Math.min(1, Math.abs(x) / F - 1), z = Math.min(1, m * 1.8), part = load[n] / N; if (x > 0) out.spin += m * part; else out.lockup += m * part; x = Math.sign(x) * F * (.94 - .1 * z); y *= .72 - .3 * z; }      // this wheel spins or stands: it steers less and less, the other one still does
      X[w] = x; if (a) { out.Xr += x; out.Yr += y; } else { out.Xf += x; out.Yf += y; }
    }
    out.turn += (X[0] - X[1]) * tw / 2;
  }
  out.spin = Math.min(1, out.spin); out.lockup = Math.min(1, out.lockup); if (c.arcade) out.turn *= FOUR.easy.pull; out.turn *= law.pull; return out;
}
