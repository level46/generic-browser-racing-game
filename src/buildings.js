// The buildings round a circuit: ground plans, heights and kinds are in the data (data.built: [kind, height given, roof shape, wall colour,
// roof colour], see tools/invent.py). The rest is what is usual there.
import * as THREE from 'three';
import { Builder, patch } from './world.js';

// no façade is as loud as a pure colour
const quiet = (c) => { const q = new THREE.Color(c), h = q.getHSL({}, THREE.SRGBColorSpace); return h.s > .5 ? q.setHSL(h.h, .5, h.l + (.5 - h.l) * .3, THREE.SRGBColorSpace) : q; };
const PLASTER = ['#efeae0', '#e6dcc6', '#f3f1ea', '#dfd3bd', '#d8d9d4', '#e3c9a0'], SOUTH = ['#ead9b5', '#e4b98f', '#f1e8d6', '#dba585', '#e9e4da', '#f0dcc0'], NORTH = ['#97352a', '#a23d2e', '#e6e2d6', '#e0b640'];
const WALLS = { track01: SOUTH, track05: SOUTH, track12: SOUTH, track16: SOUTH, track15: NORTH, track14: NORTH, track19: PLASTER, track20: PLASTER, track21: PLASTER, track21back: PLASTER, track18: PLASTER, track17: PLASTER, track02: PLASTER, track08: PLASTER, default: ['#a9705a', '#d6c8b0', '#e3dfd5', '#b88672', '#cfcabf', '#ece7da'] };
const RED = ['#a3573d', '#8f4a36', '#b06a4c', '#7c4a3c'], SLATE = ['#4a4d53', '#565557', '#3f4349', '#5d5a58'];
const ROOFS = { track15: ['#eef2f6', '#e2e8ef'], track13: SLATE, track11: SLATE, track10: SLATE, ...Object.fromEntries(['track01', 'track05', 'track12', 'track16', 'track19', 'track20', 'track21', 'track21back', 'track02', 'track07'].map((id) => [id, RED])), default: ['#6d4438', '#5a5753', '#7a4b3b', '#4b4d52'] };
const SHEDS = ['#dfe2e2', '#c5cbce', '#eeece6', '#9fb0ba', '#b7c2b4'];
// kind: [number in the shader, metres per bay, metres per storey (0: one storey as high as the walls)]
const KIND = { house: [1, 3.3, 2.8], flats: [2, 3.1, 3.05], office: [3, 1.7, 3.5], shed: [4, 5.4, 0], garage: [5, 3, 0], barn: [6, 4.5, 0], pit: [7, 5.6, 4.1], tower: [8, 2, 3.2], church: [9, 4, 0], glass: [10, 1.3, 1.1], timber: [11, 2.3, 2.7], stand: [4, 5.4, 0] }, TILES = 20, FELT = 21, METAL = 22;

