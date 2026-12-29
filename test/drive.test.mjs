// node test/drive.test.mjs: every car on an endless flat road. Prints acceleration, braking and cornering, and checks that
// braking in a bend does not turn the car round: with help it hardly slides, without help it can still be caught.
import { Car, DT } from '../src/physics.js'; import { MODELS, easy } from '../src/cars.js';
const z = new Proxy({}, { get: () => 0 }), G = 9.81; let bad = 0;
const road = (made) => ({ made, n: 10, ds: 1, length: 1e9, open: false, hw: 5, w: 5, data: {}, x: z, z, th: z, nx: z, nz: z, slope: z, crest: z, wl: z, wr: z, y: z, lkap: z, line: z, start: 0, locate: () => ({ i: 0, s: 5e8, off: 0, along: 0 }), surface: () => 0, lerp: () => 1e9, heading: () => 0, at: () => 0, road: () => 0 });
const tar = { grips: [1, .97, .5, .4], bite: 1, roll: 0 }, dirt = { grips: [.72, .68, .5, .4], bite: .6, roll: .01 };
for (const s of Object.values(MODELS)) for (const arcade of [false, true]) {
  const make = (kmh, aids, made = tar) => { const c = new Car(road(made), arcade ? easy(s) : s, {}); c.arcade = arcade; c.place(0, 0, kmh / 3.6); c.aids = aids; return c; };
  const c = make(0, 1); let t = 0, t1, t2; while (t < 60) { c.step(DT, { steer: 0, throttle: 1, brake: 0 }); t += DT; if (!t1 && c.u > 27.78) t1 = t; if (!t2 && c.u > 55.56) t2 = t; }
  const q = make(200, 1); let d = 0; while (q.u > .5) { q.step(DT, { steer: 0, throttle: 0, brake: 1 }); d += q.u * DT; }
  const w = make(160, 1); let g = 0; for (let i = 0; i < 480; i++) { w.step(DT, { steer: Math.min(1, i / 200), throttle: Math.max(0, Math.min(1, .4 + 160 / 3.6 - w.u)), brake: 0 }); if (i > 380) g += Math.abs(w.ay) / G / 99; }
  const slide = (aids, made) => Math.max(...[[160, 1, .7], [100, 1, 1], [160, .5, 1], [210, .7, .5]].map(([k, brake, steer]) => { const e = make(k, aids, made); let m = 0; for (let i = 0; i < 640 && e.u > 12; i++) { const on = i > 200; e.step(DT, { steer: Math.min(steer, i / 120), throttle: on ? 0 : .5, brake: on ? brake : 0 }); if (on) m = Math.max(m, Math.abs(Math.atan2(e.v, e.u)) * 57.3); } return m; }));
  const S = [2, 1, 0].map((a) => slide(a, tar)), D = s.launch && ['classic', 'rally'].includes(s.cls) ? [2, 1, 0].map((a) => slide(a, dirt)) : null, ok = S[0] < 10 && S[1] < 12 && S[2] < 35 && (!D || D[0] < 18 && D[1] < 22); if (!ok) bad++;
  console.log(`${ok ? ' ok  ' : 'WRONG'} ${s.id.padEnd(9)} ${arcade ? 'arcade    ' : 'simulation'} 0-100 ${t1?.toFixed(1) ?? '–'} s  0-200 ${t2?.toFixed(1) ?? '–'} s  top ${(c.u * 3.6).toFixed(0)}  200-0 ${d.toFixed(0)} m  ${g.toFixed(2)} g at 160  braking in a bend it slides ${S.map((x) => x.toFixed(0)).join(' / ')} degrees (help full / some / none)${D ? `, on gravel ${D.map((x) => x.toFixed(0)).join(' / ')}` : ''}`);
}
if (bad) { console.error(bad, 'problem(s)'); process.exit(1); }
