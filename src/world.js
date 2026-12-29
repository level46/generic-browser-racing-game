// The circuit in 3D from data/<id>.json and its ground map: terrain, road, kerbs, barriers, buildings, stands,
// trees, sky and light. Everything is generated here; there are no model or texture files.
import { treeAt } from './roadside.js';
import * as THREE from 'three';
import { squareAt, sheetUV } from './strip.js'; import { shutsOf } from './track.js'; import { ways, marks, LANES, PAINT } from './ways.js'; import { bridges, sides, beside, onSide, wedges, level } from './bridges.js';
import { buildings } from './buildings.js';
import { placeStands } from './stands.js';
import { SPONSORS } from './cars.js'; import { L } from './i18n.js';
import { LOOK, DRY, ALPINE, TREES, walls, boulders, crowd, people, GUEST } from './stage.js';
import { REAL, Sun, MILD } from './film.js'; import { LIGHT, DULL, skyMaterial } from './sky.js'; import { TILE, READ, COAT } from './matter.js'; import { Flora, Stock, KEEP, KEPT } from './flora.js'; import { HEAD, land as earth, LIT, ROAD, ROADLIT } from './ground.js';

// what an overcast sky does to each time of day
export const GREY = { day: { top: 0x7d868e, hor: 0xa4abb0, fog: 0x9aa2a8, sky: 0xc3cbd1 }, evening: { top: 0x484b58, hor: 0x8d827e, fog: 0x80777a, sky: 0xa3a0a6 }, night: { top: 0x05070c, hor: 0x0f141d, fog: 0x0c1119, sky: 0x59657f } };
export const MOODS = {
  day: { sun: [.45, .72, .3], sunC: 0xfff2dc, sunI: 3.4, sky: 0xd3e4f2, ground: 0x98a080, hemi: 2.1, top: 0x3f7fc4, hor: 0xc9dbe6, fog: 0xc3d4de, far: 2600, cloud: .55, night: 0 },
  evening: { sun: [-.86, .2, .42], sunC: 0xffb070, sunI: 3.6, sky: 0xc6c2cc, ground: 0x94847a, hemi: 1.6, top: 0x35508c, hor: 0xf4b27c, fog: 0xd9a886, far: 2200, cloud: .7, night: .35 },
  night: { sun: [.3, .75, -.5], sunC: 0x9db4e6, sunI: .5, sky: 0x4a5b80, ground: 0x2a2e36, hemi: 1.25, top: 0x070b16, hor: 0x1d2a44, fog: 0x121a2b, far: 1300, cloud: .3, night: 1 }
};
// the drift comic: a lavender sky without clouds, hills in haze behind everything
const DRIFT = { day: { top: 0x7d8acb, hor: 0xc9d2f2, fog: 0xc4d3e4, hill: 0x6fa0a6 }, evening: { top: 0x6a5f9e, hor: 0xf6bfa6, fog: 0xe6b3aa, hill: 0x8a6f94 }, night: { top: 0x0b0d26, hor: 0x2a2f5e, fog: 0x1c2145, hill: 0x141a38 } };
const KERBS = { track03: ['#1f8a4c', '#f5d33a'], track04: ['#1d5fd1', '#f5d33a'], track05: ['#e8631c', '#f3f1ea'], track06: ['#1d5fd1', '#f5d33a'], track08: ['#1d5fd1', '#f3f1ea'], track10: ['#2b2e33', '#f3f1ea'], track11: ['#f3f1ea', '#dcd8c8'], track12: ['#1f8a4c', '#f3f1ea'], track13: ['#1d5fd1', '#f3f1ea'] };
const NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = mod(floor(p), 251.), j = mod(i + 1., 251.), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(vec2(j.x, i.y)), f.x), mix(h21(vec2(i.x, j.y)), h21(j), f.x), f.y); }
float fbm(vec2 p){ return vn(p) * .5 + vn(p * 2.1 + 7.) * .28 + vn(p * 4.3 + 3.) * .15 + vn(p * 9.1) * .07; }`;

// three.js lights (187 does, 169 did not) matte materials with the scene's surroundings too. Here only paint, glass and metal get
// that light; the moods (MOODS) are made for land, trees and houses that have the sun and the sky alone, and it would make them pale.
const matte = (s) => { for (const k of ['vertexShader', 'fragmentShader']) s[k] = `#undef USE_ENVMAP\n#undef ENVMAP_TYPE_PMREM\n${s[k]}`; };
// The realistic look (REAL.on) puts something of its own in the same places: film = { attrs, vert, head, frag, rough, emissive, uniforms } as for patch(), and
// lit: once the light is known; tile, size, grain: what the thing is made of (matter.js), if its colour is to be kept. bumpW is the slope of the surface in the world.
const real = (s, mat, f = {}) => {
  const { tile = 'plaster', size = 1.9, grain = mat.map ? .3 : .6 } = f, at = (k, a, b) => { s[k] = s[k].replace(`#include <${a}>`, `#include <${a}>\n${b}`); }; mat.userData.real = true; Object.assign(s.uniforms, REAL.u, f.uniforms);
  at('vertexShader', 'common', `varying vec3 vW;\n${f.attrs ?? ''}`); at('vertexShader', 'project_vertex', `{ vec4 q = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n vW = (modelMatrix * q).xyz; }\n${f.vert ?? ''}`);
  at('fragmentShader', 'common', `${REAL.low ? '#define LOW\n' : ''}varying vec3 vW;\n${NOISE}\n${READ}\n${COAT}\n${f.dirt ? 'uniform vec3 uDust; uniform float uDirt; float mud = 0.;' : ''}\n${f.head ?? ''}`); at('fragmentShader', 'color_fragment', `${f.frag ?? ''}\n${f.dirt ?? ''}\n${f.bare ? '' : `coat(diffuseColor.rgb, ${TILE[tile]}., ${size.toFixed(2)}, ${grain.toFixed(2)});`}`); at('fragmentShader', 'emissivemap_fragment', f.emissive ?? ''); at('fragmentShader', 'roughnessmap_fragment', f.rough ?? '');
  at('fragmentShader', 'normal_fragment_maps', 'normal = normalize(normal + (viewMatrix * vec4(bumpW, 0.)).xyz);'); at('fragmentShader', 'lights_fragment_maps', f.dim ? 'iblIrradiance = vec3(0.);' : ''); at('fragmentShader', 'lights_fragment_end', f.lit ?? '');
};
const tag = (key) => key + (REAL.on ? REAL.low ? '+rl' : '+r' : '');      // the drawn looks keep the shaders they always had
// smooth: moves by itself, so nothing may lie on it that belongs to a place
THREE.MeshLambertMaterial.prototype.onBeforeCompile = function (s) { matte(s); if (REAL.on && !this.userData.smooth) real(s, this, this.userData.film); else this.userData.real = REAL.on; };
THREE.MeshLambertMaterial.prototype.customProgramCacheKey = function () { const f = this.userData.film; return tag('matte' + (this.userData.smooth ? '-' : '') + (REAL.on && f ? JSON.stringify(f) : '') + (REAL.on && this.map ? 'm' : '')); };

