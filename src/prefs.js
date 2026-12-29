// The settings as delivered. What the player changes is kept in the browser and nowhere else.
import { WORKS } from './cars.js';
export const PREFS = { track: 'track02', car: 'gt01', team: WORKS, mode: 'race', laps: 3, weekend: 'off', pits: 'off', wear: 'on', tyre: 'auto', level: 'pro', light: 'day', aids: 2, gears: 'auto', damage: 'off', turf: 'mid', drift: 'off', handling: 'arcade', model: 'axles', ride: 'axles', laws: {}, speed: 'equal', line: true, cam: 0, codriver: 'voice', arrows: 'signs', ghost: 'on', weather: 'dry', air: 'auto', contact: 'off', look: 'real', words: 'manga', traffic: 'normal', mix: 'mixed', riders: 'up', rules: 'law', path: 'lane', kept: {} };
// Settings and championships kept from before there was a choice of model are read as two axles.
export const modelled = (o) => ({ ...o, model: o.model === 'four' ? 'four' : o.model === 'full' || o.model === 'plus' ? o.model : 'axles' });
