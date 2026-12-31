import type { Doc, DocKind } from '@recreo/core';
import {
  casualName,
  courseName,
  courses,
  currentTerm,
  docInfo,
  DOCS,
  docsFor,
  document as makeDoc,
  draftCourse,
  draftNotes,
  draftStudent,
  fmt,
  fullName,
  norm,
  schoolOf,
  STUDENT_DOC,
  students,
} from '@recreo/core';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import { docToExcel, docToPdf, textToPdf } from '../lib/files.ts';
import { NoStudents } from '../forms/RosterForm.tsx';
import { Big, Screen } from '../ui/Frame.tsx';
import { Btn, GUTTER, Input, Labeled, Link, Select, SIDE, s as kit, Small, T, Title, Tools } from '../ui/kit.tsx';
import { THEME } from '../ui/theme.ts';

const FAILED = 'No se pudo armar el archivo. Probá de nuevo.';
/** Makes the file and opens the phone's own menu: WhatsApp, mail, Drive or the phone's folders. */
export function DocButtons({
  kind,
  course,
  term,
  student,
  plain,
}: {
  kind: DocKind;
  course: string;
  /** Null is the whole year; without it, the current term. */
  term?: number | null;
  student?: string;
  /** Where another button is the main one. */
  plain?: boolean;
}) {
  const { db, now, toast } = useApp(),
    [busy, setBusy] = useState(''),
    { title } = docInfo(kind);
  const send = async (as: 'xlsx' | 'pdf') => {
    const c = db.get('course', course)!,
      d = makeDoc(db, kind, c, term === undefined ? currentTerm(db, c, now) : term, student);
    setBusy(as);
    try {
      await (as === 'pdf' ? docToPdf(d) : docToExcel(d));
    } catch (e) {
      console.warn(e);
      toast(FAILED);
    }
    setBusy('');
  };
  return (
    <>
      {(['xlsx', 'pdf'] as const).map(as => (
        <Btn
          key={as}
          kind={as === 'xlsx' && !plain ? 'pri' : 'plain'}
          icon="download"
          busy={busy === as}
          disabled={!!busy}
          text={as === 'pdf' ? 'PDF' : 'Excel'}
          accessibilityLabel={`${title} en ${as === 'pdf' ? 'PDF' : 'Excel'}`}
          onPress={() => void send(as)}
          style={{ flexGrow: 1 }}
        />
      ))}
    </>
  );
}
export function DocView({ kind, course, term }: { kind: DocKind; course: string; term?: number }) {
  const db = useDb(),
    { now } = useApp(),
    c = db.get('course', course);
  if (!c) return null;
  const d = makeDoc(db, kind, c, term ?? currentTerm(db, c, now));
  return (
    <>
      <Title>{d.title}</Title>
      <T>{d.subtitle}</T>
      <Tools>
        <DocButtons kind={kind} course={course} {...(term == null ? {} : { term })} />
      </Tools>
      <Table of={d} />
    </>
  );
}
/** The rows of a document, as wide as they need and pushed sideways when they do not fit. */
function Table({ of: d }: { of: Pick<Doc, 'head' | 'rows'> }) {
  const text = (x: string | number) => (typeof x === 'number' ? fmt(x) : x),
    wide = d.head.map((h, i) => Math.min(230, Math.max(52, 22 + 9.4 * Math.max(h.length, ...d.rows.map(r => text(r[i] ?? '').length)))));
  return (
    <ScrollView horizontal>
      <View>
        {[d.head, ...d.rows].map((r, i) => (
          <View
            key={i}
            style={{
              flexDirection: 'row',
              backgroundColor: i ? undefined : THEME.ground2,
              borderRadius: i ? 0 : 10,
              borderBottomWidth: i ? 1 : 0,
              borderColor: THEME.ground2,
            }}
          >
            {r.map((x, k) => (
              <T key={k} w={i ? '400' : '700'} style={{ width: wide[k]!, paddingHorizontal: 8, paddingVertical: 8 }}>
                {text(x)}
              </T>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
type About = 'course' | 'student' | 'notes' | DocKind;
const TOP = <Big sub="Planillas, listas y borradores para entregar o compartir.">Informes</Big>;
/** A wide document shows only its last dates: the whole of it would be slow on a phone, and the file has it. */
function Preview({ of: d }: { of: Doc }) {
  if (d.empty) return <T>{d.empty}</T>;
  const last = d.parts?.at(-2);
  return (
    <>
      {!!last && <Small>Acá se ve {last.title}. El archivo trae todas las fechas y los totales.</Small>}
      <Table of={last ?? d} />
    </>
  );
}
/** Whose, what, and there is the page. What to do with it stays under the thumb. */
export function Reports({ q }: { q: { curso?: string; estudiante?: string; sobre?: string } }) {
  const db = useDb(),
    { now, toast } = useApp(),
    all = courses(db),
    c = all.find(x => x.id === q.curso) ?? all[0],
    st = c ? students(db, c) : [],
    student = st.find(s => s.id === q.estudiante) ?? st[0],
    asked: About = q.estudiante ? 'student' : q.sobre === 'notas' ? 'notes' : (DOCS.find(d => d.kind === q.sobre)?.kind ?? 'course'),
    // A document that the course just picked does not offer falls back to its report
    listed = c ? docsFor(db, c) : [],
    info = listed.find(d => d.kind === asked),
    about: About = DOCS.some(d => d.kind === asked) && !info ? 'course' : asked,
    kind = info?.kind;
  // What the teacher wrote, by draft: it stays when the data changes and when they look at another one
  const [edits, setEdits] = useState<Record<string, string>>({}),
    [period, setPeriod] = useState<number | null>(),
    [busy, setBusy] = useState(false);
  if (!c)
    return (
      <Screen field={TOP}>
        <T>Cuando agregues un curso vas a poder armar sus informes acá.</T>
      </Screen>
    );
  const { terms } = schoolOf(db, c),
    term = period === undefined || (period != null && period >= terms.length) ? currentTerm(db, c, now) : period,
    dated = about !== 'listado' && about !== 'pendientes',
    of = `${c.id}/${about}/${about === 'student' ? student?.id : ''}/${term}`,
    doc = kind && makeDoc(db, kind, c, term),
    mine = edits[of],
    text =
      mine ??
      (about === 'notes'
        ? draftNotes(db, c, term)
        : about === 'student' && student
          ? draftStudent(db, c, student, now, term)
          : draftCourse(db, c, now, term)),
    record = about === 'student' && !!student && !makeDoc(db, 'individual', c, term, student.id).empty,
    name = about === 'student' && student ? casualName(student) : courseName(c);
  const restore = () => setEdits(({ [of]: _, ...rest }) => rest);
  const open = (course: string, a: About = about, s?: string) =>
    router.setParams({
      curso: course,
      estudiante: a === 'student' ? (s ?? students(db, db.get('course', course)!)[0]?.id ?? '') : '',
      sobre: a === 'notes' ? 'notas' : a === 'course' || a === 'student' ? '' : a,
    });
  const pdf = async () => {
    setBusy(true);
    try {
      await textToPdf(`informe-${norm(name).replace(/[^a-z0-9]+/g, '-')}`, 'Informe pedagógico', courseName(c), text);
    } catch (e) {
      console.warn(e);
      toast(FAILED);
    }
    setBusy(false);
  };
  return (
    <Screen
      field={TOP}
      foot={
        !!st.length &&
        !doc?.empty && (
          <View style={s.foot}>
            {kind ? (
              <DocButtons key={kind} kind={kind} course={c.id} term={term} />
            ) : (
              <>
                <Btn
                  kind="pri"
                  big
                  text="Copiar texto"
                  onPress={() => void Clipboard.setStringAsync(text).then(() => toast('Texto copiado.'))}
                  style={{ flexGrow: 1 }}
                />
                <Btn kind="soft" big icon="download" text="PDF" busy={busy} onPress={() => void pdf()} />
              </>
            )}
          </View>
        )
      }
    >
      <View style={{ gap: 12 }}>
        <Labeled label="De qué curso">
          <Select label="De qué curso" value={c.id} options={all.map(k => [k.id, courseName(k)] as const)} onPick={id => open(id)} />
        </Labeled>
        {!!st.length && (
          <Labeled label="Qué necesitás">
            <Select<About>
              label="Qué necesitás"
              value={about}
              options={[
                ['course', 'Informe del curso'],
                ['student', 'Informe de un estudiante'],
                ['notes', 'Observaciones por tema'],
                ...listed.map(d => [d.kind, d.title] as const),
              ]}
              onPick={a => open(c.id, a)}
            />
          </Labeled>
        )}
        {about === 'student' && !!student && (
          <Labeled label="De quién">
            <Select
              label="De quién"
              value={student.id}
              options={st.map(x => [x.id, fullName(x)] as const)}
              onPick={id => open(c.id, 'student', id)}
            />
          </Labeled>
        )}
        {!!st.length && dated && (
          <Labeled label="De qué período">
            <Select
              label="De qué período"
              value={term ?? -1}
              options={[...terms.map((t, i) => [i, t.name] as const), [-1, 'Todo el año'] as const]}
              onPick={v => setPeriod(v < 0 ? null : v)}
            />
          </Labeled>
        )}
      </View>
      {!st.length ? (
        <NoStudents course={c} />
      ) : (
        <View style={{ gap: 8 }}>
          <View style={[kit.list, kit.inside]}>
            {doc ? (
              <>
                <T w="700" accessibilityRole="header">
                  {doc.title}
                </T>
                <Small>{doc.subtitle}</Small>
                <Preview of={doc} />
              </>
            ) : (
              <Input
                multiline
                scrollEnabled={false}
                accessibilityLabel="Borrador del informe"
                value={text}
                onChangeText={t => setEdits(all => ({ ...all, [of]: t }))}
                autoCapitalize="sentences"
                style={s.draft}
              />
            )}
          </View>
          {doc ? (
            <Small>{info!.detail}.</Small>
          ) : (
            <>
              <Small>Borrador con lo que registraste. Tocá el texto para ajustarlo antes de entregarlo.</Small>
              {mine != null && <Link text="Volver al borrador original" onPress={restore} />}
            </>
          )}
          {record && (
            <View style={{ gap: 8, marginTop: 24 }}>
              <T w="700" accessibilityRole="header">
                {STUDENT_DOC.title}
              </T>
              <Small>{STUDENT_DOC.detail}.</Small>
              <Tools>
                <DocButtons kind="individual" course={c.id} term={term} student={student!.id} plain />
              </Tools>
            </View>
          )}
        </View>
      )}
    </Screen>
  );
}
const s = StyleSheet.create({
  draft: { borderWidth: 0, paddingHorizontal: 0, paddingVertical: 0, minHeight: 240, textAlignVertical: 'top', lineHeight: 25 },
  foot: {
    flexDirection: 'row',
    gap: 12,
    paddingLeft: GUTTER,
    paddingRight: SIDE,
    paddingTop: 12,
    borderTopWidth: 1,
    borderColor: THEME.ground2,
  },
});
