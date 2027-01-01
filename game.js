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
  over: 4,        // how far you push on past the biting edge until the tool goes over the teeth (about seventy pixels of thumb). A quick flick does it from anywhere, see flung()
  along: 2.2,     // how far you push on past the last tooth of a group until the tool goes on to the next group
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
  less: .55,      // how much tartar there is, against the first versions. With forty pieces in every mouth the scraping took over and the looking and deciding got lost
};

// ---- the arch the teeth sit on: a quarter ellipse each side, then straight back. Lengths are roughly millimetres.
const RX = 25, RZ = 36, tab = [{ u: 0, s: 0 }];
{ let s = 0, px = 0, pz = RZ; for (let i = 1; i <= 400; i++) { const u = i / 400 * Math.PI / 2, x = RX * Math.sin(u), z = RZ * Math.cos(u); s += Math.hypot(x - px, z - pz); tab.push({ u, s }); px = x; pz = z; } }
const ARC = tab[400].s;
function arch(sSigned) {  // a point on the arch, s millimetres along it from the middle, and the direction pointing out of the mouth
  const s = Math.abs(sSigned), sg = sSigned < 0 ? -1 : 1; let x, z, nx, nz;
  if (s <= ARC) { let i = 1; while (tab[i].s < s) i++; const a = tab[i - 1], b = tab[i], u = a.u + (b.u - a.u) * (s - a.s) / (b.s - a.s); x = RX * Math.sin(u); z = RZ * Math.cos(u); const gx = x / (RX * RX), gz = z / (RZ * RZ), l = Math.hypot(gx, gz); nx = gx / l; nz = gz / l; }
  else { x = RX; z = -(s - ARC); nx = 1; nz = 0; }
  return { x: sg * x, z, nx: sg * nx, nz };
}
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
const sky = new T.HemisphereLight(0xf4f8ff, 0x8fa39d, .16); scene.add(sky);   // daylight from everywhere, and a little of the table's colour from below
const sun = new T.DirectionalLight(0xfff3e0, 1.85); sun.castShadow = true;  // the light from the window. It comes from the side on which you see the window, but always from a little in front, so you never work in the dark
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 420 }); sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0003; sun.shadow.normalBias = .2;
const fill = new T.DirectionalLight(0xe4ecff, .22);  // light from behind, for the back of the teeth. The mirror throws some more there, as a real one does
scene.add(sun, sun.target, fill, fill.target);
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
// the gum: small dimples, like orange peel, on the firm band below the rim. The rim itself and the soft gum low down stay smooth.
const gumRelief = relief(512, 512, (u, v) => { const a = v < .5 ? v : 1 - v, band = sm(.08, .19, a) * (1 - sm(.25, .335, a)), x = u * 16 / .5, y = a * 21 / .5; let h = 1;
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const ci = Math.floor(x) + di, cj = Math.floor(y) + dj, wi = ((ci % 32) + 32) % 32, px = ci + .5 + (rnd2(wi, cj) - .5) * .7, py = cj + .5 + (rnd2(wi + 40, cj) - .5) * .7, d = Math.hypot(x - px, y - py) / (.3 + .16 * rnd2(wi, cj + 9)); if (d < 1) h = Math.min(h, 1 - (1 - d * d) * .8); }
  return .5 + (h - 1) * .5 * band + .5 * (1 - band) * 0; });
// the grip: diamond knurling on four stretches, and a fine brushed finish everywhere else
const GRIP = [[9.3, 16.3], [17.1, 24.1], [24.9, 31.9], [32.7, 39.7]], gripRelief = relief(256, 1024, (u, v) => { const t = v * 83.2, x = u * 14, y = t / (12.06 / 14), tri = q => Math.abs((q - Math.floor(q)) * 2 - 1); let k = 0; for (const [a, b] of GRIP) k = Math.max(k, sm(a, a + .25, t) * (1 - sm(b - .25, b, t)));
  return k * (1 - Math.max(tri(x + y), tri(x - y))) * .9 + (1 - k) * (.45 + .1 * rnd2(7, Math.floor(v * 1024))); });
const CAST = new URLSearchParams(location.search).has('plaster');
const plaster = new T.MeshStandardMaterial({ color: 0xf1ede4, roughness: .95, metalness: 0, envMapIntensity: .22, vertexColors: true });
const enamel = CAST ? plaster : new T.MeshPhysicalMaterial({ color: 0xf7d8b2, roughness: .14, metalness: 0, ior: 1.62, clearcoat: .9, clearcoatRoughness: .09, envMapIntensity: .7, vertexColors: true, sheen: .35, sheenRoughness: .55, sheenColor: new T.Color(0xffe9d2) });  // the sheen is the soft glow enamel has at its edges
const gumMat = CAST ? plaster : new T.MeshPhysicalMaterial({ color: 0xcb666d, roughness: .46, metalness: 0, ior: 1.4, envMapIntensity: .4, vertexColors: true, bumpMap: gumRelief, bumpScale: .06, clearcoat: .55, clearcoatRoughness: .36 });  // gum is wet: a thin clear coat over the dimples
const steel = new T.MeshStandardMaterial({ color: 0xc6c3bd, roughness: .2, metalness: 1, envMapIntensity: 1.5 });
const grip = new T.MeshStandardMaterial({ color: 0xbdbbb6, roughness: .3, metalness: 1, envMapIntensity: 1.4, bumpMap: gripRelief, bumpScale: .3 });
const markMat = new T.MeshStandardMaterial({ color: 0x1b1922, roughness: .5, metalness: .2, envMapIntensity: .5 });
// the table: a satin plastic top, as treatment tables have. It is never quite even: a fine orange peel, and wipe marks that only show where the window shines on it
const trayMat = new T.MeshStandardMaterial({ color: 0x5f8f8d, roughness: .5, metalness: 0, envMapIntensity: .42 });
const rubber = new T.MeshStandardMaterial({ color: 0x8fb8c9, roughness: .7, envMapIntensity: .4 });
// every tool has a ring of its own colour on the handle, the way practices mark their instruments
const RING = { probe: 0xf3f1ea, scaler: 0x6536d6, polisher: 0x4fa3b8, spray: 0x3d6fd6 }, ringMats = {}; for (const k in RING) ringMats[k] = new T.MeshStandardMaterial({ color: RING[k], roughness: .55, envMapIntensity: .5 });
// tartar is a rough, chalky crust: a height picture for the light to catch on, and darker specks in the colour
const noise2 = (u, v, n) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, w = k => ((k % n) + n) % n, a = rnd2(w(i), w(j)), b = rnd2(w(i + 1), w(j)), c = rnd2(w(i), w(j + 1)), d = rnd2(w(i + 1), w(j + 1)), sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy; };
const crustRelief = relief(128, 128, (u, v) => .55 * noise2(u, v, 7) + .3 * noise2(u, v, 17) + .15 * noise2(u, v, 41)), crustTone = relief(64, 64, (u, v) => .72 + .28 * noise2(u, v, 11));
// The colour of a piece is the tint one layer of it gives the tooth below (plaque.js). Thicker means more layers, so the same beige goes to yellow-brown by itself.
const dye = new T.MeshStandardMaterial({ color: 0xd6a26c, roughness: 1, envMapIntensity: .3, map: crustTone, bumpMap: crustRelief, bumpScale: .22 });
const dyeDeep = new T.MeshStandardMaterial({ color: 0xbf8550, roughness: 1, envMapIntensity: .3, map: crustTone, bumpMap: crustRelief, bumpScale: .32 });   // thick, old tartar is darker
const dyeHot = new T.MeshStandardMaterial({ color: 0xb67a42, roughness: .7, envMapIntensity: .4, map: crustTone, bumpMap: crustRelief, bumpScale: .22 });
const bloodMat = new T.MeshPhysicalMaterial({ color: 0x8f1320, roughness: .14, metalness: 0, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: .9 }), beadGeo = new T.SphereGeometry(1, 14, 10);
const mistMat = new T.MeshBasicMaterial({ color: 0xd8ecff, transparent: true, opacity: .4, depthWrite: false, side: T.DoubleSide });
const stainMat = new T.MeshStandardMaterial({ color: 0xd2baa6, roughness: 1, envMapIntensity: .2 });   // a faint, greyish tea film, much paler than the yellow tartar: a first tester took an earlier stain for tartar and kept scraping it
const grit = new T.MeshStandardMaterial({ color: 0xb9905f, roughness: 1, envMapIntensity: .2, side: T.DoubleSide });   // crumbs, and a piece on its way out: broken tartar, solid
const add = (geo, mat, parent) => { const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; (parent || scene).add(m); return m; };
const tube = (pts, rad, seg) => new T.TubeGeometry(pts.length > 2 ? new T.CatmullRomCurve3(pts) : new T.LineCurve3(pts[0], pts[1]), seg || 40, rad, 12, false);

// enamel: very faint lines running around the tooth and a soft unevenness, so the light on it breaks a little instead of lying there like on a plastic button
const enamelRelief = relief(256, 256, (u, v) => .5 + .5 * (noise2(u, v, 3) - .5) + .22 * (noise2(u, v, 9) - .5) + .012 * Math.sin(2 * Math.PI * (v * 22 + 1.6 * noise2(u, v, 4)))), enamelTone = relief(128, 128, (u, v) => .62 + .38 * noise2(u, v, 9));
const peel = relief(256, 256, (u, v) => .5 * noise2(u, v, 29) + .3 * noise2(u, v, 61) + .2 * noise2(u, v, 7)), wiped = relief(256, 256, (u, v) => .70 + .22 * noise2(u, v * .999, 5) + .12 * (noise2((u + .35 * v) % 1, v, 31) - .5) + .06 * noise2(u, v, 83)); peel.repeat.set(1, 1); Object.assign(trayMat, { bumpMap: peel, bumpScale: .05, roughnessMap: wiped });
if (!CAST) Object.assign(enamel, { bumpMap: enamelRelief, bumpScale: .035, roughnessMap: enamelTone, roughness: .24 });

// ---- the model: teeth, gum and plaster base. model/build.py makes them in Blender and saves them as model/jaw.glb.
const REAL = !CAST && !new URLSearchParams(location.search).has('model');
const model = name => new Promise((ok, no) => new T.GLTFLoader().load(name, ok, undefined, no)), wanted = { jaw: model('model/jaw.glb?v=4'), tongue: REAL ? model('model/tongue.glb?v=1') : null, room: REAL ? new Promise(ok => { const img = new Image(); img.onload = () => ok(img); img.onerror = () => ok(null); setTimeout(() => ok(null), 6000); img.src = 'model/practice.webp?v=26'; }) : null };   // all asked for at once, so the phone waits for the slowest one only
if (wanted.tongue) wanted.tongue.catch(() => {});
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
}), MAP = mapOf(JAW.sides);
const col = (arr, s) => { const f = clamp((s - S0) / DS, 0, NS - 1.001), i = f | 0, t = f - i; return arr[i] * (1 - t) + arr[i + 1] * t; };
const gumAt = (side, s) => col(MAP[side].gum, s), topAt = (side, s) => col(MAP[side].top, s);
function depthAt(side, s, y) { const Q = MAP[side].Q, f = clamp((s - S0) / DS, 0, NS - 1.001), g = clamp((y - Y0) / DY, 0, NY - 1.001), i = f | 0, j = g | 0, u = f - i, v = g - j;
  return (Q[i * NY + j] * (1 - v) + Q[i * NY + j + 1] * v) * (1 - u) + (Q[(i + 1) * NY + j] * (1 - v) + Q[(i + 1) * NY + j + 1] * v) * u; }
function onSurface(side, s, y, lift) { const a = arch(s), q = (depthAt(side, s, y) + (lift || 0)) * (side ? -1 : 1); return V(a.x - a.nx * q, y, a.z - a.nz * q); }

// ---- teeth are not one colour: warmer at the neck by the gum, and a little grey and glassy at the biting edge. Painted once onto each tooth.
if (!CAST) { const line = []; for (let k = 0; k < NS; k++) line.push(arch(S0 + k * DS));
  const slits = JAW.teeth.slice(1).map((t, i) => { const a = JAW.teeth[i], b = t; return (a.s + a.w / 2 + b.s - b.w / 2) / 2; });
  for (const name in made) { if (!name.startsWith('tooth')) continue; const tg = made[name].geometry, P = tg.attributes.position, C = tg.attributes.color; if (!C) continue; const cs = C.itemSize, ca = C.array, uv = new Float32Array(P.count * 2), own = .965 + .035 * rnd2(+name.slice(-2), 5), front = +name.slice(-2) >= 4 && +name.slice(-2) <= 9, most = C.normalized ? { Uint8Array: 255, Uint16Array: 65535 }[ca.constructor.name] || 1 : 1;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let best = 0, bd = 1e9; for (let k = 0; k < NS; k++) { const d = (line[k].x - x) ** 2 + (line[k].z - z) ** 2; if (d < bd) { bd = d; best = k; } }
      const a = line[best], side = (x - a.x) * a.nx + (z - a.z) * a.nz > 0 ? 1 : 0, sAt = S0 + best * DS, g0 = gumAt(side, sAt), h = clamp((y - g0) / Math.max(1, topAt(side, sAt) - g0), 0, 1.2), neck = 1 - sm(.02, .55, h), edge = sm(.7, 1, h), b = line[Math.min(NS - 1, best + 1)], c0 = line[Math.max(0, best - 1)], tl = Math.hypot(b.x - c0.x, b.z - c0.z) || 1;
      // where the relief lies on this tooth: along the arch, and up the wall and on across the biting edge
      uv[i * 2] = (sAt + ((x - a.x) * (b.x - c0.x) + (z - a.z) * (b.z - c0.z)) / tl) / 12; uv[i * 2 + 1] = (y - Math.abs((x - a.x) * a.nx + (z - a.z) * a.nz)) / 12;
      // the model paints a cold grey rim; here it becomes the thin, glassy, still warm edge of a real tooth. And no two teeth have quite the same white
      ca[i * cs] = Math.min(most, ca[i * cs] * own * (1 - .02 * neck + .07 * edge)); ca[i * cs + 1] = Math.min(most, ca[i * cs + 1] * own * (1 - .075 * neck + .015 * edge)); ca[i * cs + 2] *= own * own * (1 - .20 * neck - .09 * edge);
      // little light gets in between two teeth and down to where the tooth leaves the gum
      { let to = 9; for (const q of slits) to = Math.min(to, Math.abs(sAt - q)); const nook = Math.max((1 - sm(.05, 1.15, to)) * (1 - .55 * sm(.55, 1, h)), .8 * (1 - sm(-.02, .11, h))); ca[i * cs] *= 1 - .26 * nook; ca[i * cs + 1] *= 1 - .34 * nook; ca[i * cs + 2] *= 1 - .40 * nook; }
      // the front teeth are so thin near the tip that the light goes through: a cooler, slightly darker band, and above it the bright edge itself
      if (front) { const thin = sm(.60, .86, h) * (1 - sm(.93, 1.0, h)); ca[i * cs] *= 1 - .30 * thin; ca[i * cs + 1] *= 1 - .18 * thin; ca[i * cs + 2] *= 1 - .05 * thin; } }
    C.needsUpdate = true; tg.setAttribute('uv', new T.BufferAttribute(uv, 2)); } }

// ---- the fourteen teeth are drawn as three pieces: right back, front, left back. A phone is slow at starting a drawing and quick at going on with one, and each tooth is
// drawn up to three times in every picture (for you, for the mirror and for the shadow). Each tooth still owns its points: it looks at its stretch of the long list.
const ROWS = [[0, 3], [4, 9], [10, 13]].map(([a, b]) => { const own = []; for (let i = a; i <= b; i++) own.push(made['tooth_' + String(i).padStart(2, '0')]); const g = new T.BufferGeometry(), idx = []; let n = 0;
  for (const o of own) { const I = o.geometry.index.array; for (let k = 0; k < I.length; k++) idx.push(I[k] + n); n += o.geometry.attributes.position.count; } g.setIndex(idx);
  for (const name of Object.keys(own[0].geometry.attributes)) { const f = own[0].geometry.attributes[name], all = new f.array.constructor(n * f.itemSize); let at = 0; for (const o of own) { const q = o.geometry.attributes[name]; all.set(q.array, at); o.geometry.setAttribute(name, new T.BufferAttribute(all.subarray(at, at + q.array.length), q.itemSize, q.normalized)); at += q.array.length; } g.setAttribute(name, new T.BufferAttribute(all, f.itemSize, f.normalized)); }
  g.computeBoundingSphere(); const m = new T.Mesh(g, enamel); m.castShadow = m.receiveShadow = true; scene.add(m); for (const o of own) scene.remove(o); return m; });

// ---- sore gum is painted onto the gum itself: redder and a little swollen along the gum line, next to tartar that stayed on.
// For every point of the gum: where along the arch it is, which side, and how far below the gum line.
const gumGeo = made.gum.geometry, gPos = gumGeo.attributes.position, gCol = gumGeo.attributes.color, gNor = gumGeo.attributes.normal, gum0 = { pos: gPos.array.slice(), col: gCol.array.slice() }, gInfo = [];
{ const line = []; for (let k = 0; k < NS; k++) line.push(arch(S0 + k * DS));
  for (let i = 0; i < gPos.count; i++) { const x = gPos.getX(i), z = gPos.getZ(i); let best = 0, bd = 1e9; for (let k = 0; k < NS; k++) { const d = (line[k].x - x) ** 2 + (line[k].z - z) ** 2; if (d < bd) { bd = d; best = k; } }
    const a = line[best], side = (x - a.x) * a.nx + (z - a.z) * a.nz > 0 ? 1 : 0, sAt = S0 + best * DS; gInfo.push({ s: sAt, side, d: gumAt(side, sAt) - gPos.getY(i) });
    // gum is not one pink: a little darker right where it meets the tooth, paler on the firm band, redder in soft clouds further down
    if (!CAST) { const g = gInfo[i], o = i * gCol.itemSize, meets = 1 - sm(-.1, .8, g.d), cloud = noise2((g.s + 90) / 180, (g.d + 20 + side * 31) / 64, 23) * .6 + noise2((g.s + 90) / 180, (g.d + 20 + side * 31) / 64, 57) * .4 - .5, low = sm(3, 8, g.d); const full = gCol.normalized ? { Uint8Array: 255, Uint16Array: 65535 }[gCol.array.constructor.name] || 1 : 1; gum0.col[o] *= 1 - .10 * meets; gum0.col[o + 1] = Math.min(full, gum0.col[o + 1] * (1 - .26 * meets - .16 * cloud - .07 * low)); gum0.col[o + 2] = Math.min(full, gum0.col[o + 2] * (1 - .22 * meets - .13 * cloud - .05 * low)); } } if (!CAST) { gCol.array.set(gum0.col); gCol.needsUpdate = true; } }
// One patient has crowded front teeth. They are the same teeth and the same gum, with their points moved by the numbers in model/crooked.js (see build.py), and with
// a map of their own for the hand. So the phone has no second model to load.
let crowded = false; const bent = window.JAW_CROOKED && !CAST ? (() => {
  const C = window.JAW_CROOKED, teeth2 = C.move.map(m => { const geo = made['tooth_' + String(m.i).padStart(2, '0')].geometry, P = geo.attributes.position, was = { pos: P.array.slice(), nor: geo.attributes.normal.array.slice() }, a = arch(m.s), [yaw, step, tip, wider, slide, taller] = m.by, cy = Math.cos(yaw), sy = Math.sin(yaw), pos = new Float32Array(was.pos.length);
    for (let i = 0; i < pos.length; i += 3) { let y = was.pos[i + 1]; const dx = was.pos[i] - a.x, dz = was.pos[i + 2] - a.z, X0 = (dx * a.nz - dz * a.nx) * wider, Z0 = dx * a.nx + dz * a.nz; if (y > 4.5) y = 4.5 + (y - 4.5) * (1 + taller / 8);
      const X = X0 * cy + Z0 * sy + (y - 4.5) * tip + slide, Z = -X0 * sy + Z0 * cy + step; pos[i] = a.x + X * a.nz + Z * a.nx; pos[i + 1] = y; pos[i + 2] = a.z - X * a.nx + Z * a.nz; }
    return { geo, was, pos }; });
  const shift = s => C.move.reduce((n, m) => n + m.by[1] * Math.exp(-(((s - m.s - m.by[4]) / (.42 * m.w)) ** 2)), 0), gum = gum0.pos.slice();
  for (let i = 0; i < gInfo.length; i++) { const k = i * 3, a = arch(gInfo[i].s), x = gum0.pos[k], z = gum0.pos[k + 2], s = gInfo[i].s + (x - a.x) * a.nz - (z - a.z) * a.nx, d = .6 * shift(s) * sm(.8, 4.6, gum0.pos[k + 1]); gum[k] += a.nx * d; gum[k + 2] += a.nz * d; }
  return { teeth: teeth2, map: mapOf(C.sides), gum, straight: { map: MAP.slice(), gum: gum0.pos, nor: gNor.array.slice() } }; })() : null;
