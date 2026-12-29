// node test/nose.test.mjs [k/n] [cars] [four]: is every car's front end about as pointed as the V10 formula car's? A person with a controller (as in stick.test.mjs, help "some", arcade) drives a lap of Track 07
// at the limit (since the exact racing lines, tools/raceline.py, the target speed really is the limit; before, there was 5 % in hand); measured is how many milliseconds the nose is behind the front wheels, and how much more the front slides than the rear in the bends. All cars come from the game's own list.
import { readFileSync } from 'node:fs';
const D = new URL('../', import.meta.url).href, pad = { connected: true, index: 0, id: 'xbox', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) };
globalThis.addEventListener = () => {}; Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [pad] }, configurable: true });
const { Input } = await import(D + 'src/input.js'), { Track, wrapAngle } = await import(D + 'src/track.js'), { MODELS } = await import(D + 'src/cars.js'), { Race } = await import(D + 'src/race.js');
const [cut = '1/1', only, four] = process.argv.slice(2), [k, n] = cut.split('/').map(Number), t = new Track(JSON.parse(readFileSync(new URL('data/track07.json', D))));
const lap = (car) => {
  const r = new Race(t, MODELS[car], { mode: 'trial', aids: 1, arcade: true, four: four === 'four', rng: () => .5 }), e = r.player, c = e.car, inp = new Input({}, {}, {}, {}), Q = [], W = [], Y = [], { curve, dead } = inp.feel; inp.enabled = true; let x = 0, bends = 0, push = 0, off = 0;
  while (!e.laps.length && r.time < r.profile.time * 1.6) {
    const j = t.at(c.i + Math.round((8 + c.u * .45) / t.ds)), dx = t.lx[j] - c.x, dz = t.lz[j] - c.z, v = r.guide.v[t.at(c.i + Math.round((4 + c.u * .15) / t.ds))]; Q.push([2 * Math.sin(wrapAngle(Math.atan2(dz, dx) - c.th)) / Math.hypot(dx, dz), c.u > v + 1, c.u < v]);
    const [b, br, go] = Q.length > 12 ? Q.shift() : [0, false, true]; let w = Math.max(-1, Math.min(1, Math.atan(c.L * b * 1.1) / c.lockAt(c.u))); w = w ? Math.sign(w) * (dead + Math.abs(w) ** (1 / curve) * (.96 - dead)) : 0; x += Math.max(-.09, Math.min(.09, w - x));
    pad.axes[2] = x; pad.axes[1] = go && !br ? -1 : 0; pad.buttons[6].value = br ? .8 : 0; inp.poll(1 / 60, r.input, c.u, false, c); r.update(1 / 60);
    if (c.u > 8) { W.push(c.steer * c.u); Y.push(c.r); } if (Math.abs(t.lkap[c.i]) > .006) { bends++; push += (Math.abs(c.slipF) - Math.abs(c.slipR)) * 57.3; } if (Math.abs(c.off) > t.hw + 1) off++;
  }
  const like = (L) => { let a = 0, b = 0, d = 0; for (let i = 24; i < Y.length; i++) { a += W[i - L] * Y[i]; b += W[i - L] ** 2; d += Y[i] ** 2; } return a / Math.sqrt(b * d); }; let q = 1; for (let L = 1; L < 23; L++) if (like(L) > like(q)) q = L;
  const [a, b, d] = [like(q - 1), like(q), like(q + 1)]; return { lag: (q + (a - d) / (2 * (a - 2 * b + d))) * 1000 / 60, push: push / bends, off: off / 60, time: e.laps[0] };
};
const best = lap('formula01'), bad = [], lags = [], show = (id, m) => `${id.padEnd(11)} nose ${m.lag.toFixed(0)} ms behind the wheels, front slides ${m.push.toFixed(2)}° more, ${m.off.toFixed(1)} s off, lap ${m.time?.toFixed(1)}`; console.log('     ', show('formula01', best));
for (const id of only ? only.split(',') : Object.values(MODELS).filter((m) => !m.bike).map((m) => m.id).filter((_, i) => i % n === k - 1)) { const m = lap(id), no = !m.time || m.off > 1 || m.lag > best.lag + 37 || m.lag < best.lag - 40 || m.push > best.push + .5; lags.push(m.lag); if (no) bad.push(id); if (no || only) console.log(no ? ' BAD ' : '  ok ', show(id, m)); }
console.log(bad.length ? ' BAD ' : '  ok ', `${lags.length} cars, nose ${Math.min(...lags).toFixed(0)} to ${Math.max(...lags).toFixed(0)} ms behind the wheels`); if (bad.length) process.exit(1);
