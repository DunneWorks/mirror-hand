# Mirror Hand: the patient in the chair, as you see them from the stool.
#
# Why this exists: the game floated a camera to the best spot in front of every tooth. Nobody who cleans teeth has that.
# They sit beside or behind somebody who lies down, and look into an open mouth from there. So this makes what is around
# the teeth: the upper row with its palate, the cheeks, the floor, the tongue, and the lower half of a face.
# First it was a ring and a cloth without a face. That looked like a hole. So now there is the lower half of a face, smooth like a practice head. Nothing in here is dark.
#
# Run it from the game folder:   blender -b --python model/chair.py
# It writes:  model/chair.glb    up_tooth_00..13, up_gum, palate (in the upper jaw's own space, built like a lower jaw: game.js turns them over)
#                                cheek, floor, tongue, face, rest (in the space of the lower jaw)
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
from build import Part, sm, lerp, lerp3, clamp, spow

sin, cos, pi, exp = math.sin, math.cos, math.pi, math.exp
T0 = time.time()
light = M.light
CY = 40.0                                        # the middle of the open mouth


def lip(t, grow=0.0):
    """The line the ring follows around the lips, set back at the corners of the mouth."""
    c, s = cos(t), sin(t); x = (34 + grow) * spow(c, .86); p = ((35 if s > 0 else 34) + grow) * spow(s, .9)
    return (x, CY + p * .983, 44 - p * .18 - (abs(x) / 33) ** 2 * 17)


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
    return (x, y, z)


def build_cheek():
    P = Part('cheek', 'cheek'); NT, NK = 120, 54; idx = []
    for j in range(NK + 1):
        k = j / NK; pts = [shell(2 * pi * i / NT, k) for i in range(NT)]; deep = sm(8, -38, pts[0][2])
        idx.append(P.ring(pts, [light(lerp3((.95, .73, .71), (.92, .64, .63), deep))] * NT, [(i / NT * 9, k * 4) for i in range(NT)]))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NT)
    face(P, (0, 30, 10)); return P


# ---- the palate, in the upper jaw's own space: a vault between the teeth, with the soft ridges behind the front teeth and the line down the middle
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
            tints.append(light(lerp3(lerp3((.96, .78, .76), (.94, .71, .70), a ** 3), (.93, .67, .66), soft))); uvs.append((x / 14, z / 14))
        idx.append(P.ring(pts, tints, uvs))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NU + 1, closed=False)
    face(P, (0, 60, 10)); return P


# ---- the tongue: it lies between the lower teeth, a little to one side, as nobody holds it perfectly straight
def build_tongue():
    w, zb, zf = M.inner_width(); P = Part('tongue', 'tongue'); NU, NZ = 56, 84; idx = []; Z0, Z1 = -37.0, zf - 6.0
    for i in range(NZ + 1):
        q = i / NZ; z = lerp(Z0, Z1, q); front = Z1 - z; tip = math.sqrt(max(0.0, 1 - (1 - sm(0, 1, clamp(front / 15, 0, 1)) ** .8) ** 2)) if front < 15 else 1.0
        half = max(.3, (min(w(clamp(z, zb, zf)), 19.4) - 1.7) * tip); high = lerp(7.4, 13.6, sm(Z1 - 4, Z0 + 16, z)) * math.sqrt(clamp(front / 9, 0, 1)) + .3; lean = 1.1 * sm(6, 30, front) * sin(front * .05); pts, tints, uvs = [], [], []
        for j in range(NU + 1):
            u = lerp(-1, 1, j / NU); a = abs(u); dome = (1 - a ** 2.5) ** .62 if a < 1 else 0.0
            groove = .95 * exp(-((u + .03 * sin(z * .16)) / .13) ** 2) * sm(3, 16, front) * sm(Z0 + 3, Z0 + 20, z)
            wave = .28 * sin(z * .31 + u * 3.1) * (1 - a) + .22 * sin(z * .17 - u * 5.0) + .25 * sin(z * .9) * sm(.72, .95, a) * (1 - sm(.97, 1, a))   # soft, never even; the edge shows where the teeth rest against it
            y = -.6 + high * dome - groove + wave * min(1, dome * 2)
            pts.append((u * half + lean, y, z)); tints.append(light(lerp3((.92, .64, .64), lerp3((.95, .72, .71), (.95, .75, .73), sm(.1, .6, 1 - a)), dome ** 1.6))); uvs.append((z / 14, u * half / 14))
        idx.append(P.ring(pts, tints, uvs))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NU + 1, closed=False)
    face(P, (0, 200, 0)); return P


