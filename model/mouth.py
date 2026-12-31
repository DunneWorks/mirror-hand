# Mirror Hand: makes the upper jaw and the tongue that go with the lower jaw.
#
# Why this exists: the game showed only a lower jaw. The owner wants it to read as a mouth, and it has to stay
# friendly to look at. A first try with cheeks, lips and a dark throat looked like a horror prop and was thrown out.
# So this builds what a dental teaching model with two jaws has: upper teeth in a soft pink gum that opens upwards,
# and a calm, low tongue. Nothing is cut open and nothing is dark.
#
# Run it from the game folder:   blender -b --python model/mouth.py
# It writes:  model/mouth.glb   up_tooth_00 to up_tooth_13, up_gum, up_base, tongue
#
# The lower jaw, the tools and model/surface.js are not touched: the hand in the game still slides on the same teeth.

import bpy, os, sys, math, random, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build as B
from build import Part, sm, lerp, lerp3

sin, cos, pi, exp = math.sin, math.cos, math.pi, math.exp
T0 = time.time()

# ---- how wide the mouth is open: the upper jaw turns up around a hinge behind and above the back teeth
YC = 23.0                       # where the two rows of teeth meet when the mouth is closed
HY, HZ = 14.0, -52.0            # the hinge
OPEN = math.radians(32)
CA, SA = cos(OPEN), sin(OPEN)

# the upper row: wider teeth at the front, and a slightly bigger curve, so it closes just outside the lower row
UP_RX, UP_RZ = 27.5, 39.0
UP_HALF = [('inc', 8.4, 7, 10.5), ('inc', 6.5, 6.2, 9.2), ('can', 7.6, 8, 10.5), ('pm', 7, 9, 8), ('pm', 6.8, 9, 7.6), ('mol', 10.4, 11, 7), ('mol', 9.6, 11, 6.6)]
LOW_RX, LOW_RZ, LOW_HALF = B.RX, B.RZ, B.HALF


def up(p):
    """From the upper jaw's own space (built like a lower jaw, teeth pointing up) to where it is in the open mouth."""
    x, y, z = p; y = YC - y; dy, dz = y - HY, z - HZ
    return (x, HY + dy * CA + dz * SA, HZ - dy * SA + dz * CA)


def light(c): return tuple(v ** 2.2 for v in c)   # colours here are written as the eye sees them; the file stores amounts of light


def flip_in_place(P, thin=1.0, wide=1.0):
    """Move a piece built as a lower jaw up into the upper jaw. Mirroring turns every face inside out, so turn them back."""
    P.v = [up((x * wide, -.2 + (y + .2) * thin if y < -.2 else y, z * wide)) for x, y, z in P.v]; P.f = [tuple(reversed(f)) for f in P.f]


def inner_width():
    """For a place z along the mouth: how far from the middle the inner foot of the lower gum is."""
    pts = []
    for i in range(0, int((B.SMAX + 2.0) * 4) + 1):
        x, z, nx, nz = B.arch(i / 4); pts.append((z - nz * 6.2, x - nx * 6.2))
    pts.sort()

    def w(z):
        if z <= pts[0][0]: return pts[0][1]
        if z >= pts[-1][0]: return max(0.0, pts[-1][1])
        for (z0, x0), (z1, x1) in zip(pts, pts[1:]):
            if z0 <= z <= z1: return lerp(x0, x1, (z - z0) / max(1e-6, z1 - z0))
        return 0.0
    return w, pts[0][0], pts[-1][0]


# ---- the tongue: a low, rounded pad between the lower teeth. It is built in strips from left to right,
# so the middle has no seam, and it stays under the gum line, so it never hides the inner side of a tooth.
def build_tongue():
    import numpy as np
    P = Part('tongue', 'tongue'); w, zb, zf = inner_width(); NU, NZ = 40, 64; idx = []; Y0 = -.45
    Z0, Z1 = zb + 2.0, zf - 4.5
    for i in range(NZ + 1):
        z = lerp(Z0, Z1, i / NZ); half = max(.6, (w(z) - 2.6) * (.55 + .45 * sm(Z1, Z1 - 16.0, z)))   # it narrows toward the tip
        end = sin(pi / 2 * sm(Z1, Z1 - 13.0, z)) * sin(pi / 2 * sm(Z0 - 1.0, Z0 + 12.0, z))       # rounded off at the tip and at the back
        high = 5.2 + 1.6 * sm(Z1 - 6.0, Z0 + 6.0, z)                                                    # a little higher toward the back
        pts, tints, uvs = [], [], []
        for j in range(NU + 1):
            u = lerp(-1, 1, j / NU); a = abs(u)
            dome = (1 - a ** 2.1) ** .85 if a < 1 else 0.0
            groove = 1 - .05 * exp(-(u / .16) ** 2) * sm(Z1 - 2.0, Z1 - 14.0, z)
            pts.append((u * half, Y0 + high * end * dome * groove, z))
            tints.append(light(lerp3((.86, .52, .55), (.93, .66, .66), dome ** 1.5))); uvs.append((z / 14.0, u * half / 14.0))
        idx.append(P.ring(pts, tints, uvs))
    for a, b in zip(idx, idx[1:]): P.skin(a, b, NU + 1, closed=False)
    v = np.array(P.v); f = P.f[len(P.f) // 2]; a, b, c = v[f[0]], v[f[1]], v[f[2]]   # it has to face up
    if np.cross(b - a, c - a)[1] < 0: P.f = [tuple(reversed(g)) for g in P.f]
    return P


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # the lower jaw again, exactly as the game has it: it is in the way of the light, and the tongue lies inside it
    rng = random.Random(1907)
    lower = [B.build_tooth(t, i, rng) for i, t in enumerate(B.TEETH)] + [B.build_gum(), B.build_base()]
    tongue = build_tongue()
    # now the upper row, built with the same code and its own sizes
    B.set_curve(UP_RX, UP_RZ); B.set_teeth(UP_HALF)
    rng = random.Random(2203)
    upper = [B.build_tooth(t, i, rng, name='up_tooth_%02d') for i, t in enumerate(B.TEETH)] + [B.build_gum(name='up_gum')]
    base = B.build_base(); base.name = 'up_base'; base.mat = 'body'
    for p in upper: flip_in_place(p)
    flip_in_place(base, thin=.5, wide=1.05)
    B.set_curve(LOW_RX, LOW_RZ); B.set_teeth(LOW_HALF)
    mouth = upper + [base, tongue]
    print('built', sum(len(p.v) for p in mouth), 'points in', round(time.time() - T0, 1), 's'); sys.stdout.flush()
    B.paint_shadow(lower + mouth, reach=12.0, rays=24, floor=.5, only=mouth)
    mats = {name: bpy.data.materials.new(name) for name in ('enamel', 'gum', 'body', 'tongue', 'plaster')}
    B.to_blender(mouth, mats)
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, 'mouth.glb'), export_format='GLB', export_yup=True, export_vertex_color='ACTIVE',
                              export_all_vertex_colors=False, export_texcoords=True, export_cameras=False, export_lights=False,
                              export_animations=False, export_skins=False, export_morph=False)
    print('saved', round(os.path.getsize(os.path.join(HERE, 'mouth.glb')) / 1024), 'KB in', round(time.time() - T0, 1), 's')


if __name__ == '__main__': main()   # model/room.py borrows the tongue and the upper jaw from this file without running it
