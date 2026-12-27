import type { DocKind } from '@recreo/core';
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
  THEME,
} from '@recreo/core';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import { docToExcel, docToPdf, textToPdf } from '../lib/files.ts';
import { NoStudents } from '../forms/RosterForm.tsx';
import { Screen } from '../ui/Frame.tsx';
import { Btn, Card, Chips, H2, Head, Icon, Input, Link, Row, Segmented, Select, Small, T, Title, Tools } from '../ui/kit.tsx';

const FAILED = 'No se pudo armar el archivo. Probá de nuevo.';
/** Makes the file and opens the phone's own menu: WhatsApp, mail, Drive or the phone's folders. */
export function DocButtons({ kind, course, term, main }: { kind: DocKind; course: string; term?: number; main?: boolean }) {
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
          kind={!main ? 'soft' : as === 'xlsx' ? 'pri' : 'plain'}
          icon={main ? 'download' : undefined}
          busy={busy === as}
          disabled={!!busy}
          text={as === 'pdf' ? 'PDF' : 'Excel'}
          accessibilityLabel={`${title} en ${as === 'pdf' ? 'PDF' : 'Excel'}`}
          onPress={() => void send(as)}
          style={main ? { flexGrow: 1 } : { minHeight: 44 }}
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
  const d = makeDoc(db, kind, c, term ?? currentTerm(db, c, now)),
    text = (x: string | number) => (typeof x === 'number' ? fmt(x) : x),
    wide = d.head.map((h, i) => Math.min(230, Math.max(52, 22 + 8.4 * Math.max(h.length, ...d.rows.map(r => text(r[i] ?? '').length)))));
  return (
    <>
      <Title>{d.title}</Title>
      <T>{d.subtitle}</T>
      <Tools>
        <DocButtons kind={kind} course={course} {...(term == null ? {} : { term })} main />
      </Tools>
      <ScrollView horizontal>
        <View>
          {[d.head, ...d.rows].map((r, i) => (
            <View
              key={i}
              style={{
                flexDirection: 'row',
                backgroundColor: i ? undefined : THEME.sea2,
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
    </>
  );
}
type About = 'course' | 'student' | 'notes';
export function Reports({ q }: { q: { curso?: string; estudiante?: string; sobre?: string } }) {
  const db = useDb(),
    { now, show, toast } = useApp(),
    all = courses(db),
    c = all.find(x => x.id === q.curso) ?? all[0],
    st = c ? students(db, c) : [],
    student = st.find(s => s.id === q.estudiante) ?? st[0],
    about: About = q.estudiante ? 'student' : q.sobre === 'notas' ? 'notes' : 'course';
  const [mine, setMine] = useState<{ of: string; text: string } | null>(null),
    [busy, setBusy] = useState(false);
  if (!c)
    return (
      <Screen>
        <Head title="Informes" />
        <T>Cuando agregues un curso vas a poder armar sus informes acá.</T>
      </Screen>
    );
  const of = `${c.id}/${about}/${about === 'student' ? student?.id : ''}`,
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
      sobre: a === 'notes' ? 'notas' : '',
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
    <Screen>
      <Head title="Informes" sub="Los datos ya están cargados: elegí el curso y salen armados." />
      <Chips label="Curso" value={c.id} onPick={id => open(id)} items={all.map(k => ({ id: k.id, text: courseName(k), color: k.color }))} />
      {!st.length ? (
        <NoStudents course={c} />
      ) : (
        <>
          <Card>
            <H2>Redactar</H2>
            <Row>
              <Segmented
                label="Tipo de texto"
                value={about}
                options={[
                  ['course', 'Curso'],
                  ['student', 'Estudiante'],
                  ['notes', 'Observaciones'],
                ]}
                onPick={a => open(c.id, a)}
              />
            </Row>
            {about === 'student' && (
              <Select
                label="Estudiante"
                value={student!.id}
                options={st.map(s => [s.id, fullName(s)] as const)}
                onPick={id => open(c.id, 'student', id)}
              />
            )}
            <Input
              multiline
              scrollEnabled={false}
              accessibilityLabel="Borrador del informe"
              value={text}
              onChangeText={t => setMine({ of, text: t })}
              autoCapitalize="sentences"
              style={{ minHeight: 260, textAlignVertical: 'top', lineHeight: 25, paddingTop: 12 }}
            />
            <Tools>
              <Btn
                kind="pri"
                text="Copiar texto"
                onPress={() => void Clipboard.setStringAsync(text).then(() => toast('Texto copiado.'))}
                style={{ flexGrow: 1 }}
              />
              <Btn kind="soft" icon="download" text="PDF" busy={busy} onPress={() => void pdf()} />
              {mine?.of === of && <Link text="Volver al borrador original" onPress={() => setMine(null)} />}
            </Tools>
            <Small>Es un borrador hecho con tus notas y observaciones. Leelo y ajustalo antes de entregarlo.</Small>
          </Card>
          <H2 style={{ marginTop: 8, marginBottom: -6 }}>Compartir o guardar</H2>
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            {docsFor(db, c).map((d, i) => (
              <View key={d.kind} style={{ borderTopWidth: i ? 1 : 0, borderColor: THEME.line, paddingVertical: 12, gap: 10 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Ver ${d.title}`}
                  onPress={() => show(<DocView kind={d.kind} course={c.id} />)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    minHeight: 44,
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  <View style={{ flex: 1 }}>
                    <T w="700">{d.title}</T>
                    <Small>{d.detail}</Small>
                  </View>
                  <Icon name="right" size={18} color={THEME.ink2} />
                </Pressable>
                <Tools>
                  <DocButtons kind={d.kind} course={c.id} />
                </Tools>
              </View>
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}
