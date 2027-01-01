# Mirror Hand: makes the jaw and the tools in Blender, and writes down where every surface is.
#
# Why this exists: the game started with stand-in teeth made from a formula, good enough to find out
# whether the cleaning is fun. This script makes the real shapes: teeth with necks, cusps and grooves,
# a gum that rises between the teeth, a plaster base, and steel tools.
# It also measures the finished model, so the tool tip in the game slides on exactly what you see.
# A better model later (bought, or made by a 3D artist) can go through the same measuring step.
#
# Run it from the game folder:   blender -b --python model/build.py
# It writes:  model/jaw.glb     what you see (teeth, gum, base, tools), with soft shadows painted into the corners
#             model/surface.js  where the surface is, for the hand: read by game.js
# For the patient with crowded front teeth:   blender -b --python model/build.py -- crooked
# It writes:  model/crooked.js  how far each front tooth is turned and moved, and where the surface is then. The straight jaw is not touched.
#
# Lengths are roughly millimetres. x is right, y is up, z is toward you (the game's directions).

import bpy, os, sys, math, json, random, time
import numpy as np
from bisect import bisect_right
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sin, cos, pi, hypot, exp, sqrt = math.sin, math.cos, math.pi, math.hypot, math.exp, math.sqrt
T0 = time.time()


def clamp(v, a, b): return max(a, min(b, v))
def sm(a, b, t): t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def spow(v, e): return math.copysign(abs(v) ** e, v)
def lerp(a, b, t): return a + (b - a) * t
def lerp3(a, b, t): return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def prof(pts):
    """A smooth curve through (height, value) points. Flat beyond both ends."""
    ys = [p[0] for p in pts]; vs = [p[1] for p in pts]; n = len(pts); ms = []
    for i in range(n):
        a, b = max(0, i - 1), min(n - 1, i + 1)
        ms.append((vs[b] - vs[a]) / (ys[b] - ys[a]))
    def f(y):
        if y <= ys[0]: return vs[0]
        if y >= ys[-1]: return vs[-1]
        i = bisect_right(ys, y) - 1; h = ys[i + 1] - ys[i]; t = (y - ys[i]) / h
        return ((2 * t ** 3 - 3 * t * t + 1) * vs[i] + (t ** 3 - 2 * t * t + t) * h * ms[i]
                + (-2 * t ** 3 + 3 * t * t) * vs[i + 1] + (t ** 3 - t * t) * h * ms[i + 1])
    return f


# ---- the arch the teeth sit on. The same numbers as in game.js: a quarter ellipse each side, then straight back.
RX, RZ = 25.0, 36.0
TAB, ARC, _TS = [], 0.0, []


def set_curve(rx, rz):
    """The table that turns a length along the arch into a place on it."""
    global RX, RZ, TAB, ARC, _TS
    RX, RZ = rx, rz; TAB = [(0.0, 0.0)]; s, px, pz = 0.0, 0.0, RZ
    for i in range(1, 401):
        u = i / 400 * pi / 2; x = RX * sin(u); z = RZ * cos(u)
        s += hypot(x - px, z - pz); TAB.append((u, s)); px, pz = x, z
    ARC = TAB[400][1]; _TS = [t[1] for t in TAB]


set_curve(RX, RZ)


def arch(ss):
    """A point on the arch, s along it from the middle, and the direction pointing out of the mouth."""
    s = abs(ss); sg = -1 if ss < 0 else 1
    if s <= ARC:
        i = clamp(bisect_right(_TS, s), 1, 400); a, b = TAB[i - 1], TAB[i]
        u = a[0] + (b[0] - a[0]) * (s - a[1]) / (b[1] - a[1])
        x = RX * sin(u); z = RZ * cos(u); gx = x / (RX * RX); gz = z / (RZ * RZ); l = hypot(gx, gz); nx, nz = gx / l, gz / l
    else:
        x = RX; z = -(s - ARC); nx, nz = 1.0, 0.0
    return sg * x, z, sg * nx, nz


# kind, width along the arch, depth, height: the same table as in game.js
HALF = [('inc', 5.4, 6, 9.5), ('inc', 5.9, 6.2, 9.5), ('can', 6.9, 7.5, 11), ('pm', 7, 8, 8.2), ('pm', 7.2, 8.4, 8), ('mol', 11, 10.2, 7.5), ('mol', 10.5, 10, 7.2)]
SMAX, TEETH, GAPS = 0.0, [], []


