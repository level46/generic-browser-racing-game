// Keeps the screen on while somebody drives or watches. A controller, a tilted phone or a finger that rests on the glass does not
// count as use for every system: ChromeOS dims the screen and turns it off in the middle of a race. want() says whether it is needed
// now. The browser takes the lock away whenever the page is hidden, and may refuse it (battery nearly empty), so it is asked for again.
export function awake(want, nav = navigator, doc = document) {
  let lock = null, asking = false;
  const look = async () => {
    if (!nav.wakeLock || asking) return;
    const on = !doc.hidden && !!want();
    if (!on) { const l = lock; lock = null; l?.release().catch(() => {}); return; }
    if (lock && !lock.released) return;
    asking = true; try { lock = await nav.wakeLock.request('screen'); } catch { lock = null; } asking = false;
  };
  doc.addEventListener('visibilitychange', look); setInterval(look, 2000); return look;
}
