# Mirror Hand: a patient's whole head, made from a generated 3D head, for the patient in the chair (so far only Anna, patient 1).
# The generated head is closed-mouthed, heavy and looks straight ahead. Here it gets what the game needs: lips cut along their seam with an inside to them, every point in two places (mouth closed,
# mouth open) on the same lip line and jaw hinge as model/chair.py, her own neck bent back and led under the shirt, closed eyes behind the glasses, and one small picture instead of three big ones.
# Run from the game folder:   blender -b --python model/head.py -- shots/head-test.glb model/head-1.glb
# The source head (9 MB) is not in git: it lies in shots/head-test.glb on the Mac.
import bpy, bmesh, numpy as np, json, math, os, struct, sys, tempfile
SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
S, AT = 196, np.array([0, 100, 68]); SEAM, CORNER = -.1625, .168; TEX = 1024; TMP = tempfile.mkdtemp()
sm = lambda a, b, v: (lambda q: q * q * (3 - 2 * q))(np.clip((v - a) / (b - a), 0, 1)); lerp = lambda a, b, k: a + (b - a) * k
game = lambda V: np.stack([V[:, 0] * S + AT[0], (V[:, 2] - .03) * S + AT[1], (-V[:, 1] - .789) * S + AT[2]], 1)      # from the source head to the space of the face in the game: x across, y to the brow, z up out of the face
def throat(x, y): a = np.abs(x); r = lerp(47, 62, sm(-80, -118, y)); return lerp(-31, -17, sm(-52, -112, y)) - .8 * r * (1 - np.sqrt(np.maximum(0, 1 - (a / r) ** 2))) - np.maximum(0, a - r)

# ---- the source, and a working copy of the part that is ever seen
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=SRC); scene = bpy.context.scene
src = [o for o in bpy.data.objects if o.type == 'MESH'][0]; src.data.transform(src.matrix_world); src.parent = None; src.matrix_world.identity()
bm = bmesh.new(); bm.from_mesh(src.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if min(v.co.y for v in f.verts) > .10 or max(v.co.z for v in f.verts) < -.93 or min(v.co.z for v in f.verts) > .78 or max(v.co.z for v in f.verts) < -.55 and min(abs(v.co.x) for v in f.verts) > .36], context='FACES')
for _ in range(3): bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if all(v.co.z < -.38 for v in e.verts) and e.calc_length() > .06], cuts=1, smooth=.5); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if all(-.86 < v.co.z < -.36 and abs(v.co.x) > .12 and v.co.y < .1 for v in e.verts) and e.calc_length() > .036], cuts=1, smooth=.6); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
near = lambda v, r: v.co.y < -.3 and ((v.co.x / 1.5) ** 2 + (v.co.z - SEAM) ** 2) ** .5 < r
for r, least in ((.36, .021), (.24, .012), (.15, .007)):
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if all(near(v, r) for v in e.verts) and e.calc_length() > least], cuts=1, smooth=.6, use_grid_fill=True); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
lidded = lambda v: v.co.y < -.3 and math.hypot((abs(v.co.x) - .178) / .125, (v.co.z - .237) / .075) < 1
for least in (.03, .017): bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if all(lidded(v) for v in e.verts) and e.calc_length() > least], cuts=1, smooth=.5, use_grid_fill=True); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
g = [f for f in bm.faces if all(near(v, .2) and abs(v.co.x) < CORNER + .02 and abs(v.co.z - SEAM) < .08 for v in f.verts)]
r = bmesh.ops.bisect_plane(bm, geom=list({x for f in g for x in (*f.verts, *f.edges, f)}), plane_co=(0, 0, SEAM), plane_no=(0, 0, 1), dist=1e-3)
cut = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge) and all(abs(v.co.x) < CORNER for v in e.verts)]; bmesh.ops.split_edges(bm, edges=cut); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
loose = [v for v in bm.verts if not v.link_faces]; bmesh.ops.delete(bm, geom=loose, context='VERTS')
seen, parts = set(), []                                                    # only the biggest piece; crumbs of hair would each want their own bit of picture
for v in bm.verts:
    if v in seen: continue
    todo, part = [v], []; seen.add(v)
    while todo:
        a = todo.pop(); part.append(a)
        for e in a.link_edges:
            b = e.other_vert(a)
            if b not in seen: seen.add(b); todo.append(b)
    parts.append(part)
