// In the browser: await (await import('/test/poke.js')).poke() lists every closed car whose seat, driver or roll cage comes through
// the roof or the bodywork: [car, how many points, how far at most in cm, where that is]. None is right.
const src = async (n) => (await (await fetch(`/src/${n}.js?${Date.now()}`)).text()).replace(/from '\.\//g, `from '${location.origin}/src/`);
export async function poke(least = .012) {
  const own = async (t) => import(URL.createObjectURL(new Blob([t], { type: 'text/javascript' }))), parts = URL.createObjectURL(new Blob([await src('carparts')], { type: 'text/javascript' })), { inside, skin } = await import(parts);
  const { cabHalf, bodyHalf, SHAPES, MODELS } = await own(await src('models') + '\nexport { cabHalf, bodyHalf, SHAPES, MODELS };'), out = [];
  for (const [id, S] of Object.entries(SHAPES)) {
    if (!S.cab || S.spyder || S.open || S.build || !MODELS[id]) continue; const a = MODELS[id].a, half = bodyHalf(S.body, S.proto, S.old ? null : S.road), hull = skin(half), ch = cabHalf(S.cab), cab = skin(ch), I = inside(a, S, hull, cab, S.cab.base); let n = 0, worst = 0, at = null;
    for (const [k, l] of Object.entries({ dark: I.dark.slice(1), suit: I.suit, metal: I.metal })) for (const g of l.flat(9)) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = a - p.getX(i), y = p.getY(i), z = Math.abs(p.getZ(i)); const top = Math.max(hull.y(u, z), u > ch.from && u < ch.to && z < Math.max(...ch(u).map((q) => q[0])) ? cab.y(u, z) : 0), d = y - top; if (d > least) { n++; if (d > worst) { worst = d; at = [k, +u.toFixed(2), +y.toFixed(2), +z.toFixed(2)]; } } } }
    if (n) out.push([id, n, +(worst * 100).toFixed(1), ...at]);
  }
  return out.sort((p, q) => q[2] - p[2]);
}
