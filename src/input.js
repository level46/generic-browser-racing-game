// Keyboard, game controller and touch in one place. poll() fills { steer, throttle, brake, handbrake, gear }.
import { L } from './i18n.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// What can be put on a key: id, name, the two standard keys. Keys are places on the keyboard (event.code), not letters:
// on a German keyboard the first ones are A and Y for the pedals, . and - for steering (KeyZ is its Y, Slash its -).
export const ACTIONS = [
  ['throttle', 'Throttle', 'KeyA', 'ArrowUp'], ['brake', 'Brake', 'KeyZ', 'ArrowDown'], ['left', 'Steer left', 'Period', 'ArrowLeft'], ['right', 'Steer right', 'Slash', 'ArrowRight'], ['handbrake', 'Handbrake', 'Space', null],
  ['up', 'Gear up', 'KeyE', 'ShiftLeft'], ['down', 'Gear down', 'KeyQ', null], ['camera', 'Camera', 'KeyC', null], ['line', 'Racing line', 'KeyL', null], ['reset', 'Back onto the road', 'KeyR', null], ['sound', 'Sound', 'KeyM', null], ['pause', 'Pause', 'KeyP', null], ['pilot', 'Autopilot', 'KeyT', null], ['pit', 'Pit stop', 'KeyB', null], ['back', 'Look back', 'KeyV', null], ['turbo', 'Turbo, hybrid boost', 'KeyN', null], ['fast', 'Fast forward on autopilot', 'KeyF', null], ['shot', 'Take a screenshot', 'KeyG', null],
];
// Two players at one keyboard: the left half for one, the arrows and what is around them for the other.
const HALVES = {
  left: { throttle: 'KeyW', brake: 'KeyS', left: 'KeyA', right: 'KeyD', handbrake: 'Space', up: 'KeyE', down: 'KeyQ', camera: 'KeyC', reset: 'KeyR', sound: 'KeyM', pause: 'KeyP', pilot: 'KeyT', pit: 'KeyB', back: 'KeyV', turbo: 'KeyX', shot: 'KeyG' },
  right: { throttle: 'ArrowUp', brake: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', handbrake: 'ShiftRight', up: 'Period', down: 'Comma', camera: 'KeyL', reset: 'Backspace', pilot: 'KeyO', pit: 'KeyK', back: 'KeyJ', turbo: 'KeyN' },
};
export const halfKeys = (side) => Object.fromEntries(ACTIONS.map(([id]) => [id, [HALVES[side][id] ?? null, null]]));
export const cleanKeys = (std, saved = {}) => { for (const id in std) if (Array.isArray(saved?.[id])) std[id] = [0, 1].map((k) => (typeof saved[id][k] === 'string' ? saved[id][k] : null)); else if (saved && Object.keys(saved).length) std[id] = std[id].map((c) => (Object.values(saved).flat().includes(c) ? null : c)); return std; };      // something new does not take a key that is in use
// Keys saved while arrows and W A S D were the standard: whoever never changed the driving keys gets the new ones.
const WAS = { throttle: ['ArrowUp', 'KeyW'], brake: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'] };
export function renewKeys(saved = {}) {
  if (!Object.keys(WAS).every((id) => WAS[id].every((c, k) => saved?.[id]?.[k] === c))) return saved; const std = standardKeys(), out = { ...saved }, now = Object.keys(WAS).flatMap((id) => std[id]);
  for (const id in out) if (Array.isArray(out[id])) out[id] = WAS[id] ? std[id] : out[id].map((c) => (now.includes(c) ? null : c)); return out;
}
export const standardKeys = () => Object.fromEntries(ACTIONS.map(([id, , a, b]) => [id, [a, b]]));
const FIXED = /^(Escape|Tab|Meta.*|OS.*|Control.*|ContextMenu|CapsLock|F\d+)$/;      // the browser's own keys, and Esc for pause
const NAMES = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', AltLeft: 'Left Alt', AltRight: 'Right Alt', Enter: 'Enter', NumpadEnter: 'Num Enter', Backspace: 'Backspace', Delete: 'Delete' };
// What is printed on a key: the browser knows, or it was seen when the key was pressed (and is remembered), or the language tells.
let layout = null; const typed = (() => { try { return JSON.parse(localStorage.getItem('gbrg.typed')) ?? {}; } catch { return {}; } })(), seen = (code, key) => { if (typed[code] === key.toLowerCase()) return; typed[code] = key.toLowerCase(); try { localStorage.setItem('gbrg.typed', JSON.stringify(typed)); } catch { /* not kept */ } };
const SIGNS = { Period: '.', Comma: ',', Slash: '/', Minus: '-', Semicolon: ';', Quote: "'", ...((globalThis.navigator?.languages ?? []).some((l) => /^de/i.test(l)) ? { KeyZ: 'y', KeyY: 'z', Slash: '-', Minus: 'ß', Semicolon: 'ö', Quote: 'ä', BracketLeft: 'ü' } : {}) }; navigator.keyboard?.getLayoutMap?.().then((m) => { layout = m; }).catch(() => {});
const SMALL = { '.': '. Dot', '-': '- Minus', ',': ', Comma' };   // too small to read alone, and - looks like an empty field
export const keyName = (code) => { const n = nameOf(code); return L(SMALL[n] ?? n); };
const nameOf = (code) => NAMES[code] ?? (code.startsWith('Numpad') ? 'Num ' + code.slice(6) : (typed[code] ?? layout?.get(code) ?? SIGNS[code] ?? code.replace(/^(Key|Digit)/, '')).toUpperCase());

// ---- game controllers. A binding is a short text: 'b7' a button, 'a0-' half an axis, 'h9u' a direction pad that comes as
// one axis. Browsers report Xbox, PlayStation, Switch Pro and most others in one "standard" order; the names differ.
const LABELS = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'Left stick', 'Right stick', 'Pad ↑', 'Pad ↓', 'Pad ←', 'Pad →', 'Xbox', 'Share'],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'Left stick', 'Right stick', 'Pad ↑', 'Pad ↓', 'Pad ←', 'Pad →', 'Home', 'Capture'],
  playstation: ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'Pad ↑', 'Pad ↓', 'Pad ←', 'Pad →', 'PS', 'Touchpad'],
};
export const padKind = (id = '') => (/057e|nintendo|switch|joy-?con|\bpro controller/i.test(id) ? 'nintendo' : /054c|playstation|dualsense|dualshock|^wireless controller/i.test(id) ? 'playstation' : /045e|xbox|xinput|x-box/i.test(id) ? 'xbox' : 'other');
export const padTitle = (kind) => L(({ xbox: 'Xbox controller', nintendo: 'Nintendo controller', playstation: 'PlayStation controller' })[kind] ?? 'Game controller');
export function standardPad(kind) {
  const n = kind === 'nintendo'; return { throttle: ['a1-', 'a3-'], brake: ['b6', 'a3+'], left: ['a2-', 'b14'], right: ['a2+', 'b15'], handbrake: [n ? 'b0' : 'b1', null], up: ['b5', n ? 'b1' : 'b0'], down: ['b4', 'b2'], camera: ['b3', null], line: ['b13', null], reset: ['b8', null], sound: ['b12', null], pause: ['b9', null], pilot: [null, null], pit: ['b10', null], back: ['b7', null], turbo: ['b11', null], fast: [null, null], shot: [kind === 'other' ? null : 'b17', null] };      // b17: the share button of newer Xbox controllers, Capture, the touchpad pressed down
}
// Controls saved while the right trigger was the throttle and the left stick steered: whoever never changed those gets the new ones.
const PADWAS = { throttle: ['b7', 'a3-'], brake: ['b6', 'a3+'], left: ['a0-', 'b14'], right: ['a0+', 'b15'] };
export function renewPad(saved, std) {
  if (!Object.keys(PADWAS).every((id) => PADWAS[id].every((c, k) => saved?.[id]?.[k] === c))) return saved; const out = { ...saved }, now = Object.keys(PADWAS).flatMap((id) => std[id]);
  for (const id in out) if (Array.isArray(out[id])) out[id] = PADWAS[id] ? std[id] : out[id].map((c) => (now.includes(c) ? null : c)); return out;
}
const hatHas = (v, d) => { if (v < -1.05 || v > 1.05) return false; const k = Math.round((v + 1) * 3.5), at = { u: [7, 0, 1], r: [1, 2, 3], d: [3, 4, 5], l: [5, 6, 7] }[d]; return at.includes(k); };
export function padValue(g, code) {
  if (!code || !g) return 0; const i = parseInt(code.slice(1), 10), k = code[0]; if (k === 'b') { const b = g.buttons[i]; return b ? b.value || (b.pressed ? 1 : 0) : 0; }
  const v = g.axes[i]; if (v === undefined) return 0; if (k === 'h') return hatHas(v, code.at(-1)) ? 1 : 0; const m = /^a\d+([+-])(?:r(-?1))?$/.exec(code); if (!m) return 0; const to = m[1] === '+' ? 1 : -1, rest = +(m[2] ?? 0); return clamp((v - rest) / (to - rest), 0, 1);
}
export function padName(code, kind) {
  if (!code) return '–'; const i = parseInt(code.slice(1), 10); if (code[0] === 'b') return L((LABELS[kind] ?? [])[i] ?? (kind === 'other' && i > 11 && i < 16 ? LABELS.xbox[i] : `${L('Button')} ${i + 1}`)); if (code[0] === 'h') return `Pad ${{ u: '↑', d: '↓', l: '←', r: '→' }[code.at(-1)]}`;
  const p = code.includes('+'); return i < 4 ? `${i < 2 ? 'L' : 'R'} stick ${i % 2 ? (p ? '↓' : '↑') : p ? '→' : '←'}` : `${L('Axis')} ${i + 1} ${p ? '+' : '−'}`;
}

