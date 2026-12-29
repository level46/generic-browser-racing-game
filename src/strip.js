// A long drive keeps only a strip of land along the road (tools/drive.py), in squares of 800 m: their heights one after the other,
// their pictures side by side on one sheet. unpack() lays the heights out as a grid like that of a circuit. No three.js in here.
export function unpack(d) {
  const g = d.grid; if (!g?.tiles || g.full) return d; const K = g.tile / g.g, Y = new Int16Array(g.nx * g.nz), wide = (g.wide = (g.nx - 1) / K), at = (g.at = new Map()), E = (K + 1) ** 2; g.low = new Float32Array(g.tiles.length);
  g.tiles.forEach((id, k) => { const a = id % wide * K, b = Math.floor(id / wide) * K; at.set(id, k); let low = 1e9; for (let j = 0; j <= K; j++) for (let i = 0; i <= K; i++) { const y = g.y[k * E + j * (K + 1) + i]; Y[(b + j) * g.nx + a + i] = y; low = Math.min(low, y); } g.low[k] = low / 10; });
  // the plain beyond the strip lies below everything near it
  const deep = g.low.slice(); g.tiles.forEach((id, k) => { let m = 1e9; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const q = at.get(id + i + j * wide); if (q !== undefined) m = Math.min(m, g.low[q]); } deep[k] = m; }); g.deep = deep; g.y = Y; g.full = true; return d;
}
export const squareAt = (g, x, z) => { const a = Math.floor((x - g.x0) / g.tile), b = Math.floor((z - g.z0) / g.tile); return a < 0 || b < 0 || a >= g.wide ? -1 : g.at.get(b * g.wide + a) ?? -1; };
// where on the sheet a place lies that belongs to square k, or lies a few metres beside it
export function sheetUV(d, k, x, z, h) {
  const g = d.grid, [cols, side, pad] = d.map.atlas, s = (side - 2 * pad) / g.tile, id = g.tiles[k], a = id % g.wide, b = Math.floor(id / g.wide);
  return [(k % cols * side + pad + (x - g.x0 - a * g.tile) * s) / (cols * side), (Math.floor(k / cols) * side + pad + (z - g.z0 - b * g.tile) * s) / h];
}
