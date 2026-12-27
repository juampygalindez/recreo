import type { C } from '@recreo/core';
import {
  addCourses,
  addSchool,
  courseName,
  courses,
  coursesOf,
  deleteCourse,
  deleteSchool,
  onlySubject,
  parseCourses,
  plural,
  schoolOf,
  schools,
  students,
  THEME,
} from '@recreo/core';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, useDb } from '../lib/app.tsx';
import { SERVER, startDemo } from '../lib/session.ts';
import { CourseLine, ModuleField, Slots, SubjectChoice } from '../forms/CourseForm.tsx';
import { FullImport } from '../forms/RosterForm.tsx';
import { Brand } from '../ui/Frame.tsx';
import { Btn, H1, H2, Icon, Input, Link, Row, Scroller, Small, Swatch, T } from '../ui/kit.tsx';
import { SchoolMap } from '../ui/Maps.tsx';

const STEPS = ['Escuelas', 'Cursos', 'Listas', 'Horarios'];
const Token = ({ text, onRemove }: { text: string; onRemove(): void }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={`Quitar ${text}`}
    onPress={onRemove}
    style={{
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      paddingHorizontal: 12,
      borderRadius: 8,
      backgroundColor: THEME.sea,
    }}
  >
    <T w="600" style={{ flexShrink: 1 }}>
      {text}
    </T>
    <Icon name="close" size={17} />
  </Pressable>
);
const Tokens = ({ children }: { children: ReactNode }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
);
/** The first day: four short steps, all of them skippable, under the place that is being built. */
export function Setup() {
  const db = useDb(),
    { now, show, act, toast, user } = useApp(),
    insets = useSafeAreaInsets(),
    step = Math.min(3, Number(db.meta.step ?? 0)),
    S = schools(db),
    L = courses(db),
    ready = L.filter(c => students(db, c).length).length,
    scroller = useRef<ScrollViewInstance>(null);
  const [name, setName] = useState(''),
    [lines, setLines] = useState<Record<string, string>>({}),
    [subject, setSubject] = useState(() => onlySubject(db));
  useEffect(() => {
    scroller.current?.scrollTo({ y: 0, animated: false });
  }, [step]);
  const move = (n: number) => db.setMeta(n > 3 ? { setup: 'done' } : { setup: 'open', step: String(n) });
  const add = () => {
    if (!addSchool(db, name, now)) return;
    if (db.meta.setup !== 'open') db.setMeta({ setup: 'open' });
    setName('');
  };
  /** Whatever was typed counts, even if "Agregar" was never touched. */
  const next = () => {
    if (step === 0) add();
    if (step === 1) {
      let unclear = false;
      const rest: Record<string, string> = {};
      for (const s of S) {
        const t = lines[s.id] ?? '';
        if (!t.trim()) continue;
        unclear ||= parseCourses(t, subject ?? '').some(c => !c.ok || !c.subject);
        rest[s.id] = addCourses(db, s.id, t, subject ?? '').rest;
      }
      setLines(rest);
      if (unclear) return;
    }
    if (step === 0 ? !schools(db).length : step === 1 && !courses(db).length)
      return toast(step ? 'Agregá al menos un curso, como 3B.' : 'Escribí el nombre de una escuela para seguir.');
    move(step + 1);
  };
  const later = (step === 2 && ready < L.length) || (step === 3 && !L.some(c => c.slots.length));
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: THEME.sea }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 8, gap: 6 }}>
        <Brand />
        <Row style={{ gap: 6 }}>
          {STEPS.map((t, i) => (
            <View key={t} style={{ flex: 1, gap: 3 }}>
              <View style={{ height: 5, borderRadius: 3, backgroundColor: i <= step ? THEME.ink : '#ffffffb0' }} />
              <T size={13.5} w={i === step ? '700' : '500'} maxFontSizeMultiplier={1.15} numberOfLines={1}>
                {t}
              </T>
            </View>
          ))}
        </Row>
      </View>
      <Scroller ref={scroller} style={{ flex: 1, backgroundColor: '#fff' }} contentContainerStyle={{ flexGrow: 1 }}>
        {step < 2 && <SchoolMap list={S} height={S.length > 2 ? 420 : 270} onCourse={c => act({ do: 'roster', course: c.id })} />}
        <View style={{ padding: 16, gap: 14 }}>
          {step === 0 && (
            <>
              <H1>¿En qué escuelas das clases?</H1>
              <T>Vamos a armar tu lugar: escuelas, cursos y estudiantes. Se hace una sola vez y podés frenar cuando quieras.</T>
              <Row>
                <Input
                  style={{ flex: 1 }}
                  value={name}
                  onChangeText={setName}
                  maxLength={60}
                  autoCapitalize="words"
                  placeholder="Nombre de la escuela"
                  accessibilityLabel="Nombre de la escuela"
                  onSubmitEditing={add}
                  submitBehavior="submit"
                  returnKeyType="done"
                />
                <Btn text="Agregar" onPress={add} />
              </Row>
              {S.length > 0 && (
                <Tokens>
                  {S.map(s => (
                    <Token
                      key={s.id}
                      text={s.name}
                      onRemove={() => {
                        deleteSchool(db, s.id);
                        toast('Escuela eliminada.', true);
                      }}
                    />
                  ))}
                </Tokens>
              )}
              <View style={{ borderTopWidth: 1, borderColor: THEME.line, paddingTop: 12, gap: 4 }}>
                <Link
                  icon="upload"
                  text="Traer todo de un Excel"
                  onPress={() => {
                    db.setMeta({ setup: 'open' });
                    show(<FullImport />);
                  }}
                />
                {!S.length && <Link icon="search" text="Mirar un ejemplo con datos inventados" onPress={startDemo} />}
                {!user && !!SERVER && (
                  <Link icon="user" text="Ya uso Recreo: entrar a mi cuenta" onPress={() => router.navigate('/cuenta')} />
                )}
              </View>
            </>
          )}
          {step === 1 && (
            <>
              <H1>¿Qué cursos tenés?</H1>
              <SubjectChoice value={subject} onChange={setSubject} />
              <T>
                {subject === null
                  ? 'Escribí cada curso con su materia: «3B Lengua, 5A Literatura».'
                  : 'Escribí solo los cursos, de corrido: «3B, 3C y 4A».'}
              </T>
              {S.map(s => (
                <View key={s.id} style={{ gap: 8 }}>
                  <H2>{s.name}</H2>
                  <CourseLine school={s} subject={subject} text={lines[s.id] ?? ''} onText={t => setLines(o => ({ ...o, [s.id]: t }))} />
                  <Tokens>
                    {coursesOf(db, s.id).map(c => (
                      <Token
                        key={c.id}
                        text={courseName(c)}
                        onRemove={() => {
                          deleteCourse(db, c.id);
                          toast('Curso eliminado.', true);
                        }}
                      />
                    ))}
                  </Tokens>
                </View>
              ))}
            </>
          )}
          {step === 2 && (
            <>
              <H1>Cargá las listas</H1>
              <T>
                Subí un Excel o pegá los nombres. {ready ? `Van ${ready} de ${L.length}.` : 'Si ahora no las tenés a mano, seguí igual.'}
              </T>
              {L.map(c => (
                <ListRow key={c.id} course={c} onLoad={() => act({ do: 'roster', course: c.id })} />
              ))}
            </>
          )}
          {step === 3 && (
            <>
              <H1>¿Cuándo los tenés?</H1>
              <T>Con esto Recreo se abre directo en la clase que estás dando. Tocá los días, la hora de entrada y cuántos módulos das.</T>
              {S.filter(s => coursesOf(db, s.id).length).map(s => (
                <View key={s.id} style={{ gap: 14 }}>
                  <H2>{s.name}</H2>
                  <ModuleField school={s} />
                  {coursesOf(db, s.id).map(c => (
                    <View key={c.id} style={{ gap: 8 }}>
                      <Row>
                        <Swatch color={c.color} />
                        <H2 style={{ flex: 1 }}>{courseName(c)}</H2>
                      </Row>
                      <Slots course={c.id} />
                    </View>
                  ))}
                </View>
              ))}
            </>
          )}
        </View>
      </Scroller>
      <Row style={{ backgroundColor: '#fff', padding: 12, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderColor: THEME.line }}>
        {step > 0 && <Btn big text="Atrás" onPress={() => move(step - 1)} />}
        <Btn
          big
          kind="pri"
          style={{ flex: 1 }}
          text={step === 3 ? (later ? 'Entrar y hacerlo después' : 'Entrar a Recreo') : later ? 'Seguir, lo hago después' : 'Seguir'}
          onPress={next}
        />
      </Row>
    </KeyboardAvoidingView>
  );
}
function ListRow({ course: c, onLoad }: { course: C; onLoad(): void }) {
  const db = useDb(),
    n = students(db, c).length;
  return (
    <Row style={{ borderTopWidth: 1, borderColor: THEME.line, paddingTop: 12 }}>
      <Swatch color={c.color} />
      <View style={{ flex: 1 }}>
        <T w="600">{courseName(c)}</T>
        <Small>{schoolOf(db, c).name}</Small>
      </View>
      {n ? (
        <Link icon="check" text={plural(n, 'estudiante', 'estudiantes')} onPress={onLoad} />
      ) : (
        <Btn text="Cargar lista" accessibilityLabel={`Cargar lista de ${courseName(c)}`} onPress={onLoad} />
      )}
    </Row>
  );
}