export const connected = () => [...(navigator.getGamepads?.() ?? [])].filter((p) => p?.connected && (p.buttons.length || p.axes.length));

// The two pedals under the left thumb. x: px left of the seam between them, where the brake is, y: px above the foot of the throttle.
// Right of the seam throttle, left of it brake, as in a car; within OVERLAP on either side both, the brake coming in first and then the throttle going out.
export const OVERLAP = 22;
export function pedals(x, y) { const k = clamp((x + OVERLAP) / (2 * OVERLAP), 0, 1); return { gas: clamp(y / 54 * 1.12, 0, 1) * Math.min(1, 2 - 2 * k), brake: Math.min(1, 2 * k) }; }
// Steering by turning the phone like a steering wheel. beta, gamma: what the browser reports, turn: how the picture is turned
// on the phone. Answers how far the right edge of the picture hangs below the left one, in degrees: right is plus. Taken from
// where up is, so it does not matter whether the phone is held upright or leans back.
export function tiltOf(beta, gamma, turn = 0) {
  const q = Math.PI / 180, b = beta * q, g = gamma * q, a = turn * q, x = -Math.cos(b) * Math.sin(g), y = Math.sin(b);
  return Math.asin(clamp(y * Math.sin(a) - x * Math.cos(a), -1, 1)) / q;
}
// full: the angle at which the steering is all the way over. Around level nothing happens, so that straight on stays straight on.
export const TILTS = { direct: 20, normal: 28, gentle: 38 };
export const tiltSteer = (deg, full, curve) => Math.sign(deg) * clamp((Math.abs(deg) - 1.2) / (full - 1.2), 0, 1) ** curve;
// How a key turns the wheel, per second: quickly at first, so that a tap does something, then more slowly up to all the way; and back.
const KEY = { quick: 4, slow: 1.5, knee: .5, back: 5 };
// How far a stick or trigger is pushed, and what comes of it. how: the setting (1: straight through), more: how lively the car is (Car.lively).
// The first half of the way does little, so that there is room to be careful in; the end is always all of it.
export const GAS = [[1, 'Direct'], [1.7, 'Normal'], [2.4, 'Gentle'], [3.2, 'Very gentle']], STEER = [[1, 'Direct'], [1.6, 'Normal'], [2.3, 'Gentle'], [3, 'Very gentle']];
export const soft = (x, how, more = 1) => x ** (how <= 1 ? 1 : how * more ** .5);
export class Input {
  constructor(actions, keys = {}, pads = {}, feel = {}) {
    this.pads = pads; this.feel = feel instanceof Input ? Object.create(feel.feel) : { curve: 1.6, gas: 1.7, dead: .1, rumble: false, ...feel }; this.padOn = null; this.analog = {}; this.down = {}; this.nav = {}; this.gas = this.stop = this.turn = 0;
    this.keys = new Set(); this.moved = {}; this.actions = actions; this.steer = this.throttle = this.brake = 0; this.touch = { on: false, steer: 0, gas: 0, brake: 0 }; this.tilt = { use: 'off', full: TILTS.normal, deg: 0, at: -1e9, v: 0, on: false }; this.enabled = false; this.capture = null; this.binds = cleanKeys(standardKeys(), renewKeys(keys)); this.use = 'last';   // which controller drives: the last one touched, one by number, or false
    addEventListener('keydown', (e) => {
      if (e.key?.length === 1 && e.key !== ' ' && !e.altKey && !e.shiftKey) seen(e.code, e.key); if (this.capture) { e.preventDefault(); e.stopPropagation?.(); if (!e.repeat) this.capture(e.code); return; }
      const on = this.actionOf(e.code); if (e.metaKey || e.ctrlKey || !this.enabled || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !(on === 'shot' && e.target.tagName === 'SELECT')) return;      // in a list of the pause sheet a letter would choose an entry
      if (!e.repeat) { if (e.code === 'Escape') actions.pause?.(); else if (on === 'up') this.shift = 1; else if (on === 'down') this.shift = -1; else actions[on]?.(); }
      this.keys.add(e.code); if (on && !(e.code === 'Space' && e.target.tagName === 'BUTTON') || /Arrow/.test(e.code)) e.preventDefault();
    }, true);
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
  }
  actionOf(code) { for (const id in this.binds) if (this.binds[id].includes(code)) return id; return null; }
  held(id) { return this.binds[id].some((c) => c && this.keys.has(c)) ? 1 : 0; }
  // Put a key on an action. A key does one thing only: it leaves whatever it did before. Returns that action, or 'fixed'.
  // pair: the other half of the keyboard when two play; a key belongs to one of them ('other:action' if it was taken away).
  assign(id, slot, code, B = this.binds, pair = null) { if (code && FIXED.test(code)) return 'fixed'; const take = (X) => { for (const q in X) if (code && X[q].includes(code)) { X[q] = X[q].map((c) => (c === code ? null : c)); return q; } return null; }, had = take(B), off = pair && take(pair); B[id][slot] = code; this.keys.clear(); return had && had !== id ? had : off ? `other:${off}` : null; }

