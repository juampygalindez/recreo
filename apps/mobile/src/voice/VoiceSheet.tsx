import type { IconName, S, Store, VoiceItem, VoiceKind } from '@recreo/core';
import {
  assessments,
  bestHeard,
  casualName,
  courses,
  fullName,
  groupName,
  parseVoice,
  plural,
  saveVoice,
  students,
  THEME,
  voiceHints,
} from '@recreo/core';
import * as Haptics from 'expo-haptics';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import { Btn, Chips, Icon, IconBtn, Input, Labeled, Link, Select, Small, T, Title } from '../ui/kit.tsx';
import { useSpeech } from './useSpeech.ts';
import { markTutorialSeen, tutorialSeen, VoiceTutorial } from './VoiceTutorial.tsx';

const ICON: Record<VoiceKind, IconName> = {
  mark: 'check',
  topic: 'list',
  note: 'pencil',
  absent: 'user',
  late: 'clock',
  present: 'check',
  assessment: 'flag',
  reminder: 'calendar',
};
const MIC = 84;
/** What was said and not saved, by the course the sheet was opened on: closing it by mistake loses nothing. */
const unsaved = new WeakMap<Store, Map<string, { text: string; chosen: string | null }>>();
const keptIn = (db: Store) => {
  const m = unsaved.get(db) ?? new Map<string, { text: string; chosen: string | null }>();
  unsaved.set(db, m);
  return m;
};
/** Position and words, so that taking one away never hides a different one after an edit. */
const same = (x: VoiceItem) => `${x.key}|${x.kind}|${x.said}`;

