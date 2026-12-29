// node test/trees.test.mjs: a tree of the realistic look must not change its shape as one comes nearer. Close by and from some way off it has the same leaves, each in the same place,
// and the picture it is far away has room for all of it from every side.
import * as M from 'node:module';
// the page finds three.js by its import map; here it is the same copy, also where no package of that name is installed
M.registerHooks?.({ resolve: (what, at, next) => (what === 'three' ? { url: new URL('../vendor/three.module.js', import.meta.url).href, shortCircuit: true } : next(what, at)) });
const { KIND, shapeOf, sizeOf } = await import('../src/flora.js'); let bad = 0; const ok = (v, t) => { console.log(v ? '  ok ' : '  BAD', t); if (!v) bad++; };
for (const [name, k] of Object.entries(KIND)) {
  // whatever moves in the wind is a leaf; trunk and branches may have fewer sides from afar
  const leaves = (lod) => { const g = shapeOf(k, lod).attributes, L = []; for (let i = 0; i < g.position.count; i++) if (g.aS.getY(i) > 0) L.push([g.position.getX(i), g.position.getY(i), g.position.getZ(i), g.uv.getX(i), g.uv.getY(i)].map((v) => v.toFixed(4)).join()); return L; }, a = leaves(0), b = leaves(1);
  ok(a.length > 40 && a.length === b.length && a.every((v, i) => v === b[i]), `${name}: ${a.length} corners of leaves close by, ${b.length} further off, all in the same place`);
  const [w, h] = sizeOf(k), g = shapeOf(k, 0).attributes.position; let out = 0; for (let i = 0; i < g.count; i++) if (Math.hypot(g.getX(i), g.getZ(i)) > w / 2 || g.getY(i) > h) out++; ok(!out && w < 12 && h < 14, `${name}: the picture of ${w.toFixed(1)} x ${h.toFixed(1)} m has room for it from every side`);
}
// The places the wind goes by are counted from a point that moves on with the camera: each wave must fit into that step a whole number of times, or all leaves jump at once
{ const { readFileSync } = await import('node:fs'), src = readFileSync(new URL('../src/flora.js', import.meta.url), 'utf8'), moved = [...src.matchAll(/transformed\.xz \+= [^;]*uTime[^;]*;/g)].map((m) => m[0]);
  ok(moved.length === 2 && src.includes('instanceMatrix[3].xz * ${WAVE}') && moved.every((m) => [...m.matchAll(/(?:ph\.[xy]|aP\.[xz] \* \$\{WAVE\}) \* ([\d.]+)/g)].every((q) => Number.isInteger(+q[1])) && !/aP\.[xz] \* (?!\$\{WAVE\})/.test(m)), 'the wind: leaves and low plants swing on without a jump when the place they are counted from moves on'); }
// The picture gets wider with the speed: the shadow maps keep their size meanwhile, or every shadow would twitch
{ const THREE = await import('three'), { Sun } = await import('../src/film.js'), sun = new Sun(0xffffff, 1), eye = new THREE.PerspectiveCamera(60, 1.9, .1, 2000), sizes = new Set(); sun.shadow.mapSize.set(2048, 2048); sun.matrixWorld.setPosition(.4, .7, .5); let small = 0;
  for (let f = 60; f <= 74; f += .1) { eye.fov = f; eye.updateMatrixWorld(); sun.shadow.updateMatrices(sun, eye); sizes.add(sun.shadow.cams.map((c) => c.right).join('/')); const t = Math.tan(f * Math.PI / 360), k = t * t * (1 + 1.9 ** 2), to = sun.shadow.far, mid = Math.min(to, (sun.shadow.split * .8 + to) / 2 * (1 + k)); if (sun.shadow.cams[1].right < Math.hypot(to - mid, to * Math.sqrt(k))) small++; }
  ok(sizes.size <= 9 && !small, `shadows: laid out anew ${sizes.size - 1} times while the picture widens from 60 to 74 degrees, always large enough`); }
// Wheels: however fast they turn, from one picture to the next they go visibly forwards (less than half the way between two of ten spokes); slow ones exactly as far as they do
{ const { eased, spun } = await import('../src/models.js'), w = { spin: { rotation: { z: 0 } } }; let least = 9, most = 0, was = 0; spun(w, 0); for (let k = 1, a = 0; k <= 400; k++) { spun(w, a += k * .01); const d = was - w.spin.rotation.z; was = w.spin.rotation.z; if (k > 30) least = Math.min(least, d); most = Math.max(most, d); }
  const z = w.spin.rotation.z; spun(w, w.was); ok(least > .2 && most < Math.PI / 10 && Math.abs(eased(.03) - .03) < .0005 && w.spin.rotation.z === z, `wheels: ${least.toFixed(2)} to ${most.toFixed(2)} of a radian a picture at speed, always forwards; locked ones stand still`); }
// the tree of leaves and its picture take turns over some metres, and all trees of leaves must still be there where the picture begins to go
{ const { SWAP } = await import('../src/flora.js'); ok(SWAP[1] > 5 && SWAP[0] - SWAP[1] >= 15, `leaves and picture take turns over ${SWAP[0] - SWAP[1]} m, ${SWAP[1]} m before the last tree of leaves (they are chosen anew every 5 m)`); }
// A canvas that gets another size is empty. When the picture adapts after the frame was drawn it has to be drawn once more, or the screen flashes
{ const { readFileSync } = await import('node:fs'); const s = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), frame = s.slice(s.indexOf('function frame(now)'), s.indexOf("addEventListener('visibilitychange'"));
  ok(/function adapt\(\) \{[^}]*resize\(\); if \(G\) picture\(\); \}/.test(s) && frame.length > 500 && !frame.includes('resize()') && frame.split('adapt()').length === 3, 'the picture adapts: drawn again at once, never an empty screen'); }
// Haze at the edge of a triangle, where the distance can come out below nought: always a share between 0 and 1, and no point below black or without end (a single one became a glowing ball)
{ const { readFileSync } = await import('node:fs'); const s = readFileSync(new URL('../src/film.js', import.meta.url), 'utf8'), f = s.match(/fogNear < 0\. \? (1\. - exp\(.*?\* fogNear\))/)?.[1] ?? '', haze = new Function('vFogDepth', 'fogNear', `const max = Math.max, exp = Math.exp; return ${f.replace('1.', '1').replace('0.', '0')};`);
  ok([-1e6, -5000, -1, 0, 50, 1e6].every((d) => { const v = haze(d, -.002); return v >= 0 && v <= 1; }) && /gl_FragColor\.rgb = clamp\(gl_FragColor\.rgb, 0\., 24\.\)/.test(s), 'haze: a share between 0 and 1 even for a distance below nought, every point within bounds'); }
if (bad) { console.error(bad, 'problem(s)'); process.exit(1); }
