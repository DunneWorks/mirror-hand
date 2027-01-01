# Mirror Hand: the patient in the chair, as you see them from the stool.
#
# Why this exists: the game floated a camera to the best spot in front of every tooth. Nobody who cleans teeth has that.
# They sit beside or behind somebody who lies down, and look into an open mouth from there. So this makes what is around
# the teeth: the upper row with its palate, the cheeks, the tongue, the soft ring that holds the lips back, and the cloth.
# There is no face and there are no lips, on purpose: they always looked fake or frightening. Nothing in here is dark.
#
# Run it from the game folder:   blender -b --python model/chair.py
# It writes:  model/chair.glb    up_tooth_00..13, up_gum, palate (in the upper jaw's own space, built like a lower jaw: game.js turns them over)
#                                cheek, ring, film, tongue, cloth (in the space of the lower jaw)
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


# ---- the soft ring: a thin silicone tube around the lips, a little thicker below, with a film that runs from it into the mouth
def build_ring():
    P = Part('ring', 'ring'); NT, NR = 150, 14; idx = []
    for i in range(NT):
        t = 2 * pi * i / NT; p = np.array(lip(t)); d = np.array(lip(t + .01)) - np.array(lip(t - .01)); d /= np.linalg.norm(d)
        out = np.array((p[0], p[1] - CY, 0.0)); out -= d * out.dot(d); out /= np.linalg.norm(out); up = np.cross(d, out); up *= 1 if up[2] > 0 else -1; r = 2.15 + .25 * sin(t + pi) ** 2
        idx.append(P.ring([tuple(p + (out * cos(a) * 1.12 + up * sin(a) * .92) * r) for a in (2 * pi * k / NR for k in range(NR))], [(1, 1, 1)] * NR))
    for a, b in zip(idx, idx[1:] + idx[:1]): P.skin(a, b, NR)
    P.fix_winding(); return P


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
        idx.append(P.ring(pts, [light(lerp3((.90, .60, .60), (.80, .44, .47), deep))] * NT, [(i / NT * 9, k * 4) for i in range(NT)]))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NT)
    face(P, (0, 30, 10)); return P


def build_film():
    """The clear sheet between the ring and the gum. It lies just inside the cheek and only shows where the light runs along it."""
    P = Part('film', 'film'); NT, NK = 120, 10; idx = []
    for j in range(NK + 1):
        k = .15 * j / NK; pts = []
        for i in range(NT):
            x, y, z = shell(2 * pi * i / NT, k); n = math.hypot(x, y - CY); w = .7 + .25 * sin(2 * pi * i / NT * 23) * sm(.02, .15, k); pts.append((x - x / n * w, y - (y - CY) / n * w, z))
        idx.append(P.ring(pts, [(1, 1, 1)] * NT))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NT)
    face(P, (0, 40, 20)); return P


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
            tints.append(light(lerp3(lerp3((.93, .70, .69), (.88, .58, .59), a ** 3), (.86, .53, .55), soft))); uvs.append((x / 14, z / 14))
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
            pts.append((u * half + lean, y, z)); tints.append(light(lerp3((.87, .50, .53), lerp3((.93, .65, .65), (.92, .69, .68), sm(.1, .6, 1 - a)), dome ** 1.6))); uvs.append((z / 14, u * half / 14))
        idx.append(P.ring(pts, tints, uvs))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NU + 1, closed=False)
    face(P, (0, 200, 0)); return P


# ---- the cloth. Folds that somebody draws always look drawn. So this one is a real piece of cloth with a hole in it: Blender lets it fall over a smooth, rounded
# support and it finds its own folds. The support is not a head: there is no nose and no chin under it, and you can see that there is not.
def bed(x, y): return 33.0 - 58.0 * (abs(x) / 118) ** 2.3 - 40.0 * (abs(y - CY) / 175) ** 2.2