  // Touch: the brake paddle on the left with a stick for the throttle right beside it, one for steering on the right.
  // The throttle stays where it is and reads how high the thumb is on it. The steering counts from wherever the thumb lands, but its circle stays in place;
  // R: how far from there it is all the way over. Beyond it the middle comes along, so that turning back works at once.
  bindTouch(root) {
    { const z = root.querySelector('#steerZone'), base = z.querySelector('.stick'), R = 40; let id = null, ox = 0; const show = (dx) => { base.style.setProperty('--dx', `${dx}px`); this.touch.steer = dx / R; };
      const move = (e) => { if (e.pointerId !== id) return; let dx = e.clientX - ox; if (Math.abs(dx) > R) { ox += dx - Math.sign(dx) * R; dx = Math.sign(dx) * R; } show(dx); };
      const end = (e) => { if (e.pointerId !== id) return; id = null; base.classList.remove('on'); show(0); };
      z.addEventListener('pointerdown', (e) => { if (id !== null) return; e.preventDefault(); id = e.pointerId; try { z.setPointerCapture(id); } catch { /* gone already */ } base.classList.add('on'); ox = e.clientX; move(e); });
      z.addEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) z.addEventListener(n, end); }
    // both pedals are one area, so a thumb can slide from one to the other; a second finger works as well
    { const z = root.querySelector('#gasZone'), base = z.querySelector('.stick'), pad = root.querySelector('#brakePad'), at = new Map();
      const set = () => { let gas = 0, brake = 0; if (at.size) { const g = base.getBoundingClientRect(), p = pad.getBoundingClientRect(); for (const [x, y] of at.values()) { const v = pedals((p.right + g.left) / 2 - x, g.top + g.height / 2 + 27 - y); gas = Math.max(gas, v.gas); brake = Math.max(brake, v.brake); } }
        this.touch.gas = gas; this.touch.brake = brake; base.style.setProperty('--dy', `${-gas * 54}px`); base.classList.toggle('on', gas > 0); pad.classList.toggle('on', brake > 0); };
      z.addEventListener('pointerdown', (e) => { e.preventDefault(); try { z.setPointerCapture(e.pointerId); } catch { /* gone already */ } at.set(e.pointerId, [e.clientX, e.clientY]); set(); });
      z.addEventListener('pointermove', (e) => { if (at.has(e.pointerId)) { at.set(e.pointerId, [e.clientX, e.clientY]); set(); } }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) z.addEventListener(n, (e) => { if (at.delete(e.pointerId)) set(); }); }
    for (const [q, v] of [['#shiftUp', 1], ['#shiftDown', -1]]) root.querySelector(q).addEventListener('pointerdown', (e) => { e.preventDefault(); this.shift = v; });
    { const b = root.querySelector('#backBtn'), set = (on) => { this.touch.back = on; b?.classList.toggle('on', on); }; b?.addEventListener('pointerdown', (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* gone already */ } set(true); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b?.addEventListener(n, () => set(false)); }
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  // Listen to the phone's sensor. use: 'off', 'bike' (motorcycles only) or 'all'. An iPhone asks its owner first, and only while something is being tapped.
  sense(use, feel = 'normal') {
    const t = this.tilt; t.use = use; t.full = TILTS[feel] ?? TILTS.normal; if (use === 'off') { if (t.hear) removeEventListener('deviceorientation', t.hear); t.hear = null; t.at = -1e9; return; }
    globalThis.DeviceOrientationEvent?.requestPermission?.().catch(() => {}); if (t.hear) return;
    t.hear = (e) => { if (e.beta === null || e.gamma === null || e.beta === undefined) return; t.deg = tiltOf(e.beta, e.gamma, screen.orientation?.angle ?? globalThis.orientation ?? 0); t.at = performance.now(); }; addEventListener('deviceorientation', t.hear);
  }
  wantsTilt(bike) { return this.tilt.use === 'all' || this.tilt.use === 'bike' && bike; }
  // car: the one being driven. How lively it is decides how careful the sticks are.
  poll(dt, out, speed, bike = false, car = null) {
    const s = this.held('right') - this.held('left'), T = this.touch, ease = (v, to, up, down) => v + clamp(to - v, -down * dt, up * dt);
    const st0 = this.touch.steer; let st, th = this.held('throttle'), br = this.held('brake'), hb = this.held('handbrake'), analog = false;
    // keys are on or off, so the wheel takes a moment to turn, longer at speed (not on a motorcycle, which takes its own time to lean over)
    const back = s && Math.sign(s) === -Math.sign(this.steer), far = Math.abs(this.steer) > KEY.knee, rate = back || !s ? KEY.back : (far ? KEY.slow : KEY.quick) * (bike ? 1 : 1 - Math.min(.45, speed * .006)); this.steer = ease(this.steer, s, rate, rate); if (s) this.keyed = true; else if (Math.abs(st0) > .02) this.keyed = false; st = this.steer;
    if (T.steer || T.gas || T.brake) { if (T.steer) { st = Math.sign(T.steer) * Math.abs(T.steer) ** 1.5; } th = Math.max(th, T.gas); br = Math.max(br, T.brake); }
    // the phone itself steers, as long as its sensor reports (without one the thumb does)
    const t = this.tilt; t.on = this.wantsTilt(bike) && performance.now() - t.at < 1000;
    if (t.on) { t.v += (tiltSteer(t.deg, t.full, bike ? 1.15 : 1.5) - t.v) * Math.min(1, dt * 30); if (!s && Math.abs(this.steer) < .02) st = t.v; } else t.v = 0;
    const p = this.mine(); let pt = 0, pb = 0;
    if (p) {
      const { dead: d } = this.feel, turns = [...p.binds.left, ...p.binds.right].filter((c) => c?.[0] === 'a').map((c) => parseInt(c.slice(1), 10));
      // one stick for steering and pedals: a thumb pushing it sideways also slips up or down a little, and that is not meant as throttle or brake
      // (more so for the brake: steering with the throttle open is usual). A stick runs in a circle, so pushed to the side it has less way up: that is full then
      const slip = (c, v, part, least) => { const i = parseInt(c.slice(1), 10) ^ 1; if (!turns.includes(i)) return v; const x = Math.min(1, Math.abs(p.pad.axes[i] ?? 0)), from = x * part, full = Math.max(least, Math.sqrt(1 - x * x)); return clamp((v - from) / (full - from), 0, 1); };
      const half = (id) => Math.max(...p.binds[id].map((c) => { let v = padValue(p.pad, c); if (c?.[0] === 'a' && !c.includes('r') && (id === 'throttle' || id === 'brake')) v = id === 'brake' ? slip(c, v, .5, .8) : slip(c, v, .25, .6); return c?.[0] === 'a' && !c.includes('r') ? clamp((v - d) / (.96 - d), 0, 1) : v; })), live = bike ? 1 : car?.lively() ?? 1;      // many sticks do not quite reach the end
      const digital = (id) => { let on = false; for (const c of p.binds[id]) { const v = padValue(p.pad, c); if (v > .02 && v < .98) this.analog[c] = true; if (v > .5 && c && c[0] !== 'a' && !this.analog[c]) on = true; } return on; };
      // sticks and triggers go straight through; a button is on or off, so it presses the pedal or turns the wheel over a moment
      const dl = digital('left'), dr = digital('right'), side = (dr ? 1 : 0) - (dl ? 1 : 0); this.turn = ease(this.turn, side, side ? 4.4 - Math.min(2, speed * .026) : 6, side ? 4.4 - Math.min(2, speed * .026) : 6);
      const a = dl || dr ? 0 : half('right') - half('left'), way = dl || dr || Math.abs(this.turn) > .02 ? this.turn : Math.sign(a) * soft(Math.abs(a), this.feel.curve, live); if (Math.abs(way) > .001) st = way;
      const gv = half('throttle'), bv = half('brake'), how = this.feel.gas, stick = p.binds.throttle.some((c) => c?.[0] === 'a' && padValue(p.pad, c) > d);
      // a stick has a third of a trigger's way: it is softened fully, a trigger half as much, and a quick flick takes a moment to arrive
      this.gas = digital('throttle') ? ease(this.gas, gv, 7, 12) : ease(this.gas, soft(gv, stick ? how : 1 + (how - 1) * .5), stick && how > 1 ? 9 / how : 1e3, 1e3); this.stop = digital('brake') ? ease(this.stop, bv, 5.5, 14) : bv; pt = this.gas; pb = this.stop; hb = Math.max(hb, half('handbrake') > .5 ? 1 : 0);
      if (this.enabled) for (const id of ['up', 'down', 'camera', 'line', 'reset', 'sound', 'pause', 'pilot', 'pit', 'turbo', 'fast', 'shot']) if (this.edge(p, id)) { if (id === 'up') this.shift = 1; else if (id === 'down') this.shift = -1; else (this.actions[`pad:${id}`] ?? this.actions[id])?.(); }
    }
    this.back = !!(this.enabled && (this.held('back') || T.back || p?.binds.back?.some((c) => padValue(p.pad, c) > .5)));      // looking back, for as long as it is held
    this.throttle = ease(this.throttle, th, 7, 12); this.brake = ease(this.brake, br, 5.5, 14); if (t.on || Math.abs(st - this.steer) > .02) this.keyed = false; Object.assign(out, { keyed: !!this.keyed, pad: !!p && !this.keyed && !t.on && !T.steer, steer: st, throttle: Math.max(this.throttle, pt), brake: Math.max(this.brake, pb), handbrake: hb }); if (this.shift) { out.gear = this.shift; this.shift = 0; }
  }
  // The controller this player drives with.
  mine() { if (this.use === 'last') return this.readPad(); const g = this.use === false ? null : connected()[this.use]; if (!g) { this.pad = null; return null; } if (this.padOn !== g.index) { this.padOn = g.index; this.down = {}; } this.pad = g; const kind = padKind(g.id); return { pad: g, kind, binds: this.pads[kind] ?? (this.pads[kind] = standardPad(kind)) }; }
  // The controller in use: the one touched last. Returns { pad, kind, binds }.
  readPad() {
    const all = connected(); if (!all.length) { this.pad = null; this.padOn = null; return null; }
    let g = all.find((p) => p.index === this.padOn); for (const p of all) if (p !== g && p.buttons.some((b) => b.pressed)) { g = p; break; }
    // a stick being moved counts as well, unless the controller in use has just been moved itself (a value that only stands still somewhere is no movement)
    const now = performance.now(); for (const p of all) { const m = (this.moved[p.index] ??= { a: [...p.axes], at: -1e9 }); if (p.axes.some((v, i) => Math.abs(v - (m.a[i] ?? 0)) > .3)) { m.a = [...p.axes]; m.at = now; if (g && p !== g && now - (this.moved[g.index]?.at ?? -1e9) > 700 && !g.buttons.some((b) => b.pressed)) g = p; } }
    g ??= all[0]; if (this.padOn !== g.index) { this.padOn = g.index; this.down = {}; }
    this.pad = g; const kind = padKind(g.id), binds = this.pads[kind] ?? (this.pads[kind] = standardPad(kind)); return (this.now = { pad: g, kind, binds });
  }
  edge(p, id) { const on = p.binds[id].some((c) => padValue(p.pad, c) > .5), was = this.down[id]; this.down[id] = on; return on && was === false; }
  setPad(kind, saved) { const std = standardPad(kind); saved = renewPad(saved, std); if (saved && !saved.pit && Object.values(saved).some((l) => l?.includes?.('b10'))) std.pit = [null, null]; if (saved && !saved.back) { const used = Object.values(saved).flat(); std.back = [['b7', 'b11'].find((c) => !used.includes(c)) ?? null, null]; } if (saved && !saved.turbo && [...Object.values(saved), std.back].some((l) => l?.includes?.('b11'))) std.turbo = [null, null]; if (saved && !saved.shot && Object.values(saved).some((l) => l?.includes?.('b17'))) std.shot = [null, null]; this.pads[kind] = Object.fromEntries(Object.keys(std).map((id) => [id, [0, 1].map((k) => { const v = saved?.[id]?.[k]; return v === null || (typeof v === 'string' && /^(b\d+|a\d+[+-](r-?1)?|h\d+[udlr])$/.test(v)) ? v : std[id][k]; })])); }
  // The second player's controls and feel stand on the first one's (Object.create): what was never changed follows those, a change is made in a copy.
  assignPad(kind, id, slot, code) { if (!Object.hasOwn(this.pads, kind)) this.pads[kind] = structuredClone(this.pads[kind]); const B = this.pads[kind]; let had = null; if (code) for (const q in B) if (B[q].includes(code)) { had = q; B[q] = B[q].map((c) => (c === code ? null : c)); } B[id][slot] = code; this.down = {}; return had === id ? null : had; }
  // Waits for the next button or stick movement: call it every frame, it answers with a binding or null.
  listen(p = this.readPad()) {
    if (!p) { this.base = null; return null; } const g = p.pad; if (!this.base || this.base.i !== g.index) { this.base = { i: g.index, a: [...g.axes], b: g.buttons.map((b) => b.pressed || b.value > .4) }; return null; }
    for (let i = 0; i < g.buttons.length; i++) { const on = g.buttons[i].pressed || g.buttons[i].value > .5; if (on && !this.base.b[i]) return `b${i}`; if (!on) this.base.b[i] = false; }
    for (let i = 0; i < g.axes.length; i++) { const v = g.axes[i], r0 = this.base.a[i]; if (Math.abs(r0) > 1.05) { for (const d of ['u', 'd', 'l', 'r']) if (hatHas(v, d)) return `h${i}${d}`; continue; } const rest = Math.abs(r0) > .8 ? Math.sign(r0) : 0; if (Math.abs(v - r0) > .6 && Math.abs(v) <= 1.05) return `a${i}${v > r0 ? '+' : '-'}${rest ? 'r' + rest : ''}`; }
    return null;
  }
  // Menus with a controller: which way, confirm, back or start was just pressed. A held direction repeats.
  menu(now) {
    const p = this.readPad(); if (!p) return null; const g = p.pad, b = (i) => g.buttons[i]?.pressed, ax = g.axes, n = p.kind === 'nintendo', hat = (d) => ax.length > 9 && hatHas(ax[9], d) && g.mapping !== 'standard';
    const dir = b(12) || ax[1] < -.6 || hat('u') ? 'up' : b(13) || ax[1] > .6 || hat('d') ? 'down' : b(14) || ax[0] < -.6 || hat('l') ? 'left' : b(15) || ax[0] > .6 || hat('r') ? 'right' : null, N = this.nav; let out = null;
    if (dir !== N.dir) { N.dir = dir; N.at = now + 420; out = dir; } else if (dir && now > N.at) { N.at = now + 130; out = dir; }
    const press = { ok: b(n ? 1 : 0), back: b(n ? 0 : 1), start: b(9) }; for (const k in press) { if (press[k] && N[k] === false) out = k; N[k] = !!press[k]; } return out;
  }
  calm() { Object.assign(this.nav, { ok: true, back: true, start: true }); this.down = {}; }      // buttons still held from the last screen do not count
  release() { this.keys.clear(); this.back = false; this.steer = this.throttle = this.brake = this.gas = this.stop = this.turn = 0; this.down = {}; Object.assign(this.touch, { steer: 0, gas: 0, brake: 0, back: false }); }
  rumble(v, ms = 120) { if (this.feel.rumble) this.pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, v), weakMagnitude: Math.min(1, v * .6) }).catch(() => {}); if (document.body.classList.contains('touch')) navigator.vibrate?.(Math.min(60, 15 + v * 50)); }
}
