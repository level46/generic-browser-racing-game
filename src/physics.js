// A car on four tyres, folded to two axles: slip angles, a friction ellipse per axle, load moving with braking,
// downforce, slopes and crests, a gearbox. Stepped at 240 Hz. No three.js, so node can test it.
import { G, PRESS, wrapAngle } from './track.js';
import { evened, EVEN4, FOUR, wheels, lean as sways } from './wheels.js'; import { PLAIN } from './laws.js'; import { RIG, rig } from './rig.js';
import { DIRTY, loss } from './air.js'; import { boost, gives, takes } from './cell.js'; import { digs, rolling } from './tip.js'; import { MOTO, agile, loads, rides } from './moto.js';      // full physics plus
export { collide } from './contact.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const DT = 1 / 240;
const ROLL = [.012, .02, .11, .42];       // road, kerb, grass, gravel
const B = 11, C = 1.45, PEAK = .125;                               // tyre curve; the slip angle where it peaks (rad)
// A neutral car: too fast in a bend it slides over all four wheels instead of straight on over the front ones. grow: how far the tail may come along (share of the peak slip angle) before it is
// caught, turn: how firmly the rear is brought to the slip of the front (1/s²), ease: how much of the lock beyond what the bend needs the wheels give back once the tail slides too, setup: how strongly the anti-roll bars, tyres and springs of the setup shift it. scrub: asking for more lock than the tyres can use still costs speed, as it does when the front ones are dragged sideways: without it the car would run wide faster.
// the limiter where wheels turn by themselves: from the first to the second (share of the highest revs) it takes the power away, so that the engine stands there instead of hopping
const LIMIT = [.992, 1.012];
const EVEN = { grow: .22, turn: 34, ease: .72, setup: 5, scrub: 1 };
const RELAX = .45, TALL = 1.4, ARM = 1.3;
const LYING = { steer: 0, throttle: 0, brake: .8, handbrake: 0, gear: 0, hold: true };
const tyre = (a, k = 1) => Math.sin(C * Math.atan(B * k * a));
export const TYRES = ['fl', 'fr', 'rl', 'rr'], sound = () => ({ front: 0, rear: 0, left: 0, right: 0, engine: 0, cool: 0, fl: 0, fr: 0, rl: 0, rr: 0 });
export const DAMAGE = { off: 0, light: .4, full: 1 };

