// node test/keys.test.mjs [track ...]: drives a lap the way a person at a keyboard does: keys are up or down, looked
// at ten times a second, through the game's own Input class. With full help the throttle key simply stays pressed.
import { readFileSync } from 'node:fs';
const on = {}; globalThis.addEventListener = (n, f) => (on[n] = f); Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
const { Input } = await import('../src/input.js'), { Track, wrapAngle } = await import('../src/track.js'), { MODELS } = await import('../src/cars.js'), { Race } = await import('../src/race.js');
let bad = 0; const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['track12', 'track10', 'track01', 'track04'];
for (const id of ids) { const t = new Track(JSON.parse(readFileSync(new URL(`../data/${id}.json`, import.meta.url)))); let row = id.padEnd(12);
  for (const [cls, aids, thumb] of t.open ? [['classic01', 2], ['classic03', 2], ['classic02', 1], ['rally01', 2], ['rally02', 1], ['rally02', 0], ['rally03', 2]] : [['formula01', 2], ['formula02', 1], ['formula02', 2], ['proto01', 2], ['proto03', 1], ['proto02', 2], ['gt01', 2], ['gt02', 0], ['gt03', 1], ['touring01', 2], ['touring02', 1], ['touring03', 2], ['bike01', 2], ['bike02', 1], ['bike01', 2, true], ['bike02', 1, true]]) {
    const r = new Race(t, MODELS[cls], { mode: 'trial', aids, rng: () => .5 }), e = r.player, c = e.car, inp = new Input({}); inp.enabled = true; const key = (k, d) => (d ? inp.keys.add(k) : inp.keys.delete(k)); let off = 0, wall = 0, f = 0, lost = 0, resets = 0;
    while (e.laps.length < 1 && r.time < Math.max(760, r.profile.time * 1.6)) {
      if (f++ % 6 === 0) { const look = 6 + c.u * (c.made.bite < 1 ? .55 : .42), j = t.at(c.i + Math.round(look / t.ds)), dx = t.lx[j] - c.x, dz = t.lz[j] - c.z, al = wrapAngle(Math.atan2(dz, dx) - c.th), want = c.L * 2 * Math.sin(al) / Math.hypot(dx, dz) * 1.15 + .1 * (2 * Math.sin(al) / Math.hypot(dx, dz) * c.u - c.r), d = want / c.lockAt(c.u) - inp.steer; key('ArrowRight', d > .14); key('ArrowLeft', d < -.14);
        if (c.spec.bike) {     // a motorcycle leans as far as it is asked to: the thumb moves the stick there, a finger taps the key so that it comes out right on average
          const x = c.leanFor(2 * Math.sin(al) / Math.hypot(dx, dz) * 1.05, c.u), miss = (q) => { const to = inp.steer, step = (q && q === -Math.sign(to) ? 7 : 6) * .1, next = to + Math.max(-step, Math.min(step, q - to)); return Math.abs((to + next) / 2 - x); }, q = [0, 1, -1].sort((m, n) => miss(m) - miss(n))[0];
          key('ArrowRight', !thumb && q > 0); key('ArrowLeft', !thumb && q < 0); if (thumb) inp.touch.steer = Math.sign(x) * Math.abs(x) ** (1 / 1.5); }

        const v = r.guide.v[t.at(c.i + Math.round((4 + c.u * .12) / t.ds))] * (aids === 0 ? .9 : .95); key('ArrowUp', aids === 2 || c.u < v && (aids || c.spin < .02 && Math.abs(inp.steer) < .8)); key('ArrowDown', aids < 2 && c.u > v + 2); }
      lost = Math.abs(c.off) > t.hw + 1 || c.u < 1 ? lost + 1 : 0; if (lost > 300 && r.time > 8) { c.place(c.s, t.line[c.i] * .4, 12); lost = 0; resets++; } inp.poll(1 / 60, r.input, c.u, !!c.spec.bike); r.update(1 / 60); if (Math.abs(c.off) > t.hw + 1) { off++; if (process.env.WHERE) (globalThis.W ??= {})[`${cls}/${aids} ${t.corner(c.i)}`] = 1 + (W[`${cls}/${aids} ${t.corner(c.i)}`] ?? 0); } if (c.hit > .2) wall++;
    }
    row += ` | ${cls}/${aids}${thumb ? ' touch' : ''} ${e.laps[0]?.toFixed(1) ?? 'DNF'} (AI ${r.profile.time.toFixed(0)}) off ${(off / 60).toFixed(1)} hit ${(wall / 60).toFixed(1)}`; if (resets) row += ` resets ${resets}`; if (t.open ? !e.laps.length || resets > (aids === 2 ? 0 : 3) || aids === 2 && wall / 60 > e.laps[0] * .012 : !e.laps.length || resets > (aids === 2 ? 0 : 2 * Math.max(1, t.length / 7000)) || (aids === 1 && off > 1200 * Math.max(1, t.length / 7000)) || (aids === 2 && (off > 120 * Math.max(1, t.length / 7000) || wall > 30))) bad++;
  } console.log(row); }
if (process.env.WHERE) console.log(globalThis.W);
if (bad) { console.error(bad, 'problem(s)'); process.exit(1); }