def set_teeth(half):
    """The row of teeth, from the middle outwards on both sides. The upper jaw is built by the same code with its own curve and its own sizes."""
    global HALF, SMAX, TEETH, GAPS
    HALF = half; SMAX = sum(t[1] for t in HALF); TEETH = []
    for sg in (-1, 1):
        s = 0.0
        for n, (kind, w, d, h) in enumerate(HALF):
            TEETH.append(dict(kind=kind, s=sg * (s + w / 2), w=w, d=d, h=h, n=n, sg=sg)); s += w
    TEETH.sort(key=lambda t: t['s'])
    GAPS = [(a['s'] + a['w'] / 2 + b['s'] - b['w'] / 2) / 2 for a, b in zip(TEETH, TEETH[1:])]


set_teeth(HALF)


class Part:
    """One piece of the model: points, faces, a colour for every point, and what it is made of."""
    def __init__(self, name, mat, kind=0, sharp=None):
        self.name, self.mat, self.kind, self.sharp = name, mat, kind, sharp
        self.v, self.f, self.tint, self.uv = [], [], [], []

    def ring(self, pts, tints=None, uvs=None):
        i0 = len(self.v); self.v.extend(pts); self.tint.extend(tints if tints else [(1, 1, 1)] * len(pts))
        if uvs: self.uv.extend([(0.0, 0.0)] * (i0 - len(self.uv))); self.uv.extend(uvs)   # where a painted surface pattern sits on this piece
        return i0

    def skin(self, a, b, n, closed=True):
        """Faces between two rings of n points that start at index a and b."""
        for i in range(n if closed else n - 1):
            j = (i + 1) % n; self.f.append((a + i, b + i, b + j, a + j))

    def fan(self, ring, centre, n, flip=False):
        for i in range(n):
            j = (i + 1) % n; self.f.append((centre, ring + j, ring + i) if flip else (centre, ring + i, ring + j))

    def tris(self):
        out = []
        for f in self.f:
            out.append((f[0], f[1], f[2]))
            if len(f) == 4: out.append((f[0], f[2], f[3]))
        return np.array(out, dtype=np.int64)

    def fix_winding(self):
        """Make every face look outward: a closed shape has positive volume when it does."""
        v = np.array(self.v); t = self.tris(); c = v.mean(axis=0); a, b, d = v[t[:, 0]] - c, v[t[:, 1]] - c, v[t[:, 2]] - c
        if np.einsum('ij,ij->i', a, np.cross(b, d)).sum() < 0: self.f = [tuple(reversed(f)) for f in self.f]

    def normals(self):
        v = np.array(self.v); t = self.tris(); fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        n = np.zeros_like(v)
        for k in range(3): np.add.at(n, t[:, k], fn)
        l = np.linalg.norm(n, axis=1); l[l == 0] = 1; return n / l[:, None]


# ---- teeth. Each is built ring by ring from the neck up, then closed with a top that carries the cusps and grooves.
def bump(x, z, x0, z0, a, sig): return a * exp(-((x - x0) ** 2 + (z - z0) ** 2) / (sig * sig))


