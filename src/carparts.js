// The small parts of a car, made to fit the outlines in shapes.js: wheel arches, what is behind the glass, mirrors, wings
// at the corners, hooks, wheels and brakes. Everything is in the car's own space: forward +x, right +z, the ground y = 0;
// u runs backwards from the front axle (x = a - u).
import * as THREE from 'three';

// ------------------------------------------------------------------------------------------------ curves and surfaces
export { curve } from './curve.js'; import { curve } from './curve.js';
// half a cross-section [z, y] from the bottom centre round to the top centre, rounded off
export function rounded(p, sub = 3) { const o = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]; for (let k = 0; k < sub; k++) { const t = k / sub, f = (q) => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3); o.push([Math.max(0, f(0)), f(1)]); } } o.push(p.at(-1)); return o; }
// asks a swept body where its skin is: how far out at a height, how high at a distance from the middle
export function skin(half) {
  const cross = (h, i, v) => { let r = null; for (let k = 1; k < h.length; k++) { const a = h[k - 1], b = h[k]; if ((a[i] <= v) !== (b[i] <= v)) { const q = a[1 - i] + (b[1 - i] - a[1 - i]) * (v - a[i]) / (b[i] - a[i]); if (r === null || q > r) r = q; } } return r; }, far = (h, i) => h.reduce((m, p) => (p[i] > m[i] ? p : m))[1 - i];
  return { z: (u, y) => { const h = rounded(half(u)); return cross(h, 1, y) ?? Math.max(...h.map((p) => p[0])); }, y: (u, z) => { const h = rounded(half(u)); return cross(h, 0, z) ?? far(h, 0); } };
}
// rows of points into a surface that faces the given way
export function grid(rows, way) {
  const n = rows[0].length, P = rows.flat(2), I = []; for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < n - 1; k++) { const a = i * n + k; I.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const N = g.attributes.normal.array; let s = 0; for (let i = 0; i < N.length; i++) s += N[i] * way[i % 3];
  if (s < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; g.setIndex(I); g.computeVertexNormals(); } return g;
}
// many geometries into one; what a part does not have counts as 0
export function merge(list, keys = ['position', 'normal']) {
  const G = list.flat(9).filter(Boolean).map((g) => (g.index ? g.toNonIndexed() : g)); if (!G.length) return null; const out = new THREE.BufferGeometry(), N = G.reduce((s, g) => s + g.attributes.position.count, 0);
  for (const k of keys) { const n = G.find((g) => g.attributes[k])?.attributes[k].itemSize ?? 1, a = new Float32Array(N * n); let o = 0; for (const g of G) { if (g.attributes[k]) a.set(g.attributes[k].array, o); o += g.attributes.position.count * n; } out.setAttribute(k, new THREE.BufferAttribute(a, n)); } return out;
}
export const both = (f) => [f(1), f(-1)];
// boxes, rods and tubes at [u, y, z]
export function kit(a) {
  const V = (u, y, z) => new THREE.Vector3(a - u, y, z), up = new THREE.Vector3(0, 1, 0);
  return {
    V, box: (u, y, z, su, sy, sz, rz = 0, ry = 0) => { const g = new THREE.BoxGeometry(su, sy, sz); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); return g.translate(a - u, y, z); },
    rod: (p, q, r, n = 7) => { const A = V(...p), B = V(...q), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())); return g.translate(...A.add(B).multiplyScalar(.5).toArray()); },
    tube: (pts, r, n = 26, k = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), n, r, k),
    plate: (pts, z, d = .022) => { const s = new THREE.Shape(pts.map(([u, y]) => new THREE.Vector2(a - u, y))); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, z - d / 2); },
    ball: (u, y, z, x, h, w, n = 14) => new THREE.SphereGeometry(1, n, n - 4).scale(x, h, w).translate(a - u, y, z),
  };
}