function setJaw(on) {
  if (!bent || on === crowded) return; crowded = on; const from = on ? bent : bent.straight; MAP[0] = from.map[0]; MAP[1] = from.map[1]; gum0.pos = from.gum;
  for (const t of bent.teeth) { const P = t.geo.attributes.position, N = t.geo.attributes.normal; P.array.set(on ? t.pos : t.was.pos); P.needsUpdate = true; if (on) t.geo.computeVertexNormals(); else N.array.set(t.was.nor); N.needsUpdate = true; t.geo.computeBoundingSphere(); }
  for (const m of ROWS) { m.geometry.attributes.position.needsUpdate = m.geometry.attributes.normal.needsUpdate = true; m.geometry.computeBoundingSphere(); }
  gPos.array.set(gum0.pos); if (on) gumGeo.computeVertexNormals(); else gNor.array.set(bent.straight.nor); gNor.needsUpdate = gPos.needsUpdate = true;
  for (let i = 0; i < gInfo.length; i++) gInfo[i].d = gumAt(gInfo[i].side, gInfo[i].s) - gum0.pos[i * 3 + 1];
  GAPS.splice(0, GAPS.length, ...gapsOf(on ? window.JAW_CROOKED.teeth : teeth)); }
function paintGum() {
  const pos = gPos.array, col = gCol.array, nor = gNor.array, cs = gCol.itemSize; pos.set(gum0.pos); col.set(gum0.col);
  const zones = sore.concat(red, nicked).filter(z => z.k > 0);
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

// ---- the mouth mirror. It sits behind the teeth you are working on and turns with you.
const R = 12, rig = new T.Group(), disc = new T.Group(); rig.add(disc); rig.visible = false; scene.add(rig);
const rt = new T.WebGLRenderTarget(768, 768, { samples: 4 }); rt.texture.encoding = T.sRGBEncoding;
const glassMat = new T.ShaderMaterial({ uniforms: { map: { value: rt.texture }, vp: { value: new T.Matrix4() }, fog: { value: 0 } },  // each point of the glass shows what the camera behind the mirror sees through that point
  vertexShader: 'uniform mat4 vp; varying vec4 vq; varying vec2 vl;\nvoid main() { vec4 w = modelMatrix * vec4(position, 1.0); vq = vp * w; vl = position.xy; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: 'uniform sampler2D map; uniform float fog; varying vec4 vq; varying vec2 vl;\nfloat h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }\nvoid main() { vec3 c = texture2D(map, vq.xy / vq.w * .5 + .5).rgb * vec3(1.1, 1.105, 1.1);\n  float spots = smoothstep(.5, .72, n(vl * .8) * .7 + n(vl * 2.6) * .3); c = mix(c, vec3(.72, .74, .82), clamp(fog * (.3 + .65 * spots), 0., .9));\n  gl_FragColor = vec4(c, 1.0);\n#include <encodings_fragment>\n}' });
{ const glass = new T.Mesh(new T.CircleGeometry(R, 72), glassMat); glass.position.z = .05; disc.add(glass); made.mirror_frame.material = steel.clone(); Object.assign(made.mirror_frame.material, { roughness: .2, envMapIntensity: 2.2 });
  { // the rim was turned on a lathe: fine rings that spread the light across it
    const P = made.mirror_frame.geometry.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = Math.min(13.4, Math.hypot(P.getX(i), P.getY(i))) / 3.2; uv[i * 2 + 1] = .5 + .5 * Math.sin(Math.atan2(P.getY(i), P.getX(i))); } made.mirror_frame.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
    Object.assign(made.mirror_frame.material, { bumpMap: relief(256, 64, (u, v) => .5 * noise2(u, .3, 64) + .3 * noise2(u, .7, 128) + .2 * noise2(u, v, 9)), bumpScale: .05 }); } disc.add(made.mirror_frame, made.mirror_handle); }  // the frame and handle come from the model file; the glass is drawn here
const M = V(), N = V(0, 0, 1), glassPlane = new T.Plane(), cut = new T.Vector4(), cutQ = new T.Vector4();

// ---- the three tools. The tip is the point you steer; the rest moves with it. Each has a shape for reaching over the teeth and one for the outside.
const tool = new T.Group(); tool.visible = false; scene.add(tool);
const KINDS = ['probe', 'scaler', 'polisher', 'spray'], shapes = {};
for (const kind of KINDS) for (const inner of [0, 1]) {
  const g = new T.Group(), z = inner ? -1 : 1, last = inner ? V(5, 15, 9) : V(3.6, 2.2, 9.5), dir = (inner ? V(65, 2, 25) : V(56, -3, 44)).sub(last).normalize();
  for (const name in made) if (name.startsWith('shank_' + kind + '_' + inner)) g.add(made[name]);
  // the handle leaves low and to the right, so it never covers what you work on. It is one shape, set onto every tool, with that tool's ring.
  const h = new T.Group(), hr = made.handle_ring.clone(); hr.material = ringMats[kind]; h.add(made.handle.clone(), hr); h.position.copy(last).addScaledVector(dir, 5); h.quaternion.setFromUnitVectors(V(0, 0, 1), dir); g.add(h);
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
  const m = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(0, TRAY + .04, 0); scene.add(m); }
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
function spout(from, to) { for (let n = 0; n < 4; n++) { const d = drops[dropNext], i = dropNext * 3; dropNext = (dropNext + 1) % DROPS; d.life = .5 + Math.random() * .2; d.hit = from.distanceTo(to) / 60; d.out.copy(from).sub(to).normalize();
  d.vel.copy(d.out).multiplyScalar(-60).add(dv.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(16)); dropAt[i] = from.x; dropAt[i + 1] = from.y; dropAt[i + 2] = from.z; } }
let rains = false;
function rain(dt) { let live = false; for (let k = 0; k < DROPS; k++) { const d = drops[k]; if (d.life <= 0) continue; live = true; const i = k * 3; d.life -= dt;
    if (d.hit > 0) { d.hit -= dt; if (d.hit <= 0) d.vel.copy(d.out).multiplyScalar(2 + Math.random() * 7).add(dv.set(Math.random() - .5, Math.random() * .5, Math.random() - .5).multiplyScalar(11)); } else d.vel.y -= 75 * dt;
    dropAt[i] += d.vel.x * dt; dropAt[i + 1] += d.vel.y * dt; dropAt[i + 2] += d.vel.z * dt; if (d.life <= 0) dropAt[i + 1] = 9999; }
  rains = live; if (live) dropGeo.attributes.position.needsUpdate = true; }
const ringMat = new T.MeshBasicMaterial({ color: 0x12302f, transparent: true, opacity: 0, depthTest: false });
const ring = new T.Mesh(new T.TorusGeometry(1, .16, 8, 40), ringMat); ring.renderOrder = 5; scene.add(ring);

// ---- the tartar, in its real colour. Most of it you can see. Some sits at the gum edge and stays hidden until the probe finds it.
const lumpGeo = (() => { const g = new T.IcosahedronGeometry(1, 3), p = g.attributes.position;  // a rough crust, flat on the side that lies on the tooth
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .15 * Math.sin(x * 4.1 + y * 2.3) * Math.cos(z * 3.7 + x * 1.9) + .09 * Math.sin(x * 9.3 - y * 7.1 + z * 5.2) + .05 * Math.cos(y * 13.7 + x * 11.9); p.setXYZ(i, x * k, y * k, (z < 0 ? z * .35 : z) * k); } g.computeVertexNormals(); return g; })();
// which way the surface faces at a spot, so a piece of tartar can lie flat on it
const facing = (() => { const a = V(), b = V(), m = new T.Matrix4(), x = V(), y = V();
  return (side, s, yy, out) => { const p = onSurface(side, s, yy, 0), n = a.copy(onSurface(side, s + .5, yy, 0)).sub(p).cross(b.copy(onSurface(side, s, yy + .4, 0)).sub(p)).normalize(), ar = arch(s), o = side ? 1 : -1;
    if (n.x * ar.nx * o + n.z * ar.nz * o < 0) n.negate(); if (n.x * ar.nx * o + n.z * ar.nz * o < .35) n.set(ar.nx * o, .2, ar.nz * o).normalize();
    x.crossVectors(UP, n).normalize(); y.crossVectors(n, x); return out.setFromRotationMatrix(m.makeBasis(x, y, n)); }; })();
function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// Every mouth has a weak spot, and you can see it in where the tartar sits: behind the lower front teeth, between the teeth, or on the back teeth.
// After a visit you send the patient home with one piece of advice. It works in the spot it points at, so it only helps much if it fits this mouth.
// Every patient also listens in their own way: one does what you say, one does half, one forgets. Told the same thing a second time, each does one step better.
// The patient comes three times. That is the whole patient file: weak spot, how they listen, and how well they now clean each of the three spots.
const LEANS = ['front', 'gaps', 'back'], MIX = { front: [.8, 1.4, .75, .75, .75, .75], gaps: [1.2, .7, 1, 1, 1, 1], back: [.7, .5, 1.3, 1.3, 1.3, 1.3] };
const gapsOf = row => row.map((t, i, all) => i ? (all[i - 1].s + all[i - 1].w / 2 + t.s - t.w / 2) / 2 : null).filter(g => g !== null), GAPS = gapsOf(teeth);
const nearGap = s => GAPS.some(g => Math.abs(g - s) < 1.6);
// The waiting room: eight patients, each written to teach one thing. What the patient says is all the player is told; the mouth shows the rest.
// weak: where this mouth collects tartar. listens: 2 does what you say, 1 does half, 0 forgets. load: how much tartar, against the first patient.
// trait: the one rule this patient changes. tender: a touch of the gum costs double. stain: tea, so more to polish. hidden: half of it sits under the gum.
// crowd: the lower front teeth overlap, and tartar sits in the narrow places between them.
// mask: the gum never shows red, so only what the patient says tells you to check. late: the gum is already sore next to the biggest lumps.
// The wording and the choice of cases are a draft for a dentist or hygienist to correct.
const CASES = [
  { who: 'Anna Keller', chart: 'Tartar behind the lower front teeth.', found: [5, 6, 7, 8], age: 34, at: '08:00', about: 'Teaches at a primary school. The last cleaning was before the second child.', says: 'It has been a while since my last cleaning.', last: 'two years ago', weak: 'front', listens: 2, load: 1 },
  { who: 'Jonas Frei', chart: 'The gum bled when it was checked. Nobody wrote down where.', age: 27, at: '08:45', about: 'Cooks in a restaurant kitchen and gets home after midnight.', says: 'My gum bleeds when I brush.', last: 'a year ago', ask: 'What do you see in this mouth?', weak: 'gaps', listens: 1, load: 1.15 },
  { who: 'Marta Lang', chart: 'The front teeth stand crowded.', age: 46, at: '09:30', about: 'Runs a bakery and is up at four every morning.', says: 'I never have much time for brushing.', last: 'three years ago', ask: 'Where would a quick brush miss?', weak: 'gaps', listens: 0, load: 1.3, trait: 'crowd' },
  { who: 'Paul Meier', chart: 'Tender gum. Asked for a break twice.', age: 61, at: '10:15', about: 'Drives a bus. Does not like sitting in this chair.', says: 'My gums are tender. Please be careful.', last: 'a year ago', ask: 'How gently can you work?', weak: 'gaps', listens: 1, load: 1.3, trait: 'tender' },
  { who: 'Lea Huber', chart: 'Dark stains from tea on most teeth.', age: 52, at: '11:00', about: 'Translates at home, with a pot of tea next to the keyboard.', says: 'I drink tea all day.', last: 'eighteen months ago', ask: 'What will that have done to the teeth?', weak: 'back', listens: 2, load: 1.3, trait: 'stain' },
  { who: 'Erik Vogt', chart: 'Nothing found.', age: 39, at: '13:30', about: 'Runs marathons. Came because the reminder card said so.', says: 'Nothing bothers me. I am only here for a check.', last: 'a year ago', ask: 'Is that the whole story?', weak: 'front', listens: 1, load: 1.3, trait: 'hidden' },
  { who: 'Rosa Baum', chart: 'Smokes. The gum is pale and did not bleed.', age: 58, at: '14:15', about: 'Has smoked a pack a day for thirty years.', says: 'I smoke, and my gum never bleeds.', last: 'four years ago', ask: 'Is that good news?', weak: 'gaps', listens: 1, load: 1.3, trait: 'mask' },
  { who: 'Karl Stein', chart: 'No chart. The old practice has closed.', age: 70, at: '15:00', about: 'A retired carpenter who looks after a garden and two grandchildren.', says: 'I have not seen a dentist in ten years.', last: 'ten years ago', ask: 'Where do you begin?', weak: 'back', listens: 1, load: 1.5, trait: 'late' },
];
// ---- practice: short rounds on one skill, without a clock, and one patient a day.
// A round puts a few pieces where one skill is needed, and only the tool for it. It is over when they are all found, or all off. With at most one touch
// of the gum the next round asks for more: more teeth, and then the thing that makes this skill hard on a real patient. A level is never lost again.
const DRILLS = {
  101: { name: 'Sore gum', about: 'What hides under the red?', tool: 'probe', deep: true, steps: [{ at: [0], n: 4, ask: 'What hides under the red?' }, { at: [0, 2], n: 4, ask: 'Two groups of teeth this time.' }, { at: [0, 2, 4], n: 3, trait: 'mask', ask: 'Nothing is red here. Where is it?' }],
    grow: ['', 'The next round has two groups of teeth.', 'In the next round the gum shows no red at all, as with some people who smoke.', 'That was the hardest kind: you found it without any red to lead you.'],
    tip: 'Let the probe rest on the edge of the gum and run along it. Pressing is what hurts.' },
  102: { name: 'In the mirror', about: 'Up is down in there. Can your hand follow?', tool: 'scaler', steps: [{ at: [1], n: 4, ask: 'You only see them in the mirror.' }, { at: [1, 3], n: 4, ask: 'Two groups of teeth this time.' }, { at: [1, 3, 5], n: 4, ask: 'All the way round this time.' }],
    grow: ['', 'The next round goes on behind the back teeth.', 'The next round goes all the way round.', 'All the way round in the mirror. This is the skill the game is named after.'],
    tip: 'In the mirror up and down trade places. One small move first shows you which way the tool goes.' },
  103: { name: 'Between the teeth', about: 'The place a brush never gets to.', tool: 'scaler', wish: 'gap', steps: [{ at: [0], n: 4, ask: 'They sit in the gaps.' }, { at: [0, 2], n: 4, ask: 'Two groups of teeth this time.' }, { at: [0, 2, 4], n: 4, trait: 'crowd', ask: 'These front teeth overlap.' }],
    grow: ['', 'The next round has two groups of teeth.', 'In the next round the front teeth overlap.', 'Even between crooked teeth you got every piece.'],
    tip: 'Set the scaler just under the piece and pull up, away from the gum. Pushing down is what hurts.' } };
const LEVELS = ['Started', 'Getting the feel', 'Steady', 'Sure hand'];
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
const zoneOf = (pl, s) => nearGap(s) ? 'gaps' : pl === PLACES[1] ? 'front' : PLACES.indexOf(pl) >= 2 ? 'back' : null;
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
function grow(c, f) { if (c.mesh.geometry !== lumpGeo) c.mesh.geometry.dispose(); c.mesh.geometry = plaque.shape(grownAs(c, f || 1)); }
function film(c, f) { if (c.stain.geometry !== lumpGeo) c.stain.geometry.dispose(); c.stain.geometry = plaque.film(grownAs(c, f)); c.filmAt = f; }   // made only once a piece has come off
function unlay() { for (const c of chips) for (const m of [c.mesh, c.stain]) { scene.remove(m); if (m.geometry !== lumpGeo) m.geometry.dispose(); } }
const wide = c => Math.max(1, FORMS[c.form === 'ledge' && c.layers < 2 ? 'thin' : c.form || ''][0] / 1.22), matOf = c => c.layers > 1 ? dyeDeep : dye;
function putChip(pl, s, y, rr, deep, form) {
  const m = add(lumpGeo, form === 'ledge' ? dyeDeep : dye), quat = facing(pl.side, s, y, new T.Quaternion()), turn = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), (s * 7.3 + y * 3.1) % 6.28); quat.multiply(turn);  // every piece lies flat on its tooth, turned its own way
  m.castShadow = false; m.quaternion.copy(quat); m.visible = !deep; const home = onSurface(pl.side, s, y, .05); m.position.copy(home);
  const st = add(lumpGeo, stainMat); st.castShadow = false; st.quaternion.copy(quat); st.visible = false; st.position.copy(home);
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
  return n >= u.n * .88 && n <= u.n * 1.12 && Math.min(...by) >= 1 && hid >= Math.max(1, u.hid * .6) && hid <= u.hid * 1.5 + 1 && z[weak] >= u.z * .85; }
function layChips(patient, visit) {
  const l = luckOf(patient); drill = DRILLS[patient] || null; task = drill ? drill.steps[Math.min(2, skillOf(patient).lv)] : null;
  if (drill || visit > 1 || !(lucks[patient] < 0)) return layMouth(patient, visit, l);
  { layMouth(patient, 1, 0); USUAL[patient] = { n: chips.length, hid: chips.filter(c => c.state === 0).length, z: spread()[weak] }; }
  for (let k = 0; k < 24; k++) { layMouth(patient, 1, l + k); if (fairMouth(patient)) { lucks[patient] = l + k; return keepLuck(); } }
  lucks[patient] = 0; keepLuck(); layMouth(patient, 1, 0);
}
function layMouth(patient, visit, luck) {
  unlay(); crumbs.concat(washed).forEach(k => scene.remove(k.mesh)); setJaw(has('crowd'));
  flying = []; chips = []; crumbs = []; washed = []; sore = []; for (const z of nicked) if (z.bead) scene.remove(z.bead); nicked = []; const rnd = dice(patient * 7919 + (visit - 1) * 31 + luck * 6007), back = visit > 1 && last;
  const load = caseOf(patient) ? caseOf(patient).load : 1 + TUNE.worse * 3;  // each new patient has a worse mouth, up to the fourth
  weak = leanOf(patient); listens = listenOf(patient); const extra = Math.round(TUNE.weak * load * TUNE.less), heard = { gaps: 0, front: 0, back: 0 };
  const lessonMouth = patient === 1 && visit === 1 && !luck;
  const grown = PLACES.map(() => 0);   // what grows back anywhere, however well they clean: a few pieces, shared out over the places. So some places can still be clean when they come back
  if (back && !task) { const order = PLACES.map((pl, i) => [rnd(), i]).sort((a, b) => a[0] - b[0]); for (let i = Math.round(PLACES.reduce((n, pl) => n + pl.count, 0) * load * TUNE.less * TUNE.back) - 1; i >= 0; i--) grown[order[i % 6][1]]++; }
  for (const pl of PLACES) { const big = pl.span / 28.6, taken = [], at = PLACES.indexOf(pl); if (task && !task.at.includes(at)) continue; const gapsHere = GAPS.filter(g => g > pl.lo + 2 && g < pl.hi - 2), wishes = [];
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
      const share = weak === 'front' ? (at === 1 ? extra : 0) : weak === 'back' ? (at >= 2 ? Math.floor(extra / 4) + (at - 2 < extra % 4 ? 1 : 0) : 0) : Math.floor(extra / 6) + (at < extra % 6 ? 1 : 0);
      for (let i = share; i > 0; i--) wishes.push(weak === 'gaps' ? 'gap' : 'mid');
    } else for (let i = Math.max(1, Math.round(pl.count * load * TUNE.less * MIX[weak][at]) + (rnd() < .35 ? 1 : 0) - (rnd() < .25 ? 1 : 0)); i > 0; i--) wishes.push(rnd() < (weak === 'gaps' ? .85 : .1) ? 'gap' : weak === 'front' && at === 1 ? 'mid' : 'any');
    if (lessonMouth && at === 0) wishes.splice(0, 9, 'mid', 'any', 'any');   // the lesson needs three here: one to learn on, one to do alone, and one that hides
    if (has('crowd') && at < 2 && !task) wishes.unshift(...(!back ? ['gap', 'gap'] : care.gaps ? [] : ['gap']));   // where teeth overlap the brush does not get in, until they clean between them
    let tries = 0; const plan = [];
    for (const wish of wishes) for (let ok = false; !ok && tries < 900; tries++) {
      const atGap = wish === 'gap' && gapsHere.length > 0, s = atGap ? gapsHere[Math.floor(rnd() * gapsHere.length)] + (rnd() < .5 ? -1 : 1) * (.7 + rnd() * .8) : pl.lo + 1 + rnd() * (pl.hi - pl.lo - 2);
      if (!atGap && nearGap(s) && (wish === 'mid' || rnd() < .7)) continue;
      const g = gumAt(pl.side, s), room = topAt(pl.side, s) - g, rr = Math.min((.95 + rnd() * .3) * big, room / 2.4), deep = task ? !!drill.deep : lessonMouth && at === 0 ? plan.length === 2 : rnd() < (!back && (has('hidden') || has('mask')) ? .5 : back && has('mask') ? .4 : TUNE.deep), up = deep ? 0 : rnd() < .35 ? 1.5 + rnd() * 2.5 : 0;
      const low = g + rr * (deep ? .6 : .8), y = Math.max(low, Math.min(g + room - 1.6 * rr, low + up)); if (rr < .55 * big) continue; if (taken.some(t => Math.abs(t[0] - s) < (atGap ? 1.7 : 2.1) * big && Math.abs(t[1] - y) < 2 * big)) continue;
      ok = true;
      // where they now clean well only every sixth new piece grows, where they clean on some days every second one. Counted, not rolled.
      const zone = zoneOf(pl, s); if (back && zone && care[zone]) { heard[zone]++; if (heard[zone] % (care[zone] === 2 ? TUNE.keep : 2)) continue; }
      const heavy = at >= 1, form = deep ? '' : atGap ? 'wedge' : heavy && up === 0 && rnd() < (has('late') ? .55 : load > 1.1 ? .36 : .18) ? 'ledge' : '';
      taken.push([s, y]); plan.push({ s, y, rr, deep, form, low, high: y > low + .01 }); }
    // plaque grows along the gum, so what sits high on a tooth slides down to it, to the nearest free spot on the same kind of tooth. It never lands on another piece: then you would scrape and see nothing come off.
    const there = back ? chips.filter(c => c.pl === pl).map(c => [c.s, c.y]) : [], free = (me, s, y) => !plan.some(o => o !== me && Math.abs(o.s - s) < 1.9 * big && Math.abs(o.y - y) < 2 * big) && !there.some(t => Math.abs(t[0] - s) < 1.9 * big && Math.abs(t[1] - y) < 2 * big);
    for (const c of plan) if (c.high) for (let k = 0; k < 29; k++) { const s = c.s + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .35; if (s < pl.lo + 1 || s > pl.hi - 1 || (k && !c.form && nearGap(s)) || (k && c.form) || zoneOf(pl, s) !== zoneOf(pl, c.s)) continue;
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
    if (patient === 2 && visit === 1 && !quiet.size) { const pl = PLACES.slice(2).concat(PLACES.slice(0, 2)).find(pl => chips.some(c => c.pl === pl && c.state === 0)); if (pl) quiet.add(pl); } }   // the first form a player ever reads always points somewhere
  red = chips.filter(c => c.state === 0 && !quiet.has(c.pl)).map(c => ({ pl: c.pl, a: c.s - c.r - .5, b: c.s + c.r + .5, k: 1, c })); paintGum();
}
const WHERE = ['at the front, on the lip side', 'behind my lower front teeth', 'at the back left, on the cheek side', 'at the back left, on the tongue side', 'at the back right, on the cheek side', 'at the back right, on the tongue side'];
const FEEL = ['My gum bleeds when I brush', 'My gum feels tender'];
const formLines = () => has('mask') ? [] : [...quiet].map((pl, i) => FEEL[(patient + i) % FEEL.length] + ' ' + WHERE[PLACES.indexOf(pl)] + '.');
const redHere = pl => red.some(z => z.pl === pl && z.c.state === 0);   // is there red gum in this place with something still hiding under it?

