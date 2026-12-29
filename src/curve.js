// a smooth curve through [u, value] points that never swings past them (monotone cubic)
export function curve(P) {
  if (typeof P === 'number') return () => P; const n = P.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
  return (u) => { if (u <= P[0][0]) return P[0][1]; if (u >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (u > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], t = (u - P[i][0]) / h, t2 = t * t, t3 = t2 * t; return P[i][1] * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + P[i + 1][1] * (3 * t2 - 2 * t3) + m[i + 1] * h * (t3 - t2); };
}
