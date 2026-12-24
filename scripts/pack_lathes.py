"""Токарные Doosan: .npz из step2mesh.py → src/assets/meshes.json.

python3 scripts/pack_lathes.py папка_с_npz      (нужны l2100, p2600, p400, p700; пакеты numpy и fast-simplification)
CATIA выгрузила станки в осях наклонной станины, поэтому модель сначала поворачивается вокруг шпинделя.
LYNX, 2600 и 700 пришли без заводской окраски: цвета тел заданы по фото из цеха и фото DN Solutions.
"""
import base64, json, os, sys
import numpy as np
import fast_simplification as fs

BLUE, WHITE, DARK, INK, GREY, STEEL, GLASS = '#93afe0', '#eceef0', '#444b55', '#2b3138', '#c9ced3', '#8f979f', '#5d7f9c'
CFG = {
    'l2100': dict(a=60, body=960, n=15000, paint={
        BLUE: [83, 84, 85, 86, 87, 88], WHITE: [75, 77, 81, 92, 93, 98, 101, 102], GREY: [103, 104, 117, 118, 119],
        DARK: [107, 78, 91, 89, 106, 25, 35, 36, 30, 66, 105, 124], INK: [37, 0, 113], GLASS: [108]}),
    'p2600': dict(a=60, body=None, n=17000, q=5, paint={
        BLUE: [111, 112, 113, 120], DARK: [94, 110, 114, 148, 151, 152, 157, 163, 188, 126, 128, 135, 166, 167, 168, 186, 136, 140, 141, 143, 144, 145, 146, 147, 150, 159, 160, 162, 177, 178, 179, 180, 181, 182, 185, 189],
        INK: [39, 88, 82, 83, 85, 86, 115, 116, 119, 121, 127, 129, 132, 133, 134], GLASS: [102]}),
    'p400': dict(a=45, body=None, n=13000, own=1, paint={GLASS: [91, 92, 93, 97, 98, 99]}),
    'p700': dict(a=45, body=None, n=18000, q=7, paint={
        BLUE: [96, 97, 152, 153, 154, 155, 156], WHITE: [114, 115, 116, 117, 119, 122], GREY: [113, 123, 124, 148, 149, 150, 151, 212, 213, 214],
        DARK: [98, 99, 160, 173, 176, 131, 134, *range(137, 145), 157, 178], INK: [80, 100, 103, 105, 108, 109, 118, 220, 218, 219, 221, 210, 110], GLASS: [159, 174, 175]}),
}
lin = lambda h: [round((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4), 3) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))]


def visible(V, F, cell=9, n=6000000):
    """Треугольники, которые видно снаружи хотя бы с одного из направлений, и их соседи."""
    rng = np.random.default_rng(0); a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    A = np.linalg.norm(np.cross(b - a, c - a), axis=1); i = np.concatenate([rng.choice(len(F), n, p=A / A.sum()), np.arange(len(F))])
    u, v = rng.random((2, len(i))); m = u + v > 1; u[m], v[m] = 1 - u[m], 1 - v[m]
    P = a[i] + u[:, None] * (b - a)[i] + v[:, None] * (c - a)[i]; seen = np.zeros(len(F), bool)
    for d in [(x, y, z) for x in (-1, 0, 1) for y in (0, .6, 1.5) for z in (-1, 0, 1) if x or y or z]:
        d = np.array(d) / np.linalg.norm(d); r = np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0)); r /= np.linalg.norm(r); w = np.cross(d, r)
        x, y, z = P @ r, P @ w, P @ d; x = ((x - x.min()) / cell).astype(int); y = ((y - y.min()) / cell).astype(int); k = x * (y.max() + 1) + y
        top = np.full(k.max() + 1, -1e9); np.maximum.at(top, k, z); seen[i[z > top[k] - 14]] = True
    q = np.unique(V.round(), axis=0, return_inverse=True)[1].reshape(-1)[F]
    hot = np.zeros(q.max() + 1, bool); hot[q[seen]] = True
    return seen | hot[q].any(1)


