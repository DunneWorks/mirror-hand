# Mirror Hand: the steel tools and the mirror frame. build.py calls this and saves them into the same file as the jaw.
#
# Why they are made like this: on a phone you see the working end of a tool and the first two centimetres of its handle.
# So the working ends are thin and tapered like real instruments, and the handle starts with a cone, a coloured ring
# (one colour per tool, the way practices mark their instruments) and a ribbed grip.
# The handle is made once, lying along z from the origin, and the game sets a copy of it onto every tool.
# The flat band behind the ribs is left smooth on purpose: that is where a maker's or a practice's mark can go later.
#
# Every tool is built with its tip at the origin. x is along the teeth, y is up, z points out of the mouth.

import math
import numpy as np

sin, cos, pi = math.sin, math.cos, math.pi


def unit(v): v = np.array(v, float); return v / np.linalg.norm(v)


def smooth_path(pts, per=10):
    """A smooth line through the points."""
    P = [np.array(p, float) for p in pts]; P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]; out = []
    for i in range(1, len(P) - 2):
        for k in range(per):
            t = k / per; t2, t3 = t * t, t * t * t
            out.append(.5 * (2 * P[i] + (-P[i - 1] + P[i + 1]) * t + (2 * P[i - 1] - 5 * P[i] + 4 * P[i + 1] - P[i + 2]) * t2 + (-P[i - 1] + 3 * P[i] - 3 * P[i + 1] + P[i + 2]) * t3))
    out.append(P[-2]); return out


def rings_to_part(part, centres, frames, radii, sides, cap0=True, cap1=True, vs=None):
    """radii holds one thickness per ring, or two (across, and flat-ways) for a blade. vs places a surface pattern along the shape."""
    idx = []
    for i, (c, (n, b), r) in enumerate(zip(centres, frames, radii)):
        ra, rb = r if isinstance(r, tuple) else (r, r)
        idx.append(part.ring([tuple(c + ra * cos(2 * pi * k / sides) * n + rb * sin(2 * pi * k / sides) * b) for k in range(sides)],
                             uvs=[(k / sides, vs[i]) for k in range(sides)] if vs else None))
    for a, b in zip(idx, idx[1:]): part.skin(a, b, sides)
    if cap0: part.fan(idx[0], part.ring([tuple(centres[0])]), sides)
    if cap1: part.fan(idx[-1], part.ring([tuple(centres[-1])]), sides, flip=True)


def sweep(part, pts, radius, sides=12, per=10, flat=None):
    """A round wire along a smooth path. radius(t) gives its thickness from one end (0) to the other (1); flat(t) presses it into a blade."""
    C = smooth_path(pts, per); n = len(C); L = [0.0]
    for i in range(1, n): L.append(L[-1] + float(np.linalg.norm(C[i] - C[i - 1])))
    T = [unit(C[min(n - 1, i + 1)] - C[max(0, i - 1)]) for i in range(n)]
    nrm = np.cross(T[0], (0, 1, 0) if abs(T[0][1]) < .9 else (1, 0, 0)); nrm = unit(nrm); frames = []
    for i in range(n):   # carry the frame along the path without letting it twist
        nrm = unit(nrm - T[i] * float(np.dot(nrm, T[i]))); frames.append((nrm, np.cross(T[i], nrm)))
    radii = [radius(l / L[-1]) for l in L]
    rings_to_part(part, C, frames, [(r, r * flat(l / L[-1])) for r, l in zip(radii, L)] if flat else radii, sides)
    return C, frames, L, radii


def lathe(part, origin, direction, profile, sides=24, vs=None):
    """A turned shape: profile is a list of (distance along the axis, radius)."""
    d = unit(direction); o = np.array(origin, float); nrm = unit(np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0))); b = np.cross(d, nrm)
    rings_to_part(part, [o + d * t for t, _ in profile], [(nrm, b)] * len(profile), [max(r, 1e-4) for _, r in profile], sides, cap0=False, cap1=False, vs=vs)


