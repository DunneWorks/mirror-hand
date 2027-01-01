# Mirror Hand: the fine detail of skin and cloth, painted as pictures.
#
# Why this exists: a face with one even colour looks like a doll, however good its shape is. Real skin is red where blood runs close, has pores, creases
# and short hairs, and is darker in every fold. A shirt has stitches, hems and wrinkles. Modelling all that would be far too much for a phone,
# so it is worked out here once and stored in three pictures that lie over the model. chair.py runs this; nothing to start by hand.
#
#   model/face.jpg    red: blood (half is normal), green: pores and spots (white is clean skin), blue: how much light gets into the folds
#   model/hair.jpg    red: stubble, green: brows and lashes, blue: fine lines
#   model/cloth.jpg   red: light and weave, green: the thread of the seams, blue: height of hems and seams

import math, os
import numpy as np
import bpy

FX, FY = (-84.0, 84.0), (-124.0, 236.0)       # the part of the face the pictures cover, in millimetres. game.js has the same numbers
W, H = 768, 1536
rng = np.random.default_rng(1907)


def save(path, rgb, quality=88):
    h, w = rgb.shape[:2]; im = bpy.data.images.new('p', w, h, alpha=False); im.colorspace_settings.name = 'Non-Color'
    px = np.ones((h, w, 4), np.float32); px[..., :3] = np.clip(rgb, 0, 1); im.pixels.foreach_set(px.ravel()); im.filepath_raw = path; im.file_format = 'JPEG'; im.save(quality=quality); print('painted', os.path.basename(path), round(os.path.getsize(path) / 1024), 'KB')


def blur(a, sx, sy=None):
    sy = sx if sy is None else sy; h, w = a.shape; fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.rfftfreq(w)[None]; return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * np.pi ** 2 * ((fx * sx) ** 2 + (fy * sy) ** 2)), (h, w))


def soft(shape, sx, sy=None):
    n = blur(rng.standard_normal(shape), sx, sy); return n / n.std()


def grow(a, h, w):
    """A small grid of heights, made finer."""
    y = np.linspace(0, a.shape[0] - 1, h); x = np.linspace(0, a.shape[1] - 1, w); j = np.minimum(y.astype(int), a.shape[0] - 2); i = np.minimum(x.astype(int), a.shape[1] - 2); v = (y - j)[:, None]; u = (x - i)[None]
    return (a[j][:, i] * (1 - u) + a[j][:, i + 1] * u) * (1 - v) + (a[j + 1][:, i] * (1 - u) + a[j + 1][:, i + 1] * u) * v


def daylight(z, step, reach, ways=20):
    """How much of the sky each point of a surface sees, when its neighbours stand in the way. 1 is open, 0 is the bottom of a hole."""
    n = max(4, int(reach / step)); pad = n + 1; p = np.pad(z, pad, mode='edge'); out = np.zeros_like(z); h, w = z.shape
    for k in range(ways):
        a = 2 * math.pi * (k + .5) / ways; top = np.zeros_like(z)
        for m in range(1, n + 1):
            d = reach * (m / n) ** 1.5; i, j = int(round(d * math.cos(a) / step)), int(round(d * math.sin(a) / step)); far = math.hypot(i, j) * step
            if far == 0: continue
            s = (p[pad + j:pad + j + h, pad + i:pad + i + w] - z) / far; top = np.maximum(top, s * (1 - (far / reach) ** 2))
        out += 1 / (1 + top ** 2)
    return out / ways


LAMP = (.31, .39, .87)        # where the light comes from, seen from the face, while you look at the whole mouth. game.js has the same direction (sun, in frame)


