// Tyres that wear and fuel that is burned (Wear), and pit stops with the way through the pits (Pits). Only on circuits, in races and against the clock.
// Whoever stops is driven along the circuit's own pit lane (pitlane.js) by itself: nobody on the road can run into them there, and in the lane
// they keep their distance and pass those who stand at their box. No three.js.
import { G } from './track.js';
import { Lane } from './pitlane.js'; import { warmUp } from './heat.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export const PITS = { off: 'Off', worn: 'Without a stop', tyres: 'Stops for tyres', fuel: 'Stops for tyres and fuel' };
// In the settings there are two: pits (off, tyres, fuel) and wear (on, off), as a time trial knows no stops. kindOf: what a race is given; setKind: the settings for a choice.
export const kindOf = (S) => (S.mode === 'trial' || S.pits === 'off' ? (S.wear === 'on' ? 'worn' : 'off') : S.pits);
export const setKind = (k) => ({ pits: k === 'tyres' || k === 'fuel' ? k : 'off', wear: PITS[k] && k !== 'off' ? 'on' : 'off' });
// The tyres. grip: against the ordinary ones; life: how long they last, as a share of the race, but no longer than km; wet: what is left on a dry road, and what water takes away
export const TYRES = {
  soft: { name: 'Soft', c: '#e5342c', grip: 1.028, life: .42, km: 90, wet: [1, .42] },
  medium: { name: 'Medium', c: '#ffd23a', grip: 1, life: .7, km: 140, wet: [1, .42] },
  hard: { name: 'Hard', c: '#f4f5f2', grip: .975, life: 1.1, km: 210, wet: [1, .42] },
  inter: { name: 'Intermediate', c: '#35b45a', grip: 1, life: .9, km: 130, wet: [.95, .2] },
  rain: { name: 'Rain tyres', c: '#3f8cf0', grip: 1, life: 1.1, km: 200, wet: [.86, .07] },
};
export const DRY = ['soft', 'medium', 'hard'];
const WORN = .07, GONE = .35;         // the grip a tyre loses over its life, and how fast it goes beyond that
// What a class carries and how quickly its crew works: kilograms in a full tank, how far that goes (km), seconds for four tyres, seconds to fill the tank
const CREW = { formula: [100, 160, 3, 9], prewar: [180, 160, 18, 20], fifties: [130, 180, 18, 20], legend: [150, 160, 14, 18], proto: [70, 160, 11, 22], gt: [85, 150, 11, 22], v8: [75, 120, 5, 16], saloon: [70, 120, 7, 16], touring: [55, 140, 9, 16], club: [55, 120, 9, 16], gp: [16, 125, 8, 10], bike: [17, 125, 8, 10] }, SOME = [60, 150, 11, 18];
export const crew = (cls) => { const [kg, km, tyres, fill] = CREW[cls] ?? SOME; return { kg, km, tyres, fill }; };
// Without stops: a race wears one set just about down and empties most of a tank, however long it is, but no faster than one of LEAST laps. Against the clock a set
// lasts SET laps and there is fuel for TANK (at most what CLOCK metres need); OVER: what a tyre can still lose when it is worn down, as nobody can change it.
const LEAST = 3, SET = 10, TANK = 5, CLOCK = 25000, OVER = .05;
const SHORT = 5;                     // a race of fewer laps does not wear tyres faster than one of five
// What the car carries: tyres and fuel, and what they do to it
export class Wear {
  constructor(race) {
    const t = race.track, n = Math.max(race.laps, LEAST); Object.assign(this, { race, fuel: true, one: true, clock: race.mode === 'trial' }); this.all = (this.clock ? SET : n) * t.length; this.far = this.clock ? (TANK + .3) * t.length : n * 1.3 * t.length;
    race.entries.forEach((e, k) => { e.box = k; this.ready(e); if (this.clock) e.carry = Math.min(e.crew.kg, e.crew.kg * Math.min(CLOCK, TANK * t.length) / (e.crew.km * 1000)); this.fit(e, 'medium', 1); });
  }
  ready(e) { const c = e.car, s = c.spec, aero = .6 * s.clA * 3025, share = aero / (aero + s.mass * G); e.crew = crew(s.cls); e.light = s; c.spec = { ...s }; e.power = .5 + .35 * share; e.burn = null; }
  get wet() { return this.race.sky.wet; }
  // a set of tyres is on the car, and so much in the tank (1: full); null: as it was
  fit(e, id, fuel = null) { if (id) { e.tyre = { id, w: 0 }; e.car.rubber = id; if (e.car.heat) warmUp(e.car); } if (fuel !== null) e.fuel = this.fuel ? fuel : 0; this.feel(e); }
  // What all this does to the car. worn: its grip against what the road and the weather give everyone, run: how much of the usual speed a driver can carry through a bend, feed: what the engine gets.
  feel(e) {
    const c = e.car, sky = this.race.sky, m = this.mass(e); c.worn = this.grip(e.tyre.id, e.tyre.w) / (1 - (1 - sky.loss[0]) * sky.wet); c.spec.mass = m; c.Iz = m * c.spec.a * c.spec.b * 1.05;
    c.run = Math.min(1.03, c.worn ** e.power) * (e.light.mass / m) ** (e.power - .5); c.feed = this.fuel && e.fuel <= 0 ? .22 : 1;
  }
  // every step: what the metres driven cost
  use(e, dt) {
    const c = e.car, ds = Math.max(0, c.u) * dt, dry = this.wet < .12, q = TYRES[e.tyre.id]; if (!ds || e.done) return;
    e.tyre.w += ds / this.km(e.tyre.id, e) * (1 + 1.5 * (c.skid || 0)) * (c.heat?.scrub ?? 1) * (q.wet[0] < 1 ? (dry ? 2.5 : 1) : dry ? 1 : .6); if (this.fuel) e.fuel = Math.max(0, e.fuel - ds / this.range(e) * (.5 + .75 * c.throttle));
    if (this.race.tick % 60 === e.box % 60) this.feel(e);
  }
  // laps still to be driven after the one going on, and how many the tank is good for from the next crossing of the line
  left(e) { return Math.max(0, this.race.laps - e.laps.length - 1); }
  perLap(e) { return e.burn ?? this.race.track.length / this.range(e); }
  tank(e) { return this.fuel ? e.fuel / this.perLap(e) : Infinity; }
  ahead(e) { const s = e.car.s; return 1 - s / this.race.track.length; }        // the share of this lap that is still to come
  // for the display: a letter, what is left of the tyres (0 to 1), laps in the tank
  show(e) { return { id: e.tyre.id, c: TYRES[e.tyre.id].c, left: clamp(1 - e.tyre.w, 0, 1), laps: this.fuel ? this.tank(e) : null, low: this.fuel && this.tank(e) < (this.clock ? 1.2 : Math.min(1.6, this.left(e) + this.ahead(e))) }; }
  // Against the clock the usual car is the one with what it has in the tank at the start: the first laps are as they always were, and no lap is quicker than that for want of fuel.
  mass(e) { return e.light.mass + (this.clock ? e.carry * (e.fuel - 1) : this.fuel ? e.crew.kg * e.fuel : 0); }
  km() { return this.all; }
  range() { return this.far; }
  grip(id, w) { return (1 - WORN * Math.min(1, w) - OVER * clamp(w - 1, 0, 1)) * (1 - (1 - this.race.sky.loss[0]) * this.race.sky.wet); }
  // every step of a race without stops, and of a time trial
  run(e, dt) {
    this.use(e, dt); const n = e.car.lap; if (e.lapOf !== n) { if (n > 1 && e.lapOf === n - 1 && e.lapFuel > e.fuel) e.burn = e.lapFuel - e.fuel; e.lapOf = n; e.lapFuel = e.fuel; }
    if (!this.clock) return; const left = this.tank(e); if (e.pilot) { if (left < .1 || e.tyre.w >= 1) this.fresh(e, true); } else if (e.me && !e.tip && (left < 1.2 || e.tyre.w > .95)) { e.tip = true; this.race.emit('pit', { seat: e.seat, what: 'old' }); }
  }
  // against the clock: new tyres and what was in the tank at the start, at once
  fresh(e, quiet = false) { if (!this.clock || e.done || e.out) return false; this.fit(e, 'medium', 1); e.lapFuel = null; e.tip = null;      // null: this lap says nothing about what one burns
    if (!quiet) this.race.emit('pit', { seat: e.seat, what: 'fresh' }); return true; }
  keep(e) { return { id: e.tyre.id, w: Math.round(e.tyre.w * 1e4) / 1e4, f: Math.round(e.fuel * 1e4) / 1e4, n: 0, b: e.burn }; }
  back(e, k) { if (!k || !TYRES[k.id]) return; e.tyre = { id: 'medium', w: +k.w || 0 }; e.fuel = clamp(+k.f || 0, 0, 1); e.burn = k.b ?? null; e.lapOf = e.car.lap; e.lapFuel = null; this.feel(e); }
}
export class Pits extends Wear {
  // kind: 'tyres' or 'fuel' (tyres as well); tyre: what the players start on, or 'auto'
  constructor(race, kind, tyre = 'auto', rng = Math.random) {
    super(race); const t = race.track, d = Math.max(race.laps, SHORT) * t.length; Object.assign(this, { fuel: kind === 'fuel', one: (t.data.surface ?? 'asphalt') !== 'asphalt' || t.made.bite < 1, all: d });
    this.lane = new Lane(t, race.entries.some((e) => e.car.spec.bike), Math.max(12, race.entries.length)); this.lane.open();
    this.transit = this.loss();
    race.entries.forEach((e, k) => { e.box = k; e.stops = 0; e.want = { on: false, tyre: 'auto', fuel: 'end', fix: true }; e.taste = rng(); e.asked = -1; });
    for (const e of race.entries) { const own = e.me && !race.demo && TYRES[tyre] && !this.one; this.fit(e, own ? tyre : this.first(e), e.me && !race.demo ? 1 : .84 + .16 * rng()); }
  }
  // seconds the way through the pits costs besides the standing: against the road, with braking for the box and pulling away again
  loss() { const l = this.lane, t = this.race.track, P = this.race.profile, a = l.at(l.s, l.from), b = l.at(l.s, l.to); let road = 0; for (let s = a; s < b; s += t.ds) { const i = t.at(Math.round(s / t.ds)); road += t.lds[i] / P.v[i]; } return Math.max(6, l.time() - road + l.limit * (1 / 10 + 1 / 11) + 1); }
  km(id, e) { return Math.min(TYRES[id].life * this.all, TYRES[id].km * 1000); }            // how far a set goes, in metres
  range(e) { return Math.min(.62 * this.all, e.crew.km * 1000); }        // and a full tank
  get kinds() { return this.one ? ['medium'] : Object.keys(TYRES); }
  grip(id, w, wet = this.wet) { const q = TYRES[id], [a, b] = this.one ? [1, 1 - this.race.sky.loss[0]] : q.wet; return q.grip * (a - b * wet) * Math.max(.6, 1 - WORN * Math.min(1, w) - GONE * Math.max(0, w - 1)); }
  // metres to the place where the lane leaves the road: negative once it is passed, until the finish line
  toEntry(e) { const l = this.lane, L = this.race.track.length, s = e.car.s; return L + l.at(l.s, l.from) - s; }
  missed(e) { return this.toEntry(e) < -12; }
  // can the car still come in, on this lap or (if the way in is behind it) on the next
  may(e) { return this.left(e) - (this.missed(e) ? 1 : 0) >= 1; }
  // ---- when to stop and what for. Counts the seconds the tyres cost over the laps ahead: staying out, or stopping after j laps for this set or that
  lose(id, w, n) { const L = this.race.track.length, per = L / this.km(id) * (TYRES[id].wet[0] < 1 && this.wet < .12 ? 2.5 : 1), lap = this.race.lapTime * .45; let s = 0; for (let k = 0; k < n; k++) s += lap * (1 - this.grip(id, w + (k + .5) * per)); return s; }
  horizon(e) { const r = this.race, n = this.left(e), long = Math.ceil(1.5 * this.km('hard') / r.track.length); return Math.min(n, long, r.sky.kind === 'change' ? Math.max(2, Math.round(110 * r.sky.stretch / r.lapTime)) : 1e9); }
  first(e) { const r = this.race, n = Math.min(r.laps, Math.ceil(1.2 * this.km('hard') / r.track.length)); if (this.one) return 'medium'; const reach = this.fuel ? Math.floor(this.range(e) / r.track.length - .4) : 1e9; let best = null, at = 1e9; this.kinds.forEach((id, k) => { let c = 1e9; for (let j = 1; j <= n; j++) if (j <= reach || n - 1 < 1) c = Math.min(c, this.lose(id, 0, j) + (j < n ? this.transit + e.crew.tyres + Math.min(...DRY.map((q) => this.lose(q, 0, n - j))) : 0)); c += ((e.taste * 7 + k * .37) % 1) * 9; if (c < at) { at = c; best = id; } }); return best; }
  stand(e, tyre, fuel, fix) { const d = Math.max(...Object.values(e.car.dmg)), u = e.crew; return Math.max(tyre ? u.tyres : 0, fuel * u.fill, fix && d > .05 ? 4 + 18 * d : 0) + .8; }
  choose(e) {
    const n = this.horizon(e), N = this.left(e), w = e.tyre.w, id = e.tyre.id, tank = this.tank(e) - this.ahead(e), dry = tank < N - .02, latest = dry ? Math.max(0, Math.floor(tank - .12)) : 1e9; if (N < 1) return { go: false, tyre: null };
    const per = this.race.track.length / this.km(id), at = w + per * this.ahead(e), kinds = this.kinds.filter((k) => this.wet > .1 || DRY.includes(k)), cost = this.transit + e.crew.tyres; let best = { go: false, tyre: null, s: n > latest ? 1e9 : this.lose(id, at, n) }, now = null;
    for (let j = 0; j <= Math.min(n - 1, latest); j++) { const stay = this.lose(id, at, j); for (const k of kinds) { const s = stay + cost + this.lose(k, 0, n - j) - j * .2; if (s < best.s - (j ? 0 : -.01)) best = { go: j === 0, tyre: k, s, in: j }; if (!j && (!now || s < now.s)) now = { tyre: k, s }; } }
    const dmg = e.car.dmg, hurt = Math.max(dmg.left, dmg.right, dmg.engine, Math.max(dmg.front, dmg.rear) * .6, dmg.cool * .7, dmg.fl, dmg.fr, dmg.rl, dmg.rr) > .45 && N > 2; if (hurt || dry && latest < 1) best.go = true; else if (!e.me && !dry && this.wet < .1) { if (best.in === 1 && e.taste < .3) best.go = true; else if (best.go && e.taste > .7 && e.late !== e.stops) { best.go = false; e.late = e.stops; } } if (best.go) best.tyre = now?.tyre ?? 'medium'; best.now = now?.tyre ?? id; return best;
  }
  // how much to fill: enough to the end with a little to spare, or full if it does not reach
  enough(e) { return this.fuel ? clamp((this.left(e) + this.ahead(e) + .3) * this.perLap(e) * 1.03 - e.fuel, 0, 1 - e.fuel) : 0; }
  // a player calls a stop, or thinks better of it
  call(e) { const r = this.race; if (e.stop || e.done || e.out || r.phase !== 'race') return; if (!e.want.on && !this.may(e)) return r.emit('pit', { seat: e.seat, what: 'last' }); e.want.on = !e.want.on; r.emit('pit', { seat: e.seat, what: !e.want.on ? 'cancel' : this.missed(e) ? 'next' : 'call' }); }
  // ---- on the way: who drives in
  watch(e, dt, byself) {
    const r = this.race, c = e.car, L = r.track.length; this.use(e, dt); if (e.done || e.out || r.flag) { e.want.on = false; c.pit = 0; return; } if (r.tick % 4 !== e.box % 4) return; c.pit = 0; const l = this.lane, D = this.toEntry(e), n = e.laps.length; if (!n && c.lap < 1) return;
    if (e.lapFuel === undefined || e.lapOf !== n) { if (e.lapOf === n - 1 && e.lapFuel > e.fuel) e.burn = e.lapFuel - e.fuel; e.lapOf = n; e.lapFuel = e.fuel; }
    const ask = D > 60 && D < (byself ? Math.min(700, L * .3) : L * .4); if (ask && e.asked !== n) { e.asked = n; const q = this.choose(e); e.tip = q.go ? q : null; if (byself) { if (q.go) Object.assign(e.want, { on: true, tyre: 'auto', fuel: 'end', fix: true }); } else if (q.go && !e.want.on) r.emit('pit', { seat: e.seat, what: 'tip', tyre: q.tyre }); }
    if (e.want.on && !this.may(e)) { e.want.on = false; if (e.me) r.emit('pit', { seat: e.seat, what: 'last' }); return; }
    // whoever steers into the lane without a call has come for a stop as well: there is nowhere else to go
    const mouth = l.real && !byself && !e.want.on && this.left(e) && Math.abs(c.off) > r.track.hw + 1.3 && l.within(c.x, c.z) < 2, p = mouth ? l.hit * l.step : l.find(l.rel(c.s)), ajar = mouth && p > l.from - 5 && p < l.first - 30 && Math.abs(l.at(l.off, p)) > r.track.hw + 1.6;
    if (!e.want.on && !ajar || !this.left(e) || c.down > 0 || c.reverse || !(e.hold > 0) === false) return; if (!ajar && (D > 440 || D < -12 || p <= 0 || p > l.from + 40)) return;      // p: only where the way in really begins
    // Up to the way in everybody drives and brakes by themselves (Driver looks at car.pit, a player is told); from there on it goes by itself. The faster and the further across the road, the earlier.
    const cap = l.at(l.cap, p); if (!ajar) { c.pit = cap; if (!byself && e.warned !== n && cap < c.u + 1.5 && D > 60) { e.warned = n; r.emit('pit', { seat: e.seat, what: 'brake', m: Math.round(D / 10) * 10 }); } }
    if (Math.cos(c.th - (ajar ? l.at(l.th, p) : r.track.th[c.i])) > .6 && Math.abs(c.off) < r.track.hw + (ajar ? 30 : 4) && (ajar || D < clamp(c.u * .6, 14, 45) + 2 * Math.abs(c.off - l.at(l.off, l.from)))) this.enter(e, p);
  }
  enter(e, p) {
    const r = this.race, c = e.car, l = this.lane, q = this.choose(e), w = e.want; const h = l.at(l.th, p), dx = c.x - l.at(l.x, p), dz = c.z - l.at(l.z, p); e.stop = { phase: 'in', p, side: dx * Math.sin(h) - dz * Math.cos(h), fore: dx * Math.cos(h) + dz * Math.sin(h), from: p, v: Math.max(4, c.u), box: l.box(e.box), aside: 0, s: l.at(l.s, p), t: 0 }; e.ghost = true; c.down = 0; c.pit = 0; w.on = false; w.best = q.now ?? 'medium'; if (w.tyre === 'auto') w.tyre = w.best; w.row = 0; w.arm = {}; if (e.me) r.emit('pit', { seat: e.seat, what: 'in' });
  }
  // what the crew will do, as it is chosen at the moment
  order(e) { const w = e.want, tyre = w.tyre === 'keep' ? null : w.tyre === 'auto' || !this.kinds.includes(w.tyre) ? w.best ?? e.tyre.id : w.tyre, fuel = !this.fuel || w.fuel === 'none' ? 0 : w.fuel === 'full' ? 1 - e.fuel : this.enough(e); return { tyre, fuel, fix: !!w.fix, repair: Math.max(...Object.values(e.car.dmg)) > .05, time: this.stand(e, tyre, fuel, w.fix) }; }
  // The rows a player can choose from on the way in, and the choice moved on by one.
  rows(e) { return ['tyre', ...(this.fuel ? ['fuel'] : []), ...(Math.max(...Object.values(e.car.dmg)) > .05 ? ['fix'] : [])]; }
  turn(e, row, by) { if (e.stop?.phase !== 'in') return; const w = e.want, list = this.options(row), k = list.indexOf(w[row]); w[row] = list[(k + by + list.length) % list.length]; }
  options(row) { return { tyre: [...this.kinds, 'keep'], fuel: ['end', 'full', 'none'], fix: [true, false] }[row]; }
  // Choosing with whatever steers the car, while it drives in by itself: left and right change the choice, throttle and brake the row. Everything has to come back to the middle first.
  steer(e, inp) {
    const w = e.want, A = w.arm, R = this.rows(e); if (e.stop?.phase !== 'in') return false; const now = { x: Math.abs(inp.steer) > .55 ? Math.sign(inp.steer) : Math.abs(inp.steer) < .25 ? 0 : A.x, y: inp.throttle > .55 ? -1 : inp.brake > .55 ? 1 : inp.throttle < .2 && inp.brake < .2 ? 0 : A.y }; let hit = false;
    if (A.x === 0 && now.x) { this.turn(e, R[Math.min(w.row, R.length - 1)], now.x); hit = true; } if (A.y === 0 && now.y) { w.row = clamp(w.row + now.y, 0, R.length - 1); hit = true; } Object.assign(A, now); return hit;
  }
  // The nearest car ahead in the lane, and whether the way out of a box is free. Those who stand beside the lane are in nobody's way.
  room(e, p) { let v = 1e9; for (const o of this.race.entries) { const b = o.stop; if (!b || o === e || b.phase === 'in' && b.aside > .55 || b.phase === 'stand') continue; const d = b.p - p; if (d > 0 && d < 40 || d === 0 && o.box < e.box) v = Math.min(v, Math.max(0, b.v + (d - 8.5) * 1.6)); } return v; }
  clear(e) { const q = e.stop; return !this.race.entries.some((o) => { const b = o.stop; if (!b || o === e || b.phase === 'stand' || b.phase === 'in' && b.aside > .55) return false; const d = q.p - b.p; return d > -7 && d < 9 + b.v * 1.1; }); }
  // ---- through the pits: along the lane, to a stand at the box, and out again. Answers true when the line was crossed.
  move(e, dt) {
    const q = e.stop, c = e.car, r = this.race, t = r.track, l = this.lane, L = t.length, u0 = q.v; let brake = 0, gas = 0; if (e.done && q.phase !== 'out') q.phase = 'out';      // the race is over: straight through
    if (q.phase === 'stand') { q.v = 0; brake = 1; if ((q.t -= dt) <= 0) { if (!q.served) { q.served = true; this.serve(e); } if (this.clear(e)) this.go(e); } }
    else {
      const to = q.box - q.p, own = (q.p > l.free ? Math.max(l.limit, r.profileOf(e).v[c.i] * .85) : 1e9), pull = Math.min(8, .75 * c.spec.power * c.feed / (c.spec.mass * Math.max(6, q.v))); let most = Math.min(l.at(l.cap, q.p), own, this.room(e, q.p)); if (q.phase === 'in') most = Math.min(most, Math.sqrt(10 * Math.max(0, to)) + .3);
      const hard = q.phase === 'in' ? Math.max(26, q.v * q.v / (2 * Math.max(4, to - 2))) : 26; q.v = q.v > most ? Math.max(most, q.v - hard * dt) : Math.min(most, q.v + pull * dt); brake = q.v < u0 - 1e-4 ? .6 : 0; gas = brake ? 0 : q.v > u0 ? .6 : .2;
      if (q.phase === 'in' && to < .15) { q.phase = 'stand'; q.v = 0; q.done = this.order(e); q.t = q.done.time; if (e.me) r.emit('pit', { seat: e.seat, what: 'stand', time: q.t }); }
    }
    const ds = q.v * dt; q.p = Math.min(l.end, q.p + ds); q.aside = q.phase === 'stand' ? 1 : q.phase === 'in' ? ease(1 - (q.box - q.p) / 12) : q.served ? ease(1 - (q.p - q.box) / 12) : 0; c.crossed = 0;
    const th0 = l.at(l.th, q.p), mine = 1 - ease((q.p - q.from) / Math.max(30, Math.min(90, l.from + 20 - q.from))), fore = q.fore * mine, w = q.side * mine + q.aside * l.aside * l.side, x = l.at(l.x, q.p) + Math.sin(th0) * w + Math.cos(th0) * fore, z = l.at(l.z, q.p) - Math.cos(th0) * w + Math.sin(th0) * fore, th = th0 - (ds > 1e-5 ? clamp(Math.atan((w - (q.w ?? w)) / ds), -.4, .4) : 0), was = c.th; q.w = w; c.x = x; c.z = z;
    const turn = Math.atan2(Math.sin(th - was), Math.cos(th - was)); c.th += ds > 1e-6 ? clamp(turn, -dt * 2.2, dt * 2.2) : 0;
    // its place on the lap comes from the path: the nearest piece of road may be another one
    const s = l.at(l.s, q.p), k = Math.round(s / t.ds), i = t.at(k), d = Math.max(0, s - q.s); if (q.s < 0 && s >= 0) { c.lap++; c.crossed = 1; } q.s = Math.max(q.s, s); c.dist += d; c.i = i; c.s = ((s % L) + L) % L; c.along = s - k * t.ds; c.off = (x - t.x[i]) * t.nx[i] + (z - t.z[i]) * t.nz[i]; c.rise = l.at(l.rise, q.p);
    // what the picture and the sound need to know
    const S = c.spec, g = clamp((q.v - u0) / dt, -14, 9); Object.assign(c, { u: q.v, v: 0, r: turn / dt * (ds > 0 ? 1 : 0), ay: 0, skid: 0, spin: 0, lockup: 0, surf: 0, surfL: 0, surfR: 0, slipF: 0, slipR: 0, bank: 0, roll: 0, lay: 0, arc: 0, steer: 0, h: 0, tow: 0, scrape: 0, brake, throttle: gas, reverse: false, down: 0 }); c.r = clamp(c.r, -1, 1); c.ax += (g - c.ax) * dt * 10; c.hit = Math.max(0, c.hit - dt * 4); c.wheel += ds / S.wheel[0];
    c.gear = 1; while (c.gear < S.gears && q.v > c.ratio[c.gear - 1] * .8) c.gear++; const turnTo = Math.max(S.idle, q.phase === 'stand' ? S.idle * 1.1 : q.v / c.ratio[c.gear - 1] * S.max); c.rpm += (turnTo - c.rpm) * Math.min(1, dt * 8); c.shift = 0;
    if (q.phase === 'out' && !q.told && l.leave - q.p < Math.max(34, q.v * 1.5)) { q.told = true; if (e.me) r.emit('pit', { seat: e.seat, what: 'soon' }); } if (q.phase === 'out' && q.p >= l.leave) this.leave(e); return c.crossed > 0;
  }
  // the crew is done
  serve(e) {
    const q = e.stop, o = q.done; if (o.tyre) { this.fit(e, o.tyre); for (const k of ['fl', 'fr', 'rl', 'rr']) e.car.dmg[k] = 0; } if (o.fuel) e.fuel = Math.min(1, e.fuel + o.fuel); if (o.fix && Math.max(...Object.values(e.car.dmg)) > 0) e.car.mend(); this.feel(e); e.lapFuel = undefined; e.stops++; e.tip = null; q.t = 0; Object.assign(e.want, { on: false, tyre: 'auto', fuel: 'end', fix: true });
  }
  go(e) { e.stop.phase = 'out'; if (e.me) this.race.emit('pit', { seat: e.seat, what: 'go' }); }
  leave(e) { const q = e.stop, c = e.car, th = c.th; const { x, z } = c, o = this.race.track.locate(c.x, c.z, c.i), [lap, dist] = [c.lap, c.dist], w = this.race.track.hw - 1; c.place(o.s, clamp(o.off, -w, w), q.v); c.lap = lap; c.dist = dist; if (Math.abs(o.off) <= w) { c.x = x; c.z = z; c.where(); } c.th = th; c.rise = 0; e.stop = null; e.over = e.along = e.nudge = 0; e.rider = e.guard = null; (e.driver ?? e.pilot)?.wait(); if (e.pilot && e.driver) e.pilot.wait(); if (e.me) this.race.emit('pit', { seat: e.seat, what: 'out' }); }
  // ---- a race stopped for today. Whoever is in the pits then has been served and waits out the rest.
  keep(e) { const q = e.stop; if (q && q.phase !== 'out' && !q.served) { const o = q.done ?? this.order(e); return { id: o.tyre ?? e.tyre.id, w: o.tyre ? 0 : e.tyre.w, f: Math.min(1, e.fuel + o.fuel), n: e.stops + 1, wait: Math.max(1, (q.phase === 'stand' ? q.t : o.time + 6)), fixed: o.fix ? 1 : 0 }; } return { id: e.tyre.id, w: Math.round(e.tyre.w * 1e4) / 1e4, f: Math.round(e.fuel * 1e4) / 1e4, n: e.stops, b: e.burn, on: e.want.on ? 1 : 0 }; }
  back(e, k) { if (!k || !TYRES[k.id]) return; e.tyre = { id: this.one ? 'medium' : k.id, w: +k.w || 0 }; e.fuel = this.fuel ? clamp(+k.f || 0, 0, 1) : 0; e.stops = k.n || 0; e.burn = k.b ?? null; e.want.on = !!k.on; this.feel(e); }
}
