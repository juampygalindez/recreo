import type { C, Name, Plan, Review, RosterFile } from '@recreo/core';
import {
  groupName,
  addStudents,
  clean,
  courseName,
  courses,
  norm,
  planImport,
  plural,
  readRoster,
  reviewNames,
  runImport,
  students,
} from '@recreo/core';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import { pickPhoto, pickSheet, template } from '../lib/files.ts';
import { api } from '../lib/session.ts';
import { RADIUS, Btn, FirstStep, H2, Icon, IconBtn, Input, Labeled, Link, Row, Small, Tag, T, Title, Tools, Warn } from '../ui/kit.tsx';
import { ClassMap } from '../ui/Maps.tsx';
import { THEME } from '../ui/theme.ts';

const FILE_ERROR = 'No pudimos leer ese archivo. Probá guardarlo como .xlsx o .csv.';
const Way = ({
  icon,
  title,
  text,
  onPress,
  busy,
  top,
}: {
  icon: 'upload' | 'camera';
  title: string;
  text: string;
  onPress(): void;
  busy?: boolean;
  /** Draws the hairline that parts it from the one above. */
  top?: boolean;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={`${title}. ${text}`}
    disabled={!!busy}
    onPress={onPress}
    style={({ pressed }) => ({
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
      minHeight: 64,
      padding: 16,
      borderTopWidth: top ? 1 : 0,
      borderColor: THEME.ground2,
      backgroundColor: pressed ? THEME.ground2 : THEME.ground,
    })}
  >
    {busy ? <ActivityIndicator color={THEME.green} /> : <Icon name={icon} size={26} color={THEME.green} />}
    <View style={{ flex: 1 }}>
      <T w="700">{title}</T>
      <Small>{text}</Small>
    </View>
  </Pressable>
);
/** One ruled block for the ways in, or for what was found. */
const Ruled = ({ children }: { children: ReactNode }) => (
  <View style={{ borderRadius: RADIUS, overflow: 'hidden', backgroundColor: THEME.ground }}>{children}</View>
);
const Template = ({ all = false }: { all?: boolean }) => {
  const { toast } = useApp();
  return (
    <Link
      text="Guardar o mandar la plantilla"
      onPress={() => void template(all).catch(() => toast('No se pudo armar la plantilla. Probá de nuevo.'))}
    />
  );
};
type Step =
  | { at: 'start' }
  | { at: 'reading'; photo: string | null }
  | { at: 'review'; list: Review[]; known: number; photo: string | null }
  | { at: 'plan'; plan: Plan[] };
/** Loads the students of a course from a sheet, a photo or pasted text. Nothing is saved before the teacher has looked at it. */
export function RosterForm({ course }: { course: string }) {
  const { db, show, close, toast, photos } = useApp(),
    c = db.get('course', course)!,
    [step, setStep] = useState<Step>({ at: 'start' }),
    [error, setError] = useState(''),
    [text, setText] = useState('');
  const fail = (m: string) => {
    setStep({ at: 'start' });
    setError(m);
  };
  const review = (names: Name[], photo: string | null = null) => {
    const r = reviewNames(db, c.group, names);
    if (!r.list.length)
      return fail(
        r.known
          ? `Todos esos estudiantes ya están en ${groupName(c)}.`
          : 'No encontramos nombres ahí. Probá con otro archivo, o pegá la lista.',
      );
    setError('');
    setStep({ at: 'review', ...r, photo });
  };
  const got = (r: RosterFile) => (r.all ? setStep({ at: 'plan', plan: planImport(r.rows) }) : review(r.rows));
  const sheet = async () => {
    try {
      const f = await pickSheet();
      if (f) got(readRoster(f.rows));
    } catch {
      fail(FILE_ERROR);
    }
  };
  const picture = async (from: 'camera' | 'gallery') => {
    try {
      const p = await pickPhoto(from);
      if (!p) return;
      setStep({ at: 'reading', photo: p.uri });
      review(await api.readPhoto(p.bytes, 'image/jpeg'), p.uri);
    } catch (e) {
      fail(
        e instanceof Error && e.message === 'camera'
          ? 'Recreo no tiene permiso para usar la cámara. Podés dárselo en los ajustes del teléfono, o elegir una foto ya sacada.'
          : e instanceof Error && e.message.length > 12
            ? e.message
            : 'No pudimos abrir esa foto. Probá con otra.',
      );
    }
  };
  if (step.at === 'plan') return <PlanReview plan={step.plan} />;
  if (step.at === 'reading')
    return (
      <>
        <Title>Leyendo la foto…</Title>
        <T>Buscamos los nombres. Puede tardar unos segundos.</T>
        {step.photo && (
          <Image
            source={{ uri: step.photo }}
            accessibilityLabel="La foto que elegiste"
            resizeMode="contain"
            style={{ height: 260, borderRadius: 10, backgroundColor: THEME.ground }}
          />
        )}
        <ActivityIndicator size="large" color={THEME.green} />
      </>
    );
  if (step.at === 'review')
    return (
      <ReviewList
        course={c}
        step={step}
        onBack={() => setStep({ at: 'start' })}
        onSave={L => {
          const n = addStudents(db, c.group, L);
          if (!n) return close();
          show(<Welcome course={course} />);
          toast(`${plural(n, 'estudiante guardado', 'estudiantes guardados')}.`, true);
        }}
      />
    );
  return (
    <>
      <Title>{`Estudiantes de ${groupName(c)}`}</Title>
      {!!error && <Warn>{error}</Warn>}
      <Ruled>
        {photos && (
          <>
            <Way
              icon="camera"
              title="Sacar una foto a la lista"
              text="Del registro, del parte o de la pantalla"
              onPress={() => void picture('camera')}
            />
            <Way top icon="upload" title="Elegir una foto" text="De tu galería o de WhatsApp" onPress={() => void picture('gallery')} />
          </>
        )}
        <Way
          top={photos}
          icon="upload"
          title="Excel o plantilla"
          text="Como la tengas, reconocemos los nombres"
          onPress={() => void sheet()}
        />
      </Ruled>
      <Labeled label="O pegá la lista, un nombre por renglón">
        <Input
          multiline
          value={text}
          onChangeText={setText}
          accessibilityLabel="Lista de estudiantes"
          autoCapitalize="words"
          placeholder={'Acosta, Lucía\nBenítez, Ana\nCabrera, Tomás'}
          style={{ minHeight: 128, maxHeight: 220, textAlignVertical: 'top' }}
        />
      </Labeled>
      <Btn kind="pri" big text="Revisar lista" onPress={() => got(readRoster(text))} />
      <Template />
    </>
  );
}
function ReviewList({
  course: c,
  step,
  onBack,
  onSave,
}: {
  course: C;
  step: Extract<Step, { at: 'review' }>;
  onBack(): void;
  onSave(L: Name[]): void;
}) {
  const [list, setList] = useState(() => step.list.map((r, i) => ({ last: r.last, first: r.first, key: i }))),
    [next, setNext] = useState(step.list.length),
    seen = new Set<string>();
  const odd = list.map(r => {
      const k = norm(`${r.last}, ${r.first}`),
        again = seen.has(k);
      seen.add(k);
      return again || !r.first.trim() || !r.last.trim();
    }),
    n = odd.filter(Boolean).length,
    real = list.filter(r => clean(r.last) || clean(r.first));
  const edit = (key: number, d: Partial<Name>) => setList(L => L.map(r => (r.key === key ? { ...r, ...d } : r)));
  return (
    <>
      <Title>{`Encontramos ${plural(real.length, 'estudiante', 'estudiantes')}`}</Title>
      <T>
        Tocá un nombre para corregirlo.{step.known > 0 && ` ${plural(step.known, 'ya estaba y se saltea', 'ya estaban y se saltean')}.`}
      </T>
      {n > 0 && <Warn>{plural(n, 'renglón para revisar, marcado en amarillo', 'renglones para revisar, marcados en amarillo')}.</Warn>}
      {step.photo && (
        <Image
          source={{ uri: step.photo }}
          accessibilityLabel="La foto de la lista"
          resizeMode="contain"
          style={{ height: 220, borderRadius: 10, backgroundColor: THEME.ground }}
        />
      )}
      <Row>
        <T w="600" style={{ flex: 1 }}>
          Apellido
        </T>
        <T w="600" style={{ flex: 1 }}>
          Nombre
        </T>
        <Link text="Invertir" onPress={() => setList(list.map(r => ({ ...r, last: r.first, first: r.last })))} />
      </Row>
      <View style={{ gap: 8 }}>
        {list.map((r, i) => {
          const face = {
            flex: 1,
            minWidth: 0,
            minHeight: 46,
            paddingHorizontal: 8,
            ...(odd[i] ? { backgroundColor: THEME.greenSoft } : {}),
          };
          return (
            <View key={r.key} style={{ gap: 4 }}>
              <Row style={{ gap: 8 }}>
                <Input
                  style={face}
                  value={r.last}
                  maxLength={50}
                  autoCapitalize="words"
                  accessibilityLabel={`Apellido ${i + 1}`}
                  onChangeText={last => edit(r.key, { last })}
                />
                <Input
                  style={face}
                  value={r.first}
                  maxLength={50}
                  autoCapitalize="words"
                  accessibilityLabel={`Nombre ${i + 1}`}
                  placeholder="Falta"
                  onChangeText={first => edit(r.key, { first })}
                />
                <IconBtn
                  icon="close"
                  label={`Quitar a ${r.last || 'este renglón'}`}
                  onPress={() => setList(list.filter(x => x.key !== r.key))}
                />
              </Row>
              {odd[i] && <Tag mood="warn" icon="alert" text={r.first.trim() && r.last.trim() ? 'Repetido' : 'Falta un dato'} />}
            </View>
          );
        })}
      </View>
      <Link
        text="Agregar un renglón"
        onPress={() => {
          setList([...list, { last: '', first: '', key: next }]);
          setNext(next + 1);
        }}
      />
      <Btn kind="pri" big text={`Guardar en ${groupName(c)}`} disabled={!real.length} onPress={() => onSave(real)} />
      <Link text="Volver" onPress={onBack} />
    </>
  );
}
/** The course right after loading its list: there are its people. */
function Welcome({ course }: { course: string }) {
  const db = useDb(),
    { close, act, now } = useApp(),
    c = db.get('course', course);
  if (!c) return null;
  const next = courses(db).find(x => !students(db, x).length),
    twins = db.by('course', 'group', c.group).length > 1;
  return (
    <>
      <Title>{`${groupName(c)} ya tiene a su gente`}</Title>
      <T>
        {plural(students(db, c).length, 'estudiante', 'estudiantes')}.{' '}
        {twins ? 'La lista sirve para todas tus materias en este curso.' : 'Desde acá tomás lista y cargás notas.'}
      </T>
      <ClassMap course={c} date={now.today} show="roll" still height={400} onPick={() => {}} />
      <Tools>
        {next && (
          <Btn
            kind="pri"
            text={`Cargar ${courseName(next)}`}
            onPress={() => act({ do: 'roster', course: next.id })}
            style={{ flexGrow: 1 }}
          />
        )}
        <Btn kind={next ? 'plain' : 'pri'} text="Listo" onPress={close} style={{ flexGrow: 1 }} />
      </Tools>
    </>
  );
}
export function NoStudents({ course: c }: { course: C }) {
  const { act } = useApp();
  return (
    <FirstStep
      title={`${groupName(c)} todavía no tiene estudiantes`}
      text="Cargá la lista una sola vez y sirve para la asistencia, las notas y los informes."
    >
      <Btn kind="pri" icon="upload" text="Cargar la lista" onPress={() => act({ do: 'roster', course: c.id })} />
    </FirstStep>
  );
}
/** Schools, courses and students in one file. */
export function FullImport() {
  const [plan, setPlan] = useState<Plan[] | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  if (plan) return <PlanReview plan={plan} />;
  const read = async () => {
    setBusy(true);
    setError('');
    try {
      const f = await pickSheet();
      if (f) {
        const r = readRoster(f.rows);
        if (r.all) setPlan(planImport(r.rows));
        else setError('Faltan las columnas Escuela y Curso. Mirá la plantilla para ver cómo va.');
      }
    } catch {
      setError(FILE_ERROR);
    }
    setBusy(false);
  };
  return (
    <>
      <Title>Cargar todo por Excel</Title>
      <T>Una fila por estudiante, con estas columnas: Escuela, Curso, Materia, Apellido, Nombre. Creamos lo que falte.</T>
      {!!error && <Warn>{error}</Warn>}
      <Way
        icon="upload"
        title={busy ? 'Leyendo…' : 'Elegir el Excel'}
        text="También sirve un .csv"
        busy={busy}
        onPress={() => void read()}
      />
      <Template all />
    </>
  );
}
function PlanReview({ plan }: { plan: Plan[] }) {
  const { db, now, close, toast } = useApp(),
    nc = plan.reduce((n, p) => n + p.courses.length, 0),
    ns = plan.reduce((n, p) => n + p.courses.reduce((m, c) => m + c.students.length, 0), 0);
  return (
    <>
      <Title>{`Encontramos ${plural(plan.length, 'escuela', 'escuelas')}, ${plural(nc, 'curso', 'cursos')} y ${plural(ns, 'estudiante', 'estudiantes')}`}</Title>
      {plan.map(p => (
        <View key={p.name} style={{ gap: 8 }}>
          <H2>{p.name}</H2>
          <Ruled>
            {p.courses.map((c, i) => (
              <Row
                key={c.name + c.subject}
                style={{ justifyContent: 'space-between', borderTopWidth: i ? 1 : 0, borderColor: THEME.ground2, padding: 16 }}
              >
                <T style={{ flex: 1 }}>
                  {groupName(c)} {c.subject}
                </T>
                <T wide>{c.students.length}</T>
              </Row>
            ))}
          </Ruled>
        </View>
      ))}
      <Small>Nada se guarda hasta que toques «Cargar todo».</Small>
      <Btn
        kind="pri"
        big
        text="Cargar todo"
        onPress={() => {
          const n = runImport(db, plan, now);
          close();
          toast(`Listo: ${plural(n, 'estudiante cargado', 'estudiantes cargados')}.`, true);
        }}
      />
      <Link text="Cancelar" onPress={close} />
    </>
  );
}
