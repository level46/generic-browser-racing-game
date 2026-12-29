"""Makes up every track of the game: python3 tools/invent.py [id ...]   ('index' alone: only the list for the menu)

Tracks made with tools/osm.py are left alone and stay in the list. Nothing here is measured or copied. Each entry of TRACKS below says what kind of place it is; the layout, the hills, the fields, woods,
houses and trees all come out of random numbers with a fixed seed, so the same entry always gives the same track. To invent another one,
add an entry with a new id, run this file, put the id into a group in src/tracks.js and give it four colours in src/relief.js.
Writes data/<id>.json, data/<id>.png and data/index.json. Needs numpy, scipy and pillow.

Axes as in the game: x east, z south, y up; offsets across the road are positive to the driver's left. A sample every 3 m along the road.
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter1d, minimum_filter1d
from scipy.spatial import cKDTree
import raceline

DS, G = 3.0, 20.0
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
CLASSES = dict(grass=0, forest=1, water=2, sand=3, town=4, farm=5, road=6, gravel=7)
COLORS = [(96, 128, 62), (62, 88, 44), (44, 92, 112), (205, 186, 138), (134, 134, 118), (150, 146, 84), (88, 88, 90), (186, 170, 132)]

# kind: loop (a circuit with run-off), oval, streets (through houses), stage (from here to there), climb (up a mountain with hairpins)
# w: width of the road, run: metres from its edge to the barrier, hills: how high they are, wood: share of forest, fields: share of farmland
TRACKS = {
    # ---- Grand Prix
    'track01': dict(name='Track 01', place='Streets round an old harbour', kind='streets', seed=11, length=3700, w=10.5, run=.9, block=175, cells=(6, 4), radius=(13, 34), hills=14, wood=.12, sea=True, style='city', tunnel=True, start=230, turns=10),
    'track02': dict(name='Track 02', place='Park circuit on flat moorland', kind='loop', seed=21, length=5300, w=13, run=14, n=11, hills=7, wood=.22, fields=.35, turns=8),
    'track03': dict(name='Track 03', place='Hilly circuit between vineyards', kind='loop', seed=33, length=5650, w=12.5, run=13, n=13, hills=42, wood=.3, fields=.3, ccw=True, turns=9),
    # ---- endurance
    'track04': dict(name='Track 04', place='Long lap through an old forest', kind='loop', seed=41, length=11800, w=9.5, run=4.5, n=25, hills=95, wood=.86, turns=13),
    'track05': dict(name='Track 05', place='Fast circuit on a dry plateau', kind='loop', seed=52, length=6900, w=12.5, run=15, n=9, hills=18, wood=.05, fields=.12, dry=True, turns=7),
    'track06': dict(name='Track 06', place='Banked oval', kind='oval', seed=3, length=3900, w=16, run=5, hills=3, wood=.1, fields=.3, deg=24, turns=4),
    # ---- sprint
    'track07': dict(name='Track 07', place='Short lap among fields', kind='loop', seed=61, length=3550, w=12, run=13, n=9, hills=9, wood=.12, fields=.6, turns=6),
    'track08': dict(name='Track 08', place='Circuit in a disused gravel pit', kind='loop', seed=71, length=4150, w=12, run=13, n=11, hills=24, wood=.4, fields=.1, turns=7),
    'track09': dict(name='Track 09', place='Streets of an old works district', kind='streets', seed=83, length=2500, w=10.5, run=.9, block=150, cells=(5, 3), radius=(12, 26), hills=3, wood=.05, style='works', start=200, turns=6),
    # ---- club
    'track10': dict(name='Track 10', place='Perimeter roads of an old airfield', kind='loop', seed=95, length=3800, w=11, run=11, n=8, hills=4, wood=.1, fields=.5, turns=6),
    'track11': dict(name='Track 11', place='Short, steep and narrow', kind='loop', seed=102, length=2650, w=9.5, run=9, n=9, hills=34, wood=.35, fields=.2, ccw=True, turns=6),
    # ---- motorcycles
    'track12': dict(name='Track 12', place='Fast bends in a green valley', kind='loop', seed=112, length=5100, w=13, run=16, n=12, hills=36, wood=.25, fields=.2, wide=True, turns=8),
    'track13': dict(name='Track 13', place='Flowing lap round a small lake', kind='loop', seed=124, length=4550, w=13, run=15, n=10, hills=10, wood=.2, fields=.3, lake=True, wide=True, turns=7),
    # ---- rally
    'track14': dict(name='Track 14', place='Fast forest road with jumps', kind='stage', seed=131, length=7200, w=6.2, run=2.4, hills=48, wood=.9, surface='gravel', wall='bank', waves=.55, jumps=4, turns=5),
    'track15': dict(name='Track 15', place='Snow between high banks', kind='stage', seed=144, length=6800, w=6, run=1.6, hills=40, wood=.75, surface='snow', wall='snow', waves=.3, jumps=1, turns=5),
    'track16': dict(name='Track 16', place='Narrow asphalt between olive groves', kind='stage', seed=152, length=6500, w=6, run=1.3, hills=110, wood=.22, dry=True, surface='asphalt', wall='stone', twist=1.5, waves=.05, turns=5),
    # ---- hill climb
    'track17': dict(name='Track 17', place='Up to 1,000 m above the start', kind='climb', seed=165, length=11500, w=7, run=1.6, climb=1000, wood=.7, treeline=(520, 680), surface='asphalt', wall='rock', leg=(330, 760), turns=7),
    'track18': dict(name='Track 18', place='Short climb through oak woods', kind='climb', seed=173, length=4300, w=7.5, run=1.8, climb=290, wood=.85, surface='asphalt', wall='bank', leg=(240, 620), turns=5),
    # ---- towns
    'track19': dict(name='Track 19', place='Half-timbered old town', kind='streets', seed=181, length=4800, w=8, run=1.2, block=135, cells=(9, 6), radius=(8, 16), hills=22, wood=.3, style='old', calm=True, start=120, turns=10),
    'track20': dict(name='Track 20', place='Suburb with gardens and avenues', kind='streets', seed=194, length=4200, w=8.4, run=1.2, block=150, cells=(8, 5), radius=(9, 18), hills=9, wood=.2, style='suburb', calm=True, start=120, turns=8),
    # ---- special
    'track21': dict(name='Track 21', place='Country road with other people on it', kind='stage', seed=203, length=14500, w=7.4, run=1.4, hills=34, wood=.28, fields=.6, surface='asphalt', wall='bank', rural=True, traffic=True, twist=.38, waves=0, turns=7),
    'track21back': dict(back='track21', name='Track 21, back', place='The same road the other way'),
    'track22': dict(name='Track 22', place='Round banked track of a proving ground', kind='oval', seed=5, length=3200, w=14, run=4, hills=2, wood=.45, fields=.2, deg=26, round=True, turns=2),
}

# ------------------------------------------------------------------------------------------------ noise and lines
def noise(x, z, seed, size):
    """Smooth random hills between -1 and 1; size: metres from one to the next."""
    rng = np.random.default_rng(seed); T = rng.uniform(-1, 1, (64, 64)); u, v = np.asarray(x, float) / size, np.asarray(z, float) / size
    i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = u - i, v - j; a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b); t = lambda p, q: T[p % 64, q % 64]
    return (t(i, j) * (1 - a) + t(i + 1, j) * a) * (1 - b) + (t(i, j + 1) * (1 - a) + t(i + 1, j + 1) * a) * b

def fbm(x, z, seed, size, octaves=4): return sum(noise(x, z, seed + k, size / 2 ** k) / 2 ** k for k in range(octaves)) / 1.4

def resample(P, step, closed):
    P = np.asarray(P, float); Q = np.vstack([P, P[:1]]) if closed else P; s = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]; n = max(4, round(s[-1] / step)); t = np.linspace(0, s[-1], n + (not closed), endpoint=not closed)
    return np.column_stack([np.interp(t, s, Q[:, 0]), np.interp(t, s, Q[:, 1])]), s[-1] / n

def soft(P, sigma, closed): return gaussian_filter1d(P, sigma, axis=0, mode='wrap' if closed else 'nearest')

def frame(C, closed):
    """Normals to the left and curvature, as src/track.js has them."""
    if closed: d = np.roll(C, -1, 0) - np.roll(C, 1, 0)
    else: d = np.gradient(C, axis=0)
    l = np.hypot(*d.T); th = np.unwrap(np.arctan2(d[:, 1], d[:, 0])); N = np.column_stack([d[:, 1], -d[:, 0]]) / l[:, None]
    turn = (np.roll(th, -1) - np.roll(th, 1)) if closed else np.gradient(th) * 2
    if closed: turn = (turn + math.pi) % (2 * math.pi) - math.pi
    return N, turn / (2 * DS)

def fillet(V, R, closed=True):
    """A polygon with every corner rounded off with (at most) its radius."""
    n = len(V); out = [] if closed else [V[0]]
    for i in range(n) if closed else range(1, n - 1):
        a, b, c = V[i - 1], V[i], V[(i + 1) % n]; u, v = a - b, c - b; lu, lv = np.hypot(*u), np.hypot(*v); u, v = u / lu, v / lv; phi = math.pi - math.acos(np.clip(u @ v, -1, 1))
        if phi < .02: out.append(b); continue
        t = min(R[i] * math.tan(phi / 2), .47 * lu, .47 * lv); r = t / math.tan(phi / 2); p, q = b + u * t, b + v * t; m = b + (u + v) / np.hypot(*(u + v)) * r / math.cos(phi / 2)
        a0 = math.atan2(*(p - m)[::-1]); da = (math.atan2(*(q - m)[::-1]) - a0 + math.pi) % (2 * math.pi) - math.pi; k = max(3, int(abs(da) * r / 2)); out += [m + r * np.array([math.cos(a0 + da * f), math.sin(a0 + da * f)]) for f in np.linspace(0, 1, k)]
    return np.array(out if closed else [*out, V[-1]])

def apart(C, far, closed):
    """How close the road comes to another part of itself; far: samples that count as neighbours."""
    T = cKDTree(C); n = len(C); best = 1e9
    for r in (30, 60, 120, 240):
        P = T.query_pairs(r, output_type='ndarray')
        if len(P): k = np.abs(P[:, 0] - P[:, 1]); k = np.minimum(k, n - k) if closed else k; P = P[k > far]
        if len(P): return np.hypot(*(C[P[:, 0]] - C[P[:, 1]]).T).min()
    return best

def inside(C, Q):
    """Which of the points Q lie inside the closed line C."""
    A, B = C[::4], np.roll(C[::4], -1, 0); hit = np.zeros(len(Q), bool)
    for a, b in zip(A, B):
        if a[1] != b[1]: cut = (a[1] > Q[:, 1]) != (b[1] > Q[:, 1]); hit ^= cut & (Q[:, 0] < (b[0] - a[0]) * (Q[:, 1] - a[1]) / (b[1] - a[1]) + a[0])
    return hit

def straights(kap, closed, lim=1 / 700):
    """[length in samples, first sample] of the straight pieces, the longest first."""
    n = len(kap); flat = np.abs(kap) < lim; out = []
    if flat.all(): return [(n, 0)]
    off = int(np.argmin(flat)) if closed else 0; run = 0
    for q in range(n + 1):
        if q < n and flat[(q + off) % n]: run += 1; continue
        if run: out.append((run, (q - run + off) % n)); run = 0
    return sorted(out, reverse=True)

# ------------------------------------------------------------------------------------------------ layouts
def loop(cfg):
    """A circuit: corners on a wobbly ring, some of them pulled far in, all joined by straights and rounded off."""
    best, top = None, -1e9
    for k in range(500):
        rng = np.random.default_rng(cfg['seed'] * 1000 + k); n = cfg['n'] + rng.integers(-1, 2); th = (np.arange(n) + rng.uniform(-.33, .33, n)) / n * 2 * math.pi; r = 1 + rng.uniform(-.3, .3, n)
        for i in rng.choice(n, max(1, n // 4), replace=False): r[i] *= rng.uniform(.3, .55)
        V = np.column_stack([np.cos(th) * r * rng.uniform(1.25, 1.75), np.sin(th) * r]); a = rng.uniform(0, 2 * math.pi); V = V @ np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]])
        size = [22, 30, 45, 65, 95, 140, 220] if not cfg.get('wide') else [38, 50, 70, 95, 130, 180, 260]; want = rng.choice(size, n); want = np.where(cfg['w'] < 10, want * .8, want); scale = cfg['length'] / 6.6
        for _ in range(6): C = fillet(V * scale, want); L = np.hypot(*(np.roll(C, -1, 0) - C).T).sum(); scale *= cfg['length'] / L
        C, _ = resample(C, DS, True); C = soft(C, 3.2, True); C, _ = resample(C, DS, True); N, kap = frame(C, True); S = straights(kap, True); room = apart(C, 60, True)
        if room < 62 or np.abs(kap).max() > 1 / 15 or S[0][0] * DS < 430: continue
        k_ = np.abs(kap); score = min(S[0][0] * DS, 900) / 300 + min(room, 110) / 60 + 3 * np.std(np.log(1e-3 + k_)) + (3 if k_.max() > 1 / 30 else 0) + len(S) * .1
        if score > top: best, top = C, score
    assert best is not None, 'no layout found: try another seed'
    return best[::-1] if cfg.get('ccw') else best

def oval(cfg):
    if cfg.get('round'): V = np.array([[1.35, 0], [0, .92], [-1.35, 0], [0, -.92]]); t = np.linspace(0, 2 * math.pi, 900, endpoint=False); C = np.column_stack([np.cos(t) * 1.25 + .35 * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .5, np.sin(t)])
    else: V = np.array([[1.75, -.8], [1.75, .8], [-1.75, .8], [-1.75, -.8]]); C = fillet(V * 900, [700] * 4) / 900; C[:, 1] += np.where(C[:, 1] < -.7, -.16 * np.cos(np.clip(C[:, 0] / 1.1, -1, 1) * math.pi / 2), 0)
    C, _ = resample(C, .01, True); L = np.hypot(*(np.roll(C, -1, 0) - C).T).sum(); C, _ = resample(C * cfg['length'] / L, DS, True); C = soft(C, 9, True); return resample(C, DS, True)[0][::-1]

def streets(cfg):
    """The way round some blocks of a town whose streets are a bent grid. Also returns all the streets."""
    nx, nz = cfg['cells']; b = cfg['block']; best, top = None, -1e9
    warp = lambda P: P + np.column_stack([noise(P[:, 0], P[:, 1], cfg['seed'], 420) * b * .3, noise(P[:, 0], P[:, 1], cfg['seed'] + 9, 420) * b * .3])
    for k in range(3000):
        rng = np.random.default_rng(cfg['seed'] * 5000 + k); cells = {(int(rng.integers(nx)), int(rng.integers(nz)))}
        for _ in range(int(rng.integers(nx, nx * nz * .75))):
            edge = [(x + a, z + c) for x, z in cells for a, c in ((1, 0), (-1, 0), (0, 1), (0, -1)) if (x + a, z + c) not in cells and 0 <= x + a < nx and 0 <= z + c < nz]
            if not edge: break
            cells.add(edge[rng.integers(len(edge))])
        E = {}                                                    # the outline of the blocks, clockwise as seen from above
        for x, z in cells:
            for a, c, p, q in ((0, -1, (x, z), (x + 1, z)), (1, 0, (x + 1, z), (x + 1, z + 1)), (0, 1, (x + 1, z + 1), (x, z + 1)), (-1, 0, (x, z + 1), (x, z))):
                if (x + a, z + c) not in cells: E.setdefault(p, []).append(q)
        if any(len(v) > 1 for v in E.values()): continue
        p = next(iter(E)); ring = [p]
        while E[ring[-1]][0] != p: ring.append(E[ring[-1]][0])
        if len(ring) != len(E): continue                          # a hole in the middle
        L = len(ring) * b
        if abs(L - cfg['length']) > b * 1.1: continue
        turns = sum((ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]) != (ring[(i + 1) % len(ring)][0] - ring[i][0], ring[(i + 1) % len(ring)][1] - ring[i][1]) for i in range(len(ring))); score = min(turns, 16) + (8 if abs(L - cfg['length']) < b * .6 else 0) - abs(max(z for _, z in ring) - nz) * (6 if cfg.get('sea') else 0)
        run = longest = 0
        for i in range(2 * len(ring)): same = (ring[i % len(ring)][0] - ring[i % len(ring) - 1][0], ring[i % len(ring)][1] - ring[i % len(ring) - 1][1]) == (ring[(i + 1) % len(ring)][0] - ring[i % len(ring)][0], ring[(i + 1) % len(ring)][1] - ring[i % len(ring)][1]); run = run + 1 if same else 0; longest = max(longest, run)
        score += min(longest, 3) * 4
        if score > top: best, top = ring, score
    assert best, 'no way round found: try another seed'
    rng = np.random.default_rng(cfg['seed']); V = warp(np.array(best, float) * b); C = fillet(V, rng.uniform(*cfg['radius'], len(V)) * np.where(rng.random(len(V)) < .2, 1.6, 1)); C, _ = resample(C, DS, True); C = soft(C, 1.7, True); C, _ = resample(C, DS, True)
    net = []                                                      # every street of the town, a block further out than the lap needs
    for i in range(-2, nx + 3): net.append(warp(np.column_stack([np.full(60, i * b), np.linspace(-1.6 * b, (nz + (0 if cfg.get('sea') else 1.6)) * b, 60)])))
    for j in range(-1, nz + (1 if cfg.get('sea') else 2)): net.append(warp(np.column_stack([np.linspace(-2.6 * b, (nx + 2.6) * b, 90), np.full(90, j * b)])))
    return C, net

def stage(cfg):
    """A road from here to there, corner after corner; a corner that would run into the road behind it is thrown again."""
    twist = cfg.get('twist', 1.0); climb = cfg['kind'] == 'climb'
    for go in range(400):
        rng = np.random.default_rng(cfg['seed'] * 700 + go); P = [np.array([0., 0.])]; th = math.pi / 4 * rng.uniform(-1, 1); main, side, fails = 0., 1, 0
        def draw(length, r):                                       # length > 0: straight ahead; r: a bend of that many radians
            nonlocal th; Q = []; p = P[-1]; ang, R = r; m = max(1, int((abs(ang) * R if ang else length) / DS))
            for _ in range(m): th_ = th + (ang / m if ang else 0); p = p + DS * np.array([math.cos((th + th_) / 2), math.sin((th + th_) / 2)]); th = th_; Q.append(p)
            return Q
        def fits(Q):
            if len(P) < 60: return True
            B = np.array(P[:-14]); T = cKDTree(B); d, i = T.query(np.array(Q[::2])); gap = (len(P) + np.arange(0, len(Q), 2) - i) * DS; return bool(np.all(d > np.minimum(46 if not climb else 34, .33 * gap)))
        while len(P) * DS < cfg['length'] and fails < 60:
            keep = th, len(P)
            if climb:
                leg = rng.uniform(*cfg['leg']); Q = []; aim = main + side * rng.uniform(1.12, 1.34); turn = aim - th; seq = [(0, (turn, rng.uniform(12, 17)))]; done = 0
                while done < leg: a = rng.uniform(.15, .75) * rng.choice([-1, 1]); a = np.clip(aim + rng.uniform(-.3, .3) - th if done and rng.random() < .5 else a, -.8, .8); R = rng.uniform(35, 130); l = rng.uniform(25, 120); seq += [(l, (0, 0)), (0, (float(a), R)), (l * .4, (0, 0)), (0, (float(-a), R * 1.1))]; done += l * 1.4 + 2 * abs(a) * R
                side = -side
            else:
                big = rng.random() < .16 * twist; a = rng.uniform(1.4, 2.6) if big else rng.uniform(.18, 1.15) * min(1.2, .6 + .4 * twist); off = th - main; s = -np.sign(off) if abs(off) + a > 1.75 or rng.random() < .3 else rng.choice([-1, 1]); R = rng.uniform(13, 26) if big else rng.choice([28, 40, 60, 90, 140]) * (1 if twist >= 1 else 2.4); seq = [(rng.uniform(15, 150) / twist, (0, 0)), (0, (float(s * a), R))]
            ok = True
            for l, r in seq:
                Q = draw(l, r)
                if not fits(Q): ok = False; break
                P += Q
            if not ok: th = keep[0]; del P[keep[1]:]; side = -side if climb else side; fails += 1; continue
        if fails < 60: break
    else: raise AssertionError('no road found: try another seed')
    P += draw(150, (0, 0)); C, _ = resample(P, DS, False); C = soft(C, 2.2, False); return resample(C, DS, False)[0]

# ------------------------------------------------------------------------------------------------ heights
def ease(h, step, closed):
    """No steeper than `step` metres from one sample to the next."""
    m = len(h); out = []
    for s in (1, -1): y = np.tile(h * s, 3) if closed else h * s; k = np.arange(len(y)) * step; e = np.minimum(np.minimum.accumulate(y - k) + k, np.minimum.accumulate((y + k)[::-1])[::-1] - k); out.append(s * (e[m:2 * m] if closed else e))
    return (out[0] + out[1]) / 2

def heights(cfg, C, kap, closed):
    """The height of the road at every sample, and the land as a function of (x, z)."""
    H, seed = cfg.get('hills', 30), cfg['seed']; size = 900 if H < 60 else 1100; mode = 'wrap' if closed else 'nearest'; jumps = []; n = len(C)
    if cfg['kind'] == 'climb':
        rng = np.random.default_rng(seed); s = np.arange(n); g = 1 + .35 * gaussian_filter1d(rng.normal(size=n), 40) * 9; g = np.clip(g, .55, 1.45); h = np.cumsum(g); h = (h - h[0]) / (h[-1] - h[0]) * cfg['climb']; h = gaussian_filter1d(h, 10)
        go = C[:, 0]; k = np.argsort(go); xs, ys = go[k], gaussian_filter1d(h[k], 25); ys = np.maximum.accumulate(ys); up = cfg['climb'] / (xs[-1] - xs[0]); land = lambda x, z: np.interp(x, xs, ys) + np.where(x > xs[-1], (x - xs[-1]) * up * .25, 0) + np.where(x < xs[0], (x - xs[0]) * up * .35, 0) + fbm(x, z, seed, 700) * 38
    else:
        def land(x, z):
            y = fbm(x, z, seed, size) * H * .8
            if cfg.get('sea'): y = y * .5 + H * .55 + 1.5; edge = C[:, 1].max() + 30; y = y - np.clip((z - edge + 14 * noise(x, z, seed, 200)) / 22, 0, 1) * (y + 7); y = np.maximum(y, np.where(z < edge - 12, 1.2, -9))
            if cfg['id'] == 'track16': y = y + np.clip(-(z - C[:, 1].mean()) * .12, -80, 120)
            if cfg.get('lake'): m = C.mean(0); y = y + 0 * m[0]
            return y
        h = gaussian_filter1d(land(C[:, 0], C[:, 1]), 14 if H > 60 or not closed else 22, mode=mode); h = ease(h, .085 * DS if closed else .12 * DS, closed); h = gaussian_filter1d(h, 7, mode=mode)
        if not closed:                                            # small crests everywhere, and a few that make a car fly
            rng = np.random.default_rng(seed + 5); s = np.arange(n) * DS; w = cfg.get('waves', 0)
            for at in np.arange(200, s[-1] - 250, 85) + rng.uniform(-30, 30, len(np.arange(200, s[-1] - 250, 85))): h = h + w * rng.uniform(.25, .75) * np.exp(-((s - at) / rng.uniform(13, 20)) ** 2)
            free = [(m, a) for m, a in straights(gaussian_filter1d(kap, 3), False, 1 / 260) if m > 42 and 90 < a and a + m < n - 130]; pick = []
            for m, a in free:
                i = a + int(m * .55)
                if all(abs(i - j) > 260 for j in pick) and len(pick) < cfg.get('jumps', 0): pick.append(i)
            for i in sorted(pick): up = rng.uniform(1.3, 2.1); d = s - i * DS; h = h + up * np.where(d < 0, np.clip(1 + d / 45, 0, 1) ** 1.7, .5 + .5 * np.cos(np.clip(d / 30, 0, 1) * math.pi)); jumps.append([int(i), round(float(up), 1)])
    return h, land, jumps

# ------------------------------------------------------------------------------------------------ what stands beside the road
def box(c, u, l, d):
    """A rectangle round c: l along u, d across it."""
    v = np.array([-u[1], u[0]]); return [c + u * l / 2 * a + v * d / 2 * b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]

class Houses:
    def __init__(self, tree, clear): self.list, self.tree, self.clear, self.c = [], tree, clear, []
    def add(self, P, h, kind, stand=0, roof='', free=None, close=1.0):
        P = np.array(P); c = P.mean(0); r = np.hypot(*(P - c).T).max(); e = np.vstack([P + (np.roll(P, -1, 0) - P) * f for f in np.linspace(0, .9, 8)])
        if (self.tree.query(e)[0]).min() < (self.clear if free is None else free): return False
        near = [(q, s) for q, s in self.c if np.hypot(*(q - c)) < (r + s) * 1.0]
        for q, s in near:
            if np.hypot(*(q - c)) < (r + s) * .72 * close: return False
        self.c.append((c, r)); self.list.append((P, round(float(h), 1), int(stand), [kind, 1, roof, '', ''])); return True

def along(line, step):
    P, _ = resample(line, step, False); d = np.gradient(P, axis=0); return P, d / np.hypot(*d.T)[:, None]

def town(cfg, H, net, C, rng, streets_tree, dry):
    """Houses along every street. style: old (half-timbered), suburb (gardens), city (tall, at a harbour), works (sheds and offices)."""
    style = cfg['style']; mid = C.mean(0); reach = np.hypot(*(C - mid).T).max()
    if style in ('old', 'suburb'):
        i = int(np.argmin(np.hypot(*(C - mid).T))); c = C[i]
        for k in range(200):
            q = mid + rng.normal(size=2) * 60; u = np.array([1., .1]); u /= np.hypot(*u)
            if H.add(box(q, u, 34, 13), 11, 'church') and H.add(box(q - u * 21.5, u, 7.5, 7.5), 34, 'tower', close=.5): break
    for line in net:
        for side in (1, -1):
            s = rng.uniform(0, 8); P, U = along(line, 1.0)
            while s < len(P) - 2:
                inner = 1 - min(1, np.hypot(*(P[int(s)] - mid)) / (reach * 1.15)); f = rng.random()
                if style == 'old': l, d, set_ = rng.uniform(8, 14), rng.uniform(9, 12), rng.uniform(0, .8); kind = 'timber' if f < .3 + .6 * inner else 'house' if f < .92 else 'flats'; h = rng.uniform(6.5, 10.5); gap = rng.uniform(.3, 1) if inner > .3 else rng.uniform(3, 12)
                elif style == 'suburb': l, d, set_ = rng.uniform(9, 13), rng.uniform(8, 11), rng.uniform(4, 8); kind = 'house' if f < .8 else 'garage' if f < .9 else 'flats'; h = 2.8 if kind == 'garage' else rng.uniform(5.5, 8); gap = rng.uniform(5, 14); l, d = (4, 6) if kind == 'garage' else (l, d)
                elif style == 'city': l, d, set_ = rng.uniform(16, 34), rng.uniform(13, 18), rng.uniform(0, 1); kind = 'flats' if f < .62 else 'office' if f < .88 else 'glass'; h = rng.uniform(12, 22) + (18 * rng.random() if kind != 'flats' else 0); gap = rng.uniform(.5, 7)
                else: l, d, set_ = rng.uniform(22, 60), rng.uniform(18, 34), rng.uniform(1, 5); kind = 'shed' if f < .66 else 'office' if f < .9 else 'flats'; h = rng.uniform(6, 13); gap = rng.uniform(3, 18)
                k = min(len(P) - 1, int(s + l / 2)); u = U[k]; v = np.array([-u[1], u[0]]) * side; c = P[k] + v * (cfg['w'] / 2 + 3.4 + set_ + d / 2)
                if dry(c) and streets_tree.query(c)[0] > d / 2 + 3: H.add(box(c, u, l, d), h, kind, roof='gabled' if kind in ('house', 'timber') else '', close=.94)
                s += l + gap

def turns_at(count, C, kap, closed):
    """The sharpest bends get a number, in the order in which they come."""
    n = len(kap); k = gaussian_filter1d(kap, 3, mode='wrap' if closed else 'nearest'); out = []; score = np.abs(k).copy()
    for _ in range(count):
        i = int(score.argmax())
        if score[i] < 1 / 500: break
        out.append(i); reach = max(24, n // (count * 3)); q = np.arange(i - reach, i + reach + 1); score[q % n if closed else np.clip(q, 0, n - 1)] = 0
    return [[int(i), f'Turn {k + 1}'] for k, i in enumerate(sorted(out))]

def clearance(C, N, kap, want, sign, tree, closed):
    """How far out the barrier may stand at every sample: nowhere closer to another part of the road than to its own."""
    o = np.full(len(C), want)
    for d in np.arange(want, 1, -.5): bad = o >= d; q = C[bad] + N[bad] * sign * d; near = tree.query(q)[0] < d - .35; idx = np.where(bad)[0][near]; o[idx] = d - .5
    m = 'wrap' if closed else 'nearest'; return np.minimum(o, gaussian_filter1d(minimum_filter1d(o, 9, mode=m), 3, mode=m))

def racing_line(C, N, lim, closed):
    """The offsets with the least squared curvature inside the road, as a first guess and for roads with two ends."""
    from scipy.sparse import csr_matrix, diags, identity, vstack
    from scipy.sparse.linalg import splu
    m = len(C); i = np.arange(m); up, dn = ((i + 1) % m, (i - 1) % m) if closed else (np.minimum(i + 1, m - 1), np.maximum(i - 1, 0)); S = lambda j: csr_matrix((np.ones(m), (i, j)), shape=(m, m)); I = identity(m, format='csr'); D = S(up) - 2 * I + S(dn); D1 = S(up) - I
    A = vstack([D @ diags(N[:, 0]), D @ diags(N[:, 1]), D1 * .012]).tocsr(); b = -np.r_[D @ C[:, 0], D @ C[:, 1], np.zeros(m)]; H, g = A.T @ A, A.T @ b; rho = .02; K = splu((H + rho * I).tocsc()); z = np.zeros(m); u = np.zeros(m)
    for _ in range(900): x = K.solve(g + rho * (z - u)); z = np.clip(x + u, -lim, lim); u += x - z
    return np.clip(gaussian_filter1d(z, 2, mode='wrap' if closed else 'nearest'), -lim, lim)

# ------------------------------------------------------------------------------------------------ one track
r1 = lambda a, k=2: [round(float(v), k) for v in a]

def invent(cid):
    cfg = dict(TRACKS[cid], id=cid)
    if 'back' in cfg: return turned(cid, cfg)
    rng = np.random.default_rng(cfg['seed'] + 77); kind = cfg['kind']; closed = kind in ('loop', 'oval', 'streets'); net = []
    if kind == 'streets': C, net = streets(cfg)
    else: C = dict(loop=loop, oval=oval, stage=stage, climb=stage)[kind](cfg)
    # where the lap begins: on the longest straight, with room for the grid behind the line and for the first braking ahead
    if closed:
        N, kap = frame(C, True); m, a = straights(gaussian_filter1d(kap, 4, mode='wrap'), True, 1 / 380 if kind == 'streets' else 1 / 700)[0]; back = min(int(m * .62), m - int(min(cfg.get('start', 330), m * DS * .55) / DS)); at = (a + back) % len(C)
        if kind == 'oval': at = int(np.argmin(np.hypot(C[:, 0] - C[:, 0].mean(), C[:, 1] - C[:, 1].min())))
        ahead = (m - back) * DS; behind = back * DS; C = np.roll(C, -at, 0)
    shift = (C.max(0) + C.min(0)) / 2; C = C - shift; net = [L - shift for L in net]; n = len(C); N, kap = frame(C, closed); tree = cKDTree(C); hw = cfg['w'] / 2
    h, land, jumps = heights(cfg, C, kap, closed); base = 0 if cfg.get('sea') else h[0] if kind == 'climb' else h.min(); h = h - base
    # ---- the land: as high as the road beside it, and what the hills want further away
    m = 420 if kind != 'climb' else 520; x0, z0 = np.floor(C.min(0) - m); nx, nz = (np.ceil((C.max(0) + m - [x0, z0]) / G).astype(int) + 1); X, Z = np.meshgrid(x0 + np.arange(nx) * G, z0 + np.arange(nz) * G); Q = np.column_stack([X.ravel(), Z.ravel()])
    d, i = tree.query(Q, k=min(24, n)); w = 1 / (d + .5) ** 4; road = (h[i] * w).sum(1) / w.sum(1); far = land(Q[:, 0], Q[:, 1]) - base; flat = hw + (cfg['run'] if closed else 3) + 6; f = np.clip((d[:, 0] - flat) / (110 if closed or kind != 'climb' else 60), 0, 1); f = f * f * (3 - 2 * f); Y = road * (1 - f) + far * f
    water = -.9 if cfg.get('sea') else None; lake = None
    if cfg.get('sea'): Y = np.where((far < -2) & (d[:, 0] > hw + 9), np.minimum(Y, -4), Y)
    if cfg.get('lake'):                                            # in the widest place inside the lap
        k = int(np.argmax(np.where(inside(C, Q), d[:, 0], 0))); lake = (Q[k], d[k, 0] * .72)
    Y = Y.reshape(nz, nx)
    ground = lambda x, z: Y[np.clip(((z - z0) / G).round().astype(int), 0, nz - 1), np.clip(((x - x0) / G).round().astype(int), 0, nx - 1)]
    # ---- barriers, line, names
    want = hw + cfg['run']; wl, wr = (clearance(C, N, kap, want, s, tree, closed) for s in (1, -1)); wl, wr = np.maximum(wl, hw + .8), np.maximum(wr, hw + .8)
    if closed and kind != 'oval':                                  # the pit lane goes where there is more room: on the inside of the lap
        inner = wr if not cfg.get('ccw') else wl; q = np.arange(-90, 40) % n; other = wl if inner is wr else wr; other[q] = np.minimum(other[q], inner[q].min() - .4)
    edge = 1.35 if hw > 4.5 else 1.0; line = racing_line(C, N, hw - edge, closed)
    if closed: line = raceline.line(dict(x=C[:, 0], z=C[:, 1], w=cfg['w'], line=line), 1.5 if hw < 5.4 else 1.85)
    corners = turns_at(cfg['turns'], C, kap, closed); tunnels = []
    if cfg.get('tunnel'):
        for m_, a in straights(gaussian_filter1d(kap, 4, mode='wrap'), True, 1 / 300)[1:]:
            if a > 140 and a + m_ < n - 160 and m_ > 45: tunnels = [[int(a + 8), int(a + min(m_ - 8, 62))]]; break
    pit = None
    if kind in ('loop', 'oval'):                                   # off the road before the line, past the boxes and back again: 6 m beside the road
        s = -1 if not cfg.get('ccw') and kind != 'oval' else 1; a, b = (-300, 150) if kind == 'oval' else (-min(330, behind + 30), min(140, ahead - 10)); q = np.arange(a, b, 3.); k = np.round(q / DS).astype(int) % n; f = np.clip(np.minimum(q - a, b - q) / 70, 0, 1); pit = C[k] + N[k] * s * (hw - .8 + 6.8 * f * f * (3 - 2 * f))[:, None]
    # ---- houses
    B = Houses(tree, hw + (cfg['run'] + 6 if kind == 'loop' or kind == 'oval' else 2.6)); dry = lambda c: ground(np.array(c[0]), np.array(c[1])) > (0 if water is not None else -1e9) and (lake is None or np.hypot(*(c - lake[0])) > lake[1] * 1.15); T = np.column_stack([-N[:, 1], N[:, 0]]); fwd = (np.roll(C, -1, 0) - C) if closed else np.gradient(C, axis=0); T = fwd / np.hypot(*fwd.T)[:, None]
    def beside(i, side, off, l, dp, h_, kd, stand=0): j = i % n; sd = 1 if side > 0 else -1; bar = (wl if sd > 0 else wr)[j]; return B.add(box(C[j] + N[j] * sd * (bar + off + dp / 2), T[j], l, dp), h_, kd, stand, free=bar + off - 2.5)
    over = max(0, hw + 16 - want)                                  # what the boxes need beyond the barrier
    if kind in ('loop', 'oval'):
        s = -1 if not cfg.get('ccw') and kind != 'oval' else 1
        beside(-14, s, over + 6, 170, 13, 9, 'pit'); beside(-16, s, over + 32, 60, 14, 7, 'office'); beside(-44, s, over + 34, 40, 18, 6, 'shed'); beside(12, s, over + 34, 36, 20, 6, 'shed'); beside(-2, s, over + 26, 9, 9, 21, 'tower')
        for k in range(-3, 2): beside(k * 24 - 4, -s, 4, 62, 13, 11, 'stand', 1)
        for i, _ in corners[::2]: beside(i, 1 if kap[i] < 0 else -1, 5, 40, 12, 8, 'stand', 1)
    if kind == 'streets':
        st = cKDTree(np.vstack([resample(L, 4, False)[0] for L in net])); town(cfg, B, net, C, rng, st, dry)
        if not cfg.get('calm'):
            for k, (i, _) in enumerate(corners): beside(i + 14, 1 if k % 2 else -1, 1.2, 22, 8, 8, 'stand', 1)
    # farms and hamlets out in the country; along a stage a few of them stand close to the road
    spots = []
    if kind != 'streets':
        for _ in range(26 if closed else 40): i = int(rng.integers(n)); sd = rng.choice([-1, 1]); o = rng.uniform(90, 330) if closed or rng.random() < .55 else rng.uniform(16, 40); spots.append((C[i] + N[i] * sd * o, T[i]))
        if cfg.get('rural'):
            for a, b in VILLAGES(n):
                for i in range(a + 6, b - 6, 6):
                    for sd in (1, -1):
                        if rng.random() < .8: dp = rng.uniform(9, 12); B.add(box(C[i] + N[i] * sd * (hw + 5 + rng.uniform(0, 4) + dp / 2), T[i], rng.uniform(10, 14), dp), rng.uniform(5.5, 8.5), rng.choice(['house', 'house', 'timber', 'barn']), roof='gabled', free=hw + 3)
        for c, u in spots:
            if not dry(c) or (cfg.get('treeline') and ground(np.array(c[0]), np.array(c[1])) > cfg['treeline'][0]): continue
            for k in range(int(rng.integers(1, 5))): q = c + rng.normal(size=2) * 24 * (k > 0); kd = 'house' if k == 0 else rng.choice(['barn', 'house', 'shed', 'garage']); l, dp, hh = dict(house=(12, 10, 7), barn=(26, 13, 8), shed=(20, 12, 5), garage=(6, 6, 2.8))[kd]; a = math.atan2(u[1], u[0]) + rng.choice([0, math.pi / 2]) + rng.normal() * .05; B.add(box(q, np.array([math.cos(a), math.sin(a)]), l, dp), hh, str(kd), roof='gabled' if kd in ('house', 'barn') else '', free=hw + 5)
    # ---- the ground seen from above
    W, Hh = (nx - 1) * G, (nz - 1) * G; iw, ih = (2048, round(2048 * Hh / W)) if W > Hh else (round(2048 * W / Hh), 2048); px = W / iw; GX, GZ = np.meshgrid(x0 + (np.arange(iw) + .5) * px, z0 + (np.arange(ih) + .5) * px); P = np.column_stack([GX.ravel(), GZ.ravel()]); D = tree.query(P)[0].reshape(ih, iw)
    wood = fbm(GX, GZ, cfg['seed'] + 50, 420); lim = np.quantile(wood, 1 - cfg['wood']); cls = np.zeros((ih, iw), np.uint8)
    if cfg.get('fields'):                                          # fields: the cells round random points, each stretched along the same lines
        k = max(12, int(W * Hh / 45000)); F = np.column_stack([rng.uniform(x0, x0 + W, k), rng.uniform(z0, z0 + Hh, k)]); a = rng.uniform(0, math.pi); R = np.array([[math.cos(a), math.sin(a)], [-math.sin(a) * 1.9, math.cos(a) * 1.9]]); own = cKDTree(F @ R.T).query(P @ R.T)[1].reshape(ih, iw); cls[(rng.random(k) < cfg['fields'])[own]] = 5
    if cfg.get('dry'): cls[fbm(GX, GZ, cfg['seed'] + 60, 260) > .1] = 7 if cfg['kind'] == 'loop' else 0
    keep = hw + (cfg['run'] + 7 if closed else 3.5); cls[(wood > lim) & (D > keep)] = 1
    img = Image.fromarray(cls); img.putpalette(sum(COLORS, ()) + (0,) * (768 - 24)); dr = ImageDraw.Draw(img); I = lambda p: ((p[0] - x0) / px, (p[1] - z0) / px)
    for Pb, *_ in B.list: c = Pb.mean(0); dr.polygon([I(c + (p - c) * 1.5) for p in Pb], fill=4)
    if kind == 'streets' and cfg['style'] in ('city', 'works'): dr.line([I(p) for p in C] + [I(C[0])], fill=4, width=round(70 / px), joint='curve')
    for L in net: dr.line([I(p) for p in L], fill=6, width=max(1, round(cfg['w'] * .85 / px)), joint='curve')
    if kind in ('loop', 'oval'):                                   # the paddock, an access road, gravel where cars leave the road
        s = -1 if not cfg.get('ccw') and kind != 'oval' else 1; j = np.arange(-60, 26) % n; bar = (wl if s > 0 else wr)[j][:, None]; dr.polygon([I(p) for p in C[j] + N[j] * s * (bar + 2)] + [I(p) for p in (C[j] + N[j] * s * (bar + 58))[::-1]], fill=4)
        i = int(np.argmax(np.hypot(*C.T))); A = C[i] + N[i] * (25 if N[i] @ C[i] > 0 else -25); away = A / np.hypot(*A); dr.line([I(A + away * q + np.array([away[1], -away[0]]) * 25 * math.sin(q / 90)) for q in range(0, 1400, 20)], fill=6, width=max(1, round(6 / px)))
        k = gaussian_filter1d(kap, 6, mode='wrap')
        if kind == 'loop' and cfg['run'] > 7:
            for sd, bar in ((1, wl), (-1, wr)):
                on = np.roll(sd * k < -1 / 170, 12) | (sd * k < -1 / 170); q = [i for i in range(n) if on[i] and on[(i + 1) % n]]
                for i in q: j = (i + 1) % n; lo = hw + 4; dr.polygon([I(C[i] + N[i] * sd * lo), I(C[j] + N[j] * sd * lo), I(C[j] + N[j] * sd * max(lo, bar[j] - .5)), I(C[i] + N[i] * sd * max(lo, bar[i] - .5))], fill=3)
    if lake is not None: a = np.linspace(0, 2 * math.pi, 90, endpoint=False); rr = lake[1] * (1 + .16 * np.sin(2 * a + 1) + .08 * np.sin(5 * a)); dr.polygon([I(lake[0] + q * np.array([math.cos(t), math.sin(t)])) for t, q in zip(a, rr)], fill=2)
    dr.line([I(p) for p in C] + ([I(C[0])] if closed else []), fill=6, width=max(1, round(cfg['w'] / px)), joint='curve'); cls = np.array(img)
    if cfg.get('sea'): cls[ground(GX, GZ) < -.9] = 2
    # ---- trees: dense in the woods near the road, single ones elsewhere
    most = 16000 if cfg['wood'] > .5 else 9000; near = 330; A = np.column_stack([rng.uniform(x0, x0 + W, 400000), rng.uniform(z0, z0 + Hh, 400000)]); dd = tree.query(A)[0]; c = cls[np.clip(((A[:, 1] - z0) / px).astype(int), 0, ih - 1), np.clip(((A[:, 0] - x0) / px).astype(int), 0, iw - 1)]
    p = np.where(c == 1, np.where(dd < 60, 1, np.where(dd < near, .5, .1)), np.where(c == 0, .022 if kind != 'streets' else .1, np.where(c == 4, .012, .001 if c.any() else 0))); p[(c == 2) | (c == 6) | (c == 3)] = 0; least = keep if kind in ('loop', 'oval') else hw + 2.2; p[dd < least] = 0
    if cfg.get('treeline'): lo, hi = cfg['treeline']; p *= np.clip((hi - ground(A[:, 0], A[:, 1])) / (hi - lo), 0, 1)
    if cfg.get('rural'): p[(c == 5)] = 0
    A = A[rng.random(len(A)) < p]
    if B.list: hc = np.array([b[0].mean(0) for b in B.list]); hr = np.array([np.hypot(*(b[0] - b[0].mean(0)).T).max() for b in B.list]); q, j = cKDTree(hc).query(A, k=min(4, len(hc))); A = A[(q > hr[j] * .85 + 2).all(1) if q.ndim > 1 else q > hr[j] + 2]
    A = A[:most]
    # ---- all of it into two files
    L = n * DS if closed else (n - 1) * DS; length = float(np.hypot(*(np.roll(C, -1, 0) - C).T).sum()) if closed else float(np.hypot(*np.diff(C, axis=0).T).sum()); ds = length / (n if closed else n - 1)
    out = dict(id=cid, name=cfg['name'], place=cfg['place'], country='', since=0, length=round(length), official=round(length), ds=round(ds, 5), x=r1(C[:, 0]), z=r1(C[:, 1]), y=r1(h), w=cfg['w'], wl=r1(wl, 1), wr=r1(wr, 1), line=r1(line), corners=corners, cross=None, tunnels=tunnels, water=water, street=kind == 'streets', run=cfg['run'],
               grid=dict(x0=float(x0), z0=float(z0), g=G, nx=int(nx), nz=int(nz), y=[int(round(v * 10)) for v in Y.ravel()]), map=dict(w=round(iw * px, 1), h=round(ih * px, 1)), buildings=[[h_, s, *[round(float(v), 1) for p in P_ for v in p]] for P_, h_, s, _ in B.list], built=[b[3] for b in B.list], trees=[int(round(v)) for q in A for v in q])
    if pit is not None: out['pit'] = r1(pit.ravel())
    if kind == 'oval': k = gaussian_filter1d(np.abs(kap), 5, mode='wrap') > 1 / 900; out['banks'] = banks(k, n, cfg['deg']) if not cfg.get('round') else [[0, 1, cfg['deg']]]
    if cfg.get('calm'): out['calm'] = True
    if not closed: out.update(open=True, surface=cfg['surface'], wall=cfg['wall'], dry=bool(cfg.get('dry')), jumps=jumps, start=12, finish=n - 60, **({'treeline': list(cfg['treeline'])} if 'treeline' in cfg else {}))
    if cfg.get('traffic'):
        V = VILLAGES(n); lim = [[0, 100]]
        for a, b in V: lim += [[a - 30, 70], [a, 50], [b, 100]]
        out.update(rural=True, calm=True, traffic=True, limits=lim, dual=[], towns=[list(v) for v in V])
    save(out, Image.fromarray(cls)); print(f"{cid:15} {out['length']:6} m  climb {h.max() - h.min():5.1f} m  min R {1 / np.abs(kap).max():5.1f}  straight {straights(kap, closed)[0][0] * DS:5.0f} m  houses {len(B.list):5}  trees {len(A):6}  {os.path.getsize(f'{OUT}/{cid}.json') // 1024} kB", flush=True)

VILLAGES = lambda n: [(int(n * a), int(n * a) + 110) for a in (.22, .58, .86)]
def banks(on, n, deg):
    out, a = [], None
    for i in range(n + 1):
        if i < n and on[i]: a = i if a is None else a
        elif a is not None: out.append([round(a / n, 4), round(i / n, 4), deg]) if i - a > 25 else None; a = None
    return out

def save(out, img):
    json.dump(out, open(f"{OUT}/{out['id']}.json", 'w'), separators=(',', ':'), ensure_ascii=False)
    if img is not None: img.putpalette(sum(COLORS, ()) + (0,) * (768 - 24)); img.save(f"{OUT}/{out['id']}.png", optimize=True)

def turned(cid, cfg):
    """The same road driven the other way."""
    d = json.load(open(f"{OUT}/{cfg['back']}.json")); n = len(d['x']); d.update(id=cid, name=cfg['name'], place=cfg['place'], of=cfg['back'])
    for k in ('x', 'z', 'y'): d[k] = d[k][::-1]
    d['wl'], d['wr'] = d['wr'][::-1], d['wl'][::-1]; d['line'] = [-v for v in d['line'][::-1]]; d['corners'] = [[n - 1 - i, f'Turn {k + 1}'] for k, (i, _) in enumerate(d['corners'][::-1])]; d['jumps'] = []; d['towns'] = [[n - b, n - a] for a, b in d['towns'][::-1]]; lim = [[0, 100]]
    for a, b in d['towns']: lim += [[a - 30, 70], [a, 50], [b, 100]]
    d['limits'] = lim; save(d, Image.open(f"{OUT}/{cfg['back']}.png")); print(f'{cid:15} the other way round')

def overview():
    """The menu's list: a coarse outline of every track."""
    index = []
    mine = [f[:-5] for f in sorted(os.listdir(OUT)) if f.endswith('.json') and f != 'index.json' and f[:-5] not in TRACKS and json.load(open(f'{OUT}/{f}')).get('osm')]      # from tools/osm.py
    for cid in [*TRACKS, *mine]:
        if not os.path.exists(f'{OUT}/{cid}.json'): continue
        j = json.load(open(f'{OUT}/{cid}.json')); n = len(j['x']); cx, cz = (min(j['x']) + max(j['x'])) / 2, (min(j['z']) + max(j['z'])) / 2
        index.append(dict(id=cid, name=j['name'], place=j['place'], country='', since=0, length=j['official'], climb=round(max(j['y']) - min(j['y'])), corners=len(j['corners']), **(dict(open=True, surface=j['surface']) if j.get('open') else {}), **{k: j[k] for k in ('traffic', 'of', 'osm') if k in j}, p=[v for i in range(0, n, max(1, n // 260)) for v in (round(j['x'][i] - cx), round(j['z'][i] - cz), round(j['y'][i], 1))]))
    json.dump(index, open(f'{OUT}/index.json', 'w'), separators=(',', ':'), ensure_ascii=False)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    if sys.argv[1:] != ['index']:
        for cid in sys.argv[1:] or TRACKS: invent(cid)
    overview()
