// node test/stands.test.mjs: no grandstand, roof and all, reaches over a barrier, on any circuit; and those from the map are still there.
import { readFileSync } from 'node:fs'; import { Track } from '../src/track.js'; import { placeStands, reach } from '../src/stands.js';
const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url))); let bad = 0, all = 0;
for (const { id } of read('index').filter((c) => !c.far)) { const d = read(id), t = new Track(d), { list, drawn } = placeStands(t, d), map = d.buildings.filter((b) => b[1]), over = list.filter((s) => reach(t, s) > 0), left = map.filter((b) => !drawn.has(b));
  // a stand of the map that is not in the list is drawn with its own outline, which must not touch the road either
  const plan = left.filter((b) => { for (let k = 2; k < b.length; k += 2) { const l = t.locate(b[k], b[k + 1]); if (Math.abs(l.off) < (l.off > 0 ? t.wl : t.wr)[l.i] - .5) return true; } return false; });
  all += list.length; if (over.length || plan.length) bad++; console.log(`${over.length || plan.length ? 'WRONG' : ' ok  '} ${id.padEnd(13)} ${list.length} stands, ${map.length} on the map${left.length ? `, ${left.length} of them with their own outline` : ''}${over.length ? `, over the barrier at ${over.map((s) => Math.round(t.locate(s.x, s.z).i * t.ds)).join(', ')} m` : ''}${plan.length ? `, ${plan.length} outlines on the road` : ''}`); }
if (all < 90) { bad++; console.log('WRONG only', all, 'stands'); } if (bad) { console.error(bad, 'problem(s)'); process.exit(1); }