parts.sort(key=len); bmesh.ops.delete(bm, geom=[v for p in parts[:-1] for v in p], context='VERTS')
me = bpy.data.meshes.new('head'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('head', me); scene.collection.objects.link(o); print('FACES seen', len(me.polygons))
# fewer faces away from the mouth
w = o.vertex_groups.new(name='w'); V = np.array([v.co for v in me.vertices]); d = np.hypot(V[:, 0] / 1.5, V[:, 2] - SEAM); free = sm(.20, .42, d) * np.where(V[:, 2] > .1, 1, .8) ; free[V[:, 1] > -.2] = 1; free[(V[:, 2] < -.36) & (V[:, 1] < .05)] = .04      # the neck bends, so it keeps its points
nose = np.hypot(V[:, 0], V[:, 2] - .02) < .16; free[nose & (V[:, 1] < -.5)] *= .35; free[(np.hypot((np.abs(V[:, 0]) - .178) / .13, (V[:, 2] - .237) / .075) < 1) & (V[:, 1] < -.3)] *= .12
for i, k in enumerate(free): w.add([i], float(k), 'REPLACE')
bpy.context.view_layer.objects.active = o; o.select_set(True); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = .62; m.vertex_group = 'w'; m.vertex_group_factor = 1; bpy.ops.object.modifier_apply(modifier='d')

# ---- one flat layout, with more room for the mouth, and the pictures baked onto it. The lowest strip stays free for the inside of the lips
for l in list(me.uv_layers): me.uv_layers.remove(l)
me.uv_layers.new(name='uv'); src.select_set(False); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=True, margin=0); bpy.ops.object.mode_set(mode='OBJECT')
L = np.array([l.vertex_index for l in me.loops]); uv = np.array([u.uv[:] for u in me.uv_layers[0].data]); V = np.array([v.co for v in me.vertices]); pu = np.zeros((len(V), 2)); pu[L] = uv
ix = lambda p: np.argmin(((V - p) ** 2).sum(1)); mid, brow = pu[ix((0, -.66, -.14))], pu[ix((0, -.6, .3))]; a = math.atan2(*(brow - mid)); rot = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]]); pu = (pu - mid) @ rot.T
if pu[ix((.2, -.5, .1)), 0] < 0: pu[:, 0] *= -1
q = np.hypot(*pu.T); pu *= (2.3 / (1 + 1.3 * q / q.max()))[:, None]
# the face is what you look at, so it gets the room: the neck, which took half of the picture, is drawn in, and so are the ears and the hair at the sides
dens = lambda c, r=.05: (lambda s: round(float(np.median([np.linalg.norm(pu[a_] - pu[b_]) / np.linalg.norm(V[a_] - V[b_]) for a_, b_ in s])), 3))([(i, j) for i, j in np.array([e_.vertices[:] for e_ in me.edges]) if np.linalg.norm(V[i] - c) < r][:80])
yc = pu[ix((0, -.55, -.42)), 1]; wide = abs(pu[ix((.33, -.40, .05)), 0]); below = np.maximum(0, yc - pu[:, 1]); deep = below / below.max(); g_ = np.linspace(0, 1, 400); run = np.cumsum(1 - .62 * sm(.02, .45, g_)) / 400; pu[:, 0] *= 1 - .50 * sm(0, .8, deep); pu[:, 1] = np.where(below > 0, yc - below.max() * np.interp(deep, g_, run - run[0]), pu[:, 1])
ax_ = np.abs(pu[:, 0]); pu[:, 0] = np.sign(pu[:, 0]) * np.where(ax_ > wide, wide + (ax_ - wide) * .5, ax_); lo, hi = pu.min(0), pu.max(0); pu = (pu - lo) / (hi - lo) * np.array([.984, .930]) + np.array([.008, .062])
for i, l in enumerate(L): me.uv_layers[0].data[i].uv = pu[l]
print('ROOM for brow, cheek, lip, neck:', [dens(np.array(c_), r_) for c_, r_ in (((.18, -.55, .31), .06), ((.3, -.45, -.05), .08), ((.05, -.7, SEAM), .05), ((0, -.35, -.62), .15))]); q_ = pu[T_ := np.array([p_.vertices[:] for p_ in me.polygons])]; s_ = np.cross(q_[:, 1] - q_[:, 0], q_[:, 2] - q_[:, 0]); print('TURNED', int(min((s_ > 0).sum(), (s_ < 0).sum())))
# done by hand, so it matches how the game reads the relief: which face lies under each dot of the new picture, which spot of the source head is nearest to it, and what is painted there
def look(im): a = np.empty(im.size[0] * im.size[1] * 4, 'f4'); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)[:, :, :3]
def pick(a, u, v): h, w_ = a.shape[:2]; x, y = np.clip(u * w_ - .5, 0, w_ - 1.001), np.clip(v * h - .5, 0, h - 1.001); i, j = x.astype(int), y.astype(int); f, g = (x - i)[:, None], (y - j)[:, None]; return (a[j, i] * (1 - f) + a[j, i + 1] * f) * (1 - g) + (a[j + 1, i] * (1 - f) + a[j + 1, i + 1] * f) * g
unit = lambda n: n / np.maximum(1e-12, np.linalg.norm(n, axis=-1, keepdims=True)); hsv = lambda V_, T_: unit(np.stack([np.bincount(T_.ravel(), np.repeat(np.cross(V_[T_[:, 1]] - V_[T_[:, 0]], V_[T_[:, 2]] - V_[T_[:, 0]])[:, c], 3), len(V_)) for c in range(3)], 1))
def frame(P, U): e1, e2, d1, d2 = P[:, 1] - P[:, 0], P[:, 2] - P[:, 0], U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]; k = np.sign(d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1])[:, None]; return unit((e1 * d2[:, 1:] - e2 * d1[:, 1:]) * k), unit((e2 * d1[:, :1] - e1 * d2[:, :1]) * k)
T = np.array([p.vertices[:] for p in me.polygons]); Tn = hsv(V, T); owner = np.full((TEX, TEX), -1); bar = np.zeros((TEX, TEX, 3)); px = pu[T] * TEX - .5
for f, q in enumerate(px):
    x0, y0 = np.maximum(0, np.floor(q.min(0))).astype(int); x1, y1 = np.minimum(TEX - 1, np.ceil(q.max(0))).astype(int); gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); (ax, ay), (bx, by), (cx, cy) = q; det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(det) < 1e-9: continue
    l0 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / det; l1 = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / det; l2 = 1 - l0 - l1; hit = np.minimum(np.minimum(l0, l1), l2) > -1e-4; owner[gy[hit], gx[hit]] = f; bar[gy[hit], gx[hit]] = np.stack([l0, l1, l2], -1)[hit]
