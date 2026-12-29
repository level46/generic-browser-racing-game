"""Makes a track out of real roads:  python3 tools/osm.py [--again] [id ...]

Reads tools/osm.json, a list you write yourself (see README.md, and tools/osm.example.json for a start). For each entry it downloads
the roads, houses, woods and water of the area from OpenStreetMap (Overpass API) and the heights from Terrain Tiles, and writes
data/<id>.json, data/<id>.png, the menu's list and data/OSM-LICENSE.txt. The download is kept in tools/osm-raw/; --again fetches it anew.
Nothing else is sent anywhere. Needs numpy, scipy and pillow.

Tracks made here are under the Open Database License, not under MIT, and OpenStreetMap has to be named; the game does so by itself.
No names are taken from the map: bends are numbered, and the track is called what you call it.

Axes as in the game: x east, z south, y up; offsets across the road are positive to the driver's left. A sample every 3 m along the road.
"""
import heapq, json, math, os, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import raceline
from invent import CLASSES, COLORS, DS, OUT, overview, save, turns_at

HERE = os.path.dirname(os.path.abspath(__file__)); RAW = os.path.join(HERE, 'osm-raw'); LIST = os.path.join(HERE, 'osm.json')
OPEN = False                                                   # True while a stage is made: the road has two ends
SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/14'
AGENT = {'User-Agent': 'generic-browser-racing-game-track-tool/1.0'}
AVOID, NEVER = ('track', 'path', 'service', 'pedestrian'), ('footway', 'steps', 'cycleway', 'bridleway', 'proposed', 'construction', 'corridor')
KEYS = set('name place kind via box length start dir skip avoid width run surface wall dry street rural waves jumps hairpins least smooth steepest bridge sea treeline trees verge margin buildings turns'.split())
LICENCE = """WHERE SOME OF THE TRACKS COME FROM

These tracks have the shape of real roads: {ids}
(the .json and the .png file of each, and its outline in index.json).

Map data: (c) OpenStreetMap contributors, https://www.openstreetmap.org/copyright
These files are derived from OpenStreetMap and are available under the Open Database License (ODbL) 1.0,
https://opendatacommons.org/licenses/odbl/1-0/ , not under the MIT licence of the game. Whoever passes them on, changed or not,
has to name OpenStreetMap and keep that licence.

Heights: Terrain Tiles (Mapzen, on AWS Open Data), https://registry.opendata.aws/terrain-tiles/ , put together from
- ArcticDEM terrain data: DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards
  1043681, 1559691, and 1542736;
- Australia terrain data (c) Commonwealth of Australia (Geoscience Australia) 2017;
- Austria terrain data (c) offene Daten Oesterreichs - Digitales Gelaendemodell (DGM) Oesterreich;
- Canada terrain data contains information licensed under the Open Government Licence - Canada;
- Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers;
- Global ETOPO1 terrain data: U.S. National Oceanic and Atmospheric Administration;
- Mexico terrain data source: INEGI, Continental relief, 2016;
- New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government
  (All rights reserved);
- Norway terrain data (c) Kartverket;
- United Kingdom terrain data (c) Environment Agency copyright and/or database right 2015. All rights reserved;
- United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.

What was changed: roads were smoothed and given a width, kerbs, run-off and barriers; heights were smoothed; trees were scattered
over the woods; jumps, if any, were added; names were left out. The tracks are approximations.
"""


# ---- the list
def read():
    if not os.path.exists(LIST): raise SystemExit('There is no tools/osm.json yet. Copy tools/osm.example.json to that name and change it; README.md explains the entries.')
    try: L = json.load(open(LIST, encoding='utf-8'))
    except ValueError as err: raise SystemExit(f'tools/osm.json is not valid JSON: {err}')
    for cid, c in L.items():
        bad = lambda why: SystemExit(f'tools/osm.json, {cid}: {why}')
        if not re.fullmatch(r'[a-z][a-z0-9]{1,23}', cid) or re.match(r'track\d', cid) or cid == 'index': raise bad('an id has 2 to 24 small letters and digits, begins with a letter and is not that of an invented track')
        if set(c) - KEYS: raise bad(f"unknown: {', '.join(sorted(set(c) - KEYS))}")
        for k in ('name', 'place'):
            if not isinstance(c.get(k), str) or not c[k].strip() or re.search('[<>&"]', c[k]): raise bad(f'{k} is needed, without < > & "')
        if c.get('kind') not in ('loop', 'circuit', 'stage'): raise bad('kind is loop, circuit or stage')
        if c['kind'] == 'circuit' and not ('box' in c and 'length' in c): raise bad('a circuit needs box and length')
        if c['kind'] != 'circuit' and len(c.get('via', [])) < (2 if c['kind'] == 'stage' else 3): raise bad('via needs at least three points for a loop, two for a stage')
        if c.get('surface', 'asphalt') not in ('asphalt', 'gravel', 'snow') or c.get('wall', 'bank') not in ('bank', 'rock', 'stone', 'snow'): raise bad('surface is asphalt, gravel or snow; wall is bank, rock, stone or snow')
        if 'box' not in c: la, lo = zip(*c['via']); c['box'] = [min(la) - .008, min(lo) - .012, max(la) + .008, max(lo) + .012]
        s, w, n, e = c['box']
        if not (-85 < s < n < 85 and -180 <= w < e <= 180): raise bad('box is south, west, north, east in degrees')
        if (n - s) * 111 * (e - w) * 111 * math.cos(math.radians(s)) > 600: raise bad('that area is larger than 600 square kilometres: too much for the public map servers and for the game')
    return L


