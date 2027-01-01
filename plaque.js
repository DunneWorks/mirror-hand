/* Mirror Hand: the shape and the surface of the plaque and tartar on the teeth.

   Why this file exists: every piece used to be the same small violet stone, set down on the tooth. The owner played it and said it
   looks fake, and then: "aint it kinda beige not purple". He was right. Plaque is a pale beige film that grows along the gum and in the
   gaps, and where it stays long enough it hardens into yellow-brown tartar. Violet is only the dye a practice uses to show it.

   So every piece is grown on the spot where it lies. A patch of points is laid over the real surface of the tooth and follows the gum.
   It reaches down to the gum, bridges a gap between two teeth instead of dropping into it, and stays off the point of gum in between.

   Since version 25 the tartar itself is a solid, dry crust with a broken edge (crust, below). What follows is true for the faint stain it leaves behind (soft).
   The stain has no colour of its own that covers the tooth. It tints what lies below it, like tea on a cup: the picture of the tooth is
   multiplied by the tint, so the shine and the shadow of the enamel stay visible. The material's colour is what one layer does to white
   enamel. More layers go deeper by themselves, so one beige gives both the pale film and the brown crust.
   Because of that a piece only works on top of something light. A piece that flies off needs a solid material.

   A piece stays under 250 triangles, so a phone can draw a whole mouth of them. The fine grain is worked out in the surface, not in points.
   This file only makes shapes and surfaces. Where a piece sits, how big it counts as and how it comes off is decided in game.js.

   Use:  const plaque = makePlaque(THREE, { onSurface, depthAt, gumAt, topAt });      lengths are millimetres
         plaque.shape({ side, s, y, r, form, layers, home, quat })   a shape for a mesh that stands at home, turned by quat, scale 1
         plaque.film({ ... the same ... })                           the faint stain that is left behind
         plaque.soft(material)                                       makes a material tint the tooth; reads the tint from material.color */