// ---- cameras: yours, and the one that draws what the mirror shows
const cam = new T.PerspectiveCamera(20, 1, 5, 4000), vcam = new T.PerspectiveCamera(10, 1, 5, 2000);
const cur = { pos: V(), tgt: V() }, from = { pos: V(), tgt: V() }, goal = { pos: V(), tgt: V(), M: V(), yaw: 0, upp: .05 };
let tk = 1, sc = 0, upp = .05, spin = 0, spinV = 0, lean = LEAN0, introFar = 1, introUp = -.1;  // spin and lean: how you have turned the whole-mouth view
// ---- how things move. Nothing starts or stops with a jolt, and nothing blinks on or off: the camera swings in a low arc, a tool comes into the hand from where
// the hand is, the model turns once like a turntable when you go to the next patient. Somebody who asked their phone for less motion gets none of the turning.
const CALMER = matchMedia('(prefers-reduced-motion: reduce)'), smooth5 = t => t * t * t * (t * (6 * t - 15) + 10);
let glassIn = 0, rigYaw = 0, toolT = 1, toolWas = '', depthNow = null; const rigHome = new T.Vector3(), toolFrom = new T.Vector3(), handAt = new T.Vector3(), handDir = new T.Vector3(1, 0, 0), discTo = new T.Quaternion(); let rigSize = 1;   // the mirror and the tool are carried in and out: nothing appears or is gone from one picture to the next
// The hand. A tool is picked up from the place on the tray where it lies and put back there: inHand is 0 on the tray and 1 at the tooth, held says which tool the hand carries.
// The handle hangs on springs, so it lags a little and settles; it dips while you press, and it gives when a piece of tartar breaks off under your pull.
let held = 'scaler', swayVS = 0, swayVY = 0, bear = 0, strain = 0, strainV = 0; const HALF = TUNE.swap / 2, handTo = new T.Quaternion();
function carry(inner) { const k = smooth5(inHand), lie = rest[held]; if (k >= 1 || !lie) return; const arc = Math.sin(Math.PI * Math.pow(k, inner ? 1.7 : 1.2)), bow = Math.sin(Math.PI * k);
  handTo.copy(tool.quaternion); tool.quaternion.copy(lie.quaternion).slerp(handTo, k); tool.position.lerpVectors(lie.position, tool.position, k); tool.position.y += arc * (inner ? 32 : 12); tool.position.addScaledVector(handDir, bow * (inner ? 8 : 26)); }
function showHeld(inner) { for (const n in shapes) shapes[n].visible = n === held + (inner ? 1 : 0); }
let tkFor = .85, inHand = 0, handYaw = 0, handIn = false, trayT = 9, spinAt = 0, scV = 0, swayS = 0, swayY = 0, lastS = 0, lastY = 0;
const ease = t => t * t * (3 - 2 * t), TAN = Math.tan(cam.fov * Math.PI / 360);
function overPose(out) {  // the whole mouth; drag to turn it
  const c = Math.cos(lean), e = V(Math.sin(spin) * c, Math.sin(lean), Math.cos(spin) * c), upD = UP.clone().addScaledVector(e, -e.y).normalize(), d = Math.max(82 / (2 * TAN * cam.aspect), 56 / TAN) * (intro || ended ? introFar : 1.04);
  // when the visit is over the model moves up, to make room for the result
  out.tgt.set(0, 0, 14).addScaledVector(upD, (intro || ended ? introUp : .0) * 2 * d * TAN); out.pos.copy(out.tgt).addScaledVector(e, d);
}
function poseFor(pl, s, out) {  // leaned in on one place, looking at the point s along the arch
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
const RATIO = [1.5, 1.75, 2]; let slim = 1, crisp = false, still = 0;   // slim: how much smaller still, on a phone for which level 0 is too much. crisp: the picture on the screen is the sharp one
let Q = 2; try { localStorage.removeItem('mirrorhand.q'); const v = localStorage.getItem('mirrorhand.level'); if (v === '0' || v === '1') Q = +v; } catch (e) {}
const sharpness = on => { const want = Math.min(window.devicePixelRatio || 1, on ? 2 : RATIO[Q] * slim); crisp = on; if (Math.abs(r.getPixelRatio() - want) > .01) { r.setPixelRatio(want); } };
const GLOSS = [...new Set([enamel, gumMat, bodyMat, tongueMat, enamelUp, gumUp, bodyUp])].filter(m => m.isMeshPhysicalMaterial).map(m => ({ m, cc: m.clearcoat, sh: m.sheen, teeth: m === enamel || m === enamelUp }));
function quality(q) { Q = q; still = 0; sharpness(false); fit();
  r.shadowMap.enabled = sun.castShadow = q > 0; const size = q === 2 ? 1024 : 512; if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  for (const g of GLOSS) { g.m.clearcoat = q === 2 || (q === 1 && g.teeth) ? g.cc : 0; g.m.sheen = q === 2 ? g.sh : 0; }
  rt.setSize([512, 640, 768][q], [512, 640, 768][q]); scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
new ResizeObserver(fit).observe(stage); fit();
const tmp = V(), tmp2 = V();
// Is anything on this picture different from the last one? While you lean in and only look, nothing is, so the phone draws one sharp picture and then rests.
let seenAs = '';
function looksLike() { let n = 0; for (const c of chips) n = (n * 31 + c.state * 7 + c.layers * 3 + (c.hooked ? 1 : 0) + (c.pop < 1 ? Math.round(c.pop * 999) : 0) + (c.shake > 0 ? Math.round(c.shake * 999) : 0)) % 1000000007;
  const a = tool.position, b = cam.position, c = cam.quaternion; return [b.x, b.y, b.z, c.x, c.y, c.z, c.w, a.x, a.y, a.z, tool.rotation.x, tool.rotation.y, tool.rotation.z, rig.rotation.y, rig.position.x, rig.position.z, rig.scale.x, fog, upShow].map(v => Math.round(v * 1000)).join() + kind + tool.visible + n + '/' + crumbs.length + '/' + gCol.version + '/' + Q; }
const busy = () => view === 'desk' ? tk < 1 : view !== 'place' || intro || ended || tk < 1 || trayT < 3 || swap > 0 || inHand < 1 || toolT < 1 || glassIn > 0 && glassIn < 1 || flying.length || washed.length || glints.length || ringLife > 0 || rains || pid !== null && kind === 'spray' || nicked.some(z => z.bead && (z.wash || z.grow < 1));
function show() {   // true if something was drawn
  if (busy()) still = 0; else { const now = looksLike(); still = now === seenAs ? still + 1 : 0; seenAs = now; }
  if (still > 12) return false;
  const on = still === 12; if (on !== crisp) sharpness(on);   // once nothing moves, one sharp picture is drawn and stays
  draw(); return true;
}
function draw() {
  if (rig.visible) {
    N.set(0, 0, 1).applyQuaternion(disc.quaternion).applyAxisAngle(UP, rig.rotation.y); M.copy(rig.position); glassPlane.set(N, -N.dot(M) - .3);
    vcam.position.copy(cam.position).addScaledVector(N, -2 * tmp.copy(cam.position).sub(M).dot(N)); vcam.lookAt(M); vcam.fov = 2 * Math.asin(Math.min(.99, R * rig.scale.x / vcam.position.distanceTo(M))) * 180 / Math.PI * 1.03; vcam.updateProjectionMatrix();
    vcam.updateMatrixWorld(); vcam.matrixWorldInverse.copy(vcam.matrixWorld).invert();
    // the camera behind the mirror must not see what lies between it and the glass, so its picture starts exactly at the glass (Lengyel's oblique near plane)
    glassPlane.applyMatrix4(vcam.matrixWorldInverse); cut.set(glassPlane.normal.x, glassPlane.normal.y, glassPlane.normal.z, glassPlane.constant); { const e = vcam.projectionMatrix.elements; cutQ.set((Math.sign(cut.x) + e[8]) / e[0], (Math.sign(cut.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cut.multiplyScalar(2 / cut.dot(cutQ)); e[2] = cut.x; e[6] = cut.y; e[10] = cut.z + 1; e[14] = cut.w; }
    glassMat.uniforms.vp.value.multiplyMatrices(vcam.projectionMatrix, vcam.matrixWorldInverse);
    glassMat.uniforms.fog.value = fog; rig.visible = false; floor.visible = false; ring.quaternion.copy(vcam.quaternion); r.setClearColor(GLASS); r.shadowMap.needsUpdate = !sun.shadow.map; r.setRenderTarget(rt); if (ROOM) { ROOM.fit(rt.width, rt.height, vcam, true); r.clear(); room.visible = r.autoClear = false; r.render(ROOM.scene, ROOM.eye); } r.render(scene, vcam); room.visible = r.autoClear = true;
    r.setRenderTarget(null); rig.visible = true; floor.visible = !ROOM; r.setClearColor(GROUND); ring.visible = false;
  } else ring.quaternion.copy(cam.quaternion);
  // while you look at the whole mouth, the patient sits behind the table: first the wall, then the patient, and the table and the teeth over them
  if (ROOM) { ROOM.fit(stage.clientWidth, stage.clientHeight, cam); r.clear(); room.visible = r.autoClear = false; r.render(ROOM.scene, ROOM.eye); r.shadowMap.needsUpdate = true; r.render(scene, cam); room.visible = r.autoClear = true; } else { r.shadowMap.needsUpdate = true; r.render(scene, cam); }
  ring.visible = true;
}

// ---- small sounds and a buzz in the hand
let ac = null;
function wake() { try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); else if (ac.state === 'suspended') ac.resume(); } catch (e) { ac = null; } }
function scrape() { if (!ac) return; const n = ac.sampleRate * .07 | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); src.buffer = b; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 1.2; g.gain.value = .5; src.connect(f); f.connect(g); g.connect(ac.destination); src.start(); }
function tone(a, b, len, vol) { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + len); }
let hiss = null;
function hissOn() { if (!ac || hiss) return; const n = ac.sampleRate, b = ac.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); src.buffer = b; src.loop = true; f.type = 'highpass'; f.frequency.value = 3500; g.gain.value = .06; src.connect(f); f.connect(g); g.connect(ac.destination); src.start(); hiss = src; }
function hissOff() { if (hiss) { try { hiss.stop(); } catch (e) {} hiss = null; } }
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
  kept[patient] = { v: visit, l: luckOf(patient), c: chips.map(c => [c.state, c.layers, two(c.s)]), k: crumbs.map(k => [at(k.pl), two(k.s), two(k.y), two(k.r)]), z: nicked.filter(z => z.k > 0).map(z => [at(z.pl), two(z.s), two(z.a), two(z.b), two(z.k)]), g: nicks, e: extra, t: tLeft, w: swaps, pk: picks, ft: fits,
    seen: [...seen].map(at), ch: PLACES.map(pl => [pl.checked, pl.said, pl.swept]), kind, place: place ? at(place) : -1, s: two(tip.s), taught, have: [...lesson.have], red: lesson.red, done: ended, up: outOfTime }; writeKept(); }
function restore(k) {   // the mouth is laid out again the way it always is for this visit, and then everything that had happened to it is done again
  if (k.c.length !== chips.length || k.c.some((q, i) => Math.abs(q[2] - chips[i].s) > .02)) return dropKept(patient);   // a newer version of the game lays this mouth out differently: then the visit starts at its beginning
  chips.forEach((c, i) => { c.state = k.c[i][0]; if (c.layers !== k.c[i][1]) { c.layers = k.c[i][1]; grow(c); } c.mesh.material = matOf(c); c.mesh.visible = c.state === 1; if (c.state === 2) film(c, 1); c.stain.visible = c.state === 2; });
  for (const q of k.k) bit(PLACES[q[0]], q[1], q[2], q[3]); for (const q of k.z) nicked.push({ pl: PLACES[q[0]], s: q[1], a: q[2], b: q[3], k: q[4], grow: 0, bead: null });
  nicks = k.g; extra = k.e; tLeft = k.t; swaps = k.w; picks = k.pk || 0; fits = k.ft || 0; taught = k.taught; lesson.have = new Set(k.have); lesson.red = k.red; seen.clear(); k.seen.forEach(i => seen.add(PLACES[i])); PLACES.forEach((pl, i) => { [pl.checked, pl.said, pl.swept] = k.ch[i]; }); kind = k.kind;
  for (const z of red) { if (z.c.state >= 2) z.k = 0; else if (k.red || k.taught) z.k = 1; } paintGum(); if (!guided) lessonOver(); say('clock', clockText(tLeft)); hud(); }
// a crumb of tartar that stays behind until you rinse
function bit(pl, s, y, rr) { const a = arch(s), m = add(lumpGeo, grit); m.castShadow = false; m.scale.set(.34 * rr, .28 * rr, .16 * rr); m.rotation.y = Math.atan2(a.nx, a.nz); m.position.copy(onSurface(pl.side, s, y, .08)); crumbs.push({ pl, s, y, r: rr, mesh: m }); }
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
const bookedFor = () => drill ? 3600 : Math.round((120 + 5 * chips.reduce((n, c) => n + (c.layers > 1 ? 1.5 : 1), 0)) * (learning() ? 1.6 : 1) / 15) * 15;   // two minutes to go round the six places and change tools, and five seconds a piece. My own guess at a fair time; to be tuned with real thumbs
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
const across = pl => PLACES.find(q => q !== pl && q.lo === pl.lo && q.side !== pl.side), beside = (pl, dir) => nextTo(pl, dir) || across(pl), mayGo = () => view === 'place' && !ended && !(inLesson() && !lesson.out);
// when this place is clean: which way is the nearest one that is not? 'L', 'R', 'O' (over the teeth) or '' when the whole mouth is clean. With a choice it goes on round the mouth
function wayOn() { if (!mayGo() || !cleanAt(place)) return ''; const f = place.side ? 1 : -1, o = across(place), been = new Set([place]); let lot = [[f, beside(place, f)], [-f, beside(place, -f)], [0, o]].map(([d, q]) => [q === o ? 0 : d, q]);
  while (lot.length) { const hit = lot.find(([, q]) => !cleanAt(q)); if (hit) return hit[0] ? hit[0] > 0 ? 'R' : 'L' : 'O'; for (const [, q] of lot) been.add(q); lot = lot.flatMap(([d, q]) => [beside(q, f), beside(q, -f), across(q)].map(n => [d, n])).filter(([, n]) => !been.has(n)); } return ''; }
function goOver(s) { const q = place && across(place); if (!q || !mayGo()) return false; crossed = true; past = 0; did.over = true; enter(q, 0, s === undefined ? tip.s : s); swing(.62); tone(520, 640, .07, .07); return true; }
function goAlong(dir) { const q = nextTo(place, dir); if (!q) return goOver(dir > 0 ? place.hi : place.lo); enter(q, dir); swing(.7); tone(520, 640, .07, .07); return true; }
// when a group of teeth is clean, a light runs once across the picture with a soft chime, so you know you can stop here
function gleam() { const g = $('gleam'); g.classList.remove('on'); void g.offsetWidth; g.classList.add('on'); tone(660, 990, .22, .12); }
const toolHasWork = () => { const mine = here(); return kind === 'scaler' ? mine.some(c => c.state === 1) : kind === 'polisher' ? mine.some(c => c.state === 2) : kind === 'spray' ? crumbs.some(k => k.pl === place) : mine.some(c => c.state === 0); };
// Which tool has work here that the one in your hand does not? 'back' when the place is clean.
const redNow = () => red.some(z => z.pl === place && z.c.state === 0 && (z.k > .5 || z.rise)), felt = pl => has('mask') ? !pl.said : quiet.has(pl) && chips.some(c => c.pl === pl && c.state === 0);   // felt: the gum looks fine, but the patient's form names this place. A smoker's gum never turns red, so there every place counts until it has been checked, whether something hides in it or not
const workHere = () => { const mine = here(); return { scaler: mine.some(c => c.state === 1), polisher: mine.some(c => c.state === 2), spray: crumbs.some(k => k.pl === place), probe: redNow() || felt(place) }; };
const ASKS = { scaler: 'Hard tartar sits on the tooth. What gets it off?', spray: 'Loose bits are left behind. What clears them away?', polisher: 'The tartar is off, but a stain is left. What rubs it away?' };
function situation() {   // the gum comes first: you check it before you clean
  if (!guided || drill || ended || intro || view !== 'place' || !place || swap > 0) return null; const work = workHere(); if (work.probe) return kind === 'probe' ? null : ['probe', redNow() ? 'The gum is red here. What is hiding under it?' : has('mask') ? 'A smoker\u2019s gum stays pale, whatever is under it. How could you check?' : 'It looks fine, but the patient feels something here. What could tell you more?'];
  if (work[kind]) return null; const k = ['scaler', 'spray', 'polisher'].find(k => work[k]); return k ? [k, ASKS[k]] : null; }
