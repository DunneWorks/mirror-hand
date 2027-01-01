/* Mirror Hand: the shape and the surface of the plaque and tartar on the teeth.

   Why this file exists: every piece used to be the same small stone, set down on the tooth and turned a bit. The owner
   played it and said the plaque does not look real, and he was right: real build-up is thin, it follows the tooth it
   sits on, its edge fades into the enamel, and it gathers in a band along the gum and in the gaps between the teeth.

   So here every piece is grown on the spot where it lies. A patch of points is laid over the real surface of the tooth,
   lifted by a little uneven thickness, and brought down to nothing at its edge. In a gap between two teeth it bridges
   the gap instead of dropping into it, and at the gum it stops at the gum. The fine grain is not in the points but in
   the surface, so a piece stays under 250 triangles and a phone can draw a whole mouth of them.

   It stays violet, because that is how the game shows you what has to come off.

   This file only makes shapes and surfaces. Where a piece sits, how big it counts as and how it comes off is decided in game.js.

   Use:  const plaque = makePlaque(THREE, { onSurface, depthAt, gumAt, topAt });      lengths are millimetres
         plaque.shape({ side, s, y, r, form, layers, home, quat })   a shape for a mesh that stands at home, turned by quat, scale 1
         plaque.film({ ... the same ... })                           the dull stain that is left behind
         plaque.soft(material)                                       gives a material the fading edge and the grain */
