# Mirror Hand: makes the eight patients and the dentist's chair in Blender.
#
# Why this exists: the start screen used to show teeth and gum lying alone on a tray. The owner called it "creep af", and he was right:
# teeth without a person look like a body part. So now somebody sits in your chair, and you only go to the teeth when you tap the mouth.
# The first faces grinned and stared, and the owner said they looked ill. So now the skin is warm, the lids hang low and the mouth is closed; it opens when you tap it.
# The people are round and simple like vinyl toys on purpose. A face that is almost real is exactly what gets creepy again.
#
# Run it from the game folder:   blender -b --python model/people.py
# It writes:  model/people.glb   one chair, one body that everybody shares, and a head for each patient. people.js puts them together.
#
# A head is about 2 units high. x is right, y goes back, z is up in this file; the saved model has y up and z toward you, like the game.
# Colours are saved per point, with soft shadows painted into the corners. The fourth number of a colour is how matt the spot is (0 wet, 1 dry).

import bpy, sys, os, math, random, struct, json, time
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); T0 = time.time()
sin, cos, pi, hypot = math.sin, math.cos, math.pi, math.hypot
def sm(a, b, t): t = max(0, min(1, (t - a) / (b - a))); return t * t * (3 - 2 * t)
def rgb(h): return tuple(int(h[i:i+2], 16) / 255 for i in (1, 3, 5))
def shade(h, r, g, b): c = rgb(h); return '#%02x%02x%02x' % tuple(min(255, int(255 * v * k)) for v, k in zip(c, (r, g, b)))

# who they are is told in game.js; this is what they look like. smile: how open the mouth is, worry: how the brows stand
P = [
 dict(key='anna',  skin='#f2a890', hair='#6b3f28', style='pony',   w=1.00, brow='#5a3422', smile=.55, worry=0),
 dict(key='jonas', skin='#dc957c', hair='#2e2320', style='tousle', w=.98,  brow='#2e2320', smile=.30, worry=.2),
 dict(key='marta', skin='#f4ac9a', hair='#c98d4e', style='bun',    w=1.05, brow='#9a6a38', smile=.75, worry=0),
 dict(key='paul',  skin='#e69984', hair='#9b9a98', style='sides',  w=1.08, brow='#8b8987', smile=.12, worry=1, tache=1),
 dict(key='lea',   skin='#8a4e38', hair='#2a1d1a', style='curly',  w=1.00, brow='#2a1d1a', smile=.50, worry=0, glasses='#d9b36a'),
 dict(key='erik',  skin='#efa28a', hair='#d8a860', style='short',  w=.95,  brow='#b98a4a', smile=.80, worry=-.1),
 dict(key='rosa',  skin='#dc8f78', hair='#a33f34', style='bob',    w=1.00, brow='#7a3028', smile=.25, worry=.1),
 dict(key='karl',  skin='#eb9f8d', hair='#eceae6', style='sides',  w=1.04, brow='#d9d5cc', smile=.45, worry=.3, beard=1, tache=1, glasses='#2f3a44'),
]
bpy.ops.wm.read_factory_settings(use_empty=True)
PARTS = {}   # group name -> objects; every object remembers its colour and how matt it is
GROUP = ['']
def tag(o, col, rough):
    o['col'] = rgb(col); o['rough'] = rough; PARTS.setdefault(GROUP[0], []).append(o); return o
