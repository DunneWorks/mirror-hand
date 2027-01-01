# Mirror Hand: the patient in the chair, as you see them from the stool.
#
# Why this exists: the game floated a camera to the best spot in front of every tooth. Nobody who cleans teeth has that.
# They sit beside or behind somebody who lies down, and look into an open mouth from there. So this makes what is around
# the teeth: the upper row with its palate, the cheeks, the floor, the tongue, and the lower half of a face.
# First it was a ring and a cloth without a face. That looked like a hole. So now there is the lower half of a face, and since January 2027 with colours and light taken from photographs: deeper towards the throat, because that is what gives a mouth its depth. Never black.
#
# Run it from the game folder:   blender -b --python model/chair.py
# It writes:  model/chair.glb    up_tooth_00..13, up_gum, palate (in the upper jaw's own space, built like a lower jaw: game.js turns them over)
#                                cheek, fold, floor, tongue, face, rest, glasses, bib (in the space of the lower jaw)
#             model/face.jpg, hair.jpg, cloth.jpg   the fine detail of skin and cloth (paint.py)
#             model/upper.js     where the surface of the upper teeth is, measured from the model, for the hand
#
# The lower jaw and the tools stay as they are (build.py). Lengths are roughly millimetres: x to the patient's left, y from the
# lower teeth up towards the nose, z from the throat out through the lips. The patient lies down, so z points at the ceiling.

import bpy, os, sys, math, random, time, json
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build as B
import mouth as M
import paint
from build import Part, sm, lerp, lerp3, clamp, spow

sin, cos, pi, exp = math.sin, math.cos, math.pi, math.exp
T0 = time.time()
light = M.light
CY = 40.0                                        # the middle of the open mouth


def lip(t, grow=0.0):
    """The line the ring follows around the lips, set back at the corners of the mouth."""
    c, s = cos(t), sin(t); x = (34 + grow) * spow(c, .93) + 2.6 * exp(-(s / .16) ** 2) * (1 if c > 0 else -1); p = ((35 if s > 0 else 34) + grow) * spow(s, .97)
    return (x, CY + p * .983, 45 - p * .11 - (abs(x) / 33) ** 2 * 17)


def face(P, toward):
    """Turn the faces of an open surface so that most of them look at a point."""
    v = np.array(P.v); tri = np.array([f[:3] for f in P.f]); a, b, c = v[tri[:, 0]], v[tri[:, 1]], v[tri[:, 2]]
    n = np.cross(b - a, c - a); m = np.array(toward) - (a + b + c) / 3
    if (n * m).sum() < 0: P.f = [tuple(reversed(f)) for f in P.f]


# ---- the mouth from the inside
def shell(t, k):
    """The inside of the cheeks: k 0 is the ring, 1 the soft end behind the tongue. A rounded box around both rows, so the gum comes out of it where a real fold would be."""
    c, s = cos(t), sin(t); L = lip(t); z = lerp(L[2] - 1.0, -41.0, k ** .9)
    wide = lerp(39.5, 27.0, sm(-4, -38, z)); low = .1 + 2.2 * sm(-12, -34, z); high = 41.2 + .63 * (z + 27) - .8
    mid, half = (low + high) / 2, (high - low) / 2; x = wide * spow(c, .55); y = mid + half * spow(s, .62)
    if s > 0: y += 15.0 * (1 - abs(x) / wide) ** .7 * sm(30, 12, z) * sm(-40, -24, z)      # above the palate it makes room: the palate is a piece of its own
    j = sm(0, .16, k); x, y = lerp(L[0], x, j), lerp(L[1], y, j)
    e = sm(.84, 1.0, k); q = math.sqrt(max(0.0, 1 - e * e)); x *= q; y = lerp(21.0, y, q)   # and closes in a round end
    return (x, y, z - 24.0 * sm(-27, -40, z) * exp(-((x / 15.0) ** 2 + ((y - 17.0) / 14.0) ** 2) ** 1.4))   # which opens in the middle: the way down the throat. With a flat wall there the tongue ended like a plate on a shelf


def build_cheek():
    P = Part('cheek', 'cheek'); NT, NK = 120, 66; idx = []
    under = [lip(2 * pi * i / NT, .9) for i in range(NT)]; idx.append(P.ring([(x, y, z - .5) for x, y, z in under], [light((.50, .31, .32))] * NT, [((p[1] + .7 * p[0]) / 14, (p[2] + .7 * p[0]) / 14) for p in under]))      # a strip that reaches under the lip. Without it a line of the room showed between lip and cheek when you look along them
    for j in range(NK + 1):
        k = j / NK; pts = [shell(2 * pi * i / NT, k) for i in range(NT)]; deep = sm(14, -36, pts[0][2])
        idx.append(P.ring(pts, [light(lerp3(lerp3(lerp3((.56, .36, .37), (.95, .70, .69), sm(.0, .07, k)), (.55, .345, .355), deep), (.30, .145, .15), sm(-42, -60, p[2]))) for p in pts], [((p[1] + .7 * p[0]) / 14, (p[2] + .7 * p[0]) / 14) for p in pts]))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NT)
    face(P, (0, 30, 10)); return P


# ---- the palate, in the upper jaw's own space: a vault between the teeth, with the soft ridges behind the front teeth and the line down the middle
def build_veil():
    """The soft palate: it hangs from the back edge of the hard palate, arches over the tongue and has the little drop in the middle. Kept plain and soft; it is there so the palate does not end in a cut edge."""
    w, zb, zf = M.inner_width(); P = Part('veil', 'palate'); NU, NV = 72, 22; idx = []; Z0 = zb - 12.0; half = w(zb) + 1.2
    for i in range(NV + 1):
        v = i / (NV - 3); roll = clamp((v - 1) * (NV - 3) / 3, 0, 1); v = min(v, 1.0); pts, tints, uvs = [], [], []
        for j in range(NU + 1):
            u = lerp(-1, 1, j / NU); a = abs(u); x = u * half; x0, y0, z0 = M.up((x, .5 - 9.7 * max(0.0, 1 - a ** 2.6) ** .8, Z0 + 2.5))
            drop = exp(-(abs(x) / 3.1) ** 2.6); edge = lerp(28.0, 3.0, a ** 2.3) - 5.5 * drop; back = -43.5 + 5.0 * a ** 2
            y = lerp(y0, edge, v) + 1.2 * roll; z = lerp(z0, back, sm(0, 1, v) * .6 + .4 * v) + 1.7 * drop * sm(.55, .9, v) * (1 - roll) - 3.2 * roll
            far = sm(.5, .95, a); pts.append((x * (1 + .22 * far), y, z - 7.0 * far)); tints.append(light(lerp3(lerp3((.60, .345, .345), (.36, .18, .185), drop * sm(.4, .9, v)), (.44, .235, .24), clamp(.8 * roll + far, 0, 1)))); uvs.append((x / 14, y / 14))
        idx.append(P.ring(pts, tints, uvs))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NU + 1, closed=False)
    face(P, (0, 20, 60)); return P


