// The short film of a drive: which moments of the tape (replay.js) it shows, and from where. The first and the last seconds, and in between
// from every part of the way its best moment: a knock, a fast bend, the top speed, a place that has a name. Or the whole drive without a gap (whole). No three.js, no page.
import { Show } from './replay.js';
export const SCENE = 8;
const breaks = (tape) => { const l = []; for (let k = tape.first + 1; k < tape.n; k++) { const R = tape.get(k); if (R[6] > 0) l.push(R[0]); } return l; };      // where the car was put somewhere else
export function looks(tape, who, tunnel = () => false, most = 900) {
  const show = new Show(tape), step = Math.max(.5, tape.long / most), out = []; let far = 0, was = null; const t = tape.race.track, c = show.race.entries[who].car, names = t.data.corners ?? [];
  for (let T = tape.start; T <= tape.end; T += step) {
    show.T = T; show.jumped = true; show.pose(0); const q = { T, i: c.i, s: c.s, u: Math.abs(c.u), g: Math.abs(c.u * c.r), x: c.x, z: c.z, pos: show.race.entries[who].pos, dark: tunnel(c.i) }; if (was) far += Math.min(Math.hypot(q.x - was.x, q.z - was.z), step * 130); q.far = far; q.named = names.some(([i]) => Math.abs(i - c.i) * t.ds < 90); out.push(q); was = q;
  }
  return out;
}
// answers { list: [{ T, len, cam }], top, far, mean }: len in seconds of the drive
export function pick(tape, who, secs = 60, tunnel) {
  const L = looks(tape, who, tunnel), end = tape.end, top = L.reduce((a, q) => Math.max(a, q.u), 0), far = L.at(-1).far, info = { top, far, time: tape.long }, cuts = breaks(tape);
  const CAMS = ['tv', 0, 'heli', 'tv', 3, 'tv', 'heli', 1], cam = (k, q) => (q.dark ? 0 : CAMS[k % CAMS.length]), near = (T) => L[Math.min(L.length - 1, Math.max(0, Math.round((T - tape.start) / (L[1]?.T - L[0].T || 1))))];
  const n = Math.max(3, Math.round(secs / SCENE)), each = secs / n; if (tape.long <= secs) { const m = Math.max(1, Math.floor(tape.long / each)), len = tape.long / m; return { ...info, list: Array.from({ length: m }, (_, k) => ({ T: tape.start + k * len, len, cam: k ? cam(k, near(tape.start + k * len + len / 2)) : 0 })) }; }
  const go = L.find((q) => q.u > 3 && q.T < tape.start + tape.long * .2)?.T ?? tape.start, T0 = Math.max(tape.start, go - 1.2), list = [{ T: T0, len: each, cam: 0 }], from = L[0].far, part = (far - from) / (n - 2), marks = tape.marks.filter((m) => m.i === who && m.kind !== 'lap'); let last = T0 + each, wild = L.reduce((a, q) => Math.max(a, q.g), 1);
  for (let k = 0; k < n - 2; k++) {
    let best = null, score = -1e9; for (let j = 0; j < L.length; j++) { const q = L[j], T = q.T - each / 2; if (q.far < from + part * k || q.far > from + part * (k + 1) || T < last || T > end - each * 2) continue;
      let p = 1.6 * q.g / wild + (q.named ? .7 : 0) + (q.u > top * .985 ? 1.2 : .5 * q.u / Math.max(1, top)) - (q.u < 4 ? 5 : 0) - (q.dark ? .4 : 0); if (marks.some((m) => Math.abs(m.T - q.T) < 1.2)) p += 3; if (j && L[j - 1].pos !== q.pos) p += 1.5; if (cuts.some((x) => x > T - .1 && x < T + each)) p -= 8; if (p > score) { score = p; best = q; } }
    if (!best || score < -4) continue; const T = best.T - each / 2; list.push({ T, len: each, cam: cam(list.length, best) }); last = T + each;
  }
  list.push({ T: Math.max(last, end - each - .5), len: Math.min(each, end - Math.max(last, end - each - .5)), cam: 'heli' }); return { ...info, list: list.filter((q) => q.len > .8) };
}
// The whole drive, one camera after the other: { T, len, cam, joined } without a gap between them; joined: the drive goes on from the scene before. A camera beside the road sees only
// so much of it, so its turn is shorter the faster the car is; the change comes at a calm moment, not in the middle of a bend.
const ROUND = ['tv', 0, 'heli', 'tv', 'front', 3, 'tv', 1, 'heli', 'side'];
export function whole(tape, who, tunnel, each = 11) {
  const L = looks(tape, who, tunnel, 4000), cuts = breaks(tape), list = [], end = tape.end, near = (T) => L[Math.min(L.length - 1, Math.max(0, Math.round((T - tape.start) / (L[1]?.T - L[0].T || 1))))];
  for (let T = tape.start, k = 0, joined = false; end - T > .05; k++) {
    const q = near(T), cam = q.dark ? 0 : ROUND[k % ROUND.length], long = cam === 'tv' ? Math.max(6.5, Math.min(each, 400 / Math.max(1, near(T + 3).u))) : each; let to = T + long, calm = 1e9; for (const p of L) if (p.T >= T + Math.max(5, long - 2.5) && p.T <= T + long + 2.5 && p.g + Math.abs(p.T - T - long) * .4 < calm) { calm = p.g + Math.abs(p.T - T - long) * .4; to = p.T; }
    if (end - to < 5) to = end; const cut = cuts.find((x) => x > T + .05 && x <= to); if (cut) to = cut; list.push({ T, len: to - T, cam, dark: q.dark, joined }); joined = !cut; T = to; }
  return { top: L.reduce((a, q) => Math.max(a, q.u), 0), far: L.at(-1).far, time: tape.long, list, whole: true };
}
