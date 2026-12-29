// The picture as a drawn one: ink round everything that stands in front of something else. Manga: flat colours, shade as
// printed dots, the sounds written into the picture. Drift comic: clean paint, thin ink; its lavender road, lime grass and
// hills are in world.js (uDrift), its solid smoke in effects.js. Laid over the finished picture, so every car has it.
import * as THREE from 'three';
const frag = /* glsl */`
uniform sampler2D tC, tD; uniform vec4 rect; uniform vec2 px; uniform float unit, drift, gain, night; varying vec2 vUv;
// depth of the pixel o away, counted in whole pixels and the same to every side: a neighbour one pixel further off on one side only
// makes every flat road an edge (a dark band across the picture)
float D(vec2 o) { ivec2 a = ivec2(floor(rect.xy / px + .5)), b = ivec2(floor(rect.zw / px + .5)), p = ivec2(floor((rect.xy + vUv * rect.zw) / px)) + ivec2(sign(o) * floor(abs(o) + .5)); return texelFetch(tD, clamp(p, a + 1, a + b - 2), 0).x; }
vec3 C(vec2 o) { vec3 c = texture2D(tC, clamp(rect.xy + vUv * rect.zw + o * px, rect.xy + px, rect.xy + rect.zw - px)).rgb;
#ifdef DONE
  return c;
#endif
  c *= gain; return linearToOutputTexel(vec4(toneMapping(c), 1.)).rgb; }
// dots of a printed page: cover 0..1 is how much of the paper is inked
float dots(float cover, float size) { vec2 p = mat2(.7071, .7071, -.7071, .7071) * gl_FragCoord.xy / size, q = fract(p) - .5; float r = sqrt(cover / 3.1416), aa = .75 / size; return cover < .01 ? 0. : 1. - smoothstep(r - aa, r + aa, length(q)); }
void main() {
  float w = mix(1.05, .8, drift) * unit, d = D(vec2(0.)), l = D(vec2(-w, 0.)), r = D(vec2(w, 0.)), u = D(vec2(0., w)), n = D(vec2(0., -w)), a = D(vec2(-w, w) * .7), b = D(vec2(w, -w) * .7), e = D(vec2(w, w) * .7), f = D(vec2(-w, -w) * .7);
  // depth as the card keeps it runs straight across anything flat: only edges bend it
  float close = 1. - min(d, min(min(l, r), min(u, n))), z = .12 / max(1. - d, 1e-7), bend = (abs(l + r - 2. * d) + abs(u + n - 2. * d) + abs(a + b - 2. * d) + abs(e + f - 2. * d)) / max(close, 1e-7);
  bool sky = d > .99999; float ink = smoothstep(.1, .3, bend) * (1. - smoothstep(250., 900., .12 / max(close, 1e-7)) * .8);
  float near = 1. - smoothstep(9., 26., z); ink = max(ink, near * smoothstep(.012, .035, bend) * .85);
  vec3 c = C(vec2(0.)), cl = C(vec2(-w, 0.)), cu = C(vec2(0., w)); float step_ = length(c - cl) + length(c - cu); if (!sky) ink = max(ink, smoothstep(mix(.5, .16, night), mix(.85, .34, night), step_) * (1. - smoothstep(20., 70., z)) * (1. - .75 * drift));
  // areas are flat in a drawing: the grain of the road and the grass close by is evened out. Only with neighbours of nearly the same
  // colour, so that windows, wires and planks keep their edges, and not further off, where the grain is finer than the pixels anyway
  float far = smoothstep(14., 45., z); if (!sky && far < 1.) { float s = 3.2 * unit, W = 1.; vec3 m = c; vec2 k[6]; k[0] = vec2(s, s * .4); k[1] = -k[0]; k[2] = vec2(-s * .4, s); k[3] = -k[2]; k[4] = vec2(s * 2., -s); k[5] = -k[4];
    for (int i = 0; i < 6; i++) { vec3 q = C(k[i]) - c; float g = exp(-dot(q, q) * 160.); m += (c + q) * g; W += g; } c = mix(m / W, c, far); }
  float size = 4.6 * unit, v = max(c.r, max(c.g, c.b)), s = min(c.r, min(c.g, c.b)); vec3 black = vec3(.055, .05, .06), o;
  if (drift < .5) {      // manga: flat strong colours, printed dots in the shade
    float q = floor(v * 5. + .5) / 5.; vec3 flat_ = v > .01 ? c / v : vec3(1.); flat_ = clamp(mix(vec3(dot(flat_, vec3(.333))), flat_, 1.45), 0., 1.); q = mix(q, v, sky ? .8 : .25);
    o = flat_ * max(q, .07) * 1.06; float shade = sky ? smoothstep(.8, .4, s) * .1 : v < .2 ? .42 : v < .36 ? .26 : v < .46 ? .08 : 0.; o = mix(o, o * .6, dots(shade, size));
  } else o = mix(vec3(dot(c, vec3(.3, .55, .15))), c, 1.12);      // drift comic: clean paint, the colours come from the world itself
  o = mix(o, black, ink);
  gl_FragColor = vec4(o, 1.);
}`;
export class Manga {
  constructor() {
    this.scene = new THREE.Scene(); this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.size = new THREE.Vector2(); this.t = 0;
    this.u = Object.fromEntries(Object.entries({ tC: null, tD: null, rect: new THREE.Vector4(0, 0, 1, 1), px: new THREE.Vector2(), unit: 1, drift: 0, gain: 1, night: 0 }).map(([k, value]) => [k, { value }]));
    const m = (done) => new THREE.ShaderMaterial({ defines: done ? { DONE: 1 } : {}, uniforms: this.u, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: frag, depthTest: false, depthWrite: false }); this.inks = [m(false), m(true)]; const q = this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.inks[0]); q.frustumCulled = false; this.scene.add(q);
  }
  // Somewhere to draw the real picture first, as large as the screen's. done: with its finished colours, one byte each, as the screen keeps them; that is
  // half the memory to move, and the ink need not work the colours out nine times. Not after dark: there light has to add up as light, or the pools under
  // the lamps are gone. three.js only finishes the colours on the way into a picture of its own when that counts as one for a headset, and with that mark
  // it would give the smoothed and the plain copy different formats, so the format is named here.
  room(renderer, samples, done) {
    const s = renderer.getDrawingBufferSize(this.size); if (this.target && this.target.width === s.x && this.target.height === s.y && this.target.samples === samples && this.done === done) return this.target; this.dispose(); this.done = done; this.sheet.material = this.inks[done ? 1 : 0];
    this.target = new THREE.WebGLRenderTarget(s.x, s.y, { type: done ? THREE.UnsignedByteType : THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(s.x, s.y, THREE.UnsignedIntType) }); if (done) { this.target.isXRRenderTarget = true; Object.assign(this.target.texture, { colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8' }); } return this.target;
  }
  // one player's part of the screen. rect: in CSS pixels, ratio: of the screen's pixels to those
  draw(renderer, scene, camera, rect, ratio, { drift, night, samples }) {
    const T = this.room(renderer, samples, night <= .3), light = renderer.toneMappingExposure, gain = night > .9 ? (drift ? 1.6 : 2) : night > .3 ? 1.45 : 1.05, [x, y, w, h] = rect.map((v) => Math.floor(v * ratio)), u = this.u; T.viewport.set(x, y, w, h); T.scissor.set(x, y, w, h); T.scissorTest = true; if (this.done) renderer.toneMappingExposure = light * gain; renderer.setRenderTarget(T); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.toneMappingExposure = light;
    u.tC.value = T.texture; u.tD.value = T.depthTexture; u.rect.value.set(x / T.width, y / T.height, w / T.width, h / T.height); u.px.value.set(1 / T.width, 1 / T.height); u.unit.value = Math.max(.8, h / 760 * .5 + ratio * .5); u.drift.value = drift ? 1 : 0; u.night.value = night > .9 ? 1 : 0; u.gain.value = gain; renderer.render(this.scene, this.camera);
  }
  dispose() { this.target?.depthTexture?.dispose(); this.target?.dispose(); this.target = null; }
}
// The sounds, as they stand in the picture. What happens to the car answers which one; big: a knock, seen large and short.
const WORDS = { skid: ['ギャギャギャ', 'キキィィ', 'ギャアアッ'], knock: ['ドガッ', 'ガシャン', 'ドン！'], roar: ['ゴォォォ', 'ブォォン', 'ヴォォォ'], dirt: ['ズザザザ', 'ガガガッ'], fall: ['ズシャアア'], air: ['フワッ'], land: ['ドスン'], go: ['ドンッ！！'] };
export class Words {
  constructor(root) { this.root = root; this.rest = 0; this.quiet = {}; this.was = null; this.n = 0; }
  say(kind, big = false) {
    if ((this.quiet[kind] ?? 0) > 0 || this.rest > 0 && !big) return; const l = WORDS[kind], el = document.createElement('b'), left = this.n++ % 2 === 0; el.className = `sfx ${kind}${big ? ' big' : ''}`; el.setAttribute('aria-hidden', 'true'); el.lang = 'ja'; el.textContent = l[Math.floor(Math.random() * l.length)];
    el.style.setProperty('--turn', `${(left ? -1 : 1) * (7 + Math.random() * 9)}deg`); el.style.left = `${big ? (left ? 27 : 73) : left ? 13 + Math.random() * 5 : 82 + Math.random() * 5}%`; el.style.top = `${big ? 24 : 40 + Math.random() * 12}%`;      // beside the road, never in front of it
    this.root.append(el); setTimeout(() => el.remove(), big ? 800 : 1050); this.rest = 1.1; this.quiet[kind] = kind === 'roar' ? 9 : 1.9;
  }
  update(c, dt, go) {
    this.rest -= dt; for (const k in this.quiet) this.quiet[k] -= dt; const w = this.was ?? {}, u = Math.abs(c.u);
    if (go) this.say('go', true); else if (c.down > 0 && !(w.down > 0)) this.say('fall', true); else if (c.hit > .3 && !(w.hit > .3)) this.say('knock', true); else if (w.air > .35 && !(c.air > 0)) this.say('land', true); else if (c.air > .3) this.say('air'); else if (u > 9 && c.surf >= 2) this.say('dirt'); else if (u > 9 && c.skid > .32) this.say('skid'); else if (c.u > 62 && c.throttle > .9) this.say('roar');
    this.was = { hit: c.hit, down: c.down, air: c.air };
  }
  clear() { for (const e of this.root.querySelectorAll('.sfx')) e.remove(); this.was = null; this.quiet = {}; this.rest = 0; }
}
