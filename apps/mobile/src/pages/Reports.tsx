import type { Doc, DocKind } from '@recreo/core';
import {
  casualName,
  courseName,
  courses,
  currentTerm,
  DOCS,
  docsFor,
  document as makeDoc,
  draftCourse,
  draftNotes,
  draftStudent,
  fmt,
  fullName,
  norm,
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
import { Btn, Input, Labeled, Link, Select, Small, T, Title, Tools } from '../ui/kit.tsx';
import { THEME } from '../ui/theme.ts';

const FAILED = 'No se pudo armar el archivo. Probá de nuevo.';
/** Makes the file and opens the phone's own menu: WhatsApp, mail, Drive or the phone's folders. */
export function DocButtons({ kind, course, term }: { kind: DocKind; course: string; term?: number }) {
  const { db, now, toast } = useApp(),
    [busy, setBusy] = useState(''),
    title = DOCS.find(d => d.kind === kind)!.title;
  const send = async (as: 'xlsx' | 'pdf') => {
    const c = db.get('course', course)!,
      d = makeDoc(db, kind, c, term ?? currentTerm(db, c, now));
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
          kind={as === 'xlsx' ? 'pri' : 'plain'}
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
function Table({ of: d }: { of: Doc }) {
  const text = (x: string | number) => (typeof x === 'number' ? fmt(x) : x),
    wide = d.head.map((h, i) => Math.min(230, Math.max(52, 22 + 8.4 * Math.max(h.length, ...d.rows.map(r => text(r[i] ?? '').length)))));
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
              borderColor: THEME.line,
            }}
          >
            {r.map((x, k) => (
              <T key={k} size={15} w={i ? '400' : '700'} style={{ width: wide[k]!, paddingHorizontal: 9, paddingVertical: 8 }}>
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
/** Whose, what, and there is the page. What to do with it stays under the thumb. */
export function Reports({ q }: { q: { curso?: string; estudiante?: string; sobre?: string } }) {
  const db = useDb(),
    { now, toast } = useApp(),
    all = courses(db),
    c = all.find(x => x.id === q.curso) ?? all[0],
    st = c ? students(db, c) : [],
    student = st.find(s => s.id === q.estudiante) ?? st[0],
    about: About = q.estudiante ? 'student' : q.sobre === 'notas' ? 'notes' : (DOCS.find(d => d.kind === q.sobre)?.kind ?? 'course'),
    kind = DOCS.find(d => d.kind === about)?.kind;
  const [mine, setMine] = useState<{ of: string; text: string } | null>(null),
    [busy, setBusy] = useState(false);
  if (!c)
    return (
      <Screen field={TOP}>
        <T>Cuando agregues un curso vas a poder armar sus informes acá.</T>
      </Screen>
    );
  const of = `${c.id}/${about}/${about === 'student' ? student?.id : ''}`,
    doc = kind && makeDoc(db, kind, c, currentTerm(db, c, now)),
    text =
      mine?.of === of
        ? mine.text
        : about === 'notes'
          ? draftNotes(db, c)
          : about === 'student' && student
            ? draftStudent(db, c, student, now)
            : draftCourse(db, c, now),
    name = about === 'student' && student ? casualName(student) : courseName(c);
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
        !!st.length && (
          <View style={s.foot}>
            {kind ? (
              <DocButtons key={kind} kind={kind} course={c.id} />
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
      <View style={{ gap: 10 }}>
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
                ...docsFor(db, c).map(d => [d.kind, d.title] as const),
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
      </View>
      {!st.length ? (
        <NoStudents course={c} />
      ) : (
        <View style={{ gap: 8 }}>
          <View style={s.paper}>
            {doc ? (
              <>
                <T w="800" size={18} accessibilityRole="header">
                  {doc.title}
                </T>
                <Small>{doc.subtitle}</Small>
                <Table of={doc} />
              </>
            ) : (
              <Input
                multiline
                scrollEnabled={false}
                accessibilityLabel="Borrador del informe"
                value={text}
                onChangeText={t => setMine({ of, text: t })}
                autoCapitalize="sentences"
                style={s.draft}
              />
            )}
          </View>
          {doc ? (
            <Small>{docsFor(db, c).find(d => d.kind === kind)!.detail}.</Small>
          ) : (
            <>
              <Small>Borrador hecho con tus notas y observaciones. Tocá el texto para ajustarlo antes de entregarlo.</Small>
              {mine?.of === of && <Link text="Volver al borrador original" onPress={() => setMine(null)} />}
            </>
          )}
        </View>
      )}
    </Screen>
  );
}
const s = StyleSheet.create({
  paper: { backgroundColor: '#fff', borderRadius: 6, borderWidth: 1, borderColor: THEME.line, padding: 18, gap: 6, minHeight: 280 },
  draft: { borderWidth: 0, paddingHorizontal: 0, paddingVertical: 0, minHeight: 240, textAlignVertical: 'top', lineHeight: 25 },
  // The room below is for the microphone, which stands out over the tab bar
  foot: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 32,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderColor: THEME.line,
  },
});
