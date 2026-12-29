// The air a car drives through, for "full physics plus": how warm it and the road are, how dense it is, and how it swirls behind another car. No three.js.
// Everything else in the game is made for the standard: 22 °C on a dry day with the road 12 °C warmer. What rain cools is already in heat.js, so tyres only feel the difference from what is usual in this weather.
import { G } from './track.js';
export const STANDARD = 22, STEPS = ['auto', 0, 5, 10, 15, 22, 30, 35, 40];
const LIGHT = { day: [0, 12], evening: [-5, 4], night: [-10, -2] }, RAIN = 6;      // by time of day: air against the standard, road against the air; what a soaking rain takes from the air
// far: how far back (m) the air behind a car is stirred up, wide: how far to the side, most: share of the downforce that can go, part: per m² of the follower's wings; front, rear: how the loss is shared
export const DIRTY = { far: 60, wide: 2.4, most: .35, part: .07, front: 1.15, rear: .85 };
export const loss = (s) => Math.min(DIRTY.most, DIRTY.part * s.clA);
export class Air {
  // set: 'auto' or °C; against the clock 'auto' is the standard, so that times can be compared
  constructor(set = 'auto', light = 'day', clock = false, dry = true) {
    this.fixed = set === 'auto' || !Number.isFinite(+set) ? null : +set; [this.by, this.sun] = LIGHT[clock && this.fixed === null ? 'day' : light] ?? LIGHT.day;
    this.counts = this.fixed === null ? this.by === 0 : this.fixed === STANDARD && dry && light === 'day'; this.update(0);
  }
  update(wet) {
    const usual = STANDARD - RAIN * wet, heat = (sun) => sun * (1 - wet) - wet; this.t = this.fixed ?? usual + this.by; this.road = this.t + heat(this.sun); this.more = this.t - usual; this.ground = this.road - usual - heat(LIGHT.day[1]);
    this.dense = (273.15 + STANDARD) / (273.15 + this.t);
  }
}
// how much slower a car takes each metre of the track that has lost all it can lose behind another one: 1 where it does not matter
export function fouled(track, spec, grip) { const l = loss(spec), D = .6 * spec.clA * (1 - l) / spec.mass; if (l < .012) return null; const { v } = track.profile({ ...spec, clA: spec.clA * (1 - l) }, grip), own = track.profile(spec, grip).v; return Float32Array.from(own, (q, i) => (own[(i + 1) % own.length] >= q && Math.abs(track.lkap[i]) * q * q < .6 * spec.mu * track.made.grips[0] * (G + D * q * q) ? 1 : Math.min(1, v[i] / q))); }      // speeding up on a straight it does not matter
// Everybody's air, thirty times a second: 1 right behind a car, 0 in clean air.
export function wakes(cars, long) {
  for (const c of cars) { if (!c.sphere) continue; let to = 0; for (const o of cars) if (o !== c && !o.spec.bike) { let d = o.s - c.s; if (d < -long / 2) d += long; else if (d > long / 2) d -= long; if (d < 2 || d > DIRTY.far) continue; const w = (o.off - c.off) / DIRTY.wide; to = Math.max(to, (1 - (d - 2) / (DIRTY.far - 2)) * Math.max(0, 1 - w * w)); } c.wake += (to - c.wake) * .15; if (c.wake < .001) c.wake = 0; }
}
// what a driver makes of it for the metre j of the track
export const clean = (c, j) => (c.dirt ? 1 - (1 - c.dirt[j]) * (c.wake + (1 - c.sphere.dense) / loss(c.spec)) : 1);