def build_palate():
    w, zb, zf = M.inner_width(); P = Part('palate', 'palate'); NU, NZ = 56, 76; idx = []; Z0, Z1 = zb - 12.0, zf + 1.0
    for i in range(NZ + 1):
        z = lerp(Z0, Z1, i / NZ); half = max(.4, w(min(z, zf - .05)) + 1.2); H = 13.5 * sm(Z1 + 1, Z1 - 26, z) * lerp(.72, 1, sm(Z0, Z0 + 22, z)); pts, tints, uvs = [], [], []
        for j in range(NU + 1):
            u = lerp(-1, 1, j / NU); a = abs(u); x = u * half; y = .9 - H * (1 - a ** 2.6) ** .8 if a < 1 else .9
            front = Z1 - z; ridge = 0.0                                   # the ridges: three or four soft arcs on each side, none the same as its neighbour
            for n, (at, tall, bow) in enumerate(((6.5, .55, 1.5), (9.8, .62, 2.6), (13.2, .55, 3.4), (16.8, .36, 4.0))):
                side = 1 if u > 0 else -1; c = at + bow * a ** 1.5 + .7 * sin(a * 7 + n * 2.1 + side); ridge += tall * exp(-((front - c) / .85) ** 2) * sm(.05, .16, a) * sm(.86, .55, a + .05 * n * (side > 0))
            seam = .42 * exp(-(x / .75) ** 2) * sm(2.0, 7.0, front) + .9 * exp(-((x / 1.5) ** 2 + ((front - 3.6) / 2.2) ** 2))
            pts.append((x, y + ridge + seam, z)); soft = sm(Z0 + 24, Z0 + 4, z)
            tints.append(light(lerp3(lerp3((.96, .76, .74), (.92, .66, .65), a ** 3), (.66, .38, .37), soft))); uvs.append((x / 14, z / 14))
        idx.append(P.ring(pts, tints, uvs))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NU + 1, closed=False)
    face(P, (0, 60, 10)); return P


# ---- the fold where the upper gum goes over into the lip and the cheek. Without it you look past the gum onto the back of the palate as soon as the lip is pulled up.
# One edge sits in the gum and stays, the other sits in the cheek and goes along with it: how much is written into the second texture number, and game.js reads it there
def build_fold(upper=True):
    P = Part('fold' if upper else 'fold_low', 'fold'); put = M.up if upper else (lambda p: p); rim = np.linspace(.04, pi - .04, 161) + (0 if upper else pi); NU, NV = 120, 16; END = B.SMAX + 1.0; grid = np.array([[shell(tt, kk) for kk in np.linspace(0, .7, 57)] for tt in rim]).reshape(-1, 3); inner, outer = [], []
    for i in range(NU + 1):
        s = lerp(-END, END, i / NU); x, z, nx, nz = B.arch(s); inner.append(put((x + nx * 5.0, 2.2, z + nz * 5.0))); aim = np.array(put((x + nx * 15, -1.0, z + nz * 15))); outer.append(grid[((grid - aim) ** 2).sum(1).argmin()])
    outer = np.array(outer); soft = np.pad(outer, ((6, 6), (0, 0)), 'edge'); outer = np.array([np.average(soft[i:i + 13], axis=0, weights=[exp(-((q - 6) / 3.0) ** 2) for q in range(13)]) for i in range(NU + 1)]); deep = np.array(put((0, -1, 0))) - np.array(put((0, 0, 0))); idx = []
    for i in range(NU + 1):
        pts, tints = [], []
        for j in range(NV + 1):
            v = j / NV; pts.append(tuple(np.array(inner[i]) * (1 - v) + outer[i] * v + deep * (3.6 * sin(pi * v ** .7)))); tints.append(light(lerp3((.90, .62, .64), (.93, .62, .62), v)))
        idx.append(P.ring(pts, tints, [(i / NU * 9, j / NV) for j in range(NV + 1)]))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NV + 1, closed=False)
    face(P, (0, 30, 60)); return P


