// 3D world: schools as buildings on a meadow, students as little people in a classroom.
// Knows nothing about the app: it receives plain data and draws it. Names and controls are HTML on top of the canvas,
// so they stay sharp, focusable and readable by a screen reader.
(() => {
  const { hash } = Core;
  const slots = {}; // one WebGL context for the page and one for the open panel, reused across renders
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');
  let T, mat, roto = false;
  const listo = () => !!globalThis.THREE && !roto;

  // ---------- geometry: every object is baked into one mesh with vertex colours ----------
  const color = c => new T.Color(c).convertSRGBToLinear();
  const mezcla = (a, b, k) => '#' + new T.Color(a).lerp(new T.Color(b), k).getHexString();
  const obra = () => {
    const L = [];
    const add = (g, c, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => { L.push([g, color(c), new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), new T.Vector3(...s))]); return add; };
    add.malla = () => {
      const pos = [], nor = [], col = [];
      for (const [g0, c, m] of L) {
        const g = g0.index ? g0.toNonIndexed() : g0.clone(); g.applyMatrix4(m);
        const p = g.attributes.position.array, n = g.attributes.normal.array;
        for (let i = 0; i < p.length; i += 3) { pos.push(p[i], p[i + 1], p[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]); col.push(c.r, c.g, c.b); }
        g.dispose(); g0.dispose();
      }
      const G = new T.BufferGeometry();
      G.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); G.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      const M = new T.Mesh(G, mat); M.castShadow = M.receiveShadow = true; return M;
    };
    return add;
  };
  const bola = (r, a = 14, b = 10) => new T.SphereGeometry(r, a, b);
  const cil = (a, b, h, n = 14) => new T.CylinderGeometry(a, b, h, n);
  const caja = (w, h, d, r = .08) => {
    r = Math.min(r, w / 2.1, h / 2.1, d / 2.1); const x = w / 2 - r, y = h / 2 - r, s = new T.Shape();
    s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: d - 2 * r, bevelSize: r, bevelThickness: r, bevelSegments: 2, steps: 1 }); g.translate(0, 0, -d / 2 + r); return g;
  };
  const losa = (w, d, h, r) => { // rounded slab lying on the floor
    const x = w / 2, y = d / 2, s = new T.Shape(); s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
    const g = new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 8 }); g.rotateX(-Math.PI / 2); return g;
  };
  const techo = (w, h, d) => { const s = new T.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); return g; };
  const mancha = (R, h, k) => { // organic island outline
    const s = new T.Shape(), n = 48; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, r = R * (1 + .045 * Math.sin(a * 3 + k) + .025 * Math.sin(a * 5 + k * 2)); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r * .84); }
    const g = new T.ExtrudeGeometry(s, { depth: h, bevelSize: .12, bevelThickness: .1, bevelSegments: 3 }); g.rotateX(-Math.PI / 2); return g;
  };

  // ---------- a little person, facing +z, 1.5 units tall ----------
  // Looks are picked at random from the id, never from the name.
  const PIEL = ['#f6d3b8', '#eebf9b', '#dca47a', '#c68a5f', '#a26a45', '#7c4e33'], PELO = ['#2b211f', '#43302a', '#6b4630', '#97683d', '#c99a55', '#8f3f2b'];
  const semilla = id => [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);
  function persona(id, ropa) {
    const k = semilla(id), al = (n, j) => Math.floor(hash(k, j, 11) * n), piel = PIEL[al(6, 1)], pelo = PELO[al(6, 2)], corte = al(6, 3), a = obra();
    a(new T.CapsuleGeometry(.27, .32, 5, 14), ropa, [0, .52, 0], [0, 0, 0], [1, 1, .82]);
    a(cil(.1, .11, .14, 10), piel, [0, .82, 0]);
    a(bola(.37, 20, 14), piel, [0, 1.13, 0], [0, 0, 0], [1, .96, .94]);
    a(bola(.065, 8, 6), piel, [-.37, 1.1, 0]); a(bola(.065, 8, 6), piel, [.37, 1.1, 0]);
    for (const s of [-1, 1]) { a(bola(.047, 8, 6), '#241d22', [s * .13, 1.13, .335], [0, 0, 0], [1, 1.25, .6]); a(bola(.06, 8, 6), mezcla(piel, '#ef7f77', .5), [s * .225, 1.02, .275], [0, 0, 0], [1, .7, .4]); }
    a(new T.TorusGeometry(.075, .015, 5, 10, Math.PI), '#7a3b35', [0, 1.045, .335], [.15, 0, Math.PI]);
    const cap = (r, h) => a(new T.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, h), pelo, [0, 1.15, -.035], [-.62, 0, 0]);
    cap(.405, 1.62);
    if (corte === 0) a(bola(.13, 10, 8), pelo, [.1, 1.47, .14], [0, 0, 0], [1.6, .7, 1]);
    if (corte === 1) { for (const s of [-1, 1]) a(bola(.15, 10, 8), pelo, [s * .33, 1.0, -.06], [0, 0, 0], [.7, 1.5, 1.1]); a(bola(.33, 12, 8), pelo, [0, 1.02, -.13]); }
    if (corte === 2) { a(new T.CapsuleGeometry(.25, .42, 4, 12), pelo, [0, .85, -.2], [0, 0, 0], [1.25, 1, .7]); for (const s of [-1, 1]) a(new T.CapsuleGeometry(.08, .34, 4, 8), pelo, [s * .33, .92, .02]); }
    if (corte === 3) a(bola(.17, 12, 8), pelo, [0, 1.58, -.1]);
    if (corte === 4) for (let i = 0; i < 9; i++) { const t = i / 9 * Math.PI * 2; a(bola(.15, 8, 6), pelo, [Math.cos(t) * .28, 1.38 + (i % 2) * .06, Math.sin(t) * .24 - .06]); }
    if (corte === 5) for (const s of [-1, 1]) a(bola(.14, 10, 8), pelo, [s * .42, 1.2, -.1], [0, 0, 0], [.9, 1.5, .9]);
    if (al(5, 4) === 0) for (const s of [-1, 1]) a(new T.TorusGeometry(.095, .014, 5, 14), '#2b3550', [s * .13, 1.13, .355]);
    a(new T.CapsuleGeometry(.075, .24, 4, 8), ropa, [-.27, .5, .13], [-.9, 0, .15]); a(bola(.075, 8, 6), piel, [-.24, .42, .3]);
    const g = new T.Group(); g.add(a.malla());
    const b = obra(); b(new T.CapsuleGeometry(.075, .24, 4, 8), ropa, [0, -.14, 0]); b(bola(.075, 8, 6), piel, [0, -.34, 0]);
    const brazo = b.malla(); brazo.position.set(.27, .63, .04); brazo.rotation.set(-.9, 0, -.12); g.add(brazo); g.userData.brazo = brazo;
    return g;
  }

  // ---------- schools ----------
  const arbol = (a, x, z, k, s = 1) => {
    const lila = k % 3 === 0, c = lila ? '#b69ae2' : k % 3 === 1 ? '#6dbb63' : '#8bcb5e', d = lila ? '#a385d6' : '#5dab57';
    a(cil(.07 * s, .1 * s, .7 * s, 8), '#8a6246', [x, .3 * s, z]); a(bola(.42 * s, 12, 9), c, [x, .95 * s, z]); a(bola(.3 * s, 10, 8), d, [x + .26 * s, .78 * s, z + .1]); a(bola(.28 * s, 10, 8), c, [x - .25 * s, .8 * s, z + .08]);
    if (lila) a(cil(.55 * s, .55 * s, .02, 16), '#d3c2f0', [x, .02, z]);
  };
  const PASTO = ['#9ed672', '#b4e286', '#8ccb63'], TIERRA = '#f1dfb8';
  const MUROS = ['#fff1d8', '#fbe0cf', '#e9f1f4', '#fdf0b8'], TECHOS = ['#e0765a', '#5b8fc4', '#4fa392', '#c9698a'];
  function colegio(k, tipo, cols) {
    const a = obra(), muro = MUROS[k % 4], teja = TECHOS[k % 4], osc = mezcla(muro, '#a98a72', .22), vid = '#9fdcf2'; let mastil = [2.35, 1.35], pico = 3.4;
    const vent = (x, y, z, w = .46, h = .5) => { a(caja(w + .12, h + .12, .06, .02), '#ffffff', [x, y, z]); a(caja(w, h, .06, .02), vid, [x, y, z + .025]); a(caja(.035, h, .03, .01), '#ffffff', [x, y, z + .06]); };
    let ci = 0; const toldo = (x, y, z, w = .72) => { if (ci < cols.length) a(caja(w, .07, .36, .03), cols[ci++], [x, y, z + .16], [.42, 0, 0]); };
    const puerta = (x, z, w = .7) => { a(caja(w + .16, 1.02, .08, .03), '#ffffff', [x, .5, z]); a(caja(w, .94, .08, .03), '#2d5f86', [x, .47, z + .03]); a(bola(.04, 6, 5), '#ffd45e', [x + w * .3, .46, z + .09]); a(caja(w + .5, .1, .5, .03), '#e6dccb', [x, .05, z + .25]); };
    if (tipo === 0) { // classic: two floors, tiled roof, clock
      a(caja(4.6, 1.9, 1.7), muro, [0, .95, 0]); a(caja(4.7, .12, 1.8, .03), osc, [0, .98, 0]); a(techo(4.9, .85, 2.1), teja, [0, 1.88, 0]);
      a(caja(1.5, 2.5, 2.0), muro, [0, 1.25, .08]); const t = techo(2.2, .75, 1.8); t.rotateY(Math.PI / 2); a(t, teja, [0, 2.46, .08]);
      a(cil(.3, .3, .08, 22), '#ffffff', [0, 2.12, 1.1], [Math.PI / 2, 0, 0]); a(caja(.03, .19, .02, .005), '#15233b', [0, 2.19, 1.15]); a(caja(.14, .03, .02, .005), '#15233b', [.06, 2.12, 1.15]);
      puerta(0, 1.09); vent(0, 1.45, 1.09, .7, .4);
      for (const x of [-1.8, -1.12, 1.12, 1.8]) { vent(x, 1.42, .86); vent(x, .5, .86); toldo(x, .87, .86, .62); }
    } else if (tipo === 1) { // modern: stacked volumes, glass stair
      a(caja(4.5, 1.05, 1.9), muro, [0, .52, 0]); a(caja(3.3, 1.0, 1.75), mezcla(teja, '#ffffff', .15), [-.55, 1.55, .06]); a(caja(3.45, .12, 1.9, .03), '#ffffff', [-.55, 2.09, .06]); a(caja(1.2, .12, 2, .03), '#ffffff', [1.72, 1.08, 0]);
      a(caja(.85, 2.7, 1.1), '#ffffff', [1.35, 1.35, .3]); for (const y of [.75, 1.35, 1.95]) a(caja(.55, .46, .05, .02), vid, [1.35, y, .86]); a(caja(1, .12, 1.25, .03), teja, [1.35, 2.74, .3]);
      puerta(.35, .97); for (const x of [-1.75, -.95]) { vent(x, .56, .96, .58, .5); toldo(x, .94, .96); } vent(2.05, .56, .96, .3, .5);
      for (const x of [-1.7, -.9, -.1, .55]) vent(x, 1.58, .94, .5, .5); toldo(2.05, .94, .96, .44); toldo(-1.7, 1.96, .94, .6); toldo(-.9, 1.96, .94, .6); pico = 3.1;
    } else { // workshop: sawtooth roof, water tank
      a(caja(4.6, 1.25, 1.9), muro, [0, .62, 0]); a(caja(4.7, .14, 2, .03), '#ffffff', [0, 1.26, 0]);
      for (let i = 0; i < 4; i++) { const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(1.1, 0); s.lineTo(0, .75); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: 1.8, bevelEnabled: false }); a(g, i % 2 ? mezcla(teja, '#ffffff', .18) : teja, [-2.22 + i * 1.12, 1.32, -.9]); }
      a(caja(1.25, .95, .08, .03), '#ffffff', [-1.35, .48, .96]); for (let i = 0; i < 4; i++) a(caja(1.12, .19, .06, .02), i % 2 ? '#c9d5dc' : '#b5c5ce', [-1.35, .14 + i * .21, 1]); toldo(-1.35, 1.06, .96, 1.2);
      puerta(.05, .97); for (const x of [1.05, 1.8]) { vent(x, .6, .96); toldo(x, .97, .96, .62); } toldo(.05, 1.16, .98, .8);
      for (const [x, z] of [[1.5, -.9], [2.1, -.9], [1.5, -1.4], [2.1, -1.4]]) a(cil(.04, .04, 2.3, 6), '#8596a2', [x, 1.15, z]); a(cil(.48, .48, .62, 18), '#7fc4e0', [1.8, 2.55, -1.15]); a(new T.ConeGeometry(.54, .26, 18), '#5ba7c9', [1.8, 2.98, -1.15]); pico = 3.2;
    }
    return { a, mastil, pico };
  }
  function isla(d, i) {
    const k = semilla(d.id), g = new T.Group(), suelo = obra(), k2 = k % 7;
    suelo(mancha(3.3, .06, k2), PASTO[1], [0, -.05, 0]);
    suelo(losa(1, 2.1, .03, .2), TIERRA, [0, .1, 1.85]); g.add(suelo.malla());
    const e = new T.Group(), { a, mastil, pico } = colegio(i, i % 3, d.colores), y0 = .13;
    [[-2.5, .9], [-2.45, -.8], [2.6, -.35], [-1.6, 1.75], [.9, -1.75]].forEach(([x, z], j) => arbol(a, x, z, k + j, .78 + hash(k, j, 5) * .4));
    a(cil(.03, .035, 2.6, 8), '#f4f4f4', [mastil[0], 1.3, mastil[1]]); a(bola(.06, 8, 6), '#ffd45e', [mastil[0], 2.63, mastil[1]]);
    a(caja(.7, .08, .22, .03), '#b98458', [-.95, .24, 1.75]); a(caja(.06, .22, .18, .02), '#7a5a44', [-1.2, .12, 1.75]); a(caja(.06, .22, .18, .02), '#7a5a44', [-.7, .12, 1.75]);
    e.add(a.malla());
    const f = new T.PlaneGeometry(.95, .57, 10, 3), F = f.toNonIndexed(), fc = []; f.dispose(); const p = F.attributes.position;
    for (let v = 0; v < p.count; v += 3) { const y = (p.getY(v) + p.getY(v + 1) + p.getY(v + 2)) / 3, c = color(Math.abs(y) < .095 ? '#ffffff' : '#74c3ea'); for (let q = 0; q < 3; q++) fc.push(c.r, c.g, c.b); }
    F.setAttribute('color', new T.Float32BufferAttribute(fc, 3)); const band = new T.Mesh(F, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })); band.position.set(mastil[0] + .5, 2.28, mastil[1]); band.castShadow = true; band.userData.base = p.array.slice(); e.add(band);
    if (d.gente) for (let j = 0; j < 3; j++) { const q = persona(d.id + 'p' + j, ['#f2a03d', '#5b8fc4', '#e36d86'][j]); q.scale.setScalar(.42); q.position.set([-.35, .5, 1.45][j], .04, [2.3, 1.95, 2.05][j]); q.rotation.y = [.5, -.6, -.3][j]; e.add(q); }
    e.position.y = y0; e.rotation.y = -.3 + (i % 2) * .5; g.add(e); g.userData = { band, edificio: e, pico }; return g;
  }

  // ---------- slot: renderer, loop, camera ----------
  function slot(nombre) {
    if (slots[nombre]) return slots[nombre];
    const r = new T.WebGLRenderer({ antialias: true, alpha: true }); r.outputEncoding = T.sRGBEncoding; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    r.domElement.setAttribute('aria-hidden', 'true'); r.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); roto = true; dispatchEvent(new Event('mundo')); });
    return slots[nombre] = { r, cam: new T.PerspectiveCamera(26, 1, .1, 300), tw: new Set(), firma: '', viva: false };
  }
  const suave = t => 1 - (1 - t) ** 3, rebote = t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
  const anima = (s, ms, f, espera = 0, curva = suave) => new Promise(ok => { if (calmo.matches) { f(1); ok(); return arranca(s); } s.tw.add({ t0: performance.now() + espera, ms, f, ok, curva }); if (espera) f(0); arranca(s); });
  function arranca(s) { if (s.viva) return; s.viva = true; requestAnimationFrame(t => cuadro(s, t)); }
  function cuadro(s, t) {
    if (!s.r.domElement.isConnected) { s.tw.forEach(w => { w.f(1); w.ok(); }); s.tw.clear(); s.viva = false; return; }
    const activo = s.tw.size > 0; s.tw.forEach(w => { const x = Math.min(1, (t - w.t0) / w.ms); if (x >= 0) w.f(w.curva(x)); if (x >= 1) { s.tw.delete(w); w.ok(); } });
    const pasivo = s.vivo && !calmo.matches && !document.hidden;
    if (activo || !pasivo || t - (s.ult || 0) > 40) { if (pasivo) s.vivo(t / 1000); if (activo || s.sucio) s.r.shadowMap.needsUpdate = true; s.sucio = false; s.ult = t; s.r.render(s.esc, s.cam); }
    if (s.tw.size || pasivo) requestAnimationFrame(q => cuadro(s, q)); else s.viva = false;
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) Object.values(slots).forEach(s => s.esc && arranca(s)); });
  function limpia(s) { s.tw.forEach(w => w.ok()); s.tw.clear(); s.esc?.traverse(o => { o.geometry?.dispose(); if (o.material && o.material !== mat) o.material.dispose(); if (o.shadow?.map) o.shadow.map.dispose(); }); s.vivo = null; }
  function luces(esc, R) {
    esc.add(new T.HemisphereLight('#ffffff', '#e8cfae', .66)); const l = new T.DirectionalLight('#fff3df', .56); l.position.set(-R * .6, R * 1.3, R * .8); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.radius = 5; l.shadow.bias = -.0006; l.shadow.normalBias = .03;
    Object.assign(l.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: .1, far: R * 5 }); esc.add(l);
  }
  // Moves the camera back and sideways until every point fits in the box, minus the margins kept for labels
  function encuadra(s, w, h, pts, ang, [mt, mr, mb, ml]) {
    const c = s.cam, dir = new T.Vector3(0, Math.sin(ang), Math.cos(ang)), arriba = new T.Vector3(0, Math.cos(ang), -Math.sin(ang)), t = new T.Vector3(); let D = 40; c.aspect = w / h; c.updateProjectionMatrix();
    for (let i = 0; i < 24; i++) {
      c.position.copy(t).addScaledVector(dir, D); c.lookAt(t); c.updateMatrixWorld(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const p of pts) { const q = p.clone().project(c), x = (q.x + 1) / 2 * w, y = (1 - q.y) / 2 * h; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const px = h / (2 * D * Math.tan(c.fov * Math.PI / 360)); t.x += ((x0 + x1) / 2 - (ml + w - mr) / 2) / px; t.addScaledVector(arriba, -((y0 + y1) / 2 - (mt + h - mb) / 2) / px);
      D *= 1 + (Math.max((x1 - x0) / (w - ml - mr), (y1 - y0) / (h - mt - mb)) - 1) * .8;
    }
    c.position.copy(t).addScaledVector(dir, D); c.lookAt(t); c.updateMatrixWorld(); s.mira = t;
  }
  const aPx = (s, w, h, x, y, z) => { const q = new T.Vector3(x, y, z).project(s.cam); return [(q.x + 1) / 2 * w, (1 - q.y) / 2 * h]; };
  function monta(box, tipo, firma) {
    T = globalThis.THREE; mat ??= new T.MeshLambertMaterial({ vertexColors: true });
    const s = slot(box.closest('.hoja') ? 'panel' : 'pagina'), w = box.clientWidth, h = box.clientHeight, nueva = s.firma !== firma;
    if (nueva) { limpia(s); s.esc = new T.Scene(); }
    const talla = w + 'x' + h; if (s.talla !== talla) { s.r.setPixelRatio(Math.min(devicePixelRatio, 2)); s.r.setSize(w, h); s.talla = talla; }
    const antes = s.firma.split('~')[0] === tipo ? s.ids : null; s.firma = firma; s.sucio = true;
    box.classList.add('tres'); const ov = document.createElement('div'); ov.className = 'sobre'; box.replaceChildren(s.r.domElement, ov);
    return { s, w, h, nueva, ov, antes };
  }

  // ---------- scene 1: the meadow with the schools ----------
  // escuelas: [{id, colores, gente}]; rotulo(d) gives the HTML that goes with each school
  function escuelas(box, L, rotulo, vacio) {
    const w = box.clientWidth, h = box.clientHeight, n = L.length, ancho = w / h > (n > 3 && w > 520 ? .8 : 1.15);
    const { s, nueva, ov, antes } = monta(box, 'E', `E~${w}x${h}~${JSON.stringify(L)}`);
    const cols = Math.max(1, ancho ? (n <= 3 ? n : Math.ceil(n / 2)) : Math.min(n, 2)), DX = ancho ? 8.6 : 7.4, DZ = ancho ? 13 : n > 3 ? 20 : 18;
    const sitio = i => { const r = Math.floor(i / cols), c = i % cols, m = ancho ? Math.min(cols, n - r * cols) : cols; return [(c - (m - 1) / 2) * DX, r * DZ + (c % 2 ? (ancho ? 1.6 : DZ * .5) : 0)]; };
    if (nueva) {
      const pts = [], nubes = [], bandas = []; s.isl = {}; s.ids = L.map(d => d.id);
      const lugares = n ? L.map((_, i) => sitio(i)) : [[0, 0]];
      lugares.forEach(([x, z], i) => {
        const d = L[i]; let g;
        if (d) { g = isla(d, i); bandas.push(g.userData.band); s.isl[d.id] = g; }
        else { const a = obra(); a(mancha(3.3, .06, 1), PASTO[1], [0, -.05, 0]); arbol(a, -2, -.6, 0, 1.2); arbol(a, 2.1, .3, 1, 1); a(losa(3, 1.8, .04, .2), TIERRA, [0, .12, 0]); g = new T.Group(); g.add(a.malla()); }
        g.position.set(x, 0, z); s.esc.add(g); const alto = d ? 3.1 : 1.6; pts.push(new T.Vector3(x - 3.7, 0, z), new T.Vector3(x + 3.7, 0, z), new T.Vector3(x, 0, z + 3.1), new T.Vector3(x, alto, z - .8));
        if (d && !(antes || []).includes(d.id)) { const e = g.userData.edificio; e.scale.setScalar(.001); anima(s, 620, t => e.scale.set(Math.max(.001, .6 + .4 * t) * Math.min(1, t * 3 + .001), Math.max(.001, t), Math.max(.001, .6 + .4 * t) * Math.min(1, t * 3 + .001)), 120 + i * 110, rebote); }
      });
      // One continuous meadow: it runs past the frame on three sides and ends in a soft horizon behind the schools
      const P = obra(), xs = lugares.map(p => p[0]), zs = lugares.map(p => p[1]), zf = Math.min(...zs) - 4.7, zc = Math.max(...zs) + 8, xl = Math.max(...xs.map(Math.abs)) + 12, campo = new T.Shape();
      campo.moveTo(-70, -60); campo.lineTo(70, -60); for (let x = 70; x >= -70; x -= 1.4) campo.lineTo(x, -zf + Math.sin(x * .33 + 1) * .45 + Math.sin(x * .13) * .5); campo.closePath();
      const gc = new T.ShapeGeometry(campo); gc.rotateX(-Math.PI / 2); P(gc, PASTO[0]);
      // Rolling hills behind the meadow, paler with distance, so the grass never ends in a straight cut
      const lomas = obra(); [[-.4, .6, 5.2, PASTO[0]], [-.9, .95, 6.4, '#aedd98'], [-1.4, 1.35, 8, '#c3e6c4']].forEach(([dz, alto, ancho, c], f) => { for (let x = -66 + f * 3.1; x < 66; x += ancho * 1.25) { const k = hash(Math.round(x * 10) + 900, f, 17); lomas(bola(1, 28, 14), c, [x + k * 2, -.35, zf + dz], [0, 0, 0], [ancho * (.85 + k * .4), alto * (.75 + k * .4), .9]); } });
      const ml = lomas.malla(); ml.castShadow = ml.receiveShadow = false; s.esc.add(ml);
      // Dirt paths from door to door
      for (let i = 1; i < lugares.length; i++) { const x0 = lugares[i - 1][0], z0 = lugares[i - 1][1] + 2.7, dx = lugares[i][0] - x0, dz = lugares[i][1] + 2.7 - z0; P(losa(Math.hypot(dx, dz) + .8, .85, .025, .4), TIERRA, [x0 + dx / 2, .02, z0 + dz / 2], [0, -Math.atan2(dz, dx), 0]); }
      // Trees, bushes and flowers, always clear of the schools and of the labels under them
      const libre = (x, z, m) => lugares.every(([a, b]) => Math.abs(x - a) > 3.5 + m || z < b - 3.2 - m || z > b + 7.5);
      for (let i = 0; i < 130; i++) { const x = (hash(i, 3, 91) * 2 - 1) * xl, z = zf + 1 + hash(i, 7, 92) * (zc - zf); if (i < 34) { if (libre(x, z, .6)) arbol(P, x, z, i, .8 + hash(i, 2, 93) * .5); } else if (libre(x, z, 0)) { if (i < 52) P(bola(.34, 10, 8), PASTO[2], [x, .14, z], [0, 0, 0], [1.3, .8, 1]); else P(bola(.09, 7, 5), ['#ffffff', '#ffd45e', '#f59ab5'][i % 3], [x, .1, z]); } }
      s.esc.add(P.malla());
      const X = Math.max(...lugares.map(p => Math.abs(p[0]))) + 4, Z = Math.max(...lugares.map(p => p[1]));
      for (const e of [1, .8]) { const c = obra(); for (const [a, b, r] of [[0, 0, .7], [.75, -.1, .52], [-.75, -.12, .5], [.25, .28, .5]]) c(bola(r, 14, 10), '#ffffff', [a, b, 0]); const m = c.malla(); m.castShadow = false; m.userData.e = e; s.esc.add(m); nubes.push(m); }
      luces(s.esc, Math.max(X, Z) + 7); s.pts = pts; s.nubes = nubes;
      s.vivo = t => { nubes.forEach((m, i) => { m.position.x = m.userData.x + Math.sin(t * .16 + i * 2) * m.userData.k; }); bandas.forEach((b, j) => { const p = b.geometry.attributes.position, o = b.userData.base; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(o[i * 3] * 6 - t * 4 + j) * .07 * (o[i * 3] + .5)); p.needsUpdate = true; }); };
    }
    s.cam.fov = 26; encuadra(s, w, h, s.pts, .62, n ? [ancho ? 132 : 130, 14, ancho ? 104 : 92, 14] : [230, 40, 70, 40]);
    // Clouds are placed by screen position, behind everything, so they never get cut or cover a label
    s.nubes.forEach((m, i) => { const D = s.cam.position.distanceTo(s.mira) * 1.35, v = new T.Vector3([.47, .86][i] * 2 - 1, 1 - 2 * [34, 48][i] / h, .5).unproject(s.cam).sub(s.cam.position).normalize(), k = D * Math.tan(s.cam.fov * Math.PI / 360) * 2 / h * 24 * m.userData.e; m.position.copy(s.cam.position).addScaledVector(v, D); m.scale.set(k, k * .75, k); m.userData.x = m.position.x; m.userData.k = k * .6; });
    ov.innerHTML = vacio && !n ? `<p class="aca">${vacio}</p>` : '';
    L.forEach((d, i) => {
      const [x, z] = sitio(i), [px, abajo] = aPx(s, w, h, x, 0, z + 3.2), [, arr] = aPx(s, w, h, x, 3, z - .8), [izq] = aPx(s, w, h, x - 3.3, 0, z), an = Math.min((px - izq) * 2, w), e = document.createElement('div');
      e.className = 'esc3'; e.style.cssText = `left:${(px - an / 2).toFixed(1)}px;top:${arr.toFixed(1)}px;width:${an.toFixed(1)}px;--alto:${(abajo - arr).toFixed(1)}px`; e.innerHTML = rotulo(d.id); ov.append(e);
      const b = e.querySelector('.edif'); if (b) { const salta = () => { const m = s.isl[d.id]?.userData.edificio; if (m) anima(s, 380, t => { m.scale.y = 1 + Math.sin(t * Math.PI) * .07; }); }; b.addEventListener('pointerenter', ev => ev.pointerType === 'mouse' && salta()); }
    });
    arranca(s);
  }
  // Flies the camera to the school's door
  async function entrar(id) {
    const s = slots.pagina, g = s?.isl?.[id]; if (!g || !s.r.domElement.isConnected || !s.firma.startsWith('E') || calmo.matches) return;
    s.r.domElement.parentElement.classList.add('entra'); const p0 = s.cam.position.clone(), m0 = s.mira.clone(), m1 = new T.Vector3(g.position.x, .9, g.position.z + .8), p1 = new T.Vector3(g.position.x, 2, g.position.z + 6.5), m = new T.Vector3();
    await anima(s, 620, t => { s.cam.position.lerpVectors(p0, p1, t); m.lerpVectors(m0, m1, t); s.cam.lookAt(m); }, 0, t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
  }

  // ---------- scene 2: the classroom, seen from the teacher's place ----------
  // Name cards have a fixed pixel height, so the space between rows is solved from the box: nobody's face ends up under a card.
  const CX = 1.72, ANG = .74, FIG = 1.62, sen = Math.sin(ANG), cos = Math.cos(ANG);
  function reparto(n, w, h, cartel) {
    let m = null;
    for (let c = 1; c <= n; c++) { const f = Math.ceil(n / c), px = Math.min((w - 14) / (c * CX + .7), (h - 16 - f * cartel) / (f * FIG + .95), 92); if (px > 0 && (!m || px > m.px)) m = { px, c, f }; }
    m ??= { px: 20, c: Math.ceil(Math.sqrt(n)), f: Math.ceil(n / Math.ceil(Math.sqrt(n))) }; m.CZ = (FIG + cartel / m.px) / sen; return m;
  }
  // gente: [{id, ropa, estado: ''|'A'|'T'}]; ficha(id) gives the button that goes over each person
  function aula(box, clave, L, tono, ficha, cartel = 34) {
    const w = box.clientWidth, h = box.clientHeight, n = L.length, { c, f, CZ, px: esc } = reparto(n, w, h, cartel);
    const { s, nueva, ov, antes } = monta(box, 'A', `A~${clave}~${w}x${h}~${JSON.stringify(L.map(p => [p.id, p.ropa]))}~${tono}`), mismo = antes && s.clave === clave; s.clave = clave;
    const W = c * CX + .5, frente = .95 + (cartel + 6) / esc / sen, D = (f - 1) * CZ + .95 + frente, z0 = -D / 2 + .95, sitio = i => { const r = Math.floor(i / c), m = Math.min(c, n - r * c); return [(i % c - (m - 1) / 2) * CX, z0 + r * CZ]; };
    if (nueva) {
      s.gente = {}; s.ids = L.map(p => p.id); const a = obra(), zf = -D / 2;
      a(losa(W + .5, D + .5, .3, .5), mezcla(tono[1], '#ffffff', .1), [0, -.42, 0]); a(losa(W, D, .14, .35), '#f6e4c6', [0, -.13, 0]); for (let x = -W / 2 + .7; x < W / 2 - .3; x += .7) a(caja(.025, .012, D - .5, .005), '#e8cfa8', [x, .012, 0]);
      a(caja(W, 1.75, .16, .05), '#fffaf0', [0, .87, zf + .06]); a(caja(W + .1, .12, .24, .04), tono[1], [0, 1.78, zf + .06]); a(caja(W - .02, .42, .18, .04), tono[0], [0, .22, zf + .07]);
      const nv = Math.max(1, Math.round((W - 1.6) / 2.1)); for (let i = 0; i < nv; i++) { const x = (i - (nv - 1) / 2) * 2.1; a(caja(1.35, .92, .06, .03), '#ffffff', [x, 1.08, zf + .16]); a(caja(1.2, .78, .06, .02), '#a9e0f4', [x, 1.08, zf + .185]); a(caja(.05, .78, .04, .01), '#ffffff', [x, 1.08, zf + .22]); a(caja(.46, .06, .04, .02), '#ffffff', [x - .28, 1.2, zf + .215], [0, 0, .7]); }
      for (const x of [-1, 1]) { a(cil(.17, .13, .3, 12), '#d98357', [x * (W / 2 - .34), .15, zf + .5]); for (const [p, y, q] of [[0, .55, 0], [.13, .44, .06], [-.13, .46, .05]]) a(bola(.17, 10, 8), '#68b562', [x * (W / 2 - .34) + p, y, zf + .5 + q]); }
      L.forEach((p, i) => { const [x, z] = sitio(i); a(caja(1.12, .09, .52, .04), '#e9b878', [x, .52, z + .52]); a(caja(1.0, .3, .05, .02), '#d9a463', [x, .34, z + .72]); for (const q of [-.46, .46]) a(caja(.06, .5, .4, .02), '#8c9aa6', [x + q, .25, z + .52]); a(caja(.62, .5, .07, .03), tono[1], [x, .62, z - .34]);
        const k = semilla(p.id); a(caja(.3, .05, .22, .015), ['#5b8fc4', '#e36d86', '#f2b13d', '#5fb58d'][k % 4], [x + (k % 2 ? .28 : -.28), .59, z + .5], [0, (k % 9 - 4) * .06, 0]); });
      s.esc.add(a.malla()); luces(s.esc, Math.max(W, D) * .75 + 2);
      L.forEach((p, i) => { const [x, z] = sitio(i), g = persona(p.id, p.ropa); g.position.set(x, 0, z); g.rotation.y = (hash(i, n, 3) - .5) * .3; g.userData.y = 0; const r = obra(); r(cil(.2, .2, .06, 20), '#ffffff', [0, 0, 0], [Math.PI / 2, 0, 0]); r(cil(.235, .235, .05, 20), '#e8892b', [0, 0, -.012], [Math.PI / 2, 0, 0]); r(caja(.03, .13, .02, .005), '#15233b', [0, .05, .04]); r(caja(.1, .03, .02, .005), '#15233b', [.04, 0, .04]); const reloj = r.malla(); reloj.position.set(.52, 1.0, .42); reloj.visible = p.estado === 'T'; g.add(reloj); g.userData.reloj = reloj;
        s.esc.add(g); s.gente[p.id] = g; g.userData.estado = p.estado;
        if (p.estado === 'A') g.visible = false; else if (!mismo) anima(s, 420, t => { g.scale.setScalar(Math.max(.001, t)); }, 60 + i * 16, rebote); });
      s.pts = [[-W / 2, 0, D / 2], [W / 2, 0, D / 2], [-W / 2, 1.8, -D / 2], [W / 2, 1.8, -D / 2]].map(p => new T.Vector3(...p)); let prox = 0;
      // Now and then someone waves
      s.vivo = t => { if (t < prox) return; prox = t + 2.2 + Math.random() * 2; const v = Object.values(s.gente).filter(g => g.visible); if (v.length) saluda(s, v[Math.floor(Math.random() * v.length)]); };
    } else L.forEach(p => { if (s.gente[p.id].userData.estado !== p.estado) cambia(s, p.id, p.estado); });
    s.cam.fov = 9; encuadra(s, w, h, s.pts, ANG, [6, 7, 10, 7]);
    L.forEach((p, i) => { const [x, z] = sitio(i), [px, y1] = aPx(s, w, h, x, .5, z + .8), [, y0] = aPx(s, w, h, x, 1.55, z - .1), [xi] = aPx(s, w, h, x - CX / 2, .5, z + .8), an = (px - xi) * 2 - 3, t = document.createElement('div'); t.innerHTML = ficha(p.id); const b = t.firstElementChild; b.style.cssText = `left:${(px - an / 2).toFixed(1)}px;top:${y0.toFixed(1)}px;width:${an.toFixed(1)}px;height:${(y1 - y0 + cartel).toFixed(1)}px`; b.classList.toggle('mini', an < 82); b.addEventListener('pointerenter', e => e.pointerType === 'mouse' && s.gente[p.id].visible && brinca(s, s.gente[p.id])); ov.append(b); });
    arranca(s);
  }
  const brinca = (s, g) => anima(s, 340, t => { g.position.y = Math.sin(t * Math.PI) * .16; });
  const saluda = (s, g) => anima(s, 1100, t => { const k = Math.sin(t * Math.PI); g.userData.brazo.rotation.set(-.9 * (1 - k), 0, -.12 + k * (2.6 + Math.sin(t * 22) * .28)); }, 0, t => t);
  function cambia(s, id, e) {
    const g = s.gente[id]; if (!g) return; const era = g.userData.estado; g.userData.estado = e; g.userData.reloj.visible = e === 'T';
    if (e === 'A') anima(s, 300, t => { if (g.userData.estado !== 'A') return; g.scale.setScalar(Math.max(.001, 1 - t)); g.rotation.y += t * .25; if (t === 1) { g.visible = false; g.rotation.y = 0; } });
    else if (era === 'A') { g.visible = true; g.rotation.y = 0; anima(s, 420, t => { if (g.userData.estado !== 'A') g.scale.setScalar(Math.max(.001, t)); }, 0, rebote); } else brinca(s, g);
  }
  const estado = (box, id, e) => { const s = slots[box.closest('.hoja') ? 'panel' : 'pagina']; if (s?.gente) cambia(s, id, e); };

  globalThis.Mundo = { listo, escuelas, entrar, aula, estado, falla: () => { roto = true; } };
})();
