/* Mirror Hand in your room.

   Why this file exists: the owner wants the mouth of the game to stand in a real place, on a table or in the mouth of
   a training dummy, stay there while you walk around it, and look as if it belongs in the room. A phone has to do
   that thirty times a second on top of a camera picture, so this page does as little as it can for every picture.

   How it goes for the person holding the phone:
     1. Before the camera: the model turns slowly on a pale table. A finger turns it.
     2. Camera open, "Table": the mouth follows your aim over the table. Tap and it stays.
        "Dummy": the mouth rides a hand's length in front of the phone, seen from the front. Hold it over the
        dummy's mouth until it fits, and tap. At life size, the right size on screen is also the right distance.
     3. Once it stays: one finger slides it, two fingers turn it and change its size. "Pick it up" starts over.

   How the spot is held: Chrome's AR follows the room. At the tap the page asks it for an anchor, a point the phone
   promises to keep on the same real spot even while it corrects its idea of the room. The mouth hangs on that anchor.

   How it looks: surfaces that shine a little and mirror a painted room, one lamp that follows the brightest light
   the phone finds in the real room, the whole model dimmed and tinted to the room, and a painted shadow under it.

   How it keeps up: with the camera open it starts with plain surfaces and a small picture, the cheapest it can draw,
   and adds shine and sharpness one step at a time, only while the phone still manages 28 pictures a second.

   Add ?rehearse to try all of this on a laptop without a camera: arrow keys move the pretend phone.
   Nobody has run this page on a phone yet. Tap the counter in the corner for what the phone reports. */
