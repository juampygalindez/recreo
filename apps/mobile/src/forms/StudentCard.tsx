import type { C, NoteKind, S } from '@recreo/core';
import {
  groupName,
  absences,
  addNote,
  addStudents,
  assessments,
  casualName,
  category,
  clean,
  closed,
  courses,
  currentTerm,
  deleteNote,
  deleteStudent,
  editNote,
  EVENTS,
  everyone,
  fmt,
  fmt1,
  fullName,
  justified,
  leaveCourse,
  logEvent,
  markValue,
  NOTE_KINDS,
  notesOf,
  plural,
  rawMark,
  readMark,
  rejoin,
  saveStudent,
  schoolOf,
  shortDate,
  studentState,
  tally,
  trajectory,
  typeName,
  workTally,
} from '@recreo/core';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, View, type TextInputInstance } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { useApp, useDb } from '../lib/app.tsx';
import { PlanSection } from './PlanSection.tsx';
import { StudentContents } from './StudentContents.tsx';
import { Timeline } from './Timeline.tsx';
import {
  Bad,
  Btn,
  Confirm,
  Field,
  FONT,
  H2,
  IconBtn,
  Input,
  Labeled,
  Link,
  Row,
  Segmented,
  Select,
  Small,
  T,
  Tag,
  Title,
  Tools,
} from '../ui/kit.tsx';
import { KIND, KindMark } from '../ui/kinds.tsx';
import { Face } from '../ui/Maps.tsx';
import { Press } from '../ui/motion.tsx';
import { Tally } from '../ui/recess.tsx';
import { THEME } from '../ui/theme.ts';