def ball(part, centre, r, sides=12):
    lathe(part, np.array(centre, float) - np.array((0, r, 0)), (0, 1, 0), [(r - r * cos(pi * k / 8), r * sin(pi * k / 8)) for k in range(9)], sides)


NECK = .62      # every working end is this thick where it meets the handle
JOIN = 5.0      # the last stretch of a working end already runs in the direction of the handle


HANDLE = 83.2                                                        # how long a handle is
GRIP = [(9.3, 16.3), (17.1, 24.1), (24.9, 31.9), (32.7, 39.7)]       # the four knurled stretches of the grip; game.js paints the knurling onto them


def handle_profile():
    cone = lambda t: .66 + (t - 1.0) * (1.5 - .66) / 3.6
    p = [(0, NECK), (1.0, .66)]
    for g in (2.1, 3.0):   # two fine turned lines on the cone
        p += [(g, cone(g)), (g + .07, cone(g) - .09), (g + .25, cone(g) - .09), (g + .32, cone(g + .32))]
    p += [(4.6, 1.5), (5.2, 1.78), (5.2, 1.92), (6.3, 1.92), (6.3, 1.62), (8.5, 1.62), (8.5, 1.92), (9.0, 1.92)]
    for a, b in GRIP:      # each knurled stretch stands a hair proud, with a turned groove after it
        p += [(a - .15, 1.74), (a, 1.97), (b, 1.97), (b + .15, 1.74), (b + .65, 1.74)]
    p += [(40.5, 1.92), (41.5, 1.92), (43, 1.62), (44.5, 1.92), (82, 1.92), (HANDLE, 1.5), (HANDLE, 0)]   # the smooth band is where a mark can go
    return p


