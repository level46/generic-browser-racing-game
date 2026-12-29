// The autopilot's practice: a copy of the car drives the circuit unseen, again and again, and finds out bend by bend how fast
// this car really gets through there. Where it ran wide or slid, it takes the next lap slower from the braking on; where
// it was easy, faster. Works in small portions, so that the picture does not stop.
import { Car } from './physics.js';
import { Driver } from './driver.js';
const DT = 1 / 240, STEP = 10, MOST = 1.16, LEAST = .7;
export class Coach {
  constructor(track, model, pace, { laps = 10, tail = 0, from = track.open ? .95 : 1, book = null } = {}) {
    Object.assign(this, { track, pace, laps, tail, lap: 0, best: null, done: false }); const c = (this.car = new Car(track, model.spec, {}));
    for (const k of ['made', 'arcade', 'four', 'full', 'tu', 'grip', 'boost']) c[k] = model[k]; c.grip *= 1 - .02; c.auto = true; c.aids = 2; c.fragile = 0; c.rule(model.law);      // a little less grip than the real one has: what is learned leaves something in reserve
    this.n = Math.ceil(track.length / STEP); this.f = new Float32Array(this.n).fill(from); this.f0 = new Float32Array(this.n).fill(from - .05); this.raise = .035; this.book = book; if (book?.f) this.read(book); this.begin();
  }
  // What practice has found out, in plain numbers. The book outlives the game; the coach must not, because the track leads to the whole landscape
  read(b) { Object.assign(this, { lap: b.lap, raise: b.raise, done: b.done, f: b.f.slice(), stop: b.stop?.slice(), best: b.best && { ...b.best } }); }
  write() { const b = this.book; if (b) Object.assign(b, { lap: this.lap, raise: this.raise, done: this.done, f: this.f.slice(), stop: this.stop?.slice(), best: { ...this.best } }); }
  at(i) { return Math.min(this.n - 1, Math.floor(i * this.track.ds / STEP)); }
  // Without practice, for a road that changes all the time: one careful pace everywhere.
  static careful(track, model, pace, tail = 0) { const k = new Coach(track, model, pace, { tail, from: .85 }); k.best = { f: k.f.slice(), time: pace.time, lost: 0, score: 0 }; k.done = true; return k; }
  // the best so far; before the first clean lap a careful guess
  known() { return this.best?.lost < .2 ? this.best.f : this.f0; }
  // the speeds of the calculation times what was learned, for a driver
  speeds(f = this.f) { const v = this.pace.v, out = new Float32Array(v.length), n = this.n, ds = this.track.ds; for (let i = 0; i < v.length; i++) { const x = i * ds / STEP - .5, a = Math.floor(x), t = x - a; out[i] = v[i] * (f[(a + n) % n] * (1 - t) + f[(a + 1) % n] * t); } return out; }
  begin() {
    const t = this.track, c = this.car, open = t.open; c.mend(); if (open) c.place(t.start - c.spec.half[0] - 1, 0); else c.place(-Math.min(500, t.length * .2), t.line[t.at(-Math.round(Math.min(500, t.length * .2) / t.ds))], 25);
    this.driver = new Driver(c, { v: this.speeds() }, 1); this.driver.skill = 1; this.driver.tail = this.tail; this.time = 0; this.on = open; this.bad = new Float32Array(this.n); this.lost = 0; this.tick = 0; this.calm = this.first = -9; this.last = c.s; this.end = open ? t.data.finish * t.ds : t.length;
  }
  // some steps of practice; true when it is over
  work(steps) {
    const c = this.car, t = this.track, d = this.driver; if (this.done) return true;
    for (let k = 0; k < steps; k++) {
      if (this.tick++ % 2 === 0) d.think(DT * 2, [], this.time); c.step(DT, d.input); if (this.on) this.time += DT;
      if (this.tick % 12 === 0) {
        const lim = t.hw - .15, out = Math.max(0, Math.abs(c.off) - lim), miss = Math.max(0, Math.abs(c.off - t.line[c.i]) - 1.3), e = out * 1.2 + miss * .35 + (c.hit > .15 ? 1.5 : 0) + (c.down > 0 ? 3 : 0) + Math.max(0, Math.abs(c.v) / Math.max(8, c.u) - .12 - this.tail * 1.25) * 3; if (this.on) { const b = this.at(c.i); if (e > 0 && this.time - this.calm > 1.2) this.first = this.time; if (e > 0) this.calm = this.time; if (e > this.bad[b] && this.time - this.first < 1.6) this.bad[b] = e;      // only how it began counts, not where it ended up
          if (out > .15 || c.hit > .15 || c.down > 0) this.lost += .05; }
        if (!t.open && c.s < this.last - t.length / 2) { if (this.on) { this.finish(); return this.done; } this.on = true; this.time = 0; } else if (t.open && c.s >= this.end) { this.finish(); return this.done; }
        this.last = c.s; if (this.time > this.pace.time * 2 + 60) { this.lost += 99; this.finish(); return this.done; }
      }
    }
    return false;
  }
  finish() {
    const n = this.n, clean = !this.lost, score = this.time + this.lost * 25; (this.log ??= []).push([this.time, this.lost]); if (!this.best || score < this.best.score) { this.best = { score, time: this.time, lost: this.lost, f: this.f.slice() }; this.news = true; }
    if (++this.lap >= this.laps && (this.best.lost < .2 || this.lap >= this.laps + 6)) { this.done = true; this.write(); return; }
    // what went wrong in one place began before it: from the braking on. After a bad lap it starts again from the best one,
    // and stays below the speed that was too much there
    const f = this.f, v = this.pace.v, cut = new Float32Array(n); this.stop ??= new Float32Array(n).fill(MOST);
    for (let b = 0; b < n; b++) if (this.bad[b] > 0) { const u = v[Math.min(v.length - 1, Math.round(b * STEP / this.track.ds))], back = Math.ceil((20 + u * 1.5) / STEP), c = Math.min(.07, .008 + this.bad[b] * .03); for (let q = -1; q <= back; q++) { const j = this.track.open ? b - q : (b - q + n) % n; if (j >= 0 && j < n) cut[j] = Math.max(cut[j], c); } }
    for (let b = 0; b < n; b++) if (cut[b]) this.stop[b] = Math.max(LEAST, Math.min(this.stop[b], f[b] - cut[b]));
    // (as long as no lap was clean, everything gets slower instead)
    const ok = !this.best.lost, from = clean || !ok ? f : this.best.f; for (let b = 0; b < n; b++) f[b] = Math.min(this.stop[b], ok ? from[b] + this.raise * (clean ? 1 : .6) : f[b] * .985); if (ok) this.raise *= .85; this.write(); this.begin();
  }
}
