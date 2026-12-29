// The driving lesson: seven small things to do, one after the other. Knows nothing of the screen; it is fed with what the car does
// and says what to show (test/goals.test.mjs).
const DONE = 1.5;                                          // seconds a finished step stays on the screen
// now: { speed m/s, off metres from the middle (left positive), half width of the road, side (is it beside the road), way metres driven, bend (is the road bent here) }
const STEPS = [
  { id: 'go', title: 'Throttle', text: 'Hold {throttle} and drive off until you reach 80 km/h.', done: (n) => n.speed * 3.6 >= 80, part: (n) => n.speed * 3.6 / 80 },
  { id: 'stop', title: 'Brake', text: 'Now press {brake} until the car stands still.', done: (n) => n.speed < .6, part: (n, m) => 1 - n.speed / (m.top ||= Math.max(8, n.speed)) },
  { id: 'steer', title: 'Steer', text: 'Drive on slowly. Steer with {left} and {right}: to the left side of the road, then to the right one.', done: (n, m) => m.l && m.r, part: (n, m) => (!!m.l + !!m.r) / 2, watch: (n, m) => { if (n.speed > 2) { if (n.off > n.half * .3) m.l = true; if (n.off < -n.half * .3) m.r = true; } } },
  { id: 'line', title: 'The racing line', text: 'The dashes on the road show the best way. Green: throttle. Yellow: careful. Red: brake. Follow them for 500 metres.', done: (n, m) => m.way >= 500, part: (n, m) => m.way / 500, watch: (n, m) => { if (!n.side && n.speed > 5) m.way = (m.way ?? 0) + n.ds; } },
  { id: 'bend', title: 'Through the bends', text: 'Brake while the road is still straight, turn in, then back on the throttle. Take two bends without leaving the road.', done: (n, m) => m.n >= 2, part: (n, m) => (m.n ?? 0) / 2, watch: (n, m) => { if (n.bend) { m.in ??= true; if (n.side) m.in = false; } else if (m.in !== undefined) { if (m.in && n.speed > 3) m.n = (m.n ?? 0) + 1; m.in = undefined; } } },
  { id: 'reset', title: 'Back onto the road', text: 'Stuck in the gravel, or facing the wrong way? {reset} puts you back onto the road. Try it.', event: 'reset' },
  { id: 'view', title: 'The camera', text: '{camera} changes the view. Try it.', event: 'camera' },
];
export class Lesson {
  constructor(steps = STEPS) { this.steps = steps; this.k = 0; this.memo = { way: 0 }; this.wait = 0; this.over = false; }
  get step() { return this.steps[this.k]; }
  get count() { return this.steps.length; }
  // a key that was asked for
  event(name) { if (!this.over && !this.wait && this.step.event === name) this.pass(); }
  pass() { this.wait = DONE; this.fresh = true; }
  skip() { if (!this.over && !this.wait) this.pass(); }
  // answers with 'pass' the moment a step is done, 'next' when the next one begins, 'over' at the end
  update(dt, now) {
    if (this.over) return null; if (this.fresh) { this.fresh = false; return 'pass'; }
    if (this.wait > 0) { if ((this.wait -= dt) > 0) return null; this.wait = 0; this.memo = { way: 0 }; if (++this.k >= this.steps.length) { this.k = this.steps.length - 1; this.over = true; return 'over'; } return 'next'; }
    const s = this.step; s.watch?.(now, this.memo); if (s.done?.(now, this.memo)) { this.wait = DONE; return 'pass'; } return null;
  }
  part(now) { return this.wait > 0 ? 1 : Math.max(0, Math.min(1, this.step.part?.(now, this.memo) || 0)); }
}
