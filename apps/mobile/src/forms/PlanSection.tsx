import type { C, Goal, PlanNoteKind, Ppi, S } from '@recreo/core';
import {
  addPlanNote,
  contents,
  courseName,
  deletePlan,
  deletePlanNote,
  endPlan,
  linkedContents,
  MOST,
  newGoal,
  PLAN_NOTE_KINDS,
  planNotes,
  REACHED_WORDS,
  savePlan,
  setGoalDone,
  shortDate,
  toggled,
} from '@recreo/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { contentsUrl, useApp, useDb } from '../lib/app.tsx';
import { isOpen, unlock, useUnlocked } from '../lib/lock.ts';
import { Btn, Confirm, H2, IconBtn, Input, Labeled, Link, Row, Segmented, Select, Small, T, Tools } from '../ui/kit.tsx';
import { THEME } from '../ui/theme.ts';
import { Check } from './ContentForm.tsx';

const NOTE_WORDS: Record<PlanNoteKind, string> = { advance: 'Avance', difficulty: 'Dificultad', note: 'Nota' };
const LINE = { borderTopWidth: 1, borderColor: THEME.rule, paddingTop: 8 } as const;

/** The contents a goal or the priorities point to, with where the student is. Those of another course say which. */
function Linked({ ids, course, student }: { ids: string[]; course: string; student: string }) {
  const db = useDb();
  return linkedContents(db, ids, student).map(({ content: x, p }) => {
    const other = x.course !== course && db.get('course', x.course);
    return (
      <Small key={x.id}>
        {x.name}
        {other ? ` (${courseName(other)})` : ''}: {p ? REACHED_WORDS[p.state] : 'Sin registrar'}
        {p && p.state !== 'done' && p.text ? `. Falta: ${p.text}` : ''}
      </Small>
    );
  });
}
/** Ticks the contents of this course. Ids of other courses, or gone, stay as they were. */
function PickContents({ course: c, ids, onChange }: { course: C; ids: string[]; onChange(ids: string[]): void }) {
  const db = useDb(),
    { close } = useApp(),
    L = contents(db, c.id);
  if (!L.length)
    return (
      <View>
        <Small>Este curso no tiene contenidos para elegir.</Small>
        <Link
          text="Agregar contenidos"
          onPress={() => {
            close();
            router.navigate(contentsUrl(c.id));
          }}
        />
      </View>
    );
  return (
    <View>
      {L.map(x => (
        <Check key={x.id} text={x.name} on={ids.includes(x.id)} onPress={() => onChange(toggled(ids, x.id))} />
      ))}
    </View>
  );
}
function GoalEditor({
  course,
  goal,
  onSave,
  onDrop,
  onCancel,
}: {
  course: C;
  goal: Goal;
  onSave(g: Goal): void;
  onDrop?: (() => void) | undefined;
  onCancel(): void;
}) {
  const [g, set] = useState(goal);
  return (
    <View style={[LINE, { gap: 8 }]}>
      <Input
        multiline
        autoFocus={!goal.text}
        value={g.text}
        onChangeText={text => set({ ...g, text })}
        maxLength={400}
        autoCapitalize="sentences"
        placeholder="Qué se espera que logre"
        accessibilityLabel="Objetivo"
      />
      <Small>Contenidos relacionados</Small>
      <PickContents course={course} ids={g.contents} onChange={ids => set({ ...g, contents: ids })} />
      <Tools>
        <Btn text="Guardar objetivo" disabled={!g.text.trim()} onPress={() => onSave(g)} style={{ flexGrow: 1 }} />
        <Link text="Cancelar" onPress={onCancel} />
        {onDrop && <Link text="Quitar" accessibilityLabel="Quitar el objetivo" onPress={onDrop} />}
      </Tools>
    </View>
  );
}
function Notes({ plan: p, student }: { plan: Ppi; student: string }) {
  const db = useDb(),
    { now, toast } = useApp(),
    [kind, setKind] = useState<PlanNoteKind>('advance'),
    [goal, setGoal] = useState(''),
    [text, setText] = useState(''),
    [all, setAll] = useState(false),
    L = planNotes(db, student),
    add = () => {
      if (!addPlanNote(db, student, kind, text, now, p.goals.some(g => g.id === goal) ? goal : undefined)) return;
      setText('');
      toast('Anotado.', true);
    };
  return (
    <View style={{ gap: 8 }}>
      <T w="700" accessibilityRole="header">
        Avances y dificultades
      </T>
      <Segmented label="Qué anotás" value={kind} options={PLAN_NOTE_KINDS.map(k => [k, NOTE_WORDS[k]] as const)} onPick={k => setKind(k)} />
      {!!p.goals.length && (
        <Select
          label="Sobre qué objetivo"
          value={goal}
          options={[['', 'Sin objetivo en particular'] as const, ...p.goals.map(g => [g.id, g.text] as const)]}
          onPick={g => setGoal(g)}
        />
      )}
      <Input
        multiline
        value={text}
        onChangeText={setText}
        maxLength={1200}
        autoCapitalize="sentences"
        placeholder="Qué pasó en clase"
        accessibilityLabel={`${NOTE_WORDS[kind]} nueva`}
      />
      {!!text.trim() && <Btn text="Guardar" onPress={add} />}
      {(all ? L : L.slice(0, 4)).map(n => {
        const about = p.goals.find(g => g.id === n.goal);
        return (
          <Row key={n.id} style={[LINE, { alignItems: 'flex-start' }]}>
            <View style={{ flex: 1 }}>
              <Small>
                {shortDate(n.date)}, {NOTE_WORDS[n.kind].toLowerCase()}
                {about ? `. Objetivo: ${about.text}` : ''}
              </Small>
              <T>{n.text}</T>
            </View>
            <IconBtn
              icon="close"
              label={`Borrar la anotación del ${shortDate(n.date)}`}
              color={THEME.ink2}
              onPress={() => {
                deletePlanNote(db, n.id);
                toast('Anotación borrada.', true);
              }}
            />
          </Row>
        );
      })}
      {L.length > 4 && <Link text={all ? 'Ver menos' : 'Ver más'} accessibilityState={{ expanded: all }} onPress={() => setAll(!all)} />}
    </View>
  );
}
function Plan({ course: c, student: s }: { course: C; student: S }) {
  const db = useDb(),
    { now, demo, show, toast } = useApp(),
    p = db.get('plan', s.id),
    [editing, setEditing] = useState<Goal | null>(null),
    [picking, setPicking] = useState(false),
    [adapt, setAdapt] = useState<string | null>(null),
    save = (d: Partial<Pick<Ppi, 'goals' | 'focus' | 'adaptations'>>) =>
      savePlan(db, s.id, { goals: p?.goals ?? [], focus: p?.focus ?? [], adaptations: p?.adaptations ?? '', ...d }, now),
    remove = () =>
      show(
        <Confirm
          title="¿Eliminar el PPI?"
          text="Se borran sus objetivos, adecuaciones y anotaciones. Podés deshacerlo enseguida."
          button="Eliminar"
          onYes={() => {
            // The question may have been left on screen while the phone was put away
            if (!demo && !isOpen()) return;
            deletePlan(db, s.id);
            toast('PPI eliminado.', true);
          }}
        />,
      );
  if (!p || p.ended)
    return (
      <View style={{ gap: 8 }}>
        <H2>PPI y adecuaciones</H2>
        <T color={THEME.ink2}>
          {p ? `PPI cerrado el ${shortDate(p.ended)}. Lo anotado se conserva.` : 'No hay un PPI. Ahí van sus objetivos y adecuaciones.'}
        </T>
        <Tools>
          <Btn
            text={p ? 'Volver a abrirlo' : 'Iniciar PPI'}
            onPress={() => {
              save({});
              toast(p ? 'PPI abierto otra vez.' : 'PPI iniciado.', true);
            }}
          />
          {p && <Link text="Eliminar" accessibilityLabel="Eliminar el PPI" onPress={remove} />}
        </Tools>
      </View>
    );
  const store = (g: Goal) => {
    save({ goals: p.goals.some(x => x.id === g.id) ? p.goals.map(x => (x.id === g.id ? g : x)) : [...p.goals, g] });
    setEditing(null);
    toast('Objetivo guardado.', true);
  };
  const editor = (g: Goal, old: boolean) => (
    <GoalEditor
      key={g.id}
      course={c}
      goal={g}
      onSave={store}
      onCancel={() => setEditing(null)}
      onDrop={
        old
          ? () => {
              save({ goals: p.goals.filter(x => x.id !== g.id) });
              setEditing(null);
              toast('Objetivo quitado.', true);
            }
          : undefined
      }
    />
  );
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 4 }}>
        <H2>PPI y adecuaciones</H2>
        <Small>Desde el {shortDate(p.from)}</Small>
      </View>
      <View style={{ gap: 8 }}>
        <T w="700" accessibilityRole="header">
          Objetivos
        </T>
        {!p.goals.length && !editing && <Small>Todavía no hay objetivos.</Small>}
        {p.goals.map(g =>
          editing?.id === g.id ? (
            editor(editing, true)
          ) : (
            <View key={g.id} style={LINE}>
              <T w="600">{g.text}</T>
              {!!g.done && <Small>Logrado el {shortDate(g.done)}</Small>}
              <Linked ids={g.contents} course={c.id} student={s.id} />
              <Tools style={{ columnGap: 24 }}>
                <Link
                  text={g.done ? 'Quitar el logrado' : 'Marcar como logrado'}
                  accessibilityLabel={`${g.done ? 'Quitar el logrado' : 'Marcar como logrado'}: ${g.text}`}
                  onPress={() => {
                    setGoalDone(db, s.id, g.id, !g.done, now);
                    toast(g.done ? 'Se quitó el logrado.' : 'Objetivo logrado.', true);
                  }}
                />
                <Link text="Editar" accessibilityLabel={`Editar el objetivo: ${g.text}`} onPress={() => setEditing(g)} />
              </Tools>
            </View>
          ),
        )}
        {editing && !p.goals.some(g => g.id === editing.id) && editor(editing, false)}
        {!editing && p.goals.length < MOST.goals && <Link icon="plus" text="Agregar objetivo" onPress={() => setEditing(newGoal())} />}
      </View>
      <View style={{ gap: 4 }}>
        <T w="700" accessibilityRole="header">
          Contenidos priorizados
        </T>
        {!linkedContents(db, p.focus, s.id).length && <Small>Ninguno: sigue todos los del curso.</Small>}
        <Linked ids={p.focus} course={c.id} student={s.id} />
        <Link
          text={picking ? 'Listo' : 'Elegir contenidos'}
          accessibilityState={{ expanded: picking }}
          onPress={() => setPicking(!picking)}
        />
        {picking && <PickContents course={c} ids={p.focus} onChange={focus => save({ focus })} />}
      </View>
      <Labeled label="Adecuaciones">
        <Input
          multiline
          value={adapt ?? p.adaptations}
          onChangeText={setAdapt}
          maxLength={3000}
          autoCapitalize="sentences"
          placeholder="Cómo se adapta la enseñanza y la evaluación"
          accessibilityLabel="Adecuaciones"
          style={{ minHeight: 96, textAlignVertical: 'top' }}
        />
        {adapt != null && adapt.trim() !== p.adaptations && (
          <Btn
            text="Guardar adecuaciones"
            onPress={() => {
              save({ adaptations: adapt });
              setAdapt(null);
              toast('Adecuaciones guardadas.', true);
            }}
          />
        )}
      </Labeled>
      <Notes plan={p} student={s.id} />
      <Tools style={[LINE, { columnGap: 24 }]}>
        <Link
          text="Cerrar PPI"
          onPress={() => {
            endPlan(db, s.id, now);
            toast('PPI cerrado. Lo anotado se conserva.', true);
          }}
        />
        <Link text="Eliminar" accessibilityLabel="Eliminar el PPI" onPress={remove} />
      </Tools>
    </View>
  );
}
/** The PPI of a student, inside their card and behind the lock of the phone. */
export function PlanSection(props: { course: C; student: S }) {
  const { demo } = useApp(),
    open = useUnlocked(),
    [said, setSaid] = useState('');
  // The data of the example is invented: there is nothing to protect
  if (demo || open) return <Plan {...props} />;
  // The same for everyone, whether or not there is a PPI
  return (
    <View>
      <Link
        icon="lock"
        text="PPI y adecuaciones"
        onPress={() => {
          setSaid('');
          void unlock().then(r => {
            if (r === 'no-lock') setSaid('Para verlo, poné un bloqueo de pantalla en el teléfono: huella, cara o PIN.');
            if (r === 'refused') setSaid('No se abrió. Probá de nuevo.');
          });
        }}
      />
      {!!said && <Small accessibilityLiveRegion="polite">{said}</Small>}
    </View>
  );
}
