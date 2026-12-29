// One player's part of the screen: a camera and a head-up display. With two players the second is a copy of the first,
// so everything is looked up inside its own part.
import * as THREE from 'three';
import { L, note } from './i18n.js';
const BEND = [0, 118, 98, 76, 56, 38, 22], W = 420, H = 360;       // how far the arrow turns for each grade; size of the map
export class View {
  constructor(seat, root) {
    this.seat = seat; this.root = root; this.camKey = seat ? 'cam2' : 'cam'; this.side = seat ? -1.7 : 1.7; this.camera = new THREE.PerspectiveCamera(62, 1, .12, 9500); this.rect = [0, 0, 1, 1]; this.found = {}; this.msgT = this.secT = this.hudT = 0;
    const revs = this.$('revs'); while (revs.children.length < 18) revs.append(document.createElement('i')); const m = this.$('map'); m.width = W; m.height = H;
  }
  $(id) { return (this.found[id] ??= this.root.querySelector(`#${id}`)); }
  text(id, v) { const e = this.$(id); if (e.textContent !== v) e.textContent = v; }
  list(html) { const t = this.$('tower'); if (t.innerHTML !== html) t.innerHTML = html; }
  clear() { this.msgT = this.secT = this.hudT = 0; this.$('msg').classList.remove('on'); this.gainT = 0; this.$('rPos').classList.remove('gain'); this.$('tower').replaceChildren(); this.$('note').hidden = true; this.text('corner', ''); this.text('tDelta', ''); }
  flash(text, s = 1.8) { const t = L(text), m = this.$('msg'); m.textContent = t; m.classList.toggle('long', t.length > 16); m.classList.add('on'); this.msgT = s; }
  // the time at the end of a sector, against your best one: there for four seconds, then gone
  sector(t, gap) { this.text('tDelta', t); this.$('tDelta').className = gap === null ? '' : gap < 0 ? 'good' : 'bad'; this.secT = 4; }
  // a place gained: the board at the side lights up, nothing stands in front of the car
  climb(up) { this.$('rPos').classList.toggle('gain', up); this.gainT = up ? 1.6 : 0; }
  tick(dt) { if (this.gainT > 0 && (this.gainT -= dt) <= 0) this.$('rPos').classList.remove('gain'); if (this.msgT > 0 && (this.msgT -= dt) <= 0) this.$('msg').classList.remove('on'); if (this.secT > 0 && (this.secT -= dt) <= 0) this.text('tDelta', ''); }
  map(t) {
    const least = (a) => a.reduce((p, q) => Math.min(p, q)), most = (a) => a.reduce((p, q) => Math.max(p, q)), x0 = least(t.x), x1 = most(t.x), z0 = least(t.z), z1 = most(t.z), k = Math.min((W - 40) / (x1 - x0), (H - 40) / (z1 - z0)), P = (this.at = (x, z) => [W - 20 - (x1 - x) * k, 20 + (z - z0) * k]), cv = (this.base = document.createElement('canvas')); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.lineJoin = 'round';
    for (const [c, w] of [['rgba(0,0,0,.85)', 16], ['#ffffff', 6]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); const step = Math.max(2, Math.round(t.n / 4000)); for (let i = 0; i < t.n; i += step) g[i ? 'lineTo' : 'moveTo'](...P(t.x[i], t.z[i])); if (!t.open) g.closePath(); g.stroke(); }
    for (const i of t.open ? [t.data.start, t.data.finish] : [0]) { const [ax, az] = P(t.x[i], t.z[i]); g.save(); g.translate(ax, az); g.rotate(t.th[i]); g.fillStyle = '#fff'; g.fillRect(-3, -15, 6, 30); g.restore(); }
  }
  dots(L) { const g = this.$('map').getContext('2d'); g.clearRect(0, 0, W, H); g.drawImage(this.base, 0, 0); for (const e of L) { const [x, y] = this.at(e.x, e.z); g.fillStyle = e.c; g.strokeStyle = e.me ? '#fff' : '#17191d'; g.lineWidth = e.me ? 4 : 2.5; g.beginPath(); g.arc(x, y, e.me ? 11 : 7, 0, 7); g.fill(); g.stroke(); } }
  // the sign for the next bend: an arrow bent as much as the road, the co-driver's number, metres to go
  note(co) {
    const n = co?.now, box = this.$('note'); if (!n) { if (!box.hidden) box.hidden = true; return; } if (box.hidden) box.hidden = false;
    const id = `${n.i}`; if (box.dataset.n !== id) {
      box.dataset.n = id; box.className = n.jump ? 'j' : n.grade <= 2 ? 'a' : n.grade <= 4 ? 'b' : 'c'; const line = this.$('nArrow'), head = this.$('nHead');
      if (n.jump) { line.setAttribute('d', 'M-40 30 L-16 30 L4 10'); head.setAttribute('d', 'M14 -8 Q28 -26 40 4 M40 4 L24 2 M40 4 L45 -13'); }
      else { const sd = n.dir === 'left' ? -1 : 1, a = (n.hairpin ? 172 : BEND[n.grade]) * Math.PI / 180, R = n.hairpin ? 17 : 26, x0 = -sd * (n.hairpin ? 17 : a > 1 ? 14 : 6), y0 = 6, P = (q) => [x0 + sd * R * (1 - Math.cos(q)), y0 - R * Math.sin(q)], [x, y] = P(a), l = n.hairpin ? 16 : 20, ex = x + sd * Math.sin(a) * l, ey = y - Math.cos(a) * l, hx = sd * Math.sin(a), hy = -Math.cos(a);
        line.setAttribute('d', `M${x0} 42 L${x0} ${y0} ${[1, 2, 3, 4, 5, 6].map((k) => `L${P(a * k / 6).map((v) => v.toFixed(1)).join(' ')}`).join(' ')} L${ex.toFixed(1)} ${ey.toFixed(1)}`); head.setAttribute('d', `M${ex - hx * 15 - hy * 13} ${ey - hy * 15 + hx * 13} L${ex} ${ey} L${ex - hx * 15 + hy * 13} ${ey - hy * 15 - hx * 13}`); }
      this.text('nGrade', n.mark ?? (n.jump ? '!' : n.hairpin ? 'U' : String(n.grade))); this.text('nNext', n.say ? n.say : co.next && n.gap < 60 ? note(`into ${co.next.text}`) : n.long ? L('long') : n.tight ? L('tightens') : '');
    }
    this.text('nText', co.dist > 4 ? `${Math.round(co.dist / 10) * 10} m` : L('now'));
  }
}
