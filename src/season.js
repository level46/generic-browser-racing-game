// Championships: a list of tracks driven one after the other, points for every race, a table, and everything kept so that it
// can go on another day. No three.js and no page in here; main.js shows it and keeps it.
import { WORKS } from './cars.js';
import { nameOf } from './weekend.js';
export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
// The calendars. cls: the class it is meant for, light: races held in the evening or at night
const NIGHT = { track01: 'night', track06: 'evening' };
export const SERIES = [
  { id: 'world', name: 'Grand Prix series', cls: 'formula', car: 'formula03', tracks: ['track02', 'track05', 'track01', 'track03', 'track12', 'track04', 'track13', 'track09'] },
  { id: 'gp50', name: 'Grand Prix, 1950s', cls: 'fifties', tracks: ['track01', 'track10', 'track04', 'track11', 'track03'] },
  { id: 'gt', name: 'GT series', cls: 'gt', tracks: ['track07', 'track08', 'track02', 'track09', 'track05', 'track03'] },
  { id: 'saloon', name: 'Saloons, 1990s', cls: 'saloon', tracks: ['track08', 'track10', 'track09', 'track07', 'track13', 'track11'] },
  { id: 'club', name: 'Two-litre touring cars', cls: 'club', tracks: ['track11', 'track10', 'track07', 'track13', 'track08'] },
  { id: 'long', name: 'Endurance', cls: 'proto', tracks: ['track06', 'track05', 'track04', 'track02', 'track12'] },
  { id: 'bikes', name: 'Motorcycles', cls: 'gp', tracks: ['track12', 'track13', 'track02', 'track05', 'track03'] },
  { id: 'rally', name: 'Rally', cls: 'rally', tracks: ['track14', 'track16', 'track15'] },
  { id: 'hills', name: 'Hill climb', cls: 'hill', tracks: ['track18', 'track17'] },
];
export const seriesOf = (id) => SERIES.find((s) => s.id === id);

// the same number for the same championship and race, however often it is asked: 0 to 1
export function chance(...of) { let h = 2166136261; for (const c of of.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); return ((h ^ h >>> 16) >>> 0) / 4294967296; }

// A new one. set: { series, name, tracks, car, team, laps, level, weather, light, players, car2, team2, handling, model, speed, contact }
export function begin(set, id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`) { return { ...set, id, tracks: [...set.tracks], rounds: [], made: Date.now(), saved: Date.now() }; }
export const over = (s) => s.rounds.length >= s.tracks.length;
export const nextTrack = (s) => s.tracks[s.rounds.length];
// Rain does not ask twice: which weather a race has stays the same when it is driven again.
const DESERT = ['track05'];
export function weatherOf(s, k = s.rounds.length) { if (s.weather !== 'mixed') return s.weather; if (DESERT.includes(s.tracks[k])) return 'dry'; const c = chance(s.id, k, 'sky'); return c < .62 ? 'dry' : c < .78 ? 'light' : c < .9 ? 'change' : 'heavy'; }
export const lightOf = (s, k = s.rounds.length) => (s.light !== 'real' ? s.light : NIGHT[s.tracks[k]] ?? 'day');
// The rivals' order from the strongest to the weakest, a little different in every race: places in the usual order.
export function form(s, n = 12, k = s.rounds.length) { return Array.from({ length: n }, (_, i) => [i + chance(s.id, k, i) * n * .75, i]).sort((a, b) => a[0] - b[0]).map((q) => q[1]); }
export { nameOf };

// The table of a finished race becomes the next round; points go to the first ten who are still in it.
export function score(s, table) { const round = { track: nextTrack(s), order: table.map((e) => ({ who: nameOf(e), ...(e.out ? { out: 1 } : {}) })) }; s.rounds.push(round); s.saved = Date.now(); return round; }
// Not driven: the others race without the players.
export function skip(s) { const seats = Array.from({ length: s.players }, (_, k) => `p${k}`), mine = [s.team, ...(s.players > 1 ? [s.team2] : [])], teams = Array.from({ length: WORKS }, (_, t) => t).filter((t) => !mine.includes(t)).slice(0, 12 - s.players); s.rounds.push({ track: nextTrack(s), skipped: 1, order: [...form(s, teams.length).map((k) => ({ who: `t${teams[k]}` })), ...seats.map((who) => ({ who, out: 1 }))] }); s.saved = Date.now(); }
export function undo(s) { s.saved = Date.now(); return s.rounds.pop(); }
export const pointsFor = (round, who) => { const k = round.order.findIndex((e) => e.who === who); return k < 0 || round.order[k].out ? 0 : POINTS[k] ?? 0; };
// Everybody with points, wins and best places, the leader first; level on points, the better places decide.
export function standings(s) {
  const all = new Map(); for (const r of s.rounds) r.order.forEach((e, k) => { const q = all.get(e.who) ?? { who: e.who, points: 0, wins: 0, places: [] }; if (!e.out) { q.points += POINTS[k] ?? 0; if (!k) q.wins++; q.places[k] = (q.places[k] ?? 0) + 1; } all.set(e.who, q); });
  for (let k = 0; k < s.players; k++) if (!all.has(`p${k}`)) all.set(`p${k}`, { who: `p${k}`, points: 0, wins: 0, places: [] });
  return [...all.values()].sort((a, b) => { if (a.points !== b.points) return b.points - a.points; for (let k = 0; k < 14; k++) { const d = (b.places[k] ?? 0) - (a.places[k] ?? 0); if (d) return d; } return a.who < b.who ? -1 : 1; }).map((q, k) => ({ ...q, pos: k + 1 }));
}
// What was kept may be from an older version, or half of it gone: only what can be driven.
export function sound(list, tracks, cars) { return (Array.isArray(list) ? list : []).filter((s) => s && s.id && Array.isArray(s.tracks) && Array.isArray(s.rounds) && cars[s.car]).map((s) => ({ ...s, players: s.players === 2 ? 2 : 1, tracks: s.tracks.filter((t, k) => k < s.rounds.length || tracks.includes(t)) })).filter((s) => s.tracks.length); }