from mathutils.bvhtree import BVHTree
sme = src.data; SV = np.array([v.co for v in sme.vertices]); ST = np.array([p.vertices[:] for p in sme.polygons]); SU = np.array([u.uv[:] for u in sme.uv_layers[0].data])[np.array([p.loop_indices[:] for p in sme.polygons])]; tree = BVHTree.FromPolygons(SV.tolist(), ST.tolist()); SN = np.array([n.vector[:] for n in sme.corner_normals])[np.array([p.loop_indices[:] for p in sme.polygons])]
on = owner >= 0; f, l = owner[on], bar[on]; P = (V[T[f]] * l[:, :, None]).sum(1); near_ = [tree.find_nearest(p) for p in P.tolist()]; sf = np.array([n[2] for n in near_]); sp = np.array([n[0][:] for n in near_])
q = SV[ST[sf]]; n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); nn = (n * n).sum(1); b1 = (np.cross(sp - q[:, 0], q[:, 2] - q[:, 0]) * n).sum(1) / nn; b2 = (np.cross(q[:, 1] - q[:, 0], sp - q[:, 0]) * n).sum(1) / nn; sb = np.clip(np.stack([1 - b1 - b2, b1, b2], 1), 0, 1); su_ = (SU[sf] * sb[:, :, None]).sum(1)
of = lambda slot: [n for n in src.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE' and any(l_.to_socket.name in slot for l_ in n.outputs['Color'].links)][0].image
t3 = pick(look(of(('Color',)) if of(('Base Color',)) is None else of(('Base Color',))), *su_.T); m3 = pick(look([i for i in bpy.data.images if i.name.startswith('normal')][0]), *su_.T) * 2 - 1
st, sb_ = frame(SV[ST], SU); sn_ = unit((SN[sf] * sb[:, :, None]).sum(1)); wn = unit(st[sf] * m3[:, :1] + sb_[sf] * m3[:, 1:2] + sn_ * m3[:, 2:]); tt, tb = frame(V[T], pu[T]); tn = unit((Tn[T[f]] * l[:, :, None]).sum(1)); tt, tb = tt[f], tb[f]
M = np.stack([tt, tb, tn], 2); back = unit(np.linalg.solve(M, wn[:, :, None])[:, :, 0]); where, col, nrm = np.zeros((TEX, TEX, 3)), np.zeros((TEX, TEX, 3)), np.tile([.5, .5, 1.], (TEX, TEX, 1)); where[on] = P; col[on] = t3; nrm[on] = back * .5 + .5; print('BAKED', on.mean().round(2), 'of the picture used')
full = on.copy()
for _ in range(14):                                                       # the edges run on a little, or dark seams show when the picture is drawn small
    add = np.zeros_like(col); ad2 = np.zeros_like(nrm); ad3 = np.zeros_like(nrm); c = np.zeros((TEX, TEX))
    for d_ in ((0, 1), (0, -1), (1, 0), (-1, 0)): r_ = np.roll(full, d_, (0, 1)); add += np.roll(col * full[:, :, None], d_, (0, 1)); ad2 += np.roll(nrm * full[:, :, None], d_, (0, 1)); ad3 += np.roll(where * full[:, :, None], d_, (0, 1)); c += r_
    g_ = ~full & (c > 0); col[g_] = add[g_] / c[g_][:, None]; nrm[g_] = ad2[g_] / c[g_][:, None]; where[g_] = ad3[g_] / c[g_][:, None]; full |= g_
col[~full] = np.median(col[on], 0); hole = (np.hypot(*(np.stack(np.meshgrid(np.arange(TEX), np.arange(TEX)), -1) / TEX - pu[ix((0, -.72, SEAM))]).transpose(2, 0, 1)) < .13) & ~full; col[hole] = (.55, .30, .28)
soft0 = lambda a: sum(np.roll(a, (i, j), (0, 1)) for i in range(-2, 3) for j in range(-2, 3)) / 5
# closed eyes: nobody stares at you through the glasses. The lid is the skin around it, a little darker in the fold, with one line of lashes
X, Z = np.abs(where[:, :, 0]), where[:, :, 2]; front = where[:, :, 1] < -.35
ring = front & (np.hypot((X - .178) / .12, (Z - .235) / .065) < 1.15) & (np.hypot((X - .178) / .12, (Z - .235) / .065) > .98) & (Z < .24); lid = np.median(col[ring], 0) if ring.any() else np.array([.75, .58, .5])
e = np.hypot((X - .178) / .105, (Z - .237) / .052); k = (sm(1.08, .72, e) * front)[:, :, None]; lash = np.exp(-((Z - (.222 + 1.9 * (X - .178) ** 2)) / .0042) ** 2) * sm(.078, .06, np.abs(X - .178)); fold = np.exp(-((Z - (.262 - 1.6 * (X - .178) ** 2)) / .005) ** 2) * sm(.08, .05, np.abs(X - .178))
out_ = X - .178; lineZ = .222 + 1.9 * out_ ** 2; rl = np.random.default_rng(11); hairs = np.zeros_like(X)
for i in range(34):                                                       # one lash after the other, fanning out towards the temple and lying on the cheek
    x0 = -.074 + .148 * (i + rl.uniform(-.3, .3)) / 33; long = rl.uniform(.021, .031) * (1 - .45 * (x0 < -.03)) * (1 - 2.2 * max(0, abs(x0) - .055) * 10 * .5); t_ = (lineZ + .001 - Z) / long; hairs = np.maximum(hairs, np.exp(-((out_ - x0 - (x0 * .42 + .005) * t_ - .006 * t_ ** 2) / .0021) ** 2) * (t_ > -.05) * (t_ < 1) * (1 - .75 * np.clip(t_, 0, 1)))
lash = np.exp(-((Z - lineZ) / .0034) ** 2) * sm(.083, .058, np.abs(out_)); below = np.exp(-((Z - lineZ + .008) / .010) ** 2) * sm(.085, .05, np.abs(out_))
lidc = lid * (1 - np.array([.10, .15, .13]) * (.55 * fold + .5 * below + .35 * sm(.0, .06, -out_))[:, :, None]) * (1 + .03 * soft0(np.random.default_rng(5).standard_normal((TEX, TEX)))[:, :, None])
col = lerp(col, lidc, k); col = lerp(col, np.array([.20, .125, .095]), (np.maximum(.62 * lash, .74 * hairs) * front)[:, :, None]); nrm = lerp(nrm, np.array([.5, .5, 1.]), (sm(1.9, 1.1, np.hypot((X - .178) / .105, (Z - .245) / .058)) * front)[:, :, None]); nrm = lerp(nrm, np.array([.5, .5, 1.]), sm(-.42, -.52, Z)[:, :, None])      # the neck of the source is a few big flat faces; its relief would show them
# the brows: what the source paints there gives the shape, and over it lie single hairs, upright by the nose and ever flatter towards the temple
Xs = where[:, :, 0]; lum = col.mean(2); rb = np.random.default_rng(21)
for s in (-1, 1):
    box = front & (Xs * s > .035) & (Xs * s < .36) & (Z > .29) & (Z < .40); ys_b, xs_b = np.where(box); y0, y1_, x0_, x1_ = ys_b.min(), ys_b.max() + 1, xs_b.min(), xs_b.max() + 1; bx, bz, bl, bb = Xs[y0:y1_, x0_:x1_] * s, Z[y0:y1_, x0_:x1_], lum[y0:y1_, x0_:x1_], box[y0:y1_, x0_:x1_]
    dark = np.where(bb, sm(.10, .30, 1 - bl / np.median(bl[bb])), 0); cols = np.linspace(.04, .35, 32); mids, half = [], []
    for c_ in cols: m_ = (np.abs(bx - c_) < .008) & (dark > .25); few = m_.sum() < 7; mids.append(np.nan if few else np.median(bz[m_])); half.append(np.nan if few else np.ptp(np.percentile(bz[m_], (8, 92))) / 2)
    mids, half = np.array(mids), np.array(half); good = ~np.isnan(mids); a_, b_ = cols[good].min(), cols[good].max(); fit = np.polyfit(cols[good], mids[good], 3); thick = np.polyfit(cols[good], half[good], 2); hair_ = np.zeros_like(bx); print('BROW', s, a_.round(3), b_.round(3), 'middle', np.polyval(fit, (a_, (a_ + b_) / 2, b_)).round(3), 'half', np.polyval(thick, (a_, (a_ + b_) / 2, b_)).round(4))
    col[y0:y1_, x0_:x1_] = lerp(col[y0:y1_, x0_:x1_], np.median(col[y0:y1_, x0_:x1_][bb & (dark < .05)], 0), (.42 * dark)[:, :, None])      # the painted smudge steps back a little behind the hairs
    for i in range(165):
        u = rb.uniform(0, 1) ** .9; c_ = a_ + (b_ - a_) * u; h_ = np.clip(np.polyval(thick, c_), .0035, .0165) * .95; side = rb.uniform(-1, 1); rz = np.polyval(fit, c_) + side * h_ * .85; lean = math.atan(np.polyval(np.polyder(fit), c_)) + (1.15 * (1 - u) ** 1.6 + .30) * (-.75 if side > .35 and u > .12 else 1) + rb.normal(0, .10)
        long = rb.uniform(.026, .042) * (1 - .35 * u); dx, dz = math.cos(lean), math.sin(lean); px_, pz_ = bx - c_, bz - rz; al = (px_ * dx + pz_ * dz) / long; ac = -px_ * dz + pz_ * dx + .005 * al ** 2 * (1 if side < .35 else -1); wd = .00155 * (1 - .55 * np.clip(al, 0, 1))
        hair_ = np.maximum(hair_, np.exp(-(ac / wd) ** 2) * (al > -.02) * (al < 1) * rb.uniform(.55, 1) * (1 - .5 * np.clip(al, 0, 1) ** 2))
    col[y0:y1_, x0_:x1_] = lerp(col[y0:y1_, x0_:x1_], np.array([.235, .150, .110]), (.66 * hair_ * bb)[:, :, None])
# the inside of the lips, in the free strip: from the red of the lip to the darker red of the cheek
lips = front & (np.abs(where[:, :, 0]) < .09) & (np.abs(Z - SEAM) < .028) & (np.abs(Z - SEAM) > .012); red = np.median(col[lips], 0)
d_ = (Z - SEAM) / .0075; k = (np.exp(-d_ ** 4) * sm(.19, .168, np.abs(where[:, :, 0])) * front)[:, :, None]; col = lerp(col, red * lerp(.80, 1, np.clip(np.abs(d_), 0, 1))[:, :, None], k); nrm = lerp(nrm, np.array([.5, .5, 1.]), k)      # the dark line between the lips tore into crumbs when they open; the groove itself makes the line when they are closed
# her lips: a lighter, living red with the fine upright lines lips have, strongest on the upper one, which was nearly brown; and the two dark commas beside the mouth go back to a soft fold
def soft(a, n):
    for _ in range(3):
        for ax in (0, 1): c_ = np.cumsum(np.pad(a, [(n + 1, n) if i == ax else (0, 0) for i in range(3)], 'edge'), ax); a = (np.take(c_, range(2 * n + 1, c_.shape[ax]), ax) - np.take(c_, range(0, c_.shape[ax] - 2 * n - 1), ax)) / (2 * n + 1)
    return a
X_ = where[:, :, 0]; dl = Z - SEAM; ratio = col[:, :, 1] / np.maximum(.01, col[:, :, 0]); lipm = sm(.71, .60, ratio) * front * sm(.185, .165, np.abs(X_)) * sm(.075, .06, np.abs(dl)); lipm = np.maximum(lipm, k[:, :, 0]); rng = np.random.default_rng(7)
ang = X_ / (1 + 3.2 * np.abs(dl)); line_ = lambda f, s: np.interp(ang * f, np.arange(-90, 91), np.random.default_rng(s).standard_normal(181)); lines = .6 * line_(210, 1) + .4 * line_(390, 2)
lift_ = np.where(dl > 0, 1, .35)[:, :, None]; col = lerp(col, np.clip(col * (1 + lift_ * np.array([.06, -.05, -.04])) * (1 + .055 * lines)[:, :, None], 0, 1), lipm[:, :, None])
dseg = np.hypot(np.maximum(0, np.abs(X_) - .168), dl); edge_ = (front * sm(np.where(dl > 0, .036, .024), .006, dseg) * sm(.07, .125, np.abs(X_)))[:, :, None]; col = lerp(col, red * (1.06, .98, .98) * (1 + .05 * lines)[:, :, None], .8 * edge_)      # the red runs on around the corner as a thin line
comma = (front * np.exp(-((np.abs(X_) - .197) / .016) ** 2) * sm(-.085, -.05, dl) * sm(.085, .05, dl) * (1 - lipm))[:, :, None]; col = lerp(col, soft(col, 15), .72 * comma); nrm = lerp(nrm, soft(nrm, 12), .6 * comma)
# beside the wings of the nose the bake picked up crumbs of the dark inside of the nostril: they looked like stitches
wing = front & (np.abs(X_) > .045) & (np.abs(X_) < .17) & (Z > -.115) & (Z < .06); calm_ = soft(col, 16); crumb = soft((wing & (col.mean(2) < .90 * calm_.mean(2)))[:, :, None] * 1., 2); crumb = np.clip(crumb * 3, 0, 1) * soft(wing[:, :, None] * 1., 4); col = lerp(col, calm_, crumb); nrm = lerp(nrm, soft(nrm, 12), np.clip(1.2 * crumb, 0, 1)); print('CRUMBS', (crumb > .5).sum())
under = sm(-.41, -.50, Z) * sm(-.80, -.56, Z); col = col * (1 - under[:, :, None] * np.array([.20, .25, .27])); col = col * (1 - (sm(.13, .31, np.abs(where[:, :, 0])) * sm(-.44, -.54, Z))[:, :, None] * np.array([.26, .32, .34]))      # soft shade below the chin
print('LIP', red, 'LID', lid); rows = int(TEX * .047)
t = np.linspace(0, 1, rows)[:, None, None]; col[:rows] = lerp(red, red * np.array([1.05, .92, .92]), sm(.1, .9, t)) * (1 + .02 * np.random.default_rng(3).standard_normal((1, TEX, 1))); nrm[:rows] = (.5, .5, 1.)
def jpg(a, name, q):
    im = bpy.data.images.new(name, TEX, TEX); b = np.ones((TEX, TEX, 4), 'f4'); b[:, :, :3] = np.clip(a, 0, 1); im.pixels.foreach_set(b.ravel()); im.update(); im.file_format = 'JPEG'; f = os.path.join(TMP, name + '.jpg'); im.filepath_raw = f; im.save(quality=q); return open(f, 'rb').read()

# ---- where every point is with the mouth closed (C) and open (O)
C0 = game(V); C = C0.copy(); E = np.array([e.vertices[:] for e in me.edges]); mc = V[T].mean(1)[:, 2]; cnt = np.bincount(T.ravel(), minlength=len(V)); up = np.bincount(T.ravel(), np.repeat(mc, 3), len(V)) / np.maximum(cnt, 1) > SEAM
def calm(D, m, n):
    for _ in range(n): s, c = np.zeros_like(D), np.bincount(E.ravel(), minlength=len(D)); np.add.at(s, E[:, 0], D[E[:, 1]]); np.add.at(s, E[:, 1], D[E[:, 0]]); D = lerp(D, s / np.maximum(c, 1)[:, None], m[:, None])
    return D
# under each closed lid lies a round eye. The source had open eyes, and closing them in paint alone left a ridge like a roof
for s in (-1, 1):
    ex, ey = C0[:, 0] - s * .178 * S, C0[:, 1] - ((.240 - .03) * S + AT[1]); e_ = np.hypot(ex / 23., ey / 12.5); fr = V[:, 1] < -.3; flat_ = calm(C0, .9 * sm(1.3, 1.02, e_) * fr, 90)[:, 2]
    C0[:, 2] = flat_ + fr * 3.2 * np.maximum(0, 1 - (e_ / 1.02) ** 2) ** 1.25
C = C0.copy()
# the chair tips the head back, so below the jaw her neck bends, gets longer, and runs under the shirt where the old neck did
ys_ = np.arange(-95, 12, 3.); mf = (np.abs(C0[:, 0]) < 9); fl = np.array([np.max(C0[mf & (np.abs(C0[:, 1] - y) < 4), 2], initial=-60) for y in ys_]); fl = np.convolve(np.pad(fl, 3, 'edge'), np.ones(7) / 7, 'valid')
nk = sm(5, -26, C0[:, 1]); y1 = C0[:, 1] + np.minimum(0, C0[:, 1] - 2) * .48; lift = throat(0 * y1, y1) - np.interp(C0[:, 1], ys_, fl); z1 = C0[:, 2] + lift * nk; C[:, 1] = y1; C[:, 2] = lerp(z1, throat(C0[:, 0], y1) - .6, sm(-50, -84, y1) * (C0[:, 2] > -100)); C = calm(C - C0, sm(4, -8, C0[:, 1]), 4) + C0; C = calm(C, .8 * sm(-16, -34, C0[:, 1]) * sm(14, 30, np.abs(C0[:, 0])), 22)
# seen from above the neck ends in an even curve and turns away behind it. Before, its outline was the torn edge where the source was cut off
wn_ = 57 + 9 * sm(-38, -88, C[:, 1]); ax_ = np.abs(C[:, 0]); lim = .84 * wn_; x_ = np.where(ax_ > lim, lim + (wn_ - lim) * (1 - np.exp(-(ax_ - lim) / (wn_ - lim))), ax_) * np.sqrt(1 - np.clip((-64 - C[:, 2]) / 62, 0, .97) ** 2); C[:, 0] = np.sign(C[:, 0]) * lerp(ax_, x_, sm(14, -9, C[:, 1]) * sm(-58, -74, C[:, 2] - 30 * sm(-4, -20, C[:, 1])))
xc = CORNER * S; ys = (SEAM - .03) * S + AT[1]; t = np.linspace(-1, 1, 121); pw = lambda v, e: np.sign(v) * np.abs(v) ** e
rim = np.where((np.abs(V[:, 2] - SEAM) < 1.5e-3) & (np.abs(V[:, 0]) < CORNER + .004) & (V[:, 1] < -.5))[0]; od = rim[np.argsort(C0[rim, 0])]; gx = np.linspace(-xc, xc, 90); gz = np.array([np.average(C0[od, 2], weights=np.exp(-((C0[od, 0] - x) / 1.6) ** 2) + 1e-9) for x in gx]); dz = np.interp(C0[:, 0], gx, gz) - np.interp(C0[:, 0], C0[od, 0], C0[od, 2]); q = np.exp(-((C0[:, 1] - ys) / 1.2) ** 2) * (np.abs(C0[:, 0]) < xc) * (V[:, 1] < -.5) * sm(3, .5, np.abs(C0[:, 2] - np.interp(C0[:, 0], gx, gz))); C0[:, 2] += dz * q; C[:, 2] += dz * q      # the cut runs in an even line, not in the zigzag of the faces it went through
zs = lambda x: np.interp(x, C0[od, 0], C0[od, 2])
def ring(a): c, s = np.cos(a), np.sin(a); x = 34 * pw(c, .93) + 1.3 * np.exp(-((s / .5) ** 2)) * np.sign(c + 1e-9); p = np.where(s > 0, 35, 34) * pw(s, .97); return np.stack([x, 40 + p * .983, 45 - p * .11 - (np.abs(x) / 33) ** 2 * 17], 1)
def dist(A, B_): return np.sqrt(((A[:, None] - B_[None]) ** 2 * np.array([1, 1, .35])).sum(2))
cor = np.array([[-xc, ys, zs(-xc)], [xc, ys, zs(xc)]]); num, W, bd = np.zeros_like(C), np.zeros(len(C)), np.full(len(C), 1e9); vc = dist(C0, cor)
for s in (1, -1):
    an = np.arccos(np.clip(t, -1, 1)); R = ring(s * an); q = np.sin(an) ** 1.5; R = R + (np.stack([0 * q, -3.5 * q, 3.5 * q], 1) if s > 0 else 0); c0 = np.stack([t * xc, np.full(len(t), ys), zs(t * xc)], 1); D = dist(C0, c0); via = (vc[:, :, None] + dist(cor, c0)[None]).min(1)
    D = np.where((up if s > 0 else ~up)[:, None], D, np.maximum(D, via)); g = 1 / (D ** 2 + .4) ** 1.7; num += g @ (R - c0); W += g.sum(1); bd = np.minimum(bd, D.min(1))
H, A = (14, -52), math.radians(32); cs, sn = math.cos(A), math.sin(A); ry, rz = C[:, 1] - H[0], C[:, 2] - H[1]; jw = sm(70, 40, C0[:, 1]) * sm(-60, -20, C0[:, 2]) * (1 - sm(5, -14, C0[:, 1])); F = C.copy(); F[:, 1] += (H[0] + ry * cs - rz * sn - C[:, 1]) * jw; F[:, 2] += (H[1] + rz * cs + ry * sn - C[:, 2]) * jw
k = sm(0, np.where(up, 46, 40), bd)[:, None]; O = (C + num / W[:, None]) * (1 - k) + F * k; O = C + calm(O - C, .6 * sm(2.5, 12, bd), 16)
# the red of the upper lip turns outwards, as a lip does when a mouth is wide open: from its edge it swells towards you in a round, and the skin above it makes room. Without this it folded under and skin met teeth
an_u = np.arccos(np.clip(C0[:, 0] / xc, -1, 1)); qu = np.sin(an_u) ** 1.5; Ru = ring(an_u) + np.stack([0 * qu, -3.5 * qu, 3.5 * qu], 1); ru = np.stack([Ru[:, 0] / 36 * .7, (Ru[:, 1] - 40) / 37], 1); ru /= np.maximum(1e-6, np.linalg.norm(ru, axis=1))[:, None]
TH, RL = math.radians(38), 7.4; th = TH + bd / RL; fo, fz = RL * (math.cos(TH) - np.cos(th)), RL * (np.sin(th) - math.sin(TH)) + 2.2 * sm(0, 4, bd); mid_ = np.where(up, 1, 0) * sm(xc, xc * .62, np.abs(C0[:, 0])); wl = mid_ * sm(13.5, 7.5, bd)
O[:, :2] += ru * (3.2 * mid_ * sm(26, 9, bd))[:, None]; O = lerp(O, np.concatenate([Ru[:, :2] + ru * fo[:, None], (Ru[:, 2] + fz)[:, None]], 1), wl[:, None]); O = calm(O, .45 * sm(1, 6, bd) * sm(46, 30, bd), 4)
# the corners: no knife edge. The skin swells up from the edge in a small round, and beside it the cheek is pushed into one soft fold
cor_ = sm(xc * .52, xc * .93, np.abs(C0[:, 0])); O[:, 2] += cor_ * (2.5 * (1 - np.exp(-bd / 2.2)) * sm(24, 9, bd) + 1.0 * np.exp(-((bd - 7.5) / 3.) ** 2) - 1.5 * np.exp(-((bd - 13.5) / 2.8) ** 2) + .7 * np.exp(-((bd - 19) / 3.5) ** 2))
# the lips get an inside: three rows from the cut inwards, behind the lining of the cheek, so no corner stays open
own = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); raw = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); _, inv, n = np.unique(own, axis=0, return_inverse=True, return_counts=True); rim = set(rim.tolist()); edge = [tuple(e) for e, c in zip(raw, n[inv.ravel()]) if c == 1 and e[0] in rim and e[1] in rim]
nxt = {}
for a, b in edge: nxt.setdefault(a, []).append(b)
loops = []
while any(nxt.values()):
    a = next(k for k, v in nxt.items() if v); loop = [a]
    while nxt.get(loop[-1]): loop.append(nxt[loop[-1]].pop())
    loops.append(loop)