// was there anything to do for the tool you just picked up? Checking gum you have not checked yet is never wrong.
const fitted = k => k === 'probe' ? workHere().probe || !place.said : workHere()[k] || k === 'spray' && (place.side === 0 && fog > .2 || nicked.some(z => z.pl === place && z.bead && !z.wash));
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
    : visit > 1 ? (lastTold ? 'The patient says: "' + SAID[hist[visit - 2].did] + '" ' : '') + (sore.length ? 'Why might the gum be sore in places?' : 'Does the mouth agree?')
    : caseOf(patient) && caseOf(patient).ask ? '\u201c' + caseOf(patient).says + '\u201d ' + caseOf(patient).ask
    : patient > 1 ? 'A new patient. What do you see in this mouth?' : '';
  say('hint', t);
  const want = view !== 'place' || ended ? '' : guided && les && lesson.fresh ? lesson.fresh : now < wrongUntil ? wrongWant : cleanAt(place) ? (wayOn() ? '' : 'back') : guided && lit ? sit ? sit[0] : needTool() : '';
  for (const b of document.querySelectorAll('#tools [data-tool]')) { b.classList.toggle('want', b.dataset.tool === want); }
  $('back').classList.toggle('want', want === 'back');
  // during the first visit a faint ring shows each move for your thumb until you have made it once. In the mirror its up and down are swapped.
  if (first && view === 'place' && !ended) { const mine = here();
    show = kind === 'scaler' && !did.scrape && mine.some(c => c.state === 1) ? (chips.some(c => c.hooked) ? 'pull' : 'hook') : kind === 'polisher' && !did.polish && mine.some(c => c.state === 2) ? 'sweep'
      : kind === 'spray' && !did.rinse && crumbs.some(k => k.pl === place) ? 'sweep' : kind === 'probe' && !did.probe && red.some(z => z.pl === place && z.c.state === 0) ? 'sweep' : ''; }
  if (wayOn() === 'O' && !did.over) { $('ghost').dataset.show = pid === null ? place.side ? 'over' : 'over-in' : ''; } else $('ghost').dataset.show = pid === null && show && nudged ? show + (show !== 'sweep' && place.side === 0 ? '-in' : '') : '';
  // on the whole mouth of the first visit the circles with work pulse until you have picked one, and Finish pulses once every circle shows a tick
  marks.forEach(b => b.classList.toggle('first', first && !drill && view === 'over' && !ended && !asking && seen.size < 2 && b.classList.contains('work')));
  $('finish').classList.toggle('want', first && view === 'over' && !ended && PLACES.every(pl => !redHere(pl) && !open(pl) && !crumbs.some(q => q.pl === pl)));
}
function hud() {
  lessonAdvance();
  const n = place ? todo(place) : 0, cr = !!place && crumbs.some(k => k.pl === place);
  say('where', bye ? byeWhere : view === 'over' || view === 'desk' ? nameOf(patient) + (visit > 1 ? ' \u00b7 visit ' + visit : '') : place.short + (n ? ' \u00b7 ' + n + (drill && drill.deep ? ' to find' : ' to do') : cr ? ' \u00b7 rinse' : cleanAt(place) ? ' \u00b7 clean' : ''));
  $('nicks').hidden = true; $('home').hidden = intro || view === 'place' || ended; $('where').hidden = view === 'desk'; $('clock').hidden = calm || intro || ended || !!drill;
  if (view === 'place' && !ended) { const ok = cleanAt(place); if (ok && !place.done) gleam(); place.done = ok; }
  // the ways on are always there, quietly; the one that leads to the nearest work stands out once this place is clean. In a practice round only that one shows
  { const on = wayOn(), may = mayGo(), o = place ? place.side : 0; for (const [id, k, d] of [['goL', 'L', -1], ['goR', 'R', 1]]) { const b = $(id); b.hidden = !may || !!drill && on !== k; b.classList.toggle('want', on === k); if (may) b.setAttribute('aria-label', 'To ' + beside(place, d).name.toLowerCase()); }
    const b = $('across'); b.hidden = !may || !!drill && on !== 'O'; b.classList.toggle('want', on === 'O'); b.classList.toggle('in', !o); say('acrossTo', o ? 'Inside' : 'Outside'); }
  if (guided && !drill && mayGo() && PLACES.every(cleanAt)) { clearTimeout(outTimer); outTimer = setTimeout(() => { if (guided && mayGo() && pid === null && PLACES.every(cleanAt)) leave(); }, 1700); }   // all clean: the view goes back by itself, so you see the whole of it and the way to finish
  { const show = !drill && !!caseOf(patient).chart && view === 'over' && !ended && !intro && !asking; $('toDesk').hidden = !show; $('toDesk').classList.toggle('alone', !seen.size); $('toChair').hidden = view !== 'desk' || ended || intro; say('toChair', seen.size ? 'Back to the chair' : 'Go to the chair'); }
  $('tools').hidden = view !== 'place' || ended; $('finish').hidden = !!drill || intro || view !== 'over' || ended || !seen.size; $('marks').hidden = intro || view !== 'over' || (ended && !asking);
  for (const b of document.querySelectorAll('#tools [data-tool]')) { b.setAttribute('aria-pressed', String(!swap && b.dataset.tool === kind)); b.classList.toggle('taking', swap > 0 && b.dataset.tool === swapTo); if (b.dataset.tool === 'probe') { const ok = !!place && place.checked && here().some(c => c.deep); b.classList.toggle('ok', ok); b.setAttribute('aria-label', ok ? 'Probe, found what was hiding here' : 'Probe'); } }
  PLACES.forEach((pl, i) => { const b = marks[i], k = todo(pl), cr = crumbs.some(q => q.pl === pl), was = !redHere(pl) && !(guided && !drill && felt(pl)); b.hidden = !!task && !task.at.includes(i); b.className = 'mark' + (k || cr ? ' work' : was ? ' clear' : '');  // a tick needs it all: gum checked from end to end, nothing left that you know of, and rinsed
    b.innerHTML = k ? String(k) : cr ? '<svg viewBox="0 0 24 24"><path d="M12 4c3 4 5 6.5 5 9.5a5 5 0 0 1-10 0C7 10.5 9 8 12 4z"/></svg>' : was ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : '?';
    b.setAttribute('aria-label', pl.name + (k ? ', ' + k + ' to do' : cr ? ', needs a rinse' : was ? ', checked and clean' : redHere(pl) ? ', red gum to check' : ', still to check')); });
  // while you choose the advice, each marker shows how many pieces its place had at the start
  if (asking) PLACES.forEach((pl, i) => { const n = chips.filter(c => c.pl === pl).length; marks[i].className = 'mark work'; marks[i].innerHTML = String(n); marks[i].setAttribute('aria-label', pl.name + ', ' + n + ' pieces at the start'); });
  if (drill && !intro && !ended && !roundDone && PLACES.every(cleanAt)) { roundDone = true; setTimeout(endRound, 1100); }
  coach();
}
// Changing tools takes a moment, as it does at the chair: you put one down and pick the next one up. For that moment your hand is empty and the booked
// time runs on. So which tool you take, and when, is a call you make: scale a whole group of teeth and then rinse, or change for every lump and lose time.
let swap = 0, swapTo = '', swaps = 0, past = 0, flickOk = true, crossed = false, outTimer = 0;
function takeTool(k) { if (view !== 'place' || ended) return; if (swap ? k === swapTo : k === kind) return; unhook(); hissOff(); press = 0;
  if (swap && k === kind) { swaps--; tone(430, 520, .05, .05); if (held === kind) { swap = 0; swapTo = ''; } else { swapTo = k; swap = HALF * (1 + inHand); } return hud(); }   // if you had not let go of it yet, it just comes back; otherwise the hand goes and gets it
  swapTo = k; swap = TUNE.swap; swaps++; tone(420, 300, .07, .06); hud(); }
function setTool(k) { swap = 0; swapTo = ''; unhook(); hissOff(); press = 0; miss = 0; wrongUntil = 0; kind = held = k; for (const name in shapes) shapes[name].visible = !!place && name === kind + (place.side === 0 ? 1 : 0); hud(); }
function unhook() { const c = chips.find(c => c.hooked); if (c) { c.hooked = false; c.mesh.material = matOf(c); c.mesh.position.copy(c.home); } }
function swing(time) { from.pos.copy(cur.pos); from.tgt.copy(cur.tgt); tk = 0; tkFor = time || .85; }
// A second test with a newcomer showed the one thing she could not work out: she saw tartar on the next tooth, moved the tool towards it, and it stopped
// at an edge she could not see. So a place can also be entered by pushing the tool past the edge of its neighbour: dir says from which side you come.
function enter(pl, dir, at) {
  if (ended) return; const rel = place && view === 'place' ? tip.y - gumAt(place.side, tip.s) : 4, sw = swap, st = swapTo, had = held;   // a change of tool you began goes on while you move to other teeth
  if (pl !== PLACES[0]) lessonOver(); wrongUntil = 0; edge = 0; pl.done = cleanAt(pl); place = pl; view = 'place'; seen.add(pl); running = true; armed = true; sc = clamp(pl.mid, pl.lo + 9, pl.hi - 9); tip.s = pl.mid; tip.y = gumAt(pl.side, pl.mid) + 4;
  // at the front the tool comes in from the right, so it starts to the right of what you are after and does not lie over it
  if (learning() && !taught && pl === PLACES[0]) { const c = chips.find(c => c.pl === pl && c.state === 1); if (c) { tip.s = clamp(c.s + 3, pl.lo, pl.hi); tip.y = Math.min(topAt(pl.side, tip.s) - .5, c.y + 3.5); } }
  else { const hid = chips.filter(c => c.pl === pl && c.state === 0 && !quiet.has(pl)); if (hid.length && pl === PLACES[0]) { tip.s = clamp(Math.max(...hid.map(c => c.s)) + 3.2, pl.lo, pl.hi); tip.y = gumAt(pl.side, tip.s) + 4; } }
  if (dir) { tip.s = dir > 0 ? pl.lo : pl.hi; tip.y = Math.min(topAt(pl.side, tip.s) - .3, gumAt(pl.side, tip.s) + Math.max(1.5, rel)); sc = clamp(tip.s, pl.lo + 9, pl.hi - 9); }
  if (at !== undefined) { tip.s = clamp(at, pl.lo, pl.hi); tip.y = topAt(pl.side, tip.s) - 1; sc = clamp(tip.s, pl.lo + 9, pl.hi - 9); }   // over the teeth: you arrive at the same teeth, just under their biting edge
  if (pl.side === 0) { rigSize = pl.span / 28.6; discTo.setFromUnitVectors(V(0, 0, 1), V(0, pl.tilt, Math.sqrt(1 - pl.tilt * pl.tilt))); }
  if ((dir || at !== undefined) && inHand > .5 && !CALMER.matches) { toolT = 0; toolFrom.copy(tool.position); toolWas = Object.keys(shapes).find(k => shapes[k].visible) || ''; } else toolT = 1;
  depthNow = null; tool.visible = true; poseFor(pl, sc, goal); upp = goal.upp; swing(); setTool(kind);   // the game never hands you a tool: you hold what you last held
  if (sw > 0) { swap = Math.max(sw, HALF * (1 + inHand)); swapTo = st; held = had; hud(); }
}
// ---- the computer. Nobody starts on a mouth they know nothing about: first you turn to the screen and look at the patient's tooth chart. It shows who this is, what was
// found before and where, and what the patient says themselves. Then you go to the chair. The teeth on it are drawn from the model, looked at from above, so a mark on
// the chart is where you will find it in the mouth. Next to each tooth is its number, the way dentists in most countries count: 31 is the first tooth left of the middle.
const DESK = (() => {
  const g = new T.Group(), shell = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ color: 0xdfe5e3, roughness: .45, envMapIntensity: .7 })), rim = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0x16211f, toneMapped: false })), arm = new T.Mesh(new T.CylinderGeometry(7, 7, 400, 24), shell.material);
  const c = document.createElement('canvas'), x = c.getContext('2d'), tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding; tex.generateMipmaps = false; tex.minFilter = T.LinearFilter; const glass = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
  g.add(shell, rim, arm, glass); g.visible = false; scene.add(g);
  const plate = (w, h, rad, deep) => { const s = new T.Shape(), a = w / 2, b = h / 2; s.moveTo(-a + rad, -b); s.lineTo(a - rad, -b); s.quadraticCurveTo(a, -b, a, -b + rad); s.lineTo(a, b - rad); s.quadraticCurveTo(a, b, a - rad, b); s.lineTo(-a + rad, b); s.quadraticCurveTo(-a, b, -a, b - rad); s.lineTo(-a, -b + rad); s.quadraticCurveTo(-a, -b, -a + rad, -b); return deep ? new T.ExtrudeGeometry(s, { depth: deep, bevelSize: 1.2, bevelThickness: 1.2, bevelSegments: 4, curveSegments: 10 }) : new T.ShapeGeometry(s, 10); };
  let W = 345, H = 560, K = .72, outline = null, outlineOf = null, map = null, far = 1000; const at = V(), eye = V(), look = V(Math.sin(.84), -.06, -Math.cos(.84)).normalize();
  // the outline of every tooth from above: the points of the model that lie furthest out
  function outlines() { if (outline && outlineOf === crowded) return outline; outlineOf = crowded; return outline = teeth.map((t, i) => { const P = made['tooth_' + String(i).padStart(2, '0')].geometry.attributes.position, pts = []; for (let k = 0; k < P.count; k += 2) pts.push([P.getX(k), P.getZ(k)]);
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = list => { const h = []; for (const q of list) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
    const hull = half(pts).concat(half(pts.slice().reverse())); let mx = 0, mz = 0; for (const q of hull) { mx += q[0] / hull.length; mz += q[1] / hull.length; } const a = arch(t.s); return { hull, x: mx, z: mz, nx: a.nx, nz: a.nz, kind: t.kind }; }); }
  const wrap = (text, w) => { const out = []; let line = ''; for (const word of text.split(' ')) { const next = line ? line + ' ' + word : word; if (line && x.measureText(next).width > w) { out.push(line); line = word; } else line = next; } if (line) out.push(line); return out; };
  const INK = '#12302f', SOFT = '#4d6462', DYE = '#6536d6', FEEL2 = '#b8336a', font = (w, s) => { x.font = w + ' ' + s + 'px "Helvetica Neue", Helvetica, Roboto, Arial, sans-serif'; };
  function paint(d) { const px = Math.min(3, Math.max(2, window.devicePixelRatio || 1)), low = (stage.clientHeight || 700) < 720, pad = 18; c.width = Math.round(W * px); c.height = Math.round(H * px); tex.dispose(); x.setTransform(px, 0, 0, px, 0, 0); x.fillStyle = '#fbfdfc'; x.fillRect(0, 0, W, H); x.textBaseline = 'alphabetic';
    x.fillStyle = INK; x.textAlign = 'left'; font(600, 22); x.fillText(d.name, pad, 36); x.textAlign = 'right'; x.fillStyle = SOFT; font(500, 15); x.fillText(d.right, W - pad, 35); x.textAlign = 'left'; x.fillText(d.sub, pad, 57); x.fillStyle = 'rgba(18,48,47,.16)'; x.fillRect(pad, 69, W - 2 * pad, 1);
    // the row of teeth
    const k = Math.min((W - 2 * pad) / 84, (low ? 190 : 250) / 60), ox = W / 2, oz = 106 + 8 * k, X = v => ox + v * k, Z = v => oz + v * k, T2 = outlines(); map = { k, ox, oz };
    const trace = (pts, close) => { x.beginPath(); pts.forEach((q, i) => i ? x.lineTo(X(q[0]), Z(q[1])) : x.moveTo(X(q[0]), Z(q[1]))); if (close) x.closePath(); }; x.lineJoin = x.lineCap = 'round';
    T2.forEach((q, i) => { trace(q.hull, true); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#6f8583'; x.stroke(); const tx = q.nz, tz = -q.nx, p = (u, v) => [q.x + tx * u + q.nx * v, q.z + tz * u + q.nz * v]; x.lineWidth = 1.1; x.strokeStyle = '#a9b8b6';
      if (q.kind === 'mol') { trace([p(-3.4, .2), p(-1.2, -.3), p(1.2, .3), p(3.4, -.1)]); x.stroke(); trace([p(-1.3, 2.6), p(-1.2, -.3)]); x.stroke(); trace([p(1.2, .3), p(1.1, -2.8)]); x.stroke(); } else if (q.kind === 'pm') { trace([p(-1.7, .2), p(0, -.35), p(1.7, .2)]); x.stroke(); } else { trace([p(-1.5, .1), p(1.5, .1)]); x.stroke(); }
      const no = i < 7 ? 47 - i : 24 + i, a = 10.4 + (q.kind === 'mol' ? 1.2 : 0); x.fillStyle = SOFT; font(500, 12.5); x.textAlign = 'center'; x.fillText(String(no), X(q.x + q.nx * a), Z(q.z + q.nz * a) + 4.5); });
    const edge = (q, side, off) => { const s = side ? 1 : -1, e = q.hull.map(v => [v, (v[0] - q.x) * q.nx + (v[1] - q.z) * q.nz, (v[0] - q.x) * q.nz - (v[1] - q.z) * q.nx]), m = Math.max(...e.map(v => v[1] * s)), w = Math.max(...e.map(v => Math.abs(v[2]))); return e.filter(v => v[1] * s > m * .42 && Math.abs(v[2]) < w * .86).sort((a, b) => a[2] - b[2]).map(v => [v[0][0] + q.nx * s * off, v[0][1] + q.nz * s * off]); };
    for (const pl of d.feel) { x.strokeStyle = FEEL2; x.lineWidth = 2.6; x.setLineDash([1, 5.5]); const pts = []; for (let s = pl.lo + 1; s <= pl.hi - 1; s += 1) { const a = arch(s), o = pl.side ? 6.1 : -6.4; pts.push([a.x + a.nx * o, a.z + a.nz * o]); } trace(pts); x.stroke(); x.setLineDash([]); }
    d.marks.forEach((n, j) => { if (!n) return; const q = T2[j % 14], e = edge(q, j < 14 ? 1 : 0, .25); if (e.length < 2) return; trace(e); x.lineWidth = 3.2 + Math.min(3, n) * .9; x.strokeStyle = DYE; x.stroke(); });
    x.fillStyle = SOFT; font(600, 13); x.textAlign = 'center'; x.fillText('Right', X(-31), 92); x.fillText('Lower teeth', W / 2, 92); x.fillText('Left', X(31), 92);
    { const rows = [d.marks.some(Boolean) ? [d.old, 0] : null, d.feel.length ? ['Feels sore', 1] : null].filter(Boolean); font(500, 13); rows.forEach(([text, kind2], i) => { const w = x.measureText(text).width + 24, lx = W / 2 - w / 2, y = Z(3) + i * 21 - (rows.length - 1) * 10; x.lineWidth = kind2 ? 2.6 : 5; x.strokeStyle = kind2 ? FEEL2 : DYE; if (kind2) x.setLineDash([1, 5.5]); x.beginPath(); x.moveTo(lx, y); x.lineTo(lx + 16, y); x.stroke(); x.setLineDash([]); x.fillStyle = INK; x.textAlign = 'left'; x.fillText(text, lx + 24, y + 4.5); }); }
    // what is written down
    let y = Z(49) + (low ? 16 : 24); x.textAlign = 'left'; for (const [head, text] of d.notes) { font(500, 13.5); x.fillStyle = SOFT; x.fillText(head, pad, y); y += low ? 17 : 19; font(600, low ? 15 : 16); x.fillStyle = INK; for (const line of wrap(text, W - 2 * pad)) { x.fillText(line, pad, y); y += low ? 18 : 20; } y += low ? 5 : 10; } tex.needsUpdate = true; still = 0; return y; }
  return { g, get eye() { return eye; }, get at() { return at; },
    open(d) { const w = stage.clientWidth || 390, h = stage.clientHeight || 700, room = h - 168; W = Math.round(Math.min(w - 34, 420)); H = Math.round(Math.min(room, 640)); const need = paint(d); if (need + 8 < H) { H = Math.round(need + 8); } K = 250 / W; paint(d); far = h * K / (2 * TAN);
      shell.geometry.dispose(); rim.geometry.dispose(); shell.geometry = plate((W + 20) * K, (H + 20) * K, 12 * K, 9); rim.geometry = plate((W + 8) * K, (H + 8) * K, 6 * K, 0); shell.position.z = -10.6; rim.position.z = .25; glass.position.z = .5; glass.scale.set(W * K, H * K, 1); arm.position.set(0, H * K / 2 + 190, -14);
      eye.set(70, 330, 330); at.copy(eye).addScaledVector(look, far); g.position.copy(at).addScaledVector(UP, (h / 2 - 62 - Math.max(0, (room - 20 - H) / 2) - H / 2) * K); g.lookAt(tmp.copy(g.position).sub(look)); g.visible = true; },
    // which teeth did the finger land on?
    hit(ray) { const q = ray.intersectObject(glass, false)[0]; if (!q || !map) return null; const mx = (q.uv.x * W - map.ox) / map.k, mz = ((1 - q.uv.y) * H - map.oz) / map.k; let best = null, near = 11; for (const pl of PLACES) for (let s = pl.lo; s <= pl.hi; s += 1) { const a = arch(s), o = pl.side ? 4 : -4, e = Math.hypot(a.x + a.nx * o - mx, a.z + a.nz * o - mz); if (e < near) { near = e; best = pl; } } return best; } }; })();