/** `own` is assessed by their own goals: no pass mark, no line, no red. */
function Trend({ course: c, student: s, own }: { course: C; student: S; own: boolean }) {
  const db = useDb(),
    school = schoolOf(db, c),
    all = trajectory(db, c, s);
  const ink = THEME.green,
    pts = all.slice(-5),
    w = 340,
    h = 150,
    // Only the part of the scale that is used, with the passing line always in it
    low = Math.max(school.min, Math.floor(Math.min(own ? school.max : school.pass, ...pts.map(p => p.n))) - 1),
    span = school.max - low || 1,
    // Each mark over its name, which is written below
    X = (i: number) => ((i + 0.5) * w) / pts.length,
    Y = (n: number) => 26 + ((school.max - Math.max(low, Math.min(school.max, n))) / span) * 98;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Evolución: ${pts.map(p => `${p.t} ${fmt(p.n)}`).join(', ')}`}>
      <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`}>
        {!own && <Line x1={0} x2={w} y1={Y(school.pass)} y2={Y(school.pass)} stroke={THEME.ink2} strokeWidth={1} strokeDasharray="4 5" />}
        <Path d={`M${pts.map((p, i) => `${X(i)} ${Y(p.n)}`).join('L')}`} stroke={ink} strokeWidth={2} fill="none" />
        {pts.map((p, i) => (
          <Circle key={`c${i}`} cx={X(i)} cy={Y(p.n)} r={5.5} fill={!own && p.n < school.pass ? THEME.red : ink} />
        ))}
        {pts.map((p, i) => (
          <SvgText
            key={`n${i}`}
            x={X(i)}
            // Under the mark when the line comes down to it
            y={Y(p.n) + (p.n < (pts[i - 1]?.n ?? 0) && p.n <= (pts[i + 1]?.n ?? p.n) ? 21 : -11)}
            fontSize={14}
            fontFamily={FONT}
            fontWeight="700"
            fill={THEME.ink}
            textAnchor="middle"
          >
            {fmt(p.n)}
          </SvgText>
        ))}
      </Svg>
      <View style={{ flexDirection: 'row' }}>
        {pts.map((p, i) => (
          <T
            key={i}
            narrow
            size={14}
            center
            color={THEME.ink2}
            numberOfLines={p.t.includes(' ') ? 2 : 1}
            maxFontSizeMultiplier={1.05}
            style={{ flex: 1 }}
          >
            {p.t}
          </T>
        ))}
      </View>
    </View>
  );
}
const FLAG = {
  risk: ['bad', 'En riesgo'],
  watch: ['warn', 'Para mirar'],
  ok: ['good', 'Va bien'],
  new: ['plain', 'Sin notas todavía'],
} as const;
const TREND = { up: 'Viene subiendo', down: 'Viene bajando', flat: 'Se mantiene' } as const;
export function StudentCard({ student, course }: { student: string; course: string }) {
  const db = useDb(),
    { now, act, show, close, toast } = useApp(),
    [text, setText] = useState(''),
    [edit, setEdit] = useState<{ id: string; text: string } | null>(null),
    [all, setAll] = useState(false),
    [part, setPart] = useState<'resumen' | 'contenidos' | 'historia'>('resumen'),
    s = db.get('student', student),
    c = db.get('course', course);
  if (!s || !c) return null;
  const notes = notesOf(db, s.id),
    school = schoolOf(db, c),
    x = studentState(db, c, s, now),
    term = currentTerm(db, c, now),
    done = closed(db, c.id, term),
    count = tally(db, s.id, school.terms[term]!.from),
    // Without comparing, and without a hole in the card that would say why
    [mood, flag] =
      !x.own || x.average == null ? FLAG[x.own ? 'new' : x.flag] : (['plain', x.trend ? TREND[x.trend] : 'Con notas'] as const),
    due = new Set([...x.missing, ...x.absentAt].map(a => a.id)),
    works = assessments(db, c.id, term),
    away = absences(db, s),
    excused = justified(db, s),
    extra = [
      s.pending.length && `Materias pendientes: ${s.pending.join(', ')}`,
      away && `${plural(away, 'falta', 'faltas')}${excused ? `, ${plural(excused, 'justificada', 'justificadas')}` : ''}`,
    ].filter(Boolean),
    daily = workTally(db, c.id, s.id, school.terms[term]!.from),
    signs = Object.entries(daily.by)
      .flatMap(([id, n]) => {
        const k = category(db, id);
        return k ? [{ ...k, times: n }] : [];
      })
      .sort((a, b) => a.n - b.n),
    // The reason, unless it only says the average again
    why = x.why.startsWith('Promedio') || x.average == null ? '' : x.why,
    add = () => {
      if (!text.trim()) return;
      addNote(db, s.id, text.trim(), now);
      setText('');
    },
    log = (kind: NoteKind) => {
      logEvent(db, [s.id], kind, now);
      void (kind === 'conduct'
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
      toast(`${casualName(s)}: ${EVENTS[kind].text}`, true);
    },
    save = () => {
      if (edit) editNote(db, edit.id, edit.text);
      setEdit(null);
    };
  return (
    <>
      <Row style={{ alignItems: 'flex-start', gap: 16 }}>
        <Face id={s.id} size={72} />
        <View style={{ flex: 1 }}>
          <Title>{casualName(s)}</Title>
          <Small>
            {groupName(c)}, {c.subject}
          </Small>
        </View>
      </Row>
      <Segmented
        label="Partes de la ficha"
        value={part}
        options={
          [
            ['resumen', 'Resumen'],
            ['contenidos', 'Contenidos'],
            ['historia', 'Historia'],
          ] as const
        }
        onPick={v => setPart(v)}
      />
      {part === 'contenidos' && <StudentContents course={c} student={s} />}
      {part === 'historia' && <Timeline student={s} />}
      {part === 'resumen' && (
        <>
          <View style={{ gap: 4 }}>
            <Row style={{ gap: 16 }}>
              <T wide size={56} maxFontSizeMultiplier={1.2} accessibilityLabel={`Promedio ${fmt1(x.average) || 'sin notas'}`}>
                {fmt1(x.average) || '–'}
              </T>
              <View style={{ flex: 1, gap: 4 }}>
                <Small>Promedio</Small>
                <Tag mood={mood} text={flag} />
              </View>
            </Row>
            {why ? <T>{why}.</T> : !x.own && !!x.trend && <T>{TREND[x.trend]}.</T>}
            {!!extra.length && <Small>{extra.join('. ')}.</Small>}
          </View>
          <View style={{ gap: 8 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <H2>Anotar</H2>
              {NOTE_KINDS.some(k => count[k]) && <Small>{school.terms[term]!.name}</Small>}
            </Row>
            <View style={{ flexDirection: 'row', marginHorizontal: -6 }}>
              {NOTE_KINDS.map(k => (
                <Kind key={k} kind={k} n={count[k]} onPress={() => log(k)} />
              ))}
            </View>
          </View>
          <View style={{ gap: 4 }}>
            <H2>Trabajo en clase</H2>
            {signs.length ? (
              <T
                size={20}
                w="700"
                accessibilityLabel={`Trabajo en clase del ${school.terms[term]!.name}: ${signs.map(k => `${k.times} ${k.name}`).join(', ')}`}
              >
                {signs.map(k => `${k.times} ${k.mark}`).join(', ')}
              </T>
            ) : (
              <T color={THEME.ink2}>Sin marcas en este período. Se cargan desde la clase del día.</T>
            )}
            {!!daily.points && (
              <Small>{daily.points === 1 ? 'Suma 1 punto' : `Suman ${fmt(daily.points)} puntos`} por tus equivalencias.</Small>
            )}
          </View>
          <H2>Notas del período</H2>
          {!works.length && <T color={THEME.ink2}>Todavía no hay evaluaciones en este período.</T>}
          {!!works.length && (
            <View>
              {works.map((a, i) => {
                const v = rawMark(db, a.id, s.id),
                  n = markValue(db, c, a.id, s.id),
                  wrong = readMark(db, c, a.id, s.id).kind === 'error',
                  low = !x.own && (wrong || (n != null && n < school.pass));
                return (
                  <Pressable
                    key={a.id}
                    disabled={!!done}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !!done }}
                    accessibilityLabel={`${a.name}: ${v || 'sin nota'}. Cambiar`}
                    onPress={() => {
                      close();
                      act({ do: 'mark', course: c.id, of: a.id, student: s.id });
                    }}
                    style={({ pressed }) => [
                      {
                        minHeight: 52,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        borderTopWidth: i ? 1 : 0,
                        borderColor: THEME.ground2,
                      },
                      pressed && { opacity: 0.6 },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <T w="600">{a.name}</T>
                      <Small>
                        {typeName(a)}, {shortDate(a.date)}
                        {wrong && '. Nota fuera de la escala'}
                      </Small>
                    </View>
                    {v ? (
                      <T size={20} wide color={low ? THEME.red : THEME.ink}>
                        {v}
                      </T>
                    ) : (
                      <View>
                        <Tag mood={due.has(a.id) ? 'warn' : 'plain'} text={due.has(a.id) ? 'Falta la nota' : 'Sin nota'} />
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          )}
          {trajectory(db, c, s).length > 1 && (
            <View style={{ gap: 8 }}>
              <Trend course={c} student={s} own={x.own} />
              <Small>{x.own ? 'Evolución.' : `Evolución. La línea punteada marca el ${fmt(school.pass)}, con el que aprueba.`}</Small>
            </View>
          )}
          <H2>Observaciones</H2>
          {!!notes.length && (
            <View>
              {(all ? notes : notes.slice(0, 4)).map((n, i) => (
                <Row
                  key={n.id}
                  style={{ borderTopWidth: i ? 1 : 0, borderColor: THEME.ground2, paddingVertical: 8, alignItems: 'flex-start' }}
                >
                  <View style={{ paddingTop: 4 }}>
                    <KindMark kind={n.kind} size={30} />
                  </View>
                  {edit?.id === n.id ? (
                    <View style={{ flex: 1, gap: 8 }}>
                      <Input
                        autoFocus
                        value={edit.text}
                        onChangeText={t => setEdit({ id: n.id, text: t })}
                        onSubmitEditing={save}
                        maxLength={600}
                        returnKeyType="done"
                        autoCapitalize="sentences"
                        accessibilityLabel={`Observación del ${shortDate(n.date)}`}
                      />
                      <Row style={{ gap: 16 }}>
                        <Link text="Guardar" onPress={save} />
                        <Link text="Cancelar" onPress={() => setEdit(null)} />
                      </Row>
                    </View>
                  ) : (
                    <>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${shortDate(n.date)}: ${n.kind ? `${EVENTS[n.kind].name}. ` : ''}${n.text}. Editar`}
                        onPress={() => setEdit({ id: n.id, text: n.text })}
                        style={({ pressed }) => [{ flex: 1, minHeight: 44 }, pressed && { opacity: 0.6 }]}
                      >
                        <Small>{shortDate(n.date)}</Small>
                        <T>{n.text}</T>
                      </Pressable>
                      <IconBtn
                        icon="close"
                        label={`Borrar la observación del ${shortDate(n.date)}`}
                        color={THEME.ink2}
                        onPress={() => {
                          deleteNote(db, n.id);
                          toast('Observación borrada.', true);
                        }}
                      />
                    </>
                  )}
                </Row>
              ))}
            </View>
          )}
          {notes.length > 4 && (
            <Link text={all ? 'Ver menos' : 'Ver más'} accessibilityState={{ expanded: all }} onPress={() => setAll(!all)} />
          )}
          <Row style={{ gap: 4 }}>
            <Input
              style={{ flex: 1 }}
              value={text}
              onChangeText={setText}
              maxLength={600}
              placeholder={`Anotá algo sobre ${s.first || s.last}`}
              accessibilityLabel="Nueva observación"
              onSubmitEditing={add}
              returnKeyType="done"
              autoCapitalize="sentences"
            />
            {text.trim() ? (
              <Btn text="Guardar" onPress={add} />
            ) : (
              <IconBtn icon="mic" label="Dictar una observación" color={THEME.green} onPress={() => act({ do: 'voice', course: c.id })} />
            )}
          </Row>
          <PlanSection course={c} student={s} />
          <Tools style={{ columnGap: 24, borderTopWidth: 1, borderColor: THEME.ground2, paddingTop: 8 }}>
            <Link
              text="Redactar su informe"
              onPress={() => {
                close();
                router.navigate({ pathname: '/informes', params: { curso: c.id, estudiante: s.id } });
              }}
            />
            <Link text="Editar datos" onPress={() => show(<StudentForm student={s.id} course={c.id} />)} />
          </Tools>
        </>
      )}
    </>
  );
}
/** One kind of event: a touch notes it, and one more stick is drawn in the count of the term. */
function Kind({ kind: k, n, onPress }: { kind: NoteKind; n: number; onPress(): void }) {
  return (
    <Press
      accessibilityLabel={`Anotar ${EVENTS[k].name.toLowerCase()}${n ? `. ${n} en el período` : ''}`}
      onPress={onPress}
      give={0.92}
      style={{ flex: 1, minHeight: 88, alignItems: 'center', gap: 4, paddingVertical: 8, paddingHorizontal: 3, borderRadius: 14 }}
      down={{ backgroundColor: THEME.ground }}
    >
      <KindMark kind={k} size={40} />
      <T
        narrow
        size={14}
        center
        numberOfLines={KIND[k].short.includes(' ') ? 2 : 1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        maxFontSizeMultiplier={1.1}
        style={{ flexGrow: 1 }}
      >
        {KIND[k].short}
      </T>
      <View style={{ minHeight: 20 }}>
        {n > 10 ? (
          <T w="700" maxFontSizeMultiplier={1.15}>
            {n}
          </T>
        ) : (
          <Tally n={n} size={16} color={KIND[k].fg} />
        )}
      </View>
    </Press>
  );
}
export function StudentForm({ student, course }: { student: string | null; course: string }) {
  const { db, now, close, toast } = useApp(),
    c = db.get('course', course)!,
    s = student ? db.get('student', student) : undefined,
    groups = [...new Map(courses(db).map(x => [x.group, x])).values()],
    lastRef = useRef<TextInputInstance>(null);
  const [error, setError] = useState(''),
    [f, set] = useState({
      last: s?.last ?? '',
      first: s?.first ?? '',
      absences: String(s?.absences ?? 0),
      pending: s?.pending.join(', ') ?? '',
      group: s?.group ?? c.group,
    }),
    edit = (d: Partial<typeof f>) => set(o => ({ ...o, ...d }));
  const save = (more: boolean) => {
    if (!clean(f.last)) return setError('Escribí el apellido.');
    const name = { last: f.last, first: f.first };
    if (!s) {
      if (!addStudents(db, c.group, [name])) return setError('Ya hay alguien con ese nombre en el curso.');
      setError('');
      toast(`${casualName(name)} quedó en ${groupName(c)}.`, true);
      if (more) {
        edit({ last: '', first: '' });
        lastRef.current?.focus();
      } else close();
      return;
    }
    saveStudent(db, s.id, { ...name, absences: Number(f.absences) || 0, pending: f.pending.split(','), group: f.group });
    close();
    toast(
      f.group !== s.group
        ? `${s.first || s.last} pasó a ${groupName(groups.find(x => x.group === f.group)!)}. Las notas que tenía quedan en ${groupName(c)}.`
        : 'Datos guardados.',
      true,
    );
  };
  return (
    <>
      <Title>{s ? 'Editar estudiante' : `Nuevo estudiante de ${groupName(c)}`}</Title>
      <Field
        ref={lastRef}
        label="Apellido"
        value={f.last}
        onChangeText={last => edit({ last })}
        maxLength={50}
        autoFocus={!s}
        autoCapitalize="words"
      />
      <Field label="Nombre" value={f.first} onChangeText={first => edit({ first })} maxLength={50} autoCapitalize="words" />
      {s && (
        <>
          <Field
            label="Faltas antes de usar Recreo"
            value={f.absences}
            onChangeText={a => edit({ absences: a.replace(/\D/g, '') })}
            keyboardType="number-pad"
            maxLength={3}
          />
          <Field label="Materias que debe, separadas por coma" value={f.pending} onChangeText={pending => edit({ pending })} />
          <Labeled label="Curso">
            <Select
              label="Curso"
              value={f.group}
              options={groups.map(x => [x.group, `${groupName(x)}, ${schoolOf(db, x).name}`] as const)}
              onPick={group => edit({ group })}
            />
          </Labeled>
        </>
      )}
      {!!error && <Bad>{error}</Bad>}
      <Tools>
        <Btn kind="pri" text={s ? 'Guardar cambios' : 'Guardar'} onPress={() => save(false)} style={{ flexGrow: 1 }} />
        {s ? (
          <Btn
            kind="danger-line"
            text="Dar de baja"
            onPress={() => {
              leaveCourse(db, s.id, now);
              close();
              toast(`${casualName(s)} ya no aparece en el curso. Sus notas se conservan.`, true);
            }}
          />
        ) : (
          <Btn text="Guardar y agregar otro" onPress={() => save(true)} style={{ flexGrow: 1 }} />
        )}
      </Tools>
    </>
  );
}
export function LeftList({ course: c }: { course: C }) {
  const db = useDb(),
    { show, toast } = useApp(),
    [open, set] = useState(false),
    L = everyone(db, c.group).filter(s => s.left);
  if (!L.length) return null;
  return (
    <View>
      <Link
        text={`${L.length} ${L.length === 1 ? 'estudiante dado de baja' : 'estudiantes dados de baja'}`}
        accessibilityState={{ expanded: open }}
        onPress={() => set(!open)}
      />
      {open &&
        L.map(s => (
          <View key={s.id} style={{ borderTopWidth: 1, borderColor: THEME.ground2, paddingTop: 8 }}>
            <T w="600">{fullName(s)}</T>
            <Small>desde el {shortDate(s.left)}</Small>
            <Row style={{ gap: 24 }}>
              <Link
                text="Reincorporar"
                accessibilityLabel={`Reincorporar a ${casualName(s)}`}
                onPress={() => {
                  rejoin(db, s.id);
                  toast('Volvió al curso.', true);
                }}
              />
              <Link
                text="Eliminar"
                accessibilityLabel={`Eliminar a ${casualName(s)}`}
                onPress={() =>
                  show(
                    <Confirm
                      title={`¿Eliminar a ${casualName(s)}?`}
                      text="Se borran sus notas y observaciones. Podés deshacerlo enseguida."
                      button="Eliminar"
                      onYes={() => {
                        deleteStudent(db, s.id);
                        toast('Estudiante eliminado.', true);
                      }}
                    />,
                  )
                }
              />
            </Row>
          </View>
        ))}
    </View>
  );
}