# ---- the lower half of a face. A mouth with nothing around it is a hole, and a hole is frightening. So you see whose mouth it is: lips, chin, cheeks, the nose.
# It is smooth and even on purpose, like the practice head students learn on. Nobody in particular, no pores, no stubble, and the eyes lie outside the picture.
def curve(pts, v):
    for (a, p), (b, q) in zip(pts, pts[1:]):
        if v <= b: return lerp(p, q, sm(a, b, max(a, v)))
    return pts[-1][1]


def skin(x, y):
    """How high the face lies at a point. The patient is on their back, so the nose is the highest."""
    a = abs(x); w = curve(((-75, 54), (-35, 60), (0, 67), (45, 73), (95, 75), (170, 72)), y)
    z = curve(((-95, -14), (-62, -4), (-44, 12), (-30, 27), (-15, 34), (0, 37), (40, 42), (80, 43), (110, 41), (135, 40), (152, 45), (175, 38)), y) - 60 * (a / w) ** 2.5
    z += 4.5 * exp(-(x / 15) ** 2 - ((y + 25) / 11) ** 2) + 5 * exp(-((a - 46) / 18) ** 2 - ((y - 103) / 17) ** 2)                 # the chin and the cheekbones
    up = y - 97; ball = 17 * exp(-(up / (8.5 if up < 0 else 15.0)) ** 2 - (a / 10.5) ** 2); ridge = 12.5 * sm(-4, 9, up) * sm(64, 6, up) * exp(-(a / lerp(9.5, 7.5, sm(0, 30, up))) ** 2); nose = math.log(math.exp(ball / 3) + math.exp(ridge / 3) - 1) * 3
    wing = 9.0 * exp(-((a - 12.5) / 5.4) ** 2 - ((y - 95) / 7.0) ** 2)
    return z + math.log(math.exp(nose / 2.5) + math.exp(wing / 2.5) - 1) * 2.5 - 1.1 * exp(-(x / 2.6) ** 2) * sm(78, 82, y) * sm(92, 86, y)


def build_face():
    P = Part('face', 'face'); NT, NL, NS = 176, 12, 58; rows = [[] for _ in range(NL + NS)]; tints = [[] for _ in rows]
    for i in range(NT):
        t = 2 * pi * i / NT; c, s = cos(t), sin(t); L = np.array(lip(t)); d = np.array(lip(t + .01)) - np.array(lip(t - .01)); out = np.array((d[1], -d[0])); out /= np.hypot(*out); out *= 1 if out[0] * L[0] + out[1] * (L[1] - CY) > 0 else -1
        full = abs(s) ** .8; half = lerp(1.8, 3.5 if s > 0 else 4.0, full); tall = lerp(1.5, 2.9, full)
        if s > 0: half *= 1 - .16 * exp(-(c / .07) ** 2) + .10 * exp(-((abs(c) - .2) / .1) ** 2)       # the small dip in the middle of the upper lip
        for j in range(NL):
            a = lerp(pi * 1.16, .12, j / (NL - 1)); o = half * (1 + cos(a)); z = L[2] + tall * sin(a) - .3
            rows[j].append((L[0] + out[0] * o, L[1] + out[1] * o, z)); tints[j].append(light(lerp3((.88, .60, .58), (.84, .55, .52), j / NL)))
        x0, y0, z0 = rows[NL - 1][-1]; X, Y = 80 * spow(c, .72), (132 if s > 0 else 132) * spow(s, .72)
        for j in range(NS):
            r = ((j + 1) / NS) ** 1.45; x, y = lerp(x0, X, r), lerp(y0, CY + Y, r); far = math.hypot(x - x0, y - y0); z = lerp(z0 - .5 * sm(0, 2, far), skin(x, y), sm(0, 15, far))
            warm = .5 * exp(-((abs(x) - 44) / 20) ** 2 - ((y - 80) / 26) ** 2) + .35 * exp(-(x / 13) ** 2 - ((y - 97) / 12) ** 2)
            rows[NL + j].append((x, y, z)); tints[NL + j].append(light(lerp3(lerp3((.84, .55, .52), (.90, .70, .60), sm(-.3, 2.4, far)), (.90, .62, .54), warm)))
    idx = [P.ring(a, b, [(q[0] / 30, q[1] / 30) for q in a]) for a, b in zip(rows, tints)]
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NT)
    face(P, (0, 40, 900)); return P


