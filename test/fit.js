// In the browser console, on a page opened with ?track=…&mode=…:  (await import('/test/fit.js')).fit()
// Opens the pause menu and the other sheets, and answers with everything that sticks out of its sheet or of the window.
import { L } from '../src/i18n.js';
const out = (e, box) => { const r = e.getBoundingClientRect(); return r.width && (r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1); };
export function look(name) {
  const sheet = document.querySelector('.sheet'), s = sheet.getBoundingClientRect(), win = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }, bad = []; if (out(sheet, win)) bad.push(`${name}: sheet`);
  for (const b of document.querySelectorAll('#oBtns button')) { if (out(b, s)) bad.push(`${name}: ${b.textContent} outside`); if (b.scrollWidth > b.clientWidth + 1) bad.push(`${name}: ${b.textContent} cut`); } const t = document.getElementById('oBody'); if (t.clientHeight < Math.min(60, t.scrollHeight - 1)) bad.push(`${name}: ${t.clientHeight} px left for the text`); return bad;
}
const press = (t) => [...document.querySelectorAll('#oBtns button')].find((b) => b.textContent === L(t))?.click();
export async function fit() {
  const p = window.__game; if (!p.G) await p.start(); p.G.race.players.forEach((e) => { e.car.dmg.front = .4; }); p.input.actions.pause(); const bad = look('Paused'); for (const t of ['Change controls', 'Options', 'Car setup']) { press(t); if (document.getElementById('oTitle').textContent === L('Paused')) continue; bad.push(...look(t)); document.querySelector('#oBtns button').click(); if (document.getElementById('overlay').hidden) break; } return bad;
}