def build_cloth():
    from mathutils import noise, Vector
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; NT, NR = 200, 66
    def grid(name, f, nt, nr):
        v = [f(2 * pi * i / nt, j / nr) for j in range(nr + 1) for i in range(nt)]; q = [(j * nt + i, j * nt + (i + 1) % nt, (j + 1) * nt + (i + 1) % nt, (j + 1) * nt + i) for j in range(nr) for i in range(nt)]
        me = bpy.data.meshes.new(name); me.from_pydata(v, [], q); me.update(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
    # the sheet is worked out at a tenth of its size (Blender counts in metres), with z up, the way the patient lies
    S = .01
    def spot(t, k):
        a = lip(t, 1.0); r = k ** 1.35; X, Y = 185 * spow(cos(t), .72), 235 * spow(sin(t), .72); x, y = lerp(a[0], X, r), lerp(a[1], CY + Y, r); return x, y, a[2]
    def start(t, k):
        x, y, z0 = spot(t, k); n = noise.noise(Vector((x * .021, y * .021, 3.1))) * 5 + noise.noise(Vector((x * .05, y * .05, 9.7))) * 2.2
        return (x * S, y * S, (lerp(z0 - .6, bed(x, y) + 9 + n, sm(0, .17, k))) * S)
    low = grid('bed', lambda t, k: (lambda x, y, z: (x * S, y * S, min(bed(x, y), lerp(z - 4.0, 99, sm(0, .2, k))) * S))(*spot(t, k)), 120, 44); low.modifiers.new('c', 'COLLISION'); low.collision.thickness_outer = .008; low.collision.cloth_friction = 12; low.collision.use_culling = False
    if low.data.polygons[2000].normal.z < 0: low.data.flip_normals()
    o = grid('sheet', start, NT, NR); g = o.vertex_groups.new(name='pin'); g.add(list(range(NT)), 1.0, 'ADD'); g.add(list(range(NT, 2 * NT)), .7, 'ADD')
    m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 8; s.mass = .25; s.tension_stiffness = s.compression_stiffness = 22; s.shear_stiffness = 9; s.bending_stiffness = .35; s.vertex_group_mass = 'pin'; s.shrink_min = -.045; s.air_damping = 2.5
    m.collision_settings.distance_min = .008; m.collision_settings.use_self_collision = False; m.point_cache.frame_end = 90; sc.frame_end = 90
    for f in range(1, 91): sc.frame_set(f)
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.array([tuple(p.co) for p in me.vertices]) / S; faces = [tuple(p.vertices) for p in me.polygons]
    # the edge of a hole in real cloth is turned over and sewn: a thin rolled rim. And two passes of smoothing take out what is finer than the sheet itself
    nb = [[] for _ in v]
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]): nb[a].append(b); nb[b].append(a)
    for _ in range(3): w = np.array([v[n].mean(0) for n in nb]); w[:NT] = v[:NT]; v = v * .5 + w * .5
    for j, up in ((0, .2), (1, 1.0), (2, .5)): v[j * NT:(j + 1) * NT, 2] += up
    # at the corners of the mouth the ring lies lower than the cheeks beside it. The cloth is tucked in under the ring all the way round and rises from there
    for j in range(20):
        for i in range(NT):
            q = np.array(lip(2 * pi * i / NT, 1.0)); n = j * NT + i; s0 = np.array(start(2 * pi * i / NT, j / NR)) / S; h = 1 - sm(3, 12, j); v[n, 0] = lerp(v[n, 0], s0[0], h); v[n, 1] = lerp(v[n, 1], s0[1], h)
            d = math.hypot(v[n, 0] - q[0], v[n, 1] - q[1]); top = q[2] - .5 + .1 * d + .03 * d * d; e = v[n, 2] - top; v[n, 2] = top - (1.2 * math.log(1 + math.exp(-e / 1.2)) if e > -20 else -e)
    for _ in range(2): w = np.array([v[n].mean(0) for n in nb]); w[:NT] = v[:NT]; v = v * .5 + w * .5
    P = Part('cloth', 'cloth'); P.v = [tuple(float(c) for c in p) for p in v]; P.f = faces; P.tint = [(1, 1, 1)] * len(v); P.uv = [(float(p[0]) / 20, float(p[1]) / 20) for p in v]; face(P, (0, 40, 900))
    print('cloth', len(v), 'points, height', round(float(v[:, 2].min())), 'to', round(float(v[:, 2].max())), 'in', round(time.time() - T0, 1), 's'); sys.stdout.flush(); return P


def main():
    cloth = build_cloth(); bpy.ops.wm.read_factory_settings(use_empty=True)
    rng = random.Random(1907); lower = [B.build_tooth(t, i, rng) for i, t in enumerate(B.TEETH)] + [B.build_gum()]
    around = [build_cheek(), build_ring(), build_film(), build_tongue(), cloth]
    B.set_curve(M.UP_RX, M.UP_RZ); B.set_teeth(M.UP_HALF); rng = random.Random(2203)
    upper = [B.build_tooth(t, i, rng, name='up_tooth_%02d') for i, t in enumerate(B.TEETH)] + [B.build_gum(name='up_gum')]; sides = B.measure(upper); palate = build_palate()
    with open(os.path.join(HERE, 'upper.js'), 'w') as f:
        f.write('// Written by model/chair.py. Where the surface of the upper teeth is, measured from the model, in the upper jaw\'s own space (built like a lower jaw).\n')
        f.write('window.JAW_UP = ' + json.dumps(dict(rx=M.UP_RX, rz=M.UP_RZ, turn=dict(y=M.YC, hy=M.HY, hz=M.HZ, open=M.OPEN), sides=sides, teeth=[dict(kind=t['kind'], s=round(t['s'], 3), w=t['w']) for t in B.TEETH]), separators=(',', ':')) + ';\n')
    B.set_curve(M.LOW_RX, M.LOW_RZ); B.set_teeth(M.LOW_HALF); upper.append(palate)
    # the soft shadow is worked out with everything where it is in the open mouth; the upper pieces are turned over for that and keep only the result
    turned = []
    for p in upper: q = Part(p.name, p.mat, kind=p.kind, sharp=p.sharp); q.v = [M.up(v) for v in p.v]; q.f = [tuple(reversed(f)) for f in p.f]; q.tint = p.tint; q.uv = p.uv; turned.append(q)
    block = [p for p in around if p.name not in ('film', 'cloth')]; B.paint_shadow(lower + turned + block, reach=15.0, rays=32, floor=.5, only=turned + [p for p in block if p.name != 'ring'])
    B.paint_shadow([cloth, around[1]], reach=26.0, rays=32, floor=.55, only=[cloth, around[1]])
    for p, q in zip(upper, turned): p.ao = q.ao
    around[2].ao = [1.0] * len(around[2].v); parts = upper + around; print('built', sum(len(p.v) for p in parts), 'points in', round(time.time() - T0, 1), 's'); sys.stdout.flush()
    mats = {n: bpy.data.materials.new(n) for n in {p.mat for p in parts}}; B.to_blender(parts, mats)
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, 'chair.glb'), export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_texcoords=True,
                              export_cameras=False, export_lights=False, export_animations=False, export_skins=False, export_morph=False)
    print('saved', round(os.path.getsize(os.path.join(HERE, 'chair.glb')) / 1024), 'KB in', round(time.time() - T0, 1), 's')


if __name__ == '__main__': main()