// A motorcycle on grass or gravel, by level: how far it may lean (rad), how hard it may be braked and given gas (1: all of it), how fast it may be (m/s), how
// quickly it is lost beyond that (1/s), and how much the soft ground holds it back. All four together are what upsets it; ridden gently it calms down again.
export const TURF = { mild: { lean: .6, brake: 1, gas: 2, fast: 75, quick: 1.4, drag: .06 }, mid: { lean: .42, brake: .7, gas: 1.4, fast: 50, quick: 2.6, drag: .11 }, hard: { lean: .33, brake: .5, gas: 1.05, fast: 31, quick: 4, drag: .17 } };
// A player's car on grass or gravel, by level: how much the soft ground holds it back besides rolling (drag, share of the weight) and how much of the throttle is lost there (slip). Below FULL (m/s) both are less and less, so that even a weak car always gets out again.
export const SOIL = { mild: { drag: .2, slip: .35 }, mid: { drag: .4, slip: .75 }, hard: { drag: .8, slip: 1 } }; const FULL = 30;
// How far a player's car may drift, by level; without one the tail is caught as soon as the tyres let go. angle: how far it may hang out (rad) before it is caught, power: how much
// of the rear tyres' hold sideways the throttle takes away in a bend (as much as the rear wheels are driven; a rally car with four driven wheels slides nearly like one with two), free: how much of the damping goes while it slides, counter: how much of the opposite lock the wheels find by themselves.
export const DRIFT = { some: { angle: .3, power: .2, free: .55, counter: .6 }, much: { angle: .55, power: .34, free: .8, counter: .75 }, wild: { angle: .85, power: .46, free: .92, counter: .85 } };
// The same for a computer driver in a rally car: the angle it hangs the tail out through a bend (rad), by level. The driver says where the tail should be (input.swing) and how tight the road
// bends (input.kap); step() then brings the car to that angle and turns the front wheels to whatever holds the bend, which against a tail far out is opposite lock. follow, firm: how fast angle and turning get there (1/s).
export const TAIL = { some: .22, much: .42, wild: .62 }; const SWING = { follow: 4, firm: 11, full: .1 };
const STOP = 1.85;      // brakes: how much more than dry tyres can hold a fully pressed pedal asks for; the tyres' limit is reached at a little over half of it
const VERGE = 1;      // how firmly the verge of a public road holds a car up
// how a motorcycle goes over: the fastest, rad/s, how firmly it follows and how quickly the leaning itself starts
export const LEAN = [4.2, 9, 50];
export class Car {
  constructor(track, spec, { grip = 1, power = 1 } = {}) {
    this.track = track; this.spec = spec; this.grip = grip; this.boost = power; this.worn = this.run = this.feed = this.warm = this.eager = 1; this.heat = null; this.rise = 0;      // worn, run, feed: see pits.js; 1 for tyres that last for ever. heat, warm, eager: see heat.js; 1 where tyres have no warmth
    this.tu = spec.tu ?? { aeroF: spec.b / (spec.a + spec.b), latF: 1, latR: 1, longF: 1, longR: 1, biteF: 1, biteR: 1, kerb: 0, travel: 1.9, bias: .58, brake: 1, diff: 0, low: 1 };
    this.squash = .6 * spec.clA * spec.vmax ** 2 / (spec.mass * G) + .6; this.fragile = 0; this.sure = false; this.mend();
    this.tank = 1; this.nitro = false; this.sphere = this.dirt = this.cell = null; this.wake = 0; this.four = this.full = false; this.rig = null; this.law = PLAIN; this.made = track.made; this.peak = PEAK / track.made.bite; this.L = spec.a + spec.b; this.Iz = spec.mass * spec.a * spec.b * 1.05;
    const n = spec.gears, top = spec.vmax * 1.03; this.ratio = Array.from({ length: n }, (_, i) => spec.first * (top / spec.first) ** ((n > 1 ? i / (n - 1) : 1) ** .86)); this.cap = top; this.ratio[n - 1] = top * 1.1;   // speed at the limiter, per gear; the last one is longer: flat out the engine runs free, below the limiter, and the power fades out at the car's top speed
    Object.assign(this, { h: 0, h0: 0, vy: 0, air: 0, land: 0, eased: 0, x: 0, z: 0, th: 0, u: 0, v: 0, r: 0, steer: 0, throttle: 0, brake: 0, gear: 1, shift: 0, rpm: spec.idle, i: -1, s: 0, off: 0, along: 0, lap: 0, dist: 0, auto: true, aids: 2, abs: false,
      ax: 0, ay: 0, skid: 0, spin: 0, lockup: 0, surf: 0, hit: 0, tow: 0, handbrake: 0, reverse: false, down: 0, side: 1, bank: 0, arc: 0, y: 0, pitch: 0, roll: 0, wheel: 0, spool: 0, gripF: 0, gripR: 0 });
  }
  place(s, off, speed = 0) { this.scrape = this.heel = this.heelV = this.loft = 0; this.ride = null; this.caught = false; this.roller = null; this.upset = 0; this.man = null; this.down = 0; this.roll = 0; this.hold = this.made?.grips[0] ?? 1;
    const t = this.track, i = ((Math.round(s / t.ds) % t.n) + t.n) % t.n;
    this.x = t.x[i] + t.nx[i] * off; this.z = t.z[i] + t.nz[i] * off; this.th = t.th[i]; this.u = speed; this.v = this.r = this.steer = this.bank = this.arc = 0; this.i = i; this.gear = 1; this.shift = 0; this.skid = 0; this.reverse = false;
    while (this.gear < this.spec.gears && speed > this.ratio[this.gear - 1] * .9) this.gear++;
    this.where(); this.lastS = this.s; this.gripF = this.gripR = this.spool = this.sway = this.swayV = this.pushed = this.pulled = 0; this.rig = null; this.h = this.vy = this.air = this.land = this.eased = 0; this.Y = null;
  }
  // Damage, each 0 to 1: bodywork (aerodynamics) front and rear, wheels and suspension left and right, engine and gearbox, radiator (cool),
  // and the four tyres; from .5 on a tyre has a hole and runs flat within seconds.
  mend() { this.dmg = sound(); this.flat = 0; this.dents = []; this.out = false; this.fit = 1; this.mended = true; }
  // A blow at the point (forward f, right w). v: by how much it changed the car's own speed, in m/s, as if it had met a wall that fast. Under 2.5 m/s is only paint.
  harm(f, w, v) {
    if (!this.fragile || v < 2.5) return; const e = this.fragile * (v - 2.5) ** 2 / 200, d = this.dmg, [hl, hw] = this.spec.half, cap = this.fragile < 1 ? .85 : 1, add = (k, x) => { d[k] = Math.min(cap, d[k] + x); };
    const end = Math.abs(f) / hl, side = Math.abs(w) / hw; if (end > .45) { add(f > 0 ? 'front' : 'rear', e); add('engine', e * (f > 0 ? .2 : .3)); if (f > 0 && e > .1) add('cool', (e - .1) * 1.3); } add(w > 0 ? 'right' : 'left', e * (.2 + .6 * side)); if (end > .4 && side > .55 && !this.spec.bike) add((f > 0 ? 'f' : 'r') + (w > 0 ? 'r' : 'l'), e * 1.1);
    if (e > .015) this.dents.push([f, w, Math.min(1, e)]); const sus = Math.max(d.left, d.right); if (sus >= 1 || d.engine >= 1) this.out = true;
    this.fits();
  }
  // rubbing along something at speed (contact.js): paint and bodywork on that side. w: right or left, vt: how fast it rubs, v: what it cost in m/s
  scratch(w, vt, v) { if (!this.fragile || vt < 8) return; const g = w > 0 ? 'right' : 'left'; this.dmg[g] = Math.min(this.fragile < 1 ? .85 : .97, this.dmg[g] + this.fragile * vt * v * .0009); }
  // turned round by a knock: for a moment the tyres do not catch it, so that a push at the rear corner can spin a car
  // ABS and traction control: part of every driving help, or alone (abs)
  get holds() { return this.aids > 0 || this.abs; }
  upsets(r) { if (!this.arcade && !this.spec.bike && r > .5) this.loose = Math.max(this.loose ?? 0, Math.min(this.aids > 1 ? .3 : .6, r * .2)); }
  // how fast a sensible driver still takes a bend
  fits() { const d = this.dmg; this.fit = 1 - .12 * Math.max(d.left, d.right) - .07 * Math.max(d.front, d.rear) - .2 * Math.min(1, this.flat); }
  // What gets worse by itself: a tyre with a hole loses its air, an engine without coolant runs hot, the more the harder it has to pull.
  ail(dt, pull) {
    const d = this.dmg, cap = this.fragile < 1 ? .85 : 1; let flat = 0; for (const k of TYRES) { if (d[k] >= .5 && d[k] < cap) d[k] = Math.min(cap, d[k] + dt / 9); flat += Math.max(0, d[k] - .5) * 2; }
    if (flat !== this.flat) { this.flat = flat; this.fits(); } if (d.cool > .05 && d.engine < cap) { d.engine = Math.min(cap, d.engine + dt * d.cool * (.12 + .88 * pull) * .011 * this.fragile); if (d.engine >= 1) this.out = true; }
  }
  // Coming down hard from a jump bends the suspension; a rally car takes more.
  jolt(v) { const o = v - (this.spec.rally ? 11 : 7.5); if (!this.fragile || o <= 0) return; const cap = this.fragile < 1 ? .85 : 1; for (const k of ['left', 'right']) this.dmg[k] = Math.min(cap, this.dmg[k] + this.fragile * o * o / 90); if (this.dmg.left >= 1) this.out = true; this.fits(); }
  // A motorcycle that is knocked over slides to a stop on its side; then the rider picks it up, on the road.
  fall(side) { if (this.down > 0) return; this.down = 2.8; this.felt = this.why; this.why = null; this.side = Math.sign(side) || 1; this.fell = true; this.man = this.thrown(); }
  // The rider comes off to the side the machine falls to, a little faster than it, tumbles along the ground and comes to rest. h: height of the hop, k: 0..1 how far the tumble has got.
  thrown() {
    const c = Math.cos(this.th), s = Math.sin(this.th), q = this.side, v = Math.hypot(this.u, this.v), out = 1.2 + Math.min(1.6, v * .06), w = Math.sin(this.lay ?? 0);
    return { x: this.x - s * w, z: this.z + c * w, vx: this.u * c - this.v * s - s * q * out, vz: this.u * s + this.v * c + c * q * out, h: .4, vh: .5 + Math.min(1, v * .04), i: this.i, off: this.off, along: this.along, th: this.th, lay: this.lay ?? 0, side: q, hold: Math.max(8.5, v / 2), t: 0, k: 0, last: Math.min(2.2, .7 + v * .06), turns: clamp(Math.round(v / 7), 1, 4) };
  }
  slide(dt) {
    const m = this.man, t = this.track; m.t += dt; m.k = 1 - (1 - Math.min(1, m.t / m.last)) ** 2; m.vh -= G * dt; m.h += m.vh * dt; if (m.h <= 0) { m.h = 0; m.vh = m.vh < -1.5 ? -m.vh * .3 : 0; }
    const v = Math.hypot(m.vx, m.vz), f = v > 0 ? Math.max(0, 1 - (m.h > .04 ? 2.5 : m.hold * (t.out(m.i, m.off) > 1 ? .92 : 1)) * dt / v) : 0; m.vx *= f; m.vz *= f; m.x += m.vx * dt; m.z += m.vz * dt;
    const bx = m.x - this.x, bz = m.z - this.z, near = Math.hypot(bx, bz); if (m.t > .5 && near < 1.9 && near > .01) { const to = Math.min(1.9 - near, dt * 6) / near; m.x += bx * to; m.z += bz * to; }   // the machine sliding up from behind does not go over the rider
    const l = t.locate(m.x, m.z, m.i); m.i = l.i; m.off = l.off; m.along = l.along; const L = t.lerp(t.wl, l.i, l.along) - ARM, R = t.lerp(t.wr, l.i, l.along) - ARM, side = m.off > L ? 1 : m.off < -R ? -1 : 0; if (!side) return;
    const nx = t.nx[l.i] * side, nz = t.nz[l.i] * side, d = Math.min(side > 0 ? m.off - L : -R - m.off, dt * 5 + Math.max(0, (m.vx * nx + m.vz * nz) * dt)), vn = m.vx * nx + m.vz * nz; m.x -= nx * d; m.z -= nz * d; m.off -= side * d; if (vn > 0) { m.vx -= nx * vn * 1.2; m.vz -= nz * vn * 1.2; }
  }
  // The turbo of a car that has one (spec.nitro): a push on the button and it pulls for a few seconds, then it has to fill up again.
  turbo() { if (this.cell && !this.out) return boost(this.cell); if (!this.spec.nitro || this.out) return null; if (this.nitro) this.nitro = false; else if (this.tank > .15) this.nitro = true; else return false; return this.nitro; }
  where() { const t = this.track, l = t.locate(this.x, this.z, this.i); this.i = l.i; this.s = l.s; this.off = l.off; this.along = l.along; }
  // The steering angle at which the front tyres give their most: full lock on a keyboard means this, not the rack.
  // How much harder this car can corner right now than an ordinary racing car: a thumb on a small stick needs that much more care.
  lively() { const s = this.spec; return clamp(s.mu * this.grip * this.worn * this.warm * this.made.grips[0] * (G + .6 * this.u * this.u * s.clA / s.mass) / 16, 1, 2.6); }
  lockAt(u) { const s = this.spec, ay = s.mu * this.grip * this.worn * this.warm * this.made.grips[0] * (G + .6 * s.clA * u * u / s.mass); return Math.min(s.lock, (this.L * ay / Math.max(16, u * u) * .92 + this.peak * .8) * (1 - (this.arcade ? .22 : .12) * this.brake)); }