# ---- the tongue: a muscle, not a plank. It has a narrow rounded tip behind the lower front teeth, is widest between the molars, arches up in the middle
# and falls away into the throat. It lies a little to one side, as nobody holds it perfectly straight
def build_tongue():
    w, zb, zf = M.inner_width(); P = Part('tongue', 'tongue'); NU, NZ = 64, 96; idx = []; Z0, Z1 = -60.0, zf - 5.0; L = Z1 + 46.0
    arch_of = through([(0, 4.6), (.06, 6.4), (.18, 8.2), (.33, 11.0), (.48, 13.6), (.6, 14.2), (.72, 13.2), (.86, 10.6), (1, 6.4), (1.18, -3.0)])      # how high the back of it lies, from the tip to the throat
    for i in range(NZ + 1):
        q = (i / NZ) ** .999; z = lerp(Z0, Z1, 1 - (1 - q) ** 1.35); front = Z1 - z; f = front / L                          # more rows towards the tip, where it bends most
        round_ = (1 - (1 - clamp(front / 27, 0, 1)) ** 2.25) ** .62; half = max(.25, (min(w(clamp(z, zb, zf)), 19.6) - 1.5) * round_ * (1 - .05 * sm(.45, .7, f) + .16 * sm(.72, 1, f)))
        high = arch_of(f) * math.sqrt(1 - (1 - clamp(front / 6.5, 0, 1)) ** 2) + .25; lean = 1.3 * sm(6, 34, front) * sin(front * .047); mid = .035 * sin(z * .13) + .02 * sin(z * .31); pts, tints, uvs = [], [], []
        for j in range(NU + 1):
            u = lerp(-1, 1, j / NU); a = abs(u); dome = max(0.0, 1 - a ** 2.25) ** .56
            deep = sm(7, 24, front) * (1 - sm(.5, .74, f)); groove = (1.0 * exp(-((u - mid) / .2) ** 2) + .35 * exp(-((u - mid) / .055) ** 2)) * deep * (.8 + .2 * sin(z * .4))      # a soft valley with a fine line in it; both end before the tip
            edge = sm(.66, .9, a) * (1 - sm(.96, 1, a)) * sm(10, 22, front); wave = .34 * sin(z * .23 + u * 2.6) * (1 - a) + .24 * sin(z * .13 - u * 4.4) + .26 * sin(z * .78 + (1 if u > 0 else 0)) * edge      # never even; the teeth leave soft dents along its edge
            y = -.6 + high * dome - groove * min(1, high / 8) + wave * min(1, dome * 2) * min(1, high / 6)
            coat = sm(.25, .6, f) * (1 - sm(.1, .75, a)) * .5; rim = lerp3((.80, .44, .47), (.93, .64, .64), dome ** 1.5); col = lerp3(rim, (.95, .78, .75), coat); col = lerp3(col, (.93, .58, .59), .55 * (1 - sm(4, 20, front)))      # pinker at the tip and the edges, paler on its back
            shade = lerp(1, .58, sm(-6, -37, z)) * lerp(1, .55, sm(-38, -56, z)) * (1 - .1 * exp(-((u - mid) / .07) ** 2) * deep)
            pts.append((u * half + lean, y, z)); tints.append(light(tuple(v * shade for v in col))); uvs.append((z / 14, u * half / 14))
        idx.append(P.ring(pts, tints, uvs))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NU + 1, closed=False)
    face(P, (0, 200, 0)); return P


# ---- the lower half of a face. A mouth with nothing around it is a hole, and a hole is frightening. So you see whose mouth it is: lips, chin, cheeks, the nose.
# Nobody in particular, and the eyes lie outside the picture. What makes it read as a person and not as a shell is its build: a jaw with an edge that stands clear of the
# neck, a chin with a hollow above it, lips that are full in the middle and run out into corners, the nose with its tip and wings, and the soft folds from the nose to the mouth.
def through(pts):
    """A smooth line through a few points, without the steps a chain of eased pieces would have."""
    X = np.array([p[0] for p in pts], float); Y = np.array([p[1] for p in pts], float); m = np.gradient(Y, X)
    def at(v):
        v = clamp(v, X[0], X[-1]); k = int(min(max(np.searchsorted(X, v) - 1, 0), len(X) - 2)); h = X[k + 1] - X[k]; q = (v - X[k]) / h
        return float((1 + 2 * q) * (1 - q) ** 2 * Y[k] + q * (1 - q) ** 2 * h * m[k] + q * q * (3 - 2 * q) * Y[k + 1] + q * q * (q - 1) * h * m[k + 1])
    return at


MIDLINE = through([(-130, -110), (-72, -70), (-58, -36), (-48, -4), (-41, 20), (-31, 35), (-14, 38), (4, 40), (40, 42), (80, 43), (100, 44), (120, 43), (140, 43), (156, 46), (180, 43), (210, 30), (235, 6)])
WIDE = through([(-130, 22), (-50, 25), (-38, 31), (-22, 42), (0, 54), (30, 64), (70, 71), (110, 75), (150, 74), (190, 72), (235, 66)])      # half the width of the jaw and the face: narrow at the chin, wide at the cheeks
FOLD = through([(-16, 37), (5, 44), (30, 48.5), (50, 48.5), (70, 41.5), (88, 30.5), (104, 21.5)])                                             # where the fold from the nose past the corner of the mouth runs


def both(a, b, k): m = max(a, b); return m + k * math.log(exp((a - m) / k) + exp((b - m) / k))    # two forms that grow into each other


def throat(x, y):
    """The neck: it joins the head to the shoulders, so nobody is a head on a cushion."""
    a = abs(x); r = lerp(47, 62, sm(-80, -118, y)); return lerp(-31, -17, sm(-52, -112, y)) - .8 * r * (1 - math.sqrt(max(0.0, 1 - (a / r) ** 2))) - max(0, a - r) + 1.6 * exp(-((a - lerp(30, 13, sm(-55, -118, y))) / 6) ** 2)


def nostril(x, y):
    """The openings: two slanted ovals under the tip, closer together in front than behind."""
    a = abs(x); u, v = a - 7.6, y - 97.4; u, v = .90 * u + .43 * v, -.43 * u + .90 * v; return exp(-((u / 3.9) ** 2 + (v / 2.1) ** 2) ** 1.5)


BRIDGE = through([(-11.5, 0), (-8.5, 4.0), (-5.5, 10.5), (-2, 17.8), (2.2, 21.4), (5, 21.2), (10, 18.9), (18, 17.0), (30, 15.2), (44, 11.5), (58, 7), (72, 2)])      # the nose from the side: under the tip, over it, the slight dip above it, up to the glasses


NOSE_W = through([(-9, 9.5), (0, 11.5), (6, 11.2), (14, 9.2), (26, 8.2), (44, 9.5), (70, 13)]); NOSE_WIDE = through([(-9, 15), (0, 19.5), (8, 19.5), (18, 16.5), (32, 15), (50, 19), (70, 24)])