def tooth_shape(kind, w, d, top, mes):
    """How one kind of tooth is shaped. mes is the direction along the arch that points to the middle of the mouth."""
    W, D = w / 2 * 1.03, d / 2
    S = dict(W=W, D=D, trap=0.0, notch=None, notch_in=None, cap_rings=14)
    if kind == 'inc':    # a thin blade: widest at the cutting edge, thick near the gum, hollow on the tongue side
        hr = .85; ysh = top - hr
        S.update(hr=hr, ysh=ysh, e=.82,
                 ax=prof([(2.6, .70), (4.4, .79), (6.6, .92), (8.8, 1.0), (ysh - .7, .99), (ysh, .94)]),
                 azp=prof([(2.6, .80), (4.4, .93), (6.5, .90), (9.5, .62), (ysh, .30)]),
                 azm=prof([(2.6, .80), (4.4, .96), (5.9, 1.0), (8.0, .50), (10.4, .27), (ysh, .22)]),
                 zc=prof([(2.6, -.15), (6, 0), (ysh, .35)]), n=prof([(2.6, 2.3), (7, 2.6), (ysh, 2.7)]),
                 cusp=lambda x, z: -.32 * sm(.25, 1.0, -mes * x) ** 1.5,   # the corner away from the middle is the rounder one
                 notch=lambda ux, y: .075 * (exp(-((ux - .36) / .17) ** 2) + exp(-((ux + .36) / .17) ** 2)) * sm(5.6, 8.4, y))   # two faint furrows down the front
    elif kind == 'can':  # one pointed cusp, the longest tooth
        hr = 1.2; ysh = top - hr - 1.45
        S.update(hr=hr, ysh=ysh, e=.9,
                 ax=prof([(2.6, .70), (4.4, .82), (6.8, .95), (8.8, 1.0), (ysh, .80)]),
                 azp=prof([(2.6, .80), (4.4, .92), (7, .98), (9.8, .84), (ysh, .56)]),
                 azm=prof([(2.6, .80), (4.4, .94), (6, .98), (9, .64), (ysh, .42)]),
                 zc=prof([(2.6, -.1), (ysh, .3)]), n=prof([(2.6, 2.3), (ysh, 2.4)]),
                 cusp=lambda x, z: bump(x, z, mes * .10, .05, 1.5, .52),
                 notch=lambda ux, y: .10 * (exp(-((ux - .46) / .18) ** 2) + exp(-((ux + .46) / .18) ** 2)) * sm(5.6, 9.5, y))   # the ridge down the middle of the front stands out
    elif kind == 'pm':   # two cusps: a big one toward the cheek, a small one toward the tongue, a groove between
        hr = .7; ysh = top - hr - 1.5
        S.update(hr=hr, ysh=ysh, e=.8,
                 ax=prof([(2.6, .68), (4.2, .81), (7.0, 1.0), (ysh, .88)]),
                 azp=prof([(2.6, .78), (4.2, .90), (6.2, 1.0), (ysh, .68)]),
                 azm=prof([(2.6, .78), (4.2, .88), (6.8, .98), (ysh, .78)]),
                 zc=prof([(2.6, 0), (ysh, 0)]), n=prof([(2.6, 2.3), (ysh, 2.6)]),
                 cusp=lambda x, z: (bump(x, z, 0, .40, 1.7, .45) + bump(x, z, 0, -.56, .8, .34)
                                    - .45 * exp(-((z + .12) / .15) ** 2)
                                    - .25 * (bump(x, z, .5, -.12, 1, .2) + bump(x, z, -.5, -.12, 1, .2))))
    else:                # four cusps and a cross of grooves, and a groove running down the cheek side
        hr = .7; ysh = top - hr - 1.15
        S.update(hr=hr, ysh=ysh, e=.72, trap=.04, cap_rings=18,
                 ax=prof([(2.6, .76), (4.0, .87), (7.0, 1.0), (ysh, .94)]),
                 azp=prof([(2.6, .80), (4.0, .90), (5.8, 1.0), (ysh, .84)]),
                 azm=prof([(2.6, .80), (4.0, .88), (6.8, 1.0), (ysh, .86)]),
                 zc=prof([(2.6, 0), (ysh, 0)]), n=prof([(2.6, 2.6), (ysh, 3.3)]),
                 cusp=lambda x, z: (bump(x, z, mes * .47, .50, 1.30, .36) + bump(x, z, -mes * .46, .50, 1.15, .35)
                                    + bump(x, z, mes * .47, -.50, 1.30, .34) + bump(x, z, -mes * .46, -.50, 1.20, .34)
                                    - max(.62 * exp(-(z / .17) ** 2) * (1 - .45 * x * x), .52 * exp(-(x / .15) ** 2))
                                    - .22 * bump(x, z, 0, 0, 1, .3)),
                 notch=lambda ux, y: .28 * exp(-(ux / .13) ** 2) * sm(ysh - 3.2, ysh, y), notch_in=lambda ux, y: .16 * exp(-(ux / .14) ** 2) * sm(ysh - 2.4, ysh, y))
    return S