def lamp_shadow(z, gx, gy, visor, lamp=LAMP, wide=.10, rays=28, face=True):
    """What the nose, the brow and the safety glasses take away from the lamp. A dental lamp is a hand wide, so the edge of a shadow is sharp where the two touch and soft further off."""
    step = gx[0, 1] - gx[0, 0]; h, w = z.shape; x0, y0 = gx[0, 0], gy[0, 0]; glass = np.full(z.shape, np.nan); rim = np.full(z.shape, np.nan)
    def put(a, x, y, v):
        i, j = int(round((x - x0) / step)), int(round((y - y0) / step))
        if 0 <= i < w and 0 <= j < h: a[j, i] = v
    for u in np.linspace(-1, 1, 700):
        for v in np.linspace(0, 1, 160): x, y, q = visor(u, v); put(glass, x, y, q)
        for v, r in ((0, 1.3), (1, 2.6)):
            x, y, q = visor(u, v); r += 1.4 * math.exp(-(69 * u / 13) ** 2) * (v == 0)
            for dx in np.arange(-r, r + .1, .4):
                for dy in np.arange(-r, r + .1, .4):
                    if dx * dx + dy * dy <= r * r: put(rim, x + dx, y + dy, q)
    L = np.array(lamp) / np.linalg.norm(lamp); e1 = np.cross(L, (0, 1.0, .1)); e1 /= np.linalg.norm(e1); e2 = np.cross(L, e1); pad = 90; P = [np.pad(a, pad, mode='edge') if k == 0 else np.pad(a, pad, constant_values=np.nan) for k, a in enumerate((z, glass, rim))]; dark = np.zeros(z.shape)
    for k in range(rays):
        q = math.sqrt((k + .5) / rays) * wide; a = k * 2.399963; d = L + e1 * q * math.cos(a) + e2 * q * math.sin(a); solid = np.zeros(z.shape, bool); tint = np.zeros(z.shape, bool)
        for s in np.arange(1.2, 60, .7):
            i, j = int(round(d[0] * s / step)), int(round(d[1] * s / step)); ray = z + d[2] * s
            if abs(i) >= pad or abs(j) >= pad: break
            near = [p[pad + j:pad + j + h, pad + i:pad + i + w] for p in P]; solid |= face & (near[0] > ray + .35); solid |= np.abs(near[2] - ray) < 1.7; tint |= np.abs(near[1] - ray) < .8
        dark += np.where(solid, 1.0, np.where(tint, .5, 0.0))
    return dark / rays


def strokes(shape, px, pts, ang, length, wide, dark, bend=0.0):
    """Short hairs, drawn one dot after the other."""
    h, w = shape; out = np.zeros(h * w)
    n = 26; q = np.linspace(0, 1, n)[None]; a = ang[:, None] + bend * (q - .5) * (1 if np.isscalar(bend) else 1); dx = np.cumsum(np.cos(a), 1) / n * length[:, None]; dy = np.cumsum(np.sin(a), 1) / n * length[:, None]
    x = ((pts[:, :1] + dx) * px[0]).ravel(); y = ((pts[:, 1:] + dy) * px[1]).ravel(); k = (dark[:, None] * (1 - .75 * q ** 2) * length[:, None] * px[0] / n * wide).ravel(); i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - i, y - j
    for a, b, m in ((0, 0, (1 - u) * (1 - v)), (1, 0, u * (1 - v)), (0, 1, (1 - u) * v), (1, 1, u * v)):
        ok = (i + a >= 0) & (i + a < w) & (j + b >= 0) & (j + b < h); np.add.at(out, ((j + b) * w + i + a)[ok], (k * m)[ok])
    return np.clip(out.reshape(h, w), 0, 1)


