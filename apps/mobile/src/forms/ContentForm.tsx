import type { ContentKind } from '@recreo/core';
import { addContents, CONTENT_KINDS, contents, copyContents, courseName, courses, deleteContent, plural, saveContent } from '@recreo/core';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../lib/app.tsx';
import { Bad, Btn, Confirm, Field, Icon, Input, Labeled, Segmented, Select, T, Title, Tools } from '../ui/kit.tsx';
import { THEME } from '../ui/theme.ts';

export const KIND_WORDS: Record<ContentKind, string> = { content: 'Contenido', indicator: 'Indicador', aspect: 'Aspecto' };
/** A line with a box to tick. The whole line is the control. */
export const Check = ({ text, on, label = text, onPress }: { text: string; on: boolean; label?: string; onPress(): void }) => (
  <Pressable
    accessibilityRole="checkbox"
    accessibilityState={{ checked: on }}
    accessibilityLabel={label}
    onPress={onPress}
    style={({ pressed }) => [{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 }, pressed && { opacity: 0.6 }]}
  >
    <View
      style={{
        width: 26,
        height: 26,
        borderRadius: 7,
        borderWidth: 2,
        borderColor: on ? THEME.green : THEME.ink2,
        backgroundColor: on ? THEME.green : THEME.paper,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {on && <Icon name="check" size={18} color={THEME.paper} />}
    </View>
    <T style={{ flex: 1 }}>{text}</T>
  </Pressable>
);
/** Several new ones at once, or one that is already there. */
export function ContentForm({ course, id }: { course: string; id: string | null }) {
  const { db, show, close, toast } = useApp(),
    old = id ? db.get('content', id) : undefined,
    [text, setText] = useState(old?.name ?? ''),
    [kind, setKind] = useState<ContentKind>(old?.kind ?? 'content'),
    [efi, setEfi] = useState(!!old?.efi),
    [error, setError] = useState(''),
    others = id ? [] : courses(db).filter(c => c.id !== course && contents(db, c.id).length),
    added = (n: number) => {
      close();
      toast(n === 1 ? 'Se agregó 1 contenido.' : `Se agregaron ${n} contenidos.`, true);
    };
  const save = () => {
    if (id) {
      if (!saveContent(db, id, { name: text, kind, efi })) return setError('Escribí el nombre.');
      close();
      return toast('Contenido guardado.', true);
    }
    const n = addContents(db, course, text, { kind, efi });
    if (!n) return setError('Escribí al menos uno que no esté en la lista.');
    added(n);
  };
  const remove = () => {
    const L = db.by('progress', 'content', id!),
      who = new Set(L.map(p => p.student)).size;
    show(
      <Confirm
        title={`¿Borrar «${old!.name}»?`}
        text={`${
          who
            ? `Se borra con lo anotado sobre ${plural(who, 'estudiante', 'estudiantes')} (${plural(L.length, 'registro', 'registros')}).`
            : 'Todavía no hay nada anotado.'
        } Podés deshacerlo enseguida.`}
        button="Borrar"
        onYes={() => {
          deleteContent(db, id!);
          toast('Contenido borrado.', true);
        }}
      />,
    );
  };
  return (
    <>
      <Title>{id ? 'Editar contenido' : 'Agregar contenidos'}</Title>
      {id ? (
        <Field label="Nombre" value={text} onChangeText={setText} maxLength={120} returnKeyType="done" onSubmitEditing={save} />
      ) : (
        <Labeled label="Uno por línea">
          <Input
            multiline
            autoFocus
            value={text}
            onChangeText={setText}
            autoCapitalize="sentences"
            placeholder={'Ecuaciones\nFunciones'}
            accessibilityLabel="Contenidos nuevos, uno por línea"
            style={{ minHeight: 120, textAlignVertical: 'top' }}
          />
        </Labeled>
      )}
      <Segmented label="Qué es" value={kind} options={CONTENT_KINDS.map(k => [k, KIND_WORDS[k]] as const)} onPick={k => setKind(k)} />
      <Check text="Es parte de EFI" on={efi} onPress={() => setEfi(!efi)} />
      {!!error && <Bad>{error}</Bad>}
      <Tools>
        <Btn kind="pri" text={id ? 'Guardar cambios' : 'Agregar'} onPress={save} style={{ flexGrow: 1 }} />
        {id && <Btn kind="danger-line" text="Borrar" onPress={remove} />}
      </Tools>
      {!!others.length && (
        <Labeled label="O copiar la lista de otro curso">
          <Select
            label="Copiar la lista de"
            value=""
            options={[
              ['', 'Elegir curso'] as const,
              ...others.map(c => [c.id, `${courseName(c)} (${contents(db, c.id).length})`] as const),
            ]}
            onPick={from => {
              const n = copyContents(db, from, course);
              if (!n) return setError('Los de ese curso ya están todos.');
              added(n);
            }}
          />
        </Labeled>
      )}
    </>
  );
}
