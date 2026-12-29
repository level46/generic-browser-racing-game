// Turns what engine-road.js has worked out into the tables engine-worklet.js plays for
// one car. A row is one engine cycle (two turns of the crankshaft) at certain revs; there are rows for full throttle and for a
// shut one. Between rows the worklet blends; as every tone has the same phase in all rows nothing cancels out. Beyond the
// highest of these revs the pipes keep their sound: what rings at 700 Hz goes on ringing at 700 Hz, whichever tone reaches it.
import { road } from './engine-road.js';
export const PER = 4096, HISS = 1 << 16, HISSES = 3;
const BANDS = Array.from({ length: 25 }, (_, i) => 60 * (16000 / 60) ** (i / 24)), bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const turns = {}; const turn = (n) => (turns[n] ??= { c: Float64Array.from({ length: n / 2 }, (_, k) => Math.cos(2 * Math.PI * k / n)), s: Float64Array.from({ length: n / 2 }, (_, k) => Math.sin(2 * Math.PI * k / n)) });
export function fft(re, im) {                                         // in place, length a power of two
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let L = 2; L <= n; L <<= 1) { const h = L >> 1, { c: C, s: S } = turn(L);
    for (let i = 0; i < n; i += L) for (let k = 0; k < h; k++) { const a = i + k, b = a + h, x = re[b] * C[k] - im[b] * S[k], y = re[b] * S[k] + im[b] * C[k]; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
}
const reads = new WeakMap();
function read(m) {
  if (reads.has(m)) return reads.get(m); const K = m.tones, layer = (l) => { if (!l) return null; const t = bytes(l.tone), h = bytes(l.hiss), pw = (b) => (b === 255 ? 0 : 10 ** (-b * .04));
    return { rpm: l.rpm, tone: l.rpm.map((_, i) => Float64Array.from(t.subarray(i * K, i * K + K), pw)), hiss: l.rpm.map((_, i) => Float64Array.from(h.subarray(i * 24, i * 24 + 24), pw)) }; };
  const r = { full: layer(m.full), part: layer(m.part), phase: Float64Array.from(bytes(m.phase), (b) => b / 256 * 2 * Math.PI) };
  // the sound of the pipes: the strength of the tones, evened out over a third of an octave and at least one firing interval
  for (const l of [r.full, r.part]) if (l) l.pipes = l.tone.map((t) => { const c = new Float64Array(K + 1); for (let k = 0; k < K; k++) c[k + 1] = c[k] + t[k]; return Float64Array.from(t, (_, k) => { const w = Math.max(m.fire / 2, (k + 1) * .13), a = Math.max(0, Math.round(k - w)), b = Math.min(K, Math.round(k + w) + 1); return (c[b] - c[a]) / (b - a) + 1e-12; }); });
  reads.set(m, r); return r;
}
const between = (l, r) => { const n = l.rpm.length; let i = 0; while (i < n - 2 && l.rpm[i + 1] < r) i++; return [i, clamp(Math.log(r / l.rpm[i]) / Math.log(l.rpm[i + 1] / l.rpm[i]), 0, 1)]; };
const at = (a, x) => { if (x <= 0) return a[0]; const i = Math.floor(x); return i >= a.length - 1 ? a.at(-1) * ((a.length - 1) / x) ** 2 : a[i] + (a[i + 1] - a[i]) * (x - i); };
// power of each tone at r revs on the scale of engine-road.js; true: the revs the car really has, which decide where the pipes ring
// Beyond the highest of these revs what lies below the firing tone, the rumble of the crankshaft, gets no stronger.
function tones(l, r, real, K, fire = 0) {
  const [i, f] = between(l, r), got = clamp(r, l.rpm[0], l.rpm.at(-1)), a = l.tone[i], b = l.tone[i + 1], p = l.pipes[i], q = l.pipes[i + 1], out = new Float64Array(K), beyond = r / got, moved = real / r;
  for (let k = 0; k < K; k++) { if ((k + 1) * real / 120 > 18000) break; const env = (x) => at(p, x) * (1 - f) + at(q, x) * f, own = a[k] * (1 - f) + b[k] * f, far = (k + 1) * beyond * moved ** .5 - 1; let g = own; if (Math.abs(far - k) > .01) g = own * clamp(env(far) / env(k), 1e-4, beyond > 1 && k + 1 < fire ? 1 : 1e4); out[k] = g; } return out;
}
// m: the measurements (null for a car whose engine is worked out, eng.calc), spec: the car, fs: sample rate. Returns { rpm, full, part: rows of PER samples, hiss, hissAt }
export function build(m, spec, fs) {
  const e = spec.eng, M = e.calc ? road(spec) : read(m), K = M.phase.length, key = e.calc ? 1 : m.max / (spec.max * (e.key ?? 1)), top = spec.max * 1.07, low = Math.min(spec.idle * .8, spec.max * .2), n = Math.ceil(Math.log(top / low) / .045) + 1, tone = (e.tone ?? 1) * 15000;
  const rpm = Float32Array.from({ length: n }, (_, i) => low * (top / low) ** (i / (n - 1))), full = new Float32Array(n * (PER + 3)), part = new Float32Array(n * (PER + 3)), re = new Float64Array(PER), im = new Float64Array(PER), tilt = (e.tilt ?? 0) / 3.01;
  const shape = (hz, shut) => { let g = 1 / (1 + (hz / tone) ** 2) ** 2 / (1 + (hz / 6500) ** 4); if (shut) g /= (1 + (hz / shut) ** 2) ** (M.part ? 1 : 2); if (tilt) g *= clamp(hz / 500, .4, 8) ** tilt; return hz > Math.min(18000, fs * .45) ? 0 : g; };
  const row = (to, i, l, shut) => {
    const R = rpm[i], T = tones(l, R * key, R, K, m?.fire); let ear = 0; re.fill(0); im.fill(0); for (let k = 0; k < K; k++) { const hz = (k + 1) * R / 120, P = T[k] * shape(hz, shut); ear += P * hz * hz / (hz * hz + 130 * 130); const A = Math.sqrt(P); re[k + 1] = A * Math.cos(M.phase[k]); im[k + 1] = A * Math.sin(M.phase[k]); }
    fft(re, im); const g = .16 / Math.sqrt(ear / 2), o = i * (PER + 3); for (let j = 0; j < PER; j++) to[o + 1 + j] = re[(PER - j) % PER] * g; to[o] = to[o + PER]; to[o + PER + 1] = to[o + 1]; to[o + PER + 2] = to[o + 2];      // a little over the edge, for reading between samples
  };
  const shut = (R) => (M.part ? 2600 : 1500) + 1900 * Math.min(1, R / spec.max); for (let i = 0; i < n; i++) { row(full, i, M.full, 0); row(part, i, M.part ?? M.full, shut(rpm[i])); }
  // noise: loops for low, middle and high revs. Rumble below 250 Hz is wind and people, not the engine
  const hiss = [], hissAt = []; for (let h = 0; h < HISSES; h++) {
    const R = spec.max * [.35, .65, 1][h], r = R * key, l = M.full, [i, f] = between(l, r), pw = BANDS.slice(0, 24).map((lo, b) => { const mid = lo * 1.123; return (l.hiss[i][b] * (1 - f) + l.hiss[i + 1][b] * f) * shape(mid, 0) * Math.min(1, (mid / 250) ** 3) / (1 + (mid / 3500) ** 2); }), all = pw.reduce((a, b) => a + b, 0);
    const own = tones(l, r, R, K).reduce((a, p, k) => a + p * shape((k + 1) * R / 120, 0), 0), want = Math.min(e.hiss ?? .015, all / own), x = new Float64Array(HISS), y = new Float64Array(HISS);
    for (let k = 1; k < HISS / 2; k++) { const hz = k * fs / HISS, b = Math.floor(Math.log(hz / 60) / Math.log(16000 / 60) * 24); if (b < 0 || b > 23) continue; const A = Math.sqrt(pw[b] / (BANDS[b + 1] - BANDS[b])), t = Math.random() * 2 * Math.PI; x[k] = A * Math.cos(t); y[k] = A * Math.sin(t); }
    fft(x, y); let s = 0; for (const v of x) s += v * v; const g = .16 * Math.sqrt(want) / Math.sqrt(s / HISS + 1e-20); hiss.push(Float32Array.from(x, (v) => v * g)); hissAt.push(R);
  }
  return { rpm, full, part, hiss, hissAt };
}
