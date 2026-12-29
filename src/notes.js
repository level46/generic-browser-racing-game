// Pace notes for a rally stage, worked out from the road itself: bends graded 1 (slowest) to 6 (flat out) by their
// tightest radius, hairpins, long and tightening bends, crests and jumps, and the metres between them. No three.js.
const GRADE = [[17, 1], [26, 2], [42, 3], [68, 4], [115, 5], [230, 6]];
const WORD = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
export function paceNotes(t) {
  const N = [], n = t.n, ds = t.ds, k = t.kap, jumps = t.data.jumps ?? []; let i = 2;
  while (i < n - 2) {
    if (Math.abs(k[i]) < 1 / 230) { i++; continue; }
    const sg = Math.sign(k[i]), a = i; let ang = 0, top = 0, at = i, gap = 0, b = i;
    while (i < n - 2 && gap < 4) { if (Math.sign(k[i]) === sg && Math.abs(k[i]) >= 1 / 230) { gap = 0; b = i; ang += Math.abs(k[i]) * ds; if (Math.abs(k[i]) > top) { top = Math.abs(k[i]); at = i; } } else { gap++; if (Math.sign(k[i]) !== sg && Math.abs(k[i]) > 1 / 120) break; } i++; }
    if (ang < .16) continue; const deg = ang * 57.3, R = 1 / top, len = (b - a) * ds, g = (GRADE.find(([r]) => R < r) ?? [0, 6])[1];
    N.push({ i: a, end: b, dir: sg > 0 ? 'right' : 'left', grade: g, hairpin: deg > 125 && R < 22, square: deg > 70 && deg <= 125 && R < 17, long: len > 95 && deg > 45, tight: (at - a) / Math.max(1, b - a) > .66 && g <= 4 && len > 30, R, deg });
  }
  for (const [j, h] of jumps) N.push({ i: j - 10, end: j + 8, jump: true, high: h });
  N.sort((p, q) => p.i - q.i);
  N.forEach((c, q) => { const m = N[q + 1]; c.gap = m ? Math.max(0, (m.i - c.end) * ds) : 999; c.text = say(c); });
  return N;
}
function say(c) {
  if (c.jump) return c.high > 1.4 ? 'big jump' : 'jump';
  const s = c.hairpin ? `hairpin ${c.dir}` : c.square ? `square ${c.dir}` : `${c.dir} ${WORD[c.grade]}`; return s + (c.long ? ' long' : '') + (c.tight ? ' tightens' : '');
}
const METRES = [60, 70, 80, 90, 100, 120, 150, 200, 250, 300, 400, 500, 600, 800], near = (d) => METRES.reduce((a, b) => (Math.abs(b - d) < Math.abs(a - d) ? b : a));
// everything the co-driver can say
export function phrases() {
  const L = ['jump', 'big jump']; for (const s of ['hairpin', 'square', ...WORD.slice(1)]) for (const d of ['left', 'right']) for (const long of ['', ' long']) for (const tight of ['', ' tightens']) L.push((s === 'hairpin' || s === 'square' ? `${s} ${d}` : `${d} ${s}`) + long + tight);
  return [...L, ...L.map((t) => `into ${t}`), ...METRES.map(String)];
}
// Reads the notes out in time. A call is a list of phrases; it starts early enough to be over about two seconds before the bend.
export class CoDriver {
  constructor(track) {
    const N = this.notes = paceNotes(track), n = this.own = N.length; this.t = track;
    // on a circuit the first bends follow the last one: they are listed once more behind the finish line
    if (!track.open && n) { for (let k = 0; k < n && N[k].i * track.ds < 1500 || k < 1; k++) N.push({ ...N[k], i: N[k].i + track.n, end: N[k].end + track.n }); N[n - 1].gap = Math.max(0, (N[n].i - N[n - 1].end) * track.ds); }
    this.k = this.at = 0; this.now = null; this.next = null; }
  chain(k) { const N = this.notes, L = [N[k].text]; while (N[k].gap <= 24 && k + 1 < N.length && L.length < 3) L.push(`into ${N[++k].text}`); if (N[k].gap >= 55 && N[k].gap < 900) L.push(String(near(N[k].gap))); return [L, k + 1]; }
  // returns a call to speak, or null; now and next are for the signs on the screen
  update(i, u) {
    const N = this.notes, ds = this.t.ds; if (i < this.at - 25) this.k = !this.t.open && i < this.at - this.t.n / 2 ? Math.max(0, this.k - this.own) : 0; this.at = i; while (this.k < N.length && N[this.k].i < i - 1) this.k++; let call = null;
    if (this.k < N.length) { const [L, k] = this.chain(this.k); if ((N[this.k].i - i) * ds < 18 + u * (1.9 + .8 * L.length)) { call = L; this.k = k; } }
    let q = N.findIndex((c) => c.end > i); this.now = q >= 0 && (N[q].i - i) * ds < 40 + u * 4 ? N[q] : null; this.next = this.now ? N[q + 1] ?? null : null; if (this.now) this.dist = Math.max(0, (this.now.i - i) * ds); return call;
  }
}
