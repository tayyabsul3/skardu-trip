"""Bakes real OSM road/river geometry + SRTM-derived elevation into game data.
usage: python bake.py <raw_dir> <tiles_dir> <out_dir>   (needs numpy, scipy, pillow)
World: 1 unit = 1 m of game space = 10 m of real space. x = east, z = south."""
import sys, json, math, gzip
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d, map_coordinates
from scipy.spatial import cKDTree
raw, tiles, out = sys.argv[1:4]
K, VS = 10.0, 0.14
LON0, LAT0, LON1, LAT1 = 72.55, 33.40, 76.0, 35.98
CX, CY = math.cos(math.radians(34.8)) * 111320 / K, 110950 / K
px = lambda lon: (np.asarray(lon) - LON0) * CX
pz = lambda lat: (LAT1 - np.asarray(lat)) * CY
# ---------- DEM
Z = 10; N = 2 ** Z
tx = lambda l: (np.asarray(l) + 180) / 360 * N
ty = lambda a: (1 - np.arcsinh(np.tan(np.radians(a))) / np.pi) / 2 * N
x0, x1 = int(tx(72.5)), int(tx(76.05)); y0, y1 = int(ty(36.0)), int(ty(33.35))
mos = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.float32)
for x in range(x0, x1 + 1):
    for y in range(y0, y1 + 1):
        a = np.asarray(Image.open(f'{tiles}/{x}_{y}.png').convert('RGB')).astype(np.float32)
        mos[(y-y0)*256:(y-y0+1)*256, (x-x0)*256:(x-x0+1)*256] = a[..., 0]*256 + a[..., 1] + a[..., 2]/256 - 32768
CELL = 16.0
W, H = int(px(LON1) / CELL), int(pz(LAT0) / CELL)
gx, gz = np.meshgrid(np.arange(W) * CELL, np.arange(H) * CELL)
lon, lat = LON0 + gx / CX, LAT1 - gz / CY
dem = map_coordinates(mos, [(ty(lat) - y0) * 256 - .5, (tx(lon) - x0) * 256 - .5], order=1, mode='nearest')
print('dem', W, H, dem.min(), dem.max())
q = np.clip(np.round(dem), 0, 65535).astype(np.uint16)
d = q.astype(np.int32); d[:, 1:] -= q[:, :-1].astype(np.int32); d[1:, 0] -= q[:-1, 0].astype(np.int32)
b = d.astype(np.int16).astype('<u2'); b = ((b.astype(np.int16) << 1) ^ (b.astype(np.int16) >> 15)).astype(np.uint16)
buf = np.concatenate([(b & 255).astype(np.uint8).ravel(), (b >> 8).astype(np.uint8).ravel()])
open(f'{out}/dem.bin', 'wb').write(gzip.compress(buf.tobytes(), 9))
hs = lambda x, z: map_coordinates(dem, [np.asarray(z) / CELL, np.asarray(x) / CELL], order=1, mode='nearest') * VS

def resample(P, step, extra=None):
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    keep = np.r_[True, np.diff(s) > 1e-6]; s, P = s[keep], P[keep]
    t = np.linspace(0, s[-1], int(s[-1] / step) + 1)
    r = np.c_[np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])]
    return (r, t) if extra is None else (r, t, np.interp(t, s, np.asarray(extra)[keep]))
def g(a, sg): return gaussian_filter1d(a, sg, axis=0, mode='nearest')

