// The displays for a screenshot. They are part of the page and not of the 3D picture, and a page cannot photograph itself: so they are copied
// as they stand, with the style sheet and its fonts put inside an SVG, and that one the browser draws like any other picture.
let ready = null;
const inside = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); const b = await r.blob(); return new Promise((f, no) => { const q = new FileReader(); q.onload = () => f(q.result); q.onerror = no; q.readAsDataURL(b); }); };
async function styles() {
  const at = document.querySelector('link[rel=stylesheet]').href, r = await fetch(at); if (!r.ok) throw new Error(`${at}: ${r.status}`); let css = await r.text();
  for (const [all, url] of [...css.matchAll(/url\("?([^")]+\.ttf[^")]*)"?\)/g)]) css = css.replace(all, `url("${await inside(new URL(url, at))}")`);
  return `${css}\n:root, body { background: none !important; } * { animation: none !important; transition: none !important; }`;
}
// How the displays stand now: call it together with drawing the picture. Without the sticks and pedals of a touch screen.
export function hudNow(hud) {
  if (hud.hidden) return null; const el = hud.cloneNode(true), maps = [], root = getComputedStyle(document.documentElement), W = innerWidth, H = innerHeight; el.querySelector('#touch')?.remove();
  // the maps are drawn already: they go into the picture by themselves, and in the copy an empty box keeps their place
  for (const c of hud.querySelectorAll('canvas')) { const r = c.getBoundingClientRect(); if (!r.width || !r.height || !c.width) continue; const m = document.createElement('canvas'); m.width = c.width; m.height = c.height; m.getContext('2d').drawImage(c, 0, 0); maps.push([m, r.left / W, r.top / H, r.width / W, r.height / H]); }
  for (const c of el.querySelectorAll('canvas')) { const p = document.createElement('span'); p.id = c.id; p.className = c.className; p.style.cssText = `${c.style.cssText}; display: block`; c.replaceWith(p); }
  const body = document.createElement('body'); body.className = document.body.className; for (const k of ['--t', '--b', '--l', '--rr']) body.style.setProperty(k, root.getPropertyValue(k)); body.append(el);      // an SVG does not know about the notch
  return { W, H, maps, page: new XMLSerializer().serializeToString(body), look: document.documentElement.style.cssText.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;') };
}
const SAFARI = /^((?!chrom|android|crios|fxios).)*safari/i.test(navigator.userAgent);
async function drawing({ W, H, page, look }, css) {
  const img = new Image(); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="${look}"><style><![CDATA[${css}]]></style><foreignObject x="0" y="0" width="${W}" height="${H}">${page}</foreignObject></svg>`)}`; await img.decode();
  // a browser that does not let a page read such a picture back would spoil the whole screenshot: try it on a single point first
  const t = document.createElement('canvas'); t.width = t.height = 1; const x = t.getContext('2d'); x.drawImage(img, 0, 0); x.getImageData(0, 0, 1, 1); return img;
}
// draws such a copy over the picture in cv
export async function hudOver(cv, now) {
  const css = await (ready ??= styles().catch((e) => { ready = null; throw e; })), g = cv.getContext('2d'), w = cv.width, h = cv.height, l = [];
  // Safari cuts the shadows of boxes when it enlarges such a picture: there they are drawn alone first, in the size they have, and everything else sharp on top
  if (SAFARI && w !== now.W) { const c = document.createElement('canvas'); c.width = now.W; c.height = now.H; l.push([await drawing(now, `${css}\n* { color: transparent !important; background: none !important; border-color: transparent !important; fill: none !important; stroke: none !important; text-shadow: none !important; }`), c], [await drawing(now, `${css}\n* { box-shadow: none !important; }`)]); } else l.push([await drawing(now, css)]);
  if (SAFARI) await new Promise((f) => setTimeout(f, 250));      // it has the fonts only a moment after the first drawing
  for (const [m, a, b, c, d] of now.maps) g.drawImage(m, a * w, b * h, c * w, d * h); for (const [img, c] of l) { if (c) c.getContext('2d').drawImage(img, 0, 0); g.drawImage(c ?? img, 0, 0, w, h); }
}
