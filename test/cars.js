// In the browser: (await import('/test/cars.js')).show(['gt01', 'gt02'], views) puts cars in a bright studio over the page,
// one picture for every car and view; clear() takes them away. A view is [angle in degrees, height, distance, look height, lens].
import * as THREE from 'three';
import { buildCar } from '../src/models.js';
import { MODELS } from '../src/cars.js';
// a bright sky over dark ground, with a few light panels for the paint to reflect
function room() { const s = new THREE.Scene(), dome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 p; void main(){ float h = normalize(p).y; gl_FragColor = vec4(h < 0. ? vec3(.12, .13, .13) : mix(vec3(.85, .9, .95), vec3(.25, .42, .7), sqrt(h)), 1.); }' })); s.add(dome); return s; }
export const VIEWS = { front: [38, 1.45, 7.4, .55, 26], rear: [146, 1.6, 7.4, .55, 26], side: [90, .9, 8, .55, 26], close: [50, 1.1, 4.4, .5, 32] };
let R, box;
export function clear() { box?.remove(); box = null; }
export function show(ids, views = ['front', 'rear'], { cols = 2, team = null, height = 360 } = {}) {
  clear(); R ??= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); const w = Math.floor(innerWidth / cols), h = Math.min(height, Math.floor(innerHeight / Math.ceil(ids.length * views.length / cols))); R.setPixelRatio(1); R.setSize(w, h); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.NeutralToneMapping;
  box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;z-index:999;background:#777;overflow:hidden;display:flex;flex-wrap:wrap;align-content:flex-start'; document.body.append(box); const pm = new THREE.PMREMGenerator(R); const env = pm.fromScene(room(), .04).texture, info = [];
  ids.forEach((id, n) => { const S = new THREE.Scene(); S.background = new THREE.Color(0x9aa2a8); S.environment = env; S.environmentIntensity = .6; const sun = new THREE.DirectionalLight(0xfff2dc, 3); sun.position.set(4, 7, 3); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .02; const fl = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: .9 })); fl.receiveShadow = true;
    const car = buildCar(id, team ?? n % 8, { size: 2048 }); S.add(sun, fl, car, new THREE.HemisphereLight(0xd3e4f2, 0x98a080, 1)); const mid = MODELS[id].a - MODELS[id].wb / 2;
    for (const v of views) { const [ang, y, d, ly, fov] = Array.isArray(v) ? v : VIEWS[v], a = ang * Math.PI / 180, cam = new THREE.PerspectiveCamera(fov, w / h, .05, 100); cam.position.set(mid + Math.cos(a) * d, y, Math.sin(a) * d); cam.lookAt(mid, ly, 0); R.render(S, cam); const c = document.createElement('canvas'); c.width = w; c.height = h; c.style.flex = 'none'; c.getContext('2d').drawImage(R.domElement, 0, 0); box.append(c); }
    let tris = 0, calls = 0; car.traverse((o) => { if (o.isMesh) { calls++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } }); info.push([id, tris, calls]); car.userData.dispose(); });
  return info;
}