def hump(v, a, b): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def face_maps(here, skin, nostril, fold, visor):
    gx, gy = np.meshgrid(np.linspace(*FX, 211), np.linspace(*FY, 451)); z = np.array([[skin(x, y) for x in gx[0]] for y in gy[:, 0]])     # every .8 mm
    step = gx[0, 1] - gx[0, 0]; near, far = daylight(z, step, 9.0), daylight(z, step, 26.0); lit = grow(near * far ** .8 * (1 - .50 * blur(lamp_shadow(z, gx, gy, visor), .7)) * (1 - .78 * blur(lamp_shadow(z, gx, gy, visor, (0, -.15, 1), 1.5, 90, False), 1.2)), H, W)
    X, Y = np.meshgrid(np.linspace(*FX, W), np.linspace(*FY, H)); A = np.abs(X); px = (W / (FX[1] - FX[0]), H / (FY[1] - FY[0])); size = (H, W)
    def spot(x, y, rx, ry, a=A): return np.exp(-((a - x) / rx) ** 2 - ((Y - y) / ry) ** 2)
    fo = np.interp(Y[:, 0], np.linspace(*FY, 200), [fold(v) for v in np.linspace(*FY, 200)])[:, None]
    # blood: cheeks, tip and wings of the nose, chin, around the mouth; less over the bone. And blotches, because no cheek is evenly red
    blot = .5 * soft(size, 40) + .35 * soft(size, 15) + .25 * soft(size, 6); blood = .62 * spot(48, 92, 20, 24) + .62 * spot(0, 104, 13, 11) + .5 * spot(15, 101, 7, 9) + .42 * spot(0, -27, 19, 13) + .26 * spot(30, 82, 26, 10) + .22 * np.exp(-((A - fo) / 5) ** 2) * hump(Y, -10, 20) * hump(Y, 112, 98) - .16 * spot(0, 128, 9, 20) - .10 * spot(50, 60, 9, 40)
    crease = np.exp(-((A - fo - .8 * np.sin(Y * .09 + np.where(X > 0, 1.3, 0))) / 1.5) ** 2) * hump(Y, -14, 14) * hump(Y, 110, 100); lit *= 1 - .20 * crease
    blood += blot * (.10 + .16 * np.clip(blood, 0, 1)); hole = np.array([[nostril(x, y) for x in gx[0]] for y in gy[:, 0]]); hole = grow(hole, H, W)
    # pores and spots
    pore = np.ones(size); cell = 1.15; n = (int((FX[1] - FX[0]) / cell), int((FY[1] - FY[0]) / cell)); ci, cj = np.meshgrid(np.arange(n[0]), np.arange(n[1])); cx = FX[0] + (ci + .5 + .42 * rng.uniform(-1, 1, ci.shape)) * cell; cy = FY[0] + (cj + .5 + .42 * rng.uniform(-1, 1, ci.shape)) * cell
    here_much = .35 + .9 * np.exp(-((np.abs(cx) - 30) / 18) ** 2 - ((cy - 98) / 16) ** 2) + .8 * np.exp(-(cx / 16) ** 2 - ((cy - 108) / 14) ** 2) + .4 * np.exp(-(cx / 22) ** 2 - ((cy + 25) / 14) ** 2); deep = np.clip(here_much, 0, 1.2) * rng.uniform(.2, 1, ci.shape) ** 1.5; jj, ii = ((cy - FY[0]) * px[1]).ravel(), ((cx - FX[0]) * px[0]).ravel(); dots = np.zeros(size); ok = (ii > 1) & (ii < W - 2) & (jj > 1) & (jj < H - 2); np.add.at(dots, (jj[ok].astype(int), ii[ok].astype(int)), deep.ravel()[ok]); pore -= 1.15 * blur(dots, .8) * (1 - .7 * hump(A, 3, 8) * hump(A, 24, 17) * hump(Y, 96, 102) * hump(Y, 160, 140))     # on the steep side of the nose a dot would be drawn out into a streak
    mole = np.zeros(size); m = 90; mx, my = rng.uniform(*FX, m), rng.uniform(*FY, m); big = rng.uniform(.25, .6, m) ** 1.0; deepm = rng.uniform(.06, .22, m)
    for a, b, r, d in zip(mx, my, big, deepm): mole = np.maximum(mole, d * np.exp(-(((X - a) / r) ** 2 + ((Y - b) / r) ** 2) ** 1.5))
    for a, b, r, d in ((-52, 66, 1.15, .62), (33, -12, .9, .5), (57, 104, .7, .45)): mole = np.maximum(mole, d * np.exp(-(((X - a) / r) ** 2 + ((Y - b) / r) ** 2) ** 2))
    pig = pore - mole + .035 * soft(size, 3) + .03 * soft(size, 22) - .9 * np.clip(1.3 * hole, 0, 1); lids = spot(31, 141, 17, 9); pig -= .12 * lids
    save(os.path.join(here, 'face.jpg'), np.dstack([np.clip(.5 + .5 * blood, 0, 1), pig, np.clip(lit, 0, 1)]))
    X, Y = np.meshgrid(np.linspace(*FX, 1024), np.linspace(*FY, 2048)); A = np.abs(X); px = (1024 / (FX[1] - FX[0]), 2048 / (FY[1] - FY[0])); size = X.shape      # hairs are thin: a finer picture
    # stubble: where a beard grows. Brows, and the line of lashes of two closed eyes behind the dark glass
    def scatter(count, x0, x1, y0, y1, chance): x, y = rng.uniform(x0, x1, count), rng.uniform(y0, y1, count); k = rng.uniform(0, 1, count) < chance(x, y); return x[k], y[k]
    def beard(x, y):
        a = np.abs(x); lipr = np.hypot(a / 42, (y - 40) / 43); up = hump(y, 78, 82) * hump(y, 97, 90) * hump(a, 40, 16) * (1 - .5 * np.exp(-(x / 2.2) ** 2)); low = hump(y, 46, 20) * hump(lipr, 1.02, 1.16) * hump(y, -92, -50); side = hump(a, 47, 54) * hump(y, 72, 40); return np.clip(np.maximum(up, np.maximum(low, side * .9)), 0, 1)
    x, y = scatter(52000, *FX, -95, 100, beard); up = y > 78; a = np.where(up, np.arctan2(-1.0, np.sign(x) * .7), np.arctan2(-1.0, x * .012)) + rng.normal(0, .35, x.size); hair = strokes(size, px, np.column_stack([x - FX[0], y - FY[0]]), a, rng.uniform(.5, 1.3, x.size), .75, rng.uniform(.35, 1, x.size)); shade = blur(np.clip(hair, 0, 1), 9); hair = np.clip(hair * .8 + .55 * shade, 0, 1)
    brow = np.zeros(size)
    for s in (-1, 1):
        n = 900; q = rng.uniform(0, 1, n) ** .9; x = 12 + 40 * q; mid = 166 + 9 * np.sin(q * 2.2) - 5 * q; y = mid + rng.normal(0, 1, n) * 2.5 * (1 - .6 * q); a = .55 - .8 * q + rng.normal(0, .13, n) + np.where(y > mid, -.35, .15); brow = np.maximum(brow, strokes(size, px, np.column_stack([s * x - FX[0], y - FY[0]]), a if s > 0 else math.pi - a, rng.uniform(4, 6.5, n) * (.75 + .5 * np.sin(q * 3)), .5, rng.uniform(.35, 1, n)))
        n = 210; q = rng.uniform(0, 1, n); x = 18 + 27 * q; y = 138.5 - 3.2 * np.sin(q * math.pi) + .5; a = -1.9 + 1.1 * q + rng.normal(0, .1, n); brow = np.maximum(brow, strokes(size, px, np.column_stack([s * x - FX[0], y - FY[0]]), a if s > 0 else math.pi - a, rng.uniform(1.5, 4.0, n), .5, rng.uniform(.25, .7, n)))
    # fine lines: around the corners of the mouth, out from the lips, across the forehead and along the big fold
    R = np.hypot(X / 40, (Y - 40) / 42); ang = np.arctan2(Y - 40, X); near_lip = np.exp(-((R - 1.14) / .12) ** 2); rad = soft((64, 2048), 5, 10); k = ((ang / (2 * math.pi) + .5) * 2047).astype(int); l = np.clip((R - .9) * 80, 0, 63).astype(int); lines = .55 * near_lip * np.clip(rad[l, k], 0, 2) + .5 * np.exp(-((A - 47) / 7) ** 2 - ((Y - 40) / 16) ** 2) * np.clip(np.sin(R * 62 + 1.6 * soft(size, 18)), 0, 1) ** 2
    lines += .30 * hump(Y, 184, 194) * np.clip(np.sin(Y * .5 + 1.9 * soft(size, 70, 40)), 0, 1) ** 10 * np.clip(.6 + .5 * soft(size, 50, 12), 0, 1) + .25 * np.clip(soft(size, 2.2, 9), 0, 2) * np.exp(-((A - 58) / 14) ** 2) + .18 * np.clip(soft(size, 9, 2.2), 0, 2) * hump(Y, -40, -58)
    save(os.path.join(here, 'hair.jpg'), np.dstack([hair, brow, np.clip(lines, 0, 1)]))


