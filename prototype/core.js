// Pure logic, no DOM. Loaded as a plain script in the browser and by test.mjs in Node.
(() => {
  const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9., ]/g, ' ').trim();

  // Turns what the teacher typed into {empty} | {aus} | {n} | {err, sug}
  function parseMark(raw, min = 1, max = 10) {
    const t = String(raw ?? '').trim();
    if (!t) return { empty: true };
    if (/^a(us(ente)?)?\.?$/i.test(t)) return { aus: true };
    if (!/^\d+([.,]\d{1,2})?$/.test(t)) return { err: `«${t}» no es una nota` };
    const n = Number(t.replace(',', '.'));
    if (n >= min && n <= max) return { n };
    const sug = n > max && n / 10 >= min && n / 10 <= max ? n / 10 : null;
    return { err: `${t} está fuera de la escala ${min} a ${max}`, sug };
  }
  const fmt = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;

  // Spreadsheet clipboard -> matrix
  const parseClip = text => String(text).replace(/\r/g, '').replace(/\n$/, '').split('\n').map(r => r.split('\t').map(c => c.trim()));

  // Finds the student a free-form name refers to; null when nobody or more than one fits
  function findStudent(name, students) {
    const q = norm(name).replace(/[.,]/g, ' ').split(/\s+/).filter(w => w.length > 1);
    if (!q.length) return null;
    const hits = students.filter(s => {
      const w = norm(s.ape + ' ' + s.nom).split(/\s+/);
      return q.every(x => w.some(y => y.startsWith(x)));
    });
    if (hits.length < 2) return hits[0] || null;
    const exact = hits.filter(s => { const w = norm(s.ape + ' ' + s.nom).split(/\s+/); return q.every(x => w.includes(x)); });
    return exact.length === 1 ? exact[0] : null;
  }

  // "Benítez 8" / "Sofía llegó tarde" / "Bruno no trajo la carpeta" -> action
  function parseQuick(text, students) {
    const words = text.trim().split(/\s+/).filter(Boolean);
    let who = null, used = 0;
    for (let k = Math.min(3, words.length); k > 0 && !who; k--) {
      const s = findStudent(words.slice(0, k).join(' '), students);
      if (s && words.slice(0, k).every(w => norm(w).length > 1 && !/\d/.test(w))) { who = s; used = k; }
    }
    if (!who) return null;
    const rest = words.slice(used).join(' '), r = norm(rest);
    if (!rest) return { who, kind: 'ver' };
    if (/^\d+([.,]\d+)?$/.test(r)) return { who, kind: 'nota', value: r.replace('.', ',') };
    if (/^(falto|falta|ausente|no vino)$/.test(r)) return { who, kind: 'A' };
    if (/^(tarde|llego tarde)$/.test(r)) return { who, kind: 'T' };
    return { who, kind: 'obs', value: rest[0].toUpperCase() + rest.slice(1) };
  }

  // Matches an imported sheet against a course: which column has names, which have marks
  function readSheet(rows, students) {
    const width = Math.max(0, ...rows.map(r => r.length));
    const nameOf = (r, c, two) => two ? `${r[c] ?? ''} ${r[c + 1] ?? ''}` : r[c];
    let best = { n: 0 };
    for (let c = 0; c < width; c++) for (const two of [false, true]) {
      const n = rows.filter(r => findStudent(nameOf(r, c, two), students)).length;
      if (n > best.n) best = { n, c, two };
    }
    if (!best.n) return null;
    const first = rows.findIndex(r => findStudent(nameOf(r, best.c, best.two), students));
    const head = first > 0 ? rows[first - 1] : [];
    const body = rows.slice(first).filter(r => String(nameOf(r, best.c, best.two) ?? '').trim());
    const cols = [];
    for (let c = best.c + (best.two ? 2 : 1); c < width; c++) {
      const vals = body.map(r => String(r[c] ?? '').trim());
      if (vals.some(v => /^\d+([.,]\d+)?$/.test(v))) cols.push({ c, name: String(head[c] ?? '').trim() || `Columna ${c + 1}` });
    }
    return {
      cols,
      rows: body.map(r => ({ label: String(nameOf(r, best.c, best.two)).trim(), st: findStudent(nameOf(r, best.c, best.two), students), r })),
    };
  }

  const hash = (...n) => { let h = 2166136261; for (const x of n) { h ^= Math.round(x * 7) + 101; h = Math.imul(h, 16777619); h ^= h >>> 13; } return ((h >>> 0) % 10000) / 10000; };

  // n seats -> political-map regions. Voronoi by half-plane clipping, with borders that wander like real ones.
  function regions(n, w, h, seed = 1, minCols = 3) {
    const cols = Math.max(minCols, Math.min(n, Math.round(Math.sqrt(n * w / h * .78)))), rows = Math.ceil(n / cols);
    const cw = w / (cols + .55), ch = h / (rows + .55), pts = [];
    for (let r = -1; r <= rows; r++) {
      const inRow = r === rows - 1 ? n - cols * (rows - 1) : cols, off = r === rows - 1 ? (cols - inRow) / 2 : 0;
      for (let c = -1; c <= cols; c++) {
        const real = r >= 0 && r < rows && c >= 0 && c < inRow, k = real ? .2 : .42;
        const gx = (c + off + .775 + (hash(r, c, seed) - .5) * k) * cw, gy = (r + .775 + (hash(c, r, seed + 9) - .5) * k) * ch;
        pts.push({ x: gx, y: gy, i: real ? r * cols + c : -1 });
      }
    }
    return pts.filter(p => p.i >= 0).sort((a, b) => a.i - b.i).map(p => {
      let poly = [[2, 2], [w - 2, 2], [w - 2, h - 2], [2, h - 2]];
      for (const q of pts) {
        if (q === p) continue;
        const a = q.x - p.x, b = q.y - p.y, m = (q.x ** 2 + q.y ** 2 - p.x ** 2 - p.y ** 2) / 2, side = v => a * v[0] + b * v[1] - m, out = [];
        poly.forEach((v, i) => {
          const u = poly[(i + 1) % poly.length], sv = side(v), su = side(u);
          if (sv <= 0) out.push(v);
          if ((sv < 0 && su > 0) || (sv > 0 && su < 0)) { const t = sv / (sv - su); out.push([v[0] + (u[0] - v[0]) * t, v[1] + (u[1] - v[1]) * t]); }
        });
        poly = out;
      }
      const d = [];
      poly.forEach((v, i) => {
        const u = poly[(i + 1) % poly.length], flip = v[0] > u[0] || (v[0] === u[0] && v[1] > u[1]);
        const [s, e] = flip ? [u, v] : [v, u], len = Math.hypot(e[0] - s[0], e[1] - s[1]), mid = [];
        const parts = len > 26 ? 5 : len > 10 ? 3 : 1;
        for (let k = 1; k < parts; k++) {
          const t = k / parts, o = (hash(Math.round(s[0]), Math.round(e[1]), k) - .5) * Math.min(9, len * .16);
          mid.push([s[0] + (e[0] - s[0]) * t - (e[1] - s[1]) / len * o, s[1] + (e[1] - s[1]) * t + (e[0] - s[0]) / len * o]);
        }
        d.push(v, ...(flip ? mid.reverse() : mid));
      });
      const xs = poly.map(v => v[0]), ys = poly.map(v => v[1]);
      return { d: 'M' + d.map(v => v[0].toFixed(1) + ' ' + v[1].toFixed(1)).join('L') + 'Z', x: (Math.min(...xs) + Math.max(...xs)) / 2 * .5 + p.x * .5, y: (Math.min(...ys) + Math.max(...ys)) / 2 * .5 + p.y * .5, cw };
    });
  }

  // ---- first-day loading ----
  const MENOR = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'en', 'a', 'al', 'da', 'di']);
  const titulo = s => String(s ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es').split(' ').map((w, i) => i && MENOR.has(w) ? w : w.replace(/(^|[-'’(])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase('es'))).join(' ');

  // "3B Lengua, 5° A Literatura" -> [{curso, mat}]. A subject written once covers the courses listed next to it.
  function parseCursos(text) {
    const out = String(text).split(/[,;\n]+|\s+y\s+(?=\d)/i).map(t => t.trim()).filter(Boolean).map(t => {
      const m = t.match(/^(\d{1,2})\s*(?:ero|er|ro|do|to|mo|vo|no|[°ºª])?\s*(?:año\s*)?(?:["“']?(\d{1,2})\s*(?:[ªº°]|(?=\s|$))\s*|["“']?([a-z])["”']?(?=\s|$))?\s*(?:de\s+)?(.*)$/i);
      if (!m) return { err: t };
      return { curso: `${+m[1]}°${m[2] ? ` ${+m[2]}ª` : m[3] ? ` ${m[3].toUpperCase()}` : ''}`, mat: m[4] ? m[4][0].toUpperCase() + m[4].slice(1) : '' };
    });
    out.forEach((c, i) => { if (!c.err && !c.mat) c.mat = out.slice(i).find(x => x.mat)?.mat || out.slice(0, i).reverse().find(x => x.mat)?.mat || ''; });
    return out;
  }

  // Whole words only: a loose prefix here silently drops real surnames (Navarro, Núñez, Ordóñez)
  const CABEZA = /^(n|nro|numero|orden|dni|documento|apellidos?|nombres?|alumn[oa]s?|estudiantes?|cursos?|division|escuela|instituto|colegio|institucion|docente|profesora?|materias?|asignatura|espacio|preceptora?|listado|lista|ciclo|turno|ano lectivo|fecha|asistencia|firma|observaciones|observacion)(?![a-z])/;
  const PARTICULA = /^(de|del|la|las|los|di|da|van|von|san|santa)$/i;
  // One name in any usual shape -> {ape, nom}
  function partirNombre(t, nombrePrimero = false) {
    const limpio = String(t).replace(/^\s*\d+\s*[.)\-–°º]*\s*/, '').replace(/[\d_|*•]+/g, ' ').replace(/[^\p{L}\p{M}\s,.'’-]/gu, ' ').replace(/\s+/g, ' ').replace(/^[\s,.'’-]+|[\s,.'’-]+$/g, '');
    if (!limpio) return null;
    if (limpio.includes(',')) { const [a, ...n] = limpio.split(','); return { ape: titulo(a), nom: titulo(n.join(' ')) }; }
    const w = limpio.split(' '); if (w.length === 1) return { ape: titulo(w[0]), nom: '' };
    if (nombrePrimero) { let i = w.length - 1; while (i > 1 && PARTICULA.test(w[i - 1])) i--; return { ape: titulo(w.slice(i).join(' ')), nom: titulo(w.slice(0, i).join(' ')) }; }
    let i = 1; while (i < w.length - 1 && PARTICULA.test(w[i - 1])) i++;
    return { ape: titulo(w.slice(0, i).join(' ')), nom: titulo(w.slice(i).join(' ')) };
  }
  const esNombre = t => /\p{L}{2,}/u.test(t) && !CABEZA.test(norm(String(t).replace(/^\s*\d+\s*[.)\-]*\s*/, '')));

  // Rows of a sheet, or pasted text -> {todo:true, filas:[{escuela,curso,mat,ape,nom}]} | {filas:[{ape,nom}]}
  function leerLista(src, nombrePrimero = false) {
    const rows = typeof src === 'string' ? src.replace(/\r/g, '').split('\n').map(l => l.split(/\t|;/)) : src;
    const R = rows.map(r => r.map(c => String(c ?? '').trim()));
    const h = R.findIndex(r => r.filter(c => c && CABEZA.test(norm(c))).length >= 2 || r.some(c => /apellido.*nombre|nombre.*apellido/.test(norm(c))));
    if (h >= 0) {
      const col = re => R[h].findIndex(c => re.test(norm(c)));
      const cE = col(/^(escuela|instituto|colegio|institucion)/), cC = col(/^curso/), cM = col(/^(materia|asignatura|espacio)/), cJ = col(/apellido.*nombre|nombre.*apellido/), cA = col(/^apellidos?$/), cN = col(/^nombres?$/), cU = cJ >= 0 ? cJ : col(/^(alumn|estudiante|nombre)/);
      const primero = cJ >= 0 && /^nombre/.test(norm(R[h][cJ])) || nombrePrimero;
      const una = r => cA >= 0 && cN >= 0 ? (r[cA] || r[cN] ? { ape: titulo(r[cA]), nom: titulo(r[cN]) } : null) : cU >= 0 && esNombre(r[cU] || '') ? partirNombre(r[cU], primero) : null;
      const todo = cE >= 0 && cC >= 0;
      const filas = R.slice(h + 1).map(r => { const n = una(r); return !n ? null : todo ? { escuela: r[cE], curso: r[cC], mat: cM >= 0 ? r[cM] : '', ...n } : n; }).filter(x => x && (!todo || (x.escuela && x.curso)));
      if (filas.length) return { todo, filas };
    }
    const filas = R.map(r => {
      const c = r.filter(esNombre); if (!c.length) return null;
      return c.length > 1 && !c[0].includes(',') ? { ape: titulo(nombrePrimero ? c[1] : c[0]), nom: titulo(nombrePrimero ? c[0] : c[1]) } : partirNombre(c[0], nombrePrimero);
    }).filter(Boolean);
    return { todo: false, filas };
  }

  globalThis.Core = { titulo, parseCursos, partirNombre, leerLista, norm, parseMark, fmt, mean, parseClip, findStudent, parseQuick, readSheet, regions, hash };
})();
