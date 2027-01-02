// Mirror Hand: one full cleaning of one patient.
// Why it exists: the first playable showed one step, scraping in the mirror. That is a feature, not a game.
// This is the whole visit: a lower jaw with six places to check, three tools, and one clock.
// What you do: the tartar shows from the start, in its real beige and brown, and you can turn the mouth to see where it is. Tap a place to lean in.
// Check first, as in a real cleaning: sweep the probe along the gum from one end to the other. Then take the scaler, get under each piece and pull it off without touching the gum. Polish off the stain it leaves.
// About one piece in four sits at the gum edge where you can't see it. Only the probe finds those.
// Scraping leaves crumbs on the teeth and dirt on the mirror; the spray washes both away.
// Then the same patient comes back six months later. What you left on has grown, and the gum next to it is swollen and sore.
// The outside of the teeth you see directly and the tip follows your finger. The inside you only see in the mirror,
// and there away and toward are swapped. When you think the mouth is clean, or the clock runs out, you see what you missed.
// A patient comes three times. After visits one and two you give one piece of advice; the patient file after visit three shows what it did.
// Around that: a start screen, a first visit with no clock that shows each move once, patients who from the fourth on each change one rule,
// and a record of the mouths you got healthy, which is what you play the next patient for.
// The teeth, gum, base and tools are built in Blender by model/build.py, which also measures the surface the tip follows (model/surface.js).
(async () => {
'use strict';
const T = THREE, $ = id => document.getElementById(id), V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// The numbers that decide how it feels. Change these first when tuning.
const TUNE = {
  // Leaving a group of teeth has to be meant. All four are pixels of thumb in one single swipe, and a swipe that did any work never leaves (see maySwipe)
  over: 150,      // how far you push on past the biting edge until the tool goes over the teeth
  along: 80,      // how far you push on past the last tooth until the tool goes on to the next group, in a swipe that began near that tooth (endNear, in millimetres)
  endNear: 8,
  flick: 92,      // how long a quick flick straight up the tooth is at least
  swap: 1.2,      // seconds it takes to put one tool down and pick up another
  chair: 300,     // seconds on the chair clock for the whole mouth
  deep: .25,      // how much of the tartar hides at the gum edge, where only the probe finds it
  follow: .65,    // the tip moves this much on screen for each bit of finger movement
  reach: .8,      // how near the probe has to pass to find a piece (on top of the piece's size)
  under: .05,     // how far below a piece's middle the scaler must be to get under it (times its size)
  pull: 1.4,      // how far you pull to take a piece off (times its size)
  gumDip: .35,    // how far the tip can sink into the gum before it stops
  press: 1,       // how far you have to push the scaler on into the gum, after it has come to rest on it, before that counts as a touch. The push eases off again by itself in about a second, so small shakes of a resting thumb never add up
  rub: 1.8,       // how far the polisher has to travel over a stain to clear it: one pass does it
  nickCost: 3,    // points of Clean lost for each touch of the gum
  fogPer: .09,    // how much dirtier the mirror gets with each piece you scrape off in front of it
  more: 30,       // seconds added to the clock for each of those worse mouths
  worse: .15,     // how much more tartar each next patient has than the first, up to the fourth patient
  weak: 9,        // pieces that grow back at this mouth's weak spot by the second visit, unless your advice pointed there
  keep: 6,        // where your advice points, only every sixth new piece still grows. Counted, not rolled, so there is no luck in it
  back: .2,       // how much new tartar has grown six months later, as a share of the first visit
  fill: .052,     // how fast the water rises while you spray: the back of the mouth is full after about twenty seconds of it
  drool: .0011,   // and by itself, because a mouth held open makes saliva all the time
  enough: .45,   // this much water, and the suction comes in by itself
  draw: .26,      // how fast it takes the water away
  less: .55,      // how much tartar there is, against the first versions. With forty pieces in every mouth the scraping took over and the looking and deciding got lost
};

// ---- the arch the teeth sit on: a quarter ellipse each side, then straight back. Lengths are roughly millimetres.
const bow = (RX, RZ) => { const tab = [{ u: 0, s: 0 }]; let s = 0, px = 0, pz = RZ; for (let i = 1; i <= 400; i++) { const u = i / 400 * Math.PI / 2, x = RX * Math.sin(u), z = RZ * Math.cos(u); s += Math.hypot(x - px, z - pz); tab.push({ u, s }); px = x; pz = z; } return { RX, RZ, tab, ARC: tab[400].s }; };
const BOWS = [bow(25, 36), window.JAW_UP ? bow(window.JAW_UP.rx, window.JAW_UP.rz) : null];   // the lower row, and the slightly wider upper row
function arch(sSigned, up) {  // a point on the arch, s millimetres along it from the middle, and the direction pointing out of the mouth. up: 1 for the upper teeth
  const { RX, RZ, tab, ARC } = BOWS[up || 0], s = Math.abs(sSigned), sg = sSigned < 0 ? -1 : 1; let x, z, nx, nz;
  if (s <= ARC) { let i = 1; while (tab[i].s < s) i++; const a = tab[i - 1], b = tab[i], u = a.u + (b.u - a.u) * (s - a.s) / (b.s - a.s); x = RX * Math.sin(u); z = RZ * Math.cos(u); const gx = x / (RX * RX), gz = z / (RZ * RZ), l = Math.hypot(gx, gz); nx = gx / l; nz = gz / l; }
  else { x = RX; z = -(s - ARC); nx = 1; nz = 0; }
  return { x: sg * x, z, nx: sg * nx, nz };
}
const sink = (v, g) => { if (inChair) v.z -= g; else v.y -= g; };   // somebody who lies down: loose bits fall towards the throat
const sm = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- renderer, light, room
const stage = $('stage'), canvas = $('view');
const r = new T.WebGLRenderer({ canvas, antialias: true, stencil: false, powerPreference: 'high-performance' });
r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = .8; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;   // draw() asks for the shadows once per picture. By itself three.js works them out again for the mirror, for the wall and for the patient
// A window is wide, so a shadow is sharp where a thing touches and gets softer the further away it is. This works that out for every dot: first it looks whether
// anything is in the way at all (most of the picture is done after that), then how far away it is, and it blurs by that much. It reads the shadow picture less often than three.js does by itself.
{ const k = 'shadowmap_pars_fragment', was = T.ShaderChunk[k], mark = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'; if (was.split(mark).length === 2) T.ShaderChunk[k] = was.replace(mark, '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )\n shadow = windowShadow( shadowMap, shadowCoord.xyz, shadowRadius, 1.0 / shadowMapSize.x );\n #elif defined( NOT_USED )').replace('float getShadow(', `
  float windowShadow( sampler2D map, vec3 p, float size, float texel ) {
    const float FAR = .05, LEAN = .22; float turn = .9 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ); vec2 a = vec2( cos( turn ), sin( turn ) ); mat2 next = mat2( -.7374, .6755, -.6755, -.7374 );
    float d = unpackRGBAToDepth( texture2D( map, p.xy ) ), sum = 0., n = 0.; if ( d < p.z ) { sum = d; n = 1.; }
    for ( int i = 0; i < 6; i ++ ) { float k = sqrt( ( float( i ) + .6 ) / 6. ); d = unpackRGBAToDepth( texture2D( map, p.xy + a * k * size * FAR ) ); if ( d < p.z - k * FAR * LEAN ) { sum += d; n += 1.; } a = next * a; }
    if ( n < .5 ) return 1.;
    float w = clamp( size * ( p.z - sum / n ), texel * 2., size * FAR ), lit = 0.;
    for ( int i = 0; i < 16; i ++ ) { float k = sqrt( ( float( i ) + .5 ) / 16. ) * w; lit += step( p.z - k / size * LEAN, unpackRGBAToDepth( texture2D( map, p.xy + a * k ) ) ); a = next * a; }
    return lit / 16.;
  }
  float getShadow(`); }
const GROUND = 0x8fb4b1, GLASS = 0xc4c8be; r.setClearColor(GROUND);  // daylight on one calm colour, like a product photo: the white teeth are the brightest thing in the picture
const WINDOW = .2 * Math.PI, scene = new T.Scene();   // where the window is, turned to the left from straight ahead (see ROOM)
{ // what the wet teeth and the steel reflect: a bright lamp overhead, a tall window to the left, a warm strip to the right, and dark shapes between them.
  // Bright next to dark is what makes steel look like steel and enamel look wet.
  const env = new T.Scene(); env.background = new T.Color(0x3a4243);
  const panel = (w, h, col, x, y, z, rx, ry) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: col, side: T.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); env.add(m); };
  const hot = new T.Color(.95, .97, 1), warm = new T.Color(.95, .84, .70), dark = 0x1f2829;
  panel(200, 130, hot, 0, 160, 30, Math.PI / 2, 0); 
  // the window: six panes with bars between them, where it stands in the room. You find it again in the wet teeth and in the steel
  { const a = WINDOW, far = 210, pane = new T.Color(5.2, 5.4, 5.6), px = -Math.sin(a), pz = -Math.cos(a), tx = pz, tz = -px; for (let i = -1; i <= 1; i++) for (let j = 0; j < 2; j++) panel(52, 76, pane, px * far + tx * i * 60, 62 + j * 86, pz * far + tz * i * 60, 0, a); } panel(40, 200, warm, 200, 60, -60, 0, Math.PI / 2);
  panel(300, 120, dark, 0, 20, -220, 0, 0); panel(90, 260, dark, -200, 60, -110, 0, Math.PI / 2); panel(110, 260, dark, 200, 60, 90, 0, Math.PI / 2); panel(260, 110, dark, 0, 30, 230, 0, 0);
  // behind you: a pale wall with a lit doorway in it, and the round lamp over the chair. Flat steel that faces you has something to shine with
  panel(150, 90, new T.Color(.42, .41, .39), 60, 120, 228, 0, 0); panel(46, 120, new T.Color(2.2, 2.1, 1.9), -62, 78, 226, 0, 0); { const lamp = new T.Mesh(new T.CircleGeometry(30, 32), new T.MeshBasicMaterial({ color: new T.Color(6, 5.9, 5.6), side: T.DoubleSide })); lamp.position.set(46, 176, 120); lamp.lookAt(0, 0, 0); env.add(lamp); }
  scene.environment = new T.PMREMGenerator(r).fromScene(env, .03).texture;
}
// what the steel reflects while the patient lies under it: a dim ceiling with two long lights, the lamp, the window to the left, you as a dark shape, and the warm face below. A round handle folds all that into bright and dark bands along its length, and that is how the eye knows metal
const overChair = (() => { const env = new T.Scene(); env.background = new T.Color(.24, .25, .255); const put = (w, h, c, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(...c), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  put(26, 330, [5.2, 5.3, 5.4], -62, 190, 20); put(26, 330, [3.4, 3.45, 3.5], 84, 190, 20); put(64, 44, [7, 6.8, 6.3], 20, 150, -95); put(90, 130, [3.6, 3.9, 4.2], -210, 90, -40); put(120, 150, [.05, .05, .055], 10, 120, 150); put(420, 420, [.42, .27, .23], 0, -160, 0); put(120, 200, [.5, .5, .48], 220, 60, 40);
  return new T.PMREMGenerator(r).fromScene(env, .012).texture; })();
// A handle that points straight at you mirrors only what lies behind it, so it would turn into a flat grey stick. The lamp beside your head gives it its bands then: a narrow bright one, a wide soft one, and a dark side
const CHAIR = { value: 0 }; let METAL = null;
function steelIn(on) { if (!METAL) { METAL = new Set(); scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial && m.metalness > .5) METAL.add(m); });
    for (const m of METAL) { const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); sh.uniforms.chairOn = CHAIR; sh.fragmentShader = 'uniform float chairOn;\n' + sh.fragmentShader.replace('#include <output_fragment>', '{ float side = dot( normal, normalize( vec3( -.62, .70, .35 ) ) ), low = dot( normal, normalize( vec3( .80, -.45, .40 ) ) ); outgoingLight *= mix( 1., .62 + .55 * smoothstep( -.5, .8, side ), chairOn ); outgoingLight += chairOn * metalnessFactor * vec3( 1., .985, .95 ) * ( .85 * pow( max( side, 0. ), 26. ) + .13 * pow( max( side, 0. ), 3. ) + .20 * pow( max( low, 0. ), 14. ) ); }\n#include <output_fragment>'); }; m.customProgramCacheKey = () => key + 'bands'; m.needsUpdate = true; } }
  CHAIR.value = +on; for (const m of METAL) m.envMap = on ? overChair : null; }
const sky = new T.HemisphereLight(0xf4f8ff, 0x8fa39d, .16); scene.add(sky);   // daylight from everywhere, and a little of the table's colour from below
const sun = new T.DirectionalLight(0xfff3e0, 1.85); sun.castShadow = true;  // the light from the window. It comes from the side on which you see the window, but always from a little in front, so you never work in the dark
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 420 }); sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0003; sun.shadow.normalBias = .2;
const fill = new T.PointLight(0xe4ecff, .22, 4000, 1);  // light from behind, for the back of the teeth. The mirror throws some more there, as a real one does
scene.add(sun, sun.target, fill);
const floor = new T.Mesh(new T.PlaneGeometry(3000, 3000), new T.ShadowMaterial({ color: 0x12302f, opacity: .42 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -15.3; floor.receiveShadow = true; scene.add(floor);
{ // where the model touches the tray no light gets in: a soft dark edge right under it, so it stands there and does not float
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), k = 256 / 120; x.translate(128, 128); x.scale(k, k); x.translate(0, -14);
  for (let i = 14; i >= 0; i--) { x.fillStyle = 'rgba(18,48,47,' + (.018 + .0045 * (14 - i)).toFixed(4) + ')'; const g = i * .8; x.beginPath(); x.moveTo(-25 - g, -17 - g * .9); x.lineTo(25 + g, -17 - g * .9); x.quadraticCurveTo(38 + g, -12, 37.5 + g, 14); x.bezierCurveTo(37 + g, 41 + g, 18, 49 + g, 0, 49 + g); x.bezierCurveTo(-18, 49 + g, -37 - g, 41 + g, -37.5 - g, 14); x.quadraticCurveTo(-38 - g, -12, -25 - g, -17 - g * .9); x.fill(); }
  const m = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.set(0, -13.96, 14); m.renderOrder = 1; m.name = 'contact'; scene.add(m); }

// the backdrop: one colour, a little lighter where the table meets the wall, as on a photographer's paper roll
const room = (() => { const c = document.createElement('canvas'); c.width = 16; c.height = 512; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#6f9c9a'); g.addColorStop(.42, '#8fb4b1'); g.addColorStop(.56, '#a9c8c4'); g.addColorStop(.7, '#8fb4b1'); g.addColorStop(1, '#6f9c9a'); x.fillStyle = g; x.fillRect(0, 0, 16, 512);
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; const m = new T.Mesh(new T.SphereGeometry(1300, 48, 24), new T.MeshBasicMaterial({ map: t, side: T.BackSide, depthWrite: false, toneMapped: false })); m.renderOrder = -3; scene.add(m); return m; })();

// Two looks for the same model. The usual one is a teaching model: ivory teeth, a soft rose gum, a plaster base.
// Add ?plaster to the address and everything is plaster, as in the first version.
// Fine surface detail is painted, not modelled: a picture of heights that the light reads as dimples and ridges. It costs a phone almost nothing.
const relief = (w, h, at) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h); for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) { im.data[k] = im.data[k + 1] = im.data[k + 2] = 255 * clamp(at(i / w, j / h), 0, 1); im.data[k + 3] = 255; } x.putImageData(im, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; };
const rnd2 = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
// every surface asks for the same few hundred random values millions of times, so each grid of them is worked out once and then only looked up
const nets = new Map(), net = (n, m) => { const key = n * 1000 + m; let t = nets.get(key); if (!t) { t = new Float64Array(n * m); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) t[j * n + i] = rnd2(i, j); nets.set(key, t); } return t; };
const noise3 = (u, v, n, m) => { const t = net(n, m), x = u * n, y = v * m, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, i0 = ((i % n) + n) % n, j0 = ((j % m) + m) % m, i1 = i0 + 1 === n ? 0 : i0 + 1, a = j0 * n, b = (j0 + 1 === m ? 0 : j0 + 1) * n, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), p = t[a + i0], q = t[a + i1], c = t[b + i0], d = t[b + i1]; return (p + (q - p) * sx) * (1 - sy) + (c + (d - c) * sx) * sy; };   // soft noise, n bumps one way and m the other
const noise2 = (u, v, n) => noise3(u, v, n, n);
// the gum: small dimples, like orange peel, on the firm band below the rim. The rim itself and the soft gum low down stay smooth.
const DIPS = new Float64Array(32 * 24 * 3); for (let j = -1; j < 23; j++) for (let i = 0; i < 32; i++) { const k = ((j + 1) * 32 + i) * 3; DIPS[k] = (rnd2(i, j) - .5) * .7; DIPS[k + 1] = (rnd2(i + 40, j) - .5) * .7; DIPS[k + 2] = (.3 + .16 * rnd2(i, j + 9)) ** 2; }   // the dimples of the gum: where each one sits and how wide it is
const gumRelief = relief(512, 512, (u, v) => { const a = v < .5 ? v : 1 - v, band = sm(.08, .19, a) * (1 - sm(.25, .335, a)), x = u * 16 / .5, y = a * 21 / .5; let h = 1;
  if (band > 0) for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const ci = Math.floor(x) + di, cj = Math.floor(y) + dj, wi = ((ci % 32) + 32) % 32, k = ((cj + 1) * 32 + wi) * 3, dx = x - ci - .5 - DIPS[k], dy = y - cj - .5 - DIPS[k + 1], d2 = (dx * dx + dy * dy) / DIPS[k + 2]; if (d2 < 1) h = Math.min(h, 1 - (1 - d2) * .8); }
  const patch = sm(.3, .62, noise2(u, v, 9)); return .62 + (h - 1) * .42 * band * (.35 + .65 * patch) + .34 * (noise2(u, v, 6) - .5) + .12 * (noise2(u, v, 21) - .5) * (1 - .5 * band); }), gumWet = relief(256, 256, (u, v) => .55 + .45 * sm(.25, .75, .6 * noise2(u, v, 7) + .4 * noise2(u, v, 19)));   // gumWet: where the film of saliva is thin, the shine breaks up
// the grip: diamond knurling on four stretches, and a fine brushed finish everywhere else
const GRIP = [[9.3, 16.3], [17.1, 24.1], [24.9, 31.9], [32.7, 39.7]], gripRelief = relief(256, 1024, (u, v) => { const t = v * 83.2, x = u * 14, y = t / (12.06 / 14), tri = q => Math.abs((q - Math.floor(q)) * 2 - 1); let k = 0; for (const [a, b] of GRIP) k = Math.max(k, sm(a, a + .25, t) * (1 - sm(b - .25, b, t)));
  return k * (1 - Math.max(tri(x + y), tri(x - y))) * .9 + (1 - k) * (.45 + .1 * rnd2(7, Math.floor(v * 1024))); });
const CAST = new URLSearchParams(location.search).has('plaster');
const plaster = new T.MeshStandardMaterial({ color: 0xf1ede4, roughness: .95, metalness: 0, envMapIntensity: .22, vertexColors: true });
const enamel = CAST ? plaster : new T.MeshPhysicalMaterial({ color: 0xe9cba3, roughness: .14, metalness: 0, ior: 1.62, clearcoat: .9, clearcoatRoughness: .09, envMapIntensity: .7, vertexColors: true, sheen: .35, sheenRoughness: .55, sheenColor: new T.Color(0xffe9d2) });  // the sheen is the soft glow enamel has at its edges
const gumMat = CAST ? plaster : new T.MeshPhysicalMaterial({ color: 0xcb666d, roughness: .36, roughnessMap: gumWet, metalness: 0, ior: 1.5, envMapIntensity: .42, vertexColors: true, bumpMap: gumRelief, bumpScale: .15, clearcoat: .5, clearcoatRoughness: .2 });  // gum is wet: a thin clear coat over the dimples
const steel = new T.MeshStandardMaterial({ color: 0xc6c3bd, roughness: .2, metalness: 1, envMapIntensity: 1.5 });
const grip = new T.MeshStandardMaterial({ color: 0xbdbbb6, roughness: .3, metalness: 1, envMapIntensity: 1.4, bumpMap: gripRelief, bumpScale: .3 });
const markMat = new T.MeshStandardMaterial({ color: 0x1b1922, roughness: .5, metalness: .2, envMapIntensity: .5 });
// the table: a satin plastic top, as treatment tables have. It is never quite even: a fine orange peel, and wipe marks that only show where the window shines on it
const trayMat = new T.MeshStandardMaterial({ color: 0x5f8f8d, roughness: .5, metalness: 0, envMapIntensity: .42 });
const rubber = new T.MeshStandardMaterial({ color: 0x8fb8c9, roughness: .7, envMapIntensity: .4 });
// every tool has a ring of its own colour on the handle, the way practices mark their instruments
const RING = { probe: 0xf3f1ea, scaler: 0x6536d6, polisher: 0x4fa3b8, spray: 0x3d6fd6, suction: 0x2f8f86 }, ringMats = {}; for (const k in RING) ringMats[k] = new T.MeshStandardMaterial({ color: RING[k], roughness: .55, envMapIntensity: .5 });
// tartar is a rough, chalky crust: a height picture for the light to catch on, and darker specks in the colour
const crustRelief = relief(128, 128, (u, v) => .55 * noise2(u, v, 7) + .3 * noise2(u, v, 17) + .15 * noise2(u, v, 41)), crustTone = relief(64, 64, (u, v) => .72 + .28 * noise2(u, v, 11));
// The colour of a piece is the tint one layer of it gives the tooth below (plaque.js). Thicker means more layers, so the same beige goes to yellow-brown by itself.
const dye = new T.MeshStandardMaterial({ color: 0xd6a26c, roughness: 1, envMapIntensity: .3, map: crustTone, bumpMap: crustRelief, bumpScale: .22 });
const dyeDeep = new T.MeshStandardMaterial({ color: 0xbf8550, roughness: 1, envMapIntensity: .3, map: crustTone, bumpMap: crustRelief, bumpScale: .32 });   // thick, old tartar is darker
const dyeHot = new T.MeshStandardMaterial({ color: 0xb67a42, roughness: .7, envMapIntensity: .4, map: crustTone, bumpMap: crustRelief, bumpScale: .22 });
const bloodMat = new T.MeshPhysicalMaterial({ color: 0x8f1320, roughness: .14, metalness: 0, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: .9 }), beadGeo = new T.SphereGeometry(1, 14, 10);
const mistMat = new T.MeshBasicMaterial({ color: 0xd8ecff, transparent: true, opacity: .4, depthWrite: false, side: T.DoubleSide });
const stainMat = new T.MeshStandardMaterial({ color: 0xcdb39d, roughness: 1, envMapIntensity: .2 });   // a faint, greyish tea film, much paler than the yellow tartar: a first tester took an earlier stain for tartar and kept scraping it
const grit = new T.MeshStandardMaterial({ color: 0xb9905f, roughness: 1, envMapIntensity: .2, side: T.DoubleSide });   // crumbs, and a piece on its way out: broken tartar, solid
const add = (geo, mat, parent) => { const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; (parent || scene).add(m); return m; };
const tube = (pts, rad, seg) => new T.TubeGeometry(pts.length > 2 ? new T.CatmullRomCurve3(pts) : new T.LineCurve3(pts[0], pts[1]), seg || 40, rad, 12, false);

// enamel: very faint lines running around the tooth and a soft unevenness, so the light on it breaks a little instead of lying there like on a plastic button
const enamelRelief = relief(256, 256, (u, v) => .5 + .34 * (noise2(u, v, 3) - .5) + .42 * (noise3(u, v, 11, 2) - .5) + .16 * (noise3(u, v, 27, 3) - .5) + .06 * (noise3(u, v, 9, 31) - .5) + .012 * Math.sin(2 * Math.PI * (v * 22 + 1.6 * noise2(u, v, 4)))), enamelTone = relief(128, 128, (u, v) => .62 + .38 * noise2(u, v, 9));
const peel = relief(256, 256, (u, v) => .5 * noise2(u, v, 29) + .3 * noise2(u, v, 61) + .2 * noise2(u, v, 7)), wiped = relief(256, 256, (u, v) => .70 + .22 * noise2(u, v * .999, 5) + .12 * (noise2((u + .35 * v) % 1, v, 31) - .5) + .06 * noise2(u, v, 83)); peel.repeat.set(1, 1); Object.assign(trayMat, { bumpMap: peel, bumpScale: .05, roughnessMap: wiped });
if (!CAST) Object.assign(enamel, { bumpMap: enamelRelief, bumpScale: .10, roughnessMap: enamelTone, roughness: .22 });

// ---- the model: teeth, gum and plaster base. model/build.py makes them in Blender and saves them as model/jaw.glb.
const REAL = !CAST && !new URLSearchParams(location.search).has('model');
const picture = (name, flip) => new Promise(ok => { const t = new T.TextureLoader().load(name, () => ok(t), undefined, () => ok(null)); t.flipY = flip; t.anisotropy = 4; });   // the painted detail of skin and cloth (model/paint.py)
const model = name => new Promise((ok, no) => new T.GLTFLoader().load(name, ok, undefined, no)), wanted = { jaw: model('model/jaw.glb?v=5'), tongue: REAL ? model('model/tongue.glb?v=1') : null, chair: REAL && window.JAW_UP && !new URLSearchParams(location.search).has('tray') ? model('model/chair.glb?v=77') : null, paint: REAL && window.JAW_UP && !new URLSearchParams(location.search).has('tray') ? Promise.all([picture('model/face.jpg?v=10', true), picture('model/hair.jpg?v=6', true), picture('model/cloth.jpg?v=6', false)]) : null, room: REAL ? new Promise(ok => { const img = new Image(); img.onload = () => ok(img); img.onerror = () => ok(null); setTimeout(() => ok(null), 6000); img.src = 'model/practice.webp?v=26'; }) : null };   // all asked for at once, so the phone waits for the slowest one only
for (const k of ['tongue', 'chair']) if (wanted[k]) wanted[k].catch(() => {});
const MATS = { enamel, gum: gumMat, plaster, steel, rubber, ring: rubber, grip, mark: markMat, tray: trayMat }, made = {};
{ say('hint', 'Getting the chair ready\u2026');
  const file = await wanted.jaw.catch(e => { say('hint', 'The model of the mouth did not load. Check your connection and open the page again.'); throw e; });
  file.scene.traverse(o => { if (!o.isMesh) return; o.material = MATS[o.material.name] || plaster; o.castShadow = o.receiveShadow = true; });
  for (const o of file.scene.children.slice()) { made[o.name] = o; if (/^(tooth|gum|base|tray)/.test(o.name)) scene.add(o); } made.tray.castShadow = false;
  { const P = made.tray.geometry.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getX(i) / 44; uv[i * 2 + 1] = P.getZ(i) / 44; } made.tray.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2)); } }
// ---- the upper jaw and the tongue. model/mouth.py makes them and saves them as model/mouth.glb.
// It is kept friendly on purpose: two clean jaws in soft pink, as a teaching model with two jaws has, and a calm tongue. No cheeks, no lips, nothing dark.
// Add ?model to the address for the plaster model of the lower jaw alone, as the game looked before.
const bodyMat = new T.MeshPhysicalMaterial({ color: 0xeccfc8, roughness: .4, metalness: 0, envMapIntensity: .45, vertexColors: true });  // its two colours, pink body and white foot, are in the model
const tongueMat = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: .5, metalness: 0, clearcoat: .35, clearcoatRoughness: .35, envMapIntensity: .45, vertexColors: true, bumpMap: relief(128, 128, (u, v) => .5 + .6 * (noise2(u, v, 16) - .5) + .3 * (noise2(u, v, 37) - .5)), bumpScale: .05 });   // the tongue is softly uneven all over. With the dimples of the gum it had a rough patch with a hard edge
// Light goes a little way into gum and enamel before it comes back, so there is no hard line between the lit side and the dark side, and on gum that soft edge is red.
// This moves the light around the edge by that much for each colour. It costs a phone almost nothing.
const soften = (m, red, green, blue) => { if (!m.isMeshPhysicalMaterial) return; m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', T.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
  'vec3 wrapBy = vec3(' + [red, green, blue].map(v => v.toFixed(3)).join(',') + '); reflectedLight.directDiffuse += directLight.color * saturate( ( dot( geometry.normal, directLight.direction ) + wrapBy ) / ( 1.0 + wrapBy ) ) * BRDF_Lambert( material.diffuseColor );'));
  // the wet coat would mirror the dark wall right at the edge of a tooth and draw a speckled line there
  sh.fragmentShader = sh.fragmentShader.replace('float dotNVcc = saturate( dot( geometry.clearcoatNormal, geometry.viewDir ) );', 'float dotNVcc = max( .32, dot( geometry.clearcoatNormal, geometry.viewDir ) );'); }; m.customProgramCacheKey = () => 'soft' + red + green + blue; };
// when you work on the tongue side with the mirror you look down from above, and the upper jaw would be in the way: it fades out for that
const enamelUp = enamel.clone(), gumUp = gumMat.clone(), bodyUp = bodyMat.clone(); enamelUp.transparent = gumUp.transparent = bodyUp.transparent = true; let upShow = 0;
for (const m of [gumMat, gumUp, tongueMat]) soften(m, .5, .16, .14); for (const m of [bodyMat, bodyUp]) soften(m, .34, .2, .18); for (const m of [enamel, enamelUp]) soften(m, .22, .2, .17);
// the upper jaw turns around a hinge behind the back teeth, where a jaw really turns, so it can open further and come back
const upperJaw = new T.Group(), upInner = new T.Group(), soft = new T.Group(); upperJaw.position.set(0, 14, -52); upInner.position.set(0, -14, 52); upperJaw.add(upInner); scene.add(upperJaw, soft);
// ---- the room behind the table: a practice in daylight, out of focus. Nobody sits in it. We tried clay figures, and then photographs of people, and both looked fake;
// the mouth is what this game can show well. The picture turns with the camera, so the room stands still while you walk around the table. Past its edges it runs on
// mirrored, and one full turn is two pictures, so there is no seam.
const ROOM = REAL ? await (async () => {
  const img = await wanted.room; if (!img) return null;
  const tex = new T.Texture(img); tex.wrapS = tex.wrapT = T.MirroredRepeatWrapping; tex.minFilter = T.LinearMipmapLinearFilter; tex.needsUpdate = true; const u = { map: { value: tex }, box: { value: new T.Vector4() }, blur: { value: 0 }, lin: { value: 0 } }, d = new T.Vector3();
  const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 at; void main() { at = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0., 1. ); }',
    fragmentShader: 'uniform sampler2D map; uniform vec4 box; uniform float blur, lin; varying vec2 at; void main() { gl_FragColor = vec4( mix( pow( texture2D( map, box.xy + at * box.zw, blur ).rgb, vec3( .8 ) ), vec3( .90, .94, .93 ), .22 ), 1. ); if ( lin > .5 ) gl_FragColor.rgb = pow( gl_FragColor.rgb, vec3( 2.2 ) ); }' }));
  m.frustumCulled = false; const sc = new T.Scene(), eye = new T.Camera(); sc.add(m); let near = 0;
  return { scene: sc, eye, step(dt, close) { near += ((close ? 1 : 0) - near) * (1 - Math.exp(-dt * 5)); },
    fit(w, h, cam, glass) { u.lin.value = glass ? 1 : 0; cam.getWorldDirection(d); const turn = Math.atan2(-d.x, -d.z) / Math.PI, tilt = Math.asin(clamp(-d.y, -1, 1)) - .8, H = h * (.42 + .08 * near), s = Math.max(w * 1.02 / img.naturalWidth, H / img.naturalHeight), W = s * img.naturalWidth, G = s * img.naturalHeight;
      u.box.value.set(.03 - turn, 1 - h / G - tilt * .3, w / W, h / G); u.blur.value = 2.2 * near; } }; })() : null;
if (REAL) {
  const file = await (ROOM ? wanted.tongue : model('model/mouth.glb?v=8')).catch(e => { say('hint', 'The model of the mouth did not load. Check your connection and open the page again.'); throw e; });
  const M2 = { enamel: enamelUp, gum: gumUp, body: bodyUp, tongue: tongueMat };
  for (const o of file.scene.children.slice()) { if (!o.isMesh) continue; o.material = M2[o.material.name] || bodyMat; o.receiveShadow = true; o.castShadow = false; made[o.name] = o; (/^up_/.test(o.name) ? upInner : soft).add(o); }
  made.base.material = bodyMat;
} else { made.base.material = made.base.material.clone(); made.base.material.vertexColors = false; }  // in the plaster look the base is plaster all over
// ---- the patient in the chair (model/chair.py). On the start screen the lower jaw stands on the tray. Once a patient is called in they lie in the chair, and you sit on the
// stool behind them: the world stays as it is, with the ceiling up, and the mouth is laid down in it. Both jaws keep their own space, in which the teeth stand up and the
// arch lies flat, so everything that knows about teeth works the same for both. The upper one is the same kind of jaw, turned over and opened. If this file does not
// load, the game goes on with the lower jaw on the tray, as it was.
const SET = ROOM && wanted.chair ? await wanted.chair.catch(() => null) : null, STOOL = !!SET, lying = new T.Group(), jaws = [new T.Group(), new T.Group()], chairSet = []; let inChair = false;
const skull = new T.Group(), lining = []; scene.add(lying); lying.add(jaws[0], jaws[1], skull); lying.matrixAutoUpdate = jaws[1].matrixAutoUpdate = false;
for (const k in made) if (/^(tooth|gum|base)/.test(k)) jaws[0].add(made[k]); jaws[0].add(soft);
const LIE = new T.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1), STAND = new T.Matrix4();   // x to the patient's left becomes left for you behind them, the front of the mouth points at the ceiling, the nose at you
const PAINT = STOOL ? await wanted.paint : [], GREY = new T.DataTexture(new Uint8Array([128, 255, 255, 255]), 1, 1), NONE = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1), FLAT = new T.DataTexture(new Uint8Array([235, 0, 128, 255]), 1, 1); for (const t of [GREY, NONE, FLAT]) t.needsUpdate = true;
// linen: threads over and under each other, none as thick as the next. The stitches, hems and creases come from the picture on top
const linen = relief(512, 512, (u, v) => { const n = 30, x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), over = (i + j) % 2, a = Math.sin((x - i) * Math.PI), b = Math.sin((y - j) * Math.PI), wa = .55 + .45 * rnd2(i, 3), wb = .55 + .45 * rnd2(j, 8); return .12 + .8 * Math.max(a * wa * (over ? 1 : .62), b * wb * (over ? .62 : 1)); });
const cloth = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: .93, metalness: 0, envMapIntensity: .34, vertexColors: true, side: T.DoubleSide, sheen: .35, sheenRoughness: .6, sheenColor: new T.Color(0xd8d2c6), bumpMap: linen, bumpScale: .11 });
cloth.onBeforeCompile = sh => { sh.uniforms.seams = { value: PAINT[2] || FLAT }; sh.vertexShader = 'varying vec2 vWeave;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vWeave = position.xy / 17.;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <bumpmap_pars_fragment>', 'varying vec2 vWeave; uniform sampler2D seams;\n' + T.ShaderChunk.bumpmap_pars_fragment.replace(/vUv/g, 'vWeave').replace('return vec2( dBx, dBy );', 'float s0 = texture2D( seams, vUv ).b; return vec2( dBx, dBy ) + 1.5 * vec2( texture2D( seams, vUv + dFdx( vUv ) ).b - s0, texture2D( seams, vUv + dFdy( vUv ) ).b - s0 );'))
    .replace('#include <color_fragment>', '#include <color_fragment>\n { vec3 s = texture2D( seams, vUv ).rgb; diffuseColor.rgb *= pow( s.r / .92, 1.7 ) * ( .80 + .32 * texture2D( bumpMap, vWeave ).x ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .60, .55, .46 ), .8 * s.g ); }'); };
// the bib: thin paper, pressed into fine rows, and the padded rest under the head
const crimp = relief(512, 512, (u, v) => { const n = 16, y = v * n, j = Math.floor(y), x = u * 7 + (j % 2) * .5, i = Math.floor(x), fx = Math.abs(x - i - .5) * 2, fy = Math.abs(y - j - .5) * 2; return .5 + .42 * (1 - sm(.62, .98, fx)) * (1 - sm(.25, .95, fy)) * (.75 + .25 * rnd2(i % 7, j)) - .16 * sm(.7, 1, fy) + .10 * (noise2(u, v, 60) - .5); });
const paper = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: .86, metalness: 0, envMapIntensity: .36, vertexColors: true, side: T.DoubleSide, bumpMap: crimp, bumpScale: .20 }), hide = relief(256, 256, (u, v) => .5 + .5 * (noise2(u, v, 37) - .5) + .35 * (noise2(u, v, 71) - .5)), padMat = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: .46, metalness: 0, envMapIntensity: .34, vertexColors: true, side: T.DoubleSide, bumpMap: hide, bumpScale: .06 });
paper.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= .86 + .22 * texture2D( bumpMap, vUv ).x;'); };
// who it is: one face, but every patient has their own skin, hair and shirt. tone: how light or dark, red: how much blood shows, beard: stubble, lines: how deep the fine
// lines are, hair: its colour, shirt: its colour, tooth: the shade of the teeth, which gets warmer with age, tea and smoke. It costs nothing to draw, because only a few numbers change
const SKIN = { lip: { value: new T.Vector3(1, 1, 1) }, tone: { value: new T.Vector3(1, 1, 1) }, red: { value: 1 }, beard: { value: 0 }, lines: { value: .5 }, hair: { value: new T.Vector3(.16, .13, .12) } };
// The model is one head. Every patient gets their own nose, lips, chin and cheeks from it, worked out once when they are first called in and kept after that, so it costs nothing while you work.
// nose: width, height, tip up or down, a bump on the bridge, a lean to one side. lip: upper, lower. chin: how far it stands out, the dent in it. fold: how deep the line from the nose to the mouth is, 1 is a face of about sixty. All in millimetres, width and jaw as a part of the whole
// hair: strands cut out of a few curved layers, so the forehead ends somewhere and nobody looks bald
const [hairTone, hairCut] = (() => { const W = 512, H = 256, d = dice(77), two = [0, 1].map(k => { const c = document.createElement('canvas'); c.width = 1024; c.height = H; const x = c.getContext('2d'); x.scale(2, 1); x.lineCap = 'round'; x.fillStyle = k ? '#000' : '#a0a0a0'; x.fillRect(0, 0, W, H); return [c, x]; });      // colour and outline apart: in one picture the see-through parts are black, and every strand gets a dark rim
  for (let n = 0; n < 4200; n++) { const at = d() * W, from = 2 + Math.sqrt(d()) * 74, v = 120 + 70 * (.5 + .5 * Math.sin(at / W * 6.283 * 5)) * d() + 65 * d() ** 3 | 0, lean = (d() - .5) * 16, w = .5 + .7 * d(); two.forEach(([, x], k) => { x.strokeStyle = k ? '#fff' : `rgb(${v},${v},${v})`; x.lineWidth = w; for (const o of [-W, 0, W]) { if (at + o < -20 || at + o > W + 20) continue; x.beginPath(); x.moveTo(at + o, from); x.bezierCurveTo(at + o + lean * .2, H * .35, at + o + lean, H * .65, at + o + lean * 1.3, H + 4); x.stroke(); } }); }
  return two.map(([c], k) => { const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; if (!k) t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; }); })();
const hairMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .7, metalness: 0, envMapIntensity: .12, vertexColors: true, side: T.DoubleSide, alphaTest: .36, alphaToCoverage: true, map: hairTone, alphaMap: hairCut });
// ---- the closed mouth. Nobody lies there with their mouth open all the time. The lower jaw turns on its hinge, and the lips follow until they meet. Where every point of the face is then is
// worked out once, here; the graphics chip goes from one to the other. The line of the lips is the same as in model/chair.py (lip), the hinge as in model/mouth.py.
const HINGE = { y: 14, z: -52, open: 32 * Math.PI / 180 };
function closed(g, meet) { const P = g.attributes.position, n = P.count, out = new Float32Array(n * 3), N = 200, pw = (v, e) => Math.sign(v) * Math.abs(v) ** e, L = [], cs = Math.cos(HINGE.open), sn = Math.sin(HINGE.open);
  for (let i = 0; i < N; i++) { const a = i / N * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), x = 34 * pw(c, .93) + 2.6 * Math.exp(-((s / .16) ** 2)) * (c > 0 ? 1 : -1), p = (s > 0 ? 35 : 34) * pw(s, .97), z = 45 - p * .11 - (Math.abs(x) / 33) ** 2 * 17, u = Math.abs(x) / 36; const to = meet ? meet(x) : [x * .80, 61.5 + 2.4 * u ** 2 - .8 * Math.exp(-((x / 7) ** 2)), 46 - 17 * u ** 2]; L.push([x, 40 + p * .983, z, ...to, Math.abs(s), s > 0, s > 0 ? (1 - .24 * Math.exp(-((c / .08) ** 2)) + .20 * Math.exp(-(((Math.abs(c) - .2) / .11) ** 2))) ** -.55 : 1]); }
  // near the lips a point goes with its own bit of lip. Further out it goes with an average of them, or two neighbours follow different lips and the skin tears at the corners of the mouth
  for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let bd = 1e9, W = 0, mx = 0, my = 0, mz = 0, side = 0, low = 0, thick = 0; for (const q of L) { const d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + .2 * (q[2] - z) ** 2, v = 1 / (d + .5) ** 3, off = (y - q[1]) * (q[8] - 1); if (d < bd) bd = d; W += v; mx += v * (q[3] - q[0]); my += v * (q[4] - q[1]); mz += v * (q[5] - q[2]); side += v * q[6] ** 2; low += v * (q[7] ? 1 : 0) * q[6]; thick += v * off; }
    mx /= W; my /= W; mz /= W; side /= W; low /= W; thick /= W; const far = Math.sqrt(bd), k = sm(0, 54 - 22 * Math.sqrt(side) - 11 * low * Math.sqrt(side), far);
    const w = sm(66, 6, y) * sm(-84, -34, y), ry = y - HINGE.y, rz = z - HINGE.z, jy = HINGE.y + ry * cs + rz * sn, jz = HINGE.z + rz * cs - ry * sn, tuck = sm(42, 66, Math.abs(x)) * sm(-14, -38, y), f = [x * (1 - .05 * w) * (1 - .38 * tuck), y + (jy - y) * w, z + (jz - z) * w - 26 * tuck], e = [x + mx, y + my + thick * sm(11, 5, far), z + mz - 1.9 * Math.exp(-((far / 1.3) ** 2))];   // beside the neck the skin goes back behind the jaw; where the lips meet there is a small groove
    for (let c = 0; c < 3; c++) out[i * 3 + c] = e[c] + (f[c] - e[c]) * k; }
  const h = new T.BufferGeometry(); h.setIndex(g.index); h.setAttribute('position', new T.BufferAttribute(out, 3)); h.computeVertexNormals(); g.setAttribute('shutP', h.attributes.position); g.setAttribute('shutN', h.attributes.normal); }
// it is open while you work and while you choose where to go. It closes while you read the chart, when the visit is over, and when you do nothing for a while
const MOUTH = { at: 0, want: 0, rest: 0, still: 14 };
function mouthStep(dt) { if (!STOOL || MOUTH.freeze) return; if (HEAD.late && (!inChair || atHome() || view === 'desk')) dress(HEAD.look); MOUTH.rest = pid !== null || view !== 'over' || tk < 1 ? 0 : MOUTH.rest + dt; const want = !inChair || atHome() || view === 'place' ? 0 : view === 'desk' || MOUTH.rest > MOUTH.still ? 1 : 0, was = MOUTH.at; MOUTH.want = want;
  if (atHome() || !inChair || view === 'desk' && tk >= 1 || CALMER.matches) MOUTH.at = want; else if (want || was < 1 || tk > (view === 'place' ? .55 : .8)) MOUTH.at = want > was ? Math.min(want, was + dt / 1.1) : Math.max(want, was - dt / .85); if (MOUTH.at !== was || MOUTH.shown !== inChair) mouthPose(); }
function mouthPose() { const k = smooth5(MOUTH.at), a = -HINGE.open * k, c = Math.cos(a), s = Math.sin(a), open = MOUTH.at < 1; SHUT.value = k; MOUTH.shown = inChair; document.body.classList.toggle('resting', k > .3 && !ended);   // the buttons over the teeth go while there are no teeth to see, so any touch just opens the mouth again
  jaws[0].rotation.x = a; jaws[0].position.set(0, HINGE.y - (HINGE.y * c - HINGE.z * s), HINGE.z - (HINGE.y * s + HINGE.z * c)); jaws[0].visible = open; jaws[1].visible = inChair && open; for (const o of lining) o.visible = inChair && open; }

let FACE = null;
function makeFace(g) { const P = g.attributes.position, N = g.attributes.normal, n = P.count, worn = new Map();
  const FY = [-16, 5, 30, 50, 70, 88, 104], FX = [37, 44, 48.5, 48.5, 41.5, 30.5, 21.5], slope = FY.map((y, i) => i && i < 6 ? (() => { const a = FY[i] - FY[i - 1], b = FY[i + 1] - FY[i]; return (a * a * FX[i + 1] + (b * b - a * a) * FX[i] - b * b * FX[i - 1]) / (a * b * (a + b)); })() : i ? (FX[6] - FX[5]) / 16 : 7 / 21);
  const foldAt = y => { y = clamp(y, -16, 104); let k = 0; while (k < 5 && y > FY[k + 1]) k++; const h = FY[k + 1] - FY[k], q = (y - FY[k]) / h; return (1 + 2 * q) * (1 - q) ** 2 * FX[k] + q * (1 - q) ** 2 * h * slope[k] + q * q * (3 - 2 * q) * FX[k + 1] + q * q * (q - 1) * h * slope[k + 1]; }, bell = (a, b) => Math.exp(-a * a - b * b);
  const move = (l, x, y, out) => { const a = Math.abs(x), v = y - 40, rr = Math.hypot(x / 36, v / 37), mm = (rr - 1) * 36, free = sm(1, 11, mm), [nw, nh, nt, hump, lean] = l.nose; let dx = 0, dy = 0, dz = 0, soft = 0;
    if (y > 78 && a < 40) { const on = sm(82, 93, y) * sm(150, 116, y) * sm(36, 15, a), tip = bell(a / 15, (y - 102) / 12); dx += x * nw * on + lean * bell(a / 20, (y - 101) / 15); dy += nt * tip; dz += nh * (.75 * bell(a / 11, (y - 103) / 12) + .25 * bell(a / 9, (y - 116) / 11)) + hump * bell(a / 5.5, (y - 119) / 7); }
    if (mm > 0 && mm < 30) { const L = l.lip[v > 0 ? 0 : 1] * sm(.08, .6, Math.abs(v) / (37 * rr)), k = L * sm(0, 4.5, mm) * sm(28, 6, mm), d = Math.hypot(x, v); dx += x / d * k; dy += v / d * k; dz += .55 * L * sm(0, 2, mm) * sm(9, 3.5, mm); }
    if (y < 12) dz += l.chin[0] * bell(a / 20, (y + 25) / 12) * free - l.chin[1] * bell(a / 2.4, (y + 26) / 7);
    dz += l.cheek * bell((a - 52) / 15, (y - 62) / 30) * free; dx += x * l.jaw * sm(24, 62, a) * sm(-66, -30, y) * sm(185, 130, y) * free;
    if (y > -20 && y < 110 && a > 8) { const d = a - foldAt(y) + .8 * Math.sin(y * .09 + (x > 0 ? 1.3 : 0)), on = sm(-20, 14, y) * sm(110, 100, y), big = .62 + .38 * sm(20, 88, y); dz += (l.fold - 1) * on * big * sm(0, 11, mm) * (6.2 * sm(-2, 7.5, d) * Math.exp(-Math.max(d - 5, 0) / 12) - 1.5 * Math.exp(-((d / 2.1) ** 2)) - 1.5 * Math.exp(-(((d + 7) / 6) ** 2))); soft = (1 - l.fold) * on * Math.exp(-((d / 9) ** 2)); }
    out[0] = dx; out[1] = dy; out[2] = dz; out[3] = soft; };
  const o = [0, 0, 0, 0], p = [0, 0, 0, 0], q = [0, 0, 0, 0], make = l => { const S = new Float32Array(n * 4), M = new Float32Array(n * 3), e = .25; for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i); move(l, x, y, o); S.set(o, i * 4); move(l, x + e, y, p); move(l, x, y + e, q);   // the surface is stretched, so the way it faces turns with it
      const a = 1 + (p[0] - o[0]) / e, b = (q[0] - o[0]) / e, c = (p[1] - o[1]) / e, d = 1 + (q[1] - o[1]) / e, u = (p[2] - o[2]) / e, w = (q[2] - o[2]) / e, det = Math.max(.2, a * d - b * c), mx = (d * (nx - u * nz) - c * (ny - w * nz)) / det, my = (-b * (nx - u * nz) + a * (ny - w * nz)) / det, k = 1 / Math.hypot(mx, my, nz); M[i * 3] = mx * k; M[i * 3 + 1] = my * k; M[i * 3 + 2] = nz * k; } return { shape: new T.BufferAttribute(S, 4), normal: new T.BufferAttribute(M, 3) }; };
  return { get: l => { if (!worn.has(l)) worn.set(l, make(l)); return worn.get(l); }, wear(l) { const w = this.get(l); g.setAttribute('shape', w.shape); g.setAttribute('normal', w.normal); } }; }
const LOOKS = [
  { gape: [-0.03, 0.00, 0.03, 0.50], old: 1, nose: [-.17, -2, 2.6, 0, .5], lip: [1.3, 1.5], chin: [-.5, 0], cheek: 2.2, jaw: -.08, fold: .12, tint: [1.02, .93, .96], tone: [1.05, 1.03, 1.02], red: 1.2, beard: 0, tooth: [.97, .92, .87], lines: .2, hair: [.20, .13, .09], shirt: [.96, .96, .97] },
  { gape: [0.05, 0.03, 0.04, -0.90], old: 1, nose: [.05, 2.8, 0, 1.4, -1.8], lip: [.2, .6], chin: [3.5, 1.3], cheek: -2, jaw: .05, fold: .06, tint: [.93, .95, .93], tone: [.95, .90, .84], red: .9, beard: .9, tooth: [.985, .935, .89], lines: .1, hair: [.07, .055, .05], shirt: [.34, .41, .50] },
  { gape: [0.00, -0.03, 0.02, 0.80], old: 0.97, nose: [.08, -2.4, 1.8, 0, -.6], lip: [.3, .7], chin: [-1, 0], cheek: 5, jaw: .11, fold: .6, tint: [1, .95, .95], tone: [1.0, .95, .91], red: 1.4, beard: 0, tooth: [.95, .88, .81], lines: .5, hair: [.13, .08, .06], shirt: [.84, .66, .58] },
  { gape: [0.03, -0.05, -0.05, -1.30], old: 0.88, nose: [.27, 3.2, -1.4, 0, 1.2], lip: [-.8, .1], chin: [1.5, 0], cheek: 3.6, jaw: .12, fold: 1, tint: [.96, 1, 1.03], tone: [1.02, .96, .94], red: 1.55, beard: .6, tooth: [.94, .855, .765], lines: .95, hair: [.30, .28, .27], shirt: [.66, .76, .87] },
  { gape: [0.05, 0.05, 0.02, 0.40], old: 0.86, nose: [.24, -3, .8, 0, 0], lip: [2.5, 2.2], chin: [0, 0], cheek: 1.5, jaw: 0, fold: .5, tint: [.80, .72, .78], tone: [.60, .475, .40], red: .5, beard: 0, tooth: [.94, .85, .755], lines: .45, hair: [.035, .03, .03], shirt: [.93, .88, .85] },
  { gape: [-0.05, 0.05, 0.06, 0.90], old: 1, nose: [-.09, 4.2, 0, 2, 1.9], lip: [-.3, .2], chin: [2.8, 1], cheek: -4.4, jaw: -.08, fold: .62, tint: [.95, .97, .93], tone: [.95, .86, .76], red: 1.1, beard: .5, tooth: [.975, .925, .875], lines: .4, hair: [.26, .18, .11], shirt: [.52, .62, .58] },
  { gape: [-0.05, -0.02, -0.05, 1.30], old: 0.78, nose: [-.11, .8, -2.2, .7, -.9], lip: [-.9, -.5], chin: [.8, 0], cheek: -3.8, jaw: -.07, fold: 1.14, tint: [.90, .91, .98], tone: [.99, .98, .92], red: .5, beard: 0, tooth: [.92, .82, .715], lines: 1.1, hair: [.28, .24, .22], shirt: [.55, .44, .52] },
  { gape: [0.02, -0.05, -0.07, -1.60], old: 0.84, nose: [.19, 5.4, -4, 2.2, -1.5], lip: [-1.2, -.8], chin: [4, 0], cheek: -3, jaw: 0, fold: 1.24, tint: [.95, .98, 1.04], tone: [1.03, .97, .95], red: 1.4, beard: .55, tooth: [.92, .825, .73], lines: 1.3, hair: [.46, .45, .44], shirt: [.48, .57, .69] }];
// ---- a made head. Anna (the first of LOOKS) has a whole head of her own instead of the drawn face: model/head.py makes it from a generated one. It comes as one small file with every point in two places
// (mouth open, mouth closed), her hair and her neck on it, and one picture. It is only asked for when she is the patient, a moment after the page stands, so the start does not wait for it; until it is
// there, and if it never comes, she keeps the drawn face. It never changes while you look at her
const HEAD = { up: { value: 0 }, within: { value: 0 }, mesh: null, mat: null, asked: false, late: false, on: false, look: null, lining: null, glasses: [[0, -12, 3.4], [1.01, 1.12, 1]] };
function dress(l) { HEAD.look = l; if (!STOOL) return; const hers = l === LOOKS[0]; if (hers && !HEAD.asked) { HEAD.asked = true; setTimeout(() => model('model/head-1.glb?v=14').then(putHead).catch(() => {}), 700); }
  const want = hers && !!HEAD.mesh; HEAD.late = want !== HEAD.on && inChair && !atHome() && view !== 'desk'; if (want === HEAD.on || HEAD.late) return; HEAD.on = want; SHEER.value = +want;
  const put = (o, on) => { const i = chairSet.indexOf(o); if (on && i < 0) chairSet.push(o); if (!on && i >= 0) chairSet.splice(i, 1); o.visible = on && inChair; }; for (const o of skull.children) if (/^(face|hair)$/.test(o.name)) put(o, !want); put(HEAD.mesh, want);
  for (const o of skull.children) { if (o.name === 'cheek') for (const k of ['shutP', 'shutN']) o.geometry.setAttribute(k, HEAD.lining[+want][k]); if (/^(frame|lens)$/.test(o.name)) { o.position.set(...(want ? HEAD.glasses[0] : [0, 0, 0])); o.scale.set(...(want ? HEAD.glasses[1] : [1, 1, 1])); } } }
function putHead(file) { let o; file.scene.traverse(q => { if (q.isMesh) o = q; }); const g = o.geometry, A = g.attributes, m = HEAD.mat = o.material, lips = file.parser.json.extras.lips; for (const k of ['shutP', 'shutN', 'lift', 'liftN']) { g.setAttribute(k, A['_' + k.toLowerCase()]); g.deleteAttribute('_' + k.toLowerCase()); }
  m.roughness = .62; m.envMapIntensity = .5; m.map.anisotropy = 4; m.side = T.DoubleSide;
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { pores: { value: skinRelief }, shut: SHUT, lipUp: HEAD.up, pull: { value: PULL }, gape: { value: GAPE }, breath: BREATH, gulp: GULP }); sh.vertexShader = 'uniform float shut, breath, gulp, lipUp; uniform vec3 pull; uniform vec4 gape; attribute vec3 shutP, shutN, lift, liftN; varying vec2 vLamp;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n float lifted = lipUp * ( 1. - shut ); objectNormal = normalize( mix( mix( objectNormal, liftN, lifted ), shutN, shut ) );').replace('#include <begin_vertex>', `vec3 transformed = mix( position, shutP, shut ) + lift * 12. * lifted; vLamp = transformed.xy; transformed += breath * smoothstep( -34., -150., transformed.y ) * vec3( 0., .9, 3.2 );
      { vec2 n = vec2( position.x / 10., ( transformed.y + 100. - 13. * gulp ) / 9. ); transformed.z += 2.6 * gulp * exp( - dot( n, n ) ); }
      { float free = 1. - shut, near = free * ( 1. - smoothstep( 1.02, 2.1 + 3. * max( 0., max( abs( pull.x ), pull.y ) - 1. ), length( vec2( position.x / 36., ( position.y - 40. ) / 37. ) ) ) ); transformed += near * vec3( position.x * .36 * abs( pull.x ) + 13. * pull.x, position.y * ( .23 * pull.y + .1 * pull.z ) - 8. * pull.z, -3. * pull.y );
        transformed.xy += near * vec2( position.x * gape.x, ( position.y - 40. ) * mix( gape.z, gape.y, smoothstep( 26., 54., position.y ) ) + gape.w * position.x / 36. ); }`);
    // up close skin is never smooth and never shines evenly: pores and fine lines from the same relief as the drawn faces, a bit of shine on lips, nose and chin and less on the cheeks, light that goes
    // in a little way and comes back red where the lit side turns into shadow, and the soft pale edge that fine hair gives a cheek
    sh.fragmentShader = 'uniform sampler2D pores; float poreAt, blotch, lipHere;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      poreAt = texture2D( pores, vUv * 21. ).x; blotch = texture2D( pores, vUv * 1.1 + .31, 4.5 ).x - .55; { float bright = max( diffuseColor.r, .001 ); lipHere = smoothstep( .455, .36, diffuseColor.g / bright ) * smoothstep( .10, .22, bright ); } diffuseColor.rgb *= mix( vec3( 1. ), vec3( .93, .89, .88 ) + vec3( .11, .17, .19 ) * poreAt, ( 1. - .5 * lipHere ) * smoothstep( .06, .16, diffuseColor.r ) ); diffuseColor.gb *= 1. + .17 * blotch;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix( clamp( .60 - .30 * blotch + .22 * ( .6 - poreAt ) - .13 * exp( - pow( vLamp.x / 17., 2. ) ),   .40, .8 ), .47, lipHere );`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 at = vUv * 21., slope = vec2( texture2D( pores, at + dFdx( at ) ).x, texture2D( pores, at + dFdy( at ) ).x ) - poreAt; vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), r1 = cross( sy, normal ), r2 = cross( normal, sx ); float det = dot( sx, r1 ); normal = normalize( abs( det ) * normal - .044 * ( 1. - .4 * lipHere ) * sign( det ) * ( slope.x * r1 + slope.y * r2 ) ); }`)
      .replace('#include <lights_physical_pars_fragment>', T.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', 'vec3 into = vec3( .30, .11, .07 ); reflectedLight.directDiffuse += directLight.color * saturate( ( dot( geometry.normal, directLight.direction ) + into ) / ( 1. + into ) ) * BRDF_Lambert( material.diffuseColor );'));
    sh.fragmentShader = 'varying vec2 vLamp; uniform float shut;\n' + sh.fragmentShader.replace('#include <output_fragment>', 'outgoingLight = max( outgoingLight, lipHere * ( 1. - shut ) * vec3( .25, .066, .06 ) );\n { float gx = abs( vLamp.x ) / 1.01, ga = gx / 69., rim = ( 121.5 + 25. * exp( - pow( gx / 12.5, 2.8 ) ) + 9. * pow( ga, 5. ) ) * 1.12 - 12., off = rim - vLamp.y; outgoingLight *= 1. - vec3( .20, .24, .25 ) * exp( - max( off, 0. ) / 3.4 ) * step( gx, 74. ) * smoothstep( -40., -2., off ); }\n outgoingLight += diffuseColor.rgb * vec3( .30, .27, .25 ) * pow( 1. - saturate( dot( normal, normalize( vViewPosition ) ) ), 3. ) * ( 1. - lipHere );\n outgoingLight *= mix( vec3( 1.03 ), vec3( .71, .73, .76 ), smoothstep( 52., 185., length( ( vLamp - vec2( 0., 46. ) ) * vec2( 1.15, 1. ) ) ) );\n#include <output_fragment>'); }; m.customProgramCacheKey = () => 'head';
  const h = HEAD.mesh = new T.Mesh(g, m); h.name = 'head'; h.visible = h.receiveShadow = h.castShadow = h.frustumCulled = false; skull.add(h);
  // behind her lips the lining of the cheek has to meet where her lips meet
  const c = skull.children.find(q => q.name === 'cheek').geometry, was = { shutP: c.attributes.shutP, shutN: c.attributes.shutN }, far = lips[lips.length - 1][0]; closed(c, x => { const a = Math.min(1, Math.abs(x) / 36.6) * (lips.length - 1), i = Math.min(lips.length - 2, a | 0); return [x / 36.6 * far, lips[0][1], lips[i][2] + (lips[i + 1][2] - lips[i][2]) * (a - i) - 1.5]; });
  HEAD.lining = [was, { shutP: c.attributes.shutP, shutN: c.attributes.shutN }]; for (const k in was) c.setAttribute(k, was[k]);
  r.initTexture(m.map); r.initTexture(m.normalMap); r.compile(scene, cam); if (HEAD.look) dress(HEAD.look); }
function lookOf(p) { const l = LOOKS[((p - 1) % LOOKS.length + LOOKS.length) % LOOKS.length]; SKIN.tone.value.fromArray(l.tone); SKIN.lip.value.fromArray(l.tint); faceMat.sheen = .2 * Math.min(1, Math.max(.2, (l.tone[1] - .4) * 1.8)); if (FACE) FACE.wear(l); dress(l); if (STOOL) GAPE.fromArray(l.gape); SKIN.red.value = l.red; SKIN.beard.value = l.beard; SKIN.lines.value = l.lines; SKIN.hair.value.fromArray(l.hair); { const m = (l.hair[0] + l.hair[1] + l.hair[2]) / 3; hairMat.color.setRGB(...l.hair.map(v => clamp(.01 + (m + (v - m) * 1.8) * 1.1, .006, 1))); } cloth.color.setRGB(...l.shirt).convertSRGBToLinear(); if (REAL) { enamel.color.setHex(0xe9cba3); enamel.color.r *= l.tooth[0]; enamel.color.g *= l.tooth[1]; enamel.color.b *= l.tooth[2]; } }
// skin: pores, and between them the fine creases that cross each other. Lips have none of that: they have furrows, running from the mouth outwards, and those are drawn around the mouth (see lipAt below)
const holes = new Map(), pits = (x, y, n, seed) => { const key = n * 1000 + seed; let t = holes.get(key); if (!t) { t = new Float64Array(n * n * 4); for (let b = 0; b < n; b++) for (let i = 0; i < n; i++) { const a = i + seed, k = (b * n + i) * 4; t[k] = (rnd2(a, b) - .5) * .8; t[k + 1] = (rnd2(a + 40, b) - .5) * .8; t[k + 2] = .2 + .26 * rnd2(a, b + 9); t[k + 3] = .4 + .6 * rnd2(a + 7, b); } holes.set(key, t); }
  let h = 0; const X = Math.floor(x), Y = Math.floor(y); for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const ci = X + di, cj = Y + dj, k = ((((cj % n) + n) % n) * n + ((ci % n) + n) % n) * 4, dx = x - ci - .5 - t[k], dy = y - cj - .5 - t[k + 1], d2 = (dx * dx + dy * dy) / (t[k + 2] * t[k + 2]); if (d2 < 1) h = Math.max(h, (1 - d2) * t[k + 3]); } return h; };
const thread = v => 1 - Math.min(1, Math.abs(v - .5) * 9);   // a thin line wherever a soft noise passes its middle
const skinRelief = relief(512, 512, (u, v) => .62 - .42 * pits(u * 44, v * 44, 44, 3) - .09 * thread(noise3(u, v, 30, 9)) - .09 * thread(noise3(u, v, 9, 34)) + .22 * (noise2(u, v, 13) - .5) + .2 * (noise2(u, v, 71) - .5));
const lipRelief = relief(512, 128, (u, v) => .5 + .62 * (noise3(u, v, 46, 2) - .5) + .30 * (noise3(u, v, 92, 3) - .5) - .10 * thread(noise3(u, v, 31, 2)) + .14 * (noise3(u, v, 12, 9) - .5) + .10 * (noise2(u, v, 15) - .5));
const skinTone = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), im = x.createImageData(256, 256); for (let j = 0, k = 0; j < 256; j++) for (let i = 0; i < 256; i++, k += 4) { const u = i / 256, v = j / 256, red = .5 * noise2(u, v, 7) + .3 * noise2(u, v, 19) + .2 * noise2(u, v, 43) - .5, dark = .09 * pits(u * 44, v * 44, 44, 3) + .05 * (noise2(u, v, 31) - .5) + .16 * sm(.86, .97, noise2(u, v, 23)) * sm(.6, .8, noise2(u, v, 5)); im.data[k] = 255 * (.97 - dark * .7); im.data[k + 1] = 255 * clamp(.95 - dark - .13 * red, 0, 1); im.data[k + 2] = 255 * clamp(.95 - dark * 1.1 - .14 * red, 0, 1); im.data[k + 3] = 255; } x.putImageData(im, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; })();
const faceMat = new T.MeshPhysicalMaterial({ color: 0xffffff, map: skinTone, roughness: .5, metalness: 0, envMapIntensity: .3, vertexColors: true, sheen: .2, sheenRoughness: .5, sheenColor: new T.Color(0xffd0bc), bumpMap: skinRelief, bumpScale: .13 });
const PLAIN = (() => { const t = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();
const frameMat = new T.MeshPhysicalMaterial({ color: 0x0a0b0d, roughness: .36, metalness: 0, envMapIntensity: .42 });
// the glass takes light away, more at the brow than at the cheeks, and adds what it mirrors: the real window and the real lamp of this room, so the shine slides along when you lean in
const lensMat = new T.MeshPhysicalMaterial({ color: 0x090a0c, roughness: .045, metalness: 0, ior: 1.58, envMapIntensity: 1.25, transparent: true, premultipliedAlpha: true, side: T.DoubleSide, map: PLAIN });
const SHEER = { value: 0 };   // 1 for a made head: its eyes are closed, so the glass can be light. The drawn faces have no eyes to show
lensMat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <output_fragment>', `vec3 off = inverseTransformDirection( reflect( - normalize( vViewPosition ), normal ), viewMatrix ); { const vec3 W = vec3( -.68, .66, -.34 ), A = vec3( .447, 0., -.894 ); vec3 w = normalize( W ), b = cross( w, A ); float d = dot( off, w ); vec2 p = vec2( dot( off, A ), dot( off, b ) ) / max( d, .05 ), c = abs( fract( p * vec2( 4., 3.9 ) + vec2( 0., .5 ) ) - .5 ); outgoingLight *= mix( 1., mix( .22, 1., smoothstep( .45, 1.1, outgoingLight.g ) ), sheer ); float pane = ( 1. - .45 * sheer ) * smoothstep( .485, .44, c.x ) * smoothstep( .485, .45, c.y ) * smoothstep( .25, .235, abs( p.x ) ) * smoothstep( .385, .365, abs( p.y ) ) * step( 0., d ); outgoingLight += pane * vec3( .22, .25, .265 ) * ( .8 + 1.1 * p.y ) * ( .35 + 2. * pow( 1. - abs( dot( normal, normalize( vViewPosition ) ) ), 2. ) ) * smoothstep( .20, .38, abs( 2. * vUv.x - 1. ) ); }\n#include <output_fragment>`).replace('#include <premultiplied_alpha_fragment>', 'float rimmed = smoothstep( .10, 0., min( vUv.y, 1. - vUv.y ) ); gl_FragColor.a = clamp( mix( mix( .72, .92, smoothstep( .05, .95, vUv.y ) ), mix( .26, .56, smoothstep( .05, 1., vUv.y ) ), sheer ) + .10 * rimmed, 0., .95 );'); sh.uniforms.sheer = SHEER; sh.fragmentShader = 'uniform float sheer;\n' + sh.fragmentShader; };
const wetRelief = relief(256, 256, (u, v) => .5 + .5 * (noise2(u, v, 11) - .5) + .3 * (noise2(u, v, 27) - .5));
// the lining of a mouth is not one pink: it is paler where it is stretched, warmer where blood runs close, with a few hair-thin veins. Kept faint, so it reads as skin and never as a wound
const wetTone = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), im = x.createImageData(256, 256); for (let j = 0, k = 0; j < 256; j++) for (let i = 0; i < 256; i++, k += 4) { const u = i / 256, v = j / 256, red = .55 * noise2(u, v, 5) + .3 * noise2(u, v, 13) + .15 * noise2(u, v, 37) - .5, vein = (1 - Math.min(1, Math.abs(noise2(u, v, 6) - .5) * 34)) * sm(.48, .7, noise2(u, v, 4)) + .6 * (1 - Math.min(1, Math.abs(noise2(u, v, 14) - .5) * 20)) * sm(.5, .72, noise2(u, v, 7)); im.data[k] = 255 * clamp(.985 - .09 * vein - .05 * red, 0, 1); im.data[k + 1] = 255 * clamp(.93 - .34 * red - .17 * vein, 0, 1); im.data[k + 2] = 255 * clamp(.94 - .29 * red - .12 * vein, 0, 1); im.data[k + 3] = 255; } x.putImageData(im, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; })();
const cheekMat = new T.MeshPhysicalMaterial({ map: wetTone, color: 0xd79c9a, roughness: .46, metalness: 0, envMapIntensity: .26, vertexColors: true, side: T.FrontSide, shadowSide: T.DoubleSide, clearcoat: .3, clearcoatRoughness: .45, bumpMap: wetRelief, bumpScale: .085 }), palateMat = new T.MeshPhysicalMaterial({ map: wetTone, color: 0xdfa9a4, roughness: .4, metalness: 0, envMapIntensity: .28, vertexColors: true, side: T.DoubleSide, clearcoat: .35, clearcoatRoughness: .4, bumpMap: wetRelief, bumpScale: .03 });
const chairTongue = new T.MeshPhysicalMaterial({ color: 0xb0787f, roughness: .48, metalness: 0, envMapIntensity: .28, vertexColors: true, clearcoat: .28, clearcoatRoughness: .42, bumpMap: relief(256, 256, (u, v) => .5 + .7 * (noise2(u, v, 43) - .5) + .35 * (noise2(u, v, 90) - .5)), bumpScale: .15 });
// a person is never quite still. The chest rises and falls, and now and then they swallow: the throat and the tongue move, the teeth you work on do not
const BREATH = { value: 0 }, GULP = { value: 0 }, alive = { t: 0, next: 9, gulp: 1 };
function living(dt) { if (CALMER.matches || !inChair) { BREATH.value = GULP.value = 0; alive.gulp = 1; return; } if (still > 12) return;
  alive.t += dt; const q = alive.t / (4.9 - .12 * (patient * 5 % 8)) % 1, up = q < .4 ? smooth5(q / .4) : 1 - smooth5(Math.min(1, (q - .4) / .48)); BREATH.value = up;   // in, out a little slower, and a short rest
  if (alive.gulp < 1) { alive.gulp = Math.min(1, alive.gulp + dt / .95); GULP.value = Math.sin(Math.PI * smooth5(alive.gulp)); if (alive.gulp === 1) { GULP.value = 0; alive.next = alive.t + 14 + 11 * (Math.sin(alive.t * 7.3) + 1); } } else if (view === 'over' && alive.t > alive.next) alive.gulp = 0; }
// where the lamp hangs when you lean in: 1 to your left, -1 to your right. Measured for every place: on the other side the inside of the patient's right teeth lay in the dark
const LAMP = [1, 1, 1, 1, -1, -1, 1, 1, 1, 1, -1, -1]; let lampAt = 1, lampWas = 1;
const SHUT = { value: 0 }, WETTO = { value: -99 }, FILM = { value: 1 }, CAVE = { value: 0 }, BEAM = { value: new T.Vector4(0, 0, 0, 60) }, BEAMDIR = { value: V(0, 1, 0) }, OPENING = { value: V(0, 1, 0) }, PULL = new T.Vector3(), GAPE = new T.Vector4(), T3 = new T.Vector3(); let tongueIn = null, cheekOut = [0, 0, 0]; document.body.classList.toggle('stool', STOOL);
if (STOOL) { const q = window.JAW_UP.turn, M3 = { enamel, gum: gumMat, cheek: cheekMat, palate: palateMat, tongue: chairTongue, face: faceMat, cloth, paper, seat: padMat, frame: frameMat, lens: lensMat, metal: steel, hair: hairMat }, foldMat = M3.fold = new T.MeshPhysicalMaterial({ map: wetTone, color: 0xcf8f8d, roughness: .34, bumpMap: wetRelief, bumpScale: .09, metalness: 0, envMapIntensity: .32, vertexColors: true, side: T.DoubleSide, clearcoat: .3, clearcoatRoughness: .45 });
  jaws[1].matrix.makeTranslation(0, q.hy, q.hz).multiply(new T.Matrix4().makeRotationX(-q.open)).multiply(new T.Matrix4().makeTranslation(0, q.y - q.hy, -q.hz)).multiply(new T.Matrix4().makeScale(1, -1, 1)); jaws[1].visible = false;
  for (const m of [cheekMat, palateMat, chairTongue, foldMat]) soften(m, .5, .34, .3); soften(faceMat, .32, .15, .11);   // skin turns into shadow sooner than the wet inside, and warmly
  // the lips and the cheek are soft: pulled aside they give most at the edge of the mouth, and the nose and the chin stay where they are
  { const was = faceMat.onBeforeCompile, key = faceMat.customProgramCacheKey(), put = (sh, at, s) => { sh.fragmentShader = sh.fragmentShader.replace('#include <' + at + '>', s); };
    faceMat.onBeforeCompile = sh => { was(sh); sh.uniforms.lipMap = { value: lipRelief }; sh.uniforms.faceMap = { value: PAINT[0] || GREY }; sh.uniforms.hairMap = { value: PAINT[1] || NONE }; sh.uniforms.skinTone = SKIN.tone; sh.uniforms.lipTone = SKIN.lip; sh.uniforms.skinRed = SKIN.red; sh.uniforms.beard = SKIN.beard; sh.uniforms.oldness = SKIN.lines; sh.uniforms.hairTone = SKIN.hair; sh.vertexShader = 'varying vec2 vLip; varying float vSoft, vFlat; attribute vec4 shape;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vLip = position.xy - vec2( 0., 40. ); vSoft = shape.w; vFlat = smoothstep( .22, .68, normal.z );').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += shape.xyz;');
      // lips are a little wet, skin is not. They are told apart by their colour
      put(sh, 'bumpmap_pars_fragment', `varying vec2 vLip; varying float vSoft, vFlat; uniform sampler2D lipMap, faceMap, hairMap; uniform vec3 skinTone, hairTone, lipTone; uniform float skinRed, beard, oldness; vec3 onSkin = vec3( .5, 1., 1. ), hairs = vec3( 0. ); vec2 faceAt() { return ( vLip + vec2( 84., 164. ) ) / vec2( 168., 360. ); }
        float lipness() { return smoothstep( .72, .94, vColor.b / max( .01, vColor.g ) ); } float atLip() { return smoothstep( .645, .76, vColor.b / max( .01, vColor.g ) ); } vec2 lipAt() { return vec2( atan( vLip.y, vLip.x ) * .4774648, length( vLip ) / 13. ); }
        vec2 along( vec2 d ) { d.x -= 3. * floor( d.x / 3. + .5 ); return d; }
        ` + T.ShaderChunk.bumpmap_pars_fragment.replace('return vec2( dBx, dBy );', `vec2 at = lipAt(), ax = along( dFdx( at ) ), ay = along( dFdy( at ) ); float h0 = texture2D( lipMap, at, -1. ).x; vec2 fa = faceAt(), fx = dFdx( fa ), fy = dFdy( fa ); vec2 fine = vec2( dot( texture2D( hairMap, fa + fx ).rgb - hairs, vec3( .10 * beard, .25, -.36 * oldness ) ), dot( texture2D( hairMap, fa + fy ).rgb - hairs, vec3( .10 * beard, .25, -.36 * oldness ) ) ); return ( vec2( dBx, dBy ) * ( .25 + .75 * vFlat ) * smoothstep( .25, .85, onSkin.g ) + fine * vFlat ) * ( 1. - atLip() ) + lipness() * ( .30 * vec2( texture2D( lipMap, at + ax, -1. ).x - h0, texture2D( lipMap, at + ay, -1. ).x - h0 ) );`));
      put(sh, 'color_fragment', '#include <color_fragment>\n { onSkin = texture2D( faceMap, faceAt(), 4. * ( 1. - vFlat ) ).rgb; onSkin.b = clamp( mix( onSkin.b, .97, .9 * vSoft ), 0., 1. ); hairs = texture2D( hairMap, faceAt() ).rgb * vFlat; float off = 1. - atLip(), b = ( onSkin.r - .5 ) * 2. * skinRed; vec3 c = mix( vec3( 1. ), b > 0. ? vec3( .97, .66, .60 ) : vec3( .98, 1.03, .96 ), abs( b ) ); c *= mix( vec3( .50, .36, .30 ), vec3( 1. ), smoothstep( 0., 1., onSkin.g ) ); c *= pow( vec3( onSkin.b ), vec3( 1.15, 1.6, 1.75 ) ); c *= 1. - .16 * oldness * hairs.b; c = mix( c, hairTone, clamp( 1.25 * beard * hairs.r + .86 * hairs.g, 0., .92 ) ); diffuseColor.rgb *= mix( vec3( 1. ), c, off ) * mix( vec3( 1. ), skinTone, .55 + .45 * off ) * ( 1. + max( 0., vSoft ) * off * vec3( .05, .14, .17 ) ); }\n diffuseColor.rgb *= mix( vec3( 1. ), vec3( .88, .84, .85 ) + vec3( .22, .30, .28 ) * texture2D( lipMap, lipAt(), -1. ).x, lipness() ) * mix( vec3( 1. ), lipTone, atLip() );');
      put(sh, 'roughnessmap_fragment', '#include <roughnessmap_fragment>\n roughnessFactor = mix( roughnessFactor + .30 * ( 1. - onSkin.b ) - .10 * max( 0., onSkin.r - .5 ) + .1 * hairs.r, .58, lipness() );');
      put(sh, 'normal_fragment_maps', '#include <normal_fragment_maps>\n vec3 eyeward = normalize( vViewPosition ); normal = normalize( normal + eyeward * max( 0., .16 - dot( normal, eyeward ) ) );'); }; faceMat.customProgramCacheKey = () => key + 'lips'; }
  // the floor of the mouth looks like the cheeks, but it stays down when the lip is pulled up. With one material for both it rose with the lip and covered the tip of the tongue
  const floorMat = M3.floor = cheekMat.clone(); floorMat.onBeforeCompile = cheekMat.onBeforeCompile; { const k = cheekMat.customProgramCacheKey(); floorMat.customProgramCacheKey = () => k + 'floor'; }
  // when a lip is held up, the lining behind it goes along. Before, its edge stayed where it was and ran across the gum like a dark ribbon
  for (const m of [cheekMat, faceMat, foldMat]) { const part = m === foldMat ? '( 1. - uv.y ) * ' : '', was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = sh => { was(sh); sh.uniforms.pull = { value: PULL }; sh.uniforms.gape = { value: GAPE }; sh.uniforms.shut = SHUT; if (m !== foldMat) sh.vertexShader = 'uniform float shut; attribute vec3 shutP, shutN;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = normalize( mix( objectNormal, shutN, shut ) );').replace('#include <project_vertex>', 'transformed = mix( transformed, shutP' + (m === faceMat ? ' + shape.xyz' : '') + ', shut );\n#include <project_vertex>'); sh.vertexShader = 'uniform vec3 pull; uniform vec4 gape;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float near = 1. - smoothstep( 1.02, 2.1 + 3. * max( 0., max( abs( pull.x ), pull.y ) - 1. ), length( vec2( position.x / 36., ( position.y - 40. ) / 37. ) ) ); transformed += ' + part + 'near * vec3( position.x * .36 * abs( pull.x ) + 13. * pull.x, position.y * ( .23 * pull.y + .1 * pull.z ) - 8. * pull.z, -3. * pull.y );\n transformed.xy += ' + part + (m !== faceMat ? 'smoothstep( -14., 0., position.z - 40. + 17. * position.x * position.x / 1089. ) * ' : '') + 'near * vec2( position.x * gape.x, ( position.y - 40. ) * mix( gape.z, gape.y, smoothstep( 26., 54., position.y ) ) + gape.w * position.x / 36. );' + (m === cheekMat ? '\n transformed.z -= 5. * near * smoothstep( 1.04, 1.3, length( vec2( position.x / 36., ( position.y - 40. ) / 37. ) ) ) * max( abs( pull.x ), pull.y );\n { vec2 away = vec2( position.x / 36., ( position.y - 40. ) / 37. ); float far = max( length( away ), .2 ), held = lipIn * ( 1. - shut ) * smoothstep( -.12, .45, away.y / far ) * smoothstep( -11., -1., position.z - 40. + 17. * position.x * position.x / 1089. ); transformed += held * vec3( away / far * vec2( 6.6, 9.4 ), 1.2 ); vLip = held; }' : '')); if (m === cheekMat) { sh.uniforms.lipIn = HEAD.within; sh.vertexShader = 'uniform float lipIn; varying float vLip;\n' + sh.vertexShader; sh.fragmentShader = 'varying float vLip;\n' + sh.fragmentShader.replace('#include <output_fragment>', 'outgoingLight = max( outgoingLight, smoothstep( 0., .8, vLip ) * vec3( .30, .078, .072 ) );\n#include <output_fragment>'); } }; m.customProgramCacheKey = () => key + 'pull' + part; }
  // saliva: a thin film that fills the small dips and stands on the small bumps, so the lamp breaks into many tiny sharp lights. Without it the lining looked like painted plaster.
  // The film has its own, steeper surface (the same bumps, several times as strong) and is thicker in some places than in others
  // gape: how this person opens their mouth. It moves the lips; inside the cheek it fades out within 14 mm, or the floor of the cheek rises over the gum
  for (const [m, steep, much] of [[cheekMat, 2.6, .6], [floorMat, 1.5, .55], [palateMat, 3.4, .7], [foldMat, 2.2, .7], [chairTongue, 2.2, .5]]) { m.clearcoat = much; m.clearcoatRoughness = .13; const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); sh.uniforms.film = FILM; sh.fragmentShader = 'uniform float film;\n' + sh.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n clearcoatNormal = normalize( geometryNormal + ( normal - geometryNormal ) * ' + steep.toFixed(2) + ' * film );').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n { float thick = texture2D( bumpMap, vUv * .23 + .4 ).r; material.clearcoat *= film * smoothstep( .36, .60, thick ); }'); }; m.customProgramCacheKey = () => key + 'film' + steep; }
  // Light inside a mouth. What comes from the room only gets in through the open lips; everything that faces inwards is lit by the pink walls around it instead, and a wet surface that
  // looks inwards mirrors those walls and not a bright window. Counting that out for real takes thousands of light probes. But a mouth is a small cave with one opening, so here two questions
  // per pixel are enough: how far does this spot look towards the opening, and how far does its reflection?
  const FOOT = { value: new T.Vector4(.37, .105, .125, .97) };      // towards violet and not towards red: red gum means inflamed here
  // the fine blood vessels you see through thin skin: trunks that fork and get thinner, drawn once. Red: the vessels, green: a soft cloudiness
  const VEINS = { value: (() => { const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), d = dice(41); x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
    for (let n = 0; n < 60; n++) { const r = 50 + d() * 70, a = d() * S, b = d() * S; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const g = x.createRadialGradient(a + ox, b + oy, 0, a + ox, b + oy, r); g.addColorStop(0, 'rgba(0,70,0,.5)'); g.addColorStop(1, 'rgba(0,70,0,0)'); x.fillStyle = g; x.fillRect(a + ox - r, b + oy - r, 2 * r, 2 * r); } }
    const grow = (a, b, dir, w, len) => { for (let k = 0; k < len; k++) { const a2 = a + Math.cos(dir) * 5, b2 = b + Math.sin(dir) * 5; x.lineWidth = w; x.strokeStyle = 'rgba(255,0,0,' + Math.min(.75, .22 + .2 * w) + ')'; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { x.beginPath(); x.moveTo(a + ox, b + oy); x.lineTo(a2 + ox, b2 + oy); x.stroke(); } a = (a2 + S) % S; b = (b2 + S) % S; dir += (d() - .5) * .62; w *= .985; if (w > .7 && d() < .085) grow(a, b, dir + (d() < .5 ? -1 : 1) * (.5 + .5 * d()), w * .68, len * .55); } };
    for (let n = 0; n < 15; n++) grow(d() * S, d() * S, d() * 6.283, 1.5 + 1.3 * d(), 26 + d() * 26); const m = new T.CanvasTexture(c); m.wrapS = m.wrapT = T.RepeatWrapping; m.anisotropy = 4; return m; })() };
  // where the cheek turns over into the gum the skin is thin and lies loosely over vessels: violet, with veins. Higher up the cheek is thicker and browner
  for (const [m, deep] of [[cheekMat, 1], [foldMat, 1], [floorMat, .45]]) { const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); sh.uniforms.veins = VEINS; sh.vertexShader = 'varying vec3 vSkin;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSkin = position;');
    sh.fragmentShader = 'varying vec3 vSkin; uniform sampler2D veins; uniform float cave;\n'.replace(' uniform float cave;', '') + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 v = texture2D( veins, vec2( vSkin.z + .6 * vSkin.x, vSkin.y * 1.1 - .5 * vSkin.x ) / 30. ).rg; float thin = ${m === foldMat ? '.9' : m === floorMat ? '1.' : 'max( 1. - smoothstep( 3., 13., vSkin.y ), smoothstep( 31., 39., vSkin.y ) )'} * smoothstep( -34., -14., vSkin.z ) * ${deep.toFixed(2)};
        diffuseColor.rgb *= mix( vec3( .97, .85, .80 ), vec3( .84, .74, .90 ), thin * ( .65 + .9 * v.g ) ); diffuseColor.rgb *= 1. - vec3( .26, .44, .30 ) * v.r * ( .22 + .78 * thin ); }`); }; m.customProgramCacheKey = () => key + 'veins'; }
  for (const [m, walls] of [[enamel, 1], [gumMat, .8], [cheekMat, .7], [floorMat, .7], [palateMat, .8], [chairTongue, .7], [foldMat, .6]]) { const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); sh.uniforms.cave = CAVE; sh.uniforms.opening = OPENING; sh.uniforms.beam = BEAM; sh.uniforms.beamDir = BEAMDIR; sh.fragmentShader = 'uniform float cave; uniform vec3 opening, beamDir; uniform vec4 beam;\n' + sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
   { vec3 nW = inverseTransformDirection( normal, viewMatrix ), rW = inverseTransformDirection( reflect( - normalize( vViewPosition ), normal ), viewMatrix ); float seesOut = smoothstep( -.55, .85, dot( nW, opening ) ), mirrorsOut = smoothstep( -.25, .7, dot( rW, opening ) );
     // the lamp over the chair throws a patch of light, and the clinician keeps it on the teeth being worked on. Around the patch it falls off, so the eye knows where to look
     vec3 off = cameraPosition + ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz - beam.xyz; off -= beamDir * dot( off, beamDir ); float lit = mix( 1., mix( .40, 1.12, 1. - smoothstep( beam.w * .45, beam.w * 1.75, length( off ) ) ), cave );
     reflectedLight.directDiffuse *= lit; reflectedLight.directSpecular *= lit;
     vec3 wall = vec3( .62, .25, .23 ); reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, reflectedLight.indirectDiffuse * mix( .5, 1.06, seesOut ) + RECIPROCAL_PI * diffuseColor.rgb * wall * ( 1. - seesOut ) * ${(.62 * walls).toFixed(3)}, cave );
     vec3 tint = mix( vec3( 1. ), mix( wall * .8, vec3( 1.08 ), mirrorsOut ), cave ); reflectedLight.indirectSpecular *= tint; 
     #ifdef USE_CLEARCOAT
      clearcoatSpecular *= mix( vec3( 1. ), tint, .55 );
     #endif
   }`); }; m.customProgramCacheKey = () => key + 'cave' + walls; }
  // what stands in water looks darker and cooler the deeper it is, and where the water touches it there is a thin bright edge. Every surface works that out for itself, so the water needs no second picture
  // where the firm gum ends. It is pale and dimpled near the teeth and turns into thin, darker, loose skin further down, along a wavy line. Without that it stopped at a straight pale edge, like a sticker
  { const was = gumMat.onBeforeCompile, key = gumMat.customProgramCacheKey(); gumMat.onBeforeCompile = (sh, r) => { was.call(gumMat, sh, r); sh.uniforms.foot = FOOT; sh.uniforms.veins = VEINS; sh.uniforms.cave = CAVE; sh.vertexShader = 'varying vec3 vGum; uniform float cave;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGum = position; { vec2 flat2 = normalize( normal.xz + vec2( 1e-4 ) ); float outer = smoothstep( .1, .5, dot( flat2, normalize( position.xz + vec2( 1e-4, 16. ) ) ) ), low = 1. - smoothstep( .6, 3.1, position.y ); transformed.xz -= flat2 * cave * outer * low * 2.1 * smoothstep( -8., 4., position.z ); }');   // towards the lip the gum draws in at its foot, so the fold comes out of it instead of standing behind a straight bulge
    sh.fragmentShader = 'varying vec3 vGum; uniform vec4 foot; uniform sampler2D veins; float gumEnd = 0.;\n' + sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n material.clearcoat *= 1. - .8 * gumEnd;\n#endif\n material.roughness = mix( material.roughness, .62, gumEnd );').replace('#include <color_fragment>', `#include <color_fragment>
      { float run = vGum.x * .9 + vGum.z * .7, line = 3.25 + .28 * sin( run * .55 ) + .16 * sin( run * 1.37 + 1. ), f = cave * ( 1. - smoothstep( line - .85, line + 1.1, vGum.y ) ); diffuseColor.rgb *= mix( vec3( 1. ), vec3( .98, .86, .76 ), cave ); diffuseColor.rgb = mix( diffuseColor.rgb, foot.rgb, foot.a * f ); diffuseColor.rgb *= 1. - .26 * cave * ( 1. - smoothstep( 1.1, 2.5, vGum.y ) ); gumEnd = cave * ( 1. - smoothstep( 1.3, 3.4, vGum.y ) ); diffuseColor.rgb *= 1. - vec3( .22, .40, .26 ) * f * texture2D( veins, vec2( vGum.z + .6 * vGum.x, vGum.y * 1.1 - .5 * vGum.x ) / 30. ).r; }`); }; gumMat.customProgramCacheKey = () => key + 'foot'; }
  // and the fold that comes out of it begins in that same colour, so there is no seam where the two meet
  { const was = foldMat.onBeforeCompile, key = foldMat.customProgramCacheKey(); foldMat.onBeforeCompile = (sh, r) => { was.call(foldMat, sh, r); sh.uniforms.foot = FOOT; sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '{ float run = position.x * .9 + position.z * .7; transformed.y += ( 1. - uv.y ) * ( 1. - uv.y ) * ( 1.0 * sin( run * .46 ) + .55 * sin( run * 1.03 + 1. ) ); }\n#include <project_vertex>'); sh.fragmentShader = 'uniform vec4 foot;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix( foot.rgb * 1.85, diffuseColor.rgb, smoothstep( .25, 1., vUv.y ) );'); }; foldMat.customProgramCacheKey = () => key + 'foot'; }
  for (const m of [enamel, gumMat, cheekMat, floorMat, palateMat, chairTongue, foldMat]) { const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (sh, r) => { was(sh, r); sh.uniforms.wetTo = WETTO; sh.vertexShader = 'varying float vWet;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWet = ( modelMatrix * vec4( transformed, 1. ) ).y;');
    sh.fragmentShader = 'varying float vWet; uniform float wetTo;\n' + sh.fragmentShader.replace('#include <output_fragment>', 'float under = wetTo - vWet, lineW = max( .3, 1.6 * fwidth( vWet ) ); outgoingLight *= mix( vec3( 1. ), vec3( .50, .53, .57 ), step( 0., under ) * ( .22 + .78 * ( 1. - exp( -.075 * max( under, 0. ) ) ) ) ); outgoingLight += vec3( .10, .105, .105 ) * ( 1. - smoothstep( 0., lineW, abs( under + lineW * .4 ) ) ) * step( -90., wetTo ); outgoingLight *= 1. - .22 * ( 1. - smoothstep( 0., 2.2 * lineW, abs( under - 2. * lineW ) ) ) * step( -90., wetTo );\n#include <output_fragment>'); }; m.customProgramCacheKey = () => key + 'wet'; }
  // the lamp over the chair is aimed at the mouth. Further out its light runs thin, so the shirt and the forehead stay quieter than the teeth
  const chainMat = M3.metal = steel.clone(); chainMat.onBeforeCompile = steel.onBeforeCompile; { const k = steel.customProgramCacheKey(); chainMat.customProgramCacheKey = () => k; }
  for (const m of [faceMat, cloth, paper, chainMat]) { const was = m.onBeforeCompile, key = m.customProgramCacheKey(), skin = m === faceMat; m.onBeforeCompile = (sh, r) => { was(sh, r); sh.uniforms.breath = BREATH; sh.uniforms.gulp = GULP; sh.vertexShader = 'uniform float breath, gulp;\n' + (skin ? sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n { vec2 n = vec2( position.x / 10., ( position.y + 113. - 13. * gulp ) / 9. ); objectNormal = normalize( objectNormal + vec3( 2. * n / vec2( 10., 9. ) * 3.4 * gulp * exp( - dot( n, n ) ), 0. ) ); }') : sh.vertexShader).replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += breath * smoothstep( -34., -150., position.y ) * vec3( 0., .9, 3.2 );' + (skin ? '\n { vec2 n = vec2( position.x / 10., ( position.y + 113. - 13. * gulp ) / 9. ); transformed.z += 3.4 * gulp * exp( - dot( n, n ) ); vec2 w = vec2( ( abs( position.x ) - 14. ) / 5., ( position.y - 101. ) / 6. ); transformed.x += sign( position.x ) * .45 * breath * exp( - dot( w, w ) ); }' : '')); }; m.customProgramCacheKey = () => key + 'alive' + skin; }
  for (const m of [faceMat, cloth, paper, padMat, frameMat]) { const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (sh, r) => { was(sh, r); sh.vertexShader = 'varying vec2 vLamp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLamp = position.xy;'); sh.fragmentShader = 'varying vec2 vLamp;\n' + sh.fragmentShader.replace('#include <output_fragment>', (m === padMat ? 'if ( abs( vLamp.x ) < 34. && vLamp.y > -14. && vLamp.y < 60. ) discard;   // the head lies on this part, and the throat reaches through it\n' : '') + 'outgoingLight *= mix( vec3( 1.03 ), vec3( .71, .73, .76 ), smoothstep( 52., 185., length( ( vLamp - vec2( 0., 46. ) ) * vec2( 1.15, 1. ) ) ) );\n#include <output_fragment>'); }; m.customProgramCacheKey = () => key + 'lamp'; }
  for (const o of SET.scene.children.slice()) { if (!o.isMesh) continue; o.material = M3[o.name === 'floor' ? 'floor' : o.material.name] || bodyMat; o.receiveShadow = o.name !== 'face'; o.castShadow = /^(up_tooth|up_gum)/.test(o.name); if (o.name === 'cheek' || o.name === 'face' || o.material === foldMat) o.frustumCulled = false; if (o.name === 'floor') { const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) - 2.6 * sm(6, 17, P.getZ(i))); }   /* in front it stood higher than the tip of the tongue */ if (o.name === 'fold_low') o.position.y -= 1.6;   /* it only closes the gap behind the cheek; at the same height the two showed through each other in streaks */ const up = /^(up_|palate)/.test(o.name); if (up) jaws[1].add(o); else { (/^(floor|tongue|fold_low)/.test(o.name) ? jaws[0] : skull).add(o); if (/^(cheek|fold|veil)$/.test(o.name)) lining.push(o); if (o.name === 'face' || o.name === 'cheek') closed(o.geometry);  chairSet.push(o); o.visible = false; } if (/^up_/.test(o.name)) made[o.name] = o; if (o.name === 'tongue') tongueIn = o; if (o.name === 'face') { FACE = makeFace(o.geometry); FACE.wear(LOOKS[0]); } } }
const world = (up, v) => v.applyMatrix4(jaws[up].matrixWorld), worldDir = (up, v) => { const e = jaws[up].matrixWorld.elements, { x, y, z } = v; return v.set(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z).normalize(); };   // from a jaw's own space into the room
const LEAN0 = REAL ? .70 : .93, LEAN1 = REAL ? .82 : 1.19;   // a real mouth is looked into from the front, through the lips; the teaching model from higher up
const teeth = JAW.teeth;

// ---- a map of both sides of every tooth, so a tip can slide on it: for each spot, how far off the arch line the surface is, and where the gum starts.
// build.py measured it on the finished model, so the tip rides on exactly what you see. Side 0 is the inside (tongue), side 1 the outside (lips and cheeks).
const { S0, DS, NS, Y0, DY, NY } = JAW;
const mapOf = sides => [0, 1].map(side => {
  const src = sides[side], Q = new Float32Array(NS * NY), gum = Float32Array.from(src.g, v => v / 100), top = new Float32Array(NS).fill(NaN);
  for (let k = 0; k < NS * NY; k++) { Q[k] = src.k[k] === '0' ? NaN : src.q[k] / 100; if (src.k[k] === '1') top[k / NY | 0] = Y0 + (k % NY) * DY; }
  const near = (arr, i) => { for (let k = 0; k < NS; k++) { if (i - k >= 0 && !isNaN(arr[i - k])) return arr[i - k]; if (i + k < NS && !isNaN(arr[i + k])) return arr[i + k]; } return 6; };
  top.set(Array.from(top, (_, i) => near(top, i)));
  // where nothing is in the way (above a tooth, or in the slit between two teeth), take the depth from just below or above
  for (let i = 0; i < NS; i++) { let last = NaN; for (let j = 0; j < NY; j++) { const k = i * NY + j; if (isNaN(Q[k])) Q[k] = last; else last = Q[k]; } last = NaN; for (let j = NY - 1; j >= 0; j--) { const k = i * NY + j; if (isNaN(Q[k])) Q[k] = last; else last = Q[k]; } }
  for (let i = 0; i < NS; i++) if (isNaN(Q[i * NY])) { let src2 = -1; for (let k = 1; k < NS && src2 < 0; k++) { if (i - k >= 0 && !isNaN(Q[(i - k) * NY])) src2 = i - k; else if (i + k < NS && !isNaN(Q[(i + k) * NY])) src2 = i + k; } for (let j = 0; j < NY; j++) Q[i * NY + j] = src2 < 0 ? 4 : Q[src2 * NY + j]; }
  return { Q, gum, top };
}), MAP = mapOf(JAW.sides).concat(STOOL ? mapOf(window.JAW_UP.sides) : []);   // 0 and 1: inside and outside of the lower teeth. 2 and 3: the same for the upper teeth
const col = (arr, s) => { const f = clamp((s - S0) / DS, 0, NS - 1.001), i = f | 0, t = f - i; return arr[i] * (1 - t) + arr[i + 1] * t; };
const gumAt = (side, s) => col(MAP[side].gum, s), topAt = (side, s) => col(MAP[side].top, s);
function depthAt(side, s, y) { const Q = MAP[side].Q, f = clamp((s - S0) / DS, 0, NS - 1.001), g = clamp((y - Y0) / DY, 0, NY - 1.001), i = f | 0, j = g | 0, u = f - i, v = g - j;
  return (Q[i * NY + j] * (1 - v) + Q[i * NY + j + 1] * v) * (1 - u) + (Q[(i + 1) * NY + j] * (1 - v) + Q[(i + 1) * NY + j + 1] * v) * u; }
function onSurface(side, s, y, lift) { const a = arch(s, side >> 1), q = (depthAt(side, s, y) + (lift || 0)) * (side & 1 ? -1 : 1); return V(a.x - a.nx * q, y, a.z - a.nz * q); }
const inRoom = (side, s, y, lift) => world(side >> 1, onSurface(side, s, y, lift));   // the same spot, where it is in the room

// ---- teeth are not one colour: warmer at the neck by the gum, and a little grey and glassy at the biting edge. Painted once onto each tooth.
if (!CAST) for (const up of STOOL ? [0, 1] : [0]) { const line = [], pre = up ? 'up_tooth' : 'tooth'; for (let k = 0; k < NS; k++) line.push(arch(S0 + k * DS, up));
  const row = up ? window.JAW_UP.teeth : JAW.teeth, slits = row.slice(1).map((t, i) => { const a = row[i], b = t; return (a.s + a.w / 2 + b.s - b.w / 2) / 2; });
  for (const name in made) { if (!name.startsWith(pre)) continue; const own0 = row[+name.slice(-2)], k0 = clamp(Math.floor((own0.s - own0.w / 2 - 5 - S0) / DS), 0, NS - 1), k1 = clamp(Math.ceil((own0.s + own0.w / 2 + 5 - S0) / DS), k0 + 1, NS), tg = made[name].geometry, P = tg.attributes.position, C = tg.attributes.color, N3 = tg.attributes.normal; if (!C) continue; const cs = C.itemSize, ca = C.array, uv = new Float32Array(P.count * 2), own = .93 + .07 * rnd2(+name.slice(-2), 5 + 3 * up), warm = .5 + .5 * rnd2(+name.slice(-2), 11 + up), front = +name.slice(-2) >= 4 && +name.slice(-2) <= 9, eye = +name.slice(-2) === 4 || +name.slice(-2) === 9 ? 1 : front ? 0 : .3, most = C.normalized ? { Uint8Array: 255, Uint16Array: 65535 }[ca.constructor.name] || 1 : 1;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let best = k0, bd = 1e9; for (let k = k0; k < k1; k++) { const d = (line[k].x - x) ** 2 + (line[k].z - z) ** 2; if (d < bd) { bd = d; best = k; } }
      const a = line[best], side = ((x - a.x) * a.nx + (z - a.z) * a.nz > 0 ? 1 : 0) + 2 * up, sAt = S0 + best * DS, g0 = gumAt(side, sAt), h = clamp((y - g0) / Math.max(1, topAt(side, sAt) - g0), 0, 1.2), neck = 1 - sm(.02, .68, h), edge = sm(.7, 1, h), b = line[Math.min(NS - 1, best + 1)], c0 = line[Math.max(0, best - 1)], tl = Math.hypot(b.x - c0.x, b.z - c0.z) || 1;
      // where the relief lies on this tooth: along the arch, and up the wall and on across the biting edge
      uv[i * 2] = (sAt + ((x - a.x) * (b.x - c0.x) + (z - a.z) * (b.z - c0.z)) / tl) / 12; uv[i * 2 + 1] = (y - Math.abs((x - a.x) * a.nx + (z - a.z) * a.nz)) / 12;
      // the model paints a cold grey rim; here it becomes the thin, glassy, still warm edge of a real tooth. And no two teeth have quite the same white
      ca[i * cs] = Math.min(most, ca[i * cs] * own * (1 - .03 * neck + .12 * edge)); ca[i * cs + 1] = Math.min(most, ca[i * cs + 1] * own * (1 - .20 * neck + .04 * edge) * (1 - .10 * eye) * (1 - .03 * warm)); ca[i * cs + 2] *= own * own * (1 - .46 * neck - .05 * edge) * (1 - .22 * eye) * (1 - .06 * warm);
      // inside is the dentine, which is ivory; towards the sides there is only enamel, which is greyer and lets light through
      const along = (x - a.x) * (b.x - c0.x) / tl + (z - a.z) * (b.z - c0.z) / tl + sAt - own0.s, rim2 = sm(.52, .98, Math.abs(along) / (own0.w / 2)) * sm(.1, .4, h); ca[i * cs] *= 1 - .10 * rim2; ca[i * cs + 1] *= 1 - .055 * rim2; ca[i * cs + 2] *= 1 + .03 * rim2; ca[i * cs + 2] = Math.min(most, ca[i * cs + 2]);
      // the grooves of a chewing surface are warmer than its cusps: the enamel is thin there. Honey and never brown, or it looks like something you have to take off
      if (!front && N3) { const off = Math.abs((x - a.x) * a.nx + (z - a.z) * a.nz), pit = (1 - sm(.5, 3.1, off)) * sm(.25, .8, N3.getY(i)) * (1 - sm(.80, 1.02, h)); ca[i * cs] *= 1 - .07 * pit; ca[i * cs + 1] *= 1 - .20 * pit; ca[i * cs + 2] *= 1 - .48 * pit; }
      // little light gets in between two teeth and down to where the tooth leaves the gum
      { let to = 9; for (const q of slits) to = Math.min(to, Math.abs(sAt - q)); const nook = Math.max((1 - sm(.05, 1.15, to)) * (1 - .55 * sm(.55, 1, h)), .8 * (1 - sm(-.02, .11, h))); ca[i * cs] *= 1 - .26 * nook; ca[i * cs + 1] *= 1 - .34 * nook; ca[i * cs + 2] *= 1 - .40 * nook; }
      // the front teeth are so thin near the tip that the light goes through: a cooler, slightly darker band, and above it the bright edge itself
      if (front) { const thin = sm(.60, .86, h) * (1 - sm(.93, 1.0, h)); const fingers = .5 + .5 * Math.cos(along / own0.w * 2 * Math.PI * 3 + .6 * warm), veil = thin * (.62 + .55 * fingers * (1 - sm(.80, .95, h)) + .3 * noise2(uv[i * 2] / 4, .37, 29)) * (1 - .6 * eye); ca[i * cs] *= 1 - .30 * veil; ca[i * cs + 1] *= 1 - .20 * veil; ca[i * cs + 2] *= 1 - .10 * veil; } }
    C.needsUpdate = true; tg.setAttribute('uv', new T.BufferAttribute(uv, 2)); } }

// ---- the fourteen teeth are drawn as three pieces: right back, front, left back. A phone is slow at starting a drawing and quick at going on with one, and each tooth is
// drawn up to three times in every picture (for you, for the mirror and for the shadow). Each tooth still owns its points: it looks at its stretch of the long list.
const ROWS = [[0, 3, 0], [4, 9, 0], [10, 13, 0]].concat(STOOL ? [[0, 3, 1], [4, 9, 1], [10, 13, 1]] : []).map(([a, b, up]) => { const own = []; for (let i = a; i <= b; i++) own.push(made[(up ? 'up_tooth_' : 'tooth_') + String(i).padStart(2, '0')]); const g = new T.BufferGeometry(), idx = []; let n = 0;
  for (const o of own) { const I = o.geometry.index.array; for (let k = 0; k < I.length; k++) idx.push(I[k] + n); n += o.geometry.attributes.position.count; } g.setIndex(idx);
  for (const name of Object.keys(own[0].geometry.attributes)) { const f = own[0].geometry.attributes[name], all = new f.array.constructor(n * f.itemSize); let at = 0; for (const o of own) { const q = o.geometry.attributes[name]; all.set(q.array, at); o.geometry.setAttribute(name, new T.BufferAttribute(all.subarray(at, at + q.array.length), q.itemSize, q.normalized)); at += q.array.length; } g.setAttribute(name, new T.BufferAttribute(all, f.itemSize, f.normalized)); }
  g.computeBoundingSphere(); const m = new T.Mesh(g, enamel); m.castShadow = m.receiveShadow = true; jaws[up].add(m); for (const o of own) jaws[up].remove(o); return m; });

// ---- the gum of the upper teeth keeps its own record; the lower one is below. paintGum() goes over both.
const gums = [];
// ---- sore gum is painted onto the gum itself: redder and a little swollen along the gum line, next to tartar that stayed on.
// For every point of the gum: where along the arch it is, which side, and how far below the gum line.
const gumGeo = made.gum.geometry, gPos = gumGeo.attributes.position, gCol = gumGeo.attributes.color, gNor = gumGeo.attributes.normal, gum0 = { pos: gPos.array.slice(), col: gCol.array.slice() }, gInfo = [];
function readGum(gPos, gCol, gum0, gInfo, up) { const line = []; for (let k = 0; k < NS; k++) line.push(arch(S0 + k * DS, up));
  for (let i = 0; i < gPos.count; i++) { const x = gPos.getX(i), z = gPos.getZ(i); let best = 0, bd = 1e9; for (let k = 0; k < NS; k++) { const d = (line[k].x - x) ** 2 + (line[k].z - z) ** 2; if (d < bd) { bd = d; best = k; } }
    const a = line[best], side = ((x - a.x) * a.nx + (z - a.z) * a.nz > 0 ? 1 : 0) + 2 * up, sAt = S0 + best * DS; gInfo.push({ s: sAt, side, d: gumAt(side, sAt) - gPos.getY(i) });
    // gum is not one pink: a little darker right where it meets the tooth, paler on the firm band, redder in soft clouds further down
    if (!CAST) { const g = gInfo[i], o = i * gCol.itemSize, meets = 1 - sm(-.1, .8, g.d), cloud = noise2((g.s + 90) / 180, (g.d + 20 + side * 31) / 64, 23) * .6 + noise2((g.s + 90) / 180, (g.d + 20 + side * 31) / 64, 57) * .4 - .5, low = sm(3, 8, g.d); const full = gCol.normalized ? { Uint8Array: 255, Uint16Array: 65535 }[gCol.array.constructor.name] || 1 : 1; gum0.col[o] *= 1 - .10 * meets; gum0.col[o + 1] = Math.min(full, gum0.col[o + 1] * (1 - .26 * meets - .16 * cloud - .07 * low)); gum0.col[o + 2] = Math.min(full, gum0.col[o + 2] * (1 - .22 * meets - .13 * cloud - .05 * low)); } } if (!CAST) { gCol.array.set(gum0.col); gCol.needsUpdate = true; } gums.push({ gPos, gCol, gNor: null, gum0, gInfo, up }); }
readGum(gPos, gCol, gum0, gInfo, 0); gums[0].gNor = gNor;
if (STOOL) { const A = made.up_gum.geometry.attributes; readGum(A.position, A.color, { pos: A.position.array.slice(), col: A.color.array.slice() }, [], 1); gums[1].gNor = A.normal; }
// ---- nobody has the same teeth. They all start from the one model; what a patient's own teeth do differently is a few numbers per tooth (TEETH, below), and the points
// of the model are moved by them: [turned, further out, leaning, wider, along the row, taller], in radians and millimetres. The gum goes along with the tooth that stands in it, and where
// it has drawn back more of the tooth shows. So the phone loads no second model.
// The hand needs to know where the surface is after that. `measure` cuts the moved model along every line across the arch and keeps what lies furthest out, the same way build.py does it.
const ROW = up => up ? window.JAW_UP.teeth : teeth, own = (up, i) => made[(up ? 'up_tooth_' : 'tooth_') + String(i).padStart(2, '0')].geometry;
const nearCol = (line, x, z, a, b) => { let best = a, bd = 1e9; for (let k = a; k <= b; k++) { const d = (line[k].x - x) ** 2 + (line[k].z - z) ** 2; if (d < bd) { bd = d; best = k; } } return best; };
function measure(up, parts) {   // parts: { pos, idx, kind: 1 tooth, 2 gum, from, to: the columns it can be in }
  const line = []; for (let k = 0; k < NS; k++) line.push(arch(S0 + k * DS, up)); const D = [1, 2].map(() => [0, 1].map(() => new Float32Array(NS * NY).fill(-99))), rim = [0, 1].map(() => new Float32Array(NS * NY).fill(-99));
  for (const { pos, idx, kind, near } of parts) { const n = pos.length / 3, at = new Int16Array(n); for (let i = 0; i < n; i++) { const c = near[i]; at[i] = nearCol(line, pos[i * 3], pos[i * 3 + 2], Math.max(0, c - 9), Math.min(NS - 1, c + 9)); }
    const t = [0, 0, 0], q = [0, 0, 0], y = [0, 0, 0], Dk = D[kind - 1];
    for (let f = 0; f < idx.length; f += 3) { const A = idx[f], B = idx[f + 1], C = idx[f + 2], c0 = Math.max(0, Math.min(at[A], at[B], at[C]) - 1), c1 = Math.min(NS - 1, Math.max(at[A], at[B], at[C]) + 1); y[0] = pos[A * 3 + 1]; y[1] = pos[B * 3 + 1]; y[2] = pos[C * 3 + 1];
      for (let c = c0; c <= c1; c++) { const a = line[c]; for (let k = 0; k < 3; k++) { const v = idx[f + k] * 3, dx = pos[v] - a.x, dz = pos[v + 2] - a.z; t[k] = dx * a.nz - dz * a.nx; q[k] = dx * a.nx + dz * a.nz; }
        const s0 = t[0] >= 0, s1 = t[1] >= 0, s2 = t[2] >= 0; if (s0 === s1 && s1 === s2) continue; const lone = s1 === s2 ? 0 : s0 === s2 ? 1 : 2, u = (lone + 1) % 3, w = (lone + 2) % 3, e = t[lone] / (t[lone] - t[u]), g = t[lone] / (t[lone] - t[w]);
        let y1 = y[lone] + (y[u] - y[lone]) * e, q1 = q[lone] + (q[u] - q[lone]) * e, y2 = y[lone] + (y[w] - y[lone]) * g, q2 = q[lone] + (q[w] - q[lone]) * g; if (y1 > y2) { let h = y1; y1 = y2; y2 = h; h = q1; q1 = q2; q2 = h; }
        if (kind === 2) { const j = clamp(Math.floor((y2 - Y0) / DY), 0, NY - 1), o = c * NY + j; if (q2 > -.5 && rim[1][o] < y2) rim[1][o] = y2; if (q2 < .5 && rim[0][o] < y2) rim[0][o] = y2; }
        for (let j = Math.max(0, Math.ceil((y1 - Y0) / DY)), e1 = Math.min(NY - 1, Math.floor((y2 - Y0) / DY)); j <= e1; j++) { const v = q1 + (q2 - q1) * (Y0 + j * DY - y1) / (y2 - y1 || 1), o = c * NY + j; if (v > -.5 && v < 12 && v > Dk[1][o]) Dk[1][o] = v; if (v < .5 && v > -12 && -v > Dk[0][o]) Dk[0][o] = -v; } } } }
  return mapOf([0, 1].map(side => { const T1 = D[0][side], G1 = D[1][side], n = NS * NY, q = new Float32Array(n), k = new Array(n), g = new Float32Array(NS); for (let o = 0; o < n; o++) { const gum = G1[o] >= T1[o]; k[o] = T1[o] < -90 && G1[o] < -90 ? '0' : gum ? '2' : '1'; q[o] = 100 * Math.max(T1[o], G1[o]); }
    for (let c = 0; c < NS; c++) { let j = 0; while (j < NY && k[c * NY + j] === '2') j++; const o = c * NY + j; let at = Y0 + (j - .5) * DY; if (j > 0 && j < NY) { const a = G1[o - 1] - T1[o - 1], b = G1[o] - T1[o]; if (T1[o - 1] > -90 && G1[o] > -90) at = Y0 + (j - 1 + clamp(a / (a - b || 1), 0, 1)) * DY; else if (rim[side][o - 1] > -90) at = rim[side][o - 1]; } g[c] = at * 100; } return { q, k, g }; })); }
// `by`: tooth number (0 to 13, from the patient's right to the left) and what it does. back: how far the gum has drawn back, in millimetres. worn: how much is ground off the edges. low and up: the two rows
const JAWS = [];   // the two rows as they come from the model, and the patients worked out so far
if (!CAST) for (const up of STOOL ? [0, 1] : [0]) { const line = []; for (let k = 0; k < NS; k++) line.push(arch(S0 + k * DS, up)); const near = (pos, a, b) => { const out = new Int16Array(pos.length / 3); for (let i = 0; i < out.length; i++) out[i] = nearCol(line, pos[i * 3], pos[i * 3 + 2], a, b); return out; }, G = gums[up], geo = up ? made.up_gum.geometry : gumGeo;
  const row = ROW(up).map((t, i) => { const g = own(up, i), pos = g.attributes.position.array.slice(), c = (t.s - S0) / DS, r = (t.w / 2 + 4) / DS; return { g, pos, nor: g.attributes.normal.array.slice(), idx: g.index.array, near: near(pos, Math.max(0, Math.floor(c - r)), Math.min(NS - 1, Math.ceil(c + r))) }; });
  const pos = G.gum0.pos.slice(), nor = geo.attributes.normal.array.slice(), smooth = p => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setIndex(geo.index); g.computeVertexNormals(); return g.attributes.normal.array; };
  JAWS[up] = { up, row, gum: { pos, nor, idx: geo.index.array, geo, near: near(pos, 0, NS - 1), smooth, was: null }, on: 'plain', got: new Map([['plain', { teeth: row, gum: { pos, nor }, map: [MAP[2 * up], MAP[2 * up + 1]], row: ROW(up) }]]) }; }
function bend(J, name, L) { let S = J.got.get(name); if (S || !L) return S; const up = J.up, row = ROW(up), { by = {}, back = 0, worn = 0 } = L, B = i => by[i] || [0, 0, 0, 1, 0, 0];
  const teeth2 = J.row.map((o, i) => { const [yaw, step, tip, wider, slide, taller0] = B(i), taller = taller0 - worn * (i > 2 && i < 11 ? 1 : .5); if (!by[i] && !taller) return o; const a = arch(row[i].s, up), cy = Math.cos(yaw), sy = Math.sin(yaw), pos = new Float32Array(o.pos.length), nor = new Float32Array(o.pos.length);
    for (let k = 0; k < pos.length; k += 3) { const dx = o.pos[k] - a.x, dz = o.pos[k + 2] - a.z, y0 = o.pos[k + 1], X0 = (dx * a.nz - dz * a.nx) * wider, Z0 = dx * a.nx + dz * a.nz, grow = y0 > 4.5 ? 1 + taller / 8 : 1, y = y0 > 4.5 ? 4.5 + (y0 - 4.5) * grow : y0, X = X0 * cy + Z0 * sy + (y - 4.5) * tip + slide, Z = -X0 * sy + Z0 * cy + step; pos[k] = a.x + X * a.nz + Z * a.nx; pos[k + 1] = y; pos[k + 2] = a.z - X * a.nx + Z * a.nz;
      const nx = (o.nor[k] * a.nz - o.nor[k + 2] * a.nx) / wider, nz = o.nor[k] * a.nx + o.nor[k + 2] * a.nz, NX = nx * cy + nz * sy, NZ = -nx * sy + nz * cy, ny = o.nor[k + 1] / grow - tip * NX, l = Math.hypot(NX, ny, NZ) || 1; nor[k] = (NX * a.nz + NZ * a.nx) / l; nor[k + 1] = ny / l; nor[k + 2] = (-NX * a.nx + NZ * a.nz) / l; }
    return { g: o.g, pos, nor, idx: o.idx, near: o.near }; });
  const drift = s => { let d = 0; for (const i in by) { const t = row[i]; d += by[i][1] * Math.exp(-(((s - t.s - by[i][4]) / (.42 * t.w)) ** 2)); } return d; }, G = J.gum, info = gums[up].gInfo, pos = G.pos.slice(), low = s => back * (.72 + .28 * Math.sin(s * .55 + 2 * up));
  for (let i = 0; i < info.length; i++) { const k = i * 3, a = arch(info[i].s, up), x = G.pos[k], y = G.pos[k + 1], z = G.pos[k + 2], s = info[i].s + (x - a.x) * a.nz - (z - a.z) * a.nx, d = .6 * drift(s) * sm(.8, 4.6, y); pos[k] += a.nx * d; pos[k + 2] += a.nz * d; if (back) pos[k + 1] -= low(s) * sm(-.5, 4.2, y); }
  if (!G.was) G.was = G.smooth(G.pos.slice()); const now = G.smooth(pos), nor = G.nor.slice(); for (let i = 0; i < nor.length; i += 3) { const a = nor[i] + now[i] - G.was[i], b = nor[i + 1] + now[i + 1] - G.was[i + 1], c = nor[i + 2] + now[i + 2] - G.was[i + 2], l = Math.hypot(a, b, c) || 1; nor[i] = a / l; nor[i + 1] = b / l; nor[i + 2] = c / l; }
  S = { teeth: teeth2, gum: { pos, nor }, map: measure(up, teeth2.map(o => ({ ...o, kind: 1 })).concat([{ pos, idx: G.idx, near: G.near, kind: 2 }])), row: row.map((t, i) => ({ ...t, s: t.s + B(i)[4], w: t.w * B(i)[3] * Math.cos(B(i)[0]) })) }; J.got.set(name, S); return S; }
const mouthKey = () => JAWS.map(J => J.on).join();
function setJaw(name) { for (const J of JAWS) { const L = TEETH[name] && TEETH[name][J.up ? 'up' : 'low'], key = L ? name : 'plain'; if (key === J.on) continue; const S = bend(J, key, L), up = J.up, G = gums[up]; J.on = key; MAP[2 * up] = S.map[0]; MAP[2 * up + 1] = S.map[1]; G.gum0.pos = S.gum.pos;
    S.teeth.forEach((o, i) => { const g = J.row[i].g; g.attributes.position.array.set(o.pos); g.attributes.normal.array.set(o.nor); g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; g.computeBoundingSphere(); });
    for (const m of ROWS) if (m.parent === jaws[up]) { m.geometry.attributes.position.needsUpdate = m.geometry.attributes.normal.needsUpdate = true; m.geometry.computeBoundingSphere(); }
    G.gPos.array.set(S.gum.pos); G.gNor.array.set(S.gum.nor); G.gPos.needsUpdate = G.gNor.needsUpdate = true; for (let i = 0; i < G.gInfo.length; i++) G.gInfo[i].d = gumAt(G.gInfo[i].side, G.gInfo[i].s) - S.gum.pos[i * 3 + 1];
    const list = up ? GAPS2 : GAPS; list.splice(0, list.length, ...gapsOf(S.row)); } }
function paintGum() { if (!trying) for (const g of gums) paintOne(g.gPos, g.gCol, g.gNor, g.gum0, g.gInfo, g.up); }
function paintOne(gPos, gCol, gNor, gum0, gInfo, up) {
  const pos = gPos.array, col = gCol.array, nor = gNor.array, cs = gCol.itemSize; pos.set(gum0.pos); col.set(gum0.col);
  const zones = sore.concat(red, nicked).filter(z => z.k > 0 && z.pl.side >> 1 === up);
  // sore gum is reddest right at the edge where the tartar sits, and fades downwards in an uneven arc, not in a stripe
  if (zones.length) for (let i = 0; i < gInfo.length; i++) { const g = gInfo[i], down = Math.max(0, g.d) / 4.1; if (down > 1.3) continue; const uneven = .09 * Math.sin(g.s * 1.9 + g.side * 2) + .06 * Math.sin(g.s * 4.3 + g.d * 1.7); let w = 0;
    for (const z of zones) if (z.pl.side === g.side) w = Math.max(w, z.k * (1 - sm(.1, 1.12, Math.hypot((g.s - (z.a + z.b) / 2) / ((z.b - z.a) / 2 + 3.4), down) + uneven)));
    if (w <= 0) continue; const rim = w * (1 - sm(0, 1.5, g.d));
    col[i * cs] *= 1 - .1 * w - .05 * rim; col[i * cs + 1] *= 1 - .46 * w - .12 * rim; col[i * cs + 2] *= 1 - .42 * w - .10 * rim;
    pos[i * 3] += nor[i * 3] * .62 * w; pos[i * 3 + 1] += nor[i * 3 + 1] * .62 * w; pos[i * 3 + 2] += nor[i * 3 + 2] * .62 * w; }
  gPos.needsUpdate = gCol.needsUpdate = true;
}

// ---- the six places. Inside places are worked in the mirror; outside places you see directly.
// Left and right are the patient's, as on every dental chart: you sit facing them, so their left is on your right.
const PLACES = [
  { name: 'Front teeth, outside', short: 'Front, outside', side: 1, lo: -11.6, hi: 11.6, span: 30, mid: 0, count: 5 },
  { name: 'Front teeth, inside', short: 'Front, inside', side: 0, lo: -11.6, hi: 11.6, span: 28.6, mid: 0, count: 9, off: 16, my: 12, tilt: .34 },
  { name: 'Back teeth on the patient\u2019s left, outside', short: 'Left, outside', side: 1, lo: 12.6, hi: 52.6, span: 38, mid: 32, count: 6 },
  { name: 'Back teeth on the patient\u2019s left, inside', short: 'Left, inside', side: 0, lo: 12.6, hi: 52.6, span: 36, mid: 32, count: 7, off: 20, my: 15.5, tilt: .2 },
  { name: 'Back teeth on the patient\u2019s right, outside', short: 'Right, outside', side: 1, lo: -52.6, hi: -12.6, span: 38, mid: -32, count: 6 },
  { name: 'Back teeth on the patient\u2019s right, inside', short: 'Right, inside', side: 0, lo: -52.6, hi: -12.6, span: 36, mid: -32, count: 7, off: 20, my: 15.5, tilt: .2 },
];
// From the stool. You are right-handed and sit between nine o'clock (beside the patient) and twelve o'clock (behind the head); the patient turns the head and lifts or drops
// the chin for you. So for every group of teeth there is one direction you can really look from. eye: that direction in the room (x to your right, y to the ceiling, z towards
// you at twelve). Where the teeth face away from it you need the mirror: behind the lower front teeth and on the whole inside of the upper row. The inside of the lower back
// teeth you see directly, from across the mouth. Checked against published seating charts for right-handed clinicians; they differ a little from school to school.
// part: 0 front, 1 the patient's left, 2 the patient's right. mir: seen in the mirror, off and my: how far from the teeth it is held, towards the throat and towards the biting edge.
if (STOOL) { const part = ['front', 'left', 'right'], set = [
    [[.10, .72, .69], 38], [[.06, .74, .67], 38, 17, 6], [[-.56, .70, .44], 44], [[.70, .62, .36], 44], [[.56, .70, .44], 44], [[-.70, .62, .36], 44],
    [[.08, .80, .60], 42], [[.05, .93, .36], 42, 17, 9], [[-.62, .66, .42], 46], [[.16, .93, .33], 44, 17, 11], [[.62, .66, .42], 46], [[-.10, .94, .33], 44, 17, 11]];
  const UPPER = [3, 2, 4, 2, 4, 2], f = 15.2;   // tartar gathers most on the cheek side of the upper back teeth and behind the lower front teeth, next to where the saliva comes in
  for (let i = 0; i < 6; i++) { const q = PLACES[i], k = i >> 1, lo = k === 0 ? -f : k === 1 ? f + 1 : -53, hi = k === 0 ? f : k === 1 ? 53 : -f - 1; PLACES.push({ name: 'Upper ' + q.name[0].toLowerCase() + q.name.slice(1), side: q.side + 2, lo, hi, mid: k ? Math.sign(lo) * 33 : 0, count: UPPER[i] }); q.name = 'Lower ' + q.name[0].toLowerCase() + q.name.slice(1); }
  PLACES.forEach((pl, i) => { const [eye, span, off, my] = set[i]; Object.assign(pl, { eye: V(...eye).normalize(), span, mir: !!off, off, my, short: (i > 5 ? 'Upper ' : 'Lower ') + part[(i % 6) >> 1] }); }); }
PLACES.forEach((pl, i) => { pl.up = pl.side >> 1; pl.part = (i % 6) >> 1; pl.size = pl.part ? 1.3 : 1; if (!STOOL) { pl.mir = pl.side === 0; pl.size = pl.span / 28.6; } pl.hold = STOOL && pl.side === 3 && pl.part > 0; pl.hook = pl.mir && i !== 11; pl.grip = i === 11 ? [-1, .15] : [-.8, pl.up ? .45 : -.5]; });   // hook: the tool that reaches over the teeth. At the upper right a right hand comes straight out of the mouth

// ---- the mouth mirror. It sits behind the teeth you are working on and turns with you.
const MX = new T.Matrix4(), R = 12, rig = new T.Group(), disc = new T.Group(); rig.add(disc); rig.visible = false; scene.add(rig);
const rt = new T.WebGLRenderTarget(768, 768, { samples: 4, stencilBuffer: true });      // the stencil is not used. It brings 24 bits of depth instead of 16; with 16, tongue and floor met in little steps in the mirror. A depth texture would do the same, but a phone would have to write it out to memory
 rt.texture.encoding = T.sRGBEncoding;
const glassMat = new T.ShaderMaterial({ uniforms: { map: { value: rt.texture }, vp: { value: new T.Matrix4() }, fog: { value: 0 } },  // each point of the glass shows what the camera behind the mirror sees through that point
  vertexShader: 'uniform mat4 vp; varying vec4 vq; varying vec2 vl;\nvoid main() { vec4 w = modelMatrix * vec4(position, 1.0); vq = vp * w; vl = position.xy; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: 'uniform sampler2D map; uniform float fog; varying vec4 vq; varying vec2 vl;\nfloat h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }\nvoid main() { vec3 c = texture2D(map, vq.xy / vq.w * .5 + .5).rgb * vec3(1.1, 1.105, 1.1);\n  float spots = smoothstep(.5, .72, n(vl * .8) * .7 + n(vl * 2.6) * .3); c = mix(c, vec3(.72, .74, .82), clamp(fog * (.3 + .65 * spots), 0., .9));\n  gl_FragColor = vec4(c, 1.0);\n#include <encodings_fragment>\n}' });
{ const glass = new T.Mesh(new T.CircleGeometry(R, 72), glassMat); glass.position.z = .05; disc.add(glass); made.mirror_frame.material = steel.clone(); Object.assign(made.mirror_frame.material, { roughness: .2, envMapIntensity: 2.2 });
  { // the rim was turned on a lathe: fine rings that spread the light across it
    const P = made.mirror_frame.geometry.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = Math.min(13.4, Math.hypot(P.getX(i), P.getY(i))) / 3.2; uv[i * 2 + 1] = .5 + .5 * Math.sin(Math.atan2(P.getY(i), P.getX(i))); } made.mirror_frame.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
    Object.assign(made.mirror_frame.material, { bumpMap: relief(256, 64, (u, v) => .5 * noise2(u, .3, 64) + .3 * noise2(u, .7, 128) + .2 * noise2(u, v, 9)), bumpScale: .05 }); } disc.add(made.mirror_frame, made.mirror_handle);
  // its back, which you look at while it holds the cheek away: a shallow steel cap, turned on a lathe, with a step near the rim. The fine rings draw the light out into a bright fan
  const turned = new T.LatheGeometry([[0, -3.3], [3, -3.22], [6, -2.98], [8.6, -2.6], [9.6, -2.36], [9.9, -2.5], [10.3, -2.5], [10.7, -2.2], [11.9, -1.75], [12.6, -1.2]].map(q => new T.Vector2(...q)), 72); turned.rotateX(Math.PI / 2); { const n = turned.attributes.position, uv = turned.attributes.uv; for (let i = 0; i < n.count; i++) uv.setXY(i, Math.hypot(n.getX(i), n.getY(i)) / 6, Math.atan2(n.getY(i), n.getX(i)) / 6.3); }
  const cap = new T.Mesh(turned, new T.MeshStandardMaterial({ color: 0xbdbcb8, roughness: .34, metalness: 1, envMapIntensity: 1.5, side: T.DoubleSide, bumpMap: relief(256, 8, u => .5 + .5 * (noise2(u, .3, 61) - .5) + .4 * (noise2(u, .7, 120) - .5)), bumpScale: .06 })); cap.material.onBeforeCompile = sh => { sh.vertexShader = 'varying vec3 vCap, vRnd;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCap = normalize( normalMatrix * vec3( 0., 0., -1. ) ); vRnd = normalMatrix * vec3( -position.y, position.x, 0. );'); sh.fragmentShader = 'varying vec3 vCap, vRnd;\n' + sh.fragmentShader.replace('#include <output_fragment>', 'vec3 along = normalize( vRnd + 1e-4 ), half2 = normalize( normalize( vViewPosition ) + normalize( vec3( -.35, .6, .7 ) ) ); float fan = pow( max( 0., 1. - pow( dot( along, half2 ), 2. ) ), 26. ); outgoingLight *= .74 + .75 * fan;\n#include <output_fragment>'); }; cap.receiveShadow = true; disc.add(cap); }  // the frame and handle come from the model file; the glass is drawn here
const M = V(), N = V(0, 0, 1), glassPlane = new T.Plane(), cut = new T.Vector4(), cutQ = new T.Vector4();

// ---- the three tools. The tip is the point you steer; the rest moves with it. Each has a shape for reaching over the teeth and one for the outside.
const tool = new T.Group(); tool.visible = false; scene.add(tool);
const KINDS = ['probe', 'scaler', 'polisher', 'spray'], shapes = {};
// The suction is a soft clear tube with a coloured cap full of slots. Nobody has to hold it: it is bent over the corner of the mouth and hangs there, with its cap in the water. What it takes up runs through it.
const tubeMat = new T.MeshPhysicalMaterial({ color: 0xe9f1ef, roughness: .22, metalness: 0, transparent: true, opacity: .42, envMapIntensity: .9, clearcoat: .6, clearcoatRoughness: .2, depthWrite: false }), capMat = new T.MeshStandardMaterial({ color: RING.suction, roughness: .42, envMapIntensity: .5 }), slotMat = new T.MeshStandardMaterial({ color: 0x0f3a37, roughness: .8 });
const flowMat = new T.MeshStandardMaterial({ color: 0xcfe6ea, roughness: .3, transparent: true, opacity: 0, depthWrite: false, alphaMap: (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 32; const x = c.getContext('2d'); x.fillStyle = '#3a3a3a'; x.fillRect(0, 0, 256, 32); const d = dice(41); for (let i = 0; i < 46; i++) { const a = d() * 256, b = d() * 32, q = 2 + d() * 7; x.fillStyle = 'rgba(255,255,255,' + (.35 + .6 * d()) + ')'; for (const o of [-256, 0, 256]) { x.beginPath(); x.ellipse(a + o, b, q * 1.8, q * .7, 0, 0, 7); x.fill(); } } const m = new T.CanvasTexture(c); m.wrapS = m.wrapT = T.RepeatWrapping; m.repeat.set(9, 1); return m; })() });
function suctionTube(g) { const pts = [[17, -36, 30], [18.5, -24, 30], [22, -8, 32], [27, 12, 36], [32, 29, 39.5], [38, 39.5, 40.5], [47, 40, 41.5], [60, 29, 44], [78, 8, 50], [100, -18, 60], [130, -50, 76]].map(q => V(...q).sub(V(17, -36, 30))), line = new T.CatmullRomCurve3(pts, false, 'centripetal');
  const put = (geo, mat, order) => { const m = new T.Mesh(geo, mat); m.castShadow = mat === capMat; m.renderOrder = order || 0; g.add(m); return m; };
  put(new T.TubeGeometry(line, 96, 2.35, 16), tubeMat, 3); put(new T.TubeGeometry(line, 96, .32, 6), steel, 0); put(new T.TubeGeometry(line, 96, 1.75, 10), flowMat, 2);
  const cap = new T.Group(), rad = [[0, -1.2], [1.5, -1.1], [2.5, -.5], [2.95, .5], [3, 1.6], [3, 6.4], [2.75, 7.2], [2.4, 7.5]].map(q => new T.Vector2(...q)); cap.add(Object.assign(new T.Mesh(new T.LatheGeometry(rad, 24), capMat), { castShadow: true }));
  for (let i = 0; i < 8; i++) { const s = new T.Mesh(new T.BoxGeometry(.75, 4.1, .5), slotMat), a = i * Math.PI / 4; s.position.set(Math.sin(a) * 2.85, 3.4, Math.cos(a) * 2.85); s.rotation.y = a; cap.add(s); } cap.quaternion.setFromUnitVectors(V(0, 1, 0), line.getTangent(0.01)); g.add(cap); }
for (const kind of KINDS) for (const inner of [0, 1]) {
  const g = new T.Group(), z = inner ? -1 : 1, last = inner ? V(5, 15, 9) : V(3.6, 2.2, 9.5), dir = (inner ? V(65, 2, 25) : V(56, -3, 44)).sub(last).normalize();
  for (const name in made) if (name.startsWith('shank_' + kind + '_' + inner)) g.add(made[name]);
  // the handle leaves low and to the right, so it never covers what you work on. It is one shape, set onto every tool, with that tool's ring.
  const h = new T.Group(), hr = made.handle_ring.clone(); hr.material = ringMats[kind]; h.add(made.handle.clone(), hr); if (STOOL) { const g2 = made.handle.geometry, more = made.handle.clone(); g2.computeBoundingBox(); more.position.z += g2.boundingBox.max.z - g2.boundingBox.min.z - .6; h.add(more); }   // a real instrument is as long as a pencil. From the stool its far end stays outside the picture, in your hand
  h.position.copy(last).addScaledVector(dir, 5); h.quaternion.setFromUnitVectors(V(0, 0, 1), dir); g.add(h);
  if (kind === 'spray') { const m = new T.Mesh(new T.ConeGeometry(1.9, 2.9, 20, 1, true), mistMat); m.rotation.x = z * Math.PI / 2; m.position.z = -z * 1.45; m.visible = false; g.add(m); g.mist = m; }  // the mist only shows while you spray
  g.visible = false; tool.add(g); shapes[kind + inner] = g;
}
// ---- the tray. The tools you are not holding lie on it in front of the model, working ends toward the mouth, the way they are set out for a cleaning.
const rest = {}, TRAY = -14;
{ const lay = (thing, dir, face, place) => {   // turn a tool so its handle points at you, roll it until it lies flat (or, for the mirror, glass up), and set it down
    const hold = new T.Group(), align = new T.Quaternion().setFromUnitVectors(dir, V(0, 0, 1)), box = new T.Box3(); let best = null; hold.add(thing); scene.add(hold);
    for (let i = 0; i < 24; i++) { const roll = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), i * Math.PI / 12); hold.quaternion.copy(roll).multiply(align); hold.position.set(0, 0, 0); hold.updateMatrixWorld(true); box.setFromObject(hold, true);
      const score = face ? face.clone().applyQuaternion(hold.quaternion).y : box.min.y; if (!best || score > best.score) best = { score, q: hold.quaternion.clone() }; }
    hold.quaternion.copy(best.q); hold.updateMatrixWorld(true); box.setFromObject(hold, true); place(hold, box); return hold; };
  KINDS.forEach((kind, i) => { const c = shapes[kind + '0'].clone(true); c.visible = true; c.rotation.set(0, 0, 0); c.position.set(0, 0, 0); for (const k of c.children.slice()) if (k.material === mistMat) c.remove(k);
    const dir = V(56, -3, 44).sub(V(3.6, 2.2, 9.5)).normalize();
    rest[kind] = lay(c, dir, null, (h, b) => h.position.set(-3 + i * 9.5 - (b.min.x + b.max.x) / 2, TRAY - b.min.y, 60 - b.min.z)); });
  const a = Math.atan2(.34, .94), loc = (x, y, z) => V(x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)), out = V(-.62, .78, 0).normalize().multiplyScalar(R + .8);
  const dir = out.clone().add(loc(-46, 40, 70)).sub(out.clone().add(loc(-9, 13, 16))).normalize(), m = new T.Group(), pane = new T.Mesh(new T.CircleGeometry(R, 48), new T.MeshStandardMaterial({ color: 0xe6ebf2, roughness: .06, metalness: 1, envMapIntensity: 1.2 }));
  pane.position.z = .06; pane.receiveShadow = true; m.add(made.mirror_frame.clone(), made.mirror_handle.clone(), pane);
  rest.mirror = lay(m, dir, V(0, 0, 1), (h, b) => h.position.set(-12 - b.max.x, TRAY - b.min.y, 60 - b.min.z)); }
for (const k in rest) rest[k].traverse(o => { if (o.isMesh && o.geometry !== made.handle.geometry && !/^(shank_[a-z]+_0|mirror_frame|mirror_handle)$/.test(o.name)) o.castShadow = false; });   // the rings and marks lie within the shadow of their handle
{ // the soft shadow where the base stands on the tray
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), k = 256 / 120, P = (px, pz) => [128 + px * k, 128 + pz * k + 4000];
  x.shadowColor = 'rgba(0,0,0,.62)'; x.shadowBlur = 16; x.shadowOffsetY = -4000; x.beginPath(); x.moveTo(...P(-24, -17)); x.lineTo(...P(24, -17)); x.lineTo(...P(35, -6)); x.lineTo(...P(35, 14)); x.bezierCurveTo(...P(35, 40), ...P(17, 47), ...P(0, 47)); x.bezierCurveTo(...P(-17, 47), ...P(-35, 40), ...P(-35, 14)); x.lineTo(...P(-35, -6)); x.closePath(); x.fill();
  const m = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(0, TRAY + .04, 0); m.name = 'contact'; scene.add(m); }
const TABLE = scene.children.filter(o => o.name === 'contact');
// ---- a glint of light where a stain has just been polished away
const glintTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.16, 'rgba(255,255,255,.75)'); g.addColorStop(.5, 'rgba(226,216,255,.16)'); g.addColorStop(1, 'rgba(226,216,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineCap = 'round'; for (const [a, len, w] of [[0, 30, 2.2], [Math.PI / 2, 30, 2.2], [Math.PI / 4, 15, 1.2], [-Math.PI / 4, 15, 1.2]]) { x.lineWidth = w; x.beginPath(); x.moveTo(32 - Math.cos(a) * len, 32 - Math.sin(a) * len); x.lineTo(32 + Math.cos(a) * len, 32 + Math.sin(a) * len); x.stroke(); } return new T.CanvasTexture(c); })();
let glints = [];
function glint(p) { const sp = new T.Sprite(new T.SpriteMaterial({ map: glintTex, transparent: true, depthTest: false, opacity: 0 })); sp.position.copy(p); sp.life = 0; sp.renderOrder = 6; scene.add(sp); glints.push(sp); }

// ---- water you can see: the spray throws small drops at the tooth, and they splash and fall. Each drop has a blue rim, so it shows on a white tooth.
const DROPS = 180, dropAt = new Float32Array(DROPS * 3).fill(9999), drops = Array.from({ length: DROPS }, () => ({ life: 0, hit: 0, vel: V(), out: V() })), dv = V();
const dropGeo = new T.BufferGeometry(); dropGeo.setAttribute('position', new T.BufferAttribute(dropAt, 3));
const dropPts = new T.Points(dropGeo, new T.PointsMaterial({ size: 2.1, transparent: true, depthWrite: false, map: (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(13, 12, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.3, 'rgba(190,226,250,.9)'); g.addColorStop(.72, 'rgba(84,150,222,.85)'); g.addColorStop(.9, 'rgba(60,120,200,.5)'); g.addColorStop(1, 'rgba(60,120,200,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new T.CanvasTexture(c); })() }));
dropPts.frustumCulled = false; scene.add(dropPts); let dropNext = 0;
// The air: water that hits a tooth under pressure turns into fine mist, which hangs in the lamp light for a moment and is drawn off. Soft, thin puffs that grow and fade; they never hide the teeth.
const MIST = (() => { const N = 44, pos = new Float32Array(N * 3), look = new Float32Array(N * 2), p = [], g = new T.BufferGeometry(); for (let i = 0; i < N; i++) p.push({ life: 0, of: 1, v: V(), at: V() }); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('look', new T.BufferAttribute(look, 2));
  const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tall: { value: 900 } }, vertexShader: 'attribute vec2 look; uniform float tall; varying float a; void main() { a = look.y; vec4 m = modelViewMatrix * vec4( position, 1. ); gl_Position = projectionMatrix * m; gl_PointSize = look.x * tall * projectionMatrix[ 1 ][ 1 ] * .5 / - m.z; }',
    fragmentShader: 'varying float a; void main() { float d = length( gl_PointCoord - .5 ) * 2., s = 1. - smoothstep( 0., 1., d ); if ( a * s < .002 ) discard; gl_FragColor = vec4( .80, .86, .88, a * s * s );\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}' });
  const m = new T.Points(g, mat); m.frustumCulled = false; m.visible = false; m.renderOrder = 6; scene.add(m); let next = 0, due = 0, alive2 = 0;
  return { get on() { return alive2 > 0; }, puff(at, back, dt) { for (due += dt * 30; due >= 1; due--) { const q = p[next]; next = (next + 1) % N; q.of = .7 + Math.random() * .7; q.life = q.of; q.at.copy(at).addScaledVector(back, 1.5); q.v.copy(back).multiplyScalar(9 + 12 * Math.random()); q.v.x += (Math.random() - .5) * 22; q.v.y += (Math.random() - .5) * 16; q.v.z += (Math.random() - .5) * 22; } },
    step(dt) { alive2 = 0; for (let i = 0; i < N; i++) { const q = p[i]; if (q.life > 0) { q.life -= dt; q.v.multiplyScalar(Math.exp(-dt * 2.4)); q.v.y += dt * 9; q.at.addScaledVector(q.v, dt); alive2++; } const k = 1 - Math.max(0, q.life) / q.of; q.at.toArray(pos, i * 3); look[i * 2] = 3 + 13 * Math.sqrt(k); look[i * 2 + 1] = q.life > 0 ? .15 * Math.min(1, k * 7) * (1 - k) : 0; } if (m.visible = alive2 > 0) { g.attributes.position.needsUpdate = g.attributes.look.needsUpdate = true; r.getDrawingBufferSize(size2); mat.uniforms.tall.value = size2.y; } } }; })(), size2 = new T.Vector2();
function spout(from, to) { for (let n = 0; n < 4; n++) { const d = drops[dropNext], i = dropNext * 3; dropNext = (dropNext + 1) % DROPS; d.life = .5 + Math.random() * .2; d.hit = from.distanceTo(to) / 60; d.out.copy(from).sub(to).normalize();
  d.vel.copy(d.out).multiplyScalar(-60).add(dv.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(16)); dropAt[i] = from.x; dropAt[i + 1] = from.y; dropAt[i + 2] = from.z; } }
let rains = false;
function rain(dt) { let live = false; for (let k = 0; k < DROPS; k++) { const d = drops[k]; if (d.life <= 0) continue; live = true; const i = k * 3; d.life -= dt;
    if (d.hit > 0) { d.hit -= dt; if (d.hit <= 0) d.vel.copy(d.out).multiplyScalar(2 + Math.random() * 7).add(dv.set(Math.random() - .5, Math.random() * .5, Math.random() - .5).multiplyScalar(11)); } else d.vel.y -= 75 * dt;
    dropAt[i] += d.vel.x * dt; dropAt[i + 1] += d.vel.y * dt; dropAt[i + 2] += d.vel.z * dt; if (d.life <= 0) dropAt[i + 1] = 9999; }
  rains = live; if (live) dropGeo.attributes.position.needsUpdate = true; }
// ---- the water that stays in the mouth. Somebody who lies on their back holds it at the back of the throat: it runs there from every tooth, rises while you spray, and has to be taken
// away again. The suction does that by itself, as it does in a real chair. wet: 0 dry, 1 as much as anybody can hold. It is one level surface; cheeks, tongue and teeth stand in it and cut its edge.
const POOL = { throat: -63, dry: -40.5, full: -9 }, levelOf = w => { const y = POOL.dry + (POOL.full - POOL.dry) * Math.pow(clamp(w, 0, 1.1), .72); return POOL.throat + (y - POOL.throat) * sm(0, .2, w); };      // the first water disappears down the throat; only then does it rise where you see it
 let wet = 0, sucking = 0, stir = 0;
const waveMap = relief(256, 256, (u, v) => .5 + .5 * (noise2(u, v, 5) - .5) + .35 * (noise2(u, v, 11) - .5) + .12 * (noise2(u, v, 23) - .5));
const froth = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), d = dice(77); x.fillStyle = 'rgb(46,46,46)'; x.fillRect(0, 0, 512, 512); for (let n = 0; n < 15; n++) { const a = d() * 512, b = d() * 512, many = 8 + d() * 26; for (let i = 0; i < many; i++) { const q = 1 + d() * d() * 5, px = a + (d() + d() - 1) * 46, py = b + (d() + d() - 1) * 30; x.lineWidth = .9; x.strokeStyle = 'rgba(255,255,255,' + (.35 + .5 * d()) + ')'; x.fillStyle = 'rgba(190,190,190,.35)'; x.beginPath(); x.arc(px, py, q, 0, 7); x.fill(); x.stroke(); } } const m = new T.CanvasTexture(c); m.wrapS = m.wrapT = T.RepeatWrapping; m.anisotropy = 4; return m; })();
const poolMat = new T.MeshPhysicalMaterial({ color: 0xb07a78, roughness: .06, metalness: 0, ior: 1.33, transparent: true, opacity: .6, alphaMap: froth, envMapIntensity: 1.6, bumpMap: waveMap, bumpScale: .12, depthWrite: false });
const WAVES = { value: new T.Vector2(0, .02) };
poolMat.onBeforeCompile = sh => { sh.uniforms.waves = WAVES; sh.vertexShader = 'varying vec3 vSea;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vSea = ( modelMatrix * vec4( transformed, 1. ) ).xyz;');
  sh.fragmentShader = 'varying vec3 vSea; uniform vec2 waves;\n' + sh.fragmentShader.replace('#include <output_fragment>', `vec2 q = vSea.xz; float tm = waves.x; vec2 tilt = .5 * vec2( .31, .17 ) * cos( dot( q, vec2( .31, .17 ) ) + tm ) + .5 * vec2( -.16, .44 ) * cos( dot( q, vec2( -.16, .44 ) ) - 1.3 * tm ) + .3 * vec2( .83, -.52 ) * cos( dot( q, vec2( .83, -.52 ) ) + 2.1 * tm );
    vec3 up = normalize( vec3( tilt.x * waves.y, 1., tilt.y * waves.y ) ), toLamp = normalize( vec3( 38., 300., -172. ) - vSea ), toEye = normalize( cameraPosition - vSea ); float miss = length( up - normalize( toLamp + toEye ) ); totalSpecular += vec3( 1., .98, .94 ) * ( .8 * ( 1. - smoothstep( .012, .022, miss ) ) + .10 * ( 1. - smoothstep( .02, .16, miss ) ) );
    float shine = clamp( dot( totalSpecular, vec3( .55 ) ), 0., 1. ); outgoingLight = mix( totalDiffuse, totalSpecular / max( shine, .02 ), shine / max( .001, shine + diffuseColor.a ) ); diffuseColor.a = clamp( diffuseColor.a + shine, 0., 1. );
#include <output_fragment>`); };   // clear water: you see through it, except where it mirrors a light. The lamp over the chair shows in it as a small bright spot that breaks up when the water moves
const waterTop = new T.Mesh(new T.PlaneGeometry(108, 88), poolMat); waterTop.rotation.x = -Math.PI / 2; waterTop.position.set(0, POOL.dry, 40); waterTop.visible = false; waterTop.renderOrder = 1; scene.add(waterTop);
const tipAt = V(), ejector = new T.Group(); suctionTube(ejector); ejector.visible = false; scene.add(ejector); let ejOn = false, ejIn = 0, ejSide = 1, ejRest = 0;
function flood(dt) { const on = STOOL && inChair && !intro && !drill; if (!on) { waterTop.visible = ejector.visible = ejOn = false; ejIn = sucking = 0; slurp(false); WETTO.value = -99; return; }
  const spraying = pid !== null && kind === 'spray' && view === 'place' && !swap && !free && inHand >= 1 && !ended;
  if (spraying) wet += TUNE.fill * dt; else if (pid !== null && kind === 'polisher' && worked && view === 'place') wet += TUNE.fill * .2 * dt; if (running && !ended && seen.size) wet += TUNE.drool * dt;
  // too much of it, and the suction comes in over the corner of the mouth on the side where you are not working, drinks it up and goes again. You never have to stop for it
  if (!ejOn && ejIn <= 0 && wet > TUNE.enough && !ended) { ejOn = true; ejRest = 0; const x = view === 'place' ? inRoom(place.side, place.mid, 0, 0).x : 0; ejSide = x > 4 ? -1 : 1; if (guided && !did.suck) toast('The suction takes the water.', 2200); did.suck = true; }
  const drawing = ejOn && ejIn >= 1 && wet > .07; if (drawing) wet = Math.max(0, wet - TUNE.draw * dt); else if (ejOn && ejIn >= 1 && (ejRest += dt) > .5 || ended) ejOn = false;
  ejIn = CALMER.matches ? +ejOn : clamp(ejIn + (ejOn ? dt / .7 : -dt / .6), 0, 1); ejector.visible = ejIn > 0; if (ejector.visible) { const k = 1 - smooth5(ejIn); ejector.scale.x = ejSide; ejector.position.set(ejSide * (17 + 52 * k * k), -36 + 74 * k, 30); }
  sucking += ((drawing ? 1 : ejOn && ejIn > .6 ? .25 : 0) - sucking) * (1 - Math.exp(-dt * 9)); slurp(ejOn && ejIn > .6, drawing ? 1 : 0);
  flowMat.opacity = .75 * clamp(sucking * 1.3 - .3, 0, 1); flowMat.alphaMap.offset.x -= dt * 1.7 * sucking;
  if (ended) wet = Math.max(0, wet - dt * .5);
  stir += ((spraying ? 1 : 0) + sucking * .7 - stir) * (1 - Math.exp(-dt * 3)); waveMap.offset.x += dt * (.01 + .1 * stir); waveMap.offset.y += dt * (.006 + .05 * stir); WAVES.value.x += dt * (.5 + 5 * stir); WAVES.value.y = .03 + .16 * Math.min(1, stir);
  waterTop.visible = wet > .012; waterTop.position.y = levelOf(wet); { const k = sm(-46, -22, waterTop.position.y); poolMat.envMapIntensity = .15 + .6 * k; poolMat.opacity = .25 + .14 * k; }   /* it mirrors pink walls and not the bright room, or it looks like a pane of grey glass */ WETTO.value = waterTop.visible ? levelOf(wet) : -99; }
const busyWater = () => MIST.on || ejOn || ejIn > 0 || sucking > .02 || stir > .03;
const ringMat = new T.MeshBasicMaterial({ color: 0x12302f, transparent: true, opacity: 0, depthTest: false });
const ring = new T.Mesh(new T.TorusGeometry(1, .16, 8, 40), ringMat); ring.renderOrder = 5; scene.add(ring);

// ---- the tartar, in its real colour. Most of it you can see. Some sits at the gum edge and stays hidden until the probe finds it.
const lumpGeo = (() => { const g = new T.IcosahedronGeometry(1, 3), p = g.attributes.position; g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(p.count * 4).fill(1), 4));   // stain is shaded by four values a point; without them its shader was built wrong at the start and again, with a hitch, at the first stain
   // a rough crust, flat on the side that lies on the tooth
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .15 * Math.sin(x * 4.1 + y * 2.3) * Math.cos(z * 3.7 + x * 1.9) + .09 * Math.sin(x * 9.3 - y * 7.1 + z * 5.2) + .05 * Math.cos(y * 13.7 + x * 11.9); p.setXYZ(i, x * k, y * k, (z < 0 ? z * .35 : z) * k); } g.computeVertexNormals(); return g; })();
// which way the surface faces at a spot, so a piece of tartar can lie flat on it
const facing = (() => { const a = V(), b = V(), m = new T.Matrix4(), x = V(), y = V();
  return (side, s, yy, out) => { const p = onSurface(side, s, yy, 0), n = a.copy(onSurface(side, s + .5, yy, 0)).sub(p).cross(b.copy(onSurface(side, s, yy + .4, 0)).sub(p)).normalize(), ar = arch(s, side >> 1), o = side & 1 ? 1 : -1;
    if (n.x * ar.nx * o + n.z * ar.nz * o < 0) n.negate(); if (n.x * ar.nx * o + n.z * ar.nz * o < .35) n.set(ar.nx * o, .2, ar.nz * o).normalize();
    x.crossVectors(UP, n).normalize(); y.crossVectors(n, x); return out.setFromRotationMatrix(m.makeBasis(x, y, n)); }; })();
function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// Every mouth has a weak spot, and you can see it in where the tartar sits: behind the lower front teeth, between the teeth, or on the back teeth.
// After a visit you send the patient home with one piece of advice. It works in the spot it points at, so it only helps much if it fits this mouth.
// Every patient also listens in their own way: one does what you say, one does half, one forgets. Told the same thing a second time, each does one step better.
// The patient comes three times. That is the whole patient file: weak spot, how they listen, and how well they now clean each of the three spots.
const LEANS = ['front', 'gaps', 'back'], MIX = { front: [.8, 1.4, .75, .75, .75, .75, .7, .6, .7, .6, .7, .6], gaps: [1.2, .7, 1, 1, 1, 1, 1.1, .8, 1, .9, 1, .9], back: [.7, .5, 1.3, 1.3, 1.3, 1.3, .6, .5, 1.3, 1.2, 1.3, 1.2] };
const gapsOf = row => row.map((t, i, all) => i ? (all[i - 1].s + all[i - 1].w / 2 + t.s - t.w / 2) / 2 : null).filter(g => g !== null), GAPS = gapsOf(teeth), GAPS2 = STOOL ? gapsOf(window.JAW_UP.teeth) : [];
const nearGap = (s, up) => (up ? GAPS2 : GAPS).some(g => Math.abs(g - s) < 1.6);
// The waiting room: eight patients, each written to teach one thing. What the patient says is all the player is told; the mouth shows the rest.
// weak: where this mouth collects tartar. listens: 2 does what you say, 1 does half, 0 forgets. load: how much tartar, against the first patient.
// trait: the one rule this patient changes. tender: a touch of the gum costs double. stain: tea, so more to polish. hidden: half of it sits under the gum.
// crowd: the lower front teeth overlap, and tartar sits in the narrow places between them.
// mask: the gum never shows red, so only what the patient says tells you to check. late: the gum is already sore next to the biggest lumps.
// bridge: in the first visit the tartar behind the lower front teeth has grown into one thick piece across several teeth.
// The wording and the choice of cases are a draft for a dentist or hygienist to correct.
const CASES = [
  { who: 'Anna Keller', chart: 'Tartar behind the lower front teeth.', found: [5, 6, 7, 8], age: 34, at: '08:00', about: 'Teaches at a primary school. The last cleaning was before the second child.', says: 'It has been a while since my last cleaning.', last: 'two years ago', weak: 'front', listens: 2, load: 1, bridge: true },
  { who: 'Jonas Frei', chart: 'The gum bled when it was checked. Nobody wrote down where.', age: 27, at: '08:45', about: 'Cooks in a restaurant kitchen and gets home after midnight.', says: 'My gum bleeds when I brush.', last: 'a year ago', ask: 'What do you see in this mouth?', weak: 'gaps', listens: 1, load: 1.15 },
  { who: 'Marta Lang', chart: 'The front teeth stand crowded.', age: 46, at: '09:30', about: 'Runs a bakery and is up at four every morning.', says: 'I never have much time for brushing.', last: 'three years ago', ask: 'Where would a quick brush miss?', weak: 'gaps', listens: 0, load: 1.3, trait: 'crowd' },
  { who: 'Paul Meier', chart: 'Tender gum. Asked for a break twice.', age: 61, at: '10:15', about: 'Drives a bus. Does not like sitting in this chair.', says: 'My gums are tender. Please be careful.', last: 'a year ago', ask: 'How gently can you work?', weak: 'gaps', listens: 1, load: 1.3, trait: 'tender' },
  { who: 'Lea Huber', chart: 'Dark stains from tea on most teeth.', age: 52, at: '11:00', about: 'Translates at home, with a pot of tea next to the keyboard.', says: 'I drink tea all day.', last: 'eighteen months ago', ask: 'What will that have done to the teeth?', weak: 'back', listens: 2, load: 1.3, trait: 'stain' },
  { who: 'Erik Vogt', chart: 'Nothing found.', age: 39, at: '13:30', about: 'Runs marathons. Came because the reminder card said so.', says: 'Nothing bothers me. I am only here for a check.', last: 'a year ago', ask: 'Is that the whole story?', weak: 'front', listens: 1, load: 1.3, trait: 'hidden' },
  { who: 'Rosa Baum', chart: 'Smokes. The gum is pale and did not bleed.', age: 58, at: '14:15', about: 'Has smoked a pack a day for thirty years.', says: 'I smoke, and my gum never bleeds.', last: 'four years ago', ask: 'Is that good news?', weak: 'gaps', listens: 1, load: 1.3, trait: 'mask' },
  { who: 'Karl Stein', chart: 'No chart. The old practice has closed.', age: 70, at: '15:00', about: 'A retired carpenter who looks after a garden and two grandchildren.', says: 'I have not seen a dentist in ten years.', last: 'ten years ago', ask: 'Where do you begin?', weak: 'back', listens: 1, load: 1.5, trait: 'late' },
];
// Everybody's own teeth, in the numbers of `bend`. A patient who is not in here has the row as it comes from the model.
const TEETH = {
  anna: { low: { by: { 5: [.10, -.25, 0, 1, 0, -.1], 6: [-.10, .30, .02, 1.02, 0, .15], 7: [.05, -.1, 0, 1, 0, 0], 8: [-.12, .2, -.02, 1, 0, .1] } },
    up: { by: { 5: [-.16, -.45, -.03, 1, .1, -.45], 6: [.05, .1, 0, 1, 0, 0], 8: [.10, -.2, .02, 1, 0, -.35] } } },
  jonas: { low: { by: { 4: [.06, .5, 0, 1, 0, .4], 6: [.12, .2, 0, 1, 0, 0], 7: [.10, -.25, 0, 1, 0, .2], 9: [-.05, .55, 0, 1, 0, .4] } },   // a gap between the two upper front teeth
    up: { by: { 4: [.05, .6, .03, 1, -.2, .5], 5: [.06, -.1, .02, .93, -.45, -.3], 6: [-.05, .15, .02, 1, -.62, .1], 7: [.06, .15, -.02, 1, .62, .1], 8: [-.04, -.1, -.02, .93, .45, -.3], 9: [-.05, .6, -.03, 1, .2, .5] } } },
  paul: { low: { back: .9, worn: 1, by: { 5: [.14, .35, .03, 1, .1, -.3], 6: [-.18, -.3, -.03, 1.04, 0, .2], 8: [.20, .25, 0, 1, 0, -.2], 10: [.12, .2, 0, 1, 0, 0] } },
    up: { back: .8, worn: .9, by: { 5: [.14, .3, .04, 1, .1, .1], 6: [-.08, -.1, -.02, 1, 0, -.3], 7: [.03, .15, 0, 1, 0, .1], 9: [.10, .2, -.03, 1, 0, -.4] } } },
  lea: { low: { back: .4, by: { 5: [-.10, .1, 0, 1, 0, .1], 6: [.14, .25, .02, 1.03, 0, 0], 7: [-.14, .3, -.02, 1.03, 0, .1] } },
    up: { back: .4, by: { 4: [.03, .5, 0, 1, 0, .2], 5: [.20, .65, .05, 1.02, .25, -.3], 7: [-.05, 0, 0, 1, 0, .15], 8: [-.15, .45, -.03, 1.02, -.15, -.2] } } },
  erik: { low: { back: .3, by: { 4: [0, .2, 0, 1, 0, .5], 7: [.20, .35, .04, 1.03, 0, .3], 9: [0, .2, 0, 1, 0, .5] } },
    up: { by: { 4: [0, .3, 0, 1, 0, .7], 5: [-.05, 0, 0, .97, 0, 0], 6: [0, 0, 0, 1, 0, .5], 7: [0, 0, 0, 1, 0, .45], 8: [.13, -.3, -.02, .97, 0, -.1], 9: [0, .3, 0, 1, 0, .6] } } },
  rosa: { low: { back: 1.4, worn: .5, by: { 5: [-.16, -.2, -.04, 1, 0, .2], 6: [.10, .4, -.02, 1, 0, -.1], 7: [-.05, .25, .05, .97, .1, .3], 8: [.16, -.1, .03, 1, 0, 0] } },
    up: { back: 1.2, worn: .4, by: { 4: [.08, .2, .03, 1, 0, 0], 5: [-.14, .1, -.04, .96, -.1, .2], 6: [.10, .55, .03, 1, -.15, .25], 7: [-.04, .3, -.03, 1, .1, -.1], 8: [.12, -.2, 0, .96, .1, -.3] } } },
  karl: { low: { back: 1.8, worn: 1.7, by: { 3: [.14, -.2, .05, 1, 0, 0], 5: [.16, .2, .06, .97, 0, -.4], 6: [-.10, -.2, .03, .97, .1, .3], 7: [.16, .3, -.04, .97, .1, -.3], 8: [-.18, .1, -.06, .97, 0, .2], 10: [-.12, .2, -.04, 1, 0, 0] } },
    up: { back: 1.6, worn: 1.6, by: { 4: [.10, .2, .05, 1, 0, -.3], 5: [-.12, .2, .05, .95, 0, .2], 6: [.06, .1, -.02, 1, -.1, -.35], 7: [-.10, .3, .02, 1, .1, .2], 8: [.16, .1, -.05, .95, .1, -.3], 9: [-.08, .1, 0, 1, 0, .3] } } },
  crowd: { low: { by: { 4: [.20, .85, .05, 1.06, .3, .1], 5: [-.34, -1.25, -.07, 1.20, .45, -.35], 6: [.27, 1.35, .06, 1.20, .25, .45], 7: [-.20, -1.05, -.05, 1.18, .15, -.25], 8: [.38, 1.15, -.09, 1.20, -.55, .35], 9: [-.20, -.35, -.03, 1.06, -.1, 0], 10: [.15, -.4, 0, 1, 0, 0] } } },
};
const teethOf = p => has('crowd') ? 'crowd' : task ? 'plain' : ['anna', 'jonas', 'plain', 'paul', 'lea', 'erik', 'rosa', 'karl'][((p - 1) % 8 + 8) % 8];   // practice rounds keep the plain row, so they stay the same for everyone
// ---- practice: short rounds on one skill, without a clock, and one patient a day.
// A round puts a few pieces where one skill is needed, and only the tool for it. It is over when they are all found, or all off. With at most one touch
// of the gum the next round asks for more: more teeth, and then the thing that makes this skill hard on a real patient. A level is never lost again.
const DRILLS = {
  101: { name: 'Find', about: 'What hides under the gum?', tool: 'probe', deep: true, steps: [{ at: [0], n: 4, ask: 'What hides under the red?' }, { at: [0, 2], n: 4, ask: 'Two groups of teeth this time.' }, { at: [0, 2, 4], n: 3, trait: 'mask', ask: 'Nothing is red here. Where is it?' }],
    grow: ['', 'The next round has two groups of teeth.', 'In the next round the gum shows no red at all, as with some people who smoke.', 'That was the hardest kind: you found it without any red to lead you.'],
    tip: 'Rest the probe on the gum edge and walk it along. Do not press.' },
  102: { name: 'Mirror', about: 'You only see it in the mirror.', tool: 'scaler', steps: STOOL ? [{ at: [1], n: 4, ask: 'You only see them in the mirror.' }, { at: [1, 7], n: 4, ask: 'Now the upper teeth as well.' }, { at: [7, 9, 11], n: 4, ask: 'The whole upper row.' }] : [{ at: [1], n: 4, ask: 'You only see them in the mirror.' }, { at: [1, 3], n: 4, ask: 'Two groups of teeth this time.' }, { at: [1, 3, 5], n: 4, ask: 'All the way round this time.' }],
    grow: ['', 'The next round adds the upper teeth.', 'The next round is the whole upper row.', 'The whole upper row, in the mirror.'],
    tip: 'Keep your eyes on the mirror, not on the tool.' },
  103: { name: 'Remove', about: 'Between the teeth, where no brush gets.', tool: 'scaler', wish: 'gap', steps: [{ at: [0], n: 4, ask: 'They sit in the gaps.' }, { at: [0, 2], n: 4, ask: 'Two groups of teeth this time.' }, { at: [0, 2, 4], n: 4, trait: 'crowd', ask: 'These front teeth overlap.' }],
    grow: ['', 'The next round has two groups of teeth.', 'In the next round the front teeth overlap.', 'Even between crooked teeth you got every piece.'],
    tip: 'Get under the piece, then pull away from the gum.' },
  104: { name: 'Gentle', about: 'The gum is sore. Can you work without a touch?', tool: 'scaler', strict: true, steps: [{ at: [0], n: 4, trait: 'tender', ask: 'This gum is sore.' }, { at: STOOL ? [6, 2] : [0, 2], n: 4, trait: 'tender', ask: 'Two groups of teeth this time.' }, { at: STOOL ? [8, 10, 4] : [0, 2, 4], n: 4, trait: 'tender', ask: 'The back teeth. Take your time.' }],
    grow: ['', 'The next round has two groups of teeth.', 'The next round is at the back.', 'Not one touch, all the way to the back.'],
    tip: 'Start under the piece and pull away from the gum, never towards it.' },
  105: { name: 'Polish', about: 'Scaled teeth are rough. Smooth them.', tool: 'polisher', start: 2, steps: [{ at: [0], n: 4, ask: 'Rub the stains away.' }, { at: STOOL ? [0, 7] : [0, 2], n: 4, ask: 'One of them in the mirror.' }, { at: STOOL ? [8, 9, 1] : [0, 2, 4], n: 4, trait: 'stain', ask: 'These stains sit deep.' }],
    grow: ['', 'The next round has a mirror in it.', 'The next round has old stains.', 'Smooth all the way.'],
    tip: 'Small circles on the stain, off the gum.' } };
// The report card: five things a cleaning is made of, each counted from what happened in the mouth. The same five can be practised one by one.
const SKILLS = [['find', 'Find', 101], ['take', 'Remove', 103], ['mirror', 'Mirror', 102], ['soft', 'Gentle', 104], ['shine', 'Polish', 105]], ROUGH = 4;
let skills = {}, days = {}, drill = null, task = null, roundDone = false;
try { const q = JSON.parse(localStorage.getItem('mirrorhand.skills')); if (q && typeof q === 'object') skills = q; } catch (e) {}
try { const q = JSON.parse(localStorage.getItem('mirrorhand.days')); if (q && typeof q === 'object') days = q; } catch (e) {}
const skillOf = p => skills[p] || { lv: 0, n: 0 };
// The mouth of the day: one visit, drawn from the date, so it is the same mouth for everyone on that day. Missing a day costs nothing and nothing counts the days.
const DAY = 200, TODAYS = [['', 'It has been a while since my last cleaning.'], ['tender', 'My gums are tender. Please be careful.'], ['stain', 'I drink coffee from morning to night.'], ['hidden', 'Nothing bothers me. I am only here for a check.'], ['crowd', 'My front teeth overlap a little.'], ['mask', 'I smoke, and my gum never bleeds.'], ['late', 'I have not been to a dentist in years.']];
const dayNow = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
let today = null; function setDay(day) { const r = dice(day * 7), [trait, says] = TODAYS[Math.floor(r() * TODAYS.length)]; today = { who: 'Mouth of the day', first: 'the patient', about: '', says, ask: 'What do you see in this mouth?', last: '', weak: LEANS[Math.floor(r() * 3)], listens: 1, load: 1.1 + .1 * Math.floor(r() * 3), trait, day }; }
const drillCase = p => ({ who: DRILLS[p].name, first: 'the round', about: '', says: '', last: '', weak: 'gaps', listens: 1, load: 1, trait: (DRILLS[p].steps[Math.min(2, skillOf(p).lv)]).trait });
const caseOf = p => CASES[p - 1] || (p === DAY ? today : DRILLS[p] ? drillCase(p) : null), capital = t => t[0].toUpperCase() + t.slice(1);
// the names, ages and lives of the patients are made up; none is a real person
const nameOf = p => caseOf(p) ? caseOf(p).who : 'Patient ' + p, firstOf = p => caseOf(p) && caseOf(p).first || nameOf(p).split(' ')[0];
const leanOf = p => caseOf(p) ? caseOf(p).weak : LEANS[Math.floor(dice(p * 104729)() * 3)];
// brushing advice does nothing for the gaps between teeth, and cleaning between the teeth does nothing for the faces
const zoneOf = (pl, s) => nearGap(s, pl.up) ? 'gaps' : pl === PLACES[1] ? 'front' : pl.part ? 'back' : null;
const listenOf = p => caseOf(p) ? caseOf(p).listens : Math.floor(dice(p * 15485863)() * 3);  // 2 does what you say, 1 does half, 0 forgets; the first three patients come in that order
const VISITS = 3, care = { gaps: 0, front: 0, back: 0 }, told = { gaps: 0, front: 0, back: 0 };
let weak = 'front', listens = 2, asking = false, lastTold = null, hist = [];
const TOLD = { gaps: 'clean between the teeth', front: 'brush behind the lower front teeth', back: 'brush the back teeth' }, SPOT = { gaps: 'between the teeth', front: 'behind the lower front teeth', back: 'on the back teeth' };
let chips = [], flying = [], crumbs = [], washed = [], sore = [], red = [], nicked = [], quiet = new Set(), fadeWait = 0, last = null, fog = 0;
// Tartar does not look the same everywhere. A speck sits on the face of a tooth. A wedge is pressed into the gap between two teeth: narrow and tall.
// A ledge runs along the gum line of the back teeth and behind the lower front teeth, where it builds up most: wide, dark and thick. It comes off in two goes.
const FORMS = { '': [1.22, .9, .42], wedge: [.86, 1.22, .46], ledge: [2.15, .78, .7], thin: [1.75, .66, .42] };
// every piece is grown on the spot where it lies (plaque.js): it follows the tooth, fills the gap, ends at the gum and thins out at its edge
const plaque = makePlaque(T, { onSurface, depthAt, gumAt, topAt }); [dye, dyeDeep, dyeHot].forEach(plaque.crust); plaque.soft(stainMat);
const size = (c, k) => c.mesh.scale.setScalar(k), grownAs = (c, f) => ({ side: c.pl.side, s: c.s, y: c.y, r: c.r * f, form: c.form, layers: c.layers, home: c.home, quat: c.quat });
let trying = false;   // while the game looks for a fair mouth it only needs to know where the pieces sit. The pieces themselves are made once it has chosen
function grow(c, f) { if (whole(c)) return; if (c.big) for (const q of [...c.mesh.children]) { q.removeFromParent(); if (q.geometry !== lumpGeo) q.geometry.dispose(); } if (c.mesh.geometry !== lumpGeo) c.mesh.geometry.dispose(); c.mesh.geometry = plaque.shape(grownAs(c, f || 1)); }
function film(c, f) { if (c.stain.geometry !== lumpGeo) c.stain.geometry.dispose(); c.stain.geometry = plaque.film(grownAs(c, f)); c.filmAt = f; }   // made only once a piece has come off
function unlay() { for (const c of chips) if (c.mesh) for (const m of [c.mesh, c.stain]) { m.removeFromParent(); if (m.geometry !== lumpGeo) m.geometry.dispose(); } }
const wide = c => Math.max(1, FORMS[c.form === 'ledge' && c.layers < 2 ? 'thin' : c.form || ''][0] / 1.22), matOf = c => whole(c) ? HUGE.mat : c.layers > 1 ? dyeDeep : dye;
function putChip(pl, s, y, rr, deep, form) {
  if (trying) return void chips.push({ pl, s, y, r: rr, state: deep ? 0 : 1 });
  const m = add(lumpGeo, form === 'ledge' ? dyeDeep : dye, jaws[pl.up]), quat = facing(pl.side, s, y, new T.Quaternion()), turn = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), (s * 7.3 + y * 3.1) % 6.28); quat.multiply(turn);  // every piece lies flat on its tooth, turned its own way
  m.castShadow = false; m.quaternion.copy(quat); m.visible = !deep; const home = onSurface(pl.side, s, y, .05); m.position.copy(home);
  const st = add(lumpGeo, stainMat, jaws[pl.up]); st.castShadow = false; st.quaternion.copy(quat); st.visible = false; st.position.copy(home);
  const c = { pl, s, y, r: rr, mesh: m, stain: st, home, quat, state: deep ? 0 : 1, deep: !!deep, hooked: false, low: 0, pop: 1, rub: 0, form: form || '', layers: form === 'ledge' ? 2 : 1 }; grow(c); size(c, 1); chips.push(c);
}
// Chance. What a patient is like never changes: their weak spot, how they listen, the rule they bring. Where the tartar sits and where the gum is sore is
// thrown anew each time their three visits begin, so nobody learns a mouth by heart. The number that was thrown (luck) is kept with the patient, so a visit
// you come back to is the same mouth. 0 is the mouth each patient had before there was chance; the first visit of all stays there, because the lesson needs it.
let lucks = {}; try { const q = JSON.parse(localStorage.getItem('mirrorhand.luck')); if (q && typeof q === 'object') lucks = q; } catch (e) {}
const keepLuck = () => { try { localStorage.setItem('mirrorhand.luck', JSON.stringify(lucks)); } catch (e) {} };
const throwLuck = p => { lucks[p] = -1 - Math.floor(Math.random() * 999983); keepLuck(); };   // below zero: thrown, but not checked yet
const luckOf = p => Math.abs(lucks[p] || 0);
// A throw only counts if it is a fair mouth for this patient: about as much work as ever, something to do in every place, something hidden but not too much,
// and the weak spot clearly where the patient's own weak spot is, since that is what the advice has to be read from. Otherwise the next number is taken.
const spread = () => { const z = { gaps: 0, front: 0, back: 0, face: 0 }; for (const c of chips) z[zoneOf(c.pl, c.s) || 'face']++; return z; };
const USUAL = {};
function fairMouth(p) { const u = USUAL[p], z = spread(), n = chips.length, hid = chips.filter(c => c.state === 0).length, by = PLACES.map(pl => chips.filter(c => c.pl === pl).length);
  return n >= u.n * .88 && n <= u.n * 1.12 && Math.min(...by.slice(0, 6)) >= 1 && hid >= Math.max(1, u.hid * .6) && hid <= u.hid * 1.5 + 1 && z[weak] >= u.z * .85; }
// A bridge: tartar so thick that it joins several teeth. Behind the lower front teeth is its usual place. It lies there instead of single pieces, in a first visit of a patient who has one.
// What it does was checked against published descriptions before it was built: a thick deposit is taken at an edge with short strokes and breaks away in visible chunks; going over the top
// smooths it, and then it is harder to take; the smaller bits that stay behind need strokes of their own; polishing comes last. Not found anywhere, so a guess for a hygienist to correct:
// how many chunks, how hard to pull, and that two years are enough for one. That a whole bridge comes off in one go was not found either, so here it never does.
const HUGE = { cuts: [-9.4, -6.3, -1.4, 1.6, 6, 9.4], rest: [0, 1, 0, 1, 0], mat: null, hook: null, k: 0, tick: 0, crk: {}, burn: 0, lost: 0, said: 0, rub: 0, jolt: 0 };   // rest: under which chunks a bit stays on the tooth
const whole = c => !!c.big && c.state === 1 && (c.form !== 'ledge' || c.layers > 1), bridged = pl => pl === PLACES[1] && chips.some(whole);
const crackMat = new T.MeshBasicMaterial({ color: 0x2b1709, transparent: true, opacity: .82, side: T.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -8 });
const chunkMat = new T.MeshStandardMaterial({ color: 0x5e3f22, roughness: 1, envMapIntensity: .2, side: T.DoubleSide, bumpMap: crustRelief, bumpScale: .3 });   // on its way out: the same brown, solid from behind too
function layBridge(pl) { const cuts = HUGE.cuts, n = cuts.length - 1, ends = [cuts[0], cuts[n]]; Object.assign(HUGE, { hook: null, k: 0, tick: 0, crk: {}, burn: 0, lost: 0, said: 0, rub: 0, jolt: 0 });
  if (!trying) { if (!HUGE.mat) { HUGE.mat = plaque.crust(new T.MeshStandardMaterial({ roughness: 1, envMapIntensity: .3, bumpMap: crustRelief, bumpScale: .32 })); HUGE.mat.depthWrite = true; } HUGE.mat.color.copy(dyeDeep.color); HUGE.mat.roughness = 1; HUGE.mat.envMapIntensity = .3; }
  for (let i = 0; i < n; i++) { const a = cuts[i], b = cuts[i + 1], s = (a + b) / 2; putChip(pl, s, gumAt(0, s) + .8, 1, false, HUGE.rest[i] ? 'ledge' : ''); if (trying) continue;
    const c = chips[chips.length - 1], o = { side: 0, from: a, to: b, ends, home: c.home, quat: c.quat }; if (c.mesh.geometry !== lumpGeo) c.mesh.geometry.dispose(); c.big = i + 1; c.mesh.geometry = plaque.slab(o); c.mesh.material = HUGE.mat;
    // the crack that runs up where this chunk will break off its neighbour. A speck of it is drawn from the start, so that nothing has to be prepared while you pull
    for (const [dir, at] of [[1, b], [-1, a]]) { if (at === ends[0] || at === ends[1]) continue; const q = at - dir * .5, k = new T.Mesh(plaque.crack(o, [[q, gumAt(0, q) + .5], [q - dir * (.3 + .2 * (i % 3)), gumAt(0, q) + 2], [q + dir * .1, gumAt(0, q) + 3.6]]), crackMat); k.userData.dir = dir; k.geometry.setDrawRange(0, 3); c.mesh.add(k); }
    if (!i) { const speck = add(lumpGeo, chunkMat, c.mesh); speck.scale.setScalar(.001); speck.castShadow = false; } } }   // the same for the bits that fly off
// where can it be taken? Wherever it ends: at its two ends, and then wherever a chunk has broken out of it
function bigEdges() { const at = i => chips.find(c => c.big === i && whole(c)), out = []; for (let i = 1; i < HUGE.cuts.length; i++) { const c = at(i); if (!c) continue; if (!at(i - 1)) out.push({ id: i + 'a', at: HUGE.cuts[i - 1], dir: 1, c, joined: !!at(i + 1) }); if (!at(i + 1)) out.push({ id: i + 'b', at: HUGE.cuts[i], dir: -1, c, joined: !!at(i - 1) }); } return out; }
function bigPose(h, k) { const c = h.c, a = arch(c.s), j = HUGE.jolt > 0 ? .07 * (Math.random() - .5) : 0; c.mesh.position.set(c.home.x - a.nx * k * .25 + j, c.home.y + k * .3 + j, c.home.z - a.nz * k * .25);
  if (h.joined) for (const q of c.mesh.children) if (q.userData.dir === h.dir) q.geometry.setDrawRange(0, Math.max(3, Math.ceil(q.geometry.index.count / 6 * clamp((k - .18) / .72, 0, 1)) * 6)); }
function bigLoose() { const h = HUGE.hook; if (!h) return; HUGE.crk[h.id] = Math.max(HUGE.crk[h.id] || 0, Math.min(.9, HUGE.k)); HUGE.hook = null; HUGE.jolt = 0; h.c.mesh.position.copy(h.c.home); HUGE.k = 0; }   // the crack stays, so the next pull is shorter
function splinter(s, y) { const a = arch(s), m = add(lumpGeo, chunkMat, jaws[0]), z = .16 + Math.random() * .24; m.castShadow = false; m.scale.set(z, z * .7, z * .5); m.rotation.set(Math.random() * 6, Math.random() * 6, 0); m.position.copy(onSurface(0, s, y, 1)); flying.push({ mesh: m, frag: z, life: .5 + Math.random() * .4, vel: V(-a.nx * (4 + 6 * Math.random()) + (Math.random() - .5) * 8, 4 + 9 * Math.random(), -a.nz * (4 + 6 * Math.random())) }); }
// says whether the tool is busy with the bridge. If it is not, it works like anywhere else
function bigWork(went) { const h = HUGE.hook, up = tip.y - gumAt(0, tip.s); HUGE.jolt = 0;
  if (!h) { const e = bigEdges().find(q => { const d = (tip.s - q.at) * q.dir; return d > -1.5 && d < 1.3 && up < 2.5; });
    if (e) { const broad = HUGE.cuts[e.c.big] - HUGE.cuts[e.c.big - 1]; worked = true; HUGE.hook = e; HUGE.low = up; HUGE.k = 0; HUGE.tick = 0; HUGE.need = (e.joined ? .9 : .7) * (.7 + .33 * broad) * (1 + .4 * HUGE.burn) * (1 - .45 * (HUGE.crk[e.id] || 0)); HUGE.need = Math.min(HUGE.need, .74 * (Math.min(topAt(0, tip.s - 1), topAt(0, tip.s), topAt(0, tip.s + 1)) - .2 - tip.y)); buzz(8); tone(150, 120, .08, .1); return true; }
    // over the top: it gets smooth and shiny, and nothing comes off
    const c = up < 5 && chips.find(c => whole(c) && tip.s > HUGE.cuts[c.big - 1] && tip.s < HUGE.cuts[c.big]); if (!c) return false; worked = true; if (!went) return true;
    HUGE.burn = Math.min(1, HUGE.burn + went * .011); HUGE.mat.roughness = 1 - .62 * HUGE.burn; HUGE.mat.envMapIntensity = .3 + .7 * HUGE.burn; HUGE.lost += went; HUGE.rub += went; if (HUGE.rub > 1.7) { HUGE.rub = 0; tone(520 + 160 * HUGE.burn, 460, .05, .035); }
    if (HUGE.lost > [26, 62, 110][HUGE.said]) { toast(['It only gets smoother.', 'Where does it end?', 'Try it here.'][HUGE.said], 2400); if (HUGE.said++ === 2) for (const q of bigEdges()) glint(inRoom(0, q.at + q.dir * .4, gumAt(0, q.at) + 1, 1.2)); } return true; }
  worked = true; if (Math.abs(tip.s - h.at) > 3.4) { bigLoose(); return true; } HUGE.low = Math.min(HUGE.low, up); const k = HUGE.k = (up - HUGE.low) / HUGE.need, steps = [.3, .58, .82];
  while (HUGE.tick < steps.length && k > steps[HUGE.tick]) { const n = HUGE.tick++; HUGE.jolt = 1; snap(.1 + .06 * n, 0); buzz(5 + 3 * n); splinter(h.at + h.dir * Math.random() * 1.5, tip.y); }
  if (k < 1) bigPose(h, k); else bigBreak(h); return true; }
// a chunk breaks away. What stays is a bit of it, or only the rough patch it leaves, and crumbs: from here on everything is as with any other piece
function bigBreak(h) { const c = h.c, a = arch(c.s), broad = HUGE.cuts[c.big] - HUGE.cuts[c.big - 1], m = add(c.mesh.geometry, chunkMat, jaws[0]); m.castShadow = false; m.position.copy(c.mesh.position); m.quaternion.copy(c.quat); flying.push({ mesh: m, slow: h.dir, life: 1, vel: V(-a.nx * 7 - h.dir * 2, 7, -a.nz * 7) });
  HUGE.hook = null; HUGE.k = 0; HUGE.said = Math.min(HUGE.said, 1); HUGE.lost = 0; c.mesh.geometry = lumpGeo; c.mesh.position.copy(c.home);
  if (c.layers > 1) { c.layers = 1; grow(c); c.mesh.material = dye; c.pop = .7; } else { c.state = 2; grow(c); c.mesh.visible = false; film(c, 1); c.stain.visible = true; }
  for (let i = Math.round(broad); i > 0; i--) splinter(HUGE.cuts[c.big - 1] + Math.random() * broad, gumAt(0, c.s) + .5 + 3 * Math.random());
  for (let i = 0; i < 3; i++) { const s = c.s + (Math.random() - .5) * broad * .8; bit(place, s, clamp(gumAt(0, s) + .5 + 3 * Math.random(), gumAt(0, s) + .3, topAt(0, s) - .6), 1); }
  snap(.3 + .06 * broad, .12 * (broad - 2)); buzz(Math.round(4 * broad)); did.scrape = true; fog = Math.min(.9, fog + TUNE.fogPer); if (fog >= .5 && !did.fog) { did.fog = true; toast('The mirror is getting dirty.', 2200); } hud(); }
function layChips(patient, visit) {
  const l = luckOf(patient); drill = DRILLS[patient] || null; task = drill ? drill.steps[Math.min(2, skillOf(patient).lv)] : null;
  if (drill || visit > 1 || !(lucks[patient] < 0)) return layMouth(patient, visit, l);
  let luck = 0; trying = true; try { { layMouth(patient, 1, 0); USUAL[patient] = { n: chips.length, hid: chips.filter(c => c.state === 0).length, z: spread()[weak] }; }
  for (let k = 0; k < 24; k++) { layMouth(patient, 1, l + k); if (fairMouth(patient)) { luck = l + k; break; } }
  } finally { trying = false; }
  lucks[patient] = luck; keepLuck(); layMouth(patient, 1, luck);
}
const unseen = (pl, s) => STOOL && pl.side === 0 && pl.part > 0 && Math.abs(s) < 20;   // the tongue side of the lower canines: from the stool no eye and no mirror in this game gets a look at it, so nothing grows there
function layMouth(patient, visit, luck) {
  unlay(); crumbs.concat(washed).forEach(k => k.mesh.removeFromParent()); setJaw(teethOf(patient));
  flying = []; chips = []; crumbs = []; washed = []; sore = []; for (const z of nicked) if (z.bead) z.bead.removeFromParent(); nicked = []; const rnd = dice(patient * 7919 + (visit - 1) * 31 + luck * 6007), back = visit > 1 && last;
  const load = caseOf(patient) ? caseOf(patient).load : 1 + TUNE.worse * 3;  // each new patient has a worse mouth, up to the fourth
  weak = leanOf(patient); listens = listenOf(patient); const less = STOOL ? TUNE.less * .74 : TUNE.less, backs = PLACES.map((pl, i) => i).filter(i => PLACES[i].part), extra = Math.round(TUNE.weak * load * TUNE.less), heard = { gaps: 0, front: 0, back: 0 };
  const lessonMouth = patient === 1 && visit === 1 && !luck;
  const grown = PLACES.map(() => 0);   // what grows back anywhere, however well they clean: a few pieces, shared out over the places. So some places can still be clean when they come back
  if (back && !task) { const order = PLACES.map((pl, i) => [rnd(), i]).sort((a, b) => a[0] - b[0]); for (let i = Math.round(40 * load * TUNE.less * TUNE.back) - 1; i >= 0; i--) grown[order[i % order.length][1]]++; }
  for (const pl of PLACES) { const big = pl.size, taken = [], at = PLACES.indexOf(pl); if (task && !task.at.includes(at)) continue; if (at === 1 && visit === 1 && !task && caseOf(patient) && caseOf(patient).bridge) { layBridge(pl); continue; } const gapsHere = (pl.up ? GAPS2 : GAPS).filter(g => g > pl.lo + 2 && g < pl.hi - 2 && !unseen(pl, g - Math.sign(g) * 1.5)), wishes = [];
    if (back) {  // six months later: what you left on has grown, and the gum next to it is swollen. Where you scraped but did not polish, some has come back.
      // a piece is never so big or so low that you cannot get under it without touching the gum
      for (const o of last.left) if (o.p === at) { const g = gumAt(pl.side, o.s), room = topAt(pl.side, o.s) - g, rr = Math.min(o.r * 1.25, 1.7 * big, room / 2.4), y = Math.max(g + rr * .8, Math.min(g + room - 1.6 * rr, o.y)); putChip(pl, o.s, y, rr, false); taken.push([o.s, y]);
        sore.push({ pl, a: Math.max(pl.lo, o.s - 3.2 * big), b: Math.min(pl.hi, o.s + 3.2 * big) }); }
      for (const o of last.rough) if (o.p === at && rnd() < .5) { putChip(pl, o.s, o.y, o.r, false); taken.push([o.s, o.y]); }
    }
    // a wish is one piece that wants to grow here: next to a gap between two teeth, on the face of a tooth away from the gaps (mid), or anywhere
    if (task) for (let i = task.n; i > 0; i--) wishes.push(drill.wish || 'any');
    else if (back) {  // a little grows back everywhere, and a lot at the weak spot
      for (let i = grown[at]; i > 0; i--) wishes.push(rnd() < .12 ? 'gap' : 'any');
      const share = weak === 'front' ? (at === 1 ? extra : 0) : weak === 'back' ? (pl.part ? Math.floor(extra / backs.length) + (backs.indexOf(at) < extra % backs.length ? 1 : 0) : 0) : Math.floor(extra / PLACES.length) + (at < extra % PLACES.length ? 1 : 0);
      for (let i = share; i > 0; i--) wishes.push(weak === 'gaps' ? 'gap' : 'mid');
    } else for (let i = Math.max(pl.up ? 0 : 1, Math.round(pl.count * load * less * MIX[weak][at]) + (rnd() < .35 ? 1 : 0) - (rnd() < .25 ? 1 : 0)); i > 0; i--) wishes.push(rnd() < (weak === 'gaps' ? .85 : .1) ? 'gap' : weak === 'front' && at === 1 ? 'mid' : 'any');
    if (lessonMouth && at === 0) wishes.splice(0, 9, 'mid', 'any', 'any');   // the lesson needs three here: one to learn on, one to do alone, and one that hides
    if (has('crowd') && at < 2 && !task) wishes.unshift(...(!back ? ['gap', 'gap'] : care.gaps ? [] : ['gap']));   // where teeth overlap the brush does not get in, until they clean between them
    let tries = 0; const plan = [];
    for (const wish of wishes) for (let ok = false; !ok && tries < 900; tries++) {
      const atGap = wish === 'gap' && gapsHere.length > 0, s = atGap ? gapsHere[Math.floor(rnd() * gapsHere.length)] + (rnd() < .5 ? -1 : 1) * (.7 + rnd() * .8) : (unseen(pl, pl.lo + 1) ? 20.2 : pl.lo + 1) + rnd() * (pl.hi - pl.lo - (unseen(pl, pl.lo + 1) || unseen(pl, pl.hi - 1) ? 20.2 - Math.min(Math.abs(pl.lo), Math.abs(pl.hi)) + 1 : 2));
      if (!atGap && nearGap(s, pl.up) && (wish === 'mid' || rnd() < .7)) continue;
      const g = gumAt(pl.side, s), room = topAt(pl.side, s) - g, rr = Math.min((.95 + rnd() * .3) * big, room / 2.4), deep = task ? !!drill.deep : lessonMouth && at === 0 ? plan.length === 2 : rnd() < (!back && (has('hidden') || has('mask')) ? .5 : back && has('mask') ? .4 : TUNE.deep), up = deep ? 0 : rnd() < .35 ? 1.5 + rnd() * 2.5 : 0;
      const low = g + rr * (deep ? .6 : .8), y = Math.max(low, Math.min(g + room - 1.6 * rr, low + up)); if (rr < .55 * big) continue; if (taken.some(t => Math.abs(t[0] - s) < (atGap ? 1.7 : 2.1) * big && Math.abs(t[1] - y) < 2 * big)) continue;
      ok = true;
      // where they now clean well only every sixth new piece grows, where they clean on some days every second one. Counted, not rolled.
      const zone = zoneOf(pl, s); if (back && zone && care[zone]) { heard[zone]++; if (heard[zone] % (care[zone] === 2 ? TUNE.keep : 2)) continue; }
      const heavy = at >= 1 && at !== 6 && at !== 7, form = deep ? '' : atGap ? 'wedge' : heavy && up === 0 && rnd() < (has('late') ? .55 : load > 1.1 ? .36 : .18) ? 'ledge' : '';
      taken.push([s, y]); plan.push({ s, y, rr, deep, form, low, high: y > low + .01 }); }
    // plaque grows along the gum, so what sits high on a tooth slides down to it, to the nearest free spot on the same kind of tooth. It never lands on another piece: then you would scrape and see nothing come off.
    const there = back ? chips.filter(c => c.pl === pl).map(c => [c.s, c.y]) : [], free = (me, s, y) => !plan.some(o => o !== me && Math.abs(o.s - s) < 1.9 * big && Math.abs(o.y - y) < 2 * big) && !there.some(t => Math.abs(t[0] - s) < 1.9 * big && Math.abs(t[1] - y) < 2 * big);
    for (const c of plan) if (c.high) for (let k = 0; k < 29; k++) { const s = c.s + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .35; if (s < pl.lo + 1 || s > pl.hi - 1 || unseen(pl, s) || (k && !c.form && nearGap(s, pl.up)) || (k && c.form) || zoneOf(pl, s) !== zoneOf(pl, c.s)) continue;
      const g = gumAt(pl.side, s), y = g + c.rr * .8 + (c.y - c.low) * .2; if (c.rr > (topAt(pl.side, s) - g) / 2.4 || !free(c, s, y)) continue; c.s = s; c.y = y; break; }
    for (const c of plan) putChip(pl, c.s, c.y, c.rr, c.deep, c.form); }
  // ten years without a cleaning: the gum is already sore next to the two biggest lumps of every place
  if (!back && has('late')) for (const pl of PLACES) for (const c of chips.filter(c => c.pl === pl && c.state === 1).sort((a, b) => b.r - a.r).slice(0, 2)) sore.push({ pl, a: Math.max(pl.lo, c.s - 3), b: Math.min(pl.hi, c.s + 3) });
  sore.sort((p, q) => PLACES.indexOf(p.pl) - PLACES.indexOf(q.pl) || p.a - q.a); const joined = [];
  for (const z of sore) { const p = joined[joined.length - 1]; if (p && p.pl === z.pl && z.a <= p.b) p.b = Math.max(p.b, z.b); else joined.push(z); } sore = joined;
  for (const z of sore) z.k = 1;
  // Hidden tartar gives itself away: the gum over it is red. So you probe where you see red, and nowhere else. The red goes once the lump is scraped off.
  // But the gum does not always show it. From the second patient on, in up to two places the gum stays quiet, and only what the patient wrote on
  // their form points there: you probe there because of what you read. Its own dice, so the tartar itself lies where it always lay.
  quiet = new Set(); if (has('mask')) { for (const pl of PLACES) if (chips.some(c => c.pl === pl && c.state === 0)) quiet.add(pl); }   // a smoker's gum does not bleed or redden: nothing shows
  else if (patient > 1 && !task) { const fr = dice(patient * 104729 + visit * 17 + luck * 3571); for (const pl of PLACES) if (quiet.size < 2 && chips.some(c => c.pl === pl && c.state === 0) && fr() < .55) quiet.add(pl);
    if (patient === 2 && visit === 1 && !quiet.size) { const pl = PLACES.slice(2, 6).concat(PLACES.slice(0, 2), PLACES.slice(6)).find(pl => chips.some(c => c.pl === pl && c.state === 0)); if (pl) quiet.add(pl); } }   // the first form a player ever reads always points somewhere
  red = chips.filter(c => c.state === 0 && !quiet.has(c.pl)).map(c => ({ pl: c.pl, a: c.s - c.r - .5, b: c.s + c.r + .5, k: 1, c })); paintGum();
}
const WHERE = ['at the front, on the lip side', 'behind my lower front teeth', 'at the back left, on the cheek side', 'at the back left, on the tongue side', 'at the back right, on the cheek side', 'at the back right, on the tongue side', 'at the top in front, on the lip side', 'behind my upper front teeth', 'at the top left, on the cheek side', 'at the top left, on the inside', 'at the top right, on the cheek side', 'at the top right, on the inside'];
const FEEL = ['My gum bleeds when I brush', 'My gum feels tender'];
const formLines = () => has('mask') ? [] : [...quiet].map((pl, i) => FEEL[(patient + i) % FEEL.length] + ' ' + WHERE[PLACES.indexOf(pl)] + '.');
const redHere = pl => red.some(z => z.pl === pl && z.c.state === 0);   // is there red gum in this place with something still hiding under it?

// ---- cameras: yours, and the one that draws what the mirror shows
const cam = new T.PerspectiveCamera(20, 1, 5, 4000), vcam = new T.PerspectiveCamera(10, 1, 5, 2000);
const cur = { pos: V(), tgt: V() }, from = { pos: V(), tgt: V() }, goal = { pos: V(), tgt: V(), M: V(), N: V(0, 0, 1), yaw: 0, upp: .05 }, tmp3 = V();
let tk = 1, sc = 0, upp = .05, spin = 0, spinV = 0, lean = LEAN0, introFar = 1, introUp = -.1, introPx = 260, homeGlass = false;  // spin and lean: how you have turned the whole-mouth view
// ---- how things move. Nothing starts or stops with a jolt, and nothing blinks on or off: the camera swings in a low arc, a tool comes into the hand from where
// the hand is, the model turns once like a turntable when you go to the next patient. Somebody who asked their phone for less motion gets none of the turning.
const CALMER = matchMedia('(prefers-reduced-motion: reduce)'), smooth5 = t => t * t * t * (t * (6 * t - 15) + 10);
let glassIn = 0, rigYaw = 0, toolT = 1, toolWas = '', depthNow = null, depthV = 0; const rigHome = new T.Vector3(), toolFrom = new T.Vector3(), handAt = new T.Vector3(), handDir = new T.Vector3(1, 0, 0), discTo = new T.Quaternion(); let rigSize = 1;   // the mirror and the tool are carried in and out: nothing appears or is gone from one picture to the next
// The hand. A tool is picked up from the place on the tray where it lies and put back there: inHand is 0 on the tray and 1 at the tooth, held says which tool the hand carries.
// The handle hangs on springs, so it lags a little and settles; it dips while you press, and it gives when a piece of tartar breaks off under your pull.
let held = 'scaler', swayVS = 0, swayVY = 0, bear = 0, strain = 0, strainV = 0; const HALF = TUNE.swap / 2, handTo = new T.Quaternion();
// From the stool the tool is held by a right hand: the working end lies against the tooth, and the handle leaves to the lower right and towards you, out of the open mouth.
// The outside shape is used wherever you look straight at the tooth; the one that reaches over the teeth is for work in the mirror.
const graspQ = new T.Quaternion(), graspTo = new T.Quaternion(), swayQ = new T.Quaternion(), swayE = new T.Euler(), away = new T.Vector3();
// Where the handle points, for each of the twelve groups: to your right, up on the screen, and towards you. At the back a tool only fits through the open mouth when its handle comes more towards you.
// Measured with shots/reach.js: on average at most a twelfth of a tool disappears behind a lip, a cheek or a tooth; in the worst single spot it is a third
const WAY = PLACES.map((pl, i) => ({ 3: [.4, .15, 1.5], 4: [.26, .12, 1.6], 7: [.8, 0, 1], 8: [.8, .2, 1], 10: [.5, 0, 1], 11: [.5, 0, 1.3] })[i] || [.82, -.42, .5]);
// The same, spot by spot, so that no part of a tool ever passes through a tooth or disappears in the cheek: WAY says how it would lie best, WAYS how it lies. Seven points along every row, thin tools first and then the round
// ones (cup and nozzle); x stands for so many points with the same answer. Found with shots/clear.js, which tries every way to hold a tool against the teeth of all patients at once. Check with shots/pierce.js and shots/skin.js
const x = (n, ...v) => Array(n).fill(v), LOW = [.82, -.42, .5], WAYS = [
  [[...x(3, .65, -.14, .74), ...x(2, .67, .02, .74), [.59, .02, .81], [.5, .02, .87]], [...x(3, ...LOW), ...x(4, .73, -.15, .67)]],
  [[...x(3, .79, -.17, .59), ...x(4, .81, .03, .59)], [...x(3, ...LOW), ...x(4, .85, -.18, .5)]],
  [[...x(5, .83, .24, .5), [.71, .2, .67], [.56, .16, .81]], [...x(3, .78, -.38, .5), ...x(2, .85, -.18, .5), ...x(2, .81, .03, .59)]],
  [[...x(4, .06, -.4, .91), [.04, -.31, .95], ...x(2, .03, -.21, .98)], [[-.05, -.5, .87], ...x(3, .07, -.5, .87), ...x(2, .15, -.38, .91), [.24, -.33, .91]]],
  [[[.03, .5, .87], ...x(6, .05, .74, .67)], [[-.14, .8, .59], ...x(6, .06, .81, .59)]],
  [[[.43, .25, .87], ...x(2, .48, .14, .87), [.59, .02, .81], ...x(3, .65, -.14, .74)], [[.39, .11, .91], [.41, .01, .91], [.5, .02, .87], ...x(4, .59, .02, .81)]],
  [[...x(4, .87, .03, .5), ...x(2, .78, .22, .59), [.42, .41, .81]], [...x(6, ...LOW), [.67, -.33, .67]]],
  [[[.83, .24, .5], [.74, .03, .67], ...x(5, .67, .02, .74)], [...x(3, .65, -.14, .74), ...x(4, .62, 0, .78)]],
  [x(7, .05, .67, .74), [...x(2, .03, .41, .91), ...x(5, .03, .5, .87)]],
  [[...x(2, .51, .29, .81), ...x(3, .56, .16, .81), [.39, .11, .91], [.48, .14, .87]], [[.64, .18, .74], ...x(4, .56, .16, .81), ...x(2, .5, .02, .87)]],
  [[...x(6, .15, .48, .87), [.03, .41, .91]], [[.03, .41, .91], ...x(6, .45, 0, .89)]],
  [[[.39, .63, .67], ...x(2, .25, .77, .59), [.27, .82, .5], ...x(3, .25, .77, .59)], [...x(4, .26, .42, .87), ...x(3, .04, .59, .81)]]];
const wayAt = (pl, s, round) => { const i = PLACES.indexOf(pl); if (window.WAY) return window.WAY[i]; const W = WAYS[i][round ? 1 : 0], f = clamp((s - pl.lo) / (pl.hi - pl.lo), 0, 1) * 6, k = Math.min(5, f | 0), u = f - k; return W[k].map((v, j) => v + (W[k + 1][j] - v) * u); };
const MIRLIGHT = 2;
// How each shape lies in the hand: far is the end of its handle, near where the handle begins, along the direction of the handle itself.
const GRIPS = [[V(56, -3, 44), V(3.6, 2.2, 9.5)], [V(65, 2, 25), V(5, 15, 9)]].map(([far, bend]) => { const along = far.clone().sub(bend).normalize(); return { far: far.normalize(), along, near: bend.addScaledVector(along, 5) }; });
// The hand belongs to you, not to the mouth: its turn is kept as you see it (rel), so a swinging camera never swings the tool. Which way round a tool is held is settled once for each
// group of teeth. It used to be decided again in every picture, and where the row bends the handle then jumped by ninety degrees. On the way to other teeth the handle turns in one
// even move, and where another shape is needed the working end changes halfway, high over the teeth, while the handle stays where it is.
const HAND = { pl: null, way: null, rel: new T.Quaternion(), from: new T.Quaternion(), to: new T.Quaternion(), eye: new T.Quaternion(), hook: 0, flip: 1, wasHook: 0, wasFlip: 1, a: V(), b: V(), gap: V(), edge: V(0, 1, 0), edgeWas: V(0, 1, 0) };
const inHandOf = (out, v, flip, q) => out.set(v.x * flip, v.y, v.z).applyQuaternion(q);
// how a tool lies at one spot when its handle should point a certain way: the answer is in graspTo. A cup and a nozzle are round, so they may turn on the tooth until the handle comes your
// way (at the upper right, seen from inside, the thin tools have to as well, or their neck would cut into the tooth); what is still missing the cup and your wrist share between them, the wrist up to fourteen degrees
const aimX = V(), aimZ = V(), aimA = V(), NOTURN = new T.Quaternion();
function aim(pl, s, want, what, flip) { const hook = pl.hook ? 1 : 0, round = what === 'polisher' || what === 'spray' || pl === PLACES[11], h0 = GRIPS[hook].far; frameAt(pl, clamp(s, pl.lo + 2, pl.hi - 2)); const zf = aimZ.copy(bOut).multiplyScalar(hook || pl.side & 1 ? 1 : -1), xf = aimX.crossVectors(bUp, zf); graspTo.setFromRotationMatrix(MX.makeBasis(xf, bUp, zf));
  if (round) graspTo.premultiply(swayQ.setFromAxisAngle(zf, Math.atan2(bUp.dot(want), xf.dot(want)) - Math.atan2(h0.y, h0.x * flip)));
  swayQ.setFromUnitVectors(inHandOf(aimA, h0, flip, graspTo), want); if (round) { const off = aimA.angleTo(want); if (off > .001) swayQ.slerp(NOTURN, Math.min(.5, .24 / off)); } return graspTo.premultiply(swayQ); }
function grasp(pl, right, sS, sY, dt) { const H = HAND, e = pl.eye, hook = pl.hook ? 1 : 0, round = held === 'polisher' || held === 'spray'; readAxes(pl); const way = (window.WAY || WAY)[PLACES.indexOf(pl)], lean3 = (a, out) => out.copy(camR).multiplyScalar(a[0]).addScaledVector(camU, a[1]).addScaledVector(e, a[2]).normalize(), want = lean3(way, V()), side = hook || pl.side & 1 ? 1 : -1, xf = V(), zf = V();
  if (pl.held !== way) { pl.held = way; frameAt(pl, pl.mid); pl.flip = xf.crossVectors(bUp, zf.copy(bOut).multiplyScalar(side)).dot(want) < 0 ? -1 : 1; }
  lean3(wayAt(pl, tip.s, round), want); const flip = pl.flip; aim(pl, tip.s, want, held, flip); H.edge.copy(bUp);
  H.eye.setFromRotationMatrix(MX.makeBasis(camR, camU, e)); H.to.copy(H.eye).invert().multiply(graspTo); H.gap.set(0, 0, 0);
  if (!H.pl || CALMER.matches || H.way !== way && H.pl === pl || inHand <= 0) { H.pl = pl; H.way = way; H.hook = hook; H.flip = flip; H.rel.copy(H.to); toolT = 1; }
  else { if (H.pl !== pl || SEEN.go) { SEEN.go = false; H.pl = pl; H.way = way; H.from.copy(H.rel); H.wasHook = H.hook; H.wasFlip = H.flip; }
    if (toolT < 1) { const k = smooth5(toolT), other = H.wasHook !== hook || H.wasFlip !== flip, late = k >= .5;
      if (!other) H.rel.copy(H.from).slerp(H.to, k);
      else { const g0 = GRIPS[H.wasHook], g1 = GRIPS[hook]; inHandOf(H.a, g0.along, H.wasFlip, H.from); inHandOf(H.b, g1.along, flip, H.to);
        if (late) { graspQ.setFromUnitVectors(H.b, H.a).multiply(H.to); H.rel.copy(graspQ).slerp(H.to, k); graspTo.setFromUnitVectors(H.a, H.b).multiply(H.from); graspQ.copy(H.from).slerp(graspTo, k); inHandOf(H.gap, g0.near, H.wasFlip, graspQ).sub(inHandOf(H.a, g1.near, flip, H.rel)).multiplyScalar(1 - smooth5(2 * k - 1)); }
        else { graspTo.setFromUnitVectors(H.a, H.b).multiply(H.from); H.rel.copy(H.from).slerp(graspTo, k); } }
      if (late || !other) { H.hook = hook; H.flip = flip; } }
    else { H.hook = hook; H.flip = flip; H.rel.slerp(H.to, 1 - Math.exp(-dt * 30)); } }
  tool.scale.x = H.flip; swayE.set(sY * .0006 + bear * .016 - strain * .032, sS * .0007 * H.flip, sS * .0003 - bear * .006); tool.position.add(H.gap.applyQuaternion(cam.quaternion)); tool.quaternion.copy(cam.quaternion).multiply(H.rel).multiply(swayQ.setFromEuler(swayE)); handDir.copy(want); }
// A tool comes from the tray beside you on the right, outside the picture, and goes back there. On its way it is first lifted straight out of the open mouth, never sideways through the teeth.
const EYE = V(0, .75, .66), LIFTED = 30, sideX = new T.Vector3(), sideways = (at, way) => Math.max(0, way * sideX.set(1, 0, 0).applyQuaternion(cam.quaternion).dot(away2.copy(at).sub(cam.position))), away2 = new T.Vector3(), wider = at => Math.max(1, cam.position.distanceTo(at) * Math.tan(cam.fov * Math.PI / 360) * Math.max(.62, cam.aspect) / 40);   // from further away you see more, so outside the picture is further out
// You may change your mind at any moment: swipe again halfway, lean back and come straight in again, call for another tool while one is on its way. Whatever the new move is, the hand goes on
// from where you last saw it and not from where the move would like to begin: what is missing (off: how far, turn: how much) is made up for within a third of a second. The same for the mirror.
const SEEN = { base: new T.Quaternion(), on: false, near: V(), dir: V(), q: new T.Quaternion(), shape: '', flip: 1, off: V(), turn: new T.Quaternion(), t: 1, cut: false, go: false, rig: V(), rigOn: false, rigOff: V(), rigT: 1, rigCut: false, rigAway: false, held: 0, rigHeld: 0, eye: V(0, .75, .66) }, seenN = V(), seenD = V(), seenQ = new T.Quaternion();
// Nothing hard ever goes through a tooth, whatever you tap and however fast. While a tool or the mirror is on its way, points all over it are looked up in the map of the teeth in every picture, and if one
// would be inside, the whole thing is held that much closer to you. That is the way it would come out anyway, and along your line of sight, so you hardly see it. Costs nothing while you work
const clearOf = (() => { let row = null; const v = V(), at = V(), step = V(), inv = [new T.Matrix4(), new T.Matrix4()], skins = new Map(), GOES = [2, 4, 7, 11, 16, 22, 29, 37, 46, 56];
  const skin = mesh => { const g = mesh.geometry; if (skins.has(g)) return skins.get(g); const P = g.attributes.position, I = g.index, n = I ? I.count : P.count, ix = k => I ? I.getX(k) : k, out = [], had = new Set(); for (let k = 0; k < n; k += 3) for (let e = 0; e < 3; e++) { const a = ix(k + e), b = ix(k + (e + 1) % 3), dx = P.getX(b) - P.getX(a), dy = P.getY(b) - P.getY(a), dz = P.getZ(b) - P.getZ(a), N = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / 2)); for (let j = 0; j < N; j++) { const x = P.getX(a) + dx * j / N, y = P.getY(a) + dy * j / N, z = P.getZ(a) + dz * j / N, key = Math.round(x / 2.5) + ',' + Math.round(y / 2.5) + ',' + Math.round(z / 2.5); if (!had.has(key)) { had.add(key); out.push(x, y, z); } } } skins.set(g, out); return out; };
  const inside = p => { let worst = -9; for (let up = 0; up < 2; up++) { v.copy(p).applyMatrix4(inv[up]); if (v.y > 15 || v.y < -4 || v.z > 60) continue; const R = row[up]; let b = 0, d = 1e9; for (let k = 0; k < R.length; k += 5) { const q = R[k], e = (v.x - q[1]) ** 2 + (v.z - q[2]) ** 2; if (e < d) { d = e; b = k; } } if (d > 200) continue; for (let k = Math.max(0, b - 4), z = Math.min(R.length - 1, b + 4); k <= z; k++) { const q = R[k], e = (v.x - q[1]) ** 2 + (v.z - q[2]) ** 2; if (e < d) { d = e; b = k; } } const q = R[b]; if (Math.abs((v.x - q[1]) * q[4] - (v.z - q[2]) * q[3]) > 1) continue;
      const n = (v.x - q[1]) * q[3] + (v.z - q[2]) * q[4]; worst = Math.max(worst, Math.min(depthAt(2 * up + 1, q[0], v.y) - n, n + depthAt(2 * up, q[0], v.y), Math.min(topAt(2 * up, q[0]), topAt(2 * up + 1, q[0])) - v.y)); } return worst; };
  const deep = (pts, dir, far, lim) => { let w = -9; step.copy(dir).multiplyScalar(far); for (let k = 0; k < pts.length && w < lim; k++) w = Math.max(w, inside(at.copy(pts[k]).add(step))); return w; };
  return (root, dir, tip, free, lim, now) => { if (!row) row = [0, 1].map(up => { const a = []; for (let s = -56; s <= 56; s += .5) { const q = arch(s, up); a.push([s, q.x, q.z, q.nx, q.nz]); } return a; }); for (let up = 0; up < 2; up++) { jaws[up].updateWorldMatrix(true, false); inv[up].copy(jaws[up].matrixWorld).invert(); }
    root.updateMatrixWorld(true); const pts = [], ends = []; root.traverseVisible(o => { if (!o.isMesh || o.name === 'mist' || o.geometry.type === 'ConeGeometry') return; const S = skin(o); for (let k = 0; k < S.length; k += 3) { const p = V(S[k], S[k + 1], S[k + 2]).applyMatrix4(o.matrixWorld); (!tip || p.distanceTo(tip) > free ? pts : ends).push(p); } });
    const ok = far => deep(pts, dir, far, lim) < lim && (far < .8 || !ends.length || deep(ends, dir, far, .1) < .1);   // the tip may touch the tooth it works on, but only there: held further out, it could sit in another one
    if (ok(now)) return now; let a = now, b = now + 56; for (const g of GOES) { if (ok(now + g)) { b = now + g; break; } if (now - g >= 0 && ok(now - g)) { b = now - g; break; } } for (let k = 0; k < 4; k++) { const c = (a + b) / 2; if (ok(c)) b = c; else a = c; } return b; }; })();
const keepOut = (root, key, moving, dir, dt, tip, free, lim) => { const S = SEEN; let was = S[key] * Math.exp(-dt * 9); if (was < .02) was = 0; S[key] = moving || was ? clearOf(root, dir, tip, free, lim, was) : 0; if (S[key]) root.position.addScaledVector(dir, S[key]); };
function settle(dt) { const S = SEEN, calmer = CALMER.matches || !inChair; if (!tool.visible || calmer) { S.on = S.cut = false; S.t = 1; S.held = 0; return; }
  const shape = Object.keys(shapes).find(n => shapes[n].visible) || '', G = GRIPS[+shape.slice(-1) || 0], flip = tool.scale.x; if (!place && S.on) tool.quaternion.copy(S.base); S.base.copy(tool.quaternion); inHandOf(seenN, G.near, flip, tool.quaternion).add(tool.position);
  if (S.cut && S.on) { S.off.copy(S.near).sub(seenN); if (S.shape.slice(-1) === shape.slice(-1) && S.flip === flip) S.turn.copy(S.q).multiply(seenQ.copy(tool.quaternion).invert()); else S.turn.setFromUnitVectors(inHandOf(seenD, G.along, flip, tool.quaternion), S.dir); S.t = 0; } S.cut = false;
  if (S.t < 1) { S.t = Math.min(1, S.t + dt / .34); const k = smooth5(S.t); seenQ.copy(S.turn).slerp(NOTURN, k); tool.quaternion.premultiply(seenQ); inHandOf(seenD, G.near, flip, tool.quaternion); tool.position.copy(seenN).addScaledVector(S.off, 1 - k).sub(seenD); seenN.copy(tool.position).add(seenD); }
  S.near.copy(seenN); inHandOf(S.dir, G.along, flip, tool.quaternion); S.q.copy(tool.quaternion); S.shape = shape; S.flip = flip; S.on = true; if (place) S.eye.copy(place.eye); keepOut(tool, 'held', inHand < 1 || toolT < 1 || S.t < 1 || tk < .99, S.eye, dt, tool.position, ...inHand > .85 && (toolT < .12 || toolT > .88) ? [4.5, .1] : [0, -.5]); }
function settleMirror(dt) { const S = SEEN; if (!rig.visible || CALMER.matches || !inChair || homeGlass) { S.rigOn = S.rigCut = false; S.rigT = 1; S.rigHeld = 0; return; }
  if (S.rigCut && S.rigOn) { S.rigOff.copy(S.rig).sub(rig.position); S.rigT = 0; } S.rigCut = false; if (S.rigT < 1) { S.rigT = Math.min(1, S.rigT + dt / .34); rig.position.addScaledVector(S.rigOff, 1 - smooth5(S.rigT)); } S.rig.copy(rig.position); S.rigOn = true; keepOut(rig, 'rigHeld', glassIn < 1 || S.rigT < 1 || rig.userData.T < 1 || tk < 1 || MOUTH.at !== MOUTH.want, rig.userData.pl ? rig.userData.pl.eye : EYE, dt, null, 0, -.6); }
function carry(inner) { if (inChair) { const k = smooth5(inHand); if (k < 1) { const u = 1 - k, out = sm(.15, .7, u), aside = sm(.36, 1, u); tool.position.addScaledVector(HAND.edge, 15 * sm(0, .35, u)).addScaledVector(place ? place.eye : EYE, 52 * out).addScaledVector(away.copy(camR).multiplyScalar(92 * wider(tool.position) + sideways(tool.position, -1)).addScaledVector(camU, -34), aside); } return; } tool.scale.x = 1;
  const k = smooth5(inHand), lie = rest[held]; if (k >= 1 || !lie) return; const arc = Math.sin(Math.PI * Math.pow(k, inner ? 1.7 : 1.2)), bow = Math.sin(Math.PI * k);
  handTo.copy(tool.quaternion); tool.quaternion.copy(lie.quaternion).slerp(handTo, k); tool.position.lerpVectors(lie.position, tool.position, k); tool.position.y += arc * (inner ? 32 : 12); tool.position.addScaledVector(handDir, bow * (inner ? 8 : 26)); }
function showHeld(inner) { for (const n in shapes) shapes[n].visible = n === held + (inner ? 1 : 0); }
let tkFor = .85, inHand = 0, handYaw = 0, handIn = false, trayT = 9, spinAt = 0, scV = 0, swayS = 0, swayY = 0, lastS = 0, lastY = 0;
const ease = t => t * t * (3 - 2 * t), TAN = Math.tan(cam.fov * Math.PI / 360);
// ---- where a visit begins: you sit on your stool and hold up the mirror, and in the glass are the teeth of whoever is next. From there on you only ever turn your head: to the
// chart on the screen beside you, then down to the same patient. Nothing is swapped for something else on the way.
const HOME = { eye: V(70, 330, 330), look: V(.02, -.05, -1).normalize(), place: 0, span: 27, up: -1, over: 0, face: new T.Matrix4(), goal: { pos: V(), tgt: V(), M: V(), N: V() } }, atHome = () => (intro || ended) && inChair;      // the mirror in your hand: on the homepage, and again when a visit is over, with the clean teeth in it. A half-open mouth looked eerie there
function overPose(out) {  // the whole mouth; drag to turn it
  if (atHome()) { const e = HOME.look, upD = UP.clone().addScaledVector(e, -e.y).normalize(), h = stage.clientHeight || 700, d = R * h / (Math.max(110, introPx) * TAN);
    rigHome.copy(HOME.eye).addScaledVector(e, d); out.pos.copy(HOME.eye); out.tgt.copy(rigHome).addScaledVector(upD, introUp * 2 * d * TAN);
    const pl = PLACES[HOME.place]; poseFor(pl, pl.mid, HOME.goal); return; }
  if (inChair) { const turn = Math.sin(spin) * .55, c = Math.cos(lean), e = V(Math.sin(turn) * c, Math.sin(lean), Math.cos(turn) * c), upD = UP.clone().addScaledVector(e, -e.y).normalize(), d = Math.max(108 / (2 * TAN * cam.aspect), 74 / TAN) * (ended ? introFar : 1 + .36 * SHUT.value);   // you can lean to both sides, but you cannot walk round the patient
    out.tgt.set(0, 32 + 34 * SHUT.value, 39).addScaledVector(upD, (ended ? introUp : -.02) * 2 * d * TAN); out.pos.copy(out.tgt).addScaledVector(e, d); return; }
  const c = Math.cos(lean), e = V(Math.sin(spin) * c, Math.sin(lean), Math.cos(spin) * c), upD = UP.clone().addScaledVector(e, -e.y).normalize(), d = Math.max(82 / (2 * TAN * cam.aspect), 56 / TAN) * (intro || ended ? introFar : 1.04);
  // when the visit is over the model moves up, to make room for the result
  out.tgt.set(0, 0, 14).addScaledVector(upD, (intro || ended ? introUp : .0) * 2 * d * TAN); out.pos.copy(out.tgt).addScaledVector(e, d);
}
const bIn = V(), bOut = V(), bUp = V();
function frameAt(pl, s) { const a = arch(s, pl.up); worldDir(pl.up, bOut.set(a.nx, 0, a.nz)); worldDir(pl.up, bUp.set(0, 1, 0)); worldDir(pl.up, bIn.set(a.nz, 0, -a.nx)); return a; }   // in the room: away from the mouth, towards the biting edge, and on along the row
// on the outside of the back teeth you look straight at them, and the mirror in your other hand does what it does there in a real practice: its back holds the cheek away.
// out: how far from the teeth it presses, root: how far towards the root, on: how much further back in the mouth, face: how far its glass turns to you
const HOLD = { out: 21, root: 16, on: 4, face: .5, grip: [1, 0, 1.8] }, STRETCH = [[1, 0, 1], [1.3, 1.2, 0]];
function poseFor(pl, s, out) {  // leaned in on one place, looking at the point s along the arch
  if (inChair) { const a = frameAt(pl, s), e = pl.eye, H = HOLD, upD = UP.clone().addScaledVector(e, -e.y).normalize(), d = Math.max(pl.span / (2 * TAN * cam.aspect), pl.span * .62 / TAN), tall = 2 * d * TAN, at = world(pl.up, V(a.x, 7.6, a.z));
    if (pl.mir) { out.M.copy(at).addScaledVector(bOut, -pl.off).addScaledVector(bUp, pl.my - 2); out.N.copy(e).add(tmp3.copy(at).sub(out.M).normalize()).normalize(); at.lerp(out.M, .62); }
    else if (pl.hold) { out.M.copy(at).addScaledVector(bOut, H.out).addScaledVector(bUp, -H.root).addScaledVector(bIn, pl.part === 1 ? H.on : -H.on); out.N.copy(e).multiplyScalar(H.face).addScaledVector(bOut, -1).normalize(); }   // the mirror is turned so that it sends the light from the teeth to your eye
    out.tgt.copy(at).addScaledVector(upD, -.045 * tall); out.pos.copy(out.tgt).addScaledVector(e, d); out.upp = TUNE.follow * tall / (stage.clientHeight || 600); return; }
  const a = arch(s), inner = pl.side === 0, e = V(a.nx * (inner ? .63 : .9), inner ? .78 : .44, a.nz * (inner ? .63 : .9)).normalize(), upD = UP.clone().addScaledVector(e, -e.y).normalize();
  const d = Math.max(pl.span / (2 * TAN * cam.aspect), pl.span * .6 / TAN), tall = 2 * d * TAN;
  if (inner) { out.M.set(a.x - a.nx * pl.off, pl.my, a.z - a.nz * pl.off); out.tgt.copy(out.M).addScaledVector(upD, -.13 * tall); }
  else out.tgt.set(a.x, 7.5, a.z).addScaledVector(upD, -.03 * tall);
  out.pos.copy(out.tgt).addScaledVector(e, d); out.yaw = Math.atan2(a.nx, a.nz); out.upp = TUNE.follow * tall / (stage.clientHeight || 600);
}
function fit() { still = 0; const w = stage.clientWidth || 390, h = stage.clientHeight || 700; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
// ---- how much one picture may cost. Phones differ a lot, and a game that stutters is no game. So there are three levels, and the game steps down by itself
// when its own pictures take too long (see loop, at the end). 2: everything. 1: a slightly smaller picture while something moves, a smaller shadow, gloss on the teeth only.
// 0: a smaller picture while something moves, no cast shadow (the soft shadow painted into the model stays), no gloss.
// The surfaces keep their fine relief on every level, and as soon as nothing moves the picture is drawn once more at full sharpness: a low level must not look like a blurred game.
const HANDHELD = matchMedia('(pointer: coarse)').matches, RATIO = HANDHELD ? [1.25, 1.5, 1.75] : [1.5, 1.75, 2]; let slim = 1, crisp = false, still = 0;   // slim: how much smaller still, on a phone for which level 0 is too much. crisp: the picture on the screen is the sharp one
let Q = HANDHELD ? 1 : 2; try { localStorage.removeItem('mirrorhand.q'); const v = localStorage.getItem('mirrorhand.level'); if (v === '0' || v === '1') Q = +v; } catch (e) {}
const sharpness = on => { const want = Math.min(window.devicePixelRatio || 1, on ? 2 : RATIO[Q] * slim); crisp = on; if (Math.abs(r.getPixelRatio() - want) > .01) { r.setPixelRatio(want); } };
const GLOSS = [...new Set([enamel, gumMat, bodyMat, tongueMat, enamelUp, gumUp, bodyUp])].filter(m => m.isMeshPhysicalMaterial).map(m => ({ m, cc: m.clearcoat, sh: m.sheen, teeth: m === enamel || m === enamelUp }));
let casts = true;
function quality(q) { Q = q; still = 0; sharpness(false); fit();
  r.shadowMap.enabled = sun.castShadow = q > 0; const size = q === 2 ? 1024 : 512; if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  const cast = q > 0; for (const g of GLOSS) { const a = q === 2 || (q === 1 && g.teeth) ? g.cc : 0, b = q === 2 ? g.sh : 0; if (!a !== !g.m.clearcoat || !b !== !g.m.sheen) g.m.needsUpdate = true; g.m.clearcoat = a; g.m.sheen = b; }
  rt.setSize([512, 640, 768][q], [512, 640, 768][q]); if (cast !== casts) { casts = cast; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); } }
new ResizeObserver(fit).observe(stage); fit();
const tmp = V(), tmp2 = V();
// Is anything on this picture different from the last one? While you lean in and only look, nothing is, so the phone draws one sharp picture and then rests.
let seenAs = '';
function looksLike() { let n = 0; for (const c of chips) n = (n * 31 + c.state * 7 + c.layers * 3 + (c.hooked ? 1 : 0) + (c.pop < 1 ? Math.round(c.pop * 999) : 0) + (c.shake > 0 ? Math.round(c.shake * 999) : 0)) % 1000000007;
  const a = tool.position, b = cam.position, c = cam.quaternion; return [b.x, b.y, b.z, c.x, c.y, c.z, c.w, a.x, a.y, a.z, tool.rotation.x, tool.rotation.y, tool.rotation.z, rig.rotation.y, rig.position.x, rig.position.z, rig.scale.x, fog, upShow, wet * .1].map(v => Math.round(v * 1000)).join() + kind + tool.visible + n + '/' + crumbs.length + '/' + gCol.version + '/' + Q; }
const busy = () => view === 'desk' ? tk < 1 : view !== 'place' || alive.gulp < 1 || intro || ended || tk < 1 || MOUTH.at !== MOUTH.want || trayT < 3 || swap > 0 || (free ? inHand > 0 : inHand < 1) || toolT < 1 || glassIn > 0 && glassIn < 1 || flying.length || washed.length || glints.length || ringLife > 0 || rains || busyWater() || pid !== null && kind === 'spray' || nicked.some(z => z.bead && (z.wash || z.grow < 1));
function show() {   // true if something was drawn
  if (busy()) still = 0; else { const now = looksLike(); still = now === seenAs ? still + 1 : 0; seenAs = now; }
  if (still > 12) return false;
  const on = still === 12 || atHome(); if (on !== crisp) sharpness(on);   // once nothing moves, one sharp picture is drawn and stays
  draw(); return true;
}
let glassKey = ''; const twirling = () => atHome() && Math.abs(spin - spinAt) > .5;
function homePicture() { const key = [patient, visit, Q, rt.width, tongueIn ? Math.round(tongueIn.position.length() * 4) : 0, ...cheekOut.map(v => Math.round(v * 16)), ...chips.map(c => c.state + (c.pop < 1 ? 'p' : ''))].join(); if (key === glassKey || Math.cos(spin) > 0 && Math.abs(spin - spinAt) > 1.6) return false; glassKey = key; return true; }
function seeInGlass() {
    glassMat.uniforms.fog.value = fog; rig.visible = false; floor.visible = false; ring.quaternion.copy(vcam.quaternion); r.setClearColor(GLASS); r.shadowMap.needsUpdate = atHome() || !sun.shadow.map; r.setRenderTarget(rt); if (ROOM) { ROOM.fit(rt.width, rt.height, vcam, true); r.clear(); room.visible = r.autoClear = false; r.render(ROOM.scene, ROOM.eye); } r.render(scene, vcam); room.visible = r.autoClear = true;
    r.setRenderTarget(null); rig.visible = true; floor.visible = !ROOM; r.setClearColor(GROUND); ring.visible = false;
}
// The camera. An eye close to a mouth is sharp only where it looks, and so is a lens: the teeth you work on are crisp, the cheek behind them and the nose in front of them go soft. The picture
// is first drawn with its full range of light into a buffer, with the distance of every point, and then goes through this lens: a blur that grows with the distance from the sharp zone, and a
// little grain of film. While you swing over to other teeth it also blurs along the movement, as half a frame of open shutter would. It costs one more pass, so it is the first thing a slow phone gives up (see the loop), before anything else gets worse.
const LENS = (() => { if (!STOOL || !r.capabilities.isWebGL2 || !r.extensions.has('EXT_color_buffer_float')) return null; let buf = null, amount = 0, focus = 300; const ray = V(), now = new T.Matrix4(), before = new T.Matrix4(); const size = new T.Vector2();
  const mat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, defines: { TAPS: 14 }, uniforms: { tex: { value: null }, deep: { value: null }, px: { value: new T.Vector2() }, nf: { value: new T.Vector2() }, zone: { value: V() }, R: { value: 8 }, amount: { value: 0 }, seed: { value: 0 }, back: { value: new T.Matrix4() }, open: { value: 0 } },
    vertexShader: 'varying vec2 at; void main() { at = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0., 1. ); }',
    fragmentShader: `varying vec2 at; uniform sampler2D tex, deep; uniform vec2 px, nf; uniform vec3 zone; uniform float R, amount, seed, open; uniform mat4 back;
      float far( vec2 p ) { return nf.x * nf.y / ( nf.y - ( nf.y - nf.x ) * texture2D( deep, p ).x ); }
      float soft( float z ) { float d = z - zone.x; return d > 0. ? clamp( ( d - zone.y ) / 50., 0., 1. ) : clamp( ( d + zone.z ) / 30., -1., 0. ); }
      float hash( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( .06711056, .00583715 ) ) ) ); }
      void main() { float raw = texture2D( deep, at ).x, c = soft( far( at ) ); vec2 q = R * px;
        float near = min( min( soft( far( at + vec2( q.x, 0. ) * .7 ) ), soft( far( at - vec2( q.x, 0. ) * .7 ) ) ), min( soft( far( at + vec2( 0., q.y ) * .7 ) ), soft( far( at - vec2( 0., q.y ) * .7 ) ) ) );
        float rad = amount * max( abs( c ), - .75 * near ); vec4 sum = texture2D( tex, at ), was = back * vec4( at * 2. - 1., raw * 2. - 1., 1. ); vec2 run = ( at - was.xy / was.w * .5 - .5 ) * open; run *= min( 1., .035 / max( length( run ), 1e-5 ) );   // run: how far this point moved while the shutter was open
        if ( rad * R > .6 || length( run / px ) > 1.2 ) { float all = 1. / ( 1. + .55 * max( sum.r, max( sum.g, sum.b ) ) ), dot1 = hash( gl_FragCoord.xy ), turn = 6.2832 * dot1; sum *= all; for ( int i = 0; i < TAPS; i ++ ) { float k = sqrt( ( float( i ) + .5 ) / float( TAPS ) ), a = float( i ) * 2.39996 + turn; vec2 p = at + vec2( cos( a ), sin( a ) ) * k * rad * q + run * ( ( float( i ) + dot1 ) / float( TAPS ) - .5 ); float s = soft( far( p ) ); if ( s > c ) s = min( abs( s ), max( abs( c ), - .75 * near ) ); float w = smoothstep( -.12, .12, abs( s ) * amount - k * rad + .06 ); vec4 one = texture2D( tex, p ); w /= 1. + .55 * max( one.r, max( one.g, one.b ) ); sum += one * w; all += w; } sum /= all; }
        gl_FragColor = vec4( sum.rgb, 1. ); vec3 plain = gl_FragColor.rgb;
        #include <tonemapping_fragment>
        if ( raw > .99999 ) gl_FragColor.rgb = plain;
        #include <encodings_fragment>
        float grain = hash( gl_FragCoord.xy + seed * vec2( 17.3, 5.1 ) ) + hash( gl_FragCoord.yx * 1.37 + seed * 9.7 ) - 1.; gl_FragColor.rgb += amount * .020 * grain * ( 1. - .55 * gl_FragColor.g ); }` });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat), one = new T.Scene(), eye = new T.Camera(); quad.frustumCulled = false; one.add(quad);
  const L = { ok: true, R: 7.5, wide: [85, 95],      // wide: with the whole mouth in view nearly everything is sharp, as in a photo from that distance; only the chest and the chair go soft
    mat, get amount() { return amount; },
    force: false, wanted: () => L.force || L.ok && Q > 0 && inChair && !intro && !ended && !asking && (view === 'place' || view === 'over') && !DESK.g.visible,
    step(dt) { const to = L.wanted() ? 1 : 0; if (to) { cam.getWorldDirection(ray); const d = (view === 'place' ? inRoom(place.side, sc, 5, 0) : cur.tgt).clone().sub(cam.position).dot(ray); focus += (d - focus) * (amount ? 1 - Math.exp(-dt * 9) : 1); }   // it focuses on the teeth you work on, and takes a moment to get there, as an eye does
      amount = to ? Math.min(1, amount + dt * 2.2) : 0; },
    begin() { r.getDrawingBufferSize(size); if (!buf) { buf = new T.WebGLRenderTarget(size.x, size.y, { type: T.HalfFloatType, samples: 4, depthTexture: new T.DepthTexture(size.x, size.y, T.UnsignedIntType) }); } else if (buf.width !== size.x || buf.height !== size.y) { buf.setSize(size.x, size.y); } r.setRenderTarget(buf); },
    end() { r.setRenderTarget(null); r.toneMapping = T.ACESFilmicToneMapping; const u = mat.uniforms, taps = Q === 2 ? 14 : 9; if (mat.defines.TAPS !== taps) { mat.defines.TAPS = taps; mat.needsUpdate = true; } u.tex.value = buf.texture; u.deep.value = buf.depthTexture; u.px.value.set(1 / size.x, 1 / size.y); u.nf.value.set(cam.near, cam.far); u.zone.value.set(focus, ...(view === 'place' ? [17, 17] : L.wide)); u.R.value = L.R * r.getPixelRatio(); u.amount.value = amount; now.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (amount < .05) before.copy(now); u.back.value.copy(now).invert().premultiply(before); before.copy(now); u.open.value = tk < 1 ? .5 : 0;   // the shutter: only while you swing over to other teeth, never while you work
      u.seed.value = (u.seed.value + 1) % 61; const s = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; r.render(one, eye); r.shadowMap.needsUpdate = s; } };
  // a phone's graphics chip pays for this pass several times over (four samples of every point in full range, and their distances, have to be written out to memory), so phones and tablets do without it. ?lens switches it on to try
  try { const ask = new URLSearchParams(location.search).has('lens'); L.ok = ask || !matchMedia('(pointer: coarse)').matches && localStorage.getItem('mirrorhand.lens') !== '0'; } catch (e) {} return L; })();
let odd = false; const shadowsNow = () => { odd = !odd; return Q === 2 || crisp || odd || !sun.shadow.map; };   // below the top level the shadows are worked out for every second picture: a sixtieth of a second late is not seen, and it halves what 160,000 triangles cost
function draw() { const lens = !!LENS && LENS.wanted(); if (lens) r.toneMapping = T.NoToneMapping;   // the film curve comes once, in the lens. This version of three.js would also put it on everything drawn into a buffer, the mirror included
  if (rig.visible && homeGlass) {   // what the mirror shows here is set by hand, as its angle would be: turned until the teeth fill the glass
    const g = HOME.goal; if (atHome() && homePicture()) { vcam.position.copy(g.pos); vcam.lookAt(tmp.copy(g.tgt).addScaledVector(UP, HOME.over)); vcam.fov = 2 * Math.atan(HOME.span * 1.14 / 2 / g.pos.distanceTo(g.tgt)) * 180 / Math.PI; vcam.updateProjectionMatrix(); vcam.updateMatrixWorld(); vcam.matrixWorldInverse.copy(vcam.matrixWorld).invert(); const out = chairSet.filter(o => o.visible && (o.name === 'clips' || [HEAD.mat, faceMat, hairMat, cloth, paper, padMat, frameMat, lensMat].includes(o.material))); for (const o of out) o.visible = false; seeInGlass(); for (const o of out) o.visible = true; r.shadowMap.needsUpdate = false; }   // the small mirror shows teeth and gum only, so the face and the clothes do not have to be ready yet
    const k = .97 / 1.14 / R, slide = .1 * Math.sin(spin); glassMat.uniforms.vp.value.copy(HOME.face).invert().premultiply(MX.set(-HOME.up * k, 0, 0, slide, 0, HOME.up * k, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1));   // tilt the mirror and the teeth slide along in it
  } else if (rig.visible) { glassKey = '';
    N.set(0, 0, 1).applyQuaternion(disc.quaternion).applyAxisAngle(UP, rig.rotation.y); M.copy(rig.position); glassPlane.set(N, -N.dot(M) - .3);
    vcam.position.copy(cam.position).addScaledVector(N, -2 * tmp.copy(cam.position).sub(M).dot(N)); vcam.lookAt(M); vcam.fov = 2 * Math.asin(Math.min(.99, R * rig.scale.x / vcam.position.distanceTo(M))) * 180 / Math.PI * 1.03; vcam.updateProjectionMatrix();
    vcam.updateMatrixWorld(); vcam.matrixWorldInverse.copy(vcam.matrixWorld).invert();
    // the camera behind the mirror must not see what lies between it and the glass, so its picture starts exactly at the glass (Lengyel's oblique near plane)
    glassPlane.applyMatrix4(vcam.matrixWorldInverse); cut.set(glassPlane.normal.x, glassPlane.normal.y, glassPlane.normal.z, glassPlane.constant); { const e = vcam.projectionMatrix.elements; cutQ.set((Math.sign(cut.x) + e[8]) / e[0], (Math.sign(cut.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cut.multiplyScalar(2 / cut.dot(cutQ)); e[2] = cut.x; e[6] = cut.y; e[10] = cut.z + 1; e[14] = cut.w; }
    glassMat.uniforms.vp.value.multiplyMatrices(vcam.projectionMatrix, vcam.matrixWorldInverse);
    const out = inChair ? chairSet.filter(o => o.visible && (['rest', 'bib', 'clips', 'seat'].includes(o.name) || [hairMat, cloth, paper, padMat, frameMat, lensMat].includes(o.material))) : []; for (const o of out) o.visible = false; seeInGlass(); for (const o of out) o.visible = true;   // shirt, bib, seat and glasses are never in this mirror
  } else ring.quaternion.copy(cam.quaternion);
  // while you look at the whole mouth, the patient sits behind the table: first the wall, then the patient, and the table and the teeth over them
  if (ROOM) { ROOM.fit(stage.clientWidth, stage.clientHeight, cam); if (lens) LENS.begin(); r.clear(); room.visible = r.autoClear = false; r.render(ROOM.scene, ROOM.eye); r.shadowMap.needsUpdate = !atHome() && shadowsNow(); const alone = atHome() && tk >= 1 && lying.visible; if (alone) lying.visible = false; r.render(scene, cam); if (alone) lying.visible = true; room.visible = r.autoClear = true; if (lens) LENS.end(); } else { r.shadowMap.needsUpdate = true; if (lens) LENS.begin(); r.render(scene, cam); if (lens) LENS.end(); }
  ring.visible = true;
}

// ---- small sounds and a buzz in the hand
let ac = null;
function wake() { try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); else if (ac.state === 'suspended') ac.resume(); } catch (e) { ac = null; } }
function scrape() { if (!ac) return; const n = ac.sampleRate * .07 | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); src.buffer = b; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 1.2; g.gain.value = .5; src.connect(f); f.connect(g); g.connect(ac.destination); src.start(); }
function tone(a, b, len, vol) { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + len); }
// tartar that gives: a dry click, and for a whole piece a deep knock below it
function snap(loud, deep) { if (!ac) return; const t = ac.currentTime, n = ac.sampleRate * (.05 + .16 * deep) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) { const f = i / n; d[i] = (Math.random() * 2 - 1) * (Math.exp(-f * 16) + (deep && Math.random() < .03 ? .8 * (1 - f) : 0)); }
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); src.buffer = b; f.type = 'highpass'; f.frequency.value = 900 - 450 * deep; g.gain.value = Math.min(.9, loud); src.connect(f); f.connect(g); g.connect(ac.destination); src.start(t); if (deep) { tone(190, 52, .1 + .16 * deep, .4 * deep); tone(760, 330, .05 + .09 * deep, .3 * deep); } }   // the second knock is for phones: their speakers lose nearly everything below 300 Hz
let hiss = null;
function hissOn() { if (!ac || hiss) return; const n = ac.sampleRate, b = ac.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); src.buffer = b; src.loop = true; f.type = 'highpass'; f.frequency.value = 3500; g.gain.value = .06; src.connect(f); f.connect(g); g.connect(ac.destination); src.start(); hiss = src; }
function hissOff() { if (hiss) { try { hiss.stop(); } catch (e) {} hiss = null; } }
// the suction: a low rush of air, and a gurgle as soon as there is water in it
let slurping = null;
function slurp(on, much) { if (!on) { if (slurping) { const s = slurping, t = ac.currentTime; slurping = null; s.g.gain.setTargetAtTime(0, t, .05); try { s.src.stop(t + .3); s.lfo.stop(t + .3); } catch (e) {} } return; } if (!ac) return;
  if (!slurping) { const n = ac.sampleRate, b = ac.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), w = ac.createGain(), lfo = ac.createOscillator(), dp = ac.createGain(); src.buffer = b; src.loop = true; f.type = 'bandpass'; f.Q.value = 1.1; lfo.type = 'triangle'; lfo.frequency.value = 13; dp.gain.value = 0; w.gain.value = 1; g.gain.value = 0; lfo.connect(dp); dp.connect(w.gain); src.connect(f); f.connect(w); w.connect(g); g.connect(ac.destination); src.start(); lfo.start(); slurping = { src, f, g, lfo, dp }; }
  const t = ac.currentTime, s = slurping; s.f.frequency.setTargetAtTime(much > 0 ? 620 + 240 * Math.sin(t * 7.3) * Math.sin(t * 2.9) : 1500, t, .06); s.dp.gain.setTargetAtTime(much > 0 ? .75 : .05, t, .05); s.lfo.frequency.setTargetAtTime(11 + 7 * Math.sin(t * 3.1), t, .05); s.g.gain.setTargetAtTime(much > 0 ? .11 : .04, t, .06); }
const buzz = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

// ---- the visit
const tip = { s: 0, y: 9 }, did = {}, seen = new Set();
let patient = 1, visit = 1, place = null, view = 'over', kind = 'scaler', nicks = 0, extra = 0, tLeft = TUNE.chair, running = false, ended = false, armed = true, mirrorPath = 0, ringLife = 0, toastTimer = 0, cardTimer = 0, press = 0, outOfTime = false;
// ---- the journey: a start screen, a first visit that shows you the moves, patients who each bring something of their own, and a record of the mouths you got healthy
// record: for each patient you have seen through, how the mouth ended (2 healthy, 1 better, 0 no better). files: where each patient is in their three visits.
let intro = true, record = [], files = {}, log = [], visits = [], calm = false, guided = true, booked = 300, sel = 1, unlocked = new URLSearchParams(location.search).has('open');
try { const q = JSON.parse(localStorage.getItem('mirrorhand.record')); if (Array.isArray(q)) record = q.slice(0, CASES.length); } catch (e) {}
try { const q = JSON.parse(localStorage.getItem('mirrorhand.files')); if (q && typeof q === 'object') files = q; else { const f = JSON.parse(localStorage.getItem('mirrorhand.file')); if (f && f.patient >= 1 && f.patient <= CASES.length) files[f.patient] = f; } } catch (e) {}
try { const q = JSON.parse(localStorage.getItem('mirrorhand.book')); if (Array.isArray(q)) visits = q.slice(-240); } catch (e) {}
try { const q = JSON.parse(localStorage.getItem('mirrorhand.log')); if (Array.isArray(q)) log = q.slice(-6); calm = localStorage.getItem('mirrorhand.calm') === '1'; guided = localStorage.getItem('mirrorhand.own') !== '1'; } catch (e) {}
const seenThrough = o => o === 0 || o === 1 || o === 2, mid = p => { const f = files[p]; return !!f && !f.closed && f.visit > 1 && f.visit <= VISITS && !!f.last; };
// The day. Seeing the same mouth three times in a row, and eight mouths after that, had no end in sight: "when does the day stop?" So the game is ten short days,
// six months apart. Every day until the eighth one new patient comes in, and the ones from the two days before come back, so you see what your advice did.
// That makes one to three visits, then the day is over and the game says so. After the tenth day everybody has been seen and the game is finished.
// The day is never stored: it follows from who has been in how often, so it cannot get out of step with the patients' files.
const DAYS = CASES.length + VISITS - 1, ALL = CASES.map((c, i) => i + 1), seenBy = p => seenThrough(record[p - 1]) || files[p] && files[p].closed ? VISITS : mid(p) ? files[p].visit - 1 : 0;
const dueOn = d => ALL.filter(p => d - p + 1 >= 1 && d - p + 1 <= VISITS), waiting = d => dueOn(d).filter(p => seenBy(p) < d - p + 1);
const dayIs = () => { let d = 1; while (d <= DAYS && !waiting(d).length) d++; return d; }, over = () => dayIs() > DAYS;
const pool = () => unlocked || over() ? ALL : ALL.filter(p => isLive(p) || waiting(dayIs()).includes(p));   // who can be called in now
const list = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '';
let dayOn = 0, bye = false;   // the day the patient in the chair belongs to (0: outside the ten days), and whether that patient has just gone home
// until the first visit of the first patient is over, the others wait: that visit is where the moves are learned
const played = () => record.some(seenThrough) || CASES.some((c, i) => mid(i + 1) || (files[i + 1] && files[i + 1].closed)), canPlay = p => p === 1 || unlocked || played();
// every patient who has not been in yet gets their own throw; who has begun keeps the mouth they came with
const throwAll = () => { for (let p = 1; p <= CASES.length; p++) if (lucks[p] === undefined && !files[p] && !kept[p] && (p > 1 || played())) throwLuck(p); };
function keep() { if (patient > CASES.length) return; files[patient] = { visit, last, lastTold, hist, care: { ...care }, told: { ...told } }; try { localStorage.setItem('mirrorhand.files', JSON.stringify(files)); localStorage.setItem('mirrorhand.record', JSON.stringify(record)); } catch (e) {} }
// People close a page without meaning to: a swipe from the edge, a second tap that lands on whatever came up under the finger. Two people past sixty did, and
// did not know how they got there. So nothing they do by accident may cost them anything: the visit is written down as it stands, every other second,
// for each patient, and when the game opens again it opens there. The clock waits until they touch the teeth.
let kept = {}, keptAt = 0, clockWaits = false; try { const q = JSON.parse(localStorage.getItem('mirrorhand.now')); if (q && typeof q === 'object') kept = q; } catch (e) {}
const isLive = p => { const k = kept[p], f = files[p]; return !!k && k.seen.length > 0 && !(f && f.closed) && k.v === (mid(p) ? f.visit : 1) && (k.l || 0) === luckOf(p); };
const writeKept = () => { try { localStorage.setItem('mirrorhand.now', JSON.stringify(kept)); } catch (e) {} };
function dropKept(p) { delete kept[p]; writeKept(); }
function saveNow() { if (intro || bye || !$('file').hidden || drill && ended) return; const at = q => PLACES.indexOf(q), two = x => Math.round(x * 100) / 100; kept.open = patient;
  kept[patient] = { v: visit, l: luckOf(patient), c: chips.map(c => [c.state, c.layers, two(c.s)]), k: crumbs.map(k => [at(k.pl), two(k.s), two(k.y), two(k.r)]), z: nicked.filter(z => z.k > 0).map(z => [at(z.pl), two(z.s), two(z.a), two(z.b), two(z.k)]), g: nicks, e: extra, t: tLeft, w: swaps, pk: picks, ft: fits, wa: two(wet),
    seen: [...seen].map(at), ch: PLACES.map(pl => [pl.checked, pl.said, pl.swept]), kind, place: place ? at(place) : -1, s: two(tip.s), taught, have: [...lesson.have], red: lesson.red, done: ended, up: outOfTime, r: ended || drill ? null : tally(true) }; writeKept(); }
function restore(k) {   // the mouth is laid out again the way it always is for this visit, and then everything that had happened to it is done again
  if (k.c.length !== chips.length || k.c.some((q, i) => Math.abs(q[2] - chips[i].s) > .02)) return dropKept(patient);   // a newer version of the game lays this mouth out differently: then the visit starts at its beginning
  chips.forEach((c, i) => { c.state = k.c[i][0]; if (c.layers !== k.c[i][1]) { c.layers = k.c[i][1]; grow(c); } c.mesh.material = matOf(c); c.mesh.visible = c.state === 1; if (c.state === 2) film(c, 1); c.stain.visible = c.state === 2; });
  for (const q of k.k) bit(PLACES[q[0]], q[1], q[2], q[3]); for (const q of k.z) nicked.push({ pl: PLACES[q[0]], s: q[1], a: q[2], b: q[3], k: q[4], grow: 0, bead: null });
  nicks = k.g; extra = k.e; tLeft = k.t; swaps = k.w; picks = k.pk || 0; fits = k.ft || 0; wet = Math.min(.95, k.wa || .06); taught = k.taught; lesson.have = new Set(k.have); lesson.red = k.red; seen.clear(); k.seen.forEach(i => seen.add(PLACES[i])); PLACES.forEach((pl, i) => { [pl.checked, pl.said, pl.swept] = k.ch[i]; }); kind = KINDS.includes(k.kind) ? k.kind : 'probe';
  for (const z of red) { if (z.c.state >= 2) z.k = 0; else if (k.red || k.taught) z.k = 1; } paintGum(); if (!guided) lessonOver(); if (!k.r && !k.done && !drill) k.r = tally(true); say('clock', clockText(tLeft)); hud(); }
// a crumb of tartar that stays behind until you rinse
function bit(pl, s, y, rr) { const a = arch(s, pl.up), m = add(lumpGeo, grit, jaws[pl.up]); m.castShadow = false; m.scale.set(.34 * rr, .28 * rr, .16 * rr); m.rotation.y = Math.atan2(a.nx, a.nz); m.position.copy(onSurface(pl.side, s, y, .08)); crumbs.push({ pl, s, y, r: rr, mesh: m }); }
const learning = () => patient === 1 && visit === 1 && !played();   // the very first visit: no clock, and a lesson on the first teeth
// The first minute is learned by trying, not by reading. A first test with someone who had never seen the game showed she was lost; cards that explain
// each step fixed that but made it a lesson to read. What the owner wants is what he sees when people play his other game: quiet, trying, working it out.
// So the game opens on the front teeth with one lump and one tool. Every try answers back: a lump you touch from above wobbles, one you get under lights
// up and comes away, a slip into the gum leaves a red mark. Each next problem only shows once the one before is solved, and the tool for it lights up:
// more lumps, then the crumbs to rinse away, then red gum with something under it, and the stains last. That is the order of a real cleaning:
// scale, rinse, check under the gum edge, and polish only when all the tartar is off. Lumps that wait their turn have state -1.
let taught = false, lesson = { have: new Set(['scaler']), fresh: '', red: false, out: false, timer: 0 };
const inLesson = () => learning() && !taught && !intro && !ended && view === 'place' && place === PLACES[0];
function lessonAdvance() {
  if (!inLesson()) return; const L = lesson, mine = here(), lumps = mine.some(c => c.state === 1), wait = mine.some(c => c.state === -1), stains = mine.some(c => c.state === 2), bits = crumbs.some(k => k.pl === place), hid = mine.some(c => c.state === 0);
  const give = k => { if (!L.have.has(k)) { L.have.add(k); L.fresh = k; tone(700, 1050, .09, .14); } };
  if (L.fresh && kind === L.fresh) L.fresh = '';
  if (lumps) return;
  if (wait) { for (const c of mine) if (c.state === -1) { c.state = 1; c.mesh.visible = true; c.pop = 0; } tone(520, 780, .1, .14); return; }
  if (bits) return give('spray');
  // the view slides over to the red gum; the tool comes in from the right, so it stops to the right of it and does not lie over it
  if (hid) { if (!L.red) { L.red = true; for (const z of red) if (z.pl === place) z.rise = true; const c = mine.find(c => c.state === 0); L.glide = clamp(c.s + 3.2, place.lo, place.hi); } return give('probe'); }
  if (stains) return give('polisher');
  L.out = true;
}
function lessonReset() { clearTimeout(lesson.timer); taught = false; lesson = { have: new Set(['scaler']), fresh: '', red: false, out: false, timer: 0 };
  if (!learning()) return; if (!guided) { taught = true; return; } const mine = chips.filter(c => c.pl === PLACES[0] && c.state === 1); if (!mine.length) return;
  // the first lump is one on the flat of a tooth, away from the gaps where the gum rises, and it is lifted to the middle of the tooth so there is room to get under it
  const easy = mine.slice().sort((a, b) => (nearGap(a.s) ? 1 : 0) - (nearGap(b.s) ? 1 : 0) || (b.y - gumAt(1, b.s)) - (a.y - gumAt(1, a.s)))[0];
  easy.y = Math.max(easy.y, Math.min(topAt(1, easy.s) - 1.6 * easy.r, gumAt(1, easy.s) + 2.6 * easy.r)); easy.home.copy(onSurface(1, easy.s, easy.y, .05)); easy.mesh.position.copy(easy.home); easy.stain.position.copy(easy.home); grow(easy);
  for (const c of mine) if (c !== easy) { c.state = -1; c.mesh.visible = false; } for (const z of red) if (z.pl === PLACES[0]) z.k = 0; paintGum(); }
function lessonOver() { if (taught) return; taught = true; clearTimeout(lesson.timer); for (const c of chips) if (c.state === -1) { c.state = 1; c.mesh.visible = true; c.pop = 0; } for (const z of red) if (z.k < 1 && z.c.state === 0) z.rise = true; }
// From the fourth patient on, each one changes a rule you already know. The first three teach the three weak spots and the three ways of listening.
const traitOf = p => { const c = caseOf(p); return c && c.trait ? { key: c.trait } : null; }, has = key => { const t = traitOf(patient); return !!t && t.key === key; };
const RANKS = [[0, 'New in the practice'], [1, 'First healthy mouth'], [2, 'Steady hand'], [4, 'Patients ask for you'], [6, 'Booked for weeks'], [8, 'The one others learn from']];
const healthy = () => record.filter(o => o === 2).length, rankOf = h => RANKS.filter(q => h >= q[0]).pop(), nextRank = h => RANKS.find(q => q[0] > h);
// Every visit is booked for a time, as in a practice: more for a mouth with more to do, and for thick tartar. The very first visit gets more, because the moves are new.
// The owner first asked for no clock at all, then played it and found it too easy: "a little bit of pressure", "time is money". So the clock is back, and it can be switched off in the waiting room.
const bookedFor = () => drill ? 3600 : Math.round(((STOOL ? 195 : 120) + 5 * chips.reduce((n, c) => n + (c.layers > 1 ? 1.5 : 1), 0)) * (learning() ? 1.3 : 1) / 15) * 15;   // a good three minutes to go round the twelve places and change tools (two for the six on the tray), and five seconds a piece. My own guess at a fair time; to be tuned with real thumbs
const clockText = sec => { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };
function say(id, text) { const el = $(id); if (el.textContent !== text) el.textContent = text; }
// All four tools lie there from the first minute on. Which one fits what you see is the thing to learn, and there are two ways to play it. Guided: a short line
// says what is to be seen and asks, and if you stop to think, the tool that fits lights up. On your own: no line and no light. There a tool that
// cannot do the job only shows what it does, and the report at the end says how many of your picks had something to do.
let miss = 0, wrongUntil = 0, wrongWant = '', idle = 0, nudged = false, lit = false, sig = '', edge = 0, picks = 0, fits = 0;
const SLIPS = { 'scaler polisher': 'The scaler slides over the stain.', 'scaler spray': 'The scaler only pushes the loose bits around.', 'spray scaler': 'Water alone does not move it.', 'spray polisher': 'The water does not take the stain away.', 'polisher scaler': 'The polisher slides right over it.', 'polisher spray': 'The polisher only spreads the loose bits.', 'probe scaler': 'The probe feels it, but does not move it.' };
function wrongTool(tool, went) { if (toolHasWork()) return;   // passing over a stain on the way to the next lump is not a mistake
  miss += went; if (miss > 2.5) { miss = 0; if (!guided) return toast(SLIPS[kind + ' ' + tool] || 'That does not move it.', 1900); wrongWant = tool; wrongUntil = performance.now() + 4000; coach(); setTimeout(coach, 4100); } }
function toast(text, ms) { const el = $('toast'); el.textContent = text; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), ms || 900); }
const here = () => chips.filter(c => c.pl === place), open = pl => chips.filter(c => c.pl === pl && (c.state === 1 || c.state === 2)).length;

const todo = pl => drill ? chips.filter(c => c.pl === pl && c.state === (drill.tool === 'probe' ? 0 : 1)).length : open(pl);
const cleanAt = pl => drill ? !todo(pl) : !open(pl) && !crumbs.some(q => q.pl === pl) && !redHere(pl) && !chips.some(c => c.pl === pl && c.state === -1) && !(guided && felt(pl));
const nextTo = (pl, dir) => PLACES.filter(q => q.side === pl.side && (dir > 0 ? q.lo > pl.hi : q.hi < pl.lo)).sort((a, b) => dir * (a.lo - b.lo))[0];
// The six places are one way round the mouth: along the outside, round the last back tooth, along the inside, and round the other end back to the start. And at
// every place the other side is just over the teeth. So you never have to step back to see the whole mouth in order to get somewhere.
const across = pl => PLACES.find(q => q !== pl && q.up === pl.up && q.lo === pl.lo && q.side !== pl.side), other = pl => STOOL ? PLACES[(PLACES.indexOf(pl) + 6) % 12] : null, beside = (pl, dir) => nextTo(pl, dir) || across(pl), mayGo = () => view === 'place' && !ended && !(inLesson() && !lesson.out);
// when this place is clean: which way is the nearest one that is not? 'L', 'R', 'O' (over the teeth) or '' when the whole mouth is clean. With a choice it goes on round the mouth
function wayOn() { if (!mayGo() || !cleanAt(place)) return ''; const f = place.side & 1 ? 1 : -1, o = across(place), j = other(place), been = new Set([place]); let lot = [[f, beside(place, f)], [-f, beside(place, -f)], [0, o]].map(([d, q]) => [q === o ? 0 : d, q]).concat(j ? [['J', j]] : []);
  while (lot.length) { const hit = lot.find(([, q]) => !cleanAt(q)); if (hit) return hit[0] === 'J' ? 'J' : hit[0] ? hit[0] > 0 ? 'R' : 'L' : 'O'; for (const [, q] of lot) been.add(q); lot = lot.flatMap(([d, q]) => [beside(q, f), beside(q, -f), across(q), other(q)].filter(Boolean).map(n => [d, n])).filter(([, n]) => !been.has(n)); } return ''; }
function goOver(s) { const q = place && across(place); if (!q || !mayGo()) return false; crossed = true; past = 0; did.over = true; enter(q, 0, s === undefined ? tip.s : s); swing(.62); tone(520, 640, .07, .07); return true; }
function goJaw() { const q = place && other(place); if (!q || !mayGo()) return false; enter(q); swing(.8); tone(520, 700, .07, .07); return true; }
function goAlong(dir) { const q = nextTo(place, dir); if (!q) return goOver(dir > 0 ? place.hi : place.lo); const a = STOOL ? { ...readAxes(place) } : null; enter(q, dir); swing(.7); tone(520, 640, .07, .07);
  // on the stool the view can turn by a quarter here. Then the rest of the same swipe would suddenly mean something else, so it does nothing until the finger is lifted
  if (a) { const b = readAxes(place); if (a.sx * b.sx + a.sy * b.sy < .8) crossed = true; } slid = true; flickOk = false; past = 0; return true; }
// A small map of the open mouth, lying the way you see it from the stool: the lower row at the top, the upper row below. Every row has an outer and an inner side, and every group of teeth
// is one piece of each, so twelve pieces. White is finished, violet has something to do, and the rest you have not been to. The dot is you. It answers "where was I, and what is done?"
// without stepping back. A tap on it steps back to the whole mouth.
const doneAt = pl => cleanAt(pl) && (!!drill || guided || seen.has(pl));   // on your own nobody tells you that something may be hiding, so a place you never went to is not called done
const mapOf12 = (() => { if (!STOOL) return null; const svg = $('mapArt'), NS = 'http://www.w3.org/2000/svg', bits = [], at = (pl, s, out) => { const a = arch(s, pl.up), x = -(a.x + a.nx * out), z = a.z + a.nz * out; return [40 + x * .98, pl.up ? 59 + (z - 6) * .92 : 49 - (z - 6) * .92]; };
  for (const pl of PLACES) { const p = document.createElementNS(NS, 'path'), lo = pl.lo + (pl.part === 1 ? 1.4 : 0), hi = pl.hi - (pl.part === 2 ? 1.4 : 0), out = pl.side & 1 ? 3.6 : -3.6; let d = ''; for (let i = 0; i <= 14; i++) { const [x, y] = at(pl, lo + (hi - lo) * i / 14, out); d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); } p.setAttribute('d', d); svg.appendChild(p); bits.push(p); }
  { const all = PLACES.flatMap(pl => [pl.lo, pl.mid, pl.hi].map(s => at(pl, s, pl.side & 1 ? 9 : -3))), xs = all.map(a => a[0]), ys = all.map(a => a[1]), x0 = Math.min(...xs), y0 = Math.min(...ys); svg.setAttribute('viewBox', [x0 - 5, y0 - 5, Math.max(...xs) - x0 + 10, Math.max(...ys) - y0 + 10].map(v => v.toFixed(1)).join(' ')); }
  const dot = document.createElementNS(NS, 'circle'); dot.setAttribute('r', 3.6); svg.appendChild(dot);
  return () => { const b = $('map'); b.hidden = view !== 'place' || ended || !!drill || intro; if (b.hidden) return; let n = 0; PLACES.forEach((pl, i) => { const ok = doneAt(pl), busy = !ok && seen.has(pl) && (todo(pl) || crumbs.some(k => k.pl === pl)); n += ok; bits[i].setAttribute('class', (ok ? 'ok' : busy ? 'busy' : '') + (pl === place ? ' me' : '')); });
    const [x, y] = at(place, place.mid, place.side & 1 ? 10 : -10); dot.setAttribute('cx', x.toFixed(1)); dot.setAttribute('cy', y.toFixed(1)); say('mapN', n + '/12'); b.setAttribute('aria-label', n + ' of 12 parts of the mouth finished. Back to the whole mouth'); }; })();
// when a group of teeth is clean, a light runs once across the picture with a soft chime, so you know you can stop here
function gleam() { const g = $('gleam'); g.classList.remove('on'); void g.offsetWidth; g.classList.add('on'); tone(660, 990, .22, .12); }
const toolHasWork = () => { const mine = here(); return kind === 'scaler' ? mine.some(c => c.state === 1) : kind === 'polisher' ? mine.some(c => c.state === 2) : kind === 'spray' ? crumbs.some(k => k.pl === place) : mine.some(c => c.state === 0); };
// Which tool has work here that the one in your hand does not? 'back' when the place is clean.
const redNow = () => red.some(z => z.pl === place && z.c.state === 0 && (z.k > .5 || z.rise)), felt = pl => has('mask') ? !pl.said : quiet.has(pl) && chips.some(c => c.pl === pl && c.state === 0);   // felt: the gum looks fine, but the patient's form names this place. A smoker's gum never turns red, so there every place counts until it has been checked, whether something hides in it or not
const workHere = () => { const mine = here(); return { scaler: mine.some(c => c.state === 1), polisher: mine.some(c => c.state === 2), spray: crumbs.some(k => k.pl === place), probe: redNow() || felt(place) }; };
const ASKS = { scaler: 'Hard tartar. What gets it off?', spray: 'Loose bits. What clears them?', polisher: 'A rough stain. What smooths it?' };
function situation() {   // the gum comes first: you check it before you clean
  if (!guided || drill || ended || intro || view !== 'place' || !place || swap > 0) return null; const work = workHere(); if (work.probe) return kind === 'probe' ? null : ['probe', redNow() ? 'The gum is red. What hides under it?' : has('mask') ? 'Pale gum. Is it clean underneath?' : 'Looks fine, but it feels sore.'];
  if (work[kind]) return null; const k = ['scaler', 'spray', 'polisher'].find(k => work[k]); return k ? [k, ASKS[k]] : null; }
// was there anything to do for the tool you just picked up? Checking gum you have not checked yet is never wrong.
const fitted = k => k === 'probe' ? workHere().probe || !place.said : workHere()[k] || k === 'spray' && (place.mir && fog > .2 || nicked.some(z => z.pl === place && z.bead && !z.wash));
function needTool() {
  if (!place) return ''; if (drill) return todo(place) && kind !== drill.tool ? drill.tool : ''; const mine = here(), work = workHere();
  if (work[kind]) return ''; const les = inLesson();
  return ['probe', 'scaler', 'spray', 'polisher'].find(k => work[k] && (!les || lesson.have.has(k))) || (mine.some(c => c.state === -1) ? '' : 'back');
}
// What little the screen says. On the whole mouth it sets the scene for a new patient or a new visit. At the teeth it stays silent, also in the mirror,
// where up and down are swapped: that is the thing this game is named after, and it is better found than told. A new tool pulses
// until you pick it up, and the tool with work pulses when you used the wrong one or have got nowhere for a few seconds.
function coach() {
  let t = '', show = ''; const first = learning() || !!drill, les = inLesson(), now = performance.now(), sit = situation();
  if (ended || intro || drill) t = '';
  else if (view === 'place') t = sit ? sit[1] : '';
  else if (!guided && learning()) t = seen.size ? '' : 'What do you see in this mouth?';
  else if (view === 'over') t = first || seen.size ? ''
    : visit > 1 ? lastTold ? '\u201c' + SAID[hist[visit - 2].did] + '\u201d' : ''
    : caseOf(patient) && caseOf(patient).ask ? caseOf(patient).ask
    : patient > 1 ? 'A new patient. What do you see in this mouth?' : '';
  say('hint', t);
  const want = view !== 'place' || ended ? '' : guided && les && lesson.fresh ? lesson.fresh : now < wrongUntil ? wrongWant : cleanAt(place) ? (wayOn() ? '' : 'back') : guided && lit ? sit ? sit[0] : needTool() : '';
  for (const b of document.querySelectorAll('#tools [data-tool]')) { b.classList.toggle('want', b.dataset.tool === want); }
  $('back').classList.toggle('want', want === 'back');
  // during the first visit a faint ring shows each move for your thumb until you have made it once. In the mirror its up and down are swapped.
  if (first && view === 'place' && !ended) { const mine = here();
    show = kind === 'scaler' && !did.scrape && mine.some(c => c.state === 1) ? (chips.some(c => c.hooked) ? 'pull' : 'hook') : kind === 'polisher' && !did.polish && mine.some(c => c.state === 2) ? 'sweep'
      : kind === 'spray' && !did.rinse && crumbs.some(k => k.pl === place) ? 'sweep' : kind === 'probe' && !did.probe && red.some(z => z.pl === place && z.c.state === 0) ? 'sweep' : ''; }
  if (wayOn() === 'O' && !did.over) { $('ghost').dataset.show = pid === null ? STOOL || place.side ? 'over' : 'over-in' : ''; } else $('ghost').dataset.show = pid === null && show && nudged ? show + (show !== 'sweep' && place.side === 0 && !STOOL ? '-in' : '') : '';
  // on the whole mouth of the first visit the circles with work pulse until you have picked one, and Finish pulses once every circle shows a tick
  marks.forEach(b => b.classList.toggle('first', first && !drill && view === 'over' && !ended && !asking && seen.size < 2 && b.classList.contains('work')));
  $('finish').classList.toggle('want', first && view === 'over' && !ended && PLACES.every(pl => !redHere(pl) && !open(pl) && !crumbs.some(q => q.pl === pl)));
}
// On the stool the row does not always run from left to right. The two arrows stand where the row goes on, and the ring that shows a move turns the way the tooth stands.
function layWays() { if (!STOOL) return; const { sx, sy, cx, cy } = readAxes(place); for (const [id, d] of [['goL', -1], ['goR', 1]]) { const b = $(id), x = sx * d, y = sy * d, up = Math.abs(y) > Math.abs(x) * 1.15; b.dataset.at = up ? y < 0 ? 'top' : 'bottom' : x < 0 ? 'left' : 'right'; b.style.setProperty('--turn', (Math.round(Math.atan2(y, x) * 180 / Math.PI) + (d < 0 ? 180 : 0)) + 'deg'); }
  $('ghost').style.setProperty('--turn', Math.round(Math.atan2(cx, -cy) * 180 / Math.PI) + 'deg'); const q = across(place); frameAt(place, sc); $('across').style.setProperty('--turn', Math.round(Math.atan2(cx, -cy) * 180 / Math.PI) + 'deg'); }
function hud() {
  lessonAdvance();
  const n = place ? todo(place) : 0, cr = !!place && crumbs.some(k => k.pl === place);
  say('where', bye ? byeWhere : view === 'over' || view === 'desk' ? nameOf(patient) + (visit > 1 ? ' \u00b7 visit ' + visit : '') : place.short + (n ? ' \u00b7 ' + n + (drill && drill.deep ? ' to find' : ' to do') : cr ? ' \u00b7 rinse' : cleanAt(place) ? ' \u00b7 clean' : ''));
  $('nicks').hidden = true; $('home').hidden = intro || view === 'place' || ended; $('where').hidden = view === 'desk'; $('clock').hidden = calm || intro || ended || !!drill;
  if (view === 'place' && !ended) { const ok = cleanAt(place); if (ok && !place.done) gleam(); place.done = ok; }
  // the ways on are always there, quietly; the one that leads to the nearest work stands out once this place is clean. In a practice round only that one shows
  { const on = wayOn(), may = mayGo(), o = place ? place.side & 1 : 0; if (may) layWays(); { const j = $('jaw'); j.hidden = !STOOL || !may || !!drill && on !== 'J'; j.classList.toggle('want', on === 'J'); if (place) say('jaw', place.up ? 'Lower teeth' : 'Upper teeth'); } for (const [id, k, d] of [['goL', 'L', -1], ['goR', 'R', 1]]) { const b = $(id); b.hidden = !may || !!drill && on !== k; b.classList.toggle('want', on === k); if (may) b.setAttribute('aria-label', 'To ' + beside(place, d).name.toLowerCase()); }
    const b = $('across'); b.hidden = !may || !!drill && on !== 'O'; b.classList.toggle('want', on === 'O'); b.classList.toggle('in', !o); say('acrossTo', o ? 'Inside' : 'Outside'); }
  if (guided && !drill && mayGo() && PLACES.every(cleanAt)) { clearTimeout(outTimer); outTimer = setTimeout(() => { if (guided && mayGo() && pid === null && PLACES.every(cleanAt)) leave(); }, 1700); }   // all clean: the view goes back by itself, so you see the whole of it and the way to finish
  { const show = !drill && !!caseOf(patient).chart && view === 'over' && !ended && !intro && !asking; $('toDesk').hidden = !show; $('toDesk').classList.toggle('alone', !seen.size); $('toChair').hidden = view !== 'desk' || ended || intro; say('toChair', seen.size ? 'Back to the chair' : 'Go to the chair'); }
  if (mapOf12) mapOf12();
  $('tools').hidden = view !== 'place' || ended; $('finish').hidden = !!drill || intro || view !== 'over' || ended || !seen.size; $('marks').hidden = intro || view !== 'over' || (ended && !asking);
  for (const b of document.querySelectorAll('#tools [data-tool]')) { b.setAttribute('aria-pressed', String(!swap && !free && b.dataset.tool === kind)); b.classList.toggle('taking', swap > 0 && b.dataset.tool === swapTo); if (b.dataset.tool === 'probe') { const ok = !!place && place.checked && here().some(c => c.deep); b.classList.toggle('ok', ok); b.setAttribute('aria-label', ok ? 'Probe, found what was hiding here' : 'Probe'); } }
  marks.forEach(b => { const all = b.all, pl = all[0], sum = all.reduce((n, q) => n + todo(q), 0), k = sum, cr = crumbs.some(q => all.includes(q.pl)), hot = all.some(redHere), was = !hot && !(guided && !drill && all.some(felt)) && (guided || !!drill || all.every(q => seen.has(q))); b.hidden = !!task && !task.at.some(i => all.includes(PLACES[i])); b.className = 'mark' + (k || cr ? ' work' : was ? ' clear' : '');  // a tick needs it all: gum checked from end to end, nothing left that you know of, and rinsed
    b.innerHTML = k ? String(k) : cr ? '<svg viewBox="0 0 24 24"><path d="M12 4c3 4 5 6.5 5 9.5a5 5 0 0 1-10 0C7 10.5 9 8 12 4z"/></svg>' : was ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : '?';
    b.setAttribute('aria-label', (all.length > 1 ? pl.name.replace(', outside', '') : pl.name) + (k ? ', ' + k + ' to do' : cr ? ', needs a rinse' : was ? ', checked and clean' : hot ? ', red gum to check' : ', still to check')); });
  // while you choose the advice, each marker shows how many pieces its place had at the start
  if (asking) marks.forEach((b, i) => { const n = chips.filter(c => b.all.includes(c.pl)).length; marks[i].className = 'mark work'; marks[i].innerHTML = String(n); marks[i].setAttribute('aria-label', b.all[0].short + ', ' + n + ' pieces at the start'); });
  if (drill && !intro && !ended && !roundDone && PLACES.every(cleanAt)) { roundDone = true; setTimeout(endRound, 1100); }
  document.body.classList.toggle('placed', view === 'place' && !ended); coach();
}
// Changing tools takes a moment, as it does at the chair: you put one down and pick the next one up. For that moment your hand is empty and the booked
// time runs on. So which tool you take, and when, is a call you make: scale a whole group of teeth and then rinse, or change for every lump and lose time.
let swap = 0, swapTo = '', swaps = 0, past = 0, flickOk = true, crossed = false, slid = false, outTimer = 0;   // slid: this swipe has already gone on to the next teeth, so letting go does not also throw the tool over them
// The tool in your hand can be put down: tap it again. With an empty hand a drag only moves you, as if you took hold of the picture: along the row, and up or down to the other side.
let free = false;
function putDown() { free = true; unhook(); hissOff(); press = 0; tone(420, 300, .07, .06); toast('Empty hand. Drag to look around.', 1900); hud(); }
function glide(dx, dy) { if (slid || crossed) return; const k = upp * 1.5, mid2 = (place.lo + place.hi) / 2, half = Math.max(0, (place.hi - place.lo) / 2 - 9) * .3, from2 = clamp(tip.s, mid2 - half, mid2 + half), to = from2 - dx * k, s = clamp(to, mid2 - half, mid2 + half), beyond = (to - s) / k; tip.s = s;
  if (!beyond || beyond * edge < 0) edge = 0; edge += beyond; past = Math.abs(dy) > Math.abs(dx) ? past + dy : past * .8;
  leaning(edge > 0 ? 'goR' : 'goL', maySwipe() ? Math.abs(edge) / TUNE.along : 0); if (Math.abs(edge) > TUNE.along && maySwipe()) { const dir = Math.sign(edge); edge = 0; slid = true; goAlong(dir); } else if (Math.abs(past) > 100 && maySwipe()) { past = 0; goOver(tip.s); } }
function takeTool(k) { if (view !== 'place' || ended) return; if (!swap && k === kind) { if (!free) return putDown(); free = false; tone(430, 520, .05, .05); return hud(); } if (free) free = false; if (swap && k === swapTo) return; SEEN.cut = true; unhook(); hissOff(); press = 0;
  if (swap && k === kind) { swaps--; tone(430, 520, .05, .05); if (held === kind) { swap = 0; swapTo = ''; } else { swapTo = k; swap = HALF * (1 + inHand); } return hud(); }   // if you had not let go of it yet, it just comes back; otherwise the hand goes and gets it
  swapTo = k; swap = TUNE.swap; swaps++; tone(420, 300, .07, .06); hud(); }
function setTool(k) { free = false; swap = 0; swapTo = ''; unhook(); hissOff(); press = 0; miss = 0; wrongUntil = 0; kind = held = k; for (const name in shapes) shapes[name].visible = !!place && name === kind + (place.hook ? 1 : 0); hud(); }
function unhook() { bigLoose(); const c = chips.find(c => c.hooked); if (c) { c.hooked = false; c.mesh.material = matOf(c); c.mesh.position.copy(c.home); } }
const turnA = V(), turnB = V(); function headTurn(k) { const la = turnA.copy(from.tgt).sub(from.pos).length(), lb = turnB.copy(goal.tgt).sub(goal.pos).length(); turnA.divideScalar(la); turnB.divideScalar(lb); const th = Math.acos(clamp(turnA.dot(turnB), -1, 1)); if (th > .001) turnA.multiplyScalar(Math.sin((1 - k) * th)).addScaledVector(turnB, Math.sin(k * th)).divideScalar(Math.sin(th)); cur.tgt.copy(cur.pos).addScaledVector(turnA, la + (lb - la) * k); }   // the eye goes straight from one thing to the other, never past it and back
function swing(time) { lampWas = lampAt; from.pos.copy(cur.pos); from.tgt.copy(cur.tgt); tk = 0; tkFor = time || .85; }
// A second test with a newcomer showed the one thing she could not work out: she saw tartar on the next tooth, moved the tool towards it, and it stopped
// at an edge she could not see. So a place can also be entered by pushing the tool past the edge of its neighbour: dir says from which side you come.
function enter(pl, dir, at) {
  if (ended) return; const rel = place && view === 'place' ? tip.y - gumAt(place.side, tip.s) : 4, sw = swap, st = swapTo, had = held;   // a change of tool you began goes on while you move to other teeth
  if (pl !== PLACES[0]) lessonOver(); wrongUntil = 0; edge = 0; leaning('', 0); pl.done = cleanAt(pl); place = pl; view = 'place'; seen.add(pl); running = true; armed = true; sc = clamp(pl.mid, pl.lo + 9, pl.hi - 9); tip.s = pl.mid; tip.y = gumAt(pl.side, pl.mid) + 4;
  // at the front the tool comes in from the right, so it starts to the right of what you are after and does not lie over it
  if (learning() && !taught && pl === PLACES[0]) { const c = chips.find(c => c.pl === pl && c.state === 1); if (c) { tip.s = clamp(c.s + 3, pl.lo, pl.hi); tip.y = Math.min(topAt(pl.side, tip.s) - .5, c.y + 3.5); } }
  else { const hid = chips.filter(c => c.pl === pl && c.state === 0 && !quiet.has(pl)); if (hid.length && pl === PLACES[0]) { tip.s = clamp(Math.max(...hid.map(c => c.s)) + 3.2, pl.lo, pl.hi); tip.y = gumAt(pl.side, tip.s) + 4; } }
  // you lean in where there is something to see: with one lump far back you look at the far back, not at the clean middle. What hides under the gum stays for you to find
  if (STOOL && pl !== PLACES[0]) { const due = chips.filter(c => c.pl === pl && c.state === 1).map(c => c.s); if (due.length) { sc = clamp((Math.min(...due) + Math.max(...due)) / 2, pl.lo + 9, pl.hi - 9); const free = [0, 3, -3, 5, -5, 7, -7].map(d => sc + d).find(s => due.every(q => Math.abs(q - s) > 2.6)); tip.s = clamp(free === undefined ? sc : free, pl.lo, pl.hi); tip.y = gumAt(pl.side, tip.s) + 4; } }
  if (dir) { tip.s = dir > 0 ? pl.lo : pl.hi; tip.y = Math.min(topAt(pl.side, tip.s) - .3, gumAt(pl.side, tip.s) + Math.max(1.5, rel)); sc = clamp(tip.s, pl.lo + 9, pl.hi - 9); }
  if (at !== undefined) { tip.s = clamp(at, pl.lo, pl.hi); tip.y = topAt(pl.side, tip.s) - 1; sc = clamp(tip.s, pl.lo + 9, pl.hi - 9); }   // over the teeth: you arrive at the same teeth, just under their biting edge
  if (pl.hold) rigSize = 1; else if (pl.mir && STOOL) rigSize = pl.up ? 1.12 : 1.08; else if (pl.mir) { rigSize = pl.span / 28.6; discTo.setFromUnitVectors(V(0, 0, 1), V(0, pl.tilt, Math.sqrt(1 - pl.tilt * pl.tilt))); }
  if (inHand > .02 && tool.visible && had !== undefined && !CALMER.matches) { toolT = 0; SEEN.go = true; HAND.edgeWas.copy(HAND.edge); toolFrom.copy(inHand < 1 ? handAt : tool.position); toolWas = Object.keys(shapes).find(k => shapes[k].visible) || ''; } else toolT = 1;
  depthNow = null; tool.visible = true; poseFor(pl, sc, goal); upp = goal.upp; swing(); { const was = free; setTool(kind); free = was; if (free) { if (!inChair) inHand = 0; hud(); } SEEN.cut = SEEN.rigCut = true; }   // the game never hands you a tool: you hold what you last held
  if (sw > 0) { swap = Math.max(sw, HALF * (1 + inHand)); swapTo = st; held = had; hud(); }
}
// ---- the computer. Nobody starts on a mouth they know nothing about: first you turn to the screen and look at the patient's tooth chart. It shows who this is, what was
// found before and where, and what the patient says themselves. Then you go to the chair. The teeth on it are drawn from the model, looked at from above, so a mark on
// the chart is where you will find it in the mouth. Next to each tooth is its number, the way dentists in most countries count: 31 is the first tooth left of the middle.
const DESK = (() => {
  const g = new T.Group(), shell = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ color: 0xdfe5e3, roughness: .45, envMapIntensity: .7 })), rim = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0x16211f, toneMapped: false })), arm = new T.Mesh(new T.CylinderGeometry(7, 7, 400, 24), shell.material);
  const c = document.createElement('canvas'); let x = c.getContext('2d'); const tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding; tex.generateMipmaps = false; tex.minFilter = T.LinearFilter; const glass = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
  g.add(shell, rim, arm, glass); g.visible = false; scene.add(g);
  const plate = (w, h, rad, deep) => { const s = new T.Shape(), a = w / 2, b = h / 2; s.moveTo(-a + rad, -b); s.lineTo(a - rad, -b); s.quadraticCurveTo(a, -b, a, -b + rad); s.lineTo(a, b - rad); s.quadraticCurveTo(a, b, a - rad, b); s.lineTo(-a + rad, b); s.quadraticCurveTo(-a, b, -a, b - rad); s.lineTo(-a, -b + rad); s.quadraticCurveTo(-a, -b, -a + rad, -b); return deep ? new T.ExtrudeGeometry(s, { depth: deep, bevelSize: 1.2, bevelThickness: 1.2, bevelSegments: 4, curveSegments: 10 }) : new T.ShapeGeometry(s, 10); };
  let W = 345, H = 560, K = .72, outline = null, outlineOf = null, map = null, far = 1000; const at = V(), eye = V(), look = V(Math.sin(.84), -.06, -Math.cos(.84)).normalize();
  // the outline of every tooth from above: the points of the model that lie furthest out, seen from its own middle (along the row, and outwards)
  function outlines() { if (outline && outlineOf === mouthKey()) return outline; outlineOf = mouthKey(); return outline = (STOOL ? [0, 1] : [0]).map(up => (up ? window.JAW_UP.teeth : teeth).map((t, i) => { const P = made[(up ? 'up_tooth_' : 'tooth_') + String(i).padStart(2, '0')].geometry.attributes.position, a = arch(t.s, up), pts = []; let mx = 0, mz = 0; for (let k = 0; k < P.count; k += 2) { mx += P.getX(k); mz += P.getZ(k); } mx /= P.count / 2; mz /= P.count / 2;
    for (let k = 0; k < P.count; k += 2) { const x0 = P.getX(k) - mx, z0 = P.getZ(k) - mz; pts.push([x0 * a.nz - z0 * a.nx, x0 * a.nx + z0 * a.nz]); }
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = list => { const h = []; for (const q of list) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
    return { hull: half(pts).concat(half(pts.slice().reverse())), s: t.s, kind: t.kind }; })); }
  const wrap = (text, w) => { const out = []; let line = ''; for (const word of text.split(' ')) { const next = line ? line + ' ' + word : word; if (line && x.measureText(next).width > w) { out.push(line); line = word; } else line = next; } if (line) out.push(line); return out; };
  const INK = '#12302f', SOFT = '#4d6462', DYE = '#6536d6', FEEL2 = '#b8336a', font = (w, s) => { x.font = w + ' ' + s + 'px "Helvetica Neue", Helvetica, Roboto, Arial, sans-serif'; };
  function drawRows(rows, T2, k, ox, d) { x.lineJoin = x.lineCap = 'round';
    for (const [up, y0, dn] of rows) { const X = v => ox + v * k, Y = v => y0 + v * k * dn, trace = (q, pts, close) => { x.beginPath(); pts.forEach((v, i) => i ? x.lineTo(X(q.s + v[0]), Y(v[1])) : x.moveTo(X(q.s + v[0]), Y(v[1]))); if (close) x.closePath(); };
      T2[up].forEach((q, i) => { trace(q, q.hull, true); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 1.3; x.strokeStyle = '#6f8583'; x.stroke(); x.lineWidth = 1; x.strokeStyle = '#a9b8b6';
        if (q.kind === 'mol') { trace(q, [[-3.2, .2], [-1.2, -.3], [1.2, .3], [3.2, -.1]]); x.stroke(); trace(q, [[-1.3, 2.4], [-1.2, -.3]]); x.stroke(); trace(q, [[1.2, .3], [1.1, -2.6]]); x.stroke(); } else if (q.kind === 'pm') { trace(q, [[-1.5, .2], [0, -.3], [1.5, .2]]); x.stroke(); } else { trace(q, [[-1.3, .1], [1.3, .1]]); x.stroke(); }
        x.fillStyle = SOFT; font(500, 12); x.textAlign = 'center'; x.fillText(String(up ? i < 7 ? 17 - i : 14 + i : i < 7 ? 47 - i : 24 + i), X(q.s), y0 + dn * 31 + 4); });
      for (const pl of d.feel) if (pl.up === up) { const v = pl.side & 1 ? 6.6 : -6.6; x.strokeStyle = FEEL2; x.lineWidth = 2.6; x.setLineDash([1, 5.5]); x.beginPath(); x.moveTo(X(pl.lo + 1), Y(v)); x.lineTo(X(pl.hi - 1), Y(v)); x.stroke(); x.setLineDash([]); }
      d.marks.slice(up * 28, up * 28 + 28).forEach((n, j) => { if (!n) return; const q = T2[up][j % 14], s = j < 14 ? 1 : -1, m = Math.max(...q.hull.map(v => v[1] * s)), w = Math.max(...q.hull.map(v => Math.abs(v[0]))), e = q.hull.filter(v => v[1] * s > m * .42 && Math.abs(v[0]) < w * .9).sort((a, b) => a[0] - b[0]).map(v => [v[0], v[1] + s * .2]); if (e.length < 2) return; trace(q, e); x.lineWidth = 2.6 + Math.min(3, n) * .8; x.strokeStyle = DYE; x.stroke(); }); } }
  // the same teeth on the report card, marked where tartar stayed on
  function chart(c2, marks) { const w = c2.clientWidth || 330, h = 196, px = Math.min(3, window.devicePixelRatio || 1), was = x; c2.width = Math.round(w * px); c2.height = Math.round(h * px); x = c2.getContext('2d'); x.setTransform(px, 0, 0, px, 0, 0);
    try { const T2 = outlines(), rows = T2.length > 1 ? [[1, 56, -1], [0, 140, 1]] : [[0, 90, 1]]; drawRows(rows, T2, w / 117, w / 2, { feel: [], marks }); x.fillStyle = 'rgba(18,48,47,.2)'; if (rows.length > 1) x.fillRect(0, 97.5, w, 1); } finally { x = was; } }
  function paint(d) { const px = Math.min(2.5, Math.max(2, window.devicePixelRatio || 1)), low = (stage.clientHeight || 700) < 720, pad = 18; c.width = Math.round(W * px); c.height = Math.round(H * px); tex.dispose(); x.setTransform(px, 0, 0, px, 0, 0); x.fillStyle = '#fbfdfc'; x.fillRect(0, 0, W, H); x.textBaseline = 'alphabetic';
    x.fillStyle = INK; x.textAlign = 'left'; font(600, 22); x.fillText(d.name, pad, 36); x.textAlign = 'right'; x.fillStyle = SOFT; font(500, 15); x.fillText(d.right, W - pad, 35); x.textAlign = 'left'; x.fillText(d.sub, pad, 57); x.fillStyle = 'rgba(18,48,47,.16)'; x.fillRect(pad, 69, W - 2 * pad, 1);
    // The teeth as every practice draws them: the upper row above, the lower row below, the patient's right on your left, and each tooth under its number (the first digit is the
    // quarter of the mouth, the second counts from the middle). The cheek side is on the outside of each row, the tongue side towards the line between them.
    const k = (W - 2 * pad) / 112, ox = W / 2, T2 = outlines(), rows = T2.length > 1 ? [[1, 128, -1], [0, 212, 1]] : [[0, 140, 1]]; map = { k, ox, rows };
    x.lineJoin = x.lineCap = 'round'; const base = rows[rows.length - 1][1];
    drawRows(rows, T2, k, ox, d);
    x.fillStyle = 'rgba(18,48,47,.2)'; if (rows.length > 1) x.fillRect(pad, (rows[0][1] + base) / 2 - .5, W - 2 * pad, 1); x.fillRect(ox - .5, rows[0][1] - 24, 1, base - rows[0][1] + 48);
    x.fillStyle = SOFT; font(500, 12.5); x.textAlign = 'left'; x.fillText('Right', pad, 86); x.textAlign = 'right'; x.fillText('Left', W - pad, 86);
    let lx = pad; { const key = [d.marks.some(Boolean) ? [d.old, 0] : null, d.feel.length ? ['Feels sore', 1] : null].filter(Boolean); font(500, 13); for (const [text, kind2] of key) { const y = base + 56; x.lineWidth = kind2 ? 2.6 : 5; x.strokeStyle = kind2 ? FEEL2 : DYE; if (kind2) x.setLineDash([1, 5.5]); x.beginPath(); x.moveTo(lx + 2, y); x.lineTo(lx + 18, y); x.stroke(); x.setLineDash([]); x.fillStyle = INK; x.textAlign = 'left'; x.fillText(text, lx + 26, y + 4.5); lx += x.measureText(text).width + 46; } }
    // what is written down
    let y = base + (lx > pad ? 88 : 66); x.textAlign = 'left'; for (const [head, text] of d.notes) { font(500, 13.5); x.fillStyle = SOFT; x.fillText(head, pad, y); y += low ? 17 : 19; font(600, low ? 15 : 16); x.fillStyle = INK; for (const line of wrap(text, W - 2 * pad)) { x.fillText(line, pad, y); y += low ? 18 : 20; } y += low ? 5 : 10; } tex.needsUpdate = true; still = 0; return y; }
  return { g, chart, ready() { r.initTexture(tex); }, get eye() { return eye; }, get at() { return at; },
    open(d) { const w = stage.clientWidth || 390, h = stage.clientHeight || 700, room = h - 168; W = Math.round(Math.min(w - 34, 420)); H = Math.round(Math.min(room, 640)); const need = paint(d); if (need + 8 < H) { H = Math.round(need + 8); } K = 250 / W; paint(d); far = h * K / (2 * TAN);
      shell.geometry.dispose(); rim.geometry.dispose(); shell.geometry = plate((W + 20) * K, (H + 20) * K, 12 * K, 9); rim.geometry = plate((W + 8) * K, (H + 8) * K, 6 * K, 0); shell.position.z = -10.6; rim.position.z = .25; glass.position.z = .5; glass.scale.set(W * K, H * K, 1); arm.position.set(0, H * K / 2 + 190, -14);
      eye.set(70, 330, 330); at.copy(eye).addScaledVector(look, far); g.position.copy(at).addScaledVector(UP, (h / 2 - 62 - Math.max(0, (room - 20 - H) / 2) - H / 2) * K); g.lookAt(tmp.copy(g.position).sub(look)); g.visible = true; },
    // which teeth did the finger land on?
    hit(ray) { const q = ray.intersectObject(glass, false)[0]; if (!q || !map) return null; const px = q.uv.x * W, py = (1 - q.uv.y) * H, s = (px - map.ox) / map.k; for (const [up, y0, dn] of map.rows) { const v = (py - y0) * dn; if (Math.abs(v) < 40) return PLACES.find(pl => pl.up === up && s >= pl.lo - 1.2 && s <= pl.hi + 1.2 && !!(pl.side & 1) === v > 0) || null; } return null; } }; })();
// what the chart says about the patient in the chair
function chartOf() { const c = caseOf(patient), was = hist[visit - 2], marks = Array(56).fill(0), feel = has('mask') ? [] : [...quiet], notes = []; if (visit < 2) for (const i of c.found || []) marks[14 + i] = 1; else if (was && was.map) [...was.map].forEach((n, i) => { marks[i] = +n; });
  if (visit < 2) { if (c.chart) notes.push(['Last cleaning, ' + c.last, c.chart]); } else { notes.push(['Six months ago', was && was.arrived !== undefined ? was.arrived + (was.arrived === 1 ? ' lump' : ' lumps') + ', cleaned to ' + was.clean + '%.' + (was.g >= ROUGH ? ' It hurt.' : '') : 'You were here.']); if (lastTold) notes.push(['You said', capital(TOLD[lastTold]) + '.']); if (lastTold && was) notes.push(['At home', '\u201c' + SAID[was.did] + '\u201d']); }
  const says = has('mask') ? [] : [...quiet].map((pl, i) => FEEL[(patient + i) % FEEL.length] + '.'); notes.push(['The patient says', says.length ? says.map(l => '\u201c' + l + '\u201d').join(' ') : visit < 2 ? '\u201c' + c.says + '\u201d' : '\u201cNothing hurts and nothing bleeds.\u201d']);
  return { name: c.who, right: visit > 1 ? 'Visit ' + visit : 'First visit', sub: c.age + ' years old', old: visit < 2 ? 'Tartar found' : 'Tartar last time', marks, feel, notes }; }
// The jaw on the tray is for the start screen. Once somebody is called in they lie in the chair, and everything that lay on the tray is out of the way.
function lieDown(on) { if (!STOOL || on === inChair) return; inChair = on; lying.matrix.copy(on ? LIE : STAND); lying.updateMatrixWorld(true); CAVE.value = on ? 1 : 0; worldDir(0, OPENING.value.set(0, .28, .96)); jaws[1].visible = on; for (const o of chairSet) o.visible = on; made.base.visible = made.tray.visible = soft.visible = !on; for (const o of TABLE) o.visible = !on; sun.color.setHex(on ? 0xfff6ea : 0xfff3e0); steelIn(on); sun.intensity = on ? 1.7 : 1.85; sky.intensity = on ? .12 : .16; sky.groundColor.setHex(on ? 0xb87a72 : 0x8fa39d); gumMat.color.setHex(on ? 0xc4666a : 0xcb666d); tartarTone(); still = 0; }
// old tartar, tobacco and tea are darker than what grew since last year
function tartarTone() { const l = LOOKS[((patient - 1) % LOOKS.length + LOOKS.length) % LOOKS.length], k = inChair ? l.old : 1; [[dye, 0x8f5628, 0xd6a26c], [dyeDeep, 0x7c4520, 0xbf8550]].forEach(([m, lying, table]) => { const c = m.color.setHex(inChair ? lying : table); c.r *= k; c.g *= k ** 1.12; c.b *= k ** 1.2; }); if (HUGE.mat) HUGE.mat.color.copy(dyeDeep.color); }
let deskReady = '', homeRest = 0; const deskKey = () => [patient, visit, has('mask'), stage.clientWidth, stage.clientHeight, lastTold, [...quiet].length, hist.length].join();
function prepareDesk() { if (FACE) FACE.get(LOOKS[((patient - 1) % LOOKS.length + LOOKS.length) % LOOKS.length]); const was = DESK.g.visible; DESK.open(chartOf()); DESK.ready(); DESK.g.visible = was; deskReady = deskKey(); }
function toDesk(time) { unhook(); hissOff(); lessonOver0(); $('toast').classList.remove('on'); const d = chartOf(); if (seen.size || deskReady !== deskKey()) DESK.open(d); DESK.g.visible = true; deskReady = ''; view = 'desk'; place = null; toolT = 1; swing(time || 1.15); say('deskSays', d.name + ', ' + d.sub + '. ' + d.notes.map(n => n.join(': ')).concat(formLines()).join(' ')); hud(); deaf(500); }
function toChair(pl) { if (view !== 'desk') return; tone(420, 640, .12, .05); trayT = 0; if (learning() && guided && !seen.size) enter(PLACES[0]); else if (pl) enter(pl); else leave(); swing(1.25); deaf(600); }
const lessonOver0 = () => { if (seen.size) lessonOver(); };
function leave() { unhook(); lessonOver(); $('toast').classList.remove('on'); view = 'over'; place = null; toolT = 1; SEEN.cut = SEEN.rigCut = SEEN.rigAway = true; swing(); hud(); }   // on its way out the mirror first goes all the way, before it comes in somewhere else
function reset() { lookOf(patient); tartarTone();
  // further down, a place counts as checked when nothing is hiding in it (any more)
  layChips(patient, visit); fog = 0; lessonReset(); $('report').hidden = false; $('advice').hidden = true; $('file').hidden = true; asking = false; bye = false; $('bye').hidden = true; hist[visit - 1] = { arrived: chips.length, z: spread() };
  if (!intro) keep();  // the file is kept, so a patient can be picked up again at the start of the visit they are on. Not while you only look through the waiting room.
  $('home').dataset.sure = ''; swaps = 0; picks = fits = 0; swap = 0; swapTo = ''; free = false; wet = .06; ejOn = false; ejIn = ejRest = 0;
  for (const pl of PLACES) { pl.checked = !chips.some(c => c.pl === pl && c.state === 0); pl.swept = 0; pl.said = false; pl.done = false; } nicks = 0; extra = 0; booked = bookedFor(); tLeft = booked; clearTimeout(cardTimer); running = false; ended = false; seen.clear(); kind = drill ? drill.tool : 'scaler'; roundDone = false; $('round').hidden = true; view = 'over'; spin = 0; lean = inChair ? .92 : LEAN0; place = null; glassIn = inHand = 0; toolT = 1; rig.visible = false; tool.visible = false;
  $('done').hidden = true; $('clock').classList.remove('low'); say('clock', clockText(tLeft)); hud();
}

// Which way does the tip go for a push of the finger? It follows the finger as you see it, whatever angle you look from: along the row where the row runs on the screen, and up
// the tooth where the tooth points on the screen. In the mirror it follows what you see in the mirror. The answer is counted along the row (s) and towards the biting edge.
const axis = { sx: 1, sy: 0, cx: 0, cy: -1 }, camR = V(), camU = V();
function readAxes(pl) { if (!pl) return axis; if (!inChair) { Object.assign(axis, { sx: 1, sy: 0, cx: 0, cy: pl.side ? -1 : 1 }); return axis; }
  const e = pl.eye; camU.copy(UP).addScaledVector(e, -e.y).normalize(); camR.crossVectors(camU, e);
  // both directions are read off the tooth under the tip: the way along the row, and the way from the gum to the edge. Taken over a whole tooth, so they do not jump about on every bump
  const s = clamp(tip.s, pl.lo + 3, pl.hi - 3), y = clamp(tip.y, gumAt(pl.side, s) + 1, topAt(pl.side, s) - 1); bIn.copy(inRoom(pl.side, s + 3, y, 0)).sub(inRoom(pl.side, s - 3, y, 0)).normalize(); bUp.set(0, 0, 0);
  for (const d of [-2, 0, 2]) bUp.add(inRoom(pl.side, s + d, topAt(pl.side, s + d) - .8, 0)).sub(inRoom(pl.side, s + d, gumAt(pl.side, s + d) + .8, 0)); bUp.normalize(); if (pl.mir) { const N2 = goal.N; bIn.addScaledVector(N2, -2 * bIn.dot(N2)); bUp.addScaledVector(N2, -2 * bUp.dot(N2)); }
  let sx = bIn.dot(camR), sy = -bIn.dot(camU), cx = bUp.dot(camR), cy = -bUp.dot(camU); const a = Math.hypot(sx, sy) || 1, b = Math.hypot(cx, cy) || 1; return Object.assign(axis, { sx: sx / a, sy: sy / a, cx: cx / b, cy: cy / b }); }
function toTeeth(dx, dy) { const { sx, sy, cx, cy } = readAxes(place); let det = sx * cy - sy * cx; if (Math.abs(det) < .45) det = .45 * (det < 0 ? -1 : 1); return [(dx * cy - dy * cx) / det, (sx * dy - sy * dx) / det]; }
function move(dx, dy) { if (view === 'place') moveOn(...toTeeth(dx, dy)); }
function moveOn(dx, dy) { if (swap || crossed) return;   // an empty hand does nothing
   // a fast swipe is taken in small steps, so the tip never jumps over a piece
  if (view !== 'place' || ended) return;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) * upp / .5)); for (let i = 0; i < n && !ended; i++) step(dx / n, dy / n);
}
function step(dx, dy) { if (free) return glide(dx, dy); if (HUGE.hook) { dx *= .35; dy *= .5; }   // it holds on: your finger goes twice as far as the tool
  // pushing on past the edge of these teeth for about a thumb's width slides the tool over to the next teeth on the same side of the jaw
  { const to = tip.s + dx * upp, beyond = to - clamp(to, place.lo, place.hi); if (!beyond || beyond * edge < 0) edge = 0; edge += beyond / upp; const dir = Math.sign(edge), need = nextTo(place, dir) ? TUNE.along : TUNE.along * 1.4, ok = dir && !(Math.abs((dir > 0 ? place.hi : place.lo) - fromS) > TUNE.endNear) && !chips.some(c => c.hooked) && maySwipe();
    leaning(dir > 0 ? 'goR' : 'goL', ok ? Math.abs(edge) / need : 0); if (ok && Math.abs(edge) > need) { edge = 0; goAlong(dir); return; } }   // behind the last back tooth it goes round to the other side
  const sd = place.side, s1 = clamp(tip.s + dx * upp, place.lo, place.hi), gum = gumAt(sd, s1);
  // outside, the tip follows your finger. Inside you watch the mirror, and there away and toward are swapped: finger toward you takes the tip up the tooth.
  // Near the gum the tip follows the gum line as you move sideways, so a level sweep of the thumb traces the gum over every rise between two teeth.
  const g0 = gumAt(sd, tip.s), y0 = chips.some(c => c.hooked) ? tip.y : tip.y + (gum - g0) * (1 - sm(2, 4.5, tip.y - g0));
  const raw = y0 + dy * upp, down = Math.max(0, y0 - raw), was = press;
  // Pushing on past the biting edge takes the tool over the teeth to their other side, slowly or quickly. Not in a swipe that pulled a lump off, or every strong pull
  // would send you over. Coming back down starts the count again, so rubbing up and down near the edge never adds up.
  { const top = topAt(sd, s1) - .2; if (chips.some(c => c.hooked)) flickOk = false;
    if (raw > top && flickOk && maySwipe() && dy > 1.5 * Math.abs(dx)) { past += (raw - Math.max(top, y0)) / upp; if (past > TUNE.over * .3) leaning('across', past / TUNE.over); if (past > TUNE.over) { goOver(s1); return; } } else if (raw < top - .3) past = 0; }
  // The scaler comes to rest on the gum line. Only pushing on into the gum counts as a touch, so a thumb that lands on the gum has room to stop.
  // Sliding sideways along the gum never counts: the tip rides over it.
  // The probe is allowed the same slip, but it takes three times the push: checking red gum with a light touch is what a probe is for, digging into it is not.
  if ((kind === 'scaler' || kind === 'probe') && raw < gum) { if (armed) press += Math.min(down, gum - raw) * (kind === 'probe' ? .33 : 1); } else press = 0;
  const y1 = clamp(raw, gum - (kind === 'scaler' ? Math.min(TUNE.gumDip, press * .35) : TUNE.gumDip), topAt(sd, s1) - .2), went = Math.hypot(s1 - tip.s, y1 - tip.y);
  tip.s = s1; tip.y = y1;
  const over = st => here().some(c => c.state === st && Math.abs(tip.s - c.s) < c.r * 1.3 && Math.abs(tip.y - c.y) < c.r * 1.3), onGrit = () => crumbs.some(k => k.pl === place && Math.abs(tip.s - k.s) < 1.5 && Math.abs(tip.y - k.y) < 1.5);
  if (place.mir && !did.mirror) { mirrorPath += went; if (mirrorPath > 30) { did.mirror = true; coach(); } }
  // leaning on the gum: the same for the scaler and the probe, only the probe forgives three times as much
  if (press > 0 && armed) { if (!was) buzz(6); ring.position.copy(inRoom(sd, s1, y1, .15)); ringLife = Math.max(ringLife, .25 + .5 * Math.min(1, press / TUNE.press)); }  // a ring closes in as a warning while you lean on the gum
  if (armed && press > TUNE.press) { armed = false; press = 0; const hurt = sore.some(z => z.pl === place && tip.s >= z.a && tip.s <= z.b); const dbl = hurt || has('tender'); nicks++; if (STOOL && alive.gulp === 1) alive.gulp = 0; if (dbl) extra++; { const inflamed = hurt || red.some(z => z.pl === place && z.k > .5 && tip.s >= z.a - .6 && tip.s <= z.b + .6);
    toast(kind === 'probe' ? (inflamed ? 'Red gum bleeds easily. A light touch is enough.' : 'Gently. The probe only needs a light touch.') : inflamed && !hurt ? 'That was red gum. It bleeds easily.' : hurt ? 'That was sore gum.' : dbl ? 'That was the gum, and it is tender.' : 'That was the gum.', kind === 'probe' || inflamed ? 2200 : dbl ? 1400 : 900); } buzz(30); tone(170, 120, .14, .12); ring.position.copy(inRoom(sd, tip.s, tip.y, .15)); ringLife = 1; { const z = { pl: place, s: tip.s, a: tip.s - (dbl ? 1 : .5), b: tip.s + (dbl ? 1 : .5), k: 1, grow: 0, bead: add(beadGeo, bloodMat, jaws[place.up]) }; z.bead.castShadow = false; z.bead.scale.setScalar(.001); z.bead.position.copy(onSurface(sd, tip.s, gumAt(sd, tip.s) - .45, .2)); nicked.push(z); } paintGum(); hud(); }
  else if (!armed && y1 > gum + .5) armed = true;
  if (kind === 'probe') {
    for (const c of here()) if (c.state === 0 && Math.abs(tip.s - c.s) < c.r + TUNE.reach && Math.abs(tip.y - c.y) < c.r + TUNE.reach) {
      c.state = 1; worked = true; c.mesh.visible = true; c.pop = 0; buzz(18); tone(880, 1320, .07, .18); did.probe = true;
      place.checked = !here().some(q => q.state === 0); place.said = place.checked; toast(place.checked ? drill ? 'That was all of it here.' : 'Found it. Which tool takes it off?' : 'Found one. Is that all of it?', 1800); hud(); }
    if (place.checked && over(1)) wrongTool('scaler', went);   // not while you are still searching: then passing over a lump is part of the sweep
    else if (place.checked && !place.said && y1 < gum + 2.2) { place.swept = (place.swept || 0) + Math.abs(dx * upp); if (place.swept > (place.hi - place.lo) * .55) { place.said = true; toast('Nothing is hiding here.', 1600); hud(); } }
  } else if (kind === 'scaler' && bridged(place) && !chips.some(c => c.hooked) && bigWork(went)) ; else if (kind === 'scaler') {
    // which piece is the tip under? The nearest one wins, so brushing past a neighbour never blocks the one you are aiming at.
    let under = null, best = 9;
    for (const c of here()) { if (c.state !== 1 || whole(c)) continue; const off = Math.abs(tip.s - c.s); if (off < c.r * 1.1 * wide(c) && off < best && tip.y <= c.y - TUNE.under * c.r && tip.y >= c.y - c.r - .6) { under = c; best = off; } }
    let held = chips.find(c => c.hooked);
    // once you are pulling a piece, passing under the piece above it must not make you let go
    if (held && (Math.abs(tip.s - held.s) > held.r * 1.8 * wide(held) || (under && under !== held && tip.y <= held.y - TUNE.under * held.r))) { unhook(); held = null; coach(); }
    if (!held && under) { held = under; held.hooked = true; held.low = tip.y; worked = true; held.mesh.material = dyeHot; buzz(8); coach(); }
    if (held) { const c = held; worked = true; c.low = Math.min(c.low, tip.y); const k = (tip.y - c.low) / (TUNE.pull * c.r); c.mesh.position.copy(c.home); c.mesh.position.y += Math.max(0, k) * .5 * c.r;
      // a thick ledge gives up its top first: it gets thinner and paler, and you have to get under it once more
      if (k >= 1 && c.layers > 1) { c.layers--; c.hooked = false; c.mesh.material = dye; c.mesh.position.copy(c.home); grow(c); c.pop = .7; scrape(); buzz(14); did.scrape = true; const a = arch(c.s);
        if (!drill) for (let i = 0; i < 2; i++) { const cs = clamp(c.s + (Math.random() - .5) * 3.4 * c.r, place.lo, place.hi), cy = clamp(c.y + (Math.random() - .3) * 2.6, gumAt(sd, cs) + .3, topAt(sd, cs) - .6);
          bit(place, cs, cy, c.r); }
        if (!did.thick) { did.thick = true; toast('Only the top came off.', 2200); } hud(); }
      else if (k >= 1) { c.state = drill ? 3 : 2; c.hooked = false; c.mesh.material = grit; if (!drill) { film(c, 1); c.stain.visible = true; } const a = arch(c.s, place.up), out = sd & 1 ? 1 : -1; c.vel = V(out * a.nx * 9 + (Math.random() - .5) * 6, 16, out * a.nz * 9); c.life = 1; flying.push(c); scrape(); buzz(14); did.scrape = true;
        if (!drill) for (let i = 0; i < 3; i++) { const cs = clamp(c.s + (Math.random() - .5) * 3.4 * c.r, place.lo, place.hi), cy = clamp(c.y + (Math.random() - .3) * 2.6, gumAt(sd, cs) + .3, topAt(sd, cs) - .6); bit(place, cs, cy, c.r); }
        if (place.mir && !drill) { fog = Math.min(.9, fog + TUNE.fogPer); if (fog >= .5 && !did.fog) { did.fog = true; toast('The mirror is getting dirty.', 2200); } }
        hud(); } }
    if (!held && went > 0) { const on = here().find(c => c.state === 1 && Math.abs(tip.s - c.s) < c.r * 1.15 && Math.abs(tip.y - c.y) < c.r * 1.05); if (on) worked = true; if (on && !(on.shake > 0)) { on.shake = .32; tone(430, 350, .03, .06); } }
    if (!held && !over(1)) { if (over(2)) wrongTool('polisher', went); else if (onGrit()) wrongTool('spray', went); }
  } else if (kind === 'spray') {
    if (place.mir && fog > 0) fog = Math.max(0, fog - went * .035); let any = false;
    for (const z of nicked) if (z.bead && !z.wash && z.pl === place && Math.abs(tip.s - z.s) < 2.4 && tip.y < gumAt(sd, z.s) + 3.2) z.wash = true;
    for (let i = crumbs.length - 1; i >= 0; i--) { const k = crumbs[i]; if (k.pl !== place || Math.abs(tip.s - k.s) > 2.4 || Math.abs(tip.y - k.y) > 2.4) continue;
      crumbs.splice(i, 1); const a = arch(k.s, place.up), out = sd & 1 ? 1 : -1; k.vel = V(out * a.nx * 5, -6, out * a.nz * 5); k.life = 1; washed.push(k); did.rinse = true; any = true; }
    if (any) { worked = true; buzz(6); hud(); }
    else if (over(1)) wrongTool('scaler', went); else if (over(2) && !onGrit()) wrongTool('polisher', went);
  } else {
    if (over(1)) wrongTool('scaler', went); else if (onGrit() && !over(2)) wrongTool('spray', went);
    for (const c of here()) if (c.state === 2 && Math.abs(tip.s - c.s) < c.r * 1.5 && Math.abs(tip.y - c.y) < Math.max(1.9, c.r * 1.3)) {
      worked = true; c.rub += went; const k = c.rub / (TUNE.rub * (has('stain') ? 2 : 1)), f = 1 - .65 * Math.min(1, k); if (c.filmAt - f > .05) film(c, f);
      if (k >= 1) { c.state = 3; c.stain.visible = false; glint(inRoom(c.pl.side, c.s, c.y, .5)); buzz(10); tone(660, 990, .09, .15); did.polish = true; hud(); } }
  }
}
function closeUp() { unhook(); hissOff(); lessonOver(); ended = true; running = false; spin = spinAt = spinV = 0; lean = inChair ? .98 : LEAN1; $('finger').hidden = true; view = 'over'; place = null; rig.visible = false; tool.visible = false; swing(); }
// the end of a practice round: what you did, and what the next round asks for. No points: a skill has four steps, and you can only go up.
function endRound() {
  if (!drill || ended || intro || !roundDone) return; const p = patient, sk = { ...skillOf(p) }, sec = booked - tLeft, steady = nicks <= (drill.strict ? 0 : 1), n = chips.length; closeUp(); delete kept[p]; kept.open = 0; writeKept();
  const was = sk.lv; sk.n++; if (steady) sk.lv = Math.min(3, sk.lv + 1); skills[p] = sk; try { localStorage.setItem('mirrorhand.skills', JSON.stringify(skills)); } catch (e) {} throwLuck(p);
  say('roundHead', drill.deep ? 'You found all ' + n + '.' : drill.start ? 'All ' + n + ' are smooth.' : 'All ' + n + ' are off.');
  say('roundSum', (nicks === 0 ? 'Gum untouched' : nicks === 1 ? 'One touch of the gum' : nicks + ' touches of the gum') + ', ' + clockText(sec) + '.');
  say('roundNext', steady ? sk.lv > was ? drill.grow[sk.lv] : 'Your hand is still sure.' : drill.tip);
  $('report').hidden = true; $('round').hidden = false; tone(520, 780, .25, .25); hud(); cardTimer = setTimeout(() => { $('done').hidden = false; if (steady && !CALMER.matches && !inChair) spinAt += 2 * Math.PI; }, 900);
}
// did it help, what you told them last time? Counted in the place the advice was about, when they came in then and when they came in now
const DOING = { gaps: 'Cleaning between the teeth', front: 'Brushing behind the front teeth', back: 'Brushing the back teeth' };
function answer() { const was = hist[visit - 2], now = hist[visit - 1]; if (!was || !was.told || !was.z || !now.z) return ''; const k = was.told, a = was.z[k], b = now.z[k];
  if (!was.did) return 'Your advice was forgotten' + (visit < VISITS ? '. Say it once more?' : '.');
  const top = k !== weak && now.z[weak] > Math.max(...LEANS.filter(q => q !== weak).map(q => now.z[q])) ? ' Most of it sat ' + SPOT[weak] + '.' : '';
  if (k !== weak && a < 3) return 'There was hardly any tartar ' + SPOT[k] + '.' + top;   // good advice for another mouth
  return (b < a ? DOING[k] + ' helped: ' + (b ? b + (b === 1 ? ' lump' : ' lumps') : 'nothing') + ' there today, ' + a + ' last time.' : b < 3 ? DOING[k] + ' keeps working: ' + (b ? 'only ' + b + (b === 1 ? ' lump' : ' lumps') : 'nothing') + ' there today.' : DOING[k] + ' changed little this time.') + top; }
// What happened in the mouth, counted: for each of the five skills how much went right out of how much there was, and where tartar stayed on, tooth by tooth.
// A visit that is still open counts only where you had begun with that step, so nobody reads 'not polished' about teeth they had not come to yet.
const toothOf = c => { const row = c.pl.up ? window.JAW_UP.teeth : teeth; let i = 0; row.forEach((q, k) => { if (Math.abs(q.s - c.s) < Math.abs(row[i].s - c.s)) i = k; }); return i + (c.pl.side & 1 ? 0 : 14) + 28 * c.pl.up; };
const onTeeth = list => { const m = Array(STOOL ? 56 : 28).fill(0); for (const c of list) m[toothOf(c)]++; return m.map(n => Math.min(9, n)).join(''); };
const ZONES = ['gaps', 'front', 'back'];
function tally(open) { const all = chips.filter(c => c.state >= 0), at = f => { if (!open) return all; const on = new Set(all.filter(f).map(c => c.pl)); return all.filter(c => on.has(c.pl)); }, n = (a, f) => [a.filter(f).length, a.length];
  const felt = at(c => c.deep && c.state >= 1).filter(c => c.deep), cut = at(c => c.state >= 2), seen1 = cut.filter(c => c.state >= 1), rub = at(c => c.state === 3).filter(c => c.state >= 2), left = cut.filter(c => c.state < 2), z = [0, 0, 0, 0]; for (const c of left) z[ZONES.indexOf(zoneOf(c.pl, c.s)) & 3]++;
  const k = [n(felt, c => c.state >= 1), n(seen1.filter(c => !c.pl.mir), c => c.state >= 2), n(seen1.filter(c => c.pl.mir), c => c.state >= 2), [nicks + extra, 1], n(rub, c => c.state === 3)];
  return open && !cut.length && !felt.length && !rub.length && !(nicks + extra) ? null : { k, z, m: onTeeth(left) }; }
function cardOf() { const k = tally().k, unr = PLACES.filter(pl => crumbs.some(k => k.pl === pl)).length, part = ([n, of]) => [of ? Math.round(100 * n / of) : null, of ? n + ' of ' + of : ''], sh = part(k[4]);
  return { find: part(k[0]), take: part(k[1]), mirror: part(k[2]), soft: [softly(nicks + extra), (nicks === 0 ? 'no touch' : nicks === 1 ? '1 touch' : nicks + ' touches')], shine: [sh[0] == null ? null : Math.max(0, sh[0] - 8 * unr), sh[1]], unr }; }
const softly = touches => Math.max(0, Math.round(100 - 15 * touches));
// one line of the card: the skill, what was counted, and a bar. The thin mark on the bar is where you stood before.
const row = (name, text, v, was, low) => '<span class="sk' + (low ? ' low' : '') + '"><b>' + name + '</b><i>' + text + '</i><u><s style="width:' + (v || 0) + '%"></s>' + (was == null ? '' : '<em style="left:' + was + '%"></em>') + '</u></span>';
// How somebody stands in a skill: their last four visits that had it, taken together, and the four before. Visits from before the card existed have no counts for the five
// skills, but they do know how often the gum was touched, so that much is read from them too. done: only finished visits, for the teacher.
const openOnes = () => Object.keys(kept).filter(p => caseOf(+p) && !DRILLS[p] && kept[p] && kept[p].r && !kept[p].done && isLive(+p)).map(p => ({ p: +p, ...kept[p].r, open: true }));
function standing(key, done) { const i = SKILLS.findIndex(q => q[0] === key), soft = key === 'soft';
  const all = visits.concat(done ? [] : openOnes()).map(v => v.k ? v.k[i][1] ? { n: v.k[i][0], of: v.k[i][1] } : null : soft ? { n: v.g || 0, of: 1 } : v.sk && v.sk[i] != null ? { pct: v.sk[i] } : null).filter(Boolean);
  const sum = a => { if (!a.length) return null; const n = a.reduce((x, q) => x + (q.n || 0), 0), of = a.reduce((x, q) => x + (q.of || 0), 0), old = a.some(q => q.pct != null);
    return { v: soft ? softly(n / a.length) : old ? Math.round(a.reduce((x, q) => x + (q.pct != null ? q.pct : 100 * q.n / q.of), 0) / a.length) : Math.round(100 * n / of), n, of, old, visits: a.length }; };
  const now = sum(all.slice(-4)), was = sum(all.slice(-8, -4)); return { now: now && now.v, was: was && was.v, sum: now, sure: !!now && (soft || now.old || now.of >= 3) }; }
function end(timeUp, again) {   // again: this visit was already over when the page was closed, so it is shown once more and not counted twice
  if (ended) return; outOfTime = !!timeUp; clockWaits = false; closeUp();
  const total = chips.length, off = chips.filter(c => c.state >= 2).length, pol = chips.filter(c => c.state === 3).length, hid = chips.filter(c => c.state === 0).length, stuck = chips.filter(c => c.state === 1).length;
  for (const c of chips) if (c.state < 2) { c.mesh.visible = true; c.mesh.material = dyeHot; grow(c, 1.3); c.pop = 0; }  // what is still on the teeth shows itself now, larger than life
  // the mirror goes to where most was left, as far as you can see it from outside; otherwise to the front teeth
  { const left = i => chips.filter(c => c.pl === PLACES[i] && c.state < 2).length; HOME.place = [0, 2, 4, 6, 8, 10].reduce((a, i) => left(i) > left(a) ? i : a, 0); glassKey = ''; }
  const unr = PLACES.filter(pl => crumbs.some(k => k.pl === pl)).length, clean = Math.max(0, Math.round(100 * (pol + .75 * (off - pol)) / Math.max(1, total)) - TUNE.nickCost * (nicks + extra) - 2 * unr), before = last;
  const card = cardOf(), prior = SKILLS.map(q => standing(q[0]).now), used = Math.round(booked - Math.max(0, tLeft)); hist[visit - 1].clean = clean; hist[visit - 1].g = nicks + extra; hist[visit - 1].map = onTeeth(chips); if (!calm) hist[visit - 1].sec = used;
  if (!again) log.push({ c: clean }); log = log.slice(-6); try { localStorage.setItem('mirrorhand.log', JSON.stringify(log)); } catch (e) {}
  { const { k, z, m } = tally();   // where what stayed on sat: between the teeth, behind the front teeth, on the back teeth, elsewhere
    if (!again) visits.push({ p: patient, v: visit, c: clean, s: calm ? null : used, b: booked, up: timeUp ? 1 : 0, g: nicks + extra, sw: swaps, o: guided ? 0 : 1, sk: SKILLS.map(q => card[q[0]][0]), k, m, pk: picks, ft: fits, z, t: Date.now() }); visits = visits.slice(-240); try { localStorage.setItem('mirrorhand.book', JSON.stringify(visits)); } catch (e) {} }
  { const keep = c => ({ p: PLACES.indexOf(c.pl), s: c.s, y: c.y, r: c.r }); last = { clean, left: chips.filter(c => c.state < 2).map(keep), rough: chips.filter(c => c.state === 2).map(keep) }; }  // what the mouth will look like in six months starts here
  let best = null; try { best = JSON.parse(localStorage.getItem('mirrorhand.clean')); } catch (e) {}
  const better = !best || clean > best.clean; if (better) { try { localStorage.setItem('mirrorhand.clean', JSON.stringify({ clean })); } catch (e) {} }
  const shines = clean >= 90 && !hid && !stuck; say('verdict', timeUp ? 'Time is up.' : clean >= 90 && !hid && !stuck ? 'Clean mouth.' : clean >= 60 ? 'Mostly clean.' : 'Not clean yet.');
  say('result', clean + '% clean' + (calm ? '' : timeUp ? '' : ' in ' + clockText(used)) + (hid + stuck ? '. ' + (hid + stuck) + (hid + stuck === 1 ? ' piece' : ' pieces') + ' left.' : '.'));
  // the weakest of the five gets the one piece of advice on this page
  const had = SKILLS.filter(q => card[q[0]][0] !== null), worst = had.slice().sort((a, b) => card[a[0]][0] - card[b[0]][0])[0], weakest = worst && card[worst[0]][0] < 90 ? worst[0] : '';
  $('card').innerHTML = had.map(q => row(q[1], card[q[0]][1], card[q[0]][0], again ? null : prior[SKILLS.indexOf(q)], q[0] === weakest)).join('');
  let eased = 0, stay = 0;
  // where the tartar next to swollen gum came off, the swelling fades on the result; where it is still on, it stays
  for (const z of sore) { if (chips.some(c => c.pl === z.pl && c.state < 2 && c.s >= z.a && c.s <= z.b)) stay++; else { eased++; z.calm = true; } }
  fadeWait = 1.6;
  const gumLine = eased && !stay ? ' The sore gum can heal now.' : stay ? ' The gum stays sore where tartar is still on.' : '';
  say('best', visit > 1 && before ? (answer() || 'Last time: ' + before.clean + '%.') + gumLine : ''); $('best').className = visit > 1 && /forgot|hardly|little/.test($('best').textContent) ? 'flat' : '';   // green only for good news
  say('learn', weakest === 'shine' && card.unr ? 'Rinse right after scaling, then polish what is rough.' : weakest ? TIPS[weakest] : hid + stuck ? TIPS.take : 'Nothing to add. That was a good cleaning.');
  if (patient === DAY) { const was = days[today.day], top = Math.max(clean, was === undefined ? 0 : was); if (was !== undefined && !again) say('best', 'Best today: ' + top + '%.');
    if (!again) { days[today.day] = top; for (const d of Object.keys(days).sort().slice(0, -60)) delete days[d]; try { localStorage.setItem('mirrorhand.days', JSON.stringify(days)); } catch (e) {} } }
  say('again', patient === DAY ? 'Back to the patients' : visit < VISITS ? 'Give advice' : 'Patient file');
  tone(520, 780, .25, .25); hud(); saveNow(); cardTimer = setTimeout(() => { $('done').hidden = false; if (shines && !CALMER.matches && !inChair) spinAt += 2 * Math.PI; }, again ? 150 : 1300);   // a clean mouth turns round once, so you see all of what you did
}

// ---- the six markers on the whole-mouth view
// On the stool a marker stands for a group of teeth from both sides, only the lower front teeth have one for each: twelve would cover the mouth.
const GROUPS = STOOL ? [[0], [1], [2, 3], [4, 5], [6, 7], [8, 9], [10, 11]] : PLACES.map((pl, i) => [i]);
const marks = GROUPS.map(own => { const all = own.map(i => PLACES[i]), pl = all[0], b = document.createElement('button'); b.type = 'button'; b.className = 'mark'; b.all = all; b.addEventListener('click', () => { wake(); enter(all.find(q => !cleanAt(q)) || pl); }); $('marks').appendChild(b);
  const a = arch(pl.mid, pl.up), k = STOOL ? own.length > 1 ? pl.part ? 0 : 3 : pl.side ? 7 : -9 : pl.side ? 15 : -14; b.anchor = V(a.x + a.nx * k, STOOL ? 9 : 6, a.z + a.nz * k); return b; });  // set a little off the teeth, so they don't cover the tartar

// ---- finger
const finger = $('finger'); let pid = null, lx = 0, ly = 0, sx = 0, sy = 0, strayed = false;
// fromS: where along the row this swipe began. stay: it began while the view was still moving, so it cannot take you on a second time.
let fromS = NaN, stay = false, downAt = 0, leant = ''; const maySwipe = () => mayGo() && !stay && !worked;
// while you push towards other teeth, the button that leads there lights up first. So you see it coming and can still let go
function leaning(id, k) { const on = k > .3 ? id : ''; if (on === leant) return; if (leant) $(leant).classList.remove('push'); leant = on; if (on) $(on).classList.add('push'); }
// A quick flick takes you to the other side from wherever the tool is: away from you when you look from outside, towards you when you look into the mirror. It is read when the
// finger leaves the glass. A swipe that did some work (pulled, rubbed, rinsed, found something or ran into a lump) is not a flick, however quick it was.
let trail = [], worked = false; const mark = e => { const now = performance.now(); trail.push([now, e.clientX, e.clientY]); while (trail.length > 2 && now - trail[0][0] > 120) trail.shift(); };
function flung() { if (free || crossed || slid || !maySwipe() || performance.now() - downAt > 420 || chips.some(c => c.hooked)) return false; const now = performance.now(), a = trail.find(q => now - q[0] < 120); if (!a) return false; const { cx, cy } = readAxes(place), up = (x, y) => x * cx + y * cy, side = (x, y) => Math.abs(x * cy - y * cx);   // measured on the glass, not along the row: seen at a slant, a short swipe would count as a long one
  const X = lx - sx, Y = ly - sy; return up(lx - a[1], ly - a[2]) > 60 && up(X, Y) > TUNE.flick && up(X, Y) > 2 * side(X, Y); }
const showFinger = e => { finger.hidden = false; finger.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'; };
addEventListener('pointerdown', e => { const arrow = e.target.closest('.go'); if (!arrow && e.target.closest('button, input, textarea, a') || !$('ask').hidden) return; clockWaits = false; MOUTH.rest = 0; pid = e.pointerId; lx = sx = e.clientX; ly = sy = e.clientY; strayed = false; past = edge = 0; fromS = tip.s; stay = tk < 1; downAt = performance.now(); flickOk = true; crossed = slid = false; worked = false; trail = []; mark(e); wake(); $('ghost').dataset.show = ''; if (arrow) return; if (view === 'place' && !ended) { showFinger(e); if (kind === 'spray' && !swap && !free) hissOn(); } e.preventDefault(); }, { passive: false });
addEventListener('pointermove', e => { if (e.pointerId !== pid) return; const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; mark(e); if (Math.hypot(lx - sx, ly - sy) > 14) strayed = true;   // a finger that went out and came back was a swipe, not a tap
  if (view === 'place' && !ended) { showFinger(e); move(dx, dy); } else if (intro) { spin -= dx * .006; spinV = 0; } else if (tk >= 1 && view === 'over') { spin -= dx * .008; if (inChair) spin = clamp(spin, -1.3, 1.3); lean = clamp(lean + dy * .005, inChair ? .7 : .4, 1.35); } });  // leaned in you steer the tool; on the whole mouth you turn it
const lift = e => { if (e.pointerId === pid) { if (e.type === 'pointerup' && view === 'place' && !ended && flung()) goOver(); pid = null; fromS = NaN; stay = false; leaning('', 0); finger.hidden = true; hissOff(); if (ended) { spinAt = spin; spinV = 0; }
  if (view === 'desk' && tk >= 1 && e.type === 'pointerup' && !strayed && performance.now() > deafTill) deskTap(e);
  else if (intro && e.type === 'pointerup' && !strayed && performance.now() > deafTill && !e.target.closest('#progress, #practice, #send, #ask, button') && onMouth(e)) callIn();
  else if (intro && Math.abs(lx - sx) > 44) { turnTo(lx < sx ? 1 : -1); } coach(); } };
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
addEventListener('contextmenu', e => e.preventDefault());
for (const b of document.querySelectorAll('#tools [data-tool]')) b.addEventListener('click', () => { wake(); takeTool(b.dataset.tool); });
$('back').addEventListener('click', leave); $('map').addEventListener('click', () => { wake(); leave(); });
$('toDesk').addEventListener('click', () => { wake(); tone(520, 640, .07, .07); toDesk(); }); $('toChair').addEventListener('click', () => { wake(); toChair(); });
const deskTap = e => { const b = stage.getBoundingClientRect(); finger3.setFromCamera({ x: (e.clientX - b.left) / b.width * 2 - 1, y: 1 - (e.clientY - b.top) / b.height * 2 }, cam); const pl = DESK.hit(finger3); if (pl) toChair(pl); };   // a tap on teeth in the chart takes you to them
for (const [id, dir] of [['goL', -1], ['goR', 1]]) $(id).addEventListener('click', e => { if (strayed && e.detail || !mayGo()) return; wake(); goAlong(dir); });
$('jaw').addEventListener('click', () => { wake(); goJaw(); }); $('across').addEventListener('click', () => { wake(); goOver(); });
$('finish').addEventListener('click', () => { wake(); const n = PLACES.filter(pl => open(pl) || crumbs.some(k => k.pl === pl)).length;
  if (!n) return end(false); ask('Finish this visit?', 'You can still see something to do in ' + (n === 1 ? 'one place' : n + ' places') + '. Once it is finished, ' + firstOf(patient) + ' goes home.', 'Keep cleaning', 'Finish visit', () => end(false)); });
// After a visit the card turns into the advice choice, and the mouth shows once more where all the tartar sat at the start.
// After the third visit it turns into the patient file: how the mouth changed, what you said each time, and what this patient was like.
const HEALTHY = .33;   // a mouth is healthy when no more than a third of the tartar is back at the third visit. Three careful visits with the right advice end at .11 to .30, whatever mouth was thrown; and the weak spot has to be helped too: with two pieces of advice that miss it, tartar keeps coming back there
const SAID = ['I forgot.', 'I did it on some days.', 'I did it every day.'], DID = ['They forgot.', 'They did it on some days.', 'They did it every day.'];
$('again').addEventListener('click', () => { wake(); if (patient === DAY) { home(); dropKept(DAY); return startScreen(); } $('report').hidden = true;
  if (visit >= VISITS) { const a = hist[0].arrived, z = hist[VISITS - 1].arrived, undone = hist[VISITS - 1].clean < 80;   // a mouth only counts as healthy if you also finished the last cleaning
    const spot = care[weak] > 0, outcome = z <= a * HEALTHY && !undone && spot ? 2 : z < a * .6 ? 1 : 0;
    say('fileHead', outcome === 2 ? 'A healthy mouth.' : outcome ? 'Better, but not there yet.' : 'No better than before.');
    say('fileSum', 'Tartar on arrival: ' + hist.map(h => h.arrived).join(', then ') + '.' + (undone && z <= a * HEALTHY ? ' The last cleaning was left unfinished.' : !spot ? ' It keeps coming back ' + SPOT[weak] + '.' : ''));
    record[patient - 1] = Math.max(seenThrough(record[patient - 1]) ? record[patient - 1] : 0, outcome); for (let i = 0; i < record.length; i++) if (record[i] === undefined) record[i] = null;
    dropKept(patient); keep(); files[patient] = { closed: true, left: last.left, a, z }; try { localStorage.setItem('mirrorhand.files', JSON.stringify(files)); } catch (e) {}
    const h = healthy(); say('fileNext', h + ' of ' + CASES.length + ' mouths healthy.');
    say('next', !dayOn ? 'Back to the patients' : waiting(dayOn).length ? 'Next patient: ' + firstOf(nextUp()) : dayOn === DAYS ? 'End the last day' : 'End the day');
    $('file').hidden = false; return; }
  $('advice').hidden = false; asking = true; say('lastTold', lastTold ? 'Last time: ' + TOLD[lastTold] + '.' : ''); hud();
  for (const c of chips) { c.mesh.visible = true; c.mesh.material = matOf(c); c.mesh.position.copy(c.home); c.mesh.quaternion.copy(c.quat); grow(c, 1.1); c.pop = 0; } });
// told once, a patient does as well as they listen; told the same thing again, one step better. What they have learned, they keep.
// And they remember the chair: after a visit without a touch of the gum they try harder at home, after a rough one they do less. This is a rule of the game, not a finding.
const trust = () => { const g = hist.map(h => h.g).filter(g => g != null); return g.length ? g[g.length - 1] >= ROUGH ? -1 : g[g.length - 1] === 0 ? 1 : 0 : 0; };
function advise(key) { if (bye || visit >= VISITS) return; wake(); told[key]++; const tr = trust(); care[key] = Math.max(0, Math.min(2, listens + told[key] - 1 + tr)); hist[visit - 1].told = key; hist[visit - 1].did = care[key]; lastTold = key; visit++; dropKept(patient); keep(); asking = false; $('advice').hidden = true;
  if (dayOn && !waiting(dayOn).length) return dayEnd(trustLine(tr)); const n = nextUp();
  goHome(nameOf(patient), firstOf(patient) + ' goes home.', 'You said: ' + TOLD[key] + '.', [], trustLine(tr), 'Saved. You can stop here.', dayOn ? 'Next patient: ' + firstOf(n) : 'Back to the patients'); }
// The page after a visit. The mouth lies there as you left it, and the page says what happens next and that nothing is lost if you stop.
const trustLine = tr => tr > 0 ? 'Nothing hurt today, so ' + firstOf(patient) + ' will try harder at home.' : tr < 0 ? 'It hurt today, so ' + firstOf(patient) + ' may not listen.' : '';
let byeWhere = ''; function goHome(where, head, sum, rows, next, stop, go, soft) { bye = true; byeWhere = where; showLeft(last && last.left || []); say('byeHead', head); say('byeSum', sum); $('byeList').textContent = ''; for (const r of rows) { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = r[0]; li.append(b, ' ' + r[1]); $('byeList').appendChild(li); }
  say('byeNext', next); say('byeStop', stop); say('byeGo', go); $('byeGo').className = soft ? 'soft' : ''; $('file').hidden = true; $('bye').hidden = false; document.querySelector('#done .card').scrollTop = 0; hud(); introFit(); swing(.7); }
const ENDED = ['no better', 'better, not healthy', 'healthy'], firsts = a => list(a.map(firstOf));
// one thing from the day to try at your own sink: ordinary home care, as dental associations describe it
const TONIGHT = ['Try tonight: tilt the brush towards your gum edge.', 'Try tonight: clean between two teeth you usually skip.', 'Try tonight: turn the brush upright behind your lower front teeth.', 'Try tonight: brush for two full minutes.', 'Try tonight: reach right behind your last back teeth.'];
function onward() { if (dayOn && !waiting(dayOn).length) dayEnd(); else home(); }
function dayEnd(said) { const d = dayOn, h = healthy(); if (d === DAYS || over()) return theEnd();
  const rows = dueOn(d).map(p => { const f = files[p], v = d - p + 1; if (v === VISITS) return [nameOf(p), ENDED[record[p - 1] || 0]]; const H = f && f.hist || [], now = H[v - 1], was = H[v - 2]; if (!now) return null;
    return [nameOf(p), v === 1 ? now.clean + '% clean' : now.arrived + (now.arrived === 1 ? ' lump' : ' lumps') + (was ? ', was ' + was.arrived : '')]; }).filter(Boolean);
  goHome('Day ' + d + ' of ' + DAYS, 'That was day ' + d + '.', said || '', rows, TONIGHT[(d - 1) % TONIGHT.length], 'Saved. You can stop here.', 'Go on to day ' + dayIs(), true); tone(660, 440, .3, .3); }
function theEnd() { const h = healthy(), f = ALL.map(p => files[p] || {}), sum = k => f.reduce((n, q) => n + (q[k] || 0), 0), not = ALL.filter(p => record[p - 1] !== 2);   // only who is not healthy yet is named
  goHome('Day ' + DAYS + ' of ' + DAYS, not.length ? 'Everybody has been seen.' : 'Every mouth is healthy.', h + ' of ' + CASES.length + ' mouths healthy.' + (f.every(q => q.a) ? ' Tartar went from ' + sum('a') + ' lumps to ' + sum('z') + '.' : ''),
    [], 'That is the end. You can still call in anyone.', '', 'Back to the practice', true); tone(520, 780, .25, .25); setTimeout(() => tone(780, 1040, .3, .2), 260); if (!CALMER.matches && !inChair) spinAt += 2 * Math.PI; }
$('byeGo').addEventListener('click', () => { wake(); home(); });
function newPatient(n) { patient = n; visit = 1; last = null; lastTold = null; hist = []; for (const k in care) { care[k] = 0; told[k] = 0; } reset(); swing(); }
// after a patient's file the way leads back to today's patients, where the book says who is next
$('next').addEventListener('click', () => { wake(); onward(); });
// ---- the waiting room: the start of the game and the place you come back to. The mouth on the tray is the mouth of the patient you have picked,
// as it is now: with its tartar before a visit, clean and pale once you got it healthy. So the menu shows your work, not a list.
function showLeft(left) { unlay(); chips = []; sore = []; red = []; quiet = new Set(); for (const o of left) putChip(PLACES[o.p], o.s, o.y, o.r, false); paintGum(); }
function seat(p) {   // put this patient in the chair, at the visit their file says
  const f = files[p]; patient = p; for (const k in care) care[k] = told[k] = 0;
  if (mid(p)) { visit = f.visit; last = f.last; lastTold = f.lastTold; hist = f.hist || []; Object.assign(care, f.care); Object.assign(told, f.told); } else { visit = 1; last = null; lastTold = null; hist = []; }
  const held = glassIn; lieDown(STOOL); reset(); if (STOOL && intro) { glassIn = held; rig.visible = held > .01; } if (f && f.closed) showLeft(f.left || []); else if (isLive(p)) restore(kept[p]); swing();
}
function pick(p, push) { sel = (p - 1 + CASES.length) % CASES.length + 1; seat(sel); spinAt = Math.round(spin / (2 * Math.PI)) * 2 * Math.PI;
  // one turn of the turntable, and the tartar of the next mouth comes up along the row from the side you turn to
  const turn = push && !CALMER.matches; if (turn) { spinAt += push * 2 * Math.PI; ['whoName', 'whoSays', 'whoState'].forEach((id, i) => $(id).animate([{ opacity: 0, transform: 'translateX(' + push * 26 + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 40 * i, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' })); }
  for (const c of chips) { c.wave = true; c.pop = STOOL ? .999 : turn ? -2.2 - 1.6 * (push * c.s / 54 + 1) / 2 : 0; } startScreen(); }
// who is next: a patient in the middle of their three visits comes first, then the first mouth that is not healthy yet
function nextUp() { const ps = pool(); return ps.find(isLive) || ps.find(mid) || ps.find(p => record[p - 1] !== 2) || ps[0] || 1; }
const turnTo = d => { const ps = pool(); if (ps.length < 2) return; pick(ps[(ps.indexOf(sel) + d + ps.length) % ps.length], d); tone(520, 640, .06, .06); };
function home() { saveNow(); kept.open = 0; writeKept(); clockWaits = false; clearTimeout(cardTimer); unhook(); hissOff(); intro = true; HOME.place = 0; glassKey = ''; document.body.classList.add('intro'); $('start').hidden = false; $('toast').classList.remove('on'); pick(nextUp()); }
// the eight patients as short marks under the name. A tap on a mark turns to that patient; so does a swipe, or the arrows at the sides.
const ticks = CASES.map((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.appendChild(document.createElement('i'));
  b.addEventListener('click', () => { wake(); if (sel !== i + 1) { pick(i + 1, i + 1 > sel ? 1 : -1); tone(520, 640, .06, .06); } }); $('ticks').appendChild(b); return b; });
$('prevWho').addEventListener('click', () => { wake(); turnTo(-1); });
$('nextWho').addEventListener('click', () => { wake(); turnTo(1); });
// in the waiting room the model sits in the room that is left between the name above and the patients below, however tall the phone is
// the model stands in what the words leave free: between the title and the name on the start screen, and above the report at the end of a visit
function introFit() { const w = stage.clientWidth || 390, h = stage.clientHeight || 700, a = intro ? document.querySelector('#start .title').getBoundingClientRect().bottom : 56, b = intro ? document.querySelector('#start .foot').getBoundingClientRect().top : Math.max(a + 190, document.querySelector('#done .card').getBoundingClientRect().top + 74); if (b <= a) return;
  if (intro) for (const id of ['prevWho', 'nextWho']) $(id).style.top = Math.round((a + b) / 2 - 24) + 'px';   // the arrows stand beside the model, never on the name
  introFar = Math.max(1, .86 * w / Math.max(120, b - a - 14)); introUp = -(h / 2 - (a + b) / 2) / h; introPx = Math.min(.7 * w, b - a - 50, 420); if (intro && STOOL) introUp -= 8 / h; }
new ResizeObserver(() => { if (intro) introFit(); }).observe(stage);
new ResizeObserver(() => { if (ended && !intro) { introFit(); swing(.7); } }).observe(document.querySelector('#done .card'));
// where you are in the ten days, and who is still waiting: that is all the start screen has to say about it
function dayLine() { const d = dayIs(), left = waiting(d), h = healthy(), n = h + ' of ' + CASES.length + ' healthy.';
  if (!played()) return 'Eight patients, ten days. Get every mouth healthy.'; if (d > DAYS) return n; const back = left.filter(p => seenBy(p)), fresh = left.filter(p => !seenBy(p));
  return 'Day ' + d + ' of ' + DAYS + '. ' + n + ' ' + [back.length ? firsts(back) + (back.length > 1 ? ' are' : ' is') + ' back' : '', fresh.length ? firsts(fresh) + (fresh.length > 1 ? ' are' : ' is') + ' new' : ''].filter(Boolean).join(', ') + (left.length ? '.' : ''); }
function startScreen() {
  const h = healthy(), c = caseOf(sel), o = record[sel - 1], can = canPlay(sel), lv = isLive(sel), m = mid(sel) || lv, done = seenThrough(o), on = played(), first = firstOf(sel), closed = files[sel] && files[sel].closed;
  const ps = pool(); say('lead', dayLine());   say('whoName', c.who + ', ' + c.age); const again = mid(sel) ? files[sel].hist && files[sel].hist[files[sel].visit - 2] : null; say('whoSays', '\u201c' + (again && again.told ? SAID[again.did] : c.says) + '\u201d');   // who comes back tells you how it went at home
  // one line on where this patient stands and how long the visit is booked for. What the mouth looks like is on the screen, so it is not said again.
  const mins = closed || calm || !can || lv ? '' : ' \u00b7 ' + (booked % 60 ? clockText(booked) : booked / 60) + ' minutes';
  say('whoState', !can ? 'After ' + firstOf(1) + '.' : lv ? kept[sel].done ? 'Only your advice is missing.' : 'Still in the chair' + (calm || learning() ? '.' : ' \u00b7 ' + clockText(kept[sel].t) + ' left') : m ? (files[sel].visit === 2 ? 'Second visit' : 'Last visit') + mins : o === 2 ? 'Healthy.' : o === 1 ? 'Better, not healthy.' : o === 0 ? 'No better.' : 'First visit' + mins);
  $('whoState').className = m ? 'work' : o === 2 ? 'ok' : '';
  say('hints', guided ? 'Hints on' : 'Hints off'); $('hints').setAttribute('aria-pressed', String(guided));
  say('calm', calm ? 'Clock off' : 'Clock on'); $('sharp').hidden = Q === 2 || Q === 1 && matchMedia('(pointer: coarse)').matches;
  say('go', !can ? 'First, see ' + firstOf(1) : lv ? 'Continue with ' + first : m ? 'Call ' + first + ' in' : o === 2 || done ? 'See ' + first + ' again' : on ? 'Call ' + first + ' in' : 'Start'); $('go').disabled = !can;
  $('ticks').hidden = $('prevWho').hidden = $('nextWho').hidden = ps.length < 2;
  ticks.forEach((b, i) => { b.hidden = !ps.includes(i + 1); const q = record[i], md = mid(i + 1) || isLive(i + 1); b.className = (i + 1 === sel ? 'on ' : '') + (q === 2 ? 'ok' : md || q === 0 || q === 1 ? 'work' : ''); b.setAttribute('aria-current', String(i + 1 === sel));
    b.setAttribute('aria-label', CASES[i].who + (q === 2 ? ', healthy mouth' : md ? ', visit ' + (files[i + 1] && files[i + 1].visit || 1) + ' of 3' : seenThrough(q) ? ', not healthy yet' : ', new')); });
  // the words of this page are kept, so that the next time it opens they stand there before the game is loaded
  try { localStorage.setItem('mirrorhand.front', JSON.stringify([...['lead', 'whoName', 'whoSays', 'whoState', 'hints', 'calm'].map(k => $(k).textContent), $('ticks').hidden ? 0 : 1, $('whoState').className])); } catch (e) {}
  introFit();
}
// ---- your progress: what a student comes back to, and can show a teacher. Everything on it is counted from the visits finished on this device.
// It answers three questions in this order: how am I doing, what goes well, what do I work on next. Then it shows the proof: where tartar stayed on, and all five counts.
const TIPS = { find: 'Walk the probe along the gum edge, red or not.', take: 'Before you finish, check the numbers on the whole mouth.', mirror: 'Keep your eyes on the mirror, not on the tool.', soft: 'Get under the piece, then pull away from the gum.', shine: 'Polish every scaled spot. Tartar comes back where it is rough.' };
const GOOD = { find: 'You find what hides', take: 'You clean well where you can see', mirror: 'You work well in the mirror', soft: 'You have gentle hands', shine: 'You polish well' };
const WEAK = { find: 'hidden tartar slips past you', take: 'some tartar stays on', mirror: 'the mirror side gets missed', soft: 'the gum gets touched', shine: 'rough spots stay' };
const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times', inVisits = n => n === 1 ? ' in one visit' : ' in ' + n + ' visits';
const PROOF = { find: q => 'You found ' + (q.n === q.of ? 'all ' + q.of : q.n ? q.n + ' of ' + q.of : 'none of the ' + q.of) + ' hidden pieces.', take: q => (q.n === q.of ? 'All ' + q.of : q.n + ' of ' + q.of) + ' pieces came off where you look straight at them.', mirror: q => (q.n === q.of ? 'All ' + q.of : q.n + ' of ' + q.of) + ' pieces came off where you need the mirror.',
  soft: q => q.n ? 'You touched the gum ' + times(q.n) + inVisits(q.visits) + '.' : 'You never touched the gum' + inVisits(q.visits) + '.', shine: q => 'You polished ' + (q.n === q.of ? 'all ' + q.of : q.n + ' of ' + q.of) + ' cleaned spots.' };
const proof = (key, q) => q.old && key !== 'soft' ? q.v + '% in your last visits.' : PROOF[key](q);
const IN = [SPOT.gaps, SPOT.front, SPOT.back, 'on the faces of the teeth'];
function progress() { const S = SKILLS.map(q => ({ key: q[0], name: q[1], d: q[2], ...standing(q[0]) })), last = visits.slice(-4), old = visits.slice(-8, -4), opened = openOnes(), avg = a => Math.round(a.reduce((x, v) => x + v.c, 0) / a.length);
  const sure = S.filter(s => s.sure), z = [0, 0, 0, 0]; for (const v of last) (v.z || []).forEach((n, i) => { z[i] += n; }); const left = z.reduce((a, b) => a + b, 0), spot = z.indexOf(Math.max(...z));
  let low = last.length && sure.filter(s => s.now < 90).sort((a, b) => a.now - b.now)[0], why = low && proof(low.key, low.sum);
  // visits from before the card existed say where tartar stayed on, and that is enough for one thing to work on
  if (left >= 3 && !S.some((s, i) => i !== 3 && s.now != null) && !(low && low.now < 50)) { low = S[spot === 1 ? 2 : 1]; why = left + ' pieces stayed on' + inVisits(last.length) + ', most of them ' + IN[spot] + '.'; }
  else if (low && (low.key === 'take' || low.key === 'mirror') && left >= 3 && z[spot] >= left * .4) why += ' Most of what stayed on sat ' + IN[spot] + '.';
  let top = sure.filter(s => s !== low && s.now >= (s.key === 'soft' ? 85 : 75)).sort((a, b) => b.now - a.now)[0], good = top && proof(top.key, top.sum); const a = last.length ? avg(last) : 0, b = old.length ? avg(old) : null, late = last.filter(v => v.up).length;
  const lvOf = s => skills[s.d] ? skillOf(s.d).lv : 0; if (!top) { top = S.filter(s => s !== low && lvOf(s) >= 2 && (s.now == null || s.now >= 75)).sort((a, b) => lvOf(b) - lvOf(a))[0]; good = top && 'You finished ' + (lvOf(top) === 3 ? 'all 3' : lvOf(top) + ' of 3') + ' practice levels.'; }
  const head = !visits.length && !opened.length && !top ? 'No visits yet.' : top && low ? GOOD[top.key] + ', but ' + WEAK[low.key] + '.' : top ? GOOD[top.key] + '.' : low ? capital(WEAK[low.key]) + '.' : 'Good start.';
  const open1 = opened.map(v => v.p === DAY ? 'today\u2019s mouth' : firstOf(v.p)), sub = [last.length ? (last.length === 1 ? 'Your last visit: ' : 'Your last ' + last.length + ' visits: ') + a + '% clean' + (b == null ? '' : Math.abs(a - b) < 3 ? ', the same as before' : a > b ? ', up from ' + b + '%' : ', down from ' + b + '%') + '.' : '', late ? 'Time ran out ' + times(late) + '.' : '', open1.length ? 'What you did so far for ' + list(open1) + ' counts too.' + (last.length ? '' : ' Finish the visit, and you see what to work on.') : ''].filter(Boolean).join(' ') || 'Clean one mouth, and this page tells you what you do well and what to work on.';
  const map = Array(56).fill(0); for (const v of last) if (v.m) [...v.m].forEach((n, i) => { map[i] += +n; });
  const said = s => s.now == null ? 'After your next visit' : s.sum.old && s.key !== 'soft' ? s.now + '%' : s.key === 'soft' ? s.sum.n ? s.sum.n + (s.sum.n === 1 ? ' touch' : ' touches') : 'No touch' : s.sum.n + ' of ' + s.sum.of;
  const tip = low && (late * 2 >= last.length && low.key !== 'soft' ? 'Time ran out before you got round. Try one visit with the clock off.' : TIPS[low.key]);
  return { S, head, sub, top, good, low, tip, why, map, said, L: [head, sub, healthy() + ' of ' + CASES.length + ' mouths healthy, ' + visits.length + (visits.length === 1 ? ' visit.' : ' visits.')].concat(low ? ['Work on next: ' + low.name + '. ' + why] : [], S.map(s => s.name + ': ' + said(s).toLowerCase())) }; }
function skillPage() { const p = progress(), { low, top } = p, rise = p.S.filter(s => s.was != null && s.now - s.was >= 10).sort((a, b) => b.now - b.was - a.now + a.was)[0]; $('progMark').hidden = !p.S.some(s => s.was != null); say('progHead', p.head); say('progSum', p.sub); say('progCopy', 'Copy as text');
  $('goodBox').hidden = !top; if (top) { say('goodName', top.name); say('goodWhy', p.good); }
  $('lowBox').hidden = !low; if (low) { say('lowName', low.name); say('lowWhy', p.why); say('lowTip', p.tip); say('lowGo', isLive(low.d) ? 'Go on with the round' : 'Practise this'); $('lowGo').dataset.round = low.d; }
  $('progress').hidden = false; $('mapBox').hidden = !p.map.some(Boolean); if (p.map.some(Boolean)) DESK.chart($('missed'), p.map);
  $('pracList').innerHTML = p.S.map(s => { const lv = skills[s.d] ? skillOf(s.d).lv : 0; return '<button type="button" data-round="' + s.d + '"' + (s.now == null ? ' class="none"' : '') + '>' + row(s.name, p.said(s), s.now, s.was, s === low) + '<small><span>' + (isLive(s.d) ? 'Go on with the round' : 'Practise') + '</span>' + (lv ? ', ' + lv + ' of 3 levels done' : '') + '<em>' + (s === rise ? 'Most improved' : '') + '</em></small></button>'; }).join('');
  $('pracList').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { wake(); call(+b.dataset.round); }));
  const d = days[dayNow()]; say('toDay', dayOpen() ? 'Go on with today\u2019s mouth' : d === undefined ? 'Mouth of the day' : 'Mouth of the day: ' + d + '%'); $('toDay').hidden = !played(); $('progSend').hidden = $('progCopy').hidden = !visits.length; document.querySelector('#progress .card').scrollTop = 0; }
$('seeProgress').addEventListener('click', () => { wake(); skillPage(); });
$('progBack').addEventListener('click', () => { $('progress').hidden = true; });
$('progCopy').addEventListener('click', () => { const text = ['Mirror Hand, my report card', ...progress().L, 'These are the game\u2019s own numbers, not a grade.'].join('\n');
  const done = ok => say('progCopy', ok ? 'Copied' : 'Could not copy here'); try { navigator.clipboard.writeText(text).then(() => done(true), () => done(false)); } catch (e) { done(false); } });
// A student sends their result to a teacher: a link that carries it, through whatever app they write to each other with. The teacher's page is class.html.
const say2 = t => say('sendSaid', t), stored = (k, v) => { try { if (v === undefined) return localStorage.getItem('mirrorhand.' + k) || ''; localStorage.setItem('mirrorhand.' + k, v); } catch (e) {} return v || ''; };
let myId = ''; const resultLink = () => { myId = myId || stored('id'); if (!/^[a-z0-9]{6,16}$/.test(myId)) { myId = Array.from({ length: 10 }, () => Math.floor(Math.random() * 36).toString(36)).join(''); stored('id', myId); }
  return new URL('class.html', location.href.split(/[?#]/)[0]).href + '#r=' + Report.pack({ id: myId, name: $('sendName').value, visits, skills: Object.keys(DRILLS).map(p => skills[p] ? skillOf(p).lv : -1), card: SKILLS.map(q => { const v = standing(q[0], true).now; return v == null ? -1 : v; }), healthy: healthy() }); };
$('lowGo').addEventListener('click', () => { wake(); call(+$('lowGo').dataset.round); });
$('progSend').addEventListener('click', () => { wake(); $('sendName').value = stored('name'); say2(''); $('sendLink').hidden = true; $('send').hidden = false; });
$('sendBack').addEventListener('click', () => { $('send').hidden = true; });
$('sendForm').addEventListener('submit', async e => { e.preventDefault(); wake(); const name = Report.clean($('sendName').value), link = resultLink(), text = (name ? 'Mirror Hand, the result of ' + name : 'My result from Mirror Hand') + ':\n' + link; stored('name', name); $('sendName').blur();
  if (navigator.share && matchMedia('(pointer: coarse)').matches) try { await navigator.share({ text }); return say2('Passed on. Once your message is sent, your teacher opens the link and sees your result.'); } catch (x) { if (x.name === 'AbortError') return say2('Not sent. Nothing has left your phone.'); }
  try { await navigator.clipboard.writeText(text); say2('Copied. Now paste it into a message to your teacher.'); } catch (x) { $('sendLink').hidden = false; $('sendLink').value = text; $('sendLink').select(); say2('Copy this text and send it to your teacher.'); } });
function begin() { if (!intro || !canPlay(sel)) return; dayOn = sel > CASES.length || unlocked || over() ? 0 : dayIs(); const k = isLive(patient) ? kept[patient] : null; if (files[patient] && files[patient].closed) { delete files[patient]; throwLuck(patient); newPatient(patient); }
  warmStep(true); intro = false; lieDown(true); document.body.classList.remove('intro'); $('start').hidden = true; spin = spinAt = spinV = 0; lean = inChair ? .92 : LEAN0; trayT = 0; keep(); swing(1.25); hud(); if (k) { clockWaits = true; if (k.done) return end(k.up, true); if (k.place >= 0) enter(PLACES[k.place], 0, k.s); saveNow(); return; } saveNow();
  if (drill) startRound(); else if (caseOf(patient).chart && !seen.size) toDesk(inChair ? .95 : 1.25); else if (learning() && guided && !seen.size) enter(PLACES[0]); }   // first the chart, then the chair. The very first visit goes on from there straight to the front teeth: one lump, one tool
function startRound() { if (drill.start) for (const c of chips) if (c.state === 1) { c.state = drill.start; c.mesh.visible = false; film(c, 1); c.stain.visible = true; }
  enter(PLACES[task.at[0]]); toast(task.ask, 2800); saveNow(); }
// from the start screen straight into a round, or into the mouth of the day; one you left in the middle goes on where it was
const dayOpen = () => isLive(DAY) && !kept[DAY].done && lucks.day === dayNow();
function call(p) { if (!intro) return; if (p === DAY) { const d = dayNow(); if (!dayOpen()) { lucks.day = d; lucks[DAY] = -d; setDay(d); dropKept(DAY); } } else if (!isLive(p)) throwLuck(p);
  $('progress').hidden = true; sel = p; seat(p); callIn(); }
$('toDay').addEventListener('click', () => { wake(); call(DAY); });
const practice = skillPage;
$('roundMore').addEventListener('click', () => { wake(); newPatient(patient); startRound(); }); $('roundBack').addEventListener('click', () => { wake(); home(); practice(); });
// you tap the mouth, or the button, and the view moves down to it
const finger3 = new T.Raycaster(), onMouth = e => { const b = stage.getBoundingClientRect(); finger3.setFromCamera({ x: (e.clientX - b.left) / b.width * 2 - 1, y: 1 - (e.clientY - b.top) / b.height * 2 }, cam); if (atHome()) return finger3.intersectObject(disc, true).length > 0; return finger3.intersectObjects(Object.keys(made).filter(k => /^(tooth|gum|base)/.test(k) && made[k].visible).map(k => made[k]), false).length > 0; };
function callIn() { if (!intro || !canPlay(sel)) return; tone(420, 640, .16, .05); if (!STOOL) tryBetter(); begin(); deaf(600); }   // a slow second tap must not land on a marker that has only just come up
$('go').addEventListener('click', () => { wake(); callIn(); });
// leaving a visit you have started loses that visit's work, so the way back asks once
$('home').addEventListener('click', () => { wake(); stopHere(); });
// Every way out goes through one question, and the safe answer is the big one at the bottom. A tap next to it does nothing.
let askDo = null;
function ask(head, text, stay, go, act) { unhook(); hissOff(); $('toast').classList.remove('on'); say('askHead', head); say('askText', text); say('askStay', stay); say('askGo', go); askDo = act; document.body.classList.add('asking'); $('ask').hidden = false; }
function unask() { $('ask').hidden = true; document.body.classList.remove('asking'); askDo = null; }
$('askStay').addEventListener('click', () => { wake(); unask(); }); $('askGo').addEventListener('click', () => { wake(); const act = askDo; unask(); if (act) act(); });
function stopHere() { if (ended) return home(); ask('Stop here for now?', capital(firstOf(patient)) + ' waits for you. Everything stays exactly as it is' + (drill ? '.' : ', and the clock stops too.'), drill ? 'Keep going' : 'Keep cleaning', 'Back to the patients', home); }
// A second tap straight after the first is the same tap. Many people tap twice, and the second one used to land on whatever had just come up under the finger.
let deafTill = 0; const deaf = ms => { deafTill = Math.max(deafTill, performance.now() + ms); };
document.addEventListener('click', e => { if (!e.isTrusted) return; if (performance.now() < deafTill) { e.stopImmediatePropagation(); e.preventDefault(); return; } if (e.target.closest('button')) deaf(400); }, true);
{ const came = new MutationObserver(list => { if (list.some(q => q.oldValue !== null && !q.target.hidden)) deaf(750); }); for (const id of ['done', 'advice', 'file', 'bye', 'start', 'progress', 'send', 'ask']) came.observe($(id), { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true }); }   // and while a new page has only just come up, nothing on it can be hit yet
// The phone's own way back (a swipe from the edge, or the back button) asks as well, and does not throw the page away. Only on the patients' screen does a second one close the game.
const armBack = () => { try { if (!history.state || !history.state.inside) history.pushState({ inside: true }, ''); } catch (e) {} };
addEventListener('pointerup', armBack); addEventListener('click', armBack);
addEventListener('popstate', () => { for (const id of ['send', 'progress']) if (!$(id).hidden) { $(id).hidden = true; return; } if (intro) return toast('Once more closes the game. Your patients are kept.', 3200); if (ended) return; if ($('ask').hidden) stopHere(); });
addEventListener('keydown', e => { if (intro && !e.target.closest('input, textarea') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { turnTo(e.key === 'ArrowLeft' ? -1 : 1); } });
$('sharp').addEventListener('click', () => { slim = 1; ceiling = 2; quality(2); keepLevel(); qHold = performance.now() + 2500; gaps = []; startScreen(); });
$('hints').addEventListener('click', () => { wake(); guided = !guided; stored('own', guided ? '0' : '1'); pick(sel); });
$('calm').addEventListener('click', () => { calm = !calm; try { localStorage.setItem('mirrorhand.calm', calm ? '1' : '0'); } catch (e) {} startScreen(); });
$('wipe').addEventListener('click', () => ask('Erase everything?', 'All your patients, their visits and your progress would be gone. This cannot be undone.', 'Keep everything', 'Erase it all', () => {
  try { for (const k of ['file', 'files', 'record', 'clean', 'log', 'book', 'now', 'luck', 'skills', 'days', 'id', 'name']) localStorage.removeItem('mirrorhand.' + k); } catch (e) {} record = []; files = {}; log = []; visits = []; kept = {}; skills = {}; days = {}; myId = ''; for (const k in lucks) delete lucks[k]; throwAll(); $('progress').hidden = true; pick(1); }));
document.querySelectorAll('[data-advice]').forEach(b => b.addEventListener('click', () => advise(b.dataset.advice)));

// ---- every frame
let prev = performance.now();
function frame(now) {
  const dt = Math.max(0, Math.min(.05, (now - prev) / 1000)), w = stage.clientWidth, h = stage.clientHeight; prev = now; mouthStep(dt); MIST.step(dt); if (LENS) LENS.step(dt);
  // the booked time runs from the first place you lean in on; in the very first visit only once the first teeth are done
  if (!intro && now - keptAt > 1500) { keptAt = now; saveNow(); }
  if (running && !clockWaits && view !== 'desk' && $('ask').hidden && !ended && !intro && (drill || !calm) && !(learning() && !taught)) { const was = tLeft; tLeft -= dt; if (Math.ceil(tLeft) !== Math.ceil(was)) { say('clock', clockText(tLeft)); if (was > 30 && tLeft <= 30) { $('clock').classList.add('low'); tone(440, 330, .18, .1); } } if (tLeft <= 0) end(true); }
  // where you look: the whole mouth, or leaned in on a place. Leaned in, the view slides along when the tip nears the edge.
  if (view === 'place') { const band = free ? 0 : place.span * .2, want = clamp(tip.s > sc + band ? tip.s - band : tip.s < sc - band ? tip.s + band : sc, place.lo + 9, place.hi - 9); scV += ((want - sc) * 49 - scV * 14) * dt; sc += scV * dt; poseFor(place, sc, goal); upp = goal.upp; }
  else if (view === 'desk') { goal.pos.copy(DESK.eye); goal.tgt.copy(DESK.at); }
  else { if ((intro || ended) && pid === null) { const want = spinAt + (CALMER.matches ? 0 : (inChair ? .2 : .34) * Math.sin(now / 2600)); spinV += ((want - spin) * (ended ? 5 : 22) - spinV * (ended ? 4.4 : 9)) * dt; spin += spinV * dt; } overPose(goal); }   // on the start screen the model sways a little, so you see that it is a thing and not a picture
  if (tk < 1) { tk = Math.min(1, tk + dt / tkFor); const k = smooth5(tk); cur.pos.lerpVectors(from.pos, goal.pos, k); if (inChair) headTurn(k); else cur.tgt.lerpVectors(from.tgt, goal.tgt, k); if (!CALMER.matches && !inChair) cur.pos.y += Math.sin(Math.PI * k) * from.pos.distanceTo(goal.pos) * .1; } else { cur.pos.copy(goal.pos); cur.tgt.copy(goal.tgt); }
  if (DESK.g.visible && view !== 'desk' && tk >= 1) DESK.g.visible = false;
  cam.position.copy(cur.pos); cam.lookAt(cur.tgt); cam.updateMatrixWorld();
  const right = tmp.set(1, 0, 0).applyQuaternion(cam.quaternion), fwd = cam.getWorldDirection(tmp2); fwd.y = 0; fwd.normalize();
  { const off = WINDOW - Math.atan2(-fwd.x, -fwd.z), side = clamp(1.6 * Math.sin(off), -1, 1); sun.position.copy(cur.tgt).addScaledVector(right, -128 * side).addScaledVector(UP, 138).addScaledVector(fwd, -58 - 34 * (1 - Math.abs(side))); sun.target.position.copy(cur.tgt); fill.intensity = .22 + .5 * glassIn; }
  // in the chair the light is the small lamp many clinicians wear on their glasses: it comes from almost where you look from, so the back teeth do not lie in the shadow of the front ones.
  // On the whole mouth it is the lamp on its arm, more from the side, which shows the shape of things
  if (atHome()) { const g = HOME.goal; sun.target.position.copy(g.tgt); sun.position.copy(g.pos).sub(g.tgt).setLength(130).add(g.tgt); sun.position.y += 30; sun.position.x -= 45; }
  else if (inChair && view !== 'desk') { const e = cam.getWorldDirection(tmp3).negate(); sun.position.copy(cur.tgt).addScaledVector(e, 130).addScaledVector(UP, view === 'place' ? 34 : 70).addScaledVector(right, -66 * (lampAt = lampWas + ((view === 'place' ? LAMP[PLACES.indexOf(place)] : .94) - lampWas) * smooth5(tk))); sun.target.position.copy(cur.tgt); BEAM.value.set(cur.tgt.x, cur.tgt.y, cur.tgt.z, BEAM.value.w + ((view === 'place' ? place.part ? 30 : 25 : 46) - BEAM.value.w) * Math.min(1, tk * .2 + (tk >= 1 ? 1 : 0))); BEAMDIR.value.copy(sun.position).sub(cur.tgt).normalize(); }
  if (inChair) fill.position.copy(cur.tgt).addScaledVector(right, 80).addScaledVector(UP, 120).addScaledVector(fwd, 60); else fill.position.copy(cur.tgt).addScaledVector(right, 25).addScaledVector(UP, 60).addScaledVector(fwd, 90); fill.position.sub(cur.tgt).multiplyScalar(2).add(cur.tgt); fill.distance = 4000; fill.decay = 1;
  // in a real mouth the mirror is also a lamp: it throws the light from above onto the backs of the teeth you look at in it
  if (inChair && place && place.mir && view === 'place' && rig.visible) { const k = smooth5(glassIn); fill.position.lerp(rig.position, k); fill.distance = k > .5 ? 44 : 4000; fill.decay = k > .5 ? 1.3 : 1; fill.intensity = k > .5 ? MIRLIGHT * (2 * k - 1) : .22 * (1 - 2 * k); }
  living(dt);
  for (const k of KINDS) rest[k].visible = !inChair && !intro && !ended && !(held === k && inHand > 0); rest.mirror.visible = !inChair && !intro && !ended && glassIn < .05 && !(view === 'place' && (place.mir || place.hold));
  if (trayT < 3) { trayT += dt; ['mirror', ...KINDS].forEach((k, i) => { const g = rest[k]; if (!g.home) g.home = g.position.clone(); const t = CALMER.matches ? 1 : 1 - Math.pow(1 - clamp((trayT - .3 - i * .08) / .75, 0, 1), 4); g.position.copy(g.home); g.position.z += (1 - t) * 120; }); }   // what you hold is not on the tray
  { const half = view === 'place' ? 60 : 105, sc = sun.shadow.camera; if (sc.right !== half) { sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.updateProjectionMatrix(); sun.shadow.normalBias = .2 * half / 60; }   sun.shadow.radius = .17 * 410 / (2 * half); }
  // the mirror comes in from the left, the way the hand holding it does, and is taken away the same way. Between two groups of teeth it travels along.
  { const there = atHome(), on = there || view === 'place' && (place.mir || place.hold) && !ended && !(SEEN.rigAway && glassIn > 0 && rig.userData.pl !== place), calmer = CALMER.matches, fresh = glassIn <= 0; if (on || fresh) SEEN.rigAway = false; if (there) homeGlass = true; else if (on || fresh) homeGlass = false; if (on && !there) rigHome.copy(goal.M);
    // behind the back teeth there is no room for the mirror and the tongue. In a real mouth the mirror holds the tongue away, so here it sinks out of the way
    { if (STOOL) { const out = view === 'place' && place.side & 1, k = calmer ? 1 : 1 - Math.exp(-dt * 7), S = out && place.part ? STRETCH[place.up] : [1, 1, 1], to = [out && place.part ? place.part === 1 ? S[0] : -S[0] : 0, view === 'place' ? out && place.up ? S[1] : 0 : .35, view === 'place' ? out && !place.up ? S[2] : 0 : .2];   // to see the outside of the teeth you pull the lip and the cheek away from them: to that side, up over the upper teeth, or down under the lower ones
        for (let i = 0; i < 3; i++) { cheekOut[i] += (to[i] - cheekOut[i]) * k; if (Math.abs(to[i] - cheekOut[i]) < .002) cheekOut[i] = to[i]; } PULL.set(...cheekOut); const hold = view === 'place' && place.up ? out ? 1 : .7 : 0; HEAD.up.value += (hold - HEAD.up.value) * k; if (Math.abs(hold - HEAD.up.value) < .002) HEAD.up.value = hold; HEAD.within.value = HEAD.on ? HEAD.up.value : 0; }
      if (tongueIn) { const back = view === 'place' && !ended && place.side === 0 ? 1 : 0, k = calmer ? 1 : 1 - Math.exp(-dt * 7); T3.set(back && place.part ? (place.part === 1 ? -6.5 : 6.5) : 0, -2.2 * back, back && !place.part ? -11 : 0); if (inChair) { T3.y += (view === 'over' ? .35 * BREATH.value : 0) + 1.5 * GULP.value; T3.z -= 2.6 * GULP.value; } tongueIn.position.lerp(T3, k); if (tongueIn.position.distanceTo(T3) < .02) tongueIn.position.copy(T3); } const aside = on && place && place.span > 30 ? 1 : 0; soft.position.y += (-7 * aside - soft.position.y) * (calmer ? 1 : 1 - Math.exp(-dt * 7)); if (Math.abs(soft.position.y) < .01) soft.position.y = 0; }
    glassIn = calmer ? +on : clamp(glassIn + (on ? dt * (!there && place.hold ? 1.4 : 1.9) : -dt * (inChair && !homeGlass ? 1.9 : 3.4)), 0, 1); rig.visible = glassIn > .01;
    if (there) { const n = tmp3.copy(HOME.look).negate(), x = V().crossVectors(UP, n).normalize(), y = V().crossVectors(n, x), h = V().addScaledVector(y, -.93).addScaledVector(x, -.36).normalize(), p = V().crossVectors(n, h), q = new T.Quaternion().setFromAxisAngle(h, spin);   // held up in the left hand, and twirled by its handle when somebody else is next
      disc.quaternion.setFromRotationMatrix(MX.makeBasis(V().addScaledVector(h, -.622).addScaledVector(p, -.783), V().addScaledVector(h, .783).addScaledVector(p, -.622), n)).premultiply(q); discTo.copy(disc.quaternion); rigYaw = 0; rig.scale.setScalar(1); rig.userData.at = (rig.userData.at || V()).copy(rigHome);
      HOME.face.makeBasis(x, y, n).premultiply(new T.Matrix4().makeRotationFromQuaternion(q)).setPosition(rigHome); }
    if (on && !there && inChair) { const k = fresh || calmer ? 1 : 1 - Math.exp(-dt * 11), n = goal.N, h = tmp3.copy(right).multiplyScalar(place.grip[0]).addScaledVector(camU, place.grip[1]); if (place.hold) { frameAt(place, sc); h.copy(bIn).multiplyScalar(place.part === 1 ? -1 : 1).multiplyScalar(HOLD.grip[0]).addScaledVector(camU, HOLD.grip[1]).addScaledVector(place.eye, HOLD.grip[2]); } readAxes(place); h.addScaledVector(n, -h.dot(n)).normalize(); const p = V().crossVectors(n, h);   // you hold it in your left hand, so the handle leaves to the left: below the lower teeth, and above the upper ones, out of the opening
      discTo.setFromRotationMatrix(MX.makeBasis(V().addScaledVector(h, -.622).addScaledVector(p, -.783), V().addScaledVector(h, .783).addScaledVector(p, -.622), n)); rigYaw = 0; if (fresh) disc.quaternion.copy(discTo); }
    if (on && !there) { const k = fresh || calmer ? 1 : 1 - Math.exp(-dt * 11); if (!inChair) rigYaw += Math.atan2(Math.sin(goal.yaw - rigYaw), Math.cos(goal.yaw - rigYaw)) * k; rig.userData.at = rig.userData.at || rigHome.clone(); if (inChair && !fresh && !calmer && rig.visible && glassIn > .05 && rig.userData.pl && rig.userData.pl !== place) { rig.userData.T = 0; rig.userData.from = rig.userData.at.clone(); rig.userData.was = rig.userData.edge; } if (inChair) { frameAt(place, sc); rig.userData.edge = bUp.clone(); } if (!on || fresh) rig.userData.T = 1; rig.userData.pl = place; if (rig.userData.T < 1) { const q = rig.userData.T = Math.min(1, rig.userData.T + dt / .84); rig.userData.at.copy(rig.userData.from).lerp(rigHome, smooth5(clamp((q - .17) / .66, 0, 1))).addScaledVector(rig.userData.was || rig.userData.edge, 17 * sm(0, .25, q) * (1 - sm(.3, .7, q))).addScaledVector(rig.userData.edge, 17 * sm(.3, .7, q) * (1 - sm(.75, 1, q))).addScaledVector(place.eye, 40 * sm(.12, .5, q) * (1 - sm(.5, .88, q))); } else rig.userData.at.lerp(rigHome, k); rig.scale.setScalar(rig.scale.x + (rigSize - rig.scale.x) * k); disc.quaternion.slerp(discTo, k); }
    if (rig.visible) { const away = 1 - smooth5(glassIn); rig.rotation.y = rigYaw; rig.position.copy(rig.userData.at).addScaledVector(right, -(homeGlass ? away * 9 : sm(inChair ? .36 : .5, 1, away) * (inChair ? 74 * wider(rig.userData.at) + sideways(rig.userData.at, 1) : 74)) * rig.scale.x).addScaledVector(UP, homeGlass ? away * -46 : inChair ? 0 : away * 9); if (!homeGlass && inChair) rig.position.addScaledVector(rig.userData.edge || UP, 17 * sm(0, .35, away)).addScaledVector(rig.userData.pl ? rig.userData.pl.eye : EYE, (rig.userData.pl && rig.userData.pl.hold ? 84 : 50) * sm(.15, .7, away)); if (homeGlass) HOME.face.setPosition(rig.position); } settleMirror(dt); }
  if (!place) inHand = CALMER.matches ? 0 : clamp(inHand - dt * (inChair ? 1.9 : 2.4), 0, 1);
  if (!place && tool.visible) { tool.visible = inHand > 0; tool.position.copy(handAt); if (!inChair) tool.rotation.set(0, handYaw, 0); carry(handIn); settle(dt); }   // leaning back, the hand lays the tool down again
  if (view === 'place') { const side = place.side, lift = held === 'spray' ? 2.6 : place === PLACES[11] && held !== 'polisher' ? .6 : .15, wideTip = held === 'polisher' || place === PLACES[11] ? 1.5 : .6, flat = depthAt(side, tip.s, tip.y), deep = Math.max(flat, depthAt(side, tip.s - wideTip, tip.y), depthAt(side, tip.s + wideTip, tip.y)), ar = arch(tip.s, place.up);
    // in the gap between two teeth the surface drops away at once. A hand follows that quickly, but not in no time
    if (depthNow === null) { depthNow = deep; depthV = 0; } else { const w = held === 'polisher' ? 22 : 32, d = depthNow - deep, x = Math.exp(-w * dt), v = (depthV + w * d) * dt; depthV = (depthV - w * v) * x; depthNow = deep + (d + v) * x; } const gap2 = (depthNow - flat) * (side & 1 ? -1 : 1);
    tool.position.copy(onSurface(side, tip.s, tip.y, lift)); tool.position.x -= ar.nx * gap2; tool.position.z -= ar.nz * gap2; world(place.up, tool.position); handAt.copy(tool.position);
    if (toolT < 1) { toolT = Math.min(1, toolT + dt / (inChair ? .84 : .6)); const k = smooth5(toolT); tool.position.lerpVectors(toolFrom, handAt, inChair ? smooth5(clamp((toolT - .17) / .66, 0, 1)) : k); if (inChair) { const q = toolT, up = sm(0, .3, q) * (1 - sm(.7, 1, q)), over = sm(.3, .7, q); tool.position.addScaledVector(HAND.edgeWas, 14 * up * (1 - over)).addScaledVector(HAND.edge, 14 * up * over).addScaledVector(place.eye, LIFTED * sm(.08, .5, q) * (1 - sm(.5, .92, q))); } else tool.position.y += Math.sin(Math.PI * k) * 6.5; const now = held + (place.hook ? 1 : 0); for (const n in shapes) shapes[n].visible = n === (k < .5 && toolWas ? toolWas : now); }   // over the teeth in an arc; the tool turns in the hand at the top of it
    // the hand: the handle trails a little behind the tip, and a tool comes in and goes out along its own handle
    const sg = place.side & 1 ? 1 : -1, goS = clamp((tip.s - lastS) / Math.max(.008, dt), -60, 60), goY = clamp((tip.y - lastY) / Math.max(.008, dt), -60, 60); lastS = tip.s; lastY = tip.y;
    swayVS += ((goS - swayS) * 150 - swayVS * 24) * dt; swayS += swayVS * dt; swayVY += ((goY - swayY) * 150 - swayVY * 24) * dt; swayY += swayVY * dt; if (!goS && Math.abs(swayS) + Math.abs(swayVS) < .3) swayS = swayVS = 0; if (!goY && Math.abs(swayY) + Math.abs(swayVY) < .3) swayY = swayVY = 0; bear += ((pid !== null && !swap ? 1 : 0) - bear) * (1 - Math.exp(-dt * 13));
    { const c = kind === 'scaler' && chips.find(c => c.hooked), pull = c ? clamp((tip.y - c.low) / (TUNE.pull * c.r), 0, 1) : 0; strainV += ((pull - strain) * 380 - strainV * 17) * dt; strain += strainV * dt; if (Math.abs(strain) + Math.abs(strainV) < .002 && !pull) strain = strainV = 0; }
    tool.rotation.set(swayY * .0026 + bear * .035 - strain * .1, goal.yaw + swayS * .0038 * sg, swayS * .0014 - bear * .012); if (strain > .05) tool.position.y += Math.sin(now * .11) * .035 * strain;   // under tension the tip trembles a little
    if (inChair) grasp(place, right, swayS, swayY, dt); else handDir.copy(place.side ? V(56, -3, 44) : V(65, 2, 25)).normalize().applyAxisAngle(UP, goal.yaw); handYaw = goal.yaw; handIn = place.hook;
    { const want = swap > 0 ? swapTo : kind, had = inHand; if (free) inHand = CALMER.matches ? 0 : Math.max(0, inHand - dt / HALF); else if (held !== want) { inHand = CALMER.matches ? 0 : Math.max(0, inHand - dt / HALF); if (inHand <= 0) { held = want; tone(1900, 1500, .045, .03); } } else inHand = CALMER.matches ? +!swap : Math.min(1, inHand + dt * (swap > 0 ? 1 / HALF : 1.45)); if (inChair && tk < 1 && toolT >= 1 && inHand < 1 && !CALMER.matches) inHand = Math.min(inHand, Math.max(had, .4 + .6 * sm(.35, .9, tk)));   /* the hand waits until your eyes are there */ if (toolT >= 1) showHeld(handIn); }
    tool.visible = inHand > 0; if (inHand < 1) carry(handIn); settle(dt);
    const mist = shapes['spray' + (place.hook ? 1 : 0)].mist; mist.visible = pid !== null && kind === 'spray' && !swap && inHand >= 1 && !ended; mist.scale.setScalar(.9 + Math.random() * .2); if (mist.visible) { const at = inRoom(place.side, tip.s, tip.y, 0); spout(tool.position, at); MIST.puff(at, tmp3.copy(tool.position).sub(at).normalize(), dt); } }
  else if (!$('marks').hidden) for (const b of marks) { const p = world(b.all[0].up, tmp.copy(b.anchor)).project(cam); b.style.translate = ((p.x + 1) / 2 * w).toFixed(1) + 'px ' + ((1 - p.y) / 2 * h).toFixed(1) + 'px'; }   // translate, not transform: the bubbles grow when they appear, and growing would pull a transform in from the corner
  for (const c of chips) if (c.pop < 1) { c.pop = Math.min(1, c.pop + dt * 6); const k = ease(Math.max(0, c.pop)); size(c, c.wave ? Math.max(.001, k) : .4 + .6 * k); }
  for (const c of chips) if (c.shake > 0) { c.shake -= dt; if (c.state === 1 && !c.hooked) { c.mesh.position.copy(c.home); if (c.shake > 0) c.mesh.position.y += Math.sin(c.shake * 55) * .16 * c.r * c.shake / .32; } }
  // when the red gum shows up it may be at the edge of the picture: with your thumb off the glass, the view slides over to it
  if (lesson.glide !== undefined) { if (!inLesson() || pid !== null && Math.abs(lesson.glide - tip.s) < 6) lesson.glide = undefined; else if (pid === null) { tip.s += (lesson.glide - tip.s) * Math.min(1, dt * 3); tip.y = Math.max(tip.y, gumAt(place.side, tip.s) + 2.5); if (Math.abs(lesson.glide - tip.s) < .2) lesson.glide = undefined; } }
  if (red.some(z => z.rise)) { for (const z of red) if (z.rise) { z.k = Math.min(1, z.k + dt * 1.1); if (z.k >= 1) z.rise = false; } paintGum(); }
  // help only comes when nothing got better for a while: after two and a half seconds the tool that fits lights up (guided only), after six the thumb ring shows the move
  { let n = crumbs.length + nicks * 7; for (const c of chips) n = (n * 5 + c.state + 1 + (c.hooked ? 3 : 0) + c.layers * 11) % 1000003; const now = view + kind + (place ? place.short : '') + n;
    if (now !== sig) { sig = now; idle = 0; if (nudged || lit) { nudged = lit = false; coach(); } } else if (view === 'place' && !ended && !nudged) { idle += dt; if (idle > 2.5 && !lit) { lit = true; coach(); } if (idle > 6) { nudged = true; coach(); } } }
  for (const c of flying) { if (c.slow || c.frag) { c.life -= dt * (c.slow ? .95 : 1.3); sink(c.vel, (c.slow ? 20 : 34) * dt); c.mesh.position.addScaledVector(c.vel, dt); c.mesh.rotation.x += dt * (c.slow ? 1.6 : 7); c.mesh.rotation.y += dt * (c.slow || 3) * .8; c.mesh.scale.setScalar((c.frag || 1) * clamp(c.life * 2.6, 0, 1)); if (c.life <= 0) { c.mesh.visible = false; c.mesh.removeFromParent(); if (c.slow) c.mesh.geometry.dispose(); } continue; }
    c.life -= dt * 2.6; sink(c.vel, 60 * dt); c.mesh.position.addScaledVector(c.vel, dt); c.mesh.rotation.x += dt * 9; size(c, Math.max(0, c.life)); if (c.life <= 0) c.mesh.visible = false; }
  flying = flying.filter(c => c.life > 0);
  for (const k of washed) { k.life -= dt * 3; sink(k.vel, 40 * dt); k.mesh.position.addScaledVector(k.vel, dt); const f = Math.max(0, k.life); k.mesh.scale.set(.34 * k.r * f, .28 * k.r * f, .16 * k.r * f); if (k.life <= 0) k.mesh.removeFromParent(); }
  washed = washed.filter(k => k.life > 0);
  if (sore.some(z => z.calm && z.k > 0)) { fadeWait -= dt; if (fadeWait < 0) { for (const z of sore) if (z.calm) z.k = Math.max(0, z.k - dt * .8); paintGum(); } }
  if (red.some(z => z.k > 0 && z.c.state >= 2)) { for (const z of red) if (z.c.state >= 2) z.k = Math.max(0, z.k - dt * .9); paintGum(); }
  if (press > 0) press = Math.max(0, press - dt * .8);
  // In the room the upper jaw stays away: two rows of teeth hanging in the air looked like a body part. What follows is for when the room did not load.
  // On the start screen the lower jaw lies alone on the tray, so you see the whole of it. When the patient is called in, the upper jaw comes down into place.
  // With the mirror you look down from above, so it lifts out of the way again.
  if (REAL) { const want = ROOM || intro || ended || (view === 'place' && place.side === 0) ? 0 : 1; upShow += (want - upShow) * (1 - Math.exp(-dt * (want ? 3.2 : 7))); upperJaw.visible = upShow > .02; enamelUp.opacity = gumUp.opacity = bodyUp.opacity = Math.min(1, upShow * 1.6); enamelUp.transparent = gumUp.transparent = bodyUp.transparent = upShow < .62; upperJaw.rotation.x = -(1 - upShow) * .42; }
  if (swap > 0) { swap -= dt; if (swap <= 0) { const k = swapTo; setTool(k); if (view === 'place' && place) { picks++; if (fitted(k)) fits++; } tone(520, 700, .06, .07); buzz(6); } }
  flood(dt); rain(dt);
  if (glints.length) { for (const sp of glints) { sp.life += dt * 1.9; const k = Math.sin(Math.PI * Math.min(1, sp.life)); sp.material.opacity = k; sp.material.rotation = sp.life * .7; sp.scale.setScalar(1 + 3.4 * k); if (sp.life >= 1) { scene.remove(sp); sp.material.dispose(); } } glints = glints.filter(sp => sp.life < 1); }
  // where the gum was hurt a small drop of blood wells up; the spray rinses it away
  for (const z of nicked) if (z.bead) { if (z.wash) { z.grow -= dt * 4; if (z.grow <= 0) { z.bead.removeFromParent(); z.bead = null; continue; } } else if (z.grow < 1) z.grow = Math.min(1, z.grow + dt * 1.8); const g = ease(Math.max(0, z.grow)); z.bead.scale.set(.62 * g, .8 * g, .5 * g); }
  if (ringLife > 0) { ringLife -= dt * 2.4; ringMat.opacity = Math.max(0, ringLife) * .8; ring.scale.setScalar(1 + (1 - ringLife) * 2.4); }
  if (ROOM) ROOM.step(dt, view === 'place' && !intro && !ended);
  if (exact) { draw(); return true; } return show();
}
// A screen that refreshes 120 times a second would have the phone draw twice as often for nothing, so pictures closer than 10 ms apart are skipped.
// The game times its own pictures and looks at the middle one of sixty. An average would let one hiccup of half a second, such as a message coming in, count as a slow phone.
// Over 26 ms (under about 38 a second) it steps one level down. If that did not make it quicker, the size of the picture was not the reason (a phone that saves battery
// may allow only thirty a second, whatever you draw), so it takes the step back and leaves it at that. It tries one level up again when you call in the next patient, where the change hides behind the white, unless that level was too much already.
steelIn(inChair); let shown = 0, qHold = performance.now() + 2500, gaps = [], drew = false, smooth = 0, ceiling = 2, fallen = null, pinned = 0, fpsN = 0, fpsT = 0, exact = false;
const fpsEl = new URLSearchParams(location.search).has('fps') ? document.body.appendChild(Object.assign(document.createElement('p'), { className: 'pill', id: 'fps' })) : null;
const keepLevel = () => { try { localStorage.setItem('mirrorhand.level', String(Q)); } catch (e) {} };
function tryBetter() { if (smooth < (Q >= ceiling || slim < 1 ? 10 : 4) || Q === 2 && slim === 1) return; smooth = 0; if (slim < 1) { slim = 1; sharpness(crisp); } else { ceiling = Math.max(ceiling, Q + 1); quality(Q + 1); } gaps = []; qHold = performance.now() + 2500; keepLevel(); }
addEventListener('pagehide', () => saveNow());
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); qHold = performance.now() + 1500; gaps = []; });
function loop(now) { requestAnimationFrame(loop); const gap = now - shown; if (gap < 10.5) return; shown = now; const before = drew; drew = frame(now);
  if (fpsEl) { fpsN++; if (now - fpsT >= 1000) { fpsEl.textContent = Math.round(fpsN * 1000 / (now - fpsT)) + ' pictures a second \u00b7 level ' + Q + (slim < 1 ? ' small' : ''); fpsN = 0; fpsT = now; } }
  // on the homepage there is little to draw, so it says nothing about the phone. And while it stands still, the chart of this patient is made ready
  if (atHome()) { gaps = []; if (twirling() || glassIn < 1 || tk < 1 || pid !== null) homeRest = 0; else if (!warm.done) { if (++homeRest > 6) { warmStep(); frame(now); homeRest = warm.done ? 0 : 4; } } else if (++homeRest === 20) { if (deskReady !== deskKey()) prepareDesk(); tryBetter(); } return; }
  if (now < qHold || !drew || !before) return; gaps.push(gap); if (gaps.length < 60 && !(gaps.length > 9 && gaps.reduce((a, b) => a + b) > 4000)) return;
  const each = gaps.sort((a, b) => a - b)[gaps.length >> 1]; gaps = [];
  if (each <= 20) { smooth++; pinned = 0; } else smooth = 0;
  const settle = () => { qHold = now + 2500; keepLevel(); startScreen(); };
  if (fallen) { const was = fallen; fallen = null; if (each > was.each * .85) { pinned = each * 1.5; slim = was.slim; quality(was.q); return settle(); } }
  if (each <= 26 || each < pinned || tk < 1 || twirling() || glassIn > 0 && glassIn < 1) return;   // a step down takes a moment, so it waits until nothing travels
  if (Q === 0 && (each < 40 || slim < .75)) return;
  if (LENS && LENS.ok && Q > 0) { LENS.ok = false; try { localStorage.setItem('mirrorhand.lens', '0'); } catch (e) {} return settle(); }   // the camera effect goes first
  fallen = { each, q: Q, slim }; if (Q > 0) { ceiling = Q - 1; quality(each > 80 ? 0 : Q - 1); } else { slim -= .15; sharpness(false); }
  settle(); }
// you come back to the patient you were in the middle of; otherwise to the first one whose mouth is not healthy yet
{ let n = CASES.findIndex((c, i) => mid(i + 1)); if (n < 0) n = played() ? CASES.findIndex((c, i) => record[i] !== 2) : 0; sel = Math.max(0, n) + 1; }
if (Q < 2) quality(Q);
// A phone prepares a tool, a light or a surface when it is drawn for the first time, and that can take half a second. So everything is drawn once before you need it: a few surfaces at a time,
// while the homepage stands still, so the mirror with the first patient does not have to wait for it. Whoever taps Start before that is over gets the rest at once.
const warm = { at: 0, all: 1, done: false };
function warmStep(whole) { if (warm.done) return; const off = [rig, tool, waterTop, ejector, ...Object.values(shapes)].filter(o => !o.visible); for (const o of off) o.visible = true; const four = beadGeo.clone(); four.setAttribute('color', new T.BufferAttribute(new Float32Array(four.attributes.position.count * 4).fill(.5), 4)); const lot = [dye, dyeDeep, dyeHot, stainMat, grit, bloodMat].map(m => add(m === grit || m === bloodMat ? beadGeo : four, m)); const was = intro, wasRig = rig.position.clone(), wasGlass = homeGlass, wasPlace = place; intro = false; homeGlass = false; lieDown(STOOL); overPose(goal); cam.position.copy(goal.pos); cam.lookAt(goal.tgt); cam.updateMatrixWorld(); place = PLACES[1]; rig.position.copy(goal.tgt); if (STOOL) { DESK.open({ name: 'A', right: '', sub: '', old: '', marks: Array(56).fill(0), feel: [], notes: [] }); DESK.g.position.copy(goal.tgt); } for (const o of chairSet) o.frustumCulled = false; scene.updateMatrixWorld(true);
  const see = []; scene.traverseVisible(o => { if (o.material && o.layers.mask) see.push(o); }); const kinds = [...new Set(see.map(o => Array.isArray(o.material) ? o.material[0] : o.material))], each = whole ? kinds.length : 3; warm.all = kinds.length;
  const now = new Set(whole ? kinds : kinds.slice(warm.at, warm.at + each)), masks = see.map(o => o.layers.mask); see.forEach(o => { if (!now.has(Array.isArray(o.material) ? o.material[0] : o.material)) o.layers.mask = 0; }); draw(); if (LENS && LENS.ok && Q > 0) { LENS.force = true; draw(); LENS.force = false; } see.forEach((o, k) => { o.layers.mask = masks[k]; });
  warm.at += each; if (warm.at >= kinds.length) warm.done = true; DESK.g.visible = false; deskReady = ''; for (const o of chairSet) o.frustumCulled = /^(cheek|face)$/.test(o.name) ? false : true; intro = was; homeGlass = wasGlass; place = wasPlace; rig.position.copy(wasRig); glassKey = ''; still = 0; for (const o of off) o.visible = false; for (const m of lot) scene.remove(m); }
setDay(lucks.day || dayNow()); throwAll(); sel = played() ? nextUp() : 1; seat(sel); startScreen(); overPose(goal); cur.pos.copy(goal.pos); cur.tgt.copy(goal.tgt); tk = 1; if (STOOL) { glassIn = 1; homeGlass = rig.visible = true; rig.userData.at = rigHome.clone(); } requestAnimationFrame(loop);
requestAnimationFrame(() => requestAnimationFrame(() => { document.body.classList.remove('waiting'); if (window.early) $('go').click(); }));
// the page was closed in the middle of a visit, on purpose or not: you are back at the same teeth, with the same tool
if (kept.open && isLive(kept.open)) { const p = kept.open; if (p > CASES.length) { sel = p; seat(p); } else pick(p); begin(); if (!ended) toast(drill ? 'Here you were. Everything is as you left it.' : capital(firstOf(p)) + ' is still in the chair. Everything is as you left it.', 4200); }

// for checking the game by script: what is going on, and ways to go somewhere, pick a tool and move the tip
window.mirrorHand = { HEAD, HAND, SEEN, clearOf, get toolT() { return toolT; }, get inHand() { return inHand; }, get tk() { return tk; }, get hand() { return { held, swap, swapTo, free, glassIn, toolT, inHand, tk, back: SEEN.t, mirT: rig.userData.T }; }, GRIPS, arch, depthAt, topAt, WAY, WAYS, aim, poseFor, frameAt, bOut, bUp, onSurface, shapes, PLACES, seeAxes: pl => (readAxes(pl), [camR, camU, pl.eye]),  HUGE, bigEdges, whole, stool: STOOL, MOUTHING: MOUTH, mouthPose, SHUT, hairMat, LENS, BEAM, FILM, CAVE, OPENING, MOUTH: { cheekMat, palateMat, chairTongue, gumMat }, LAMP, measure, JAWS, bend, setJaw, TEETH, MAP, mapOf, get FACE() { return FACE; }, LOOKS, alive, BREATH, GULP, get wet() { return wet; }, set wet(v) { wet = v; }, get suck() { return { on: ejOn, k: ejIn, side: ejSide }; }, ejector, waterTop, WATER: { poolMat, tubeMat, capMat, flowMat }, hold(on) { pid = on ? -7 : null; }, HOME, get hist() { return hist; }, axes: () => ({ ...readAxes(place) }), jaws, lying, goal, inRoom, chairSet, get inChair() { return inChair; }, goJaw: () => goJaw(), rest, rig, DESK, toDesk, toChair, chartOf, dayIs, pool, waiting, over, seenBy, recall() { const p = patient; home(); pick(p); begin(); }, get bye() { return bye; }, lucks, call, practice, throwAll, DRILLS, get skills() { return skills; }, set skills(v) { skills = v; }, get days() { return days; }, setDay, get today() { return today; }, get drill() { return drill; }, get task() { return task; }, todo, home, seat, spread, fairMouth, usual: USUAL, lay: (p, v, l) => layMouth(p, v, l), onSurface, callIn, get q() { return Q; }, quality, loop, gl: { r, enamel, gumMat, sun, fill, scene, plaster, bodyMat, tongueMat, upperJaw, soft, made }, cam, tool, rig, draw, get crisp() { return crisp; }, get still() { return still; }, tick(n, ms) { exact = true; sharpness(Q === 2); for (let i = n || 20; i > 0; i--) frame(prev + (ms || 50)); exact = false; still = 0; }, tip, move, advise, gaps: GAPS, start(n, l) { unlocked = true; lucks[n] = l || 0; delete files[n]; if (!intro) home(); kept = {}; pick(n); begin(); }, begin, pick, home, cases: CASES, get sel() { return sel; }, get files() { return files; }, played, get visits() { return visits; }, set visits(v) { visits = v; }, get record() { return record; }, set record(v) { record = v; }, traitOf, startScreen,
  fresh() { try { for (const k of ['file', 'files', 'record', 'now']) localStorage.removeItem('mirrorhand.' + k); } catch (e) {} record = []; files = {}; kept = {}; unlocked = false; if (!intro) home(1); else pick(1); begin(); }, enter: i => enter(PLACES[i]), leave, setTool, takeTool, get free() { return free; }, get swap() { return swap; }, get swaps() { return swaps; }, end, gumAt, topAt, places: PLACES,
  flick(px) { past = 0; flickOk = true; crossed = false; const n = 6; for (let i = 0; i < n; i++) moveOn(0, px / n); const r = crossed; crossed = false; return r; },
  steer(s, y, n) { n = n || 12; flickOk = false; crossed = false; for (let i = n; i > 0; i--) moveOn((s - tip.s) / upp / i, (y - tip.y) / upp / i); },
  skip(sec) { tLeft -= sec; }, get booked() { return booked; }, set calm(v) { calm = v; }, set guided(v) { guided = v; }, get guided() { return guided; }, get picks() { return [fits, picks]; }, get chips() { return chips; }, get upp() { return upp; }, get form() { return formLines(); }, get quiet() { return [...quiet].map(pl => PLACES.indexOf(pl)); }, get state() { return { intro, learning: learning(), lesson: { have: [...lesson.have].join(' '), fresh: lesson.fresh, red: lesson.red, out: lesson.out, taught, on: inLesson() }, want: [...document.querySelectorAll('#tools .want')].map(b => b.dataset.tool || 'back').join('+'), weak, listens, care, told, hist, lastTold, press, soreShown: sore.filter(z => z.k > 0).length, visit, fog, crumbs: crumbs.length, sore: sore.map(z => [PLACES.indexOf(z.pl), +z.a.toFixed(1), +z.b.toFixed(1)]), checked: PLACES.map(p => p.checked), spin, lean, view, place: place && place.name, kind, tLeft, nicks, ended }; } };
})();
