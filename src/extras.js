// The short way into the game and the reasons to come back, as far as the screen is concerned: quick race, driving lesson, today's
// challenge, medals, the car collection. The rules are in goals.js, the lesson in lesson.js. All of it stays in this browser.
import { LEVELS, likeLevel, settle, quick, daily, today, dayKey, streak, MEDALS, medalOf, nextMedal, tally, stars, spare, owned, locked, isStarter } from './goals.js';
import { CLASSES, MODELS, modelsOf } from './cars.js';
import { Lesson } from './lesson.js';
import { L, T, dec, low, getLang } from './i18n.js';

const $ = (id) => document.getElementById(id);
// A slider of the menu with a few stops: where it stands, its name, what that means, the word under it that lights up, and what each word says under the mouse.
export function dial(box, at, name, tip, word, about) {
  const i = box.querySelector('input'); i.value = at; i.style.setProperty('--n', +i.max || 1); i.setAttribute('aria-valuetext', name); box.querySelector('b').textContent = name; box.querySelector('small').textContent = tip;
  for (const s of box.querySelectorAll('.stops span')) { s.classList.toggle('on', s.dataset.v === word); s.title = L(about(s.dataset.v)); }
}
// g: what main.js lends: S, store, sheet, start, lend, shut, refresh (menu and cars drawn anew), circuits, recKey, records, fmt, esc, ghostPut, busy, wide, G, controls, WEATHER, LIGHTS
export function extras(g) {
  const { S, store, sheet, fmt, esc } = g, all = () => g.circuits(), track = (id) => all().find((c) => c.id === id), nameAt = (id) => L(track(id)?.name ?? id);
  let now = null, won = [], day = null;                   // now: { kind: 'quick' | 'day' | 'lesson' }
  const medals = () => store.get('medals', {}), days = () => store.get('days', {}), garage = () => ({ on: false, at: 0, open: [], ...store.get('garage', {}) }), shut = (id) => locked(garage(), id);
  const challenge = () => { const d = today(); if (day?.date !== d) day = daily(d, all()); return day; };
  const dayName = (d) => (/^\d{4}-\d\d-\d\d$/.test(d) ? new Date(`${d}T12:00`).toLocaleDateString(getLang() === 'de' ? 'de-DE' : 'en-GB', { dateStyle: 'medium' }) : '');
  const dot = (m) => (m ? `<i class="medal" style="--m:${MEDALS[m].c}" role="img" aria-label="${L(MEDALS[m].name)}"></i>` : '');

  // ---- the menu
  function buttons() {
    $('quickBtn').onclick = () => go('quick'); $('dayBtn').onclick = daySheet; $('lessonBtn').onclick = () => go('lesson'); $('goalsBtn').onclick = goalsSheet;
    const ease = (k) => { settle(S); Object.assign(S, LEVELS[k].set, { aids2: LEVELS[k].set.aids }); g.menuShow(); }, box = $('ease');
    box.querySelector('input').oninput = (e) => ease(Object.keys(LEVELS)[+e.target.value]); for (const b of box.querySelectorAll('.stops span')) b.onclick = () => ease(b.dataset.v);
    $('moreBtn').onclick = () => { S.more = !S.more; g.menuShow(); };
    for (const k of Object.keys(localStorage)) if (k.startsWith('gbrg.ghost.day.') && k.slice(15) < today(new Date(Date.now() - 4 * 864e5))) localStorage.removeItem(k);
  }
  function show() {
    const l = likeLevel(S), G0 = garage(), d = days()[today()], own = medals(); const nm = L({ easy: 'Easy', medium: 'Medium', hard: 'Difficult' }[l.k]); dial($('ease'), Object.keys(LEVELS).indexOf(l.k), l.own ? `${nm}, ${L('adjusted')}` : nm, l.own ? T('Close to {m}, but changed by hand. Tap {m} to set it exactly.', { m: nm }) : L(LEVELS[l.k].tip), l.k, (k) => LEVELS[k].tip); $('setup').classList.toggle('few', !S.more); $('moreBtn').textContent = L(S.more ? 'Fewer settings' : 'All settings'); $('dayBtn').classList.toggle('done', !!d);
    for (const b of $('circuits').children) { const m = own[b.dataset.v]?.m ?? 0; if (+(b.dataset.m ?? 0) !== m) { b.dataset.m = m; b.querySelector('.medal')?.remove(); if (m) b.insertAdjacentHTML('beforeend', dot(m)); } }
    for (const b of $('cars').children) b.classList.toggle('shut', locked(G0, b.dataset.v));
    $('ghost').value = S.ghost; if (!$('ghost').value) $('ghost').value = 'on';
  }
  // more about the chosen track: the medal won there, by whichever car and settings, with its lap; apart from it the time that the next one needs with
  // this car and these settings
  function facts() {
    const own = medals()[S.track], ideal = store.get('aims', {})[g.recKey()], next = nextMedal(g.records()[g.recKey()], ideal), out = [];
    if (own?.m) out.push([[L('Your medal'), [MODELS[own.car]?.name, dayName(own.d)].filter(Boolean).join(', ')].filter(Boolean).map(esc).join(': '), `${dot(own.m)}${own.t > 0 ? fmt(own.t) : L(MEDALS[own.m].name)}`]);
    if (next) out.push([esc(T('Target for {m}', { m: low(L(MEDALS[next.m].name)) })), fmt(next.t).slice(0, -2)]);
    return out;
  }

  // ---- into a session of its own kind; g.lend keeps the player's settings and gives them back at the menu
  function go(kind) {
    now = { kind }; const last = S.track;
    if (kind === 'quick') g.lend(quick(all(), { last: store.get('lastQuick', last), may: (m) => !shut(m.id) && !m.bike }));
    if (kind === 'day') { const { track, car, weather, light } = challenge(); g.lend({ track, car, weather, light, mode: 'trial', handling: 'arcade', model: 'axles', laws: {}, speed: 'equal', players: 1, damage: 'off', drift: 'off', turf: 'mid' }); }
    if (kind === 'lesson') g.lend({ track: 'track07', car: 'gt01', mode: 'free', players: 1, handling: 'arcade', model: 'axles', laws: {}, aids: 2, gears: 'auto', line: true, damage: 'off', drift: 'off', light: 'day', weather: 'dry', speed: 'equal', arrows: 'off' });
    if (kind === 'quick') store.set('lastQuick', S.track); $('overlay').hidden = true; g.wide(); g.start({ week: null });
  }
  function leave() { now = null; won = []; $('lesson') && ($('lesson').hidden = true); }

  // ---- while driving
  function begin() {
    const { race, views } = g.G(), dry = S.weather !== 'change'; won = []; const V = $('hud').querySelector('.view'); V.classList.toggle('teach', now?.kind === 'lesson'); $('lesson').hidden = now?.kind !== 'lesson';
    for (const v of views) { const spec = v.e.car.spec; const fair = dry && !g.lawNow(v.car); v.ideal = fair ? race.speeds(race.track, spec, 1).time : 0; if (!fair || g.demo) continue;      // no medals under laws of one's own (laws.js)
      const k = g.recKey(v.car); if (S.mode !== 'free') { const a = store.get('aims', {}); a[k] = v.ideal; store.set('aims', a); } const r = g.records()[k]; if (r) medal(v, r); }
    won = []; if (now?.kind === 'lesson') { now.lesson = new Lesson(); now.way = views[0].e.car.s; $('lSkip').onclick = () => { now?.lesson?.skip(); $('lSkip').blur(); }; words(); }
    if (now?.kind === 'day' && !g.G().track.open) views[0].flash(`${L("Today's challenge")}: ${MODELS[S.car].name}`, 2.6);
  }
  function medal(v, t) { const m = medalOf(t, v.ideal), l = medals(); if (m <= (l[S.track]?.m ?? 0)) return 0; l[S.track] = { m, t, car: v.car, d: today() }; store.set('medals', l); won.push(m); return m; }
  // a lap or a stage that counts: answers with what to add to the message
  function lap(v, ev) {
    if (!ev.valid || ev.auto || g.demo) return ''; const m = medal(v, ev.time); let add = m ? ` · ${L(MEDALS[m].name)}` : '';
    if (now?.kind === 'day' && !ev.seat) { const l = days(), c = challenge(); if (!(ev.time >= (l[c.date]?.t ?? Infinity))) { const first = !l[c.date]; l[c.date] = { t: ev.time, m: medalOf(ev.time, v.ideal) }; store.set('days', l); if (ev.ghost) g.ghostPut(c.key, ev.ghost); if (first) add += ` · ${T('Day {n}', { n: streak(l) })}`; } }
    return add;
  }
  // the times to beat, under the laps driven
  function aim(v, best) { const n = nextMedal(best, v.ideal); return n ? `<li class="aim">${dot(n.m)}<i></i><span>${fmt(n.t).slice(0, -1)}</span></li>` : ''; }
  // for the sheet after a race
  const note = () => (won.length ? `<p class="hint">${dot(Math.max(...won))} ${esc(T('{m} medal for {t}.', { m: L(MEDALS[Math.max(...won)].name), t: nameAt(S.track) }))}</p>` : '');
  const again = () => (now?.kind === 'quick' ? [['Another track', () => go('quick')]] : []);

  function words() { const q = now.lesson, s = q.step, c = g.controls(); $('lTitle').textContent = L(s.title); $('lStep').textContent = T('{n} of {m}', { n: q.k + 1, m: q.count }); $('lText').textContent = T(s.text, c); }
  function tick(dt) {
    const q = now?.lesson; if (!q || q.over) return; const { track: t, views: [v] } = g.G(), c = v.e.car, ds = Math.abs(c.u) * dt, w = { speed: Math.hypot(c.u, c.v), off: c.off, half: t.hw, side: c.surf > 1, ds, bend: Math.abs(t.kap[c.i]) > 1 / 170 }, r = q.update(dt, w);
    $('lBar').style.setProperty('--v', q.part(w).toFixed(3)); if (r === 'pass') { $('lesson').classList.add('ok'); g.beep(); } if (r === 'next') { $('lesson').classList.remove('ok'); words(); }
    if (r === 'over') { $('lesson').classList.remove('ok'); $('lesson').hidden = true; store.set('taught', true); g.end(); sheet('Well done', `<p>${L('That is all it takes. The rest is practice: later on the brakes, earlier on the throttle.')}</p>`, [['Quick race', () => go('quick')], ['Drive on', g.carry], ['Back to the menu', g.toMenu]]); }
  }
  const event = (name) => now?.lesson?.event(name);

  // ---- sheets
  function daySheet() {
    const c = challenge(), l = days(), own = l[c.date], n = streak(l);
    sheet("Today's challenge", `<div class="goals"><p><small>${L('Track')}</small><b>${esc(nameAt(c.track))}</b></p><p><small>${L(MODELS[c.car].bike ? 'Motorcycle' : 'Car')}</small><b>${esc(L(MODELS[c.car].name))}</b></p><p><small>${L('Your time')}</small><b>${own ? `${dot(own.m)} ${fmt(own.t)}` : L('None yet')}</b></p><p><small>${L('Days in a row')}</small><b>${n}</b></p></div>
      <p class="hint">${esc(`${L(g.LIGHTS[c.light])}, ${L(g.WEATHER[c.weather])}. ${L('Against the clock, as often as you like. The same for everyone, with a new one every day.')}`)}</p>`, [['Drive', () => go('day')], ['Back', g.shut]]);
  }
  function goalsSheet() {
    const M = medals(), n = tally(M), D = days(), G0 = garage(), total = all().length;
    sheet('Medals and cars', `<div class="goals">${[3, 2, 1].map((m) => `<p><small>${dot(m)} ${L(MEDALS[m].name)}</small><b>${n[m]}</b></p>`).join('')}<p><small>${L('Tracks with a medal')}</small><b>${n[1] + n[2] + n[3]}/${total}</b></p></div>
      <p class="hint">${L('Every track has a medal for a good lap, with any car. The time it takes is worked out for each car, so a slow one can win gold too. It counts in races, qualifying and time trial, not on autopilot.')}</p>
      <h3>${L('Car collection')}</h3><div class="seg tabs" role="radiogroup" aria-label="${L('Car collection')}"><button role="radio" aria-checked="${!G0.on}">${L('All cars open')}</button><button role="radio" aria-checked="${G0.on}">${L('Earn them')}</button></div>
      ${G0.on ? `<div class="goals"><p><small>${L('Your cars')}</small><b>${owned(G0)}/${Object.keys(MODELS).length}</b></p><p><small>${L('Stars to spend')}</small><b>${spare(G0, M, D)}</b></p></div>` : ''}<p class="hint">${L(G0.on ? 'Two cars in each class are yours. Each further one costs a star: choose it in the menu. Bronze brings one star, silver two, gold three, and each daily challenge one.' : 'If you like, start with two cars in each class and unlock the others with your medals. You can switch back at any time.')}</p>`, [['Done', g.shut]]);
    const [a, b] = $('oBody').querySelector('.tabs').children, set = (on) => { store.set('garage', { ...garage(), on, at: Date.now() }); if (on && shut(S.car)) g.pick(modelsOf(MODELS[S.car].cls).find((m) => !shut(m.id)).id); show(); goalsSheet(); }; a.onclick = () => set(false); b.onclick = () => set(true);
  }
  // a car that is not yet in the collection has been chosen: true when the choice has to wait
  function ask(id) {
    if (!shut(id)) return false; const G0 = garage(), n = spare(G0, medals(), days()), name = esc(MODELS[id].name);
    sheet(n ? 'Unlock this car?' : 'Not yet yours', `<p>${n ? T('{car} costs one star. You have {n}.', { car: name, n }) : T('{car} costs one star, and you have none left. Win medals on the tracks or drive the challenge of the day.', { car: name })}</p>`, n ? [['Unlock', () => { store.set('garage', { ...garage(), open: [...garage().open, id] }); g.shut(); g.pick(id); }], ['Not now', g.shut]] : [['OK', g.shut], ["Today's challenge", daySheet]]); return true;
  }
  return { buttons, show, facts, begin, lap, aim, note, again, tick, event, leave, ask, shut, daySheet, get now() { return now; }, plain: () => (now = null), isStarter };
}