# ---- cloth
SX, SY = (-240.0, 240.0), (-420.0, 0.0)


def wrinkles():
    """The shirt lies on a chest and is pulled at the collar and the arms: long soft folds that start there, and a few short ones across."""
    X, Y = np.meshgrid(np.arange(SX[0], SX[1] + 1), np.arange(SY[0], SY[1] + 1)); z = 1.1 * soft(X.shape, 26, 34) + .35 * soft(X.shape, 9, 14); r = np.random.default_rng(77)
    for s in (-1, 1):
        for _ in range(30):
            a0 = r.uniform(-2.7, -1.15); x0, y0 = 62 + r.uniform(-8, 34), -62 - r.uniform(0, 60); L = r.uniform(28, 85); w = r.uniform(2.2, 5.5); h = r.uniform(.9, 2.6); bend = r.uniform(-.008, .008); u = (X * s - x0) * math.cos(a0) + (Y - y0) * math.sin(a0); v = -(X * s - x0) * math.sin(a0) + (Y - y0) * math.cos(a0) - bend * u * u; q = np.clip(u / L, 0, 1); on = np.sin(q * math.pi) ** .8 * ((u > 0) & (u < L)); wd = w * (.6 + .9 * q); z += on * h * (np.exp(-(v / wd) ** 2) - .45 * np.exp(-((v - 1.7 * wd) / (1.1 * wd)) ** 2))
    return z


