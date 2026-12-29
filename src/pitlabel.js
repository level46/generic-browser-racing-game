// What is being done to a car at its box, written above it: tyres, fuel, repairs and the seconds left. No crew, no garages: the lane stays free.
import * as THREE from 'three';
import { L } from './i18n.js'; import { TYRES } from './pits.js';
const P = new THREE.Vector3(), FAR = 130;         // metres up to which a label is shown
export class PitLabels {
  constructor() { this.all = new Map(); }
  // for one player's part of the screen; inside: the camera sits in the player's own car
  update(v, entries, inside) {
    let mine = this.all.get(v); if (!mine) this.all.set(v, (mine = new Map())); const eye = v.camera.position;
    for (const e of entries) {
      const q = e.stop, c = e.car, on = q?.phase === 'stand' && q.done && !e.gone && !(inside && e === v.e); let el = mine.get(e), show = false;
      if (on) { const d = Math.hypot(c.x - eye.x, c.z - eye.z); P.set(c.x, (c.y ?? 0) + (c.spec.bike ? 1.9 : 1.6), c.z).project(v.camera); show = d < FAR && P.z < 1 && Math.abs(P.x) < 1.1 && Math.abs(P.y) < 1.1;
        if (show) { if (!el) { el = document.createElement('div'); el.className = 'boxed'; mine.set(e, el); v.root.append(el); } const html = this.text(q); if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; } el.style.left = `${(P.x * 50 + 50).toFixed(2)}%`; el.style.top = `${(50 - P.y * 50).toFixed(2)}%`; el.style.setProperty('--s', Math.max(.42, Math.min(1, 9 / d)).toFixed(2)); el.style.zIndex = e === v.e ? 1 : 0; } }
      if (el && el.hidden === show) el.hidden = !show;
    }
  }
  text({ done: o, t }) { const left = Math.max(0, Math.ceil(t)); return `${o.tyre ? `<span><i style="--c:${TYRES[o.tyre].c}"></i>${L('Tyres')}</span>` : ''}${o.fuel > .005 ? `<span>${L('Fuel')}</span>` : ''}${o.fix && o.repair ? `<span>${L('Repair')}</span>` : ''}<b>${left ? `${left} s` : L('Go')}</b>`; }
  dispose() { for (const m of this.all.values()) for (const el of m.values()) el.remove(); this.all.clear(); }
}
