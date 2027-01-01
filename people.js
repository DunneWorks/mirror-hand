// Mirror Hand: the patient in the chair.
// Why it exists: the game used to open on teeth and gum lying alone on a tray, and that looked like a body part. Now somebody sits in your chair.
// You swipe to the next patient, you tap the mouth, and the view flies into the smile until the white of a tooth fills the screen. Behind that white the game
// changes over to the detailed teeth, so you never see the simple mouth and the detailed one next to each other.
// The people are made in Blender by model/people.py. All eight share one body and one chair; only the head, the skin and the jumper change.
window.makePeople = async (T, o) => {
  'use strict';
  const V = (x, y, z) => new T.Vector3(x, y, z), col = h => new T.Color(h).convertSRGBToLinear(), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => t * t * (3 - 2 * t);
  const file = await new Promise((ok, no) => new T.GLTFLoader().load('model/people.glb?v=24', ok, undefined, no));
  // in the order of the patients in game.js. fidget: how restless they sit there
  const WHO = [['anna', 0xe0a030, 0xf2a890, 0], ['jonas', 0xf0eee8, 0xdc957c, .2], ['marta', 0x7fb0de, 0xf4ac9a, .1], ['paul', 0x2c5f9a, 0xe69984, 1], ['lea', 0xd9634a, 0x8a4e38, 0], ['erik', 0x3f9f7c, 0xefa28a, .1], ['rosa', 0x6f5fae, 0xdc8f78, .2], ['karl', 0x8d6a45, 0xeb9f8d, .3]];
  const toy = () => { const m = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0, envMapIntensity: .55 });
    // colours are saved as you see them, and the fourth number says how matt the spot is. Light goes a little way around the edge, as on soft vinyl.
    m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= pow( vColor.rgb, vec3( 2.2 ) ); diffuseColor.rgb = max( vec3( 0. ), mix( vec3( dot( diffuseColor.rgb, vec3( .3, .59, .11 ) ) ), diffuseColor.rgb, 1.22 ) ) * .94;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vColor.a;')
      .replace('#include <lights_physical_pars_fragment>', T.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', 'reflectedLight.directDiffuse += mix( irradiance, directLight.color * saturate( ( dot( geometry.normal, directLight.direction ) + .3 ) / 1.3 ), .5 ) * BRDF_Lambert( material.diffuseColor );')); };
    return m; };
  // the jumpers are knitted: rows of small V-shaped stitches, painted as heights for the light to catch on. Skin, hair and chair stay smooth, so you can tell the materials apart.
  const knit = (() => { const c = document.createElement('canvas'), N = 64; c.width = c.height = N; const x = c.getContext('2d'), im = x.createImageData(N, N); for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k += 4) { const u = i / N, v = j / N, s = Math.abs(u - .5) * 2, f = ((v + s * .55) % 1 + 1) % 1, h = Math.pow(Math.max(0, Math.sin(Math.PI * f)), .6) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, s * 1.0 + .0))), .5); im.data[k] = im.data[k + 1] = im.data[k + 2] = 60 + 190 * h; im.data[k + 3] = 255; } x.putImageData(im, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; })();
  // A patient with a photograph sits there as a real person instead. The pictures are generated, nobody in them exists. mouth: where the lips are, as a part of the
  // width and the height; face: from the lips to the edge of the face, as a part of the height. If a picture does not load, the modelled patient sits there as before.
  const PHOTOS = { anna: { src: 'people/anna.webp?v=26', mouth: [.571, .3745], face: .075 }, paul: { src: 'people/paul.webp?v=26', mouth: [.573, .385], face: .075 } };
  const photo = await Promise.all(WHO.map(async ([k]) => { const p = PHOTOS[k]; if (!p || !o.photos) return null; const img = new Image(); img.alt = ''; img.draggable = false; img.decoding = 'sync'; 
    if (!await new Promise(ok => { img.onload = () => ok(true); img.onerror = () => ok(false); setTimeout(() => ok(false), 8000); img.src = p.src; })) return null; o.photos.appendChild(img); return { img, w: img.naturalWidth, h: img.naturalHeight, mouth: p.mouth, face: p.face, op: 0 }; }));
  const plain = toy(), cloth = toy(), hand = toy(), scene = new T.Scene(), cam = new T.PerspectiveCamera(20, 1, .1, 200), TAN = Math.tan(Math.PI / 18); scene.environment = o.environment;
  scene.add(new T.HemisphereLight(0xffffff, 0x9fb4b0, .5));
  const key = new T.DirectionalLight(0xfff4e6, 1.25); key.position.set(-6, 11, 11); key.target.position.set(0, -1.5, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0008; key.shadow.normalBias = .07; key.shadow.radius = 5;
  Object.assign(key.shadow.camera, { left: -3.6, right: 3.6, top: 3.4, bottom: -4.4, near: 6, far: 30 }); scene.add(key, key.target);
  const all = new T.Group(), chair = new T.Group(), neck = new T.Group(), inner = new T.Group(), mouth = new T.Object3D(), part = {};
  for (const n of file.scene.children.slice()) { part[n.name] = n; n.material = n.name === 'cloth' ? cloth : n.name === 'hands' ? hand : plain; n.castShadow = n.receiveShadow = true; }
  // the stitches are laid on from three sides, front, side and above, and each spot takes the one it faces. So they stay the same size on the chest, on the sleeves and on the shoulders.
  cloth.bumpMap = knit; cloth.bumpScale = .011; { const base = cloth.onBeforeCompile; cloth.onBeforeCompile = sh => { base(sh);
    sh.vertexShader = 'varying vec3 atP; varying vec3 atN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n atP = position; atN = normal;');
    sh.fragmentShader = 'varying vec3 atP; varying vec3 atN;\n' + sh.fragmentShader.replace('#include <bumpmap_pars_fragment>', T.ShaderChunk.bumpmap_pars_fragment.replace('vec2 dHdxy_fwd() {', `float stitch( vec3 p ) { vec3 w = pow( abs( normalize( atN ) ), vec3( 5. ) ); w /= w.x + w.y + w.z; return bumpScale * ( texture2D( bumpMap, p.zy * vec2( 11., 9. ) ).x * w.x + texture2D( bumpMap, p.xz * vec2( 11., 9. ) ).x * w.y + texture2D( bumpMap, p.xy * vec2( 11., 9. ) ).x * w.z ); }
      vec2 dHdxy_fwd() { float here = stitch( atP ); return vec2( stitch( atP + dFdx( atP ) ) - here, stitch( atP + dFdy( atP ) ) - here ); }
      vec2 dHdxy_old() {`)); }; }
  neck.position.set(0, -1.3, -.1); inner.position.set(0, 1.3, .1); mouth.position.set(0, -.76, .96); inner.add(mouth); neck.add(inner); chair.add(neck, part.cloth, part.hands, part.chair); chair.rotation.x = -.46; all.add(chair); part.foot.position.y += .9; part.foot.position.z += 2.4; all.add(part.foot); scene.add(all);
  for (const [k] of WHO) { const l = ['head_', 'eyes_', 'shut_', 'open_'].map(n => part[n + k]), [, e, , o2] = l; for (const n of l) n.visible = n.castShadow = false; l[0].castShadow = true; e.userData.y = e.scale.y; o2.userData.s = o2.scale.x; o2.userData.z = o2.position.z; inner.add(...l); }
  // the mouth is closed until you tap it: k goes from 0, closed, to 1, open
  const open = k => { const n = WHO[who][0], m2 = part['open_' + n]; part['shut_' + n].visible = k < .12; m2.visible = k >= .12; m2.scale.set(m2.userData.s * (.72 + .28 * k), m2.userData.s * k, m2.userData.s); m2.position.z = m2.userData.z + .05 * (1 - k); };
  let now = 0, who = -1, next = -1, side = 0, slide = 1, half = 0, turn = 0, turnV = 0, held = false, blink = 2, fly = -1, done = null, veilK = 0, face = -1, from = -1, come = 1, way = 1, a = 120, b = 480, A = 120, B = 480, was = '', away = 0;
  const pos = V(0, 0, 0), tgt = V(0, 0, 0), m = V(0, 0, 0), q = V(0, 0, 0), up = V(0, 0, 0), e = V(0, 0, 0);
  function wear(i) { if (who >= 0) for (const n of ['head_', 'eyes_', 'shut_', 'open_']) part[n + WHO[who][0]].visible = false; who = i; const [k, c, s] = WHO[i]; part['head_' + k].visible = part['eyes_' + k].visible = true; open(0); cloth.color.copy(col(c)).multiplyScalar(.5); hand.color.copy(col(s)); blink = 1.2; }
  // how a photograph lies on the screen: it covers it, a little larger than needed, with the mouth as near to the middle of the free part as the picture allows
  const frameOf = (p, w, h) => { const s = Math.max(Math.min(w, h * .6) * 1.05 / p.w, h * 1.05 / p.h), W = s * p.w, H = s * p.h, x = W >= w ? clamp(w / 2 - p.mouth[0] * W, w - W, 0) : (w - W) / 2, y = clamp((A + B) / 2 + p.face * H * .3 - p.mouth[1] * H, h - H, 0);
    return { s, x, y, W, mx: x + p.mouth[0] * W, my: y + p.mouth[1] * H, r: p.face * H }; };
  function pictures(rt, mode, w, h) {
    if (!o.photos) return; const top = mode === 'chair' ? photo[face] : null; let most = 0;
    if (mode !== 'chair') { come = 1; from = -1; } if (come < 1) { come = Math.min(1, come + rt / .42); if (come >= 1) from = -1; } const gone = ease(come), old = from >= 0 ? photo[from] : null;
    for (const p of photo) if (p) { if (mode !== 'chair') p.op = 0; else if (old && (p === top || p === old)) p.op = 1; else if (p === top) p.op = veilK >= 1 || o.calmer.matches || now < .1 ? 1 : Math.min(1, p.op + rt * 3.6); else if (!top || top.op >= 1) p.op = Math.max(0, p.op - (top ? 1 : rt * 3.6));
      p.img.style.opacity = Math.max(.002, ease(p.op)).toFixed(3);   // never quite 0: then the phone keeps the picture ready, and it does not flash when it comes in
      p.img.style.zIndex = p === top ? 2 : 1; most = Math.max(most, p.op); if (!p.op) continue;
      const f = frameOf(p, w, h); let z = 1, mx = f.mx + turn * w * .03, my = f.my; const aside = old ? way * f.W * (p === top ? 1 - gone : p === old ? -gone : 0) : 0;
      if (p === top && fly >= 0) { const k = ease(fly); z = Math.pow(4.4, k); mx += (w / 2 - mx) * Math.min(1, k * 1.2); my += (h / 2 - my) * Math.min(1, k * 1.2); }
      p.img.style.transform = 'translate(' + (mx + aside - (f.mx - f.x) * z).toFixed(2) + 'px,' + (my - (f.my - f.y) * z).toFixed(2) + 'px) scale(' + (f.s * z).toFixed(4) + ')'; p.img.className = f.W < w ? 'soft' : ''; }
    o.photos.hidden = most <= 0; o.photos.style.backgroundColor = 'rgba(200,211,207,' + ease(most).toFixed(3) + ')'; }
  // while you look at the whole mouth, the photograph is the wall behind the table, a little out of focus, and it fades when you lean in
  const back = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { map: { value: null }, box: { value: new T.Vector4() }, k: { value: 1 } },
    vertexShader: 'varying vec2 at; void main() { at = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0., 1. ); }',
    fragmentShader: 'uniform sampler2D map; uniform vec4 box; uniform float k; varying vec2 at; void main() { vec2 p = box.xy + at * box.zw; vec2 e = smoothstep( vec2( 0. ), vec2( .09, .001 ), p ) * smoothstep( vec2( 0. ), vec2( .09, .001 ), 1. - p ); gl_FragColor = vec4( mix( texture2D( map, p, 1.9 ).rgb, vec3( .80, .85, .83 ), .14 ), k * ( box.z > 1. ? e.x : 1. ) ); }' })), backScene = new T.Scene(), backCam = new T.Camera(); back.frustumCulled = false; backScene.add(back);
  function behind(w, h) {   // as large as on the start screen, with the head just under the words. Closer than that, a face cut off by the table above a row of teeth looks eerie
    const p = photo[face]; if (!p.tex) { p.tex = new T.Texture(p.img); p.tex.generateMipmaps = true; p.tex.minFilter = T.LinearMipmapLinearFilter; p.tex.anisotropy = 4; p.tex.needsUpdate = true; } const u = back.material.uniforms; u.map.value = p.tex; u.k.value = ease(1 - away);
    const s = Math.min(w, h * .6) * 1.05 / p.w, W = s * p.w, H = s * p.h, x = W >= w ? clamp(w / 2 - p.mouth[0] * W, w - W, 0) : (w - W) / 2, y = Math.min(0, A + 4 - (p.mouth[1] - p.face * 1.4) * H);
    u.box.value.set(-x / W, 1 - (h - y) / H, w / W, h / H); }
  const me = { scene, cam, key, get photo() { return face >= 0 && !!photo[face]; }, backScene, backCam, get flying() { return fly >= 0; }, get who() { return face; }, get covered() { return face >= 0 && !!photo[face] && photo[face].op >= 1; }, get sliding() { return slide < 1; },
    // the next patient: this one leaves to one side, the other comes in from the other side
    show(i, push) { if (fly >= 0) return; const was = face; face = i;
      if (photo[i] && was >= 0 && photo[was] && was !== i && push && !o.calmer.matches) { from = was; come = 0; way = push; } else if (was !== i) { from = -1; come = 1; }   // from one photograph to the next they slide, like pictures you swipe. Faded, one face would melt into the other
      if (photo[i] && who >= 0) { if (slide < 1) { if (!half) wear(next); slide = 1; all.position.x = 0; } return; }   // the photograph fades in over whoever was there
      if (who < 0 || photo[i] || (was >= 0 && photo[was]) || !push || o.calmer.matches) { wear(i); slide = 1; half = 1; all.position.x = 0; return; } if (i === who && slide >= 1) return; next = i; side = push; slide = 0; half = 0; },
    area(top, bottom) { a = top; b = bottom; },     // the part of the screen the words leave free
    drag(dx) { held = true; turnV = 0; turn = clamp(turn + dx * .006, -.7, .7); }, drop() { held = false; },
    // is this spot on the face? The whole face counts, because a small target is hard to hit with a thumb
    hit(x, y, w, h) { if (fly >= 0 || slide < 1 || come < 1) return false; if (photo[face]) { const f = frameOf(photo[face], w, h); return Math.hypot(x - f.mx, y - (f.my - f.r * .5)) < Math.max(44, f.r * 1.35); } mouth.getWorldPosition(m).project(cam); q.set(0, .7, 0); inner.localToWorld(q).project(cam); const mx = (m.x + 1) / 2 * w, my = (1 - m.y) / 2 * h, size = Math.max(44, Math.abs((1 - q.y) / 2 * h - my)); return Math.hypot(x - mx, y - (my - size * .35)) < size * .95; },
    go(then) { if (fly >= 0) return; come = 1; from = -1; if (slide < 1 && half === 0) wear(next); slide = 1; all.position.x = 0; done = then; if (o.calmer.matches) { me.land(); return; } fly = 0; },
    land() { fly = -1; veilK = 1; const f = done; done = null; if (f) f(); },
    hide() { away = 1; },   // after the flight they are not there at first, and then come up behind the table
    back() { fly = -1; done = null; veilK = 1; turn = turnV = 0; },
    // mode: 'chair' on the start screen, 'visit' while you look at the whole mouth (they sit behind the table and watch), '' when you are at the teeth
    get seen() { return who >= 0 && away < 1; },
    // real: how long the last picture really took. The flight and the white go by that, so a slow phone does not stay white for longer
    step(dt, mode, w, h, real) { now += dt; const rt = Math.min(.25, real || dt); const on = mode === 'chair' || away < 1 || mode; if (mode === 'chair') away = 0; else away = clamp(away + (mode ? -dt : dt) * 2.6, 0, 1);
      if (mode === 'visit') { const t = document.getElementById('hint').getBoundingClientRect(), top = Math.max(t.bottom, 62) + 8; a = top; b = top + Math.max(46, h * (.5 - 14.8 / Math.max(41 * h / w, 56)) - top) * 1.3; }   // from under the sentence down to the far edge of the table
      { const k = was !== mode || away >= 1 ? 1 : 1 - Math.exp(-dt * 8); A += (a - A) * k; B += (b - B) * k; was = mode; }
      if (fly >= 0) { fly = Math.min(1, fly + rt / .95); veilK = ease(clamp((fly - .36) / .34, 0, 1)); if (fly >= .72) me.land(); }   // the screen is white now, so the teeth can come
      else if (veilK > 0) veilK = Math.max(0, veilK - rt * 2.2);
      const op = ease(veilK).toFixed(3); if (o.veil.style.opacity !== op) { o.veil.style.opacity = op; o.veil.hidden = veilK <= 0; }
      if (!held) { turnV += (-turn * 40 - turnV * 9) * dt; turn += turnV * dt; }
      pictures(rt, mode, w, h); if (photo[face] && mode !== 'chair' && away < 1) behind(w, h);
      if (!on || who < 0) { o.ring.hidden = true; return; }
      if (slide < 1) { slide = Math.min(1, slide + dt / .62); if (slide >= .42 && !half) { half = 1; wear(next); } all.position.x = half ? side * 7.5 * Math.pow(1 - (slide - .42) / .58, 3) : -side * 7.5 * Math.pow(slide / .42, 2); }
      const f = WHO[who][3], still = o.calmer.matches ? 0 : 1, br = Math.sin(now * (1.5 + f)) * still;
      all.rotation.y = turn * .8; part.cloth.position.z = part.cloth.userData.z + .012 * br; part.hands.position.y = part.hands.userData.y + .010 * br;
      neck.rotation.set(.20 + .018 * br, turn * .35 + still * (.07 * Math.sin(now * .55) + f * .10 * Math.sin(now * 1.7) * Math.sin(now * .43)), (who % 2 ? -.045 : .05) * (1 - f) + still * (.03 * Math.sin(now * .4) + f * .02 * Math.sin(now * 2.3)));
      open(fly >= 0 ? ease(clamp(fly / .34, 0, 1)) : 0);
      blink -= dt; if (blink < -.16) blink = (2.2 + Math.random() * 3) * (1 - .5 * f); const ey = part['eyes_' + WHO[who][0]]; ey.scale.y = ey.userData.y * (blink < 0 && still ? Math.max(.08, Math.abs(blink + .08) / .08) : 1);
      scene.updateMatrixWorld();
      // where you stand: the head and the bib fill what the words leave free
      const per = mode === 'chair' ? Math.max(4.15 / Math.max(120, B - A), 4.7 / w) : 4.15 / (B - A), el = .24, d = per * h / (2 * TAN); cam.aspect = w / h; cam.updateProjectionMatrix();
      e.set(0, Math.sin(el), Math.cos(el)); up.set(0, Math.cos(el), -Math.sin(el)); tgt.set(0, -.62, 0).addScaledVector(up, -(h / 2 - (A + B) / 2) * per); if (away > 0) tgt.addScaledVector(up, ease(away) * 5.2);   // they sink behind the table
      pos.copy(tgt).addScaledVector(e, d);
      mouth.getWorldPosition(m);
      if (fly >= 0) { const k = fly * fly * (3 - 2 * fly), zoom = Math.pow(.85 / d, k); q.set(0, .08, 1).normalize(); e.lerp(q, k).normalize(); tgt.lerp(m, Math.min(1, ease(Math.min(1, fly * 1.5)))); pos.copy(tgt).addScaledVector(e, d * zoom); }
      cam.position.copy(pos); cam.lookAt(tgt); cam.updateMatrixWorld();
      // a quiet ring on the mouth says where to tap
      const show = mode === 'chair' && fly < 0 && slide >= 1 && come >= 1 && o.canTap(); o.ring.hidden = !show; if (show && photo[face]) { const f = frameOf(photo[face], w, h); o.ring.style.transform = 'translate(' + (f.mx + turn * w * .03).toFixed(1) + 'px,' + f.my.toFixed(1) + 'px) scale(' + clamp(f.r * .95 / 58, .6, 1.15).toFixed(3) + ')'; } else if (show) { m.project(cam); o.ring.style.transform = 'translate(' + ((m.x + 1) / 2 * w).toFixed(1) + 'px,' + ((1 - m.y) / 2 * h).toFixed(1) + 'px) scale(' + clamp(1.02 / per / 58, .55, 1.15).toFixed(3) + ')'; } } };
  part.cloth.userData.z = part.cloth.position.z; part.hands.userData.y = part.hands.position.y;
  return me;
};