STEP = 8.0
def bake_route(name):
    r = json.load(open(f'{raw}/{name}.json'))['routes'][0]; c = np.array(r['geometry']['coordinates'])
    P = np.c_[px(c[:, 0]), pz(c[:, 1])]; P, t = resample(P, 5.0)
    km = t / t[-1] * r['distance'] / 1000; km0, e0 = km.copy(), g(hs(P[:, 0], P[:, 1]) / VS, 12)   # true road elevation
    P = g(P, 6); P, _, km = resample(P, STEP, km)
    for it in range(400):                       # relax hairpins and self-overlaps until rideable
        T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9
        th = np.unwrap(np.arctan2(T[:, 1], T[:, 0])); cur = np.abs(np.gradient(th)) / STEP
        bad = cur > 1 / 34
        for a, b in cKDTree(P).query_pairs(30):
            if abs(a - b) > 10: bad[a:b+1 if b-a < 150 else a+1] = True; bad[b] = True
        if not bad.any(): break
        m = np.clip(gaussian_filter1d(bad.astype(float), 5) * 4, 0, 1)[:, None]
        P = P * (1 - m) + g(P, 4) * m
        P, _, km = resample(P, STEP, km)
    h = g(hs(P[:, 0], P[:, 1]), 9)
    for _ in range(4000):                         # limit gradient
        dh = np.diff(h); lim = .15 * STEP
        if np.abs(dh).max() <= lim * 1.02: break
        e = np.clip(dh, -lim, lim) - dh; h[1:] += e * .5; h[:-1] -= e * .5
        if _ % 40 == 0: h = g(h, 1.5)
    print(name, 'it', it, 'len', len(P) * STEP / 1000, 'bad', bad.sum(), 'minR', 1 / cur.max(), 'maxgrade', np.abs(np.diff(h)).max() / STEP)
    return dict(P=P, h=h, km=km, e=np.interp(km, km0, e0))
R = {n: bake_route(n) for n in ('babusar', 'kkh')}
allP = np.concatenate([v['P'] for v in R.values()])
allT = np.concatenate([np.gradient(v['P'], axis=0) for v in R.values()]); allT /= np.linalg.norm(allT, axis=1)[:, None]
allH = np.concatenate([v['h'] for v in R.values()]); tree = cKDTree(allP)

# ---------- rivers
els = json.load(open(f'{raw}/rivers.json'))['elements']; rivers = []
key = lambda e: next(k for k in ('Indus', 'Kunhar', 'Gilgit', 'Siran', 'Haro', 'Astore') if k in str(e['tags'].get('name:en')) + str(e['tags'].get('name')) or {'Indus':'سندھ','Kunhar':'کنہار','Gilgit':'گلگت','Haro':'ہرو','Astore':'استور'}.get(k, '~') in str(e['tags'].get('name')))
RW = dict(Indus=9., Kunhar=5., Gilgit=7., Siran=4., Haro=4.5, Astore=4.5)
for nm in RW:
    ways = {e['id']: [(p['lon'], p['lat']) for p in e['geometry']] for e in els if key(e) == nm}
    ways = list(ways.values()); ch = True
    while ch:
        ch = False
        for i in range(len(ways)):
            for j in range(len(ways)):
                if i != j and ways[i][-1] == ways[j][0]:
                    ways[i] = ways[i] + ways[j][1:]; ways.pop(j); ch = True; break
            if ch: break
    for w in ways:
        w = np.array(w); P = np.c_[px(w[:, 0]), pz(w[:, 1])]
        ok = (P[:, 0] > 100) & (P[:, 1] > 100) & (P[:, 0] < W*CELL-100) & (P[:, 1] < H*CELL-100); P = P[ok]
        if len(P) < 20: continue
        P, _ = resample(P, 10.); P = g(P, 3.5) if len(P) > 20 else P; rw = RW[nm]; R0 = rw + 14
        if len(P) < 40 or tree.query(P)[0].min() > 600: continue
        for it in range(14):
            P, _ = resample(P, 10.)
            dd, ii = tree.query(P); n = np.c_[-allT[ii, 1], allT[ii, 0]]; lat_ = ((P - allP[ii]) * n).sum(1)
            side = np.where(dd < 90, np.sign(lat_), 0)
            i = 0; runs = []
            while i < len(side):
                j = i
                while j < len(side) and side[j] == side[i]: j += 1
                runs.append([i, j, side[i]]); i = j
            for a in range(1, len(runs) - 1):
                r0, r1, r2 = runs[a-1], runs[a], runs[a+1]
                if r1[2] != 0 and r0[2] == -r1[2] == r2[2] and r1[1] - r1[0] < 28: side[r1[0]:r1[1]] = r0[2]; r1[2] = r0[2]
            tgt = np.where(side * lat_ < R0, side * R0, lat_); near = dd < 60
            flip = near & (side != 0) & (np.abs(tgt - lat_) > .01)
            # leave genuine crossings: near a persistent side change, do not push
            chg = np.where((side[1:] != side[:-1]) & (side[1:] * side[:-1] < 0))[0]
            for c_ in chg: flip[max(0, c_-4):c_+6] = False
            mv = np.zeros_like(P); mv[flip] = (n * (tgt - lat_)[:, None])[flip]
            P = P + g(mv, 1.0); P = g(P, .8)
        dd, ii = tree.query(P)
        hh = np.min([hs(P[:, 0] + ox, P[:, 1] + oz) for ox in (-16, 0, 16) for oz in (-16, 0, 16)], axis=0)
        cap = np.where(dd < 70, allH[ii] - 3.2 - rw * .12, 1e9); hh = np.minimum(hh, cap)
        if hh[0] < hh[-1]: P, hh, dd = P[::-1], hh[::-1], dd[::-1]
        hh = np.minimum.accumulate(hh); hh = np.minimum(g(hh, 6), cap)
        rivers.append(dict(n=nm, rw=rw, P=P, h=hh)); print('river', nm, len(P), 'closest', dd.min(), 'under10', int((dd < 10).sum()))
