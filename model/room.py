# Mirror Hand: makes the mouth for the room view, where a phone shows it standing on a real table or on a training dummy.
#
# Why this exists: in the game you only ever see the mouth from the front, on a tray. In a room you walk around it
# and see it at life size from every side, so the game's files do not hold up there: the upper jaw hangs in the air
# with nothing holding it, the bases are sharp-edged slabs, and the back is a flat cut.
# So this builds the mouth as a thing that could really stand on a table: a teaching model, two jaws on a small steel
# hinge, with rounded bases. The teeth, the gum and the tongue are the same shapes as in the game.
#
# A phone has to draw this thirty times a second on top of a camera picture, so everything that can be worked out
# here is worked out here: the soft shadow in every corner is painted into the model, the shadow the model throws
# on the table is a small picture, and all pieces of one material are joined so the phone draws six things, not forty.
#
# Run it from the game folder, after build.py:   blender -b --python model/room.py
# It writes:  model/room.glb         teeth, gums, tongue, bases, hinge  (for a table)  and  slim  (thin plates for a dummy)
#             model/room-shadow.png  the soft shadow under the model, seen from above
#             model/room.json        where that shadow lies and how big it is, for room.js
#
# It does not touch the game's files. Lengths are millimetres; x is right, y is up, z is toward you.

import bpy, os, sys, math, json, random, time, zlib, struct
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build as B
import mouth as M
from build import Part, lerp

sin, cos, pi, hypot, sqrt = math.sin, math.cos, math.pi, math.hypot, math.sqrt
T0 = time.time()
TABLE = -14.0                     # the height of the table top: the underside of the lower base


def say(*a): print(*a, round(time.time() - T0, 1), 's'); sys.stdout.flush()


# ---- fewer points. The game shows one or two teeth filling a screen, so its teeth are very finely made. In a room the whole
# mouth is a hand's width on the screen, and every point costs the phone time thirty times a second. So the teeth, the gum and
# the tongue are taken over with every second point along and every second point around, which leaves about a quarter.
def thin(P, n, closed, caps=False):
    """P is built as rows of n points, and with caps one more point closing each end. The same piece, from every second row and point."""
    rows = (len(P.v) - (2 if caps else 0)) // n; pick = sorted(set(range(0, rows, 2)) | {rows - 1})
    cols = list(range(0, n, 2)) if closed else sorted(set(range(0, n, 2)) | {n - 1}); m = len(cols)
    Q = Part(P.name, P.mat, kind=P.kind, sharp=P.sharp); idx = [Q.ring([P.v[i * n + c] for c in cols], [P.tint[i * n + c] for c in cols]) for i in pick]
    for a, b in zip(idx, idx[1:]): Q.skin(a, b, m, closed=closed)
    if caps:
        top = rows * n; Q.fan(idx[-1], Q.ring([P.v[top]], [P.tint[top]]), m, flip=True); Q.fan(idx[0], Q.ring([P.v[top + 1]], [P.tint[top + 1]]), m)
    return Q


def thin_tooth(P): Q = thin(P, 56, True, caps=True); Q.fix_winding(); return Q
def thin_gum(P): Q = thin(P, 39, False); Q.fix_winding(); return Q


