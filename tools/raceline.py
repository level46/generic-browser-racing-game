"""The racing line of a circuit; used by tools/invent.py, or alone: python3 -I tools/raceline.py in.json out.json [edge]
The straightest way through the bends inside the road (least squared curvature per metre driven). The points of
the line are not evenly spaced on the inside of a hairpin; a method that takes them so hugs the inside far too long. Here the line is improved step by step, every time
measured with its own lengths."""
import json, sys
import numpy as np
from scipy.sparse import diags, csr_matrix, vstack, identity
from scipy.sparse.linalg import splu

def roll(m, k): i = np.arange(m); return csr_matrix((np.ones(m), (i, (i + k) % m)), shape=(m, m))

def line(d, edge=1.35, rounds=60):
    x, z = np.array(d['x'], float), np.array(d['z'], float); n = len(x)
    # the same normals as src/track.js; lightly smoothed centre line, as the coordinates are rounded to 10 cm
    dx, dz = np.roll(x, -1) - np.roll(x, 1), np.roll(z, -1) - np.roll(z, 1); l = np.hypot(dx, dz); nx, nz = dz / l, -dx / l
    lim = d['w'] / 2 - edge; o = np.clip(np.array(d['line'], float), -lim, lim); F, B, I = roll(n, 1), roll(n, -1), identity(n, format='csr')
    best, last = o, 1e9
    for r in range(rounds):
        px, pz = x + nx * o, z + nz * o
        a = np.hypot(np.roll(px, -1) - px, np.roll(pz, -1) - pz); b = np.roll(a, 1); h = (a + b) / 2
        # second derivative along the line with its true spacing, weighted so that the sum is the integral over metres
        W = diags(1 / np.sqrt(h)); S = W @ (diags(1 / a) @ (F - I) - diags(1 / b) @ (I - B))
        tx, tz = np.roll(px, -1) - np.roll(px, 1), np.roll(pz, -1) - np.roll(pz, 1); q = np.hypot(tx, tz); mx, mz = diags(-tz / q), diags(tx / q)
        A = mx @ S @ diags(nx) + mz @ S @ diags(nz); c = -(mx @ (S @ x) + mz @ (S @ z))      # only what bends the line sideways counts
        E = .002 * (F - I); H = (A.T @ A + E.T @ E); g = A.T @ c; scale = H.diagonal().mean(); rho = .03 * scale
        K = splu((H + (rho + 1e-4 * scale) * I).tocsc()); v = o.copy(); u = np.zeros(n)
        for _ in range(400): y = K.solve(g + rho * (v - u) + 1e-4 * scale * o); v = np.clip(y + u, -lim, lim); u += y - v
        o = o + (v - o) * .5
        if np.abs(v - o).max() < .02: break
    k = np.exp(-np.arange(-3, 4) ** 2 / 2.); k /= k.sum(); return np.clip(np.convolve(np.r_[o[-3:], o, o[:3]], k, 'valid'), -lim, lim)

if __name__ == '__main__':
    d = json.load(open(sys.argv[1])); assert not d.get('open'), 'circuits only'
    d['line'] = [round(float(v), 2) for v in line(d, float(sys.argv[3]) if len(sys.argv) > 3 else 1.35)]
    json.dump(d, open(sys.argv[2], 'w'), separators=(',', ':'), ensure_ascii=False)