# ---- the download
def fetch(cid, cfg, again):
    os.makedirs(f'{RAW}/elev', exist_ok=True); path = f'{RAW}/{cid}.json'; s, w, n, e = cfg['box']; want = [cfg['box'], cfg['kind']]
    if again or not os.path.exists(path) or json.load(open(path)).get('for') != want:
        a = f'({s},{w},{n},{e})'
        q = f'''[out:json][timeout:120];(way["building"]{a};way["natural"~"^(wood|water|sand|beach|coastline)$"]{a};way["landuse"~"^(forest|residential|reservoir|basin|farmland|meadow)$"]{a};
relation["natural"~"^(wood|water)$"]{a};relation["landuse"="forest"]{a};way["highway"]["highway"!~"^({'|'.join(NEVER)})$"]{a};);out geom;'''
        for t in range(4):
            try:
                d = json.loads(urllib.request.urlopen(urllib.request.Request(SERVERS[t % 2], urllib.parse.urlencode({'data': q}).encode(), AGENT), timeout=150).read())
                if not d.get('elements'): raise ValueError(d.get('remark') or 'nothing there')
                json.dump({'for': want, 'elements': d['elements']}, open(path, 'w')); print(f'{cid}: map loaded, {len(d["elements"])} things', flush=True); break
            except Exception as err: print(f'{cid}: the map server did not answer ({repr(err)[:90]})', flush=True); time.sleep(6)
        else: raise SystemExit('No map data. The public servers are often busy: try again in a few minutes.')
    X = lambda lon: int((lon + 180) / 360 * 2 ** 14); Y = lambda lat: int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** 14); m = .012
    def tile(t):
        p = f'{RAW}/elev/{t[0]}_{t[1]}.png'
        if os.path.exists(p): return
        for k in range(3):
            try: d = urllib.request.urlopen(urllib.request.Request(f'{TILES}/{t[0]}/{t[1]}.png', headers=AGENT), timeout=30).read(); open(p, 'wb').write(d); return
            except Exception as err: last = err; time.sleep(1)
        raise SystemExit(f'No heights: {last!r}')
    with ThreadPoolExecutor(8) as ex: list(ex.map(tile, [(x, y) for x in range(X(w - m * 1.6), X(e + m * 1.6) + 1) for y in range(Y(n + m), Y(s - m) + 1)]))
    return json.load(open(path))['elements']


# ---- roads into a lap