def build_tooth(t, i, rng, name='tooth_%02d'):
    kind, w, d, h = t['kind'], t['w'], t['d'], t['h']; front = kind in ('inc', 'can')
    top = 3.4 + h + rng.uniform(-1, 1) * (.26 if front else .16); mes = -t['sg']
    S = tooth_shape(kind, w * (1 + rng.uniform(-.025, .012)), d * (1 + rng.uniform(-.04, .04)), top, mes); ysh, hr, e, cusp = S['ysh'], S['hr'], S['e'], S['cusp']
    NU, NW, NC = 56, 20, S['cap_rings']
    P = Part(name % i, 'enamel', kind=1); local = []; rings = []

    def ring_at(y, rho, lift):
        A, Zp, Zm, c0, ex = S['ax'](y) * S['W'], S['azp'](y) * S['D'], S['azm'](y) * S['D'], S['zc'](y), 2 / S['n'](y)
        pts = []
        for k in range(NU):
            th = 2 * pi * k / NU; c, sn = cos(th), sin(th); ux, uz = spow(c, ex), spow(sn, ex); xh, zh = rho * ux, rho * uz
            Z = (Zp if sn >= 0 else Zm) * zh + c0
            if S['notch'] and sn > 0 and rho == 1: Z -= S['notch'](ux, y) * uz
            if S['notch_in'] and sn < 0 and rho == 1: Z -= S['notch_in'](ux, y) * uz
            Y = y + lift + (cusp(xh, zh) * (1 - sm(.80, 1.0, rho)) if lift or rho < 1 else 0)
            pts.append((A * xh * (1 + S['trap'] * zh), Y, Z))
        return pts

    for k in range(NW): rings.append(ring_at(lerp(2.6, ysh, k / (NW - 1)), 1, 0))   # the walls
    for k in range(1, NC):                                                           # the top, rolling over from the wall
        phi = k / NC * pi / 2; rings.append(ring_at(ysh, cos(phi) ** e, hr * sin(phi) ** e))
    # every tooth sits a little differently: turned a touch, leaning a touch
    # the lower front teeth are the crowded ones: they turn and step in and out of line more than the back teeth
    yaw = rng.uniform(-1, 1) * (.14 if kind == 'inc' else .05); lean = rng.uniform(-1, 1) * .045; tip_ = rng.uniform(-1, 1) * .03; step = rng.uniform(-1, 1) * (.32 if kind == 'inc' else .14); cy, sy = cos(yaw), sin(yaw)
    ax_, az_, nx, nz = arch(t['s'])

    def world(p):
        X, Y, Z = p; X, Z = X * cy + Z * sy, -X * sy + Z * cy; Z += (Y - 4.5) * lean + step; X += (Y - 4.5) * tip_
        return (ax_ + X * nz + Z * nx, Y, az_ - X * nx + Z * nz)

    def tint(p):   # warmer near the gum, a little glassy at the cutting edge
        c = lerp3((1, 1, 1), (1.0, .90, .73), .68 * (1 - sm(4.0, 7.6, p[1])))
        return lerp3(c, (.80, .86, .96), (.78 if front else .36) * sm(top - (2.6 if front else 1.6), top - .15, p[1]))

    idx = [P.ring([world(p) for p in r], [tint(p) for p in r]) for r in rings]
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NU)
    c0 = S['zc'](ysh); pole = (0, ysh + hr + cusp(0, 0), c0); foot = (0, 2.6, S['zc'](2.6))
    P.fan(idx[-1], P.ring([world(pole)], [tint(pole)]), NU, flip=True)
    P.fan(idx[0], P.ring([world(foot)], [tint(foot)]), NU)
    P.fix_winding(); return P


# ---- the gum: a ridge along the arch that rises to a point between every two teeth and bulges a little over every root
Y_FOOT, CREST = -.8, 5.44
EMIN = {'inc': .45, 'can': .9, 'pm': .5, 'mol': .45}


def papilla(s): return sum((2.1 if abs(g) < 20 else 1.6) * exp(-((s - g) / 1.05) ** 2) for g in GAPS)   # taller between the narrow front teeth
def eminence(s): return sum(EMIN[t['kind']] * exp(-((s - t['s']) / (.30 * t['w'])) ** 2) for t in TEETH)


def build_gum(name='gum'):
    P = Part(name, 'gum', kind=2); NJ = 38; END = SMAX + 2.0; L = 6.4; DS = .36; n = int(round((END + L) / DS)); idx = []
    for i in range(-n, n + 1):
        s = i * DS; over = max(0.0, abs(s) - END); k = sqrt(max(0.0, 1 - (over / L) ** 2)); k = max(k, .02)
        x, z, nx, nz = arch(s); H = (CREST - Y_FOOT + papilla(s)) * k; em = eminence(s); pts = []; tints = []; uvs = []
        for j in range(NJ + 1):
            ph = pi * j / NJ; c, sn = cos(ph), sin(ph); cheek = c > 0
            R = ((6.6 + em * abs(sin(2 * ph)) ** 1.5) if cheek else (6.4 + .35 * em * abs(sin(2 * ph)) ** 1.5)) * k
            q = R * spow(c, 2 / 2.35); y = Y_FOOT + H * sn ** (2 / 2.35)
            pts.append((x + nx * q, y, z + nz * q))
            # three bands, as on a real gum: deeper and redder low down, firm pink above it, and a paler rim right at the teeth
            low = sm(.3 + .35 * sin(s * 1.9), 2.7 + .35 * sin(s * 1.9), y); rim = 1 - sm(.2, 1.5, Y_FOOT + H - y)
            tints.append(lerp3(lerp3((.78, .55, .62), (.955, .885, .90), low), (1, 1, 1), rim)); uvs.append((s / 16.0, j / NJ))
        idx.append(P.ring(pts, tints, uvs))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NJ + 1, closed=False)
    P.fix_winding(); return P


# ---- the plaster base the jaw stands on
def base_outline():
    def bez(p0, p1, p2, p3, n=40):
        return [tuple((1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * p1[k] + 3 * (1 - t) * t * t * p2[k] + t ** 3 * p3[k] for k in range(2)) for t in [i / n for i in range(1, n + 1)]]
    def line(a, b, n): return [(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)) for i in range(1, n + 1)]
    pts = line((-24, 17), (24, 17), 24) + line((24, 17), (35, 6), 8) + line((35, 6), (35, -14), 10)
    pts += bez((35, -14), (35, -40), (17, -47), (0, -47)) + bez((0, -47), (-17, -47), (-35, -40), (-35, -14))
    pts += line((-35, -14), (-35, 6), 10) + line((-35, 6), (-24, 17), 8)
    return [(x, -y) for x, y in pts]   # the flat edge is at the back, the round one toward you