// what the chart says about the patient in the chair
function chartOf() { const c = caseOf(patient), was = hist[visit - 2], marks = Array(28).fill(0), feel = has('mask') ? [] : [...quiet], notes = []; if (visit < 2) for (const i of c.found || []) marks[14 + i] = 1; else if (was && was.map) [...was.map].forEach((n, i) => { marks[i] = +n; });
  if (visit < 2) notes.push(['Last cleaning, ' + c.last, c.chart]); else { notes.push(['Last time, six months ago', was && was.arrived !== undefined ? was.arrived + (was.arrived === 1 ? ' lump' : ' lumps') + ' of tartar. You got it ' + was.clean + '% clean.' + (lastTold ? ' You said: ' + TOLD[lastTold] + '.' : '') : 'You were here.']); if (lastTold && was) notes.push(['At home', '\u201c' + SAID[was.did] + '\u201d']); }
  const says = has('mask') ? [] : [...quiet].map((pl, i) => FEEL[(patient + i) % FEEL.length] + '.'); notes.push(['The patient says', says.length ? says.map(l => '\u201c' + l + '\u201d').join(' ') : visit < 2 ? '\u201c' + c.says + '\u201d' : '\u201cNothing hurts and nothing bleeds.\u201d']);
  return { name: c.who, right: visit > 1 ? 'Visit ' + visit : 'First visit', sub: c.age + ' years old', old: visit < 2 ? 'Tartar found' : 'Tartar last time', marks, feel, notes }; }
function toDesk(time) { unhook(); hissOff(); lessonOver0(); $('toast').classList.remove('on'); const d = chartOf(); DESK.open(d); view = 'desk'; place = null; toolT = 1; swing(time || 1.15); say('deskSays', d.name + ', ' + d.sub + '. ' + d.notes.map(n => n.join(': ')).concat(formLines()).join(' ')); hud(); deaf(500); }
function toChair(pl) { if (view !== 'desk') return; tone(420, 640, .12, .05); trayT = 0; if (learning() && guided && !seen.size) enter(PLACES[0]); else if (pl) enter(pl); else leave(); swing(1.25); deaf(600); }
const lessonOver0 = () => { if (seen.size) lessonOver(); };
function leave() { unhook(); lessonOver(); $('toast').classList.remove('on'); view = 'over'; place = null; toolT = 1; swing(); hud(); }
function reset() {
  // further down, a place counts as checked when nothing is hiding in it (any more)
  layChips(patient, visit); fog = 0; lessonReset(); $('report').hidden = false; $('advice').hidden = true; $('file').hidden = true; asking = false; bye = false; $('bye').hidden = true; hist[visit - 1] = { arrived: chips.length, z: spread() };
  if (!intro) keep();  // the file is kept, so a patient can be picked up again at the start of the visit they are on. Not while you only look through the waiting room.
  $('home').dataset.sure = ''; swaps = 0; picks = fits = 0; swap = 0; swapTo = '';
  for (const pl of PLACES) { pl.checked = !chips.some(c => c.pl === pl && c.state === 0); pl.swept = 0; pl.said = false; pl.done = false; } nicks = 0; extra = 0; booked = bookedFor(); tLeft = booked; clearTimeout(cardTimer); running = false; ended = false; seen.clear(); kind = drill ? drill.tool : 'scaler'; roundDone = false; $('round').hidden = true; view = 'over'; spin = 0; lean = LEAN0; place = null; glassIn = inHand = 0; toolT = 1; rig.visible = false; tool.visible = false;
  $('done').hidden = true; $('clock').classList.remove('low'); say('clock', clockText(tLeft)); hud();
}

function move(dx, dy) { if (swap || crossed) return;   // an empty hand does nothing
   // a fast swipe is taken in small steps, so the tip never jumps over a piece
  if (view !== 'place' || ended) return;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) * upp / .5)); for (let i = 0; i < n && !ended; i++) step(dx / n, dy / n);
}
function step(dx, dy) {
  // pushing on past the edge of these teeth for about a thumb's width slides the tool over to the next teeth on the same side of the jaw
  { const to = tip.s + dx * upp, beyond = to - clamp(to, place.lo, place.hi); if (!beyond || beyond * edge < 0) edge = 0; edge += beyond;
    if (Math.abs(edge) > (nextTo(place, Math.sign(edge)) ? TUNE.along : TUNE.along * 1.5) && !chips.some(c => c.hooked) && mayGo()) { const dir = Math.sign(edge); edge = 0; goAlong(dir); return; } }   // behind the last back tooth it goes round to the other side
  const sd = place.side, s1 = clamp(tip.s + dx * upp, place.lo, place.hi), gum = gumAt(sd, s1);
  // outside, the tip follows your finger. Inside you watch the mirror, and there away and toward are swapped: finger toward you takes the tip up the tooth.
  // Near the gum the tip follows the gum line as you move sideways, so a level sweep of the thumb traces the gum over every rise between two teeth.
  const g0 = gumAt(sd, tip.s), y0 = chips.some(c => c.hooked) ? tip.y : tip.y + (gum - g0) * (1 - sm(2, 4.5, tip.y - g0));
  const raw = y0 + (sd ? -dy : dy) * upp, down = Math.max(0, y0 - raw), was = press;
  // Pushing on past the biting edge takes the tool over the teeth to their other side, slowly or quickly. Not in a swipe that pulled a lump off, or every strong pull
  // would send you over. Coming back down starts the count again, so rubbing up and down near the edge never adds up.
  { const top = topAt(sd, s1) - .2; if (chips.some(c => c.hooked)) flickOk = false;
    if (raw > top && flickOk && !worked && mayGo()) { past += raw - Math.max(top, y0); if (past > TUNE.over) { goOver(s1); return; } } else if (raw < top - .3) past = 0; }
  // The scaler comes to rest on the gum line. Only pushing on into the gum counts as a touch, so a thumb that lands on the gum has room to stop.
  // Sliding sideways along the gum never counts: the tip rides over it.
  // The probe is allowed the same slip, but it takes three times the push: checking red gum with a light touch is what a probe is for, digging into it is not.
  if ((kind === 'scaler' || kind === 'probe') && raw < gum) { if (armed) press += Math.min(down, gum - raw) * (kind === 'probe' ? .33 : 1); } else press = 0;
  const y1 = clamp(raw, gum - (kind === 'scaler' ? Math.min(TUNE.gumDip, press * .35) : TUNE.gumDip), topAt(sd, s1) - .2), went = Math.hypot(s1 - tip.s, y1 - tip.y);
  tip.s = s1; tip.y = y1;
  const over = st => here().some(c => c.state === st && Math.abs(tip.s - c.s) < c.r * 1.3 && Math.abs(tip.y - c.y) < c.r * 1.3), onGrit = () => crumbs.some(k => k.pl === place && Math.abs(tip.s - k.s) < 1.5 && Math.abs(tip.y - k.y) < 1.5);
  if (sd === 0 && !did.mirror) { mirrorPath += went; if (mirrorPath > 30) { did.mirror = true; coach(); } }
  // leaning on the gum: the same for the scaler and the probe, only the probe forgives three times as much
  if (press > 0 && armed) { if (!was) buzz(6); ring.position.copy(onSurface(sd, s1, y1, .15)); ringLife = Math.max(ringLife, .25 + .5 * Math.min(1, press / TUNE.press)); }  // a ring closes in as a warning while you lean on the gum
  if (armed && press > TUNE.press) { armed = false; press = 0; const hurt = sore.some(z => z.pl === place && tip.s >= z.a && tip.s <= z.b); const dbl = hurt || has('tender'); nicks++; if (dbl) extra++; { const inflamed = hurt || red.some(z => z.pl === place && z.k > .5 && tip.s >= z.a - .6 && tip.s <= z.b + .6);
    toast(kind === 'probe' ? (inflamed ? 'Red gum bleeds easily. A light touch is enough.' : 'Gently. The probe only needs a light touch.') : inflamed && !hurt ? 'That was red gum. It bleeds easily.' : hurt ? 'That was sore gum.' : dbl ? 'That was the gum, and it is tender.' : 'That was the gum.', kind === 'probe' || inflamed ? 2200 : dbl ? 1400 : 900); } buzz(30); tone(170, 120, .14, .12); ring.position.copy(onSurface(sd, tip.s, tip.y, .15)); ringLife = 1; { const z = { pl: place, s: tip.s, a: tip.s - (dbl ? 1 : .5), b: tip.s + (dbl ? 1 : .5), k: 1, grow: 0, bead: add(beadGeo, bloodMat) }; z.bead.castShadow = false; z.bead.scale.setScalar(.001); z.bead.position.copy(onSurface(sd, tip.s, gumAt(sd, tip.s) - .45, .2)); nicked.push(z); } paintGum(); hud(); }
  else if (!armed && y1 > gum + .5) armed = true;
  if (kind === 'probe') {
    for (const c of here()) if (c.state === 0 && Math.abs(tip.s - c.s) < c.r + TUNE.reach && Math.abs(tip.y - c.y) < c.r + TUNE.reach) {
      c.state = 1; worked = true; c.mesh.visible = true; c.pop = 0; buzz(18); tone(880, 1320, .07, .18); did.probe = true;
      place.checked = !here().some(q => q.state === 0); place.said = place.checked; toast(place.checked ? drill ? 'That was all of it here.' : 'Found it. Which tool takes it off?' : 'Found one. Is that all of it?', 1800); hud(); }
    if (place.checked && over(1)) wrongTool('scaler', went);   // not while you are still searching: then passing over a lump is part of the sweep
    else if (place.checked && !place.said && y1 < gum + 2.2) { place.swept = (place.swept || 0) + Math.abs(dx * upp); if (place.swept > (place.hi - place.lo) * .55) { place.said = true; toast('Nothing is hiding here.', 1600); hud(); } }
  } else if (kind === 'scaler') {
    // which piece is the tip under? The nearest one wins, so brushing past a neighbour never blocks the one you are aiming at.
    let under = null, best = 9;
    for (const c of here()) { if (c.state !== 1) continue; const off = Math.abs(tip.s - c.s); if (off < c.r * 1.1 * wide(c) && off < best && tip.y <= c.y - TUNE.under * c.r && tip.y >= c.y - c.r - .6) { under = c; best = off; } }
    let held = chips.find(c => c.hooked);
    // once you are pulling a piece, passing under the piece above it must not make you let go
    if (held && (Math.abs(tip.s - held.s) > held.r * 1.8 * wide(held) || (under && under !== held && tip.y <= held.y - TUNE.under * held.r))) { unhook(); held = null; coach(); }
    if (!held && under) { held = under; held.hooked = true; held.low = tip.y; worked = true; held.mesh.material = dyeHot; buzz(8); coach(); }
    if (held) { const c = held; worked = true; c.low = Math.min(c.low, tip.y); const k = (tip.y - c.low) / (TUNE.pull * c.r); c.mesh.position.copy(c.home); c.mesh.position.y += Math.max(0, k) * .5 * c.r;
      // a thick ledge gives up its top first: it gets thinner and paler, and you have to get under it once more
      if (k >= 1 && c.layers > 1) { c.layers--; c.hooked = false; c.mesh.material = dye; c.mesh.position.copy(c.home); grow(c); c.pop = .7; scrape(); buzz(14); did.scrape = true; const a = arch(c.s);
        if (!drill) for (let i = 0; i < 2; i++) { const cs = clamp(c.s + (Math.random() - .5) * 3.4 * c.r, place.lo, place.hi), cy = clamp(c.y + (Math.random() - .3) * 2.6, gumAt(sd, cs) + .3, topAt(sd, cs) - .6);
          bit(place, cs, cy, c.r); }
        if (!did.thick) { did.thick = true; toast('Only the top came off. What is left of it?', 2200); } hud(); }
      else if (k >= 1) { c.state = drill ? 3 : 2; c.hooked = false; c.mesh.material = grit; if (!drill) { film(c, 1); c.stain.visible = true; } const a = arch(c.s), out = sd ? 1 : -1; c.vel = V(out * a.nx * 9 + (Math.random() - .5) * 6, 16, out * a.nz * 9); c.life = 1; flying.push(c); scrape(); buzz(14); did.scrape = true;
        if (!drill) for (let i = 0; i < 3; i++) { const cs = clamp(c.s + (Math.random() - .5) * 3.4 * c.r, place.lo, place.hi), cy = clamp(c.y + (Math.random() - .3) * 2.6, gumAt(sd, cs) + .3, topAt(sd, cs) - .6); bit(place, cs, cy, c.r); }
        if (sd === 0 && !drill) { fog = Math.min(.9, fog + TUNE.fogPer); if (fog >= .5 && !did.fog) { did.fog = true; toast('The mirror is getting dirty. What would clear it?', 2200); } }
        hud(); } }
    if (!held && went > 0) { const on = here().find(c => c.state === 1 && Math.abs(tip.s - c.s) < c.r * 1.15 && Math.abs(tip.y - c.y) < c.r * 1.05); if (on) worked = true; if (on && !(on.shake > 0)) { on.shake = .32; tone(430, 350, .03, .06); } }
    if (!held && !over(1)) { if (over(2)) wrongTool('polisher', went); else if (onGrit()) wrongTool('spray', went); }
  } else if (kind === 'spray') {
    if (sd === 0 && fog > 0) fog = Math.max(0, fog - went * .035); let any = false;
    for (const z of nicked) if (z.bead && !z.wash && z.pl === place && Math.abs(tip.s - z.s) < 2.4 && tip.y < gumAt(sd, z.s) + 3.2) z.wash = true;
    for (let i = crumbs.length - 1; i >= 0; i--) { const k = crumbs[i]; if (k.pl !== place || Math.abs(tip.s - k.s) > 2.4 || Math.abs(tip.y - k.y) > 2.4) continue;
      crumbs.splice(i, 1); const a = arch(k.s), out = sd ? 1 : -1; k.vel = V(out * a.nx * 5, -6, out * a.nz * 5); k.life = 1; washed.push(k); did.rinse = true; any = true; }
    if (any) { worked = true; buzz(6); hud(); }
    else if (over(1)) wrongTool('scaler', went); else if (over(2) && !onGrit()) wrongTool('polisher', went);
  } else {
    if (over(1)) wrongTool('scaler', went); else if (onGrit() && !over(2)) wrongTool('spray', went);
    for (const c of here()) if (c.state === 2 && Math.abs(tip.s - c.s) < c.r * 1.5 && Math.abs(tip.y - c.y) < Math.max(1.9, c.r * 1.3)) {
      worked = true; c.rub += went; const k = c.rub / (TUNE.rub * (has('stain') ? 2 : 1)), f = 1 - .65 * Math.min(1, k); if (c.filmAt - f > .05) film(c, f);
      if (k >= 1) { c.state = 3; c.stain.visible = false; glint(onSurface(c.pl.side, c.s, c.y, .5)); buzz(10); tone(660, 990, .09, .15); did.polish = true; hud(); } }
  }
}
function closeUp() { unhook(); hissOff(); lessonOver(); ended = true; running = false; spin = spinAt = spinV = 0; lean = LEAN1; $('finger').hidden = true; view = 'over'; place = null; rig.visible = false; tool.visible = false; swing(); }
// the end of a practice round: what you did, and what the next round asks for. No points: a skill has four steps, and you can only go up.
function endRound() {
  if (!drill || ended || intro || !roundDone) return; const p = patient, sk = { ...skillOf(p) }, sec = booked - tLeft, steady = nicks <= 1, n = chips.length; closeUp(); delete kept[p]; kept.open = 0; writeKept();
  const was = sk.lv; sk.n++; if (steady) sk.lv = Math.min(3, sk.lv + 1); skills[p] = sk; try { localStorage.setItem('mirrorhand.skills', JSON.stringify(skills)); } catch (e) {} throwLuck(p);
  say('roundHead', drill.deep ? 'You found all ' + n + '.' : 'All ' + n + ' are off.');
  say('roundSum', (nicks === 0 ? 'You never touched the gum.' : nicks === 1 ? 'You touched the gum once.' : 'You touched the gum ' + nicks + ' times.') + ' It took ' + (sec < 90 ? Math.max(1, Math.round(sec)) + (Math.round(sec) < 2 ? ' second.' : ' seconds.') : clockText(sec) + ' minutes.'));
  say('roundNext', steady ? sk.lv > was ? drill.grow[sk.lv] : 'Your hand is still sure.' : drill.tip);
  $('report').hidden = true; $('round').hidden = false; tone(520, 780, .25, .25); hud(); cardTimer = setTimeout(() => { $('done').hidden = false; if (steady && !CALMER.matches) spinAt += 2 * Math.PI; }, 900);
}
// did it help, what you told them last time? Counted in the place the advice was about, when they came in then and when they came in now
const DOING = { gaps: 'Cleaning between the teeth', front: 'Brushing behind the front teeth', back: 'Brushing the back teeth' };
function answer() { const was = hist[visit - 2], now = hist[visit - 1]; if (!was || !was.told || !was.z || !now.z) return ''; const k = was.told, a = was.z[k], b = now.z[k];
  if (!was.did) return 'Your advice was forgotten, so it could not help' + (visit < VISITS ? ' yet. What if you said it once more?' : '.');
  const top = k !== weak && now.z[weak] > Math.max(...LEANS.filter(q => q !== weak).map(q => now.z[q])) ? ' Most of what came back sat ' + SPOT[weak] + '.' : '';
  if (k !== weak && a < 3) return 'There was hardly any tartar ' + SPOT[k] + ' before, so your advice could not change much.' + top;   // good advice for another mouth
  return (b < a ? DOING[k] + ' helped: ' + (b ? b + (b === 1 ? ' lump' : ' lumps') : 'nothing') + ' there today, ' + a + ' last time.' : b < 3 ? DOING[k] + ' keeps working: ' + (b ? 'only ' + b + (b === 1 ? ' lump' : ' lumps') : 'nothing') + ' there today.' : DOING[k] + ' changed little this time.') + top; }