# ---- the safety glasses every patient gets. They keep the lamp and the splashes out of their eyes, and they spare us a pair of eyes that would only stare
def build_glasses():
    F = Part('frame', 'frame'); G = Part('lens', 'lens'); NU, NV = 64, 18; idx = []
    def at(u, v):
        a = abs(u); x = 69 * u; lo = 121 + 15 * exp(-(x / 11) ** 2) + 9 * a ** 5; hi = 168 - 5 * a ** 3
        q = clamp((1 - a) / .07, 0, 1); e = math.sqrt(1 - (1 - q) ** 2); mid = (lo + hi) / 2; y = mid + (v - .5) * (hi - lo) * max(.3, e)
        return (x, y, 69 - 44 * a ** 2.5 - 7 * ((y - 146) / 24) ** 2)
    for j in range(NV + 1): idx.append(G.ring([at(lerp(-1, 1, i / NU), j / NV) for i in range(NU + 1)], [(1, 1, 1)] * (NU + 1)))
    for a, b in zip(idx, idx[1:]): G.skin(a, b, NU + 1, closed=False)
    face(G, (0, 146, 900))
    rim = [at(lerp(-1, 1, i / 60), 0) for i in range(61)] + [at(1, j / 8) for j in range(1, 8)] + [at(lerp(1, -1, i / 60), 1) for i in range(61)] + [at(-1, 1 - j / 8) for j in range(1, 8)]
    def tube(line, r, closed):
        n = len(line); rings = []
        for i, p in enumerate(line):
            a, b = (line[i - 1], line[(i + 1) % n]) if closed else (line[max(0, i - 1)], line[min(n - 1, i + 1)]); d = np.array(b, float) - np.array(a, float); d /= np.linalg.norm(d); s = np.cross(d, (.2, .3, 1)); s /= np.linalg.norm(s); q = np.cross(s, d)
            rings.append(F.ring([tuple(np.array(p) + (s * cos(k) + q * sin(k)) * r) for k in (2 * pi * m / 8 for m in range(8))], [(1, 1, 1)] * 8))
        for a, b in zip(rings, rings[1:] + (rings[:1] if closed else [])): F.skin(a, b, 8)
    tube(rim, 1.5, True)
    for s in (-1, 1): tube([(s * 67, 148, 27), (s * 73, 147, 20), (s * 77, 145, 8), (s * 78, 142, -14), (s * 77, 138, -38)], 1.7, False)
    F.fix_winding(); return [F, G]


# ---- what the head lies on, and the paper bib over the chest: two calm shapes, so nothing ends in the air
def build_rest():
    P = Part('rest', 'cloth'); NX, NY = 48, 60; idx = []
    for j in range(NY + 1):
        y = lerp(-330, 330, j / NY); pts = []
        for i in range(NX + 1):
            x = lerp(-230, 230, i / NX); chest = sm(-52, -120, y); pts.append((x, y, lerp(-44 + 10 * sm(40, 110, abs(x)), 16 - 46 * (abs(x) / 200) ** 2.2 + 1.3 * sin(x * .05 + y * .03) * sm(20, 90, abs(x)), chest)))
        idx.append(P.ring(pts, [(1, 1, 1)] * (NX + 1), [(q[0] / 20, q[1] / 20) for q in pts]))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NX + 1, closed=False)
    face(P, (0, 40, 900)); return P