// STILL, for the realistic look: the number of a house comes a hair different to every pixel, and what is drawn by chance from it would flicker
const FACE = `{ float w = 0., code = floor(vB.x / 64. + .001), top = vB.x - code * 64., near = clamp(1.25 - 2.2 * max(fwidth(vF.x) * vB.z, fwidth(vF.y) * vB.w), 0., 1.) ; vec3 base = diffuseColor.rgb;
  if (code < 19.5 && vF.y < top && vF.y > -.05) {
    vec2 cell = floor(vF), f = fract(vF); float x = (f.x - .5) * vB.z, y = f.y * vB.w, ax = abs(x), r = h21(cell + vB.y * 91.), g0 = step(vF.y, 1.), s = vB.y; vec3 c = base, dark = vec3(.035, .045, .055);
    #define BOX(hw, lo, hi) (step(ax, hw) * step(lo, y) * step(y, hi))
    if (code < 1.5) {                                             // house: windows with frames, some with shutters, one door
      float door = g0 * step(abs(cell.x - floor(s * 3.)), .1) * step(.4, s), win = step(.16, r) * (1. - door); c = mix(c, vec3(.86, .85, .8), BOX(.64, .82, 2.24) * win); w = BOX(.53, .92, 2.12) * win * step(.035, ax) * step(.03, abs(y - 1.66));
      if (s > .52) c = mix(c, s > .76 ? vec3(.12, .22, .17) : vec3(.3, .16, .1), step(.66, ax) * step(ax, 1.16) * step(.86, y) * step(y, 2.18) * win * (.8 + .2 * step(.5, fract(y * 9.))));
      c = mix(c, mix(vec3(.23, .1, .06), vec3(.08, .13, .17), step(.7, s)), BOX(.5, 0., 2.1) * door);
    } else if (code < 2.5) {                                      // flats: rows of windows, balconies in some columns, shops below
      float col = h21(vec2(cell.x, s * 57.)), bal = step(.62, col) * (1. - g0), shop = g0 * step(.45, s) * step(1.5, top);
      w = mix(BOX(.55, .85, 2.3), BOX(.85, .08, 2.3), bal); c = mix(c, base * 1.12, mix(BOX(.67, .72, 2.42), BOX(.95, .0, 2.42), bal)); w *= step(.03, abs(x)); c = mix(c, base * .62, bal * BOX(1.35, 2.86, 3.05)); float rail = bal * BOX(1.35, .0, .95); c = mix(c, vec3(.8), rail * max(step(.86, y), step(.55, fract(x * 7.)))); w *= 1. - rail * max(step(.86, y), step(.55, fract(x * 7.)));
      float sw = BOX(vB.z * .44, .35, 2.45); w = mix(w, sw, shop); c = mix(c, mix(vec3(.45, .1, .08), vec3(.1, .2, .32), step(.5, col)), shop * step(2.5, y) * step(y, 2.95));
    } else if (code < 3.5) { w = step(ax, vB.z * .5 - .045) * step(.95, y) * step(y, vB.w - .55); c = mix(c, base * .82, step(vB.w - .2, y));   // offices, hotels: bands of glass
    } else if (code < 4.5) {                                      // sheds: folded metal, roller doors, a row of high windows
      c *= .9 + .1 * mix(.5, step(.5, fract(vF.x * vB.z * 2.4)), near); float d = step(.74, r) * step(4.6, vB.w); c = mix(c, vec3(.36, .4, .43) * (.8 + .2 * step(.3, fract(y * 3.2))), BOX(1.9, 0., 3.9) * d); w = step(.5, s) * step(ax, vB.z * .42) * step(vB.w - 1.7, y) * step(y, vB.w - .8) * step(5.2, vB.w); c = mix(c, base * .55, step(y, .5));
    } else if (code < 5.5) { c = mix(c, mix(vec3(.8), vec3(.24, .3, .33), step(.5, s)) * (.86 + .14 * step(.18, fract(y * 2.6))), BOX(1.2, 0., 2.1) * step(.5, r));
    } else if (code < 6.5) { c *= .78 + .22 * mix(.5, step(.12, fract(vF.x * vB.z * 3.5)), near); c = mix(c, base * .35, BOX(1.7, 0., 3.4) * step(.7, r));
    } else if (code < 7.5) {                                      // the pit building: open garages, a glazed floor above
      if (g0 > .5) { float open = BOX(2.45, 0., 3.1); c = mix(c, step(.3, r) > .5 ? vec3(.03) + .1 * step(2.2, y) : vec3(.62, .65, .67) * (.8 + .2 * step(.25, fract(y * 3.))), open); c = mix(c, vec3(.75, .07, .06), step(3.3, y) * step(y, 3.8)); } else { w = step(ax, vB.z * .5 - .05) * step(.03, abs(ax - vB.z * .25)) * step(.8, y) * step(y, vB.w - .5); c = mix(c, vec3(.75), step(.68, y) * step(y, .78)); }
    } else if (code < 8.5) { w = vF.y > top - 1.02 ? step(ax, vB.z * .5 - .05) * step(.8, y) * step(y, vB.w - .3) : BOX(.4, 1., 2.) * step(.5, r);
    } else if (code < 9.5) { float t = 2.2 + vB.w * .42, a = y < t ? step(ax, .5) * step(2.2, y) : step(length(vec2(x, y - t)), .5); w = a; c = mix(c, base * 1.15, (y < t ? step(ax, .68) * step(2., y) : step(length(vec2(x, y - t)), .68)) * (1. - a));
    } else if (code > 10.5) {                                     // half-timbered: dark beams, braces in some fields, small windows between them
      float hb = vB.z * .5, win = step(.34, r), dg = step(r, .34) * step(abs(abs(x) - (y - .2) / (vB.w - .4) * hb), .085), beam = max(max(step(hb - .085, ax), step(vB.w - .2, y)), max(step(y, .1), max(dg, step(abs(y - .78), .06) * (1. - g0) )));
      w = BOX(.44, .9, 1.95) * win * step(.03, ax) * step(.028, abs(y - 1.5)); c = mix(c, vec3(.88, .87, .82), BOX(.53, .82, 2.03) * win); c = mix(c, s > .6 ? vec3(.16, .085, .05) : s > .3 ? vec3(.09, .07, .06) : vec3(.27, .1, .06), beam * (1. - w) * mix(.55, 1., near)); float door = g0 * step(abs(cell.x - floor(s * 3.)), .1); c = mix(c, vec3(.13, .16, .11), BOX(.5, 0., 2.1) * door); w *= 1. - door;
    } else { w = step(ax, vB.z * .5 - .04) * step(.04, y); }
    c *= 1. - .22 * smoothstep(.7, 0., vF.y * vB.w) - .1 * vn(vec2(vF.x * vB.z * .35, vF.y * vB.w * .12) + s * 40.);
    vec3 V = normalize(cameraPosition - vW), n = normalize(cross(dFdx(vW), dFdy(vW))); float fr = .16 + .6 * pow(1. - abs(dot(V, n)), 3.); vec3 glass = mix(dark + .1 * step(.6, r) * vec3(.9, .85, .75), uAir, fr);
    c = mix(c, glass, w); diffuseColor.rgb = mix(mix(base * .93, glass, code > 2.5 && code < 3.5 || code > 9.5 && code < 10.5 ? .5 : code < 2.5 ? .16 : .05), c, near); vGlow = w * step(.55, h21(cell + s * 17.)) * mix(.35, 1., near);
  } else if (code < 20.5 && code > 19.5) diffuseColor.rgb *= (1. - .2 * near * step(.8, fract(vF.y * 3.))) * (.86 + .2 * vn(vF * 1.4)) * (1. - .08 * near * step(.5, fract(vF.x * 4. + .5 * floor(vF.y * 3.))));
  else if (code > 21.5) diffuseColor.rgb *= 1. - .16 * near * step(.86, fract(vF.x * 1.6)); else if (code > 20.5) diffuseColor.rgb *= .84 + .24 * vn(vF * .7); }`;