class Elevation:
    def __init__(self, folder): self.dir, self.tiles = folder, {}
    def tile(self, x, y):
        if (x, y) not in self.tiles:
            p = f'{self.dir}/{x}_{y}.png'
            if os.path.exists(p):
                a = np.asarray(Image.open(p).convert('RGB'), float)
                self.tiles[x, y] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
            else: self.tiles[x, y] = None
        return self.tiles[x, y]
    def at(self, lat, lon):
        n = 2 ** 14 * 256
        px = (np.asarray(lon) + 180) / 360 * n - .5
        py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - .5
        out = np.zeros(px.shape)
        x0, y0 = np.floor(px).astype(int), np.floor(py).astype(int)
        for dx in (0, 1):
            for dy in (0, 1):
                X, Y = x0 + dx, y0 + dy
                w = (1 - abs(px - X)) * (1 - abs(py - Y))
                v = np.zeros(px.shape)
                for t in set(zip((X // 256).ravel().tolist(), (Y // 256).ravel().tolist())):
                    m = (X // 256 == t[0]) & (Y // 256 == t[1]); a = self.tile(*t)
                    if a is not None: v[m] = a[Y[m] % 256, X[m] % 256]
                out += w * v
        return out


def smooth(a, sigma):
    """Gaussian along a closed lap (sigma in samples), through the FFT."""
    if OPEN and len(a) > 40:                                    # carry the road on past both ends, turned round the end point
        k = min(len(a) - 1, int(sigma * 5) + 20); b = np.concatenate([2 * a[:1] - a[k:0:-1], a, 2 * a[-1:] - a[-2:-k - 2:-1]])
        r = np.arange(-int(sigma * 4) - 1, int(sigma * 4) + 2); g = np.exp(-(r / sigma) ** 2 / 2); g /= g.sum(); run = lambda c: np.convolve(c, g, 'same')
        return (run(b) if b.ndim == 1 else np.c_[tuple(run(b[:, q]) for q in range(b.shape[1]))])[k:k + len(a)]
    f = np.fft.rfftfreq(len(a))
    g = np.exp(-2 * (math.pi * f * sigma) ** 2)
    return np.fft.irfft(np.fft.rfft(a, axis=0) * (g if a.ndim == 1 else g[:, None]), len(a), axis=0)


def resample(P, ds=None, n=None):
    if OPEN:
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; t = np.linspace(0, s[-1], round(s[-1] / ds) + 1)
        return np.c_[np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])], s[-1]
    Q = np.vstack([P, P[:1]]); s = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]
    n = n or round(s[-1] / ds); t = np.arange(n) * s[-1] / n
    return np.c_[np.interp(t, s, Q[:, 0]), np.interp(t, s, Q[:, 1])], s[-1]


def spline(P):
    """Closed centripetal Catmull-Rom through the mapped points, finely sampled."""
    if OPEN: P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    n = len(P); out = []
    for i in range(1, n - 2) if OPEN else range(n):
        p = [P[(i + k) % n] for k in (-1, 0, 1, 2)]
        t = [0.]
        for a, b in zip(p, p[1:]): t.append(t[-1] + max(1e-3, math.dist(a, b)) ** .5)
        for u in np.linspace(t[1], t[2], max(2, int(math.dist(p[1], p[2]) / .5)), endpoint=False):
            A = [(t[k + 1] - u) / (t[k + 1] - t[k]) * p[k] + (u - t[k]) / (t[k + 1] - t[k]) * p[k + 1] for k in range(3)]
            B = [(t[k + 2] - u) / (t[k + 2] - t[k]) * A[k] + (u - t[k]) / (t[k + 2] - t[k]) * A[k + 1] for k in range(2)]
            out.append((t[2] - u) / (t[2] - t[1]) * B[0] + (u - t[1]) / (t[2] - t[1]) * B[1])
    return np.array(out)


def iron(C, limit=math.radians(35), reach=12):
    """A sideways jog where two mapped ways do not quite meet: lead one into the other with a smooth curve."""
    h = np.arctan2(*(np.roll(C, -1, 0) - C).T[::-1]); d = np.abs((np.roll(h, -1) - h + math.pi) % (2 * math.pi) - math.pi)
    k = int(d.argmax())
    if d[k] < limit: return C
    C = np.roll(C, -(k - 2 * reach), axis=0); a, b = reach, 3 * reach; m = b - a; t = np.linspace(0, 1, m + 1)[:, None]
    ta, tb = (C[a] - C[a - 3]) / 3 * m, (C[b + 3] - C[b]) / 3 * m
    C[a:b + 1] = (2 * t ** 3 - 3 * t ** 2 + 1) * C[a] + (t ** 3 - 2 * t ** 2 + t) * ta + (3 * t ** 2 - 2 * t ** 3) * C[b] + (t ** 3 - t ** 2) * tb
    return np.roll(C, k - 2 * reach, axis=0)


def lap(ways, target, tol=.03):
    """Of all closed loops through the mapped ways, the one whose length is nearest the official lap."""
    adj = {}
    for wid, pts, oneway in ways:
        for a, b in zip(pts, pts[1:]):
            adj.setdefault(a, {})[b] = (math.dist(a, b), wid)
            adj.setdefault(b, {})
            if not oneway: adj[b][a] = (math.dist(a, b), wid)
    ends = {q for _, pts, _ in ways for q in (pts[0], pts[-1])}  # small gaps in the mapped route: bridge them
    nb = lambda a: set(adj[a]) | {b for b in adj if a in adj[b]}
    for a in [a for a in ends if len(nb(a)) == 1]:
        near = sorted((math.dist(a, b), b) for b in ends if b != a and b not in nb(a) and math.dist(a, b) < 32)
        for d, b in near[:2]: adj[a].setdefault(b, (d, 0)); adj[b].setdefault(a, (d, 0))
    # drop dead ends, then join chains into edges between junctions
    while True:
        indeg = {}
        for a in adj:
            for b in adj[a]: indeg[b] = indeg.get(b, 0) + 1
        dead = [a for a in adj if not adj[a] or not indeg.get(a)]
        if not dead: break
        for a in dead: del adj[a]
        for a in adj: adj[a] = {b: v for b, v in adj[a].items() if b in adj}
    rin = {}
    for a in adj:
        for b in adj[a]: rin.setdefault(b, set()).add(a)
    junction = {a for a in adj if len(adj[a]) != 1 or len(rin.get(a, ())) != 1} or set()
    left = set(adj) - junction                                  # a ring that meets nothing else has no junction: any point of it will do
    for j in list(junction):
        todo = list(adj[j])
        while todo:
            b = todo.pop()
            if b in left: left.discard(b); todo += adj[b]
    while left:
        a = left.pop(); junction.add(a); todo = list(adj[a])
        while todo:
            b = todo.pop()
            if b in left: left.discard(b); todo += adj[b]
    edges = {}
    for j in junction:
        for b, (d, w) in adj[j].items():
            path, L, prev = [(j, w)], d, j
            while b not in junction:
                nx = [c for c in adj[b] if c != prev] or list(adj[b])
                c = nx[0]; path.append((b, adj[b][c][1])); L += adj[b][c][0]; prev, b = b, c
            edges.setdefault(j, []).append((b, L, path))
    best = (9e9, None); budget = [3_000_000]
    for start in sorted(junction, key=lambda j: -max(e[1] for e in edges.get(j, [(0, 0, 0)])))[:6]:
        stack = [(start, 0., (), frozenset())]
        while stack and budget[0] > 0:
            budget[0] -= 1
            at, L, path, seen = stack.pop()
            for b, l, p in edges.get(at, []):
                if L + l > target * (1 + tol): continue
                if b == start:
                    err = abs(L + l - target)
                    if err < min(best[0], target * tol): best = (err, path + (p,))
                elif b not in seen: stack.append((b, L + l, path + (p,), seen | {b}))
    if best[1] is None: raise SystemExit('No closed lap of that length in the box: check length and box, or give the lap as points in via.')
    return [q for p in best[1] for q in p]


def route(J, cfg, xy):
    """The shortest way along the mapped roads through the points of `via`."""
    adj = {}
    for e in J:
        h = e.get('tags', {}).get('highway')
        if e['type'] != 'way' or not h or not e.get('geometry') or h in NEVER: continue
        k = 6 if h in cfg.get('avoid', AVOID) else 1.6 if h in ('track', 'service', 'residential') else 1.; g = [xy(p) for p in e['geometry'] if p]
        for a, b in zip(g, g[1:]): d = math.dist(a, b) * k; adj.setdefault(a, {})[b] = d; adj.setdefault(b, {})[a] = d
    out = []; pts = [min(adj, key=lambda n: math.dist(n, xy(dict(lat=q[0], lon=q[1])))) for q in cfg['via']]
    for s, t in zip(pts, pts[1:]):
        D, prev, Q = {s: 0}, {}, [(0, s)]
        while Q:
            d, u = heapq.heappop(Q)
            if u == t: break
            if d > D[u]: continue
            for v, l in adj[u].items():
                if d + l < D.get(v, 9e9): D[v] = d + l; prev[v] = u; heapq.heappush(Q, (d + l, v))
        p = [t]
        while p[-1] != s:
            if p[-1] not in prev: raise SystemExit('No road leads from one point of via to the next: move a point, make the box larger or avoid fewer kinds of road.')
            p.append(prev[p[-1]])
        out += p[::-1]
    path = []                                                   # a waypoint beside the road: do not drive there and back
    for q in out:
        if path and q == path[-1]: continue
        if len(path) > 1 and q == path[-2]: path.pop(); continue
        path.append(q)
    return path


def widen(C, least=9.0):
    """Junctions are mapped as corners without a radius: round off whatever is tighter than a car can turn."""
    for _ in range(400):
        a, b = C[2:-2] - C[:-4], C[4:] - C[2:-2]; t = np.arctan2(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0], (a * b).sum(1)); tight = np.r_[0, 0, np.abs(t) / 6 > 1 / least, 0, 0].astype(float)
        if not tight.any(): break
        w = np.clip(np.convolve(tight, np.ones(9), 'same'), 0, 1)[1:-1, None] * .5; C[1:-1] = C[1:-1] * (1 - w) + (C[:-2] + C[2:]) / 2 * w
    return C