def nose(x, y):
    """One wedge, not three balls: a bridge with sloping sides that widens towards the wings, a broad soft tip, and wings that flow out of it. Only behind the wings is there a real crease."""
    x = x - .3; a = abs(x); up = y - 103; h = BRIDGE(up); w = NOSE_W(up); wide = NOSE_WIDE(up)
    wedge = h * (.60 * exp(-(a / w) ** 2.2) + .40 * sm(wide, 1.5, a)) + .45 * exp(-((a - 3.6) / 2.8) ** 2 - ((up - .5) / 4.5) ** 2) - .2 * exp(-(a / 1.5) ** 2 - (up / 6) ** 2)
    lean = (up - 1.5) + .30 * (a - 12); d = math.sqrt(((a - 12.4) / 7.0) ** 2 + (lean / (7.2 if lean < 0 else 10.5)) ** 2); tall = 9.6 if x > 0 else 9.2
    wing = tall * max(0.0, 1 - d ** 2.2) ** .78 if d < 1 else 0.0; top = both(wedge, wing, 2.0) - 2.0 * math.log(1 + exp(-abs(wedge - wing) / 2.0)) * exp(-max(wedge, wing) / 3)
    rim = exp(-((d - 1.0) / .2) ** 2); top -= 1.0 * rim * sm(9.5, 14, a) * sm(-6, 1, up) + .45 * rim * sm(13, 9, a) * sm(3, 8, up)                    # the crease: clear behind the wing, hardly there towards the bridge
    return top - 5.2 * nostril(x + .3, y)


def skin(x, y):
    """How high the face lies at a point. The patient is on their back, so the nose is the highest."""
    a = abs(x); jaw = MIDLINE(y) - 46 * (a / WIDE(y)) ** 2.7
    jaw += 5.6 * exp(-(a / 20) ** 2.6 - ((y + 25) / 11.5) ** 2) - .5 * exp(-(x / 2.6) ** 2 - ((y + 28) / 8) ** 2) - 4.6 * exp(-((y + 7.5) / 5.0) ** 2 - (x / 24) ** 2)                      # the chin, and the hollow between it and the lip
    jaw += 5 * exp(-((a - 48) / 17) ** 2 - ((y - 108) / 16) ** 2) - 2.5 * exp(-((a - 55) / 11) ** 2 - ((y - 52) / 24) ** 2)          # the cheekbones; below them the open mouth pulls the cheek thin
    d = a - FOLD(y); on = sm(-20, 14, y) * sm(110, 100, y); d += .8 * sin(y * .09 + (1.3 if x > 0 else 0)); big = lerp(.62, 1.0, sm(20, 88, y)); jaw += on * big * (6.2 * sm(-2.0, 7.5, d) * exp(-max(d - 5, 0) / 12) - 1.5 * exp(-(d / 2.1) ** 2) - 1.5 * exp(-((d + 7) / 6) ** 2))
    ph = sm(80, 84, y) * sm(97, 90, y); jaw += ph * (1.0 * exp(-((a - 4.6) / 1.9) ** 2) - 1.0 * exp(-(x / 2.5) ** 2))                  # the groove under the nose
    if y > 122: jaw += 3.6 * exp(-((a - 31) / 14) ** 4 - ((y - 143) / 9) ** 2) - 3.0 * exp(-((a - 31) / 19) ** 2 - ((y - 143) / 15) ** 2) - .9 * exp(-((a - 31) / 12) ** 4 - ((y - 138.5 + 3 * cos((a - 31) * .11)) / .9) ** 2) + 2.2 * exp(-((a - 32) / 20) ** 2 - ((y - 168) / 8) ** 2)   # two closed eyes behind the dark glass, and the bone of the brow
    neck = throat(x, y) + 1.3 * exp(-(x / 9) ** 2 - ((y + 76) / 12) ** 2); z = both(jaw, neck, 2.5)
    if 86 < y < 180 and a < 42: z += nose(x, y) * sm(180, 166, y)
    return z


def tone(x, y):
    """The plain colour of the skin. Where it is redder, darker or spotted is in model/face.jpg; only what turns away at the sides is here."""
    a = abs(x); k = 1 - .20 * sm(.55, 1.1, a / WIDE(y)) * sm(-60, -20, y) - .16 * sm(-43, -52, y); return tuple(v * k for v in (.815, .605, .505))


def hollow(x, y, r=4.5):
    """How much a point lies in a fold: what is around it, less what it is."""
    return sum(skin(x + r * cos(k), y + r * sin(k)) for k in (0, .785, 1.571, 2.356, 3.142, 3.927, 4.712, 5.498)) / 8 - skin(x, y)


def build_face():
    P = Part('face', 'face'); NT, NL, NS = 312, 15, 84; rows = [[] for _ in range(NL + NS)]; tints = [[] for _ in rows]
    for i in range(NT):
        t = 2 * pi * i / NT; t += .42 * cos(t); c, s = cos(t), sin(t); L = np.array(lip(t)); d = np.array(lip(t + .01)) - np.array(lip(t - .01)); out = np.array((d[1], -d[0])); out /= np.hypot(*out); out *= 1 if out[0] * L[0] + out[1] * (L[1] - CY) > 0 else -1
        full = sm(.04, .92, abs(s)); mid = exp(-(c / .62) ** 4); half = lerp(.9, lerp(2.2, 3.3, mid) if s > 0 else lerp(2.5, 4.0, mid), full); tall = lerp(.7, lerp(1.9, 2.5, mid) if s > 0 else lerp(2.1, 3.1, mid), full); corner = exp(-(s / .17) ** 2)
        if s > 0: half *= 1 - .24 * exp(-(c / .08) ** 2) + .20 * exp(-((abs(c) - .2) / .11) ** 2)       # the small dip in the middle of the upper lip
        line = (.5 + .5 * sin(37 * t + 1.9 * sin(5 * t))) ** 3 + .7 * (.5 + .5 * sin(53 * t + 2.3 * sin(7 * t + 1))) ** 3                                                   # the fine lines across a lip
        for j in range(NL):
            q = j / (NL - 1); a = lerp(pi * 1.16, .10, q); o = half * (1 + cos(a)); z = L[2] + tall * sin(a) - .3 - .05 * full * line * max(0, sin(a)) - 1.1 * corner * sm(.1, .6, q) * sm(1, .7, q)
            rows[j].append((L[0] + out[0] * o, L[1] + out[1] * o, z)); k = lerp3((.635, .352, .372), (.655, .405, .408) if s < 0 else (.625, .385, .395), q); k = lerp3(k, (.765, .54, .475), .8 * sm(.66, 1, q)); tints[j].append(light(tuple(v * (1 - .20 * corner - .045 * line * full) for v in k)))
        x0, y0, z0 = rows[NL - 1][-1]; X, Y = 80 * spow(c, .72), (192 if s > 0 else 160) * spow(s, .72)
        for j in range(NS):
            q = (j + 1) / NS; r = lerp(q ** 1.5, .075 * sm(0, .2, q) * (q / .2 if q < .2 else 1) + .28 * clamp((q - .12) / .63, 0, 1) + .645 * clamp((q - .7) / .3, 0, 1) ** 1.6, sm(.5, .85, s)); x, y = lerp(x0, X, r), lerp(y0, CY + Y, r); far = math.hypot(x - x0, y - y0); roll = .45 * exp(-((far - 1.2) / .9) ** 2) * full
            z = lerp(z0 - .6 * sm(0, 2.2, far), skin(x, y), sm(0, lerp(9, 14, full), far)) + roll; near = 88 < y < 125 and abs(x) < 24; h = clamp((1.6 * hollow(x, y, 2.6) if near else hollow(x, y)) * sm(3, 9, far) * sm(-40, -24, y), -1.2, 2.2)
            col = lerp3((.765, .54, .475), tone(x, y), sm(.0, 3.0, far)); col = lerp3(col, (.62, .36, .29), .22 * max(0, h)) if h > 0 else lerp3(col, (.93, .75, .65), -.12 * h)
            rows[NL + j].append((x, y, z)); tints[NL + j].append(light(col))
    idx = [P.ring(a, b, [(q[0] / 30, q[1] / 30) for q in a]) for a, b in zip(rows, tints)]
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NT)
    face(P, (0, 40, 900)); return P


