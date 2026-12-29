// Other people on the laps through towns: all the way round, over the line, in both directions. One town alone: node test/town.test.mjs track20
import { readFileSync } from 'node:fs';
import { Track } from '../src/track.js'; import { Race } from '../src/race.js'; import { MODELS } from '../src/cars.js';
let bad = 0; const ok = (q, t) => { console.log(`${q ? 'ok' : 'FAIL'}  ${t}`); if (!q) bad++; }, rnd = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647, only = process.argv[2];
const load = (id) => new Track(JSON.parse(readFileSync(new URL(`../data/${id}.json`, import.meta.url)))), race = (t, o = {}) => new Race(t, MODELS.road01, { mode: 'free', traffic: 'heavy', rng: rnd(7), ...o });
const inside = (L) => { let n = 0; for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) { const p = L[a], q = L[b]; if (p.loose || q.loose || p.wreck || q.wreck) continue; if (Math.abs(p.s - q.s) < p.K.half[0] + q.K.half[0] - .3 && Math.abs(p.off - q.off) < 1.2) n++; } return n; };
for (const id of only ? [only] : ['track19', 'track20']) {
  const t = load(id), r = race(t), c = r.player.car, last = new Map(); c.place(t.length - 500, -1.9, 10); r.autopilot(true); let hits = 0, jump = 0, crash = 0, over = 0, wide = 0, few = 99, most = 0, on = new Set(), dirs = [0, 0], got = 0, was = c.s, still = 0, stood = 0;
  for (let k = 0; k < 60 * 100; k++) {
    r.update(1 / 60); if (r.events.some((e) => e.type === 'bump')) hits++; r.events.length = 0; let d = c.s - was; if (d < -t.length / 2) d += t.length; got += d; was = c.s; still = c.u < .5 ? still + 1 : 0; stood = Math.max(stood, still / 60);
    const L = r.traffic.list; for (const v of L) { const p = last.get(v.no); if (p) jump = Math.max(jump, Math.hypot(v.x - p[0], v.z - p[1]) - v.u / 60); last.set(v.no, [v.x, v.z]); wide = Math.max(wide, v.loose ? 0 : Math.abs(v.off) + v.K.half[1] - t.hw); if (!on.has(v.no)) { on.add(v.no); dirs[v.dir > 0 ? 0 : 1]++; } }
    if (k % 30 === 0) { crash += inside(L); few = Math.min(few, L.length); most = Math.max(most, L.length); } if (k > 300) over = Math.max(over, c.u * 3.6 - r.road.limit[c.i]);
  }
  const fast = r.road.limit.reduce((n, v) => n + (v > 50), 0) / t.n; ok(!hits && !crash && jump < 1 && got > 700 && few > 6 && Math.min(...dirs) > 4 && over < 14 && wide < .3 && stood < 15, `${id}: ${Math.round(got)} m over the line, ${few} to ${most} around, ${dirs.join(' and ')} each way, hits ${hits}, ${crash} into one another, largest jump ${jump.toFixed(2)} m, ${over.toFixed(0)} km/h over, ${wide.toFixed(2)} m off the edge, stood ${stood.toFixed(0)} s, ${(fast * 100).toFixed(0)} % at 80`);
}
if (!only) {
  const t = load('track19'); for (const [name, o, want] of [['race', { mode: 'race' }, false], ['time trial', { mode: 'trial' }, true], ['none', { traffic: 'off' }, false]]) { const r = race(t, o); ok(!!r.traffic === want && !!r.road === want, `${name}: ${want ? 'with' : 'without'} traffic`); }
  { const r = race(load('track19'), { mode: 'trial' }), c = r.player.car; ok(c.off < -1.5, `a time trial starts in the right-hand lane (${c.off.toFixed(1)} m)`); r.autopilot(true); let n = 0; for (let k = 0; k < 60 * 900 && !r.player.laps.length; k++) { r.update(1 / 60); n += r.events.filter((e) => e.type === 'bump').length; r.events.length = 0; } ok(r.player.laps.length === 1 && !n, `a whole lap on autopilot: ${r.player.laps[0]?.toFixed(0)} s, hits ${n}`); }
  { const t = load('track02'), r = race(t); ok(!r.traffic, 'no traffic on a racing circuit'); }
  // nobody about: in its lane and at the limit all the way round and over the line, or a racing lap along the ideal line, changed while it drives; a closed circuit ('off') has no lane
  for (const id of ['track19', 'track20']) {
    const t = load(id), r = race(t, { traffic: 'none', path: 'lane', rules: 'law' }), e = r.player, c = e.car, go = (sec) => { let n = 0, left = 0, most = -9, over = 0, d = 0, was = c.s; for (let k = 0; k < 60 * sec; k++) { r.update(1 / 60); r.events.length = 0; d += ((c.s - was + t.length * 1.5) % t.length) - t.length / 2; was = c.s; if (k < 480) continue; n++; if (c.off > .3) left++; most = Math.max(most, c.off); over = Math.max(over, c.u * 3.6 - r.road.limit[c.i]); } return { left: left / n, most, over, d }; };
    ok(!r.traffic && r.empty && r.minds, `${id}, nobody about`); c.place(t.length - 300, -1.9, 10); r.autopilot(true); const a = go(70); r.paths('ideal'); const fast = !r.minds && !e.pilot.lead, b = go(60); r.paths('lane'); const x = go(60); r.jump(e, t.length * .5); const y = go(40);
    ok(a.most < .2 && a.over < 14 && a.d > 500 && x.most < .2 && y.most < .2, `${id}: in its lane, at most ${[a, x, y].map((q) => q.most.toFixed(1))} m from the middle, ${a.over.toFixed(0)} km/h over, ${Math.round(a.d)} m`); ok(fast && b.left > .2 && e.pilot.lead, `${id}: along the ideal line ${(b.left * 100).toFixed(0)} % on the left`);
    const q = race(t, { traffic: 'off', path: 'lane' }); q.autopilot(true); ok(!q.road && !q.minds && !!q.player.coach, `${id}: a comparison drives a racing lap`);
  }
  // two players on either side of the line see the same people around them
  { const t = load('track20'), r = race(t, { second: { spec: MODELS.road01, team: 3 } }), [a, b] = r.players.map((e) => e.car); a.place(t.length - 30, -1.9, 0); b.place(40, -1.9, 0); r.traffic.list = []; r.traffic.tick = 1; const v = r.traffic.add(t.length - 5, 1, { kind: 'car', u: 8 }); for (let k = 0; k < 600; k++) { r.update(1 / 60); r.events.length = 0; } const d = ((b.s - v.s) % t.length + t.length) % t.length; ok(v.u < .5 && !v.loose && d > 3 && d < 14, `somebody stops behind the second player beyond the line (${d.toFixed(1)} m)`); }
}
if (bad) { console.error(`${bad} problem(s)`); process.exitCode = 1; }