loops.sort(key=len); print('LOOPS', [(len(l), C0[l[0]].round(1).tolist(), C0[l[-1]].round(1).tolist()) for l in loops]); edge = list(zip(loops[-1], loops[-1][1:]))
at = sorted({i for e in edge for i in e}); print('RIM points', len(at), 'edges', len(edge), 'line', ys, zs(0), zs(xc)); an_ = np.arccos(np.clip(C0[at, 0] / xc, -1, 1)) * np.where(up[at], 1, -1); place_ = {v: i for i, v in enumerate(at)}; go = np.array([place_[v] for v in loops[-1][:-1]])
for side_ in (1, -1):                                                     # along each lip the points keep their order and an even distance, or a sliver turns over
    w_ = np.where(np.sign(an_[go]) == side_)[0]; cutat = np.where(np.diff(w_) > 1)[0]; w_ = np.roll(w_, -(cutat[0] + 1)) if len(cutat) else w_; ids = go[w_]; v = np.sort(an_[ids]); v = .6 * v + .4 * np.linspace(v[0], v[-1], len(v)); an_[ids] = v if an_[ids[-1]] > an_[ids[0]] else v[::-1]
q = np.where(up[at], np.sin(np.abs(an_)) ** 1.5, 0); line = ring(an_); O[at] = line + np.stack([0 * q, -3.5 * q, 3.5 * q], 1); still = np.ones(len(O)); still[at] = 0; O = calm(O, .7 * still * sm(7, 3, bd) * (1 - .75 * np.maximum(mid_, cor_)), 10); C = calm(C, .5 * still * sm(2.5, .8, bd), 3)      # an even edge, and even skin next to it
base = len(C); num_ = {v: i for i, v in enumerate(at)}; P0 = O[at]; rad = np.stack([line[:, 0] / 36, (line[:, 1] - 40) / 37, 0 * P0[:, 0]], 1); rad /= np.linalg.norm(rad, axis=1)[:, None]; sgn = np.where(up[at], 1, -1) * sm(xc, xc * .7, np.abs(C[at, 0]))
pc, po = [C], [O]
for out_, deep, inn in ((-.3, .6, .8), (.3, 1.3, 2.4), (1.5, 1.7, 6)): po.append(line + rad * out_ + np.array([0, 0, -deep])); pc.append(C[at] + np.stack([0 * sgn, .25 * sgn * inn, 0 * sgn - inn], 1))
# at the upper teeth the upper lip is held out of the way: it goes up and rolls outwards, its inside comes into view, and the skin below the nose is pushed together. The last row stays with the cheek
hi = lerp(up, 1, sm(4, 0, bd)) * sm(-.12, .45, (O[:base, 1] - 40) / 37 / np.maximum(.2, np.hypot(O[:base, 0] / 36, (O[:base, 1] - 40) / 37))); r_ = np.stack([O[:base, 0] / 36, (O[:base, 1] - 40) / 37], 1); r_ /= np.linalg.norm(r_, axis=1)[:, None]; r_[:, 0] *= .7
# the push fades over the distance the skin really has when the mouth is open, measured outwards from the lip: counted along the closed face it was more than there was room for, and the skin turned over under the nose
uo = (np.hypot(O[:base, 0] / 36, (O[:base, 1] - 40) / 37) - 1) * 37; LIFT = np.concatenate([r_ * (9.5 * sm(25, -1, uo) * hi)[:, None], (hi * (5.5 * sm(15, 1, uo)))[:, None]], 1); LIFT = calm(LIFT, sm(1, 5, bd) * .5, 6); LIFT = np.concatenate([LIFT] + [LIFT[at] * f for f in (.95, .92, .88)])
C, O = np.concatenate(pc), np.concatenate(po); N_ = len(at); put = lambda v, r: v if r == 0 else base + (r - 1) * N_ + num_[v]; tri = T.tolist(); tuv = pu[T].tolist(); su = lambda v: .01 + .98 * (num_[v] / N_); sv = (.036, .027, .017, .006)
for a, b in edge:
    for r in range(3): A_, B_, C_, D_ = put(a, r), put(b, r), put(b, r + 1), put(a, r + 1); tri += [[B_, A_, D_], [B_, D_, C_]]; tuv += [[(su(b), sv[r]), (su(a), sv[r]), (su(a), sv[r + 1])], [(su(b), sv[r]), (su(a), sv[r + 1]), (su(b), sv[r + 1])]]