def pack(name, c, folder):
    d = np.load(f'{folder}/{name}.npz'); V, F, C, B = (d[k] for k in 'VFCB'); t = np.radians(c['a'])
    up = np.array([np.cos(t), np.sin(t), 0]); W = np.stack([V[:, 2], V @ up, V @ np.cross([0, 0, 1], up)], 1); lo, hi = W.min(0), W.max(0)
    mid = (lo + hi) / 2; W -= [(lo[0] + hi[0] - (c['body'] or 0)) / 2, lo[1], mid[2]]
    W[np.unique(F[np.isin(B, c['paint'].get(GLASS, []))]), 2] += 15  # стекло лежит в плоскости двери и рябит
    print(name, 'габарит', (hi - lo).round(), 'корпус', (hi - lo)[0] - (c['body'] or 0))
    col = np.array(['#8f979f'] * len(F), object)
    if c.get('own'):
        # Своя окраска STEP; сиреневым CATIA помечает неокрашенное литьё и баки
        for u in np.unique(C, axis=0):
            m = (C == u).all(1); g = [round(255 * (12.92 * x if x <= .0031308 else 1.055 * x ** (1 / 2.4) - .055)) for x in u]
            h = '#4a515a' if u[2] > .95 and u[0] < .7 else BLUE if u[2] > .8 and u[0] < .3 else '#22272e' if max(u) < .06 else '#343a43' if max(u) < .12 else DARK if max(u) < .25 else '#e6e2d5' if .7 < max(u) < .8 else '#%02x%02x%02x' % tuple(g)
            col[m] = h
    for h, ids in c['paint'].items(): col[np.isin(B, ids)] = h
    q = c.get('q', 2); W = (W / q).round() * q; small = np.array([np.linalg.norm(np.ptp(W[F[B == b]].reshape(-1, 3), 0)) < 120 for b in range(B.max() + 1)])
    F, col = F[~small[B]], col[~small[B]]; n0 = len(small[B]); keep = visible(W, F); F, col = F[keep], col[keep]; r, total, ratio = [], 0, max(0, 1 - c['n'] / len(F))
    # Листовые панели не упрощаются: в них появляются дыры
    B2 = B[~small[B]][keep]; ar = np.linalg.norm(np.cross(W[F[:, 1]] - W[F[:, 0]], W[F[:, 2]] - W[F[:, 0]]), axis=1) / 2
    cnt = np.bincount(B2, minlength=len(small)); wide = np.zeros(len(small)); np.maximum.at(wide, B2, ar); fine = ((cnt > 90) & ~((wide > 1e5) & (cnt < 1500)))[B2]
    for h, big in [(h, g) for h in sorted(set(col)) for g in (False, True) if ((col == h) & (fine == g)).any()]:
        T = W[F[(col == h) & (fine == big)]].reshape(-1, 3); u, inv = np.unique(T.round(), axis=0, return_inverse=True); f = inv.reshape(-1, 3)
        ok = lambda f: f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
        f = ok(f)
        if ratio and len(f) > 400 and big: u, f = fs.simplify(u.astype(np.float32), f.astype(np.int32), target_reduction=ratio, agg=2)
        u, inv = np.unique(u.round().astype(np.int16), axis=0, return_inverse=True); f = ok(inv.reshape(-1)[f]); ty = 'u2' if len(u) < 65536 else 'u4'; total += len(f)
        r.append(dict(c=lin(h), p=base64.b64encode(u.tobytes()).decode(), i=base64.b64encode(f.astype(ty).tobytes()).decode(), t=ty))
    print('  треугольников', n0, '→', len(F), '→', total)
    for b in {'l2100': [113], 'p2600': [82, 85, 86, 88], 'p400': [111], 'p700': [210]}[name]:
        q = W[d['F'][B == b]].reshape(-1, 3); print('  пульт', b, q.min(0).round(), q.max(0).round())
    return r


path = os.path.join(os.path.dirname(__file__), '../src/assets/meshes.json'); out = json.load(open(path))
for k, c in CFG.items(): out[k] = pack(k, c, sys.argv[1])
json.dump(out, open(path, 'w'), separators=(',', ':')); print('meshes.json', os.path.getsize(path) // 1024, 'КБ')
