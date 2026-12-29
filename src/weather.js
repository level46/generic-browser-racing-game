// Rain and what it does to the road. rain: what is falling, 0 to 1; wet: water on the road, 0 to 1, which follows
// it slowly and dries slower still. On the snow stage the same settings are snowfall. No three.js.
export const WEATHER = { dry: 'Dry', light: 'Light rain', heavy: 'Heavy rain', change: 'Changeable' };
// what is left of the grip on a soaked road: on the road, on its edge or kerb, on grass, in gravel
const SOAKED = { asphalt: [.74, .6, .7, .9], gravel: [.88, .88, .8, .9], snow: [.92, .92, .95, .95] };
export class Weather {
  constructor(kind = 'dry', made, surface = 'asphalt', rng = Math.random) {
    this.kind = WEATHER[kind] ? kind : 'dry'; this.rng = rng; this.snow = surface === 'snow'; this.loss = SOAKED[surface] ?? SOAKED.asphalt; this.base = made.grips; this.made = { ...made, grips: [...made.grips] };
    this.rain = this.to = { light: .4, heavy: 1 }[this.kind] ?? 0; this.wet = Weather.level(this.rain); this.next = this.kind === 'change' ? 25 + rng() * 40 : Infinity; this.time = 0; this.stretch = 1; this.mean = this.kind === 'change' ? .45 : this.wet; this.grip();
  }
  static level(r) { return r > .02 ? Math.min(1, .35 + r * .7) : 0; }
  get any() { return this.kind !== 'dry'; }
  grip() { this.made.grips = this.base.map((g, k) => g * (1 - (1 - this.loss[k]) * this.wet)); }
  // where tyres are changed rain and sunshine last longer the longer the race is: k times
  slow(k) { this.stretch = k; if (isFinite(this.next)) this.next *= k; }
  // answers with 'rain' or 'dry' when the weather turns
  update(dt) {
    if (this.kind !== 'change') return null; let news = null; this.time += dt;
    if (this.time > this.next) { const on = this.to < .05; this.to = on ? .35 + this.rng() * .65 : 0; this.next = this.time + (on ? 60 + this.rng() * 90 : 80 + this.rng() * 90) * this.stretch; news = on ? 'rain' : 'dry'; }
    this.rain += Math.max(-dt / 14, Math.min(dt / 14, this.to - this.rain)); const want = Weather.level(this.rain); this.wet += Math.max(-dt / 75, Math.min(dt / 24, want - this.wet)); this.grip(); return news;
  }
}