# ---- the safety glasses every patient gets. They keep the lamp and the splashes out of their eyes, and they spare us a pair of eyes that would only stare
def visor(u, v):
    """The glass of the safety glasses: u from one ear to the other, v from the cheeks up to the brow."""
    a = abs(u); x = 69 * u; b = exp(-(abs(x) / 12.5) ** 2.8); lo = 121.5 + 25 * b + 9 * a ** 5 - 1.6 * exp(-((abs(x) - 30) / 17) ** 2); hi = 164 - 4.5 * b - 7 * a ** 3
    q = clamp((1 - a) / .09, 0, 1); e = math.sqrt(1 - (1 - q) ** 2); mid = (lo + hi) / 2; y = mid + (v - .5) * (hi - lo) * max(.3, e)
    return (x, y, 69 - 44 * a ** 2.5 - 7.5 * ((y - 143) / 24) ** 2 + 1.6 * b)


def build_glasses():
    """A moulded visor: a flat rim, thin along the cheeks and broad along the brow, a bridge over the nose, and arms that go back over the ears."""
    F = Part('frame', 'frame'); G = Part('lens', 'lens'); NU, NV = 84, 26; idx = []; DARK = (.30, .285, .29); at = visor
    for j in range(NV + 1): idx.append(G.ring([at(lerp(-1, 1, i / NU), j / NV) for i in range(NU + 1)], [(1, 1, 1)] * (NU + 1), [(i / NU, j / NV) for i in range(NU + 1)]))
    for a, b in zip(idx, idx[1:]): G.skin(a, b, NU + 1, closed=False)
    face(G, (0, 146, 900))
    def normal(u, v): e = .004; p, q = np.array(at(min(1, u + e), v)) - np.array(at(max(-1, u - e), v)), np.array(at(u, min(1, v + e))) - np.array(at(u, max(0, v - e))); n = np.cross(p, q); n /= np.linalg.norm(n); return n if n[2] > 0 else -n
    spots = [(lerp(-1, 1, i / 96), 0) for i in range(97)] + [(1, j / 10) for j in range(1, 10)] + [(lerp(1, -1, i / 96), 1) for i in range(97)] + [(-1, 1 - j / 10) for j in range(1, 10)]; line = [np.array(at(*q)) for q in spots]; n = len(line); rings = []
    for i, (u, v) in enumerate(spots):                                   # the rim: a flat bar with rounded edges, standing a little above the glass
        d = line[(i + 1) % n] - line[i - 1]; d /= np.linalg.norm(d); up = normal(u * .985, .02 + .96 * v); up -= d * (up @ d); up /= np.linalg.norm(up); s = np.cross(d, up)
        brow = sm(.3, .9, v); bridge = exp(-(69 * u / 13) ** 2) * (1 - brow); wide = lerp(1.0, 2.5, brow) + 1.5 * bridge + .9 * sm(.86, 1, abs(u)); high = lerp(1.0, 1.35, brow) + .45 * bridge
        rings.append(F.ring([tuple(line[i] + s * wide * spow(cos(k), .55) + up * (high * spow(sin(k), .55) + .25)) for k in (2 * pi * m / 16 for m in range(16))], [light(DARK)] * 16))
    for a, b in zip(rings, rings[1:] + rings[:1]): F.skin(a, b, 16)
    def rod(line, ry, rz, tint):
        rings = []
        for i, p in enumerate(line):
            a, b = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]; d = np.array(b, float) - np.array(a, float); d /= np.linalg.norm(d); s = np.cross(d, (1, 0, 0) if abs(d[0]) < .8 else (0, 1, 0)); s /= np.linalg.norm(s); q = np.cross(s, d); k_ = i / (len(line) - 1); end = math.sqrt(max(.02, 1 - abs(2 * k_ - 1) ** 6))
            rings.append(F.ring([tuple(np.array(p) + (s * ry * spow(cos(k), .7) + q * rz * spow(sin(k), .7)) * end) for k in (2 * pi * m / 12 for m in range(12))], [light(tint)] * 12))
        for a, b in zip(rings, rings[1:]): F.skin(a, b, 12)
    for s in (-1, 1):
        rod([(s * 66, 150, 29), (s * 71, 150, 23), (s * 75, 149, 12), (s * 77.5, 147, -6), (s * 78, 144, -24), (s * 77, 140, -42)], 4.2, 1.3, DARK)
    F.fix_winding(); return [F, G]


# ---- the body. Beyond the chin you see the neck, the shoulders under a plain shirt, and the paper bib on its cord. Without them it is a head on a cushion.
CHEST = through([(-420, 14), (-330, 18), (-240, 16), (-180, 8), (-135, -6), (-105, -22), (-80, -46), (-60, -70)])


