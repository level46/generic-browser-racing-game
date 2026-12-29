// The realistic look ("Like in real life"). The picture is first kept as light, not as finished colours, together with its depths; then come the shade
// where things touch, the glow round what is brighter than white, rays of a low sun, haze that shines towards the sun, and last what a film does with it.
// REAL.on says which look the shaders are made for: patch() in world.js asks it, so the drawn styles get exactly the shaders they always had.
import * as THREE from 'three';
import { worked } from './quality.js';
export const REAL = { on: false, low: false, u: { uMatA: { value: null }, uMatN: { value: null }, uSunW: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uSnowy: { value: 0 }, uDust: { value: new THREE.Color(.3, .24, .17) }, uDirt: { value: 0 } } };
// Every material that was made for the other look is made anew: given back first, or three.js would take the program it still has together with the values of the other one. scene: all that is drawn, or a single thing
export function remake(scene) { scene.traverse((o) => { for (const m of [o.material, o.customDepthMaterial].flat()) if (m && m.userData.real !== undefined && m.userData.real !== REAL.on) { m.userData.real = REAL.on; m.dispose(); m.needsUpdate = true; } }); }
// The smoothed edge of a triangle is worked out a little outside it. On flat land at the horizon the distance there can come out below nought: the haze then grew without end, and a single
// point of -30000 became a glowing ball. So no distance is below nought, and no point leaves here darker than black or brighter than a glint may be.
// Haze as in air: it never quite ends, and what is twice as far lies behind twice as much of it. A near side below nought says how thick it is; all others are drawn as ever.
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogFactor = fogNear < 0. ? 1. - exp(max(vFogDepth, 0.) * fogNear) : smoothstep(fogNear, fogFar, vFogDepth);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor); if (fogNear < 0.) gl_FragColor.rgb = clamp(gl_FragColor.rgb, 0., 24.);
#endif`;
// how much of the sun's light the haze sends to the eye, by the cosine to the sun: the sky at the horizon (sky.js) and the land in front of it use the same
export const GLOW = 'vec3 glow(float s, vec3 c) { s = max(s, 0.); return c * (.05 * s * s + .1 * pow(s, 8.) + .2 * pow(s, 48.)); }';