def hairpins(C, R):
    """Hairpins are mapped as points or as tiny loops: every turn of more than 125 degrees within 30 m is led round a circle of R metres. C: a stage, a point every .75 m."""
    C = C.copy(); w = 20                                        # 15 m to each side
    for _ in range(3):
        T = np.gradient(C, axis=0); a = np.unwrap(np.arctan2(T[:, 1], T[:, 0])); t = np.zeros(len(C)); t[w:-w] = np.abs(a[2 * w:] - a[:-2 * w]); last = 0
        for i in np.argsort(-t):
            if t[i] < 2.18: break
            if t[max(0, i - 2 * w):i + 2 * w + 1].max() > t[i] or i < 4 * w or i > len(C) - 4 * w: continue
            tip = C[i]; m = (C[i - w] + C[i + w]) / 2; d = m - tip; far = np.hypot(*d)
            if far < 1: continue
            c = tip + d / far * R * .9; k = np.arange(i - 3 * w, i + 3 * w + 1); q = C[k] - c; r = np.hypot(*q.T); near = (r < R) & (np.abs(k - i) < 2.5 * w)
            if not near.any() or r[near].min() > R * .93: continue
            q[near] *= (R / np.maximum(r[near], .5))[:, None]; new = np.c_[smooth(np.r_[[c + q[0]] * 12, c + q, [c + q[-1]] * 12][:, 0], 3)[12:-12], smooth(np.r_[[c + q[0]] * 12, c + q, [c + q[-1]] * 12][:, 1], 3)[12:-12]]
            f = np.clip((3 * w - np.abs(k - i)) / 15, 0, 1)[:, None]; C[k] = C[k] * (1 - f) + new * f; last += 1
        C = resample(C, .75)[0]
        if not last: break
    return C


def close_lap(cfg, C, xy):
    """Turn the lap the right way round and let it begin at the start line."""
    a2 = area([tuple(p) for p in C[::20]])                      # z points south, so > 0 is clockwise on the map
    if (a2 > 0) != (cfg.get('dir', 'cw') == 'cw') and not cfg.get('bridge'): C = C[::-1]
    at = cfg.get('start') or (cfg['via'][0] if 'via' in cfg else None); sx, sz = xy(dict(lat=at[0], lon=at[1])) if at else C[0]
    C = np.roll(C, -int(np.argmin(np.hypot(C[:, 0] - sx, C[:, 1] - sz))), axis=0)
    C, L = resample(iron(resample(C, DS)[0]), DS); n = len(C); ds = L / n
    return C, L, n, ds


def ease(h, step):
    """A closed lap no steeper than `step` metres a point: midway between the lowest such road above the heights and the highest one below, so it only moves where it was too steep."""
    n = len(h); out = []
    for sign in (1, -1):
        y = np.tile(h * sign, 3); k = np.arange(3 * n) * step
        out.append(sign * np.minimum(np.minimum.accumulate(y - k) + k, (np.minimum.accumulate((y + k)[::-1])[::-1] - k))[n:2 * n])
    return (out[0] + out[1]) / 2


def shape_road(cfg, C, N, h, ds, xy):
    """A rally road: never steeper than 14 %, with small crests (`waves`) and jumps, which no elevation data shows."""
    g = np.clip(np.gradient(h, ds), -.14, .14); s = np.arange(len(h)) * ds; h2 = h[0] + np.cumsum(g) * ds
    k = np.linspace(0, 1, len(h)); h = smooth(h2 + (h - h2)[-1] * k, 20 / ds); rng = np.random.default_rng(len(h)); w = cfg.get('waves', 0)
    for at in np.arange(150, s[-1] - 200, 85) + rng.uniform(-30, 30, len(np.arange(150, s[-1] - 200, 85))): h = h + w * rng.uniform(.25, .75) * np.exp(-((s - at) / rng.uniform(13, 20)) ** 2)
    jumps = []
    for la, lo, up in cfg.get('jumps', []):
        i = int(np.hypot(*(C - np.array(xy(dict(lat=la, lon=lo)))).T).argmin()); hd = np.unwrap(np.arctan2(*np.gradient(C, axis=0).T[::-1]))
        i = min(range(max(60, i - 75), min(len(h) - 90, i + 76)), key=lambda q: np.ptp(hd[q - 30:q + 26]) + abs(q - i) * .003)   # the straightest place nearby
        d = s - i * ds; f = np.where(d < 0, np.clip(1 + d / 45, 0, 1) ** 1.7, .5 + .5 * np.cos(np.clip(d / 30, 0, 1) * math.pi)); h = h + up * f; jumps.append((i, up))
    return h, jumps