def mesh(name, V, F):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], F); me.validate(); me.update(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    return o
def ball(c, r, n=12, rot=None, f=None):
    V = []; F = []; m = n * 2; r = (r, r, r) if not hasattr(r, '__len__') else r; R = rot or Matrix.Identity(3)
    V.append(Vector(c) + R @ (f(Vector((0, 0, 1))) if f else Vector((0, 0, r[2]))))
    for i in range(1, n):
        for j in range(m): t = pi * i / n; a = 2 * pi * j / m; d = Vector((sin(t) * cos(a), sin(t) * sin(a), cos(t))); V.append(Vector(c) + R @ (f(d) if f else Vector((d.x * r[0], d.y * r[1], d.z * r[2]))))
    V.append(Vector(c) + R @ (f(Vector((0, 0, -1))) if f else Vector((0, 0, -r[2])))); e = len(V) - 1
    for j in range(m): k = (j + 1) % m; F.append((0, 1 + j, 1 + k)); F.append((e, e - m + k, e - m + j))
    for i in range(n - 2):
        for j in range(m): k = (j + 1) % m; a = 1 + i * m; F.append((a + j, a + m + j, a + m + k, a + k))
    return mesh('ball', V, F)
def tube(pts, rad, sides=10, steps=6):
    """A round tube through the points, with round ends."""
    P3 = [Vector(p) for p in pts]; R = list(rad) if hasattr(rad, '__len__') else [rad] * len(P3); C = []
    for i in range(len(P3) - 1):
        a, b, c, d = P3[max(0, i - 1)], P3[i], P3[i + 1], P3[min(len(P3) - 1, i + 2)]
        for k in range(steps + (i == len(P3) - 2)): t = k / steps; C.append((.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3), R[i] + (R[i + 1] - R[i]) * (t * t * (3 - 2 * t))))
    t0 = (C[1][0] - C[0][0]).normalized(); t1 = (C[-1][0] - C[-2][0]).normalized(); cap = [(.0, 1.0), (.5, .866), (.866, .5)]
    C = [(C[0][0] - t0 * C[0][1] * h, C[0][1] * w) for h, w in reversed(cap[1:])] + C + [(C[-1][0] + t1 * C[-1][1] * h, C[-1][1] * w) for h, w in cap[1:]]
    V = []; F = []; up = Vector((0, 0, 1)) if abs(t0.z) < .8 else Vector((1, 0, 0)); x = t0.cross(up).normalized()
    for i, (p, r) in enumerate(C):
        t = (C[min(len(C) - 1, i + 1)][0] - C[max(0, i - 1)][0]).normalized(); x = (x - t * x.dot(t)).normalized(); y = t.cross(x)
        for j in range(sides): a = 2 * pi * j / sides; V.append(p + (x * cos(a) + y * sin(a)) * r)
    for i in range(len(C) - 1):
        for j in range(sides): k = (j + 1) % sides; F.append((i * sides + j, i * sides + k, (i + 1) * sides + k, (i + 1) * sides + j))
    n = len(V); V += [C[0][0] - t0 * C[0][1] * .4, C[-1][0] + t1 * C[-1][1] * .4]; e = (len(C) - 1) * sides
    for j in range(sides): k = (j + 1) % sides; F.append((n, k, j)); F.append((n + 1, e + j, e + k))
    return mesh('tube', V, F)
def box(c, h, bev, seg=3, rot=(0, 0, 0)):
    V = [(x * h[0], y * h[1], z * h[2]) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]; F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    o = mesh('box', V, F); o.location = c; o.rotation_euler = rot; b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = seg; b.limit_method = 'NONE'; b.harden_normals = False; w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = False; return o