window.makePlaque = (T, on) => {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };

  // Half the width and half the height up to where the edge has faded, and the thickness, all for a piece of size 1.
  // follow: how much a piece bends along with the gum line. rough: how ragged its outline is.
  const KIND = {
    '':    { w: 1.52, h: 1.18, t: .22, follow: .30, rough: .95, n: 28 },
    wedge: { w: 1.10, h: 1.50, t: .30, follow: .15, rough: .95, n: 28 },
    ledge: { w: 2.60, h: .94, t: .50, follow: .95, rough: 1, n: 35 },
    thin:  { w: 2.35, h: .82, t: .22, follow: .95, rough: 1, n: 35 },
  };
  const RHO = [0, .36, .64, .85, 1];       // the rings of points, closer together toward the edge, where the thickness changes fastest

  function build(o, film) {
    const K = KIND[o.form === 'ledge' && o.layers < 2 ? 'thin' : o.form || ''], NA = K.n, NR = RHO.length - 1, n = 1 + NR * NA, W = o.r * K.w, H = o.r * K.h, seed = o.s * 13.7 + o.y * 5.1 + (o.side ? 91 : 0);
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 4), uv = new Float32Array(n * 2), idx = [], inv = o.quat.clone().invert(), deep = (s, y) => on.depthAt(o.side, s, y);
    const g0 = on.gumAt(o.side, o.s), low = o.y - g0 < o.r * 1.7, reach = o.form === 'wedge' ? .9 : .6, thick = film ? .10 : 1;
    for (let k = 0; k < n; k++) {
      const ring = k ? 1 + ((k - 1) / NA | 0) : 0, a = k ? ((k - 1) % NA) / NA * Math.PI * 2 : 0, rho = RHO[ring], ca = Math.cos(a), sa = Math.sin(a);
      const edge = 1 + K.rough * (.36 * (noise(ca * 1.4 + seed, sa * 1.4 + 7) - .5) + .24 * (noise(ca * 2.9 + seed, sa * 2.9 + 31) - .5));   // lazy lobes and small bites, never a circle
      const s = o.s + ca * rho * edge * W, gum = on.gumAt(o.side, s); let y = o.y + sa * rho * edge * H + (gum - g0) * K.follow;
      if (low) y = Math.max(y, gum + .03);                                                                     // it ends at the gum: there it stands against it, it does not lie on it
      y = Math.min(y, on.topAt(o.side, s) - .25);
      const grain = noise(s * 1.15 + seed, y * 1.15), fine = noise(s * 2.2, y * 2.2 + seed), body = Math.pow(1 - rho * rho, .7);
      const lift = rho >= 1 ? -.03 : .03 + thick * K.t * o.r * body * (.58 + .55 * grain + .2 * fine);
      // how far the surface beside this spot stands out further than here: in a slit between two teeth that is a lot, and the piece bridges it
      const fill = rho < 1 ? clamp((deep(s - reach, y) + deep(s + reach, y) - 2 * deep(s, y)) * .36, 0, 1.2) : 0;
      const p = on.onSurface(o.side, s, y, lift + fill).sub(o.home).applyQuaternion(inv);
      pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z; uv[k * 2] = s / 5.5; uv[k * 2 + 1] = y / 5.5;
      // thick places are denser and deeper in colour, thin places paler. The fourth number is how closed the cover is: 1 in the middle, 0 at the edge.
      const dense = clamp(body * (.5 + .7 * grain), 0, 1), light = (1.36 - .56 * dense) * (.95 + .1 * fine);
      col[k * 4] = light * (1 + .10 * (1 - dense)); col[k * 4 + 1] = light * (1 + .05 * (1 - dense)); col[k * 4 + 2] = light; col[k * 4 + 3] = rho >= 1 ? 0 : clamp(1 - Math.pow(rho, 1.9) + (fine - .5) * .34 * sm(.2, .8, rho), 0, 1);
    }
    const inward = o.side ? 1 : 0;   // the arch runs the other way round when it is seen from the tongue side, so the faces turn with it
    const tri = (a, b, c) => inward ? idx.push(a, b, c) : idx.push(a, c, b);
    for (let i = 0; i < NA; i++) { const j = (i + 1) % NA; tri(0, 1 + i, 1 + j); for (let r = 0; r < NR - 1; r++) { const a = 1 + r * NA + i, b = 1 + r * NA + j; tri(a, a + NA, b + NA); tri(a, b + NA, b); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 4)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const N = g.attributes.normal; let z = 0; for (let k = 0; k < n; k++) z += N.getZ(k);
    if (z < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }   // the light has to fall on the outside
    return g;
  }

  // ---- the grain: a soft mottle for the colour and, in the fourth number, a finer one for the pores. It repeats without a seam and is made once.
  let grain = null;
  function grainMap() {
    if (grain) return grain;
    const N = 128, px = new Uint8Array(N * N * 4), wrap = (x, y, n) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (p, q) => hash(((p % n) + n) % n + n * 31, ((q % n) + n) % n); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = i / N, v = j / N, tone = .8 + .2 * (.6 * wrap(u * 9, v * 9, 9) + .4 * wrap(u * 21, v * 21, 21)), pore = .5 * wrap(u * 11, v * 11, 11) + .32 * wrap(u * 23, v * 23, 23) + .18 * wrap(u * 47, v * 47, 47), k = (j * N + i) * 4; px[k] = px[k + 1] = px[k + 2] = tone * 255; px[k + 3] = pore * 255; }
    grain = new T.DataTexture(px, N, N); grain.wrapS = grain.wrapT = T.RepeatWrapping; grain.magFilter = T.LinearFilter; grain.minFilter = T.LinearMipmapLinearFilter; grain.generateMipmaps = true; grain.needsUpdate = true; return grain;
  }
  function soft(m) {
    m.map = grainMap(); m.vertexColors = true; m.transparent = true; m.depthWrite = false; m.side = T.DoubleSide;   // no depth writing: the faded edge must not cut a hole into what lies behind it
    m.polygonOffset = true; m.polygonOffsetFactor = 0; m.polygonOffsetUnits = -4;                                            // a fixed amount only: one that grows with the slope lets pieces behind a tooth peek through it
    // worked out for every dot of the picture: toward the edge the cover opens into pores and small islands, only the thick middle is closed
    m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float pore = clamp( ( texture2D( map, vUv * 1.3 ).a * .55 + texture2D( map, vUv * 3.1 + .31 ).a * .45 - .5 ) * 2.4 + .5, 0., 1. );
      diffuseColor.a = opacity * smoothstep( .0, .30, vColor.a - .06 - pore * .46 * ( 1. - vColor.a ) ) * mix( .62, 1., smoothstep( .1, .7, vColor.a ) );`); };
    m.customProgramCacheKey = () => 'plaque'; m.needsUpdate = true; return m;
  }
  return { shape: o => build(o, false), film: o => build(o, true), soft };
};