def racing_line(C, N, left, right):
    """Offsets d (to the left) that minimise the squared curvature inside the road: a box QP, solved by ADMM."""
    step = 2 if len(C) < 3000 else 3
    c, n, lo, hi = C[::step], N[::step], -right[::step], left[::step]
    m = len(c); I = np.eye(m)
    D = np.roll(I, 1, 1) - 2 * I + np.roll(I, -1, 1)
    D1 = np.roll(I, 1, 1) - I
    if OPEN: D[0] = D[-1] = 0; D1[0] = D1[-1] = 0
    A = np.vstack([D * n[:, 0], D * n[:, 1], D1 * .012]); b = -np.r_[D @ c[:, 0], D @ c[:, 1], np.zeros(m)]
    H = A.T @ A; g = A.T @ b; rho = .02
    K = np.linalg.inv(H + rho * I); z = np.zeros(m); u = np.zeros(m)
    for _ in range(900):
        x = K @ (g + rho * (z - u)); z = np.clip(x + u, lo, hi); u += x - z
    i = np.arange(len(C)) / step
    d = np.interp(i, np.arange(m + 1), np.r_[z, z[-1] if OPEN else z[0]])
    return np.clip(smooth(d, 2), -right, left)


def clearance(C, N, sign, want):
    """How far the barrier can stand from the centre line before it meets another part of the lap."""
    free = np.full(len(C), 2.); alive = np.ones(len(C), bool)
    cells = []                                                  # in pieces of the lap, each only against the points it can reach: 72 km against themselves take ten minutes
    for k in range(0, len(C), 200):
        p = C[k:k + 200]; lo, hi = p.min(0) - 95, p.max(0) + 95; cells.append((np.arange(k, k + len(p)), np.nonzero(((C > lo) & (C < hi)).all(1))[0]))
    for d in np.arange(2, 46, 1.):
        Q = C + sign * d * N; near = np.empty(len(C))
        for k, i in cells: near[k] = np.min(np.hypot(*(Q[k][:, None] - C[i][None]).transpose(2, 0, 1)), axis=1)
        alive &= near > d - .35
        free[alive] = d
    lim = np.minimum(want, np.where(free > 40, 99, free - 1.0))
    win = 6; mn = np.min([np.roll(lim, k) for k in range(-win, win + 1)], axis=0)
    return smooth(mn, 3)


# ---- houses and land

KINDS = dict(house='house detached semidetached_house terrace farm cabin bungalow static_caravan hut villa', flats='apartments residential dormitory', garage='garage garages shed kiosk toilets service transformer_tower bunker carport',
             shed='industrial warehouse manufacture hangar supermarket sports_hall construction', barn='barn farm_auxiliary stable cowshed sty', canopy='roof', church='church chapel cathedral mosque temple shrine', glass='greenhouse',
             office='hotel office commercial retail school hospital public civic university kindergarten train_station government museum')


def building_kind(t, size, town):
    """What a building is, from its tags and its name; without a hint, from the size of its ground plan."""
    name = t.get('name', '').lower()
    if 'tower' in name and size < 400 or t['building'] in ('tower', 'control_tower'): return 'tower'
    if any(k in name for k in ('pit garage', 'the pits', 'race control')) or name == 'pits': return 'pit'
    if 'hotel' in name or 'hospitality' in name or 'centre' in name or 'museum' in name: return 'office'
    for k, v in KINDS.items():
        if t['building'] in v.split(): return 'garage' if k == 'shed' and size < 60 else k
    if town: return 'flats' if size > 60 else 'garage'
    return 'garage' if size < 45 else 'house' if size < 300 else 'flats' if size < 700 else 'shed'


def guess_height(kind, size, usual, f):
    """Metres to the eaves where the map gives none: what is usual for the kind, a little different from house to house."""
    if kind == 'flats': return usual * (.95 + .5 * f)
    return dict(stand=9, house=4.6 + 1.6 * f, garage=2.5 + .5 * f, shed=min(10, 5 + size ** .5 * .07), barn=4.5 + f, canopy=4.6, church=8 + 2 * f, glass=3.2, office=max(usual, 7.5 + 4 * f), tower=15, pit=8.5)[kind]


def hexcolor(v):
    """A colour as the map has it: #rgb, #rrggbb or a name; '' if it is neither."""
    from PIL import ImageColor
    try: return '#%02x%02x%02x' % ImageColor.getrgb(v.strip().lower().replace('_', ''))[:3] if v else ''
    except ValueError: return ''


def simplify(P, eps):
    if len(P) < 4: return P
    a, b = np.array(P[0]), np.array(P[-1]); ab = b - a; L = math.hypot(*ab)
    d = [abs(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / L if L > .01 else math.dist(p, a) for p in P[1:-1]]
    k = int(np.argmax(d)) + 1
    return [P[0], P[-1]] if d[k - 1] < eps else simplify(P[:k + 1], eps)[:-1] + simplify(P[k:], eps)


def area(P): return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(P, P[1:] + P[:1])) / 2


def join_rings(parts):
    parts = [p[:] for p in parts if len(p) > 1]; rings = []
    while parts:
        r = parts.pop(0); grew = True
        while r[0] != r[-1] and grew:
            grew = False
            for i, p in enumerate(parts):
                if p[0] == r[-1]: r += p[1:]
                elif p[-1] == r[-1]: r += p[::-1][1:]
                else: continue
                parts.pop(i); grew = True; break
        if len(r) > 3: rings.append(r)
    return rings


