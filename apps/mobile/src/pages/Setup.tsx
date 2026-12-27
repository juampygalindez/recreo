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
  PALETTE,
  schools,
  setRoll,
  students,
  THEME,
  usesRoll,
} from '@recreo/core';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { school, SCHOOL } from '@recreo/drawings';
import { useApp, useDb } from '../lib/app.tsx';
import { SERVER, startDemo } from '../lib/session.ts';
import { AttendanceSwitch, CourseLine, ModuleField, Slots, SubjectChoice } from '../forms/CourseForm.tsx';
import { FullImport } from '../forms/RosterForm.tsx';
import { Brand } from '../ui/Frame.tsx';
import { Btn, Card, H1, H2, Icon, Input, Link, Row, Scroller, Small, Swatch, T } from '../ui/kit.tsx';
import { Drawing } from '../ui/Stage.tsx';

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
      maxWidth: '100%',
      paddingHorizontal: 14,
      borderRadius: 22,
      backgroundColor: THEME.sea2,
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
/** The school being set up, drawn: it takes the colours of its courses and fills with people. */
function Place({ big }: { big: boolean }) {
  const db = useDb(),
    { width } = useWindowDimensions(),
    list = schools(db),
    last = list[list.length - 1],
    L = last ? coursesOf(db, last.id) : [],
    w = Math.min(width - 48, big ? 300 : 200);
  return (
    <View style={{ alignItems: 'center' }} accessible={false}>
      <Drawing
        of={school(
          { colors: [...new Set(L.map(c => PALETTE[c.color].edge))], people: L.some(c => students(db, c).length > 0) },
          Math.max(0, list.length - 1),
        )}
        w={SCHOOL.w}
        h={SCHOOL.h}
        width={w}
      />
    </View>
  );
}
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
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 8, gap: 8 }}>
        <Brand />
        <Row style={{ gap: 6 }}>
          {STEPS.map((t, i) => (
            <View key={t} style={{ flex: 1, gap: 4 }}>
              <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= step ? THEME.water : THEME.grid }} />
              <T
                size={13}
                w={i === step ? '700' : '500'}
                color={i === step ? THEME.water : THEME.ink2}
                maxFontSizeMultiplier={1.15}
                numberOfLines={1}
              >
                {t}
              </T>
            </View>
          ))}
        </Row>
      </View>
      <Scroller ref={scroller} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, padding: 16, paddingBottom: 28, gap: 16 }}>
        <Place big={step === 0} />
        {step === 0 && (
          <>
            <H1>¿En qué escuelas das clases?</H1>
            <T>Vamos a armar tu lugar: escuelas, cursos y estudiantes. Se hace una sola vez y podés frenar cuando quieras.</T>
            <Row>
              <Input
                style={{ flex: 1, minWidth: 0 }}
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
            <View style={{ borderTopWidth: 1, borderColor: THEME.line, paddingTop: 8 }}>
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
              <Card key={s.id}>
                <H2>{s.name}</H2>
                <CourseLine school={s} subject={subject} text={lines[s.id] ?? ''} onText={t => setLines(o => ({ ...o, [s.id]: t }))} />
                {coursesOf(db, s.id).length > 0 && (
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
                )}
              </Card>
            ))}
          </>
        )}
        {step === 2 && (
          <>
            <H1>Cargá las listas</H1>
            <T>Subí un Excel o pegá los nombres. {ready ? `Van ${ready} de ${L.length}.` : 'Si ahora no las tenés a mano, seguí igual.'}</T>
            <Card style={{ gap: 0, paddingVertical: 4 }}>
              {L.map((c, i) => (
                <ListRow key={c.id} course={c} first={!i} onLoad={() => act({ do: 'roster', course: c.id })} />
              ))}
            </Card>
          </>
        )}
        {step === 3 && (
          <>
            <H1>¿Cuándo los tenés?</H1>
            <T>Con esto Recreo se abre directo en la clase que estás dando. Tocá los días, la hora de entrada y cuántos módulos das.</T>
            <Card>
              <AttendanceSwitch
                title="¿Tomás asistencia vos?"
                help="Vale para todos tus cursos. Después lo cambiás en cada uno."
                value={L.length > 0 && L.every(c => usesRoll(db, c))}
                onChange={on => L.forEach(c => setRoll(db, c.id, on))}
              />
            </Card>
            <Row style={{ alignItems: 'flex-start' }}>
              <Icon name="mic" color={THEME.water} />
              <T style={{ flex: 1 }}>Las notas también se dictan: tocá el micrófono de abajo cuando entres.</T>
            </Row>
            {S.filter(s => coursesOf(db, s.id).length).map(s => (
              <View key={s.id} style={{ gap: 10 }}>
                <H2>{s.name}</H2>
                <ModuleField school={s} />
                {coursesOf(db, s.id).map(c => (
                  <Card key={c.id}>
                    <Row>
                      <Swatch color={c.color} />
                      <H2 size={17} style={{ flex: 1 }}>
                        {courseName(c)}
                      </H2>
                    </Row>
                    <Slots course={c.id} />
                  </Card>
                ))}
              </View>
            ))}
          </>
        )}
      </Scroller>
      <Row style={{ backgroundColor: '#fff', padding: 12, paddingBottom: insets.bottom + 12 }}>
        {step > 0 && <Btn big kind="soft" text="Atrás" onPress={() => move(step - 1)} />}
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
function ListRow({ course: c, first, onLoad }: { course: C; first: boolean; onLoad(): void }) {
  const db = useDb(),
    n = students(db, c).length;
  return (
    <Row style={{ borderTopWidth: first ? 0 : 1, borderColor: THEME.line, paddingVertical: 10 }}>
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