function end(timeUp, again) {   // again: this visit was already over when the page was closed, so it is shown once more and not counted twice
  if (ended) return; outOfTime = !!timeUp; clockWaits = false; closeUp();
  const total = chips.length, off = chips.filter(c => c.state >= 2).length, pol = chips.filter(c => c.state === 3).length, hid = chips.filter(c => c.state === 0).length, stuck = chips.filter(c => c.state === 1).length;
  for (const c of chips) if (c.state < 2) { c.mesh.visible = true; c.mesh.material = dyeHot; grow(c, 1.3); c.pop = 0; }  // what is still on the teeth shows itself now, larger than life
  const unr = PLACES.filter(pl => crumbs.some(k => k.pl === pl)).length, clean = Math.max(0, Math.round(100 * (pol + .75 * (off - pol)) / Math.max(1, total)) - TUNE.nickCost * (nicks + extra) - 2 * unr), before = last;
  const used = Math.round(booked - Math.max(0, tLeft)); hist[visit - 1].clean = clean; { const m = Array(28).fill(0); for (const c of chips) { let i = 0; teeth.forEach((q, k) => { if (Math.abs(q.s - c.s) < Math.abs(teeth[i].s - c.s)) i = k; }); m[i + (c.pl.side ? 0 : 14)]++; } hist[visit - 1].map = m.map(n => Math.min(9, n)).join(''); } if (!calm) hist[visit - 1].sec = used;
  if (!again) log.push({ c: clean }); log = log.slice(-6); try { localStorage.setItem('mirrorhand.log', JSON.stringify(log)); } catch (e) {}
  { const z = [0, 0, 0, 0]; for (const c of chips) if (c.state < 2) z[['gaps', 'front', 'back'].indexOf(zoneOf(c.pl, c.s)) & 3]++;   // where what stayed on sat: between the teeth, behind the front teeth, on the back teeth, elsewhere
    if (!again) visits.push({ p: patient, v: visit, c: clean, s: calm ? null : used, b: booked, up: timeUp ? 1 : 0, g: nicks + extra, sw: swaps, o: guided ? 0 : 1, pk: picks, ft: fits, z, t: Date.now() }); visits = visits.slice(-240); try { localStorage.setItem('mirrorhand.book', JSON.stringify(visits)); } catch (e) {} }
  { const keep = c => ({ p: PLACES.indexOf(c.pl), s: c.s, y: c.y, r: c.r }); last = { clean, left: chips.filter(c => c.state < 2).map(keep), rough: chips.filter(c => c.state === 2).map(keep) }; }  // what the mouth will look like in six months starts here
  let best = null; try { best = JSON.parse(localStorage.getItem('mirrorhand.clean')); } catch (e) {}
  const better = !best || clean > best.clean; if (better) { try { localStorage.setItem('mirrorhand.clean', JSON.stringify({ clean })); } catch (e) {} }
  const shines = clean >= 90 && !hid && !stuck; say('verdict', timeUp ? 'Time is up.' : clean >= 90 && !hid && !stuck ? 'Clean mouth.' : clean >= 60 ? 'Mostly clean.' : 'Not clean yet.');
  say('result', 'Clean ' + clean + '%' + (calm ? '. ' : timeUp ? '. The booked ' + clockText(booked) + ' ran out. ' : ', in ' + clockText(used) + ' of the ' + clockText(booked) + ' booked. ') + off + ' of ' + total + ' lumps off, ' + pol + ' polished. ' + (nicks === 0 ? 'You never touched the gum.' : nicks === 1 ? 'You touched the gum once.' : 'You touched the gum ' + nicks + ' times.') + (!guided && picks > 1 ? ' You picked every tool yourself, and ' + (fits === picks ? 'all ' + picks : fits + ' of ' + picks) + ' had something to do.' : swaps > 1 ? ' You changed tools ' + swaps + ' times.' : ''));
  say('missed', (hid ? (hid === 1 ? 'One lump you never found.' : hid + ' lumps you never found.') + ' ' : '') + (stuck ? (stuck === 1 ? 'One lump you found and left on.' : stuck + ' lumps you found and left on.') + ' ' : '') + (hid + stuck === 1 ? 'It shows dark now. ' : hid + stuck ? 'They show dark now. ' : '') + (unr === 1 ? 'One place not rinsed.' : unr ? unr + ' places not rinsed.' : ''));
  let eased = 0, stay = 0;
  // where the tartar next to swollen gum came off, the swelling fades on the result; where it is still on, it stays
  for (const z of sore) { if (chips.some(c => c.pl === z.pl && c.state < 2 && c.s >= z.a && c.s <= z.b)) stay++; else { eased++; z.calm = true; } }
  fadeWait = 1.6;
  const gumLine = eased && !stay ? ' The gum can settle now that the tartar is off.' : eased ? ' The gum can settle where the tartar is off. It stays sore in ' + (stay === 1 ? 'one place' : stay + ' places') + '.' : stay ? ' The gum stays sore where tartar is still on.' : '';
  say('best', visit > 1 && before ? (answer() || 'Six months ago you got ' + before.clean + '%.') + gumLine : ''); $('best').className = visit > 1 && /^Your advice was|^There was hardly|changed little/.test($('best').textContent) ? 'flat' : '';   // green only for good news
  say('truth', '');
  { const some = k => k === 1 ? 'One lump' : k + ' lumps', touched = nicks + extra, quietMiss = chips.some(c => c.state === 0 && quiet.has(c.pl)), rough = off - pol;
    const tight = has('crowd') && chips.some(c => c.state < 2 && zoneOf(c.pl, c.s) === 'gaps' && PLACES.indexOf(c.pl) < 2);
    say('learn', tight && !timeUp ? 'Some of what is left sits where the front teeth overlap. A brush slides over the top there and never gets in between, and the scaler has to follow the turned tooth as well.'
      : timeUp && hid + stuck ? 'Time ran out with ' + some(hid + stuck).toLowerCase() + ' still on. The numbers on the whole mouth show where the most work is. Start there, and leave the easy places for the end.'
      : stuck > 2 * hid && stuck > 3 ? some(stuck) + ' you could see stayed on. The numbers on the whole mouth count what is left in each place: a look at them before you finish shows where to go back.'
      : hid && has('mask') ? 'This gum never turns red, so nothing points at what hides under it. Here the probe has to run lightly along the whole gum edge.'
      : hid && quietMiss ? 'The gum looked fine where ' + some(hid).toLowerCase() + ' stayed hidden. The patient\u2019s form named the place: what a patient feels counts as much as what you see.'
      : hid ? 'Red gum means something sits under its edge. ' + some(hid) + ' stayed there. Run the probe lightly along the gum wherever it is red.'
      : touched >= 2 ? 'The gum took ' + nicks + (nicks === 1 ? ' touch' : ' touches') + '. Set the scaler just under the lump and pull up, away from the gum. Pushing down is what hurts.'
      : stuck ? some(stuck) + ' you could see stayed on. Before you finish, look at the numbers on the whole mouth: each counts what is left in that place.'
      : rough ? some(rough) + (rough === 1 ? ' was' : ' were') + ' scaled but not polished. A scaled spot is rough, and in this game tartar comes back first where the tooth is rough.'
      : unr ? 'Crumbs stayed in ' + (unr === 1 ? 'one place' : unr + ' places') + '. Rinse right after scaling, then you see what is really left.'
      : touched ? 'One touch of the gum. Come at the lump from the side of the tooth, and pull up.'
      : !guided && picks - fits >= 3 ? (picks - fits) + ' times you picked up a tool that had nothing to do there. Look first, then reach: red gum is for the probe, tartar for the scaler, loose bits for the spray, a stain for the polisher.'
      : swaps > 7 * seen.size + 4 ? 'You changed tools ' + swaps + ' times, which is about ' + clockText(swaps * TUNE.swap) + ' with an empty hand. One job on a whole group of teeth before you change saves most of that: scale it all, rinse, then polish.'
      : visit < VISITS && has('crowd') ? 'Nothing left on, and the gum untouched. Look at the front teeth once more: where they overlap, a brush slides over the top. What gets in between?'
      : visit < VISITS && patient !== DAY ? 'Nothing left on, and the gum untouched. What you tell the patient now decides how this mouth looks in six months.' : 'Nothing left on, and the gum untouched.');
    $('trend').innerHTML = log.length > 1 ? '<span>Your last visits, % clean</span>' + log.map(o => '<i style="height:' + Math.max(3, Math.round(o.c * .42)) + 'px"><b>' + o.c + '</b></i>').join('') : ''; }
  if (patient === DAY) { const was = days[today.day], top = Math.max(clean, was === undefined ? 0 : was); if (was !== undefined && !again) say('best', 'Your best on this mouth today is ' + top + '%.');
    if (!again) { days[today.day] = top; for (const d of Object.keys(days).sort().slice(0, -60)) delete days[d]; try { localStorage.setItem('mirrorhand.days', JSON.stringify(days)); } catch (e) {} } }
  say('again', patient === DAY ? 'Back to the patients' : visit < VISITS ? 'Give advice' : 'Patient file');
  tone(520, 780, .25, .25); hud(); saveNow(); cardTimer = setTimeout(() => { $('done').hidden = false; if (shines && !CALMER.matches) spinAt += 2 * Math.PI; }, again ? 150 : 1300);   // a clean mouth turns round once, so you see all of what you did
}

// ---- the six markers on the whole-mouth view
const marks = PLACES.map((pl, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'mark'; b.addEventListener('click', () => { wake(); enter(pl); }); $('marks').appendChild(b);
  const a = arch(pl.mid), k = pl.side ? 15 : -14; b.anchor = V(a.x + a.nx * k, 6, a.z + a.nz * k); return b; });  // set a little off the teeth, so they don't cover the tartar

// ---- finger
const finger = $('finger'); let pid = null, lx = 0, ly = 0, sx = 0, sy = 0, strayed = false;
// A quick flick takes you to the other side from wherever the tool is: away from you when you look from outside, towards you when you look into the mirror. It is read when the
// finger leaves the glass. A swipe that did some work (pulled, rubbed, rinsed, found something or ran into a lump) is not a flick, however quick it was.
let trail = [], worked = false; const mark = e => { const now = performance.now(); trail.push([now, e.clientX, e.clientY]); while (trail.length > 2 && now - trail[0][0] > 120) trail.shift(); };
function flung() { if (worked || crossed || !mayGo() || chips.some(c => c.hooked)) return false; const now = performance.now(), a = trail.find(q => now - q[0] < 120); if (!a) return false; const way = place.side ? -1 : 1, dy = (ly - a[2]) * way, dx = Math.abs(lx - a[1]);
  return dy > 42 && dy > 1.5 * dx && (ly - sy) * way > (kind === 'scaler' ? 76 : 56); }