# ---- one track
def make(cid, cfg, J):
    global OPEN
    OPEN = cfg['kind'] == 'stage'; circuit = cfg['kind'] == 'circuit'; s, w, n_, e_ = cfg['box']; lat0, lon0 = (s + n_) / 2, (w + e_) / 2
    kx, kz = 111320 * math.cos(math.radians(lat0)), 110950 + 280 * (1 - math.cos(math.radians(2 * lat0))); xy = lambda g: (round((g['lon'] - lon0) * kx, 2), round(-(g['lat'] - lat0) * kz, 2))
    if circuit:
        ways = []
        for e in J:
            t = e.get('tags', {}); word = ' '.join(str(t.get(k, '')) for k in ('name', 'raceway', 'service')).lower()
            if e['type'] != 'way' or t.get('highway') != 'raceway' or not e.get('geometry') or e['id'] in cfg.get('skip', ()) or 'pit' in word or 'kart' in word or t.get('sport', '').split(';')[0] in ('karting', 'rallycross', 'drag_racing'): continue
            pts = [xy(g) for g in e['geometry'] if g]; ways.append((e['id'], pts[::-1] if t.get('oneway') == '-1' else pts, t.get('oneway') in ('yes', '-1')))
        if not ways: raise SystemExit(f'{cid}: no race track is mapped in that box. For public roads use kind "loop" with via.')
        path = [p for p, _ in lap(ways, cfg['length'])]
    else: path = route(J, cfg if OPEN else {**cfg, 'via': [*cfg['via'], cfg['via'][0]]}, xy)
    P0 = np.array(path); P0 = P0[[i for i in range(len(P0)) if (OPEN and i == 0) or math.dist(P0[i], P0[i - 1]) > 1.2]]
    if len(P0) < 8: raise SystemExit(f'{cid}: that is hardly a road; check the points of via')
    C, L = resample(spline(P0), .75); C = smooth(C, cfg.get('smooth', 5.5 if circuit else 4.2) / .75)
    if 'hairpins' in cfg and OPEN: C = hairpins(C, cfg['hairpins'])
    if OPEN: C, L = resample(widen(resample(C, DS)[0]), DS); n = len(C); ds = L / (n - 1); T = np.gradient(C, axis=0)
    else:
        if 'least' in cfg or not circuit: C = resample(C, DS)[0]; C = np.roll(widen(np.roll(widen(C, cfg.get('least', 9)), 200, 0), cfg.get('least', 9)), -200, 0)      # no bend tighter than this
        C, L, n, ds = close_lap(cfg if 'dir' in cfg or circuit else {**cfg, 'dir': 'cw' if area([tuple(p) for p in C[::20]]) > 0 else 'ccw'}, C, xy); T = np.roll(C, -1, 0) - np.roll(C, 1, 0)
    if L > 40000: raise SystemExit(f'{cid}: {L / 1000:.0f} km is too long, 40 km is the most')
    T /= np.hypot(*T.T)[:, None]; N = np.c_[T[:, 1], -T[:, 0]]  # to the driver's left
    hd = np.unwrap(np.arctan2(T[:, 1], T[:, 0])); kap = np.gradient(hd) * 2 if OPEN else np.roll(hd, -1) - np.roll(hd, 1); kap = smooth(((kap + math.pi) % (2 * math.pi) - math.pi) / (2 * ds), 2)

    # ---- the heights of the road
    ele = Elevation(f'{RAW}/elev'); LL = lambda x, z: (lat0 - np.asarray(z) / kz, lon0 + np.asarray(x) / kx); h = smooth(ele.at(*LL(C[:, 0], C[:, 1])), 30 / ds); jumps = []
    if OPEN: h, jumps = shape_road(cfg, C, N, h, ds, xy)
    else: h = smooth(ease(h, cfg.get('steepest', .16) * ds), 12 / ds)
    base = float(h.min()); h = h - base; cross = None
    if cfg.get('bridge') and not OPEN:                          # the lap crosses itself: first time under, then over
        _, i, j = min((math.dist(C[i], C[j]), i, j) for i in range(0, n, 2) for j in range(i + 150, min(n, i + n - 150), 2)); mid = (h[i] + h[j]) / 2; k = np.arange(n)
        for c, y in ((i, mid - 3.4), (j, mid + 3.4)):
            d = np.minimum(abs(k - c), n - abs(k - c)) * ds; f = np.clip(1 - (d - 25) / 230, 0, 1); f = f * f * (3 - 2 * f); h = h * (1 - f) + (y + (h - h[c]) * .3) * f
        h = smooth(h, 6 / ds); cross = [i, j]

    # ---- the room beside it, and the racing line
    W = float(cfg.get('width', 12 if circuit else 7)); room = float(cfg.get('run', 12 if circuit else 1.6)); hw = np.full(n, W / 2); bend = np.clip(abs(smooth(np.roll(kap, 4), 6)) * 90, 0, 1); outL = outR = np.full(n, room)
    if room > 5: outL = room + np.where(smooth(kap, 8) > 0, 12 * bend, -2 * bend); outR = room + np.where(smooth(kap, 8) < 0, 12 * bend, -2 * bend)
    wl, wr = (np.maximum(hw + .5, clearance(C, N, sg, hw + smooth(o, 8))) for sg, o in ((1, outL), (-1, outR))); line = racing_line(C, N, hw - 1.35, hw - 1.35)
    if not OPEN: line = raceline.line(dict(x=C[:, 0], z=C[:, 1], w=W, line=line), 1.5 if W < 10 else 1.85)

    # ---- the land: a grid of heights and the ground seen from above
    m = cfg.get('margin', 420); x0, z0 = C.min(0) - m; x1, z1 = C.max(0) + m; G = 20.; nx, nz = int((x1 - x0) / G) + 1, int((z1 - z0) / G) + 1
    gx, gz = np.meshgrid(x0 + np.arange(nx) * G, z0 + np.arange(nz) * G); Y = ele.at(*LL(gx, gz)) - base; ker = np.array([1, 4, 6, 4, 1.]) / 16
    for _ in range(2): pad = np.pad(Y, 2, 'edge'); Y = sum(ker[i] * pad[i:i + nz, 2:-2] for i in range(5)); pad = np.pad(Y, 2, 'edge'); Y = sum(ker[i] * pad[2:-2, i:i + nx] for i in range(5))
    px = max(x1 - x0, z1 - z0) / 2048; iw, ih = int((x1 - x0) / px), int((z1 - z0) / px); img = Image.new('P', (iw, ih), CLASSES['grass']); dr = ImageDraw.Draw(img); I = lambda p: ((p[0] - x0) / px, (p[1] - z0) / px); polys = []
    for e in J:
        t = e.get('tags', {}); land, nat = t.get('landuse'), t.get('natural')
        cl = 'water' if nat == 'water' or land in ('reservoir', 'basin') else 'forest' if nat == 'wood' or land == 'forest' else 'sand' if nat in ('sand', 'beach') else 'town' if land == 'residential' else 'farm' if land == 'farmland' else 'grass' if land == 'meadow' else None
        if not cl: continue
        if e['type'] == 'way' and e.get('geometry'): polys.append((cl, [xy(g) for g in e['geometry'] if g], []))
        elif e['type'] == 'relation':
            R = lambda role: join_rings([[xy(g) for g in mm['geometry'] if g] for mm in e['members'] if mm['type'] == 'way' and mm.get('geometry') and (mm.get('role') or 'outer') == role])
            for k, r in enumerate(R('outer')): polys.append((cl, r, R('inner') if k == 0 else []))
    order = ['town', 'farm', 'grass', 'forest', 'sand', 'water']
    for cl, r, holes in sorted(polys, key=lambda p: order.index(p[0])):
        if len(r) > 2: dr.polygon([I(p) for p in r], fill=CLASSES[cl])
        for o in holes: dr.polygon([I(p) for p in o], fill=CLASSES['grass'])
    water = None
    if 'sea' in cfg:                                            # a point in the sea: from there it is filled up to the coast
        coast = Image.new('L', (iw, ih), 0); dc = ImageDraw.Draw(coast)
        for e in J:
            if e.get('tags', {}).get('natural') == 'coastline': dc.line([I(xy(g)) for g in e['geometry'] if g], fill=255, width=2)
        at = tuple(int(v) for v in I(xy(dict(lat=cfg['sea'][0], lon=cfg['sea'][1]))))
        if not (0 <= at[0] < iw and 0 <= at[1] < ih): raise SystemExit(f'{cid}: the point in the sea has to lie closer to the road')
        ImageDraw.floodfill(coast, at, 128); img.paste(CLASSES['water'], mask=coast.point(lambda v: 255 if v == 128 else 0)); sea = np.asarray(coast) == 128
        ii = np.clip(((gz - z0) / px).astype(int), 0, ih - 1), np.clip(((gx - x0) / px).astype(int), 0, iw - 1); water = -base; Y = np.where(sea[ii], water - 6, np.maximum(Y, water + 1.2))
    WID = dict(motorway=14, trunk=11, primary=9, secondary=8, tertiary=7, unclassified=5.5, residential=5.5, living_street=5, service=4, raceway=8)
    for e in J:
        t = e.get('tags', {}); q = [I(xy(g)) for g in e.get('geometry', []) if g]
        if t.get('highway') in WID and len(q) > 1 and t.get('tunnel') != 'yes': dr.line(q, fill=CLASSES['road'], width=max(1, round(WID[t['highway']] / px)), joint='curve')
    cls = np.asarray(img).copy()

    # ---- houses: those that stand clear of the road, the nearest first
    def dist(Q):
        Q = np.asarray(Q, float).reshape(-1, 2); d = np.empty(len(Q)); k = np.empty(len(Q), int)
        for a in range(0, len(Q), 600): dd = np.hypot(*(Q[a:a + 600, None] - C[None]).transpose(2, 0, 1)); k[a:a + 600] = dd.argmin(1); d[a:a + 600] = dd.min(1)
        return d, np.where(((Q - C[k]) * N[k]).sum(1) > 0, wl[k], wr[k])
    blds = []; num = lambda v: float((re.findall(r'\d+\.?\d*', v.replace(',', '.')) or [0])[0])
    for e in J:
        t = e.get('tags', {})
        if 'building' not in t or e['type'] != 'way' or not e.get('geometry') or t.get('location') == 'underground': continue
        r = [xy(g) for g in e['geometry'] if g]
        if len(r) < 4: continue
        r = simplify(r[:-1] + r[:1], .5)[:-1]
        if len(r) < 3 or abs(area(r)) < 25: continue
        if area(r) < 0: r = r[::-1]
        stand = t['building'] in ('grandstand', 'stadium', 'stands') or t.get('leisure') == 'bleachers' or 'grandstand' in t.get('name', '').lower(); kind = 'stand' if stand else building_kind(t, abs(area(r)), False)
        H = min(120, num(t.get('height', '')) or num(t.get('building:levels', '')) * 3.1); info = [kind, int(H > 0), t.get('roof:shape', '') if re.fullmatch('[a-z_-]{0,20}', t.get('roof:shape', '')) else '', hexcolor(t.get('building:colour', '')), hexcolor(t.get('roof:colour', ''))]
        blds.append((r, H or guess_height(kind, abs(area(r)), 6.5, (e['id'] % 7) / 7), int(stand), info))
    if blds:
        d, _ = dist([np.mean(b[0], 0) for b in blds]); keep = []
        for i in np.argsort(d):
            if d[i] > 450 or len(keep) >= cfg.get('buildings', 2000): break
            r = blds[i][0]; dd, lim = dist([np.array(p) * (1 - f) + np.array(q) * f for p, q in zip(r, r[1:] + r[:1]) for f in np.linspace(0, 1, max(2, int(math.dist(p, q) / 5)), endpoint=False)])
            if not (dd < lim + .6).any(): keep.append(blds[i])
        blds = keep
    bm = Image.new('L', (iw, ih), 0); db = ImageDraw.Draw(bm)
    for r, *_ in blds: db.polygon([I(p) for p in r], fill=1)
    bm = np.asarray(bm.filter(ImageFilter.MaxFilter(3)))

    # ---- trees: dense in mapped woods, a few along the verges, none on roads or roofs
    rng = np.random.default_rng(7); sp = rng.uniform((x0 + 30, z0 + 30), (x1 - 30, z1 - 30), (int((x1 - x0) * (z1 - z0) / 26), 2)); at = lambda a: a[np.clip(((sp[:, 1] - z0) / px).astype(int), 0, ih - 1), np.clip(((sp[:, 0] - x0) / px).astype(int), 0, iw - 1)]
    near = Image.new('L', (iw, ih), 0); ImageDraw.Draw(near).line([I(q) for q in C[::4]] + [I(C[-1] if OPEN else C[0])], fill=1, width=round(760 / px), joint='curve'); c = at(cls)
    p = np.select([c == 1, c == 4, c == 0], [1., .02, cfg.get('verge', .018)], 0) * (at(bm) == 0) * at(np.asarray(near)); sp = sp[rng.random(len(sp)) < p]; d, lim = dist(sp)
    ok = (d > lim + (1.6 if OPEN else 3.5)) & (rng.random(len(sp)) < np.clip(1.25 - (d - 30) / 330, .05, 1)); sp, d = sp[ok], d[ok]
    if 'treeline' in cfg:                                       # thinning out towards the timberline (metres above the lowest point)
        lo, hi = cfg['treeline']; up = Y[np.clip(((sp[:, 1] - z0) / G).round().astype(int), 0, nz - 1), np.clip(((sp[:, 0] - x0) / G).round().astype(int), 0, nx - 1)]; ok = rng.random(len(sp)) < np.clip((hi - up) / (hi - lo), 0, 1); sp, d = sp[ok], d[ok]
    most = cfg.get('trees', 16000)
    if len(sp) > most: sp = sp[np.argsort(-rng.random(len(sp)) * np.exp(-d / 260))[:most]]

    r1 = lambda a, k=2: [round(float(v), k) for v in np.ravel(a)]
    out = dict(id=cid, name=cfg['name'], place=cfg['place'], country='', since=0, osm=True, length=round(L), official=round(L), ds=round(ds, 5), x=r1(C[:, 0]), z=r1(C[:, 1]), y=r1(h), w=W, wl=r1(wl, 1), wr=r1(wr, 1), line=r1(line),
               corners=turns_at(cfg.get('turns', 8 if OPEN else 14), C, kap, not OPEN), cross=cross, tunnels=[], water=None if water is None else round(float(water), 1), street=bool(cfg.get('street', cfg['kind'] == 'loop')), run=room,
               grid=dict(x0=round(x0, 1), z0=round(z0, 1), g=G, nx=nx, nz=nz, y=[int(round(v * 10)) for v in Y.ravel()]), map=dict(w=round(iw * px, 1), h=round(ih * px, 1)),
               buildings=[[round(H, 1), q, *[round(v, 1) for p in r for v in p]] for r, H, q, _ in blds], built=[b[3] for b in blds], trees=[int(round(v)) for q in sp for v in q])
    if cfg.get('rural', cfg['kind'] == 'loop'): out.update(rural=True, calm=True)
    if OPEN: out.update(open=True, surface=cfg.get('surface', 'asphalt'), wall=cfg.get('wall', 'bank'), dry=bool(cfg.get('dry')), jumps=[[i, round(v, 1)] for i, v in jumps], start=12, finish=n - 60, **({'treeline': cfg['treeline']} if 'treeline' in cfg else {}))
    save(out, Image.fromarray(cls)); print(f"{cid}: {L:.0f} m, climb {h.max():.0f} m, tightest bend {1 / abs(kap).max():.0f} m, {len(blds)} houses, {len(sp)} trees, {os.path.getsize(f'{OUT}/{cid}.json') // 1024} kB", flush=True)


def licence():
    """Beside the tracks, as long as there are any: whose data it is."""
    ids = [c['id'] for c in json.load(open(f'{OUT}/index.json')) if c.get('osm')]; p = f'{OUT}/OSM-LICENSE.txt'
    if ids: open(p, 'w', encoding='utf-8').write(LICENCE.format(ids=', '.join(ids)))
    elif os.path.exists(p): os.remove(p)


if __name__ == '__main__':
    A = sys.argv[1:]; failed = []
    if A != ['index']:                                          # 'index' alone: only the menu's list and the licence, after files were deleted
        L = read(); ids = [a for a in A if a != '--again'] or list(L)
        for cid in ids:
            if cid not in L: raise SystemExit(f'{cid} is not in tools/osm.json')
        for cid in ids:
            try: make(cid, L[cid], fetch(cid, L[cid], '--again' in A))
            except SystemExit as err: failed.append(cid); print(err if str(err).startswith(cid) else f'{cid}: {err}', flush=True)
    overview(); licence()
    if failed: raise SystemExit(f"Not made: {', '.join(failed)}")
