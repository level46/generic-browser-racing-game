// How the menu sorts the tracks. Any car may drive on any of them. They are made up by tools/invent.py;
// `real` is for those you make yourself from OpenStreetMap with tools/osm.py, and is only shown when there are any.
export const GROUPS = [['gp', 'Grand Prix'], ['long', 'Endurance'], ['sprint', 'Sprint'], ['club', 'Club'], ['bike', 'Motorcycles'], ['rally', 'Rally'], ['hill', 'Hill climb'], ['town', 'Towns'], ['special', 'Special'], ['real', 'Real layouts']];
const MEMBERS = { gp: ['track01', 'track02', 'track03'], long: ['track04', 'track05', 'track06'], sprint: ['track07', 'track08', 'track09'], club: ['track10', 'track11'], bike: ['track12', 'track13'], rally: ['track14', 'track15', 'track16'], hill: ['track17', 'track18'], town: ['track19', 'track20'], special: ['track21', 'track21back', 'track22'] };
// laps through towns: with other people on them, except in a race (traffic.js)
export const inTown = (id) => MEMBERS.town.includes(id);
export const groupOf = (c) => c.osm ? 'real' : Object.keys(MEMBERS).find((g) => MEMBERS[g].includes(c.id)) ?? (c.open ? 'rally' : 'gp');