def reader(z, x0=SX[0], y0=SY[0]):
    def at(x, y): i = min(max(x - x0, 0), z.shape[1] - 1.001); j = min(max(y - y0, 0), z.shape[0] - 1.001); a, b = int(i), int(j); u, v = i - a, j - b; return float((z[b, a] * (1 - u) + z[b, a + 1] * u) * (1 - v) + (z[b + 1, a] * (1 - u) + z[b + 1, a + 1] * u) * v)
    return at


SHIRT = (-96.0, 96.0, -150.0, -10.0); CUT = .72; LEAF = (78.0, 30.0)      # which part of the shirt the picture covers; where in it the two halves of the collar start; their size


def stitch(along, across, at, pitch=2.2):
    """A row of stitches: thread, and the little valley it pulls into the cloth."""
    d = across - at; t = (along / pitch) % 1; on = hump(t, .02, .14) * hump(t, .84, .72); return np.exp(-(d / .21) ** 2) * on, np.exp(-(d / .6) ** 2)


def cloth_map(here, folds, collar, start):
    N = 1024; out = np.ones((N, N, 3)); out[..., 1] = 0; out[..., 2] = .5; slub = .5 * soft((N, N), 26, .8) + .5 * soft((N, N), .8, 26); weave = 1 + .035 * slub + .02 * soft((N, N), 1)
    h = int(N * CUT); X, Y = np.meshgrid(np.linspace(SHIRT[0], SHIRT[1], N), np.linspace(SHIRT[2], SHIRT[3], h)); A = np.abs(X)
    i0, j0 = int(SHIRT[0] - SX[0]), int(SHIRT[2] - SY[0]); z = folds[j0:j0 + int(SHIRT[3] - SHIRT[2]) + 1, i0:i0 + int(SHIRT[1] - SHIRT[0]) + 1]; lit = grow(daylight(z, 1.0, 11.0), h, N)
    xs = np.linspace(0, 130, 1400); ys = np.array([collar(v) for v in xs]); arc = np.concatenate([[0], np.cumsum(np.hypot(np.diff(xs), np.diff(ys)))]); top = np.interp(A, xs, ys); slope = np.interp(A, xs, np.gradient(ys, xs)); off = (top - Y) / np.hypot(1, slope); run = np.interp(A, xs, arc)
    hem = hump(off, 8.2, 7.2); t1, v1 = stitch(run, off, 6.4); front = hump(A, start + 7, start + 3); t1, v1 = t1 * front, v1 * front; yoke = -84 - .20 * (A - 60); t2, v2 = stitch(A, Y - yoke, 1.3); seam = np.exp(-((Y - yoke) / .5) ** 2) * hump(A, 54, 58); t2, v2 = t2 * hump(A, 54, 58), v2 * hump(A, 54, 58)
    out[:h, :, 0] = weave[:h] * (1 - 1.25 * (1 - lit)) * (1 - .16 * v1 - .14 * v2 - .30 * seam - .10 * np.exp(-((off - 8) / .5) ** 2)); out[:h, :, 1] = np.maximum(t1, t2); out[:h, :, 2] = .5 + .16 * hem * front - .22 * v1 - .2 * v2 - .3 * seam + .12 * np.maximum(t1, t2) + .12 * hump(Y, yoke, yoke + .8) * hump(A, 54, 58)
    for k in range(2):                                                    # the two halves of the collar: along, and from the neck outwards
        a, b = int(N * (.74 + .13 * k)), int(N * (.74 + .13 * k + .12)); Q, R = np.meshgrid(np.linspace(0, LEAF[0], N), np.linspace(0, LEAF[1], b - a)); t1, v1 = stitch(Q, LEAF[1] - R, 4.6); t2, v2 = stitch(R, Q, 4.6); t1 *= Q > 4.4; t2 *= R < LEAF[1] - 4.4; v1 = v1 * hump(Q, 3.6, 4.6); v2 = v2 * hump(LEAF[1] - R, 3.6, 4.6); th, va = np.maximum(t1, t2), np.maximum(v1, v2); edge = np.minimum(LEAF[1] - R, Q); pucker = va * .0 + np.exp(-((edge - 4.6) / 2.6) ** 2) * np.sin(Q * 1.1 + R * 1.3 + 3 * soft(Q.shape, 40)) * .5
        out[a:b, :, 0] = weave[a:b] * (1 - .17 * va - .07 * np.clip(-pucker, 0, 1)) * (1 - .10 * hump(edge, .7, 0)); out[a:b, :, 1] = th; out[a:b, :, 2] = .5 - .22 * va + .12 * th + .12 * pucker
    out[..., 0] *= .92; save(os.path.join(here, 'cloth.jpg'), out, 90)