tri, tuv = np.array(tri), np.array(tuv)
def nor(P): n = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]]); q = np.zeros_like(P); [np.add.at(q, tri[:, i], n) for i in range(3)]; return q / np.maximum(1e-9, np.linalg.norm(q, axis=1))[:, None]
k_ = np.abs(C[:base, 0]) < 12; print('NECK', [(int(y), round(float(C[:base][k_ & (np.abs(C[:base, 1] - y) < 5), 2].max(initial=-999)), 1), round(float(throat(np.array([0.]), np.array([float(y)]))[0]), 1)) for y in range(10, -140, -15)], 'source', V.min(0).round(2), V.max(0).round(2))
nc, no = nor(C), nor(O); nl = nor(O + LIFT)
for q in (nc, no, nl): q[base:] += (0, 0, .7); q /= np.linalg.norm(q, axis=1)[:, None]
print('NORMALS up', (no[:base][np.abs(O[:base, 0]) < 20][:, 2]).mean())

q = C[tri]; n1 = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); q = O[tri]; n2 = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); g = (unit(n2) * unit(no[tri].sum(1))).sum(1); far_ = (tri < base).all(1); bad = np.where(far_ & (g < .1) & (bd[np.minimum(tri, base - 1)].min(1) < 15))[0]; print('FOLDED', len(bad), [(C[tri[b]].mean(0).round(1).tolist(), O[tri[b]].round(1).tolist(), round(float(g[b]), 2)) for b in bad[:6]])

