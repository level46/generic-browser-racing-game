// The menu's picture: the selected lap as a ribbon standing on the poster, height exaggerated, turning, with a shadow
// of printed dots.
const POSTERS = {      // background, road, its sides, writing
  track01: ['#0f7f9e', '#ffffff', '#e2342d', '#ffffff'], track02: ['#d8b23a', '#17324f', '#7a5a24', '#17191d'], track03: ['#7d1f3f', '#ffd23a', '#3a0d1d', '#ffffff'],
  track04: ['#1d3b26', '#ffffff', '#e2342d', '#ffffff'], track05: ['#c9723c', '#ffffff', '#5b2f1c', '#17191d'], track06: ['#12335f', '#ffcc1d', '#d9202b', '#ffffff'],
  track07: ['#e3cf8a', '#c8342b', '#7a5a2a', '#17191d'], track08: ['#c9ced3', '#1d5fd1', '#17191d', '#17191d'], track09: ['#2b2e33', '#ff8a3a', '#7a3a1a', '#ffffff'],
  track10: ['#7fc4e4', '#17191d', '#ffffff', '#12222c'], track11: ['#3f7a35', '#ffffff', '#17301a', '#ffffff'], track12: ['#a3202a', '#ffffff', '#2f6d43', '#ffffff'], track13: ['#1f8a8f', '#ffffff', '#0f3f4a', '#ffffff'],
  track14: ['#31473a', '#f28a2e', '#17191d', '#ffffff'], track15: ['#dfe7ee', '#1c5fa8', '#17324f', '#17202a'], track16: ['#e8dcc0', '#1c6f9f', '#a3401f', '#17191d'],
  track17: ['#6c93a8', '#ffffff', '#7d3f2c', '#12222c'], track18: ['#5a6b2f', '#ffd23a', '#2a3316', '#ffffff'], track19: ['#8a4a2c', '#f4e6c0', '#3a1a0e', '#ffffff'], track20: ['#6a4a8a', '#f2c21a', '#2f5a3c', '#ffffff'],
  track21: ['#12479b', '#ffd23a', '#f4f5f2', '#ffffff'], track21back: ['#ffc81f', '#12479b', '#ffffff', '#17191d'], track22: ['#8c9196', '#c3202b', '#3a3d42', '#17191d'],
};
// tracks from tools/osm.py: one of these, always the same for the same id
const SPARE = [['#17404a', '#ffd23a', '#0b2229', '#ffffff'], ['#8c2f39', '#ffffff', '#3d1418', '#ffffff'], ['#cdb27a', '#7d1f3f', '#6b5628', '#17191d'], ['#3b5d47', '#ffd23a', '#1a2e22', '#ffffff'], ['#2d4f8f', '#ffffff', '#e5316b', '#ffffff'], ['#e6e3dc', '#e5316b', '#1d2a4b', '#17191d']];
export const posterOf = (c) => POSTERS[c.id] ?? SPARE[[...c.id].reduce((a, q) => a + q.charCodeAt(0), 0) % SPARE.length];
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[16, 8, 0].map((s) => Math.round(((n >> s) & 255) * k)).join(',')})`; };
let dots = null;       // the screen of the shadow, at 45 degrees
export function drawRelief(cv, c, angle) {
  const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W) return; const pw = Math.round(W * dpr), ph = Math.round(H * dpr); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  if (!dots) { dots = document.createElement('canvas'); dots.width = dots.height = 16; const e = dots.getContext('2d'); for (const [x, y] of [[4, 4], [12, 12]]) { e.beginPath(); e.arc(x, y, 3.6, 0, 7); e.fill(); } }
  const o = cv.getContext('2d'); o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, pw, ph); o.setTransform(dpr, 0, 0, dpr, 0, 0); ribbon(o, c, angle, W, H, W < 520 ? 5 : 7);
}
function ribbon(g, c, angle, W, H, cell) {
  const P = c.p, n = P.length / 3, [, top, side] = posterOf(c); let R = 0; for (let i = 0; i < n; i++) R = Math.max(R, Math.hypot(P[i * 3], P[i * 3 + 1]));
  const low = H < 330, slim = !low && W < 520, k = (low ? Math.min(W * .16, H * .28) : slim ? Math.min(W * .4, H * .31) : Math.min(W * .27, H * .5)) / R, cx = W * (low ? .81 : slim ? .5 : .69), cy = H * (low ? .73 : slim ? .5 : .59), ca = Math.cos(angle), sa = Math.sin(angle), tilt = .55, ex = Math.min(3.2, 60 / Math.max(8, c.climb) + .9, .2 * R / Math.max(8, c.climb)) * k, base = cell * 1.6, w = Math.max(cell * .72, R * k * .022);
  const wrap = c.open ? (i) => Math.max(0, Math.min(n - 1, i)) : (i) => (i + n) % n, pt = (i, o, h) => { i = wrap(i); const a = wrap(i - 1), b = wrap(i + 1), dx = P[b * 3] - P[a * 3], dz = P[b * 3 + 1] - P[a * 3 + 1], l = Math.hypot(dx, dz) || 1, x = P[i * 3] * k + dz / l * o, z = P[i * 3 + 1] * k - dx / l * o; return [cx + x * ca - z * sa, cy + (x * sa + z * ca) * tilt - h, x * sa + z * ca]; };
  const poly = (f, pts) => { g.fillStyle = g.strokeStyle = f; g.lineWidth = cell * .3; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); g.stroke(); };
  const seg = Array.from({ length: c.open ? n - 1 : n }, (_, i) => ({ i, d: (pt(i, 0, 0)[2] + pt(i + 1, 0, 0)[2]) / 2 })).sort((a, b) => a.d - b.d), h = (i) => base + P[wrap(i) * 3 + 2] * ex;
  const net = g.createPattern(dots, 'repeat'); net.setTransform(new DOMMatrix().scale(.5)); g.globalAlpha = .45; for (const { i } of seg) { const s = 20; poly(net, [pt(i, w, 0), pt(i + 1, w, 0), pt(i + 1, -w, 0), pt(i, -w, 0)].map(([x, y]) => [x + s, y + s * .7])); } g.globalAlpha = 1;
  for (const { i } of seg) { for (const o of [w, -w]) { const a = pt(i, o, 0), b = pt(i + 1, o, 0), a2 = pt(i, o, h(i)), b2 = pt(i + 1, o, h(i + 1)), lit = .62 + .38 * Math.abs((b[0] - a[0]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1)); poly(shade(side, lit), [a, b, b2, a2]); } poly(top, [pt(i, w, h(i)), pt(i + 1, w, h(i + 1)), pt(i + 1, -w, h(i + 1)), pt(i, -w, h(i))]); }
  const a = pt(0, w * 2.4, h(0)), b = pt(0, -w * 2.4, h(0)); g.strokeStyle = posterOf(c)[3]; g.lineWidth = cell; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
}