def thin_tongue(P):
    Q = thin(P, 41, False); v = np.array(Q.v); f = Q.f[len(Q.f) // 2]; a, b, c = v[f[0]], v[f[1]], v[f[2]]   # it has to face up
    if np.cross(b - a, c - a)[1] < 0: Q.f = [tuple(reversed(g)) for g in Q.f]
    return Q


# ---- a base with both edges rounded, so it catches the light like a cast piece and not like a cut slab
def slab(name, top, low, r_top=1.1, r_low=1.7, wide=1.0):
    P = Part(name, 'base', sharp=40); out = [(x * wide, z * wide) for x, z in B.base_outline()]; n = len(out)
    cx = sum(p[0] for p in out) / n; cz = sum(p[1] for p in out) / n; nrm = []
    for i in range(n):
        a, b = out[i - 1], out[(i + 1) % n]; dx, dz = b[0] - a[0], b[1] - a[1]; l = hypot(dx, dz); nx, nz = dz / l, -dx / l
        if nx * (out[i][0] - cx) + nz * (out[i][1] - cz) < 0: nx, nz = -nx, -nz
        nrm.append((nx, nz))

    def at(off, y): return [(x - nx * off, y, z - nz * off) for (x, z), (nx, nz) in zip(out, nrm)]
    def inward(ring, f): return [(cx + (x - cx) * f, y, cz + (z - cz) * f) for x, y, z in ring]
    rings = [inward(at(r_low, low), f) for f in (.5, 1)]                                                        # the flat underside
    rings += [at(r_low * (1 - sin(k / 4 * pi / 2)), low + r_low * (1 - cos(k / 4 * pi / 2))) for k in range(1, 5)]   # the rounded lower edge
    y0, y1 = low + r_low, top - r_top
    rings += [at(0, lerp(y0, y1, k / 3)) for k in range(1, 4)]                                                   # the wall, in steps, so the shadow near the table has points to sit on
    rings += [at(r_top * (1 - cos(k / 4 * pi / 2)), y1 + r_top * sin(k / 4 * pi / 2)) for k in range(1, 5)]       # the rounded upper edge
    rings += [inward(at(r_top, top), 1 - k / 10) for k in range(1, 10)]                                          # the flat top, in rings, for the soft shadow of the gum
    idx = [P.ring(r) for r in rings]
    for a, b in zip(idx, idx[1:]): P.skin(a, b, n)
    P.fan(idx[-1], P.ring([(cx, top, cz)]), n, flip=True); P.fan(idx[0], P.ring([(cx, low, cz)]), n)
    P.fix_winding(); return P


def to_upper(P):
    """Move a piece built as a lower jaw up into the open upper jaw. Mirroring turns every face inside out, so turn them back."""
    P.v = [M.up(p) for p in P.v]; P.f = [tuple(reversed(f)) for f in P.f]; return P


# ---- the hinge that holds the upper jaw open: a steel pin behind the model, and two arms from each base to it
def turn(y, z):
    """A place on the closed upper jaw, swung up to where it is in the open mouth."""
    dy, dz = y - M.HY, z - M.HZ; return M.HY + dy * M.CA + dz * M.SA, M.HZ - dy * M.SA + dz * M.CA


def bezier(p0, p1, p2, p3, n=18):
    return [tuple((1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * p1[k] + 3 * (1 - t) * t * t * p2[k] + t ** 3 * p3[k] for k in range(2)) for t in [i / n for i in range(n + 1)]]


def arm(name, path, x0, w=5.0, h=3.2, r=1.2):
    """A flat steel bar with rounded edges that follows a curve. path is a row of (y, z)."""
    P = Part(name, 'steel', sharp=40); sec = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        for k in range(6):
            a = (a0 + k / 5) * pi / 2; sec.append((sx * (w / 2 - r) + r * cos(a), sy * (h / 2 - r) + r * sin(a)))
    idx = []
    for i, (y, z) in enumerate(path):
        (ya, za), (yb, zb) = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]; ty, tz = yb - ya, zb - za; l = hypot(ty, tz); ny, nz = -tz / l, ty / l
        idx.append(P.ring([(x0 + a, y + b * ny, z + b * nz) for a, b in sec]))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, len(sec))
    P.fan(idx[-1], P.ring([(x0, path[-1][0], path[-1][1])]), len(sec), flip=True); P.fan(idx[0], P.ring([(x0, path[0][0], path[0][1])]), len(sec))
    P.fix_winding(); return P


LOW_ARM, UP_ARM = 20.5, 14.2      # how far from the middle the arms sit: the upper pair runs inside the lower pair, as the leaves of a door hinge do


def pin():
    """The pin the jaw turns on: a rod with a thicker sleeve where each arm meets it, and rounded ends."""
    P = Part('pin', 'steel', sharp=40); R, RS, L, NA = 3.3, 5.3, 26.5, 36; prof = [(-L, R - 1.2)]
    prof += [(-L + 1.2 * (1 - cos(k / 5 * pi / 2)), R - 1.2 + 1.2 * sin(k / 5 * pi / 2)) for k in range(1, 6)]
    for c in (-LOW_ARM, -UP_ARM, UP_ARM, LOW_ARM):
        prof += [(c - 3.1, R), (c - 3.1, RS - .5), (c - 2.6, RS), (c + 2.6, RS), (c + 3.1, RS - .5), (c + 3.1, R)]
    prof += [(L - 1.2 * (1 - cos(k / 5 * pi / 2)), R - 1.2 + 1.2 * sin(k / 5 * pi / 2)) for k in range(5, 0, -1)] + [(L, R - 1.2)]
    idx = [P.ring([(x, M.HY + r * cos(2 * pi * k / NA), M.HZ + r * sin(2 * pi * k / NA)) for k in range(NA)]) for x, r in prof]
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NA)
    P.fan(idx[-1], P.ring([(L, M.HY, M.HZ)]), NA, flip=True); P.fan(idx[0], P.ring([(-L, M.HY, M.HZ)]), NA)
    P.fix_winding(); return P