def chest(x, y):
    a = abs(x); r = lerp(150, 232, sm(-70, -190, y)); return both(CHEST(y - 24 * exp(-((a - 52) / 13) ** 2) + 16 * sm(64, 104, a)) - 78 * (1 - math.sqrt(max(0.0, 1 - min(1, a / r) ** 2.3))) - 1.2 * max(0, a - r), lerp(throat(x, y) - 2.5, -120, sm(-112, -150, y)), 7.0)


def collar(x): return -112 + 52 * (abs(x) / 58) ** 1.15            # the neckline of the shirt: an open collar, low in front, up over the shoulders


FOLDS = paint.wrinkles(); wrinkle = paint.reader(FOLDS)
OPENS = 27.0                                                             # the shirt is open at the neck: up to here its front edge, from here on the collar


# ---- hair. Without it the forehead went on and on, and everybody looked bald. It lies in two layers, swept back from the hairline; game.js cuts the strands out of it and gives it the patient's colour
HAIRLINE = through([(-180, 60), (-128, 66), (-100, 71), (-72, 76), (-48, 80), (-24, 77), (0, 75), (24, 76), (48, 80), (72, 76), (100, 71), (128, 66), (180, 60)])      # how far it is from the bridge of the nose, by angle


def build_hair():
    P = Part('hair', 'hair'); NU, NV = 96, 14
    for layer in range(3):
        idx = []
        for i in range(NU + 1):
            a = lerp(-122, 122, i / NU); k = math.radians(a); d = np.array((sin(k), cos(k))); r0 = HAIRLINE(a) - (0, 1.2, 2.6)[layer] + .7 * sin(a * .09 + layer); side = sm(40, 95, abs(a)); far = lerp(62, 34, side) * max(.04, math.sqrt(max(0, 1 - (max(0, abs(a) - 88) / 34.5) ** 2))); z0 = skin(*(d * r0 + (0, 114))); pts, tints, uvs = [], [], []
            for j in range(NV + 1):
                v = j / NV; r = far * sin(v * pi / 2); x, y = d * (r0 + r) + (0, 114); drop = (z0 + 62) * (1 - math.sqrt(max(0, 1 - (r / far) ** 2))); body = lerp(5.5, 8.5, side) * sm(0, 16, r) * (1 + .22 * sin(a * .17 + 1.1) + .16 * sin(a * .43 + layer * 2)) + layer * .7 + 1.1
                z = max(z0 - drop, skin(x, y) if abs(x) < 80 and y < 231 else -99) + body; pts.append((x, y, z)); k_ = lerp(.9, 1, sm(0, .22, v)) * lerp(1, .5, sm(.6, 1, v)) * (1 - .18 * (layer == 0)); tints.append((k_, k_, k_)); uvs.append((a / 360 * 3 + layer * .37 + .02 * sin(v * 3 + a * .05), v))
            idx.append(P.ring(pts, tints, uvs))
        for a, b in zip(idx, idx[1:]): P.skin(a, b, NV + 1, closed=False)
    face(P, (0, 150, -40)); P.f = [tuple(reversed(f)) for f in P.f]; P.ao = [1.0] * len(P.v); return P


def build_rest():
    P = Part('rest', 'cloth'); NX, NY = 150, 92; idx = []; shirt = (.655, .615, .555); xs = [240 * u * (.40 + .60 * abs(u) ** 2.4) for u in (lerp(-1, 1, i / NX) for i in range(NX + 1))]
    def uv(x, y): a = paint.SHIRT; return (clamp((x - a[0]) / (a[1] - a[0]), .002, .998), clamp((y - a[2]) / (a[3] - a[2]), .004, .996) * paint.CUT)
    for j in range(NY + 1):                                              # the shirt, from its neckline down. The first rows turn in at the edge, so the cloth has a thickness
        pts, tints = [], []
        for x in xs:
            top = min(collar(x), -15); d = 310 * ((j - 2) / (NY - 2)) ** 1.9 if j > 1 else 0; y = top - d * (top + 420) / 310; open_ = sm(OPENS + 12, OPENS, abs(x)); lift = 1.6 + wrinkle(x, y) * sm(0, 16, top - y) + open_ * (2.0 * exp(-((top - y) / 6.0) ** 2) + .5 * sin(abs(x) * .33) * exp(-((top - y) / 9) ** 2))
            pts.append((x, y + (.5 if j == 0 else 0), chest(x, y) + (lift - 3.4 if j == 0 else lift - .5 if j == 1 else lift))); k = .74 if j == 0 else 1; tints.append(light(tuple(v * k for v in shirt)))
        idx.append(P.ring(pts, tints, [uv(q[0], q[1]) for q in pts]))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NX + 1, closed=False)
    xs = np.concatenate([np.linspace(OPENS, 60, 200), 60 + 9 * np.sin(np.linspace(0, pi / 2, 200))]); ys = np.concatenate([[collar(v) for v in xs[:200]], np.linspace(collar(60), -6, 200)]); arc = np.concatenate([[0], np.cumsum(np.hypot(np.diff(xs), np.diff(ys)))]); L = paint.LEAF[0]
    for s in (-1, 1):                                                    # the two halves of the collar: they stand up at the neck, roll over, and end in a point
        idx = []; NQ, NR = 60, 22; tip = np.array((OPENS + 27.0, collar(OPENS) - 11.0 - (1.5 if s > 0 else 0)))
        for i in range(NQ + 1):
            q = i / NQ; at = L * q; a = np.array((np.interp(at, arc, xs), np.interp(at, arc, ys))); out = tip + np.array((26 * sm(0, .6, q) + 7 * sm(.55, 1, q), (a[1] - collar(OPENS)) * .96 - 2 * sin(q * pi))); out = out + (a + np.array((4.0, -1.0)) - out) * sm(.55, 1, q) ** 1.3; pts, tints, uvs = [], [], []
            for j in range(NR + 1):
                r = j / NR; w = clamp((r - .12) / .88, 0, 1); px, py = a + (out - a) * w ** 1.05; w2 = w * paint.LEAF[1]
                roll = 9.0 * math.sqrt(max(0.0, 1 - (1 - min(1, w / .26)) ** 2)) * (1 - .62 * sm(.22, 1, w)); curl = 2.6 * sm(.35, 1, w) * sm(.30, 0, q) + 1.0 * sin(q * 7.3 + s) * sm(.3, 1, w); z = chest(px, py) + 1.8 + roll + curl + .7 * wrinkle(px, py) * w
                if r < .12: k = 1 - r / .12; px, py = a + (a - out) / np.linalg.norm(a - out) * 1.6 * k * sm(0, .2, q); z = chest(a[0], a[1]) + 1.8 - lerp(3.2, 7.5, sm(0, .25, q)) * k             # the inside, down to the neck
                if j == NR: z -= 1.7
                shade = lerp(lerp(.92, .74, sm(0, .2, q)), 1, sm(0, .13, r)) * (.72 if j == NR else 1)
                pts.append((s * px, py, z)); tints.append(light(tuple(v * 1.03 * shade for v in shirt))); uvs.append((clamp(q, .002, .998), .74 + (.13 if s > 0 else 0) + .12 * clamp(w, .02, .98)))
            idx.append(P.ring(pts, tints, uvs))
        for a, b in zip(idx, idx[1:]): P.skin(*((b, a) if s > 0 else (a, b)), NR + 1, closed=False)
    face(P, (0, -100, 900)); return P