def build_tools(Part, arch):
    parts = []
    hp = handle_profile(); hv = [t / HANDLE for t, _ in hp]
    handle = Part('handle', 'grip', sharp=32); lathe(handle, (0, 0, 0), (0, 0, 1), hp, 32, vs=hv); handle.fix_winding(); parts.append(handle)
    ring = Part('handle_ring', 'ring', sharp=50); lathe(ring, (0, 0, 0), (0, 0, 1), [(6.3, 1.6), (6.45, 1.9), (6.9, 2.02), (7.9, 2.02), (8.35, 1.9), (8.5, 1.6)]); ring.fix_winding(); parts.append(ring)

    for inner in (0, 1):
        z = -1 if inner else 1
        over = [(.5, 1.4, -2.3), (1, 4.5, -3.2), (1.8, 9.5, -2), (3, 13, 3), (5, 15, 9)] if inner else [(.5, .9, 2.2), (1.6, 1.8, 5.5), (3.6, 2.2, 9.5)]
        far = np.array((65, 2, 25) if inner else (56, -3, 44), float); d = unit(far - np.array(over[-1])); tail = [tuple(np.array(over[-1]) + d * JOIN)]

        P = Part('shank_probe_%d' % inner, 'steel', sharp=40)   # thin, with a small ball on the end so it cannot hurt
        C, frames, L, radii = sweep(P, [(-1.0, -.12, -z * .1), (0, 0, z * .35)] + over + tail, lambda t: .13 + (NECK - .13) * t ** .8, 10)
        ball(P, (-1.0, -.12, -z * .1), .25); P.fix_winding(); parts.append(P)
        K = Part('shank_probe_%d_marks' % inner, 'mark', sharp=40)   # the dark bands a gum probe carries, to read a depth by: 3 to 6 and 9 to 12 millimetres from the tip
        for a, b in ((3, 6), (9, 12)):
            ii = [i for i, l in enumerate(L) if a <= l <= b]
            rings_to_part(K, [C[i] for i in ii], [frames[i] for i in ii], [radii[i] * 1.04 + .012 for i in ii], 10)
        K.fix_winding(); parts.append(K)

        P = Part('shank_scaler_%d' % inner, 'steel', sharp=40)  # a sickle: a hook that ends in a point
        sweep(P, [(-1.7, .25, -z * .2), (-.95, -.12, -z * .12), (0, 0, z * .35)] + over + tail, lambda t: .04 + (NECK - .04) * t ** .5, 10,
              flat=lambda t: .42 + .58 * min(1.0, max(0.0, (t - .04) / .14)))   # the working end is a blade, not a wire
        P.fix_winding(); parts.append(P)

        P = Part('shank_spray_%d' % inner, 'steel', sharp=40)   # a tube with a nozzle, held a little off the tooth
        sweep(P, [(0, 0, 0), (.1, .3, z * 1.1)] + over + tail, lambda t: .5 + (NECK - .5) * t, 12)
        lathe(P, (0, 0, -z * .05), (.08, .25, z * 1.0), [(0, .3), (0, .56), (.12, .64), (.5, .64), (.56, .57), (.7, .57), (.76, .64), (.9, .64), (1.1, .5)], 14); P.fix_winding(); parts.append(P)

        P = Part('shank_polisher_%d' % inner, 'steel', sharp=40)  # a small angled head that carries the rubber cup
        mid = [(0, 0, z * 2.75), (.9, 1.2, 3.7)] + over[1:] if not inner else [(0, 0, z * 2.75), (.4, 1.7, -3.2)] + over[1:]
        sweep(P, mid + tail, lambda t: .9 + (NECK - .9) * t, 12)
        lathe(P, (0, 0, 0), (0, 0, z), [(1.8, 0), (1.8, 1.25), (2.0, 1.6), (2.5, 1.6), (2.56, 1.5), (2.72, 1.5), (2.78, 1.6), (3.5, 1.6), (3.8, 1.3), (3.8, .55), (3.95, .5), (3.95, 0)], 20); P.fix_winding(); parts.append(P)
        P = Part('shank_polisher_%d_cup' % inner, 'rubber', sharp=50)
        lathe(P, (0, 0, 0), (0, 0, z), [(.7, 0), (.7, 1.05), (0, 1.3), (0, 1.74), (.45, 1.78), (1.9, 1.42), (1.9, 0)], 22); P.fix_winding(); parts.append(P)

    # ---- the mouth mirror: rim, back, stem and handle, with the glass facing +z. The game adds the glass itself.
    R = 12.0; a = math.atan2(.34, .94)
    def loc(v): x, y, zz = v; return np.array((x, y * cos(a) - zz * sin(a), y * sin(a) + zz * cos(a)))
    M = Part('mirror_frame', 'steel', sharp=35)
    lathe(M, (0, 0, 0), (0, 0, 1), [(.05, R), (.28, R + .08), (.4, R + .5), (.22, R + .95), (-.5, R + 1.1), (-1.4, R + .9), (-2.0, R * .8), (-2.3, R * .4), (-2.4, 0)][::-1], 72)   # a low rim, nearly flush with the glass
    out = np.array((-.62, .78, 0)) / math.hypot(.62, .78); A = out * (R + .8); h0 = A + loc((-9, 13, 16)); far = A + loc((-46, 40, 70)); d = unit(far - h0)
    # the stem starts hidden under the rim, leaves it straight outward, then rises to the handle
    sweep(M, [tuple(out * (R + .1) + np.array((0, 0, -1.2))), tuple(out * (R + 2.6) + np.array((0, 0, -1.0))), tuple(A + loc((-4.5, 7, 8))), tuple(h0), tuple(h0 + d * JOIN)], lambda t: .78 + (NECK * 1.2 - .78) * t, 14)
    M.fix_winding(); parts.append(M)
    H = Part('mirror_handle', 'grip', sharp=32); lathe(H, h0 + d * JOIN, d, [(t, r * 1.2) for t, r in hp], 32, vs=hv); H.fix_winding(); parts.append(H)
    return parts