def build_hinge():
    low = bezier((-7.5, -12.0), (-7.5, -40.0), (-4.0, M.HZ), (M.HY, M.HZ))                              # out of the back of the lower base, then up to the pin
    up = [turn(y, z) for y, z in bezier((26.6, -12.0), (26.6, -40.0), (25.0, M.HZ), (M.HY, M.HZ))]      # out of the back of the upper base, then down to the pin
    return [pin()] + [arm('arm_low_%d' % i, low, s * LOW_ARM) for i, s in enumerate((-1, 1))] + [arm('arm_up_%d' % i, up, s * UP_ARM) for i, s in enumerate((-1, 1))]


# ---- the shadow on the table: for every spot of the table around the model, how much of the sky the model hides
def table_shadow(parts, cx, cz, half, N=176, rays=220, reach=130.0, near=16.0):
    verts, polys = [], []
    for p in parts:
        o = len(verts); verts.extend(Vector(v) for v in p.v); polys.extend(tuple(o + i for i in f) for f in p.f)
    tree = BVHTree.FromPolygons(verts, polys); dirs = []
    for i in range(rays):   # more of them straight up than sideways, as light from a ceiling and windows falls
        u, v = (i + .5) / rays, (i * 0.61803398875) % 1; r = sqrt(u); a = 2 * pi * v; dirs.append(Vector((r * cos(a), sqrt(1 - u), r * sin(a))))
    A = np.zeros((N, N)); C = np.zeros((N, N))   # A: the wide soft shadow.  C: the dark line right where the model touches the table
    for j in range(N):          # row 0 is the back of the table, the last row is toward you
        z = cz - half + (j + .5) / N * 2 * half
        for i in range(N):
            o = Vector((cx - half + (i + .5) / N * 2 * half, TABLE + .05, z)); occ = 0.0; close = 0.0
            for d in dirs:
                hit = tree.ray_cast(o, d, reach)
                if hit[0] is not None:
                    occ += 1 - .7 * (hit[3] / reach)
                    if hit[3] < near: close += 1 - hit[3] / near
            A[j, i] = occ / rays; C[j, i] = close / rays

    def blur(M, times):         # takes the grain of the sampling out
        for _ in range(times):
            P = np.pad(M, 1, mode='edge'); M = (P[:-2, :-2] + 2 * P[:-2, 1:-1] + P[:-2, 2:] + 2 * P[1:-1, :-2] + 4 * P[1:-1, 1:-1] + 2 * P[1:-1, 2:] + P[2:, :-2] + 2 * P[2:, 1:-1] + P[2:, 2:]) / 16
        return M
    yy, xx = np.mgrid[0:N, 0:N]; edge = np.clip(1 - np.hypot((xx + .5) / N * 2 - 1, (yy + .5) / N * 2 - 1), 0, 1)   # it has to fade to nothing before the edge of the picture
    return np.clip(blur(A, 5) ** 1.35 * .8 + blur(C, 2) * .5, 0, .93) * np.clip(edge * 5, 0, 1) ** 1.5


def save_png(path, alpha):
    """A black picture whose see-through-ness is the shadow. Written by hand so nothing changes the numbers on the way."""
    N = alpha.shape[0]; a = (alpha * 255 + .5).astype(np.uint8); rows = b''.join(b'\x00' + np.stack([np.zeros(N, np.uint8)] * 3 + [a[j]], axis=1).tobytes() for j in range(N))
    def chunk(kind, data): return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', N, N, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b''))


# ---- join all pieces of one material, so the phone draws each material once
def join(name, mat, parts, sharp=None):
    J = Part(name, mat, sharp=sharp); J.ao = []
    for p in parts:
        o = len(J.v); J.v.extend(p.v); J.tint.extend(p.tint); J.ao.extend(p.ao); J.f.extend(tuple(o + i for i in f) for f in p.f)
    return J


