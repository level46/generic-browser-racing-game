// One session: the grid, five red lights, laps, sectors, positions, gaps, the flag, for one or two players. No three.js.
import { Air, fouled, wakes } from './air.js'; import { cellFor, duel } from './cell.js'; import { ridden } from './moto.js';
import { Traffic, Chauffeur, LANE } from './traffic.js'; import { inTown } from './tracks.js'; import { lines, along } from './ideal.js';
import { Car, DT, DAMAGE, collide, TURF, SOIL, DRIFT, TAIL } from './physics.js';
import { tune } from './setup.js'; import { lawOf, under } from './laws.js';
import { easy } from './cars.js';
import { thin, real } from './real.js';
import { Driver } from './driver.js';
import { Coach } from './coach.js';
import { Weather } from './weather.js';
import { wrapAngle, G } from './track.js';
import { nameOf } from './weekend.js'; import { warmUp, keepHeat, backHeat } from './heat.js';
import { Pits, Wear } from './pits.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SHIFT = 4;        // and how far off its line, in metres, it goes along when the rider holds against it
const STICK = [0, .35, .45];      // the same for a car on a stick, a trigger or a tilted phone: only as far as the car corners harder than an ordinary one, a formula car most of all
// Every other car gets at least this share of it, about what a prototype has on average, so that they all follow the thumb alike. It fades out for cars with big wings,
// which have their own: those feel right as they are. The first number is for the simulation, where the tail comes round sooner.
// press: the speed (m/s) whose downforce counts for these helps. A formula car or prototype is judged by what it has at 200 km/h; every other one by what it has right now,
// or a road car with big wings like the Valkyrie would be left alone in slow bends, where the wings do nothing.
const press = (c) => (c.spec.neutral && c.spec.cls !== 'proto' && c.spec.cls !== 'formula' ? Math.max(12, Math.min(55, c.u)) : 55);
const BASE = [.45, .25], base = (c) => { const s = c.spec; return BASE[c.arcade ? 1 : 0] * Math.max(0, Math.min(1, (1.45 - s.mu * (9.81 + .6 * press(c) ** 2 * s.clA / s.mass) / 16) / .1)); };
const KEYS = [0, .4, .65], KEYS_BIKE = [0, .5, .8];   // the same for keys, which know only all or nothing: there it helps in a car as well
// The narrow mountain road: a car with the grip of a hill climb racer (the electric one) needs only a small push of the stick for most of what its tyres can do. There the first
// half of the way steers less (ease), the wheel arrives a little later (soft, 1/s), and the help holds the car to the road more firmly than on a wide circuit.
// Too fast into a bend a car without much wing pushes straight on over its front wheels, where one that is pressed onto the road still turns. For those the front tyres of a player's
// car hold a little better in arcade (bite; in the simulation it would make the tail nervous), and the help lets the speed go that is too much: gas away, a touch of brake. meek: which cars, 1 up to the GT cars, 0 from the prototypes on.
const PLOUGH = { bite: .05, brake: [0, .3, .3] }, meek = (c) => { const s = c.spec; return s.bike ? 0 : Math.max(0, Math.min(1, (1.92 - s.mu * (c.arcade ? 1 : 1.14) * (9.81 + .6 * 55 * 55 * s.clA / s.mass) / 16) / .3)); };
// How sharply the nose goes into a bend. The measure is the V10 formula car: its nose follows the front wheels within about 75 ms, a GT car took 110, an old road car 140. blunt: how far a car stands
// from it, 0 for a formula car of today, 1 for one without any wing, more for the slowest; cars driven on all four wheels need less, the more the front ones pull (a gradual step: with a hard one at 80 % the supercars answered later than older ones). turn: how much its nose is helped round (simulation, arcade), loose: the share of it on gravel and snow
const NOSE = { turn: [6, 8], loose: .5 }, blunt = (c) => { const s = c.spec, x = s.mu * (c.arcade ? 1 : 1.14) * (9.81 + .6 * press(c) ** 2 * s.clA / s.mass) / 16, four = s.drive > .2 ? Math.max(0, Math.min(1, (.8 - s.drive) / .25)) : 0; return (Math.max(0, Math.min(1, (2.5 - x) / 2)) + Math.max(0, .62 - x) * 14) * (1 - .4 * four); };
const SLIDE = [[0, 0], [.4, .6], [.55, .75]];      // in a drift, for help none, some, full: how far it leans on the steering, how much throttle it takes away when the car runs wide
const HILL = { hold: [0, .5, .5], ease: [.2, .42, .42], soft: 11 };
const AGREE = .7;       // how much of the rest goes to the road as long as the key is held the same way
const EASY = .8;             // how fast a car goes on after the finish, of what it could
const LEARNED = new Map();   // what the autopilot has found out in practice, for as long as the page is open: only the numbers (Coach.write), never the coach itself
const RIDE = [0, .5, .7];      // how much of a motorcycle's leaning is done for the rider: help none, some, full
const GRIPS = { club: .9, pro: .955, ace: 1.0 }, STAGE = { club: 1.2, pro: 1.1, ace: 1.035 };   // on a stage: rivals' time against the ideal one