def build_base():
    P = Part('base', 'plaster', kind=3, sharp=40); out = base_outline(); n = len(out); TOPY, LOW, B = -.2, -14.0, 1.1
    cx = sum(p[0] for p in out) / n; cz = sum(p[1] for p in out) / n
    nrm = []
    for i in range(n):
        a, b = out[i - 1], out[(i + 1) % n]; dx, dz = b[0] - a[0], b[1] - a[1]; l = hypot(dx, dz); nx, nz = dz / l, -dx / l
        if nx * (out[i][0] - cx) + nz * (out[i][1] - cz) < 0: nx, nz = -nx, -nz
        nrm.append((nx, nz))
    idx = [P.ring([(x, LOW, z) for x, z in out]), P.ring([(x, TOPY - B, z) for x, z in out])]
    for k in range(1, 7):   # the rounded top edge
        a = k / 6 * pi / 2; idx.append(P.ring([(x - nx * B * (1 - cos(a)), TOPY - B + B * sin(a), z - nz * B * (1 - cos(a))) for (x, z), (nx, nz) in zip(out, nrm)]))
    inner = [(x - nx * B, z - nz * B) for (x, z), (nx, nz) in zip(out, nrm)]
    for k in range(1, 20):  # the flat top, in rings, so the soft shadow of the gum has points to sit on
        f = 1 - k / 20; idx.append(P.ring([(cx + (x - cx) * f, TOPY, cz + (z - cz) * f) for x, z in inner]))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, n)
    P.fan(idx[-1], P.ring([(cx, TOPY, cz)]), n, flip=True); P.fan(idx[0], P.ring([(cx, LOW, cz)]), n)
    P.fix_winding(); return P


# ---- the body the teeth stand on, as the game shows it. The gum runs down into it without a seam, it is round where a hand
# would hold it, and it stands on a slim white foot with a fine groove above it, like a good training model.
def soft_outline(grow):
    pts = base_outline()
    for _ in range(4): pts = [q for (x0, z0), (x1, z1) in zip(pts, pts[1:] + pts[:1]) for q in ((lerp(x0, x1, .25), lerp(z0, z1, .25)), (lerp(x0, x1, .75), lerp(z0, z1, .75)))]   # cut every corner four times: round
    n = len(pts); seg = [hypot(pts[(i + 1) % n][0] - pts[i][0], pts[(i + 1) % n][1] - pts[i][1]) for i in range(n)]; total = sum(seg); M = 168; out = []; i = 0; run = 0.0
    for k in range(M):   # the same way round, in even steps
        want = total * k / M
        while run + seg[i] < want: run += seg[i]; i += 1
        t = (want - run) / max(1e-9, seg[i]); q = pts[(i + 1) % n]; out.append((lerp(pts[i][0], q[0], t), lerp(pts[i][1], q[1], t)))
    nrm = []; cx = sum(p[0] for p in out) / M; cz = sum(p[1] for p in out) / M
    for k in range(M):
        a, b = out[k - 2], out[(k + 2) % M]; dx, dz = b[0] - a[0], b[1] - a[1]; l = hypot(dx, dz); nx, nz = dz / l, -dx / l
        if nx * (out[k][0] - cx) + nz * (out[k][1] - cz) < 0: nx, nz = -nx, -nz
        nrm.append((nx, nz))
    return [(x + nx * grow, z + nz * grow) for (x, z), (nx, nz) in zip(out, nrm)], nrm


