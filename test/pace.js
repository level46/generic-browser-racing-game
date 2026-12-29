// In the browser: (await import('/test/pace.js')).pace(8) while a race runs (?go&demo) measures how even the picture is:
// frames, late frames, and how unevenly the player's car moves on the screen compared with its speed (jerk, in per cent).
export async function pace(secs = 8, label = '') {
  const P = window.__game, f = [], jerk = []; let a = performance.now(), px = null; const end = a + secs * 1000;
  await new Promise((done) => { const k = (n) => { const v = P.G?.views[0], o = v?.me.position, dt = n - a; f.push(dt); if (px && v.e.car.u > 15) jerk.push(Math.abs(Math.hypot(o.x - px[0], o.z - px[1]) / (v.e.car.u * dt / 1000) - 1)); px = o && [o.x, o.z]; a = n; n < end ? requestAnimationFrame(k) : done(); }; requestAnimationFrame((n) => { a = n; requestAnimationFrame(k); }); });
  const s = [...f].sort((x, y) => x - y), m = s[s.length >> 1]; return { label, fps: Math.round(f.length / secs), median: +m.toFixed(1), p99: +s[Math.floor(s.length * .99)].toFixed(1), worst: +s.at(-1).toFixed(0), late: f.filter((x) => x > m * 1.8).length, jerk: +(100 * jerk.reduce((x, y) => x + y, 0) / jerk.length).toFixed(1) };
}
