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
  setRoll,
  students,
  usesRoll,
} from '@recreo/core';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, useDb } from '../lib/app.tsx';
import { SERVER, startDemo } from '../lib/session.ts';
import { AttendanceSwitch, CourseLine, ModuleField, Slots, SubjectChoice } from '../forms/CourseForm.tsx';
import { FullImport } from '../forms/RosterForm.tsx';
import { Big, Brand, Paper } from '../ui/Frame.tsx';
import { Btn, CourseTile, GUTTER, H2, Icon, Input, Link, Row, Scroller, SIDE, Small, T } from '../ui/kit.tsx';
import { useWay } from '../ui/motion.tsx';
import { Hopscotch } from '../ui/recess.tsx';
import { THEME } from '../ui/theme.ts';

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
      paddingHorizontal: 16,
      borderRadius: 22,
      backgroundColor: THEME.ground2,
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
/** The first day: four short steps, all of them skippable. */
export function Setup() {
  const db = useDb(),
    { now, show, act, toast, user } = useApp(),
    insets = useSafeAreaInsets(),
    step = Math.min(3, Number(db.meta.step ?? 0)),
    S = schools(db),
    L = courses(db),
    ready = L.filter(c => students(db, c).length).length,
    scroller = useRef<ScrollViewInstance>(null),
    // The hopscotch is drawn when the app is first seen, not every time the step is gone back to
    fall = useRef(true),
    way = useWay(step);
  const [name, setName] = useState(''),
    [foot, setFoot] = useState(0),
    [lines, setLines] = useState<Record<string, string>>({}),
    [subject, setSubject] = useState(() => onlySubject(db));
  useEffect(() => {
    scroller.current?.scrollTo({ y: 0, animated: false });
    if (step) fall.current = false;
  }, [step]);
  const move = (n: number) => {
    db.setMeta(n > 3 ? { setup: 'done' } : { setup: 'open', step: String(n) });
  };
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
  const [title, sub] = [
    ['¿En qué escuelas das clases?', 'Se hace una sola vez y podés frenar cuando quieras.'],
    [
      '¿Qué cursos tenés?',
      subject === null
        ? 'Escribí cada curso con su materia: «3B Lengua, 5A Literatura».'
        : 'Escribí solo los cursos, de corrido: «3B, 3C y 4A».',
    ],
    [
      'Cargá las listas',
      `Subí un Excel o pegá los nombres. ${ready ? `Van ${ready} de ${L.length}.` : 'Si ahora no las tenés, seguí igual.'}`,
    ],
    ['¿Cuándo los tenés?', 'Así Recreo abre en la clase que estás dando. Tocá los días, la hora y los módulos.'],
  ][step] as [string, string];
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: THEME.paper }}>
      <StatusBar style="light" />
      <View style={{ height: insets.top, backgroundColor: THEME.green }} />
      <View style={{ flex: 1 }}>
        <Scroller ref={scroller} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
          <View style={s.field}>
            <View style={{ gap: 12 }}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Brand color={THEME.paper} />
                {step === 0 && <Hopscotch size={104} fresh={fall.current} />}
              </Row>
              <Big sub={sub}>{title}</Big>
            </View>
            <Row style={{ gap: 8 }}>
              {STEPS.map((t, i) => (
                <View key={t} style={{ flex: 1, gap: 4 }} accessible accessibilityState={{ selected: i === step }}>
                  <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= step ? THEME.paper : THEME.greenDown }} />
                  <T
                    size={14}
                    w={i === step ? '600' : '400'}
                    color={i === step ? THEME.paper : THEME.greenSoftDown}
                    maxFontSizeMultiplier={1.15}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {t}
                  </T>
                </View>
              ))}
            </Row>
          </View>
          <Paper leaf={{ on: String(step), way }} under={foot + 12}>
            <View style={{ gap: 24 }}>
              {step === 0 && (
                <>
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
                      {S.map(x => (
                        <Token
                          key={x.id}
                          text={x.name}
                          onRemove={() => {
                            deleteSchool(db, x.id);
                            toast('Escuela eliminada.', true);
                          }}
                        />
                      ))}
                    </Tokens>
                  )}
                  {!S.length && <Btn kind="soft" text="Mirar un ejemplo con datos inventados" onPress={startDemo} />}
                  <View>
                    <Link
                      icon="upload"
                      text="Traer todo de un Excel"
                      onPress={() => {
                        db.setMeta({ setup: 'open' });
                        show(<FullImport />);
                      }}
                    />
                    {!user && !!SERVER && (
                      <Link icon="user" text="Ya uso Recreo: entrar a mi cuenta" onPress={() => router.navigate('/cuenta')} />
                    )}
                  </View>
                </>
              )}
              {step === 1 && (
                <>
                  <SubjectChoice value={subject} onChange={setSubject} />
                  {S.map(x => (
                    <View key={x.id} style={{ gap: 12 }}>
                      <H2>{x.name}</H2>
                      <CourseLine
                        school={x}
                        subject={subject}
                        text={lines[x.id] ?? ''}
                        onText={t => setLines(o => ({ ...o, [x.id]: t }))}
                      />
                      {coursesOf(db, x.id).length > 0 && (
                        <Tokens>
                          {coursesOf(db, x.id).map(c => (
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
                    </View>
                  ))}
                </>
              )}
              {step === 2 && (
                <View>
                  {L.map((c, i) => (
                    <ListRow key={c.id} course={c} first={!i} onLoad={() => act({ do: 'roster', course: c.id })} />
                  ))}
                </View>
              )}
              {step === 3 && (
                <>
                  <View>
                    <AttendanceSwitch
                      title="¿Tomás asistencia vos?"
                      help="Vale para todos tus cursos. Después lo cambiás en cada uno."
                      value={L.length > 0 && L.every(c => usesRoll(db, c))}
                      onChange={on => L.forEach(c => setRoll(db, c.id, on))}
                    />
                  </View>
                  {S.filter(x => coursesOf(db, x.id).length).map(x => (
                    <View key={x.id} style={{ gap: 12 }}>
                      <H2>{x.name}</H2>
                      <ModuleField school={x} />
                      {coursesOf(db, x.id).map(c => (
                        <View key={c.id} style={{ gap: 12 }}>
                          <Row>
                            <CourseTile name={c.name} color={c.color} size={36} />
                            <H2 size={16} style={{ flex: 1 }}>
                              {courseName(c)}
                            </H2>
                          </Row>
                          <Slots course={c.id} />
                        </View>
                      ))}
                    </View>
                  ))}
                  <Row style={{ alignItems: 'flex-start' }}>
                    <Icon name="mic" color={THEME.green} />
                    <T style={{ flex: 1 }}>Las notas también se dictan: tocá el micrófono de abajo cuando entres.</T>
                  </Row>
                </>
              )}
            </View>
          </Paper>
        </Scroller>
        {/* The buttons float: the sheet goes on behind them */}
        <View onLayout={e => setFoot(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
          <Row style={{ paddingLeft: GUTTER, paddingRight: SIDE, paddingTop: 12, paddingBottom: insets.bottom + 12 }}>
            {step > 0 && <Btn big kind="soft" text="Atrás" onPress={() => move(step - 1)} />}
            <Btn
              big
              kind="pri"
              style={{ flex: 1 }}
              text={step === 3 ? (later ? 'Entrar y hacerlo después' : 'Entrar a Recreo') : later ? 'Seguir, lo hago después' : 'Seguir'}
              onPress={next}
            />
          </Row>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
function ListRow({ course: c, first, onLoad }: { course: C; first: boolean; onLoad(): void }) {
  const db = useDb(),
    n = students(db, c).length;
  return (
    <Row style={{ borderTopWidth: first ? 0 : 1, borderColor: THEME.ground2, paddingVertical: 12 }}>
      <CourseTile name={c.name} color={c.color} size={40} />
      <View style={{ flex: 1 }}>
        <T w="600">{c.subject}</T>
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
const s = StyleSheet.create({
  field: { backgroundColor: THEME.green, paddingLeft: GUTTER, paddingRight: SIDE, paddingTop: 12, paddingBottom: 20, gap: 20 },
});