(async () => {
  'use strict';
  const T = THREE, $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), num = (k, d) => Q.has(k) ? +Q.get(k) : d;
  const say = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const oops = e => { $('ui').hidden ? say('no', 'Something went wrong on this page: ' + e) : say('tip', 'Something went wrong: ' + e); };
  addEventListener('error', e => oops(e.message || 'unknown')); addEventListener('unhandledrejection', e => oops((e.reason && e.reason.message) || e.reason || 'unknown'));

  // ---------- the picture
  const canvas = $('view');
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: Q.has('shot') });
  r.outputEncoding = T.sRGBEncoding; r.setClearColor(0x000000, 0);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(34, 1, .01, 20);

  // A room painted in a few strokes: pale ceiling, a window on one side, a warm lamp on the other, a darker floor.
  // The teeth and the steel mirror it, and that is most of what makes them look wet and hard instead of chalky.
  function paintedRoom() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    const wall = g.createLinearGradient(0, 0, 0, 256); [[0, '#fbf8f2'], [.3, '#e6e0d6'], [.5, '#c3bbb0'], [.58, '#8c857c'], [1, '#6a635c']].forEach(s => wall.addColorStop(s[0], s[1])); g.fillStyle = wall; g.fillRect(0, 0, 512, 256);
    const glow = (x, y, w, h, col, blur) => { g.save(); g.filter = 'blur(' + blur + 'px)'; g.fillStyle = col; g.fillRect(x, y, w, h); g.restore(); };
    glow(70, 52, 96, 62, '#ffffff', 7); glow(196, 58, 40, 54, '#f4f8ff', 6); glow(350, 18, 110, 30, '#fff3dc', 9); glow(-20, 20, 40, 30, '#fff3dc', 9);
    const tex = new T.CanvasTexture(c); tex.mapping = T.EquirectangularReflectionMapping; tex.encoding = T.sRGBEncoding;
    const pm = new T.PMREMGenerator(r), env = pm.fromEquirectangular(tex).texture; pm.dispose(); tex.dispose(); return env;
  }
  scene.environment = paintedRoom();
  const lamp = new T.DirectionalLight(0xfff4e4, .85), lampWay = new T.Vector3(-.42, 1, .5).normalize(); lamp.position.copy(lampWay); scene.add(lamp);
  const even = new T.HemisphereLight(0xffffff, 0x9a9088, 0); scene.add(even);   // only switched on with the plain surfaces, which cannot mirror the painted room
  const roomTint = { value: new T.Color(1, 1, 1) };                              // how bright and what colour the real room is: every surface is multiplied by it

  // Two sets of surfaces. "fine" shines and mirrors; "plain" is the cheapest a phone can draw, for when it cannot keep up.
  // The model carries its painted shadow twice: in the colour of every point, and alone in the fourth number beside it.
  // The fine surfaces use that fourth number to take the shine out of the corners, so a gap between two teeth does not gleam.
  function wired(m, shine) {
    m.onBeforeCompile = sh => { sh.uniforms.roomTint = roomTint;
      let f = 'uniform vec3 roomTint;\n' + sh.fragmentShader.replace('#include <output_fragment>', '#include <output_fragment>\n\tgl_FragColor.rgb *= roomTint;');
      if (shine) f = f.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n\t#ifdef USE_COLOR_ALPHA\n\t\tfloat corner = mix(vColor.a, 1.0, metalness * 0.55);\n\t\treflectedLight.indirectSpecular *= corner * corner;\n\t\treflectedLight.directSpecular *= corner;\n\t#endif');
      sh.fragmentShader = f; };
    m.customProgramCacheKey = () => 'room' + shine; return m;
  }
  const LOOK = { enamel: [0xf7f0e2, .17, 0, 1.25], gum: [0xe58a94, .33, 0, 1], tongue: [0xffffff, .42, 0, .9], base: [0xf0bdbb, .5, 0, .9], palate: [0xeda6ab, .42, 0, .9], steel: [0xb4b8bf, .27, 1, 1.5] }, fine = {}, plain = {};
  for (const k in LOOK) { const [color, roughness, metalness, envMapIntensity] = LOOK[k];
    fine[k] = wired(new T.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity, vertexColors: true }), true);
    plain[k] = wired(new T.MeshLambertMaterial({ color: metalness ? 0xa9adb3 : color, vertexColors: true }), false); }

  // ---------- the mouth. Lengths in the file are millimetres; the room is in metres.
  const mouth = new T.Group(), model = new T.Group(), part = {}; mouth.matrixAutoUpdate = false; model.scale.setScalar(.001); mouth.add(model); scene.add(mouth);
  let info;
  try {
    const [file, facts] = await Promise.all([new Promise((ok, no) => new T.GLTFLoader().load('model/room.glb?v=2', ok, undefined, no)), fetch('model/room.json?v=2').then(x => x.json())]); info = facts;
    for (const o of file.scene.children.slice()) if (o.isMesh) { o.userData.look = o.material.name; part[o.name] = o; model.add(o); }
    for (const name of ['teeth', 'gums', 'tongue', 'bases', 'hinge', 'slim']) if (!part[name]) throw new Error('missing ' + name);
  } catch (e) { say('no', 'The model of the mouth did not load. Check your connection and open the page again.'); return; }
  const shadow = new T.Mesh(new T.PlaneGeometry(2 * info.shadow.half, 2 * info.shadow.half).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.TextureLoader().load('model/room-shadow.png?v=2'), transparent: true, depthWrite: false, opacity: num('shade', .92) }));
  shadow.position.set(info.shadow.x, info.table + .12, info.shadow.z); model.add(shadow);

  // The owner's first try at AR ran at a fraction of a picture a second. So this page never starts with its best picture:
  // it starts cheap and adds one thing at a time, only while the phone still draws 28 pictures a second or more.
  // A step that costs too much is taken back and not tried again. Each step: what it is called, shining surfaces or plain, how big the picture is.
  const STEPS = [['plain surfaces, small picture', false, .6], ['shining surfaces, small picture', true, .6], ['shining surfaces, larger picture', true, .8], ['shining surfaces, full picture', true, 1]];
  const FIXED = Q.has('shot') || Q.has('plain') || Q.has('step');                      // for stills and for measuring: stay on one step
  let mode = Q.get('look') === 'dummy' ? 'dummy' : 'table', level = Q.has('plain') ? 0 : Q.has('step') ? num('step', 0) : Q.has('shot') ? 3 : 1, ceiling = STEPS.length - 1;
  function dress() {   // a table gets the whole teaching model and its shadow; a dummy has a head of its own, so it gets the jaws on thin plates and nothing else
    const t = mode === 'table'; part.bases.visible = part.hinge.visible = shadow.visible = t; part.slim.visible = !t;
    if (t) model.position.set(0, -info.table * .001, -.015); else model.position.set(0, -.030, -.012);   // on a table the spot is under the middle of the base; on a dummy it is the middle of the open mouth
    const set = STEPS[level][1] ? fine : plain; for (const k in part) part[k].material = set[part[k].userData.look]; even.intensity = STEPS[level][1] ? 0 : .8;
    $('onTable').setAttribute('aria-pressed', t); $('onDummy').setAttribute('aria-pressed', !t);
  }
  dress();

  // ---------- where the mouth is in the room
  // anchorM is where the phone says the anchor is right now (nothing special while there is no anchor).
  // offset is where the mouth sits seen from the anchor. The two together are where it is in the room.
  const anchorM = new T.Matrix4(), offset = new T.Matrix4(), wPos = new T.Vector3(), wQuat = new T.Quaternion(), _s = new T.Vector3(), _m = new T.Matrix4();
  let size = 1, wish = 1;                                                                      // size is what you see; wish is what the fingers ask for, before it snaps to life size
  function place() { offset.compose(wPos, wQuat, _s.setScalar(size)).premultiply(_m.copy(anchorM).invert()); }   // write wPos, wQuat and size down as seen from the anchor
  function read() { _m.multiplyMatrices(anchorM, offset).decompose(wPos, wQuat, _s); }                          // and read them back, after the anchor may have moved
  const ring = new T.Group(); ring.matrixAutoUpdate = false; ring.visible = false; scene.add(ring);            // shown under the mouth while it is not set down yet
  { const m = new T.MeshBasicMaterial({ color: 0xfbf8f1, transparent: true, opacity: .9, depthWrite: false }); ring.add(new T.Mesh(new T.RingGeometry(.052, .0545, 72).rotateX(-Math.PI / 2), m)); ring.children[0].position.z = -.005; }

  // ---------- before the camera: a slow turn on a pale table
  const orbit = { az: num('az', -32) * Math.PI / 180, el: num('el', 21) * Math.PI / 180, d: num('d', .5), auto: !Q.has('az'), x: 0, y: .036, z: -.01 };
  function aim() { const o = orbit, c = Math.cos(o.el); cam.position.set(o.x + o.d * c * Math.sin(o.az), o.y + o.d * Math.sin(o.el), o.z + o.d * c * Math.cos(o.az)); cam.lookAt(o.x, o.y, o.z); cam.updateMatrixWorld(); }
  function fit() {   // before the camera is open the words sit top left, so the model is shown lower on a phone and further right on a wide screen
    const w = innerWidth, h = innerHeight; if (r.xr.isPresenting) return; r.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * STEPS[level][2]); r.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 40 : 30;
    if (stage === 'preview' && !Q.has('centre')) w < h ? cam.setViewOffset(w, h, 0, -h * .13, w, h) : cam.setViewOffset(w, h, -w * .17, -h * .03, w, h); else cam.clearViewOffset();
    cam.updateProjectionMatrix(); }

  // ---------- fingers. On the phone they come from the AR itself, one ray into the room for each finger.
  // On a laptop, and if a phone should hand the touches to the page instead, they come from the page. Never both at once.
  const pointers = new Map(), ids = new WeakMap(); let nid = 0, selectAt = 0, prev = [], lastTap = 0, fingersFrom = '';
  const pad = $('pad');
  const down = e => { pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (stage === 'preview') orbit.auto = false; };
  const move = e => { const p = pointers.get(e.pointerId); if (!p) return;
    if (stage === 'preview') {   // one finger turns the model, two change how close you are
      if (pointers.size === 1) { orbit.az -= (e.clientX - p.x) * .008; orbit.el = clamp(orbit.el + (e.clientY - p.y) * .006, -.05, 1.35); }
      else { const o = [...pointers.values()].find(v => v !== p), a = Math.hypot(p.x - o.x, p.y - o.y), b = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (a > 8) orbit.d = clamp(orbit.d * a / b, .22, 1.2); }
    }
    p.x = e.clientX; p.y = e.clientY; };
  const lift = e => { pointers.delete(e.pointerId); };
  for (const el of [canvas, pad]) { el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', lift); el.addEventListener('pointercancel', lift); el.addEventListener('pointerleave', lift); }
  canvas.addEventListener('wheel', e => { e.preventDefault(); orbit.auto = false; orbit.d = clamp(orbit.d * Math.exp(e.deltaY * .001), .22, 1.2); }, { passive: false });
  for (const id of ['bar', 'count']) $(id).addEventListener('beforexrselect', e => e.preventDefault());   // a tap on a button is not a tap on the room

  const eyeM = new T.Matrix4(), eye = new T.Vector3(), eyeQ = new T.Quaternion(), eyeQi = new T.Quaternion(), fwd = new T.Vector3(), projI = new T.Matrix4(), UP = new T.Vector3(0, 1, 0);
  function collect(xf, ref) {
    const out = [];
    if (xf) for (const src of xf.session.inputSources) {
      if (src.targetRayMode !== 'screen') continue; const pose = xf.getPose(src.targetRaySpace, ref); if (!pose) continue;
      if (!ids.has(src)) ids.set(src, 'a' + (++nid)); const p = pose.transform.position, q = pose.transform.orientation;
      out.push({ id: ids.get(src), o: new T.Vector3(p.x, p.y, p.z), d: new T.Vector3(0, 0, -1).applyQuaternion(new T.Quaternion(q.x, q.y, q.z, q.w)) });
    }
    if (out.length) fingersFrom = 'the AR';
    else for (const [id, p] of pointers) { fingersFrom = 'the page';
      const d = new T.Vector3(p.x / innerWidth * 2 - 1, 1 - p.y / innerHeight * 2, .5).applyMatrix4(projI); d.normalize().applyQuaternion(eyeQ); out.push({ id: 'p' + id, o: eye.clone(), d }); }
    for (const f of out) { const c = f.d.clone().applyQuaternion(eyeQi); f.sx = c.x / -c.z; f.sy = c.y / -c.z; }   // where the finger is on the picture, in a measure that does not care about the size of the screen
    return out;
  }
  const _n = new T.Vector3(), _v = new T.Vector3();
  function onPlane(f, n, point, out) { const k = f.d.dot(n); if (Math.abs(k) < .07) return null; const t = _v.copy(point).sub(f.o).dot(n) / k; return t > .02 && t < 6 ? out.copy(f.d).multiplyScalar(t).add(f.o) : null; }

  // ---------- the state of things
  let stage = 'preview', held = true, shown = false, seen = 0, session = null, hitSource = null, probe = null, anchor = null, anchorLive = false, anchorTry = 0, anchorSaid = '';
  let drag = null, twist = null;
  fit(); addEventListener('resize', fit);
  const REHEARSE = Q.has('rehearse'), CARRY = { table: .40, dummy: .25 };
  const hitM = new T.Matrix4(), hitPos = new T.Vector3(), _q = new T.Quaternion(), _e = new T.Euler();
  const snap = w => Math.abs(w - 1) < .13 ? 1 : w;

  function letGo() { read(); anchorTry++; if (anchor) { try { anchor.delete(); } catch (e) {} } anchor = null; anchorLive = false; anchorM.identity(); place(); }
  function pickUp() { letGo(); held = true; shown = false; drag = twist = null; buttons(); }
  function setDown(xf, ref, hit) {
    held = false; ring.visible = false; drag = twist = null; buttons(); if (!xf) return;
    const my = ++anchorTry; let asked = null; anchorSaid = 'not offered by this phone';
    try { if (hit && hit.createAnchor) asked = hit.createAnchor(); else if (xf.createAnchor) asked = xf.createAnchor(new XRRigidTransform({ x: wPos.x, y: wPos.y, z: wPos.z, w: 1 }, { x: wQuat.x, y: wQuat.y, z: wQuat.z, w: wQuat.w }), ref); } catch (e) { anchorSaid = 'refused'; }
    if (asked) { anchorSaid = 'asked for'; asked.then(a => { if (my !== anchorTry) { try { a.delete(); } catch (e) {} return; } anchor = a; anchorLive = false; anchorSaid = 'given'; }, () => { if (my === anchorTry) anchorSaid = 'refused'; }); }
  }
  function buttons() { $('lift').hidden = held; $('life').hidden = held || size === 1; }
  function setMode(m) { if (m === mode) return; mode = m; dress(); if (stage === 'room') { size = wish = 1; pickUp(); } }
  $('onTable').addEventListener('click', () => setMode('table')); $('onDummy').addEventListener('click', () => setMode('dummy'));
  $('lift').addEventListener('click', pickUp);
  $('life').addEventListener('click', () => { read(); size = wish = 1; place(); buttons(); });
  $('exit').addEventListener('click', () => { if (session) session.end(); else leaveRoom(); });
  $('count').addEventListener('click', () => { const f = $('facts'); f.hidden = !f.hidden; $('count').setAttribute('aria-expanded', !f.hidden); tell(); });

  // ---------- keeping up: count the pictures every second, climb a step after two good seconds, fall back a step after two bad ones
  let n = 0, since = 0, good = 0, bad = 0, settle = 2, pictures = 0, lightSaid = 'not read', surfaceSaid = 'not found yet';
  function step(to) { level = to; good = bad = 0; settle = 1; dress(); fit(); }   // the second after a change does not count: the phone is busy preparing the new surfaces
  function count(now) {
    n++; if (!since) since = now; if (now - since < 1000) return;
    pictures = Math.round(n * 1000 / (now - since)); n = 0; since = now; say('count', pictures + ' pictures a second');
    if (FIXED || document.hidden) { }
    else if (settle > 0) settle--;
    else if (pictures >= 28) { bad = 0; if (++good >= 2 && level < ceiling) step(level + 1); }
    else if (pictures < 24) { good = 0; if (++bad >= 2 && level > 0) { ceiling = level - 1; step(level - 1); } }
    else good = bad = 0;
    tell();
  }
  function tell() {   // what the phone reports, in words the owner can read out or send as a screenshot
    if (!$('facts').hidden) say('facts', ['Surface: ' + (hitSource || REHEARSE ? surfaceSaid : 'this phone does not look for one'), 'Anchor: ' + (held ? 'not set down yet' : (anchorSaid || 'none') + (anchorLive ? ' and followed' : '')),
      'Room light: ' + lightSaid, 'Picture: ' + STEPS[level][0] + (level === 0 && bad >= 2 ? ', and still too slow' : level === ceiling && ceiling < STEPS.length - 1 ? ' (more was too slow)' : ''), 'Fingers: ' + (fingersFrom || 'none yet')].join('\n'));
  }

  // ---------- one picture
  let last = 0; const tint = new T.Color(1, 1, 1), _c = new T.Color(), _w = new T.Vector3();
  function frame(now, xf) {
    const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; count(now);
    if (stage === 'preview') { if (orbit.auto) orbit.az += dt * .14; aim(); anchorM.identity(); wPos.set(0, 0, 0); wQuat.identity(); size = 1; place(); mouth.matrix.copy(offset); mouth.visible = true; r.render(scene, cam); return; }

    if (session && !xf) return;   // the camera is opening: nothing to draw yet
    // where the phone is, and what it sees of the room
    let hit = null, ref = null;
    if (xf) {
      ref = r.xr.getReferenceSpace(); const vp = xf.getViewerPose(ref); if (!vp) { r.render(scene, cam); return; }   // the phone has lost the room for this picture: draw the last one again
      eyeM.fromArray(vp.transform.matrix); projI.fromArray(vp.views[0].projectionMatrix).invert();
      for (const v of vp.views) if (v.requestViewportScale) v.requestViewportScale(STEPS[level][2]);   // how big a picture the phone draws, of the most this page ever asks for
      if (hitSource) { const res = xf.getHitTestResults(hitSource), pose = res.length ? res[0].getPose(ref) : null; if (pose) { hit = res[0]; hitM.fromArray(pose.transform.matrix); } }
      if (anchor) { let pose = null; try { if (!xf.trackedAnchors || xf.trackedAnchors.has(anchor)) pose = xf.getPose(anchor.anchorSpace, ref); } catch (e) {}
        if (pose) { if (!anchorLive) { read(); anchorM.fromArray(pose.transform.matrix); place(); anchorLive = true; } else anchorM.fromArray(pose.transform.matrix); } }
      if (probe) roomLight(xf.getLightEstimate(probe), dt);
    } else {   // rehearsing on a laptop: the pretend phone is the camera, and the pretend table is the ground
      aim(); eyeM.copy(cam.matrixWorld); projI.copy(cam.projectionMatrixInverse);
      const f = { o: cam.position, d: _w.set(0, 0, -1).applyQuaternion(cam.quaternion) }; if (onPlane(f, UP, _v.set(0, 0, 0).clone(), hitPos)) { hit = {}; hitM.makeTranslation(hitPos.x, 0, hitPos.z); }
    }
    eyeM.decompose(eye, eyeQ, _s); eyeQi.copy(eyeQ).invert(); fwd.set(0, 0, -1).applyQuaternion(eyeQ);
    if (hit) surfaceSaid = 'found';

    // fingers: was there a tap, and who is still touching
    const fingers = collect(xf, ref); let tapped = false, ended = false;
    for (const f of fingers) { const p = prev.find(o => o.id === f.id); f.t0 = p ? p.t0 : now; f.x0 = p ? p.x0 : f.sx; f.y0 = p ? p.y0 : f.sy; f.far = Math.max(p ? p.far : 0, Math.hypot(f.sx - f.x0, f.sy - f.y0)); f.many = (p && p.many) || fingers.length > 1; }
    for (const p of prev) if (!fingers.some(f => f.id === p.id)) { ended = true; if (!p.many && now - p.t0 < 380 && p.far < .04) tapped = true; }
    if (selectAt) { if (!ended && !prev.length && !fingers.length) tapped = true; selectAt = 0; }   // a tap so short that no picture saw the finger
    prev = fingers; if (tapped && now - lastTap < 420) tapped = false; if (tapped) lastTap = now;

    if (held) {
      // not set down yet: over a table the mouth follows your aim on the surface; for a dummy, or where no surface can be found, it rides in front of the phone
      const onSurface = mode === 'table' && (hitSource || !xf);
      if (onSurface) {
        if (hit) { hitPos.setFromMatrixPosition(hitM); const yaw = Math.atan2(eye.x - hitPos.x, eye.z - hitPos.z); _q.setFromEuler(_e.set(0, yaw, 0));
          if (shown) { wPos.lerp(hitPos, .45); wQuat.slerp(_q, .3); } else { wPos.copy(hitPos); wQuat.copy(_q); } shown = true; seen = now; }
        else if (now - seen > 700) shown = false;   // the surface may drop out for a few pictures; do not blink
      } else {
        wPos.copy(fwd).multiplyScalar(CARRY[mode]).add(eye); if (mode === 'dummy') wQuat.copy(eyeQ); else { wPos.y -= .06; wQuat.setFromEuler(_e.set(0, Math.atan2(eye.x - wPos.x, eye.z - wPos.z), 0)); } shown = true;
      }
      anchorM.identity(); place(); ring.visible = shown && onSurface;
      if (ring.visible) ring.matrix.compose(wPos, wQuat, _s.setScalar(size));
      if (tapped && shown) setDown(xf, ref, onSurface ? hit : null);
    } else {
      read();
      const flat = mode === 'table';
      if (fingers.length === 1) {   // one finger slides it: along the table, or, for a dummy, across the picture
        const f = fingers[0];
        if (!drag || drag.id !== f.id) { drag = { id: f.id, n: flat ? UP.clone() : fwd.clone().negate(), at: wPos.clone(), grab: new T.Vector3(), ok: false }; drag.ok = !!onPlane(f, drag.n, drag.at, drag.grab); drag.grab.sub(wPos).negate(); }
        else if (drag.ok && onPlane(f, drag.n, drag.at, _w) && _w.add(drag.grab).distanceTo(wPos) < .6) wPos.copy(_w);
        twist = null;
      } else if (fingers.length === 2) {   // two fingers turn it, and change its size once they clearly mean to
        const [a, b] = fingers[0].id < fingers[1].id ? fingers : [fingers[1], fingers[0]], ang = Math.atan2(b.sy - a.sy, b.sx - a.sx), gap = Math.hypot(b.sx - a.sx, b.sy - a.sy);
        if (!twist || twist.a !== a.id || twist.b !== b.id) twist = { a: a.id, b: b.id, ang, gap, q: wQuat.clone(), wish, axis: flat ? UP.clone() : _n.copy(eye).sub(wPos).normalize().clone(), sizing: false };
        else { let da = ang - twist.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); wQuat.setFromAxisAngle(twist.axis, da).multiply(twist.q);
          const k = twist.gap > .01 ? gap / twist.gap : 1; if (Math.abs(k - 1) > (flat ? .1 : .2)) twist.sizing = true; if (twist.sizing) { wish = clamp(twist.wish * k, .5, 6); size = snap(wish); } }
        drag = null;
      } else { drag = twist = null; }
      place(); buttons();
    }
    mouth.visible = shown || !held; mouth.matrix.multiplyMatrices(anchorM, offset);
    hint(xf);
    r.render(scene, cam);
  }

  function hint(xf) {
    if (!held) return say('tip', size !== 1 ? 'This is ' + (size < 1 ? 'smaller than life size.' : (Math.round(size * 10) / 10) + ' times life size.') : mode === 'table' ? 'One finger slides it. Two fingers turn and resize it.' : 'One finger nudges it. Two fingers turn it.');
    if (mode === 'dummy') return say('tip', 'Hold the mouth over the dummy\u2019s mouth until it fits, then tap.');
    if (xf && !hitSource) return say('tip', 'Carry the mouth to where it should stand, then tap.');
    say('tip', shown ? 'Tap to leave the mouth here.' : 'Move the phone slowly over the table until the mouth appears.');
  }

  // ---------- the light of the real room. The phone gives the average light around it and where the brightest light comes from.
  // The model is dimmed and tinted to the first, and the lamp is turned to the second. Both move slowly, so nothing flickers.
  function roomLight(le, dt) {
    if (!le) return; const sh = le.sphericalHarmonicsCoefficients, k = 1 - Math.exp(-dt * 2.5);
    if (sh && sh.length >= 3) { const R = Math.max(0, sh[0]), G = Math.max(0, sh[1]), B = Math.max(0, sh[2]), lum = .2126 * R + .7152 * G + .0722 * B, top = Math.max(R, G, B, 1e-4);
      const bright = clamp(.282 * lum * 1.25, .5, 1.12);                                    // never so dark or so bright that the model is lost, whatever the phone reports
      _c.setRGB(R / top, G / top, B / top).lerp(_c.clone().setRGB(1, 1, 1), .45).multiplyScalar(bright); tint.lerp(_c, k); roomTint.value.copy(tint);
      lightSaid = 'read, ' + (.282 * lum).toFixed(2); shadow.material.opacity = clamp(.55 + .4 * bright, .6, .95); }
    const d = le.primaryLightDirection; if (d && d.y > .15) { lampWay.lerp(_w.set(d.x, d.y, d.z).normalize(), k).normalize(); lamp.position.copy(lampWay); }
  }

  // ---------- into the room and out again
  function enterRoom() { stage = 'room'; $('intro').hidden = true; $('ui').hidden = false; canvas.style.cursor = 'default'; fit(); pointers.clear(); prev = []; size = wish = 1; held = true; shown = false; surfaceSaid = 'not found yet'; buttons(); if (!FIXED) { ceiling = STEPS.length - 1; step(0); settle = 2; } }   // with the camera open, begin at the cheapest step
  function leaveRoom() {
    r.xr.enabled = false; session = null; hitSource = null; probe = null; anchor = null; anchorLive = false; anchorTry++; ring.visible = false; roomTint.value.setRGB(1, 1, 1); tint.setRGB(1, 1, 1);
    stage = 'preview'; $('ui').hidden = true; $('intro').hidden = false; canvas.style.cursor = 'grab'; pointers.clear(); good = bad = 0; settle = 2; fit(); r.setAnimationLoop(frame);
  }
  $('start').addEventListener('click', async () => {
    if (REHEARSE) { orbit.auto = false; orbit.el = .5; orbit.d = .55; return enterRoom(); }
    let s; try { s = await navigator.xr.requestSession('immersive-ar', { optionalFeatures: ['hit-test', 'anchors', 'light-estimation', 'dom-overlay'], domOverlay: { root: $('ui') } }); }
    catch (e) { return say('no', 'The camera did not open. If the phone asked for the camera, allow it and tap again.'); }
    session = s; s.addEventListener('end', leaveRoom); s.addEventListener('select', () => { selectAt = performance.now(); });
    r.xr.enabled = true; r.xr.setReferenceSpaceType('local'); r.xr.setFramebufferScaleFactor(.75); enterRoom();
    try { await r.xr.setSession(s); } catch (e) { say('no', 'The camera opened, but the picture did not start: ' + e.message); try { s.end(); } catch (x) {} return; }
    try { hitSource = await s.requestHitTestSource({ space: await s.requestReferenceSpace('viewer') }); } catch (e) { hitSource = null; }
    try { probe = s.requestLightProbe ? await s.requestLightProbe() : null; } catch (e) { probe = null; }
    lightSaid = probe ? 'asked for' : 'not offered by this phone';
  });
  if (REHEARSE) addEventListener('keydown', e => { const o = orbit, s = e.shiftKey; if (e.key === 'ArrowLeft') s ? o.x -= .02 : o.az -= .06; if (e.key === 'ArrowRight') s ? o.x += .02 : o.az += .06; if (e.key === 'ArrowUp') s ? o.z -= .02 : o.el = clamp(o.el + .05, .05, 1.4); if (e.key === 'ArrowDown') s ? o.z += .02 : o.el = clamp(o.el - .05, .05, 1.4); });

  for (const k in part) part[k].material = plain[part[k].userData.look]; r.compile(scene, cam); dress(); r.compile(scene, cam);   // prepare both sets of surfaces now, so a change of step later does not stall a picture
  r.setAnimationLoop(frame);
  const can = REHEARSE || (navigator.xr && await navigator.xr.isSessionSupported('immersive-ar').catch(() => false));
  if (can) $('start').hidden = false;
  else { say('lead', 'This is the mouth from the game as a teaching model. Turn it with a finger.'); say('no', 'To stand it on your own table, open this page in Chrome on an Android phone. This browser cannot place things in the camera picture.'); }
  if (Q.has('shot')) document.title = 'ready';
  if (REHEARSE) window.__room = { orbit, enterRoom, setMode, state: () => ({ stage, held, shown, size, mode, level, ceiling, pictures, wPos: wPos.toArray(), wQuat: wQuat.toArray() }), r, scene, cam, step };
})();
