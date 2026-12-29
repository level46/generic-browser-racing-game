// The picture adapts to what the device can do. Live: how many points are drawn and how far away the cars keep all their detail.
// Shadows, the size of the car pictures and the trees need everything built anew, so they follow at the next start.
// No three.js here (test/quality.test.mjs).
// film: what the realistic look costs, the dearest goes first. points: at most so many are worked out, the rest is stretched; samples: smoothed edges;
// shade: places looked at for the shade where things touch; rays of the sun; bloom: steps of the glow; grass: share of the plants, and how far they reach.
export const STEPS = [
  { ratio: 2, near: 45, shadows: true, trees: 1, sheet: 1, film: { points: 1.8e6, samples: 2, shade: 8, rays: true, bloom: 6, grass: 1 } },
  { ratio: 1.5, near: 34, shadows: true, trees: 1, sheet: 1, film: { points: 1.6e6, samples: 2, shade: 6, rays: true, bloom: 6, grass: .7 } },
  { ratio: 1.15, near: 24, shadows: true, trees: .8, sheet: .5, film: { points: 1.4e6, samples: 2, shade: 0, rays: true, bloom: 5, grass: .45 } },
  { ratio: 1, near: 18, shadows: false, trees: .65, sheet: .5, film: { points: 1.2e6, samples: 2, shade: 0, rays: false, bloom: 4, grass: .25 } },
  { ratio: .8, near: 14, shadows: false, trees: .5, sheet: .5, film: { points: 8e5, samples: 0, shade: 0, rays: false, bloom: 3, grass: .12 } },
  { ratio: .65, near: 10, shadows: false, trees: .4, sheet: .5, film: { points: 5e5, samples: 0, shade: 0, rays: false, bloom: 2, grass: 0 } },
];
// a phone never gets more than this, whatever is chosen: its screen is small and its battery too
export const HAND = { points: 1.5e6, samples: 2, shade: 0, rays: true, bloom: 4, grass: .4 };
// How sharp the realistic look is with full graphics: as in the first step (even), as many points as the window has, not quite a third of the way there (more), or all the screen can show.
// The steps below keep their own limit, so a picture that adapts still gets faster.
export const sharper = (film, how, w, h) => { const part = { more: .3, window: 1, screen: Infinity }[how]; return film.points !== STEPS[0].film.points || !part ? film : { ...film, points: how === 'screen' ? Infinity : film.points + part * Math.max(0, w * h - film.points) }; };
// Why the chosen sharpness changes nothing just now, for the options: '' when it does, or when it is the plain one. real: the realistic look; picture: as set; step: of a picture that adapts; ratio: points of the screen for each of the w x h of the window
export const dull = (how, { real, picture, step, w, h, ratio }) => (how === 'even' ? '' : !real ? 'look' : picture === 'fast' ? 'fast' : picture === 'auto' && step > 0 ? 'step' : w * h * ratio * ratio <= STEPS[0].film.points ? 'all' : how !== 'screen' && w * h <= STEPS[0].film.points ? 'small' : '');
// how many points across and down are worked out for a part of the screen of w x h; ratio: points of the screen for each of them
export const worked = (w, h, ratio, points) => { const k = ratio * Math.min(1, Math.sqrt(points / Math.max(1, w * h * ratio * ratio))); return [w, h].map((v) => Math.max(8, Math.floor(v * k))); };
export const lesser = (a, b) => ({ points: Math.min(a.points, b.points), samples: Math.min(a.samples, b.samples), shade: Math.min(a.shade, b.shade), rays: a.rays && b.rays, bloom: Math.min(a.bloom, b.bloom), grass: Math.min(a.grass, b.grass) });
// the first step without shadows and with light copies of the cars far away: it spares the processor, the ones before only the graphics chip
const PLAIN = STEPS.findIndex((s) => !s.shadows);
export class Quality {
  // step, top: where it was left last time on this device, and the best that is not too much for it; touch: a phone or tablet begins further down, it can still climb
  constructor(step = null, touch = false, top = 0) { this.step = Number.isInteger(step) ? Math.min(STEPS.length - 1, Math.max(0, step)) : touch ? 1 : 0; this.rest(); this.good = 0; this.need = 40; this.tried = false; this.top = Math.min(this.step, Number.isInteger(top) ? Math.max(0, top) : 0); }
  get now() { return STEPS[this.step]; }
  // after a start, a pause or a change the first pictures say nothing
  rest() { this.sum = this.n = this.over = this.on = this.seen = 0; this.skip = 40; this.wait = 1.2; }
  settling(dt) { if (this.skip <= 0 || this.wait <= 0) return false; this.skip--; this.wait -= dt; return true; }
  // The picture stays under 26 a second for four seconds: too much for this device. One that has shown it can do more than 50 (quick) is not held
  // to 30 by its screen or to save the battery, so there anything under 42 is too much. For a picture that does not adapt by itself.
  weak(dt, limit = 0) { if (this.settling(dt) || dt > .25) return false; this.on += dt; this.seen++; if (dt > 1 / 26) this.over += dt; if (this.on < 4) return false; const mean = this.on / this.seen, bad = this.over > this.on * .7 || !!this.quick && limit !== 30 && mean > .0235; if (mean < .02) this.quick = true; this.on = this.over = this.seen = 0; return bad; }
  // every picture with the seconds it took; limit: pictures a second at most. True when something changed. When fewer points did not help, the processor is what is slow: then straight to PLAIN. A slow device is judged after a second already, one at 30 after one and a half.
  frame(dt, limit = 0) {
    if (this.settling(dt) || dt > .25) return false; this.sum += dt; if (++this.n < 90 && !(this.sum > 1 && this.sum / this.n > .036) && !(limit !== 30 && this.sum > 1.5 && this.sum / this.n > .029)) return false; const mean = this.sum / this.n; this.sum = this.n = 0;
    const slow = limit === 30 ? .042 : .0235, fine = limit === 30 ? .0345 : .0176;
    if (mean > slow) { this.good = 0; if (this.tried) { this.need *= 2; this.tried = false; } if (this.step === STEPS.length - 1) return false; const by = mean > slow * 2.2 ? 3 : mean > slow * 1.7 ? 2 : 1, idle = this.before && mean > this.before * .92; this.before = mean; this.top = Math.max(this.top, this.step + 1); this.step = Math.min(STEPS.length - 1, Math.max(this.step + by, idle ? PLAIN : 0)); this.rest(); return true; }
    // smooth for a good while (20 s at 60 a second): one step better. One that was too much before gets another chance after a minute, for it may only have been
    // a slow moment; when it fails again, the wait doubles, so that a slow device is left in peace
    this.before = 0; if (mean < fine && this.step > 0) { const again = this.step <= this.top; if (++this.good >= (again ? this.need : 14)) { this.good = 0; this.step--; this.tried = again; if (again) this.top = this.step; this.rest(); return true; } } else this.good = 0;
    return false;
  }
}
