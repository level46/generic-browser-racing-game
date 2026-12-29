// What old everyday cars wear on the outside: chrome bumpers, rings round the lamps, door handles, bars in the grille, a gutter
// along the roof. And the cigar-shaped racing cars of the 1930s and 1950s, which share nothing with any other car and are built here from
// scratch, with their wire wheels; and a pressed steel wheel for the small saloon. All of them are made up.
// Coordinates as everywhere: u backwards from the front axle, y up, z to the right.
import * as THREE from 'three';
import { curve, grid, merge, both, kit, skin } from './carparts.js';
const lerp = (a, b, t) => a + (b - a) * t;

// S.old: rings [z, y, r] round the front lamps, front / tail bumper [y, half width, thickness, chrome 1 or black 0], bars [z, y0, y1, n]
// lying across the grille, handles [u, y], gutter [u0, u1], lip: a rubber spoiler on the boot [u, y, half width], pipe [y, z]
export function oldParts(S, a, K, hull, cab, half, { shell, dark, chrome, inn, tint }) {
  const O = S.old, from = half.from, to = half.to, { box, rod, tube, ball } = K;
  // the skin of the nose or the tail at this place, looked for from outside
  const at = (z, y, back) => { const d = back ? -.006 : .006; let n = back ? to - .001 : from + .001; for (let i = 0; i < 90 && (half(n).at(-1)[1] < y || hull.z(n, y) < Math.abs(z)); i++) n += d; return n; };
  for (const [z, y, r] of O.rings ?? []) for (const s of [1, -1]) { const u = at(z, y) - .008; chrome.push(new THREE.TorusGeometry(r, r * .12, 8, 28).rotateY(Math.PI / 2).translate(a - u, y, z * s)); }
  for (const [back, b] of [[false, O.front], [true, O.tail]]) if (b) {
    const [y, w, t, shiny] = b, d = back ? 1 : -1, pts = []; for (let i = -12; i <= 12; i++) { const f = i / 12, z = f * w, e = Math.abs(f); pts.push([at(Math.min(Math.abs(z), w * .82), y, back) + d * (.015 - (e > .85 ? (e - .85) * .5 : 0)), 0, z]); }
    pts.unshift([pts[0][0] - d * .16, 0, -w - .03]); pts.push([pts.at(-1)[0] - d * .16, 0, w + .03]); (shiny ? chrome : dark).push(tube(pts, t, 60, 8).scale(1, 1.7, 1).translate(0, y, 0)); dark.push(both((s) => box(pts[13][0] - d * .06, y, s * w * .55, .12, .03, .04)));
    if (shiny) for (const s of [1, -1]) chrome.push(ball(pts[13][0] + d * t * .5, y, s * w * .45, .022, t * 2.6, .02, 10));
  }
  if (O.bars) { const [w, y0, y1, n] = O.bars; for (let i = 0; i < n; i++) { const y = lerp(y0, y1, n > 1 ? i / (n - 1) : 0), p = []; for (let k = -8; k <= 8; k++) p.push([at(Math.abs(k / 8 * w), y) - .008, y, k / 8 * w]); chrome.push(tube(p, .0055, 32, 5)); } }
  for (const [hu, hy] of O.handles ?? []) chrome.push(both((s) => ball(hu, hy, (hull.z(hu, hy) + .014) * s, .07, .011, .012, 10)));
  if (O.gutter) { const [u0, u1] = O.gutter, side = both((s) => { const p = []; for (let i = 0; i <= 14; i++) { const u = lerp(u0, u1, i / 14), h = cab.y(u, 0); let z = .3; while (z < .9 && cab.y(u, z) > h - .075) z += .01; p.push([u, h - .07, s * z]); } return tube(p, .008, 40, 5); }); (O.black ? dark : chrome).push(side); }
  if (O.lip) { const [u, y, w] = O.lip; dark.push(box(u, y, 0, .14, .02, w * 2, .32), both((s) => box(u + .01, y - .02, s * w, .13, .05, .02, .3))); }
  if (O.pipe) { const [y, z] = O.pipe, u = at(Math.abs(z), y + .12, true); chrome.push(new THREE.CylinderGeometry(.019, .019, .16, 14, 1, true).rotateZ(Math.PI / 2).translate(a - u + .07, y, z)); }
  if (O.badge) chrome.push(ball(at(0, O.badge) - .006, O.badge, 0, .008, .028, .034, 14));
}
// ------------------------------------------------------------------------------------------------ the cigars of the 1930s and 1950s
const BODY = [1, 1, 1], DARKER = [.55, .56, .57], LEATHER = [.16, .07, .03];
const dye = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
// ends, top, low, wid: the outline as in shapes.js; mouth: [height, half width, half height] of the air intake; back: how far the cockpit lies behind the
// place it has in the car with the engine in the back, up: how much higher; front: the engine is ahead of the driver, its exhaust runs along the left side
export const CIGARS = {
  prewar01: { year: 1936, wb: 2.86, ends: [-.52, 3.42], top: [[-.52, .58], [-.47, .69], [-.28, .77], [.15, .83], [.6, .88], [1.0, .91], [1.5, .91], [1.76, 1.01], [2.1, 1.0], [2.55, .92], [3.0, .77], [3.34, .6], [3.42, .5]], low: [[-.52, .42], [-.4, .3], [0, .22], [1, .19], [2.6, .2], [3.05, .3], [3.42, .45]], wid: [[-.52, .15], [-.47, .24], [-.28, .31], [0, .35], [.6, .4], [1.1, .44], [1.7, .44], [2.2, .41], [2.75, .32], [3.15, .21], [3.42, .06]], mouth: [.555, .18, .14], back: 0, pipes: 8, straps: [.45, 1.88, 3.0] },
  prewar02: { year: 1937, wb: 2.76, front: true, ends: [-.62, 3.48], top: [[-.62, .66], [-.57, .8], [-.36, .89], [.1, .95], [.8, .98], [1.5, .98], [2.15, .95], [2.4, 1.03], [2.68, 1.0], [3.0, .85], [3.35, .63], [3.48, .5]], low: [[-.62, .39], [-.5, .29], [0, .22], [2.6, .22], [3.1, .3], [3.48, .44]], wid: [[-.62, .22], [-.56, .3], [-.36, .35], [.2, .38], [1.0, .42], [1.8, .45], [2.35, .42], [2.85, .31], [3.28, .16], [3.48, .05]], mouth: [.54, .23, .2], back: .72, up: .055, straps: [1.38, 2.86], louvre: [.1, 18] },
  fifties01: { year: 1956, wb: 2.32, front: true, ends: [-.7, 3.22], top: [[-.7, .52], [-.64, .64], [-.42, .74], [0, .81], [.7, .87], [1.2, .9], [1.76, .89], [1.97, .99], [2.26, 1.0], [2.6, .92], [2.95, .75], [3.15, .57], [3.22, .47]], low: [[-.7, .32], [-.58, .23], [0, .18], [2.2, .18], [2.8, .27], [3.22, .41]], wid: [[-.7, .17], [-.64, .26], [-.42, .33], [0, .38], [.7, .42], [1.4, .45], [2.0, .46], [2.5, .42], [2.9, .3], [3.12, .15], [3.22, .05]], mouth: [.44, .18, .13], back: .33, up: -.03, straps: [.9, 2.62], louvre: [.05, 12], num: 1.0, pipe: .85, ink: true },
  fifties02: { year: 1954, wb: 2.42, front: true, ends: [-.74, 3.4], top: [[-.74, .46], [-.67, .6], [-.44, .7], [0, .77], [.7, .83], [1.3, .86], [1.84, .86], [2.06, .97], [2.36, .98], [2.75, .9], [3.1, .73], [3.32, .56], [3.4, .46]], low: [[-.74, .28], [-.6, .21], [0, .17], [2.3, .17], [2.95, .27], [3.4, .4]], wid: [[-.74, .26], [-.67, .36], [-.44, .43], [0, .47], [.7, .49], [1.4, .5], [2.1, .5], [2.6, .46], [3.05, .33], [3.3, .17], [3.4, .06]], mouth: [.39, .26, .1], back: .42, up: -.05, straps: [1.0, 2.76], louvre: [.05, 14], num: 1.06, pipe: .88, ink: true },
};
export function cigar(a, sweep, v) {
  const K = kit(a), { box, rod, tube, ball } = K, shell = [], cloth = [], chrome = [], dark = [], glass = [], silver = (...g) => shell.push(...g.flat(9).map((q) => dye(q, BODY))), stuff = (c, ...g) => cloth.push(...g.flat(9).map((q) => dye(q, c)));
  const { wb, back: d, up = 0, front = false } = v, [e0, e1] = v.ends, top = curve(v.top), low = curve(v.low), wid = curve(v.wid);
  // an egg in every section, a little squarer low down
  const half = (u) => { const t = top(u), o = low(u), w = wid(u), m = o + (t - o) * .46, n = 12; return Array.from({ length: n + 1 }, (_, i) => { const f = -Math.PI / 2 + Math.PI * i / n, c = Math.cos(f), s = Math.sin(f), p = s < 0 ? .72 : .92; return [w * c ** p, m + (s < 0 ? (m - o) * -((-s) ** .8) : (t - m) * s ** .96)]; }).map(([z, y], i) => [i === 0 || i === n ? 0 : z, y]); };
  silver(sweep(a, e0, e1, half, { n: 110, sub: 1 })); const hull = skin(Object.assign(half, { from: e0, to: e1 })), z = (u, y) => hull.z(u, y), on = (u, y, d = .003) => [u, y, z(u, y) + d];
  // the mouth: an upright oval of wire, split by a bar, in a rounded frame
  const [my, mw, mh] = v.mouth, oval = (k, u) => Array.from({ length: 30 }, (_, i) => [u, my + Math.sin(i * Math.PI / 15) * mh * k, Math.cos(i * Math.PI / 15) * mw * k]); { const s = new THREE.Shape(oval(.94, 0).map(([, y, q]) => new THREE.Vector2(q, y))); dark.push(new THREE.ShapeGeometry(s).rotateY(Math.PI / 2).translate(a - e0 + .007, 0, 0)); } const lip = oval(1, e0); lip.push(lip[0]); silver(tube(lip, .02, 60, 8));
  for (let i = -5; i <= 5; i++) { const q = i * mw * .164, h = Math.sqrt(1 - (q / mw / .97) ** 2) * mh * .93; chrome.push(rod([e0 - .01, my - h, q], [e0 - .01, my + h, q], i ? .003 : .008, 6)); }
  // louvres, straps, rivets of the hatches; a plain filler cap on the nose
  { const u = e0 + .15; chrome.push(ball(u, top(u) + .004, 0, .03, .008, .026, 12)); }
  if (front) for (let i = 0; i < v.louvre[1]; i++) { const u = v.louvre[0] + i * .062, y = my + .1; dark.push(both((s) => box(u, y, s * (z(u, y) + .001), .014, .2, .012, 0, s * .1))); }
  else for (let i = 0; i < 16; i++) { const u = 1.98 + d + i * .062; dark.push(both((s) => box(u, .56, s * (z(u, .56) + .001), .014, .17, .012, 0, s * .1))); if (i < 13) dark.push(both((s) => box(u + .02, top(u) - .05, s * .14, .014, .012, .12))); }
  for (const u of v.straps) dark.push(both((s) => tube(Array.from({ length: 14 }, (_, i) => { const y = lerp(low(u) + .06, top(u) - .006, i / 13); return on(u, y).map((v, k) => (k === 2 ? v * s : v)); }), .003, 28, 4)));
  // eight pipes a side, bent up and back out of the engine cover
  if (front) { const y = (u) => my + .02 - (u - .2) * .035, on2 = (u, o) => [u, y(u), -(z(u, y(u)) + o)]; for (let i = 0; i < 6; i++) { const u = .22 + i * .15; dark.push(tube([[u, y(u) + .06, -(z(u, y(u) + .06) - .03)], [u + .05, y(u) + .04, -(z(u, y(u)) + .05)], on2(u + .13, .06)], .026, 12, 8)); } dark.push(tube([.3, .8, 1.3, 1.8, 2.3, 2.8, 3.15, 3.35].map((u) => u * (v.pipe ?? 1)).map((u) => [u, u > 2.2 ? y(2.2) - .05 : y(u), -(Math.max(.4, z(Math.min(u, 2.2), y(Math.min(u, 2.2)))) + (u > 2.2 && u < 3.2 ? .02 : .06)) + (u > 2.2 ? .02 : 0)]), .042, 60, 12)); }
  else for (let i = 0; i < v.pipes; i++) { const u = 1.97 + d + i * .125, y = .8 - i * .012; dark.push(both((s) => tube([[u, y - .02, s * (z(u, y) - .03)], [u + .015, y + .03, s * (z(u, y) + .04)], [u + .06, y + .1, s * (z(u, y) + .06)], [u + .1, y + .16, s * (z(u, y) + .062)]], .021, 12, 8))); }
  // cockpit: a dark hole with a leather edge, the screen, the big wheel, head rest
  const [c0, c1, cw] = [.92 + d, 1.62 + d, .27], cy = .885 + up; dark.push(new THREE.CylinderGeometry(1, 1, .05, 30).scale((c1 - c0) / 2, 1, cw).translate(a - (c0 + c1) / 2, cy + .002, 0)); stuff(LEATHER, new THREE.TorusGeometry(1, .06, 8, 36).rotateX(Math.PI / 2).scale((c1 - c0) / 2, .34, cw).translate(a - (c0 + c1) / 2, cy + .026, 0)); silver(ball(1.78 + d, .97 + up, 0, .24, .13, .17, 20));
  { const rows = []; for (let i = 0; i <= 14; i++) { const q = (i / 14 * 2 - 1), u = .93 + d + .16 * q * q; rows.push([[a - u, cy + .0, q * .25], [a - u - .07, cy + .155 - .03 * q * q, q * .22]]); } glass.push(grid(rows, [1, .3, 0])); chrome.push(tube(rows.map((r) => [a - r[1][0], r[1][1], r[1][2]]), .006, 30, 6)); }
  dark.push(new THREE.TorusGeometry(.19, .012, 8, 34).rotateY(Math.PI / 2).rotateZ(-.35).translate(a - 1.13 - d, .97 + up, 0)); for (let i = 0; i < 4; i++) chrome.push(new THREE.CylinderGeometry(.006, .006, .19, 6).translate(0, .095, 0).rotateX(i * Math.PI / 2 + .78).rotateZ(-.35).translate(a - 1.13 - d, .97 + up, 0));
  // the driver: linen cap, goggles, white overalls
  const hu = 1.44 + d, hy = 1.115 + up; stuff([.75, .73, .68], ball(hu, hy + .02, 0, .115, .118, .097, 18), both((s) => ball(hu + .01, hy - .03, s * .09, .04, .06, .018, 10)), ball(hu + .02, .9 + up, 0, .15, .17, .22, 16), both((s) => [rod([hu, .98 + up, s * .19], [hu - .14, .9 + up, s * .24], .045, 9), rod([hu - .14, .9 + up, s * .24], [1.15 + d, 1.0 + up, s * .17], .036, 9)])); stuff([.55, .3, .2], ball(hu - .035, hy - .03, 0, .098, .098, .076, 16)); dark.push(both((s) => ball(hu - .112, hy + .012, s * .037, .022, .028, .032, 10)), tube([[hu - .1, hy + .012, -.08], [hu + .02, hy + .025, -.112], [hu + .115, hy + .03, 0], [hu + .02, hy + .025, .112], [hu - .1, hy + .012, .08]], .008, 24, 5));
  // axles: trailing arms with their tubes in front, a swinging axle behind; brake drums come with the wheels
  silver(both((s) => [rod([-.2, .4, s * .1], [-.2, .4, s * .5], .04, 12), rod([-.2, .3, s * .1], [-.2, .3, s * .48], .035, 12)])); dark.push(both((s) => [rod([-.2, .4, s * .5], [0, .41, s * .57], .025), rod([-.2, .3, s * .48], [0, .3, s * .57], .025), rod([wb, .38, s * .15], [wb, .37, s * .56], .045, 12), rod([wb - .55, .34, s * .3], [wb, .33, s * .55], .025), rod([wb + .02, .42, s * .18], [wb - .16, .56, s * .42], .02), rod([.24, .46, s * .3], [.08, .38, s * .55], .013)]));
  if (!front) silver(both((s) => ball(.62, .68, s * (z(.62, .68) + .0), .05, .03, .03, 10))); chrome.push(both((s) => [rod([.98 + d, .9 + up, s * .33], [1.0 + d, 1.0 + up, s * .42], .007), new THREE.CylinderGeometry(.052, .052, .016, 20).rotateZ(Math.PI / 2).translate(a - 1.0 - d, 1.02 + up, s * .43)]), new THREE.CylinderGeometry(.05, .05, .02, 20).translate(a - .62, top(.62) + .004, 0));
  // where the number goes: a patch that lies on the skin, once on each side and with its own picture co-ordinates
  const num = [1, -1].map((s) => { const P = [], U = [], I = [], n = 8, u0 = v.num ?? (front ? 2.42 : 1.02 + d), u1 = u0 + .44, y0 = front ? .46 : .4, y1 = y0 + .4; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = lerp(u0, u1, i / n), y = lerp(y0, y1, j / n); P.push(a - u, y, s * (z(u, y) + .005)); U.push(s > 0 ? 1 - i / n : i / n, j / n); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i; I.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g; });
  return { shell: merge(shell, ['position', 'normal', 'color']), cloth: merge(cloth, ['position', 'normal', 'color']), chrome: merge(chrome), dark: merge(dark), pane: merge(glass), lens: null, redLamp: null, spare: null, plates: [], num, ink: !!v.ink };
}