// A motorcycle with a controller: how softly the stick arrives (1/s, twice over), the fastest it leans (rad/s), how far ahead the help looks (s), how much it leaves the rider the line
// chosen, how far it goes along (m), and how much more it does once the stick is let go. Looking further ahead is what keeps the bike from swinging like a pendulum.
const FIRM = [.2, 1.5, .5];      // a car that corners very hard, a Formula 1 car most of all, is too quick for keys: there some help is as firm as it was, by so much more, from this grip on (Car.lively), over so much
const HOLD = [0, .95, .6];      // with keys: how much of the way beside the line stays as the player has chosen it. Some help goes along with that, full help brings back to the line
const CALM = { soft: 14, most: 2.4, far: .6, lane: .85, shift: 2, free: .8 };
export class Race {
  // specs: one car, or a list: the player's first, rivals are dealt from the whole list. mode 'race' | 'trial' (against the clock and your ghost) | 'free'; on a rally stage (track.open) you drive alone and a race is a comparison of times; level club | pro | ace | none; aids 2 full, 1 some, 0 none, 3 none but ABS and traction control (Car.holds); slot = the player's place on the grid
  // turf: what grass and gravel do to a player's car (it is slowed down) or motorcycle (it is upset as well): off | mild | mid | hard (physics.js)
  // law: the physics as the player set it, in clicks (laws.js); for every car but motorcycles
  // four: every car on four wheels, each with its own load and grip (wheels.js), instead of two axles; not motorcycles. full: wheels, engine and springs that move by themselves on top (rig.js), in the simulation only. plus: full, and tyres that get warm (heat.js)
  // own: every car with its own power, weight and grip (real.js) instead of equal ones, the grid in the order of their pace
  // form: the rivals' order of the day in a championship, from the strongest down (season.js); a team keeps its car
  // drift: how far the players' cars may hang their tail out: off | some | much | wild (physics.js)
  //        In a rally car it counts for the computer drivers as well: the autopilot and the rivals hang the tail out too (Driver.hang), except on public roads with their rules
  // mode 'timed': practice or qualifying, everybody against the clock for `span` seconds; whoever is not in `only` (names, weekend.js) stays in the garage
  // grid: the names from pole position back; held: a race stopped earlier (hold), which goes on from there
  // pits: tyres wear and fuel weighs something: off | worn (without a stop, also against the clock) | stops for tyres | for tyres and fuel (pits.js); tyre: what the players start on, or auto
  // second: { spec, team, auto, aids, setup, ghost } puts a second player on the road; weather: see weather.js
  // traffic: other people on a public road (track.data.traffic) or on a lap through a town, there not in a race: off | light | normal | heavy (traffic.js), or 'none': a town with nobody about, where the autopilot can still keep to its lane ('off' there is a closed circuit)
  constructor(track, specs, { mode = 'race', laps = 3, rivals = 11, level = 'pro', aids = 2, auto = true, team = 0, slot = null, demo = false, damage = 'off', setup = null, ghost = null, second = null, contact = false, weather = 'dry', arcade = false, four = false, full: whole = false, plus = false, ride = null, law: clicks = null, rules = 'law', path = 'lane', turf = 'off', drift = 'off', own: ownFigures = false, form = null, span = 0, only = null, grid = null, held = null, pits = 'off', tyre = 'auto', traffic = 'off', mix = 'mixed', riders = 'up', air = 'auto', light = 'day', rng = Math.random } = {}) {
    const full = whole || plus; specs = [specs].flat(); if (ownFigures) { const own = (s) => thin(real(s), track.id); specs = specs.map(own); if (second) second = { ...second, spec: own(second.spec) }; } if (arcade) { specs = specs.map(easy); if (second) second = { ...second, spec: easy(second.spec) }; } else if (ride ? ride !== 'axles' : full) { const own = (s) => (s.bike ? ridden(s) : s); specs = specs.map(own); if (second) second = { ...second, spec: own(second.spec) }; } const law = lawOf(clicks, four || full, arcade), plain = under(specs[0], law); if (setup) specs[0] = tune(specs[0], setup, track.id); specs = specs.map((s) => under(s, law)); const spec = specs[0], sky = (this.sky = new Weather(weather, track.made, track.data.surface, rng)), made = sky.made; this.blends = [];
    const seats = [{ spec, team, auto, aids, ghost }]; if (second) { const own = second.setup ? under(tune(second.spec, second.setup, track.id), law) : under(second.spec, law); seats.push({ aids, auto, ...second, spec: own }); }
    const prof = new Map([...new Set([...specs, plain, ...seats.map((s) => s.spec)])].map((q) => [q, this.speeds(track, q, .965)]));
    Object.assign(this, { span, track, spec, mode, laps, aids, time: 0, phase: 'grid', lights: 0, clock: 0, events: [], acc: 0, demo, damage, turf, drift }); this.profile = prof.get(spec); this.narrow = Math.min(1, Math.max(0, 5.5 - track.hw)); this.lightsOut = 5.4 + rng() * 1.6; if (typeof span === 'function') this.span = mode === 'timed' ? span(this.profile.time) : 0;
    const empty = traffic === 'none' && !track.open && inTown(track.id) && (mode === 'free' || mode === 'trial'); if (traffic === 'none') traffic = 'off';
    const town = !track.open && inTown(track.id) && traffic !== 'off' && (mode === 'free' || mode === 'trial'), mine = (i, o) => (town ? -LANE : o); const stage = (this.stage = track.open), timed = mode === 'timed' && !stage, pack = timed || mode === 'race' && !stage, P = seats.length; if (stage) this.lightsOut = 3.4; this.clocked = P > 1 && (stage || mode === 'trial'); this.apart = this.clocked && !contact;       // against the clock two players drive through each other, unless they want contact
    if (level === 'none') { rivals = 0; level = 'pro'; } const count = pack ? Math.max(P, rivals + 1) : P, rivalsOf = specs.map((q, i) => (i || !setup ? q : plain)), field = Array.from({ length: count - P }, (_, k) => rivalsOf[(k + 1) % specs.length]), pace = (q) => prof.get(q).time, shuffled = (list) => { const n = list.length, q = form.filter((k) => k < n); return q.map((k) => list[k]).concat(list.filter((_, k) => !q.includes(k))); }, uneven = ownFigures && new Set(field.map(pace)).size > 1; if (uneven) field.sort((p, q) => pace(p) - pace(q)); if (form) field.splice(0, field.length, ...shuffled(field));      // car and team stay together
    const first = pack ? Math.min(count - P, slot ?? (uneven ? field.filter((q) => pace(q) < pace(spec) - .01).length : Math.floor(count * .66))) : 0, free = [...Array(12).keys()].filter((t) => !seats.some((s) => s.team === t)), others = form ? shuffled(free.slice(0, pack ? count - P : rivals)) : free;
    this.entries = [];
    for (let p = 0, k = 0; p < count; p++) {
      const seat = p - first, me = seat >= 0 && seat < P, own = me ? seats[seat] : null, tm = me ? own.team : others[k % others.length], sp = me ? own.spec : field[k], car = new Car(track, sp, me ? {} : { power: 1 - (level === 'club' ? .05 : level === 'pro' ? .015 : 0) }); car.made = made;
      const e = { car, team: tm, me, seat: me ? seat : -1, laps: [], best: Infinity, lapStart: 0, done: null, valid: true, pos: p + 1, driver: null };
      if (me) Object.assign(e, { aids: own.aids === 3 ? 0 : own.aids, input: { steer: 0, throttle: 0, brake: 0, handbrake: 0, gear: 0 }, trace: [], rec: [], bestTrace: null, bestLap: null, splits: [], sector: 0, guide: this.speeds(track, sp, .93 - this.narrow * .035 - (track.made.bite < 1 ? .07 : 0)) });
      if (!me || demo) e.driver = new Driver(car, prof.get(sp), GRIPS[level] * (1 - (me ? 0 : k / Math.max(1, count - 2)) * .035) * (1 + (rng() - .5) * (timed ? .014 : .006)), p); if (e.driver) this.lend(e.driver, car); if (!me) k++;
      car.arcade = arcade; car.four = (four || full) && !sp.bike; car.full = full && !arcade && !sp.bike; car.rule(law); car.sky = sky; car.fragile = DAMAGE[damage] ?? 0; car.auto = me ? own.auto : true; car.aids = me ? e.aids : 2; car.abs = me && own.aids === 3; const side = P > 1 && !pack ? (seat ? -1 : 1) * Math.min(1.7, track.hw - 1.6) : town ? -LANE : 0;
      if (timed) { const s = ((.06 + p / count) % 1) * track.length, i = track.at(Math.round(s / track.ds)); car.place(s, track.line[i], Math.min(45, prof.get(sp).v[i] * (sp.bike ? .5 : .8))); e.pos = p + 1; }
      else if (stage) car.place(track.start - spec.half[0] - 1 - (contact && seat && 2 * Math.abs(side) < seats[0].spec.half[1] + sp.half[1] + .3 ? 6 : 0), track.data.traffic ? track.line[0] : side); else if (mode === 'free') car.place(-12, side); else if (mode === 'race') car.place(-9 - p * 8, (p % 2 ? -1 : 1) * Math.min(2.6, track.hw - 1.9)); else { let b = 260; while (b < 1100 && track.lkap.slice(track.n - Math.round(b / track.ds), track.n - Math.round((b - 75) / track.ds)).some((k) => Math.abs(k) > 1 / 260)) b += 15; car.place(-(b < 1100 ? b : 260), side, 25); if (!side || town && P < 2) { const i = car.i, o = mine(i, track.line[i]); car.place(-(b < 1100 ? b : 260), o, 25); car.th = Math.atan2(track.lz[track.at(i + 2)] - track.lz[track.at(i - 2)], track.lx[track.at(i + 2)] - track.lx[track.at(i - 2)]); if (sp.bike) { car.bank = Math.atan(track.lkap[i] * 625 / 9.81); car.r = 25 * track.lkap[i]; } } }   // a rolling start, on a straight bit of road, along the racing line
      car.lap = 0; car.dist = car.s > track.length / 2 ? car.s - track.length : car.s; this.entries.push(e);
    }
    if (only) this.entries = this.entries.filter((e) => e.me || only.includes(nameOf(e))); if (only) for (const e of this.entries) e.spare = !only.includes(nameOf(e));
    if (timed) for (const e of this.entries) { e.car.dist = e.car.s - track.length; e.car.lap = 0; }
    if (grid && pack && !timed) { const at = (e) => { const k = grid.indexOf(nameOf(e)); return k < 0 ? 99 : k; }; this.entries.sort((a, b) => at(a) - at(b)); this.entries.forEach((e, p) => { e.pos = p + 1; e.car.place(-9 - p * 8, (p % 2 ? -1 : 1) * Math.min(2.6, track.hw - 1.9)); e.car.lap = 0; e.car.dist = e.car.s - track.length; }); }
    this.players = this.entries.filter((e) => e.me).sort((a, b) => a.seat - b.seat); this.player = this.players[0]; this.guide = this.player.guide; if (mode === 'free' || timed || mode === 'trial' && !stage) { this.phase = 'race'; this.lights = 0; }
    seats.forEach((s, k) => { if (s.ghost) this.setGhost(s.ghost, this.players[k]); });
    this.marks = [1 / 3, 2 / 3].map((f) => Math.round(track.n * f));                  // where a lap's first two sectors end
    if (stage) {                                                   // split times, and those of the rivals, who have driven already
      const { start, finish } = track.data; this.marks = [.25, .5, .75, 1].map((f) => Math.round(start + (finish - start) * f));
      this.field = mode === 'race' ? others.slice(0, rivals).map((t, k) => { const q = prof.get(rivalsOf[((form ? free.indexOf(t) : k) + 1) % specs.length]), own = STAGE[level] * (1 + k / Math.max(1, rivals - 1) * .055 + (rng() - .5) * .012); let sum = 0, last = 0; return { team: t, times: this.marks.map((m) => { const c = m >= track.n - 1 ? q.time : Math.min(q.time, q.cum[m]); sum += (c - last) * own * (1 + (rng() - .5) * .03); last = c; return sum; }) }; }) : [];
    }
    this.lapTime = this.profile.time; this.pits = this.wear = null; if (pits === 'worn' && !stage && !timed && mode !== 'free') this.wear = new Wear(this); else if (pits !== 'off' && pack && !timed && mode === 'race') { this.sky.slow(Math.min(12, Math.max(1, laps * this.lapTime / 300))); this.wear = this.pits = new Pits(this, pits, tyre, rng); }
    const airs = (c) => (c.spec.moto ? (ride ? ride === 'plus' : plus) : c.full && plus); this.air = !arcade && this.entries.some((e) => airs(e.car)) ? new Air(air, light, mode === 'trial', weather === 'dry') : null; if (this.air) { this.air.update(sky.wet); const dirt = new Map(); for (const { car } of this.entries) if (airs(car)) { const q = car.spec; if (!dirt.has(q)) dirt.set(q, track.net || q.bike ? null : fouled(track, q, .965)); car.sphere = this.air; car.dirt = dirt.get(q); car.cell = cellFor(q, mode === 'race' ? .8 : .6); } }
    if (this.air) for (const { car } of this.entries) if (airs(car)) warmUp(car, mode === 'race' && !stage ? null : timed ? .7 : mode === 'trial' && !stage ? .55 : .35);      // from the warm-up lap, from the lap before, or as they come out of the garage
    this.town = town; this.traffic = traffic !== 'off' && (track.data.traffic || town) ? new Traffic(track, traffic, rng, { mix, riders }) : null; this.empty = empty; this.road = this.traffic ?? (track.data.traffic || empty ? new Traffic(track, 'none', rng) : null); this.rules = rules; this.path = path;
    if (held) this.resume(held); this.blend(); this.order();
  }
  // the first player's own things
  get input() { return this.player.input; } get splits() { return this.player.splits; } get ghost() { return this.player.bestLap; } get bestTrace() { return this.player.bestTrace; } get timing() { return this.timed(this.player); }
  // How fast a car can take the road, on a dry one and on a soaked one; v is what holds at the moment.
  // what the autopilot minds: 'law', 'fast' or 'free' (traffic.js), also while it drives
  limits(rules) { this.rules = rules; for (const e of this.players) e.pilot?.obey?.(rules); }
  // where it drives there: 'lane', on the right as everybody does, or 'ideal', along the ideal line (ideal.js) as long as nobody is about; also while it drives
  // In a town with nobody about the ideal line is a racing lap, as on a circuit.
  get minds() { return !!this.road && !(this.empty && this.path === 'ideal'); }
  paths(path) { if (path === this.path) return; this.path = path; if (this.empty) { for (const e of this.players) if (e.pilot && !e.done && !e.out) { this.autopilot(false, e); this.autopilot(true, e); } return; } for (const e of this.players) if (e.pilot?.lead && !e.done) e.pilot.lead(this.lines(e)); }
  lines(e) { if (this.path !== 'ideal' || !this.minds) return null; const L = (this.road.lines ??= lines(this.road)), s = e.car.spec; return (e.both ??= { all: { line: L.all.line, pace: this.speeds(L.all, s, 1) }, own: { line: L.own.line, pace: this.speeds(L.own, s, 1) } }); }
  // The line on the road for this player: where the autopilot drives, or would drive, with this setting. null: the track's own line, as on circuits, stages and in a
  // town with nobody about on the ideal line. Otherwise (j) => [place across the road, speed]; on the ideal line it goes back into the lane before somebody comes.
  drawn(e) {
    const t = this.track, T = this.road, c = e.car; if (!T || this.empty && this.path === 'ideal') return null; const S = (e.sight ??= {}), wet = this.sky.wet, to = Math.cos(c.th - t.th[c.i]) * c.u; if (Math.abs(to) > 3) e.back = to < 0;
    const line = (k, on) => (S[k] ??= { line: on.line, pace: this.speeds(on, c.spec, .93 - this.narrow * .035) }), v = (q, j) => q.pace.dry[j] + (q.pace.wet[j] - q.pace.dry[j]) * wet;
    const own = this.path === 'ideal' && !e.back ? null : line('lane', (T.keeps ??= along(t, Float64Array.from({ length: t.n }, (_, i) => T.mine(i))))); if (own) return e.back ? (j) => [T.lane(j, -1), v(own, j)] : (j) => [own.line[j], v(own, j)];
    const L = (T.lines ??= lines(T)), a = line('all', L.all), o = line('own', L.own); let q = e.pilot; if (!q?.both) { q = e.scout; if (!q) { q = e.scout = new Chauffeur(c, T, a.pace, 'free'); q.lead({ all: a, own: o }); } }
    return (j) => [o.line[j] + q.open * (a.line[j] - o.line[j]), v(o, j) + q.open * (v(a, j) - v(o, j))];
  }
  speeds(track, spec, grip) {
    const p = track.profile(spec, grip); p.dry = p.v; p.wet = p.v; if (!this.sky.any) return p; const q = track.profile(spec, grip * this.sky.loss[0]), w = this.sky.mean; p.wet = q.v; p.v = p.dry.map((d, i) => d + (q.v[i] - d) * this.sky.wet);      // as wet as it is now, whenever somebody asks
    p.time += (q.time - p.time) * w; p.cum = p.cum.map((c, i) => c + (q.cum[i] - c) * w); this.blends.push(p); return p;
  }
  blend() { const w = this.sky.wet; if (w === this.at) return; this.at = w; for (const { v, dry, wet } of this.blends) for (let i = 0; i < v.length; i++) v[i] = dry[i] + (wet[i] - dry[i]) * w;
    for (const e of this.players ?? []) if (e.pilot?.renew && Math.abs(w - (e.pilot.soaked ?? w)) > .12) e.pilot.renew(w); }      // on public roads it works out its speeds from these: again when the road has become wetter or drier
  // A ghost is a lap you drove: its time and ten places a second, [x, z, heading] in cm and thousandths.
  // The autopilot: takes over a player's own car, along the ideal line and close to what the tyres can do, and hands it back.
  // A lap it had a hand in never becomes anyone's best (e.piloted).
  autopilot(on, e = this.player) {
    if (!e?.me || !!e.pilot === on || e.done || on && e.out) return !!e?.pilot; const c = e.car;
    if (on && this.minds) { e.pace ??= this.speeds(this.track, c.spec, 1); e.pilot = new Chauffeur(c, this.road, e.pace, this.rules); if (this.path === 'ideal') { const p = e.pilot, w = e.scout; p.lead(this.lines(e)); if (w) { p.open = w.open; p.wide = w.wide; p.quiet = w.quiet; if (p.wide) p.v = p.me.pace = p.fast; } } e.pilot.soaked = this.sky.wet; e.pilot.wait(); e.own = { auto: c.auto, aids: c.aids }; c.auto = true; c.aids = 2; c.sure = false; e.piloted = true; }
    else if (on) { e.pace ??= this.speeds(this.track, e.light ?? c.spec, 1); if (!e.coach) { const own = e.light ? Object.assign(Object.create(c), { spec: e.light }) : c, key = JSON.stringify([this.track.data.id ?? this.track.data.name, this.track.length, c.spec.id, !!c.spec.real, c.spec.tu ?? 0, c.spec.clA, c.spec.cdA, c.spec.vmax, c.arcade, c.four, c.full || !!c.spec.moto, c.law.code ?? '', this.sky.kind, this.tail(c)]); const all = (this.coaches ??= new Map()), book = LEARNED.get(key) ?? {}; LEARNED.set(key, book); e.coach = all.get(key) ?? (this.sky.kind === 'change' ? Coach.careful(this.track, own, { ...e.pace, v: e.pace.dry }, this.tail(c)) : new Coach(this.track, own, e.pace, { tail: this.tail(c), from: this.track.open ? .9 : 1, book })); all.set(key, e.coach); }
      e.pilot = new Driver(c, e.pace, 1); e.pilot.keen = true; e.pilot.tail = this.tail(c); e.pilot.v = e.coach.speeds(e.coach.known()); e.knows = e.coach.best; e.pilot.wait(); e.pilot.hold = .4; e.own = { auto: c.auto, aids: c.aids }; c.auto = true; c.aids = 2; c.sure = false; e.piloted = true; }
    else { Object.assign(c, e.own); if (e.scout && e.pilot.both) { const { open, wide, quiet } = e.pilot; Object.assign(e.scout, { open, wide, quiet }); } e.pilot = null; c.swing = 0; e.over = e.along = e.nudge = 0; e.rider = e.guard = null; }
    return on;
  }
  // how far a computer driver hangs the tail of this car out, see TAIL
  tail(c) { return c.spec.rally && !this.track.data.traffic ? TAIL[this.drift] ?? 0 : 0; }
  // a rival does not practise: the further it slides, the slower it takes the bends
  lend(d, c) { d.whole ??= d.skill; d.tail = this.tail(c); d.skill = d.whole * (1 - .27 * d.tail ** 2); }
  // another level while they drive: the autopilot starts again with what it knows for that one
  drifts(level) { if (level === this.drift) return; this.drift = level; for (const e of this.entries) { if (e.driver) this.lend(e.driver, e.car); if (!e.me || !e.car.spec.rally || this.track.data.traffic) continue; e.coach = null; if (e.pilot && !e.done) { this.autopilot(false, e); this.autopilot(true, e); } } }
  // Past the finish the car drives on by itself, at an easy pace; at the end of a stage it steers itself to a stop. No lap counts any more.
  cool(e) {
    if (this.demo) { e.driver ??= new Driver(e.car, e.guide, .8, 1); return; } if (e.pilot || e.out) return; const c = e.car;
    e.own = { auto: c.auto, aids: c.aids }; c.auto = true; c.aids = 2; c.sure = false; e.pilot = new Driver(c, e.guide, EASY, 1); e.pilot.wait(); e.pilot.hold = .4;
  }
  // Somewhere else along the road, for a drive and on autopilot. No best time comes of it. With the autopilot it goes on at the speed that suits the place.
  jump(e, s, u = null) {
    const c = e.car, t = this.track, i = t.at(Math.round(s / t.ds)), v = u ?? (!e.pilot ? 0 : Math.min(28, .85 * (e.pilot.me?.pace ?? e.pace.v)[i])); c.place(s, this.town || this.empty && e.pilot && this.minds ? -LANE : t.line[i], v); e.piloted = true;
    if (this.stage) e.splits = this.marks.slice(0, 3).filter((m) => i >= m).map(() => null); else { e.valid = false; e.trace = []; e.rec = []; e.sector = this.marks.filter((m) => i >= m).length; }
    if (e.pilot) { e.pilot.wait(); e.pilot.k = 0; e.pilot.stuck = 0; } if (this.traffic) { this.traffic.list = []; this.traffic.tick = 0; }
  }
  // free driving to the end of a road: a drive, or the autopilot, stops there like after a timed run instead of going on to where the road ends
  arrive(e) { e.done = this.time || .001; this.cool(e); this.emit('finish', { seat: e.seat, pos: 1, time: e.done, there: true }); }
  // The autopilot practises while it drives: call this every frame with the time there is for it, in milliseconds. What it
  // has learned is used from the next stretch on where the throttle is open, never in the middle of a bend.
  practise(ms) {
    const now = () => performance.now(), end = now() + ms; for (const e of this.players) { if (!e.pilot || e.done || !e.coach) continue; const k = e.coach; while (!k.done && now() < end) k.work(24);
      if (k.best !== e.knows && e.pilot.input.throttle > .95 && Math.abs(e.car.ay) < 4) { e.knows = k.best; e.pilot.v = k.speeds(k.known()); } }
  }
  setGhost(g, e = this.player) { e.bestLap = g; const T = (e.bestTrace = []); this.wayOf(e).forEach((i, k) => { T[i] ??= k / 10; }); }
  // where on the road each place of the ghost's lap is, worked out once from its first to its last: looked for only near the last one, a ghost that jumps (fast forward, *Go to*) would lose the road and drive at the height of another part of it
  wayOf(e) { if (e.way?.lap === e.bestLap) return e.way.W; const P = e.bestLap.p, W = []; let i = -1; for (let k = 0; k < P.length; k += 3) { const x = P[k] / 100, z = P[k + 1] / 100; let l = this.track.locate(x, z, i); if (i >= 0 && Math.abs(l.off) > 40) l = this.track.locate(x, z); W.push(i = l.i); } e.way = { lap: e.bestLap, W }; return W; }
  ghostAt(time, e = this.player) {
    const P = e.bestLap?.p; if (!P || time < 0) return null; const f = time * 10, k = Math.floor(f), t = f - k; if ((k + 1) * 3 >= P.length) return null; const a = k * 3, b = a + 3;
    const q = { i: this.wayOf(e)[k], x: (P[a] * (1 - t) + P[b] * t) / 100, z: (P[a + 1] * (1 - t) + P[b + 1] * t) / 100, th: P[a + 2] / 1000 + wrapAngle((P[b + 2] - P[a + 2]) / 1000) * t, u: Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1]) / 10 }; q.bank = this.leaning(P, f, q); return q;
  }
  // How far a motorcycle leans there (rad, to the right): only places and directions are kept, so it is worked out from how fast it turns, a quarter of a second
  // before to a quarter after, less what a banked bend does by itself (help in physics.js). Upright where the lap jumps, set back onto the road
  leaning(P, f, q) {
    const n = P.length / 3 - 1, at = (x) => { const k = Math.min(n - 1, Math.floor(x)), h = P[k * 3 + 2]; return h + wrapAngle((P[k * 3 + 5] - h) / 1000) * 1000 * (x - k); }, a = Math.max(0, f - 2.5), b = Math.min(n, f + 2.5); if (b - a < 1) return 0;
    const turn = wrapAngle((at(b) - at(a)) / 1000) / (b - a) * 10; if (Math.abs(turn) > 3 || q.u > 150) return 0; let own = 0;
    if (this.track.banked) { const l = this.track.locate(q.x, q.z, q.i), most = q.u * q.u * Math.abs(this.track.lkap[l.i]); own = clamp(Math.sin(Math.atan(this.track.across(l.i, l.off, l.along))) * G * clamp((q.u - 1) / 4, 0, 1), -most, most); }
    return clamp(Math.atan((turn * q.u - own) / G), -1.02, 1.02);
  }
  timed(e) { return this.phase === 'race' && this.mode !== 'free' && !e.done && !e.out && (this.stage || this.mode === 'race' || !!e.running); }
  // when the best lap passed sample i, from the places known before and after it
  bestAt(e, i) { const T = e.bestTrace; if (!T) return null; let a = i, b = i; while (a >= 0 && i - a < 60 && T[a] === undefined) a--; while (b < this.track.n && b - i < 60 && T[b] === undefined) b++; if (T[a] === undefined || T[b] === undefined) return null; return a === b ? T[a] : T[a] + (T[b] - T[a]) * (i - a) / (b - a); }
  // Repairs. In a race the car stands at the side for a while, and others pass through it; on a hot lap it is instant.
  repair(e = this.player, wait = 25) { const c = e.car; if (e.out || e.done || e.stop) return false; c.mend(); if (this.mode === 'race') { c.place(c.s, -(this.track.hw - 1.2), 0); e.hold = wait; e.ghost = true; } return true; }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  update(dt) { this.acc = Math.min(this.acc + dt, .1); while (this.acc >= DT) { this.acc -= DT; this.step(); } }
  // The physics moves in fixed steps, the screen has its own rhythm: for the picture every car is moved on by what is left
  // over (ahead), and put back afterwards (back). Without this, cars twitch even when every frame is on time.
  ahead() {
    const s = this.acc; for (const { car: c, stop } of this.entries) { const co = Math.cos(c.th), si = Math.sin(c.th), t = this.track, i = c.i; c.kept = [c.x, c.z, c.th, c.along, c.off]; c.x += (c.u * co - c.v * si) * s; c.z += (c.u * si + c.v * co) * s; c.th += c.r * s; c.along = stop ? c.along + c.u * s : t.past(i, c.x, c.z); c.off = (c.x - t.x[i]) * t.nx[i] + (c.z - t.z[i]) * t.nz[i]; }
  }
  back() { for (const { car: c } of this.entries) [c.x, c.z, c.th, c.along, c.off] = c.kept; }
  step() {
    this.clock += DT; const cars = this.entries.filter((e) => !e.gone && !e.ghost).map((e) => e.car), t = this.track, tick = (this.tick = (this.tick || 0) + 1);
    if (tick % 60 === 0 && this.sky.any) { const news = this.sky.update(.25); if (news) this.emit('weather', { to: news }); this.blend(); } if (this.air && tick % 60 === 0 && this.sky.any) this.air.update(this.sky.wet);
    if (this.air && tick % 8 === 0) { if (!this.clocked) wakes(cars, t.length); for (const e of this.entries) if (e.car.cell && (!e.me || e.pilot || this.demo) && !e.gone && this.phase !== 'grid' && !this.clocked) duel(e.car, cars, t.length); }
    if (this.phase === 'grid') {
      const l = Math.min(5, Math.max(0, Math.floor(this.clock - .4))); if (l !== this.lights) { this.lights = l; this.emit('light', { n: l }); }
      if (this.clock > this.lightsOut) { this.phase = 'race'; this.lights = 0; this.emit('go'); }
    } else this.time += DT;
    const go = this.phase !== 'grid';
    for (const e of this.entries) {
      const c = e.car; let inp = e.input; c.most = undefined; if (e.gone) continue; if (c.out && !e.out && !e.done) { e.out = this.time || .001; if (e.me) this.emit('out', { seat: e.seat }); }
      if (this.pits && go) { if (e.stop) { if (this.pits.move(e, DT)) this.line(e); if (e.me) e.input.gear = 0; continue; } this.pits.watch(e, DT, !e.me || this.demo || !!e.pilot); if (e.stop) continue; } else if (this.wear && go) this.wear.run(e, DT);
      if (e.driver && (!e.me || this.demo || e.done)) { e.car.auto = true; if (tick % 4 === e.driver.seed % 4) e.driver.think(DT * 4, this.apart ? [c] : cars, this.time); inp = e.driver.input; if (!go || e.hold > 0 || this.stage && e.done) e.driver.wait(); if (e.done) { inp.throttle = Math.min(inp.throttle, .5); } }
      else if (e.pilot) { if (tick % 2 === 0) { e.pilot.skill = (e.done ? EASY : 1) - Math.min(.06, Math.abs(e.pilot.lane) * .025); e.pilot.think(DT * 2, this.apart ? [c] : cars, this.time); } inp = e.pilot.input; if (!go || e.hold > 0 || this.stage && e.done) e.pilot.wait(); if (e.done) inp.throttle = Math.min(inp.throttle, .6); }
      else if (e.me && go && t.open && !c.spec.bike) inp = this.hill(e, inp);
      if (e.me && !e.pilot && !(e.driver && (this.demo || e.done)) && e.aids && go) { if (c.spec.bike && inp.pad) inp = this.calm(e, inp); if (c.spec.bike || !t.open && (inp.keyed || c.lively() > 1.08 || base(c)) || (e.keen > 0 || base(c)) && c.made.bite >= 1) inp = this.ride(e, inp); if (e.aids === 2) inp = this.help(e, inp); if (c.sliding) inp = this.slide(e, inp); else if (!c.spec.bike && c.made.bite >= 1) inp = this.tuck(e, inp); }
      if (e.out) { inp = { ...inp, throttle: 0, brake: .35, handbrake: 0 }; if (!e.me && Math.abs(c.u) < 1 && (e.rest = (e.rest ?? 0) + DT) > 5) e.gone = true; }
      const rev = e.me && !e.pilot && !(e.driver && (this.demo || e.done)) && !e.out ? e.input.throttle : undefined;      // standing with the clutch in: the pedal only turns the engine
      if (e.hold > 0) { inp = { ...inp, throttle: 0, brake: 1, steer: 0, hold: true, rev }; if ((e.hold -= DT) <= 0) this.emit('mended', { seat: e.seat }); } else if (e.ghost && !cars.some((o) => o !== c && Math.hypot(o.x - c.x, o.z - c.z) < 9)) e.ghost = false;
      if (this.stage && e.done) inp = { ...inp, throttle: 0, brake: Math.abs(c.u) < .5 ? 1 : .45, hold: true };
      if (e.halt) { if (e.pilot || e.input.throttle > .1) e.halt = false; else inp = { ...inp, throttle: 0, brake: Math.abs(c.u) < .5 ? 1 : .4, hold: true }; }
      if (!go) inp = { ...inp, throttle: 0, brake: 1, steer: 0, hold: true, rev };
      if (tick % 8 === 0) { c.tow = 0; if (!this.clocked) for (const o of cars) if (o !== c) { let d = o.s - c.s; if (d < -t.length / 2) d += t.length; if (d > 3 && d < 45 && Math.abs(o.off - c.off) < 1.8) c.tow = Math.max(c.tow, 1 - d / 45); } }
      if (!c.spec.bike) c.keen = e.me && !e.driver && !e.pilot && c.made.bite >= 1 ? 1 + (c.arcade ? PLOUGH.bite * meek(c) : 0) : 1;
      if (!c.spec.bike) { const w = e.me && !e.driver && !e.pilot ? blunt(c) : 0; c.point = NOSE.turn[c.arcade ? 1 : 0] * w * (c.made.bite < 1 ? NOSE.loose : 1) * (t.open ? 1 - .5 * (e.keen ?? 0) : 1); }
      if (!c.spec.bike) c.neutral = e.me && !e.driver && !e.pilot ? c.spec.neutral ?? 0 : 0;
      if (!c.spec.bike) { const own = e.me && !e.driver && !e.pilot; c.drift = own ? DRIFT[this.drift] : undefined; c.soil = own ? SOIL[this.turf] : undefined; }
      if (c.spec.bike) { c.turf = e.me && !e.driver && !e.pilot ? TURF[this.turf] : null; if (c.turf && c.soft && e.aids) inp = this.ease(e, inp); }
      c.crossed = 0; c.step(DT, inp); if (c.rolled) { c.rolled = false; if (e.me) this.emit('rolled', { seat: e.seat }); } if (e.me && e.input.gear && inp !== e.input) e.input.gear = 0;
      // off the track: the lap does not count. In a time trial there is no lap before the start line
      if (e.me && go && Math.abs(c.off) > t.hw + 1.4 + c.spec.half[1] && !t.street && !t.open && this.timed(e) && e.valid) { e.valid = false; this.emit('cut', { seat: e.seat }); }
      if (c.crossed > 0) this.line(e);
      if (this.stage && e.me && go) {
        if (this.mode === 'free' && !e.done && !e.out && c.s >= t.finish && c.s < t.finish + 40 && c.u * Math.cos(c.th - t.th[c.i]) > 0 && (this.road || e.pilot)) this.arrive(e);
        // however fast it came: it stands before the road ends
        if (e.done && c.u > 1) { const need = c.u * c.u / (2 * Math.max(2, t.length - 16 - c.s)); if (need > 6) c.u = Math.max(0, c.u - need * DT); }
      }
    }
    if (this.empty) this.road.me = this.player.car.s;
    if (tick % 2 === 0 && this.path === 'ideal') for (const e of this.players) if (e.scout && !e.pilot?.both) e.scout.watch(DT * 2, this.apart ? [e.car] : cars);
    if (this.traffic && go) { this.traffic.step(DT, this.players.map((e) => e.car)); for (const e of this.players) if (e.car.bumped) { this.emit('bump', { v: e.car.bumped, seat: e.seat }); e.car.bumped = 0; } }
    if (!this.apart) for (let a = 0; a < cars.length; a++) for (let b = a + 1; b < cars.length; b++) { const h = collide(cars[a], cars[b]); if (h > 1) for (const e of this.players) if (cars[a] === e.car || cars[b] === e.car) this.emit('bump', { v: h, seat: e.seat }); }
    for (const e of this.players) if (this.timed(e)) this.clockIt(e);
    if (tick % 48 === 0) this.order();
  }
  // a player against the clock: the trace for the ghost, the sectors of a lap, the splits of a stage
  clockIt(e) {
    const p = e.car, at = this.time - e.lapStart, { seat } = e; if ((this.film || !this.track.data.traffic) && e.rec.length / 30 <= at) { e.trace[p.i] = at; e.rec.push(Math.round(p.x * 100), Math.round(p.z * 100), Math.round(p.th * 1000)); }
    if (!this.stage) { if (p.i >= this.marks[e.sector] && p.i < this.marks[e.sector] + 40) { const was = this.bestAt(e, this.marks[e.sector]); this.emit('sector', { seat, k: e.sector, time: at, gap: was === null ? null : at - was }); e.sector++; } return; }
    if (p.i < this.marks[e.splits.length]) return; e.splits.push(this.time); const k = e.splits.length - 1, end = k === 3; if (end) { e.done = this.time; e.laps.push(this.time); e.best = this.time; this.cool(e); } this.order();
    this.emit('split', { seat, k, time: this.time, pos: e.pos, gap: e.table.length > 1 ? this.time - ((e.table[0].seat === seat ? e.table[1] : e.table[0]).time ?? this.time) : null }); if (end) { this.emit('lap', { seat, time: this.time, best: !e.piloted, auto: !!e.piloted, valid: true, n: 1, ghost: this.track.data.traffic ? null : { t: this.time, p: e.rec } }); this.emit('finish', { seat, pos: e.pos, time: this.time }); }
  }
  // A stick is at its end in a blink, a rider's body is not: with a controller and driving help the lean asked for starts and ends softly. The bike itself
  // answers at once: were it slow, the help would come too late and the bike would swing from side to side.
  calm(e, inp) { e.car.most = CALM.most; const w = CALM.soft * DT; e.sway ??= [0, 0]; e.sway[0] += (inp.steer - e.sway[0]) * w; e.sway[1] += (e.sway[0] - e.sway[1]) * w; e.free = (e.free ?? 1) + (1 - Math.min(1, Math.abs(e.sway[1]) * 3) - (e.free ?? 1)) * DT; return { ...inp, steer: e.sway[1] }; }
  // On a mountain road, see HILL. keen: how much of all that this car needs, none for an ordinary rally car.
  hill(e, inp) { const c = e.car, k = (e.keen = Math.max(0, Math.min(1, (c.lively() - 1.02) / .14))), x = inp.steer * (1 - HILL.ease[e.aids] * k * (1 - Math.abs(inp.steer))); e.lag = (e.lag ?? 0) + (x - (e.lag ?? 0)) * Math.min(1, DT * HILL.soft / Math.max(.05, k)); return { ...inp, steer: e.lag }; }
  // Help for whoever rides a motorcycle, or drives a car with keys: the bike leans into the bends of the road partly by itself, and out of one into the
  // next in time. The rider's steering counts for the rest: it says where on the road to go.
  // It leads along the line that is drawn on the road (Race.drawn): beside another one it would steer against whoever follows that.
  way(e, d) { const f = this.drawn(e); d.way = f ? (j) => f(j)[0] : undefined; return f ? f(e.car.i)[0] : this.track.line[e.car.i]; }
  ride(e, inp) {
    const c = e.car, t = this.track, straight = Math.max(0, 1 - Math.abs(t.lkap[c.i]) * c.u * c.u * .3), share = t.open && !c.spec.bike ? Math.max(HILL.hold[e.aids] * e.keen, STICK[e.aids] * base(c)) : !inp.keyed ? (c.spec.bike ? RIDE[e.aids] : STICK[e.aids] * Math.max(base(c), Math.min(1, (c.lively() - 1.08) / .5))) : c.spec.bike ? KEYS_BIKE[e.aids] * (1 - .35 * straight) : KEYS[e.aids] + (e.aids === 1 ? FIRM[0] * Math.max(0, Math.min(1, (c.lively() - FIRM[1]) / FIRM[2])) : 0); const on = !(c.u < 6 || c.reverse || c.down > 0 || t.out(c.i, c.off) > 2 || Math.cos(c.th - t.th[c.i]) < .3); e.fade = Math.max(0, Math.min(1, (e.fade ?? 1) + (on ? 2 : -2.5) * DT)); if (c.down > 0 || c.reverse || !c.spec.bike && !on || !e.fade) { e.over = e.along = 0; return inp; }      // on a motorcycle the help comes and goes gradually: ending at once, it would throw the bike upright
    const soft = c.spec.bike && inp.pad, d = (e.rider ??= new Driver(c, e.guide, 1)); d.far = soft ? CALM.far : undefined; e.along ??= 0; d.lane = d.want = (c.off - this.way(e, d)) * (soft ? CALM.lane : inp.keyed ? HOLD[e.aids] : c.spec.bike ? .6 : .95) - (e.over ?? 0) * (soft ? CALM.shift : SHIFT) * Math.max(0, 1 - Math.abs(e.along) * 2); d.think(DT, [], 0);
    e.over = (e.over ?? 0) + (Math.max(-1, Math.min(1, inp.steer - e.along)) - (e.over ?? 0)) * DT * 4; e.along += (d.input.steer - e.along) * DT * 4;     // held against the bend: over there, then, and the help comes along
    const to = d.input.steer, same = inp.keyed && inp.steer * to > 0 ? Math.min(1, Math.abs(inp.steer) * 2.5) * Math.min(1, Math.abs(to) * 7) : 0;      // a key held the way the road goes means: along with the bend, not full lock
    return { ...inp, steer: inp.steer + (to - inp.steer) * (share + (1 - share) * (soft ? e.free * CALM.free : same * AGREE)) * (c.spec.bike ? e.fade : 1 - (c.sliding || 0)) };
  }
  // See PLOUGH.
  tuck(e, inp) { const c = e.car, over = Math.max(0, Math.min(1, (Math.abs(c.slipF) + (c.eased || 0) - c.peak * 1.05) / (c.peak * .6))) * meek(c) * (c.u > 8 && !c.reverse && Math.abs(inp.steer) > .5 ? 1 : 0); return over ? { ...inp, throttle: inp.throttle * (1 - over), brake: Math.max(inp.brake, over * PLOUGH.brake[e.aids]) } : inp; }
  // Help in a drift: where the car is going counts, not where it points. The steering leans towards the road ahead, the throttle eases while it runs wide.
  slide(e, inp) {
    const c = e.car, t = this.track, g = c.sliding, [lean, ease] = SLIDE[e.aids], j = t.at(c.i + Math.round((8 + c.u * .5) / t.ds)), way = c.th + Math.atan2(c.v, Math.max(5, c.u)); if (Math.cos(way - t.th[c.i]) < .2) return inp;
    const to = Math.max(-1, Math.min(1, wrapAngle(Math.atan2(t.lz[j] - c.z, t.lx[j] - c.x) - way) * 3.2)), out = c.off + c.u * Math.sin(wrapAngle(way - t.th[c.i])) * .7, wide = -Math.sign(t.lkap[t.at(c.i + Math.round(c.u * .2 / t.ds))]) * out, over = Math.max(0, Math.min(1, (wide / t.hw - .55) / .5));
    return { ...inp, steer: inp.steer + (to - inp.steer) * lean * g, throttle: inp.throttle * (1 - ease * g * over) };
  }
  // Full driving help: brakes for the bends (earlier when the car is wide or sliding), and near the edge of the road
  // leans the steering back towards the racing line. It never takes the brakes or most of the steering away.
  help(e, inp) {
    const c = e.car; c.sure = false; const t = this.track, u = c.u; if (u < 9 || c.reverse || Math.cos(c.th - t.th[c.i]) < 0) return inp; const out = { ...inp };
    const at = (sec) => e.guide.v[t.at(c.i + Math.round((4 + u * sec) / t.ds))], slide = Math.max(0, Math.abs(c.slipF) + (c.eased || 0) - .11 / c.made.bite) * 26 * (1 - (c.sliding || 0)), carried = t.open || t.tilt[c.i] ? 0 : Math.min(.18, Math.max(0, Math.sign(t.lkap[c.i]) * (c.off - t.line[c.i]) - 1.2) * .05) * Math.min(1, Math.abs(t.lkap[c.i]) * 120), wide = Math.max(carried, Math.min(.09, Math.max(0, Math.abs(c.off - t.line[c.i]) - 2 - t.rx[c.i]) * .012)), x = u - Math.min(at(.06), at(.13)) * c.fit * c.run * c.eager * (c.spec.bike && !t.open ? .95 : 1) * (1 - wide) + slide;
    c.sure = x > 2.5; if (x > 0) { out.throttle *= Math.max(0, 1 - x * .5); out.brake = Math.max(inp.brake, Math.min(1, x * .3)); }
    const drift = u * Math.sin(wrapAngle(c.th + Math.atan2(c.v, Math.max(5, u)) - t.heading(c.i, c.along))), from = t.hw * (.5 - this.narrow * .22), ahead = -drift * .55, soon = c.off + ahead; let edge = Math.min(1, Math.max(0, Math.max(Math.abs(t.mid(c.i, soon)), Math.abs(t.mid(c.i, c.off))) - from) / (t.hw - from));
    edge *= 1 - .7 * (c.sliding || 0); if (edge > 0) { this.way(e, (e.guard ??= new Driver(c, e.guide, 1))); e.guard.think(DT, [], 0); const d = e.guard.input.steer - inp.steer; edge *= Math.max(-1, Math.min(1, d)) * .75; }
    if (c.spec.bike) edge = e.nudge = (e.nudge ?? 0) + (edge - (e.nudge ?? 0)) * DT * 6; out.steer = inp.steer + edge;      // a motorcycle is leaned back from the edge, not thrown over
    return out;
  }
  // On the grass the help must not be what brings the bike down: beyond what the rider asks for, it leans and brakes only as far as the ground takes it.
  ease(e, inp) { const c = e.car, q = c.turf, own = e.input, most = q.lean * .6 / c.reach(c.u)[1], l = Math.max(Math.abs(own.steer), most), b = Math.max(own.brake, q.brake * .35); return { ...inp, steer: Math.max(-l, Math.min(l, inp.steer)), brake: Math.min(inp.brake, b) }; }
  line(e) {
    if (this.mode === 'free' || this.stage) return; if (this.mode === 'timed') return this.lapped(e); const c = e.car, fresh = () => { if (e.me) { e.trace = []; e.rec = []; e.sector = 0; } }; if (c.lap <= 1 && c.dist < this.track.length * .5) { if (this.mode === 'trial') { e.piloted = !!e.pilot; e.lapStart = this.time; e.valid = true; e.running = true; fresh(); } return; }
    if (e.done) return;
    const time = this.time - e.lapStart, was = e.me ? e.bestLap?.t ?? (e.best < Infinity ? e.best : null) : null; e.lapStart = this.time; e.laps.push(time); const auto = !!e.piloted, best = time < e.best && (e.valid || !e.me) && !auto; e.piloted = !!e.pilot; if (best) { e.best = time; if (e.me && time < (e.bestLap?.t ?? Infinity)) { e.bestTrace = e.trace.slice(); e.bestLap = { t: time, p: e.rec }; } }
    if (e.me) { this.emit('sector', { seat: e.seat, k: 2, time, gap: was === null ? null : time - was }); this.emit('lap', { seat: e.seat, time, best, auto, valid: e.valid, n: e.laps.length, ghost: best ? { t: time, p: e.rec } : null }); fresh(); } e.valid = true;
    if (this.mode === 'race' && e.laps.length >= this.laps || this.flag && this.mode === 'race') { e.done = this.time; this.flag ??= this.time; if (e.me) { this.order(); this.cool(e); this.emit('finish', { seat: e.seat, pos: e.pos }); } }
  }
  // over the line in practice or qualifying: the first time it only begins. After the time is up the lap begun still counts, and then it is over.
  lapped(e) {
    if (e.done) return; const c = e.car, up = this.time >= this.span, was = e.me ? e.bestLap?.t ?? null : null;
    if (e.running) { const time = this.time - e.lapStart, auto = !!e.piloted, best = e.valid && time < e.best; e.laps.push(time); if (best) { e.best = time; e.bestAuto = auto; if (e.me && !auto) { e.bestTrace = e.trace.slice(); e.bestLap = { t: time, p: e.rec }; } } this.order();
      if (e.me) { this.emit('sector', { seat: e.seat, k: 2, time, gap: was === null ? null : time - was }); this.emit('lap', { seat: e.seat, time, best: best && !e.spare, auto, valid: e.valid, n: e.laps.length, pos: e.pos, ghost: best && !auto ? { t: time, p: e.rec } : null }); } }
    if (e.me) { e.trace = []; e.rec = []; e.sector = 0; } e.piloted = !!e.pilot; e.lapStart = this.time; e.valid = true; e.running = true;
    if (up) { e.done = this.time; e.running = false; if (e.me) { this.cool(e); this.emit('finish', { seat: e.seat, pos: e.pos }); } }
  }
  order() {
    if (this.mode === 'timed') { this.table = [...this.entries].sort((a, b) => (a.spare ? 1 : 0) - (b.spare ? 1 : 0) || a.best - b.best || a.pos - b.pos); this.table.forEach((e, k) => { e.pos = k + 1; }); return; }
    if (this.stage) {                                              // everybody at the split each player passed last
      for (const me of this.players) { const k = me.splits.length - 1, T = (me.table = [...this.field.map((f) => ({ team: f.team, seat: -1, time: k < 0 ? null : f.times[k] })), ...this.players.map((q) => ({ team: q.team, me: true, seat: q.seat, time: k < 0 ? null : q.splits[k] ?? null, out: q.out }))]), late = (a) => (a.out ? 2 : a.time === null ? 1 : 0); if (k >= 0) T.sort((a, b) => late(a) - late(b) || a.time - b.time); T.forEach((e, i) => { e.pos = i + 1; }); me.pos = T.find((e) => e.seat === me.seat).pos; }
      this.table = this.player.table; return;
    }
    this.table = [...this.entries].sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || (a.done || b.done ? (b.laps.length - a.laps.length) * (a.done && b.done ? 1 : 0) || (a.done ?? 1e9) - (b.done ?? 1e9) || b.car.dist - a.car.dist : b.car.dist - a.car.dist));
    this.table.forEach((e, k) => { if (e.me && this.started && e.pos !== k + 1 && !e.done) this.emit('pos', { seat: e.seat, from: e.pos, to: k + 1 }); e.pos = k + 1; }); this.started = this.phase === 'race';
  }
  // ---- a race stopped for today: where everybody is and what they have done so far, small enough to be kept. Only on a circuit, after the start.
  hold() {
    if (this.track.data.traffic) { const e = this.player, c = e.car; return this.phase !== 'race' || e.done || e.out || c.s < 300 || c.s > this.track.finish - 30 ? null : { v: 1, trip: 1, at: this.track.corner(c.i), track: this.track.data.id, laps: 1, cars: [], time: this.time, s: c.s, left: Math.max(0, this.track.finish - c.s), splits: [...e.splits], auto: e.piloted ? 1 : 0, dmg: { ...c.dmg } }; }
    if (this.mode !== 'race' || this.stage || this.phase !== 'race') return null; const c2 = (v) => Math.round(v * 100) / 100, K = this.sky;
    return { v: 1, track: this.track.data.id, laps: this.laps, time: this.time, flag: this.flag ?? null, sky: { rain: K.rain, to: K.to, wet: K.wet, next: isFinite(K.next) ? K.next : null, time: K.time }, cars: this.entries.map((e) => { const c = e.car; return { who: nameOf(e), id: c.spec.id, s: c2(c.s), off: c2(c.off), u: c2(Math.max(0, c.u)), lap: c.lap, dist: c2(c.dist), n: e.laps.length, laps: e.laps.slice(-3).map((t) => Math.round(t * 1e3) / 1e3), best: isFinite(e.best) ? e.best : null, start: e.lapStart, done: e.done, out: e.out ?? null, gone: e.gone ? 1 : 0, wait: e.hold > 0 ? e.hold : 0, dmg: Object.values(c.dmg).some((v) => v > 0) ? c.dmg : null, pit: this.wear ? this.wear.keep(e) : undefined, heat: keepHeat(c), cell: c.cell ? Math.round(c.cell.q * 1e3) / 1e3 : undefined }; }) };
  }
  resume(q) {
    if (q.trip) { const e = this.player, c = e.car; this.phase = 'race'; this.lights = 0; this.time = q.time; this.clock = this.lightsOut + q.time; c.place(q.s, this.track.line[this.track.at(Math.round(q.s / this.track.ds))], 0); e.splits = [...q.splits]; e.piloted = !!q.auto; Object.assign(c.dmg, q.dmg); return; }
    const t = this.track; this.phase = 'race'; this.lights = 0; this.time = q.time; this.clock = this.lightsOut + q.time; this.flag = q.flag ?? undefined; this.started = false;
    Object.assign(this.sky, { ...q.sky, next: q.sky.next ?? Infinity }); this.sky.grip();
    for (const e of this.entries) { const k = q.cars.find((o) => o.who === nameOf(e)); if (!k) continue; const c = e.car, i = t.at(Math.round(k.s / t.ds)), v = Math.min(k.u, this.profileOf(e).v[i]);
      c.place(k.s, t.keep(t.at(Math.floor(k.s / t.ds)), k.off, 0), v); c.lap = k.lap; c.dist = k.dist; if (k.dmg) Object.assign(c.dmg, k.dmg); e.laps = [...Array(Math.max(0, k.n - k.laps.length)).fill(null), ...k.laps]; e.best = k.best ?? Infinity; e.lapStart = k.start; e.done = k.done; if (k.out) { e.out = k.out; c.out = true; } if (k.gone) e.gone = true; if (k.wait) { e.hold = k.wait; e.ghost = true; } if (this.wear && k.pit) { this.wear.back(e, k.pit); if (k.pit.fixed) c.mend(); if (k.pit.wait) { e.hold = k.pit.wait; e.ghost = true; } }
      if (c.heat) { c.rubber = e.tyre?.id; backHeat(c, k.heat); } if (c.cell && Number.isFinite(k.cell)) c.cell.q = Math.min(1, Math.max(0, k.cell));
      if (e.me) { e.piloted = true; e.trace = []; e.rec = []; e.sector = this.marks.filter((m) => c.i >= m).length; if (e.done) this.cool(e); } else e.driver.wait(); }      // (the lap it was stopped in is no one's best)
  }
  profileOf(e) { return e.me ? e.guide : { v: e.driver.v }; }
  // The players have seen enough of a session: the others finish it unseen, for at most `ms` milliseconds. Whoever has no time yet gets the one that car and driver are good for.
  settle(ms = 1500) {
    const now = () => performance.now(), end = now() + ms, L = this.track.length; for (const e of this.players) { e.car.place(e.car.s, 0, 0); e.gone = true; }
    const open = () => this.time < this.span && this.entries.some((e) => !e.me && !isFinite(e.best)); while (open() && now() < end) for (let k = 0; k < 240; k++) this.step();
    this.events.length = 0; for (const e of this.entries) { if (e.me) { e.gone = false; continue; } if (!isFinite(e.best)) { let s = 0; const { v } = e.driver; for (let i = 0; i < v.length; i++) s += L / v.length / Math.max(4, v[i]); e.best = s / e.driver.skill * 1.02; } } this.order();
  }
  // seconds between two entries, from the road between them
  gap(a, b) { if (a.done && b.done) return b.done - a.done; return (a.car.dist - b.car.dist) / Math.max(12, (a.car.u + b.car.u) / 2); }
}