// add code to a built-in material: declarations + what runs after the base colour is known
// film: what the realistic look does instead (see real); null: it changes nothing there
export function patch(mat, { attrs = '', vert = '', frag = '', head = '', uniforms = {}, key, emissive = '', rough = '', film }) {
  mat.onBeforeCompile = (s) => {
    if (mat.isMeshLambertMaterial) matte(s); if (REAL.on && film !== null) { const f = typeof film === 'function' ? film() : film; return real(s, mat, { attrs, vert, frag, head, emissive, rough, ...f, uniforms: { ...uniforms, ...f?.uniforms } }); } mat.userData.real = REAL.on; Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${attrs}`).replace('#include <project_vertex>', `#include <project_vertex>\n vW = (modelMatrix * vec4(transformed, 1.)).xyz;\n${vert}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${NOISE}\n${head}`).replace('#include <color_fragment>', `#include <color_fragment>\n${frag}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emissive}`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`);
  };
  mat.customProgramCacheKey = () => (film === null ? key : tag(key)); return mat;
}
const rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class Builder {                                              // quads and triangles into one geometry
  constructor(...extra) { this.p = []; this.c = []; this.uv = []; this.ix = []; this.extra = Object.fromEntries(extra.map(([k, n]) => [k, { n, a: [] }])); }
  v(x, y, z, c, u = 0, v = 0, ex) { this.p.push(x, y, z); if (c) this.c.push(c.r, c.g, c.b); this.uv.push(u, v); if (ex) for (const k in ex) { const e = ex[k]; Array.isArray(e) ? this.extra[k].a.push(...e) : this.extra[k].a.push(e); } return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.ix.push(a, b, c, a, c, d); }
  geo(flat) {
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    for (const k in this.extra) g.setAttribute(k, new THREE.Float32BufferAttribute(this.extra[k].a, this.extra[k].n)); g.setIndex(this.ix); if (flat) g = g.toNonIndexed(); g.computeVertexNormals(); return g;
  }
  box(cx, cy, cz, sx, sy, sz, col, rot = 0) {
    const c = Math.cos(rot), s = Math.sin(rot), P = (x, y, z) => [cx + x * c - z * s, cy + y, cz + x * s + z * c]; sx /= 2; sy /= 2; sz /= 2;
    for (const f of [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]]) this.quad(...f.map(([x, y, z], k) => this.v(...P(x * sx, y * sy, z * sz), col, k % 3 ? 1 : 0, k > 1 ? 1 : 0)));
  }
}
export function canvasTex(w, h, draw, { repeat = true, srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}

// a material that is plain in the drawn looks and gets something of its own only in the realistic one
export function only(mat, key, film) { mat.onBeforeCompile = (s) => { if (REAL.on) { real(s, mat, film); film.after?.(s); } else mat.userData.real = false; }; mat.customProgramCacheKey = () => (REAL.on ? tag(key) : ''); return mat; }
const NONE = [];
// dirt on a car or a rider: thick behind the wheels and along the sills, thin higher up; mud: how much of it is here
export const MUD = { bare: true, dirt: `{ float hi = vO.y, n = vn(vO.xy * 3.1 + vO.z * 2.) * .6 + vn(vO.xy * 11. + vO.z * 7.) * .4, fleck = smoothstep(.62, .8, vn(vO.xy * 38. + vO.z * 29.)); mud = clamp(uDirt * ((1. - smoothstep(.12, .95, hi + (n - .5) * .7)) * 1.15 + (vO.x < -1.2 ? .22 : 0.) + fleck * .4 * (1. - smoothstep(.4, 1.3, hi))), 0., .92); diffuseColor.rgb = mix(diffuseColor.rgb, uDust * (.75 + .5 * n), mud); }`, rough: 'roughnessFactor = mix(roughnessFactor, .95, mud);' }, WITH = { ...MUD, attrs: 'varying vec3 vO;', vert: 'vO = position;', head: 'varying vec3 vO;' };

// what the map shows at one of its points: the nearest of its fixed colours (tools/invent.py), numbered as there
const GROUND = [[96, 128, 62], [62, 88, 44], [44, 92, 112], [205, 186, 138], [134, 134, 118], [150, 146, 84], [88, 88, 90], [186, 170, 132]], classOf = (px, k) => { let best = 1e9, c = 0; for (let i = 0; i < 8; i++) { const [r, g, b] = GROUND[i], d = (px[k] - r) ** 2 + (px[k + 1] - g) ** 2 + (px[k + 2] - b) ** 2; if (d < best) { best = d; c = i; } } return c; };
// does a grandstand stay out of the pit lane
const clearOf = (l, s) => { const rx = -s.fz, rz = s.fx; for (let u = -s.len / 2; u <= s.len / 2; u += 3) for (let v = -s.dep / 2 - 1; v <= s.dep / 2 + 2; v += 3) if (l.distance(s.x + rx * u + s.fx * v, s.z + rz * u + s.fz * v) < 7) return false; return true; };
// The trees of the drawn looks change from the far shape to the near one, and begin in the distance, each at a place of its own between SPREAD and 1 of the way: a whole square of
// them at once was a flash. uTrees: from where (x, z), how far the near shapes reach, and where there are none any more. A tree that is not there lies outside the picture.
const SPREAD = .75, turns = (far) => `{ vec2 o = instanceMatrix[3].xz; float q = fract(sin(dot(floor(o * 4.), vec2(12.9898, 78.233))) * 43758.5453), d = distance(o, uTrees.xy), k = ${SPREAD} + ${1 - SPREAD} * q; if (${far ? 'd < uTrees.z * k || d > uTrees.w * k' : 'd >= uTrees.z * k'}) gl_Position = vec4(0., 0., -2., 1.); }`;
const WAY = 256;      // so many samples of the road know the line drawn on it
export class World {
  // flood: floodlights along the track, bright enough to race without headlamps; without it the night is dark
  constructor(track, map, moodName, profile, sky = null, flood = false, trees = 1, thin = false, whole = null) {      // trees: the share of them that is drawn, less where the device is slow
    this.wood = trees; this.thin = thin;
    this.flood = flood && MOODS[moodName].night > .3;
    this.weather = sky; this.moodName = moodName; this.grey = GREY[moodName] ?? GREY.day; this.track = track; this.d = track.data; this.map = map; this.mood = MOODS[moodName]; this.soft = DRIFT[moodName] ?? DRIFT.day; this.profile = profile; this.group = new THREE.Group(); this.rng = rnd(track.id.length * 7919 + track.n); this.u = { uSpeed: { value: 0 }, uGuide: { value: 0 }, uWay: { value: new THREE.DataTexture(new Float32Array(WAY * 4), WAY, 1, THREE.RGBAFormat, THREE.FloatType) }, uAt: { value: new THREE.Vector4(0, 0, 0, 1) }, uBase: { value: 0 }, uTown: { value: 0 }, uNight: { value: this.mood.night }, uTime: { value: 0 }, uWet: { value: 0 }, uDrift: { value: 0 }, uSky: { value: new THREE.Color() }, uFrom: { value: new THREE.Vector2() } }; this.built = false; this.whole = whole; if (whole) return;      // whole: part of a long drive (convoy.js), built step by step
    this.light(); this.sky(); if (sky?.any) this.rain(); this.clouds(true); this.dress(); this.start(); for (const _ of this.build());
  }
  start() {}
  // The line drawn on the road from here on (Race.drawn): places and speeds for the samples round i. f null: the track's own line, which is part of the road.
  lay(f, i) {
    const { uAt, uWay } = this.u, t = this.track, A = uWay.value.image.data, a = i - 90; if (!f) { uAt.value.x = 0; return; }
    for (let k = 0; k < WAY; k++) { const j = a + k, q = t.open && (j < 0 || j >= t.n) ? [99, 0] : f(t.at(j)); A[k * 4] = q[0]; A[k * 4 + 1] = q[1]; } uAt.value.set(1, a, t.open ? 0 : t.n, t.ds); uWay.value.needsUpdate = true;
  }
  // how much of the land is wood, 0 to 1: it is what the cars reflect
  get leafy() { const t = this.track, D = this.d.trees; return D && !D.over ? Math.round(clamp(D.length / 2 / Math.max(200, t.n * t.ds * .5), 0, 1) * 4) / 4 : .5; }
  // Everything that stands on the ground, in steps that can be spread over many pictures.
  *build() {
    const { track, d } = this; this.sides = sides(d); this.readMap(); yield; this.hash(); { const { list, drawn } = track.part ? { list: [], drawn: new Set() } : placeStands(track, d, (x, z) => track.ground(x, z)); this.standList = track.lane ? list.filter((s) => clearOf(track.lane, s)) : list; this.drawn = drawn; } yield;
    yield* this.terrain(); yield* this.road(); yield; this.kerbs(); this.barriers(); yield; yield* buildings(this); yield; this.stands(); yield* this.trees(); yield; this.furniture(); this.tunnels(); if (this.flood && !track.open) this.lamps(); yield; yield* this.pieces(); this.built = true;
  }
  // What runs along the whole lap in one piece (road, verge, barriers) is cut into pieces of 500 m, so that the card need not work through
  // what lies behind the camera or beyond the haze. They share their corners; the picture stays the same.
  *pieces() {
    this.parts = []; const S = 500; for (const m of [...this.group.children]) {
      if (this.track.part) yield;
      const g = m.geometry, p = g?.attributes?.position; if (!m.isMesh || m.isInstancedMesh || !m.frustumCulled || Array.isArray(m.material) || m.material.transparent || !p || (g.index?.count ?? p.count) < 6000 || m.userData.cut) continue; g.computeBoundingSphere(); if (g.boundingSphere.radius < S) continue;
      const ix = g.index?.array, n = ix ? ix.length : p.count, cells = new Map(), P = p.array; for (let i = 0; i + 2 < n; i += 3) { const a = ix ? ix[i] : i, b = ix ? ix[i + 1] : i + 1, c = ix ? ix[i + 2] : i + 2, k = `${Math.floor((P[a * 3] + P[b * 3] + P[c * 3]) / 3 / S)},${Math.floor((P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3 / S)}`; let L = cells.get(k); if (!L) cells.set(k, L = []); L.push(a, b, c); }
      let first = true; for (const L of cells.values()) {
        const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(L); const box = new THREE.Box3(), v = new THREE.Vector3(); for (const i of L) box.expandByPoint(v.fromArray(P, i * 3)); o.boundingBox = box; o.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        let q = m; if (first) m.geometry = o; else { q = new THREE.Mesh(o, m.material); q.castShadow = m.castShadow; q.receiveShadow = m.receiveShadow; q.renderOrder = m.renderOrder; m.add(q); this.parts.push(q); } q.userData.cut = true; first = false;
      }
    }
  }
  add(geo, mat, { cast = false, receive = true, cull = true } = {}) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; m.frustumCulled = cull; this.group.add(m); return m; }
  readMap() {
    const im = this.map.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const px = g.getImageData(0, 0, im.width, im.height).data, { x0, z0 } = this.d.grid, { w, h } = this.d.map;
    if (this.d.grid.tiles) {      // a long drive: the squares of the sheet
      const N = im.width * im.height, C = new Uint8Array(N); for (let i = 0, k = 0; i < N; i++, k += 4) C[i] = px[k] === 88 && px[k + 1] === 88 ? 6 : px[k] === 44 && px[k + 2] === 112 ? 2 : 0;
      this.sheet = (k, x, z) => sheetUV(this.d, k, x, z, im.height); this.track.ground = (x, z) => { const k = squareAt(this.d.grid, x, z); if (k < 0) return 0; const [u, v] = this.sheet(k, x, z); return C[Math.floor(v * im.height) * im.width + Math.floor(u * im.width)]; }; this.soil = (x, z) => { const k = squareAt(this.d.grid, x, z); if (k < 0) return 2; const [u, v] = this.sheet(k, x, z); return classOf(px, (Math.floor(v * im.height) * im.width + Math.floor(u * im.width)) * 4); }; return;
    }
    // the ground colours are fixed (tools/invent.py), so the class can be read back from the picture
    this.track.ground = (x, z) => { const i = Math.floor((x - x0) / w * im.width), j = Math.floor((z - z0) / h * im.height); if (i < 0 || j < 0 || i >= im.width || j >= im.height) return 0; const k = (j * im.width + i) * 4, r = px[k], gg = px[k + 1], b = px[k + 2]; return r === 88 && gg === 88 && b === 90 ? 6 : r === 44 && gg === 92 && b === 112 ? 2 : 0; };
    this.soil = (x, z) => { const i = Math.floor((x - x0) / w * im.width), j = Math.floor((z - z0) / h * im.height); return i < 0 || j < 0 || i >= im.width || j >= im.height ? 0 : classOf(px, (j * im.width + i) * 4); };
  }
  hash() { const t = this.track, H = (this.h = new Map()); for (let i = 0; i < t.n; i += 3) { const k = `${Math.floor(t.x[i] / 40)},${Math.floor(t.z[i] / 40)}`; (H.get(k) ?? H.set(k, []).get(k)).push(i); } }
  near(x, z, r = 2) { const a = Math.floor(x / 40), b = Math.floor(z / 40), o = []; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const l = this.h.get(`${a + i},${b + j}`); if (l) o.push(...l); } return o; }
  raw(x, z) { const g = this.d.grid, u = clamp((x - g.x0) / g.g, 0, g.nx - 1.001), v = clamp((z - g.z0) / g.g, 0, g.nz - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, Y = g.y, k = j * g.nx + i; return ((Y[k] * (1 - a) + Y[k + 1] * a) * (1 - b) + (Y[k + g.nx] * (1 - a) + Y[k + g.nx + 1] * a) * b) / 10; }
  // real terrain, held inside a cone around every bit of the lap so that it never swallows the road
  height(x, z) {
    const t = this.track, l = t.lane; let hi = 1e9, lo = -1e9; const y = this.raw(x, z);
    for (const i of this.near(x, z)) { const dx = x - t.x[i], dz = z - t.z[i], d = Math.hypot(dx, dz), lim = (dx * t.nx[i] + dz * t.nz[i] > 0 ? t.wl[i] : t.wr[i]) + (t.open ? 8 : 13) + (t.twin[i] && dx * t.nx[i] + dz * t.nz[i] > 0 ? Math.max(0, t.twin[i] + t.hw + t.tx[i] + 4 - t.wl[i]) : 0), o = Math.max(0, d - lim); hi = Math.min(hi, t.y[i] - .9 + o * (t.open ? .95 : .55)); if (t.span) { if (t.span[i]) continue; let e = 1; while (e < 6 && !t.span[t.at(i + e)] && !t.span[t.at(i - e)]) e++; if (e < 6) { lo = Math.max(lo, t.y[i] - .9 - Math.max(0, d - (e - 1) * t.ds - .5) * .8); continue; } } lo = Math.max(lo, t.y[i] - .9 - o * (t.open ? .8 : .5)); }
    for (const p of beside(this.sides, x, z)) { const o = Math.max(0, Math.hypot(x - p.x, z - p.z) - p.lim); hi = Math.min(hi, p.y - .9 + o * .95); if (!p.on) lo = Math.max(lo, p.y - .9 - o * .8); }
    if (l?.real) { const d = l.distance(x, z); if (d < 28) { const Y = l.y[l.hit], o = Math.max(0, d - 14); hi = Math.min(hi, Y - .7 + o * .5); lo = Math.max(lo, Math.min(hi, Y - 1.1 - o * .5)); } }
    return Math.min(hi, Math.max(lo, y));
  }
  // Where something beside the road stands: on the ground as it is drawn, which is coarser than the measured land and has the verge and the rock faces on top.
  stand(x, z) {
    const g = this.d.grid, cx = Math.floor((x - g.x0) / 200), cz = Math.floor((z - g.z0) / 200), T = this.tiles?.get(cx * 1000 + cz); if (!T) return this.height(x, z);
    const u = clamp((x - T.x0) / T.w, 0, .99999) * T.nx, v = clamp((z - T.z0) / T.h, 0, .99999) * T.nz, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, R = T.nx + 3, k = (j + 1) * R + i + 1, Y = T.y, y10 = Y[k + 1], y01 = Y[k + R]; let top = a + b <= 1 ? Y[k] + a * (y10 - Y[k]) + b * (y01 - Y[k]) : Y[k + R + 1] + (1 - a) * (y01 - Y[k + R + 1]) + (1 - b) * (y10 - Y[k + R + 1]);
    if (!this.strips) return top; const t = this.track, last = t.open ? t.n - 1 : t.n;
    for (const q of this.near(x, z, 1)) for (let e = q; e < q + 3 && e < last; e++) {      // between two cross-sections of the road: the five strips of land beside it
      const n = (e + 1) % t.n, dx = x - t.x[e], dz = z - t.z[e]; if (dx * dx + dz * dz > 1200 || dx * Math.cos(t.th[e]) + dz * Math.sin(t.th[e]) < -.01 || (x - t.x[n]) * Math.cos(t.th[n]) + (z - t.z[n]) * Math.sin(t.th[n]) > .01) continue; const sd = dx * t.nx[e] + dz * t.nz[e] > 0 ? 0 : 1;
      for (const S of this.strips) { const A = S.row[sd][e], B = S.row[sd][e + 1]; if (A < 0 || B < 0 || B === undefined) continue; for (let k = 0; k + 1 < S.wide; k++) for (const [l, m, o] of [[A + k, A + k + 1, B + k + 1], [A + k, B + k + 1, B + k]]) {
        const p = S.p, ax = p[l * 3], az = p[l * 3 + 2], bx = p[m * 3], bz = p[m * 3 + 2], ox = p[o * 3], oz = p[o * 3 + 2], D = (bz - oz) * (ax - ox) + (ox - bx) * (az - oz); if (Math.abs(D) < 1e-6) continue; const f = ((bz - oz) * (x - ox) + (ox - bx) * (z - oz)) / D, h = ((oz - az) * (x - ox) + (ax - ox) * (z - oz)) / D; if (f < -.001 || h < -.001 || f + h > 1.001) continue; top = Math.max(top, f * p[l * 3 + 1] + h * p[m * 3 + 1] + (1 - f - h) * p[o * 3 + 1]); } }
    }
    return top;
  }
  // Every metre-index of the road closer than its half width and 6.5 m to a spot: looked up in cells of 8 m, for it is asked for every tree.
  beside(x, z) {
    if (!this.lane) { const t = this.track, C = (this.lane = new Map()), R = t.hw + (t.wide ?? 0) + 6.5, k = Math.ceil(R / 8); for (let i = 0; i < t.n; i++) { const a = Math.floor(t.x[i] / 8), b = Math.floor(t.z[i] / 8); for (let p = a - k; p <= a + k; p++) for (let q = b - k; q <= b + k; q++) { const dx = Math.max(p * 8 - t.x[i], 0, t.x[i] - p * 8 - 8), dz = Math.max(q * 8 - t.z[i], 0, t.z[i] - q * 8 - 8); if (dx * dx + dz * dz > R * R) continue; const key = p * 65536 + q, L = C.get(key); if (L) L.push(i); else C.set(key, [i]); } } }
    return this.lane.get(Math.floor(x / 8) * 65536 + Math.floor(z / 8)) ?? NONE;
  }
  // Is this spot (r wide) on a piece of the road, other than the one at metre-index `own` (below 0: on any that lies higher than `above`)? Two straights side by side, a hairpin.
  // a place in the pit lane or in the boxes beside it, r metres round it
  inPits(x, z, r) { const l = this.track.lane; if (!l?.real) return false; const m = l.distance(x, z), p = l.hit * l.step; return m < r + (p > l.first - 14 && p < l.last + 14 ? l.aside + 1.4 : 2.7); }
  // metres from a spot to the edge of the road at metre-index q
  gap(q, x, z) { const t = this.track, e = t.rx[q] / 2; return Math.hypot(x - t.x[q] + t.nx[q] * e, z - t.z[q] + t.nz[q] * e) - t.hw - e; }
  onRoad(x, z, r, own, above = -1e9) { const t = this.track; if (own >= 0 && this.sides.all.length && onSide(this.sides, x, z, r, t.y[own])) return true; const far = Math.round(80 / t.ds); for (const q of this.beside(x, z)) { const d = Math.abs(q - own); if ((own < 0 ? t.y[q] > above && !this.inTunnel(q) : Math.min(d, t.n - d) > far) && this.gap(q, x, z) < r) return true; } return false; }
  // How far out from the middle (o metres, side sd) the land beside metre-index i may go before it lies on another piece of the road, as in a hairpin.
  reach(i, sd, o, from = this.track.hw + (sd < 0 ? this.track.rx[i] : 0) + .4) { const t = this.track, S = this.sides, Y = t.y[i], X = t.x[i] + t.nx[i] * from * sd, Z = t.z[i] + t.nz[i] * from * sd, L = S.all.length ? beside(S, X, Z).filter((p) => Math.abs(p.y - Y) < 3 && Math.abs(p.x - X) + Math.abs(p.z - Z) < 40) : [], on = (x, z) => L.some((p) => { const dx = x - p.x, dz = z - p.z; return Math.abs(dx * p.nx + dz * p.nz) < p.hw + .1 && Math.abs(dx * p.nz - dz * p.nx) < 4; }); if (L.length && on(X, Z)) return -1; let ok = Math.min(o, from); for (let q = ok + .5; ; q += .5) { const e = Math.min(o, q), x = t.x[i] + t.nx[i] * e * sd, z = t.z[i] + t.nz[i] * e * sd; for (const b of this.beside(x, z)) if (b !== i && this.gap(b, x, z) < .2) return ok; if (L.length && on(x, z)) return ok; ok = e; if (e >= o) return o; } }
  // How large a tree may be here (1 is the usual size) so that its crown, wide and starting low above its foot, does not hang into the road: many
  // stand on a slope below it. High above the road it may.
  crown(x, y, z, size, wide, low) { const t = this.track; let s = size; for (const q of this.beside(x, z)) { const d = this.gap(q, x, z) - .3; if (d < wide * s && y + low * s < t.y[q] + 4.5) s = Math.max(0, d / wide); } return s; }
  distance(x, z) { const t = this.track; let d = 1e9; for (const i of this.near(x, z, 1)) d = Math.min(d, this.gap(i, x, z)); return d; }

  light() {
    const m = this.mood; this.hemi = new THREE.HemisphereLight(m.sky, m.ground, m.hemi); this.sun = new THREE.DirectionalLight(m.sunC, m.sunI); this.sunDir = new THREE.Vector3(...m.sun).normalize(); const s = this.sun; s.castShadow = true; s.shadow.mapSize.set(2048, 2048); Object.assign(s.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 700 }); s.shadow.bias = -.0001; s.shadow.normalBias = .035; this.group.add(this.hemi, s, s.target);
    this.fog = new THREE.Fog(m.fog, m.far * .12, m.far);
  }
  sky() {
    const m = this.mood, mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color(m.top) }, hor: { value: new THREE.Color(m.hor) }, fogC: { value: new THREE.Color(m.fog) }, sunC: { value: new THREE.Color(m.sunC) }, sun: { value: this.sunDir }, cl: { value: m.cloud }, night: { value: m.night }, t: this.u.uTime, uDrift: this.u.uDrift, hill: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 d; uniform vec3 top, hor, fogC, sunC, sun; uniform vec3 hill; uniform float cl, night, t, uDrift; ${NOISE}
        float peak(float x) { return abs(fract(x) - .5) * 2.; }
        void main(){ vec3 n = normalize(d); float y = max(n.y, 0.); vec3 c = mix(hor, top, pow(smoothstep(0., .75, y), .6)); c = mix(fogC, c, smoothstep(0., .09, n.y)); float s = max(dot(n, sun), 0.);
          c += sunC * (pow(s, 900.) * 6. + pow(s, 12.) * .16) * (1. - night * .7); if (n.y > .015) { vec2 q = n.xz / (n.y + .12) * 1.5 + t * .003; float f = fbm(q) + .35 * fbm(q * 3.1) - .17; float a = smoothstep(.75 - cl * .5, 1.02 - cl * .35, f) * smoothstep(.015, .16, n.y); vec3 cc = mix(mix(fogC, vec3(1.), .55), sunC, .25 + .4 * pow(s, 4.)) * mix(1., .16, step(.9, night)); c = mix(c, cc, a * .85 * (1. - uDrift)); }
          if (night > .9) { vec2 g = floor(n.xz / (abs(n.y) + .3) * 170.); c += step(.9965, h21(g)) * smoothstep(.05, .4, n.y) * .7 * (1. - smoothstep(.35, .7, cl)); }
          if (uDrift > .5) { float az = atan(n.z, n.x) / 6.2832, e = n.y / length(n.xz); for (int i = 0; i < 2; i++) { float b = float(i), p1 = peak(az * (9. + b * 4.) + b * .37), p2 = peak(az * (23. - b * 4.) + .2), r = i < 1 ? .035 + .11 * p1 * p1 + .035 * p2 : .01 + .075 * p1 + .03 * p2; float in_ = 1. - smoothstep(r - .0015, r + .0015, e); vec3 rock = mix(fogC, hill, (i < 1 ? .55 : .85)) * (fract(az * (9. + b * 4.) + b * .37) > .5 ? 1. : .92); c = mix(c, mix(fogC, rock, .45 + .55 * smoothstep(-.02, .1, e)), in_); } }
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.dome = mat.uniforms; this.skies = [mat]; const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), mat); sky.frustumCulled = false; sky.renderOrder = -1; this.vault = sky; this.group.add(sky);
  }
  // Light and sky for the look that is chosen now (REAL.on): the realistic one has a lower sun with finer shadows, haze and a sky of its own.
  dress() {
    const on = REAL.on, { d } = this; if (!on && !this.star) return; this.film = LIGHT[this.moodName] ?? LIGHT.day; const m = on ? this.film : this.mood;
    if (!this.star) { const s = this.star = new Sun(m.sunC, m.sunI); this.lamp_ = this.sun; s.shadow.bias = -.00012; s.shadow.normalBias = .03; s.shadow.radius = 1.6; this.group.add(s);
      Object.assign(this.dome, { ground: { value: new THREE.Color(this.film.ground) }, peaks: { value: d.surface === 'snow' || d.treeline ? 1 : 0 }, wood: { value: 0 } }); this.skies.push(skyMaterial(this.dome)); }
    this.lamp_.visible = !on; this.star.visible = on; this.sun = on ? this.star : this.lamp_; this.vault.material = this.skies[on ? 1 : 0]; this.sunDir.set(...m.sun).normalize(); this.sun.color.set(m.sunC); this.hemi.groundColor.set(on && d.surface === 'snow' ? 0xaab4c4 : m.ground); REAL.u.uSnowy.value = d.surface === 'snow' ? 1 : 0; REAL.u.uDirt.value = d.surface === 'gravel' ? .85 : d.surface === 'snow' ? .6 : .12; REAL.u.uDust.value.set(d.surface === 'gravel' ? 0x8d7455 : d.surface === 'snow' ? 0xc6cdd6 : 0x4c4841); this.shown = -1; this.clouds(true);
  }
  // Clouds, light and fog for the rain that is falling now.
  clouds(first = false) {
    const r = this.weather?.rain ?? 0, w = this.weather?.snow ? 0 : this.weather?.wet ?? 0; this.u.uWet.value = w; if (!first && Math.abs(r - this.shown) < .004) return; this.shown = r; if (REAL.on && this.film) return this.air(r, first); const m = this.u.uDrift.value ? { ...this.mood, ...this.soft } : this.mood, g = this.grey, k = smooth(0, .45, r), snow = this.weather?.snow, D = this.dome, q = new THREE.Color(), mix = (c, a, b, f = k) => c.set(a).lerp(q.set(b), f);
    mix(D.top.value, m.top, g.top); mix(D.hor.value, m.hor, g.hor); mix(D.fogC.value, m.fog, snow ? g.sky : g.fog); mix(D.sunC.value, m.sunC, 0x000000, k * .97); D.hill.value.set(this.soft.hill).lerp(q.set(g.fog), k * .7); D.cl.value = m.cloud * (1 - k) + 1.25 * k; this.fog.color.copy(D.fogC.value); this.u.uSky.value.copy(D.hor.value); const far = m.far * (1 - k) + (snow ? 620 : 1500 - 700 * r) * k; this.fog.near = far * (.12 - .1 * k); this.fog.far = far;
    this.sun.intensity = m.sunI * (1 - .86 * k); this.hemi.intensity = (m.hemi + (this.flood ? 2.6 * m.night : 0)) * (1 + (m.night > .9 ? 0 : .12) * k); mix(this.hemi.color, m.sky, g.sky); if (first && this.weather?.kind !== 'change') this.sun.castShadow = k < .8; this.grim = k;
  }
  // the same for the realistic look
  air(r, first) {
    const m = this.film, g = DULL[this.moodName] ?? DULL.day, k = smooth(0, .45, r), snow = this.weather?.snow, D = this.dome, q = new THREE.Color(), mix = (c, a, b, f = k) => c.set(a).lerp(q.set(b), f), dark = this.mood.night > .9;
    mix(D.top.value, m.top, g.top); mix(D.hor.value, m.hor, g.hor); mix(D.fogC.value, m.fog, snow ? g.hor : g.fog); mix(D.sunC.value, m.sunC, 0x000000, k * .97); mix(D.hill.value, m.hill, g.fog, k * .5); D.cl.value = m.cloud * (1 - k) + 1.2 * k; this.fog.color.copy(D.fogC.value); this.u.uSky.value.copy(D.hor.value); if (this.flood && dark) this.fog.color.lerp(q.set(0x1a1c22), .5);
    this.fog.near = -(m.haze + (snow ? .0065 : .0042 * r) * k); this.fog.far = 1; this.sun.intensity = m.sunI * (1 - .93 * k); this.hemi.intensity = (m.hemi + (this.flood ? 2.4 * this.mood.night : 0)) * (1 + (dark ? snow ? 1.2 : .2 : .75) * k); mix(this.hemi.color, m.sky, g.sky); if (first && this.weather?.kind !== 'change') this.sun.castShadow = k < .8; this.grim = k; REAL.u.uSunC.value.copy(this.sun.color).multiplyScalar(this.sun.intensity / Math.PI); REAL.u.uSunW.value.copy(this.sunDir);
  }
  // Drops, or flakes on the snow stage: a box of them around the camera, each with its own place in the world.
  rain() {
    const n = document.body.classList.contains('touch') ? 1100 : 2600, snow = this.weather.snow, P = new Float32Array(n * (snow ? 3 : 6)), E = new Float32Array(n * (snow ? 1 : 2)); for (let i = 0; i < n; i++) { const p = [this.rng(), this.rng(), this.rng()]; if (snow) P.set(p, i * 3); else { P.set([...p, ...p], i * 6); E[i * 2 + 1] = 1; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aE', new THREE.BufferAttribute(E, 1)); const u = (this.fall = { uCam: { value: new THREE.Vector3() }, uGo: { value: new THREE.Vector3() }, uT: { value: 0 }, uK: { value: 0 }, uC: { value: new THREE.Color(this.mood.night > .9 ? 0x9fb0c8 : 0xe4ebf0) }, uH: { value: 800 }, uLit: { value: 0 }, uLamp: { value: new THREE.Vector4() }, uBeam: { value: new THREE.Vector3() }, uNight: { value: this.mood.night } });
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: `attribute float aE; uniform vec3 uCam, uGo; uniform float uT, uH, uLit, uNight; uniform vec4 uLamp; uniform vec3 uBeam; varying float a; varying float w; void main(){ vec3 box = vec3(${snow ? '26., 14., 26.' : '30., 16., 30.'}), v = ${snow ? 'vec3(.9 + sin(uT * .7 + position.y * 40.) * .5, -1.7 - position.x, .5 + cos(uT * .6 + position.z * 40.) * .5)' : 'vec3(1.2, -9.5 - position.x * 2., .8)'};
      vec3 q = mod(position * box + v * uT - uCam, box) - box * .5; ${snow ? '' : 'q += (v - uGo) * .022 * aE;'} vec4 p = viewMatrix * vec4(uCam + q, 1.); w = 1.; if (uLit > .5) { vec3 r = uCam + q - uLamp.xyz; float l = length(r); w = mix(1., .22, uNight) + uLamp.w * uNight * 170. * smoothstep(.72, .97, dot(r / l, uBeam)) / (1. + l * .7); } a = smoothstep(.5, 2.2, -p.z) * (1. - smoothstep(9., 15., length(q))); gl_Position = projectionMatrix * p; gl_PointSize = clamp(uH * .035 / max(.5, -p.z), 1.5, 14.) * (1. + uLit * .35); }`, fragmentShader: `uniform vec3 uC; uniform float uK; varying float a; varying float w; void main(){ gl_FragColor = vec4(uC * w, a * uK${snow ? ' * smoothstep(.5, .2, length(gl_PointCoord - .5))' : ''}); }` });
    const o = new THREE[snow ? 'Points' : 'LineSegments'](g, m); o.frustumCulled = false; o.renderOrder = 5; this.group.add(o); this.drops = { o, n: n * (snow ? 1 : 2) };
  }
  groundMaterial(key, side) {
    this.map.colorSpace = THREE.SRGBColorSpace; this.map.flipY = false; this.map.anisotropy = 16; this.map.generateMipmaps = true; this.map.needsUpdate = true;
    const land = this.d.open ? LOOK[this.d.surface].land + (this.d.dry ? DRY : '') + (this.d.treeline ? ALPINE(...this.d.treeline, true) : '') : '';
    return patch(new THREE.MeshLambertMaterial({ map: this.map, side: side ?? THREE.FrontSide }), { key: 'ground' + key + (this.d.open ? this.d.surface + this.d.dry + (this.d.treeline ?? '') : ''), film: () => ({ bare: true, head: `${key === 'verge' ? 'varying vec2 vG;' : ''} uniform float uWet; uniform vec2 uFrom; uniform vec3 uSky; ${HEAD}`, frag: earth({ surface: this.d.open ? this.d.surface : null, dry: this.d.dry, alpine: this.d.treeline && [...this.d.treeline, true], verge: key === 'verge', rocky: this.d.wall === 'rock' }), lit: LIT }), attrs: key === 'verge' ? 'attribute vec2 aG; varying vec2 vG;' : '', vert: key === 'verge' ? 'vG = aG;' : '', uniforms: this.u, head: `uniform float uWet, uDrift; uniform vec2 uFrom; ${key === 'verge' ? 'varying vec2 vG;' : ''}`,
      frag: `{ float dist = length(vW - cameraPosition); vec2 wide = vW.xz + uFrom; float a = fbm(wide * .035), b = vn(wide * .9), c = vn(vW.xz * 7.); float nearK = exp(-dist / 60.);
        diffuseColor.rgb *= .74 + a * .52; diffuseColor.rgb *= 1. + (b - .5) * .26 * exp(-dist / 220.) + (c - .5) * .5 * nearK; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 1.06, .72), smoothstep(.45, .75, vn(wide * .012 + 40.)) * .6 * smoothstep(1.1, 1.3, diffuseColor.g / max(.001, diffuseColor.r))); ${land}
        ${key === 'verge' ? `vec3 sand = vec3(${(this.d.open ? LOOK[this.d.surface].edge : [.56, .44, .27]).map((v) => v.toFixed(3))}) * (.75 + .5 * vn(vW.xz * 11.) * exp(-dist / 90.) ); float edge = vG.x + (vn(vW.xz * .7) - .5) * .5; diffuseColor.rgb = mix(diffuseColor.rgb, sand, smoothstep(.45, .6, edge));` : ''}
        if (uDrift > .5) { vec3 g0 = diffuseColor.rgb; float gr = smoothstep(1.02, 1.3, g0.g / max(.001, max(g0.r, g0.b))), pat = smoothstep(.5, .53, fbm(wide * .05 + 9.)); vec3 lime = mix(vec3(.3, .48, .07), vec3(.24, .4, .07), pat) * (1. - .16 * smoothstep(.62, .66, vn(vW.xz * vec2(1.3, .5))) * exp(-dist / 70.)); diffuseColor.rgb = mix(min(vec3(.6), g0 * 1.8), lime, gr); }
        diffuseColor.rgb *= 1. - .26 * uWet; }` });
  }
  *terrain() {
    const g = this.d.grid, W = (g.nx - 1) * g.g, H = (g.nz - 1) * g.g, S = 200, mat = this.groundMaterial('far'), mw = this.d.map, B = 4 * S, blocks = new Map(); this.tiles = new Map(); this.blocks = [];
    const uv = (k, x, z) => (k < 0 ? [(x - g.x0) / mw.w, (z - g.z0) / mw.h] : this.sheet(k, x, z)), whole = []; for (let i = 0; i < this.track.n; i += 6) whole.push(i);
    // [from the west, from the north, size, square, samples of the road nearby]; squares away from the road stay in one piece
    const cells = [], others = this.sides.all; if (!g.tiles) for (let cx = 0; cx < W; cx += B) for (let cz = 0; cz < H; cz += B) {
      let d = 1e9; for (const L of [whole.map((i) => [this.track.x[i], this.track.z[i]]), others.map((p) => [p.x, p.z])]) for (const [x, z] of L) d = Math.min(d, Math.max(cx + g.x0 - x, x - cx - g.x0 - B, cz + g.z0 - z, z - cz - g.z0 - B));
      if (d > 260) cells.push([cx, cz, B, -1, whole]); else for (let a = 0; a < B && cx + a < W; a += S) for (let b = 0; b < B && cz + b < H; b += S) cells.push([cx + a, cz + b, S, -1, whole]); }
    else { const T = this.track, by = new Map(); for (const i of whole) { const a = Math.floor((T.x[i] - g.x0) / g.tile), b = Math.floor((T.z[i] - g.z0) / g.tile); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const k = (b + v) * g.wide + a + u; (by.get(k) ?? by.set(k, []).get(k)).push(i); } }
      g.tiles.forEach((id, k) => { if (g.draw && !g.draw.has(id)) return; const cx = id % g.wide * g.tile, cz = Math.floor(id / g.wide) * g.tile, L = by.get(id) ?? []; let d = 1e9; for (const i of L) d = Math.min(d, Math.max(cx + g.x0 - T.x[i], T.x[i] - cx - g.x0 - g.tile, cz + g.z0 - T.z[i], T.z[i] - cz - g.z0 - g.tile)); for (const p of others) d = Math.min(d, Math.max(cx + g.x0 - p.x, p.x - cx - g.x0 - g.tile, cz + g.z0 - p.z, p.z - cz - g.z0 - g.tile)); if (d > 260) cells.push([cx, cz, g.tile, k, L]); else for (let a = 0; a < g.tile; a += S) for (let b = 0; b < g.tile; b += S) cells.push([cx + a, cz + b, S, k, L]); }); }
    for (const [cx, cz, size, sq, by] of cells) {
      if (this.track.part) yield;
      const x0 = g.x0 + cx, z0 = g.z0 + cz, w = Math.min(size, W - cx), h = Math.min(size, H - cz); let d = 1e9; for (const i of by) d = Math.min(d, Math.max(Math.abs(this.track.x[i] - x0 - w / 2) - w / 2, Math.abs(this.track.z[i] - z0 - h / 2) - h / 2)); for (const p of others) d = Math.min(d, Math.max(Math.abs(p.x - x0 - w / 2) - w / 2, Math.abs(p.z - z0 - h / 2) - h / 2));
      const step = d < 60 ? 8 : d < 260 ? 20 : 40, nx = Math.max(1, Math.round(w / step)), nz = Math.max(1, Math.round(h / step)), P = [], U = [], I = [], Y = [];
      for (let j = -1; j <= nz + 1; j++) for (let i = -1; i <= nx + 1; i++) { const x = x0 + clamp(i, 0, nx) / nx * w, z = z0 + clamp(j, 0, nz) / nz * h, y = this.height(x0 + i / nx * w, z0 + j / nz * h); Y.push(y); P.push(x, y, z); U.push(...uv(sq, x, z)); }
      // the outermost ring is measured one step beyond the tile, for the slope at its edge: light falls on both sides of a joint alike. Then it becomes a skirt that hides gaps.
      const R = nx + 3, NN = new Float32Array(Y.length * 3), ex = 2 * w / nx, ez = 2 * h / nz;
      for (let j = 0; j <= nz + 2; j++) for (let i = 0; i <= nx + 2; i++) { const a = clamp(i, 1, nx + 1), c = clamp(j, 1, nz + 1), k = c * R + a, u = (Y[k - 1] - Y[k + 1]) / ex, v = (Y[k - R] - Y[k + R]) / ez, l = Math.hypot(u, 1, v), q = (j * R + i) * 3; NN[q] = u / l; NN[q + 1] = 1 / l; NN[q + 2] = v / l; P[q + 1] = a === i && c === j ? Y[k] : Y[k] - 5; }
      if (size === S) this.tiles.set(cx / S * 1000 + cz / S, { x0, z0, w, h, nx, nz, y: Float32Array.from({ length: P.length / 3 }, (_, k) => P[k * 3 + 1]) }); for (let j = 0; j < nz + 2; j++) for (let i = 0; i < nx + 2; i++) { const a = j * R + i; I.push(a, a + R, a + 1, a + 1, a + R, a + R + 1); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I); geo.setAttribute('normal', new THREE.BufferAttribute(NN, 3)); const m = this.add(geo, mat);
      // the same land far away on a slow device: four by four tiles in one piece with a fraction of the corners, near the road never higher than the fine land
      const k = `${Math.floor(cx / B)},${Math.floor(cz / B)}`; let b = blocks.get(k); if (!b) blocks.set(k, b = { x0, z0, x1: 0, z1: 0, m: [], P: [], U: [], I: [], N: [] }); b.m.push(m); b.x1 = Math.max(b.x1 || -1e9, x0 + w); b.z1 = Math.max(b.z1 || -1e9, z0 + h); b.x0 = Math.min(b.x0, x0); b.z0 = Math.min(b.z0, z0);
      const every = d < 60 ? 2 : d < 260 ? 2 : 1, fx = Math.max(1, Math.round(nx / every)), fz = Math.max(1, Math.round(nz / every)), n0 = b.P.length / 3, Q = fx + 3;
      for (let j = -1; j <= fz + 1; j++) for (let i = -1; i <= fx + 1; i++) { const a = Math.round(clamp(i, 0, fx) / fx * nx), c = Math.round(clamp(j, 0, fz) / fz * nz); let y = 1e9; for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) if (d < 60 || !e && !f) y = Math.min(y, P[((clamp(c + f, 0, nz) + 1) * R + clamp(a + e, 0, nx) + 1) * 3 + 1]); const x = x0 + a / nx * w, z = z0 + c / nz * h; b.P.push(x, y - (i < 0 || j < 0 || i > fx || j > fz ? 14 : 0), z); b.U.push(...uv(sq, x, z)); const q = ((c + 1) * R + a + 1) * 3; b.N.push(NN[q], NN[q + 1], NN[q + 2]); }
      for (let j = 0; j < fz + 2; j++) for (let i = 0; i < fx + 2; i++) { const a = n0 + j * Q + i; b.I.push(a, a + Q, a + 1, a + 1, a + Q, a + Q + 1); }
    }
    for (const b of blocks.values()) { const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(b.P, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(b.U, 2)); o.setIndex(b.I); o.setAttribute('normal', new THREE.Float32BufferAttribute(b.N, 3)); const far = this.add(o, mat); far.visible = false; far.userData.cut = true; this.blocks.push({ x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1, m: b.m, far }); }
    // beyond the map: a plain to the horizon, and the sea
    if (g.tiles) { if (!this.track.part) this.flat(); return; }
    const far = new THREE.RingGeometry(Math.min(W, H) * .5, 9000, 48, 1); far.rotateX(-Math.PI / 2); const avg = g.y.reduce((a, b) => a + b, 0) / g.y.length / 10;
    const wet = this.d.water !== null && this.d.water !== undefined, m = this.add(far, new THREE.MeshLambertMaterial({ color: wet ? 0x3d7088 : this.d.surface === 'snow' ? 0xd3dbe4 : this.d.dry ? 0x735f3d : this.d.treeline ? 0x4d5a3c : 0x5d7048 }), { receive: false }); m.position.set(g.x0 + W / 2, wet ? this.d.water - .5 : Math.min(avg - 12, this.edgeLow() - 6), g.z0 + H / 2);
    if (wet) { const sea = new THREE.PlaneGeometry(9000, 9000); sea.rotateX(-Math.PI / 2); const s = this.add(sea, patch(new THREE.MeshStandardMaterial({ color: this.mood.night > .9 ? 0x0c1c2c : 0x2d6f8c, roughness: .25, metalness: .1 }), { key: 'sea', uniforms: this.u, head: 'uniform float uTime;', frag: 'diffuseColor.rgb *= .85 + .4 * fbm(vW.xz * .06 + uTime * .12) + .12 * vn(vW.xz * .8 - uTime * .6);', film: { bare: true, frag: 'diffuseColor.rgb = vec3(.012, .035, .045); { vec2 w = vW.xz; float d = length(vW - cameraPosition), k = exp(-d / 260.); bumpW = vec3(vn(w * .5 + uTime * .7) + .5 * vn(w * 1.7 - uTime) - .75, 0., vn(w * .5 + 40. - uTime * .6) + .5 * vn(w * 1.7 + 9. + uTime) - .75) * (.05 + .16 * k); }', rough: 'roughnessFactor = .1;' } }), { receive: false }); s.position.y = this.d.water; }
  }
  flat() { const p = new THREE.RingGeometry(500, 9000, 48, 1).rotateX(-Math.PI / 2); this.plain = this.add(p, new THREE.MeshLambertMaterial({ color: 0x66713f }), { receive: false, cull: false }); this.plain.userData.cut = true; }
  edgeLow() { const g = this.d.grid; let m = 1e9; for (let i = 0; i < g.nx; i += 4) m = Math.min(m, g.y[i], g.y[(g.nz - 1) * g.nx + i]); for (let j = 0; j < g.nz; j += 4) m = Math.min(m, g.y[j * g.nx], g.y[j * g.nx + g.nx - 1]); return m / 10; }
  bridge(i) { if (this.track.span?.[i]) return true; const c = this.d.cross; if (!c) return false; const t = this.track, j = c[1], k = Math.abs(i - j); if (Math.min(k, t.n - k) * t.ds > 90) return false; for (let q = c[0] - 40; q < c[0] + 40; q += 2) if (Math.hypot(t.x[i] - t.x[(q + t.n) % t.n], t.z[i] - t.z[(q + t.n) % t.n]) < 24) return true; return false; }

  *road() {
    const t = this.track, own = this.d.traffic, b = new Builder(['aR', 4], ['aV', 1], ...(own ? [['aF', 4], ['aJ', 4]] : [])), g = this.d.grid, mw = this.d.map, vg = new Builder(['aG', 2]), deck = new Builder(), grey = new THREE.Color('#9b9d9c');
    if (own) { const Z = [0, 0, 0, 0], v = b.v; b.v = (x, y, z, c, u, w, ex) => v.call(b, x, y, z, c, u, w, { aF: Z, aJ: Z, ...ex }); }
    const N = t.n, from = this.from ?? 0, UV = (x, z) => [(x - g.x0) / mw.w, (z - g.z0) / mw.h]; let prev = null, pv = null, pb = null;
    const R = [new Float32Array(N), new Float32Array(N)], out = (i, sd) => (R[sd > 0 ? 0 : 1][i] ||= this.reach(i, sd, (sd > 0 ? t.wl[i] : t.wr[i]) + 14));
    const rows = [[], []], near = new Uint8Array(N); let sq = -1; if (this.d.ends) { wedges(this, vg); for (const [a, b] of shutsOf(this.d)) for (let i = Math.max(0, Math.min(a, b)); i < Math.min(N, Math.max(a, b)); i++) if (t.twin[i] < t.w + 3.4) this.grass[i] = 1; for (const e of [...this.d.ends, ...this.d.forks ?? []]) near.fill(1, Math.max(0, Math.min(e.r, e.a) - 25), Math.max(e.r, e.a) + 25); }
    const M = own ? marks(this) : null; if (t.a) for (const r of rows) r.push(...Array(t.a).fill(-1));
    for (let q = t.a; q <= (t.open ? Math.min(t.b, N - 1) : N); q++) {
      if (q % 60 === 59) yield; const i = q % N, s = q * t.ds + from, y = t.y[i];
      const row = (i, s, few) => (few ? [1, 0, -1] : [1, .75, .5, .25, 0, -.25, -.5, -.75, -1]).map((f) => { const o = f * (t.hw + (f < 0 ? t.rx[i] : 0)), x = t.x[i] + t.nx[i] * o, z = t.z[i] + t.nz[i] * o, h = t.y[i] + t.up(i, o) + .03, on = few || t.span?.[i] ? null : level(this, x, z, t.y[i]); return b.v(x, on ? h + (on[0] + .004 - h) * on[1] : h, z, null, 0, 0, { aR: [o, s, t.line[i], this.profile.dry[i]], aV: this.profile.wet[i], ...(M ? { aF: M.aF(i), aJ: M.aJ(i) } : null) }); });
      const few = !near[i], now = row(i, s, few); if (q > t.a && few === !!near[t.at(i - 1)]) prev = row(t.at(i - 1), s - t.ds, few);
      if (prev) for (let k = 0; k + 1 < now.length; k++) b.quad(prev[k], prev[k + 1], now[k + 1], now[k]); prev = now;
      const br = this.bridge(i), across = (sq) => { const sides = []; for (const sd of [1, -1]) {
        const w = sd > 0 ? t.wl[i] : t.wr[i], hw = t.hw + (sd > 0 ? 0 : t.rx[i]), tight = t.free || w < hw + 7, grav = sd > 0 ? t.gravL[i] : t.gravR[i], r = [];
        const offs = [[hw - .15, 0], [hw + 3.6, -.03], [hw + 4.4, -.05], [Math.max(w, hw + .4), tight ? -.02 : -.1], [w + (tight ? .7 : 3), tight ? -.05 : -.25], [w + (tight ? (t.span ? 3.4 : 2) : 11), null]].map(([o, dy], k) => [Math.min(o, dy === null ? 99 : Math.max(w, hw + .4) + (t.span && k < 3 ? 0 : tight ? .7 : 3)), dy]);
        const most = Math.min(out(i, sd), out((i + 1) % N, sd), out((i + N - 1) % N, sd)), one = most < 0 || sd > 0 && this.grass?.[i]; offs.forEach(([wish, dy], k) => { const o = (br || one) && t.span ? hw - .1 + k * .02 : br ? wish : Math.min(wish, most); const x = t.x[i] + t.nx[i] * o * sd, z = t.z[i] + t.nz[i] * o * sd, yy = one && !br && t.span ? y - .6 : dy === null ? (br ? y - .3 : Math.min(y - .4, this.height(x, z) - (t.span ? .9 : .35))) : y + t.up(i, o * sd) + dy, l = !br && k && t.lane?.real ? t.lane : null, near = l ? l.distance(x, z) : 99; r.push(vg.v(x, near < 9 ? Math.min(yy, l.y[l.hit] - (near < 6 ? .16 : .06)) : yy, z, null, ...(sq < 0 ? UV(x, z) : this.sheet(sq, x, z)), { aG: [t.open ? (k ? 0 : t.data.surface === 'asphalt' ? .8 : 1.05) : grav && (k === 2 || k === 3 || k === 4) ? 1 : 0, s] })); }); sides.push(r); } return sides; };
      // on the sheet of a long drive a stretch of verge belongs to one square: where the next one begins there are two rows of corners
      const next = this.sheet ? squareAt(g, (t.x[i] + t.x[t.at(i + 1)]) / 2, (t.z[i] + t.z[t.at(i + 1)]) / 2) : -1; if (q === t.a) sq = next; const sides = across(sq); rows[0].push(sides[0][0]); rows[1].push(sides[1][0]);
      if (pv) for (const k of [0, 1]) for (let a = 0; a < 5; a++) k ? vg.quad(pv[k][a + 1], sides[k][a + 1], sides[k][a], pv[k][a]) : vg.quad(pv[k][a], sides[k][a], sides[k][a + 1], pv[k][a + 1]); pv = sides; if (next !== sq) { sq = next; pv = across(sq); }
      if (br && !t.span) { const r = [[t.wl[i] + .8, 0], [t.wl[i] + .8, -1.3], [-t.wr[i] - .8, -1.3], [-t.wr[i] - .8, 0]].map(([o, dy]) => deck.v(t.x[i] + t.nx[i] * o, y + dy - .06, t.z[i] + t.nz[i] * o, grey)); if (pb) for (let a = 0; a < 3; a++) deck.quad(pb[a], pb[a + 1], r[a + 1], r[a]); pb = r; } else pb = null;
    }
    if (deck.ix.length) this.add(deck.geo(true), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { cast: true });
    const guide = 'if (uGuide > .5) { vec2 W = vec2(vR.z, vR.w); if (uAt.x > .5) { float q = s / uAt.w + uBase - uAt.y; if (uAt.z > .5) q = mod(q, uAt.z); W = vec2(99., 0.); if (q >= 0. && q < ' + (WAY - 1) + '.) { ivec2 e = ivec2(int(q), 0); W = mix(texelFetch(uWay, e, 0).xy, texelFetch(uWay, e + ivec2(1, 0), 0).xy, fract(q)); } } float d = abs(o - W.x); float dash = smoothstep(.3, .34, fract(s / 4.)) ; float k = (1. - smoothstep(.13, .13 + fw, d)) * dash * smoothstep(3., 10., dist) * (1. - smoothstep(130., 200., dist)); float over = clamp((uSpeed - W.y) / 9., -1., 1.); vec3 gc = over < 0. ? mix(vec3(.95, .72, .05), vec3(.1, .62, .3), -over) : mix(vec3(.95, .72, .05), vec3(.95, .08, .05), over); c = mix(c, gc, k * .85); }';
    // water: darker everywhere, a mirror where it stands, less of both where the tyres run
    const wet = 'if (uWet > .01) { float pud = smoothstep(.38, .72, fbm(vec2(s * .045, o * .5) + 11.) + .22 * abs(o) / ' + t.hw.toFixed(2) + '); film = min(1., uWet * 1.25) * (.45 + .55 * pud) * (1. - .45 * exp(-pow((abs(o - vR.z) - .8) / .3, 2.))); c *= 1. - .5 * uWet; c += (vn(vec2(s * 3., o * 9.)) - .5) * .02 * film * near; }';
    this.strips = [{ p: Float32Array.from(vg.p), wide: 6, row: rows.map((r) => Int32Array.from(r)) }];
    if (this.d.traffic) { yield* ways(this, b, vg); if (this.d.ribbons) yield* bridges(this, b, vg); }
    this.add(vg.geo(), this.groundMaterial('verge', THREE.DoubleSide));
    const L = (t.n * t.ds).toFixed(2), hw = t.hw.toFixed(2);
    // tarmac of a circuit for both looks: base is its bare colour
    const lap = (base, worn) => `{ float o = vR.x, s = vR.y, dist = length(vW - cameraPosition), near = exp(-dist / 45.); float gz = uTown > .5 ? -1.9 : vR.z, og = uTown > .5 ? -abs(o) : o; ${base}
        float rub = exp(-pow((og - gz) / 1.9, 2.)); c *= 1. - rub * .34; c *= 1. - .2 * exp(-pow((abs(og - gz) - .8) / .22, 2.)) * near;
        ${worn}
        float fw = max(fwidth(o), .012); float ln = 1. - smoothstep(.075, .075 + fw, abs(abs(o) - ${hw} + .3)); c = mix(c, vec3(.74), ln * .9 * min(1., .15 / fw + .25));
        if (uTown > .5) { float q = mod(s, 6.), ws = max(fwidth(s), .02); c = mix(c, vec3(.74), (1. - smoothstep(.06, .06 + fw, abs(o))) * smoothstep(0., ws, q) * (1. - smoothstep(3., 3. + ws, q)) * .92 * min(1., .12 / fw + .3)); }      // people come the other way: a line down the middle
        float back = ${L} - s; if (back < 4. || s < 4.) { float q = s < 4. ? s : -back; if (q > -1.2 && q < .4 && abs(o) < ${hw} - .5) { vec2 ck = floor(vec2(q / .4, o / .4)); c = mix(vec3(.05), vec3(.8), mod(ck.x + ck.y, 2.)); } }
        if (uTown < .5) for (int p = 0; p < 12; p++) { float q = back - 6.3 - float(p) * 8., oo = o - (mod(float(p), 2.) > .5 ? -1. : 1.) * min(2.6, ${hw} - 1.9); if ((abs(q) < .09 && abs(oo) < 1.25) || (q > 0. && q < 1.1 && abs(abs(oo) - 1.25) < .08)) c = vec3(.78); }
        ${wet}
        ${guide}
        diffuseColor.rgb = c; }`;
    // the realistic road: the same paint, water and markings on a surface of its own; water reflects the sky by itself there
    const film = () => ({ bare: true, dim: true, head: `${own ? 'varying vec4 vF, vJ; ' : ''}varying vec4 vR; uniform sampler2D uWay; uniform vec4 uAt; uniform float uBase, uSpeed, uGuide, uTown, uWet; uniform vec2 uFrom; uniform vec3 uSky; float film = 0., shine = 0.;`, emissive: '', rough: 'roughnessFactor = mix(gloss_, .07, film); bumpW *= 1. - .85 * film;', lit: ROADLIT,
      frag: t.open ? `{ float o = vR.x, s = vR.y, dist = length(vW - cameraPosition), near = exp(-dist / 45.), fw = max(fwidth(o), .012); ${own ? LANES(t.hw) : ''}${ROAD[t.data.surface](this.d.traffic ? 'side' : hw)}${own ? PAINT(t.hw) : ''} ${wet} ${guide} diffuseColor.rgb = c; }` : lap(ROAD.circuit(t.street), '') });
    this.add(b.geo(), patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .82, side: THREE.DoubleSide }), { key: 'road' + t.id, film, uniforms: this.u, attrs: `attribute vec4 aR; attribute float aV; varying vec4 vR; uniform float uWet;${own ? ' attribute vec4 aF, aJ; varying vec4 vF, vJ;' : ''}`, vert: `vR = aR; vR.w = mix(aR.w, aV, uWet);${own ? ' vF = aF; vJ = aJ;' : ''}`, head: (own ? 'varying vec4 vF, vJ; ' : '') + 'varying vec4 vR; uniform sampler2D uWay; uniform vec4 uAt; uniform float uBase, uSpeed, uGuide, uTown, uWet, uDrift, uNight; uniform vec3 uSky; float film = 0.;', emissive: '{ float up = max(0., normalize(cameraPosition - vW).y); totalEmissiveRadiance += uSky * film * film * (.05 + .8 * pow(1. - up, 7.)); }', rough: t.open && t.data.surface !== 'asphalt' ? 'roughnessFactor = 1. - film * .5;' : 'roughnessFactor = mix(roughnessFactor, .08, film);',
      frag: t.open ? `{ float o = vR.x, s = vR.y, dist = length(vW - cameraPosition), near = exp(-dist / 45.), fw = max(fwidth(o), .012); ${own ? LANES(t.hw) : ''}${LOOK[t.data.surface].road(this.d.traffic ? 'side' : hw)}${own ? PAINT(t.hw) : ''}
        if (uDrift > .5) c = ${t.data.surface === 'asphalt' ? 'min(vec3(.7), c * vec3(1.9, 1.85, 2.3))' : 'min(vec3(.75), c * 1.5)'};
        ${wet}
        ${guide}
        diffuseColor.rgb = c; }` : lap(`vec3 c = vec3(${t.street ? '.125,.125,.13' : '.105,.108,.118'}); c *= .86 + .3 * fbm(vec2(s * .05, o * .35)) + (vn(vW.xz * 26.) - .5) * .55 * near + (vn(vW.xz * 6.) - .5) * .16 * exp(-dist / 120.);`, 'if (uDrift > .5) c = vec3(.205, .197, .26) * (.86 + .3 * fbm(vec2(s * .03, o * 1.7))) * (1. - .16 * rub) * (1. - .25 * uNight);') }));
  }
  kerbs() {
    const t = this.track, [a, b] = (KERBS[t.id] ?? ['#c8242b', '#f3f1ea']).map((c) => new THREE.Color(c)), B = new Builder(['aS', 1]);
    for (const [flag, sd] of [[t.kerbL, 1], [t.kerbR, -1]]) { let prev = null; for (let q = 0; q <= t.n; q++) { const i = q % t.n; if (!flag[i]) { prev = null; continue; } const lim = Math.min(1.3, (sd > 0 ? t.wl[i] : t.wr[i]) - t.hw - .15); if (lim < .3) { prev = null; continue; }
      const r = [[-.12, .035], [lim * .55, .085], [lim, .03]].map(([o, y]) => B.v(t.x[i] + t.nx[i] * (t.hw + o) * sd, t.y[i] + t.up(i, (t.hw + o) * sd) + y, t.z[i] + t.nz[i] * (t.hw + o) * sd, null, 0, 0, { aS: q * t.ds })); if (prev) for (let k = 0; k < 2; k++) sd > 0 ? B.quad(prev[k], r[k], r[k + 1], prev[k + 1]) : B.quad(prev[k + 1], r[k + 1], r[k], prev[k]); prev = r; } }
    if (!B.ix.length) return; const V = (c) => `vec3(${c.r.toFixed(3)},${c.g.toFixed(3)},${c.b.toFixed(3)})`;
    this.add(B.geo(), patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), { key: 'kerb' + t.id, attrs: 'attribute float aS; varying float vS;', vert: 'vS = aS;', head: 'varying float vS;', frag: `{ float f = fract(vS / 3.), w = fwidth(vS / 3.); diffuseColor.rgb = mix(${V(a)}, ${V(b)}, mix(smoothstep(.5 - w, .5 + w, f), .5, clamp(w * 1.6 - .3, 0., 1.))) * (.8 + .3 * vn(vW.xz * 3.)); }`,
      // paint on concrete: worn through in places, black from tyres, a joint every metre and a half
      film: { tile: 'asphalt', size: 1.3, grain: .7, frag: `{ float f = fract(vS / 3.), w = fwidth(vS / 3.), n = vn(vW.xz * 2.3), m = vn(vW.xz * 9. + 4.), near = clamp(1.2 - w * 9., 0., 1.); diffuseColor.rgb = mix(${V(a)}, ${V(b)}, mix(smoothstep(.5 - w, .5 + w, f), .5, clamp(w * 1.6 - .3, 0., 1.))) * .74;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3, .29, .27), smoothstep(.56, .8, n * .55 + m * .45) * .75); diffuseColor.rgb *= 1. - .5 * smoothstep(.35, .85, vn(vec2(vS * .22, 3.)) * .7 + n * .35);
        diffuseColor.rgb *= 1. - .55 * near * (1. - smoothstep(.0, .018 + w * 2., abs(fract(vS / 1.5 + .5) - .5))); }` } }));
  }
  barriers() {
    if (this.track.open) { const W = new Builder(); if (!this.d.traffic) walls(this, W); boulders(this); if (!this.d.traffic) crowd(this); if (W.ix.length) this.add(W.geo(true), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, userData: { film: this.track.data.wall === 'snow' ? { tile: 'snow', size: 2.2, grain: .9 } : this.track.data.wall === 'bank' ? { tile: 'floor', size: 2, grain: .9 } : { tile: 'rock', size: 2.6, grain: .95 } } }), { cast: true }); return; }
    if (this.track.free) { if (this.track.fences?.length) fences(this); return; }      // public roads: nothing but the land and what stands on it
    const t = this.track, N = t.n, steel = new Builder(), board = new Builder(), tyres = new Builder(), fence = new Builder(), k = Math.round(12 / t.ds) * t.ds, start = (i) => Math.min(i, N - i) * t.ds;
    const armco = canvasTex(64, 64, (g) => { const gr = g.createLinearGradient(0, 0, 0, 64); [[0, '#d5d9da'], [.12, '#8d9396'], [.28, '#dfe3e4'], [.45, '#7c8285'], [.55, '#c9cdce'], [.72, '#dfe3e4'], [.88, '#83898c'], [1, '#b9bdbe']].forEach(([p, c]) => gr.addColorStop(p, c)); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(40,44,48,.5)'; g.fillRect(0, 0, 2, 64); });
    const COL = [['#ffd23a', '#17191d'], ['#1d5fd1', '#ffffff'], ['#f4f5f2', '#c8242b'], ['#17191d', '#ffd23a'], ['#0d5c46', '#f4f5f2'], ['#7fc4e4', '#16325c'], ['#c8242b', '#ffffff'], ['#f06a1d', '#17191d']];
    const ads = canvasTex(1024, 1024, (g) => SPONSORS.forEach((s, r) => { g.fillStyle = COL[r][0]; g.fillRect(0, r * 128, 1024, 128); g.fillStyle = COL[r][1]; g.font = '104px "Slot Board"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 512, r * 128 + 70, 960); }));
    const tyre = canvasTex(128, 128, (g) => { g.fillStyle = '#15171a'; g.fillRect(0, 0, 128, 128); for (let y = 0; y < 4; y++) { g.fillStyle = y === 1 ? '#c9cbc8' : '#24272b'; g.fillRect(0, y * 32 + 3, 128, 25); g.fillStyle = 'rgba(0,0,0,.45)'; for (let x = 0; x < 4; x++) { g.fillRect(x * 32, y * 32, 4, 32); } } });
    const mesh = canvasTex(64, 64, (g) => { g.strokeStyle = 'rgba(196,202,206,.6)'; g.lineWidth = 1.5; g.beginPath(); for (let a = 0; a <= 64; a += 16) { g.moveTo(a, 0); g.lineTo(a, 64); g.moveTo(0, a); g.lineTo(64, a); } g.stroke(); });
    const strip = (B, i, j, sd, wOf, y0, y1, u0, u1, v0, v1) => { const p = (q, y, u, v) => { const o = wOf(q) * sd; return B.v(t.x[q] + t.nx[q] * o, t.y[q] + t.up(q, o) + y, t.z[q] + t.nz[q] * o, null, u, v); }; const a = p(i, y0, u0, v0), b = p(j, y0, u1, v0), c = p(j, y1, u1, v1), d = p(i, y1, u0, v1); sd > 0 ? B.quad(a, d, c, b) : B.quad(a, b, c, d); };
    for (const sd of [1, -1]) { const W = sd > 0 ? t.wl : t.wr, G = sd > 0 ? t.gravL : t.gravR; for (let i = 0; i < N; i++) {
      if (t.lane?.gaps?.[sd > 0 ? 0 : 1][i]) continue; const j = (i + 1) % N, s = i * t.ds, cell = Math.floor(s / k), f0 = (s % k) / k, zone = Math.floor(s / 96) + (sd > 0 ? 0 : 3), show = t.street ? zone % 3 === 0 : zone % 4 === 0 || start(i) < 200, f1 = Math.min(1, f0 + t.ds / k), u = (f) => (sd > 0 ? f : 1 - f);
      if (show) { const r = (Math.floor(s / 96) * 5 + (sd > 0 ? 0 : 3)) % SPONSORS.length, v = 1 - (r + 1) / 8; strip(board, i, j, sd, (q) => W[q] + .02, 0, 1.12, u(f0), u(f1), v + .003, v + .122); } else strip(steel, i, j, sd, (q) => W[q] + .02, .05, .98, s / 2, (s + t.ds) / 2, 0, 1);
      if (G[i] && G[j] && !show) strip(tyres, i, j, sd, (q) => W[q] - .35, 0, 1.05, s / 2.4, (s + t.ds) / 2.4, 0, 1);
      if (t.street && !this.d.calm && !this.inTunnel(i) || start(i) < (this.d.calm ? 0 : 260) || this.fenceAt?.(i, sd)) strip(fence, i, j, sd, (q) => W[q] + .3, .9, 3.6, s * 1.7, (s + t.ds) * 1.7, 0, 4.6); } }
    const dbl = { side: THREE.DoubleSide }; this.add(steel.geo(), new THREE.MeshLambertMaterial({ map: armco, ...dbl }), { cast: true }); this.add(board.geo(), patch(new THREE.MeshLambertMaterial({ map: ads, ...dbl, emissive: 0xffffff, emissiveMap: ads, emissiveIntensity: this.mood.night * .22 }), { key: 'board', frag: 'if (gl_FrontFacing) diffuseColor.rgb = vec3(.4, .42, .44);', emissive: 'if (gl_FrontFacing) totalEmissiveRadiance = vec3(0.);', film: MILD }), { cast: true });      // plain from behind, as seen from the pit lane
    if (tyres.ix.length) this.add(tyres.geo(), new THREE.MeshLambertMaterial({ map: tyre, ...dbl })); if (fence.ix.length) this.add(fence.geo(), new THREE.MeshLambertMaterial({ map: mesh, transparent: true, depthWrite: false, ...dbl, userData: { net: true } }), { receive: false });
  }
  inTunnel(i) { return (this.d.tunnels ?? []).some(([a, b]) => i >= a && i <= b); }

  stands() {
    if (!this.standList.length) return; const B = new Builder(), C = new Builder(), conc = new THREE.Color('#b3b1aa'), roof = new THREE.Color('#e8e9e6'), post = new THREE.Color('#5d6468');
    for (const s of this.standList) { const rx = -s.fz, rz = s.fx, y = this.height(s.x, s.z), P = (u, v, h) => [s.x + rx * u + s.fx * v, y + h, s.z + rz * u + s.fz * v], h = s.len / 2, d = s.dep / 2, top = s.h * .62, foot = Math.min(-2, ...[[-h, -d], [h, -d], [-h, d], [h, d], [0, -d], [0, d]].map(([u, v]) => { const [x, , z] = P(u, v, 0); return this.stand(x, z) - y - .5; })), V = (b, p, c, u, v) => b.v(...p, c, u, v);
      C.quad(V(C, P(-h, d, 1.2), null, 0, 0), V(C, P(h, d, 1.2), null, s.len / 16, 0), V(C, P(h, -d + 1, top + 1), null, s.len / 16, s.dep / 9), V(C, P(-h, -d + 1, top + 1), null, 0, s.dep / 9));
      const q = (a, b, c, e, col) => B.quad(V(B, a, col), V(B, b, col), V(B, c, col), V(B, e, col)); q(P(-h, d, foot), P(h, d, foot), P(h, d, 1.3), P(-h, d, 1.3), conc); q(P(h, -d, foot), P(-h, -d, foot), P(-h, -d, s.h), P(h, -d, s.h), conc);
      for (const e of [-h, h]) { const a = [P(e, d, foot), P(e, -d, foot), P(e, -d, top + 1.8), P(e, d, 1.6)]; q(...a, conc); } if (s.bare) continue; q(P(-h - .5, d + 1.5, s.h + 1.6), P(h + .5, d + 1.5, s.h + 1.6), P(h + .5, -d - .3, s.h), P(-h - .5, -d - .3, s.h), roof); q(P(-h - .5, d + 1.5, s.h + 1), P(h + .5, d + 1.5, s.h + 1), P(h + .5, d + 1.5, s.h + 1.7), P(-h - .5, d + 1.5, s.h + 1.7), roof);
      for (let u = -h + 1; u <= h; u += Math.max(8, s.len / 7)) { const [x, , z] = P(u, -d + 2.2, 0); B.box(x, y + s.h / 2, z, .25, s.h, .25, post); } }
    const crowd = canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#6b6d70'; g.fillRect(0, 0, w, h); const r = rnd(5), c = ['#e8402a', '#f4f5f2', '#1d5fd1', '#ffd23a', '#17191d', '#7fc4e4', '#0d5c46', '#f06a1d', '#d8b48e', '#c3c8cc']; for (let y = 0; y < 16; y++) { g.fillStyle = 'rgba(30,32,36,.55)'; g.fillRect(0, y * 16 + 12, w, 4); for (let x = 0; x < 64; x++) { if (r() < .16) continue; g.fillStyle = c[(r() * c.length) | 0]; g.fillRect(x * 8 + 1, y * 16 + 5, 6, 8); g.fillStyle = r() < .7 ? '#d9a982' : '#6b4630'; g.fillRect(x * 8 + 2.5, y * 16 + 1, 3.4, 4); } } });
    this.add(B.geo(true), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { cast: true }); this.add(C.geo(), new THREE.MeshLambertMaterial({ map: crowd, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: crowd, emissiveIntensity: this.mood.night * .12 }));
  }
  *trees() {
    this.stock = new Stock(this);
    const id = this.track.id, T = this.d.trees, cells = new Map(), shade = (g, f) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const col = f(p.getX(i), p.getY(i), p.getZ(i)); c.set(col, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
    const join = (gs) => { const B = new THREE.BufferGeometry(), all = gs.map((g) => (g.index ? g.toNonIndexed() : g)); for (const k of ['position', 'normal', 'color']) { const a = new Float32Array(all.reduce((s, g) => s + g.attributes[k].array.length, 0)); let o = 0; for (const g of all) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } B.setAttribute(k, new THREE.BufferAttribute(a, 3)); } return B; };
    const blob = (r, x, y, z, sy, seed, det = 1) => { const g = new THREE.IcosahedronGeometry(r, det), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 1 + .16 * Math.sin(a * 5 + seed) * Math.cos(c * 4 + b * 3 + seed); p.setXYZ(i, a * k + x, b * k * sy + y, c * k + z); } g.computeVertexNormals(); return shade(g, (_, h) => { const v = .55 + .5 * smooth(y - r * sy, y + r * sy, h); return [v, v, v]; }); };
    const trunk = (r, h) => shade(new THREE.CylinderGeometry(r * .7, r, h, 5).translate(0, h / 2, 0), () => [.62, .45, .32]), cone = (r, h, y) => shade(new THREE.ConeGeometry(r, h, 7).translate(0, y + h / 2, 0), (_, q) => { const v = .5 + .5 * (q - y) / h; return [v, v, v]; });
    const kinds = [join([trunk(.28, 3), blob(2.7, 0, 5.4, 0, 1.05, 1), blob(1.9, 1.5, 4.3, .7, .95, 3), blob(1.8, -1.2, 4.5, -1, .95, 5)]), join([trunk(.22, 2), cone(2.3, 4.6, 1.5), cone(1.8, 4, 4), cone(1.2, 3.6, 6.6)]), join([trunk(.24, 6), blob(2.6, 0, 7, 0, .42, 2), blob(1.7, 1.3, 6.5, .8, .42, 4)])];
    const far = [blob(3.1, 0, 5, 0, 1.1, 1, 0), shade(new THREE.ConeGeometry(2.1, 9, 5, 1, true).translate(0, 5.8, 0), (_, q) => { const v = .5 + .5 * (q - 1.3) / 9; return [v, v, v]; }), join([shade(new THREE.CylinderGeometry(.2, .24, 6, 3, 1, true).translate(0, 3, 0), () => [.62, .45, .32]), blob(2.7, 0, 7, 0, .42, 2, 0)])];
    this.light = this.wood < .7 || this.thin; this.treeFar = Math.min(this.mood.far * .8, this.light ? 900 : 1700); this.treeCells = []; this.treeAt = { value: new THREE.Vector4() }; const mix = { track01: .05, track02: .2, track03: .1, track04: .55, track05: .05, track08: .7, track12: .15, track13: .5, track22: .6, ...TREES }[id] ?? .14, palm = { track01: .6, track05: .6, track16: .12 }[id] ?? 0, hue = [[.26, .4, .3], [.36, .24, .36], [.24, .36, .3]], shapes = (off) => kinds.map(() => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), own = { attrs: 'uniform vec4 uTrees;', vert: turns(off), key: (this.d.surface === 'snow' ? 'snowtree' : 'tree') + (off ? 'far' : ''), uniforms: { ...this.u, uTrees: this.treeAt } }; return this.d.surface === 'snow' ? patch(m, { ...own, frag: '{ vec3 nn = normalize(cross(dFdx(vW), dFdy(vW))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.84, .89, .95), smoothstep(.12, .6, abs(nn.y)) * .85); }' }) : patch(m, { ...own, head: 'uniform float uDrift;', frag: 'if (uDrift > .5) { float lum = dot(diffuseColor.rgb, vec3(.3, .55, .15)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, 1.15, .42) * lum, .7) * 2.1; }' }); }), mats = shapes(false), matsFar = shapes(true);
    for (let k = 0; k < T.length; k += 2) { if (this.wood < 1 && (k * .30901699) % 1 > this.wood) continue; const [x, z] = treeAt(T, k); if (this.standList.some((s) => Math.hypot(s.x - x, s.z - z) < s.len / 2 + 9) || this.track.ground(x, z) === 6) continue; const ty = this.rng() < palm ? 2 : this.rng() < mix ? 1 : 0, key = `${ty}|${Math.floor(x / 120)}|${Math.floor(z / 120)}`; (cells.get(key) ?? cells.set(key, []).get(key)).push([x, z]); }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    for (const [key, L] of cells) { if (this.track.part) yield; const ty = +key[0], m = new THREE.InstancedMesh(kinds[ty], mats[ty], L.length); L.forEach(([x, z], i) => { const y = this.stand(x, z) - .25, room = this.crown(x, y, z, .8 + this.rng() * .75, [3.7, 2.4, 3.5][ty], [2.2, 1.4, 5.6][ty]), s = room < .3 ? 0 : room; M.compose(new THREE.Vector3(x, y, z), Q.setFromAxisAngle(U, this.rng() * 6.3), new THREE.Vector3(s, s * (.9 + this.rng() * .35), s)); m.setMatrixAt(i, M); const [h, sa, l] = hue[ty]; m.setColorAt(i, col.setHSL(h + (this.rng() - .5) * .07, sa, l * (.75 + this.rng() * .5))); const e = M.elements; this.stock.tree(ty, x, y, z, s, s ? e[5] / s : 1, Math.atan2(e[8], e[0]), Math.abs(e[8] * 7.3) % 1); }); m.castShadow = true; m.computeBoundingSphere(); const f = new THREE.InstancedMesh(far[ty], matsFar[ty], L.length); f.instanceMatrix = m.instanceMatrix; f.instanceColor = m.instanceColor; f.boundingSphere = m.boundingSphere; this.group.add(m, f); this.treeCells.push([m, f, m.boundingSphere]); }
    this.mix_ = mix; this.stock.thicken(); this.stock.stack();
  }
  // start gantry with the lights, footbridges, braking boards, marshal posts
  furniture() {
    const t = this.track, B = new Builder(), dark = new THREE.Color('#2a2d32'), white = new THREE.Color('#f4f5f2'), span = (i, h) => { const a = t.wl[i] + 1, b = t.wr[i] + 1, clear = (o, m) => { let q = o; while (q < o + 40 && this.inPits(t.x[i] + t.nx[i] * q * m, t.z[i] + t.nz[i] * q * m, .6)) q += .5; return q; }, A = clear(a, 1), Z = clear(b, -1), th = -t.th[i], mid = (a - b) / 2, x = t.x[i] + t.nx[i] * mid, z = t.z[i] + t.nz[i] * mid; for (const o of [A, -Z]) { const x = t.x[i] + t.nx[i] * o, z = t.z[i] + t.nz[i] * o, foot = Math.min(0, this.stand(x, z) - t.y[i]) - .6; B.box(x, t.y[i] + (h + foot) / 2, z, .6, h - foot, .6, dark, t.th[i]); } return { x, z, len: a + b, full: A + Z, shift: (A - Z) / 2 - mid, th, y: t.y[i] }; };
    const sign = (text, bg, fg) => canvasTex(1024, 96, (g) => { g.fillStyle = bg; g.fillRect(0, 0, 1024, 96); g.fillStyle = fg; g.font = '78px "Slot Board"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, 52, 980); });
    const beam = (i, h, text, bg, fg) => { const s = span(i, h), len = Math.min(s.len - 1, 26); B.box(s.x + t.nx[i] * s.shift, s.y + h + .1, s.z + t.nz[i] * s.shift, .7, .5, s.full, dark, t.th[i]); for (const f of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, len * 96 / 1024), new THREE.MeshBasicMaterial({ map: sign(text, bg, fg) })); m.position.set(s.x - Math.cos(t.th[i]) * .5 * f, s.y + h + .4, s.z - Math.sin(t.th[i]) * .5 * f); m.rotation.y = -t.th[i] - Math.PI / 2 * f; m.material.color.setScalar(this.mood.night > .9 ? .6 : .9); this.group.add(m); } return s; };
    this.lampMat = []; const mine = (i) => !t.part || i >= t.a && i < t.b, last = () => { if (mine(this.d.finish)) beam(this.d.finish, 5.2, 'FINISH', '#e5316b', '#ffffff'); if (B.ix.length) this.add(B.geo(true), new THREE.MeshLambertMaterial({ vertexColors: true }), { cast: true }); };
    const at = t.open ? this.d.start + 5 : 1; if (!mine(at)) return last(); const g = beam(at, 6.6, L(t.name).toUpperCase(), '#17191d', '#ffd23a'); const lampG = new THREE.CircleGeometry(.24, 18);
    for (let k = 0; k < 5; k++) { const m = new THREE.MeshBasicMaterial({ color: 0x24080a }); this.lampMat.push(m); for (const y of [0, .62]) { const l = new THREE.Mesh(lampG, m), o = (2 - k) * 1.05; l.position.set(g.x - Math.cos(t.th[at]) * .62 + t.nx[at] * o, g.y + 5.55 - y, g.z - Math.sin(t.th[at]) * .62 + t.nz[at] * o); l.rotation.y = -t.th[at] - Math.PI / 2; this.group.add(l); } } B.box(g.x, g.y + 5.25, g.z, .9, 1.5, 5.6, dark, t.th[at]);
    if (t.open) return last();
    if (!t.street) for (const [f, r] of [[.36, 3], [.71, 1]]) { let i = Math.round(f * t.n); for (let q = 0; q < (t.banked ? 500 : 200) && (Math.abs(t.kap[i % t.n]) > .0008 || Math.abs(t.tilt[i % t.n]) > .01); q++) i++; i %= t.n; if (t.wl[i] + t.wr[i] < 60) beam(i, 6.2, SPONSORS[r], r === 3 ? '#0d5c46' : '#1d5fd1', '#ffffff'); }
    const plates = [50, 100, 150].map((d) => canvasTex(128, 128, (c) => { c.fillStyle = '#f4f5f2'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#17191d'; c.lineWidth = 8; c.strokeRect(4, 4, 120, 120); c.fillStyle = '#17191d'; c.font = '76px "Slot Board"'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(d, 64, 70, 110); })).map((map) => new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: this.mood.night * .3, userData: { film: MILD } })), pg = new THREE.PlaneGeometry(1.25, 1.25), v = this.profile.v;
    for (let i = 0; i < t.n; i++) { const b = (i + 1) % t.n; let peak = 0; for (let q = 0; q < 70; q++) peak = Math.max(peak, v[(i - q + t.n) % t.n]); let low = true; for (let q = -12; q <= 12; q++) if (v[(i + q + t.n) % t.n] < v[i] - 1e-6) low = false; if (!low || peak - v[i] < 22) continue; let e = i; for (let q = 0; q < 40 && Math.abs(t.lkap[e]) > .006; q++) e = (e - 1 + t.n) % t.n; const sd = t.kap[i] > 0 ? 1 : -1;
      for (const k of [0, 1, 2]) { const j = (e - Math.round((k + 1) * 50 / t.ds) + t.n) % t.n, w = Math.min(t.hw + 3.2, (sd > 0 ? t.wl[j] : t.wr[j]) + .7), jy = t.y[j] + t.up(j, w * sd); if (this.onRoad(t.x[j] + t.nx[j] * w * sd, t.z[j] + t.nz[j] * w * sd, .8, j) || this.inPits(t.x[j] + t.nx[j] * w * sd, t.z[j] + t.nz[j] * w * sd, .8)) continue; const m = new THREE.Mesh(pg, plates[k]); m.position.set(t.x[j] + t.nx[j] * w * sd, jy + 1.9, t.z[j] + t.nz[j] * w * sd); m.rotation.y = -t.th[j] - Math.PI / 2; this.group.add(m); B.box(m.position.x + Math.cos(t.th[j]) * .035, jy + 1.9, m.position.z + Math.sin(t.th[j]) * .035, .04, 1.25, 1.25, dark, t.th[j]); B.box(m.position.x + Math.cos(t.th[j]) * .06, jy + .7, m.position.z + Math.sin(t.th[j]) * .06, .08, 1.6, .08, dark); } }
    const orange = new THREE.Color('#f06a1d'); if (!t.street) for (let i = 40; i < t.n - 20; i += Math.round(330 / t.ds)) { const sd = t.kap[i] > 0 ? 1 : -1, w = (sd > 0 ? t.wl[i] : t.wr[i]) + 1.8, iy = t.y[i] + t.up(i, w * sd); if (this.onRoad(t.x[i] + t.nx[i] * w * sd, t.z[i] + t.nz[i] * w * sd, 1.8, i) || this.inPits(t.x[i] + t.nx[i] * w * sd, t.z[i] + t.nz[i] * w * sd, 1.8)) continue; B.box(t.x[i] + t.nx[i] * w * sd, iy + .9, t.z[i] + t.nz[i] * w * sd, 2.2, 2.2, 1.7, orange, t.th[i]); B.box(t.x[i] + t.nx[i] * w * sd, iy + 2.1, t.z[i] + t.nz[i] * w * sd, 2.7, .14, 2.2, white, t.th[i]); }
    this.add(B.geo(true), new THREE.MeshLambertMaterial({ vertexColors: true }), { cast: true });
  }
  // The pit lane (pitlane.js): tarmac, a line on both sides, the boxes, and signs where the speed limit begins and ends. Beside it the ground is led down to the land.
  pitLane(l, bike = false) {
    const IN = l.aside, t = this.track, road = new Builder(), soil = new Builder(), line = new Builder(), post = new Builder(), sd = l.side, grey = new THREE.Color('#3b3d41'), white = new THREE.Color('#e9e9e4'), yellow = new THREE.Color('#ffd23a'), dark = new THREE.Color('#2a2d32'), g = this.d.grid, mw = this.d.map, out = l.out;
    // a place u metres to the left of the middle of the lane
    const at = (p, u, up) => { const th = l.at(l.th, p); return [l.at(l.x, p) + Math.sin(th) * u, l.at(l.y, p) + up, l.at(l.z, p) - Math.cos(th) * u]; };
    // how wide it is at p, to the right and to the left: with room for the boxes, and never over the road
    const wide = (p) => { const k = !l.real ? 1 : smooth(l.first - 26, l.first - 10, p) * (1 - smooth(l.last + 10, l.last + 26, p)), o = l.at(l.off, p), r = [-2.5 - (sd < 0 ? (out - 2.5) * k : 0), 2.5 + (sd > 0 ? (out - 2.5) * k : 0)], room = Math.abs(o) - t.hw + .1; if (o > 0) r[0] = Math.max(r[0], -room); else r[1] = Math.min(r[1], room); return r; };
    const strip = (B, a, b, f, c, up, step = 3) => { let q = null; const n = Math.max(1, Math.round(Math.abs(b - a) / step)); for (let k = 0; k <= n; k++) { const p = a + (b - a) * k / n, w = f(p), r = w && w[1] - w[0] > .02 ? w.map((u, m) => { const P = at(p, u, Array.isArray(up) ? up[m] : up); return c ? B.v(...P, c) : B.v(...P, null, (P[0] - g.x0) / mw.w, (P[2] - g.z0) / mw.h); }) : null; if (q && r) B.quad(q[0], r[0], r[1], q[1]); q = r; } };
    strip(road, l.from, l.to, wide, grey, .03); const far = (p) => Math.abs(l.at(l.off, p)) > t.hw + 5;
    if (l.real) { for (const m of [0, 1]) strip(soil, l.from, l.to, (p) => { const w = wide(p), o = l.at(l.off, p); return (o > 0 ? m === 0 : m === 1) && !far(p) ? null : m ? [w[1] - .1, w[1] + 5] : [w[0] - 5, w[0] + .1]; }, null, m ? [.02, -1.3] : [-1.3, .02]); }
    if (l.real) for (const m of [0, 1]) strip(line, l.from + 12, l.to - 12, (p) => { const o = l.at(l.off, p); if (Math.abs(o) < t.hw + 2.7) return null; return m ? [2.2, 2.34] : [-2.34, -2.2]; }, white, .045);
    for (const p of [l.slow, l.free]) strip(line, p - .25, p + .25, (q) => { const w = wide(q); return [w[0] + .3, w[1] - .3]; }, white, .05);
    const a = IN * sd, [b0, b1] = [Math.min(a - 1.35, a + 1.35), Math.max(a - 1.35, a + 1.35)], half = Math.min(3.4, l.gap / 2 - .25); for (let k = 0; k < l.count; k++) { const p = l.box(k); for (const q of [p + half, p - half]) strip(line, q - .06, q + .06, () => [b0, b1], yellow, .05); strip(line, p - half, p + half, () => (sd > 0 ? [b1 - .14, b1] : [b0, b0 + .14]), yellow, .05); }
    const mat = (o, more = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: o, polygonOffsetUnits: o, ...more }); if (soil.ix.length) this.add(soil.geo(), this.groundMaterial('far', THREE.DoubleSide)); if (road.ix.length) this.add(road.geo(), mat(-2)); this.add(line.geo(), mat(-4));
    const plate = (text, ring) => canvasTex(128, 128, (g) => { g.fillStyle = '#17191d'; g.fillRect(0, 0, 128, 128); g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fillStyle = '#f4f5f2'; g.fill(); g.lineWidth = 12; g.strokeStyle = ring; g.stroke(); g.fillStyle = '#17191d'; g.font = '62px "Slot Board"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 69, 90); if (ring !== '#d71921') { g.lineWidth = 9; g.beginPath(); g.moveTo(28, 100); g.lineTo(100, 28); g.stroke(); } }, { repeat: false });
    for (const [p, ring] of [[l.slow, '#d71921'], [l.free, '#55585e']]) { const w = wide(p), [x, y, z] = at(p, sd > 0 ? w[1] + .7 : w[0] - .7, 0), th = l.at(l.th, p), m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshLambertMaterial({ map: plate(bike ? '60' : '80', ring), userData: { film: MILD } })); m.position.set(x, y + 1.9, z); m.rotation.y = -th - Math.PI / 2; this.group.add(m); post.box(x + Math.cos(th) * .06, y + .9, z + Math.sin(th) * .06, .08, 1.9, .08, dark); } this.add(post.geo(true), new THREE.MeshLambertMaterial({ vertexColors: true }));
  }
  setLights(n) { this.lampMat.forEach((m, k) => m.color.set(k < n ? 0xff1a1a : 0x24080a)); }
  tunnels() {
    const t = this.track, B = new Builder(), L = new Builder(), c = new THREE.Color('#a9a59a'), segs = [...(this.d.tunnels ?? [])].filter(([a, b]) => t.part || b - a < t.n / 3).sort((a, b) => a[0] - b[0]);
    for (const [a, b] of segs) { let p = null, l = null; for (let i = Math.max(a, t.a); i <= Math.min(b, t.b); i++) { const y = t.y[i], P = (o, h) => [t.x[i] + t.nx[i] * o, y + h, t.z[i] + t.nz[i] * o], w1 = t.wl[i] + .4, w2 = -t.wr[i] - .4, r = [[w1, -.5], [w1, 5.4], [w2, 5.4], [w2, -.5]].map(([o, h]) => B.v(...P(o, h), c)), r2 = [[t.hw * .6, 5.3], [t.hw * .6 - .5, 5.3], [-t.hw * .6 + .5, 5.3], [-t.hw * .6, 5.3]].map(([o, h]) => L.v(...P(o, h))); if (p) { for (let k = 0; k < 3; k++) B.quad(p[k], p[k + 1], r[k + 1], r[k]); if (i % 3) { L.quad(l[0], l[1], r2[1], r2[0]); L.quad(l[2], l[3], r2[3], r2[2]); } } p = r; l = r2; } }
    if (B.ix.length) { this.add(B.geo(true), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x3a3020 }), { cast: true }); this.add(L.geo(), new THREE.MeshBasicMaterial({ color: 0xffe2a8, side: THREE.DoubleSide })); }
  }
  lamps() {                                                   // floodlight masts: the light itself is painted, not computed
    const t = this.track, P = new Builder(), dark = new THREE.Color('#33373c'), pos = [], every = Math.round((t.street ? 45 : 60) / t.ds); for (let i = 5; i < t.n; i += every) { if (this.inTunnel(i)) continue; const wide = (m) => ((m > 0 ? t.wl[i] : t.wr[i]) + (t.free ? .5 : 1.4)) * m, taken = (m) => this.inPits(t.x[i] + t.nx[i] * wide(m), t.z[i] + t.nz[i] * wide(m), .4), s0 = (i / every | 0) % 2 ? 1 : -1, sd = taken(s0) ? -s0 : s0, w = wide(sd); if (sd !== s0 && taken(sd)) continue; const x = t.x[i] + t.nx[i] * w, z = t.z[i] + t.nz[i] * w, h = (t.street ? 7 : 11) + t.up(i, w); if (this.onRoad(x, z, .6, i)) continue; P.box(x, t.y[i] + h / 2, z, .22, h, .22, dark); pos.push([x, t.y[i] + h, z, i, sd]); }
    this.add(P.geo(true), new THREE.MeshLambertMaterial({ vertexColors: true })); const glow = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,240,205,1)'); r.addColorStop(.25, 'rgba(255,220,160,.55)'); r.addColorStop(1, 'rgba(255,200,130,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }, { repeat: false }); this.glow = glow;
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos.flatMap((p) => p.slice(0, 3)), 3)); const pts = new THREE.Points(pg, new THREE.PointsMaterial({ map: glow, size: t.street ? 4 : 7, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: this.mood.night })); this.group.add(pts);
    const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .5 * this.mood.night, polygonOffset: true, polygonOffsetFactor: -4 }), pos.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); pos.forEach(([, , , i], k) => M.compose(new THREE.Vector3(t.x[i], t.y[i] + .16, t.z[i]), q.setFromEuler(e.set(0, -t.th[i], Math.atan(t.slope[i]), 'YXZ')), new THREE.Vector3(46, 1, t.w + 14)) && pool.setMatrixAt(k, M)); pool.computeBoundingSphere(); this.group.add(pool);
  }
  // before each picture: what the camera sees of it. go = how fast the camera moves, h = the height of the picture
  // renderer, pic, seat: only for the realistic look, whose plants depend on them
  view(cam, go, h, inside = false, { renderer, pic, seat = 0, me } = {}) {
    if (REAL.on && renderer) { this.flora ??= new Flora(this, renderer, REAL.low); this.flora.view(cam, seat, pic, this.u.uTime.value); } people(this, REAL.on, cam.position); this.flora?.show(REAL.on);
    if (!this.fall) return; const f = this.fall, r = inside ? 0 : this.weather.rain; f.uCam.value.copy(cam.position); f.uGo.value.copy(go); f.uH.value = h; f.uLit.value = REAL.on ? 1 : 0; if (REAL.on) { const l = me?.userData.lamps?.[0]?.[0]; f.uLamp.value.w = 0; if (l && l.intensity > 0) { me.updateMatrixWorld(); const e = me.matrixWorld.elements; f.uLamp.value.set(e[12] + e[0] * 1.8, e[13] + .6, e[14] + e[2] * 1.8, 1); f.uBeam.value.set(e[0], e[1] - .02, e[2]).normalize(); } }
    f.uK.value = (this.weather.snow ? .95 : .34 + .2 * r) * smooth(0, .12, r); this.drops.o.visible = r > .01; this.drops.o.geometry.setDrawRange(0, 2 * Math.round(this.drops.n * (.25 + .75 * r) / 2));
  }
  drift(on) { if (!!this.u.uDrift.value === on) return; this.u.uDrift.value = on ? 1 : 0; this.shown = -1; this.clouds(); }
  tick(dt) { this.u.uTime.value += dt; if (this.fall) this.fall.uT.value += dt; this.clouds(); }
  // lite: a device that is too slow for all of it
  update(focus, lite = false) {
    if (this.plain) { const g = this.d.grid, k = squareAt(g, focus.x, focus.z), y = (k < 0 ? 0 : g.deep[k]) - 4, p = this.plain.position; p.set(focus.x, p.y === 0 || Math.abs(p.y - y) > 60 ? y : p.y + (y - p.y) * .01, focus.z); }
    this.show(focus, lite); this.aim(focus);
  }
  aim(focus) { const s = this.sun; if (s.isSunLight) return s.matrixWorld.setPosition(this.sunDir); s.target.position.copy(focus); s.position.copy(focus).addScaledVector(this.sunDir, 320); }
  // the near and the far shapes of land and trees, seen from there
  show(focus, lite) {
    for (const b of this.blocks) { const off = Math.max(b.x0 - focus.x, focus.x - b.x1, b.z0 - focus.z, focus.z - b.z1) > (lite ? 450 : 1300); if (off !== b.far.visible) { b.far.visible = off; for (const m of b.m) m.visible = !off; } }
    for (const m of this.parts) { const s = m.geometry.boundingSphere; m.visible = Math.hypot(s.center.x - focus.x, s.center.z - focus.z) - s.radius < this.mood.far * 1.05; }      // beyond that there is only haze
    if (this.treeCells.length) { const near = this.light ? 95 : 165, end = this.treeFar; this.treeAt.value.set(focus.x, focus.z, near, end); for (const [m, f, { center: c, radius: r }] of this.treeCells) { const d = Math.hypot(c.x - focus.x, c.z - focus.z); m.visible = !REAL.on && d - r < near; f.visible = !REAL.on && d + r > near * SPREAD && d - r < end; } }
  }
  dispose() { this.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !KEEP(o.geometry) && !GUEST(o.geometry)) o.geometry.dispose(); for (const m of [o.material].flat()) if (m && !KEPT(m)) { if (!m.map?.Z) m.map?.dispose(); if (!this.whole?.spare(m)) m.dispose(); } o.dispose?.(); }); this.sun?.shadow.map?.dispose(); this.star?.shadow.dispose(); for (const m of this.skies ?? []) m.dispose(); }
}