# ---------- bridges
def seg(p, p2, q, q2):
    r, s = p2 - p, q2 - q; d = r[0]*s[1] - r[1]*s[0]
    if abs(d) < 1e-9: return None
    u = q - p; t = (u[0]*s[1] - u[1]*s[0]) / d; v = (u[0]*r[1] - u[1]*r[0]) / d
    return (t, v, abs(d) / (np.linalg.norm(r) * np.linalg.norm(s))) if 0 <= t < 1 and 0 <= v < 1 else None
for n, v in R.items():
    P, h, br = v['P'], v['h'], []
    tr = cKDTree(P)
    for rv in rivers:
        dd, ii = tr.query(rv['P'])
        for j in np.where(dd < 14)[0]:
            for i in range(max(0, ii[j]-2), min(len(P)-1, ii[j]+2)):
                if j+1 < len(rv['P']):
                    s = seg(P[i], P[i+1], rv['P'][j], rv['P'][j+1])
                    if s: br.append((i + s[0], (rv['rw'] + 9) / max(.45, s[2]), rv['h'][j], rv['n']))
    br = sorted({round(b[0], 1): b for b in br}.values())
    i_ = np.arange(len(h))
    for b in br:
        need = b[2] + 4.5 - np.interp(b[0], i_, h)
        if need > 0: h += need * np.exp(-((i_ - b[0]) / 16) ** 2)
    v['br'] = br; print(n, 'bridges', [(round(float(np.interp(b[0], i_, v['km']))), b[3], round(b[1])) for b in br], 'grade', np.abs(np.diff(h)).max() / STEP)
# ---------- lakes
LK = []
seen = set()
for e in json.load(open(f'{raw}/lakes.json'))['elements']:
    bd = e['bounds']; nm = e['tags'].get('name:en') or e['tags'].get('name')
    gm = e.get('geometry') or [p for m in e.get('members', []) if m.get('role') == 'outer' for p in m['geometry']]
    P = np.c_[px([p['lon'] for p in gm]), pz([p['lat'] for p in gm])]
    if np.ptp(P[:, 0]) + np.ptp(P[:, 1]) < 30 or tree.query(P)[0].min() > 900: continue
    P, _ = resample(np.r_[P, P[:1]], 8.); c = P.mean(0); lv = float(np.median(hs(P[:, 0], P[:, 1])))
    dd, ii = tree.query(P); cl = ii[dd < 60]
    if len(cl): lv = min(lv, float(allH[cl].min()) - 3)
    push = dd < 20; P[push] = allP[ii[push]] + (P[push] - allP[ii[push]]) / (dd[push][:, None] + .01) * 20
    LK.append(dict(n=nm, y=round(lv, 2), p=np.round(P, 1).ravel().tolist())); print('lake', nm, len(P), lv, dd.min())