  // A drift by the computer driver: how much of the car it has in hand, 0 to 1. It lets go gradually, so that from one bend into the next the car swings over in one go.
  swung(dt, input) { const to = input.swing && this.u > 5 && !this.reverse ? Math.min(1, Math.abs(input.swing) / SWING.full) : 0; return (this.swing = to > (this.swing ?? 0) ? to : Math.max(to, (this.swing ?? 0) - dt * 2.5)); }
  // The angle of the front wheels that carries the car round a bend of this curvature while its tail hangs out: what the rear tyres and the engine do not give, the front ones have to.
  counter(kap) {
    const q = this.held; if (!q) return 0; const u = Math.max(4, this.u), b = Math.atan2(this.v, u), y = clamp(((this.spec.mass * u * u * kap + q.X * Math.sin(b)) / Math.cos(b) - q.Yr) / q.Sf, -.96, .96);
    return clamp(Math.tan(Math.asin(y) / C) / (B * this.tu.biteF * this.made.bite * this.law.stiff) + Math.atan2(this.v + this.spec.a * this.r, u), -this.spec.lock, this.spec.lock);
  }

  // How neutral the car is right now, 0 (it pushes over its front wheels at the limit) to 1.25. The setup moves it both ways. Not on gravel or beside the road.
  evenly() { return this.neutral && this.made.bite >= 1 && this.surf < 2 ? clamp(this.neutral * (1 + EVEN.setup * (this.tu.latF / this.tu.latR - 1)), 0, 1.25) : 0; }

  // A motorcycle is steered by leaning: the input asks for a share of the greatest lean, half the way is half the angle.
  // Walking pace is limited by the handlebars instead. reach: the tightest bend at this speed and the lean it takes.
  reach(u) { const s = this.spec, uu = Math.max(1, u * u), g = Math.max(3, G + clamp(this.track.crest[this.i] * uu, -G * .6, G * .5) + (this.press ?? 0)), most = Math.atan(s.mu * this.grip * this.worn * this.warm * (this.hold ?? this.made.grips[0]) * g / G * (this.aids > 1 ? .975 : .99)); return [Math.min(G * Math.tan(most) / uu, .24), most]; }
  leanFor(kap, u) { const [k, most] = this.reach(u); kap -= (this.help ?? 0) / Math.max(1, u * u); return clamp(Math.atan(kap / k * Math.tan(most)) / most, -1, 1); }     // the input that rides a bend of this curvature
  rollTo(dt, x) {
    this.hold += clamp(this.made.grips[Math.min(3, this.surf)] - this.hold, -dt * .9, dt * .9);      // on grass the bike comes up over a moment, not at once
    const u = Math.abs(this.u), [k, most] = this.reach(u), uu = Math.max(1, u * u), want = Math.atan(k * Math.tan(x * most) / Math.tan(most) * uu / G), [fast, firm, start] = this.spec.moto ? [agile(this, u)[0], LEAN[1], agile(this, u)[1]] : LEAN, top = Math.min(fast, this.most ?? 9), quick = top * (this.spec.moto ? 1 : 1 - Math.min(.3, u / 280)); this.roll += (clamp((want - this.bank) * firm, -quick, quick) - this.roll) * Math.min(1, dt * start); this.bank += this.roll * dt;      // it has weight: the leaning itself starts and ends softly
    this.arc = clamp((G * Math.tan(this.bank) + (this.help ?? 0)) / uu, -.26, .26); this.steer = Math.atan(this.L * this.arc);
  }

  // Off the road the ground gives way: the bike starts to snake, more and more, and in the end it goes down. turf: the level, or nothing.
  snake(dt, input) {
    const q = this.turf, u = Math.abs(this.u); let up = this.upset ?? 0; if (!q || this.down > 0) { this.upset = 0; return 0; }
    const soft = this.track.surface(this.i, this.off) >= 2 && !(this.h > .1), much = soft && u > 5 ? Math.hypot(this.bank / q.lean, input.brake / q.brake, input.throttle / q.gas, u / q.fast) - 1 : -1; this.soft = soft;
    up = this.upset = clamp(up + dt * (much > 0 ? q.quick * Math.min(2, much) : soft ? -.5 : -1.4), 0, 1); if (up >= 1) { this.fall(this.bank || Math.sin(this.shake)); return 0; }
    this.shake = (this.shake ?? 0) + dt * 10; return Math.sin(this.shake) * up * .3 * Math.min(1, u / 12);
  }