def build_seat():
    P = Part('seat', 'seat'); idx = []; bed = (.37, .49, .48)
    # the rest the head lies in, a shallow padded bowl. It ends in a round edge under the back of the head, and the neck bridges the gap in front of it, as in a real chair: so neck and collar are seen whole and do not sink into a flat cushion
    edge = lambda x: 15 * sm(40, 190, abs(x)) ** 1.5; gap = lambda x, y: sm(-13, -42, y + edge(x))
    for y in [lerp(-150, -60, i / 12) for i in range(12)] + [lerp(-60, 4, i / 30) for i in range(30)] + [lerp(4, 330, i / 34) for i in range(35)]:
        pts = [(x, y, -50 + 34 * sm(58, 112, abs(x)) * sm(-90, -20, y) - 34 * sm(122, 200, abs(x)) - (50 + 30 * sm(58, 112, abs(x))) * gap(x, y) + 1.6 * exp(-((y + 7 + edge(x)) / 1.5) ** 2)) for x in (lerp(-200, 200, i / 80) for i in range(81))]
        idx.append(P.ring(pts, [light(tuple(v * (1 - .52 * gap(p[0], p[1])) * (1 - .25 * exp(-((p[1] + 3.6 + edge(p[0])) / 1.5) ** 2)) for v in bed)) for p in pts], [(q[0] / 30, q[1] / 30) for q in pts]))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, 81, closed=False)
    face(P, (0, -100, 900)); return P


def build_bib():
    """A paper bib: crimped in fine rows, folded in the packet, so it keeps three straight creases, and held by a clip on each side."""
    P = Part('bib', 'paper'); K = Part('clips', 'metal'); NX, NY = 150, 54; idx = []; W, TOP, END = 112, -120, -420; rng = random.Random(5)
    xs = [W * u * (.62 + .38 * abs(u) ** 2) for u in (lerp(-1, 1, i / NX) for i in range(NX + 1))]; PLEATS = ((0, 1.5), (-61, -1.2), (62.5, -1.2)); near = lambda v, all_: min(all_, key=lambda q: abs(q - v))
    for q, _ in PLEATS: k = min(range(len(xs)), key=lambda i: abs(xs[i] - q)); xs[k] = q
    def sheet(x, y):
        z = chest(x, y) + 8.0 + .45 * wrinkle(x * .8 + 40, y - 60) + .5 * sin(x * .05 + y * .03)
        for q, h in PLEATS: z += h * max(0, 1 - abs(x - q) / 3.4) ** 1.3 + .5 * h * exp(-((x - q) / 11) ** 2)
        for s in (-1, 1): d = math.hypot(x - s * 55, (y - TOP) * .55); z += -2.0 * exp(-(d / 8) ** 2) + 1.1 * exp(-((d - 13) / 5) ** 2) * (.5 + .5 * sin(5 * math.atan2(y - TOP, x - s * 55) + s))      # the clip pinches it
        return max(z, chest(x, y) + 4.6 + wrinkle(x, y))
    for j in range(NY + 1):
        v = ((j - 1) / (NY - 1)) ** 1.5 if j else 0; pts, tints = [], []
        for x in xs:
            edge = TOP - 3.4 * (1 - (x / W) ** 2) + .22 * sin(x * .11) + .07 * sin(x * .83 + 1); y = lerp(edge, END, v) + (.3 if j == 0 else 0); z = sheet(x, y) + 1.3 * exp(-((edge - y) / 5) ** 2) - (1.5 if j == 0 else 0); k = 1.0
            for q, h in PLEATS: k *= 1 - (.13 if h < 0 else .05) * exp(-((x - q) / 1.1) ** 2); k *= 1 - .05 * exp(-((x - q - 2.6) / 2.0) ** 2)
            pts.append((x, y, z)); tints.append(light(tuple(v_ * k * (.8 if j == 0 else 1) for v_ in (.565, .775, .69))))
        idx.append(P.ring(pts, tints, [(q[0] / 24, q[1] / 24) for q in pts]))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NX + 1, closed=False)
    face(P, (0, -250, 900))
    def rod(line, r):
        rings = []
        for i, p in enumerate(line):
            d = np.array(line[min(len(line) - 1, i + 1)], float) - np.array(line[max(0, i - 1)], float); d /= np.linalg.norm(d); s = np.cross(d, (0, .2, 1)); s /= np.linalg.norm(s); q = np.cross(s, d); rr = r(i / (len(line) - 1)) if callable(r) else r
            rings.append(K.ring([tuple(np.array(p) + (s * cos(k) * rr[0] + q * sin(k) * rr[1])) for k in (2 * pi * m / 8 for m in range(8))], [(1, 1, 1)] * 8))
        for a, b in zip(rings, rings[1:]): K.skin(a, b, 8)
    for s in (-1, 1):
        cord = [(s * lerp(55, 64, q ** 1.5), lerp(-122, -36, q)) for q in (i / 240 for i in range(241))]; rod([(x, y, chest(x, y) + 7.0 + 5.5 * exp(-((y + 82) / 20) ** 2)) for x, y in cord], lambda q: (.25 + .80 * abs(sin(q * 44 * pi)) ** .6,) * 2)   # a bead chain
        rod([(s * 55, y, chest(s * 55, y) + 10.0) for y in np.linspace(-112, -137, 11)], lambda q: (lerp(1.5, 2.9, q) * max(.05, math.sqrt(max(0, 1 - (2 * q - 1) ** 6))), 1.5 * max(.05, math.sqrt(max(0, 1 - (2 * q - 1) ** 6)))))
    K.fix_winding(); return [P, K]