# ---------- towns
T = [('Rawalpindi',33.5973,73.0479,1),('Taxila',33.7460,72.8397,1),('Hasan Abdal',33.8190,72.6890,1),('Haripur',33.9940,72.9340,1),('Havelian',34.0530,73.1570,.6),
('Abbottabad',34.1688,73.2215,1),('Mansehra',34.3330,73.2000,1),('Balakot',34.5480,73.3530,.8),('Kaghan',34.7760,73.5260,.5),('Naran',34.9090,73.6510,.8),
('Lulusar Lake',35.0800,73.9250,0),('Babusar Top',35.1460,74.0480,.15),('Battagram',34.6780,73.0230,.7),('Besham',34.9260,72.8760,.7),('Dasu',35.2917,73.2300,.5),
('Chilas',35.4200,74.0960,.8),('Raikot Bridge',35.4930,74.5920,.15),('Jaglot',35.6850,74.6230,.5),('Astak',35.5650,75.0700,.2),('Kachura',35.4420,75.4400,.3),('Skardu',35.2970,75.6330,1)]
for n, v in R.items():
    tr = cKDTree(v['P']); tw = []
    for nm, la, lo, sz in T:
        dd, i = tr.query([float(px(lo)), float(pz(la))])
        if dd < 460: tw.append(dict(n=nm, i=int(i), km=round(float(v['km'][i]), 1), sz=sz, el=int(v['e'][max(0, i-8):i+9].max() if nm == 'Babusar Top' else v['e'][i])))
        else: print(n, 'skip', nm, dd)
    tw.sort(key=lambda a: a['i']); print(n, [(a['n'], a['km'], a['el']) for a in tw])
    json.dump(dict(step=STEP, x=np.round(v['P'][:, 0], 2).tolist(), z=np.round(v['P'][:, 1], 2).tolist(), h=np.round(v['h'], 2).tolist(), km=np.round(v['km'], 2).tolist(), e=np.round(v['e']).astype(int).tolist(),
        bridges=[[round(float(b[0]), 2), round(float(b[1]), 1), b[3]] for b in v['br']], towns=tw), open(f'{out}/{n}.json', 'w'), separators=(',', ':'))
json.dump(dict(W=W, H=H, cell=CELL, vs=VS, k=K, lon0=LON0, lat1=LAT1, cx=CX, cy=CY, lakes=LK,
    rivers=[dict(n=r['n'], rw=r['rw'], x=np.round(r['P'][:, 0], 1).tolist(), z=np.round(r['P'][:, 1], 1).tolist(), h=np.round(r['h'], 2).tolist()) for r in rivers]), open(f'{out}/world.json', 'w'), separators=(',', ':'))

# ---------- shaded relief for the planner map
from scipy.ndimage import zoom
f = 1100 / W; e = zoom(gaussian_filter1d(gaussian_filter1d(dem, .8, 0), .8, 1), f, order=1); gy_, gx_ = np.gradient(e, 160 / f)
sh = np.clip((1 + .9 * (-gx_ * -.7 - gy_ * -.7) * 1.6) / np.sqrt(1 + (gx_**2 + gy_**2) * 2.2), 0, 1.7)
stops = np.array([[300, 178, 176, 132], [1000, 158, 163, 116], [2200, 165, 152, 112], [3300, 182, 162, 130], [4300, 214, 203, 184], [5200, 246, 244, 238], [8200, 255, 255, 255]], float)
col = np.stack([np.interp(e, stops[:, 0], stops[:, i]) for i in (1, 2, 3)], -1) * (sh[..., None] * .75 + .28)
Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).save(f'{out}/relief.jpg', quality=84); print('relief ok')
