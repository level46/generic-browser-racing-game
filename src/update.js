// The other way round from the check in main.js: a new page with styles or a program that the browser still had from an older version.
// Those parts are then fetched anew, past the browser's store, and the page opens again, once.
// play.html asks for this file with the version in its address, so that it is never itself the old one.
addEventListener('load', async () => {
  const h = document.documentElement, v = h.dataset.v; if (navigator.onLine === false || h.dataset.run === v && getComputedStyle(h).getPropertyValue('--v').trim() === v) return;
  try { if (sessionStorage.getItem('gbrg.parts') === v) return; sessionStorage.setItem('gbrg.parts', v); } catch { return; }
  const home = new URL('./', location.href).href, parts = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(home) && !/^data\//.test(u.slice(home.length)));
  await Promise.all([...new Set(parts)].map((u) => fetch(u, { cache: 'reload' }).catch(() => {}))); location.reload();
});

// The page is always fetched fresh, so a new version found while opening it is already the one on screen: no reload.
// But a phone keeps an installed app open for days: look for a new version whenever it comes back to the front, and
// change over the next time it goes to the back, unseen, never in the middle of a race or with a sheet open.
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker, $ = (id) => document.getElementById(id); let back = false, old = false;
  const swap = () => { if (old && !$('menu').hidden && $('overlay').hidden && $('loading').hidden) location.reload(); };
  sw.register('sw.js').then((reg) => document.addEventListener('visibilitychange', () => { if (document.hidden) swap(); else { back = true; reg.update().catch(() => {}); } })).catch(() => {});
  sw.addEventListener('controllerchange', () => { if (back) old = true; });
}
