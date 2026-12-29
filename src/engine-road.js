// The engines, worked out from nothing but their build: no recording is used. Every cylinder pushes its puff of gas into the
// exhaust in firing order; the way from there to the air is a pipe and a silencer. The result: how strong each tone is, at 40 speeds.
//   fire   as in cars.js;  own  the strength of each cylinder and  late  how much longer its gas is on the way, in ms, both in firing
//   order: no two are alike, and that gives the soft beat below the firing rhythm. All the same would sound like an organ;  puff  how short a puff is, in firing intervals: small is round, large is raw
//   pipe        what rings: [Hz, width, strength];  dull   above this the silencer swallows the sound, in Hz;  air  the intake, 0 to 1;  spread  how far the
//   pipe pulls a pulse apart: engines with few, wide apart bangs crackle without it
const K = 1024, ROWS = 40, BANDS = Array.from({ length: 25 }, (_, i) => 60 * (16000 / 60) ** (i / 24));
export function road(spec) {
  const e = spec.eng, c = e.calc, n = e.fire.length, low = Math.min(spec.idle * .8, spec.max * .2), top = spec.max * 1.07, rpm = Array.from({ length: ROWS }, (_, i) => low * (top / low) ** (i / (ROWS - 1)));
  const sum = (k, hz) => { let x = 0, y = 0; for (let i = 0; i < n; i++) { const t = -2 * Math.PI * (k * e.fire[i] / 720 + hz * c.late[i] / 1000); x += c.own[i] * Math.cos(t); y += c.own[i] * Math.sin(t); } return [x / n, y / n]; };
  const ring = (hz) => c.pipe.reduce((a, [f, w, g]) => a + g / (1 + ((hz - f) / w) ** 2), .22), way = (hz, dull) => ring(hz) * (hz * hz / (hz * hz + 38 * 38)) / (1 + (hz / dull) ** 2) ** 1.5;
  const layer = (shut) => ({ rpm, tone: rpm.map((r) => { const f = r / spec.max, out = new Float64Array(K); for (let k = 1; k <= K; k++) { const hz = k * r / 120; if (hz > 9000) break; const [x, y] = sum(k, hz), q = k / n / (c.puff * (shut ? .6 : .75 + .5 * f)), in_ = shut ? 0 : c.air * .35 * f * Math.exp(-(((hz - 420) / 260) ** 2)); out[k - 1] = (x * x + y * y) * (way(hz, c.dull * (shut ? .6 : .7 + .5 * f)) / (1 + q * q) + in_ / (1 + q * q * .3)) + 1e-12; } return out; }),
    hiss: rpm.map(() => Float64Array.from({ length: 24 }, (_, b) => { const hz = BANDS[b] * 1.123; return .02 * hz / 300 / (1 + (hz / 700) ** 2) ** 1.4; })) });
  const mid = spec.max * .5, phase = Float64Array.from({ length: K }, (_, i) => { const k = i + 1, [x, y] = sum(k, k * mid / 120); return Math.atan2(y, x) - Math.atan(k / n / c.puff) - (c.spread ?? 2.6) * Math.log(1 + k / n); });
  const L = [layer(false), layer(true)]; for (const l of L) l.pipes = l.tone; return { full: L[0], part: L[1], phase };
}