// The sun, with two shadow maps side by side: a fine one for what is close and a coarse one as far as `far` metres. three.js can light with it but brings no class for it.
// Made only when it is needed: every object of three.js takes a number from Math.random, and the checks (test/scene.html) count on their order in the drawn looks.
const V = new THREE.Vector3(), W = new THREE.Vector3(), M = new THREE.Matrix4();
// White boards and signs beside the road: in the sun and in a headlamp they came out brighter than paper and glowed, so each one that went by was a flash at the edge of the
// picture. They are not pure white, get only so much light, less when it is dark all round, and hardly shine by themselves at night: in the dark beside the headlamps they
// would race past like lamps. (userData.film of a plain matte material; the boards with advertising have it too)
export const MILD = { lit: '{ reflectedLight.directDiffuse *= .7; reflectedLight.indirectDiffuse *= .7; vec3 D = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse; float b = max(D.r, max(D.g, D.b)), most = min(.5, .14 + .2 * max(uSunC.r, max(uSunC.g, uSunC.b))); if (b > most) { float k = most * (1. + .12 * log(b / most)) / b; reflectedLight.directDiffuse *= k; reflectedLight.indirectDiffuse *= k; } totalEmissiveRadiance *= .07; }' };
// Bright rims mirror sun and sky even in the shadow of their own car, and their spokes lit up one after the other as the car went by: what shines there is held below white.
export const RIM = { lit: '{ vec3 G = reflectedLight.directSpecular + reflectedLight.indirectSpecular; float b = max(G.r, max(G.g, G.b)), most = .32; if (b > most) { float k = most * (1. + .15 * log(b / most)) / b; reflectedLight.directSpecular *= k; reflectedLight.indirectSpecular *= k; } }' };
let kind = null; const SunShadow = () => (kind ??= class extends Object.getPrototypeOf(new THREE.DirectionalLight().shadow.constructor) {
  constructor() {
    super(new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 900)); this.far = 170; this.split = 34; this.held = [0, 0]; this._viewportCount = 2; this._frameExtents.set(2, 1); this._viewports = [new THREE.Vector4(0, 0, 1, 1), new THREE.Vector4(1, 0, 1, 1)];
    this.cams = [this.camera, this.camera.clone()]; this.mats = [this.matrix, new THREE.Matrix4()]; this.frusta = [this._frustum, new THREE.Frustum()]; this._cascadeData = [new THREE.Vector4(), new THREE.Vector4()];
  }
  getCamera(k) { return this.cams[k]; } getMatrix(k) { return this.mats[k]; } getFrustum(k = 0) { return this.frusta[k]; }
  // each map covers a ball round its part of what the camera sees; it moves by whole points of the map, so that edges do not crawl. The picture gets wider with the speed: the ball
  // then keeps its size until that is too small or far too large, for with each new size all points lie elsewhere and every shadow twitched, several times a second (held)
  updateMatrices(light, eye) {
    const dir = V.setFromMatrixPosition(light.matrixWorld).normalize().clone(), t = Math.tan(eye.fov / 2 * Math.PI / 180) / (eye.zoom || 1), k2 = t * t * (1 + eye.aspect * eye.aspect); let from = eye.near;
    [this.split, this.far].forEach((to, k) => {
      const a = k ? from * .8 : from, mid = Math.min(to, (a + to) / 2 * (1 + k2)), need = Math.max(Math.hypot(to - mid, to * Math.sqrt(k2)), Math.hypot(mid - a, a * Math.sqrt(k2))), was = this.held[k], R = this.held[k] = need <= was && need > was * .8 ? was : Math.ceil(need * 1.08), c = this.cams[k], up = Math.abs(dir.y) > .99 ? W.set(1, 0, 0) : W.set(0, 1, 0);
      M.lookAt(dir, new THREE.Vector3(), up); c.quaternion.setFromRotationMatrix(M); const centre = new THREE.Vector3(0, 0, -mid).applyMatrix4(eye.matrixWorld), q = c.quaternion.clone().invert(), step = 2 * R / this.mapSize.x; centre.applyQuaternion(q); centre.x = Math.round(centre.x / step) * step; centre.y = Math.round(centre.y / step) * step; centre.applyQuaternion(c.quaternion);
      c.position.copy(centre).addScaledVector(dir, 420); if (c.right !== R) { Object.assign(c, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 420 + R + 60 }); c.updateProjectionMatrix(); } c.updateMatrixWorld(); this._updateMatrix(c, this.mats[k], this.frusta[k], this._viewports[k]); this._cascadeData[k].set(k ? this.split * .8 : 0, to, to * .8, 0); from = to;
    });
  }
});
export class Sun extends THREE.Light {
  constructor(color, intensity) { super(color, intensity); this.isSunLight = true; this.type = 'SunLight'; this.shadow = new (SunShadow())(); this.matrixWorldAutoUpdate = false; }      // the place in its matrix is the direction it shines from, wherever the land is moved to
  dispose() { this.shadow.dispose(); super.dispose(); }
}