def build_body(name='base', mat='plaster'):
    P = Part(name, mat, kind=3, sharp=50); out, nrm = soft_outline(1.6); n = len(out); idx = []
    cx = 0.0; cz = 12.0; end = SMAX + 2.0; line = np.array([arch(-end + i * .5)[:2] for i in range(int(end * 4) + 1)]); rim = np.array(out)
    DEEP, PINK, FOOT = (.64, .22, .26), (.84, .50, .51), (.86, .87, .85)   # amounts of light, not colours as the eye sees them
    WIDE, DROP = 6.2, 6.0
    def at(off, y, tint): idx.append(P.ring([(x + nx * off, y, z + nz * off) for (x, z), (nx, nz) in zip(out, nrm)], [tint] * n))
    at(-1.0, -14.0, FOOT); at(.35, -13.7, FOOT); at(.8, -13.0, FOOT); at(.8, -10.2, FOOT); at(.5, -9.55, FOOT); at(-.1, -9.3, FOOT)
    dim = tuple(c * .55 for c in PINK); at(-.75, -9.2, dim); at(-.75, -8.85, dim); at(-.15, -8.7, PINK); at(0, -8.2, PINK); at(0, -7.2, PINK)
    steps = [(1 - cos(pi / 2 * k / 9)) * .17 for k in range(0, 10)]; g = steps[-1]
    while g < .97: g += .024; steps.append(min(g, .975))
    for g in steps:
        pts, tints = [], []
        for x, z in out:
            x, z = cx + (x - cx) * (1 - g), cz + (z - cz) * (1 - g); e = float(np.sqrt(((rim - (x, z)) ** 2).sum(1)).min()) if g > 0 else 0.0; d = float(np.sqrt(((line - (x, z)) ** 2).sum(1)).min())
            k = clamp(1 - e / WIDE, 0, 1); near = sm(10.5, 5.6, d); y = -.2 + 1.0 * near - DROP * (1 - sqrt(max(0.0, 1 - k * k)))
            pts.append((x, y, z)); tints.append(lerp3(PINK, DEEP, near * .8))
        idx.append(P.ring(pts, tints))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, n)
    P.fan(idx[-1], P.ring([(cx, -.2, cz)], [PINK]), n, flip=True); P.fan(idx[0], P.ring([(cx, -14.0, cz)], [FOOT]), n)
    P.fix_winding(); return P


# ---- the steel tray the model stands on: a flat plate with a rolled rim. It runs off the sides of a phone screen; you see its back rim.
def build_tray():
    P = Part('tray', 'tray', sharp=50); HX, ZB, ZF, RC = 78.0, -50.0, 190.0, 14.0; out = []
    for cx, cz, a0 in ((HX - RC, ZF - RC, 0), (-HX + RC, ZF - RC, 1), (-HX + RC, ZB + RC, 2), (HX - RC, ZB + RC, 3)):   # a rectangle with round corners
        for k in range(13):
            a = (a0 + k / 12) * pi / 2; out.append((cx + RC * cos(a), cz + RC * sin(a)))
    n = len(out); cx = sum(p[0] for p in out) / n; cz = sum(p[1] for p in out) / n; nrm = []
    for i in range(n):
        a, b = out[i - 1], out[(i + 1) % n]; dx, dz = b[0] - a[0], b[1] - a[1]; l = hypot(dx, dz); nx, nz = dz / l, -dx / l
        if nx * (out[i][0] - cx) + nz * (out[i][1] - cz) < 0: nx, nz = -nx, -nz
        nrm.append((nx, nz))
    def at(off, y): return [(x + nx * off, y, z + nz * off) for (x, z), (nx, nz) in zip(out, nrm)]
    PLATE, RIM, FOOT = -14.0, -8.6, -15.3
    prof_ = [(-1.0, FOOT), (0.0, FOOT + .6), (.25, RIM - .9)] + [(.25 - .9 + .9 * cos(pi * k / 6) , RIM - .9 + .9 * sin(pi * k / 6)) for k in range(1, 7)]   # outer wall, then the rolled rim
    prof_ += [(-2.2, RIM - 2.2), (-4.2, PLATE + 1.3), (-5.4, PLATE + .35), (-7.0, PLATE)]                                                                     # the inner wall slopes down into the plate
    idx = [P.ring(at(o, y)) for o, y in prof_]
    for f in (.75, .5, .25): idx.append(P.ring([(cx + (x - cx) * f, PLATE, cz + (z - cz) * f) for x, y, z in at(-7.0, PLATE)]))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, n)
    P.fan(idx[-1], P.ring([(cx, PLATE, cz)]), n, flip=True); P.fan(idx[0], P.ring([(cx, FOOT, cz)]), n)
    P.fix_winding(); return P


# ---- soft shadow in the corners: for every point, how much of the sky above it is blocked by the model nearby
def paint_shadow(parts, reach=11.0, rays=30, floor=.42, only=None):
    verts, polys = [], []
    for p in parts:
        o = len(verts); verts.extend(Vector(v) for v in p.v); polys.extend(tuple(o + i for i in f) for f in p.f)
    tree = BVHTree.FromPolygons(verts, polys)
    rng = random.Random(7); dirs = []
    for i in range(rays):   # directions spread over the half ball above a point, more of them straight up than sideways
        u, v = (i + .5) / rays, (i * 0.61803398875) % 1; r = sqrt(u); a = 2 * pi * v
        dirs.append((r * cos(a), r * sin(a), sqrt(1 - u)))
    dirs = np.array(dirs)
    for p in (only if only is not None else parts):   # only: shade these pieces, with all of them in the way
        V = np.array(p.v); N = p.normals(); p.ao = []
        for vi in range(len(V)):
            n = N[vi]; t = np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0)); t /= np.linalg.norm(t); b = np.cross(n, t)
            D = dirs[:, 0:1] * t + dirs[:, 1:2] * b + dirs[:, 2:3] * n; o = Vector(V[vi] + n * .06); occ = 0.0
            for d in D:
                hit = tree.ray_cast(o, Vector(d), reach)
                if hit[0] is not None: occ += (1 - hit[3] / reach) ** 1.5
            p.ao.append(lerp(floor, 1.0, (1 - occ / rays) ** 1.4))
    return tree, polys