# ---- the neck, drawn into the relief, because its faces are too big for it: the two long muscles from behind the ears to the breastbone, the hollow between them, the soft bump of the throat and two fine creases
ok = owner >= 0; Gp = np.zeros((TEX, TEX, 3)); Gp[ok] = (C[:base][T[owner[ok]]] * bar[ok][:, :, None]).sum(1); gx_, gy_ = np.abs(Gp[:, :, 0]), Gp[:, :, 1]; on_neck = ok * sm(-24, -44, gy_) * sm(-60, -45, Gp[:, :, 2]); way = np.interp(-gy_, [30, 60, 90, 118, 135], [45, 37, 25, 11, 5]); wob = soft(np.random.default_rng(9).standard_normal((TEX, TEX, 1)), 15)[:, :, 0] * 25
crease = sum(a_ * np.exp(-((gy_ - y0 - .0052 * gx_ ** 2 - 1.2 * wob) / 1.15) ** 2) * np.clip(.55 + 1.6 * wob * s_, 0, 1) * sm(36, 8, gx_ + 9 * s_ * np.sign(Gp[:, :, 0])) for a_, y0, s_ in ((1, -63, 1), (.7, -88, -1)))
Hn = on_neck * (4.6 * np.exp(-((gx_ - way) / 5.6) ** 2) + 1.9 * np.exp(-(gx_ / 8.5) ** 2 - ((gy_ + 84) / 12) ** 2) - 2.6 * np.exp(-(gx_ / 9) ** 2 - ((gy_ + 124) / 11) ** 2) - .30 * crease)
inside = ok & np.roll(ok, 2, 0) & np.roll(ok, -2, 0) & np.roll(ok, 2, 1) & np.roll(ok, -2, 1); sl = []
for ax in (1, 0): step = np.linalg.norm(np.gradient(Gp, axis=ax), axis=2); sl.append(np.where(inside, np.clip(-np.gradient(Hn, axis=ax) / np.maximum(step, .05), -.7, .7), 0))
nv = nrm * 2 - 1; nv[:, :, 0] += sl[0]; nv[:, :, 1] += sl[1]; nrm = unit(nv) * .5 + .5; col = col * (1 - on_neck[:, :, None] * (crease[:, :, None] * np.array([.035, .075, .075]) + (.13 * np.exp(-((gx_ - way + 9.5) / 5) ** 2) + .06 * np.exp(-((gx_ - way - 9) / 5) ** 2) + .15 * np.exp(-(gx_ / 9) ** 2 - ((gy_ + 126) / 12) ** 2))[:, :, None] * np.array([.8, 1, 1.05]))); print('NECK relief', np.abs(sl[0]).max().round(2), on_neck.mean().round(3))

