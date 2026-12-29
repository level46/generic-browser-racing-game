// A light copy of a car for when it is far away: the painted shell with a fraction of its corners, everything else in one piece
// with its colours in the corners. Three things to draw in place of thirty, and a tenth of the triangles; from the distance at
// which it takes over the difference is smaller than a point of the picture.
import * as THREE from 'three';
const plain = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), V = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Matrix4(), I = new THREE.Matrix4(), R = new THREE.Matrix3();
plain.userData.smooth = true; let dot = null; const seen = new WeakMap();
// the mean colour of a picture on a part, such as a number plate
export function mean(map) {
  if (seen.has(map)) return seen.get(map); let c = new THREE.Color(1, 1, 1); try { dot ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }); dot.clearRect(0, 0, 1, 1); dot.drawImage(map.image, 0, 0, 1, 1); const [r, g, b, a] = dot.getImageData(0, 0, 1, 1).data; if (a > 20) c.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); } catch { c = new THREE.Color(1, 1, 1); } seen.set(map, c); return c;
}
// Corners that lie in the same small cube become one; triangles that are left without an area go. Answers with the kept corners and the triangles.
export function cluster(P, ix, n, cell) {
  const at = new Map(), to = new Int32Array(n), keep = []; for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] / cell)},${Math.round(P[i * 3 + 1] / cell)},${Math.round(P[i * 3 + 2] / cell)}`; let j = at.get(k); if (j === undefined) { j = keep.length; keep.push(i); at.set(k, j); } to[i] = j; }
  const tri = [], had = new Set(), m = ix ? ix.length : n; for (let i = 0; i + 2 < m; i += 3) { const a = to[ix ? ix[i] : i], b = to[ix ? ix[i + 1] : i + 1], c = to[ix ? ix[i + 2] : i + 2]; if (a === b || b === c || a === c) continue; const s = [a, b, c].sort((p, q) => p - q), k = s[0] * 1e10 + s[1] * 1e5 + s[2]; if (had.has(k)) continue; had.add(k); tri.push(a, b, c); }
  return { keep, tri };
}
const corners = (g, m) => { const p = g.attributes.position, o = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); if (m) V.applyMatrix4(m); V.toArray(o, i * 3); } return o; };
function slim(g, cell) {
  const { keep, tri } = cluster(corners(g), g.index?.array, g.attributes.position.count, cell), o = new THREE.BufferGeometry();
  for (const k in g.attributes) { const a = g.attributes[k], w = a.itemSize, b = new Float32Array(keep.length * w); keep.forEach((i, j) => { for (let q = 0; q < w; q++) b[j * w + q] = a.getComponent(i, q); }); o.setAttribute(k, new THREE.BufferAttribute(b, w)); } o.setIndex(tri); return o;
}
export function addFar(g, cell = .1) {
  const u = g.userData, far = new THREE.Group(), pos = [], nor = [], col = [], tri = [], skip = new Set([u.under, u.paint]); g.updateMatrixWorld(true); I.copy(u.body.matrixWorld).invert(); const roots = g.children.filter((o) => o !== u.under && !o.isLight);
  for (const r of roots) r.traverse((o) => {
    if (!o.isMesh || !o.visible || skip.has(o) || o.isInstancedMesh) return; const G = o.geometry, mat = [o.material].flat()[0]; if (!G?.attributes?.position || mat.transparent && o !== u.pane && mat.opacity < .9) return; M.multiplyMatrices(I, o.matrixWorld); R.getNormalMatrix(M);
    if (mat.map && o !== u.pane && G.attributes.position.count > 150) { const m = new THREE.Mesh(slim(G, cell), mat); m.geometry.applyMatrix4(M); m.castShadow = m.receiveShadow = true; far.add(m); return; }      // the colours of a motorcycle's fairing are a picture
    const P = corners(G, M), { keep, tri: T } = cluster(P, G.index?.array, G.attributes.position.count, cell), base = pos.length / 3, c = o === u.pane ? new THREE.Color(0x0b1116) : (mat.color ?? new THREE.Color(1, 1, 1)).clone(), vc = mat.vertexColors && G.attributes.color, n = G.attributes.normal; if (!T.length) return; if (mat.map && o !== u.pane) c.multiply(mean(mat.map)); if (mat.metalness > .8) c.multiplyScalar(.6);
    for (const i of keep) { const s = o === u.pane ? .985 : 1; pos.push(P[i * 3] * s, P[i * 3 + 1] * s, P[i * 3 + 2] * s); if (n) N.fromBufferAttribute(n, i).applyMatrix3(R).normalize(); else N.set(0, 1, 0); nor.push(N.x, N.y, N.z); if (vc) col.push(c.r * vc.getX(i), c.g * vc.getY(i), c.b * vc.getZ(i)); else col.push(c.r, c.g, c.b); } for (const t of T) tri.push(base + t);
  });
  const geo = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); geo.setIndex(tri); const rest = new THREE.Mesh(geo, plain); rest.castShadow = !u.paint; rest.receiveShadow = true; far.add(rest);
  if (u.paint) { const p = new THREE.Mesh(slim(u.paint.geometry, cell), u.paint.material); p.castShadow = p.receiveShadow = true; far.add(p); }
  far.visible = false; g.add(far); u.far = far; u.roots = roots; u.isFar = false;
}
// far or near: which of the two is drawn
export function setFar(g, on) { const u = g.userData; if (!u.far) return; if (on) { u.far.position.copy(u.body.position); u.far.quaternion.copy(u.body.quaternion); } if (u.isFar === on) return; u.isFar = on; u.far.visible = on; for (const r of u.roots) r.visible = !on; }