// ------------------------------------------------------------------------------------------------ wheel arches
// The lip follows the skin round the wheel, stands out a little and turns in; the liner closes the hole behind it.
export function arch(a, body, bot, u0, r, y0, s, inner) {
  const lip = [], liner = [], n = 34; for (let i = 0; i <= n; i++) {
    const t = -.42 + i / n * (Math.PI + .84), c = Math.cos(t), q = Math.sin(t), at = (dr, dz) => { const u = u0 - c * (r + dr), y = Math.max(bot(u) + .012, y0 + q * (r + dr)); return [a - u, y, s * (body.z(u, y) + dz)]; }; if (y0 + q * r < bot(u0 - c * r) - .03) continue;
    lip.push([at(.06, .002), at(.042, .012), at(.016, .017), at(.004, .01), at(.003, -.05)]); const w = at(.004, -.03); liner.push([w, [w[0], w[1], s * inner]]);
  }
  const wall = new THREE.CircleGeometry(r + .004, 24).translate(a - u0, y0, s * inner); return { lip: grid(lip, [0, 0, s]), dark: [grid(liner, [0, -1, 0]), wall] };
}

// ------------------------------------------------------------------------------------------------ behind the glass
// a deck over the bodywork under the roof, seat, driver, wheel, dash and roll cage; and what sits on the glass
export function inside(a, S, body, cab, base) {
  const K = kit(a), R = S.cab.roof, u0 = R[0][0], u1 = R.at(-1)[0], w0 = curve(S.cab.w0), w1 = curve(S.cab.w1), top = curve(R), dark = [], suit = [], metal = [], peak = R.reduce((p, q) => (q[1] > p[1] ? q : p)), rows = [];
  for (let i = 0; i <= 18; i++) { const u = u0 + .04 + (u1 - u0 - .08) * i / 18, w = w0(u) - .015; rows.push([-1, -.75, -.5, -.25, 0, .25, .5, .75, 1].map((f) => { const y = Math.max(base, body.y(u, Math.abs(f) * w)) + .012; return [a - u, Math.min(y, Math.max(base + .02, cab.y(u, Math.abs(f) * w) - .004)), f * w]; })); } dark.push(grid(rows, [0, 1, 0]));
  const roof = peak[1], hu = peak[0] + .14, hy = roof - .19 + (S.up ?? 0), hz = S.proto ? .2 : -.33 * Math.min(1, w1(hu) / .54), deck = Math.max(base, body.y(hu, .3));
  suit.push(K.ball(hu, hy, hz, .145, .135, .125, 16)); dark.push(K.ball(hu - .012, hy + .012, hz, .138, .05, .117, 14), K.ball(hu + .03, hy - .22, hz, .13, .16, .22)); metal.push(K.ball(hu - .03, hy + .004, hz, .121, .036, .1, 12));
  dark.push(K.box(hu + .2, hy - .1, hz, .07, .42, .4, .16), both((s) => K.box(hu + .11, hy - .01, hz + s * .19, .2, .2, .035))); // seat with its ears
  const du = hu - .5, dy = Math.min(deck + .06, cab.y(du, .3) - .05); dark.push(new THREE.TorusGeometry(.13, .016, 7, 20).rotateY(Math.PI / 2).rotateZ(-.35).translate(a - du, dy, hz), K.box(du, dy, hz, .03, .05, .22, -.35)); suit.push(both((s) => K.rod([hu - .02, hy - .2, hz + s * .19], [du + .03, dy + .02, hz + s * .12], .042)));
  const cu = u0 + (peak[0] - u0) * .3; dark.push(K.box(cu, Math.min(deck + .02, top(cu) - .05), 0, .26, .06, w0(cu) * 1.5));
  // Roofs differ more than seats do: whatever would come through roof, glass or deck is pressed in until it is just beneath.
  const fit = () => { for (const g of [dark.slice(1), suit, metal].flat(9)) { const p = g.attributes.position; let moved = false; for (let i = 0; i < p.count; i++) { const u = a - p.getX(i), y0 = p.getY(i), z0 = Math.abs(p.getZ(i)), low = body.y(u, z0) - .02; if (y0 <= low) continue; let y = low, z = z0; if (u > u0 && u < u1) { y = Math.min(y0, cab.y(u, 0) - .025); z = Math.min(z0, Math.max(.04, cab.z(u, y) - .02)); y = Math.min(y, Math.max(cab.y(u, z), body.y(u, z)) - .015); } if (y !== y0 || z !== z0) { p.setXYZ(i, a - u, y, z * Math.sign(p.getZ(i) || 1)); moved = true; } } if (moved) g.computeVertexNormals(); } return { dark, suit, metal, peak }; };
  if (S.old) { const bu = Math.min(hu + .62, u1 - .62), by = Math.min(hy - .1, top(bu + .1) - .3); dark.push(both((s) => K.box(hu + .22, hy - .2, s * .33, .1, .42, .44, .2)), K.box(bu, (base + by) / 2 - .02, 0, .1, Math.max(.08, by - base + .06), 1.0, .2)); return fit(); }   // low seats without head rests
  if (S.road) { dark.push(both((s) => K.box(hu + .24, hy - .12, s * .33, .1, .5, .46, .2)), both((s) => K.box(hu + .22, hy + .03, s * .33, .08, .13, .25, .2)), K.box(hu + .62, hy - .24, 0, .1, .4, 1.0, .2)); return fit(); }   // seats for five, nothing else
  // roll cage: a hoop behind the driver, one behind the windscreen, bars between them and to the back
  const rib = (u, y) => cab.z(u, y) - .045, hoop = (u, h) => K.tube([[u, base + .02, rib(u, base + .05)], [u, (base + h) / 2, rib(u, (base + h) / 2)], [u, h - .09, rib(u, h - .09)], [u, h - .035, w1(u) * .6], [u, h - .03, 0], [u, h - .035, -w1(u) * .6], [u, h - .09, -rib(u, h - .09)], [u, (base + h) / 2, -rib(u, (base + h) / 2)], [u, base + .02, -rib(u, base + .05)]], .019, 40, 6);
  const mu = hu + .22, mh = top(mu), fu = peak[0] - (peak[0] - u0) * .34, fh = top(fu), tu = Math.min(u1 - .15, mu + .75); suit.push(hoop(mu, mh)); suit.push(both((s) => K.rod([mu, mh - .07, s * w1(mu) * .82], [fu, fh - .06, s * w1(fu) * .8], .018)), both((s) => K.rod([fu, fh - .06, s * w1(fu) * .8], [u0 + .16, Math.max(base, top(u0 + .16) - .05), s * (w0(u0 + .16) - .1)], .018)), both((s) => K.rod([mu, mh - .07, s * w1(mu) * .75], [tu, Math.min(top(tu) - .05, body.y(tu, .3) + .05), s * .36], .018)), K.rod([mu, mh - .08, w1(mu) * .8], [mu, deck, -w1(mu) * .9], .017)); metal.push(...[]);
  return fit();
}

