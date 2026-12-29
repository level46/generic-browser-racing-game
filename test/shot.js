// In the browser console:  (await import('/test/shot.js')).at(1200)   puts the player's car at 1200 m with traffic
// behind it, lets the demo drive for a moment and freezes the picture. Needs ?go&demo in the address.
export async function at(s, secs = 1.5, speed = 45) {
  const p = window.__game, r = p.G.race; r.phase = 'race'; r.time = Math.max(r.time, 5); r.entries.forEach((e, k) => { const c = e.car, L = r.track.length, q = ((s + (e.me ? e.seat * 9 : k < 4 ? 16 + k * 13 : -14 - k * 9)) % L + L) % L; c.place(q, r.track.line[Math.round(q / r.track.ds) % r.track.n], speed); c.dist = q; });
  p.views.forEach((v) => { v.snap = true; }); for (let i = 0; i < secs * 60; i++) p.advance(1 / 60, false); p.advance(1 / 60); return [r.player.car.i, r.track.corner(r.player.car.i), Math.round(r.player.car.u * 3.6)];
}
