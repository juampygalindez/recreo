// Synthetic demo data. Schools, students and marks are invented.
(() => {
  const HOY = '2026-11-19'; // demo day: a school Thursday close to the end of term
  const ESQUEMAS = {
    2: [['1er cuatrimestre', '2026-03-09', '2026-07-17'], ['2° cuatrimestre', '2026-08-03', '2026-12-01']],
    3: [['1er trimestre', '2026-03-09', '2026-05-29'], ['2° trimestre', '2026-06-01', '2026-09-11'], ['3er trimestre', '2026-09-14', '2026-12-04']],
  };
  const periodos = (n, cierre) => ESQUEMAS[n].map(([nombre, desde, hasta], i) => ({ nombre, desde, hasta: cierre && i === n - 1 ? cierre : hasta }));
  const ESCUELAS = [
    { id: 'e14', nombre: 'E.E.S. N° 14', lugar: 'Villa Mitre', min: 1, max: 10, pasa: 7, periodos: periodos(2, '2026-11-27') },
    { id: 'ist', nombre: 'Instituto San Telmo', lugar: 'Centro', min: 1, max: 10, pasa: 6, periodos: periodos(2, '2026-11-24') },
    { id: 't3', nombre: 'Técnica N° 3', lugar: 'Barrio Norte', min: 1, max: 10, pasa: 7, periodos: periodos(2) },
  ];
  const CURSOS = [
    { id: '3b', esc: 'e14', curso: '3° B', mat: 'Lengua y Literatura', n: 28, color: 'rosa', grupo: '3b' },
    { id: '5a', esc: 'e14', curso: '5° A', mat: 'Literatura', n: 24, color: 'amarillo', grupo: '5a' },
    { id: '2a', esc: 'ist', curso: '2° A', mat: 'Prácticas del Lenguaje', n: 26, color: 'verde', grupo: '2a' },
    { id: '4a', esc: 'ist', curso: '4° A', mat: 'Literatura', n: 22, color: 'naranja', grupo: '4a' },
    { id: '4ac', esc: 'ist', curso: '4° A', mat: 'Comunicación', n: 22, color: 'naranja', grupo: '4a' },
    { id: '1c', esc: 't3', curso: '1° C', mat: 'Prácticas del Lenguaje', n: 30, color: 'lila', grupo: '1c' },
  ];
  const DIA = [
    { c: '3b', de: '7:40', a: '9:00', aula: 'Aula 12' },
    { c: '5a', de: '9:10', a: '10:30', aula: 'Aula 4' },
    { c: '2a', de: '11:00', a: '12:20', aula: 'Aula 7' },
    { c: '1c', de: '13:30', a: '14:50', aula: 'Aula 2' },
  ];
  const TEMAS = {
    '3b': ['Crónica periodística: estructura', 'Crónica: taller de escritura', 'Corrección entre pares'],
    '5a': ['Realismo mágico: contexto', 'Lectura: narradores múltiples', 'Debate sobre lo leído'],
    '2a': ['Conectores temporales', 'El cuento policial: indicios', 'Escribir un final alternativo'],
    '4a': ['Teatro: texto y puesta', 'Monólogo dramático', 'Lectura dramatizada'],
    '4ac': ['Medios y audiencias', 'Guion de podcast', 'Grabación por equipos'],
    '1c': ['Sustantivos y adjetivos', 'La descripción', 'Retrato escrito'],
  };
  const EV = {
    '3b': [[['Cuento fantástico', '2026-04-16'], ['TP Poesía', '2026-05-21'], ['Integradora', '2026-07-02']], [['Texto argumentativo', '2026-08-27'], ['TP Reseña', '2026-09-24'], ['Oral', '2026-10-22'], ['Crónica', '2026-11-12']]],
    '5a': [[['Gauchesca', '2026-04-23'], ['Ensayo', '2026-06-18']], [['Vanguardias', '2026-09-03'], ['TP Boom', '2026-10-08'], ['Oral', '2026-11-05']]],
    '2a': [[['Narrador', '2026-04-14'], ['TP Leyendas', '2026-06-09']], [['Sintaxis', '2026-09-08'], ['TP Policial', '2026-10-13'], ['Integradora', '2026-11-17']]],
    '4a': [[['Tragedia', '2026-05-05'], ['Integradora', '2026-07-07']], [['Comedia', '2026-09-15'], ['Puesta en escena', '2026-10-27']]],
    '4ac': [[['Noticia', '2026-05-12'], ['Integradora', '2026-07-08']], [['Publicidad', '2026-09-10'], ['Podcast', '2026-11-10']]],
    '1c': [[['Ortografía', '2026-04-28'], ['TP Fábulas', '2026-06-16']], [['Descripción', '2026-09-01'], ['TP Retrato', '2026-10-20'], ['Dictado', '']]],
  };
  const APE = 'Acosta,Aguirre,Álvarez,Benítez,Blanco,Bravo,Cabrera,Cáceres,Castro,Córdoba,Correa,Díaz,Domínguez,Escobar,Farías,Fernández,Ferreyra,Flores,Franco,Giménez,Godoy,Gómez,Herrera,Ibarra,Juárez,Ledesma,López,Luna,Maidana,Medina,Molina,Morales,Moreno,Muñoz,Navarro,Núñez,Ojeda,Ortiz,Paz,Peralta,Pereyra,Ponce,Quiroga,Ramos,Ríos,Rojas,Roldán,Romero,Ruiz,Sosa,Suárez,Toledo,Vega,Vera,Villalba,Zárate'.split(',');
  const NOM = 'Abril,Agustín,Ámbar,Ana,Bautista,Benjamín,Bianca,Bruno,Camila,Catalina,Ciro,Delfina,Dante,Elena,Emma,Facundo,Felipe,Francesca,Gael,Guadalupe,Ignacio,Isabella,Jazmín,Joaquín,Juana,Julieta,Lautaro,León,Lola,Lucía,Malena,Mateo,Mía,Milagros,Morena,Nahuel,Olivia,Pedro,Pilar,Renata,Rocío,Santino,Sofía,Thiago,Tobías,Uma,Valentín,Zoe'.split(',');
  const { hash } = Core;
  const shuffle = (a, k) => a.map((v, i) => [hash(i + 1, k, 3), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  const GRUPOS = {};
  CURSOS.forEach((c, k) => {
    GRUPOS[c.grupo] ??= (() => {
      const no = shuffle(NOM, k + 21);
      return shuffle(APE, k + 5).slice(0, c.n).sort((a, b) => a.localeCompare(b, 'es')).map((ape, i) => {
        const r = hash(i, k, 77), nivel = 5.3 + hash(i * 3, k, 13) * 4.2;
        return { id: `${c.grupo}-${i}`, ape, nom: no[i], nivel, faltas: Math.floor(hash(i, k, 31) ** 2 * 17), ant: c.id === '1c' ? [] : [0, 1].map(j => Math.max(3, Math.min(10, Math.round(nivel + (hash(i, k, 40 + j) - .5) * 2)))), prev: c.id === '1c' ? [] : nivel < 6 ? ['Matemática', ...(nivel < 5.6 ? ['Historia'] : [])] : r > .93 ? ['Inglés'] : [] };
      });
    })();
  });
  const alumnos = cid => GRUPOS[CURSOS.find(c => c.id === cid).grupo];

  // Invented class list, the same one every time for a given course
  const lista = (k, n) => { const no = shuffle(NOM, k + 3); return shuffle(APE, k).slice(0, n).sort((a, b) => a.localeCompare(b, 'es')).map((ape, i) => ({ ape, nom: no[i % no.length] })); };
  const planillaTodo = () => [['E.E.S. N° 7', '3B', 'Matemática', 26], ['E.E.S. N° 7', '4A', 'Matemática', 23], ['Instituto San Martín', '5A', 'Física', 21]].flatMap(([escuela, curso, mat, n], k) => lista(k + 90, n).map(s => ({ escuela, curso, mat, ...s })));

  const HORAS = { '3b': [1], '5a': [2], '2a': [2], '4a': [1, 3], '4ac': [3], '1c': [5] };
  const horario = cid => { const d = DIA.find(x => x.c === cid); return [...(d ? [{ d: 4, de: d.de, a: d.a, aula: d.aula }] : []), ...HORAS[cid].map(d => ({ d, de: '9:10', a: '10:30', aula: '' }))].sort((a, b) => a.d - b.d); };
  // An account with nothing in it: what a new teacher starts from
  const vacio = () => ({ v: 2, demo: false, alta: true, escuelas: [], cursos: [], grupos: {}, evals: {}, marks: {}, conf: {}, att: {}, listas: {}, obs: {}, temas: {}, plan: {}, vistos: {}, eventos: [] });
  const cierres = e => e.periodos.map((p, i) => ({ id: `c-${e.id}-${i}`, f: p.hasta, t: 'Cierre de notas', esc: e.id, aviso: 3, cierre: true }));
  function seed() {
    const evals = {}, marks = {}, conf = {}, att = {}, obs = {}, temas = {};
    CURSOS.forEach((c, k) => {
      evals[c.id] = EV[c.id].map((p, pi) => p.map(([nombre, fecha], i) => ({ id: `${c.id}-${pi}-${i}`, nombre, fecha })));
      evals[c.id].forEach((p, pi) => {
        p.forEach((e, ei) => {
          marks[e.id] = {};
          alumnos(c.id).forEach((s, i) => {
            const h = hash(i, k * 9 + ei, 50 + pi * 7);
            const x = Math.max(2, Math.min(10, Math.round((s.nivel + (h - .45) * 3.6 - (ei === 1 && pi ? .7 : 0)) * 2) / 2));
            marks[e.id][s.id] = h > .975 ? 'A' : String(x).replace('.', ',');
          });
        });
        marks[`${c.id}-${pi}-F`] = {};
        const close = () => alumnos(c.id).forEach(s => {
          const ns = p.map(e => Core.parseMark(marks[e.id][s.id]).n).filter(n => n != null);
          marks[`${c.id}-${pi}-F`][s.id] = String(Math.round(Core.mean(ns) ?? 1));
        });
        if (pi === 0 || c.id === '5a' || c.id === '4a') close();
        if (pi === 0 || c.id === '4a') conf[`${c.id}-${pi}`] = pi ? '2026-11-17' : '2026-07-15';
      });
    });
    const id = (g, i) => `${g}-${i}`;
    [3, 9, 14, 20, 25].forEach(i => delete marks['3b-1-3'][id('3b', i)]);
    marks['3b-1-3'][id('3b', 6)] = '75';
    marks['2a-1-2'] = {};
    [2, 11, 17].forEach(i => delete marks['4ac-1-1'][id('4a', i)]);
    [5, 8, 22, 23].forEach(i => delete marks['1c-1-2'][id('1c', i)]);
    const o = (s, d, t) => (obs[s] ??= []).push({ d, t });
    o(id('3b', 3), '2026-10-29', 'Participa mucho en los debates orales y ayuda a sus compañeros.');
    o(id('3b', 3), '2026-11-05', 'No entregó el borrador de la crónica.');
    o(id('3b', 14), '2026-10-15', 'Le cuesta sostener la lectura en voz alta. Acordamos practicar en casa.');
    o(id('2a', 4), '2026-11-10', 'Faltó a las últimas tres clases. Avisar a preceptoría.');
    o(id('5a', 7), '2026-11-05', 'Excelente exposición oral, muy buen manejo de fuentes.');
    o(id('1c', 12), '2026-10-27', 'Mejoró la ortografía desde que usa el cuaderno de palabras.');
    return structuredClone({
      v: 2, demo: true, alta: false, escuelas: ESCUELAS, cursos: CURSOS.map(({ n, ...c }) => ({ ...c, horario: horario(c.id) })), grupos: GRUPOS,
      evals, marks, conf, att, listas: {}, obs, temas, plan: TEMAS, vistos: {},
      eventos: [
        { id: 'r1', f: '2026-11-19', t: 'Entregar planificación a dirección', esc: 'e14', aviso: 3 },
        { id: 'r2', f: '2026-11-20', t: 'Devolver los TP de 5° A', c: '5a', aviso: 1 },
        { id: 'r3', f: '2026-11-23', t: 'Feriado: Soberanía Nacional', aviso: 0 },
        { id: 'r4', f: '2026-11-25', t: 'Informes de trayectoria', esc: 'ist', aviso: 7 },
        { id: 'r5', f: '2026-12-03', t: 'Mesa de intensificación', esc: 't3', aviso: 7 },
        { id: 'r6', f: '2026-12-10', t: 'Acto de fin de año', esc: 'e14', aviso: 3 },
        ...ESCUELAS.flatMap(cierres),
      ],
    });
  }
  globalThis.Data = { HOY, periodos, cierres, seed, vacio, lista, planillaTodo, racha: '2a-4', cumple: '5a-7' };
})();