function Item({ item, onRemove, onPick }: { item: VoiceItem; onRemove(): void; onPick(student: string): void }) {
  const bad = item.problem;
  return (
    <View style={[s.item, bad ? { backgroundColor: THEME.warn } : null]}>
      <View style={s.line}>
        <Icon name={bad ? 'alert' : ICON[item.kind]} color={bad ? THEME.amber : THEME.water} />
        <View style={{ flex: 1 }}>
          <T w="600">{item.title}</T>
          <Small color={bad ? THEME.amber : THEME.ink2}>{item.detail}</Small>
          {!!bad && <Small color={THEME.amber}>{bad}</Small>}
        </View>
        <IconBtn icon="close" label={`Quitar ${item.title}`} onPress={onRemove} />
      </View>
      {!item.student && item.options && (
        <View style={s.options}>
          {item.options.map(o => (
            <Pressable key={o.id} accessibilityRole="button" onPress={() => onPick(o.id)} style={s.option}>
              <T w="600" size={16}>
                {casualName(o)}
              </T>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/** What was not understood: one touch says what it is, and nothing has to be said again. */
function Loose({
  text,
  list,
  topic,
  onPick,
  onDrop,
}: {
  text: string;
  list: S[];
  topic: boolean;
  onPick(what: string): void;
  onDrop(): void;
}) {
  return (
    <View style={s.rest}>
      <View style={s.line}>
        <View style={{ flex: 1 }}>
          <Small color={THEME.amber}>¿Qué es esto?</Small>
          <T w="600">{text}</T>
        </View>
        <IconBtn icon="close" label={`Descartar ${text}`} onPress={onDrop} />
      </View>
      <View style={s.options}>
        {topic && (
          <Pressable accessibilityRole="button" onPress={() => onPick('topic')} style={s.option}>
            <T w="600" size={16}>
              Tema de hoy
            </T>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" onPress={() => onPick('reminder')} style={s.option}>
          <T w="600" size={16}>
            Recordatorio
          </T>
        </Pressable>
      </View>
      {list.length > 0 && (
        <Select
          label="De un estudiante"
          value=""
          options={[['', 'De un estudiante…'] as const, ...list.map(x => [x.id, fullName(x)] as const)]}
          onPick={v => v && onPick(String(v))}
        />
      )}
    </View>
  );
}

export function VoiceSheet({ course }: { course: string | null }) {
  const db = useDb(),
    { now, close, toast } = useApp();
  const [from] = useState(() => parseVoice(db, '', course, now).course?.id ?? ''),
    [before] = useState(() => keptIn(db).get(from)),
    saved = useRef(false);
  const [tutorial, setTutorial] = useState(() => !tutorialSeen()),
    [text, setText] = useState(before?.text ?? ''),
    [chosen, setChosen] = useState(before ? before.chosen : course),
    [of, setOf] = useState<string | null>(null),
    [picks, setPicks] = useState<Record<string, string>>({}),
    [removed, setRemoved] = useState<string[]>([]);

  const view = parseVoice(db, '', chosen, now).course;
  const speech = useSpeech(voiceHints(db, view), heard =>
    setText(t => {
      const said = bestHeard(db, t, heard, chosen, now);
      return t ? `${t} ${said}` : said;
    }),
  );
  const shown = [text, speech.live].filter(Boolean).join(' ');
  const rev = db.rev;
  const draft = useMemo(() => parseVoice(db, shown, chosen, now, of, picks), [db, rev, shown, chosen, now, of, picks]);
  const c = draft.course,
    items = draft.items.filter(x => !removed.includes(same(x))),
    ready = items.filter(x => x.write),
    pending = items.length - ready.length;
  const all = courses(db),
    subjects = new Set(all.map(x => x.subject)).size > 1;

  useEffect(() => {
    if (shown && !saved.current) keptIn(db).set(from, { text: shown, chosen });
    else keptIn(db).delete(from);
  }, [db, from, shown, chosen]);

  // Listens by itself once the permission is there; asking for it is left to a touch
  useEffect(() => {
    if (tutorial) return;
    let gone = false;
    void ExpoSpeechRecognitionModule.getPermissionsAsync()
      .then(p => {
        if (p.granted && !gone) void speech.start();
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
    // Only when the sheet opens
  }, []);

  if (tutorial) {
    const done = () => {
      markTutorialSeen();
      setTutorial(false);
    };
    return (
      <VoiceTutorial
        names={c ? students(db, c) : []}
        onSkip={done}
        onTry={() => {
          done();
          void speech.start();
        }}
      />
    );
  }

  const save = () => {
    saved.current = true;
    keptIn(db).delete(from);
    speech.discard();
    const n = saveVoice(db, ready);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    close();
    toast(plural(n, 'cosa guardada.', 'cosas guardadas.'), true);
  };

  return (
    <View style={{ gap: 14 }}>
      <Title>Anotar</Title>
      {all.length > 1 && c && (
        <Chips
          label="Curso"
          value={c.id}
          items={all.map(x => ({ id: x.id, text: subjects ? `${groupName(x)} ${x.subject}` : groupName(x), color: x.color }))}
          onPick={id => {
            setChosen(id);
            setOf(null);
            setRemoved([]);
            setPicks({ course: id });
          }}
        />
      )}
      {c && draft.items.some(x => x.kind === 'mark') && assessments(db, c.id).length > 0 && (
        <Labeled label="Las notas van a">
          <Select
            label="Las notas van a"
            value={draft.of?.id ?? ''}
            options={assessments(db, c.id).map(a => [a.id, a.name] as const)}
            onPick={v => setOf(String(v))}
          />
        </Labeled>
      )}

      <View style={{ alignItems: 'center', gap: 8 }}>
        <View style={s.stage}>
          {speech.listening && (
            <Animated.View
              style={[s.ring, { transform: [{ scale: speech.level.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1.5] }) }] }]}
            />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={speech.listening ? 'Dejar de escuchar' : 'Hablar'}
            onPress={() => (speech.listening ? speech.stop() : void speech.start())}
            style={({ pressed }) => [s.mic, speech.listening && s.micOn, pressed && { opacity: 0.8 }]}
          >
            <Icon name={speech.listening ? 'stop' : 'mic'} size={36} color={speech.listening ? THEME.water : '#fff'} />
          </Pressable>
        </View>
        <T w="600" color={speech.listening ? THEME.water : THEME.ink2} accessibilityLiveRegion="polite">
          {speech.listening ? 'Te escucho' : 'Tocá para hablar'}
        </T>
      </View>

      {speech.trouble && (
        <View style={s.trouble} accessibilityLiveRegion="assertive">
          <T color={THEME.red}>{speech.trouble.text}</T>
          {speech.trouble.settings && <Btn text="Abrir ajustes" onPress={() => void Linking.openSettings()} />}
        </View>
      )}

      <Input
        accessibilityLabel="Lo que dijiste. Se puede corregir o escribir"
        placeholder="Decilo o escribilo: «Sofía siete, hoy vimos fracciones»"
        multiline
        value={shown}
        onFocus={speech.stop}
        onChangeText={v => {
          speech.discard();
          setText(v);
        }}
        style={{ minHeight: 76, textAlignVertical: 'top' }}
      />

      {!!shown && (
        <View style={{ alignItems: 'flex-start' }}>
          <Link
            text="Borrar y empezar de nuevo"
            icon="close"
            onPress={() => {
              speech.discard();
              setText('');
              setPicks({});
              setRemoved([]);
            }}
          />
        </View>
      )}
      <Small accessibilityLiveRegion="polite">
        {!shown
          ? ''
          : items.length
            ? `Entendí ${plural(items.length, 'cosa', 'cosas')}${pending ? `, ${pending} sin resolver` : ''}.`
            : draft.loose.length
              ? 'Decime qué es y lo guardo.'
              : 'Todavía no entendí nada para guardar.'}
      </Small>
      {items.map(x => (
        <Item
          key={same(x)}
          item={x}
          onRemove={() => setRemoved(r => [...r, same(x)])}
          onPick={student => setPicks(p => ({ ...p, [x.key]: student }))}
        />
      ))}
      {draft.loose
        .filter(x => !removed.includes(x.key))
        .map(x => (
          <Loose
            key={x.key}
            text={x.text}
            list={c ? students(db, c) : []}
            topic={!!c}
            onPick={what => setPicks(p => ({ ...p, [x.key]: what }))}
            onDrop={() => setRemoved(r => [...r, x.key])}
          />
        ))}

      <Btn kind="pri" big text={ready.length > 1 ? `Guardar ${ready.length} cosas` : 'Guardar'} disabled={!ready.length} onPress={save} />
      <View style={{ alignItems: 'center' }}>
        <Link
          text="Cómo se usa"
          icon="help"
          onPress={() => {
            speech.stop();
            setTutorial(true);
          }}
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  stage: { width: MIC * 1.5, height: MIC * 1.5, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: MIC, height: MIC, borderRadius: MIC / 2, backgroundColor: THEME.waterSoft },
  mic: { width: MIC, height: MIC, borderRadius: MIC / 2, backgroundColor: THEME.water, alignItems: 'center', justifyContent: 'center' },
  micOn: { backgroundColor: '#fff', borderWidth: 3, borderColor: THEME.water },
  trouble: { backgroundColor: THEME.redSoft, borderRadius: 14, padding: 14, gap: 10 },
  item: { backgroundColor: THEME.paper, borderRadius: 14, padding: 12, gap: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 14, backgroundColor: '#fff' },
  rest: { backgroundColor: THEME.warn, borderRadius: 14, padding: 14, gap: 10 },
});
