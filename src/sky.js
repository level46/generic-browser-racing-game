// The sky of the realistic look: air that brightens towards the horizon and the sun, clouds with a lit and a shaded side, hills or snowy mountains in the haze, stars.
// The same sky lights the paint of the cars (surroundings).
import * as THREE from 'three';
import { GLOW } from './film.js';
// What each time of day is like. gain: how long the film is exposed; haze: how thick the air is, per metre; scatter: how much sun it holds; rays: how strong they are
export const LIGHT = {
  day: { sun: [.62, .43, .5], sunC: 0xffe0b4, sunI: 6.6, sky: 0xa8c2e4, ground: 0x6d6450, hemi: 2.35, top: 0x2a5a9e, hor: 0xb4cadb, fog: 0xa9b9c4, cloud: .5, gain: 1.08, haze: .00115, scatter: 1.1, rays: .9, hill: 0x3d5148 },
  evening: { sun: [-.86, .2, .42], sunC: 0xffa862, sunI: 8.6, sky: 0xa6b2d0, ground: 0x7a6450, hemi: 2.3, top: 0x33548c, hor: 0xecbd8c, fog: 0xc6a68a, cloud: .55, gain: 1.3, haze: .0013, scatter: 1.1, rays: 1.1, hill: 0x4a4a50 },
  night: { sun: [.3, .55, -.5], sunC: 0x8ea8dc, sunI: .5, sky: 0x3a4c74, ground: 0x181b22, hemi: .85, top: 0x03060e, hor: 0x0c1526, fog: 0x070c16, cloud: .35, gain: 1.15, haze: .0022, scatter: .12, rays: 0, hill: 0x04070c },
};
export const DULL = { day: { top: 0x79838c, hor: 0xa2aab0, fog: 0x8f989e, sky: 0xb4bec6 }, evening: { top: 0x3c414f, hor: 0x7a7274, fog: 0x655f63, sky: 0x86869a }, night: { top: 0x04060b, hor: 0x0a0f18, fog: 0x070b12, sky: 0x2c3750 } };
const NOISE = `float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + 1.), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < OCT; i++) { s += vn(p) * a; p = mat2(.8, .6, -.6, .8) * p * 2.03 + 9.; a *= .5; } return s; }`;
const frag = `varying vec3 d; uniform vec3 top, hor, fogC, sunC, sun, hill, ground; uniform float cl, night, t, peaks, wood; ${NOISE} ${GLOW}
void main() {
  vec3 n = normalize(d); float y = max(n.y, 0.), s = dot(n, sun); vec3 c = mix(hor, top, 1. - exp(-y * 3.4)) * 1.12; c += glow(s, sunC) * 1.2;
#ifndef AROUND
  c += sunC * (smoothstep(.99988, .99995, s) * 42. + pow(max(s, 0.), 1400.) * 7.) * (1. - night * .8);
#endif
  if (n.y > .012) {      // clouds: the same field once more a little towards the sun says which side is lit
    vec2 q = n.xz / (n.y + .16) * 1.15 + t * .0022, l = sun.xz * .16; float lo = .62 - cl * .34, f = fbm(q * 1.35), a = smoothstep(lo, lo + .26, f), g = smoothstep(lo - .05, lo + .42, fbm((q + l) * 1.35)); a *= smoothstep(.012, .13, n.y);
    vec3 lit = mix(hor, vec3(dot(hor, vec3(.33))), .4) * 1.15 + sunC * (.52 + 1.1 * pow(max(s, 0.), 6.)) * (1. - night * .75), dark = mix(top, hor, .6) * .74 + .04 * sunC; c = mix(c, mix(lit, dark, g * .85), a * .9);
    float ci = fbm(vec2(q.x * .5 + 3., q.y * 2.2)) * smoothstep(.1, .5, n.y); c = mix(c, lit, smoothstep(.45, .8, ci) * .28 * (1. - a) * (1. - night)); }
  if (night > .9) { vec2 g = floor(n.xz / (abs(n.y) + .3) * 210.); float r = h21(g); c += step(.9972, r) * smoothstep(.05, .4, n.y) * (.35 + 1.4 * fract(r * 913.)) * (1. - smoothstep(.35, .7, cl)); }
  vec3 mist = fogC + glow(s, sunC); c = mix(mist, c, smoothstep(-.01, .17, n.y));
  float e = n.y / max(.001, length(n.xz)); vec2 az = normalize(n.xz); if (e < .3 && peaks > -.5) for (int i = 0; i < 3; i++) { float b = float(i), k = 2.1 + b * 1.7, r0 = fbm(az * k + b * 17.), r = peaks > .5 ? (.17 - b * .045) * pow(r0 * 1.25, 1.7) + .012 * vn(az * 60. + b) : (.05 - b * .012) * r0 * 1.7 + .0016 * vn(az * 420.) * step(.5, b); float in_ = 1. - smoothstep(r - .0012, r + .0012, e);
    vec3 rock = hill; if (peaks > .5) { float w = smoothstep(.3, .75, e / max(r, .001) + .5 * (vn(az * 90. + e * 160.) - .5)); rock = mix(hill, (hor * .8 + sunC * .3) * (.75 + .5 * vn(az * 40. + e * 40.)), w * .8); } c = mix(c, mix(mist, rock, .16 + .15 * b), in_); }
#ifdef AROUND
  // what a car sees of the land: a dark edge of trees, and the ground
  float edge = (.03 + .16 * wood) * (.45 + .8 * vn(az * 14.) + .25 * vn(az * 60.)); c = mix(c, hill * .55 + ground * .06, (1. - smoothstep(edge - .02, edge + .02, e)) * .92); c = mix(c, ground * (.55 + .25 * max(dot(sunC, vec3(.33)), 0.) * (1. - night)), smoothstep(.01, -.05, n.y));
#endif
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export const skyMaterial = (uniforms, defines = {}) => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, defines: { OCT: 6, ...defines }, uniforms, vertexShader: defines.AROUND ? 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }' : 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }', fragmentShader: frag });
// what paint, glass and chrome reflect, for a time of day, dry or dull, among trees or in the open
const kept = {};
export function surroundings(renderer, mood, dull, wood, snow) {
  const key = [mood, dull, wood, snow].join(); if (kept[key]) return kept[key]; const m = { ...LIGHT[mood], ...(dull ? DULL[mood] : null) }, C = (h) => ({ value: new THREE.Color(h) }), night = mood === 'night' ? 1 : mood === 'evening' ? .35 : 0, sun = new THREE.Vector3(...m.sun).normalize(), sunC = C(m.sunC); if (dull) sunC.value.multiplyScalar(.05);
  const mat = skyMaterial({ top: C(m.top), hor: C(m.hor), fogC: C(m.fog), sunC, sun: { value: sun }, hill: C(m.hill), ground: C(snow ? 0xc8d2de : m.ground), cl: { value: dull ? 1.2 : m.cloud }, night: { value: night }, t: { value: 0 }, peaks: { value: -1 }, wood: { value: wood } }, { AROUND: 1 }), s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat));
  if (!dull && night < 1) { const l = new THREE.Mesh(new THREE.SphereGeometry(.32, 12, 8), new THREE.MeshBasicMaterial({ color: sunC.value.clone().multiplyScalar(38) })); l.position.copy(sun).multiplyScalar(9); s.add(l); }      // the sun itself, a little larger than it is: its reflection
  const p = new THREE.PMREMGenerator(renderer), was = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; kept[key] = p.fromScene(s, 0, .1, 100).texture; renderer.toneMapping = was; p.dispose(); s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); return kept[key];
}
