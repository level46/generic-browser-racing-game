// What the ground, walls and trunks are made of, close up: tiles that repeat without a seam, painted by the graphics chip when the game starts, so nothing has to be loaded.
// Two stacks of pictures: colour (as its root, for the dark tones) with height, and slope with roughness and the shade in the gaps.
import * as THREE from 'three';
import { REAL } from './film.js';
// the numbers of the tiles, as the shaders name them, and how many metres one of them covers
export const TILE = { gravel: 0, dirt: 1, asphalt: 2, snow: 3, grass: 4, floor: 5, rock: 6, plaster: 7, sand: 8, leaves: 9 };
const N = Object.keys(TILE).length, STEEP = [1.5, .8, .55, .9, 1.5, 1.6, 2.2, .35, .9, 1.5];
const make = `precision highp float; uniform float layer; varying vec2 vUv;
vec3 h3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float vn(vec2 p, float n) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 a = mod(i, n), b = mod(i + 1., n); return mix(mix(h3(a).x, h3(vec2(b.x, a.y)).x, f.x), mix(h3(vec2(a.x, b.y)).x, h3(b).x, f.x), f.y); }
float fbm(vec2 u, float n) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vn(u * n + float(i) * 7., n); n *= 2.; a *= .5; } return s; }
// stones: distance to the nearest middle, its number, and how far the edge to the next one is
vec4 vor(vec2 p, float n) { vec2 i = floor(p), f = fract(p); vec2 best = vec2(0.); float d1 = 9., d2 = 9.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 g = vec2(float(x), float(y)), c = mod(i + g, n), o = g + .12 + .76 * h3(c + 3.).xy - f; float d = dot(o, o); if (d < d1) { d2 = d1; d1 = d; best = c; } else if (d < d2) d2 = d; } return vec4(sqrt(d1), sqrt(d2) - sqrt(d1), best); }
// one size of loose stones over what lies there: n across the tile, share of the places that have one
void stones(vec2 u, float n, float share, float tall, vec3 a, vec3 b, inout vec3 c, inout float h) { vec2 w = vec2(vn(u * n * 2., n * 2.), vn(u * n * 2. + 5., n * 2.)) - .5; vec4 v = vor(u * n + w * .5, n); vec3 r = h3(v.zw + n); if (r.x > share) return; float R = .26 + .24 * r.y, k = 1. - v.x / R; if (k <= 0.) return; float top = h * .55 + tall * (.35 + .65 * r.z) * sqrt(min(1., k * 2.2)); if (top < h) return; c = mix(a, b, r.y) * (.68 + .64 * r.z) * (.8 + .35 * vn(u * n * 6., n * 6.)) * mix(.55, 1., smoothstep(0., .3, k)); h = top; }
// thin things lying about: needles, blades, straw. Every cell holds a line of its own direction
float straw(vec2 u, float n, float lean, float thin, out vec3 r) { vec2 p = u * n, i = floor(p); float best = 0.; r = vec3(0.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 c = mod(i + vec2(float(x), float(y)), n); vec3 q = h3(c + 11.); float a = (q.x - .5) * lean; vec2 o = p - i - vec2(float(x), float(y)) - .5 - (q.yz - .5) * .7, e = vec2(cos(a), sin(a)); float l = dot(o, e), s = abs(dot(o, vec2(-e.y, e.x)) + .12 * l * l * (q.z - .5) * 4.), k = smoothstep(thin * (1. - abs(l) * .95), 0., s) * step(abs(l), .95); k *= .5 + .5 * q.y; if (k > best) { best = k; r = q; } } return best; }
void main() {
  vec2 u = vUv; vec3 c = vec3(.5), r; float h = .5, f = fbm(u, 5.), g = fbm(u + .37, 13.), fine = vn(u * 230., 230.); int L = int(layer + .5);
  if (L == 0) { c = mix(vec3(.13, .098, .068), vec3(.215, .168, .12), f) * (.7 + .6 * g) * (.8 + .4 * fine); h = .18 * f + .08 * fine; stones(u, 150., .75, .2, vec3(.16, .13, .1), vec3(.27, .235, .19), c, h); stones(u, 74., .6, .34, vec3(.13, .115, .1), vec3(.3, .265, .22), c, h); stones(u, 36., .34, .56, vec3(.12, .11, .1), vec3(.3, .275, .24), c, h); stones(u + .5, 17., .16, .85, vec3(.12, .112, .105), vec3(.27, .25, .225), c, h); }
  else if (L == 1) { c = mix(vec3(.135, .103, .072), vec3(.2, .157, .112), f) * (.76 + .48 * g); h = .35 * f + .1 * g + .04 * fine; stones(u, 120., .42, .12, vec3(.15, .125, .095), vec3(.25, .215, .175), c, h); stones(u, 48., .12, .22, vec3(.15, .13, .11), vec3(.28, .25, .21), c, h); }
  else if (L == 2) { c = vec3(.052, .052, .055) * (.75 + .5 * f); h = .25 + .1 * g; stones(u, 190., .85, .3, vec3(.05, .05, .052), vec3(.135, .132, .128), c, h); stones(u, 105., .6, .42, vec3(.055, .055, .057), vec3(.17, .165, .158), c, h); c *= .9 + .2 * g; }
  else if (L == 3) { float s = fbm(u + .2, 9.); h = .55 * f + .3 * s + .1 * vn(u * 90., 90.) + .05 * fine; c = mix(vec3(.62, .7, .82), vec3(.86, .885, .92), smoothstep(.25, .75, h)); }
  else if (L == 4) { c = mix(vec3(.085, .096, .033), vec3(.13, .145, .054), f); h = .1 + .1 * f; float k; for (int i = 0; i < 5; i++) { float b = float(i); k = straw(u + b * .173, 26. + b * 9., 5.5, .085, r); vec3 q = mix(vec3(.085, .125, .032), vec3(.19, .215, .075), r.y); q = mix(q, vec3(.33, .285, .16), step(.86, r.z)); if (k > .02) { float t = .3 + b * .13 + k * .12; if (t > h) { c = q * (.5 + .6 * k) * (.7 + .5 * f); h = t; } } } }
  else if (L == 5) { float m = smoothstep(.42, .58, fbm(u + .6, 4.)), bump = vor(u * 34. + g, 34.).x; c = mix(vec3(.085, .06, .038) * (.6 + .8 * g), mix(vec3(.05, .072, .02), vec3(.13, .16, .045), 1. - bump) * (.6 + .7 * fine), m); h = mix(.12 * g, .3 + .3 * (1. - bump), m); float k; for (int i = 0; i < 4; i++) { float b = float(i); k = straw(u + b * .21, 30. + b * 12., 6.3, .05, r); if (k > .1 && r.x > .3 + m * .45) { c = mix(vec3(.12, .07, .032), vec3(.2, .145, .075), r.y) * (.4 + .7 * k); h += .1; } } k = straw(u, 7., 6.3, .035, r); if (k > .1 && r.z > .6) { c = vec3(.085, .065, .05) * (.5 + .7 * k); h = .65 + .2 * k; } }
  else if (L == 6) { vec4 v = vor(u * 6. + vec2(g, f) * 1.6, 6.), w = vor(u * 17. + vec2(f, g) * 1.4, 17.); float crack = smoothstep(0., .1, v.y) * mix(.6, 1., smoothstep(0., .09, w.y)); h = (.35 + .35 * h3(v.zw).x + .16 * h3(w.zw).y + .2 * g) * (.4 + .6 * crack); c = mix(vec3(.17, .16, .145), vec3(.31, .29, .26), h3(v.zw).y * .6 + g * .5) * (.45 + .6 * crack) * (.75 + .5 * fine); c = mix(c, vec3(.1, .115, .055), smoothstep(.55, .75, fbm(u + .8, 7.)) * .55); }
  else if (L == 7) { float pit = smoothstep(.16, .02, vor(u * 43. + f * 3., 43.).x) * step(.55, vn(u * 40., 40.)); h = .5 + .25 * g + .15 * fine - .25 * pit; c = vec3(.5) * (.78 + .3 * f + .22 * g) * (.94 + .12 * fine) * (1. - .25 * pit); }
  else if (L == 8) { c = vec3(.36, .29, .2) * (.7 + .5 * f); h = .15 * f; stones(u, 130., .9, .3, vec3(.3, .25, .18), vec3(.5, .43, .32), c, h); stones(u, 64., .8, .5, vec3(.28, .24, .18), vec3(.52, .46, .36), c, h); }
  else { c = vec3(.045, .032, .02) * (.7 + .6 * g); h = .1 * g; for (int i = 0; i < 3; i++) { float b = float(i); vec4 v = vor(u * (20. + b * 8.) + b * 3.1 + (vec2(f, g) - .5) * 1.5, 20. + b * 8.); vec3 q = h3(v.zw + b); float k = 1. - v.x / (.3 + .25 * q.x); if (k > 0. && q.z > .25) { c = mix(mix(vec3(.16, .08, .03), vec3(.25, .16, .05), q.x), vec3(.09, .1, .03), step(.75, q.y)) * (.5 + .6 * q.z) * (.6 + .5 * smoothstep(0., .2, k)); h = .25 + b * .2 + .15 * k; } } }
  gl_FragColor = vec4(sqrt(clamp(c, 0., 1.)), clamp(h, 0., 1.));
}`;
const slope = `precision highp float; precision highp sampler2DArray; uniform sampler2DArray tA; uniform float layer, steep, size; varying vec2 vUv; float H(vec2 o) { return texture(tA, vec3(vUv + o / size, layer)).a; }
void main() { float h = H(vec2(0.)), l = H(vec2(-1., 0.)), r = H(vec2(1., 0.)), b = H(vec2(0., -1.)), t = H(vec2(0., 1.)), round_ = (H(vec2(-5., 0.)) + H(vec2(5., 0.)) + H(vec2(0., -5.)) + H(vec2(0., 5.)) + H(vec2(4., 4.)) + H(vec2(-4., -4.))) / 6.; vec2 d = vec2(l - r, b - t) * steep * size / 330.; gl_FragColor = vec4(d / sqrt(1. + dot(d, d)) * .5 + .5, clamp(.9 - (h - round_) * .5, 0., 1.), clamp(1. - (round_ - h) * 2.4, .25, 1.)); }`;
let had = null;
// made once and kept: a device that cannot spare the memory gets smaller tiles
export function matter(renderer, low) {
  const size = low ? 512 : 1024; if (had?.size === size) return; if (had) { had.A.dispose(); had.B.dispose(); } const rt = () => { const t = new THREE.WebGLArrayRenderTarget(size, size, N, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: Math.min(low ? 4 : 12, renderer.capabilities.getMaxAnisotropy()) }); t.texture.mipmapsAutoUpdate = false; return t; }, A = rt(), B = rt();
  const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', a = new THREE.ShaderMaterial({ uniforms: { layer: { value: 0 } }, vertexShader, fragmentShader: make, depthTest: false }), b = new THREE.ShaderMaterial({ uniforms: { layer: { value: 0 }, steep: { value: 1 }, size: { value: size }, tA: { value: A.texture } }, vertexShader, fragmentShader: slope, depthTest: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), a), was = renderer.getRenderTarget(), cut = renderer.getScissorTest(); q.frustumCulled = false; s.add(q); renderer.setScissorTest(false);
  for (const [t, m] of [[A, a], [B, b]]) { q.material = m; for (let k = 0; k < N; k++) { m.uniforms.layer.value = k; if (m === b) b.uniforms.steep.value = STEEP[k]; t.texture.mipmapsAutoUpdate = k === N - 1; renderer.setRenderTarget(t, k); renderer.render(s, cam); } t.texture.mipmapsAutoUpdate = false; }
  renderer.setRenderTarget(was); renderer.setScissorTest(cut); q.geometry.dispose(); a.dispose(); b.dispose(); had = { size, A, B }; REAL.u.uMatA.value = A.texture; REAL.u.uMatN.value = B.texture;
}
// For the shaders: a tile (p in metres over its size) and its slope; twice(): two of them laid differently, so that the eye finds no pattern
export const READ = `uniform highp sampler2DArray uMatA, uMatN; uniform vec3 uSunW, uSunC; uniform float uSnowy;
vec4 tile(vec2 p, float l) { vec4 a = texture(uMatA, vec3(p, l)); a.rgb *= a.rgb; return a; }
vec4 bumps(vec2 p, float l) { vec4 b = texture(uMatN, vec3(p, l)); b.xy = b.xy * 2. - 1.; return b; }
struct Stuff { vec3 c; float h; vec2 n; float r, o; };
Stuff stuff(vec2 p, float l) { vec4 a = tile(p, l), b = bumps(p, l); return Stuff(a.rgb, a.a, b.xy, b.z, b.w); }
Stuff blend(Stuff a, Stuff b, float w) { float k = clamp((w * 1.5 - .25 + (b.h - a.h) * .55 * (1. - abs(w * 2. - 1.)) - .5) * 3. + .5, 0., 1.); k = w <= 0. ? 0. : w >= 1. ? 1. : k; return Stuff(mix(a.c, b.c, k), mix(a.h, b.h, k), mix(a.n, b.n, k), mix(a.r, b.r, k), mix(a.o, b.o, k)); }
Stuff twice(vec2 p, float l, float w) {
#ifdef LOW
  return stuff(p, l);
#else
  Stuff a = stuff(p, l), b = stuff(mat2(.8, .6, -.6, .8) * p * .83 + .37, l); b.n = mat2(.8, -.6, .6, .8) * b.n; return blend(a, b, w);
#endif
}`;
// A tile laid on whatever has a flat colour, from the side that fits best. c: the colour, l: which tile, size: metres it covers, k: how strongly. Call it after vW is known.
export const COAT = `vec3 bumpW = vec3(0.); float gloss_ = 1.;
float mean(float l) { vec3 a = textureLod(uMatA, vec3(.5, .5, l), 12.).rgb; return dot(a * a, vec3(.3, .55, .15)) * 1.12; }
void coat(inout vec3 c, float l, float size, float k) { vec3 g = abs(cross(dFdx(vW), dFdy(vW))); vec2 p = g.y > max(g.x, g.z) ? vW.xz : g.x > g.z ? vW.zy : vW.xy; Stuff s = stuff(p / size, l); c *= mix(1., dot(s.c, vec3(.3, .55, .15)) / mean(l), k) * mix(1., s.o, k); vec2 n = s.n * k; bumpW += g.y > max(g.x, g.z) ? vec3(n.x, 0., n.y) : g.x > g.z ? vec3(0., n.y, n.x) : vec3(n.x, n.y, 0.); gloss_ = s.r; }
// which way across the road is, on the ground: from how o grows over the picture
vec2 aside(float o) { vec2 a = dFdx(vW.xz), b = dFdy(vW.xz); float x = dFdx(o), y = dFdy(o), d = a.x * b.y - a.y * b.x; return abs(d) < 1e-9 ? vec2(0.) : clamp(vec2(x * b.y - y * a.y, y * a.x - x * b.x) / d, -1., 1.); }
// snow glitters: every grain is a small mirror that shines from one direction only
float glitter(vec2 w, float dist) { vec2 g = w * 95.; vec3 r = vec3(h21(mod(floor(g), 977.)), h21(mod(floor(g) + 37., 977.)), h21(mod(floor(g) + 91., 977.))) * 2. - 1.; vec3 hv = normalize(uSunW + normalize(cameraPosition - vW)); return smoothstep(.985, 1., dot(normalize(vec3(r.x * .8, 1.2, r.z * .8)), hv)) * step(.55, r.y * .5 + .5) * smoothstep(.45, .1, length(fract(g) - .5)) * exp(-dist / 9.); }`;
