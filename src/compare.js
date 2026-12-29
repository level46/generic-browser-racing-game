// Two setups or two cars against each other: the autopilot learns the road with each of them, drives one lap (or the stage) unseen, and that lap is
// kept: its times, its top speed and its way, the way a ghost is kept. main.js then shows one of them driving with the other as its
// ghost. No three.js and no page in here (test/compare.test.mjs).
import { Race } from './race.js';
import { clean, PARAMS } from './setup.js';
// The same luck every time: the drive one watches then meets the same traffic at the same places as the one that was measured.
export const luck = (q = 20261) => () => { q = (q * 16807) % 2147483647; return (q - 1) / 2147483646; };
const LAPS = 10;                                                    // about as many as the practice takes (coach.js), for the bar that shows how far it is
export class Study {
  // opts: what the race is driven with (arcade, own, weather); the same for both, or the comparison says nothing
  constructor(track, spec, setup, opts = {}) {
    this.race = new Race(track, spec, { ...opts, mode: 'trial', setup, damage: 'off', rng: track.data.traffic ? luck() : () => .5 }); const e = (this.e = this.race.player); this.race.autopilot(true, e); this.race.film = true;      // a drive on public roads keeps no way of its own
    this.track = track; this.lap = null; this.top = 0; this.sectors = []; this.ready = false;
  }
  // goes on for `ms` milliseconds; true when it is over. `lap` is then { t, p, sectors, top } or null, if it never got round
  work(ms) {
    const end = performance.now() + ms, { race: r, e } = this, k = e.coach, most = r.profile.time * 4 + 120;
    while (!this.done && performance.now() < end) {
      if (k && !k.done) { k.work(240); continue; }      // (on public roads there is nothing to practise)
      if (k && !this.ready) { this.ready = true; e.knows = k.best; e.pilot.v = k.speeds(k.known()); }
      for (let n = 0; n < 60 && !this.done; n++) this.step(r, e, most);
    }
    return !!this.done;
  }
  step(r, e, most) {
    const rec = e.rec; r.step(); this.top = Math.max(this.top, e.car.u);
    for (const v of r.events.splice(0)) {
      if (v.type === 'sector' && v.k < 2) this.sectors[v.k] = v.time; if (v.type === 'split' && v.k < 3) this.sectors[v.k] = v.time;
      if (v.type !== 'lap') continue;
      // the first lap came from a rolling start and is a little slower than those after it
      if (r.stage || e.laps.length > 1) { this.lap = { t: v.time, p: rec, sectors: [...this.sectors, v.time], top: this.top, valid: v.valid }; this.done = true; } this.top = e.car.u; this.sectors = [];
    }
    if (r.time > most || e.out) this.done = true;
  }
  get part() { const k = this.e.coach; return this.done ? 1 : !k ? Math.min(.99, this.e.car.s / this.track.finish) : k.done ? .92 : Math.min(.9, (k.lap + Math.min(1, k.time / k.pace.time)) / LAPS * .9); }
}
// The race that is watched begins shortly before the line, after a lap nobody sees: so its first lap is as quick as the one the ghost drove.
export function lineUp(race, metres = 260) {
  const e = race.player, c = e.car, L = race.track.length; if (race.stage) return; const most = race.profile.time * 3 + 120;
  while (race.time < most && !(e.running && c.lap >= 1 && c.s > L - metres)) race.step();
  race.events.length = 0; c.lap = 0; c.dist = c.s - L; Object.assign(e, { running: false, laps: [], best: Infinity, sector: 0, trace: [], rec: [], valid: true });
}
// In the middle of a long drive: where the first one was then, how fast, and at what time, so that the ghost is where it was at that moment too
export function leap(race, lap, live, s) { const e = race.player, t = live.at(s); if (t === null) return false; const k = Math.min(lap.p.length / 3 - 2, Math.floor(t * 10)) * 3, u = Math.hypot(lap.p[k + 3] - lap.p[k], lap.p[k + 4] - lap.p[k + 1]) / 10; race.jump(e, s, u); race.time = e.lapStart + t; race.clock = race.lightsOut + race.time; return true; }
// ---- setups with a name, as they lie in the browser's store: { id, car, track, name, t }
export const MOST = 200, NAME = 24, title = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME);
export const shelf = (l) => (Array.isArray(l) ? l : []).filter((s) => s && s.id && s.car && s.track && title(s.name)).map((s) => ({ id: s.id, car: s.car, track: s.track, name: title(s.name), t: clean(s.t) }));
export const alike = (a, b) => PARAMS.every(([k]) => (a?.[k] ?? 0) === (b?.[k] ?? 0));
// the same name for the same car on the same road means the same setup, changed; the newest comes first
export function keep(l, { car, track, name, t }, id = Date.now()) { const n = title(name), all = shelf(l), was = all.find((s) => s.car === car && s.track === track && s.name === n); if (!n) return all; return [{ id: was?.id ?? id, car, track, name: n, t: clean(t) }, ...all.filter((s) => s !== was)].slice(0, MOST); }
// a name nobody has used yet
export function fresh(l, car, track, word) { const has = new Set(shelf(l).filter((s) => s.car === car && s.track === track).map((s) => s.name)); let n = 1; while (has.has(`${word} ${n}`)) n++; return `${word} ${n}`; }
// how far ahead (less than 0) or behind the ghost is one, at any place of the lap: the time it took to get there
export class Gap {
  constructor(track, lap) { const P = lap.p, S = (this.S = []); let i = -1, last = -1e9; for (let k = 0; k < P.length; k += 3) { const q = track.locate(P[k] / 100, P[k + 1] / 100, i); i = q.i; let s = q.i * track.ds + q.along; if (!track.open && k < 60 && s > track.length / 2) s -= track.length; last = Math.max(last, s); S.push(last); } this.k = 0; }
  // the ghost's time at s metres, null before its first and after its last place
  at(s) { const S = this.S, n = S.length; let k = Math.min(this.k, n - 2); if (s < S[k]) k = 0; while (k < n - 2 && S[k + 1] < s) k++; this.k = k; if (s < S[k] || s > S[k + 1] || S[k + 1] === S[k]) return null; return (k + (s - S[k]) / (S[k + 1] - S[k])) / 10; }
}