def to_blender(parts, mats):
    for p in parts:
        me = bpy.data.meshes.new(p.name); me.from_pydata([(x, -z, y) for x, y, z in p.v], [], p.f); me.update(); me.shade_smooth()
        if p.sharp: me.set_sharp_from_angle(angle=math.radians(p.sharp))
        # the colour of every point is its own tint darkened by the painted shadow. The shadow alone is kept beside it,
        # so room.js can also take the shine out of the corners: a gap between two teeth must not gleam.
        col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); flat = []
        for (r, g, b), a in zip(p.tint, p.ao): flat.extend((r * a, g * a, b * a, a))
        col.data.foreach_set('color', flat); me.color_attributes.active_color = col
        me.materials.append(mats[p.mat]); ob = bpy.data.objects.new(p.name, me); bpy.context.scene.collection.objects.link(ob)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # the lower jaw and the tongue, exactly as the game has them
    rng = random.Random(1907)
    low_teeth = [thin_tooth(B.build_tooth(t, i, rng)) for i, t in enumerate(B.TEETH)]; low_gum = thin_gum(B.build_gum()); tongue = thin_tongue(M.build_tongue())
    low_base = slab('base_low', -.2, TABLE); low_slim = slab('slim_low', -.2, -3.4, r_low=1.3)
    # the upper jaw, built with the same code and its own sizes, then swung up
    B.set_curve(M.UP_RX, M.UP_RZ); B.set_teeth(M.UP_HALF)
    rng = random.Random(2203)
    up_teeth = [to_upper(thin_tooth(B.build_tooth(t, i, rng, name='up_tooth_%02d'))) for i, t in enumerate(B.TEETH)]; up_gum = to_upper(thin_gum(B.build_gum(name='up_gum')))
    B.set_curve(M.LOW_RX, M.LOW_RZ); B.set_teeth(M.LOW_HALF)
    up_base = to_upper(slab('base_up', -.2, -7.1, wide=1.05)); up_slim = to_upper(slab('slim_up', -.2, -3.4, r_low=1.3, wide=1.05))
    hinge = build_hinge()
    soft = low_teeth + up_teeth + [low_gum, up_gum, tongue]; table_set = soft + [low_base, up_base] + hinge
    say('built', sum(len(p.v) for p in table_set), 'points in')

    # the soft shadow in the corners, with the table itself in the way, so the base darkens toward the table
    ground = Part('ground', 'base'); ground.ring([(-400, TABLE - .3, -400), (400, TABLE - .3, -400), (400, TABLE - .3, 400), (-400, TABLE - .3, 400)]); ground.f.append((0, 3, 2, 1))
    B.paint_shadow(table_set + [ground], reach=14.0, rays=28, floor=.36, only=table_set)
    B.paint_shadow(soft + [low_slim, up_slim], reach=9.0, rays=28, floor=.62, only=[low_slim, up_slim])   # lighter: this is the palate and the floor of the mouth, and it must stay a friendly pink
    say('shadow in the corners painted')

    # the shadow on the table
    xs = [v[0] for p in table_set for v in p.v]; zs = [v[2] for p in table_set for v in p.v]
    cx, cz = 0.0, (min(zs) + max(zs)) / 2; half = max(max(xs) - min(xs), max(zs) - min(zs)) / 2 + 48.0
    save_png(os.path.join(HERE, 'room-shadow.png'), table_shadow(table_set, cx, cz, half))
    ys = [v[1] for p in table_set for v in p.v]
    with open(os.path.join(HERE, 'room.json'), 'w') as f:
        json.dump(dict(table=TABLE, shadow=dict(x=cx, z=round(cz, 2), half=round(half, 2)), top=round(max(ys), 2), back=round(min(zs), 2), front=round(max(zs), 2), wide=round(max(xs) - min(xs), 2)), f)
    say('shadow on the table painted')

    out = [join('teeth', 'enamel', low_teeth + up_teeth), join('gums', 'gum', [low_gum, up_gum]), join('tongue', 'tongue', [tongue]),
           join('bases', 'base', [low_base, up_base], sharp=40), join('hinge', 'steel', hinge, sharp=40), join('slim', 'palate', [low_slim, up_slim], sharp=40)]
    mats = {name: bpy.data.materials.new(name) for name in ('enamel', 'gum', 'tongue', 'base', 'steel', 'palate')}
    to_blender(out, mats)
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, 'room.glb'), export_format='GLB', export_yup=True, export_vertex_color='ACTIVE',
                              export_all_vertex_colors=False, export_texcoords=False, export_cameras=False, export_lights=False,
                              export_animations=False, export_skins=False, export_morph=False)
    say('saved', round(os.path.getsize(os.path.join(HERE, 'room.glb')) / 1024), 'KB in')


if __name__ == '__main__': main()