# ---- where the surface is, for the hand. The same grid as game.js used for its formula teeth.
S0, DS, NS, Y0, DY, NY = -54.0, .4, 271, 3.4, .3, 36


def measure(parts):
    verts, polys, kinds = [], [], []
    for p in parts:
        o = len(verts); verts.extend(Vector(v) for v in p.v)
        for f in p.f: polys.append(tuple(o + i for i in f)); kinds.append(p.kind)
    tree = BVHTree.FromPolygons(verts, polys); sides = []
    for side in (0, 1):   # 0 is the tongue side, 1 the lip and cheek side
        sg = -1 if side else 1; Q = []; K = []; G = []
        for i in range(NS):
            x, z, nx, nz = arch(S0 + i * DS)
            for j in range(NY):   # walk from 12 mm off the arch line toward it, until something is in the way
                y = Y0 + j * DY; o = Vector((x - sg * nx * 12, y, z - sg * nz * 12)); d = Vector((sg * nx, 0, sg * nz))
                hit = tree.ray_cast(o, d, 12.5)
                if hit[0] is None: Q.append(-9999); K.append(0)
                else: Q.append(int(round((12 - hit[3]) * 100))); K.append(kinds[hit[2]])
            # the gum line in this column: the height where the gum stops being the first thing in the way, found to a hair
            col = K[-NY:]; j0 = 0
            while j0 < NY and col[j0] == 2: j0 += 1
            lo, hi = Y0 + (j0 - 1) * DY, Y0 + j0 * DY
            if 0 < j0 < NY:
                for _ in range(8):
                    mid = (lo + hi) / 2; hit = tree.ray_cast(Vector((x - sg * nx * 12, mid, z - sg * nz * 12)), Vector((sg * nx, 0, sg * nz)), 12.5)
                    if hit[0] is not None and kinds[hit[2]] == 2: lo = mid
                    else: hi = mid
            G.append(int(round((lo + hi) / 2 * 100)))
        sides.append(dict(q=Q, k=''.join(str(k) for k in K), g=G))
    return sides


# ---- hand the parts to Blender and save
def to_blender(parts, mats):
    for p in parts:
        me = bpy.data.meshes.new(p.name); me.from_pydata([(x, -z, y) for x, y, z in p.v], [], p.f); me.update()
        if p.sharp: me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(p.sharp))
        else: me.shade_smooth()
        ao = getattr(p, 'ao', None)
        if ao:   # the tools carry no painted shadow, so they get no colour at all: that keeps the file small
            col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); flat = []
            for (r, g, b), a in zip(p.tint, ao): flat.extend((r * a, g * a, b * a, 1.0))
            col.data.foreach_set('color', flat); me.color_attributes.active_color = col
        if p.uv:   # a face that closes a turned shape gets its last corner one whole turn further on, so the pattern does not smear back across it
            uv = p.uv + [(0.0, 0.0)] * (len(p.v) - len(p.uv)); layer = me.uv_layers.new(name='UVMap')
            for poly in me.polygons:
                us = [uv[me.loops[li].vertex_index][0] for li in poly.loop_indices]; wrap = max(us) - min(us) > .5
                for li in poly.loop_indices:
                    u, v = uv[me.loops[li].vertex_index]; layer.data[li].uv = (u + 1 if wrap and u < .5 else u, v)
        me.materials.append(mats[p.mat]); ob = bpy.data.objects.new(p.name, me); bpy.context.scene.collection.objects.link(ob)


# ---- crowded lower front teeth: too wide for the room they have, so they turn and slide over each other.
# One patient has them. There is no second model to load: game.js moves the points of the straight teeth by these numbers, with the same sums as bend_tooth and
# bend_gum, and only the map of the surface is measured again. If you change a sum here, change it in game.js (bend) as well.
# tooth: turn in radians, step outward in mm, lean sideways, times as wide, slide along the arch in mm (to the right), taller in mm. Made up by eye, not from a dental source.
CROOK = {4: (.20, .85, .05, 1.06, .3, .1), 5: (-.34, -1.25, -.07, 1.20, .45, -.35), 6: (.27, 1.35, .06, 1.20, .25, .45), 7: (-.20, -1.05, -.05, 1.18, .15, -.25),
         8: (.38, 1.15, -.09, 1.20, -.55, .35), 9: (-.20, -.35, -.03, 1.06, -.1, 0), 10: (.15, -.4, 0, 1.0, 0, 0)}


