// node test/after.test.mjs: past the finish the car looks after itself, whatever the player does with the pedals; the difficulty shown in the menu; looking back.
import { readFileSync } from 'node:fs';
globalThis.addEventListener = () => {}; const pad = { connected: true, index: 0, id: 'xbox', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) }; Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [pad] }, configurable: true });
const { Track } = await import('../src/track.js'), { MODELS, modelsOf } = await import('../src/cars.js'), { Race } = await import('../src/race.js'), { LEVELS, likeLevel, levelOf } = await import('../src/goals.js'), { Input, standardPad } = await import('../src/input.js');
let bad = 0; const ok = (yes, text) => { if (!yes) bad++; console.log(yes ? '  ok ' : ' BAD ', text); }, load = (id) => new Track(JSON.parse(readFileSync(new URL(`../data/${id}.json`, import.meta.url))));
// the autopilot brings it to the line, hands it back just before, and from then on the "player" steers into the barrier with the throttle open
// (in a race another car may brush it, so up to 0.2 s of contact are fine)
const finish = (id, car, mode, more = {}) => {
  const t = load(id), r = new Race(t, mode === 'race' ? [MODELS[car], ...modelsOf(MODELS[car].cls).filter((m) => m.id !== car)] : MODELS[car], { mode, laps: 1, aids: 1, auto: false, span: () => 20, rng: () => .5, ...more }), e = r.player, c = e.car; r.autopilot(true); let n = 0, off = 0, hit = 0, top = 0, laps = 0;
  const near = () => (t.open ? c.s > (t.data.finish - 3) * t.ds : c.lap >= 1 && c.s > t.length - 40 && e.laps.length + 1 >= 1 && (mode !== 'timed' || r.time >= 20));
  while (!e.done && r.time < 900) { if (e.pilot && near() && r.time > 15) { r.autopilot(false); } r.step(); } const done = e.done, own = e.laps.length, best = e.best, from = r.time; r.autopilot(false); const kept = !!e.pilot;
  Object.assign(e.input, { steer: 1, throttle: 1, brake: 0 }); while (r.time < from + 40) { r.step(); n++; if (Math.abs(c.off) > t.hw + .5) off++; if (c.hit > .3) hit++; top = Math.max(top, c.u); }
  ok(done && kept && off / 240 < 1 && hit < 48 && (t.open ? Math.abs(c.u) < 1 : c.u > 5) && e.laps.length === own && e.best === best && e.done === done, `${mode} ${id} ${car}: done ${done?.toFixed(1)} s, then ${(off / 240).toFixed(1)} s off, ${(hit / 240).toFixed(1)} s against something, ${(c.u * 3.6).toFixed(0)} km/h after 40 s`);
};
finish('track10', 'gt01', 'race'); finish('track10', 'formula03', 'race'); finish('track10', 'road03', 'race'); finish('track13', 'bike02', 'race'); finish('track01', 'formula01', 'race', { arcade: true }); finish('track10', 'touring01', 'race', { pits: 'both' }); finish('track10', 'gt01', 'timed');
finish('track18', 'hill01', 'trial'); finish('track18', 'classic01', 'race'); finish('track17', 'bike01', 'trial'); finish('track18', 'super01', 'trial'); finish('track14', 'rally01', 'race');
// the difficulty: always one, exact or adjusted
for (const k in LEVELS) { const S = { ...LEVELS[k].set }, q = likeLevel(S); ok(q.k === k && !q.own && levelOf(S) === k, `${k} is ${k}`); for (const [o, v] of [['damage', 'x'], ['line', null], ['turf', 'x']]) { const p = likeLevel({ ...S, [o]: v }); ok(p.k === k && p.own, `${k} with another ${o} stays ${k}, adjusted`); } }
// looking back
{ const i = new Input({}), o = {}; i.enabled = true; i.poll(1 / 60, o, 50); const a = i.back; pad.buttons[7].value = 1; i.poll(1 / 60, o, 50); const b = i.back, gas = o.throttle; pad.buttons[7].value = 0; i.poll(1 / 60, o, 50); ok(!a && b && !gas && !i.back, 'look back with the trigger, only while held'); i.keys.add('KeyV'); i.poll(1 / 60, o, 50); const key = i.back; i.keys.clear(); i.touch.back = true; i.poll(1 / 60, o, 50); ok(key && i.back, 'with the key and by touch');
  const mine = { ...standardPad('xbox'), throttle: ['b7', null] }; delete mine.back; delete mine.turbo; i.setPad('xbox', mine); ok(i.pads.xbox.back[0] === 'b11' && i.pads.xbox.throttle[0] === 'b7' && !i.pads.xbox.turbo[0], 'a trigger already in use keeps its job, and turbo does not take the same button'); }
if (bad) { console.error(bad, 'problem(s)'); process.exit(1); }