// ------------------------------------------------------------------------------------------------ open sports cars
// No roof: a low screen round the cockpit, a hole on the driver's side only, the hoop behind it with a fairing that runs out to the
// tail. o = S.spyder: { at, r, z: the hole, screen: [middle, how far forward, how far out, height], hoop: [u, top, half width], fin: end of the fairing }
export function spyder(a, o, body) {
  const K = kit(a), { at: c, r: [ru, rz], z: hz } = o, dark = [], trim = [], suit = [], metal = [], deck = (u, z) => body.y(u, Math.abs(z)), ring = (f, n = 40) => Array.from({ length: n + 1 }, (_, i) => f(i / n * Math.PI * 2));
  const rows = [0, .35, .7, 1].map((k) => ring((t) => { const u = c + Math.cos(t) * ru * k, z = hz + Math.sin(t) * rz * k; return [a - u, deck(u, z) + .012, z]; })); dark.push(grid(rows, [0, 1, 0]), K.tube(ring((t) => { const u = c + Math.cos(t) * ru, z = hz + Math.sin(t) * rz; return [u, deck(u, z) + .016, z]; }), .022, 60, 7));
  // the screen: highest in front, lower towards the back, leaning in a little
  const [su, sf, sz, sh] = o.screen, rim = [], foot = []; for (let i = 0; i <= 32; i++) { const t = (i / 32 - .5) * 3.3, k = Math.cos(t), u = su - k * sf, z = Math.sin(t) * sz, h = sh * (.3 + .7 * Math.max(0, k) ** .7), y = deck(u, z); foot.push([a - u, y - .01, z]); rim.push([a - u - h * .75 * Math.max(0, k), y + h, z * (1 - h * .35)]); }
  const glass = grid([foot, rim], [1, 0, 0]); glass.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(glass.attributes.position.count).fill(2), 1)); dark.push(K.tube(rim.map(([x, y, z]) => [a - x, y, z]), .008, 50, 5), K.tube(foot.map(([x, y, z]) => [a - x, y + .012, z]), .011, 50, 5));
  // hoop, head rest, seat, driver, wheel
  const [hu, ht, hw] = o.hoop, d = deck(hu, hz), e = hu - .27, y = ht - .19; dark.push(K.tube([[hu, d - .03, hz - hw], [hu, d + (ht - d) * .6, hz - hw * .94], [hu, ht - .03, hz - hw * .55], [hu, ht, hz], [hu, ht - .03, hz + hw * .55], [hu, d + (ht - d) * .6, hz + hw * .94], [hu, d - .03, hz + hw]], .026, 40, 8), K.box(hu - .045, y, hz, .07, .17, .24), K.box(hu - .05, d + .05, hz, .07, .16, .32));
  trim.push(K.ball(e, y, hz, .145, .135, .125, 18)); dark.push(K.ball(e - .012, y + .012, hz, .138, .05, .117, 14), K.ball(e + .02, y - .2, hz, .12, .12, .2)); metal.push(K.ball(e - .03, y + .004, hz, .121, .036, .1, 12));
  const wu = c - ru * .55, wy = deck(wu, hz) + .035; dark.push(new THREE.TorusGeometry(.125, .016, 7, 20).rotateY(Math.PI / 2).rotateZ(-.35).translate(a - wu, wy, hz)); suit.push(both((s) => K.rod([e, y - .19, hz + s * .17], [wu + .03, wy + .02, hz + s * .11], .042)));
  return { dark, trim, suit, metal, glass, peak: [hu, ht] };
}