// A wire wheel with a central nut: a bright rim, forty-eight spokes that cross, a finned drum behind. Same parts as steelWheel().
export function wireWheel(r, w) {
  const R = r * .72, L = (pts, n = 40) => new THREE.LatheGeometry(pts.map(([x, z]) => new THREE.Vector2(x, z * w)), n).rotateX(Math.PI / 2);
  const tyre = L([[R, -.34], [R + .008, -.42], [r * .84, -.52], [r * .93, -.5], [r * .975, -.4], [r, -.25], [r, 0], [r, .25], [r * .975, .4], [r * .93, .5], [r * .84, .52], [R + .008, .42], [R, .34]], 56), uv = tyre.attributes.uv, p = tyre.attributes.position; for (let i = 0; i < uv.count; i++) uv.setY(i, Math.hypot(p.getX(i), p.getY(i)) / r);
  const rim = [L([[R, -.38], [R * .96, -.36], [R * .95, -.1], [R * .92, 0], [R * .95, .1], [R * .96, .36], [R, .38]], 48)], hub = .055, spoke = (f, d, z0, z1) => { const A = new THREE.Vector3(Math.cos(f) * hub, Math.sin(f) * hub, z0 * w), B = new THREE.Vector3(Math.cos(f + d) * R * .94, Math.sin(f + d) * R * .94, z1 * w), l = A.distanceTo(B); return new THREE.CylinderGeometry(.0028, .0028, l, 4).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); };
  const spokes = []; for (let i = 0; i < 24; i++) for (const d of [.38, -.38]) spokes.push(spoke(i * Math.PI / 12 + (d > 0 ? 0 : .13), d, i % 2 ? .5 : .1, 0));
  const nut = [L([[0, .72], [.03, .7], [.036, .6], [.04, .5], [.062, .48], [.062, .02]], 20), new THREE.BoxGeometry(.15, .026, .02).translate(0, 0, w * .6)], drum = new THREE.CylinderGeometry(R * .74, R * .74, .06, 32).rotateX(Math.PI / 2).translate(0, 0, -w * .42), back = L([[R * .7, -.24], [R * .1, -.24]], 32);
  return { tyre, rim: merge(rim), hub: merge(spokes), dark: merge([back]), nut: merge(nut), caliper: drum, band: null };
}

