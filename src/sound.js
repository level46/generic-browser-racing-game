// Engines are computed from their cylinders, pipes and silencers (engine-road.js, engine-model.js, engine-worklet.js), the co-driver is the browser's own voice; wind, tyres, kerbs,
// gravel, bumps and start beeps are computed.
import { getLang, noteDe } from './i18n.js'; import { build } from './engine-model.js';
export class Sound {
  // still: only the desk, for the film of a drive (film-sound.js)
  constructor(still = false) { if (still) { this.fresh(); return; } this.on = localStorage.getItem('gbrg.sound') !== 'off'; this.ready = false; this.fresh(); this.moved = 0; setInterval(() => this.watch(), 400); document.addEventListener('visibilitychange', () => { this.moved = performance.now(); if (document.hidden && this.ac) this.away = true; }); }
  // Called with every touch and key. Only then may a page open the sound of a phone, so a sound that stands still is replaced here and now
  start() {
    if (!this.ac) { this.starting = this.open(); return; } if (!this.ready) { if (this.ac.state !== 'running') this.ac.resume()?.catch?.(() => {}); return; }
    if (this.stands()) return this.anew(); if (this.ac.state !== 'running') { this.asked = true; this.ac.resume()?.catch?.(() => {}); }      // suspended, or on an iPhone interrupted by a call or another app
  }
  // A race begins. A phone that has shown another app or a dark screen in between may stay mute although its clock runs, so there everything is opened afresh; the engines have to be made for the new race anyway
  begin() { this.race = null; if (this.ready && this.away && matchMedia('(pointer: coarse)').matches) this.anew(); else this.start(); this.fresh(); }
  // Has the clock of the sound stood still for over a second, although it is said to run or was asked to?
  stands() { const t = this.ac.currentTime; if (t !== this.clock) { this.clock = t; this.moved = performance.now(); this.asked = false; } return performance.now() - this.moved > 1200; }
  watch() {
    const ac = this.ac, now = performance.now(); if (!ac || document.hidden || !this.ready) { this.moved = now; return; } const still = this.stands();
    if (ac.state === 'running') { if (still) this.wake(); } else if (!this.asked) this.moved = now;
  }
  anew() {
    const ac = this.ac; this.ready = this.asked = this.away = false; this.moved = performance.now(); this.eng?.port.terminate?.(); this.eng = null; this.banks = {}; this.tongue = null; this.saying = []; ac.close().catch(() => {}); this.fresh(); this.starting = this.open(); return this.race ? this.prepare(this.race) : this.starting;
  }
  // After a pause a phone may have taken the sound away: put to sleep, or, worse, said to be running while its clock stands still.
  // Looks at the clock itself; if it stands: wake it, then off and on again, and if that does not help either, everything anew.
  async wake() {
    const ac = this.ac, wait = (ms) => new Promise((f) => setTimeout(f, ms)); if (!ac || !this.ready || this.waking) return; this.waking = true;
    const goes = async () => { const t = ac.currentTime; await wait(300); return ac.state === 'running' && ac.currentTime > t; }, go = (f) => Promise.race([Promise.resolve(f()).catch(() => {}), wait(500)]);
    try { if (ac.state !== 'running') await go(() => ac.resume()); if (await goes() || ac !== this.ac) return; await go(() => ac.suspend().then(() => ac.resume())); if (await goes() || ac !== this.ac || ac.state !== 'running' || document.hidden) return;      // still asleep: the next touch tries again
      await this.anew();
    } finally { this.waking = false; }
  }
  // everything but the engines: the way out, the noises, the tyres. Answers with the last stage before the loudspeaker
  desk(ac) {
    this.master = ac.createGain(); this.master.gain.value = 0; const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; this.bus = ac.createGain(); this.master.connect(this.bus).connect(comp).connect(ac.destination);
    const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; this.noise = buf;
    const chan = (type, f, q) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.master); s.start(0, Math.random() * 2); return { b, g: g.gain }; };
    this.wind = chan('lowpass', 300, .5); this.scrub = chan('lowpass', 420, .6); this.ground = chan('lowpass', 220, .7); this.rain = chan('bandpass', 5200, .5); this.spray = chan('bandpass', 3400, .6);
    // tyres: a sliding tread sticks and slips some hundred times a second, which is a tone that never keeps still, not a hiss. Two of them, front and rear
    const wave = ac.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, .42, .2, .1, .05, .03])), sway = ac.createBufferSource(), calm = ac.createBiquadFilter(); sway.buffer = buf; sway.loop = true; calm.type = 'lowpass'; calm.frequency.value = 16; sway.connect(calm); sway.start(0, Math.random());
    const squeal = (f, far) => { const o = ac.createOscillator(), wob = ac.createGain(), g = ac.createGain(), l = ac.createBiquadFilter(); o.setPeriodicWave(wave); o.frequency.value = f; wob.gain.value = far; calm.connect(wob).connect(o.detune); l.type = 'lowpass'; l.frequency.value = 2600; g.gain.value = 0; o.connect(l).connect(g).connect(this.master); o.start(); return { f: o.frequency, g: g.gain }; }; this.squealF = squeal(720, 2600); this.squealR = squeal(610, -3400);
    return comp;
  }
  // what barriers, stands and houses send back of the engines
  answer(from) {
    const { ac } = this;
    const N = Math.round(ac.sampleRate * 1.3), ir = ac.createBuffer(2, N, ac.sampleRate); for (const c of [0, 1]) { const q = ir.getChannelData(c); let lp = 0; for (let i = 0; i < N; i++) { const s = i / ac.sampleRate; lp += (Math.random() * 2 - 1 - lp) * (.5 - .35 * s); q[i] = s < .018 ? 0 : lp * Math.exp(-s * 5.2) * .5; } for (const [at, g] of [[.031, .7], [.052, -.5], [.083, .4], [.127, -.3]]) q[Math.round((at + c * .006) * ac.sampleRate)] += g; }   // barriers, stands and houses answer
    this.echo = ac.createGain(); this.echo.gain.value = .1; const room = ac.createConvolver(); room.buffer = ir; from?.connect(this.echo); this.echo.connect(room).connect(this.master);
  }
  now() { return this.ac.currentTime; }
  async open() {                                                   // browsers want a click or a key first
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const ac = (this.ac = new C({ latencyHint: 'balanced' })); const comp = this.desk(ac);
    try { if (!ac.audioWorklet || new URLSearchParams(location.search).has('plain')) this.plain(ac); else { await ac.audioWorklet.addModule(new URL('./engine-worklet.js', import.meta.url)); this.eng = new AudioWorkletNode(ac, 'engines', { numberOfInputs: 0, outputChannelCount: [2] }); this.eng.connect(this.master); } } catch (e) { console.warn('No engine sound in this browser', e); }
    this.answer(this.eng?.node ?? this.eng);
    this.ready = true;
  }
  // Worklets need https or localhost. For a phone that reaches the game over Wi-Fi a worker computes the engines instead,
  // a few pieces ahead; the page only passes them on.
  plain(ac) {
    const SIZE = 1024, w = new Worker(new URL('./engine-worker.js', import.meta.url)), n = ac.createScriptProcessor(SIZE, 0, 2), got = []; let asked = 0, deep = 3; w.postMessage({ rate: ac.sampleRate }); w.onmessage = (e) => { asked--; got.push(e.data); };
    n.onaudioprocess = (e) => { const b = got.shift(), o = e.outputBuffer; if (b) { o.copyToChannel(b[0], 0); o.copyToChannel(b[1], 1); } else { this.gaps = (this.gaps ?? 0) + 1; if (deep < 6) deep++; o.getChannelData(0).fill(0); o.getChannelData(1).fill(0); } while (got.length + asked < deep) { asked++; w.postMessage({ want: SIZE }); } };
    n.connect(this.master); this.eng = { node: n, port: w };
  }
  // a new race: which car plays on which of the four voices, and which voices know their engine
  fresh() { this.seat = [null, null, null, null]; this.known = [null, null, null, null]; }
  // builds every engine in the race, those of the players first: they must be there when the car starts to roll
  async prepare(race) {
    this.race = race; const all = (l) => Promise.all([...new Set(l.map((e) => e.car.spec))].map((s) => this.bank(s)));
    await (this.mine = Promise.resolve(this.starting).then(() => this.eng && all(race.players))); if (this.eng && this.race === race) await all(race.entries);
  }
  toggle() { this.on = !this.on; localStorage.setItem('gbrg.sound', this.on ? 'on' : 'off'); if (!this.on) this.quiet(); return this.on; }
  quiet() { if (this.ready) this.master.gain.setTargetAtTime(0, this.ac.currentTime, .05); }
  // the drive is over: everything dies away, and the engines need not be computed any more
  fade() { if (!this.ready) return; this.master.gain.setTargetAtTime(0, this.now(), .2); this.eng?.port.postMessage([null, null, null, null]); }
  // ears: one for each player: { e: the car, at: the camera, inside, mute: nothing to be heard of this car }; level: how loud everything is
  update(race, ears, level = .8) {
    if (!this.ready || !this.on) return; const two = ears.length > 1, t = this.now(), set = (p, v) => { if (Number.isFinite(v)) p.setTargetAtTime(v, t, .04); }, soft = (p, v) => { if (Number.isFinite(v)) p.setTargetAtTime(v, t, .09); }; set(this.master.gain, level); const me = (ears.find((q) => !q.mute) ?? ears[0]).e.car, own = ears.map((q) => q.e), room = ears.some((q) => q.inside);
    const close = race.entries.filter((e) => !own.includes(e) && !e.gone).map((e) => ears.map((q) => { const dx = e.car.x - q.at.x, dz = e.car.z - q.at.z; return { e, dx, dz, d: Math.hypot(dx, dz), me: q.e.car }; }).reduce((a, b) => (a.d < b.d ? a : b))).filter((o) => o.d < 220).sort((a, b) => a.d - (this.seat.includes(a.e) ? 8 : 0) - b.d + (this.seat.includes(b.e) ? 8 : 0)), near = close.slice(0, 4 - ears.length);
    const voice = (e, gain, pan, k = 1, inside = false, d = 0) => { const c = e.car, held = race.phase === 'grid' ? .7 : 1; return { id: `${e.team}${c.spec.id}`, bank: c.spec.id, max: c.spec.max, rpm: c.rpm * k, revs: c.rpm, load: c.shift || c.out ? 0 : c.throttle * held, shift: c.shift > 0, speed: Math.abs(c.u) * k, inside: inside ? 1 : 0, sick: c.dmg.engine > .3 ? c.dmg.engine : 0, gain, pan, d }; }; set(this.echo.gain, room ? .05 : race.track.street ? .3 : .13);
    // a rival keeps its voice as long as it is near: an engine must not start again because two cars changed places
    const seat = this.seat, slots = [0, 1, 2, 3].slice(ears.length); for (const k of slots) if (!near.some((o) => o.e === seat[k])) seat[k] = null; for (const o of near) if (!seat.includes(o.e)) seat[slots.find((k) => !seat[k])] = o.e;
    const all = [...ears.map((q, k) => voice(q.e, (q.mute ? 0 : q.inside ? .95 : .75) * (two ? .8 : 1), two ? (k ? .6 : -.6) : 0, 1, q.inside)), ...Array.from({ length: 4 - ears.length }, (_, i) => { const o = near.find((q) => q.e === seat[i + ears.length]); if (!o) return null; const c = o.e.car, m = o.me, rx = -Math.sin(m.th), rz = Math.cos(m.th), vx = c.u * Math.cos(c.th) - m.u * Math.cos(m.th), vz = c.u * Math.sin(c.th) - m.u * Math.sin(m.th), closing = (vx * o.dx + vz * o.dz) / Math.max(1, o.d); return voice(o.e, .6 / (1 + (o.d / 11) ** 1.5), Math.max(-.8, Math.min(.8, (o.dx * rx + o.dz * rz) / Math.max(6, o.d))), 343 / (343 + Math.max(-120, Math.min(120, closing))), o.d); })];
    all.forEach((m, k) => { const e = k < ears.length ? ears[k].e : seat[k]; if (m && this.known[k] !== m.id) { m.eng = e.car.spec.eng; this.known[k] = m.id; } }); this.eng?.port.postMessage(all);     // the engine itself only once
    const sky = race.sky, water = sky.snow ? 0 : sky.wet; set(this.rain.g, sky.snow ? 0 : sky.rain * (room ? .1 : .07)); set(this.rain.b.frequency, room ? 2600 : 5200); set(this.spray.g, me.surf < 2 && !(me.h > .1) ? water * Math.min(1, Math.abs(me.u) / 55) * .16 : 0);
    const v = Math.abs(me.u); set(this.wind.g, (v / 90) ** 2 * .42); set(this.wind.b.frequency, 160 + v * 4); const sk = (me.surf < 2 ? me.skid : 0) * (1 - .75 * water); const loose = race.track.made?.roll ? race.track.data.surface : ''; soft(this.scrub.g, sk * (loose ? .1 : .5) * Math.min(1, .3 + v / 40)); set(this.scrub.b.frequency, 260 + v * 5);
    const sing = loose ? 0 : { formula: .35, proto: .4, gt: .45, v8: .45, hill: .4 }[me.spec.cls] ?? 1, cry = (slip) => sk * Math.min(1, Math.max(0, Math.abs(slip) / me.peak - .9) * 2 + Math.max(me.spin, me.lockup) * .6) * sing * .055;      // slicks growl, road tyres squeal
    soft(this.squealF.g, cry(me.slipF ?? 0)); soft(this.squealR.g, cry(me.slipR ?? 0)); soft(this.squealF.f, 680 + v * 4 - sk * 90); soft(this.squealR.f, 560 + v * 3.4 - sk * 80); set(this.ground.g, v > 1 && !(me.h > .1) ? Math.max(loose === 'gravel' ? .5 + sk * .4 : loose ? .24 + sk * .3 : 0, [.02, .5, .55, .8][me.surf], me.scrape * .7) * Math.min(1, v / 20) : 0); set(this.ground.b.frequency, me.surf === 1 ? 130 : me.surf === 3 ? 700 : loose === 'gravel' ? 620 + sk * 500 : loose ? 900 : 240);
  }
  // the tables of a car's engine, worked out from its data (engine-road.js); until they are there the car is silent
  bank(spec) { return !this.eng ? null : ((this.banks ??= {})[spec.id] ??= this.load(spec)); }
  async load(spec) { if (spec.eng.volt) return;      // nothing to work out: the worklet hums by itself
    const eng = this.eng; try { await (this.turn = (this.turn ?? Promise.resolve()).then(() => new Promise((f) => setTimeout(f)))); /* one car at a time, so the picture can move on */ if (eng !== this.eng) return; const b = build(null, spec, this.ac.sampleRate); this.eng.port.postMessage({ bank: spec.id, ...b }, [b.full.buffer, b.part.buffer, b.rpm.buffer, ...b.hiss.map((h) => h.buffer)]); } catch (e) { if (eng !== this.eng) return; this.banks[spec.id] = null; console.warn('No engine', spec.id, e); }
  }
  // The co-driver: the browser's own voice reads the notes. A call that comes while two are still waiting is left out: late notes are worse than none.
  say(call) {
    const V = globalThis.speechSynthesis; if (!this.ready || !this.on || !V || V.pending) return; const de = getLang() === 'de', u = new SpeechSynthesisUtterance(call.map((p) => (de ? noteDe(p) : p)).join(', '));
    u.lang = de ? 'de-DE' : 'en-GB'; u.rate = 1.35; const quiet = (v) => this.bus?.gain.setTargetAtTime(v, this.ac.currentTime, .08); u.onstart = () => quiet(.62); u.onend = u.onerror = () => { if (!V.pending) quiet(1); }; V.speak(u);
  }
  hush() { globalThis.speechSynthesis?.cancel(); this.bus?.gain.cancelScheduledValues(0); this.bus?.gain.setTargetAtTime(1, this.ac.currentTime, .05); }
  beep(f, dur = .16, vol = .16, out = this.master) { if (!this.ready || !this.on) return; const t = this.ac.currentTime, o = this.ac.createOscillator(), g = this.ac.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); const l = this.ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 2400; o.connect(l).connect(g).connect(out); o.start(t); o.stop(t + dur); }
  thud(v) { if (!this.ready || !this.on || this.now() - (this.last ?? -1) < .12) return; this.last = this.now(); const t = this.last, s = this.ac.createBufferSource(); s.buffer = this.noise; const f = this.ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500 + v * 900; const g = this.ac.createGain(); g.gain.setValueAtTime(Math.min(.9, .2 + v * .8), t); g.gain.exponentialRampToValueAtTime(.001, t + .28); s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + .3); }
}