const showFinger = e => { finger.hidden = false; finger.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'; };
addEventListener('pointerdown', e => { const arrow = e.target.closest('.go'); if (!arrow && e.target.closest('button, input, textarea, a') || !$('ask').hidden) return; clockWaits = false; pid = e.pointerId; lx = sx = e.clientX; ly = sy = e.clientY; strayed = false; past = 0; flickOk = true; crossed = false; worked = false; trail = []; mark(e); wake(); $('ghost').dataset.show = ''; if (arrow) return; if (view === 'place' && !ended) { showFinger(e); if (kind === 'spray' && !swap) hissOn(); } e.preventDefault(); }, { passive: false });
addEventListener('pointermove', e => { if (e.pointerId !== pid) return; const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; mark(e); if (Math.hypot(lx - sx, ly - sy) > 14) strayed = true;   // a finger that went out and came back was a swipe, not a tap
  if (view === 'place' && !ended) { showFinger(e); move(dx, dy); } else if (intro) { spin -= dx * .006; spinV = 0; } else if (tk >= 1 && view === 'over') { spin -= dx * .008; lean = clamp(lean + dy * .005, .4, 1.35); } });  // leaned in you steer the tool; on the whole mouth you turn it
const lift = e => { if (e.pointerId === pid) { if (e.type === 'pointerup' && view === 'place' && !ended && flung()) goOver(); pid = null; finger.hidden = true; hissOff(); if (ended) { spinAt = spin; spinV = 0; }
  if (view === 'desk' && tk >= 1 && e.type === 'pointerup' && !strayed && performance.now() > deafTill) deskTap(e);
  else if (intro && e.type === 'pointerup' && !strayed && performance.now() > deafTill && !e.target.closest('#progress, #practice, #send, #ask, button') && onMouth(e)) callIn();
  else if (intro && Math.abs(lx - sx) > 44) { turnTo(lx < sx ? 1 : -1); } coach(); } };
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
addEventListener('contextmenu', e => e.preventDefault());
for (const b of document.querySelectorAll('#tools [data-tool]')) b.addEventListener('click', () => { wake(); takeTool(b.dataset.tool); });
$('back').addEventListener('click', leave);
$('toDesk').addEventListener('click', () => { wake(); tone(520, 640, .07, .07); toDesk(); }); $('toChair').addEventListener('click', () => { wake(); toChair(); });
const deskTap = e => { const b = stage.getBoundingClientRect(); finger3.setFromCamera({ x: (e.clientX - b.left) / b.width * 2 - 1, y: 1 - (e.clientY - b.top) / b.height * 2 }, cam); const pl = DESK.hit(finger3); if (pl) toChair(pl); };   // a tap on teeth in the chart takes you to them
for (const [id, dir] of [['goL', -1], ['goR', 1]]) $(id).addEventListener('click', e => { if (strayed && e.detail || !mayGo()) return; wake(); goAlong(dir); });
$('across').addEventListener('click', () => { wake(); goOver(); });
$('finish').addEventListener('click', () => { wake(); const n = PLACES.filter(pl => open(pl) || crumbs.some(k => k.pl === pl)).length;
  if (!n) return end(false); ask('Finish this visit?', 'You can still see something to do in ' + (n === 1 ? 'one place' : n + ' places') + '. Once it is finished, ' + firstOf(patient) + ' goes home.', 'Keep cleaning', 'Finish visit', () => end(false)); });
// After a visit the card turns into the advice choice, and the mouth shows once more where all the tartar sat at the start.
// After the third visit it turns into the patient file: how the mouth changed, what you said each time, and what this patient was like.
const HEALTHY = .33;   // a mouth is healthy when no more than a third of the tartar is back at the third visit. Three careful visits with the right advice end at .11 to .30, whatever mouth was thrown; and the weak spot has to be helped too: with two pieces of advice that miss it, tartar keeps coming back there
const SAID = ['To be honest, I forgot.', 'I did it on some days.', 'I did what you said, every day.'], DID = ['They forgot.', 'They did it on some days.', 'They did it every day.'];
const LISTEN = ['This patient forgets the first time, and does half when told twice.', 'This patient does half of what you say, and all of it when told twice.', 'This patient does what you say.'];
$('again').addEventListener('click', () => { wake(); if (patient === DAY) { home(); dropKept(DAY); return startScreen(); } $('report').hidden = true;
  if (visit >= VISITS) { const a = hist[0].arrived, z = hist[VISITS - 1].arrived, undone = hist[VISITS - 1].clean < 80;   // a mouth only counts as healthy if you also finished the last cleaning
    const rank0 = rankOf(healthy())[1], spot = care[weak] > 0, outcome = z <= a * HEALTHY && !undone && spot ? 2 : z < a * .6 ? 1 : 0;
    say('fileHead', outcome === 2 ? 'A healthy mouth.' : outcome ? 'Better, but not there yet.' : 'No better than before.');
    say('fileSum', nameOf(patient) + ' came in with ' + a + ' lumps of tartar. At the last visit there were ' + z + '.' + (undone && z <= a * HEALTHY ? ' You left that last cleaning unfinished.' : z <= a * HEALTHY && !spot ? ' It keeps coming back in one place, ' + SPOT[weak] + '.' : ''));
    $('fileVisits').innerHTML = hist.map((h, i) => '<li>Visit ' + (i + 1) + ': clean ' + h.clean + '%' + (h.sec ? ' in ' + clockText(h.sec) : '') + '.' + (h.told ? ' You said: ' + TOLD[h.told] + '. ' + DID[h.did] : '') + '</li>').join('');
    say('fileTruth', (z <= a * HEALTHY && !undone && !spot ? '' : 'The weak spot was ' + SPOT[weak] + '. ') + LISTEN[listens]);
    record[patient - 1] = Math.max(seenThrough(record[patient - 1]) ? record[patient - 1] : 0, outcome); for (let i = 0; i < record.length; i++) if (record[i] === undefined) record[i] = null;
    dropKept(patient); keep(); files[patient] = { closed: true, left: last.left, a, z }; try { localStorage.setItem('mirrorhand.files', JSON.stringify(files)); } catch (e) {}
    const h = healthy(), rank = rankOf(h)[1]; say('fileNext', 'Healthy mouths so far: ' + h + ' of ' + CASES.length + '.' + (rank !== rank0 && h > 1 ? ' Your standing in the practice: \u201c' + rank + '\u201d.' : ''));
    say('next', !dayOn ? 'Back to the patients' : waiting(dayOn).length ? 'Next patient: ' + firstOf(nextUp()) : dayOn === DAYS ? 'End the last day' : 'End the day');
    $('file').hidden = false; return; }
  $('advice').hidden = false; asking = true; say('lastTold', lastTold ? 'Last time you said: ' + TOLD[lastTold] + '.' : ''); hud();
  for (const c of chips) { c.mesh.visible = true; c.mesh.material = matOf(c); c.mesh.position.copy(c.home); c.mesh.quaternion.copy(c.quat); grow(c, 1.1); c.pop = 0; } });
// told once, a patient does as well as they listen; told the same thing again, one step better. What they have learned, they keep.
function advise(key) { if (bye || visit >= VISITS) return; wake(); told[key]++; care[key] = Math.min(2, listens + told[key] - 1); hist[visit - 1].told = key; hist[visit - 1].did = care[key]; lastTold = key; visit++; dropKept(patient); keep(); asking = false; $('advice').hidden = true;
  if (dayOn && !waiting(dayOn).length) return dayEnd(); const n = nextUp();
  goHome(nameOf(patient), firstOf(patient) + ' goes home.', 'You said: ' + TOLD[key] + '. In six months you see whether it helped.', [], '', 'Everything is saved, so you can stop here whenever you like.', dayOn ? 'Next patient: ' + firstOf(n) : 'Back to the patients'); }
// The page after a visit. The mouth lies there as you left it, and the page says what happens next and that nothing is lost if you stop.
let byeWhere = ''; function goHome(where, head, sum, rows, next, stop, go, soft) { bye = true; byeWhere = where; showLeft(last && last.left || []); say('byeHead', head); say('byeSum', sum); $('byeList').textContent = ''; for (const r of rows) { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = r[0]; li.append(b, ' ' + r[1]); $('byeList').appendChild(li); }
  say('byeNext', next); say('byeStop', stop); say('byeGo', go); $('byeGo').className = soft ? 'soft' : ''; $('file').hidden = true; $('bye').hidden = false; document.querySelector('#done .card').scrollTop = 0; hud(); introFit(); swing(.7); }
const ENDED = ['a mouth that is no better.', 'a better mouth, but not a healthy one yet.', 'a healthy mouth.'], firsts = a => list(a.map(firstOf));
function onward() { if (dayOn && !waiting(dayOn).length) dayEnd(); else home(); }
function dayEnd() { const d = dayOn, h = healthy(); if (d === DAYS || over()) return theEnd();
  const rows = dueOn(d).map(p => { const f = files[p], v = d - p + 1; if (v === VISITS) return [nameOf(p), 'has been in three times and leaves with ' + ENDED[record[p - 1] || 0]]; const H = f && f.hist || [], now = H[v - 1], was = H[v - 2]; if (!now) return null;
    return [nameOf(p), v === 1 ? 'was here for the first time and went home ' + now.clean + '% clean.' : 'came back with ' + now.arrived + (now.arrived === 1 ? ' lump' : ' lumps') + (was ? now.arrived === was.arrived ? ', as many as last time.' : ' instead of ' + was.arrived + '.' : '.')]; }).filter(Boolean);
  const due = waiting(d + 1), back = due.filter(p => seenBy(p)), fresh = due.filter(p => !seenBy(p));
  goHome('Day ' + d + ' of ' + DAYS, 'That was day ' + d + '.', '', rows, 'The next day is six months later. ' + [back.length ? firsts(back) + (back.length > 1 ? ' come' : ' comes') + ' back' : '', fresh.length ? list(fresh.map(nameOf)) + ' comes for the first time' : ''].filter(Boolean).join(', and ') + '.', 'Everything is saved, so this is a good place to stop.', 'Go on to day ' + dayIs(), true); tone(660, 440, .3, .3); }
function theEnd() { const h = healthy(), f = ALL.map(p => files[p] || {}), sum = k => f.reduce((n, q) => n + (q[k] || 0), 0), not = ALL.filter(p => record[p - 1] !== 2);   // only who is not healthy yet is named
  goHome('Day ' + DAYS + ' of ' + DAYS, not.length ? 'Everybody has been seen.' : 'Every mouth is healthy.', (not.length ? h + ' of ' + CASES.length + ' mouths are healthy, and ' + (not.length > 3 ? 'the others are' : firsts(not) + (not.length > 1 ? ' are' : ' is')) + ' not there yet. ' : '') + (f.every(q => q.a) ? 'Your patients came in with ' + sum('a') + ' lumps of tartar, and at their last visits there were ' + sum('z') + '.' : ''),
    [], 'That is the end of the game. ' + (not.length ? 'If you want to try a mouth again, you can' : 'You can') + ' still call in any patient, and there is a new mouth every day.', '', 'Back to the practice', true); tone(520, 780, .25, .25); setTimeout(() => tone(780, 1040, .3, .2), 260); if (!CALMER.matches) spinAt += 2 * Math.PI; }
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
  reset(); if (f && f.closed) showLeft(f.left || []); else if (isLive(p)) restore(kept[p]); swing();
}
function pick(p, push) { sel = (p - 1 + CASES.length) % CASES.length + 1; seat(sel); spinAt = Math.round(spin / (2 * Math.PI)) * 2 * Math.PI;
  // one turn of the turntable, and the tartar of the next mouth comes up along the row from the side you turn to
  const turn = push && !CALMER.matches; if (turn) { spinAt += push * 2 * Math.PI; ['whoName', 'whoSays', 'whoAbout', 'whoState'].forEach((id, i) => $(id).animate([{ opacity: 0, transform: 'translateX(' + push * 26 + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 40 * i, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' })); }
  for (const c of chips) { c.wave = true; c.pop = turn ? -2.2 - 1.6 * (push * c.s / 54 + 1) / 2 : 0; } startScreen(); }
// who is next: a patient in the middle of their three visits comes first, then the first mouth that is not healthy yet
function nextUp() { const ps = pool(); return ps.find(isLive) || ps.find(mid) || ps.find(p => record[p - 1] !== 2) || ps[0] || 1; }
const turnTo = d => { const ps = pool(); if (ps.length < 2) return; pick(ps[(ps.indexOf(sel) + d + ps.length) % ps.length], d); tone(520, 640, .06, .06); };
function home() { saveNow(); kept.open = 0; writeKept(); clockWaits = false; clearTimeout(cardTimer); unhook(); hissOff(); intro = true; document.body.classList.add('intro'); $('start').hidden = false; $('toast').classList.remove('on'); pick(nextUp()); }
// the eight patients as short marks under the name. A tap on a mark turns to that patient; so does a swipe, or the arrows at the sides.
const ticks = CASES.map((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.appendChild(document.createElement('i'));
  b.addEventListener('click', () => { wake(); if (sel !== i + 1) { pick(i + 1, i + 1 > sel ? 1 : -1); tone(520, 640, .06, .06); } }); $('ticks').appendChild(b); return b; });
$('prevWho').addEventListener('click', () => { wake(); turnTo(-1); });
$('nextWho').addEventListener('click', () => { wake(); turnTo(1); });
// in the waiting room the model sits in the room that is left between the name above and the patients below, however tall the phone is
// the model stands in what the words leave free: between the title and the name on the start screen, and above the report at the end of a visit
function introFit() { const w = stage.clientWidth || 390, h = stage.clientHeight || 700, a = intro ? document.querySelector('#start .title').getBoundingClientRect().bottom : 56, b = intro ? document.querySelector('#start .foot').getBoundingClientRect().top : Math.max(a + 190, document.querySelector('#done .card').getBoundingClientRect().top + 74); if (b <= a) return;
  if (intro) for (const id of ['prevWho', 'nextWho']) $(id).style.top = Math.round((a + b) / 2 - 24) + 'px';   // the arrows stand beside the model, never on the name
  introFar = Math.max(1, .86 * w / Math.max(120, b - a - 14)); introUp = -(h / 2 - (a + b) / 2) / h; }
new ResizeObserver(() => { if (intro) introFit(); }).observe(stage);
new ResizeObserver(() => { if (ended && !intro) { introFit(); swing(.7); } }).observe(document.querySelector('#done .card'));
// where you are in the ten days, and who is still waiting: that is all the start screen has to say about it
function dayLine() { const d = dayIs(), due = dueOn(d), left = waiting(d), h = healthy();
  if (!played()) return 'You have eight patients and ten short days. Can you get every mouth healthy?';
  if (d > DAYS) return h === CASES.length ? 'Every mouth is healthy, and your work is done.' : 'Everybody has been seen, and ' + h + ' of ' + CASES.length + ' mouths are healthy.';
  const back = left.filter(p => seenBy(p)), fresh = left.filter(p => !seenBy(p)), is = a => a.length > 1 ? ' are' : ' is', day = 'Day ' + d + ' of ' + DAYS + '. ';
  if (left.length < due.length) return day + (left.length > 1 ? firsts(left) + ' are still waiting.' : 'Only ' + firsts(left) + ' is still waiting.');
  return day + 'Six months have passed. ' + [back.length ? firsts(back) + is(back) + ' back' : '', fresh.length ? firsts(fresh) + is(fresh) + ' new' : ''].filter(Boolean).join(', and ') + '.'; }
function startScreen() {
  const h = healthy(), c = caseOf(sel), o = record[sel - 1], can = canPlay(sel), lv = isLive(sel), m = mid(sel) || lv, done = seenThrough(o), on = played(), first = firstOf(sel), closed = files[sel] && files[sel].closed;
  $('more').hidden = !on; { const d = days[dayNow()]; say('toDay', dayOpen() ? 'Go on with today\u2019s mouth' : d === undefined ? 'Mouth of the day' : 'Mouth of the day: ' + d + '%'); }
  const ps = pool(); $('toDay').hidden = !over() && !unlocked && !dayOpen(); say('lead', dayLine()); $('seeProgress').hidden = !on; say('seeProgress', h ? h + ' of ' + CASES.length + ' healthy' : 'Your progress');
  say('whoName', c.who + ', ' + c.age); const again = mid(sel) ? files[sel].hist && files[sel].hist[files[sel].visit - 2] : null; say('whoSays', '\u201c' + (again && again.told ? SAID[again.did] : c.says) + '\u201d'); say('whoAbout', again ? '' : c.about); $('whoAbout').hidden = !!again;   // who comes back tells you how it went at home
  // one line on where this patient stands and how long the visit is booked for. What the mouth looks like is on the screen, so it is not said again.
  say('whoState', (!can ? 'Waiting until ' + firstOf(1) + ' has been in.' : lv ? (kept[sel].done ? 'Cleaned. Only your advice is missing.' : 'Still in the chair. Everything is as you left it' + (calm || learning() ? '.' : ', with ' + clockText(kept[sel].t) + ' left.')) : m ? (files[sel].visit === 2 ? 'Second visit.' : 'Third and last visit.') + (files[sel].lastTold ? ' You said: ' + TOLD[files[sel].lastTold] + '.' : '')
    : o === 2 ? 'A healthy mouth after three visits.' : o === 1 ? 'Better after three visits, but not healthy yet.' : o === 0 ? 'No better after three visits.' : 'First visit. Last cleaning ' + c.last + '.')
    + (closed || calm || !can || lv ? '' : ' Booked for ' + (booked % 60 ? clockText(booked) : booked / 60) + ' minutes.'));
  $('whoState').className = m ? 'work' : o === 2 ? 'ok' : '';
  $('wayGuided').setAttribute('aria-pressed', String(guided)); $('wayOwn').setAttribute('aria-pressed', String(!guided));
  say('calm', calm ? 'Play with a clock' : 'Play without a clock'); $('sharp').hidden = Q === 2;
  say('go', !can ? 'First, see ' + firstOf(1) : lv ? 'Continue with ' + first : m ? 'Call ' + first + ' in' : o === 2 || done ? 'See ' + first + ' again' : on ? 'Call ' + first + ' in' : 'Start'); $('go').disabled = !can;
  $('ticks').hidden = $('prevWho').hidden = $('nextWho').hidden = ps.length < 2;
  ticks.forEach((b, i) => { b.hidden = !ps.includes(i + 1); const q = record[i], md = mid(i + 1) || isLive(i + 1); b.className = (i + 1 === sel ? 'on ' : '') + (q === 2 ? 'ok' : md || q === 0 || q === 1 ? 'work' : ''); b.setAttribute('aria-current', String(i + 1 === sel));
    b.setAttribute('aria-label', CASES[i].who + (q === 2 ? ', healthy mouth' : md ? ', visit ' + (files[i + 1] && files[i + 1].visit || 1) + ' of 3' : seenThrough(q) ? ', not healthy yet' : ', new')); });
  introFit();
}
// ---- your progress: what a student comes back to, and can show a teacher. Everything on it is counted from the visits finished on this device.
function progress() {
  const n = visits.length, h = healthy(), avg = a => Math.round(a.reduce((x, v) => x + v, 0) / Math.max(1, a.length)), L = [];
  L.push(n ? (over() ? '' : 'Day ' + dayIs() + ' of ' + DAYS + '. ') + rankOf(h)[1] + '. ' + n + (n === 1 ? ' visit' : ' visits') + ' finished, ' + h + ' of ' + CASES.length + ' mouths healthy.' : 'No visit is finished yet. This page fills as you work: how clean each visit was, how you used the booked time, and where tartar stayed on.');
  if (n >= 6) { const a = avg(visits.slice(-3).map(v => v.c)), b = avg(visits.slice(-6, -3).map(v => v.c)); L[0] += ' Your last three visits were ' + a + '% clean on average, the three before ' + b + '%.'; }
  const timed = visits.filter(v => v.s != null && v.b), up = timed.filter(v => v.up).length;
  L.push(timed.length ? 'You used ' + avg(timed.map(v => 100 * v.s / v.b)) + '% of the booked time on average.' + (up ? ' The time ran out in ' + up + ' of ' + timed.length + ' visits.' : ' The time never ran out.') : '');
  const z = [0, 0, 0, 0]; let g = 0; for (const v of visits) { g += v.g || 0; (v.z || []).forEach((k, i) => z[i] += k); }
  const left = z[0] + z[1] + z[2] + z[3], top = z.indexOf(Math.max(...z)), where = ['between the teeth', 'behind the lower front teeth', 'on the back teeth', 'on the outer faces of the teeth'];
  L.push(!n ? '' : (left ? 'Of the ' + left + (left === 1 ? ' lump' : ' lumps') + ' left on, ' + (z[top] === left ? 'all' : z[top]) + ' sat ' + where[top] + '.' : 'You have not left a single lump on.') + ' ' + (g ? 'The gum was touched ' + g + (g === 1 ? ' time.' : ' times.') : 'You never touched the gum.'));
  { const own = visits.filter(v => v.o), pk = own.reduce((a, v) => a + (v.pk || 0), 0), ft = own.reduce((a, v) => a + (v.ft || 0), 0); if (pk) L[2] += ' On your own, ' + ft + ' of the ' + pk + ' tools you picked had something to do.'; }
  { const p = Object.keys(DRILLS).filter(p => skills[p]); L.push(p.length ? 'Practice: ' + p.map(p => DRILLS[p].name.toLowerCase() + ', ' + LEVELS[skillOf(p).lv].toLowerCase() + ' after ' + skillOf(p).n + (skillOf(p).n === 1 ? ' round' : ' rounds')).join('; ') + '.' : ''); }
  const who = CASES.map((c, i) => { const mine = visits.filter(v => v.p === i + 1).slice(-VISITS), o = record[i]; if (!mine.length) return null;
    return [c.who, mine.map(v => 'visit ' + v.v + ': ' + v.c + '%').join(', ') + (o === 2 ? '. Healthy.' : mid(i + 1) ? '. Visit ' + files[i + 1].visit + ' is next.' : o === 1 ? '. Better, not healthy yet.' : o === 0 ? '. No better yet.' : '.')]; }).filter(Boolean);
  return { L, who, bars: visits.slice(-12).map(v => v.c) };
}
$('seeProgress').addEventListener('click', () => { wake(); const p = progress(); say('progSum', p.L[0]); say('progTime', p.L[1]); say('progSlip', p.L[2]); say('progSkill', p.L[3]); say('progCopy', 'Copy as text');
  $('progBars').innerHTML = p.bars.length > 1 ? p.bars.map(c => '<i style="height:' + Math.max(3, Math.round(c * .52)) + 'px"><b>' + c + '</b></i>').join('') : '';
  $('progWho').innerHTML = p.who.map(w => '<li><b>' + w[0] + '</b><span>' + w[1].replace(/^v/, 'V') + '</span></li>').join(''); $('progSend').hidden = !visits.length; $('progCopy').classList.toggle('plain', visits.length > 0); $('progress').hidden = false; });
$('progBack').addEventListener('click', () => { $('progress').hidden = true; });
$('progCopy').addEventListener('click', () => { const p = progress(), text = ['Mirror Hand, my progress', ...p.L.filter(Boolean), ...p.who.map(w => w[0] + ', ' + w[1]), 'These are the game\u2019s own numbers. They are not a grade.'].join('\n');
  const done = ok => say('progCopy', ok ? 'Copied' : 'Could not copy here'); try { navigator.clipboard.writeText(text).then(() => done(true), () => done(false)); } catch (e) { done(false); } });
// A student sends their result to a teacher: a link that carries it, through whatever app they write to each other with. The teacher's page is class.html.
const say2 = t => say('sendSaid', t), stored = (k, v) => { try { if (v === undefined) return localStorage.getItem('mirrorhand.' + k) || ''; localStorage.setItem('mirrorhand.' + k, v); } catch (e) {} return v || ''; };
let myId = ''; const resultLink = () => { myId = myId || stored('id'); if (!/^[a-z0-9]{6,16}$/.test(myId)) { myId = Array.from({ length: 10 }, () => Math.floor(Math.random() * 36).toString(36)).join(''); stored('id', myId); }
  return new URL('class.html', location.href.split(/[?#]/)[0]).href + '#r=' + Report.pack({ id: myId, name: $('sendName').value, visits, skills: Object.keys(DRILLS).map(p => skills[p] ? skillOf(p).lv : -1), healthy: healthy() }); };
$('progSend').addEventListener('click', () => { wake(); $('sendName').value = stored('name'); say2(''); $('sendLink').hidden = true; $('send').hidden = false; });
$('sendBack').addEventListener('click', () => { $('send').hidden = true; });
$('sendForm').addEventListener('submit', async e => { e.preventDefault(); wake(); const name = Report.clean($('sendName').value), link = resultLink(), text = (name ? 'Mirror Hand, the result of ' + name : 'My result from Mirror Hand') + ':\n' + link; stored('name', name); $('sendName').blur();
  if (navigator.share && matchMedia('(pointer: coarse)').matches) try { await navigator.share({ text }); return say2('Passed on. Once your message is sent, your teacher opens the link and sees your result.'); } catch (x) { if (x.name === 'AbortError') return say2('Not sent. Nothing has left your phone.'); }
  try { await navigator.clipboard.writeText(text); say2('Copied. Now paste it into a message to your teacher.'); } catch (x) { $('sendLink').hidden = false; $('sendLink').value = text; $('sendLink').select(); say2('Copy this text and send it to your teacher.'); } });
function begin() { if (!intro || !canPlay(sel)) return; dayOn = sel > CASES.length || unlocked || over() ? 0 : dayIs(); const k = isLive(patient) ? kept[patient] : null; if (files[patient] && files[patient].closed) { delete files[patient]; throwLuck(patient); newPatient(patient); }
  intro = false; document.body.classList.remove('intro'); $('start').hidden = true; spin = spinAt = spinV = 0; lean = LEAN0; trayT = 0; keep(); swing(1.25); hud(); if (k) { clockWaits = true; if (k.done) return end(k.up, true); if (k.place >= 0) enter(PLACES[k.place], 0, k.s); saveNow(); return; } saveNow();
  if (drill) startRound(); else if (caseOf(patient).chart && !seen.size) toDesk(1.25); else if (learning() && guided && !seen.size) enter(PLACES[0]); }   // first the chart, then the chair. The very first visit goes on from there straight to the front teeth: one lump, one tool
function startRound() { enter(PLACES[task.at[0]]); toast(task.ask, 2800); saveNow(); }
// from the start screen straight into a round, or into the mouth of the day; one you left in the middle goes on where it was
const dayOpen = () => isLive(DAY) && !kept[DAY].done && lucks.day === dayNow();
function call(p) { if (!intro) return; if (p === DAY) { const d = dayNow(); if (!dayOpen()) { lucks.day = d; lucks[DAY] = -d; setDay(d); dropKept(DAY); } } else if (!isLive(p)) throwLuck(p);
  $('practice').hidden = true; sel = p; seat(p); callIn(); }
$('toDay').addEventListener('click', () => { wake(); call(DAY); });
function practice() { $('pracList').innerHTML = Object.keys(DRILLS).map(p => '<button type="button" data-round="' + p + '"><b>' + DRILLS[p].name + '</b><i>' + (isLive(p) ? 'Not finished' : skills[p] ? LEVELS[skillOf(p).lv] : 'New') + '</i><span>' + DRILLS[p].about + '</span></button>').join('');
  $('pracList').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { wake(); call(+b.dataset.round); })); $('practice').hidden = false; }
$('toPractice').addEventListener('click', () => { wake(); practice(); }); $('pracBack').addEventListener('click', () => { $('practice').hidden = true; });
$('roundMore').addEventListener('click', () => { wake(); newPatient(patient); startRound(); }); $('roundBack').addEventListener('click', () => { wake(); home(); practice(); });
// you tap the mouth, or the button, and the view moves down to it
const finger3 = new T.Raycaster(), onMouth = e => { const b = stage.getBoundingClientRect(); finger3.setFromCamera({ x: (e.clientX - b.left) / b.width * 2 - 1, y: 1 - (e.clientY - b.top) / b.height * 2 }, cam); return finger3.intersectObjects(Object.keys(made).filter(k => /^(tooth|gum|base)/.test(k) && made[k].visible).map(k => made[k]), false).length > 0; };
function callIn() { if (!intro || !canPlay(sel)) return; tone(420, 640, .16, .05); tryBetter(); begin(); deaf(600); }   // a slow second tap must not land on a marker that has only just come up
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
{ const came = new MutationObserver(list => { if (list.some(q => q.oldValue !== null && !q.target.hidden)) deaf(750); }); for (const id of ['done', 'advice', 'file', 'bye', 'start', 'progress', 'practice', 'send', 'ask']) came.observe($(id), { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true }); }   // and while a new page has only just come up, nothing on it can be hit yet
// The phone's own way back (a swipe from the edge, or the back button) asks as well, and does not throw the page away. Only on the patients' screen does a second one close the game.
const armBack = () => { try { if (!history.state || !history.state.inside) history.pushState({ inside: true }, ''); } catch (e) {} };
addEventListener('pointerup', armBack); addEventListener('click', armBack);
addEventListener('popstate', () => { for (const id of ['send', 'progress', 'practice']) if (!$(id).hidden) { $(id).hidden = true; return; } if (intro) return toast('Once more closes the game. Your patients are kept.', 3200); if (ended) return; if ($('ask').hidden) stopHere(); });
addEventListener('keydown', e => { if (intro && !e.target.closest('input, textarea') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { turnTo(e.key === 'ArrowLeft' ? -1 : 1); } });
$('sharp').addEventListener('click', () => { slim = 1; ceiling = 2; quality(2); keepLevel(); qHold = performance.now() + 2500; gaps = []; startScreen(); });
for (const [id, v] of [['wayGuided', true], ['wayOwn', false]]) $(id).addEventListener('click', () => { if (guided === v) return; guided = v; stored('own', v ? '0' : '1'); pick(sel); });
$('calm').addEventListener('click', () => { calm = !calm; try { localStorage.setItem('mirrorhand.calm', calm ? '1' : '0'); } catch (e) {} startScreen(); });
$('wipe').addEventListener('click', () => ask('Erase everything?', 'All your patients, their visits and your progress would be gone. This cannot be undone.', 'Keep everything', 'Erase it all', () => {
  try { for (const k of ['file', 'files', 'record', 'clean', 'log', 'book', 'now', 'luck', 'skills', 'days', 'id', 'name']) localStorage.removeItem('mirrorhand.' + k); } catch (e) {} record = []; files = {}; log = []; visits = []; kept = {}; skills = {}; days = {}; myId = ''; for (const k in lucks) delete lucks[k]; throwAll(); $('progress').hidden = true; pick(1); }));
document.querySelectorAll('[data-advice]').forEach(b => b.addEventListener('click', () => advise(b.dataset.advice)));

// ---- every frame
let prev = performance.now();
function frame(now) {
  const dt = Math.max(0, Math.min(.05, (now - prev) / 1000)), w = stage.clientWidth, h = stage.clientHeight; prev = now;
  // the booked time runs from the first place you lean in on; in the very first visit only once the first teeth are done
  if (!intro && now - keptAt > 1500) { keptAt = now; saveNow(); }
  if (running && !clockWaits && view !== 'desk' && $('ask').hidden && !ended && !intro && (drill || !calm) && !(learning() && !taught)) { const was = tLeft; tLeft -= dt; if (Math.ceil(tLeft) !== Math.ceil(was)) { say('clock', clockText(tLeft)); if (was > 30 && tLeft <= 30) { $('clock').classList.add('low'); tone(440, 330, .18, .1); } } if (tLeft <= 0) end(true); }
  // where you look: the whole mouth, or leaned in on a place. Leaned in, the view slides along when the tip nears the edge.
  if (view === 'place') { const band = place.span * .2, want = clamp(tip.s > sc + band ? tip.s - band : tip.s < sc - band ? tip.s + band : sc, place.lo + 9, place.hi - 9); scV += ((want - sc) * 49 - scV * 14) * dt; sc += scV * dt; poseFor(place, sc, goal); upp = goal.upp; }
  else if (view === 'desk') { goal.pos.copy(DESK.eye); goal.tgt.copy(DESK.at); }
  else { if ((intro || ended) && pid === null) { const want = spinAt + (CALMER.matches ? 0 : .34 * Math.sin(now / 2600)); spinV += ((want - spin) * (ended ? 5 : 22) - spinV * (ended ? 4.4 : 9)) * dt; spin += spinV * dt; } overPose(goal); }   // on the start screen the model sways a little, so you see that it is a thing and not a picture
  if (tk < 1) { tk = Math.min(1, tk + dt / tkFor); const k = smooth5(tk); cur.pos.lerpVectors(from.pos, goal.pos, k); cur.tgt.lerpVectors(from.tgt, goal.tgt, k); if (!CALMER.matches) cur.pos.y += Math.sin(Math.PI * k) * from.pos.distanceTo(goal.pos) * .1; } else { cur.pos.copy(goal.pos); cur.tgt.copy(goal.tgt); }
  if (DESK.g.visible && view !== 'desk' && tk >= 1) DESK.g.visible = false;
  cam.position.copy(cur.pos); cam.lookAt(cur.tgt); cam.updateMatrixWorld();
  const right = tmp.set(1, 0, 0).applyQuaternion(cam.quaternion), fwd = cam.getWorldDirection(tmp2); fwd.y = 0; fwd.normalize();
  { const off = WINDOW - Math.atan2(-fwd.x, -fwd.z), side = clamp(1.6 * Math.sin(off), -1, 1); sun.position.copy(cur.tgt).addScaledVector(right, -128 * side).addScaledVector(UP, 138).addScaledVector(fwd, -58 - 34 * (1 - Math.abs(side))); sun.target.position.copy(cur.tgt); fill.intensity = .22 + .5 * glassIn; }
  fill.position.copy(cur.tgt).addScaledVector(right, 25).addScaledVector(UP, 60).addScaledVector(fwd, 90); fill.target.position.copy(cur.tgt);
  for (const k of KINDS) rest[k].visible = !intro && !ended && !(held === k && inHand > 0); rest.mirror.visible = !intro && !ended && glassIn < .05 && !(view === 'place' && place.side === 0);
  if (trayT < 3) { trayT += dt; ['mirror', ...KINDS].forEach((k, i) => { const g = rest[k]; if (!g.home) g.home = g.position.clone(); const t = CALMER.matches ? 1 : 1 - Math.pow(1 - clamp((trayT - .3 - i * .08) / .75, 0, 1), 4); g.position.copy(g.home); g.position.z += (1 - t) * 120; }); }   // what you hold is not on the tray
  { const half = view === 'place' ? 60 : 105, sc = sun.shadow.camera; if (sc.right !== half) { sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.updateProjectionMatrix(); sun.shadow.normalBias = .2 * half / 60; }   sun.shadow.radius = .17 * 410 / (2 * half); }
  // the mirror comes in from the left, the way the hand holding it does, and is taken away the same way. Between two groups of teeth it travels along.
  { const on = view === 'place' && place.side === 0 && !ended, calmer = CALMER.matches, fresh = glassIn <= 0; if (on) rigHome.copy(goal.M);
    // behind the back teeth there is no room for the mirror and the tongue. In a real mouth the mirror holds the tongue away, so here it sinks out of the way
    { const aside = on && place.span > 30 ? 1 : 0; soft.position.y += (-7 * aside - soft.position.y) * (calmer ? 1 : 1 - Math.exp(-dt * 7)); if (Math.abs(soft.position.y) < .01) soft.position.y = 0; }
    glassIn = calmer ? +on : clamp(glassIn + (on ? dt * 2.1 : -dt * 3.4), 0, 1); rig.visible = glassIn > .01;
    if (on) { const k = fresh || calmer ? 1 : 1 - Math.exp(-dt * 11); rigYaw += Math.atan2(Math.sin(goal.yaw - rigYaw), Math.cos(goal.yaw - rigYaw)) * k; rig.userData.at = rig.userData.at || rigHome.clone(); rig.userData.at.lerp(rigHome, k); rig.scale.setScalar(rig.scale.x + (rigSize - rig.scale.x) * k); disc.quaternion.slerp(discTo, k); }
    if (rig.visible) { const away = 1 - smooth5(glassIn); rig.rotation.y = rigYaw; rig.position.copy(rig.userData.at).addScaledVector(right, -away * 62 * rig.scale.x).addScaledVector(UP, away * 9); } }
  if (!place) inHand = CALMER.matches ? 0 : clamp(inHand - dt * 2.4, 0, 1);
  if (!place && tool.visible) { tool.visible = inHand > 0; tool.position.copy(handAt); tool.rotation.set(0, handYaw, 0); carry(handIn); }   // leaning back, the hand lays the tool down again
  if (view === 'place') { const side = place.side, lift = kind === 'spray' ? 2.6 : .15, deep = depthAt(side, tip.s, tip.y), ar = arch(tip.s);
    // in the gap between two teeth the surface drops away at once. A hand follows that quickly, but not in no time
    depthNow = depthNow === null ? deep : depthNow + (deep - depthNow) * (1 - Math.exp(-dt * 26)); const gap2 = (depthNow - deep) * (side ? -1 : 1);
    tool.position.copy(onSurface(side, tip.s, tip.y, lift)); tool.position.x -= ar.nx * gap2; tool.position.z -= ar.nz * gap2; handAt.copy(tool.position);
    if (toolT < 1) { toolT = Math.min(1, toolT + dt / .46); const k = smooth5(toolT); tool.position.lerpVectors(toolFrom, handAt, k); tool.position.y += Math.sin(Math.PI * k) * 6.5; const now = held + (side === 0 ? 1 : 0); for (const n in shapes) shapes[n].visible = n === (k < .5 && toolWas ? toolWas : now); }   // over the teeth in an arc; the tool turns in the hand at the top of it
    // the hand: the handle trails a little behind the tip, and a tool comes in and goes out along its own handle
    const sg = place.side ? 1 : -1, goS = clamp((tip.s - lastS) / Math.max(.008, dt), -60, 60), goY = clamp((tip.y - lastY) / Math.max(.008, dt), -60, 60); lastS = tip.s; lastY = tip.y;
    swayVS += ((goS - swayS) * 150 - swayVS * 15) * dt; swayS += swayVS * dt; swayVY += ((goY - swayY) * 150 - swayVY * 15) * dt; swayY += swayVY * dt; if (!goS && Math.abs(swayS) + Math.abs(swayVS) < .3) swayS = swayVS = 0; if (!goY && Math.abs(swayY) + Math.abs(swayVY) < .3) swayY = swayVY = 0; bear += ((pid !== null && !swap ? 1 : 0) - bear) * (1 - Math.exp(-dt * 13));
    { const c = kind === 'scaler' && chips.find(c => c.hooked), pull = c ? clamp((tip.y - c.low) / (TUNE.pull * c.r), 0, 1) : 0; strainV += ((pull - strain) * 380 - strainV * 17) * dt; strain += strainV * dt; if (Math.abs(strain) + Math.abs(strainV) < .002 && !pull) strain = strainV = 0; }
    tool.rotation.set(swayY * .0026 + bear * .035 - strain * .1, goal.yaw + swayS * .0038 * sg, swayS * .0014 - bear * .012); if (strain > .05) tool.position.y += Math.sin(now * .11) * .035 * strain;   // under tension the tip trembles a little
    handDir.copy(place.side ? V(56, -3, 44) : V(65, 2, 25)).normalize().applyAxisAngle(UP, goal.yaw); handYaw = goal.yaw; handIn = place.side === 0;
    { const want = swap > 0 ? swapTo : kind; if (held !== want) { inHand = CALMER.matches ? 0 : Math.max(0, inHand - dt / HALF); if (inHand <= 0) { held = want; tone(1900, 1500, .045, .03); } } else inHand = CALMER.matches ? +!swap : Math.min(1, inHand + dt * (swap > 0 ? 1 / HALF : 1.45)); if (toolT >= 1) showHeld(handIn); }
    tool.visible = inHand > 0; if (inHand < 1) carry(handIn);
    const mist = shapes['spray' + (place.side === 0 ? 1 : 0)].mist; mist.visible = pid !== null && kind === 'spray' && !swap && inHand >= 1 && !ended; mist.scale.setScalar(.9 + Math.random() * .2); if (mist.visible) spout(tool.position, onSurface(place.side, tip.s, tip.y, 0)); }
  else if (!$('marks').hidden) for (const b of marks) { const p = tmp.copy(b.anchor).project(cam); b.style.translate = ((p.x + 1) / 2 * w).toFixed(1) + 'px ' + ((1 - p.y) / 2 * h).toFixed(1) + 'px'; }   // translate, not transform: the bubbles grow when they appear, and growing would pull a transform in from the corner
  for (const c of chips) if (c.pop < 1) { c.pop = Math.min(1, c.pop + dt * 6); const k = ease(Math.max(0, c.pop)); size(c, c.wave ? Math.max(.001, k) : .4 + .6 * k); }
  for (const c of chips) if (c.shake > 0) { c.shake -= dt; if (c.state === 1 && !c.hooked) { c.mesh.position.copy(c.home); if (c.shake > 0) c.mesh.position.y += Math.sin(c.shake * 55) * .16 * c.r * c.shake / .32; } }
  // when the red gum shows up it may be at the edge of the picture: with your thumb off the glass, the view slides over to it
  if (lesson.glide !== undefined) { if (!inLesson() || pid !== null && Math.abs(lesson.glide - tip.s) < 6) lesson.glide = undefined; else if (pid === null) { tip.s += (lesson.glide - tip.s) * Math.min(1, dt * 3); tip.y = Math.max(tip.y, gumAt(place.side, tip.s) + 2.5); if (Math.abs(lesson.glide - tip.s) < .2) lesson.glide = undefined; } }
  if (red.some(z => z.rise)) { for (const z of red) if (z.rise) { z.k = Math.min(1, z.k + dt * 1.1); if (z.k >= 1) z.rise = false; } paintGum(); }
  // help only comes when nothing got better for a while: after two and a half seconds the tool that fits lights up (guided only), after six the thumb ring shows the move
  { let n = crumbs.length + nicks * 7; for (const c of chips) n = (n * 5 + c.state + 1 + (c.hooked ? 3 : 0) + c.layers * 11) % 1000003; const now = view + kind + (place ? place.short : '') + n;
    if (now !== sig) { sig = now; idle = 0; if (nudged || lit) { nudged = lit = false; coach(); } } else if (view === 'place' && !ended && !nudged) { idle += dt; if (idle > 2.5 && !lit) { lit = true; coach(); } if (idle > 6) { nudged = true; coach(); } } }
  for (const c of flying) { c.life -= dt * 2.6; c.vel.y -= 60 * dt; c.mesh.position.addScaledVector(c.vel, dt); c.mesh.rotation.x += dt * 9; size(c, Math.max(0, c.life)); if (c.life <= 0) c.mesh.visible = false; }
  flying = flying.filter(c => c.life > 0);
  for (const k of washed) { k.life -= dt * 3; k.vel.y -= 40 * dt; k.mesh.position.addScaledVector(k.vel, dt); const f = Math.max(0, k.life); k.mesh.scale.set(.34 * k.r * f, .28 * k.r * f, .16 * k.r * f); if (k.life <= 0) scene.remove(k.mesh); }
  washed = washed.filter(k => k.life > 0);
  if (sore.some(z => z.calm && z.k > 0)) { fadeWait -= dt; if (fadeWait < 0) { for (const z of sore) if (z.calm) z.k = Math.max(0, z.k - dt * .8); paintGum(); } }
  if (red.some(z => z.k > 0 && z.c.state >= 2)) { for (const z of red) if (z.c.state >= 2) z.k = Math.max(0, z.k - dt * .9); paintGum(); }
  if (press > 0) press = Math.max(0, press - dt * .8);
  // In the room the upper jaw stays away: two rows of teeth hanging in the air looked like a body part. What follows is for when the room did not load.
  // On the start screen the lower jaw lies alone on the tray, so you see the whole of it. When the patient is called in, the upper jaw comes down into place.
  // With the mirror you look down from above, so it lifts out of the way again.
  if (REAL) { const want = ROOM || intro || ended || (view === 'place' && place.side === 0) ? 0 : 1; upShow += (want - upShow) * (1 - Math.exp(-dt * (want ? 3.2 : 7))); upperJaw.visible = upShow > .02; enamelUp.opacity = gumUp.opacity = bodyUp.opacity = Math.min(1, upShow * 1.6); enamelUp.transparent = gumUp.transparent = bodyUp.transparent = upShow < .62; upperJaw.rotation.x = -(1 - upShow) * .42; }
  if (swap > 0) { swap -= dt; if (swap <= 0) { const k = swapTo; setTool(k); if (view === 'place' && place) { picks++; if (fitted(k)) fits++; } tone(520, 700, .06, .07); buzz(6); } }
  rain(dt);
  if (glints.length) { for (const sp of glints) { sp.life += dt * 1.9; const k = Math.sin(Math.PI * Math.min(1, sp.life)); sp.material.opacity = k; sp.material.rotation = sp.life * .7; sp.scale.setScalar(1 + 3.4 * k); if (sp.life >= 1) { scene.remove(sp); sp.material.dispose(); } } glints = glints.filter(sp => sp.life < 1); }
  // where the gum was hurt a small drop of blood wells up; the spray rinses it away
  for (const z of nicked) if (z.bead) { if (z.wash) { z.grow -= dt * 4; if (z.grow <= 0) { scene.remove(z.bead); z.bead = null; continue; } } else if (z.grow < 1) z.grow = Math.min(1, z.grow + dt * 1.8); const g = ease(Math.max(0, z.grow)); z.bead.scale.set(.62 * g, .8 * g, .5 * g); }
  if (ringLife > 0) { ringLife -= dt * 2.4; ringMat.opacity = Math.max(0, ringLife) * .8; ring.scale.setScalar(1 + (1 - ringLife) * 2.4); }
  if (ROOM) ROOM.step(dt, view === 'place' && !intro && !ended);
  if (exact) { draw(); return true; } return show();
}
// A screen that refreshes 120 times a second would have the phone draw twice as often for nothing, so pictures closer than 10 ms apart are skipped.
// The game times its own pictures and looks at the middle one of sixty. An average would let one hiccup of half a second, such as a message coming in, count as a slow phone.
// Over 26 ms (under about 38 a second) it steps one level down. If that did not make it quicker, the size of the picture was not the reason (a phone that saves battery
// may allow only thirty a second, whatever you draw), so it takes the step back and leaves it at that. It tries one level up again when you call in the next patient, where the change hides behind the white, unless that level was too much already.
let shown = 0, qHold = performance.now() + 2500, gaps = [], drew = false, smooth = 0, ceiling = 2, fallen = null, pinned = 0, fpsN = 0, fpsT = 0, exact = false;
const fpsEl = new URLSearchParams(location.search).has('fps') ? document.body.appendChild(Object.assign(document.createElement('p'), { className: 'pill', id: 'fps' })) : null;
const keepLevel = () => { try { localStorage.setItem('mirrorhand.level', String(Q)); } catch (e) {} };
function tryBetter() { if (smooth < (Q >= ceiling || slim < 1 ? 10 : 4) || Q === 2 && slim === 1) return; smooth = 0; if (slim < 1) { slim = 1; sharpness(crisp); } else { ceiling = Math.max(ceiling, Q + 1); quality(Q + 1); } gaps = []; qHold = performance.now() + 2500; keepLevel(); }
addEventListener('pagehide', () => saveNow());
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); qHold = performance.now() + 1500; gaps = []; });
function loop(now) { requestAnimationFrame(loop); const gap = now - shown; if (gap < 10.5) return; shown = now; const before = drew; drew = frame(now);
  if (fpsEl) { fpsN++; if (now - fpsT >= 1000) { fpsEl.textContent = Math.round(fpsN * 1000 / (now - fpsT)) + ' pictures a second \u00b7 level ' + Q + (slim < 1 ? ' small' : ''); fpsN = 0; fpsT = now; } }
  if (now < qHold || !drew || !before) return; gaps.push(gap); if (gaps.length < 60 && !(gaps.length > 9 && gaps.reduce((a, b) => a + b) > 4000)) return;
  const each = gaps.sort((a, b) => a - b)[gaps.length >> 1]; gaps = [];
  if (each <= 20) { smooth++; pinned = 0; } else smooth = 0;
  const settle = () => { qHold = now + 2500; keepLevel(); startScreen(); };
  if (fallen) { const was = fallen; fallen = null; if (each > was.each * .85) { pinned = each * 1.5; slim = was.slim; quality(was.q); return settle(); } }
  if (each <= 26 || each < pinned) return;
  if (Q === 0 && (each < 40 || slim < .75)) return;
  fallen = { each, q: Q, slim }; if (Q > 0) { ceiling = Q - 1; quality(each > 80 ? 0 : Q - 1); } else { slim -= .15; sharpness(false); }
  settle(); }
// you come back to the patient you were in the middle of; otherwise to the first one whose mouth is not healthy yet
{ let n = CASES.findIndex((c, i) => mid(i + 1)); if (n < 0) n = played() ? CASES.findIndex((c, i) => record[i] !== 2) : 0; sel = Math.max(0, n) + 1; }
if (Q < 2) quality(Q);
// A phone prepares a tool, a light or a surface when it is drawn for the first time, and that can take half a second. So everything is drawn once now, behind the loading line.
{ const off = [rig, tool, ...Object.values(shapes)].filter(o => !o.visible); for (const o of off) o.visible = true; const four = beadGeo.clone(); four.setAttribute('color', new T.BufferAttribute(new Float32Array(four.attributes.position.count * 4).fill(.5), 4)); const lot = [dye, dyeDeep, dyeHot, stainMat, grit, bloodMat].map(m => add(m === grit || m === bloodMat ? beadGeo : four, m)); overPose(goal); cam.position.copy(goal.pos); cam.lookAt(goal.tgt); cam.updateMatrixWorld(); place = PLACES[1]; rig.position.copy(goal.tgt); const was = intro; intro = false; draw(); intro = was; place = null; for (const o of off) o.visible = false; for (const m of lot) scene.remove(m); }
setDay(lucks.day || dayNow()); throwAll(); sel = played() ? nextUp() : 1; seat(sel); startScreen(); overPose(goal); cur.pos.copy(goal.pos); cur.tgt.copy(goal.tgt); tk = 1; requestAnimationFrame(loop);
// the page was closed in the middle of a visit, on purpose or not: you are back at the same teeth, with the same tool
if (kept.open && isLive(kept.open)) { const p = kept.open; if (p > CASES.length) { sel = p; seat(p); } else pick(p); begin(); if (!ended) toast(drill ? 'Here you were. Everything is as you left it.' : capital(firstOf(p)) + ' is still in the chair. Everything is as you left it.', 4200); }

// for checking the game by script: what is going on, and ways to go somewhere, pick a tool and move the tip
window.mirrorHand = { rest, rig, DESK, toDesk, toChair, chartOf, dayIs, pool, waiting, over, seenBy, recall() { const p = patient; home(); pick(p); begin(); }, get bye() { return bye; }, lucks, call, practice, throwAll, DRILLS, get skills() { return skills; }, set skills(v) { skills = v; }, get days() { return days; }, setDay, get today() { return today; }, get drill() { return drill; }, get task() { return task; }, todo, home, seat, spread, fairMouth, usual: USUAL, lay: (p, v, l) => layMouth(p, v, l), onSurface, callIn, get q() { return Q; }, quality, loop, gl: { r, enamel, gumMat, sun, fill, scene, plaster, bodyMat, tongueMat, upperJaw, soft, made }, cam, tool, rig, draw, get crisp() { return crisp; }, get still() { return still; }, tick(n, ms) { exact = true; sharpness(Q === 2); for (let i = n || 20; i > 0; i--) frame(prev + (ms || 50)); exact = false; still = 0; }, tip, move, advise, gaps: GAPS, start(n, l) { unlocked = true; lucks[n] = l || 0; delete files[n]; if (!intro) home(); kept = {}; pick(n); begin(); }, begin, pick, home, cases: CASES, get sel() { return sel; }, get files() { return files; }, played, get visits() { return visits; }, set visits(v) { visits = v; }, get record() { return record; }, set record(v) { record = v; }, traitOf, startScreen,
  fresh() { try { for (const k of ['file', 'files', 'record', 'now']) localStorage.removeItem('mirrorhand.' + k); } catch (e) {} record = []; files = {}; kept = {}; unlocked = false; if (!intro) home(1); else pick(1); begin(); }, enter: i => enter(PLACES[i]), leave, setTool, takeTool, get swap() { return swap; }, get swaps() { return swaps; }, end, gumAt, topAt, places: PLACES,
  flick(px) { past = 0; flickOk = true; crossed = false; const n = 6; for (let i = 0; i < n; i++) move(0, -px / n * (place.side ? 1 : -1)); const r = crossed; crossed = false; return r; },
  steer(s, y, n) { n = n || 12; flickOk = false; crossed = false; for (let i = n; i > 0; i--) move((s - tip.s) / upp / i, (y - tip.y) / upp / i * (place.side ? -1 : 1)); },
  skip(sec) { tLeft -= sec; }, get booked() { return booked; }, set calm(v) { calm = v; }, set guided(v) { guided = v; }, get guided() { return guided; }, get picks() { return [fits, picks]; }, get chips() { return chips; }, get upp() { return upp; }, get form() { return formLines(); }, get quiet() { return [...quiet].map(pl => PLACES.indexOf(pl)); }, get state() { return { intro, learning: learning(), lesson: { have: [...lesson.have].join(' '), fresh: lesson.fresh, red: lesson.red, out: lesson.out, taught, on: inLesson() }, want: [...document.querySelectorAll('#tools .want')].map(b => b.dataset.tool || 'back').join('+'), weak, listens, care, told, hist, lastTold, press, soreShown: sore.filter(z => z.k > 0).length, visit, fog, crumbs: crumbs.length, sore: sore.map(z => [PLACES.indexOf(z.pl), +z.a.toFixed(1), +z.b.toFixed(1)]), checked: PLACES.map(p => p.checked), spin, lean, view, place: place && place.name, kind, tLeft, nicks, ended }; } };
})();