// A pressed steel wheel in the colour of the car with a large chrome cap; tall, narrow tyre. Same parts as wheel() in carparts.js.
export function steelWheel(r, w) {
  const R = r * .62, L = (pts, n = 40) => new THREE.LatheGeometry(pts.map(([x, z]) => new THREE.Vector2(x, z * w)), n).rotateX(Math.PI / 2);
  const tyre = L([[R, -.36], [R + .01, -.44], [r * .8, -.52], [r * .92, -.5], [r * .975, -.42], [r, -.33], [r, 0], [r, .33], [r * .975, .42], [r * .92, .5], [r * .8, .52], [R + .01, .44], [R, .36]], 56), uv = tyre.attributes.uv, p = tyre.attributes.position; for (let i = 0; i < uv.count; i++) uv.setY(i, Math.hypot(p.getX(i), p.getY(i)) / r);
  const rim = L([[R * .99, .4], [R * 1.03, .46], [R * .97, .47], [R * .93, .4], [R * .88, .3], [R * .8, .27], [R * .7, .33], [R * .6, .36], [R * .5, .33], [R * .46, .2], [R * .46, 0]], 48), cap = L([[R * .44, .2], [R * .43, .36], [R * .37, .45], [R * .3, .49], [R * .15, .52], [R * .13, .54], [0, .545]], 36);
  const back = L([[0, -.42], [R * .98, -.42], [R * .98, -.3], [0, -.3]], 32), slots = Array.from({ length: 8 }, (_, k) => new THREE.CircleGeometry(R * .055, 12).scale(1.9, 1, 1).translate(0, R * .79, w * .283).rotateZ(k * Math.PI / 4)), bolt = L([[R * .055, .53], [R * .05, .56], [0, .565]], 16), drum = new THREE.CylinderGeometry(R * .8, R * .8, .05, 28).rotateX(Math.PI / 2).translate(0, 0, -w * .4);
  return { tyre, rim: merge([rim]), hub: merge([cap]), dark: merge([back, slots]), nut: bolt, caliper: drum, band: null };
}
