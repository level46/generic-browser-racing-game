// The computer drivers: the same car and tyres as the player's, steered along the racing line with a target
// speed for every metre; around slower cars they pick a free lane beside the line.
import { wrapAngle } from './track.js'; import { clean } from './air.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const LIFT = [.12, .3];      // how much slower a metre outside the line, at most
export class Driver {
  constructor(car, profile, skill, seed = 0) { skill *= car.track.street ? .97 : car.track.open ? (car.made.bite < 1 ? .94 : .97) : 1; if (car.spec.bike) skill *= .955; Object.assign(this, { car, v: profile.v, skill, lane: 0, want: 0, stuck: 0, top: 0, seed, hold: 0 }); this.input = { steer: 0, throttle: 0, brake: 0, handbrake: 0, gear: 0 }; }
  // On the grid: not stuck, only waiting. Off the line it keeps to its own lane first and joins the racing line gradually.
  wait() { const c = this.car; this.stuck = 0; this.lane = this.want = c.off - (this.way ? this.way(c.i) : c.track.line[c.i]); this.hold = 2.2 + (this.seed % 4) * .5; }
  think(dt, cars, time) {
    const c = this.car, t = c.track, n = t.n, u = Math.max(c.u, 0), inp = this.input; if (c.roller) this.stuck = 0;
    // ---- traffic: look 5..60 m ahead for something slower in my way
    let gap = 1e9, block = null, close = 0; const beside = []; this.hold -= dt;
    for (const o of cars) {
      if (o === c) continue; let d = o.s - c.s; if (d > t.length / 2) d -= t.length; else if (d < -t.length / 2) d += t.length;
      if (d > -11 && d < 8) beside.push(o.off); if (Math.abs(d) < 6.5) { const side = o.off - c.off; if (Math.abs(side) < 3.1) close += (side > 0 ? -1 : 1) * (3.1 - Math.abs(side)); }
      if (d > 3 && d < 12 + u * .9 && d < gap && Math.abs(o.off - c.off) < 2.5) { gap = d; block = o; }
    }
    const parked = block && Math.abs(block.u) < 3 && u > block.u - .5;   // someone stands there, on the grid too: go round at once
    if (block && u > block.u - 1.5 && (this.hold <= 0 || parked) && !this.round) {
      const line = t.lerp(t.line, block.i, block.along), room = t.hw - 1.3, left = block.off + 2.7, right = block.off - 2.7, free = (q) => !beside.some((b) => Math.abs(b - q) < 2.7 && (b - c.off) * (q - c.off) > 0), okL = left < room && free(left), okR = right > -room && free(right);
      const side = okL && (!okR || Math.abs(left - line) < Math.abs(right - line)) ? left : okR ? right : null; if (side !== null) { this.want = side - line; this.hold = 1.1; if (parked) { this.round = block; this.pass = side + Math.sign(side - block.off) * .2; } }
    } else if (!block && this.hold <= 0 && !beside.some((b) => (b - c.off) * (t.line[c.i] - c.off) > 0 && Math.abs(b - c.off) < Math.max(3.4, Math.abs(t.line[c.i] - c.off) + 2.4))) this.want = 0;   // nobody on the way over
    this.want = clamp(this.want + close * dt * 2.5, -t.w, t.w);
    // going round someone: the side once chosen holds until past
    if (this.round) { let d = this.round.s - c.s; if (d < -t.length / 2) d += t.length; else if (d > t.length / 2) d -= t.length; if (d < -2 || d > 60 || this.round.u > 5) this.round = null; else this.want = this.pass - t.line[c.i]; }
    else if (parked && u < 3) this.want = this.lane = c.off - t.line[c.i];   // waiting for room: stay put
    const swing = dt * (this.round ? 6 : 2.6); this.lane += clamp(this.want - this.lane, -swing, swing);
    // ---- steer: curve towards a point on the line ahead
    const old = c.full && c.four && c.spec.cls === 'prewar';      // the heavy GP cars of the 1930s sway in full physics when braked from high speed, and reach the bend sliding: look further ahead, and steer more against the rotation
    const room = t.hw - 1.15, look = (this.near ?? 1) * (5 + u * (t.open && c.made.bite < 1 ? .46 : c.spec.rally && !t.open ? .44 : c.spec.bike ? this.far ?? (c.spec.moto ? .6 : .45) : old ? .58 : .36)), k = look / t.ds, wide = t.tilt[c.i] ? -Math.sign(t.tilt[c.i]) * Math.min(3, look * look * Math.abs(t.lkap[c.i]) / 8) * Math.min(1, Math.abs(t.tilt[c.i]) / .3) : 0, way = this.way, at = (q) => { const j = t.at(c.i + Math.round(q)), o = clamp((way ? way(j) : t.line[j]) + this.lane - wide, -room - t.rx[j], room); return [t.x[j] + t.nx[j] * o, t.z[j] + t.nz[j] * o]; };
    const [px, pz] = at(k + c.along / t.ds), dx = px - c.x, dz = pz - c.z, ld = Math.hypot(dx, dz), al = wrapAngle(Math.atan2(dz, dx) - Math.atan2(u * Math.sin(c.th) + c.v * Math.cos(c.th), u * Math.cos(c.th) - c.v * Math.sin(c.th) + 1e-6) * (u > 3 ? 1 : 0) - c.th * (u > 3 ? 0 : 1)), kap = 2 * Math.sin(al) / Math.max(4, ld);
    const need = c.L * kap + .042 / c.made.bite * clamp(kap * u * u / (c.spec.mu * c.made.grips[0] * (9.81 + .6 * c.spec.clA * u * u / c.spec.mass)), -1.3, 1.3) + (old ? .28 : .13) * clamp(kap * u - c.r, -.6, .6); inp.steer = c.spec.bike ? c.leanFor(kap + .3 * clamp(kap * u - c.r, -.6, .6) / Math.max(6, u), u) : clamp(need / c.lockAt(u), -1, 1);
    // ---- speed. Without downforce there is nothing in hand for braking late: those look further ahead
    const j = t.at(c.i + Math.round((2 + u * (c.spec.clA || c.spec.bike ? .07 : .14)) / t.ds)), wob = Math.sin(time * .23 + this.seed * 7) * .006; let tv = this.v[j] * (c.dirt ? clean(c, j) : 1) * c.fit * c.run * c.eager * (this.skill + wob) * (1 - Math.min(c.spec.bike ? .12 : .15, Math.max(0, Math.abs(this.lane) - t.rx[j]) * (c.spec.bike ? .05 : .03) * Math.min(1, Math.abs(t.lkap[j]) * (c.spec.bike ? 1000 : 120))));
    // carried to the outside of a bend, away from where it wants to be: the speed of the line is too much there, so it lifts off until the front bites again
    if (!c.spec.bike && !t.open && !t.tilt[c.i]) { const out = Math.sign(t.lkap[c.i]) * (c.off - clamp((way ? way(c.i) : t.line[c.i]) + this.lane, -room, room)); if (out > .7) tv *= 1 - Math.min(LIFT[1], (out - .7) * LIFT[0]) * Math.min(1, Math.abs(t.lkap[c.i]) * 120); }
    if (t.out(c.i, c.off) > .6) tv = Math.min(tv, Math.max(14, u * .985));
    if (block && gap < 5 + u * .16 && Math.abs(block.off - c.off) < 1.9) {
      let most = block.u - (gap < 6 ? 1.2 : 0);
      // the autopilot (keen) closes up while it pulls out, no faster than to be past the other's side when it gets there
      if (this.keen && block.u > 9 && gap > 6.5) { const to = (this.way ? this.way(c.i) : t.line[c.i]) + this.want, side = Math.abs(block.off - c.off), out = Math.abs(to - block.off) > 1.9 && (to - block.off) * (c.off - block.off) >= -.3 * side; if (out) most = block.u + (gap - 6.5) * 1.5 / (2.3 - side); }
      tv = Math.min(tv, most);
    }
    if (block && block.u < 9 && u > block.u - .5 && Math.abs(block.off - c.off) < 2.2) tv = Math.min(tv, Math.max(this.round ? (gap > 5.6 ? 4 : 1.5) : 0, Math.sqrt(Math.max(0, block.u) ** 2 + 12 * Math.max(0, gap - (this.round || !parked ? 7 : 11)))));   // brake in time for anyone that slow; with no room beside, wait far enough back to get out later
    if (c.pit) tv = Math.min(tv, c.pit);      // on the way into the pits
    const e = tv - u; inp.throttle = clamp(e * .6 + .35, 0, 1); inp.brake = clamp(-e * .35 - .12, 0, 1); if (e > 1.5) inp.throttle = 1; if (inp.brake > 0) inp.throttle = 0; if (t.open && u > 8) inp.throttle *= clamp(1.9 - Math.abs(c.slipF) / c.peak, .1, 1);
    if (this.tail) this.hang(dt, kap, beside.length); else inp.swing = undefined;
    // ---- against a wall or the wrong way round: back out, and after a while the marshals put the car back
    // whoever is still gaining speed is not stuck: a car of 26 horses needs a while
    const gains = u > this.top; this.top = gains ? u : this.top - .5 * dt; const wrong = Math.cos(wrapAngle(c.th - t.th[c.i])) < .2; if (parked && !this.round && gap > 8 && u < 2.5) this.stuck = Math.min(this.stuck, 1); else if (u < 2.5) { if (!gains || this.stuck > 1.4) this.stuck += dt; } else if (!wrong) this.stuck = Math.max(0, this.stuck - dt * 3); else this.stuck += dt;
    if (this.stuck > 1.4) { inp.throttle = 0; inp.brake = 1; inp.steer = -Math.sign(wrapAngle(t.th[c.i] - c.th)) * .8; }
    if (this.stuck > 4) { const by = this.round ? this.pass : t.line[c.i] * .5; c.place(c.s, by, this.round ? 4 : 8); this.stuck = 0; this.lane = this.round ? by - t.line[c.i] : 0; }
    return inp;
  }
  // Drift mode (TAIL in physics.js): the tail comes out before the bend, the further the more the bend asks of the tyres, and swings over to the other side for the next one. It stays out until the bend is over, also when the car runs wide:
  // taking it in gives away the hold of the rear tyres, and the car goes straight on. It stays in line beside others,
  // off the road, and where there is no room for a car that stands across.
  hang(dt, kap, near) {
    const c = this.car, t = c.track, u = c.u, s = c.spec, hold = s.mu * c.grip * c.made.grips[0] * (9.81 + .6 * s.clA * u * u / s.mass); let bend = 0; for (const sec of [.15, .35, .55, .75]) bend += t.lkap[t.at(c.i + Math.round((2 + u * sec) / t.ds))] / 4; const here = (t.lkap[c.i] + t.lkap[t.at(c.i + Math.round(u * .2 / t.ds))]) / 2; if (Math.abs(here) > Math.abs(bend)) bend = here;
    const asks = Math.min(1, Math.max(0, (Math.abs(bend) * u * u / hold - .22) / .4)), side = Math.sign(bend), free = t.hw + .5 + t.rx[c.i] - Math.abs(t.line[c.i] + this.lane) - s.half[1] * .85, most = Math.min(this.tail, .155 * t.hw), room = Math.min(1, Math.max(0, free / (s.half[0] * Math.sin(most)))); let to = -side * most * asks * room * (near ? .35 : 1); if (u < 7 || t.out(c.i, c.off) > .6 || Math.cos(c.th - t.th[c.i]) < 0 || c.h > .1) to = 0;
    const was = this.out ?? 0, rate = dt * (to * was < 0 ? 2.4 : Math.abs(to) < Math.abs(was) ? 1.1 : 1.5); this.out = was + clamp(to - was, -rate, rate); this.input.swing = this.out; this.input.kap = kap;
  }
}
