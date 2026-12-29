// The championship on the screen: the list of those begun, a new one, the table, and the way from one race to the next.
// The rules are in season.js. While one is driven its settings stand in S; the menu's own wait in `kept` and come back after it.
import { TEAMS, MODELS, CLASSES, WORKS, modelsOf, worksColours } from './cars.js';
import { modelled } from './prefs.js'; import { SERIES, seriesOf, begin, over, nextTrack, weatherOf, lightOf, form, score, skip, undo, pointsFor, standings, sound } from './season.js';
import { GROUPS, groupOf } from './tracks.js';
import { WEATHER } from './weather.js';
import { PITS, setKind } from './pits.js';
import { L, T, low } from './i18n.js';
import { SHARES, NAMES, PLANS, lapsOf, part, whole } from './weekend.js';
export const WEEKENDS = [['off', 'Race only'], ['quali', 'Qualifying'], ['knock', 'Q1, Q2, Q3'], ['full', 'Practice + Q1, Q2, Q3']], LENGTHS = [['full', 'Real distance'], ['half', 'Half distance'], ['quarter', 'Quarter distance']];
const LIGHTS = { day: 'Day', evening: 'Evening', night: 'Night' };
export const HELD = ['track', 'car', 'team', 'mode', 'laps', 'weekend', 'level', 'light', 'weather', 'players', 'car2', 'team2', 'handling', 'model', 'ride', 'speed', 'pits', 'wear'];
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export function championship({ S, store, sheet, start, circuits, close, room, wide, held }) {
  const $ = (id) => document.getElementById(id), map = () => circuits(), track = (id) => map().find((c) => c.id === id), nameAt = (id) => L(track(id)?.name ?? id);
  let list = null, on = null, kept = null, scored = false, draft = null;
  const all = () => (list ??= sound(store.get('seasons', []), map().map((c) => c.id), MODELS)), keep = () => store.set('seasons', all());
  const words = (s) => (over(s) ? L('Finished') : T('Race {n} of {m}: {t}', { n: s.rounds.length + 1, m: s.tracks.length, t: nameAt(nextTrack(s)) })), who = (s, w) => (w[0] === 't' ? L(TEAMS[+w.slice(1)].driver) : s.players > 1 ? T('Player {n}', { n: +w[1] + 1 }) : L('You')), teamOf = (s, w) => (w[0] === 't' ? +w.slice(1) : w === 'p1' ? +s.team2 : +s.team);
  const paint = (s, w) => { const t = teamOf(s, w); return (t === WORKS ? MODELS[w === 'p1' ? s.car2 : s.car].works.c : TEAMS[t].c)[0]; };
  // ---- the way into a race and out of it
  // again: the same race once more from the same grid; else the weekend goes on where it was left
  function drive(s, again = false) {
    const k = s.rounds.length; kept ??= Object.fromEntries(HELD.map((q) => [q, S[q]])); on = s; scored = false;
    Object.assign(S, { track: nextTrack(s), car: s.car, team: s.team, mode: 'race', laps: !SHARES[s.laps] && track(nextTrack(s)).length > 40000 ? 1 : s.laps, weekend: PLANS[s.weekend] ? s.weekend : 'off', level: s.level, light: lightOf(s, k), weather: weatherOf(s, k), players: s.players, car2: s.car2, team2: s.team2, handling: modelled(s).handling, model: modelled(s).model, speed: s.speed, ...setKind(s.pits) }); worksColours(S.car); wide(); return start(again ? {} : { week: s.week ?? null, held: s.held ?? null });
  }
  function leave() { if (kept) Object.assign(S, kept); kept = on = null; scored = false; worksColours(S.car); }
  // the weekend and a race stopped midway stay with the championship
  function hold(week, snap) { if (!on || scored) return; on.week = week; on.held = snap; on.saved = Date.now(); keep(); }
  const going = (s) => (s.held?.v === 1 ? held({ snap: s.held }) : whole(s.week) && s.week.at > 0 ? held({ week: s.week }) : '');
  // ---- after the flag: called again when the player comes back from the replay
  function finished(table) { if (on && !scored) { scored = true; score(on, table); on.week = on.held = null; keep(); } }
  const buttons = () => { const s = on; return [['Standings', () => standing(s)], ['Race again', () => { undo(s); keep(); drive(s, true); }]]; };
  function gained(s = on) { const r = s.rounds.at(-1), T0 = standings(s); return `<p class="hint">${Array.from({ length: s.players }, (_, k) => { const w = `p${k}`, q = T0.find((e) => e.who === w); return esc(T('{who}: {n} points, now {p} with {all}.', { who: who(s, w), n: pointsFor(r, w), p: `P${q.pos}`, all: q.points })); }).join(' ')}</p>`; }
  // ---- sheets
  function standing(s) {
    const T0 = standings(s), done = over(s), k = s.rounds.length, champ = done && T0[0].who[0] === 'p', small = s.players > 1 && !room(), sky = done ? '' : `${L(LIGHTS[lightOf(s, k)])}, ${low(L(WEATHER[weatherOf(s, k)]))}`;
    const line = done ? (champ ? s.players > 1 ? T('Player {n} is champion.', { n: +T0[0].who[1] + 1 }) : L('You are champion.') : T('{who} is champion.', { who: who(s, T0[0].who) })) : `${words(s)}. ${sky}.`;
    sheet(s.name, `<p class="hint">${esc(line)}${small ? ` ${esc(L('Two players need a bigger screen.'))}` : ''}</p>${k ? `<table class="points"><tr><th></th><th>Driver</th><th>Wins</th><th>Points</th></tr>${T0.map((q) => `<tr class="${q.who[0] === 'p' ? 'me' : ''}"><td>${q.pos}</td><td><i style="background:${paint(s, q.who)}"></i>${esc(who(s, q.who))}, ${esc(L(TEAMS[teamOf(s, q.who)].name))}</td><td>${q.wins || '–'}</td><td>${q.points}</td></tr>`).join('')}</table>` : ''}
      <ol class="rounds">${s.tracks.map((t, i) => { const r = s.rounds[i], p = r ? Array.from({ length: s.players }, (_, j) => { const at = r.order.findIndex((e) => e.who === `p${j}`); return at < 0 || r.order[at].out ? '–' : `P${at + 1}`; }).join(' / ') : ''; return `<li class="${i === k ? 'next' : r ? 'done' : ''}"><span>${esc(nameAt(t))}</span><b>${p}</b></li>`; }).join('')}</ol>`,
    [...(done || small ? [] : [[going(s) ? T('Go on: {at}', { at: going(s) }) : T('Drive {t}', { t: nameAt(nextTrack(s)) }), () => drive(s)], ...(going(s) ? [['From the beginning', () => { s.week = s.held = null; keep(); drive(s); }]] : [])]), ['Back to the menu', close], ...(done ? [] : [['Leave this race out', () => sure('Leave this race out?', T('{t} is raced without you: no points for you, points for the others.', { t: nameAt(nextTrack(s)) }), 'Leave it out', () => { s.week = s.held = null; skip(s); keep(); standing(s); }, () => standing(s))]]), ['All championships', overview]]);
  }
  function sure(title, text, yes, f, back) { sheet(title, `<p>${esc(text)}</p>`, [['No', back], [yes, f]]); }
  function overview() {
    if (!all().length) return create();
    sheet('Championship', `<div class="seasons">${[...all()].sort((a, b) => b.saved - a.saved).map((s) => { const T0 = standings(s), q = T0.find((e) => e.who === 'p0'); return `<button data-id="${esc(s.id)}"><b>${esc(s.name)}</b><span>${esc(words(s))}${going(s) ? `, ${esc(going(s))}` : ''}</span><small>${esc(MODELS[s.car].name)}${s.rounds.length ? `, ${esc(T('P{p}, {n} points', { p: q.pos, n: q.points }))}` : ''}</small></button><button class="pill" data-del="${esc(s.id)}" aria-label="${esc(T('Remove {t}', { t: s.name }))}">${esc(L('Remove'))}</button>`; }).join('')}</div>`, [['New championship', create], ['Back to the menu', close]]);
    for (const b of $('oBody').querySelectorAll('[data-id]')) b.onclick = () => standing(all().find((s) => s.id === b.dataset.id)); for (const b of $('oBody').querySelectorAll('[data-del]')) b.onclick = () => { const s = all().find((q) => q.id === b.dataset.del); sure('Remove it?', T('{t} and its results are gone for good.', { t: s.name }), 'Remove', () => { list = all().filter((q) => q !== s); keep(); if (on === s) on = null; list.length ? overview() : close(); }, overview); };
  }
  function create() {
    const ids = map().map((c) => c.id), D = (draft ??= { series: 'world', car: 'formula03', laps: 3, weekend: 'off', pits: 'worn', level: S.level === 'none' ? 'pro' : S.level, weather: 'mixed', light: 'real', own: [] }), ser = seriesOf(D.series), T1 = (ser?.tracks ?? D.own).filter((t) => ids.includes(t)), two = S.players === 2 && room();
    const pick = (id, label, v, l) => `<label>${label}<select id="${id}">${l.map(([k, t]) => `<option value="${k}"${String(k) === String(v) ? ' selected' : ''}>${esc(L(t))}</option>`).join('')}</select></label>`, cars = Object.values(CLASSES).sort((a, b) => (b.id === ser?.cls) - (a.id === ser?.cls)).map((c) => `<optgroup label="${esc(L(c.name))}">${modelsOf(c.id).map((m) => `<option value="${m.id}"${m.id === D.car ? ' selected' : ''}>${esc(L(m.name))}</option>`).join('')}</optgroup>`).join(''), km = T1.reduce((a, t) => a + track(t).length * (!SHARES[D.laps] && track(t).length > 40000 ? 1 : lapsOf(D.laps, track(t), MODELS[D.car].cls)), 0) / 1000;
    sheet('New championship', `<div class="feel two">${pick('nSer', 'Races', D.series, [...SERIES.map((s) => [s.id, s.name]), ['own', 'My own choice']])}<label>Car<select id="nCar">${cars}</select></label>${pick('nLaps', 'Laps per race', D.laps, [...[1, 2, 3, 5, 10, 20].map((n) => [n, n]), ...LENGTHS])}${pick('nWeek', 'Weekend', D.weekend, WEEKENDS)}${pick('nPits', 'Wear and fuel', D.pits, Object.entries(PITS))}${pick('nLevel', 'Rivals', D.level, [['club', 'Club'], ['pro', 'Pro'], ['ace', 'Ace']])}${pick('nSky', 'Weather', D.weather, [['mixed', 'Different every time'], ...Object.entries(WEATHER)])}${pick('nLight', 'Light', D.light, [['real', 'As on the calendar'], ...Object.entries(LIGHTS)])}</div>
      <p class="hint" role="status">${esc(T1.length ? T('{n} races, {km} km in all. Saved after every race.', { n: T1.length, km: Math.round(km) }) : L('Choose the tracks in the order they are to be raced.'))} ${esc(two ? L('For two players, as set in the menu.') : '')}</p>${ser ? `<ol class="rounds">${T1.map((t) => `<li><span>${esc(nameAt(t))}</span></li>`).join('')}</ol>` : GROUPS.filter(([g]) => map().some((c) => groupOf(c) === g)).map(([g, n]) => `<p class="cap">${esc(L(n))}</p><div class="picks">${map().filter((c) => groupOf(c) === g).map((c) => { const at = D.own.indexOf(c.id); return `<button data-t="${c.id}" aria-pressed="${at >= 0}">${at >= 0 ? `<b>${at + 1}</b>` : ''}${esc(L(c.name))}</button>`; }).join('')}</div>`).join('')}`,
    [['Begin', () => { if (!T1.length) return; const s = begin({ series: D.series, name: named(ser ? L(ser.name) : L('My championship')), tracks: T1, car: D.car, team: S.team, laps: D.laps, weekend: D.weekend, pits: D.pits, level: D.level, weather: D.weather, light: D.light, players: two ? 2 : 1, car2: two && MODELS[S.car2]?.cls === MODELS[D.car].cls ? S.car2 : (modelsOf(MODELS[D.car].cls).find((m) => m.id !== D.car) ?? MODELS[D.car]).id, team2: +S.team2 === S.team || +S.team2 === WORKS ? (S.team === 1 ? 2 : 1) : +S.team2, handling: S.handling, model: S.model, ride: S.ride, speed: S.speed }); all().push(s); keep(); draft = null; standing(s); }], ['Back', () => { draft = null; all().length ? overview() : close(); }]]);
    $('oBtns').firstChild.disabled = !T1.length; const body = $('oBody'), again = (f, id) => { const y = body.scrollTop; f(); create(); body.scrollTop = y; $(id)?.focus(); };
    $('nSer').onchange = (e) => again(() => { D.series = e.target.value; const q = seriesOf(D.series); if (q && MODELS[D.car].cls !== q.cls) D.car = q.car ?? modelsOf(q.cls)[0].id; }, 'nSer'); $('nCar').onchange = (e) => again(() => { D.car = e.target.value; }, 'nCar');
    for (const [id, k, f] of [['nLaps', 'laps', (v) => (SHARES[v] ? v : +v)], ['nWeek', 'weekend', String], ['nPits', 'pits', String], ['nLevel', 'level', String], ['nSky', 'weather', String], ['nLight', 'light', String]]) $(id).onchange = (e) => again(() => { D[k] = f(e.target.value); }, id);
    for (const b of body.querySelectorAll('[data-t]')) b.onclick = () => { const t = b.dataset.t; again(() => { D.own = D.own.includes(t) ? D.own.filter((q) => q !== t) : [...D.own, t]; }); body.querySelector(`[data-t="${t}"]`).focus({ preventScroll: true }); };
  }
  const named = (n) => { let k = 2, m = n; while (all().some((s) => s.name === m)) m = `${n} (${k++})`; return m; };
  return { open: overview, leave, finished, buttons, gained, drive, hold, get on() { return on; }, get kept() { return kept; }, get opts() { return on ? { form: form(on) } : {}; }, all };
}