window.makePlaque = (T, on) => {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };

  // Half the width and half the height up to where the edge has faded, and the thickness, all for a piece of size 1.
  // follow: how much a piece bends along with the gum line. rough: how ragged its outline is.
  const KIND = {
    '':    { w: 2.00, h: 1.62, t: .24, follow: .45, rough: 1.35, n: 28 },
    wedge: { w: 1.35, h: 1.85, t: .32, follow: .30, rough: 1.2, n: 28 },
    ledge: { w: 2.95, h: 1.12, t: .62, follow: .95, rough: 1, n: 35 },
    thin:  { w: 2.75, h: 1.05, t: .36, follow: .95, rough: 1, n: 35 },
  };
  const RHO = [0, .36, .64, .85, 1];       // the rings of points, closer together toward the edge, where the thickness changes fastest

  function build(o, film) {
    const K = KIND[o.form === 'ledge' && o.layers < 2 ? 'thin' : o.form || ''], NA = K.n, NR = RHO.length - 1, n = 1 + NR * NA, W = o.r * K.w, H = o.r * K.h, seed = o.s * 13.7 + o.y * 5.1 + (o.side & 1 ? 91 : 0) + (o.side > 1 ? 47 : 0);
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 4), uv = new Float32Array(n * 2), idx = [], inv = o.quat.clone().invert(), deep = (s, y) => on.depthAt(o.side, s, y);
    const g0 = on.gumAt(o.side, o.s), down = o.form ? 0 : Math.max(0, o.y - g0 - H * .8), reach = o.form === 'wedge' ? .9 : .6, thick = film ? .10 : 1;
    let dip = g0; for (let d = -3; d <= 3; d += .5) dip = Math.min(dip, on.gumAt(o.side, o.s + d));                                  // where the gum is lowest nearby: how far it stands above that tells us we are at the point of gum between two teeth
    for (let k = 0; k < n; k++) {
      const ring = k ? 1 + ((k - 1) / NA | 0) : 0, a = k ? ((k - 1) % NA) / NA * Math.PI * 2 : 0, rho = RHO[ring], ca = Math.cos(a), sa = Math.sin(a);
      const edge = 1 + K.rough * (.36 * (noise(ca * 1.4 + seed, sa * 1.4 + 7) - .5) + .24 * (noise(ca * 2.9 + seed, sa * 2.9 + 31) - .5));   // lazy lobes and small bites, never a circle
      const s = o.s + ca * rho * edge * W, gum = on.gumAt(o.side, s); let y = o.y + sa * rho * edge * H + (gum - g0) * K.follow;
      if (sa < 0) y += sa * rho * down; const tip = sm(.5, 1.5, gum - dip); y = Math.max(y, gum + .03 + .3 * tip);                                                                     // it ends at the gum: there it stands against it, it does not lie on it
      y = Math.min(y, on.topAt(o.side, s) - .25);
      const grain = noise(s * 1.15 + seed, y * 1.15), fine = noise(s * 2.2, y * 2.2 + seed), body = Math.pow(1 - rho * rho, .7);
      const lift = rho >= 1 ? -.03 : (film ? .12 : .06) + thick * K.t * o.r * body * (.58 + .55 * grain + .2 * fine);
      // how far the surface beside this spot stands out further than here: in a slit between two teeth that is a lot, and the piece bridges it
      const fill = rho < 1 ? clamp((deep(s - reach, y) + deep(s + reach, y) - 2 * deep(s, y)) * .36, 0, 1.2) : 0;
      const p = on.onSurface(o.side, s, y, lift + fill).sub(o.home).applyQuaternion(inv);
      pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z; uv[k * 2] = s / 5.5; uv[k * 2 + 1] = y / 5.5;
      // thick places are denser and deeper in colour, thin places paler. The fourth number is how closed the cover is: 1 in the middle, 0 at the edge.
      const near = 1 - sm(.1, 2.4, y - gum), crust = o.form === 'ledge' && !film ? (o.layers < 2 ? .55 : 1) : o.form === 'wedge' && !film ? .35 : 0;
      col[k * 4] = crust * clamp(body * (.6 + .6 * grain), 0, 1); col[k * 4 + 1] = near; col[k * 4 + 2] = fine; col[k * 4 + 3] = rho >= 1 ? 0 : clamp(1 - Math.pow(rho, 1.5), 0, 1) * (1 - (o.form === 'wedge' ? .5 : .95) * sm(.25, .8, fill)) * (1 - (o.form ? .45 : .85) * tip * (1 - sm(.3, 1.3, y - gum))) * sm(.3, 1.5, on.topAt(o.side, s) - y);
    }
    const inward = o.side & 1;   // the arch runs the other way round when it is seen from the tongue side, so the faces turn with it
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
    m.map = grainMap(); m.vertexColors = true; m.transparent = true; m.depthWrite = false; // no depth writing: the faded edge must not cut a hole into what lies behind it
    m.polygonOffset = true; m.polygonOffsetFactor = 0; m.polygonOffsetUnits = -4;                                            // a fixed amount only: one that grows with the slope lets pieces behind a tooth peek through it
    // worked out for every dot of the picture: a pale wash with denser clumps in it, most of it near the gum, and the hard crust on top of that
    m.blending = T.MultiplyBlending; m.side = T.FrontSide;                                                                  // it darkens the tooth like a dye, so the shine and the shadow of the enamel stay visible through it
    const c = m.color; m.userData.dye = { value: new T.Vector3(-Math.log(c.r), -Math.log(c.g), -Math.log(c.b)) };            // the material's colour is the tint one layer gives the tooth; this is how much red, green and blue that layer swallows
    m.onBeforeCompile = sh => { sh.uniforms.swallow = m.userData.dye; sh.fragmentShader = 'uniform vec3 swallow;\n' + sh.fragmentShader.replace('#include <color_fragment>', '').replace('#include <dithering_fragment>', `
      float big = texture2D( map, vUv * .55 + .17 ).a, mid = texture2D( map, vUv * 1.5 ).a, tiny = texture2D( map, vUv * 4.3 + .31 ).a, thick = vColor.r;
      float mottle = clamp( ( big * .58 + mid * .32 + tiny * .10 - .5 ) * 2.1 + .5, 0., 1. );
      float wash = smoothstep( .0, .75, vColor.a ), clump = smoothstep( .08, .95, vColor.a * 1.35 - .62 * mottle + .22 * vColor.g * vColor.a );
      float cover = wash;
      float amount = .20 * wash + .62 * clump * ( .8 + .4 * ( 1. - tiny ) ) + .34 * vColor.g * vColor.g * wash + 1.25 * thick * ( .75 + .5 * ( 1. - mid ) );
      #ifndef TONE_MAPPING
      amount *= 1.45;
      #endif
      float relief = dot( normal - normalize( vNormal ), vec3( .25, .85, .4 ) );
      gl_FragColor = vec4( exp( - swallow * amount - vec3( .07, .13, .16 ) * thick * cover * ( .5 + ( 1. - mid ) ) ) * clamp( 1. + relief * .85 * ( .3 + thick ) * cover, .74, 1. ), 1. );`); };
    m.customProgramCacheKey = () => 'plaque'; m.needsUpdate = true; return m;
  }
  // Tartar is a dry crust that lies on the tooth, with a broken edge you could hook a nail under. So it has a solid colour of its own here, pale and chalky on top,
  // browner in the pits and down at the gum, and the light is worked out on its bumps and along its edge. Around it a thin film thins out over the tooth.
  function crust(m) {
    m.map = grainMap(); m.vertexColors = true; m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = 0; m.polygonOffsetUnits = -4; m.side = T.FrontSide;
    m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader
      .replace('#include <bumpmap_pars_fragment>', `#include <bumpmap_pars_fragment>
      // how high the crust stands at a spot: the broken edge first, then lumps, then grit. x is the height, y how closed it is, z the pits
      vec3 crustAt( vec2 uv, vec4 c ) { // every layer of the grain is turned another way and pushed about by the one before it. Laid straight on top of each other their edges lined up, and a piece could come out square like a sticker
        float big = texture2D( map, mat2( .83, .56, -.56, .83 ) * uv * .8 + .17 ).a, mid = texture2D( map, mat2( .26, .97, -.97, .26 ) * uv * 2.1 + .22 * big ).a, tiny = texture2D( map, mat2( .6, -.8, .8, .6 ) * uv * 6.3 + .2 * mid ).a;
        float m = big * .5 + mid * .34 + tiny * .16, shut = smoothstep( .25, .39, c.a * 1.2 - .8 * ( m - .5 ) + .16 * c.g * c.a + .3 * c.r );
        return vec3( shut * ( .42 + .5 * big + .42 * mid + .2 * tiny ), shut, m ); }`)
      .replace('#include <map_fragment>', '').replace('#include <color_fragment>', `vec3 crustHere = crustAt( vUv, vColor );
      float film = .34 * smoothstep( .02, .6, vColor.a ), age = clamp( .25 + .45 * vColor.g + .5 * vColor.r, 0., 1. );
      vec3 chalk = mix( diffuseColor.rgb, vec3( .74, .53, .34 ), .5 * smoothstep( .45, .7, crustHere.z ) ), pit = diffuseColor.rgb * vec3( .52, .40, .27 );
      diffuseColor.rgb = mix( chalk, pit, clamp( age * ( 1.15 - 1.5 * crustHere.z ) + .10 * vColor.g, 0., .85 ) );
      diffuseColor.a = max( film, crustHere.y * .97 );`)
      .replace('#include <normal_fragment_maps>', `{ vec2 ux = dFdx( vUv ), uy = dFdy( vUv ); vec4 cx = dFdx( vColor ), cy = dFdy( vColor );
        normal = perturbNormalArb( - vViewPosition, normal, vec2( crustAt( vUv + ux, vColor + cx ).x - crustHere.x, crustAt( vUv + uy, vColor + cy ).x - crustHere.x ) * .30, faceDirection ); }`); };
    m.customProgramCacheKey = () => 'crust'; m.needsUpdate = true; return m;
  }
  // ---- one big piece across several teeth, for the visit with the big one. It is made in parts that fit together without a seam: [from, to] is the part, ends are the two ends of
  // the whole. Where a part was broken off it has a ragged wall; at the two real ends it thins out. thickAt says how far it stands off the tooth there, and where it stops.
  // between two teeth the gum stands up in a point and the edge dips. The big piece does neither: it runs straight across, over the point of gum
  const footAt = (side, s) => { const g = on.gumAt(side, s); let low = g; for (let d = -2.4; d <= 2.4; d += .8) low = Math.min(low, on.gumAt(side, s + d)); return g - .62 * (g - low); }, roofAt = (side, s) => { let t = 0; for (let d = -3; d <= 3; d += 1) t = Math.max(t, on.topAt(side, s + d)); return t; };
  function thickAt(o, s, y) { const gum = footAt(o.side, s), e = Math.sqrt(clamp(Math.min(s - o.ends[0], o.ends[1] - s) / 2.1, 0, 1)), top = Math.min(roofAt(o.side, s) - 2.3, gum + .3 + e * (3.3 + 1.5 * noise(s * .42, 3) + .9 * noise(s * 1.3, 9))), v = clamp((y - gum) / (top - gum), 0, 1);
    const b = v < .32 ? .7 + .3 * sm(0, .32, v) : Math.sqrt(Math.max(0, 1 - ((v - .32) / .68) ** 2)), fill = clamp((on.depthAt(o.side, s - 1, y) + on.depthAt(o.side, s + 1, y) - 2 * on.depthAt(o.side, s, y)) * .5, 0, 2.2) * Math.sqrt(b) * e;
    return { top, v, e, b, lift: -.03 + 1.45 * e * b * (.66 + .5 * noise(s * .9, y * .9) + .16 * noise(s * 2.6, y * 2.6)) + fill }; }
  const jag = (at, y) => .95 * (noise(y * 1.1 + at * 7, at) - .5) + .5 * (noise(y * 3.1 + at * 3, 5) - .5);
  function slab(o) { const NI = Math.max(6, Math.round((o.to - o.from) / .42)), NJ = 11, wallL = o.from > o.ends[0] + .01, wallR = o.to < o.ends[1] - .01, cols = []; if (wallL) cols.push([0, 1]); for (let i = 0; i <= NI; i++) cols.push([i / NI, 0]); if (wallR) cols.push([1, 1]);
    const pos = [], col = [], uv = [], idx = [], inv = o.quat.clone().invert();
    for (const [u, wall] of cols) for (let j = 0; j <= NJ; j++) { let s = o.from + (o.to - o.from) * u; const q = Math.max(0, (j - 1) / (NJ - 1)), gum0 = footAt(o.side, s), y0 = gum0 + .04 + q * (thickAt(o, s, gum0).top - gum0); if (wallL) s += jag(o.from, y0) * clamp(1 - (s - o.from) / 1.6, 0, 1); if (wallR) s += jag(o.to, y0) * clamp(1 - (o.to - s) / 1.6, 0, 1);
      const gum = footAt(o.side, s), y = gum + .04 + q * (thickAt(o, s, gum).top - gum), K = thickAt(o, s, y), low = wall || j === 0, p = on.onSurface(o.side, s, y, low ? -.03 : K.lift).sub(o.home).applyQuaternion(inv), g1 = noise(s * 1.15, y * 1.15);
      pos.push(p.x, p.y, p.z); uv.push((s + (low ? K.lift : 0)) / 5.5, y / 5.5); col.push(clamp(.35 + K.b * (.45 + .5 * g1), 0, 1), 1 - sm(.1, 2.4, y - gum), noise(s * 2.2, y * 2.2), (wall ? 1 : sm(.05, .45, K.e)) * (1 - .92 * sm(.86, 1, q))); }
    const n = NJ + 1; for (let i = 0; i < cols.length - 1; i++) for (let j = 0; j < NJ; j++) { const a = i * n + j; idx.push(a, a + n, a + n + 1, a, a + n + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 4)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    let z = 0; const N = g.attributes.normal; for (let k = 0; k < N.count; k++) z += N.getZ(k); if (z < 0) { for (let k = 0; k < idx.length; k += 3) { const q = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = q; } g.setIndex(idx); g.computeVertexNormals(); }
    // the ragged walls inside must not shade the outside, or you would see beforehand where it is going to break
    const same = (to, of) => { for (let j = 0; j < n; j++) N2.setXYZ(to * n + j, N2.getX(of * n + j), N2.getY(of * n + j), N2.getZ(of * n + j)); }, N2 = g.attributes.normal; if (wallL) same(1, 2); if (wallR) same(cols.length - 2, cols.length - 3); return g; }
  // a crack in it: a thin dark line along [s, y] points that lies on the crust. It is drawn from its start, so it can run on while you pull
  function crack(o, pts) { const pos = [], idx = [], inv = o.quat.clone().invert(), fine = []; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 7; k++) { const f = k / 7, s = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f; fine.push([s + .5 * (noise(y * 2.3 + i, s * 1.7) - .5), y + .5 * (noise(s * 2.1, y * 1.9 + i) - .5)]); }
    fine.forEach(([s, y], i) => { const a = fine[Math.max(0, i - 1)], b = fine[Math.min(fine.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = .11 * (1 - .75 * i / fine.length) + .02, nx = -(b[1] - a[1]) / l * w, ny = (b[0] - a[0]) / l * w; for (const k of [-1, 1]) { const p = on.onSurface(o.side, s + k * nx, y + k * ny, thickAt(o, s, y).lift + .05).sub(o.home).applyQuaternion(inv); pos.push(p.x, p.y, p.z); } if (i) { const c = i * 2; idx.push(c - 2, c - 1, c, c - 1, c + 1, c); } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; }
  return { slab, crack, shape: o => build(o, false), film: o => build(o, true), soft, crust };
};