# ---- one small file: both places of every point, one layout, two pictures
key = np.concatenate([tri.reshape(-1, 1), np.round(tuv.reshape(-1, 2) * 65535)], 1).astype('i8'); uq, idx = np.unique(key, axis=0, return_inverse=True); idx = idx.ravel(); p = uq[:, 0]; n8 = lambda n: np.pad(np.round(n[p] * 127).astype('i1'), ((0, 0), (0, 1)))
tx = np.stack([uq[:, 1], 65535 - uq[:, 2]], 1).astype('<u2'); bufs = [O[p].astype('<f4'), C[p].astype('<f4'), n8(no), n8(nc), tx, idx.astype('<u2'), np.pad(np.round(np.clip(LIFT[p] / 12, -1, 1) * 127).astype('i1'), ((0, 0), (0, 1))), n8(nl)]; pics = [jpg(col, 'skin', 86), jpg(nrm, 'relief', 80)]; blob, views = b'', []
for i, b in enumerate([b.tobytes() for b in bufs] + pics): v = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b)}; v.update({'byteStride': 4} if i in (2, 3, 6, 7) else {}); views.append(v); blob += b + b'\0' * (-len(b) % 4)
n = len(p); acc = lambda v, c, k, **x: dict({'bufferView': v, 'componentType': c, 'count': n, 'type': k}, **x); mn = lambda a: {'min': [float(v) for v in a.min(0)], 'max': [float(v) for v in a.max(0)]}
doc = {'asset': {'version': '2.0', 'generator': 'model/head.py'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': 'head'}], 'meshes': [{'name': 'head', 'primitives': [{'attributes': {'POSITION': 0, '_SHUTP': 1, 'NORMAL': 2, '_SHUTN': 3, 'TEXCOORD_0': 4, '_LIFT': 6, '_LIFTN': 7}, 'indices': 5, 'material': 0}]}],
  'accessors': [acc(0, 5126, 'VEC3', **mn(bufs[0])), acc(1, 5126, 'VEC3', **mn(bufs[1])), acc(2, 5120, 'VEC3', normalized=True), acc(3, 5120, 'VEC3', normalized=True), acc(4, 5123, 'VEC2', normalized=True), {'bufferView': 5, 'componentType': 5123, 'count': len(idx), 'type': 'SCALAR'}, acc(6, 5120, 'VEC3', normalized=True), acc(7, 5120, 'VEC3', normalized=True)], 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}],
  'images': [{'bufferView': 8, 'mimeType': 'image/jpeg'}, {'bufferView': 9, 'mimeType': 'image/jpeg'}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'textures': [{'source': 0, 'sampler': 0}, {'source': 1, 'sampler': 0}], 'materials': [{'name': 'head', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': .6}, 'normalTexture': {'index': 1}}],
  'extras': {'lips': [[round(float(x), 2), round(float(ys), 2), round(float(zs(x)), 2)] for x in np.linspace(0, xc, 9)]}}
j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(OUT, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + blob)
print('SAVED', OUT, os.path.getsize(OUT) // 1024, 'KB,', len(idx) // 3, 'faces,', n, 'points, pictures', [len(x) // 1024 for x in pics], 'KB; lips', doc['extras']['lips'][0], doc['extras']['lips'][-1])
for name, x in zip(('skin', 'relief'), pics): open(os.path.join(os.path.dirname(OUT) if '--keep' in sys.argv else TMP, name + '.jpg'), 'wb').write(x)
print('PICTURES in', TMP)