// ------------------------------------------------------------------------------------------------ wheels
// Built for the right side (outside is +z) and turned round for the left. uv of the tyre: round the wheel, radius / r.
export function wheel(r, w, { q, o, kind, year }) {
  const R = r * q, sq = kind === 'slick' ? .985 : .97, T = [[q, -.4], [q + .015, -.49], [(q + .93) / 2, -.515], [.93, -.49], [sq, -.44], [1, -.36], [1, 0], [1, .36], [sq, .44], [.93, .49], [(q + .93) / 2, .515], [q + .015, .49], [q, .4]].map(([x, z]) => new THREE.Vector2(x * r, z * w));
  const tyre = new THREE.LatheGeometry(T, 48).rotateX(Math.PI / 2), uv = tyre.attributes.uv, p = tyre.attributes.position; for (let i = 0; i < uv.count; i++) uv.setY(i, Math.hypot(p.getX(i), p.getY(i)) / r);
  const lathe = (pts, n = 36) => new THREE.LatheGeometry(pts.map(([x, z]) => new THREE.Vector2(x * R, z * w)), n).rotateX(Math.PI / 2);
  const rim = [lathe([[1, .44], [1.0, .5], [.965, .5], [.945, .45], [.92, .36], [.9, .1], [.9, -.44], [1, -.46]])], dark = [], metal = [];
  // a spoke that gets narrower in the middle and curves in towards the hub
  const spoke = (w0, wm, w1, ang, r0 = .13, r1 = .95, deep = .17, thick = .03) => { const g = new THREE.BoxGeometry(1, 1, thick, 8, 1, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const t = P.getX(i) + .5, side = P.getZ(i) > 0, b = t < .5 ? w0 + (wm - w0) * (t * 2) ** .7 : wm + (w1 - wm) * (t * 2 - 1) ** 1.6; P.setXYZ(i, (r0 + (r1 - r0) * t) * R, P.getY(i) * b * (side ? .72 : 1), P.getZ(i) + w * (.42 - deep * (1 - t) ** 1.3)); } g.computeVertexNormals(); return g.rotateZ(ang); };
  if (o.disc) rim.push(lathe([[0, .47], [.3, .475], [.7, .47], [.97, .455]])); else if (o.fan) { rim.push(lathe([[0, .44], [.3, .44], [.32, .41], [.32, .3]])); for (let k = 0; k < 24; k++) rim.push(new THREE.BoxGeometry(R * .68, .012, .055).rotateX(.75).translate(R * .62, 0, w * .4).rotateZ(k * Math.PI / 12)); }
  else for (let k = 0; k < o.n; k++) { const t = k * 2 * Math.PI / o.n; if (o.twin) rim.push(...[-1, 1].map((s) => spoke(r * .09, r * .085, r * .13, t + s * .175, .14, .97, .13))); else if (o.y) rim.push(spoke(r * .13, r * .085, r * .1, t, .12, .55), spoke(r * .06, r * .045, r * .07, t + .15, .46, .96, .085), spoke(r * .06, r * .045, r * .07, t - .15, .46, .96, .085)); else if (o.n > 12) rim.push(spoke(r * .04, r * .026, r * .036, t)); else if (o.n > 7) rim.push(spoke(r * .075, r * .045, r * .065, t)); else rim.push(spoke(r * .2, r * .13, r * .21, t)); }
  if (!o.disc) rim.push(lathe([[0, .3], [.12, .3], [.2, .275], [.235, .22], [.235, -.1]], 24)); if (o.n > 12 || kind === 'gravel' && !o.disc) for (let k = 0; k < 5; k++) metal.push(new THREE.CylinderGeometry(R * .024, R * .024, .02, 6).rotateX(Math.PI / 2).translate(Math.cos(k * 1.2566 + (o.twin ? .63 : 0)) * R * (o.twin ? .19 : .165), Math.sin(k * 1.2566 + (o.twin ? .63 : 0)) * R * (o.twin ? .19 : .165), w * .3));
  const nut = new THREE.CylinderGeometry(R * (o.twin ? .12 : .085), R * (o.twin ? .13 : .1), w * .12, o.twin ? 24 : 6).rotateX(Math.PI / 2).translate(0, 0, w * (o.disc ? .47 : .32)), big = o.twin ? .6 : year > 1980 ? .78 : .62;
  // the brake disc: two faces with a gap, a dark bell, holes or slots
  metal.push(both((s) => new THREE.RingGeometry(R * .36, R * big, 40).rotateY(s > 0 ? 0 : Math.PI).translate(0, 0, w * .02 + s * .014)), new THREE.CylinderGeometry(R * big, R * big, .028, 40, 1, true).rotateX(Math.PI / 2).translate(0, 0, w * .02)); dark.push(lathe([[.24, .16], [.37, .12], [.37, .02]], 24)); for (let k = 0; k < 12; k++) dark.push(new THREE.BoxGeometry(R * (big - .42), R * .02, .031).translate(R * (big + .38) / 2, 0, 0).rotateZ(.35 + k * Math.PI / 6).translate(0, 0, w * .02));
  // the caliper stands still, behind the axle at the front and before it at the rear
  const arc = new THREE.Shape(); arc.absarc(0, 0, R * (big + .07), -.52, .52, false); arc.absarc(0, 0, R * (big - .24), .52, -.52, true); const caliper = new THREE.ExtrudeGeometry(arc, { depth: .075, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 1, curveSegments: 10 }).translate(0, 0, -.037);
  return { tyre, rim: merge(rim), hub: merge(metal), dark: merge(dark), nut, caliper, band: new THREE.RingGeometry(r * (q + .1), r * (q + .15), 48).translate(0, 0, w * .515 + .002) };
}
// Lets go of what belongs to one car. keep: its materials stay, and with them the compiled programs, for the next car like it; the pictures on it go in any case.
export const release = (own, keep) => { for (const o of own) { if (keep && o.isMaterial) continue; o.dispose(); if (keep && o.isTexture && o.image?.getContext) o.image.width = o.image.height = 0; } };
