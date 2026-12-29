// In the browser, while motorcycles race: how far the lowest point of a rider (knee, boot, elbow) stays above what is really drawn under it.
// await (await import('/test/knee.js')).knees(__game, seconds) → the lowest clearance in metres, over the road as a plane and over the drawn ground.
import * as THREE from 'three';
const V = new THREE.Vector3(), W = new THREE.Vector3(), M = new THREE.Matrix4(), DOWN = new THREE.Vector3(0, -1, 0);
export function knees(P, seconds = 60, rays = 60) {
  const G = P.G, ray = new THREE.Raycaster(), out = { samples: 0, plane: 9, drawn: 9, under: 0, rays: 0, lean: 0, worst: [] }, skip = new Set(G.models), t0 = performance.now(), hold = [];
  const solid = []; const walk = (o) => { if (skip.has(o) || !o.visible) return; if (o.isMesh && !o.isInstancedMesh && !o.material.transparent) solid.push(o); o.children.forEach(walk); }; walk(G.scene);
  for (let f = 0; f < seconds * 30 && performance.now() - t0 < 25000; f++) {
    P.advance(1 / 30, false); if (f % 6) continue;
    G.models.forEach((m, k) => { const u = m.userData, c = G.race.entries[k].car; if (!u.bike || u.bike.off || Math.abs(c.tip ?? 0) < .4) return; m.updateMatrixWorld(true); out.samples++; out.lean = Math.max(out.lean, Math.abs(c.tip)); const back = M.copy(m.matrixWorld).invert().clone(); let low = 9; const at = new THREE.Vector3();
      for (const l of [...u.bike.legs, u.bike.rider]) for (const q of l.children) { if (!q.isMesh) continue; const p = q.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) { V.fromBufferAttribute(p, i).applyMatrix4(q.matrixWorld); const y = W.copy(V).applyMatrix4(back).y; if (y < low) { low = y; at.copy(V); } } }
      out.plane = Math.min(out.plane, low); if (low < 0) out.under++; hold.push({ low, at, car: c.spec.id, i: c.i, off: +c.off.toFixed(1), tip: +c.tip.toFixed(2), surf: c.surf }); });
  }
  hold.sort((a, b) => a.low - b.low); G.scene.position.set(0, 0, 0); G.scene.updateMatrixWorld(true); const pick = [...hold.slice(0, rays / 2), ...hold.filter((_, i) => i % Math.ceil(hold.length / (rays / 2)) === 0)];
  for (const h of pick) { if (performance.now() - t0 > 38000) break; ray.set(W.copy(h.at).setY(h.at.y + .6), DOWN); ray.far = 3; const hit = ray.intersectObjects(solid, false)[0]; if (!hit) continue; out.rays++; h.gap = +(h.at.y - hit.point.y).toFixed(3); out.drawn = Math.min(out.drawn, h.gap); }
  out.worst = pick.filter((h) => h.gap !== undefined).sort((a, b) => a.gap - b.gap).slice(0, 6).map(({ at, low, ...h }) => ({ ...h, low: +low.toFixed(3) })); return out;
}
// A still picture of a leaning motorcycle from close by, laid over the page: f metres ahead of it, s to its right, h above the road.
export function still(P, k, f, s, h) {
  const { G, renderer, camera } = P, m = G.models[k], c = G.race.entries[k].car, co = Math.cos(c.th), si = Math.sin(c.th), was = camera.clone(); G.scene.position.set(0, 0, 0); G.scene.updateMatrixWorld(true); camera.clearViewOffset(); camera.fov = 32; camera.updateProjectionMatrix(); camera.up.set(0, 1, 0);
  camera.position.set(m.position.x + co * f - si * s, m.position.y + h, m.position.z + si * f + co * s); camera.lookAt(m.position.x, m.position.y + .45, m.position.z); camera.updateMatrixWorld(true); renderer.setRenderTarget(null); renderer.render(G.scene, camera);
  const i = document.getElementById('still') ?? document.body.appendChild(Object.assign(document.createElement('img'), { id: 'still' })); i.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:99'; i.src = renderer.domElement.toDataURL('image/jpeg', .9); camera.copy(was); return c.tip;
}