const quad = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
// mid: the middle of the point of the depths that p lies in. A picture of half the size has its middles just on the borders between them; without this whole rows were
// rounded to the wrong side, and dark bars lay across the road close to the camera.
const DEPTH = 'uniform highp sampler2D tD; uniform vec4 lens; uniform vec2 px; float far(vec2 p) { float z = texture2D(tD, p).x; return lens.z / max(1e-7, lens.w - z); } vec2 mid(vec2 p) { return clamp((floor(p / px + .25) + .5) * px, px * .5, 1. - px * .5); } vec3 at(vec2 p) { p = mid(p); float d = far(p); return vec3((p * 2. - 1.) * lens.xy * d, -d); }';
const SHADERS = {
  // Shade where two things come close: twelve places round every point, are they in front of it? After McGuire's scalable ambient obscurance.
  shade: `${DEPTH} varying vec2 vUv; void main() { vec2 uv = mid(vUv); vec3 c = at(uv); if (-c.z > 120.) { gl_FragColor = vec4(1.); return; } vec2 e = px; vec3 l = c - at(uv - vec2(e.x, 0.)), r = at(uv + vec2(e.x, 0.)) - c, b = c - at(uv - vec2(0., e.y)), t = at(uv + vec2(0., e.y)) - c; vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
    float R = .9, s = clamp(R / (-c.z * lens.y * 2.), .004, .22), turn = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) * 6.2832, sum = 0.;
    for (int i = 0; i < TAPS; i++) { float f = (float(i) + .5) / float(TAPS), a = turn + float(i) * 2.399963; vec2 o = vec2(cos(a), sin(a)) * s * sqrt(f) * vec2(lens.y / lens.x, 1.); vec3 v = at(uv + o) - c; float vv = dot(v, v), vn = dot(v, n); float k = max(R * R - vv, 0.) / (R * R); sum += k * k * max((vn - .02 + c.z * .0006) / (vv + .02), 0.) * .55; }
    float ao = clamp(1. - sum * 2.6 / float(TAPS), 0., 1.); gl_FragColor = vec4(mix(ao, 1., smoothstep(70., 120., -c.z)), 0., 0., 1.); }`,
  // The first step down takes only what is brighter than paper; single bright points are held back, or they would flicker
  down: `uniform sampler2D tC; uniform vec2 px; uniform float first, gain; varying vec2 vUv; vec3 S(vec2 o) { vec3 c = clamp(texture2D(tC, vUv + o * px).rgb, 0., 60.); if (first > .5) { c *= gain; float l = max(c.r, max(c.g, c.b)); c *= max(l - 1.05, 0.) / max(l, 1e-4); c /= 1. + l * .08; } return c; }
    void main() { gl_FragColor = vec4(S(vec2(0.)) * .25 + (S(vec2(-1., -1.)) + S(vec2(1., -1.)) + S(vec2(-1., 1.)) + S(vec2(1., 1.))) * .125 + (S(vec2(-2., 0.)) + S(vec2(2., 0.)) + S(vec2(0., -2.)) + S(vec2(0., 2.))) * .0625, 1.); }`,
  up: `uniform sampler2D tC, tB; uniform vec2 px; uniform float mixed; varying vec2 vUv; void main() { vec3 c = vec3(0.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 o = vec2(float(x), float(y)); c += texture2D(tC, vUv + o * px).rgb * (2. - abs(o.x)) * (2. - abs(o.y)) / 16.; } gl_FragColor = vec4(mix(texture2D(tB, vUv).rgb, c, mixed), 1.); }`,
  // Rays: from every point towards the sun on the screen, how much open sky lies on the way. Only what the picture shows counts: with the sun beside it, its outermost row of points
  // used to stand for everything further out, and each trunk that crossed it made all rays flicker. keep: how much of the picture before stays in it
  rays: `${DEPTH} uniform vec3 sun; uniform float keep; varying vec2 vUv; void main() { vec2 d = sun.xy - vUv; float l = length(d); d *= min(1., .62 / max(l, .001)) / 22.; float turn = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))), s = 0., w = 1., W = 0.; vec2 p = vUv + d * turn; for (int i = 0; i < 22; i++) { if (p != clamp(p, 0., 1.)) break; float open = step(.99999, texture2D(tD, p).x) * exp(-dot(p - sun.xy, p - sun.xy) * 9.); s += open * w; W += w; w *= .955; p += d; } gl_FragColor = vec4(s / max(W, .5) * sun.z, 0., 0., 1. - keep); }`,
  last: `${DEPTH} ${GLOW} uniform sampler2D tC, tA, tB, tR; uniform vec3 sunV, sunC; uniform vec2 half_; uniform float gain, thick, hasA, hasR, night, t, bloom; varying vec2 vUv;
    // the fitted curve of the film academy (Hill): blacks stay deep, light rolls off softly and loses its colour on the way up
    vec3 film(vec3 c) { c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.); }
    void main() {
      vec3 c = max(texture2D(tC, vUv).rgb, 0.); float z = texture2D(tD, vUv).x, d = lens.z / max(1e-7, lens.w - z); vec3 v = normalize(vec3((vUv * 2. - 1.) * lens.xy, -1.)); float s = dot(v, sunV); bool sky = z > .99999;
      if (hasA > .5 && !sky && d < 120.) { float a = 0., W = 0.; vec2 b = (floor(vUv / half_ - .5) + .5) * half_; for (int x = -1; x < 3; x++) for (int y = -1; y < 3; y++) { vec2 q = b + vec2(float(x), float(y)) * half_; float w = 1. / (.02 + abs(far(mid(q)) - d) / d); a += texture2D(tA, q).r * w; W += w; } a /= W; float l = dot(c, vec3(.3, .55, .15)) * gain; c *= mix(a, 1., .45 * smoothstep(.35, 1.6, l)); }
      if (!sky) c += glow(s, sunC) * (1. - exp(-d * length(v) * thick * 1.6));
      if (hasR > .5) c += sunC * texture2D(tR, vUv).r * .16;
      c = c * gain; c = mix(c, texture2D(tB, vUv).rgb, bloom) + texture2D(tB, vUv).rgb * bloom * .8;
      vec2 e = vUv - .5; c *= 1. - dot(e, e) * .42;
      c = film(c); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, .94); c = mix(c * vec3(.965, 1., 1.045), c * vec3(1.03, 1.004, .955), smoothstep(.08, .62, l));      // cool shade, warm light
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); float g = fract(sin(dot(gl_FragCoord.xy + fract(t) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5; gl_FragColor = vec4(c + g * (.012 * (1. - l) + .004), 1.);
    }`,
};
export class Film {
  // ready at the first picture (see SunShadow for why not before)
  make() {
    if (this.scene) return; this.scene = new THREE.Scene(); this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.u = Object.fromEntries(Object.entries({ tC: null, tD: null, tA: null, tB: null, tR: null, lens: new THREE.Vector4(), px: new THREE.Vector2(), half_: new THREE.Vector2(), sun: new THREE.Vector3(), keep: 0, sunV: new THREE.Vector3(), sunC: new THREE.Color(), first: 0, gain: 1, mixed: .5, thick: 0, hasA: 0, hasR: 0, night: 0, t: 0, bloom: .1 }).map(([k, value]) => [k, { value }]));
    this.mats = {}; const q = this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); q.frustumCulled = false; this.scene.add(q);
  }
  mat(name, defines = {}) { return (this.mats[name + (defines.TAPS ?? '')] ??= new THREE.ShaderMaterial({ defines, uniforms: this.u, vertexShader: quad, fragmentShader: SHADERS[name], depthTest: false, depthWrite: false, ...(name === 'rays' ? { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : null) })); }
  pass(r, name, to, defines) { this.sheet.material = this.mat(name, defines); r.setRenderTarget(to); r.render(this.scene, this.camera); }
  room(w, h, samples) {
    if (this.T && this.T.width === w && this.T.height === h && this.T.samples === samples) return; this.free(); const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.T = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    const a = Math.ceil(w / 2), b = Math.ceil(h / 2); this.A = new THREE.WebGLRenderTarget(a, b, { depthBuffer: false }); this.R = new THREE.WebGLRenderTarget(Math.ceil(w / 4), Math.ceil(h / 4), { depthBuffer: false }); this.D = []; this.U = []; for (let k = 0, x = a, y = b; k < 6 && Math.min(x, y) > 6; k++, x = Math.ceil(x / 2), y = Math.ceil(y / 2)) { this.D.push(new THREE.WebGLRenderTarget(x, y, o)); this.U.push(new THREE.WebGLRenderTarget(x, y, o)); }
  }
  begin(r, rect, ratio, pic) { this.make(); this.room(...worked(rect[2], rect[3], ratio, pic.film.points), pic.film.samples); r.setRenderTarget(this.T); }
  // One player's part of the screen; the caller has set the viewport. world: for sun and haze; pic: a step of quality.js
  draw(r, scene, camera, rect, ratio, world, pic) {
    this.begin(r, rect, ratio, pic); const { width: w, height: h } = this.T, u = this.u, on = pic.film, soft = r.toneMapping; r.toneMapping = THREE.NoToneMapping; const { T, A, R, D, U } = this; r.render(scene, camera);
    const t = Math.tan(camera.fov * Math.PI / 360) / camera.zoom, n = camera.near, f = camera.far; u.tC.value = T.texture; u.tD.value = T.depthTexture; u.lens.value.set(t * camera.aspect, t, n * f / (f - n), f / (f - n)); u.half_.value.set(1 / A.width, 1 / A.height); const M = world.film; u.gain.value = M.gain; u.night.value = world.mood.night; u.t.value = world.u.uTime.value; u.thick.value = -Math.min(0, world.fog.near); u.sunC.value.copy(world.dome.sunC.value).multiplyScalar(M.scatter); u.sunV.value.copy(world.sunDir).transformDirection(camera.matrixWorldInverse);
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; u.hasA.value = on.shade ? 1 : 0; if (on.shade) { u.px.value.set(1 / w, 1 / h); this.pass(r, 'shade', A, { TAPS: on.shade }); u.tA.value = A.texture; }
    const s = V.copy(u.sunV.value), front = -s.z, sx = s.x / Math.max(.001, front) / u.lens.value.x * .5 + .5, sy = s.y / Math.max(.001, front) / t * .5 + .5, seen = on.rays && front > .1 && M.rays * (1 - world.grim) > .02 ? M.rays * (1 - world.grim) * Math.max(0, 1 - Math.max(0, Math.abs(sx - .5) - .5, Math.abs(sy - .5) - .5) * 2.2) : 0; u.hasR.value = seen > 0 ? 1 : 0; if (seen > 0) { const S = this.seen, now = world.u.uTime.value, d = S && S.camera === camera && S.R === R ? now - S.now : 0; u.keep.value = d > 0 && d < .2 ? Math.exp(-d / .12) : 0; this.seen = { camera, R, now }; u.sun.value.set(sx, sy, seen); const clear = r.autoClear; r.autoClear = false; this.pass(r, 'rays', R); r.autoClear = clear; u.tR.value = R.texture; } else this.seen = null;      // the rays follow within a tenth of a second, so that the sun between trees does not flicker over the whole picture
    const N = Math.min(D.length, on.bloom); u.bloom.value = world.mood.night > .9 ? .16 : .1; for (let k = 0; k < N; k++) { const from = k ? D[k - 1] : T; u.first.value = k ? 0 : 1; u.tC.value = from.texture; u.px.value.set(1 / from.width, 1 / from.height); this.pass(r, 'down', D[k]); }
    let b = D[N - 1]; u.mixed.value = .6; for (let k = N - 2; k >= 0; k--) { u.tC.value = b.texture; u.tB.value = D[k].texture; u.px.value.set(1 / b.width, 1 / b.height); this.pass(r, 'up', U[k]); b = U[k]; } u.tB.value = b.texture; u.tC.value = T.texture; u.px.value.set(1 / w, 1 / h); r.toneMapping = soft; this.pass(r, 'last', null); r.shadowMap.autoUpdate = auto; u.tC.value = u.tB.value = u.tD.value = u.tA.value = u.tR.value = null;
  }
  free() { this.T?.depthTexture?.dispose(); for (const t of [this.T, this.A, this.R, ...this.D ?? [], ...this.U ?? []]) t?.dispose(); this.T = null; this.D = this.U = []; }
  dispose() { this.free(); for (const k in this.mats) this.mats[k].dispose(); this.mats = {}; }
}