def fuse(objs, voxel, smooth, tris):
    """Melts several shapes into one skin and brings it down to about this many triangles."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.active_object; r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel; r.use_smooth_shade = True
    s = o.modifiers.new('k', 'SMOOTH'); s.factor = .5; s.iterations = smooth; bpy.ops.object.convert(target='MESH'); o = bpy.context.active_object
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n; bpy.ops.object.convert(target='MESH'); o = bpy.context.active_object
    for p in o.data.polygons: p.use_smooth = True
    return o

# ---- the head of one patient
def head(c):
    GROUP[0] = 'head_' + c['key']; W = c['w']; skin = c['skin']; hair = c['hair']
    def H(d):   # an egg, a little wider at the cheeks, with a soft chin
        x, y, z = d; q = math.sqrt(max(1e-9, x * x + y * y)); k = (q ** .80) / q if z < 0 else 1; k = 1 + (k - 1) * sm(0, .35, -z) if z < 0 else 1; w = W * 1.07 * k; return Vector((x * w, y * .96 * k, z * (1.02 if z > 0 else .90)))
    o = tag(ball((0, 0, 0), 1, 60 if c.get('beard') else 34, f=H), skin, .50); bvh = BVHTree.FromPolygons([v.co for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
    def on(x, z, off=0): h = bvh.ray_cast(Vector((x, -3, z)), Vector((0, 1, 0))); return (h[0] + h[1] * off) if h[0] else Vector((x, 0, z))
    def patch(f, off, nu=24, nv=7, thick=0):   # a shape laid on the face: f(u, v) gives x and z
        V = []; F = []
        for i in range(nu + 1):
            for j in range(nv + 1): x, z = f(i / nu, j / nv); e = min(i, nu - i) / nu * 4; g = min(j, nv - j) / nv * 4; V.append(on(x, z, off + thick * min(1, e) ** .5 * min(1, g) ** .5))
        for i in range(nu):
            for j in range(nv): a = i * (nv + 1) + j; F.append((a, a + 1, a + nv + 2, a + nv + 1))
        q = mesh('patch', V, F); return q
    tag(ball(on(0, -.13, .02), (.115, .11, .095), 9), skin, .5)
    tag(tube([(0, .14, -.5), (0, .24, -1.25)], [.44, .40], 20, 3), skin, .55)
    for s in (-1, 1):
        tag(ball((s * 1.0 * W, .08, -.06), (.13, .17, .24), 9), skin, .5)
        def cheek(u, v, s=s): return s * .60 + .17 * v ** .5 * cos(u * 2 * pi), -.27 + .11 * v ** .5 * sin(u * 2 * pi)
        tag(patch(cheek, .006, 20, 3), shade(skin, 1.02, .86, .82), .6)
        tag(tube([on(s * (.23 + .27 * t), .37 - .03 * t + c['worry'] * (.07 * (1 - t) - .03 * t) + .035 * sin(t * pi), .02) for t in (0, .33, .66, 1)], [.030, .036, .032, .018], 7, 3), c['brow'], .7)
    # the mouth is closed and at ease: one soft line, a little higher on one side. Nobody grins at a dentist for ten minutes
    GROUP[0] = 'shut_' + c['key']
    lift = .035 * (1 - c['worry']); wd = .25 + .05 * c['smile']; cur = .075 * (1 - .75 * c['worry'])
    L2 = [on(wd * t, -.46 + cur * t * t + lift * max(0, t) ** 2, .006) for t in (-1, -.6, -.2, .2, .6, 1)]
    tag(tube(L2, [.014, .024, .027, .027, .024, .014], 8, 5), shade(skin, .62, .40, .38), .5)
    for q in (0, -1): tag(ball(L2[q], (.030, .018, .030), 6), shade(skin, .74, .52, .48), .55)
    # the open mouth, for when you tap it: a soft D with one clean white band of teeth, and the tongue below
    GROUP[0] = 'open_' + c['key']; dull = c['worry'] >= 1; mw, top, dep = (.25, -.40, .25) if dull else (.33, -.395, .27); upz = lambda x: top + (-.035 if dull else .05) * (x / mw) ** 2;   # somebody who is worried opens up because you ask, and does not beam
    loz = lambda x: upz(x) - dep * max(0, 1 - abs(x / mw) ** 2.4) ** .62; X = lambda u: mw * sin((u - .5) * pi)
    tag(patch(lambda u, v: (X(u) * 1.09, (upz(X(u)) + .026) * (1 - v) + (loz(X(u)) - .030) * v), .012, 28, 9, .02), shade(skin, .86, .64, .62), .45)
    tag(patch(lambda u, v: (X(u), upz(X(u)) * (1 - v) + loz(X(u)) * v), .036, 28, 6), '#a8484a', .6)
    tag(patch(lambda u, v: (X(u) * .62, (loz(X(u) * .62) + .012) * (1 - v) + (loz(X(u) * .62) + .012 + dep * .36 * max(0, 1 - (2 * u - 1) ** 2) ** .5) * v), .042, 16, 5, .012), '#ea8f92', .4)
    tag(patch(lambda u, v: (X(u) * .93, (upz(X(u) * .93) - .010) * (1 - v) + max(loz(X(u) * .93) + .01, upz(X(u) * .93) - .010 - .125) * v), .046, 24, 4, .012), '#fdfbf6', .18)
    GROUP[0] = 'head_' + c['key']
    # ---- hair
    rnd = random.Random(3); cl = lambda v: max(-1, min(1, v))
    def cap(line, thick, upper=None, n=18, m=72, bump=0, hang=0, flare=0):
        """Hair that grows from the crown down to a hairline. The rows of points follow that line, so its edge is clean."""
        V = []; F = []
        for j in range(m):
            az = 2 * pi * j / m - pi; fr = abs(az) / pi; t1 = math.acos(cl(line(fr))); t0 = math.acos(cl(upper(fr))) if upper else 0
            for i in range(n + 1):
                u = i / n; t = t0 + (t1 - t0) * u; d = Vector((sin(t) * sin(az), -sin(t) * cos(az), cos(t))); p = H(d); k = (1 - u ** 7) ** .5 if u < 1 else 0
                if upper: k *= min(1, u * 5) ** .5
                if t1 - t0 < .02: k = 0
                b = bump * (sin(7 * az + 5 * d.z) * .5 + sin(13 * az - 4 * d.z) * .3) * k if bump else 0
                if hang and d.z < 0: q = H(Vector((sin(az), -cos(az), 0))); m2 = sm(0, -.5, d.z); p = Vector((p.x + (q.x - p.x) * m2, p.y + (q.y - p.y) * m2, p.z))
                q = p * (.965 + k * (thick + .035 + flare * sm(.3, -.6, d.z)) + b); V.append(Vector((q.x, q.y, p.z * (.965 + k * (thick + .035)) if not hang or d.z > 0 else p.z)))
        for j in range(m):
            for i in range(n): a = j * (n + 1) + i; b = ((j + 1) % m) * (n + 1) + i; F.append((a, a + 1, b + 1, b))
        return tag(mesh('cap', V, F), hair, .58)
    face = lambda hi, temple, nape: (lambda fr: hi + (temple - hi) * sm(.16, .30, fr) + (nape - temple) * sm(.34, .52, fr)); st = c['style']
    if st == 'pony':
        cap(face(.60, .10, -.55), .11); tag(tube([(0, .95, .55), (.45, 1.25, .45), (.95, .95, -.15), (1.12, .45, -.95), (1.02, .15, -1.45)], [.16, .26, .30, .22, .05], 12), hair, .55)
        tag(tube([(-.50, -.72, .72), (-.05, -.86, .78), (.45, -.80, .62), (.82, -.50, .25)], [.05, .15, .15, .04], 10), hair, .55)
    if st == 'tousle':
        cap(face(.62, .12, -.45), .12, bump=.05); L = []
        for i in range(26): a = rnd.uniform(-1.5, 1.5); t = rnd.uniform(.05, .75); d = Vector((sin(t) * sin(a), -sin(t) * cos(a) * .9, cos(t))); L.append(ball(H(d) * 1.09, (.22, .22, .14), 8, Matrix.Rotation(rnd.uniform(0, 3), 3, 'Z') @ Matrix.Rotation(rnd.uniform(-.5, .5), 3, 'X')))
        tag(fuse(L, .035, 2, 2600), hair, .6)
    if st == 'bun': cap(face(.58, .08, -.5), .11); tag(ball((0, .25, 1.42), (.44, .42, .38), 12), hair, .55); tag(tube([(.45, -.74, .70), (0, -.88, .74), (-.5, -.78, .58), (-.84, -.46, .18)], [.05, .14, .14, .04], 10), hair, .55)
    if st == 'sides': cap(lambda fr: .52 - .50 * sm(.30, .36, fr) - .55 * sm(.42, .6, fr), .085, upper=lambda fr: .52, n=10)
    if st == 'short': cap(face(.66, .16, -.35), .10); tag(tube([(-.60, -.58, .84), (-.1, -.78, .98), (.48, -.64, .88)], [.05, .17, .06], 12), hair, .55)
    if st == 'curly':
        L = [cap(face(.60, .05, -.7), .12)]; PARTS[GROUP[0]].pop()
        for i in range(330):
            z = rnd.uniform(-.6, 1); az = rnd.uniform(-pi, pi); fr = abs(az) / pi
            if z < (.66 if fr < .22 else .05 if fr < .34 else -.6): continue
            q = math.sqrt(1 - z * z); L.append(ball(H(Vector((q * sin(az), -q * cos(az), z))) * 1.18, rnd.uniform(.15, .22), 7))
        tag(fuse(L, .05, 1, 7000), hair, .6)
    if st == 'bob': cap(lambda fr: .48 - 1.36 * sm(.19, .27, fr), .12, n=24, m=84, hang=1, flare=.07)
    if c.get('beard'):
        V = []; F = []; n, m = 44, 120   # from ear to ear, around the mouth
        for j in range(m + 1):
            az = (j / m - .5) * 2 * pi * .47; fr = abs(az) / pi; z0 = -.42 + .50 * sm(.20, .42, fr)
            for i in range(n + 1):
                u = i / n; t = math.acos(cl(z0)) + (pi * .985 - math.acos(cl(z0))) * u; d = Vector((sin(t) * sin(az), -sin(t) * cos(az), cos(t))); p = H(d); e = min(1, min(u * 6, min(j, m - j) / m * 14)) ** .5
                hole = sm(1.0, 1.35, (((p.x) / .37) ** 2 + ((p.z + .50) / .20) ** 2) ** .5); k = e * hole; V.append(p * (.97 + .19 * k) + Vector((0, 0, -.12 * k * sm(0, .7, u))))
        for j in range(m):
            for i in range(n): a = j * (n + 1) + i; F.append((a, a + 1, a + n + 2, a + n + 1))
        tag(mesh('beard', V, F), hair, .7)
    if c.get('tache'):
        for s in (-1, 1): tag(tube([on(s * .02, -.30, .05), on(s * .18, -.315, .06), on(s * .38, -.37, .02)], [.045, .058, .015], 8, 4), hair, .65)
    if c.get('glasses'):
        for s in (-1, 1):
            ce = on(s * .34, .11, .13); tag(tube([(ce.x + .25 * cos(a), ce.y, ce.z + .22 * sin(a)) for a in [2 * pi * i / 18 for i in range(19)]], .022, 6, 2), c['glasses'], .3); tag(tube([(s * .59, ce.y + .03, .13), (s * .99 * W, -.15, .12)], .020, 6, 2), c['glasses'], .3)
        tag(tube([on(-.10, .13, .13), on(0, .16, .12), on(.10, .13, .13)], .02, 6, 3), c['glasses'], .3)
    # the eyes are a model of their own, so that they can blink
    GROUP[0] = 'eyes_' + c['key']
    for s in (-1, 1):
        e = on(s * .36, .08, 0); n = bvh.ray_cast(Vector((s * .36, -3, .08)), Vector((0, 1, 0)))[1]; R = Vector((0, -1, 0)).rotation_difference(n).to_matrix()
        tag(ball(e, (.098, .052, .128), 12, R), '#2a1a14', .22); tag(ball(e + R @ Vector((-.030, -.050, .020)), .020, 6), '#fff6ea', .4)
        low = .30 + .22 * (1 - c['worry'])   # how far the lid hangs down
        V = []; F = []; nu, nv = 18, 8
        for i in range(nu + 1):
            for j in range(nv + 1):
                t = j / nv; zz = 1.16 - t * (low + .16) * 1.0; x = (i / nu * 2 - 1) * math.sqrt(max(0, 1 - min(1, zz / 1.18) ** 2)); y = -math.sqrt(max(0, 1 - x * x - (zz / 1.18) ** 2 * .999)); V.append(e + R @ Vector((x * .118, y * .072, zz * .128)))
        for i in range(nu):
            for j in range(nv): a = i * (nv + 1) + j; F.append((a, a + 1, a + nv + 2, a + nv + 1))
        tag(mesh('lid', V, F), shade(skin, .93, .86, .84), .55)
        tag(tube([e + R @ Vector((x * .112, -.072 * math.sqrt(max(0, 1 - x * x * .9 - ((1 - low) / 1.18) ** 2 * .8)) - .004, (1 - low) * .128 - .018 * x * x)) for x in (-.86, -.45, 0, .45, .86)], [.008, .013, .014, .013, .008], 6, 3), shade(skin, .48, .34, .32), .6)

# ---- what everybody shares: the body, the folded hands, the bib and the chair
def shared():
    GROUP[0] = 'cloth'
    B = [ball((0, .25, -2.95), (1.30, .80, 1.60), 20), ball((0, .22, -1.86), (1.28, .60, .56), 16), ball((0, .05, -3.9), (1.18, .88, .9), 16)]
    for s in (-1, 1): B.append(tube([(s * .92, .22, -1.86), (s * 1.50, .10, -2.60), (s * 1.62, -.12, -3.35), (s * 1.34, -.62, -3.80), (s * .62, -1.02, -3.80)], [.44, .42, .39, .36, .27], 16))
    body = tag(fuse(B, .055, 14, 6500), '#ffffff', .88); tag(tube([(.58 * cos(a), .10 + .56 * sin(a), -1.27 - .10 * max(0, -sin(a))) for a in [2 * pi * i / 20 for i in range(21)]], .125, 10, 2), '#ffffff', .88)
    GROUP[0] = 'hands'
    for s in (-1, 1): q = .10 if s > 0 else 0; z = .07 * s; tag(fuse([ball((s * .34, -1.14 - q, -3.80 + z), (.34, .19, .24), 12), tube([(s * .42, -1.2, -3.65), (s * .22, -1.32, -3.52)], [.10, .085], 9, 3)] + [tube([(s * .22, -1.24 - q, -3.66 - .12 * k + z), (-s * .14, -1.26 - q, -3.70 - .115 * k + z)], [.085, .072], 9, 3) for k in range(4)], .025, 4, 1500), '#ffffff', .52)
    GROUP[0] = 'chair'
    bb = BVHTree.FromPolygons([v.co.copy() for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons]); V = []; F = []; n = 14
    for i in range(n + 1):
        for j in range(n + 1): x = -.80 + 1.6 * i / n; z = -1.80 - 1.60 * j / n; h = bb.ray_cast(Vector((x, -4, z)), Vector((0, 1, 0))); V.append((x, min(h[0].y if h[0] else 0, -.30) - .06, z))
    for i in range(n):
        for j in range(n): a = i * (n + 1) + j; F.append((a, a + 1, a + n + 2, a + n + 1))
    b = mesh('bib', V, F); k = b.modifiers.new('k', 'SMOOTH'); k.iterations = 10; so = b.modifiers.new('o', 'SOLIDIFY'); so.thickness = .03; so.offset = 1; tag(b, '#e3f1f1', .8)
    for s in (-1, 1): tag(tube([(s * .74, -.46, -1.86), (s * .66, -.24, -1.42), (s * .52, .25, -1.24)], .022, 6, 5), '#b9c2c7', .25); tag(box((s * .74, -.52, -1.88), (.07, .035, .09), .02, 2), '#b9c2c7', .25)
    pad, shell, steel, tr = '#5f9c98', '#f1f3f1', '#b9c2c7', '#41505c'
    tag(box((0, 1.18, .05), (.98, .26, .62), .25, 4), pad, .42); tag(box((0, 1.42, -2.95), (1.62, .34, 2.05), .33, 4), pad, .42); tag(box((0, 1.78, -2.95), (1.72, .16, 2.15), .15), shell, .3)
    tag(tube([(0, 1.55, -.3), (0, 1.60, -1.3)], .13, 10, 2), steel, .25); tag(box((0, -.9, -4.95), (1.55, 2.2, .36), .33, 4), pad, .42); tag(box((0, -.9, -5.32), (1.65, 2.3, .16), .15), shell, .3)
    tag(box((0, -3.05, -6.35), (1.35, .26, 1.35), .24, 3, (-.16, 0, 0)), pad, .42); tag(box((0, -3.95, -7.88), (1.3, .75, .13), .12), shell, .3)
    for s in (-1, 1):
        tag(box((s * 2.06, -.25, -3.98), (.24, 1.25, .17), .15), pad, .42); tag(box((s * 2.06, .3, -4.5), (.17, .35, .6), .12), shell, .3)
        tag(tube([(s * .55, .1, -4.35), (s * .68, -1.7, -4.28), (s * .68, -2.9, -4.55), (s * .62, -3.45, -5.5), (s * .58, -3.75, -7.1)], [.62, .55, .50, .42, .34], 16, 5), tr, .88); tag(ball((s * .60, -4.05, -7.45), (.34, .62, .30), 10), '#f4f2ee', .6)
    GROUP[0] = 'foot'
    tag(tube([(0, .2, -5.9), (0, .2, -8.2)], [.75, .85], 24, 2), shell, .35); tag(ball((0, .2, -8.3), (2.3, 2.3, .35), 14), shell, .35)

shared()
for c in P: head(c)
bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()


# ---- one list of points per group, with the soft shadows painted in
OUT = {}
for g, objs in PARTS.items():
    pos, nor, col, tri, base = [], [], [], [], 0
    for o in objs:
        e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); M = o.matrix_world; N = M.to_3x3()
        pos += [tuple(M @ v.co) for v in me.vertices]; nor += [tuple((N @ v.normal).normalized()) for v in me.vertices]; c = list(o['col']); col += [(*c, o['rough'])] * len(me.vertices)
        tri += [tuple(base + i for i in t.vertices) for t in me.loop_triangles]; base += len(me.vertices); e.to_mesh_clear()
    OUT[g] = [np.array(pos), np.array(nor), np.array(col), np.array(tri)]
    if g[:5] in ('head_', 'eyes_', 'shut_', 'open_'): OUT[g][0] += np.array([0, -.05, -.30])   # the head sits low between the shoulders, without a long neck
rng = np.random.default_rng(1); RAYS = rng.normal(size=(36, 3)); RAYS /= np.linalg.norm(RAYS, axis=1)[:, None]
def tree(gs):
    V = []; F = []; b = 0
    for g in gs: p, _, _, t = OUT[g]; V += [tuple(v) for v in p]; F += [tuple(int(b + i) for i in q) for q in t]; b += len(p)
    return BVHTree.FromPolygons(V, F)
def occlude(g, bvh, reach=1.1):
    p, n, c, _ = OUT[g]; ao = np.ones(len(p))
    for i in range(len(p)):
        a = Vector(p[i]); m = n[i]; hit = 0.; w = 0.; o = a + Vector(m) * .025
        for r in RAYS:
            d = float(r @ m); r2 = r if d > 0 else -r; d = abs(d); h = bvh.ray_cast(o, Vector(r2), reach); w += d
            if h[0] is not None: hit += d * (1 - h[3] / reach) ** .7
        ao[i] = 1 - hit / w
    k = np.clip(ao, 0, 1)[:, None] ** 1.15
    dark = c[:, :3] * np.array([.50, .36, .36]) if g.startswith('head') else c[:, :3] * .42   # skin turns warm in the shade, not grey
    c[:, :3] = dark + (c[:, :3] - dark) * k
body = ['cloth', 'hands', 'chair', 'head_anna']; B0 = tree(body)
for g in ('cloth', 'hands', 'chair'): occlude(g, B0)
for c in P: occlude('head_' + c['key'], tree(['head_' + c['key'], 'cloth', 'chair']))

# ---- save it small: places in 16 bits, directions in 8, colours in 8 (as square roots, so dark colours keep their steps)
blob = bytearray(); js = dict(asset=dict(version='2.0', generator='Mirror Hand model/people.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[dict(name='toy')], accessors=[], bufferViews=[], buffers=[])
def view(b, target, stride=None):
    while len(blob) % 4: blob.append(0)
    v = dict(buffer=0, byteOffset=len(blob), byteLength=len(b), target=target); blob.extend(b)
    if stride: v['byteStride'] = stride
    js['bufferViews'].append(v); return len(js['bufferViews']) - 1
def acc(**k): js['accessors'].append(k); return len(js['accessors']) - 1
total = 0
for g, (p, n, c, t) in OUT.items():
    p = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1); n = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1); mid = (p.max(0) + p.min(0)) / 2
    if g.startswith('eyes'): mid[1] = .08 - .30   # a blink squeezes the eye toward its own middle
    if g.startswith('open'): mid[1] = -.46 - .30   # the mouth opens up and down from where the closed line is
    s = float(np.abs(p - mid).max()); q = np.zeros((len(p), 4), np.int16); q[:, :3] = np.round((p - mid) / s * 32767); m = np.zeros((len(p), 4), np.int8); m[:, :3] = np.round(n * 127)
    k = np.zeros((len(p), 4), np.uint8); k[:, :3] = np.round(np.clip(c[:, :3], 0, 1) * 255); k[:, 3] = np.round(c[:, 3] * 255); assert len(p) < 65536
    a = [acc(bufferView=view(q.tobytes(), 34962, 8), componentType=5122, normalized=True, count=len(p), type='VEC3', min=[int(v) for v in q[:, :3].min(0)], max=[int(v) for v in q[:, :3].max(0)]), acc(bufferView=view(m.tobytes(), 34962, 4), componentType=5120, normalized=True, count=len(p), type='VEC3'),
         acc(bufferView=view(k.tobytes(), 34962, 4), componentType=5121, normalized=True, count=len(p), type='VEC4'), acc(bufferView=view(t.astype(np.uint16).tobytes(), 34963), componentType=5123, count=int(t.size), type='SCALAR')]
    js['meshes'].append(dict(name=g, primitives=[dict(attributes=dict(POSITION=a[0], NORMAL=a[1], COLOR_0=a[2]), indices=a[3], material=0)])); js['nodes'].append(dict(name=g, mesh=len(js['meshes']) - 1, translation=[float(v) for v in mid], scale=[s] * 3)); js['scenes'][0]['nodes'].append(len(js['nodes']) - 1); total += len(t); print('%-12s %6d triangles %6d points' % (g, len(t), len(p)))
while len(blob) % 4: blob.append(0)
js['buffers'] = [dict(byteLength=len(blob))]; J = json.dumps(js, separators=(',', ':')).encode(); J += b' ' * (-len(J) % 4)
with open(os.path.join(HERE, 'people.glb'), 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(J) + 8 + len(blob)) + struct.pack('<II', len(J), 0x4E4F534A) + J + struct.pack('<II', len(blob), 0x004E4942) + blob)
print('people.glb %.2f MB, %d triangles in all, %.0f s' % ((12 + 16 + len(J) + len(blob)) / 1e6, total, time.time() - T0))