def bend_tooth(p, i):
    yaw, step, tip, wider, slide, taller = CROOK[i]; ax, az, nx, nz = arch(TEETH[i]['s']); cy, sy = cos(yaw), sin(yaw); out = []
    for x, y, z in p.v:
        dx, dz = x - ax, z - az; X = (dx * nz - dz * nx) * wider; Z = dx * nx + dz * nz
        if y > 4.5: y = 4.5 + (y - 4.5) * (1 + taller / 8)
        X, Z = X * cy + Z * sy + (y - 4.5) * tip + slide, -X * sy + Z * cy + step
        out.append((ax + X * nz + Z * nx, y, az - X * nx + Z * nz))
    p.v = out


def shift(s): return sum(c[1] * exp(-((s - TEETH[i]['s'] - c[4]) / (.42 * TEETH[i]['w'])) ** 2) for i, c in CROOK.items())


def bend_gum(p):   # the gum goes a part of the way with the tooth that stands in it
    line = [(S0 + k * DS,) + arch(S0 + k * DS) for k in range(NS)]; L = np.array([(l[1], l[2]) for l in line]); out = []
    for x, y, z in p.v:
        s, ax, az, nx, nz = line[int(((L - (x, z)) ** 2).sum(1).argmin())]; s += (x - ax) * nz - (z - az) * nx; d = .6 * shift(s) * sm(.8, 4.6, y); out.append((x + nx * d, y, z + nz * d))
    p.v = out


def main_crooked():
    rng = random.Random(1907); teeth = [build_tooth(t, i, rng) for i, t in enumerate(TEETH)]; gum = build_gum()
    for i in CROOK: bend_tooth(teeth[i], i)
    bend_gum(gum); sides = measure(teeth + [gum]); row = []
    for i, t in enumerate(TEETH): c = CROOK.get(i, (0, 0, 0, 1, 0, 0)); row.append(dict(s=round(t['s'] + c[4], 3), w=round(t['w'] * c[3] * cos(c[0]), 3)))
    with open(os.path.join(HERE, 'crooked.js'), 'w') as f:
        f.write('// Written by model/build.py -- crooked. The crowded front teeth of one patient: how the straight teeth are moved, and where the surface is then.\n')
        f.write('window.JAW_CROOKED = ' + json.dumps(dict(move=[dict(i=i, s=round(TEETH[i]['s'], 3), w=TEETH[i]['w'], by=c) for i, c in CROOK.items()], teeth=row, sides=sides), separators=(',', ':')) + ';\n')
    print('crooked.js written in', round(time.time() - T0, 1), 's')


def main():
    if 'crooked' in sys.argv: return main_crooked()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rng = random.Random(1907)
    teeth = [build_tooth(t, i, rng) for i, t in enumerate(TEETH)]; gum = build_gum(); base = build_body()
    jaw = teeth + [gum, base]
    print('built', sum(len(p.v) for p in jaw), 'points in', round(time.time() - T0, 1), 's'); sys.stdout.flush()
    paint_shadow(jaw)
    print('shadow painted', round(time.time() - T0, 1), 's'); sys.stdout.flush()
    sides = measure(teeth + [gum])
    with open(os.path.join(HERE, 'surface.js'), 'w') as f:
        f.write('// Written by model/build.py. Where the surface of the jaw model is, measured from the model itself.\n')
        f.write('window.JAW = ' + json.dumps(dict(S0=S0, DS=DS, NS=NS, Y0=Y0, DY=DY, NY=NY, sides=sides,
                teeth=[dict(kind=t['kind'], s=round(t['s'], 3), w=t['w']) for t in TEETH]), separators=(',', ':')) + ';\n')
    from tools import build_tools
    jaw += build_tools(Part, arch) + [build_tray()]
    mats = {}
    for name in ('enamel', 'gum', 'plaster', 'steel', 'rubber', 'ring', 'grip', 'mark', 'tray'):
        mats[name] = bpy.data.materials.new(name)
    to_blender(jaw, mats)
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, 'jaw.glb'), export_format='GLB', export_yup=True, export_vertex_color='ACTIVE',
                              export_all_vertex_colors=False, export_texcoords=True, export_cameras=False, export_lights=False,
                              export_animations=False, export_skins=False, export_morph=False)
    print('saved', round(os.path.getsize(os.path.join(HERE, 'jaw.glb')) / 1024), 'KB in', round(time.time() - T0, 1), 's')


sys.path.insert(0, HERE)
if __name__ == '__main__': main()