# ---- the floor of the mouth. Without it you look past the gum into nothing once the tongue moves over. It also takes up the gum behind the last teeth, where it really goes on into the cheek
def build_floor():
    P = Part('floor', 'cheek'); NU, NZ = 44, 60; w, zb, zf = M.inner_width(); ex, ez = B.arch(B.SMAX)[:2]; idx = []
    for i in range(NZ + 1):
        z = lerp(-47, zf + 1, i / NZ); behind = sm(ez + 4, ez - 7, z); half = lerp(w(clamp(z, zb, zf)) + 3.0, 37.0, sm(ez + 3, ez - 9, z)); pts, tints = [], []
        for j in range(NU + 1):
            u = lerp(-1, 1, j / NU); x = u * half; pad = exp(-((abs(x) - abs(ex)) / 7.5) ** 2) * sm(ez - 15, ez - 4, z) * behind
            y = 2.2 + 1.8 * (1 - u * u) + 1.1 * exp(-(x / 2.2) ** 2) * sm(-30, -10, z) + 8.0 * pad + 2.5 * sm(ez - 2, ez - 16, z) - 3.0 * (u * u) ** 3 * behind
            pts.append((x, y, z)); tints.append(light((.94, .71, .70)))
        idx.append(P.ring(pts, tints, [(q[0] / 14, q[2] / 14) for q in pts]))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NU + 1, closed=False)
    face(P, (0, 300, 0)); return P


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rng = random.Random(1907); lower = [B.build_tooth(t, i, rng) for i, t in enumerate(B.TEETH)] + [B.build_gum()]
    around = [build_cheek(), build_floor(), build_tongue(), build_face(), build_rest()] + build_glasses()
    B.set_curve(M.UP_RX, M.UP_RZ); B.set_teeth(M.UP_HALF); rng = random.Random(2203)
    upper = [B.build_tooth(t, i, rng, name='up_tooth_%02d') for i, t in enumerate(B.TEETH)] + [B.build_gum(name='up_gum')]; sides = B.measure(upper); palate = build_palate()
    with open(os.path.join(HERE, 'upper.js'), 'w') as f:
        f.write('// Written by model/chair.py. Where the surface of the upper teeth is, measured from the model, in the upper jaw\'s own space (built like a lower jaw).\n')
        f.write('window.JAW_UP = ' + json.dumps(dict(rx=M.UP_RX, rz=M.UP_RZ, turn=dict(y=M.YC, hy=M.HY, hz=M.HZ, open=M.OPEN), sides=sides, teeth=[dict(kind=t['kind'], s=round(t['s'], 3), w=t['w']) for t in B.TEETH]), separators=(',', ':')) + ';\n')
    B.set_curve(M.LOW_RX, M.LOW_RZ); B.set_teeth(M.LOW_HALF); upper.append(palate)
    # the soft shadow is worked out with everything where it is in the open mouth; the upper pieces are turned over for that and keep only the result
    turned = []
    for p in upper: q = Part(p.name, p.mat, kind=p.kind, sharp=p.sharp); q.v = [M.up(v) for v in p.v]; q.f = [tuple(reversed(f)) for f in p.f]; q.tint = p.tint; q.uv = p.uv; turned.append(q)
    B.paint_shadow(lower + turned + around[:4], reach=13.0, rays=32, floor=.74, only=turned + around[:3])   # light goes far into soft tissue, so nothing in a mouth is as dark as in a box of the same shape
    B.paint_shadow(around[:5] + around[5:6], reach=26.0, rays=40, floor=.5, only=around[3:5])
    for p in around[5:]: p.ao = [1.0] * len(p.v)
    for p, q in zip(upper, turned): p.ao = q.ao
    parts = upper + around; print('built', sum(len(p.v) for p in parts), 'points in', round(time.time() - T0, 1), 's'); sys.stdout.flush()
    mats = {n: bpy.data.materials.new(n) for n in {p.mat for p in parts}}; B.to_blender(parts, mats)
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, 'chair.glb'), export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_texcoords=True,
                              export_cameras=False, export_lights=False, export_animations=False, export_skins=False, export_morph=False)
    print('saved', round(os.path.getsize(os.path.join(HERE, 'chair.glb')) / 1024), 'KB in', round(time.time() - T0, 1), 's')


if __name__ == '__main__': main()