const STILL = FACE.replace(/vB\.y/g, '(floor(vB.y * 512. + .5) / 512.)');

export function* buildings(w) {
  const T = w.track.id, B = new Builder(['aB', 4]), col = (L) => L.map((c) => new THREE.Color(c)), walls = col(WALLS[T] ?? WALLS.default), roofs = col(ROOFS[T] ?? ROOFS.default), sheds = col(SHEDS), felt = col(T === 'track15' ? ROOFS.track15 : ['#8d8b86', '#9c9a94', '#77777a']), white = new THREE.Color('#dcdcd6'), post = new THREE.Color('#6b7074'), brick = new THREE.Color('#7c4a3c');
  const town = T === 'track01', plain = [0, 0, 1, 1];
  let no = -1; const one = (b, no) => {
    const [H, stand] = b, [tag, , shape, wallC, roofC] = w.d.built?.[no] ?? ['house', 0, '', '', ''], P = []; for (let k = 2; k < b.length; k += 2) P.push([b[k], b[k + 1]]); if (stand && w.drawn.has(b)) return;
    const seed = Math.abs(Math.sin(P[0][0] * 12.9898 + P[0][1] * 78.233) * 43758.5453) % 1, pick = (L, k = 1) => L[Math.floor(seed * 997 * k) % L.length], ys = P.map((p) => w.height(p[0], p[1])), lo = Math.min(...ys), hi = Math.max(...ys), y0 = Math.min(lo, ...P.map((p) => w.stand(p[0], p[1]))) - 1.5, y1 = Math.max(lo + H, hi + 2.2), g = hi - lo < 2.2 ? hi : lo; w.feet?.push(...P.map((p) => [p[0], y0, p[1]]));
    let A = 0, cx = 0, cz = 0; P.forEach((p, k) => { const q = P[(k + 1) % P.length], c = p[0] * q[1] - q[0] * p[1]; A += c / 2; cx += (p[0] + q[0]) * c / 6; cz += (p[1] + q[1]) * c / 6; }); cx /= A; cz /= A; const size = Math.abs(A);
    // the box round the plan, along its longest wall: [centre, direction, half length, half width]
    const E = P.map((p, k) => { const q = P[(k + 1) % P.length]; return [q[0] - p[0], q[1] - p[1], Math.hypot(q[0] - p[0], q[1] - p[1])]; }), m = E.reduce((a, e) => (e[2] > a[2] ? e : a)); let d = [m[0] / m[2], m[1] / m[2]]; const span = (d) => { const s = P.map((p) => p[0] * d[0] + p[1] * d[1]); return [Math.min(...s), Math.max(...s)]; };
    if (span(d)[1] - span(d)[0] < span([-d[1], d[0]])[1] - span([-d[1], d[0]])[0]) d = [-d[1], d[0]]; const n = [-d[1], d[0]], [a0, a1] = span(d), [c0, c1] = span(n), L = (a1 - a0) / 2, W = (c1 - c0) / 2, mid = [(a0 + a1) / 2, (c0 + c1) / 2], full = size / (4 * L * W), at = (a, c) => [d[0] * (mid[0] + a) + n[0] * (mid[1] + c), d[1] * (mid[0] + a) + n[1] * (mid[1] + c)];
    const kind = tag === 'canopy' ? tag : tag === 'timber' ? 'house' : tag === 'cloister' ? 'church' : KIND[tag] ? tag : 'house', metal = ['shed', 'stand', 'barn'].includes(kind), wall = wallC ? quiet(wallC) : (metal && kind !== 'barn' || kind === 'pit' ? pick(sheds) : kind === 'office' ? pick([...sheds, ...walls]) : kind === 'glass' ? white : pick(walls)).clone().multiplyScalar(.93 + .12 * ((seed * 31) % 1));
    if (kind === 'canopy') {                                         // a roof on posts: petrol stations, paddock shelters
      const slab = (y, c) => { const ix = P.map((p) => B.v(p[0], y, p[1], c, p[0], p[1], { aB: plain })); for (const f of THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(...p)), [])) B.ix.push(ix[f[0]], ix[f[2]], ix[f[1]]); }; slab(y1, wall); slab(y1 - .4, white);
      P.forEach((p, k) => { const q = P[(k + 1) % P.length], v = (r, y) => B.v(r[0], y, r[1], wall, 0, 0, { aB: plain }); B.quad(v(p, y1 - .4), v(p, y1), v(q, y1), v(q, y1 - .4)); const e = [p[0] + (cx - p[0]) * .1, p[1] + (cz - p[1]) * .1], gy = w.height(...e) - .3; if (E[k][2] > 2) post3(e[0], gy, e[1], y1 - .4); }); return;
    }
    // a pitched roof covers the whole box round the plan: of a house below the road its corner could lie on the road
    const lies = () => { for (const s of [1, -1]) for (let e = -1; e <= 1; e += 1 / Math.ceil(L)) if (w.onRoad(...at(e * (L + .4), s * (W + .4)), .2, -1, y1 - 3.2)) return true; for (const s of [1, -1]) for (let e = -1; e <= 1; e += 1 / Math.ceil(W)) if (w.onRoad(...at(s * (L + .4), e * (W + .4)), .2, -1, y1 - 3.2)) return true; return false; };
    const pitched = full > .66 && P.length <= 12 && shape !== 'flat' && (shape ? true : ['house', 'barn', 'church'].includes(kind) || kind === 'garage' && size < 60 && seed > .45 || metal && W < 24 && P.length <= 6) && !lies(), flat = !pitched, par = flat && kind !== 'garage' && kind !== 'glass' ? .55 : 0, [code, bay, st] = KIND[tag === 'timber' ? tag : kind], usable = Math.max(1.8, y1 - par - g), N = st ? Math.max(1, Math.min(60, Math.round(usable / st))) : 1, fh = usable / N;
    P.forEach((p, k) => { const q = P[(k + 1) % P.length], l = E[k][2], nb = l < bay * .55 ? 0 : Math.max(1, Math.round(l / bay)), aB = [(nb ? code : 0) * 64 + N, seed, nb ? l / nb : 1, fh], V = (r, y, u) => B.v(r[0], y, r[1], wall, u, (y - g) / fh, { aB }); B.quad(V(p, y0, 0), V(p, y1, 0), V(q, y1, nb), V(q, y0, nb)); });
    const roof = roofC ? quiet(roofC) : metal ? pick(sheds, 3).clone().multiplyScalar(.8) : pick(roofs, 3);
    if (pitched) {
      const o = metal ? .15 : kind === 'garage' ? .15 : .42, rise = metal ? Math.min(3, W * .22) : kind === 'church' ? W * 1.05 : Math.min(4.6, W * (.62 + .22 * seed)), hip = shape === 'hipped' || shape === 'pyramidal' || !shape && kind === 'house' && seed > .72, inL = shape === 'pyramidal' ? L : hip ? Math.min(L, W) * .95 : 0, yr = y1 + rise, drop = rise / W * o, code2 = [(metal ? METAL : TILES) * 64, seed, 1, 1], up = Math.hypot(W + o, rise);
      const V = (a, c, y, u, v) => { const p = at(a, c); return B.v(p[0], y, p[1], roof, u, v, { aB: code2 }); }, oa = L + o * (hip ? 1 : .8), ra = hip ? Math.max(0, L - inL) : oa;
      for (const s of [1, -1]) B.quad(V(-oa * s, (W + o) * s, y1 - drop, 0, 0), V(-ra * s, 0, yr, oa - ra, up), V(ra * s, 0, yr, oa + ra, up), V(oa * s, (W + o) * s, y1 - drop, oa * 2, 0));
      for (const s of [1, -1]) if (hip) B.ix.push(V(oa * s, (W + o) * s, y1 - drop, 0, 0), V(ra * s, 0, yr, W, up), V(oa * s, -(W + o) * s, y1 - drop, W * 2, 0)); else { const G = (c, y) => { const p = at(L * s, c * s); return B.v(p[0], y, p[1], wall, 0, 0, { aB: plain }); }; B.ix.push(G(W, y1), G(0, yr), G(-W, y1)); }
      if (kind === 'house' && seed < .8 && size > 50) { const p = at(L * (seed - .4), W * .28); B.box(p[0], yr - .1, p[1], .62, 1.9, .62, seed > .4 ? brick : wall, Math.atan2(d[1], d[0])); fill(plain); }
    } else {
      const top = y1 - par, c = roofC ? roof : ['house', 'garage'].includes(kind) && !town ? pick(felt, 3) : town && seed > .55 ? roof : pick(felt, 3), ix = P.map((p) => B.v(p[0], top, p[1], c, p[0], p[1], { aB: [(kind === 'glass' ? KIND.glass[0] : FELT) * 64 + 60, seed, 1, 1] })); for (const f of THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(...p)), [])) B.ix.push(ix[f[0]], ix[f[2]], ix[f[1]]);
      if (size > 220 && inside(P, cx, cz) && kind !== 'glass') { const r = Math.atan2(d[1], d[0]), k = Math.min(1, Math.sqrt(size) / 24); B.box(cx, top + 1.1, cz, 5 * k, 2.2, 3.4 * k, wall, r); fill(plain); if (size > 500) for (const s of [-1, 1]) { const p = at(L * .45 * s, W * .2); if (inside(P, ...p)) { B.box(p[0], top + .6, p[1], 2.6, 1.2, 1.8, post, r); fill(plain); } } }
    }
    if (tag === 'church' && size > 90) { const p = at(-L + Math.min(3, W * .6), 0), r = Math.atan2(d[1], d[0]), s = Math.min(5.5, W * 1.1), h = H * 1.9; B.box(p[0], (y0 + lo + h) / 2, p[1], s, lo + h - y0, s, wall, r); fill(plain); const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [p[0] + (d[0] * i + n[0] * j) * s * .55, p[1] + (d[1] * i + n[1] * j) * s * .55]), v = (q, y) => B.v(q[0], y, q[1], roof, 0, 0, { aB: plain }); C.forEach((q, i) => B.ix.push(v(q, lo + h), v(p, lo + h + s * 1.7), v(C[(i + 1) % 4], lo + h))); }
  };
  for (const b of w.d.buildings) { no++; if (w.track.part && no % 6 === 5) yield; one(b, no); }
  // boxes come without the extra values: give them some
  function fill(v) { const a = B.extra.aB.a; while (a.length < B.p.length / 3 * 4) a.push(...v); }
  function post3(x, a, z, c) { B.box(x, (a + c) / 2, z, .28, c - a, .28, post); fill(plain); }
  const paint = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'bld2', uniforms: { uNight: w.u.uNight, uAir: { value: new THREE.Color(w.mood.hor).multiplyScalar(.9) } }, attrs: 'attribute vec4 aB; varying vec4 vB; varying vec2 vF;', vert: 'vB = aB; vF = uv;', head: 'varying vec4 vB; varying vec2 vF; uniform float uNight; uniform vec3 uAir; float vGlow = 0.;', frag: FACE, emissive: 'totalEmissiveRadiance += vGlow * uNight * vec3(1., .72, .38) * .85;', film: { frag: STILL } });
  for (const b of [B]) if (b.ix.length) { w.add(b.geo(true), paint, { cast: true }); if (w.track.part) yield; }
}
const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
