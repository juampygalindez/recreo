import type { S, SheetMatch } from '@recreo/core';
import { groupName, assessments, closeKey, importMarks, norm, parseMark, plural, readSheet, schoolOf, students } from '@recreo/core';
import { useState } from 'react';
import { useApp } from '../lib/app.tsx';
import { pickSheet } from '../lib/files.ts';
import { Btn, Labeled, Select, Small, T, Title, Warn } from '../ui/kit.tsx';

export function ImportMarks({ course, term }: { course: string; term: number }) {
  const { db, now, close, toast } = useApp(),
    c = db.get('course', course)!,
    [found, setFound] = useState<(SheetMatch<S> & { file: string }) | null>(null),
    [to, setTo] = useState<string[]>([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const targets = [...assessments(db, course, term).map(a => ({ id: a.id, name: a.name })), { id: closeKey(course, term), name: 'Cierre' }];
  const read = async () => {
    setBusy(true);
    setError('');
    try {
      const f = await pickSheet();
      if (f) {
        const r = readSheet(f.rows, students(db, c));
        if (r?.cols.length) {
          setTo(r.cols.map(k => targets.find(t => norm(t.name) === norm(k.name))?.id ?? (/^promedio/.test(norm(k.name)) ? 'skip' : 'new')));
          setFound({ ...r, file: f.name });
        } else setError('No encontramos nombres de este curso con notas al lado. Revisá que sea la planilla correcta.');
      }
    } catch {
      setError('No pudimos leer ese archivo. Probá guardarlo como .xlsx o .csv.');
    }
    setBusy(false);
  };
  if (!found)
    return (
      <>
        <Title>Importar notas</Title>
        <T>Elegí tu planilla como la tengas. Buscamos solos la columna de nombres y las de notas.</T>
        {!!error && <Warn>{error}</Warn>}
        <Btn kind="pri" big icon="upload" busy={busy} text="Elegir archivo" onPress={() => void read()} />
        <Small>Excel o CSV.</Small>
      </>
    );
  const ok = found.rows.filter(r => r.student),
    no = found.rows.filter(r => !r.student),
    { min, max } = schoolOf(db, c),
    bad = found.cols.reduce((n, k) => n + ok.filter(r => parseMark(r.cells[k.c], min, max).kind === 'error').length, 0);
  return (
    <>
      <Title>{`Reconocimos ${ok.length} de ${plural(found.rows.length, 'estudiante', 'estudiantes')}`}</Title>
      <Small>{found.file}</Small>
      {no.length > 0 && (
        <Warn>
          No {no.length === 1 ? 'está' : 'están'} en {groupName(c)}:{' '}
          {no
            .slice(0, 4)
            .map(r => r.label)
            .join('; ')}
          {no.length > 4 && ` y ${no.length - 4} más`}. Se saltean.
        </Warn>
      )}
      {bad > 0 && <Warn>{plural(bad, 'nota está', 'notas están')} fuera de la escala. Se importan marcadas para que las corrijas.</Warn>}
      {found.cols.map((k, i) => (
        <Labeled key={k.c} label={`«${k.name}» va en`}>
          <Select
            label={`«${k.name}» va en`}
            value={to[i]!}
            onPick={v => setTo(to.map((x, j) => (j === i ? v : x)))}
            options={[
              ['new', `Nueva evaluación: ${k.name}`] as const,
              ...targets.map(t => [t.id, t.name] as const),
              ['skip', 'No importar'] as const,
            ]}
          />
        </Labeled>
      ))}
      <Btn
        kind="pri"
        big
        text="Importar notas"
        onPress={() => {
          const n = importMarks(db, c, term, found, to, now);
          close();
          toast(`${plural(n, 'nota importada', 'notas importadas')}.`, true);
        }}
      />
    </>
  );
}
