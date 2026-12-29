// Engine sound, computed sample by sample; no recording is used or played. src/engine-model.js has made two sets of rows out
// of what src/engine-road.js works out from the build of the engine: one engine cycle for full throttle and one for a shut throttle, each at some forty different
// revs. A voice reads them at the angle of its crankshaft and blends between revs and throttle without a seam. What keeps it
// from sounding like an organ: every cylinder fires a little stronger or weaker each time, the crankshaft does not turn quite
// evenly, and noise comes in puffs with the firing. On top the turbocharger, the gears, the limiter cutting the ignition at the
// redline, the air that takes the ring off distant engines, and unburnt fuel going off in the exhaust. Up to four cars at once.
const TAU = Math.PI * 2, PER = 4096, ROW = PER + 3, HMASK = 65535, LEVEL = .62, BANKS = {};      // BANKS: name -> { rpm, full, part, hiss, hissAt }
class Voice {
  constructor() { this.id = null; this.gain = this.tg = 0; }
  set(m) {
    if (!m) { this.tg = 0; return; }
    if (m.eng && m.id !== this.id) {                                                          // another car
      this.r1 = undefined;      // the place in the last car's rows: this one may have fewer, and past the end there are no numbers
      const e = (this.e = m.eng), n = e.fire.length; this.id = m.id; this.bankId = m.bank; this.n = n; this.level = LEVEL * 1.9 / Math.sqrt(1 + n * .5); this.crack = this.pop = this.pq = this.pr = this.shot = 0; this.amp = this.next = 1; this.was = 0; this.sway = this.sw = 0; this.puff = this.soft = 0; this.dull = 0; this.hs = 0;
      this.ph = Math.random(); this.gph = this.tph = 0; this.rpm = m.rpm; this.load = m.load; this.gain = 0; this.boost = 0; this.valve = 0; this.pan = m.pan; this.in = m.inside; this.speed = m.speed; this.hp = Math.floor(Math.random() * 65536); this.off1 = 9; this.d = m.d ?? 0; this.lp = this.lq = this.limit = this.beat = this.held = 0;
    }
    this.tr = m.rpm; if (this.tl > .6 && m.load < .2 && this.boost > .35) this.valve = this.boost; if (m.shift && !this.sh && this.load > .5) this.shot = 1; this.sh = m.shift; this.tl = m.load; this.tg = m.gain; this.tp = m.pan; this.ti = m.inside; this.ts = m.speed; this.td = m.d ?? 0; this.revs = m.revs ?? m.rpm; this.top = m.max; this.sick = m.sick || 0;
  }
  // Something that is no number got in: start afresh. One such sample, passed on, silences the whole game until it is loaded again.
  heal() { for (const k of ['ph', 'gph', 'tph', 'crack', 'pop', 'pq', 'pr', 'shot', 'sway', 'sw', 'puff', 'soft', 'dull', 'hs', 'lp', 'lq', 'limit', 'beat', 'held', 'boost', 'valve', 'ts9', 'gain']) this[k] = 0; this.amp = this.next = 1; this.r1 = undefined; this.rpm = this.tr; this.load = this.tl; this.pan = this.tp; this.in = this.ti; this.speed = this.ts; this.d = this.td; }
  // An electric car: nothing fires. Two motors that never turn quite alike sing at the revs of the shaft and at the passing of
  // their poles, the gears whine above, tyres and air rumble below; it is louder under power, and braking on the motors howls lower.
  hum(L, R) {
    const fs = sampleRate, idt = 1 / fs, near = 1 - Math.exp(-90 * idt), slow = 1 - Math.exp(-28 * idt), shut = 1 - Math.exp(-13 * idt), low = 1 - Math.exp(-TAU * 420 * idt), rpm = this.rpm, hz = rpm / 60, k = (o, top) => 1 / (1 + (hz * o / top) ** 2);
    const a1 = .5 * k(1, 900), a2 = .3 * k(2, 900), a4 = .34 * k(4, 1300), a8 = .13 * k(8, 1700), g = .1 * k(11, 1900), wake = Math.min(1, hz / 25);
    for (let i = 0; i < L.length; i++) {
      this.rpm += (this.tr - this.rpm) * near; this.load += (this.tl - this.load) * (this.tl < this.load ? shut : near); this.gain += (this.tg - this.gain) * slow; this.pan += (this.tp - this.pan) * slow; this.in += (this.ti - this.in) * slow; this.speed += (this.ts - this.speed) * slow; this.d += (this.td - this.d) * slow;
      const white = Math.random() * 2 - 1, load = this.load, f = this.rpm / 60 * idt; this.ph += f; if (this.ph >= 1) this.ph -= 1; this.tph += f * 1.011; if (this.tph >= 1) this.tph -= 1; this.gph += 55 * idt; if (this.gph >= 1) this.gph -= 1; this.pq += (white - this.pq) * low; this.pr += (this.pq - this.pr) * low;
      const p = this.ph * TAU, q = this.tph * TAU, push = .3 + .7 * load; let x = (a1 * (Math.sin(p) + .6 * Math.sin(q)) + a2 * Math.sin(2 * p + .4) + a4 * (Math.sin(4 * p) + .7 * Math.sin(4 * q + 1)) * push + a8 * (Math.sin(8 * p + .9) + .6 * Math.sin(8 * q)) * push * push + g * Math.sin(11 * p) * push) * (.42 + .58 * load) * wake;
      x += this.pr * (.25 + 1.6 * Math.min(1, this.speed / 70)) * (.7 + .3 * load) + .05 * (Math.sin(this.gph * TAU) + .5 * Math.sin(2 * this.gph * TAU)); if (this.sick && white > 1 - this.sick * .002) this.crack = .5; this.crack *= 1 - 90 * idt; x = Math.tanh((x + white * this.crack * .4) * 1.15);
      if (this.in > .01) { this.dull += (x - this.dull) * .3; x += (this.dull * 1.1 - x) * this.in * .8; } if (i % 16 === 0) this.lost = this.d < 1 ? 1 : 1 - Math.exp(-TAU * 16000 * Math.exp(-this.d / 105) * idt); this.lp += (x - this.lp) * this.lost; this.lq += (this.lp - this.lq) * this.lost;
      x = this.lq * .5 * this.gain; L[i] += x * (1 - Math.max(0, this.pan)); R[i] += x * (1 + Math.min(0, this.pan));
    }
  }
  run(L, R) {
    if (this.e?.volt) return this.hum(L, R); const B = BANKS[this.bankId]; if (!B) return; const e = this.e, n = this.n, fs = sampleRate, idt = 1 / fs, near = 1 - Math.exp(-90 * idt), slow = 1 - Math.exp(-28 * idt), shut = 1 - Math.exp(-13 * idt), thump = 1 - Math.exp(-TAU * 850 * idt), calm = 1 - Math.exp(-TAU * 14 * idt);
    const { rpm: rows, full, part, hiss, hissAt } = B, last = rows.length - 1, step = Math.log(rows[last] / rows[0]) / last, f = Math.min(1.1, this.rpm / this.top), bangs = (e.pop * 5 + (e.lag ?? 0) * 14) / Math.max(20, this.rpm / 120 * n);          // a few pops a second, however fast it fires
    if (this.tl > .5) this.off1 = 0; else this.off1 += L.length * idt; const uneven = .1 + e.rough * .9, wander = .0011 + e.rough * .006, hot = Math.min(1, this.rpm / hissAt[2]), hq = this.rpm < hissAt[1] ? 0 : 1, hk = Math.max(0, Math.min(1, (this.rpm - hissAt[hq]) / (hissAt[hq + 1] - hissAt[hq]))), ha = hiss[hq], hb = hiss[hq + 1];
    // which rows: worked out every eight samples and led there
    const row = (r) => Math.max(0, Math.min(last - 1e-4, Math.log(Math.max(r, 1) / rows[0]) / step));
    // the limiter: on the redline the ignition goes off and on, some twenty times a second, first softly, then, if the engine is held
    // there, only just heard: a stutter that does not end is no pleasure to listen to. It looks at
    // the engine's own revs, not at the pitch, which is higher for a car that comes closer
    if (this.tl < .2 || this.revs < this.top * .955) this.limit = this.held = 0; else if (this.tl > .5 && this.revs > this.top * .988) this.limit = 1; else if (this.revs < this.top * .98) this.limit = 0; if (this.limit) this.held += L.length * idt; const cut = 1 - .04 - .08 * Math.exp(-(this.held ?? 0) * 4);
    for (let i = 0; i < L.length; i++) {
      this.rpm += (this.tr - this.rpm) * near; this.load += (this.tl - this.load) * (this.tl < this.load ? shut : near); this.gain += (this.tg - this.gain) * slow; this.pan += (this.tp - this.pan) * slow; this.in += (this.ti - this.in) * slow; this.speed += (this.ts - this.speed) * slow; this.d += (this.td - this.d) * slow;
      if (i % 8 === 0) { const a = row(this.rpm); this.r1 = i ? this.r1 : (this.r1 ?? a); this.rd = (a - this.r1) / 8; } this.r1 += this.rd;
      const load = this.load, inc = this.rpm / 120 * idt, white = Math.random() * 2 - 1; this.ph += inc; if (this.ph >= 1) this.ph -= 1;
      const c = this.ph * n | 0; if (c !== this.was) {                                       // the next cylinder fires: never twice quite the same
        this.was = c; this.next = 1 + (Math.random() - .5) * uneven * (load < .3 ? 1.5 : 1); if (this.sick && Math.random() < this.sick * .45) this.next = .15; this.puff = 1;
        if (this.limit) { this.beat += 20 / Math.max(20, this.rpm / 120 * n) * (.8 + .4 * Math.random()); if (this.beat >= 1) { this.beat -= 1; if (this.held < .35 && Math.random() < e.pop * .15) this.crack = Math.max(this.crack, .08 + .1 * Math.random()); } if (this.beat < .4) this.next *= cut; }
        if (load < .15 && f > .42 && this.off1 > .12 && Math.random() < bangs * Math.exp(-this.off1 * .9)) this.crack = .35 + Math.random() * .65; else if (this.shot) { this.crack = e.pop * .7; this.shot = 0; }
      }
      this.amp += (this.next - this.amp) * Math.min(1, inc * n * 5); this.puff -= this.puff * Math.min(1, inc * n * 3); this.soft += (this.puff - this.soft) * Math.min(1, inc * n * 9); this.sw += (white - this.sw) * calm; this.sway += (this.sw - this.sway) * calm;
      // the engine: four rows, two for the revs and two for the throttle, read at the same angle
      let q = this.ph + this.sway * wander * 26; q -= Math.floor(q); const p = q * PER, j = p | 0, t = p - j, t2 = t * t, t3 = t2 * t, w0 = -.5 * t3 + t2 - .5 * t, w1 = 1.5 * t3 - 2.5 * t2 + 1, w2 = -1.5 * t3 + 2 * t2 + .5 * t, w3 = .5 * t3 - .5 * t2, ri = this.r1 | 0, rk = this.r1 - ri, a = ri * ROW + j, b = a + ROW, tk = load * (2 - load);
      const F = (full[a] * w0 + full[a + 1] * w1 + full[a + 2] * w2 + full[a + 3] * w3) * (1 - rk) + (full[b] * w0 + full[b + 1] * w1 + full[b + 2] * w2 + (full[b + 3] ?? 0) * w3) * rk, S = (part[a] * w0 + part[a + 1] * w1 + part[a + 2] * w2 + part[a + 3] * w3) * (1 - rk) + (part[b] * w0 + part[b + 1] * w1 + part[b + 2] * w2 + (part[b + 3] ?? 0) * w3) * rk;
      this.hp = (this.hp + 1) & HMASK; const air = (ha[(this.hp + hq * 21701) & HMASK] * (1 - hk) + hb[(this.hp + hq * 21701 + 21701) & HMASK] * hk) * (.45 + 1.8 * this.soft) * (.12 + .88 * load) * (.35 + .65 * hot); this.hs += (air - this.hs) * (.25 + .75 * load);
      let x = Math.tanh(((S + (F - S) * tk) * this.amp + this.hs) * (.4 + .6 * load) * (.62 + .38 * f) * 2.05);
      // unburnt fuel going off in the pipe: a short dull thump, not a click
      if (this.crack > this.pop) this.pop += (this.crack - this.pop) * .02; if (this.pop > this.crack * .9) this.crack = 0; this.pop *= 1 - 55 * idt; if (this.pop > .001) { this.pq += (white - this.pq) * thump; this.pr += (this.pq - this.pr) * thump; x += this.pr * this.pop * 1.7; }
      if (this.in > .01) { this.dull += (x - this.dull) * .34; x += (this.dull * 1.12 - x) * this.in * .75; }                                                  // through the bulkhead and the helmet
      if (e.turbo) { const want = load * Math.min(1, f * 1.35) ** 1.5; this.boost += (want - this.boost) * idt * (want > this.boost ? 2.6 : 1.7); this.tph += (1500 + 4600 * this.boost) * (1 + this.sway * 1.5) * idt; if (this.tph > 1) this.tph -= 1; this.valve *= 1 - idt * 9; this.ts9 = (this.ts9 ?? 0) + (white - (this.ts9 ?? 0)) * .2; const s9 = this.ts9; x += e.turbo * (Math.sin(this.tph * TAU) * .0035 * this.boost ** 2 + s9 * .006 * this.boost * load + s9 * .11 * this.valve * this.valve); }      // the whistle only just heard: a steady high tone is tiring
      if (e.whine) { this.gph += this.speed * 23 * idt; if (this.gph > 1) this.gph -= Math.floor(this.gph); const g = this.gph * TAU; x += e.whine * (Math.sin(g) + .3 * Math.sin(2 * g + .6)) * .016 * (.35 + .65 * load) * Math.min(1, this.speed / 25) * (.45 + 1.1 * this.in); }
      if (i % 16 === 0) this.lost = this.d < 1 ? 1 : 1 - Math.exp(-TAU * 16000 * Math.exp(-this.d / 105) * idt); this.lp += (x - this.lp) * this.lost; this.lq += (this.lp - this.lq) * this.lost; x = this.lq;      // the air in between: distance takes the ring off
      x *= this.level * this.gain; L[i] += x * (1 - Math.max(0, this.pan)); R[i] += x * (1 + Math.min(0, this.pan));
    }
  }
}
class Engines extends AudioWorkletProcessor {
  constructor() { super(); this.v = Array.from({ length: 4 }, () => new Voice()); this.port.onmessage = (e) => { if (e.data.bank) BANKS[e.data.bank] = e.data; else e.data.forEach((m, i) => this.v[i].set(m)); }; }
  process(_, [out]) { const L = out[0], R = out[1] ?? out[0]; for (const v of this.v) if (v.id !== null && (v.gain > 1e-4 || v.tg > 1e-4)) { v.run(L, R); if (!Number.isFinite(L[L.length - 1] + R[R.length - 1])) { L.fill(0); R.fill(0); v.heal(); } } return true; }
}
registerProcessor('engines', Engines);