  // A rally road has crests: where it falls away faster than the car does, the car flies.
  fly(dt) {
    const t = this.track, y = t.road(this.i, this.along), climb = t.lerp(t.slope, this.i, this.along) * this.u * Math.cos(this.th - t.th[this.i]); if (this.Y === null || Math.abs(this.Y - y) > 12) { this.Y = y; this.vy = climb; }
    this.vy -= (G + (this.spec.rally ? 0 : .6 * this.spec.clA * this.u * this.u / this.spec.mass)) * dt;      // wings press a racing car down in the air as well, or it would sail over a crest at 300 km/h
    this.Y += this.vy * dt; if (this.Y <= y) { if (this.h0 > .1) { this.land = Math.max(this.land, climb - this.vy); this.landed = climb - this.vy; this.jolt(this.landed); } this.Y = y; this.vy = climb; this.air = this.h0 = 0; } else this.air += dt; this.h = this.Y - y; this.h0 = Math.max(this.h0, this.h);
  }

  // the physics as the player set it (laws.js)
  rule(law) { if (!law || this.spec.bike) return; this.law = law; this.peak /= law.stiff; }
  // With four wheels (four) in half steps: the loads swing faster than the rest.
  step(dt, input) { if (!this.four || this.spec.bike) return this.move(dt, input); this.move(dt / 2, input); this.move(dt / 2, input); }
  move(dt, input) {
    const s = this.spec, t = this.track, m = s.mass, GRIP = this.arcade ? this.made.grips.map((g) => g + (this.made.grips[0] - g) * .45) : this.made.grips; if (t.open) this.fly(dt); const flying = this.h > .1, hang = t.open ? clamp(1 - this.h / .13, .02, 1) : 1; this.land = Math.max(0, this.land - dt * 9);
    if (this.roller) return this.lies(dt);
    if (this.down > 0) { input = LYING; this.down -= dt; this.r *= 1 - 3 * dt; this.slide(dt); if (this.down <= 0) { this.down = 0; this.place(this.s, t.keep(this.i, this.off, 1)); } }
    let { throttle, brake } = input;
    // ---- steering: the wheel turns at a human speed
    if (s.bike) { const w = this.snake(dt, input); this.rollTo(dt, clamp(clamp(input.steer, -1, 1) + w, -1, 1)); } else { const D = this.drift, g = (this.sliding = D && this.u > 4 && (this.surf < 2 || this.made.bite < 1) ? clamp((Math.abs(this.slipR ?? 0) - this.peak * .9) / (this.peak * .8), 0, 1) : 0); let target = clamp(input.steer, -1, 1) * this.lockAt(Math.abs(this.u)) + (g ? g * D.counter * clamp(Math.atan2(this.v + s.a * this.r, this.u), -.7, .7) : 0), even = this.evenly(); if (even && target * this.r > 0) { const free = this.L * Math.abs(this.r) / Math.max(4, this.u) + this.peak * (.8 - EVEN.ease * even * clamp(((this.slipR ?? 0) * Math.sign(target) / this.peak - .5) / .4, 0, 1)); this.eased += (Math.max(0, Math.abs(target) - free) - this.eased) * Math.min(1, dt * 12); target = Math.sign(target) * Math.min(Math.abs(target), free); } else this.eased = 0; const sw = this.swung(dt, input); if (sw) target += (this.counter(input.kap) - target) * sw; const quick = dt * (1 + Math.max(g, sw)) * (clamp(1.9 - Math.abs(this.u) * .032, .85, 1.9) * (this.arcade ? 1.15 : 1)) * this.law.quick; this.steer += clamp(target - this.steer, -quick, quick); }   // the faster, the less far the hands turn
    if (s.bike) { const to = this.down > 0 ? this.side * 1.38 : this.bank; this.lay = this.down > 0 ? (this.lay ?? 0) + (to - (this.lay ?? 0)) * Math.min(1, dt * 6) : to; }
    const tu = this.tu, d = this.dmg, sus = Math.max(d.left, d.right), air = (k) => Math.max(0, d[k] - .5) * 2, fl = this.flat ? air('fl') : 0, fr = this.flat ? air('fr') : 0, soft = this.flat ? air('rl') + air('rr') : 0; if (this.fragile) this.ail(dt, throttle); const wa = this.steer + ((d.right - d.left) * .026 + (fr - fl) * .03) * clamp(Math.abs(this.u) / 6, 0, 1);   // a bent wheel or a flat tyre pulls to its side
    if (this.out) { throttle = 0; }
    // ---- reverse: brake pressed while standing. A brake still down from before the start only holds the car.
    if (input.hold) this.still = true; else if (brake < .1) this.still = false;
    if (this.u < .6 && brake > .4 && !this.still && throttle < .1 && !input.hold) this.reverse = true; else if (throttle > .1 || this.u > 1) this.reverse = false;
    let push = throttle; const mire = this.soil && !s.bike ? ((this.surfL > 1) + (this.surfR > 1)) / 2 * Math.min(1, Math.abs(this.u) / FULL) : 0; if (mire) push *= 1 - this.soil.slip * mire; if (this.reverse) { push = 0; brake = 0; }
    const N2 = s.nitro, nitro = N2 && this.nitro ? N2 : null; if (N2) { this.tank = clamp(this.tank + dt * (nitro ? -1 / N2.last : 1 / N2.fill), 0, 1); if (nitro && (!this.tank || brake > .4 || this.reverse)) this.nitro = false; }
    // ---- gearbox
    const v = Math.max(0, this.u); this.shift = Math.max(0, this.shift - dt); let f = v / this.ratio[this.gear - 1]; const own = this.full && this.four && !s.bike, turns = own ? this.rig?.e : s.moto && this.ride?.w ? this.ride.w[1] / this.ratio[this.gear - 1] : 0;      // turns: the engine's own revs, where the driven wheels may run ahead of the car
    if (this.auto && !this.shift) {
      if ((f > .985 || turns > .985 && f > .86) && this.gear < s.gears) { this.gear++; this.shift = (s.swap ?? .07) * (1 + 3 * Math.max(0, d.engine - .4)); } else if (this.gear > 1 && v / this.ratio[this.gear - 2] < (brake > .1 ? .9 : .78)) { this.gear--; this.shift = .05; }
    } else if (!this.auto && input.gear && !this.shift) { const g = clamp(this.gear + input.gear, 1, s.gears); if (g !== this.gear && v / this.ratio[g - 1] < 1.06) { this.gear = g; this.shift = .07; } input.gear = 0; }
    f = (own && this.rig ? this.rig.e * this.ratio[this.gear - 1] : s.moto && this.ride?.w ? Math.max(0, this.ride.w[1]) : v) / this.ratio[this.gear - 1]; if (nitro) f = Math.min(f, .96);
    const slipRev = own || s.moto ? 0 : this.spin * .25, want = clamp(own ? f : Math.max(f + slipRev, this.gear === 1 && !s.eng?.volt ? .25 + push * .3 : 0), s.idle / s.max, 1.02);
    // out of gear (on the grid, during repairs) the engine follows the pedal up to the limiter, as fast as its flywheel lets it; when the clutch comes in it is caught, not dropped
    const free = input.rev !== undefined && !s.eng?.volt, turn = free ? Math.max(s.idle / s.max, .25 + .75 * clamp(input.rev, 0, 1)) * s.max : want * s.max; this.coast = free ? .5 : Math.max(0, (this.coast ?? 0) - dt);
    this.rpm += (turn - this.rpm) * Math.min(1, dt * (own ? 60 : free ? (turn > this.rpm ? 10 : 5) : this.coast && turn < this.rpm ? 7 : 22));
    // the power grows with the revs, with a turbocharger earlier, but there it first has to spin up
    const blow = Math.min(1, s.eng?.turbo ?? 0), low = .42 + .2 * blow, band = s.eng?.volt ? 1 : low + (1 - low) * Math.sin(clamp((f - .2) / (.68 - .1 * blow), 0, 1.12) * Math.PI / 2); this.spool += (push - this.spool) * Math.min(1, dt * (push > this.spool ? 1.6 + 3 * f : 2.2));
    const cell = this.cell, motor = cell ? gives(cell, dt, push, brake, v) : 0, thin = this.sphere && !s.eng?.volt ? this.sphere.dense ** (blow ? .5 : .9) : 1;      // warm air holds less oxygen; a turbocharger makes up for part of it
    const pw = f > (own || s.moto ? LIMIT[1] : 1.01) || this.shift ? 0 : (own || s.moto ? clamp((LIMIT[1] - f) / (LIMIT[1] - LIMIT[0]), 0, 1) : 1) * clamp(51 - 50 * v / (this.cap * (nitro ? nitro.top : 1)), 0, 1) * (motor * .93 + (nitro ? nitro.power : 1) * (cell ? cell.base : s.power) * thin * this.boost * this.feed * (d.engine > .45 && Math.sin(this.s * .9) + Math.sin(this.s * .37) > 2.4 - 1.9 * d.engine ? .15 : 1 - .5 * d.engine) * .93 * band * (1 - (s.eng?.lag ? .34 : .16) * blow * Math.max(0, push - this.spool) * (this.arcade ? .5 : 1)));
    let drive = push * Math.min(pw / Math.max(own || s.moto ? f * this.ratio[this.gear - 1] : v, 7), m * G * (nitro ? 1.1 : s.launch ?? 1.25));
    // ---- loads
    const tilt = t.banked && !flying ? t.across(this.i, this.off, this.along) : 0, lean = tilt ? Math.sin(Math.atan(tilt)) : 0, press = lean ? m * clamp(this.u * this.u * t.lkap[this.i] * lean, 0, G * PRESS) : 0, down = clamp(lean * G * clamp((v - 1) / 4, 0, 1), ...(s.bike ? [-v * v * Math.abs(t.lkap[this.i]), v * v * Math.abs(t.lkap[this.i])] : [-G, G]));   // a banked bend: what presses the car onto the road, and what pulls it to the inside (positive: to the right)
    const A = this.sphere, foul = this.wake ? loss(s) * this.wake : 0, dyn = .6 * v * v * (A ? A.dense : 1), crest = clamp(t.crest[this.i] * v * v, -G * .6, G * 1.1), af0 = dyn * s.clA * tu.aeroF * (1 - .6 * d.front) * (1 - DIRTY.front * foul), ar0 = dyn * s.clA * (1 - tu.aeroF) * (1 - .6 * d.rear) * (1 - DIRTY.rear * foul), W = m * (G + crest) + press, N = (W + af0 + ar0) * hang, most0 = s.bike ? .46 : .3, shiftN = clamp(m * this.ax * s.h / this.L, -N * most0, N * most0);
    const two = s.moto ? loads(this, dt, N, (W * s.b / this.L + af0) * hang) : null, Nf = two ? two[0] : Math.max(N * .08, (W * s.b / this.L + af0) * hang - shiftN), Nr = two ? two[1] : Math.max(N * .08, (W * s.a / this.L + ar0) * hang + shiftN), bite = this.made.bite;
    // ---- what each side rolls on
    const h = s.half[1] * .85, sl = t.surface(this.i, this.off + h), sr = t.surface(this.i, this.off - h); this.surf = Math.max(sl, sr); this.surfL = sl; this.surfR = sr;
    const kerb = ((sl === 1) + (sr === 1)) / 2 * tu.kerb, deep = ((N - press) / (m * G) - 1) / this.squash - tu.travel; this.scrape = deep > 0 ? Math.min(1, deep * 3) : 0;   // the floor touches the road
    const mu = s.mu * this.grip * this.worn * this.warm * ((GRIP[sl] + GRIP[sr]) / 2 + kerb) * (1 - .1 * this.scrape), hurt = 1 - .2 * sus, hurtF = hurt * (1 - .27 * (fl + fr)), hurtR = hurt * (1 - .27 * soft), Ff = mu * Nf * tu.longF * hurtF, Fr = mu * Nr * tu.longR * hurtR,
      // sideways a tyre gains less from more load than it is given, and loses less when it is relieved: braking into a bend shifts the balance, but does not throw the tail out
      Nf0 = Math.max(N * .08, (W * s.b / this.L + af0) * hang), Nr0 = Math.max(N * .08, (W * s.a / this.L + ar0) * hang), law = this.law, keep = s.moto ? MOTO.grip : s.bike ? .8 : law.shift === 1 ? (this.arcade ? .8 : .55) : 1 - (this.arcade ? .2 : .45) * law.shift, Sf = mu * Nf ** (1 - keep) * Nf0 ** keep * tu.latF * hurtF * (this.keen ?? 1), Sr = mu * Nr ** (1 - keep) * Nr0 ** keep * tu.latR * hurtR * (this.drift && !s.bike && v > 6 && (this.surf < 2 || bite < 1) ? 1 - this.drift.power * push * (s.rally ? Math.min(1, s.drive * 1.8) : s.drive) * clamp(Math.max(Math.abs(input.steer) * 1.6 - .4, this.sliding), 0, 1) : 1);
    // ---- tyres: sideways first, then what is left over goes to braking and driving
    const ue = Math.max(Math.abs(this.u), 4), sg = this.u < -.5 ? -1 : 1, af = sg * wa * clamp(Math.abs(this.u), 0, 1) - Math.atan2(this.v + s.a * this.r, ue), ar = -Math.atan2(this.v - s.b * this.r, ue);
    // a tyre has to roll a little before it holds: about half a metre
    const roll1 = Math.min(1, dt * ue / (RELAX * law.relax)); this.gripF += (af - this.gripF) * roll1; this.gripR += (ar - this.gripR) * roll1;
    let Yf = Sf * tyre(this.gripF, tu.biteF * bite * law.stiff), Yr = Sr * tyre(this.gripR, tu.biteR * bite * law.stiff) * (input.handbrake ? .45 : 1);
    // a leaning tyre pushes sideways at once, it does not have to slip first; one that hardly rolls does not push
    let asks = null, across = 0; if (s.bike) { const q = Math.tan(this.bank) * sg * clamp((Math.abs(this.u) - .4) / 2, 0, 1); if (s.moto) across = -q * (s.a * Nf - s.b * Nr), asks = [clamp(Yf, -Sf * MOTO.trail, Sf * MOTO.trail) + Nf * q, Yr + Nr * q]; Yf = clamp(Yf + Nf0 * q, -Sf, Sf); Yr = clamp(Yr + Nr0 * q, -Sr, Sr); }
    const engine = push < .05 && v > 5 ? m * .9 * f : 0, bf = brake * tu.brake * STOP * s.mu * (m * G + dyn * s.clA);   // the same pedal takes the same share of the grip in every car, with its downforce at every speed
    const front = clamp(Nf / (Nf + Nr) + .03 + (tu.bias - .58) * 1.6, .4, .95);   // the brakes follow the weight
    let Xf = -bf * front + drive * (1 - s.drive) - engine * (1 - s.drive), Xr = -bf * (1 - front) + drive * s.drive - engine * s.drive - (input.handbrake ? Fr * .6 : 0);
    this.spin = 0; this.lockup = 0;
    const share = (X, Y, F, S, lock) => {
      if (X > 0) F *= 1 + .05 * lock; const lim = F * (this.holds ? Math.sqrt(Math.max(.06, 1 - (Y / S) ** 2 * .96)) : 1);
      if (X < 0 && this.sure && F === Ff && lim < F * .62) { const b = Math.max(X, -F * .62); return [b, Y * Math.sqrt(1 - (b / F) ** 2)]; }   // full help, far too fast: stopping comes first
      if (Math.abs(X) <= lim) return [X, this.holds ? Y : Y * Math.sqrt(Math.max(.05, 1 - (X / F) ** 2))];
      if (this.holds) return [Math.sign(X) * lim * .98, Y];
      const over = Math.min(1, Math.abs(X) / F - 1); if (X > 0) this.spin = Math.max(this.spin, over); else this.lockup = Math.max(this.lockup, over);
      const k = Math.min(1, over * 1.8); return [Math.sign(X) * F * (.94 - .1 * k), Y * (.72 - .3 * k)];   // spinning or locked: the tyre steers less and less
    };
    let W4 = null; const four = this.four && !s.bike;
    if (four) {
      const rel = wrapAngle(this.th - t.th[this.i]), sn = Math.sin(rel), g = (f, sd) => t.surface(this.i, this.off - f * sn + sd * h), surf4 = [g(s.a, 1), g(s.a, -1), g(-s.b, 1), g(-s.b, -1)], ground = surf4.map((q) => GRIP[q] + (q === 1 ? tu.kerb : 0));
      if (own) {
        W4 = rig(this, dt, { N0: [Nf0, Nr0], mu: [Ff / Nf, Fr / Nr], side: [Sf / (Nf ** (1 - keep) * Nf0 ** keep), Sr / (Nr ** (1 - keep) * Nr0 ** keep)], stiff: [tu.biteF * bite * law.stiff, tu.biteR * bite * law.stiff], steer: wa, brake: [bf * front, bf * (1 - front)], pull: drive, drag: engine, hand: !!input.handbrake, hold: !!input.hold, rev: free ? Math.max(s.idle / s.max, .25 + .75 * clamp(input.rev, 0, 1)) : -1, ground, surf: surf4, mean: Math.max(.05, (GRIP[sl] + GRIP[sr]) / 2 + kerb) });
        ({ Xf, Yf, Xr, Yr } = W4); this.spin = W4.spin; this.lockup = W4.lockup;
      } else {
      const w = wheels(this, { N0: [Nf0, Nr0], Nf, Nr, Ff, Fr, Sf, Sr, af: this.gripF, ar: this.gripR, kf: tu.biteF * bite * law.stiff, kr: tu.biteR * bite * law.stiff, brakeF: -bf * front, brakeR: -bf * (1 - front), driveF: (drive - engine) * (1 - s.drive), driveR: (drive - engine) * s.drive, hand: input.handbrake, ground, mean: Math.max(.05, (GRIP[sl] + GRIP[sr]) / 2 + kerb) }, tyre);
      ({ Xf, Yf, Xr, Yr } = w); across = this.u < 1 || flying ? 0 : w.turn; this.spin = w.spin; this.lockup = w.lockup; }
    } else if (s.moto) { const w = rides(this, dt, { brake, drive, drag: engine, hand: !!input.handbrake, F: [Ff, Fr], S: [Sf, Sr], Y: asks, N: [Nf, Nr], all: N, flying, still: !!input.hold || this.reverse || this.down > 0, ratio: this.ratio[this.gear - 1] }); [Xf, Xr] = w.X; [Yf, Yr] = w.Y;
    } else { [Xf, Yf] = share(Xf, Yf, Ff, Sf, s.drive < .5 ? tu.diff : 0); [Xr, Yr] = share(Xr, Yr, Fr, Sr, s.drive >= .5 ? tu.diff : 0); }
    if (this.u < .3 && !push && !this.reverse) { Xf = Xr = 0; if (W4) W4.X = 0; }
    const drag = .6 * s.cdA * (1 + .1 * (d.front + d.rear) + .1 * this.scrape) * (1 - .38 * this.tow) * (A ? A.dense : 1) * this.u * Math.abs(this.u), roll = ((ROLL[sl] + ROLL[sr]) / 2 * (this.arcade ? .5 : 1) + this.made.roll + .035 * (fl + fr + soft) + (this.turf && this.soft ? this.turf.drag : 0) + (mire ? this.soil.drag * mire : 0)) * (flying ? 0 : 1) * m * G * clamp(this.u / 2, -1, 1), cosS = Math.cos(wa), sinS = Math.sin(wa);
    let X = (W4 ? W4.X : Xf * cosS - Yf * sinS + Xr) - drag - roll - (flying ? 0 : m * G) * t.slope[this.i] * Math.cos(wrapAngle(this.th - t.th[this.i]));
    if (this.eased && !flying) X -= Math.abs(Yf) * Math.sin(this.eased) * EVEN.scrub * (1 + brake) * clamp((this.u - 6) / 8, 0, 1);
    if (this.reverse) X += this.u > -8 ? -m * 3.2 * input.brake : 0;
    if ((input.hold || (brake > .1 && !this.reverse)) && Math.abs(this.u) < .6) { X = -this.u * m * 8; }
    // a standing car stays where it is on a slope until the engine can pull it away
    else if (!flying && Math.abs(this.u) < .35 && (this.reverse ? brake < .05 && input.brake < .05 && push < .02 : push < .02 || X < 0)) X = -this.u * m * 8;
    if (cell) { if (brake > .05 && !this.reverse && !flying) takes(cell, dt, -(Xf + Xr), v); else cell.back = 0; }
    let Y = W4 ? W4.Y + (A && !flying ? m * digs(this) : 0) : Yf * cosS + Xf * sinS + Yr;
    // stability control: damp the yaw the driver did not ask for
    let M = W4 ? W4.turn : s.a * (Yf * cosS + Xf * sinS) - s.b * Yr + across; const tyresOnly = M, loose = this.sliding ? 1 - this.sliding * this.drift.free : 1;
    if (flying) M = 0; else if (this.aids) { const ask = this.u * Math.tan(this.steer) / this.L, lim = (mu * N / m + Math.abs(down)) / Math.max(6, v) * 1.05; M -= this.Iz * (this.r - clamp(ask, -lim, lim)) * (this.aids > 1 ? 5.5 : 2.6) * (bite < 1 ? .6 : 1) * loose * clamp(v / 12, 0, 1); }
    else { const ask = this.u * Math.tan(this.steer) / this.L; M -= this.Iz * (this.r - clamp(ask, -G * mu / Math.max(6, v), G * mu / Math.max(6, v))) * 1.3 * loose * clamp(v / 12, 0, 1); }
    // a pointed front end: while the car turns less than its front wheels ask for, the nose is helped round. Never beyond what is asked, so it does not throw the tail out
    const steady = M; if (this.point && !flying && !this.reverse) { const lim = (mu * N / m + Math.abs(down)) / Math.max(6, v), ask = clamp(this.u * Math.tan(this.steer) / this.L, -lim, lim), less = (ask - this.r) * Math.sign(ask); if (less > 0) M += this.Iz * Math.sign(ask) * less * this.point * loose * clamp(1 - (Math.abs(ar) / this.peak - .6) / .4, 0, 1) * clamp((v - 4) / 8, 0, 1); }
    const even = flying || this.reverse ? 0 : this.evenly(); if (even && af * ar > 0) M += this.Iz * Math.sign(af) * clamp(Math.abs(af) - Math.abs(ar), 0, this.peak) * EVEN.turn * even * loose * clamp((Math.abs(af) / this.peak - .6) / .3, 0, 1) * clamp((1.2 - Math.abs(ar) / this.peak) / .25, 0, 1) * clamp((v - 6) / 8, 0, 1);
    const nose = M - steady; if (!flying) M -= this.Iz * this.r * (.5 + .3 * tu.diff);
    if (s.bike && !flying && !(this.down > 0)) M += this.Iz * (this.u * this.arc - this.r) * (this.aids ? 30 : 6) * clamp(v / 4, 0, 1);   // the lean turns the bike
    // no car turns faster for long than its tyres can bend its path: without this it darts into a bend and then has to be caught
    const most = (mu * N / m + Math.abs(down)) / Math.max(8, v), dart = Math.abs(this.r) - most * .96; if (!flying && dart > 0) M -= this.Iz * Math.sign(this.r) * dart * (this.aids || this.arcade ? 13 : 8) * (bite < 1 ? .4 : 1) * (this.loose > 0 ? .15 : 1) * loose * clamp(v / 12, 0, 1);
    // and catch the tail when it steps out further than it can hold. The handbrake is there to throw it out: then it waits.
    this.loose = input.handbrake ? .9 : Math.max(0, (this.loose ?? 0) - dt); const wait = this.loose > 0 ? .15 : 1, catches = (this.aids > 1 ? 60 : this.aids ? 34 : s.moto ? MOTO.hold : 10) + (this.arcade ? 26 : 0), slip = Math.abs(ar) - Math.max(this.drift && !s.bike && (this.surf < 2 || bite < 1) ? this.drift.angle : 0, this.peak * ((this.aids > 1 ? .75 : this.aids ? .95 : 1.1) + EVEN.grow * even * (this.aids || this.arcade ? 1 : .2)));
    if (!flying && slip > 0) M -= this.Iz * Math.sign(ar) * (slip * catches + (this.aids || this.arcade ? Math.max(0, -Math.sign(ar) * -this.r) * 2.5 : 0)) * wait * clamp(v / 12, 0, 1);
    if (four && !flying) { const share = (own ? RIG : this.arcade ? FOUR.easy : FOUR).moments[this.aids], ev = evened(this); M = tyresOnly + (M - tyresOnly - nose) * (share + (EVEN4.moments[own ? 1 : 0] - share) * ev) * law.hold + nose * (this.aids ? 1 : share) * law.nose; if (own) { this.pushed = Y / m; this.pulled = (X + drag) / m; } else sways(this, dt, Y / m); }      // the tyres do most of it themselves; what turns the nose in is help and stays while there is any
    else if (!s.bike && !flying && (law.hold !== 1 || law.nose !== 1)) M = tyresOnly + (M - tyresOnly - nose) * law.hold + nose * law.nose;
    if (this.swing) { const b = Math.atan2(this.v, Math.max(4, this.u)), path = (Y * Math.cos(b) - X * Math.sin(b)) / m / Math.max(5, v), turn = clamp(path - SWING.follow * ((input.swing ?? 0) - b), -2.6, 2.6); if (!flying) M += (this.Iz * SWING.firm * (turn - this.r) - M) * this.swing; this.held = { X, Yr, Sf }; } else if (input.swing !== undefined) this.held = { X, Yr, Sf };
    this.help = 0; this.press = press / m; if (down) { const c = Math.cos(this.th), q = Math.sin(this.th), nx = t.nx[this.i], nz = t.nz[this.i]; X -= m * down * (nx * c + nz * q); this.help = -down * (nz * c - nx * q); Y += m * this.help; }
    const du = X / m + this.v * this.r, dv = Y / m - this.u * this.r;
    this.u += du * dt; this.v += dv * dt; this.r += M / this.Iz * dt;
    if (Math.abs(this.u) < 1.5) { this.v *= 1 - 6 * dt; this.r *= 1 - 4 * dt; }
    const a = X / m, b = Y / m; this.ax += (a - this.ax) * dt * 14; this.ay += (b - this.ay) * dt * 14;
    this.slipF = af; this.slipR = ar; const over = Math.max(Math.abs(af), Math.abs(ar) * 1.1) / this.peak - 1; this.skid = v > 4 && !flying ? clamp(Math.max(over, this.spin, this.lockup), 0, 1) : 0;
    this.th += this.r * dt; const c = Math.cos(this.th), q = Math.sin(this.th);
    this.x += (this.u * c - this.v * q) * dt; this.z += (this.u * q + this.v * c) * dt;
    const s0 = this.s; this.where(); let ds = this.s - s0; if (ds > t.length / 2) { ds -= t.length; this.lap--; this.crossed = -1; } else if (ds < -t.length / 2) { ds += t.length; this.lap++; this.crossed = 1; } this.dist += ds;
    this.wheel += this.u * dt / s.wheel[0]; this.walls();
    this.throttle = input.rev ?? throttle; this.brake = input.brake; this.hit = Math.max(0, this.hit - dt * 4);
  }
  // rolling over, or lying there (tip.js); then it is put back on the road
  lies(dt) {
    this.down -= dt; rolling(this, dt); this.throttle = this.brake = this.steer = this.skid = this.spin = this.lockup = 0; this.gear = 1; this.rpm += (this.spec.idle - this.rpm) * Math.min(1, dt * 3); this.ax = this.ay = this.pushed = this.pulled = 0; this.crossed = this.crossed || 0; this.th += this.r * dt; const c = Math.cos(this.th), q = Math.sin(this.th), t = this.track;
    this.x += (this.u * c - this.v * q) * dt; this.z += (this.u * q + this.v * c) * dt; const s0 = this.s; this.where(); let ds = this.s - s0; if (ds > t.length / 2) { ds -= t.length; this.lap--; this.crossed = -1; } else if (ds < -t.length / 2) { ds += t.length; this.lap++; this.crossed = 1; } this.dist += ds;
    this.h = 0; this.Y = null; this.hit = Math.max(0, this.hit - dt * 4); this.walls(); if (this.down <= 0) { this.down = 0; this.place(this.s, t.keep(this.i, this.off, 1)); }
  }
  // barriers: the corners of the car against the wall lines, which run along the lap
  // How far a motorcycle with its rider reaches to its left and right, as it leans or lies there: about 1.4 m tall, and all of that has to stay on this side of the barrier.
  sides() { const w = this.spec.half[1], q = this.spec.bike ? Math.sin(this.lay ?? 0) * TALL : 0; return [Math.max(w, -q), Math.max(w, q)]; }
  // The verge rises a little: it holds up whoever is on the way out and lets the car roll back towards the road.
  verge() {
    const t = this.track, d = t.out(this.i, this.off) - .3; if (d <= 0 || this.h > .1 || Math.abs(this.u) < 3) return; const dt = this.four ? DT / 2 : DT, sd = Math.sign(this.off), nx = t.nx[this.i] * sd, nz = t.nz[this.i] * sd, c = Math.cos(this.th), s = Math.sin(this.th), vx = this.u * c - this.v * s, vz = this.u * s + this.v * c, vn = vx * nx + vz * nz; if (vn < -2.5) return;
    const k = VERGE * Math.min(1, d) * dt * (vn > 0 ? 4 + 3 * vn : 3), wx = vx - nx * k, wz = vz - nz * k; this.u = wx * c + wz * s; this.v = -wx * s + wz * c; const to = Math.atan2(wz, wx) + (this.u < 0 ? Math.PI : 0) - Math.atan2(vz, vx) - (this.u < 0 ? Math.PI : 0); this.th += Math.atan2(Math.sin(to), Math.cos(to)) * .9;
  }
  // Beside a public road the land gets rougher until nothing drives there any more: no wall, no knock, it holds the car back and turns it away.
  rough(sd, lim, w) {
    const t = this.track, over = this.off * sd + w - lim; if (over <= 0) return; const dt = this.four ? DT / 2 : DT, nx = t.nx[this.i] * sd, nz = t.nz[this.i] * sd, c = Math.cos(this.th), s = Math.sin(this.th); let vx = this.u * c - this.v * s, vz = this.u * s + this.v * c; const vn = vx * nx + vz * nz, k = Math.min(1, over);
    const slow = 1 - dt * (1 + 2.5 * k), back = vn > 0 ? vn * Math.min(1, dt * (5 + 30 * k)) : 0; vx = vx * slow - nx * back; vz = vz * slow - nz * back; this.u = vx * c + vz * s; this.v = -vx * s + vz * c;
    const d = Math.max(0, over - 1.4) + (vn > -1 ? k * dt * Math.min(2, Math.abs(this.u) * .3) : 0); this.x -= nx * d; this.z -= nz * d; this.off -= sd * d;
  }
  // a tree beside the road: its trunk against the outline of the car
  trees(hl, wl, wr) {
    const t = this.track, T = t.trunks.get(this.i); if (!T) return; for (const [x, z] of T) {
      const c = Math.cos(this.th), s = Math.sin(this.th), dx = x - this.x, dz = z - this.z, f = dx * c + dz * s, w = -dx * s + dz * c, pf = clamp(f, -hl, hl), pw = clamp(w, -wl, wr), ef = f - pf, ew = w - pw, d = Math.hypot(ef, ew); if (d >= .32 || t.ground?.(x, z) === 6) continue;
      const q = d > .001 ? [ef / d, ew / d] : [Math.sign(f) || 1, 0], nx = q[0] * c - q[1] * s, nz = q[0] * s + q[1] * c, k = .32 - d; this.x -= nx * k; this.z -= nz * k; this.push(-nx, -nz, pf, pw, .15, this.arcade ? .1 : .3);
    }
  }
  walls() {
    if (this.track.open) { const t = this.track, end = this.s < 5 ? 1 : this.s > t.length - 8 ? -1 : 0; if (end && this.u * Math.cos(this.th - t.th[this.i]) * end < 0) { this.u *= .2; const d = end > 0 ? 5 - this.s : t.length - 8 - this.s; this.x += Math.cos(t.th[this.i]) * d; this.z += Math.sin(t.th[this.i]) * d; } }   // the tape across the road at both ends
    const t = this.track, gap = this.spec.bike ? .4 : .25, L = t.lerp(t.wl, this.i, this.along) - gap, R = t.lerp(t.wr, this.i, this.along) - gap, hl = this.spec.half[0], [wl, wr] = this.sides();
    if (t.free) { this.trees(hl, wl, wr); this.verge(); const sd = this.off > 0 ? 1 : -1; if (!t.hard[sd > 0 ? 0 : 1][this.i]) return this.rough(sd, sd > 0 ? L : R, sd > 0 ? wl : wr); }
    if (this.off < L - hl - 1 && this.off > -R + hl + 1) return;
    const rel = wrapAngle(this.th - t.heading(this.i, this.along)), c = Math.cos(rel), s = Math.sin(rel), nx = t.nx[this.i], nz = t.nz[this.i];
    for (const [f, w] of [[hl, wr], [hl, -wl], [-hl, wr], [-hl, -wl]]) {
      const o = this.off - f * s - w * c, side = o > L ? 1 : o < -R ? -1 : 0; if (!side) continue;
      const depth = side > 0 ? o - L : -R - o; this.x -= nx * side * depth; this.z -= nz * side * depth; this.off -= side * depth;
      this.push(-nx * side, -nz * side, f, w, .12, this.arcade ? .05 : .22); if (this.arcade) this.r *= .9;
    }
  }
  // An impulse at the point (forward f, right w) along the normal n, with friction. Returns the closing speed.
  push(nx, nz, f, w, bounce, fric, vx0 = 0, vz0 = 0, mass2 = Infinity) {
    const c = Math.cos(this.th), s = Math.sin(this.th), rx = f * c - w * s, rz = f * s + w * c, vx = this.u * c - this.v * s - this.r * rz - vx0, vz = this.u * s + this.v * c + this.r * rx - vz0, vn = vx * nx + vz * nz;
    if (vn >= 0) return 0;
    const m = this.spec.mass, rn = rx * nz - rz * nx, k = 1 / m + rn * rn / this.Iz + (mass2 < Infinity ? 1 / mass2 : 0), J = -(1 + bounce) * vn / k, tx = -nz, tz = nx, vt = vx * tx + vz * tz, Jt = clamp(-vt * m * .3, -fric * J, fric * J);
    const Jx = J * nx + Jt * tx, Jz = J * nz + Jt * tz; this.u += (Jx * c + Jz * s) / m; this.v += (-Jx * s + Jz * c) / m; this.r = clamp(this.r + (rx * Jz - rz * Jx) / this.Iz * .7, -4, 4);
    if (this.spec.bike && -vn > (this.arcade ? 8 : this.aids > 1 ? 7 : 4.5)) this.fall(-w); this.harm(f, w, J / m / (1 + bounce)); this.scratch(w, Math.abs(vt), Math.abs(Jt) / m); this.hit = Math.max(this.hit, Math.min(1, -vn / 14)); return -vn;
  }
}