# ---- the floor of the mouth. Without it you look past the gum into nothing once the tongue moves over. It also takes up the gum behind the last teeth, where it really goes on into the cheek
def build_floor():
    P = Part('floor', 'cheek'); NU, NZ = 44, 60; w, zb, zf = M.inner_width(); ex, ez = B.arch(B.SMAX)[:2]; idx = []
    for i in range(NZ + 1):
        z = lerp(-47, zf + 1, i / NZ); behind = sm(ez + 4, ez - 7, z); half = lerp(w(clamp(z, zb, zf)) + 3.0, 37.0, sm(ez + 3, ez - 9, z)); pts, tints = [], []
        for j in range(NU + 1):
            u = lerp(-1, 1, j / NU); x = u * half; pad = exp(-((abs(x) - abs(ex) + 1.5) / 7.5) ** 2) * sm(ez - 24, ez - 3, z) * behind
            y = 2.2 + 1.8 * (1 - u * u) + 1.1 * exp(-(x / 2.2) ** 2) * sm(-30, -10, z) + 6.6 * pad - 9.0 * sm(abs(ex) + 1, abs(ex) + 9, abs(x)) * behind + 2.5 * sm(ez - 2, ez - 16, z) - 3.0 * (u * u) ** 3 * behind
            pts.append((x, y, z)); tints.append(light(lerp3((.94, .68, .68), (.55, .345, .355), sm(4, -42, z))))
        idx.append(P.ring(pts, tints, [(q[0] / 14, q[2] / 14) for q in pts]))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NU + 1, closed=False)
    face(P, (0, 300, 0)); return P


def even(p, turns=5):
    """The soft shadow is worked out per point, and where the points lie far apart its edge runs in steps. So every point takes over something from its neighbours."""
    a = np.array(p.ao, float); e = np.array([(f[i], f[(i + 1) % len(f)]) for f in p.f for i in range(len(f))]); n = np.bincount(e.ravel(), minlength=len(a)).astype(float); n[n == 0] = 1
    for _ in range(turns): near = np.bincount(e[:, 0], a[e[:, 1]], len(a)) + np.bincount(e[:, 1], a[e[:, 0]], len(a)); a = .4 * a + .6 * np.where(n > 0, near / n, a)
    p.ao = list(a)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rng = random.Random(1907); lower = [B.build_tooth(t, i, rng) for i, t in enumerate(B.TEETH)] + [B.build_gum()]
    around = [build_cheek(), build_floor(), build_tongue(), build_face(), build_rest()] + build_glasses() + build_bib() + [build_seat()]
    B.set_curve(M.UP_RX, M.UP_RZ); B.set_teeth(M.UP_HALF); rng = random.Random(2203)
    upper = [B.build_tooth(t, i, rng, name='up_tooth_%02d') for i, t in enumerate(B.TEETH)] + [B.build_gum(name='up_gum')]; sides = B.measure(upper); palate = build_palate(); fold = build_fold(); veil = build_veil()
    with open(os.path.join(HERE, 'upper.js'), 'w') as f:
        f.write('// Written by model/chair.py. Where the surface of the upper teeth is, measured from the model, in the upper jaw\'s own space (built like a lower jaw).\n')
        f.write('window.JAW_UP = ' + json.dumps(dict(rx=M.UP_RX, rz=M.UP_RZ, turn=dict(y=M.YC, hy=M.HY, hz=M.HZ, open=M.OPEN), sides=sides, teeth=[dict(kind=t['kind'], s=round(t['s'], 3), w=t['w']) for t in B.TEETH]), separators=(',', ':')) + ';\n')
    B.set_curve(M.LOW_RX, M.LOW_RZ); B.set_teeth(M.LOW_HALF); upper.append(palate); low = build_fold(False)
    # the soft shadow is worked out with everything where it is in the open mouth; the upper pieces are turned over for that and keep only the result
    turned = []
    for p in upper: q = Part(p.name, p.mat, kind=p.kind, sharp=p.sharp); q.v = [M.up(v) for v in p.v]; q.f = [tuple(reversed(f)) for f in p.f]; q.tint = p.tint; q.uv = p.uv; turned.append(q)
    B.paint_shadow(lower + turned + around[:4] + [fold, low, veil], reach=17.0, rays=36, floor=.5, only=turned + around[:3] + [fold, low, veil])   # light goes far into soft tissue, so nothing in a mouth is as dark as in a box of the same shape
    B.paint_shadow(around[:6] + around[7:], reach=30.0, rays=44, floor=.36, only=around[3:5] + around[7:8] + around[9:10])
    for p in around[5:7] + around[8:9]: p.ao = [1.0] * len(p.v)
    for p in around[:5] + [fold, low, veil, around[7], around[9]]: even(p)
    even(turned[-1])
    for p, q in zip(upper, turned): p.ao = q.ao
    around += [fold, low, veil, build_hair()]; parts = upper + around; print('built', sum(len(p.v) for p in parts), 'points in', round(time.time() - T0, 1), 's'); sys.stdout.flush()
    mats = {n: bpy.data.materials.new(n) for n in {p.mat for p in parts}}; B.to_blender(parts, mats)
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, 'chair.glb'), export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_texcoords=True,
                              export_cameras=False, export_lights=False, export_animations=False, export_skins=False, export_morph=False)
    paint.face_maps(HERE, skin, nostril, FOLD, visor); paint.cloth_map(HERE, FOLDS, collar, OPENS)
    print('saved', round(os.path.getsize(os.path.join(HERE, 'chair.glb')) / 1024), 'KB in', round(time.time() - T0, 1), 's')


if __name__ == '__main__': main()
