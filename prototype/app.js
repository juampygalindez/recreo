(() => {
const { parseMark, fmt, mean, parseClip, parseQuick, readSheet, regions, norm, parseCursos, leerLista, titulo } = Core;
const { HOY } = Data;
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const curso = id => S.cursos.find(c => c.id === id), escuela = c => S.escuelas.find(e => e.id === c.esc), escId = id => S.escuelas.find(e => e.id === id);
const alumnos = cid => (S.grupos[curso(cid).grupo] || []).filter(s => !s.baja), persona = id => Object.values(S.grupos).flat().find(s => s.id === id);
const perDe = cid => Math.max(0, escuela(curso(cid)).periodos.findLastIndex(p => p.desde <= HOY)), perDatos = (cid, per) => escuela(curso(cid)).periodos[per];
const cierreDe = c => perDatos(c.id, perDe(c.id)).hasta;
const DOW = new Date(HOY + 'T12:00').getDay();
const dia = () => S.cursos.flatMap(c => c.horario.filter(h => h.d === DOW).map(h => ({ ...h, c: c.id }))).sort((a, b) => mins(a.de) - mins(b.de));
const nombre = c => `${c.curso} ${c.mat}`, al = s => `${s.ape}, ${s.nom}`;
const dias = f => Math.round((Date.parse(f) - Date.parse(HOY)) / 864e5);
const fecha = (f, o = { day: 'numeric', month: 'short' }) => f ? new Date(f + 'T12:00').toLocaleDateString('es-AR', o).replace('.', '') : 'sin fecha';
const cuando = f => { const d = dias(f); return d < -1 ? `hace ${-d} días` : d === -1 ? 'ayer' : d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`; };
const pl = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// ---------- icons (one stroke family) ----------
const P = {
  hoy: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  cursos: '<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14m6-12v14"/>',
  foto: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/>',
  mapa: '<path d="M4 20V10l8-5 8 5v10z"/><path d="M10 20v-5h4v5"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
  inf: '<path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7m-7 4h5"/>',
  mas: '<path d="M12 5v14M5 12h14"/>', ok: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  undo: '<path d="M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3"/>', alerta: '<path d="M12 4 2.8 20h18.4zM12 10v4m0 3v.01"/>',
  nube: '<path d="M7 19a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 9.5 4.8 4.8 0 0 1 17.5 19z"/>', nubeno: '<path d="M7 19a4.5 4.5 0 0 1-.4-9m3-3.500A6 6 0 0 1 18 9.500a4.800 4.800 0 0 1 2.500 7.500M17 19H7M4 4l16 16"/>',
  der: '<path d="m9 5 7 7-7 7"/>', izq: '<path d="m15 5-7 7 7 7"/>', lapiz: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
  sube: '<path d="M12 16V4m0 0L7 9m5-5 5 5M4 16v4h16v-4"/>', baja: '<path d="M12 4v12m0 0-5-5m5 5 5-5M4 20h16"/>',
  busca: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>', cand: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', ajus: '<path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.500" cy="7" r="2.500"/><circle cx="8.500" cy="17" r="2.500"/>',
  torta: '<path d="M4 20h16v-8H4zM4 16c2 1.500 3-1 5.300 0s3 1 5.400 0S18 15 20 16M12 12V8m0-3v.01"/>',
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

// ---------- state ----------
const KEY = 'recreo-demo-1';
let S, U = { p: 'hoy', c: '3b', tab: 'notas', per: 0, paso: 0, momento: 'clase', con: 'on', vista: 'web', mapa: 'prom', mes: '2026-11', infC: '3b', infT: 'curso', q: '', pend: 0, sync: 'ok' };
const undo = []; let claudeAsk = null, claudeSave = null, claudeMic = null;
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const saved = read(KEY); S = saved?.v === 2 ? saved : saved?.v === 1 ? (() => { const n = Data.seed(); return { ...n, ...saved, v: 2, eventos: [...saved.eventos.filter(e => !e.cierre), ...n.eventos.filter(e => e.cierre)] }; })() : Data.vacio();
Object.assign(U, read(KEY + '-ui') || {}); U.sync = 'ok'; if (U.pend && U.con !== 'on') U.sync = U.con;
const keepUi = () => { const { momento, con, vista, pend, infC, paso } = U; write(KEY + '-ui', { momento, con, vista, pend, infC, paso }); };

const snap = () => { undo.push(JSON.stringify(S)); if (undo.length > 40) undo.shift(); };
function change(fn, { step = true } = {}) { if (step) snap(); fn(); persist(); }
let tSync, tPanel;
const online = () => U.con === 'on' && navigator.onLine;
function persist() {
  U.pend++;
  U.local = write(KEY, S);
  // shortcut: no backend, so "sync" only clears the queue; replace this timer with the real API call.
  U.sync = !U.local ? 'local' : online() ? 'saving' : U.con === 'err' ? 'err' : 'off';
  if (U.sync === 'saving') { clearTimeout(tSync); tSync = setTimeout(() => { if (online()) { U.pend = 0; U.sync = 'ok'; } keepUi(); paintSync(); }, 650); }
  keepUi(); paintSync();
}
function resync() {
  if (!U.pend) U.sync = online() ? 'ok' : U.con === 'err' ? 'err' : 'off';
  else if (online()) { U.sync = 'saving'; clearTimeout(tSync); tSync = setTimeout(() => { const n = U.pend; U.pend = 0; U.sync = 'ok'; keepUi(); paintSync(); toast(`Volvió la conexión. ${pl(n, 'cambio sincronizado', 'cambios sincronizados')}.`); }, 900); }
  else U.sync = U.con === 'err' ? 'err' : 'off';
  keepUi(); paintSync();
}
addEventListener('online', resync); addEventListener('offline', resync);
function syncHtml() {
  const n = pl(U.pend, 'cambio', 'cambios');
  const [i, t, l] = { ok: ['nube', 'Todo guardado', 'Todo guardado'], saving: ['nube', 'Guardando…', 'Guardando…'], off: ['nubeno', U.pend ? `Sin internet. ${n} a salvo acá` : 'Sin internet. Podés seguir', U.pend ? `${n} sin subir` : 'Sin internet'], err: ['alerta', U.pend ? `No se pudo subir. ${n} a salvo acá` : 'El servidor no responde', 'Reintentar'], local: ['alerta', 'Este navegador no deja guardar', 'Sin guardar'] }[U.sync];
  return `<button class="sync s-${U.sync}" data-act="sync" aria-live="polite" title="${t}">${ic(i)}<span>${isM() ? l : t}</span></button>`;
}
const paintSync = () => $$('.syncbox').forEach(b => b.innerHTML = syncHtml());

// ---------- domain ----------
const kF = (cid, per) => `${cid}-${per}-F`;
const mark = (k, sid) => S.marks[k]?.[sid] ?? '';
const pm = (cid, k, sid) => { const e = escuela(curso(cid)); return parseMark(mark(k, sid), e.min, e.max); };
const setMark = (k, sid, v) => { S.marks[k] ??= {}; if (v === '') delete S.marks[k][sid]; else S.marks[k][sid] = v; };
const prom = (cid, per, sid) => mean(S.evals[cid][per].map(e => pm(cid, e.id, sid).n).filter(n => n != null));
const nivel = (cid, n) => { const p = escuela(curso(cid)).pasa; return n == null ? 'nada' : n < p - 3 ? 'n1' : n < p ? 'n2' : n < 9 ? 'n3' : 'n4'; };
const cerrado = (cid, per) => S.conf[`${cid}-${per}`];
function avisos(cid, per = perDe(cid)) {
  if (cerrado(cid, per)) return [];
  const out = [], st = alumnos(cid), P = perDatos(cid, per);
  if (!st.length) return [{ t: 'vacio', bloquea: true, txt: 'Este curso todavía no tiene estudiantes.', act: 'cargar', arg: cid, btn: 'Cargar lista' }];
  if (!S.evals[cid][per].length) return [{ t: 'vacio', bloquea: true, txt: 'Todavía no hay evaluaciones en este período.', act: 'evedit', arg: '', btn: 'Agregar la primera' }];
  if (per !== perDe(cid) && P.hasta < HOY) out.push({ t: 'periodo', txt: `Este es el ${P.nombre}, que terminó el ${fecha(P.hasta)}.`, act: 'per', arg: perDe(cid), btn: 'Ir al actual' });
  for (const e of S.evals[cid][per]) {
    if (!e.fecha) out.push({ t: 'dato', txt: `«${e.nombre}» no tiene fecha.`, act: 'evedit', arg: e.id, btn: 'Poner fecha' });
    else if (e.fecha < P.desde || e.fecha > P.hasta) out.push({ t: 'periodo', txt: `«${e.nombre}» es del ${fecha(e.fecha)}, fuera del ${P.nombre}.`, act: 'evedit', arg: e.id, btn: 'Corregir' });
    st.forEach(s => { const m = pm(cid, e.id, s.id); if (m.err) out.push({ t: 'escala', bloquea: true, txt: `${al(s)}, ${e.nombre}: ${m.err}.`, act: m.sug ? 'sug' : 'celda', arg: `${e.id}|${s.id}|${fmt(m.sug)}`, btn: m.sug ? `Poner ${fmt(m.sug)}` : 'Corregir' }); });
    const f = st.filter(s => pm(cid, e.id, s.id).empty);
    if (f.length) out.push({ t: 'falta', n: f.length, ev: e, txt: `${e.nombre}: ${pl(f.length, 'estudiante', 'estudiantes')} sin nota.`, act: 'celda', arg: `${e.id}|${f[0].id}`, btn: 'Completar' });
  }
  const k = kF(cid, per);
  st.forEach(s => { const m = pm(cid, k, s.id); if (m.err) out.push({ t: 'escala', bloquea: true, txt: `${al(s)}, cierre: ${m.err}.`, act: 'celda', arg: `${k}|${s.id}`, btn: 'Corregir' }); });
  const sc = st.filter(s => pm(cid, k, s.id).empty).length;
  if (sc) out.push({ t: 'cierre', bloquea: true, n: sc, txt: `${pl(sc, 'nota', 'notas')} de cierre por poner.`, act: 'promedios', arg: '', btn: 'Usar promedios' });
  const lejos = st.filter(s => Math.abs((pm(cid, k, s.id).n ?? NaN) - prom(cid, per, s.id)) >= 1);
  if (lejos.length) out.push({ t: 'cierre', n: lejos.length, txt: `Cierre a un punto o más del promedio: ${lejos.slice(0, 3).map(s => s.ape).join(', ')}${lejos.length > 3 ? ` y ${lejos.length - 3} más` : ''}.`, act: 'celda', arg: `${k}|${lejos[0].id}`, btn: 'Revisar' });
  return out.sort((a, b) => (b.t === 'escala') - (a.t === 'escala'));
}
const pendientes = cid => avisos(cid).filter(a => a.t !== 'cierre' && a.t !== 'vacio').reduce((n, a) => n + (a.n || 1), 0);
const setAtt = (cid, sid, v) => { S.att[cid] ??= {}; if (v) S.att[cid][sid] = v; else delete S.att[cid][sid]; };
const nAtt = (cid, v) => Object.values(S.att[cid] || {}).filter(x => x === v).length;
const hora = () => ({ clase: '8:05', recreo: '10:40', casa: '19:30' }[U.momento]);
const mins = h => { const [a, b] = h.split(':'); return a * 60 + +b; };

function heroCurso() {
  if (U.hero && curso(U.hero)) return U.hero;
  const D = dia(), now = mins(hora());
  if (U.momento === 'casa') { const c = S.cursos.filter(c => pendientes(c.id)).sort((a, b) => cierreDe(a).localeCompare(cierreDe(b)) || pendientes(b.id) - pendientes(a.id))[0]; if (c) return c.id; }
  return (D.find(x => mins(x.a) > now) || D.at(-1))?.c;
}
function paraHoy() {
  const L = [];
  const sl = dia().filter(d => mins(d.a) < mins(hora()) && !S.listas[d.c] && alumnos(d.c).length).map(d => curso(d.c));
  if (sl.length) L.push({ p: 0, c: sl[0], t: `Falta la lista de ${sl.map(c => c.curso).join(', ')}`, s: sl.length > 1 ? 'Clases que ya terminaron' : 'La clase ya terminó', b: 'Tomarla', act: 'tab', arg: `${sl[0].id}|lista` });
  if (S.demo) L.push({ p: -99, t: 'Estás viendo un ejemplo', s: 'Cuando quieras, cargá tus escuelas y cursos', b: 'Empezar', act: 'cero', arg: '', icon: 'lapiz' });
  if (S.cursos.length && !S.cursos.some(c => c.horario.length)) L.push({ p: .5, t: 'Poné tus horarios', s: 'Así Recreo abre en la clase del momento', b: 'Poner', act: 'horarios', arg: '' });
  S.cursos.forEach(c => {
    if (cerrado(c.id, perDe(c.id))) return;
    const n = pendientes(c.id), d = dias(cierreDe(c));
    if (!alumnos(c.id).length) return L.push({ p: .2, c, t: `${nombre(c)} no tiene estudiantes`, s: 'Con una foto de la lista alcanza', b: 'Cargar', act: 'cargar', arg: c.id });
    if (!S.evals[c.id][perDe(c.id)].length) return L.push({ p: d, c, t: `${nombre(c)} no tiene evaluaciones`, s: `${escuela(c).nombre} cierra ${cuando(cierreDe(c))}`, b: 'Agregar', act: 'tab', arg: `${c.id}|notas` });
    if (n) L.push({ p: d, c, t: `${c.curso} ${c.mat}: ${pl(n, 'dato por completar', 'datos por completar')}`, s: `${escuela(c).nombre} cierra ${cuando(cierreDe(c))}`, b: 'Completar', act: 'completar', arg: c.id });
    else L.push({ p: d - 1, c, t: `${c.curso} ${c.mat} está para confirmar`, s: `Cierra ${cuando(cierreDe(c))}`, b: 'Revisar', act: 'tab', arg: `${c.id}|notas` });
  });
  S.eventos.filter(e => !e.listo && !e.cierre && dias(e.f) >= 0 && dias(e.f) <= e.aviso).forEach(e => L.push({ p: dias(e.f) - .5, c: e.c && curso(e.c), t: e.t, s: [cuando(e.f), e.esc && escId(e.esc).nombre].filter(Boolean).join(', '), b: 'Listo', act: 'evlisto', arg: e.id }));
  const r = S.demo && persona(Data.racha), b = S.demo && persona(Data.cumple);
  if (r && !r.baja && !S.vistos.racha) L.push({ p: 1, c: curso('2a'), t: `${r.nom} ${r.ape} faltó tres clases seguidas`, s: '2° A, conviene avisar a preceptoría', b: 'Ver', act: 'alumno', arg: `${r.id}|2a` });
  if (b && !b.baja && !S.vistos.cumple) L.push({ p: 2, icon: 'torta', c: curso('5a'), t: `Hoy cumple años ${b.nom} ${b.ape}`, s: '5° A', b: 'Listo', act: 'visto', arg: 'cumple' });
  return L.sort((a, b) => a.p - b.p);
}

// ---------- map ----------
// 3D when the device can; the flat map is the fallback (no WebGL, or the library could not load)
const ESTADO = { A: 'ausente', T: 'tarde' };
function dibuja(box) {
  if (!box.clientWidth || !box.clientHeight) return;
  if (!Mundo.listo()) { if (sin3d) { box.classList.remove('tres'); drawMap(box); } return; }
  try { (box.dataset.mode === 'cursos' ? mundoEscuelas : mundoAula)(box); } catch (e) { console.error(e); Mundo.falla(); sin3d = true; box.classList.remove('tres'); drawMap(box); }
}
let sin3d = false;
function mundoEscuelas(box) {
  const hc = !S.alta && heroCurso(), ahora = hc && curso(hc);
  Mundo.escuelas(box, S.escuelas.map(e => { const L = S.cursos.filter(c => c.esc === e.id); return { id: e.id, colores: [...new Set(L.map(c => c.color))].map(k => tonos(k)[1]), gente: L.some(c => alumnos(c.id).length) }; }), id => {
    const e = escId(id), L = S.cursos.filter(c => c.esc === id), aqui = ahora && ahora.esc === id, rep = c => L.filter(x => x.curso === c.curso).length > 1;
    return `${aqui ? `<span class="globo">${U.momento === 'casa' ? 'Lo próximo' : enClase(hc) ? 'Ahora' : 'Hoy'}: ${esc(ahora.curso)}</span>` : ''}${S.alta || !L.length ? `<span class="edif"></span><b class="rot">${esc(e.nombre)}</b>` : `<button class="edif" data-act="entrar" data-arg="${id}"><span class="sr">Entrar a ${esc(e.nombre)}</span></button><b class="rot">${esc(e.nombre)}</b>`}<div class="aulas">${L.map(c => `<button class="c-${c.color}" data-act="${alumnos(c.id).length ? (S.alta ? 'cargar' : 'hero') : 'cargar'}" data-arg="${c.id}" aria-label="${esc(nombre(c))}${alumnos(c.id).length ? '' : ', cargar lista'}">${esc(c.curso)}${rep(c) ? ` ${esc(c.mat.slice(0, 3))}.` : ''}${alumnos(c.id).length ? '' : ic('mas')}</button>`).join('') || '<small>sin cursos</small>'}</div>`;
  }, 'Acá va tu primera escuela');
}
const tonos = k => { const d = document.createElement('i'); d.className = 'c-' + k; $('#app').append(d); const s = getComputedStyle(d), r = [s.getPropertyValue('--f').trim(), s.getPropertyValue('--b').trim()]; d.remove(); return r; };
const enClase = cid => dia().some(d => d.c === cid && mins(d.de) <= mins(hora()) && mins(hora()) < mins(d.a));
function mundoAula(box) {
  const { cid, mode, col } = box.dataset, st = alumnos(cid), [f, b] = tonos(curso(cid).color), raiz = getComputedStyle($('#app')), notas = mode === 'notas'; if (!st.length) return;
  const dato = s => { const raw = notas && col !== 'prom' ? pm(cid, col, s.id) : {}, v = !notas ? null : col === 'prom' ? prom(cid, perDe(cid), s.id) : raw.n; return { cls: raw.err ? 'mal' : nivel(cid, v), t: raw.err ? mark(col, s.id) : raw.aus ? 'Aus.' : v == null ? '' : fmt(Math.round(v * 10) / 10) }; };
  const ropa = (s, i) => { if (!notas) return [b, f, '#ffffff', b, f][(i * 7 + s.ape.length) % 5]; const k = dato(s).cls; return /^n\d$/.test(k) ? raiz.getPropertyValue('--' + k).trim() : '#ffffff'; };
  Mundo.aula(box, `${cid}-${mode}`, st.map((s, i) => ({ id: s.id, ropa: ropa(s, i), estado: notas ? '' : S.att[cid]?.[s.id] || '' })), [f, b], id => {
    const s = persona(id), a = S.att[cid]?.[id], d = notas ? dato(s) : null;
    return `<button class="prov p3 ${notas ? d.cls : a === 'A' ? 'aus' : a === 'T' ? 'tar' : ''}" data-act="prov" data-s="${id}" ${notas ? '' : `aria-pressed="${!!a}"`} aria-label="${esc(al(s))}, ${notas ? d.t || 'sin nota' : ESTADO[a] || 'presente'}"><span class="tarj">${d?.t ? `<i>${esc(d.t)}</i>` : ''}<b>${esc(s.nom || s.ape)}</b><small class="estado">${esc(!notas && ESTADO[a] || s.ape)}</small></span></button>`;
  }, notas ? 50 : 34);
}
function drawMap(box) {
  if (box.dataset.mode === 'cursos') return drawCursos(box);
  const { cid, mode, col } = box.dataset, st = alumnos(cid), w = box.clientWidth, h = box.clientHeight;
  if (!w || !h || !st.length) return;
  const R = regions(st.length, w, h, cid.charCodeAt(0)), small = R[0].cw < 84;
  const val = s => col === 'prom' ? prom(cid, perDe(cid), s.id) : pm(cid, col, s.id).n;
  box.innerHTML = `<svg width="${w}" height="${h}" role="group" aria-label="Mapa de ${esc(nombre(curso(cid)))}">
    <defs><pattern id="olas" width="14" height="8" patternUnits="userSpaceOnUse"><path d="M0 5q3.500-4 7 0t7 0" fill="none" stroke="#4d9fbd" stroke-width="1"/></pattern>
    ${R.map((r, i) => `<clipPath id="k-${cid}-${i}"><path d="${r.d}"/></clipPath>`).join('')}</defs>
    ${st.map((s, i) => {
      const r = R[i], a = S.att[cid]?.[s.id], v = mode === 'notas' ? val(s) : null, raw = mode === 'notas' && col !== 'prom' ? pm(cid, col, s.id) : {};
      const cls = mode === 'notas' ? (raw.err ? 'mal' : nivel(cid, v)) : a === 'A' ? 'aus' : a === 'T' ? 'tar' : '';
      const l3 = mode === 'notas' ? (raw.err ? mark(col, s.id) : raw.aus ? 'Aus.' : v == null ? '' : fmt(Math.round(v * 10) / 10)) : '';
      return `<g class="prov ${cls}" data-act="prov" data-s="${s.id}" role="button" tabindex="0" ${mode === 'lista' ? `aria-pressed="${!!a}"` : ''} aria-label="${esc(al(s))}${mode === 'lista' ? (a === 'A' ? ', ausente' : a === 'T' ? ', tarde' : ', presente') : l3 ? ', ' + l3 : ', sin nota'}">
        <path class="tierra" d="${r.d}"/><path class="banda" d="${r.d}" clip-path="url(#k-${cid}-${i})"/><path class="borde" d="${r.d}"/>
        <text x="${r.x.toFixed(1)}" y="${(r.y - (l3 ? 13 : 1)).toFixed(1)}" class="${small ? 'ch' : ''}"><tspan class="t1">${esc(s.nom)}</tspan><tspan class="t2" x="${r.x.toFixed(1)}" dy="${small ? 13 : 16}">${esc(s.ape)}</tspan>${l3 ? `<tspan class="t3" x="${r.x.toFixed(1)}" dy="${small ? 18 : 21}">${l3}</tspan>` : ''}</text>
        ${mode === 'lista' ? `<text class="estado" x="${r.x.toFixed(1)}" y="${(r.y + (small ? 26 : 32)).toFixed(1)}">${a === 'A' ? 'ausente' : a === 'T' ? 'tarde' : ''}</text>` : ''}</g>`;
    }).join('')}</svg>`;
}
const mapa = (cid, mode, col = '') => `<div class="mapa c-${curso(cid).color}" data-cid="${cid}" data-mode="${mode}" data-col="${col}" style="--filas:${Math.ceil(alumnos(cid).length / 4)}"></div>`;
const roMap = new ResizeObserver(es => es.forEach(e => dibuja(e.target)));
function referencias(cid, col) {
  const p = escuela(curso(cid)).pasa, st = alumnos(cid), c = { n1: 0, n2: 0, n3: 0, n4: 0, nada: 0 };
  st.forEach(s => c[nivel(cid, col === 'prom' ? prom(cid, perDe(cid), s.id) : pm(cid, col, s.id).n)]++);
  return `<ul class="refs">${[['n4', '9 a 10'], ['n3', `${p} a 8,99`], ['n2', `${p - 3} a ${fmt(p - .01)}`], ['n1', `Menos de ${p - 3}`], ['nada', 'Sin nota']].filter(x => c[x[0]]).map(([k, t]) => `<li><i class="${k}"></i>${t}: <b>${c[k]}</b></li>`).join('')}</ul>`;
}

// ---------- pages ----------
const head = (t, s = '', right = '') => `<header class="cab"><div><h1>${t}</h1>${s ? `<p>${s}</p>` : ''}</div>${right}</header>`;
const barraM = () => isM() ? `<div class="barm"><span class="marca">Recreo</span><span class="syncbox">${syncHtml()}</span><button class="icb" data-act="undo" aria-label="Deshacer">${ic('undo')}</button><button class="icb soloreal" data-act="tweak" aria-label="Ajustes del prototipo">${ic('ajus')}</button></div>` : '';

const navDia = () => `<nav class="dia" aria-label="Clases de hoy">${dia().map(x => { const k = curso(x.c), fin = mins(x.a) < mins(hora()); return `<button class="c-${k.color} " data-act="hero" data-arg="${x.c}"><b>${x.de}</b><span>${k.curso}</span>${S.listas[x.c] ? ic('ok') : fin ? '<em>sin lista</em>' : ''}</button>`; }).join('')}</nav>`;
function pHoy() {
  const cid = heroCurso(), L = paraHoy();
  const para = `<aside class="para"><h2>Para hoy</h2>${L.length ? `<ul class="tareas">${L.slice(0, U.todas ? 99 : 6).map(x => `<li><span class="muestra ${x.c ? 'c-' + x.c.color : 'c-tinta'}">${x.icon ? ic(x.icon) : ''}</span><div><b>${esc(x.t)}</b><small>${esc(x.s)}</small></div><button class="btn" data-act="${x.act}" data-arg="${esc(x.arg)}" aria-label="${x.b}: ${esc(x.t)}">${x.b}</button></li>`).join('')}</ul>${L.length > 6 && !U.todas ? `<button class="lnk" data-act="todas">Ver ${pl(L.length - 6, 'más', 'más')}</button>` : ''}` : '<p class="vacio">No queda nada pendiente. A disfrutar el recreo.</p>'}</aside>`;
  if (!U.hero || !curso(U.hero)) {
    const c = cid && curso(cid), d = c && dia().find(x => x.c === cid), casa = U.momento === 'casa', N = S.escuelas.length;
    const sub = !N ? 'Agregá una escuela y sus cursos para empezar.' : !c ? 'Hoy no tenés clases. Tocá una escuela para entrar.' : casa ? `Lo que cierra primero: ${esc(nombre(c))}, ${cuando(cierreDe(c))}.` : `${enClase(cid) ? 'Ahora' : 'Hoy'} ${esc(nombre(c))} en ${esc(escuela(c).nombre)}${d ? `, de ${d.de} a ${d.a}` : ''}.`;
    return `${barraM()}<div class="hoy"><section class="mar">${head('Tus escuelas', sub, !N ? '<button class="btn pri" data-act="ir" data-arg="cursos">Ir a mis cursos</button>' : c ? `<button class="btn pri" data-act="hero" data-arg="${cid}">Entrar a ${esc(c.curso)}</button>` : '')}<div class="mapa" data-mode="cursos" style="--islas:${Math.max(0, Math.ceil(N / 2) - 2)}"></div>${dia().length ? navDia() : ''}</section>${para}</div>`;
  }
  const c = curso(cid), e = escuela(c), D = dia(), d = D.find(x => x.c === cid), casa = (U.aula || (U.momento === 'casa' ? 'notas' : 'lista')) === 'notas';
  const A = nAtt(cid, 'A'), T = nAtt(cid, 'T'), N = alumnos(cid).length, falta = avisos(cid).find(a => a.t === 'falta');
  let sub, cta, modo = 'lista', col = '';
  if (casa) {
    modo = 'notas'; col = falta ? falta.ev.id : 'prom';
    sub = falta ? `${falta.ev.nombre} tiene ${pl(falta.n, 'nota', 'notas')} por cargar. ${e.nombre} cierra ${cuando(cierreDe(c))}.` : `${e.nombre} cierra ${cuando(cierreDe(c))}.`;
    cta = `<button class="btn pri" data-act="completar" data-arg="${cid}">${falta ? `Cargar ${pl(falta.n, 'nota', 'notas')}` : 'Revisar notas'}</button>`;
  } else {
    const now = mins(hora());
    sub = `${!d ? '' : now < mins(d.de) ? `Empieza a las ${d.de}` : now < mins(d.a) ? `Ahora, hasta las ${d.a}` : `Fue de ${d.de} a ${d.a}`}${d ? '. ' : ''}${d?.aula ? d.aula + ', ' : ''}${e.nombre}.`;
    cta = !N ? '' : S.listas[cid] ? `<div class="hecho">${ic('ok')}<span>Lista tomada: ${pl(N - A, 'presente', 'presentes')}</span><button class="lnk" data-act="reabrirlista" data-arg="${cid}">Cambiar</button></div>`
      : `<button class="btn pri" data-act="lista" data-arg="${cid}">${A || T ? `Guardar: ${[A && pl(A, 'ausente', 'ausentes'), T && `${T} tarde`].filter(Boolean).join(', ')}` : 'Están todos'}</button>`;
  }
  const temas = S.plan[cid] || [], tema = S.temas[`${cid}-hoy`];
  return `${barraM()}<div class="hoy"><section class="mar">
    ${head(`<span class="muestra c-${c.color}"></span>${c.curso}, ${c.mat}`, sub, cta)}
    ${!N ? '' : `<div class="herr"><p class="ayuda">${casa ? (falta ? 'Quien está de blanco no tiene nota. Tocalo para cargarla.' : 'El color de la ropa muestra el promedio.') : S.listas[cid] ? 'La lista quedó guardada.' : 'Tocá solo a quien falta. Otro toque: llegó tarde.'}</p><span class="sep"></span><div class="seg" role="group" aria-label="Qué ver en el aula"><button aria-pressed="${!casa}" data-act="aula" data-arg="lista">Asistencia</button><button aria-pressed="${casa}" data-act="aula" data-arg="notas">Notas</button></div></div>`}
    ${N ? mapa(cid, modo, col) : sinGente(c)}
    ${casa ? referencias(cid, col) : `<div class="tema"><label for="tema">Tema de hoy</label><input id="tema" value="${esc(tema || '')}" placeholder="${esc(temas[0] ? 'La clase pasada: ' + temas[0] : 'Qué dieron en esta clase')}" data-tema="${cid}">${tema ? '' : temas.slice(1).map(t => `<button class="chip" data-act="tema" data-arg="${cid}|${esc(t)}">${esc(t)}</button>`).join('')}</div>`}
    <nav class="dia pasillo" aria-label="Cambiar de aula"><button class="volver" data-act="salir">${ic('mapa')}<span>Escuelas</span></button>${S.cursos.filter(x => x.esc === c.esc).map(x => `<button class="c-${x.color} ${x.id === cid ? 'on' : ''}" data-act="hero" data-arg="${x.id}" ${x.id === cid ? 'aria-current="true"' : ''}><b>${esc(x.curso)}</b><span>${esc(x.mat)}</span></button>`).join('')}</nav>
  </section>${para}</div>`;
}

const cItem = c => { const n = pendientes(c.id), ok = cerrado(c.id, perDe(c.id)); return `<button class="cur c-${c.color} ${U.p === 'c' && U.c === c.id ? 'on' : ''}" data-act="curso" data-arg="${c.id}"><b>${esc(c.curso)}</b><span>${esc(c.mat)}</span>${ok ? `<i title="Notas confirmadas">${ic('ok')}</i>` : n ? `<i title="${n} por completar">${n}</i>` : ''}</button>`; };
const arbol = () => S.escuelas.map(e => `<section><h3>${esc(e.nombre)}</h3>${S.cursos.filter(c => c.esc === e.id).map(cItem).join('')}</section>`).join('');

// ---------- schools, courses and students: create, edit, remove ----------
const uid = p => p + Math.random().toString(36).slice(2, 9);
const limpio = t => String(t ?? '').replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim(); // one gate for typed and imported names
const COLORES = ['rosa', 'amarillo', 'verde', 'naranja', 'lila', 'coral', 'menta', 'arena'];
const DIAS = [[1, 'Lu'], [2, 'Ma'], [3, 'Mi'], [4, 'Ju'], [5, 'Vi'], [6, 'Sá']];
const h2 = t => t.padStart(5, '0'), h1 = t => t.replace(/^0/, '');
const orden = L => L.sort((a, b) => al(a).localeCompare(al(b), 'es'));
function addEscuela(nom) {
  const n = limpio(nom), ya = S.escuelas.find(e => norm(e.nombre) === norm(n)); if (ya || !n) return ya;
  const e = { id: uid('e'), nombre: n, lugar: '', min: 1, max: 10, pasa: 7, periodos: Data.periodos(2) };
  S.escuelas.push(e); S.eventos.push(...Data.cierres(e)); return e;
}
function addCurso(eid, { curso: cu, mat }) {
  cu = limpio(cu); mat = limpio(mat);
  const mismos = S.cursos.filter(c => c.esc === eid && norm(c.curso) === norm(cu)), ya = mismos.find(c => norm(c.mat) === norm(mat)); if (ya) return ya;
  // Two subjects in the same course share the student list, so it is loaded once.
  const usados = S.cursos.map(c => c.color), c = { id: uid('c'), esc: eid, curso: cu, mat, grupo: mismos[0]?.grupo || uid('g'), color: mismos[0]?.color || COLORES.find(x => !usados.includes(x)) || COLORES[S.cursos.length % 8], horario: [] };
  S.cursos.push(c); S.grupos[c.grupo] ??= []; S.evals[c.id] = escId(eid).periodos.map(() => []); return c;
}
function addAlumno(g, { ape, nom }) {
  ape = limpio(ape); nom = limpio(nom); if (!ape && !nom) return null;
  if (S.grupos[g].some(s => !s.baja && norm(al(s)) === norm(`${ape}, ${nom}`))) return null;
  const s = { id: uid('s'), ape: ape || nom, nom: ape ? nom : '', faltas: 0, ant: [], prev: [] }; S.grupos[g].push(s); orden(S.grupos[g]); return s;
}
function borrarCurso(cid) {
  const g = curso(cid).grupo;
  for (const k of Object.keys(S.marks)) if (k.startsWith(cid + '-')) delete S.marks[k];
  for (const k of Object.keys(S.conf)) if (k.startsWith(cid + '-')) delete S.conf[k];
  delete S.evals[cid]; delete S.att[cid]; delete S.listas[cid]; delete S.plan[cid]; delete S.temas[cid + '-hoy'];
  S.eventos = S.eventos.filter(e => e.c !== cid); S.cursos = S.cursos.filter(c => c.id !== cid);
  if (!S.cursos.some(c => c.grupo === g)) { S.grupos[g].forEach(s => delete S.obs[s.id]); delete S.grupos[g]; }
}
const nNotas = cid => Object.entries(S.marks).filter(([k]) => k.startsWith(cid + '-')).reduce((n, [, v]) => n + Object.keys(v).length, 0);
let siguiente = null;
const confirma = (t, p, b, fn) => { siguiente = fn; capa(`<h2 class="tit">${esc(t)}</h2><p>${esc(p)}</p><div class="herr"><button class="btn rojo" data-act="si">${esc(b)}</button><button class="btn" data-act="cerrar" autofocus>Cancelar</button></div>`); };
const usar = n => { S = n; undo.length && (U.texto = null); Object.assign(U, { hero: null, p: 'hoy', texto: null, paso: 0, q: '', col: null, sel: null }); persist(); cerrar(); render(); };

// Territory map: every course is a region
function drawCursos(box) {
  const w = box.clientWidth, h = box.clientHeight, L = S.cursos.length ? S.cursos : S.escuelas; if (!w || !h) return;
  if (!L.length) { box.innerHTML = '<p>Acá va a ir apareciendo tu mapa</p>'; return; }
  const R = regions(L.length, w, h, 5, 1), corta = (t, k) => t.length > k ? t.slice(0, k - 1) + '…' : t;
  box.innerHTML = `<svg width="${w}" height="${h}" role="group" aria-label="Mapa de tus cursos"><defs>${R.map((r, i) => `<clipPath id="kc-${i}"><path d="${r.d}"/></clipPath>`).join('')}</defs>${L.map((c, i) => {
    const r = R[i], k = Math.floor(r.cw / 9), n = c.mat != null && alumnos(c.id).length, x = r.x.toFixed(1), t = c.mat == null ? [corta(c.nombre, k), '', ''] : [c.curso, corta(c.mat, k + 2), n ? pl(n, 'estudiante', 'estudiantes') : 'sin lista'];
    return `<g class="prov c-${c.color || 'tinta'} ${S.nuevo === c.id ? 'nace' : ''}" ${c.mat == null ? '' : `data-act="${S.alta || !n ? 'cargar' : 'hero'}" data-arg="${c.id}" role="button" tabindex="0" aria-label="${esc(t.join(' '))}"`}><path class="tierra" d="${r.d}"/><path class="banda" d="${r.d}" clip-path="url(#kc-${i})"/><path class="borde" d="${r.d}"/><text x="${x}" y="${(r.y - 8).toFixed(1)}"><tspan class="t1">${esc(t[0])}</tspan><tspan class="t2" x="${x}" dy="17">${esc(t[1])}</tspan><tspan class="t2" x="${x}" dy="17">${esc(t[2])}</tspan></text></g>`;
  }).join('')}</svg>`;
}

const comoCargar = cid => `<div class="formas"><button type="button" class="forma" data-act="ejfoto" data-arg="${cid}">${ic('foto')}<b>Foto de la lista</b><small>Del registro, del parte o de la pantalla</small></button><button type="button" class="forma" data-act="ejhoja" data-arg="${cid}">${ic('sube')}<b>Excel o plantilla</b><small>Como la tengas, reconocemos los nombres</small></button></div>`;
const miArchivo = id => `<label class="lnk propio">Usar un Excel mío<input type="file" accept=".xlsx,.xls,.csv,.ods" data-lista="${id}"></label>`;
const sinGente = c => `<div class="primero"><h2>${esc(c.curso)} todavía no tiene estudiantes</h2><p>Cargá la lista una sola vez y sirve para la asistencia, las notas y los informes.</p>${comoCargar(c.id)}<button class="lnk" data-act="cargar" data-arg="${c.id}">Pegar o escribir la lista</button></div>`;
const bajas = c => { const L = (S.grupos[c.grupo] || []).filter(s => s.baja); return L.length ? `<details class="bajas"><summary>${pl(L.length, 'estudiante dado de baja', 'estudiantes dados de baja')}</summary>${L.map(s => `<div><span>${esc(al(s))}<small> desde el ${fecha(s.baja)}</small></span><button class="lnk" data-act="volver" data-arg="${s.id}">Reincorporar</button><button class="lnk" data-act="alumata" data-arg="${s.id}">Eliminar</button></div>`).join('')}</details>` : ''; };

const pisa = (c, h) => S.cursos.flatMap(x => x.horario.filter(y => y !== h && y.d === h.d && mins(y.de) < mins(h.a) && mins(h.de) < mins(y.a)).map(() => x))[0];
const horarioH = c => `<div class="hor" id="hor-${c.id}"><div class="dias" role="group" aria-label="Días de ${esc(nombre(c))}">${DIAS.map(([d, t]) => `<button type="button" aria-pressed="${c.horario.some(h => h.d === d)}" data-act="hdia" data-arg="${c.id}|${d}">${t}</button>`).join('')}</div>${c.horario.map((h, i) => { const p = pisa(c, h); return `<div class="hfila"><b>${DIAS.find(x => x[0] === h.d)[1]}</b><input type="time" value="${h2(h.de)}" data-h="${c.id}|${i}|de" aria-label="Desde"><span>a</span><input type="time" value="${h2(h.a)}" data-h="${c.id}|${i}|a" aria-label="Hasta"><input value="${esc(h.aula || '')}" placeholder="Aula" data-h="${c.id}|${i}|aula" aria-label="Aula">${mins(h.a) <= mins(h.de) ? '<small class="mal">Termina antes de empezar</small>' : p ? `<small class="mal">Se pisa con ${esc(nombre(p))}</small>` : ''}</div>`; }).join('')}</div>`;
const horTxt = c => c.horario.map(h => `${DIAS.find(x => x[0] === h.d)[1]} ${h.de}`).join(', ');

function pCursos() {
  return `${barraM()}<div class="pag">${head('Mis cursos', S.escuelas.length ? `${pl(S.escuelas.length, 'escuela', 'escuelas')}, ${pl(S.cursos.length, 'curso', 'cursos')}. Acá agregás, editás y das de baja.` : 'Empezá por una escuela.', `<div class="herr"><button class="btn" data-act="cargar" data-arg="todo">${ic('sube')}Cargar todo por Excel</button><button class="btn pri" data-act="escedit" data-arg="">${ic('mas')}Escuela</button></div>`)}
  ${S.escuelas.map(e => { const L = S.cursos.filter(c => c.esc === e.id), P = e.periodos[Math.max(0, e.periodos.findLastIndex(p => p.desde <= HOY))]; return `<section class="esc"><header><div><h2>${esc(e.nombre)}</h2><small>${e.lugar ? esc(e.lugar) + '. ' : ''}Escala ${e.min} a ${e.max}, aprueba con ${e.pasa}. El ${P.nombre} cierra el ${fecha(P.hasta)}.</small></div><button class="btn" data-act="escedit" data-arg="${e.id}" aria-label="Editar ${esc(e.nombre)}">${ic('lapiz')}Editar</button></header>
    ${L.map(c => { const n = alumnos(c.id).length; return `<div class="fcurso">${cItem(c)}<div class="fdat">${n ? `<button class="lnk" data-act="tab" data-arg="${c.id}|gente">${pl(n, 'estudiante', 'estudiantes')}</button>` : `<button class="btn avi" data-act="cargar" data-arg="${c.id}">Cargar lista</button>`}${c.horario.length ? `<span>${horTxt(c)}</span>` : `<button class="lnk" data-act="curedit" data-arg="${c.id}">Poner horario</button>`}</div><button class="icb" data-act="curedit" data-arg="${c.id}" aria-label="Editar ${esc(nombre(c))}">${ic('lapiz')}</button></div>`; }).join('')}
    <button class="btn suave" data-act="curnuevo" data-arg="${e.id}">${ic('mas')}Agregar cursos</button></section>`; }).join('') || `<div class="primero"><h2>Todavía no hay nada cargado</h2><p>Agregá una escuela a mano, o traé escuelas, cursos y estudiantes juntos en un Excel.</p></div>`}</div>`;
}

// ---------- first day ----------
const PASOS = ['Escuelas', 'Cursos', 'Listas', 'Horarios'];
const quitar = (act, id, t) => `<span class="ficha1">${esc(t)}<button data-act="${act}" data-arg="${id}" aria-label="Quitar ${esc(t)}">${ic('x')}</button></span>`;
const curForm = e => `<form class="fcur" data-esc="${e.id}" autocomplete="off"><input id="nc-${e.id}" data-cursos="${e.id}" aria-label="Cursos de ${esc(e.nombre)}" placeholder="3B Lengua, 5A Literatura"><button class="btn">Agregar</button></form><p class="nota previa" id="pv-${e.id}"></p>`;
function pInicio() {
  const p = U.paso, listos = S.cursos.filter(c => alumnos(c.id).length).length;
  const cuerpo = [
    () => `<h1>¿En qué escuelas das clases?</h1><p>Vamos a armar tu mapa: escuelas, cursos y estudiantes. Se hace una sola vez y podés frenar cuando quieras.</p>
      <form id="fesc" class="fcur" autocomplete="off"><input id="ne" aria-label="Nombre de la escuela" placeholder="Nombre de la escuela" autofocus><button class="btn">Agregar</button></form>
      ${S.escuelas.length ? `<div class="fichas">${S.escuelas.map(e => quitar('escquita', e.id, e.nombre)).join('')}</div>` : ''}
      <div class="otras"><p><b>¿Tenés todo en un Excel?</b> Traé escuelas, cursos y estudiantes juntos.</p><button class="btn" data-act="cargar" data-arg="todo">${ic('sube')}Cargar todo junto</button>${S.escuelas.length ? '' : '<p><b>¿Solo querés mirar?</b> Entrá a un ejemplo con datos inventados.</p><button class="btn" data-act="ejemplo">Ver un ejemplo</button>'}</div>`,
    () => `<h1>¿Qué cursos tenés?</h1><p>Escribilos de corrido, como te salga. Si la materia es la misma, ponela una vez al final: «3B, 3C y 4A Matemática».</p>${S.escuelas.map(e => `<section class="ines"><h2>${esc(e.nombre)}</h2>${curForm(e)}<div class="fichas">${S.cursos.filter(c => c.esc === e.id).map(c => quitar('curquita', c.id, nombre(c))).join('')}</div></section>`).join('')}`,
    () => `<h1>Cargá las listas</h1><p>Sacale una foto a la lista, subí un Excel o pegala. ${listos ? `Van ${listos} de ${S.cursos.length}.` : 'Si ahora no las tenés a mano, seguí igual.'}</p><div class="ines">${S.cursos.map(c => { const n = alumnos(c.id).length; return `<div class="fini c-${c.color}"><span class="muestra"></span><div><b>${esc(nombre(c))}</b><small>${esc(escuela(c).nombre)}</small></div>${n ? `<button class="lnk" data-act="cargar" data-arg="${c.id}">${ic('ok')}${pl(n, 'estudiante', 'estudiantes')}</button>` : `<button class="btn" data-act="cargar" data-arg="${c.id}">Cargar lista</button>`}</div>`; }).join('')}</div>`,
    () => `<h1>¿Cuándo los tenés?</h1><p>Con esto Recreo se abre directo en la clase que estás dando. Tocá los días y ajustá la hora.</p>${S.cursos.map(c => `<section class="ines"><h2><span class="muestra c-${c.color}"></span>${esc(nombre(c))}</h2>${horarioH(c)}</section>`).join('')}`,
  ][p]();
  const puede = p === 0 ? S.escuelas.length : p === 1 ? S.cursos.length : true, faltan = p === 2 && listos < S.cursos.length || p === 3 && !S.cursos.some(c => c.horario.length);
  return `<div class="inicio"><section class="ipan"><header><span class="marca">Recreo</span><ol>${PASOS.map((t, i) => `<li class="${i === p ? 'on' : i < p ? 'ya' : ''}" ${i === p ? 'aria-current="step"' : ''}>${t}</li>`).join('')}</ol></header><div class="icue">${cuerpo}</div>
    <footer>${p ? '<button class="btn" data-act="paso" data-arg="-1">Atrás</button>' : ''}<span class="sep"></span><button class="btn pri" data-act="paso" data-arg="1" ${puede ? '' : 'disabled'}>${p === 3 ? (faltan ? 'Entrar y hacerlo después' : 'Entrar a Recreo') : faltan ? 'Seguir, lo hago después' : 'Seguir'}</button></footer></section><div class="mapa" data-mode="cursos"></div></div>`;
}

// ---------- editors ----------
const perForm = P => P.map((p, i) => `<fieldset><legend>${esc(p.nombre)}</legend><label>Empieza<input type="date" id="pd-${i}" required value="${p.desde}"></label><label>Cierre de notas<input type="date" id="ph-${i}" required value="${p.hasta}"></label></fieldset>`).join('');
function escForm(id) {
  const e = escId(id) || { nombre: '', lugar: '', min: 1, max: 10, pasa: 7, periodos: Data.periodos(2) };
  capa(`<h2 class="tit">${id ? 'Editar escuela' : 'Nueva escuela'}</h2><form id="fescd" data-id="${id}"><label>Nombre<input id="xn" required maxlength="60" autofocus value="${esc(e.nombre)}"></label><label>Barrio o localidad (opcional)<input id="xl" maxlength="60" value="${esc(e.lugar)}"></label>
    <div class="tres"><label>Nota mínima<input id="xmin" type="number" step="1" min="0" required value="${e.min}"></label><label>Nota máxima<input id="xmax" type="number" step="1" required value="${e.max}"></label><label>Aprueba con<input id="xpa" type="number" step="0.5" required value="${e.pasa}"></label></div>
    <label>El año se divide en<select id="xq"><option value="2" ${e.periodos.length === 2 ? 'selected' : ''}>2 cuatrimestres</option><option value="3" ${e.periodos.length === 3 ? 'selected' : ''}>3 trimestres</option></select></label><div id="xper" class="pers">${perForm(e.periodos)}</div><p class="nota mal" id="xerr" role="alert"></p>
    <div class="herr"><button class="btn pri">Guardar escuela</button>${id ? `<span class="sep"></span><button type="button" class="btn borra" data-act="escborrar" data-arg="${id}">Eliminar</button>` : ''}</div></form>`);
}
function curEdit(id) {
  const c = curso(id);
  capa(`<h2 class="tit">Editar curso</h2><form id="fcurd" data-id="${id}"><div class="tres dosc"><label>Curso<input id="kc" required maxlength="20" value="${esc(c.curso)}"></label><label>Materia<input id="km" required maxlength="50" value="${esc(c.mat)}"></label></div><fieldset class="cols"><legend>Color</legend>${COLORES.map(k => `<label class="c-${k}"><input type="radio" name="kcol" value="${k}" ${k === c.color ? 'checked' : ''}><span class="sr">${k}</span></label>`).join('')}</fieldset></form>
    <h3>Horario</h3>${horarioH(c)}<div class="herr"><button class="btn pri" form="fcurd">Guardar curso</button><button class="btn" data-act="cargar" data-arg="${id}">Cargar estudiantes</button><span class="sep"></span><button class="btn borra" data-act="curborrar" data-arg="${id}">Eliminar</button></div>`);
}
function aluForm(sid, cid) {
  const s = persona(sid) || { ape: '', nom: '', faltas: 0, prev: [] }, G = [...new Map(S.cursos.map(c => [c.grupo, c])).values()];
  capa(`<h2 class="tit">${sid ? 'Editar estudiante' : `Nuevo estudiante de ${esc(curso(cid).curso)}`}</h2><form id="falu" data-id="${sid}" data-c="${cid}"><label>Apellido<input id="ya" required maxlength="50" ${sid ? '' : 'autofocus'} value="${esc(s.ape)}"></label><label>Nombre<input id="yn" maxlength="50" value="${esc(s.nom)}"></label>${sid ? `<label>Faltas hasta hoy<input id="yf" type="number" min="0" value="${s.faltas}"></label><label>Materias que debe, separadas por coma<input id="yp" value="${esc(s.prev.join(', '))}"></label><label>Curso<select id="yg">${G.map(c => `<option value="${c.grupo}" ${c.grupo === curso(cid).grupo ? 'selected' : ''}>${esc(c.curso)}, ${esc(escuela(c).nombre)}</option>`).join('')}</select></label>` : ''}<div class="herr"><button class="btn pri">${sid ? 'Guardar cambios' : 'Guardar'}</button>${sid ? `<span class="sep"></span><button type="button" class="btn borra" data-act="alubaja" data-arg="${sid}">Dar de baja</button>` : '<button class="btn" name="otro" value="1">Guardar y agregar otro</button>'}</div></form>`);
}

// ---------- loading lists: photo, sheet, paste ----------
let carga = null;
function cargarForm(id) {
  if (id === 'todo') return capa(`<h2 class="tit">Cargar todo por Excel</h2><p>Una fila por estudiante, con estas columnas: Escuela, Curso, Materia, Apellido, Nombre. Creamos lo que falte.</p><div class="formas una"><button type="button" class="forma" data-act="ejhoja" data-arg="todo">${ic('sube')}<b>Cargar el Excel</b><small>En el prototipo se completa solo, con datos de ejemplo</small></button></div><div class="herr"><button class="lnk" data-act="plantilla" data-arg="todo">Bajar la plantilla</button>${miArchivo('todo')}</div>`);
  const c = curso(id);
  capa(`<h2 class="tit">Cargar estudiantes de ${esc(c.curso)}</h2>${comoCargar(id)}<form id="fpega" data-c="${id}"><label>O pegá la lista, un nombre por renglón<textarea id="pega" rows="5" placeholder="Acosta, Lucía&#10;Benítez, Ana&#10;Cabrera, Tomás"></textarea></label><button class="btn">Revisar lista</button></form><p class="nota">Esto es un prototipo: con la foto o el Excel, la lista se completa sola con estudiantes de ejemplo.</p><div class="herr"><button class="lnk" data-act="plantilla" data-arg="${id}">Bajar plantilla</button>${miArchivo(id)}</div>`);
}
function revisar(cid, filas, foto = null) {
  const g = curso(cid).grupo, ya = new Set(S.grupos[g].filter(s => !s.baja).map(s => norm(al(s)))), vistos = new Set();
  filas = filas.map(f => ({ ape: limpio(f.ape), nom: limpio(f.nom) })).filter(f => f.ape || f.nom).slice(0, 80);
  if (!filas.length) { cargarForm(cid); return toast('No encontramos nombres ahí. Probá con otra foto, o pegá la lista.'); }
  filas.forEach(f => { const k = norm(`${f.ape}, ${f.nom}`); f.ya = ya.has(k); f.rep = !f.ya && vistos.has(k); vistos.add(k); });
  carga = { cid, filas, foto }; pintarRevision();
}
function pintarRevision() {
  const { cid, filas, foto } = carga, ya = filas.filter(f => f.ya).length, L = filas.filter(f => !f.ya), raros = L.filter(f => f.rep || !f.nom || !f.ape).length;
  if (!L.length) { cerrar(); return toast(`Todos esos estudiantes ya están en ${curso(cid).curso}.`); }
  carga.filas = L; carga.ya = (carga.ya || 0) + ya;
  capa(`<h2 class="tit">Encontramos ${pl(L.length, 'estudiante', 'estudiantes')}</h2><p>Tocá un nombre para corregirlo.${carga.ya ? ` ${pl(carga.ya, 'ya estaba y se saltea', 'ya estaban y se saltean')}.` : ''}</p>${raros ? `<p class="avi">${ic('alerta')}${pl(raros, 'renglón para revisar, marcado en amarillo', 'renglones para revisar, marcados en amarillo')}.</p>` : ''}
    <div class="revl ${foto ? 'conf' : ''}">${foto ? `<img src="${foto}" alt="La foto de la lista">` : ''}<form id="frev"><div class="rfila rcab"><span>Apellido</span><span>Nombre</span><button type="button" class="lnk" data-act="invertir">Invertir</button></div>${L.map((f, i) => `<div class="rfila ${f.rep || !f.nom || !f.ape ? 'raro' : ''}"><input data-rv="${i}|ape" value="${esc(f.ape)}" aria-label="Apellido ${i + 1}"><input data-rv="${i}|nom" value="${esc(f.nom)}" aria-label="Nombre ${i + 1}" placeholder="Falta el nombre"><button type="button" class="icb" data-act="rvquita" data-arg="${i}" aria-label="Quitar ${esc(f.ape)}">${ic('x')}</button></div>`).join('')}<button type="button" class="lnk" data-act="rvmas">Agregar un renglón</button></form></div>
    <div class="herr pie"><button class="btn pri" form="frev">Guardar en ${esc(curso(cid).curso)}</button><button class="btn" data-act="cargar" data-arg="${cid}">Volver</button></div>`, 'ancha');
}
// CSV carries no encoding: Excel in Spanish saves Windows-1252, everything else UTF-8. Real workbooks start with PK or D0CF.
async function leerLibro(f) {
  await loadXlsx(); const buf = await f.arrayBuffer(), b = new Uint8Array(buf);
  if ((b[0] === 0x50 && b[1] === 0x4B) || (b[0] === 0xD0 && b[1] === 0xCF)) return XLSX.read(buf);
  let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { t = new TextDecoder('windows-1252').decode(buf); }
  return XLSX.read(t, { type: 'string' });
}
async function leerHoja(f) { const wb = await leerLibro(f); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); }
async function listaFile(f, id) {
  if (!f) return;
  try {
    const r = leerLista(await leerHoja(f));
    if (r.todo) return revisarTodo(r.filas);
    if (id === 'todo') return toast('Faltan las columnas Escuela y Curso. Bajá la plantilla para ver cómo va.');
    revisar(id, r.filas);
  } catch (e) { toast(e?.message === 'lib' ? 'Para leer el Excel hace falta internet la primera vez.' : 'No pudimos leer ese archivo. Probá guardarlo como .xlsx o .csv.'); }
}
function revisarTodo(filas) {
  const E = new Map(); let sinNombre = 0;
  filas.forEach(f => {
    const k = norm(f.escuela), c = parseCursos(`${f.curso} ${f.mat}`)[0], cu = c && !c.err ? c : { curso: f.curso, mat: f.mat };
    if (!E.has(k)) E.set(k, { nombre: limpio(f.escuela), cursos: new Map() });
    const M = E.get(k).cursos, kc = norm(cu.curso + '|' + cu.mat); if (!M.has(kc)) M.set(kc, { curso: limpio(cu.curso), mat: limpio(f.mat ? cu.mat : cu.mat || 'Sin materia'), al: [] });
    if (f.ape || f.nom) M.get(kc).al.push(f); else sinNombre++;
  });
  carga = { todo: [...E.values()] }; const nc = carga.todo.reduce((n, e) => n + e.cursos.size, 0), na = filas.length - sinNombre;
  capa(`<h2 class="tit">Encontramos ${pl(E.size, 'escuela', 'escuelas')}, ${pl(nc, 'curso', 'cursos')} y ${pl(na, 'estudiante', 'estudiantes')}</h2>${carga.todo.map(e => `<div><h3>${esc(e.nombre)}</h3><ul class="obs">${[...e.cursos.values()].map(c => `<li><span>${esc(c.curso)} ${esc(c.mat)}</span><b>${c.al.length}</b></li>`).join('')}</ul></div>`).join('')}<div class="herr"><button class="btn pri" data-act="todook" autofocus>Cargar todo</button><button class="btn" data-act="cerrar">Cancelar</button></div>`);
}
// shortcut: photo and sheet loading are simulated. A real version needs a service that reads the image.
let lectura = 0;
const listaEjemplo = cid => { const k = S.cursos.indexOf(curso(cid)); return Data.lista(k + 60, 22 + k * 5 % 9); };
function dibujarLista(cid, L) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), h = 40; c.width = 900; c.height = 170 + L.length * h;
  x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, c.width, c.height); x.translate(14, -4); x.rotate(.006); x.fillStyle = '#1c1c22';
  x.font = '700 32px Arial'; x.fillText(`Listado de estudiantes, ${curso(cid).curso}`, 60, 80); x.font = '25px Arial';
  L.forEach((s, i) => { const y = 136 + i * h; x.fillText(i + 1, 60, y); x.fillText(`${s.ape.toUpperCase()}, ${s.nom}`, 120, y); x.fillRect(50, y + 11, 760, 1); });
  return c.toDataURL('image/jpeg', .8);
}
function ejemploLista(id, conFoto) {
  const mia = ++lectura, L = id === 'todo' ? null : listaEjemplo(id), foto = conFoto ? dibujarLista(id, L) : null;
  capa(`<h2 class="tit">${foto ? 'Leyendo la foto…' : 'Leyendo el Excel…'}</h2><p>Buscamos los nombres.</p><div class="leyendo">${foto ? `<img src="${foto}" alt="Foto de una lista de ejemplo">` : ''}</div><button class="btn" data-act="cargar" data-arg="${id}">Cancelar</button>`);
  setTimeout(() => { if (mia !== lectura || !$('.leyendo')) return; if (L) revisar(id, L, foto); else revisarTodo(Data.planillaTodo()); }, foto ? 1500 : 900);
}
async function plantilla(id) {
  try {
    await loadXlsx(); const wb = XLSX.utils.book_new(), todo = id === 'todo', H = todo ? ['Escuela', 'Curso', 'Materia', 'Apellido', 'Nombre'] : ['Apellido', 'Nombre'], ej = [['E.E.S. N° 1', '3B', 'Lengua', 'Benítez', 'Ana'], ['E.E.S. N° 1', '3B', 'Lengua', 'Sosa', 'Bruno'], ['Instituto Belgrano', '5A', 'Literatura', 'Paz', 'Uma']];
    const mk = r => { const ws = XLSX.utils.aoa_to_sheet(r); ws['!cols'] = H.map(() => ({ wch: 24 })); return ws; };
    XLSX.utils.book_append_sheet(wb, mk([H]), 'Completar'); XLSX.utils.book_append_sheet(wb, mk([H, ...ej.map(r => todo ? r : r.slice(3))]), 'Ejemplo');
    await guardar(todo ? 'plantilla-recreo.xlsx' : 'plantilla-estudiantes.xlsx', new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })]));
  } catch (e) { toast(e?.message === 'lib' ? 'Para armar la plantilla hace falta internet la primera vez.' : 'No se descargó la plantilla. Probá de nuevo.'); }
}
const celebra = cid => { const c = curso(cid), falta = S.cursos.find(x => !alumnos(x.id).length); capa(`<h2 class="tit">${esc(c.curso)} ya tiene a su gente</h2><p>${pl(alumnos(cid).length, 'estudiante', 'estudiantes')}. ${S.cursos.filter(x => x.grupo === c.grupo).length > 1 ? 'La lista sirve para todas tus materias en este curso.' : 'Desde acá tomás lista y cargás notas.'}</p><div class="mar chico">${mapa(cid, 'lista')}</div><div class="herr">${falta ? `<button class="btn pri" data-act="cargar" data-arg="${falta.id}">Cargar ${esc(nombre(falta))}</button>` : ''}<button class="btn ${falta ? '' : 'pri'}" data-act="cerrar">Listo</button></div>`, 'ancha quieta'); };

const ADM = {
  si: () => { const f = siguiente; siguiente = null; f?.(); }, ejemplo: () => usar(Data.seed()), cero: () => { snap(); usar(Data.vacio()); toast('Empezás de cero. El ejemplo queda a un toque.', true); },
  paso: d => { if (U.paso === 3 && d > 0) { change(() => { S.alta = false; }); U.p = 'hoy'; U.paso = 0; keepUi(); return render(); } U.paso = Math.max(0, Math.min(3, U.paso + +d)); keepUi(); render(); $('#main').scrollTop = 0; ($('.icue input') || $('.icue h1'))?.focus?.(); },
  escquita: id => { change(() => { S.cursos.filter(c => c.esc === id).forEach(c => borrarCurso(c.id)); S.escuelas = S.escuelas.filter(e => e.id !== id); S.eventos = S.eventos.filter(e => e.esc !== id); }); cerrar(); toast('Escuela eliminada.', true); render(); },
  curquita: id => { change(() => borrarCurso(id)); cerrar(); toast('Curso eliminado.', true); render(); },
  escedit: escForm, curedit: curEdit, cargar: cargarForm, plantilla, ejfoto: id => ejemploLista(id, true), ejhoja: id => ejemploLista(id, false), horarios: () => { U.p = 'cursos'; render(); const c = S.cursos.find(c => !c.horario.length); c && curEdit(c.id); },
  curnuevo: id => capa(`<h2 class="tit">Agregar cursos</h2><p>${esc(escId(id).nombre)}. Escribilos de corrido, separados por coma.</p>${curForm(escId(id))}`),
  escborrar: id => { const L = S.cursos.filter(c => c.esc === id), n = L.reduce((a, c) => a + nNotas(c.id), 0); confirma(`¿Eliminar ${escId(id).nombre}?`, L.length ? `Se eliminan también ${pl(L.length, 'curso', 'cursos')}, sus estudiantes y ${pl(n, 'nota', 'notas')}. Podés deshacerlo enseguida.` : 'No tiene cursos cargados.', 'Eliminar escuela', () => ADM.escquita(id)); },
  curborrar: id => { const solo = S.cursos.filter(c => c.grupo === curso(id).grupo).length === 1; confirma(`¿Eliminar ${nombre(curso(id))}?`, `Se eliminan ${pl(nNotas(id), 'nota', 'notas')}${solo ? ` y ${pl(alumnos(id).length, 'estudiante', 'estudiantes')}` : '. Los estudiantes quedan, porque tenés otra materia en el curso'}. Podés deshacerlo enseguida.`, 'Eliminar curso', () => ADM.curquita(id)); },
  hdia: a => { const [id, d] = a.split('|'), c = curso(id), i = c.horario.findIndex(h => h.d === +d), m = c.horario.at(-1) || S.cursos.flatMap(x => x.horario).at(-1); change(() => { if (i >= 0) c.horario.splice(i, 1); else { c.horario.push({ d: +d, de: m?.de || '7:40', a: m?.a || '9:00', aula: c.horario[0]?.aula || '' }); c.horario.sort((x, y) => x.d - y.d); } }); pintarHorarios(); U.sucio = true; $(`[data-act="hdia"][data-arg="${a}"]`)?.focus(); if (S.alta) { const f = $('.inicio footer .pri'), t = document.createElement('div'); t.innerHTML = pInicio(); f.textContent = $('footer .pri', t).textContent; } },
  alta1: cid => aluForm('', cid), aluedit: a => { cerrar(); aluForm(...a.split('|')); },
  alubaja: id => { const s = persona(id); change(() => { s.baja = HOY; }); cerrar(); toast(`${s.nom} ${s.ape} ya no aparece en el curso. Sus notas se conservan.`, true); render(); },
  volver: id => { change(() => { delete persona(id).baja; }); toast('Volvió al curso.', true); render(); },
  alumata: id => { const s = persona(id); confirma(`¿Eliminar a ${s.nom} ${s.ape}?`, 'Se borran sus notas y observaciones. Podés deshacerlo enseguida.', 'Eliminar', () => { change(() => { for (const g in S.grupos) S.grupos[g] = S.grupos[g].filter(x => x.id !== id); Object.values(S.marks).forEach(m => delete m[id]); delete S.obs[id]; Object.values(S.att).forEach(m => delete m[id]); }); cerrar(); toast('Estudiante eliminado.', true); render(); }); },
  invertir: () => { carga.filas.forEach(f => { [f.ape, f.nom] = [f.nom, f.ape]; }); pintarRevision(); }, rvquita: i => { carga.filas.splice(+i, 1); carga.filas.length ? pintarRevision() : cargarForm(carga.cid); }, rvmas: () => { carga.filas.push({ ape: '', nom: '' }); pintarRevision(); $$('[data-rv$="|ape"]').at(-1).focus(); },
  todook: () => { let n = 0; change(() => carga.todo.forEach(e => { const E = addEscuela(e.nombre); e.cursos.forEach(c => { const C = addCurso(E.id, c); c.al.forEach(a => { if (addAlumno(C.grupo, a)) n++; }); }); })); cerrar(); if (S.alta) U.paso = 3; render(); toast(`Listo: ${pl(n, 'estudiante cargado', 'estudiantes cargados')}.`, true); },
};
const pintarHorarios = () => S.cursos.forEach(c => { const b = $('#hor-' + c.id); if (b) b.outerHTML = horarioH(c); });
const ADMF = {
  fesc: () => { const v = $('#ne').value; if (!limpio(v)) return; change(() => addEscuela(v)); render(); $('#ne').focus(); },
  fcur: f => { const i = $('input', f), L = parseCursos(i.value), ok = L.filter(c => !c.err && c.mat), mal = L.filter(c => c.err || !c.mat); if (!ok.length) return i.focus(); const id = i.id; change(() => ok.forEach(c => addCurso(f.dataset.esc, c))); if (!S.alta) cerrar(); render(); if (S.alta) { const n = $('#' + id); n.value = mal.map(c => c.err || c.curso).join(', '); n.focus(); previa(n); } else toast(`${pl(ok.length, 'curso agregado', 'cursos agregados')}.`, true); },
  fescd: f => {
    const id = f.dataset.id, v = q => $(q).value, min = +v('#xmin'), max = +v('#xmax'), pasa = +v('#xpa'), n = +v('#xq'), viejo = escId(id), base = viejo?.periodos.length === n ? viejo.periodos : Data.periodos(n), P = base.map((p, i) => ({ nombre: p.nombre, desde: v('#pd-' + i), hasta: v('#ph-' + i) })), err = t => { $('#xerr').textContent = t; };
    if (!limpio(v('#xn'))) return err('Escribí el nombre de la escuela.');
    if (!(min < pasa && pasa <= max)) return err(`La nota para aprobar tiene que estar entre ${min} y ${max}.`);
    if (P.some((p, i) => p.desde >= p.hasta || (i && p.desde <= P[i - 1].hasta))) return err('Revisá las fechas: cada período empieza después de que cierra el anterior.');
    if (viejo && S.cursos.some(c => c.esc === id && S.evals[c.id].slice(n).some(x => x.length))) return err('Ya hay evaluaciones en el tercer trimestre. Borralas antes de pasar a cuatrimestres.');
    change(() => {
      const e = viejo || addEscuela(v('#xn')); Object.assign(e, { nombre: limpio(v('#xn')), lugar: limpio(v('#xl')), min, max, pasa, periodos: P });
      const antes = S.eventos.filter(x => x.cierre && x.esc === e.id); S.eventos = S.eventos.filter(x => !antes.includes(x)).concat(Data.cierres(e).map(x => ({ ...x, aviso: antes.find(y => y.id === x.id)?.aviso ?? 3 })));
      S.cursos.filter(c => c.esc === e.id).forEach(c => { S.evals[c.id] = P.map((_, i) => S.evals[c.id][i] || []); });
    }); cerrar(); render(); toast('Escuela guardada.', true);
  },
  fcurd: f => { const c = curso(f.dataset.id), cu = limpio($('#kc').value), mat = limpio($('#km').value); if (!cu || !mat) return; const color = $('[name=kcol]:checked')?.value || c.color; change(() => { Object.assign(c, { curso: cu, mat }); S.cursos.filter(x => x.grupo === c.grupo).forEach(x => { x.color = color; x.curso = cu; }); }); cerrar(); render(); toast('Curso guardado.', true); },
  falu: (f, e) => {
    const id = f.dataset.id, cid = f.dataset.c, ape = $('#ya').value, nom = $('#yn').value; if (!limpio(ape)) return;
    if (!id) { let s; change(() => { s = addAlumno(curso(cid).grupo, { ape, nom }); }); render(); if (!s) return toast('Ya hay alguien con ese nombre en el curso.'); if (e.submitter?.name === 'otro') aluForm('', cid); else cerrar(); return toast(`${s.nom} ${s.ape} quedó en ${curso(cid).curso}.`, true); }
    const s = persona(id), g = $('#yg').value, de = Object.keys(S.grupos).find(k => S.grupos[k].includes(s));
    change(() => { Object.assign(s, { ape: limpio(ape), nom: limpio(nom), faltas: Math.max(0, +$('#yf').value || 0), prev: $('#yp').value.split(',').map(limpio).filter(Boolean) }); if (g !== de) { S.grupos[de] = S.grupos[de].filter(x => x !== s); S.grupos[g].push(s); } orden(S.grupos[g]); });
    cerrar(); render(); toast(g !== de ? `${s.nom || s.ape} pasó a ${S.cursos.find(c => c.grupo === g).curso}. Las notas que tenía quedan en ${curso(cid).curso}.` : 'Datos guardados.', true);
  },
  fpega: f => revisar(f.dataset.c, leerLista($('#pega').value).filas),
  frev: () => { const { cid, filas } = carga; let n = 0; change(() => filas.forEach(x => { if (addAlumno(curso(cid).grupo, x)) n++; })); cerrar(); render(); celebra(cid); toast(`${pl(n, 'estudiante guardado', 'estudiantes guardados')}.`, true); },
};
const previa = i => { const L = parseCursos(i.value), b = $('#pv-' + i.dataset.cursos); if (b) b.innerHTML = L.map(c => c.err ? `<span class="mal">«${esc(c.err)}»: empezá con el año, como 3B</span>` : c.mat ? `<span class="chipi">${esc(c.curso)} ${esc(c.mat)}</span>` : `<span class="mal">${esc(c.curso)}: falta la materia</span>`).join(' '); };

const TABS = [['notas', 'Notas'], ['lista', 'Asistencia'], ['gente', 'Estudiantes'], ['resumen', 'Resumen']];
function pCurso() {
  const c = curso(U.c), e = escuela(c);
  return `${barraM()}<div class="pag curso">${head(`<span class="muestra c-${c.color}"></span>${c.curso}, ${c.mat}`, `${e.nombre}. ${pl(alumnos(c.id).length, 'estudiante', 'estudiantes')}. ${cerrado(c.id, perDe(c.id)) ? 'Notas confirmadas.' : `Cierra ${cuando(cierreDe(c))}, el ${fecha(cierreDe(c))}.`}`)}
    <div class="solapas" role="tablist">${TABS.map(([k, t]) => `<button role="tab" aria-selected="${U.tab === k}" data-act="tab" data-arg="${c.id}|${k}">${t}</button>`).join('')}</div>
    ${!alumnos(c.id).length && U.tab !== 'gente' ? sinGente(c) : { notas: tNotas, lista: tLista, gente: tGente, resumen: tResumen }[U.tab](c, e)}</div>`;
}
const cols = (cid, per) => [...S.evals[cid][per], { id: kF(cid, per), nombre: 'Cierre', cierre: true }];
const clsMark = (cid, k, sid) => { const m = pm(cid, k, sid); return m.err ? 'mal' : m.aus ? 'au' : m.n != null && m.n < escuela(curso(cid)).pasa ? 'bajo' : ''; };
const perSel = () => `<div class="seg" role="group" aria-label="Período">${escuela(curso(U.c)).periodos.map((p, i) => `<button aria-pressed="${U.per === i}" data-act="per" data-arg="${i}">${isM() ? p.nombre.replace('cuatrimestre', 'cuatri') : p.nombre}</button>`).join('')}</div>`;
function revision(cid) {
  const A = avisos(cid, U.per), lock = cerrado(cid, U.per), blo = A.filter(a => a.bloquea).length;
  if (lock) return `<h2>${ic('cand')} Notas confirmadas</h2><p>Quedaron cerradas el ${fecha(lock)}. Para corregir algo, volvé a abrirlas.</p><button class="btn" data-act="reabrir">Abrir para corregir</button><button class="btn" data-act="ver" data-arg="planilla|${cid}">Ver planilla</button>`;
  return `<h2>${A.length ? 'Antes de confirmar' : 'Todo en orden'}</h2>${A.length ? `<ul class="avisos">${A.map(a => `<li class="a-${a.t}">${ic(a.t === 'escala' ? 'alerta' : a.t === 'periodo' || a.t === 'dato' ? 'cal' : 'lapiz')}<div>${esc(a.txt)}<button class="lnk" data-act="${a.act}" data-arg="${esc(a.arg)}">${a.btn}</button></div></li>`).join('')}</ul>` : '<p>No falta ninguna nota y todas están dentro de la escala.</p>'}
    <button class="btn pri ancho" data-act="confirmar" ${blo ? 'disabled' : ''}>Confirmar notas</button><p class="nota">${blo ? 'Se habilita cuando corrijas las notas fuera de escala y pongas el cierre.' : A.length ? 'Podés confirmar igual: lo que falta queda anotado.' : 'Hasta que confirmes, son un borrador que solo ves vos.'}</p>`;
}
function tNotas(c, e) {
  if (!S.evals[c.id][U.per].length && !cerrado(c.id, U.per)) return `${perSel()}<div class="primero"><h2>Agregá la primera evaluación</h2><p>Una prueba, un trabajo práctico, un oral. O traé las notas que ya tenés en Excel.</p><div class="herr"><button class="btn pri" data-act="evedit" data-arg="">${ic('mas')}Evaluación</button><button class="btn" data-act="importar">${ic('sube')}Importar Excel</button></div></div>`;
  const st = alumnos(c.id), C = cols(c.id, U.per), lock = cerrado(c.id, U.per);
  if (isM()) {
    if (!C.some(x => x.id === U.col)) U.col = (avisos(c.id, U.per).find(a => a.t === 'falta')?.ev || C[0]).id;
    if (!st.some(s => s.id === U.sel)) U.sel = (st.find(s => pm(c.id, U.col, s.id).empty) || st[0]).id;
    const n = avisos(c.id, U.per).length, isF = U.col === kF(c.id, U.per), ev = C.find(x => x.id === U.col);
    return `<div class="filaM">${perSel()}<button class="btn ${n ? 'avi' : ''}" data-act="revisar">${lock ? 'Confirmadas' : n ? pl(n, 'aviso', 'avisos') : 'Confirmar'}</button></div>
      <div class="chips" role="group" aria-label="Evaluación">${C.map(x => `<button class="chip" aria-pressed="${x.id === U.col}" data-act="col" data-arg="${x.id}">${esc(x.nombre)}</button>`).join('')}${lock ? '' : `<button class="chip" data-act="evedit" data-arg="" aria-label="Agregar evaluación">${ic('mas')}</button>`}</div>
      <div class="listaN" id="listaN">${isF && !lock ? '<button class="btn ancho" data-act="promedios">Completar con los promedios</button>' : ''}${st.map(s => { const m = mark(U.col, s.id); return `<button class="fn ${s.id === U.sel && !lock ? 'on' : ''}" data-act="sel" data-arg="${s.id}"><span>${esc(al(s))}</span><b class="${clsMark(c.id, U.col, s.id)}">${esc(m) || '<i></i>'}</b></button>`; }).join('')}</div>
      ${lock ? '' : `<div class="teclas"><p><b>${esc(persona(U.sel).nom)} ${esc(persona(U.sel).ape)}</b><span>${esc(ev.nombre)}${isF ? `, promedio ${fmt(prom(c.id, U.per, U.sel)) || 'sin notas'}` : ''}</span></p><div>${Array.from({ length: 10 }, (_, i) => `<button data-act="tecla" data-arg="${i + 1}" ${i + 1 < e.min || i + 1 > e.max ? 'disabled' : ''}>${i + 1}</button>`).join('')}</div><div class="t2f"><button data-act="medio">+ ½</button><button data-act="tecla" data-arg="A">Ausente</button><button data-act="tecla" data-arg="">Borrar</button><button data-act="saltar">Saltear</button></div></div>`}`;
  }
  return `<div class="herr">${perSel()}<span class="sep"></span>${lock ? '' : `<button class="btn" data-act="importar">${ic('sube')}Importar Excel</button><button class="btn" data-act="evedit" data-arg="">${ic('mas')}Evaluación</button>`}<button class="btn" data-act="ver" data-arg="planilla|${c.id}">${ic('baja')}Descargar</button></div>
  <div class="dos"><div class="tabla"><table class="grilla" id="grilla"><thead><tr><th class="nom">Estudiante</th>${C.map(x => x.cierre ? '<th class="pr">Promedio</th><th class="ci">Cierre</th>' : `<th><button data-act="evedit" data-arg="${x.id}" ${lock ? 'disabled' : ''} title="Editar evaluación">${esc(x.nombre)}<small class="${x.fecha ? '' : 'mal'}">${fecha(x.fecha)}</small></button></th>`).join('')}</tr></thead>
    <tbody>${st.map((s, r) => `<tr><th class="nom"><button data-act="alumno" data-arg="${s.id}|${c.id}">${esc(al(s))}</button></th>${C.map((x, k) => `${x.cierre ? `<td class="pr" data-prom="${s.id}">${fmt(prom(c.id, U.per, s.id))}</td>` : ''}<td class="${x.cierre ? 'ci' : ''}"><input id="g-${r}-${k}" class="${clsMark(c.id, x.id, s.id)}" value="${esc(mark(x.id, s.id))}" data-k="${x.id}" data-s="${s.id}" data-r="${r}" data-c="${k}" inputmode="decimal" autocomplete="off" ${lock ? 'readonly' : ''} aria-label="${esc(`${al(s)}, ${x.nombre}`)}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <aside class="revi" id="revi">${revision(c.id)}<p class="nota teclado">Escribí y seguí con <kbd>Enter</kbd> o <kbd>Tab</kbd>. Podés pegar una columna entera de Excel. <kbd>A</kbd> es ausente, <kbd>Ctrl Z</kbd> deshace.</p></aside></div>`;
}
function tLista(c) {
  const A = nAtt(c.id, 'A'), T = nAtt(c.id, 'T');
  return `<div class="mar chico"><div class="herr"><p class="ayuda">${fecha(HOY, { weekday: 'long', day: 'numeric', month: 'long' })}. Tocá solo a quien falta.</p><span class="sep"></span>${S.listas[c.id] ? `<div class="hecho">${ic('ok')}<span>Lista tomada: ${pl(alumnos(c.id).length - A, 'presente', 'presentes')}</span><button class="lnk" data-act="reabrirlista" data-arg="${c.id}">Cambiar</button></div>` : `<button class="btn pri" data-act="lista" data-arg="${c.id}">${A || T ? `Guardar lista: ${[A && pl(A, 'ausente', 'ausentes'), T && `${T} tarde`].filter(Boolean).join(', ')}` : 'Están todos'}</button>`}</div>${mapa(c.id, 'lista')}</div>`;
}
const faltas = s => s.faltas + S.cursos.filter(c => S.att[c.id]?.[s.id] === 'A').length;
function filasGente(c) {
  const q = norm(U.q), L = alumnos(c.id).filter(s => norm(al(s)).includes(q) || norm(`${s.nom} ${s.ape}`).includes(q));
  return L.map(s => { const p = prom(c.id, perDe(c.id), s.id); return `<button class="gente" data-act="alumno" data-arg="${s.id}|${c.id}"><b>${esc(al(s))}</b><span class="pun ${nivel(c.id, p)}">${fmt(p && Math.round(p * 10) / 10) || '–'}</span><small>${[pl(faltas(s), 'falta', 'faltas'), s.prev.length && `debe ${s.prev.join(' y ')}`, S.obs[s.id]?.length && pl(S.obs[s.id].length, 'observación', 'observaciones')].filter(Boolean).join(', ')}</small>${ic('der')}</button>`; }).join('') || `<p class="vacio">Nadie coincide con «${esc(U.q)}».</p>`;
}
const tGente = c => `<div class="herr"><label class="buscar">${ic('busca')}<input id="q" value="${esc(U.q)}" placeholder="Buscar estudiante" aria-label="Buscar estudiante"></label><span class="sep"></span><button class="btn" data-act="alta1" data-arg="${c.id}">${ic('mas')}Estudiante</button><button class="btn" data-act="cargar" data-arg="${c.id}">${ic('sube')}Cargar lista</button></div>
  ${alumnos(c.id).length ? `<div class="gentes" id="gentes">${filasGente(c)}</div>` : sinGente(c)}${bajas(c)}`;
function stats(cid, per = perDe(cid)) {
  const st = alumnos(cid), p = escuela(curso(cid)).pasa, ps = st.map(s => ({ s, n: prom(cid, per, s.id) })).filter(x => x.n != null);
  const ev = S.evals[cid][per].map(e => { const n = st.map(s => pm(cid, e.id, s.id).n).filter(x => x != null); return { e, n: n.length, m: mean(n), bajo: n.filter(x => x < p).length }; }).filter(x => x.n);
  return { p, ps, prom: mean(ps.map(x => x.n)), ok: ps.filter(x => x.n >= p).length, ev, dif: [...ev].sort((a, b) => b.bajo / b.n - a.bajo / a.n)[0], abajo: ps.filter(x => x.n < p).sort((a, b) => a.n - b.n) };
}
function tResumen(c) {
  const s = stats(c.id); if (!s.ps.length) return '<p class="vacio">Cuando cargues la primera nota vas a ver acá cómo viene el curso.</p>'; const max = Math.max(1, ...Array.from({ length: 10 }, (_, i) => s.ps.filter(x => Math.min(10, Math.floor(x.n)) === i + 1).length));
  const C = [{ id: 'prom', nombre: 'Promedio' }, ...S.evals[c.id][perDe(c.id)]], col = C.some(x => x.id === U.mapa) ? U.mapa : 'prom';
  return `<div class="resumen"><section class="mar chico"><h2>Aprueban ${s.ok} de ${s.ps.length} (${Math.round(s.ok / s.ps.length * 100)}%). El promedio del curso es ${fmt(Math.round(s.prom * 10) / 10)}.</h2>
    <div class="chips" role="group" aria-label="Qué muestra el aula">${C.map(x => `<button class="chip" aria-pressed="${x.id === col}" data-act="mapa" data-arg="${x.id}">${esc(x.nombre)}</button>`).join('')}</div>${mapa(c.id, 'notas', col)}${referencias(c.id, col)}</section>
    <div class="col"><section><h2>Lo que más costó: ${esc(s.dif.e.nombre)}</h2><p>${s.dif.bajo} de ${s.dif.n} no llegaron a ${s.p}.</p><div class="barras">${s.ev.map(x => `<div title="${esc(x.e.nombre)}: promedio ${fmt(x.m)}, ${x.bajo} de ${x.n} por debajo de ${s.p}"><span>${esc(x.e.nombre)}</span><i><u style="width:${x.bajo / x.n * 100}%"></u></i><b>${Math.round(x.bajo / x.n * 100)}%</b></div>`).join('')}</div><small>Porcentaje por debajo de ${s.p} en cada evaluación.</small></section>
    <section><h2>Cómo se reparten los promedios</h2><div class="histo">${Array.from({ length: 10 }, (_, i) => { const n = s.ps.filter(x => Math.min(10, Math.floor(x.n)) === i + 1).length; return `<div title="Promedio ${i + 1}: ${pl(n, 'estudiante', 'estudiantes')}"><b>${n || ''}</b><i class="${i + 1 < s.p ? 'n2' : 'n3'}" style="height:${n / max * 84}px"></i><span>${i + 1}</span></div>`; }).join('')}</div></section>
    <section><h2>Para acompañar de cerca</h2>${s.abajo.length ? s.abajo.slice(0, 5).map(x => `<button class="gente" data-act="alumno" data-arg="${x.s.id}|${c.id}"><b>${esc(al(x.s))}</b><span class="pun ${nivel(c.id, x.n)}">${fmt(Math.round(x.n * 10) / 10)}</span><small>${pl(faltas(x.s), 'falta', 'faltas')}</small>${ic('der')}</button>`).join('') : '<p>Todo el curso está aprobando.</p>'}<button class="btn" data-act="irinf" data-arg="${c.id}">Redactar informe del curso</button></section></div></div>`;
}

const evCal = () => [...S.eventos, ...S.cursos.flatMap(c => S.evals[c.id].flat().filter(e => e.fecha).map(e => ({ id: 'e' + e.id, f: e.fecha, t: `${e.nombre}, ${c.curso}`, c: c.id, ev: true })))];
function pCal() {
  const [y, m] = U.mes.split('-').map(Number), n = new Date(y, m, 0).getDate(), ini = (new Date(y, m - 1, 1).getDay() + 6) % 7, E = evCal();
  const prox = S.eventos.filter(e => e.f >= HOY).sort((a, b) => a.f.localeCompare(b.f) || (b.cierre ? 1 : 0) - (a.cierre ? 1 : 0));
  return `${barraM()}<div class="pag calen">${head('Calendario', 'Cierres, evaluaciones y recordatorios de todas tus escuelas.', `<button class="btn pri" data-act="evento" data-arg="${HOY}">${ic('mas')}Recordatorio</button>`)}
   <div class="dos"><section><div class="mesnav"><button class="icb" data-act="mes" data-arg="-1" aria-label="Mes anterior">${ic('izq')}</button><h2>${new Date(y, m - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}</h2><button class="icb" data-act="mes" data-arg="1" aria-label="Mes siguiente">${ic('der')}</button></div>
   <div class="mes">${['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'].map(d => `<span class="dn">${d}</span>`).join('')}${'<span></span>'.repeat(ini)}${Array.from({ length: n }, (_, i) => { const f = `${U.mes}-${String(i + 1).padStart(2, '0')}`, L = E.filter(e => e.f === f); return `<button class="${f === HOY ? 'hoyd' : ''} ${(ini + i) % 7 > 4 ? 'finde' : ''}" data-act="evento" data-arg="${f}" aria-label="${fecha(f)}: ${L.length ? esc(L.map(e => e.t).join(', ')) : 'sin nada'}. Agregar recordatorio"><b>${i + 1}</b>${L.map(e => `<span class="ev ${e.cierre ? 'cierre' : e.c ? 'c-' + curso(e.c).color : ''} ${e.listo ? 'listo' : ''}">${esc(e.cierre ? 'Cierre ' + escId(e.esc).nombre : e.t)}</span>`).join('')}</button>`; }).join('')}${'<span></span>'.repeat((7 - (ini + n) % 7) % 7)}</div></section>
   <aside><h2>Lo que viene</h2><ul class="prox">${prox.map(e => `<li class="${e.listo ? 'listo' : ''}"><button class="tilde" role="checkbox" aria-checked="${!!e.listo}" data-act="evlisto" data-arg="${e.id}" aria-label="Marcar como hecho: ${esc(e.t)}">${e.listo ? ic('ok') : ''}</button><div><button class="edl" data-act="${e.cierre ? 'escedit' : 'evento'}" data-arg="${e.cierre ? e.esc : e.id}" aria-label="Editar: ${esc(e.t)}"><b>${esc(e.t)}</b></button><small>${fecha(e.f, { weekday: 'short', day: 'numeric', month: 'short' })}, ${cuando(e.f)}${e.esc ? `. ${escId(e.esc).nombre}` : e.c ? `. ${curso(e.c).curso}` : ''}</small></div><select id="av-${e.id}" data-aviso="${e.id}" aria-label="Cuándo avisar: ${esc(e.t)}">${[[0, 'Avisar ese día'], [1, '1 día antes'], [3, '3 días antes'], [7, '1 semana antes']].map(([v, t]) => `<option value="${v}" ${v === e.aviso ? 'selected' : ''}>${t}</option>`).join('')}</select></li>`).join('')}</ul></aside></div></div>`;
}

// ---------- documents and writing helper ----------
const DOCS = [['planilla', 'Planilla de calificaciones', 'Todas las notas del cuatrimestre, promedio y cierre'], ['listado', 'Listado de estudiantes', 'Nombres, faltas y materias pendientes'], ['rendimiento', 'Informe de rendimiento', 'Aprobación, promedios y qué evaluación costó más']];
function doc(tipo, cid, per = perDe(cid)) {
  const c = curso(cid), e = escuela(c), st = alumnos(cid), sub = `${e.nombre}. ${nombre(c)}. ${perDatos(cid, per).nombre} 2026${tipo === 'planilla' && !cerrado(cid, per) ? '. BORRADOR sin confirmar' : ''}`, titulo = DOCS.find(d => d[0] === tipo)[1];
  if (tipo === 'planilla') return { titulo, sub, head: ['N°', 'Estudiante', ...S.evals[cid][per].map(x => x.nombre), 'Promedio', 'Cierre'], rows: st.map((s, i) => [i + 1, al(s), ...S.evals[cid][per].map(x => pm(cid, x.id, s.id).n ?? mark(x.id, s.id)), prom(cid, per, s.id) == null ? '' : Math.round(prom(cid, per, s.id) * 100) / 100, pm(cid, kF(cid, per), s.id).n ?? '']) };
  if (tipo === 'listado') return { titulo, sub, head: ['N°', 'Estudiante', 'Faltas', 'Materias pendientes'], rows: st.map((s, i) => [i + 1, al(s), faltas(s), s.prev.join(', ')]) };
  const x = stats(cid, per);
  return { titulo, sub, head: ['Indicador', 'Valor'], rows: [['Estudiantes', st.length], ['Con notas cargadas', x.ps.length], ['Promedio general', Math.round((x.prom || 0) * 100) / 100], ['Aprueban', `${x.ok} (${Math.round(x.ok / (x.ps.length || 1) * 100)}%)`], ['No llegan a ' + x.p, x.abajo.length], ...x.ev.map(v => [`${v.e.nombre}: por debajo de ${x.p}`, `${v.bajo} de ${v.n}`]), ['Para acompañar', x.abajo.slice(0, 6).map(a => al(a.s)).join('; ')]] };
}
const libs = {};
const lib = src => libs[src] ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/' + src; s.onload = ok; s.onerror = () => { delete libs[src]; no(new Error('lib')); }; document.head.append(s); });
// shortcut: xlsx 0.18.5 is the last build on cdnjs; ship the vendor's 0.20+ build before opening files from strangers.
const loadXlsx = () => lib('xlsx/0.18.5/xlsx.full.min.js');
const loadPdf = async () => { await lib('jspdf/2.5.1/jspdf.umd.min.js'); await lib('jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js'); };
async function guardar(filename, blob) {
  if (claudeSave) await claudeSave.save({ filename, data: blob });
  else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3); }
  toast(`Descargaste ${filename}`);
}
const archivo = t => norm(t).replace(/[^a-z0-9]+/g, '-');
async function bajar(fmtx, d) {
  try {
    const name = archivo(`${d.titulo} ${d.corto}`);
    if (fmtx === 'xlsx') {
      await loadXlsx();
      const ws = XLSX.utils.aoa_to_sheet([[d.titulo], [d.sub], [], d.head, ...d.rows]); ws['!cols'] = d.head.map((h, i) => ({ wch: Math.min(44, Math.max(h.length, ...d.rows.map(r => String(r[i]).length)) + 2) }));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Hoja 1');
      await guardar(name + '.xlsx', new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    } else {
      await loadPdf(); const p = new jspdf.jsPDF();
      p.setFontSize(17); p.text(d.titulo, 14, 18); p.setFontSize(10); p.text(p.splitTextToSize(d.sub, 180), 14, 25);
      if (d.texto) { p.setFontSize(11); let y = 36; for (const l of p.splitTextToSize(d.texto, 180)) { if (y > 280) { p.addPage(); y = 20; } p.text(l, 14, y); y += 6; } }
      else p.autoTable({ startY: 32, head: [d.head], body: d.rows.map(r => r.map(x => typeof x === 'number' ? fmt(x) : x)), styles: { fontSize: 9, cellPadding: 1.8 }, headStyles: { fillColor: [21, 35, 59] } });
      await guardar(name + '.pdf', p.output('blob'));
    }
  } catch (e) { toast(e?.message === 'lib' ? 'Para armar el archivo hace falta internet la primera vez.' : 'No se descargó el archivo. Probá de nuevo.'); }
}
const temaObs = t => { const n = norm(t); return /falt|ausent|preceptor/.test(n) ? 'Asistencia' : /entreg|tp|carpeta|tarea|borrador/.test(n) ? 'Entregas' : /lectura|ortograf|escrib|escritura|palabras/.test(n) ? 'Lectura y escritura' : /particip|debate|oral|companer|exposic/.test(n) ? 'Participación' : 'Otras'; };
function redactar(cid, tipo, sid) {
  const c = curso(cid), x = stats(cid);
  if (tipo === 'curso' && !x.ps.length) return `Informe pedagógico de ${nombre(c)}\n\nTodavía no hay notas cargadas en este período.`;
  if (tipo === 'curso') return `Informe pedagógico de ${nombre(c)}\n\nA la fecha, ${x.ok} de ${x.ps.length} estudiantes (${Math.round(x.ok / (x.ps.length || 1) * 100)}%) alcanzan la nota de aprobación. El promedio general es ${fmt(Math.round(x.prom * 10) / 10)}.\n\nLa evaluación con mayor dificultad fue «${x.dif.e.nombre}»: ${x.dif.bajo} de ${x.dif.n} estudiantes quedaron por debajo de ${x.p}. ${x.abajo.length ? `Requieren acompañamiento cercano: ${x.abajo.slice(0, 5).map(a => `${a.s.nom} ${a.s.ape}`).join(', ')}.` : 'No hay estudiantes por debajo de la nota de aprobación.'}\n\nPropuesta de trabajo: retomar los contenidos de «${x.dif.e.nombre}» con actividades graduadas y una instancia de reescritura antes del cierre.`;
  if (tipo === 'obs') {
    const g = {}; alumnos(cid).forEach(s => (S.obs[s.id] || []).forEach(o => (g[temaObs(o.t)] ??= []).push(`${s.nom} ${s.ape} (${fecha(o.d)}): ${o.t}`)));
    return Object.keys(g).length ? `Observaciones de ${nombre(c)}, por tema\n\n` + Object.entries(g).map(([k, v]) => `${k}\n${v.map(t => '- ' + t).join('\n')}`).join('\n\n') : `Todavía no hay observaciones en ${c.curso}. Anotá la primera desde el campo de arriba: por ejemplo, «${alumnos(cid)[0].nom} participó mucho hoy».`;
  }
  const s = persona(sid), ns = S.evals[cid][perDe(cid)].map(e => ({ e, n: pm(cid, e.id, sid).n })).filter(v => v.n != null), p = prom(cid, perDe(cid), sid), mej = [...ns].sort((a, b) => b.n - a.n), ant = pm(cid, kF(cid, 0), sid).n, O = S.obs[sid] || [];
  return `Informe pedagógico de ${s.nom} ${s.ape}\n${nombre(c)}\n\n${p == null ? 'Todavía no tiene notas en este cuatrimestre.' : `En el segundo cuatrimestre su promedio es ${fmt(Math.round(p * 10) / 10)}${ant != null ? `, frente a un cierre de ${fmt(ant)} en el primero` : ''}. ${p >= x.p ? 'Alcanza los objetivos previstos para el período.' : 'Aún no alcanza los objetivos previstos para el período.'}`}${mej.length > 1 ? ` Su mejor desempeño fue en «${mej[0].e.nombre}» (${fmt(mej[0].n)}) y el contenido a reforzar es «${mej.at(-1).e.nombre}» (${fmt(mej.at(-1).n)}).` : ''}\n\nAsistencia: registra ${pl(faltas(s), 'inasistencia', 'inasistencias')}.${s.prev.length ? ` Tiene pendiente ${s.prev.join(' y ')}.` : ''}${O.length ? `\n\nObservaciones del período: ${O.map(o => o.t).join(' ')}` : ''}\n\nPróximo paso: ${p != null && p < x.p ? `acordar un plan breve de recuperación sobre «${mej.at(-1)?.e.nombre}» y revisar avances en dos semanas.` : 'sostener el ritmo de trabajo y proponer desafíos de mayor autonomía.'}`;
}
const selInf = cid => `<div class="chips cursosel" role="group" aria-label="Curso">${S.cursos.map(k => `<button class="chip c-${k.color}" aria-pressed="${k.id === cid}" data-act="infc" data-arg="${k.id}">${k.curso} ${k.mat}</button>`).join('')}</div>`;
function pInf() {
  if (!S.cursos.length) return `${barraM()}<div class="pag">${head('Informes')}<p class="vacio">Cuando agregues un curso vas a poder armar sus informes acá.</p></div>`;
  if (!curso(U.infC)) { U.infC = S.cursos[0].id; U.texto = null; }
  const cid = U.infC, c = curso(cid), st = alumnos(cid); if (!st.length) return `${barraM()}<div class="pag">${head('Informes', 'Los datos ya están cargados: elegí el curso y salen armados.')}${selInf(cid)}${sinGente(c)}</div>`; if (!st.some(s => s.id === U.infS)) U.infS = st[0].id;
  U.texto ??= redactar(cid, U.infT, U.infS);
  return `${barraM()}<div class="pag">${head('Informes', 'Los datos ya están cargados: elegí el curso y salen armados.')}
   ${selInf(cid)}
   <div class="dos inf"><section><h2>Redactar</h2><div class="herr"><div class="seg" role="group" aria-label="Tipo de texto">${[['curso', 'Del curso'], ['est', 'De un estudiante'], ['obs', 'Observaciones']].map(([k, t]) => `<button aria-pressed="${U.infT === k}" data-act="inft" data-arg="${k}">${t}</button>`).join('')}</div>${U.infT === 'est' ? `<select id="infS" aria-label="Estudiante">${st.map(s => `<option value="${s.id}" ${s.id === U.infS ? 'selected' : ''}>${esc(al(s))}</option>`).join('')}</select>` : ''}</div>
   <textarea id="texto" aria-label="Borrador del informe">${esc(U.texto)}</textarea><div class="herr"><button class="btn pri" data-act="copiar">Copiar texto</button><button class="btn" data-act="textopdf">${ic('baja')}PDF</button><span id="mejora">${claudeAsk ? '<button class="btn" data-act="mejorar">Mejorar con Claude</button>' : ''}</span></div><p class="nota">Es un borrador hecho con tus notas y observaciones. Leelo y ajustalo antes de entregarlo.</p></section>
   <section class="docs"><h2>Descargar</h2>${DOCS.map(([k, t, s]) => `<article><button class="doc" data-act="ver" data-arg="${k}|${cid}"><b>${t}</b><small>${s}</small></button><div><button class="btn" data-act="bajar" data-arg="xlsx|${k}|${cid}" aria-label="${t} en Excel">Excel</button><button class="btn" data-act="bajar" data-arg="pdf|${k}|${cid}" aria-label="${t} en PDF">PDF</button></div></article>`).join('')}</section></div></div>`;
}

// ---------- overlays ----------
let volver = null;
function capa(html, cls = '') {
  $('#toast').className = ''; // it would cover the panel title on phones
  if (!$('#capa').innerHTML) volver = document.activeElement;
  $('#capa').innerHTML = `<div class="velo" data-act="cerrar"></div><div class="hoja ${cls}" role="dialog" aria-modal="true"><button class="icb cerrar" data-act="cerrar" aria-label="Cerrar">${ic('x')}</button>${html}</div>`;
  $('#cuerpo').inert = true; const f = $('.hoja [autofocus]') || $('.hoja .cerrar'); f.focus({ preventScroll: true });
  $$('.hoja .mapa').forEach(m => { dibuja(m); roMap.observe(m); });
}
function cerrar() { if (!$('#capa').innerHTML) return; $('#capa').innerHTML = ''; $('#cuerpo').inert = false; U.ficha = null; volver?.isConnected && volver.focus({ preventScroll: true }); if (U.sucio) { U.sucio = false; if (!S.alta) render(); } }
function linea(cid, s) {
  const p = escuela(curso(cid)).pasa, pts = [...s.ant.map((n, i) => ({ t: `${2024 + i}`, n })), ...S.evals[cid].flat().map(e => ({ t: e.nombre, n: pm(cid, e.id, s.id).n })).filter(x => x.n != null)];
  const w = isM() ? 340 : 470, h = 168, X = i => 22 + i * (w - 44) / (pts.length - 1 || 1), Y = n => 24 + (10 - n) * 11.5;
  return `<svg class="linea" viewBox="0 0 ${w} ${h}" role="img" aria-label="Evolución: ${esc(pts.map(x => `${x.t} ${fmt(x.n)}`).join(', '))}"><line x1="0" x2="${w}" y1="${Y(p)}" y2="${Y(p)}" class="corte"/><path d="M${pts.map((x, i) => `${X(i)} ${Y(x.n)}`).join('L')}"/>${pts.map((x, i) => `<g><title>${esc(x.t)}: ${fmt(x.n)}</title><circle cx="${X(i)}" cy="${Y(x.n)}" r="5" class="${x.n < p ? 'b' : ''}"/><text x="${X(i)}" y="${Y(x.n) - 10}">${fmt(x.n)}</text><text x="${X(i)}" y="${h - (i % 2 ? 2 : 17)}" class="e">${esc(x.t.length > 11 ? x.t.slice(0, 10) + '…' : x.t)}</text></g>`).join('')}</svg>`;
}
function ficha(sid, cid) {
  U.ficha = [sid, cid]; const s = persona(sid), c = curso(cid), p = prom(cid, perDe(cid), sid), O = S.obs[sid] || [], f = faltas(s);
  if (sid === Data.racha && !S.vistos.racha) { S.vistos.racha = 1; persist(); }
  capa(`<h2 class="tit"><span class="muestra c-${c.color}"></span>${esc(s.nom)} ${esc(s.ape)}</h2><p>${c.curso} ${c.mat}, ${escuela(c).nombre}</p>
   <dl class="datos"><div><dt>Promedio</dt><dd>${fmt(p && Math.round(p * 10) / 10) || '–'}</dd></div><div><dt>Faltas</dt><dd>${f}</dd></div><div><dt>Materias pendientes</dt><dd class="tx">${s.prev.join(', ') || 'Ninguna'}</dd></div></dl>
   <h3>Evolución <small>La línea punteada marca el ${escuela(c).pasa}, con el que aprueba.</small></h3>${s.ant.length || S.evals[cid].flat().some(e => pm(cid, e.id, sid).n != null) ? linea(cid, s) : '<p>Todavía no tiene notas.</p>'}
   <h3>Observaciones</h3><form id="fobs" class="fobs"><input id="obs" placeholder="Anotá algo sobre ${esc(s.nom)}" aria-label="Nueva observación" autocomplete="off"><button class="btn">Guardar</button></form>
   <ul class="obs">${O.map((o, i) => `<li><div><small>${fecha(o.d)}</small>${esc(o.t)}</div><button class="icb" data-act="obsborrar" data-arg="${i}" aria-label="Borrar observación">${ic('x')}</button></li>`).reverse().join('') || '<li>Todavía no hay observaciones.</li>'}</ul>
   <div class="herr"><button class="btn pri" data-act="infest" data-arg="${cid}|${sid}">Redactar su informe</button><button class="btn" data-act="aluedit" data-arg="${sid}|${cid}">${ic('lapiz')}Editar datos</button></div>`, 'lado');
}
function evForm(id) {
  const e = S.evals[U.c][U.per].find(x => x.id === id), P = perDatos(U.c, U.per);
  capa(`<h2 class="tit">${e ? 'Editar evaluación' : 'Nueva evaluación'}</h2><form id="feval" data-id="${id}"><label>Nombre<input id="evn" required maxlength="40" value="${esc(e?.nombre || '')}" placeholder="Por ejemplo, TP Cuento" ${e ? '' : 'autofocus'}></label><label>Fecha<input id="evf" type="date" required value="${e ? e.fecha : HOY}" ${e ? 'autofocus' : ''}></label><p class="nota" id="evw">El ${P.nombre} va del ${fecha(P.desde)} al ${fecha(P.hasta)}.</p><div class="herr"><button class="btn pri">Guardar</button>${e ? `<button type="button" class="btn" data-act="evborrar" data-arg="${id}">Borrar evaluación</button>` : ''}</div></form>`);
}
function verDoc(tipo, cid) {
  const d = doc(tipo, cid, U.p === 'c' ? U.per : perDe(cid));
  capa(`<h2 class="tit">${d.titulo}</h2><p>${esc(d.sub)}</p><div class="herr"><button class="btn pri" data-act="bajar" data-arg="xlsx|${tipo}|${cid}">${ic('baja')}Excel</button><button class="btn pri" data-act="bajar" data-arg="pdf|${tipo}|${cid}">${ic('baja')}PDF</button></div><div class="papel"><table><thead><tr>${d.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${d.rows.map(r => `<tr>${r.map(x => `<td>${esc(typeof x === 'number' ? fmt(x) : x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`, 'ancha');
}
let imp = null;
function impForm() { imp = null; capa(`<h2 class="tit">Importar notas</h2><p>Elegí tu planilla como la tengas. Buscamos solos la columna de nombres y las de notas.</p><label class="soltar" id="soltar">${ic('sube')}<b>Elegir archivo</b><span>Excel o CSV. También podés arrastrarlo acá.</span><input type="file" id="farch" accept=".xlsx,.xls,.csv,.ods"></label><button class="lnk" data-act="impdemo">Probar con una planilla de ejemplo</button>`); }
function impVer(rows, name) {
  const r = readSheet(rows, alumnos(U.c));
  if (!r || !r.cols.length) return toast('No encontramos nombres de este curso con notas al lado. Revisá que sea la planilla correcta.');
  imp = { ...r, name }; const ok = r.rows.filter(x => x.st).length, no = r.rows.filter(x => !x.st), E = escuela(curso(U.c));
  const mal = r.cols.map(c => r.rows.filter(x => x.st && parseMark(x.r[c.c], E.min, E.max).err).length).reduce((a, b) => a + b, 0);
  capa(`<h2 class="tit">Reconocimos ${ok} de ${r.rows.length} estudiantes</h2><p>${esc(name)}</p>${no.length ? `<p class="avi">${ic('alerta')}No está en ${curso(U.c).curso}: ${esc(no.slice(0, 4).map(x => x.label).join('; '))}. Se saltea.</p>` : ''}${mal ? `<p class="avi">${ic('alerta')}${pl(mal, 'nota está', 'notas están')} fuera de la escala. Se importan marcadas para que las corrijas.</p>` : ''}
  <form id="fimp">${r.cols.map((c, i) => `<label>«${esc(c.name)}» va en<select id="imp-${i}"><option value="+">Nueva evaluación: ${esc(c.name)}</option>${cols(U.c, U.per).map(x => `<option value="${x.id}" ${norm(x.nombre) === norm(c.name) ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}<option value="" ${/^promedio/.test(norm(c.name)) ? 'selected' : ''}>No importar</option></select></label>`).join('')}<div class="herr"><button class="btn pri" autofocus>Importar notas</button></div></form>`);
}
async function impFile(f) { if (!f) return; try { await loadXlsx(); const wb = await leerLibro(f); impVer(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }), f.name); } catch (e) { toast(e?.message === 'lib' ? 'Para leer el Excel hace falta internet la primera vez. Mientras tanto podés copiar y pegar la columna.' : 'No pudimos leer ese archivo. Probá guardarlo como .xlsx o .csv.'); } }

// ---------- quick note ----------
function interpretar(t) {
  if (!t.trim()) return null;
  const ctx = U.p === 'c' ? U.c : heroCurso();
  for (const c of [curso(ctx), ...S.cursos.filter(c => c.id !== ctx)].filter(Boolean)) {
    const r = parseQuick(t, alumnos(c.id)); if (!r) continue;
    const q = `${r.who.nom} ${r.who.ape} (${c.curso})`, ev = S.evals[c.id][perDe(c.id)];
    if (r.kind === 'nota') {
      if (cerrado(c.id, perDe(c.id))) return { txt: `Las notas de ${c.curso} ya están confirmadas`, no: true };
      if (!ev.length) return { txt: `Primero agregá una evaluación en ${nombre(c)}`, no: true };
      const e = ev.find(e => pm(c.id, e.id, r.who.id).empty) || ev.at(-1), m = parseMark(r.value, escuela(c).min, escuela(c).max);
      return m.err ? { txt: m.err, no: true } : { txt: `Poner ${r.value} a ${q} en ${e.nombre}${mark(e.id, r.who.id) ? `, en lugar de ${mark(e.id, r.who.id)}` : ''}`, ok: 'Nota guardada', run: () => setMark(e.id, r.who.id, r.value) };
    }
    if (r.kind === 'A' || r.kind === 'T') return { txt: `Marcar ${r.kind === 'A' ? 'ausente' : 'tarde'} a ${q}`, ok: 'Asistencia guardada', run: () => setAtt(c.id, r.who.id, r.kind) };
    if (r.kind === 'obs') return { txt: `Anotar en ${q}: «${r.value}»`, ok: 'Observación guardada', run: () => (S.obs[r.who.id] ??= []).push({ d: HOY, t: r.value }) };
    return { txt: `Abrir la ficha de ${q}`, ver: [r.who.id, c.id] };
  }
  return { txt: S.cursos.length ? 'Empezá con el nombre. Si hay dos iguales, sumá el apellido.' : 'Primero cargá un curso con sus estudiantes.', no: true };
}
const paintQuick = () => { const r = interpretar($('#rapido').value); $('#rres').innerHTML = r ? `<button type="${r.no ? 'button' : 'submit'}" class="${r.no ? 'no' : ''}" ${r.no ? 'disabled' : ''}>${esc(r.txt)}${r.no ? '' : '<kbd>Enter</kbd>'}</button>` : ''; };
const rapido = auto => `<form id="frap" class="rapido" autocomplete="off"><label class="sr" for="rapido">Anotar rápido</label>${ic('lapiz')}<input id="rapido" placeholder="${isM() ? 'Nombre y lo que pasó' : 'Anotá rápido: «Benítez 8», «Sofía tarde», «Bruno ayudó a su grupo»'}" ${auto ? 'autofocus' : ''}><button type="button" class="icb" data-act="mic" aria-label="Dictar" ${claudeMic ? '' : 'hidden'}>${ic('mic')}</button><div id="rres" aria-live="polite"></div></form>`;

// ---------- shell ----------
const mq = matchMedia('(max-width:760px)');
const isM = () => mq.matches || U.vista === 'mobile';
const NAV = [['hoy', 'Hoy'], ['cal', 'Calendario'], ['inf', 'Informes'], ['cursos', 'Mis cursos']];
const rail = () => `<span class="marca">Recreo</span>${NAV.map(([k, t]) => `<button class="nav ${U.p === k ? 'on' : ''}" ${U.p === k ? 'aria-current="page"' : ''} data-act="ir" data-arg="${k}">${ic(k)}${t}</button>`).join('')}<div class="arbol">${arbol()}</div>`;
let foco;
function render() {
  const app = $('#app'), m = isM(), y = $('#main')?.scrollTop, same = app.dataset.r === `${U.p}${U.c}${U.tab}${U.per}${m}`;
  document.body.className = `${m ? 'm' : 'w'} ${mq.matches ? 'real' : ''}`;
  if (U.p === 'c' && !curso(U.c)) U.p = 'cursos';
  if (U.p === 'c') U.per = Math.min(U.per, escuela(curso(U.c)).periodos.length - 1);
  const main = S.alta ? pInicio() : { hoy: pHoy, cursos: pCursos, c: pCurso, cal: pCal, inf: pInf }[U.p]();
  const act = document.activeElement?.dataset, sel = act?.act ? `[data-act="${act.act}"]${act.arg != null ? `[data-arg="${CSS.escape(act.arg)}"]` : ''}` : document.activeElement?.id && '#' + document.activeElement.id;
  app.classList.toggle('alta', !!S.alta);
  $('#cuerpo').innerHTML = S.alta ? `<main id="main">${main}</main>` : m ? `<main id="main">${main}</main><nav class="tabs">${[['hoy', 'Hoy'], ['cursos', 'Cursos'], ['+'], ['cal', 'Agenda'], ['inf', 'Informes']].map(([k, t]) => k === '+' ? `<button class="anotar" data-act="anotar" aria-label="Anotar rápido">${ic('mas')}</button>` : `<button class="${U.p === k || (k === 'cursos' && U.p === 'c') ? 'on' : ''}" data-act="ir" data-arg="${k}">${ic(k)}<span>${t}</span></button>`).join('')}</nav>`
    : `<nav class="rail">${rail()}</nav><div class="top">${rapido()}<span class="syncbox">${syncHtml()}</span><button class="icb" data-act="undo" aria-label="Deshacer" title="Deshacer (Ctrl Z)">${ic('undo')}</button></div><main id="main">${main}</main>`;
  app.dataset.r = `${U.p}${U.c}${U.tab}${U.per}${m}`;
  if (same) $('#main').scrollTop = y;
  if (foco) { const f = $(foco); foco = null; f?.focus({ preventScroll: true }); f?.scrollIntoView({ block: 'center' }); }
  else if (sel && !$('#capa').innerHTML) $(sel)?.focus?.({ preventScroll: true });
  const tb = $('.tabla'); if (tb && tb.scrollWidth > tb.clientWidth) tb.classList.add('ancha');
  roMap.disconnect(); $$('.mapa').forEach(x => { dibuja(x); roMap.observe(x); });
  if (m) $('.fn.on')?.scrollIntoView({ block: 'nearest' });
  tweak();
  if (S.alta) return;
  const h = '#' + (U.p === 'c' ? `c-${U.c}-${U.tab}` : { hoy: 'hoy', cursos: 'cursos', cal: 'calendario', inf: 'informes' }[U.p]);
  if (location.hash !== h) try { history.replaceState(null, '', h); } catch { /* sandboxed */ }
}
function ruta() {
  const h = location.hash.slice(1), m = h.match(/^c-(\w+)-(\w+)$/);
  if (m && curso(m[1]) && TABS.some(t => t[0] === m[2])) { if (U.p !== 'c' || U.c !== m[1]) Object.assign(U, { per: perDe(m[1]), col: null, sel: null }); Object.assign(U, { p: 'c', c: m[1], tab: m[2] }); }
  else U.p = { cursos: 'cursos', calendario: 'cal', informes: 'inf' }[h] || 'hoy';
}
addEventListener('hashchange', () => { ruta(); render(); });
function tweak() {
  const s = (k, o) => `<div class="seg" role="group">${o.map(([v, t]) => `<button aria-pressed="${U[k] === v}" data-tw="${k}|${v}">${t}</button>`).join('')}</div>`;
  $('#tweak').innerHTML = `${mq.matches ? '' : `<label>Vista</label>${s('vista', [['web', 'Web'], ['mobile', 'Mobile']])}`}<details ${U.twAb ? 'open' : ''}><summary>Más ajustes del prototipo</summary><label>Momento del día</label>${s('momento', [['clase', 'En clase'], ['recreo', 'Recreo'], ['casa', 'En casa']])}<label>Conexión</label>${s('con', [['on', 'Bien'], ['off', 'Sin internet'], ['err', 'Falla']])}<label>Datos</label><div class="seg"><button data-tw="datos|cero">Empezar de cero</button><button data-tw="datos|ejemplo">Ver ejemplo</button></div><p>${S.demo ? 'Escuelas, estudiantes y notas inventados. ' : ''}La app simula que hoy es jueves 19 de noviembre. Todo se guarda en este navegador.</p></details>`;
}
$('#tweak').addEventListener('toggle', e => { U.twAb = e.target.open; }, true);
$('#tweak').addEventListener('click', e => {
  const b = e.target.closest('[data-tw]'); if (!b) return; const [k, v] = b.dataset.tw.split('|');
  if (k === 'datos') { snap(); usar(v === 'cero' ? Data.vacio() : Data.seed()); return toast(v === 'cero' ? 'Empezás de cero.' : 'Cargamos el ejemplo.', true); }
  U[k] = v; cerrar(); if (k === 'momento') { U.hero = null; U.p = 'hoy'; } if (k === 'con') resync(); keepUi(); render(); $(`[data-tw="${k}|${v}"]`)?.focus();
});
let tToast;
function toast(t, und) { const x = $('#toast'); x.innerHTML = `<span>${esc(t)}</span>${und ? '<button data-act="undo">Deshacer</button>' : ''}`; x.className = 'on'; clearTimeout(tToast); tToast = setTimeout(() => x.className = '', 4500); }

// ---------- actions ----------
const go = o => { Object.assign(U, o); cerrar(); render(); };
const irCelda = (cid, k, sid) => { const i = cols(cid, U.per).findIndex(x => x.id === k), r = alumnos(cid).findIndex(s => s.id === sid); foco = `#g-${r}-${i}`; go({ p: 'c', c: cid, tab: 'notas', col: k, sel: sid }); };
function avanzar(soloVacios) {
  const st = alumnos(U.c), i = st.findIndex(s => s.id === U.sel), orden = [...st.slice(i + 1), ...st.slice(0, i)];
  const nx = orden.find(s => pm(U.c, U.col, s.id).empty);
  U.prev = U.sel; if (nx) U.sel = nx.id; else if (i < st.length - 1) U.sel = st[i + 1].id;
  if (!nx && soloVacios) toast(`${cols(U.c, U.per).find(x => x.id === U.col).nombre}: ${st.length} de ${st.length}. Completa.`);
}
const A = {
  ...ADM,
  ir: p => go({ p, hero: null }), curso: c => go({ p: 'c', c, tab: 'notas', per: perDe(c), sel: null, col: null, q: '' }), cerrar,
  tab: a => { const [c, tab] = a.split('|'); go({ p: 'c', c, tab, ...(c !== U.c && { per: perDe(c), q: '', col: null }) }); }, per: i => go({ per: +i, col: null }),
  hero: async c => { if (!U.hero && U.p === 'hoy') await Mundo.entrar(curso(c).esc); go({ hero: c, aula: null }); $('#main').scrollTop = 0; }, salir: () => go({ hero: null, aula: null }), aula: m => go({ aula: m }),
  entrar: id => { const L = S.cursos.filter(c => c.esc === id), h = heroCurso(); return A.hero((L.find(c => c.id === h) || L.find(c => dia().some(d => d.c === c.id)) || L.find(c => alumnos(c.id).length) || L[0]).id); }, todas: () => go({ todas: true }), mapa: c => go({ mapa: c }), undo: deshacer,
  sync: () => { if (U.con === 'err') { U.con = 'on'; tweak(); } resync(); },
  prov: (_, g) => {
    if (g.closest('.quieta')) return;
    const { cid, mode, col } = g.closest('.mapa').dataset, sid = g.dataset.s;
    if (mode === 'notas') return col !== 'prom' && pm(cid, col, sid).n == null && !cerrado(cid, perDe(cid)) ? (U.per = perDe(cid), irCelda(cid, col, sid)) : ficha(sid, cid);
    const n = { undefined: 'A', A: 'T', T: null }[S.att[cid]?.[sid]];
    change(() => { setAtt(cid, sid, n); delete S.listas[cid]; });
    g.classList.remove('aus', 'tar'); if (n) g.classList.add(n === 'A' ? 'aus' : 'tar'); if (g.matches('.p3')) Mundo.estado(g.closest('.mapa'), sid, n || ''); g.setAttribute('aria-pressed', !!n); g.setAttribute('aria-label', `${al(persona(sid))}, ${n === 'A' ? 'ausente' : n === 'T' ? 'tarde' : 'presente'}`);
    $('.estado', g).textContent = ESTADO[n] || (g.matches('.p3') ? persona(sid).ape : '');
    const sec = g.closest('.mar'), t = document.createElement('div'); t.innerHTML = U.p === 'hoy' ? pHoy() : pCurso(); // refresh the button without redrawing the map mid-animation
    const old = $('[data-act="lista"],.hecho', sec), nu = $('.mar [data-act="lista"],.mar .hecho', t); if (old && nu) old.replaceWith(nu);
  },
  lista: c => { change(() => { S.listas[c] = HOY; }); toast(`Lista de ${curso(c).curso} guardada.`, true); render(); }, reabrirlista: c => { change(() => { delete S.listas[c]; }); render(); },
  tema: a => { const [c, t] = a.split('|'); change(() => { S.temas[`${c}-hoy`] = t; }); toast('Tema anotado en el libro.', true); render(); },
  completar: c => { const a = avisos(c).find(x => x.act === 'celda' || x.act === 'sug'), o = avisos(c)[0]; U.per = perDe(c); if (a) { const [k, s] = a.arg.split('|'); irCelda(c, k, s); } else { go({ p: 'c', c, tab: 'notas' }); if (o?.act === 'evedit') evForm(o.arg); } },
  visto: k => { change(() => { S.vistos[k] = 1; }); render(); }, alumno: a => ficha(...a.split('|')),
  celda: a => { const [k, s] = a.split('|'); irCelda(U.c, k, s); }, sug: a => { const [k, s, v] = a.split('|'); change(() => setMark(k, s, v)); toast(`Corregido: ${v}.`, true); cerrar(); render(); },
  promedios: () => { const k = kF(U.c, U.per); change(() => alumnos(U.c).forEach(s => { const p = prom(U.c, U.per, s.id); if (p != null && pm(U.c, k, s.id).empty) setMark(k, s.id, String(Math.round(p))); })); toast('Cierre completado con los promedios redondeados. Podés cambiar cualquiera.', true); cerrar(); render(); },
  confirmar: () => {
    const c = curso(U.c); if (avisos(c.id, U.per).some(a => a.bloquea)) return;
    change(() => { S.conf[`${c.id}-${U.per}`] = HOY; }); render(); const s = stats(c.id, U.per);
    capa(`<h2 class="tit">${c.curso} quedó confirmado</h2><p>${c.mat}, ${perDatos(U.c, U.per).nombre}. Aprueban ${s.ok} de ${s.ps.length}. La planilla ya está lista.</p><div class="mar chico">${mapa(c.id, 'notas', 'prom')}</div><div class="herr"><button class="btn pri" data-act="bajar" data-arg="pdf|planilla|${c.id}">${ic('baja')}PDF</button><button class="btn pri" data-act="bajar" data-arg="xlsx|planilla|${c.id}">${ic('baja')}Excel</button><button class="btn" data-act="undo">Deshacer</button></div>`, 'ancha');
  },
  reabrir: () => { change(() => { delete S.conf[`${U.c}-${U.per}`]; }); toast('Notas abiertas para corregir.', true); cerrar(); render(); }, revisar: () => capa(`<div class="revi">${revision(U.c)}</div>`),
  evedit: id => { cerrar(); evForm(id); },
  evborrar: id => { change(() => { S.evals[U.c][U.per] = S.evals[U.c][U.per].filter(e => e.id !== id); delete S.marks[id]; }); toast('Evaluación borrada con sus notas.', true); cerrar(); render(); },
  col: c => go({ col: c, sel: null }), sel: s => go({ sel: s }), saltar: () => { avanzar(); render(); },
  tecla: v => { const empty = v === ''; change(() => setMark(U.col, U.sel, v)); if (!empty) { U.ult = U.sel; avanzar(true); } render(); },
  medio: () => { const s = U.ult && alumnos(U.c).some(a => a.id === U.ult) ? U.ult : U.sel, n = pm(U.c, U.col, s).n, E = escuela(curso(U.c)); if (n == null || n + .5 > E.max || n % 1) return toast('Primero tocá la nota y después + ½.'); change(() => setMark(U.col, s, fmt(n + .5))); toast(`${persona(s).nom} ${persona(s).ape}: ${fmt(n + .5)}`, true); render(); },
  importar: impForm, impdemo: () => { const st = alumnos(U.c); impVer([['Alumno', 'TP Reescritura', 'Cuaderno'], ...st.map((s, i) => [`${s.ape.toUpperCase()} ${s.nom}`, i === 4 ? 85 : Math.max(3, Math.round(s.nivel)), i % 9 ? Math.min(10, Math.round(s.nivel) + 1) : 'A']), ['PÉREZ Juan Cruz', 7, 8]], 'Planilla de ejemplo'); },
  mes: d => { const [y, m] = U.mes.split('-').map(Number), x = new Date(y, m - 1 + +d, 1); go({ mes: `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}` }); },
  evento: f => {
    const e = S.eventos.find(x => x.id === f);
    capa(`<h2 class="tit">${e ? 'Editar recordatorio' : 'Nuevo recordatorio'}</h2><form id="fev" data-id="${e?.id || ''}"><label>Qué<input id="rt" required maxlength="80" autofocus value="${esc(e?.t || '')}" placeholder="Por ejemplo, llevar fotocopias"></label><label>Cuándo<input id="rf" type="date" required value="${e?.f || f}"></label><label>De qué curso<select id="rc"><option value="">De ninguno en particular</option>${S.cursos.map(c => `<option value="${c.id}" ${e?.c === c.id ? 'selected' : ''}>${esc(nombre(c))}</option>`).join('')}</select></label><label>Avisarme<select id="ra">${[[0, 'Ese día'], [1, '1 día antes'], [3, '3 días antes'], [7, '1 semana antes']].map(([v, t]) => `<option value="${v}" ${v === (e?.aviso ?? 1) ? 'selected' : ''}>${t}</option>`).join('')}</select></label><div class="herr"><button class="btn pri">Guardar recordatorio</button>${e ? `<button type="button" class="btn" data-act="evtborrar" data-arg="${e.id}">Borrar</button>` : ''}</div></form>`);
  },
  evtborrar: id => { change(() => { S.eventos = S.eventos.filter(e => e.id !== id); }); toast('Recordatorio borrado.', true); cerrar(); render(); },
  obsborrar: i => { const [s, c] = U.ficha; change(() => S.obs[s].splice(+i, 1)); render(); ficha(s, c); toast('Observación borrada.', true); },
  evlisto: id => { const e = S.eventos.find(x => x.id === id); change(() => { e.listo = !e.listo; }); if (e.listo) toast(`Hecho: ${e.t}.`, true); render(); },
  ver: a => verDoc(...a.split('|')), bajar: a => { const [f, t, c] = a.split('|'); return bajar(f, { ...doc(t, c, U.p === 'c' ? U.per : perDe(c)), corto: nombre(curso(c)) }); },
  infc: c => go({ infC: c, texto: null }), inft: t => go({ infT: t, texto: null }), irinf: c => go({ p: 'inf', infC: c, infT: 'curso', texto: null }), infest: a => { const [c, s] = a.split('|'); go({ p: 'inf', infC: c, infT: 'est', infS: s, texto: null }); },
  copiar: async () => { try { await navigator.clipboard.writeText($('#texto').value); toast('Texto copiado.'); } catch { $('#texto').select(); toast('Seleccionamos el texto: copialo con Ctrl C.'); } },
  textopdf: () => bajar('pdf', { titulo: 'Informe pedagógico', sub: nombre(curso(U.infC)), corto: U.infT === 'est' ? al(persona(U.infS)) : nombre(curso(U.infC)), texto: $('#texto').value }),
  mejorar: async (_, b) => {
    const t = $('#texto'), orig = t.value; b.disabled = true; b.textContent = 'Escribiendo…';
    try {
      const r = await claudeAsk(`Sos asistente de una persona que da clases en secundaria en Argentina. Reescribí este borrador de informe pedagógico para que sea claro, respetuoso y concreto, en español rioplatense formal, sin inventar datos ni diagnósticos y sin marcar género si no consta. Devolvé solo el texto, sin Markdown.\n\n${orig}`, { onText: ({ text }) => { t.value = text; } });
      if ($('#texto') === t) { t.value = r.text; U.texto = r.text; toast('Listo. Revisalo antes de usarlo.'); }
    } catch (e) { t.value = orig; toast(e?.code === 'rate_limited' ? 'Claude está ocupado. Probá en un rato.' : 'No se pudo mejorar el texto. Tu borrador sigue igual.'); }
    b.disabled = false; b.textContent = 'Mejorar con Claude';
  },
  anotar: () => capa(`<h2 class="tit">Anotar</h2>${rapido(true)}<p class="nota">Escribí el nombre y seguí: «8» pone nota, «tarde» o «faltó» va a la asistencia, cualquier otra cosa queda como observación.</p>`, 'baja'),
  mic: async (_, b) => { if (!claudeMic) return; if (b.dataset.on) return claudeMic.stop(); try { await claudeMic.start(); } catch { toast('No se pudo usar el micrófono. Podés escribirlo.'); } },
  tweak: () => { $('#tweak').classList.toggle('ab'); U.twAb = true; tweak(); },
};
function deshacer() { if (!undo.length) return toast('No hay nada para deshacer.'); S = JSON.parse(undo.pop()); U.texto = null; persist(); cerrar(); $('#toast').className = ''; render(); }

document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) A[b.dataset.act]?.(b.dataset.arg, b); });
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target;
  if (ADMF[f.id]) return ADMF[f.id](f, e);
  if (f.classList.contains('fcur')) return ADMF.fcur(f);
  if (f.id === 'frap') { const r = interpretar($('#rapido').value); if (!r || r.no) return; if (r.ver) { $('#rapido').value = ''; return ficha(...r.ver); } change(r.run); cerrar(); render(); toast(`${r.ok}: ${r.txt.replace(/^(Poner|Marcar|Anotar en) /, '')}.`, true); if (!isM()) $('#rapido').focus(); }
  if (f.id === 'fobs') { const t = $('#obs').value.trim(), [s, c] = U.ficha; if (!t) return; change(() => (S.obs[s] ??= []).push({ d: HOY, t })); render(); ficha(s, c); $('#obs').focus(); }
  if (f.id === 'feval') { const n = $('#evn').value.trim(), d = $('#evf').value, id = f.dataset.id; if (!n) return; change(() => { const L = S.evals[U.c][U.per], x = L.find(y => y.id === id); if (x) Object.assign(x, { nombre: n, fecha: d }); else { const k = `${U.c}-${U.per}-n${Date.now()}`; L.push({ id: k, nombre: n, fecha: d }); S.marks[k] = {}; U.col = k; } }); cerrar(); render(); }
  if (f.id === 'fev') { const c = $('#rc').value; const v = { t: $('#rt').value.trim(), f: $('#rf').value, aviso: +$('#ra').value, c: c || undefined }, e = S.eventos.find(x => x.id === f.dataset.id); change(() => { if (e) Object.assign(e, v); else S.eventos.push({ id: 'u' + Date.now(), ...v }); }); U.mes = $('#rf').value.slice(0, 7); cerrar(); render(); toast('Recordatorio guardado.', true); }
  if (f.id === 'fimp') {
    const dest = imp.cols.map((_, i) => $(`#imp-${i}`).value); let n = 0;
    change(() => imp.cols.forEach((c, i) => { let k = dest[i]; if (!k) return; if (k === '+') { k = `${U.c}-${U.per}-i${Date.now()}${i}`; S.evals[U.c][U.per].push({ id: k, nombre: c.name, fecha: HOY }); } imp.rows.forEach(r => { const v = String(r.r[c.c] ?? '').trim().replace('.', ','); if (r.st && v) { setMark(k, r.st.id, v); n++; } }); }));
    cerrar(); render(); toast(`${pl(n, 'nota importada', 'notas importadas')}.`, true);
  }
});

// ---------- grid ----------
let rango = null, ancla = null, editando = null;
const celda = (r, c) => $(`#g-${r}-${c}`);
const pintar = () => { $$('.grilla .sel').forEach(x => x.classList.remove('sel')); if (rango) for (let r = rango.r0; r <= rango.r1; r++) for (let c = rango.c0; c <= rango.c1; c++) celda(r, c)?.classList.add('sel'); };
const extender = i => { const r = +i.dataset.r, c = +i.dataset.c; ancla ??= { r, c }; rango = { r0: Math.min(r, ancla.r), r1: Math.max(r, ancla.r), c0: Math.min(c, ancla.c), c1: Math.max(c, ancla.c) }; if (rango.r0 === rango.r1 && rango.c0 === rango.c1) rango = null; pintar(); };
const enGrilla = e => e.target.matches?.('.grilla input') ? e.target : null;
function repasar(i) {
  const { k, s } = i.dataset; i.className = clsMark(U.c, k, s); $(`[data-prom="${s}"]`).textContent = fmt(prom(U.c, U.per, s));
  clearTimeout(tPanel); tPanel = setTimeout(() => { const box = $('#revi'); if (!box) return; const t = $('.teclado', box); box.innerHTML = revision(U.c); box.append(t); $('.rail').innerHTML = rail(); }, 450);
}
document.addEventListener('focusin', e => { const i = enGrilla(e); if (!i) return; i.select(); editando = null; if (!e.target.dataset.ext) { ancla = { r: +i.dataset.r, c: +i.dataset.c }; rango = null; pintar(); } });
document.addEventListener('input', e => {
  const i = enGrilla(e), t = e.target;
  if (i) { const key = i.dataset.k + i.dataset.s; change(() => setMark(i.dataset.k, i.dataset.s, i.value.trim()), { step: editando !== key }); editando = key; repasar(i); }
  else if (t.dataset.cursos) previa(t);
  else if (t.dataset.rv) { const [n, k] = t.dataset.rv.split('|'); carga.filas[n][k] = t.value; t.closest('.rfila').classList.toggle('raro', !carga.filas[n].ape.trim() || !carga.filas[n].nom.trim()); }
  else if (t.id === 'rapido') paintQuick();
  else if (t.id === 'q') { U.q = t.value; $('#gentes').innerHTML = filasGente(curso(U.c)); }
  else if (t.id === 'texto') U.texto = t.value;
  else if (t.id === 'evf') { const P = perDatos(U.c, U.per), bad = t.value && (t.value < P.desde || t.value > P.hasta); $('#evw').className = bad ? 'nota mal' : 'nota'; $('#evw').textContent = bad ? `Ojo: esa fecha queda fuera del ${P.nombre} (${fecha(P.desde)} al ${fecha(P.hasta)}).` : `El ${P.nombre} va del ${fecha(P.desde)} al ${fecha(P.hasta)}.`; }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'tema') { change(() => { S.temas[`${t.dataset.tema}-hoy`] = t.value.trim(); }); }
  if (t.dataset.aviso) { change(() => { S.eventos.find(x => x.id === t.dataset.aviso).aviso = +t.value; }); toast('Aviso actualizado.', true); }
  if (t.id === 'infS') go({ infS: t.value, texto: null });
  if (t.id === 'farch') impFile(t.files[0]);
  if (t.dataset.lista) listaFile(t.files[0], t.dataset.lista);
  if (t.id === 'xq') $('#xper').innerHTML = perForm(Data.periodos(+t.value));
  if (t.dataset.h && t.value !== undefined) { const [id, i, k] = t.dataset.h.split('|'); if (k !== 'aula' && !t.value) return; change(() => { curso(id).horario[i][k] = k === 'aula' ? limpio(t.value) : h1(t.value); }); U.sucio = true; if (k !== 'aula') { const q = `[data-h="${t.dataset.h}"]`; pintarHorarios(); setTimeout(() => { if (document.activeElement === document.body) $(q)?.focus(); }); } }
});
document.addEventListener('keydown', e => {
  const i = enGrilla(e), g = e.target.closest?.('.prov');
  if (e.key === 'Escape' && $('#capa').innerHTML) return cerrar();
  if ((e.key === 'Enter' || e.key === ' ') && g?.dataset.act) { e.preventDefault(); return A[g.dataset.act](g.dataset.arg, g); }
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z' && (i || !e.target.matches('input,textarea'))) { e.preventDefault(); if (i) foco = '#' + i.id; return deshacer(); }
  if ((mod && e.key.toLowerCase() === 'k') || (e.key === '/' && !e.target.matches('input,textarea,select'))) { e.preventDefault(); if (S.alta) return; return isM() ? A.anotar() : $('#rapido')?.focus(); }
  if (!i) return;
  const r = +i.dataset.r, c = +i.dataset.c, n = alumnos(U.c).length, nc = cols(U.c, U.per).length;
  const mover = (a, b) => { const x = celda(a, b); if (!x) return; e.preventDefault(); if (e.shiftKey && e.key !== 'Enter') { ancla ??= { r, c }; x.dataset.ext = 1; x.focus(); delete x.dataset.ext; extender(x); } else x.focus(); x.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
  const borde = i.selectionEnd - i.selectionStart === i.value.length;
  if (e.key === 'Enter') { if (e.shiftKey) mover(r - 1, c); else r + 1 < n ? mover(r + 1, c) : mover(0, c + 1); }
  else if (e.key === 'ArrowDown') mover(r + 1, c); else if (e.key === 'ArrowUp') mover(r - 1, c);
  else if (e.key === 'ArrowRight' && (borde || i.selectionStart === i.value.length) && c + 1 < nc) mover(r, c + 1);
  else if (e.key === 'ArrowLeft' && (borde || i.selectionEnd === 0) && c) mover(r, c - 1);
  else if ((e.key === 'Delete' || e.key === 'Backspace') && rango && !cerrado(U.c, U.per)) { e.preventDefault(); const R = rango; change(() => { for (let a = R.r0; a <= R.r1; a++) for (let b = R.c0; b <= R.c1; b++) setMark(celda(a, b).dataset.k, celda(a, b).dataset.s, ''); }); foco = '#' + i.id; render(); }
});
let arrastra = false;
document.addEventListener('pointerdown', e => { const i = enGrilla(e); if (!i || e.pointerType !== 'mouse') return; if (e.shiftKey && ancla) { e.preventDefault(); extender(i); } else arrastra = true; });
addEventListener('pointerup', () => { arrastra = false; });
document.addEventListener('pointerover', e => { const i = enGrilla(e); if (i && arrastra && ancla && (rango || +i.dataset.r !== ancla.r || +i.dataset.c !== ancla.c)) { getSelection()?.removeAllRanges(); extender(i); } });
document.addEventListener('copy', e => { if (!enGrilla(e) || !rango) return; e.preventDefault(); const L = []; for (let r = rango.r0; r <= rango.r1; r++) { const f = []; for (let c = rango.c0; c <= rango.c1; c++) f.push(celda(r, c).value); L.push(f.join('\t')); } e.clipboardData.setData('text/plain', L.join('\n')); toast(`${pl((rango.r1 - rango.r0 + 1) * (rango.c1 - rango.c0 + 1), 'celda copiada', 'celdas copiadas')}.`); });
document.addEventListener('paste', e => {
  const i = enGrilla(e); if (!i || i.readOnly) return; const M = parseClip(e.clipboardData.getData('text/plain')); if (M.length === 1 && M[0].length === 1) return;
  e.preventDefault(); const r = rango ? rango.r0 : +i.dataset.r, c = rango ? rango.c0 : +i.dataset.c; let n = 0, fuera = 0;
  change(() => M.forEach((f, a) => f.forEach((v, b) => { const x = celda(r + a, c + b); if (x) { setMark(x.dataset.k, x.dataset.s, v.replace('.', ',')); n++; } else fuera++; })));
  foco = '#' + i.id; render(); toast(`${pl(n, 'celda pegada', 'celdas pegadas')}${fuera ? `. ${fuera} no entraron en la planilla` : ''}.`, true);
});
document.addEventListener('dragover', e => { if (e.target.closest?.('#soltar')) e.preventDefault(); });
document.addEventListener('drop', e => { if (e.target.closest?.('#soltar')) { e.preventDefault(); impFile(e.dataTransfer.files[0]); } });

// ---------- boot ----------
mq.addEventListener('change', () => { cerrar(); render(); });
ruta(); render();
if (window.claude?.use) {
  claude.use('sample').then(x => { claudeAsk = x; if (x && $('#mejora')) $('#mejora').innerHTML = '<button class="btn" data-act="mejorar">Mejorar con Claude</button>'; }).catch(() => {});
  claude.use('downloads').then(x => { claudeSave = x; }).catch(() => {});
  claude.use('dictation').then(x => {
    if (!(claudeMic = x)) return; $$('[data-act="mic"]').forEach(b => b.hidden = false);
    const put = t => { const i = $('#rapido'); if (i) { i.value = t.replace(/[.]$/, ''); paintQuick(); } };
    x.onPartial(({ text }) => put(text)); x.onFinal(({ text }) => put(text)); x.onState(({ state }) => $$('[data-act="mic"]').forEach(b => { b.classList.toggle('oye', state === 'listening'); if (state === 'listening') b.dataset.on = 1; else delete b.dataset.on; }));
  }).catch(() => {});
}
// The 3D library loads after the first paint. If it takes too long or fails, the flat map takes over.
const repinta = () => $$('.mapa').forEach(dibuja);
const espera3d = setTimeout(() => { sin3d = true; repinta(); }, 5000);
addEventListener('mundo', () => { sin3d = true; repinta(); });
lib('three.js/0.149.0/three.min.js').then(() => { clearTimeout(espera3d); repinta(); }, () => { clearTimeout(espera3d); sin3d = true; repinta(); });
})();
